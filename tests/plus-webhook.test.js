// US Plus, il webhook di RevenueCat (piano docs/product/2026-12-02-us-plus.md
// §8, ramo 5): firma sbagliata, evento ripetuto, eventi fuori ordine,
// rimborso, tolleranza, TRANSFER, sandbox. Il nucleo puro con un finto
// Supabase e un finto RevenueCat: nessuna rete.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
let core;
test.before(async () => { core = await import('../supabase/functions/_shared/plus-webhook-core.mjs'); });

const F = '0f0f0f0f-0000-4000-8000-000000000001';
const B = '0b0b0b0b-0000-4000-8000-000000000002';
const NOW = Date.parse('2026-12-10T10:00:00Z');
const day = (n) => new Date(NOW + n * 864e5).toISOString();
const env = { secret: 'Bearer s3cret-rc', apiKey: 'sk_test', sandboxAllow: '' };

// Finto Supabase: le tre funzioni del servizio e la lettura di plus_entitlements.
function fakeAdmin(rows = []) {
  const events = new Map();
  const calls = [];
  const admin = {
    rows, events, calls,
    async rpc(name, args) {
      calls.push([name, args]);
      if (name === 'plus_webhook_claim') {
        if (!events.has(args.p_id)) events.set(args.p_id, { done: false });
        return { data: !events.get(args.p_id).done, error: null };
      }
      if (name === 'plus_webhook_done') { events.get(args.p_id).done = true; return { data: null, error: null }; }
      if (name === 'plus_apply_store_state') {
        if (![F, B].includes(args.p_user)) return { data: null, error: { message: 'unknown user' } };
        const i = rows.findIndex((r) => r.user_id === args.p_user && r.source === args.p_source);
        const row = { user_id: args.p_user, source: args.p_source, status: args.p_status, expires_at: args.p_expires, will_renew: args.p_will_renew, sandbox: args.p_sandbox, product: args.p_product };
        if (i >= 0) rows[i] = row; else rows.push(row);
        return { data: null, error: null };
      }
      return { data: null, error: { message: `no rpc ${name}` } };
    },
    from() {
      const f = {};
      const q = { select: () => q, eq: (c, v) => { f[c] = v; return q; }, in: (c, v) => { f[`${c}In`] = v; return q; },
        then: (res) => res({ data: rows.filter((r) => r.user_id === f.user_id && f.sourceIn.includes(r.source)).map((r) => ({ source: r.source })), error: null }) };
      return q;
    },
  };
  return admin;
}
// Finto RevenueCat: lo stato attuale di ogni persona.
function fakeRevenueCat(subscribers) {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push([url, init.headers.Authorization]);
    const id = decodeURIComponent(url.split('/').pop());
    if (!(id in subscribers)) return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ subscriber: subscribers[id] }) };
  };
  return { fetchImpl, seen };
}
const sub = (over = {}) => ({ store: 'play_store', expires_date: day(300), purchase_date: day(-65), is_sandbox: false, unsubscribe_detected_at: null, billing_issues_detected_at: null, refunded_at: null, grace_period_expires_date: null, ...over });
const evt = (over = {}) => ({ api_version: '1.0', event: { id: 'evt-1', type: 'INITIAL_PURCHASE', app_user_id: F, environment: 'PRODUCTION', ...over } });
const run = (admin, rc, payload, authorization = env.secret, e = env) => core.handleWebhook({ authorization, payload, env: e, admin, fetchImpl: rc.fetchImpl, now: NOW });

test('senza la chiave giusta niente: 401, e nessuna lettura', async () => {
  const admin = fakeAdmin();
  const rc = fakeRevenueCat({ [F]: { subscriptions: { 'us_plus:annual': sub() } } });
  for (const bad of ['', 'Bearer s3cret-rC', 'Bearer s3cret-rc-x']) {
    assert.equal((await run(admin, rc, evt(), bad)).status, 401, bad);
  }
  assert.equal(rc.seen.length, 0);
  assert.equal(admin.calls.length, 0);
  assert.equal((await run(admin, rc, evt(), env.secret, { ...env, secret: '' })).status, 500, 'senza segreto configurato');
});

