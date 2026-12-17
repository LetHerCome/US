// Accedi con Apple, the wiring (17/12/2026): the app hands Apple's one-time
// authorization code to apple-sign-in-token, which keeps the refresh token in
// a service-role table; account deletion revokes it before the user goes
// (App Store 5.1.1(v), TN3194). Apple and Supabase are faked.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const load = () => import(pathToFileURL(path.join(ROOT, 'supabase/functions/_shared/apple-sign-in-store.mjs')).href);
const loadCore = () => import(pathToFileURL(path.join(ROOT, 'supabase/functions/_shared/s32-account-deletion-core.mjs')).href);
const UID = '11111111-2222-4333-8444-555555555555';
const JWT = 'aaa.bbb.ccc';
const CONFIG = Object.freeze({ teamId: 'AB12CD34EF', keyId: 'KEY1234567', privateKeyDer: 'x', clientId: 'app.uscouple' });

function fakeClient({ user = { id: UID, identities: [{ provider: 'apple' }] }, row = null, upsertError = null } = {}) {
  const ops = [];
  const table = (name) => {
    const q = { name, filters: {} };
    const api = {
      upsert(values, options) { ops.push({ op: 'upsert', name, values, options }); return Promise.resolve({ error: upsertError }); },
      select(cols) { q.cols = cols; return api; },
      delete() { q.del = true; return api; },
      eq(col, value) {
        q.filters[col] = value;
        if (q.del) { ops.push({ op: 'delete', name, filters: { ...q.filters } }); return Promise.resolve({ error: null }); }
        return api;
      },
      maybeSingle() { ops.push({ op: 'select', name, filters: { ...q.filters } }); return Promise.resolve({ data: row, error: null }); }
    };
    return api;
  };
  return {
    ops,
    from: table,
    auth: { getUser: async (jwt) => (jwt === JWT && user ? { data: { user }, error: null } : { data: { user: null }, error: { status: 401 } }) }
  };
}
const request = (over = {}) => ({
  method: 'POST', origin: 'capacitor://localhost', authorization: `Bearer ${JWT}`,
  readBody: async () => ({ code: 'c0de-from-apple.1234' }), env: {}, ...over
});

test('apple code: stores the refresh token of the signed-in Apple user, never returns it', async () => {
  const { handleAppleCode, APPLE_TOKENS_TABLE } = await load();
  const client = fakeClient();
  const seen = [];
  const exchange = async (config, code) => { seen.push({ config, code }); return { ok: true, refreshToken: 'r.secret' }; };
  const res = await handleAppleCode({ ...request(), createClient: () => client, config: CONFIG, exchange });
  assert.deepEqual(res, { status: 200, body: { stored: true } });
  assert.deepEqual(seen, [{ config: CONFIG, code: 'c0de-from-apple.1234' }]);
  const up = client.ops.find((o) => o.op === 'upsert');
  assert.equal(up.name, APPLE_TOKENS_TABLE);
  assert.equal(up.values.user_id, UID);
  assert.equal(up.values.refresh_token, 'r.secret');
  assert.deepEqual(up.options, { onConflict: 'user_id' });
  assert.doesNotMatch(JSON.stringify(res), /r\.secret/);
});

test('apple code: without the Sign in with Apple key nothing is exchanged and the app is not bothered', async () => {
  const { handleAppleCode } = await load();
  const client = fakeClient();
  let called = false;
  const res = await handleAppleCode({ ...request(), createClient: () => client, config: null, exchange: async () => { called = true; } });
  assert.deepEqual(res, { status: 200, body: { stored: false, outcome: 'not_configured' } });
  assert.equal(called, false);
  assert.deepEqual(client.ops, []);
});

test('apple code: refuses other origins, no session, other methods, accounts without Apple, bad codes', async () => {
  const { handleAppleCode } = await load();
  const ok = async () => ({ ok: true, refreshToken: 'r' });
  const run = (over, clientOpts) => handleAppleCode({ ...request(over), createClient: () => fakeClient(clientOpts), config: CONFIG, exchange: ok });
  assert.equal((await run({ origin: 'https://evil.example' })).status, 403);
  assert.equal((await run({ method: 'OPTIONS' })).status, 204);
  assert.equal((await run({ method: 'GET' })).status, 405);
  assert.equal((await run({ authorization: '' })).status, 401);
  assert.equal((await run({ authorization: 'Bearer x.y.z' })).status, 401);
  assert.deepEqual((await run({}, { user: { id: UID, identities: [{ provider: 'email' }] } })).body, { stored: false, outcome: 'not_apple' });
  assert.equal((await run({ readBody: async () => ({ code: 42 }) })).status, 400);
  assert.equal((await run({ readBody: async () => { throw new Error('bad json'); } })).status, 400);
});

test('apple code: a refused exchange or a failed save says so without details', async () => {
  const { handleAppleCode } = await load();
  const refused = await handleAppleCode({ ...request(), createClient: () => fakeClient(), config: CONFIG, exchange: async () => ({ ok: false, outcome: 'invalid-code' }) });
  assert.deepEqual(refused.body, { stored: false, outcome: 'invalid-code' });
  const failed = await handleAppleCode({ ...request(), createClient: () => fakeClient({ upsertError: { code: '42501', message: 'secret detail' } }), config: CONFIG, exchange: async () => ({ ok: true, refreshToken: 'r' }) });
  assert.equal(failed.status, 500);
  assert.doesNotMatch(JSON.stringify(failed.body), /secret detail/);
});

