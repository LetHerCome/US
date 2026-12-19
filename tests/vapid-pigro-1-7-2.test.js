// Patch 1.7.2 (A3, revisione Antigravity): the cron push jobs load the Web Push
// VAPID key only when a Web Push is about to go out (as calendar-reminders-worker
// does), so a Web Push problem never stops FCM/APNs. monthiversary-job checks its
// cron key in constant time and gives every push a stable dedupe key.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const { loadEdgeFunction, createFakeAdmin, createFakeWebPush } = require('./helpers/edge-function-harness');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

const COUPLE = '00000000-0000-4000-8000-0000000000c1';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b1';
const INSTALLATION = '8f248b96-e0af-475b-8b87-0f22236ed062';
const FCM_TOKEN = `fcm:${'a'.repeat(60)}`;
const sub = (id, user) => ({ id, user_id: user, endpoint: `https://push.example/${id}`, p256dh: 'p', auth_key: 'a' });
const androidPhone = (id, user) => ({ id, user_id: user, couple_id: COUPLE, installation_id: INSTALLATION, token: FCM_TOKEN, platform: 'android', provider: 'fcm', apns_environment: null });

async function atInstant(iso, fn) {
  const RealDate = Date;
  const fixed = RealDate.parse(iso);
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [fixed])); }
    static now() { return fixed; }
  };
  try { return await fn(); } finally { globalThis.Date = RealDate; }
}

