// Capsula del tempo (13/12/2026): the push the day it is left says its day; on
// the day at 9:00 the worker says «Oggi puoi aprire la capsula» once (its own
// key); never what is inside. Android writes both lines itself.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const shared = (file) => import(pathToFileURL(path.join(ROOT, 'supabase/functions/_shared', file)).href);

const COUPLE = 'couple-1';
const F = 'francesco-id';
const B = 'beatrice-id';
const ID = '6f1c2a34-1d2e-4f50-9a7b-0c1d2e3f4a5b';
const DAY = '2026-12-25T08:00:00.000Z'; // 9:00 in Rome
const BEFORE = Date.parse('2026-12-13T18:00:00Z');
const AFTER = Date.parse('2026-12-25T08:00:30Z');

function createAdmin(rows) {
  const db = {
    left_for_you: rows,
    profiles: [{ id: F, couple_id: COUPLE, display_name: 'Francesco' }, { id: B, couple_id: COUPLE, display_name: 'Beatrice' }],
    notification_preferences: [],
    push_subscriptions: [{ id: 's-bea', user_id: B, endpoint: 'https://push.example/s-bea', p256dh: 'p', auth_key: 'a' }],
    push_event_log: [],
  };
  const claims = [];
  return {
    claims,
    from(table) {
      const filters = [];
      let mode = 'select';
      let payload = null;
      const apply = () => (db[table] || []).filter((row) => filters.every((f) => f(row)));
      const run = () => {
        if (mode === 'insert') {
          if (table === 'push_event_log' && db.push_event_log.some((r) => r.dedupe_key === payload.dedupe_key)) return { data: null, error: { code: '23505' } };
          (db[table] ||= []).push({ ...payload });
          if (table === 'push_event_log') claims.push(payload.dedupe_key);
          return { data: null, error: null };
        }
        if (mode === 'delete') { const gone = apply(); db[table] = db[table].filter((r) => !gone.includes(r)); return { data: null, error: null }; }
        return { data: apply(), error: null };
      };
      const b = {
        select() { return b; },
        eq(c, v) { filters.push((r) => r[c] === v); return b; },
        in(c, vs) { filters.push((r) => vs.includes(r[c])); return b; },
        insert(v) { mode = 'insert'; payload = v; return b; },
        delete() { mode = 'delete'; return b; },
        async maybeSingle() { const r = run(); return r.error ? r : { data: r.data[0] || null, error: null }; },
        then(res, rej) { return Promise.resolve(run()).then(res, rej); },
      };
      return b;
    },
  };
}
const sender = () => {
  const sent = [];
  return { sent, sendNotification: async (s, payload) => { sent.push(JSON.parse(payload)); } };
};
const capsule = (extra = {}) => ({ id: ID, couple_id: COUPLE, sender_id: F, recipient_id: B, seen_at: null, opens_at: DAY, ...extra });

test('capsula: the day it is left, the push says from whom and its day, never what', async () => {
  const { dispatchLeftForYouPush } = await shared('left-for-you-push-core.mjs');
  const admin = createAdmin([capsule()]);
  const { sent, sendNotification } = sender();
  const r = await dispatchLeftForYouPush(admin, { itemId: ID, expectedSenderId: F, sendNotification, now: BEFORE });
  assert.equal(r.delivered, 1);
  assert.equal(sent[0].body, 'Francesco ti ha lasciato una capsula del tempo: si apre il 25 dicembre ♡');
  assert.equal(sent[0].target, 'left_for_you');
  assert.equal(sent[0].tag, `capsule-${ID}`);
  assert.deepEqual(admin.claims, [`left-for-you:${ID}`], 'the same key as any Lasciato per te (the sweep sees it)');
});