test('deletion: the stored Apple token is revoked, then its row removed', async () => {
  const { revokeStoredAppleToken, APPLE_TOKENS_TABLE } = await load();
  const client = fakeClient({ row: { refresh_token: 'r.secret' } });
  const revoked = [];
  const outcome = await revokeStoredAppleToken({ client, uid: UID, config: CONFIG, revoke: async (config, token) => { revoked.push(token); return { ok: true }; } });
  assert.equal(outcome, 'revoked');
  assert.deepEqual(revoked, ['r.secret']);
  assert.deepEqual(client.ops.map((o) => o.op), ['select', 'delete']);
  assert.ok(client.ops.every((o) => o.name === APPLE_TOKENS_TABLE && o.filters.user_id === UID));
});

test('deletion: no token, no key, or Apple down never blocks the deletion', async () => {
  const { revokeStoredAppleToken } = await load();
  assert.equal(await revokeStoredAppleToken({ client: fakeClient(), uid: UID, config: CONFIG, revoke: async () => assert.fail('nothing to revoke') }), 'none');
  assert.equal(await revokeStoredAppleToken({ client: fakeClient({ row: { refresh_token: 'r' } }), uid: UID, config: null }), 'not_configured');
  const down = fakeClient({ row: { refresh_token: 'r' } });
  assert.equal(await revokeStoredAppleToken({ client: down, uid: UID, config: CONFIG, revoke: async () => ({ ok: false, outcome: 'transient' }) }), 'transient');
  assert.ok(!down.ops.some((o) => o.op === 'delete'), 'kept for the next try');
  const broken = { from: () => { throw new Error('db down'); } };
  assert.equal(await revokeStoredAppleToken({ client: broken, uid: UID, config: CONFIG }), 'error');
});

test('deletion core: Apple is revoked just before the Auth user goes, and a failure does not stop it', async () => {
  const { finishAccountDeletion } = await loadCore();
  const order = [];
  const admin = { deleteUser: async () => { order.push('auth_delete'); return { error: null }; } };
  const rpc = async () => ({ data: true, error: null });
  const plan = { state: 'storage_done' };
  const res = await finishAccountDeletion({ uid: UID, admin, storage: null, rpc, plan, revokeApple: async (uid) => { order.push(`apple:${uid}`); return 'revoked'; } });
  assert.equal(res.status, 'deleted');
  assert.deepEqual(order, [`apple:${UID}`, 'auth_delete']);
  const order2 = [];
  const res2 = await finishAccountDeletion({ uid: UID, admin: { deleteUser: async () => { order2.push('auth_delete'); return { error: null }; } }, storage: null, rpc, plan, revokeApple: async () => { throw new Error('apple'); } });
  assert.equal(res2.status, 'deleted');
  assert.deepEqual(order2, ['auth_delete']);
});

test('wiring: Edge function, deletion paths, table and app all connected', () => {
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const fn = read('supabase/functions/apple-sign-in-token/index.ts');
  assert.match(fn, /handleAppleCode/);
  assert.match(fn, /appleSignInConfig\(/);
  assert.match(read('supabase/config.toml'), /\[functions\.apple-sign-in-token\]\s*\nverify_jwt = true/);
  for (const p of ['supabase/functions/delete-account/index.ts', 'supabase/functions/account-deletion-worker/index.ts']) {
    assert.match(read(p), /revokeApple:/, p);
  }
  const core = read('supabase/functions/_shared/s32-account-deletion-core.mjs');
  assert.match(core, /revokeApple/);
  const migration = fs.readdirSync(path.join(ROOT, 'supabase/migrations')).find((f) => /apple_sign_in_tokens/.test(f));
  assert.ok(migration, 'migration');
  const sql = read(`supabase/migrations/${migration}`);
  assert.match(sql, /references auth\.users\(id\) on delete cascade/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table public\.apple_sign_in_tokens from public, anon, authenticated/);
  const auth = read('google-auth.js');
  assert.match(auth, /apple-sign-in-token/);
  assert.match(read('app.js'), /UsAppleAuth\?\.create\?\.\(\{auth:sb\.auth,functions:sb\.functions\}\)/);
});

test('app: after «Continua con Apple» the one-time code goes to apple-sign-in-token, without waiting', async () => {
  const { apple } = require(path.join(ROOT, 'google-auth.js'));
  const invoked = [];
  const session = { access_token: 'access.jwt.x', user: { id: UID } };
  const platform = { isNative: true, isPluginAvailable: () => true, getNativePlugin: () => ({ signIn: async () => ({ idToken: 'h.p.s', authorizationCode: 'c0de-1234', name: '' }) }) };
  const auth = { signInWithIdToken: async () => ({ data: { session }, error: null }) };
  const functions = { invoke: (name, opts) => { invoked.push({ name, opts }); return new Promise(() => {}); } };
  const result = await apple.create({ auth, functions, platform }).signIn();
  assert.equal(result.ok, true, 'never waits for the server');
  assert.deepEqual(invoked, [{ name: 'apple-sign-in-token', opts: { body: { code: 'c0de-1234' }, headers: { Authorization: 'Bearer access.jwt.x' } } }]);
  const failing = { invoke: () => Promise.reject(new Error('offline')) };
  assert.equal((await apple.create({ auth, functions: failing, platform }).signIn()).ok, true, 'a failure changes nothing');
  assert.equal((await apple.create({ auth, platform }).signIn()).ok, true, 'no functions client: nothing sent');
});