// A real FCM service account (fresh RSA key) and a fetch double: Google answers ok.
async function fcmEnv() {
  const pair = await webcrypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = Buffer.from(await webcrypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64');
  const pem = `-----BEGIN PRIVATE KEY-----\n${der.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
  return { FCM_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: 'us-test-project', client_email: 'sender@us-test-project.iam.gserviceaccount.com', private_key: pem }) };
}
async function withFetch(fn) {
  const calls = [];
  const previous = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('oauth2')) return new Response(JSON.stringify({ access_token: 'ya29.test', expires_in: 3600 }), { status: 200 });
    return new Response('{}', { status: 200 });
  };
  try { return { result: await fn(), calls }; } finally { globalThis.fetch = previous; }
}
const fcmSends = (calls) => calls.filter((url) => url.includes('fcm.googleapis.com'));

test('source: the two workers load VAPID lazily through web.ensure, never before the job', () => {
  for (const name of ['us-ricorda-push-worker', 'invite-reminder-job']) {
    const source = read(`supabase/functions/${name}/index.ts`);
    const ensure = source.indexOf('const ensureVapid = async () => {');
    assert.ok(ensure > 0, `${name}: ensureVapid`);
    assert.equal(source.split('get_internal_vapid_private_key').length, 2, `${name}: one VAPID read`);
    assert.ok(source.indexOf('get_internal_vapid_private_key') > ensure, `${name}: the VAPID read lives inside ensureVapid`);
    assert.match(source, /ensure: ensureVapid, send: /, `${name}: the web transport carries ensure`);
    assert.doesNotMatch(source, /throw new Error\("VAPID unavailable"\)/);
  }
});

function inviteWorld({ vapid = true, subscriptions = [], devices = [] } = {}) {
  const admin = createFakeAdmin({
    tables: {
      couples: [{ id: COUPLE, created_at: '2026-11-26T09:00:00.000Z' }], // day 1 on 27/11
      profiles: [{ id: A, couple_id: COUPLE, locale: null }],
      notification_preferences: [], push_subscriptions: subscriptions, device_push_tokens: devices, push_event_log: [],
    },
    rpc: { get_internal_invite_reminder_cron_key: 'cron-ok', ...(vapid ? { get_internal_vapid_private_key: 'vapid-private' } : {}) },
  });
  return { admin, webpush: createFakeWebPush() };
}
async function runInvite(w, env = {}) {
  const fn = await loadEdgeFunction('invite-reminder-job', { admin: w.admin, webpush: w.webpush, env });
  return atInstant('2026-11-27T17:17:00Z', () => fn.call(new Request('https://x/functions/v1/invite-reminder-job', { method: 'POST', headers: { 'x-us-cron-key': 'cron-ok' }, body: '{}' })));
}

test('invite-reminder-job: without a VAPID key the Android phone still gets the reminder through FCM', async () => {
  const w = inviteWorld({ vapid: false, devices: [androidPhone('d-a', A)] });
  const env = await fcmEnv();
  const { result, calls } = await withFetch(() => runInvite(w, env));
  assert.equal(result.status, 200, 'before 1.7.2 the missing VAPID key stopped the whole job with a 500');
  assert.deepEqual(result.body, { ok: true, reminded: 1, delivered: 1 });
  assert.equal(fcmSends(calls).length, 1);
  assert.deepEqual(w.webpush.vapid, [], 'Web Push was never configured');
  assert.deepEqual(w.webpush.sent, []);
});

test('invite-reminder-job: nobody waiting, no VAPID read at all; with the key, Web Push signs and sends as before', async () => {
  const quiet = inviteWorld();
  quiet.admin.db.couples[0].created_at = '2026-11-25T09:00:00.000Z'; // day 2: nothing to send
  const res = await runInvite(quiet);
  assert.equal(res.status, 200);
  assert.ok(!quiet.admin.log.rpc.includes('get_internal_vapid_private_key'));

  const w = inviteWorld({ subscriptions: [sub('s-a', A)] });
  const ok = await runInvite(w, { VAPID_SUBJECT: 'https://contact.example' });
  assert.deepEqual(ok.body, { ok: true, reminded: 1, delivered: 1 });
  assert.equal(w.webpush.vapid.length, 1);
  assert.deepEqual(w.webpush.vapid[0].slice(0, 1), ['https://contact.example']);
  assert.equal(w.webpush.sent.length, 1);
});

function ricordaWorld({ vapid = true, devices = [] } = {}) {
  const admin = createFakeAdmin({
    tables: { profiles: [{ id: A, couple_id: COUPLE, locale: null }], push_subscriptions: [], device_push_tokens: devices, push_event_log: [] },
    rpc: {
      get_internal_ricorda_push_cron_key: 'cron-ok',
      ...(vapid ? { get_internal_vapid_private_key: 'vapid-private' } : {}),
      us_ricorda_push_due_v1: [{ user_id: A, couple_id: COUPLE, day: '2026-11-25', type: 'ricorda_birthday_week', vars: { name: 'Sam' } }],
    },
  });
  return { admin, webpush: createFakeWebPush() };
}

test('us-ricorda-push-worker: without a VAPID key the Android phone still gets the line through FCM', async () => {
  const w = ricordaWorld({ vapid: false, devices: [androidPhone('d-a', A)] });
  const env = await fcmEnv();
  const fn = await loadEdgeFunction('us-ricorda-push-worker', { admin: w.admin, webpush: w.webpush, env });
  const { result, calls } = await withFetch(() => atInstant('2026-11-25T09:05:00Z', () => fn.call(new Request('https://x/functions/v1/us-ricorda-push-worker', { method: 'POST', headers: { 'x-us-cron-key': 'cron-ok' }, body: JSON.stringify({ force: 'mattina' }) }))));
  assert.equal(result.status, 200, 'before 1.7.2 the missing VAPID key stopped the whole job with a 500');
  assert.equal(result.body.slot.delivered, 1);
  assert.equal(fcmSends(calls).length, 1);
  assert.deepEqual(w.webpush.vapid, []);
});

test('monthiversary-job: constant-time key check and one push per person and day even if the cron runs twice', async () => {
  const source = read('supabase/functions/monthiversary-job/index.ts');
  assert.match(source, /import \{ sameSecret \} from "\.\.\/_shared\/same-secret\.mjs";/);
  assert.match(source, /!\(await sameSecret\(supplied,expected\)\)/);
  assert.doesNotMatch(source, /supplied!==expected/);
  assert.match(source, /dedupeKey:`relationship:\$\{couple\.id\}:\$\{today\}:\$\{id\}`/);

  const admin = createFakeAdmin({
    tables: {
      couples: [{ id: COUPLE, started_on: '2026-04-21' }],
      profiles: [{ id: A, couple_id: COUPLE, locale: null }, { id: B, couple_id: COUPLE, locale: null }],
      notification_preferences: [], push_subscriptions: [sub('s-a', A), sub('s-b', B)], push_event_log: [],
    },
    // An award that says «granted» twice (a replayed run): the dedupe key still holds.
    rpc: { get_internal_monthiversary_cron_key: 'cron-ok', get_internal_vapid_private_key: 'vapid-private', award_relationship_days_milestone: () => true, award_relationship_milestone: () => true },
  });
  const webpush = createFakeWebPush();
  const fn = await loadEdgeFunction('monthiversary-job', { admin, webpush, env: { VAPID_SUBJECT: 'https://contact.example' } });
  const call = (key) => atInstant('2026-07-30T07:30:00Z', () => fn.call(new Request('https://x/functions/v1/monthiversary-job', { method: 'POST', headers: { 'x-us-cron-key': key } })));
  assert.equal((await call('cron-wrong')).status, 401);
  assert.equal((await call('')).status, 401);
  assert.deepEqual((await call('cron-ok')).body, { ok: true, awarded: 1, delivered: 2, date: '2026-07-30' });
  assert.deepEqual((await call('cron-ok')).body, { ok: true, awarded: 1, delivered: 0, date: '2026-07-30' });
  assert.equal(webpush.sent.length, 2);
  assert.deepEqual(admin.db.push_event_log.map((row) => row.dedupe_key).sort(), [`relationship:${COUPLE}:2026-07-30:${A}`, `relationship:${COUPLE}:2026-07-30:${B}`]);
});