test('un acquisto: lo stato riletto da RevenueCat va in plus_entitlements', async () => {
  const admin = fakeAdmin();
  const rc = fakeRevenueCat({ [F]: { subscriptions: { 'us_plus:annual': sub() } } });
  const r = await run(admin, rc, evt());
  assert.deepEqual(r, { status: 200, body: { ok: true, written: ['play:active'] } });
  assert.deepEqual(admin.rows, [{ user_id: F, source: 'play', status: 'active', expires_at: day(300), will_renew: true, sandbox: false, product: 'us_plus:annual' }]);
  assert.deepEqual(rc.seen, [[`https://api.revenuecat.com/v1/subscribers/${F}`, 'Bearer sk_test']]);
});

test('lo stesso evento due volte non fa niente la seconda', async () => {
  const admin = fakeAdmin();
  const rc = fakeRevenueCat({ [F]: { subscriptions: { 'us_plus:annual': sub() } } });
  await run(admin, rc, evt());
  const again = await run(admin, rc, evt());
  assert.deepEqual(again.body, { ok: true, duplicate: true });
  assert.equal(rc.seen.length, 1);
});

test('eventi fuori ordine: vale lo stato di adesso, non l’ordine di arrivo', async () => {
  const admin = fakeAdmin();
  // Arriva prima la scadenza vecchia e poi l'acquisto: RevenueCat dice «attivo» per tutti e due.
  const rc = fakeRevenueCat({ [F]: { subscriptions: { 'us_plus:monthly': sub() } } });
  await run(admin, rc, evt({ id: 'old-expiration', type: 'EXPIRATION' }));
  await run(admin, rc, evt({ id: 'new-purchase', type: 'INITIAL_PURCHASE' }));
  assert.equal(admin.rows[0].status, 'active');
});

test('disdetta, carta rifiutata, tolleranza, rimborso, scadenza', async () => {
  const cases = [
    [sub({ unsubscribe_detected_at: day(-1) }), 'active', false],
    [sub({ billing_issues_detected_at: day(-1) }), 'grace', true],
    [sub({ expires_date: day(-1), grace_period_expires_date: day(6), billing_issues_detected_at: day(-1) }), 'grace', true],
    [sub({ refunded_at: day(-1) }), 'refunded', false],
    [sub({ expires_date: day(-2) }), 'expired', false],
    [sub({ expires_date: day(-2), unsubscribe_detected_at: day(-20) }), 'canceled', false],
  ];
  for (const [s, status, renew] of cases) {
    const admin = fakeAdmin();
    await run(admin, fakeRevenueCat({ [F]: { subscriptions: { p: s } } }), evt());
    assert.deepEqual([admin.rows[0].status, admin.rows[0].will_renew], [status, renew], JSON.stringify(s));
  }
  const graceAdmin = fakeAdmin();
  await run(graceAdmin, fakeRevenueCat({ [F]: { subscriptions: { p: sub({ expires_date: day(-1), grace_period_expires_date: day(6) }) } } }), evt());
  assert.equal(graceAdmin.rows[0].expires_at, day(6), 'Plus fino alla fine della tolleranza');
});

test('TRANSFER: chi perde gli acquisti scade, chi li riceve li ha', async () => {
  const admin = fakeAdmin([{ user_id: B, source: 'play', status: 'active', expires_at: day(200), will_renew: true, sandbox: false, product: 'p' }]);
  const rc = fakeRevenueCat({ [F]: { subscriptions: { p: sub() } }, [B]: { subscriptions: {} } });
  const r = await run(admin, rc, evt({ type: 'TRANSFER', app_user_id: F, transferred_from: [B], transferred_to: [F] }));
  assert.equal(r.status, 200);
  assert.equal(admin.rows.find((x) => x.user_id === B).status, 'expired');
  assert.equal(admin.rows.find((x) => x.user_id === F).status, 'active');
});

