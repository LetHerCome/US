// Le notifiche con tante coppie (22/12/2026): la domanda del giorno e gli altri lavori del
// cron leggevano tutte le persone con un solo elenco, che oltre qualche centinaio non sta
// nell'indirizzo della richiesta. Il finto database rifiuta gli elenchi lunghi e si ferma
// a 1000 righe, come quello vero.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createFakeAdmin, createFakeWebPush } = require('./helpers/edge-function-harness.js');

const load = (name) => import(pathToFileURL(path.join(__dirname, '../supabase/functions/_shared', name)).href);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: uuid(i + 1), couple_id: `c${i >> 1}`, display_name: `P${i}`, locale: i % 2 ? 'en' : 'it' }));
const world = (n, extra = {}) => {
  const profiles = people(n);
  return createFakeAdmin({ tables: {
    profiles,
    daily_questions: [{ id: 'q1', question_date: '2026-12-23' }],
    daily_answers: [], notification_preferences: [], member_status: [], push_event_log: [], us_richiami_log: [],
    push_subscriptions: profiles.map((p) => ({ id: `s-${p.id}`, user_id: p.id, endpoint: `https://push.example/${p.id}`, p256dh: 'p', auth_key: 'a' })),
    ...extra,
  } });
};

test('la domanda del giorno arriva a tutti: 1300 persone, una volta sola, nella lingua giusta', async () => {
  const { dispatchDailyQuestionPush } = await load('daily-question-push-core.mjs');
  const admin = world(1300, { notification_preferences: [{ user_id: uuid(1290), today: false }] });
  const web = createFakeWebPush();
  let flying = 0; let most = 0;
  const sendNotification = async (...args) => {
    flying += 1; most = Math.max(most, flying);
    await new Promise((r) => setImmediate(r));
    flying -= 1; return web.sendNotification(...args);
  };
  const at = new Date('2026-12-23T09:00:00Z');
  const first = await dispatchDailyQuestionPush(admin, { now: at, sendNotification });
  assert.equal(first.delivered, 1299, 'everyone but the one who turned it off, past the 1000th too');
  assert.equal(new Set(web.sent.map((s) => s.endpoint)).size, 1299);
  assert.ok(most > 1 && most <= 8, `several at once, never too many (${most})`);
  assert.ok(new Set(web.sent.map((s) => s.payload.body)).size === 2, 'Italian and English');
  const again = await dispatchDailyQuestionPush(admin, { now: at, sendNotification });
  assert.equal(again.delivered, 0);
  assert.equal(web.sent.length, 1299);
});

test('il promemoria serale con tante coppie: solo a chi manca, chi lavora aspetta', async () => {
  const { dispatchDailyQuestionPush } = await load('daily-question-push-core.mjs');
  const n = 2400;
  const all = people(n);
  const admin = world(n, {
    // The first of each couple answered this morning: 1200 answers, past one page.
    daily_answers: all.filter((_, i) => i % 2 === 0).map((p) => ({ question_id: 'q1', user_id: p.id, created_at: '2026-12-23T08:00:00Z' })),
    member_status: [{ user_id: uuid(n), status: 'lavoro', expires_at: '2026-12-23T23:00:00Z' }],
  });
  const web = createFakeWebPush();
  const r = await dispatchDailyQuestionPush(admin, { now: new Date('2026-12-23T19:40:00Z'), sendNotification: web.sendNotification.bind(web) });
  assert.equal(r.evening.delivered, 1199);
  assert.equal(r.evening.recipients.filter((x) => x.outcome === 'deferred').length, 1);
  assert.equal(r.delivered, 0, 'nobody gets the morning one too');
});

test('Gioca e US vi ricorda: gli elenchi lunghi non fermano il giro', async () => {
  const { dispatchGameV2PendingPushes } = await load('game-v2-push-core.mjs');
  const { runRicordaPushJob, runRichiamiPushJob } = await load('us-ricorda-push-core.mjs');
  const at = new Date('2026-12-23T10:00:00Z');
  const admin = world(300);
  const due = people(300).map((p) => ({ user_id: p.id, couple_id: '10000000-0000-4000-8000-000000000001', day: '2026-12-23', type: 'none', vars: {} }));
  const events = due.map((d) => ({ kind: 'none', dedupe_key: `game:${d.user_id}` }));
  admin.rpc = async (name) => ({ data: name === 'game_v2_pending_pushes' ? events : due, error: null });
  assert.equal((await dispatchGameV2PendingPushes(admin, { now: at })).events.length, 300);
  assert.equal((await runRicordaPushJob(admin, { slot: 'mattina', now: at, catchUp: true })).delivered, 0);
  assert.equal((await runRichiamiPushJob(admin, { hour: 11, now: at })).due, 300);
});

test('chi lavora e la lingua si leggono anche per tante persone', async () => {
  const { quietRecipients } = await load('come-stai-push-core.mjs');
  const { recipientLocales } = await load('notification-core.mjs');
  const admin = world(300, { member_status: [{ user_id: uuid(299), status: 'studio', expires_at: '2026-12-23T23:00:00Z' }] });
  const ids = people(300).map((p) => p.id);
  assert.deepEqual([...await quietRecipients(admin, ids, new Date('2026-12-23T10:00:00Z'))], [uuid(299)]);
  assert.equal((await recipientLocales(admin, ids)).get(uuid(300)), 'en');
});