test('capsula: the day push only once the day came, once, and not if already opened', async () => {
  const { dispatchLeftForYouPush } = await shared('left-for-you-push-core.mjs');
  const admin = createAdmin([capsule()]);
  const { sent, sendNotification } = sender();
  assert.equal((await dispatchLeftForYouPush(admin, { itemId: ID, opening: true, sendNotification, now: BEFORE })).reason, 'not-due');
  assert.equal(sent.length, 0);
  assert.equal((await dispatchLeftForYouPush(admin, { itemId: ID, opening: true, sendNotification, now: AFTER })).delivered, 1);
  assert.equal(sent[0].body, 'Oggi puoi aprire la capsula di Francesco ♡');
  assert.equal(sent[0].tag, `capsule-${ID}`, 'it replaces the first one');
  const again = await dispatchLeftForYouPush(admin, { itemId: ID, opening: true, sendNotification, now: AFTER + 60000 });
  assert.equal(again.delivered, 0);
  assert.equal(sent.length, 1);
  assert.deepEqual(admin.claims, [`capsule-open:${ID}`]);

  const seen = createAdmin([capsule({ seen_at: '2026-12-25T08:00:10Z' })]);
  assert.equal((await dispatchLeftForYouPush(seen, { itemId: ID, opening: true, sendNotification, now: AFTER })).reason, 'already-seen');
  const plain = createAdmin([capsule({ opens_at: null })]);
  assert.equal((await dispatchLeftForYouPush(plain, { itemId: ID, opening: true, sendNotification, now: AFTER })).reason, 'not-due');
});

test('capsula: a plain Lasciato per te is unchanged', async () => {
  const { dispatchLeftForYouPush } = await shared('left-for-you-push-core.mjs');
  const admin = createAdmin([capsule({ opens_at: null })]);
  const { sent, sendNotification } = sender();
  await dispatchLeftForYouPush(admin, { itemId: ID, expectedSenderId: F, sendNotification, now: BEFORE });
  assert.equal(sent[0].body, 'Francesco ti ha lasciato qualcosa ♡');
});

test('capsula: the day in good Italian and in English', async () => {
  const { buildNotification } = await shared('notification-core.mjs');
  const body = (opensAt, locale = 'it') => buildNotification('capsule_sealed', { itemId: ID, senderName: 'Bea', opensAt, locale }).body;
  assert.match(body('2026-12-31T23:30:00Z'), /si apre il 1° gennaio ♡$/, 'midnight in Rome is the next day');
  assert.match(body('2026-12-08T08:00:00Z'), /si apre l’8 dicembre ♡$/);
  assert.match(body('2027-03-11T08:00:00Z'), /si apre l’11 marzo ♡$/);
  assert.match(body('2027-02-14T08:00:00Z'), /si apre il 14 febbraio ♡$/);
  assert.equal(body('2026-12-25T08:00:00Z', 'en'), 'Bea left you a time capsule: it opens on 25 December ♡');
  assert.equal(buildNotification('capsule_open', { itemId: ID, senderName: 'Bea', locale: 'en' }).body, 'Today you can open Bea’s time capsule ♡');
});

test('capsula: Android knows both kinds and writes them itself', async () => {
  const { ANDROID_NOTICE_KINDS } = await shared('native-push-transport.mjs');
  assert.equal(ANDROID_NOTICE_KINDS.capsule_sealed, 'capsule');
  assert.equal(ANDROID_NOTICE_KINDS.capsule_open, 'capsule_open');
  const notices = read('native-plugins/us-push-support/android/src/main/java/com/usapp/pushsupport/UsPushNotices.java');
  assert.match(notices, /"capsule", "capsule_open"/);
  assert.match(notices, /case "capsule":[\s\S]*?ti ha lasciato una capsula del tempo/);
  assert.match(notices, /case "capsule_open":[\s\S]*?Oggi puoi aprire la capsula di/);
});

test('capsula: the worker sweeps the capsules of the day with their own key', () => {
  const worker = read('supabase/functions/left-for-you-push-worker/index.ts');
  assert.match(worker, /\.not\("opens_at", "is", null\)/);
  assert.match(worker, /\.lte\("opens_at", new Date\(now\)\.toISOString\(\)\)/);
  assert.match(worker, /capsuleOpenDedupeKey/);
  assert.match(worker, /opening: isOpening/);
});