test('iPhone e Android: ogni store la sua riga', async () => {
  const admin = fakeAdmin();
  await run(admin, fakeRevenueCat({ [F]: { subscriptions: { a: sub({ store: 'app_store' }), b: sub({ expires_date: day(-3) }) } } }), evt({ type: 'RENEWAL' }));
  assert.deepEqual(admin.rows.map((r) => [r.source, r.status]).sort(), [['app_store', 'active'], ['play', 'expired']]);
});

test('sandbox: ignorata in produzione, tranne per chi è nella lista; su staging tutta', async () => {
  const sandbox = { [F]: { subscriptions: { p: sub({ is_sandbox: true }) } }, [B]: { subscriptions: { p: sub({ is_sandbox: true }) } } };
  let admin = fakeAdmin();
  let r = await run(admin, fakeRevenueCat(sandbox), evt({ environment: 'SANDBOX', app_user_id: B }));
  assert.deepEqual(r.body, { ok: true, ignored: 'sandbox' });
  assert.equal(admin.rows.length, 0);
  admin = fakeAdmin();
  r = await run(admin, fakeRevenueCat(sandbox), evt({ environment: 'SANDBOX' }), env.secret, { ...env, sandboxAllow: `${F}, someone` });
  assert.equal(admin.rows[0]?.sandbox, true, 'il fondatore prova in produzione');
  admin = fakeAdmin();
  r = await run(admin, fakeRevenueCat(sandbox), evt({ environment: 'SANDBOX', app_user_id: B }), env.secret, { ...env, sandboxAllow: 'all' });
  assert.equal(admin.rows[0]?.status, 'active', 'staging');
  // Un acquisto di prova non vale mai in produzione per gli altri, anche se l'evento dice PRODUCTION.
  admin = fakeAdmin();
  await run(admin, fakeRevenueCat(sandbox), evt({ app_user_id: B }));
  assert.equal(admin.rows.length, 0);
});

test('RevenueCat non risponde: 500, e l’evento resta da rifare', async () => {
  const admin = fakeAdmin();
  await assert.rejects(run(admin, fakeRevenueCat({}), evt()), /revenuecat 500/);
  assert.equal(admin.events.get('evt-1').done, false);
  const ok = await run(admin, fakeRevenueCat({ [F]: { subscriptions: { p: sub() } } }), evt());
  assert.equal(ok.body.written[0], 'play:active', 'il nuovo invio di RevenueCat va a buon fine');
});

test('id anonimi, utenti sconosciuti ed eventi di prova', async () => {
  const admin = fakeAdmin();
  assert.deepEqual((await run(admin, fakeRevenueCat({}), evt({ app_user_id: '$RCAnonymousID:abc' }))).body, { ok: true, ignored: 'no_us_user' });
  assert.deepEqual((await run(admin, fakeRevenueCat({}), evt({ type: 'TEST' }))).body, { ok: true, test: true });
  const ghost = '0c0c0c0c-0000-4000-8000-000000000003';
  const r = await run(admin, fakeRevenueCat({ [ghost]: { subscriptions: { p: sub() } } }), evt({ id: 'g', app_user_id: ghost }));
  assert.deepEqual(r.body, { ok: true, written: [] }, 'un account eliminato: niente da scrivere');
  assert.equal((await run(admin, fakeRevenueCat({}), { nope: 1 })).status, 400);
});

test('index.ts: solo POST, segreti dall’ambiente, nessun dato dell’evento nei log; config senza JWT', () => {
  const src = fs.readFileSync(path.join(ROOT, 'supabase/functions/plus-webhook/index.ts'), 'utf8');
  assert.match(src, /handleWebhook/);
  for (const k of ['REVENUECAT_WEBHOOK_AUTH', 'REVENUECAT_SECRET_KEY', 'PLUS_SANDBOX_ALLOW']) assert.match(src, new RegExp(`Deno\\.env\\.get\\("${k}"\\)`));
  assert.doesNotMatch(src, /console\.(log|error)\([^)]*payload/);
  assert.match(fs.readFileSync(path.join(ROOT, 'supabase/config.toml'), 'utf8'), /\[functions\.plus-webhook\]\nverify_jwt = false/);
});
