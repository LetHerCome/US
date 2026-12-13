// I richiami di US (14/12/2026): the words of the approved board (Italian and English, the
// couple's own names), and the hourly job (one a day with US vi ricorda, at work = later,
// the log for the rhythm).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as core from '../supabase/functions/_shared/notification-core.mjs';
import * as ricorda from '../supabase/functions/_shared/us-ricorda-push-core.mjs';

const C1 = '11111111-1111-4111-8111-111111111111';
const F = 'aaaaaaaa-0000-4000-8000-00000000000f';
const B = 'aaaaaaaa-0000-4000-8000-00000000000b';
const INSTALLATION = '8f248b96-e0af-475b-8b87-0f22236ed062';
const device = (id, userId) => ({ id, user_id: userId, couple_id: C1, installation_id: INSTALLATION, token: `fcm:${'a'.repeat(60)}`, platform: 'android', provider: 'fcm', apns_environment: null });

function fakeAdmin({ tables = {}, rpc = {}, claimed = new Set() } = {}) {
  const log = { claims: [], inserts: [], rpc: [] };
  const from = (name) => {
    const filters = [];
    const rows = () => (tables[name] || []).filter((row) => filters.every((f) => f(row)));
    const builder = {
      select() { return builder; },
      eq(column, value) { filters.push((row) => row[column] === value); return builder; },
      neq(column, value) { filters.push((row) => row[column] !== value); return builder; },
      in(column, values) { filters.push((row) => values.includes(row[column])); return builder; },
      gte() { return builder; },
      maybeSingle() { return Promise.resolve({ data: rows()[0] || null, error: null }); },
      then(resolve, reject) { return Promise.resolve({ data: rows(), error: null }).then(resolve, reject); },
      insert(row) {
        if (name !== 'push_event_log') { log.inserts.push([name, row]); return Promise.resolve({ error: null }); }
        if (claimed.has(row.dedupe_key)) return Promise.resolve({ error: { code: '23505' } });
        claimed.add(row.dedupe_key); log.claims.push(row);
        return Promise.resolve({ error: null });
      },
      delete() { return { eq: () => Promise.resolve({ error: null }) }; },
    };
    return builder;
  };
  return { from, log, claimed, rpc: async (fn, args) => { log.rpc.push([fn, args]); return { data: rpc[fn] ?? null, error: null }; } };
}
const fakeNative = () => {
  const sent = [];
  return { sent, ready: () => true, send: async (d, n) => { sent.push({ device: d.id, notification: n }); return { ok: true }; } };
};
const body = (type, vars, locale = 'it', day = '2026-12-14') => ricorda.richiamoNotification({ user_id: F, couple_id: C1, day, type, vars }, locale)?.body;

test('le parole della tavola, col nome della coppia e in inglese', () => {
  assert.equal(body('richiamo_non_apri', { name: 'Marta', what: 'risposta' }, 'it', '2026-12-14'), 'Marta ha risposto alla domanda di oggi. Manca solo la tua.');
  assert.equal(body('richiamo_non_apri', { name: 'Marta', what: 'risposta', days: 2 }, 'it', '2026-12-15'), 'Sono due giorni che non passi. Marta ti ha lasciato una risposta: la leggi appena rispondi anche tu.');
  assert.equal(body('richiamo_non_apri', { name: 'Marta', what: 'foto' }), 'Marta ha messo una foto nuova mentre non c’eri.');
  assert.equal(body('richiamo_non_apri', { name: 'Marta', what: 'postit' }), 'Sulla lavagna di Noi c’è un post-it di Marta per te.');
  assert.equal(body('richiamo_non_apri', { name: 'Marta', what: 'domanda', days: 2, question: 'Cosa ti fa ridere?', question_en: 'What makes you laugh?' }), 'La domanda di oggi: «Cosa ti fa ridere?» Bastano due minuti.');
  assert.equal(body('richiamo_non_apri', { name: 'Marta', what: 'domanda', days: 2, question: 'Cosa ti fa ridere?', question_en: 'What makes you laugh?' }, 'en'), 'Today’s question: “What makes you laugh?” Two minutes is all it takes.');
  assert.equal(body('richiamo_non_apri', { name: 'Marta', what: 'domanda', days: 3 }, 'it', '2026-12-15'), 'Tre giorni senza di te in US. Oggi Marta e la domanda del giorno ti aspettano.');
  assert.equal(body('richiamo_ricordi', { date: '2026-12-02', place: 'Padova', days: 12 }, 'it', '2026-12-15'), 'L’ultima foto insieme è del 2 dicembre. Ne mettiamo una di questi giorni?');
  assert.equal(body('richiamo_ricordi', { date: '2026-12-02', place: 'Padova', days: 12 }, 'it', '2026-12-16'), 'Il vostro album si è fermato a Padova, 12 giorni fa. Cosa avete fatto dopo?');
  assert.equal(body('richiamo_ricordi', { date: '2026-12-08', days: 11 }, 'it', '2026-12-15'), 'Undici giorni senza un ricordo. Anche una foto di stasera va bene.');
  assert.match(body('richiamo_ricordi', { date: '2026-12-08', days: 11 }, 'it', '2026-12-14'), /dell’8 dicembre/);
  assert.match(body('richiamo_mai', { name: 'Marta', what: 'trovami' }), /il telefono di Marta vibra/);
  assert.match(body('richiamo_mai', { name: 'Marta', what: 'capsula' }), /una capsula per Marta: la apre il giorno che scegli tu, alle 9/);
  assert.match(body('richiamo_mai', { name: 'Marta', what: 'play_us' }), /Stasera con Marta\?/);
  assert.match(body('richiamo_mai', { name: 'Marta', what: 'lasciato' }, 'en'), /^Leave Marta something to find/);
  assert.match(body('richiamo_mai', { name: '', what: 'capsula' }), /per la tua persona/);
  assert.equal(body('richiamo_mai', { name: 'Marta', what: 'altro' }), undefined, 'una funzione sconosciuta non parte');
  const n = ricorda.richiamoNotification({ user_id: F, couple_id: C1, day: '2026-12-14', type: 'richiamo_non_apri', vars: { name: 'Marta', what: 'postit' } }, 'it');
  assert.equal(n.title, 'US.');
  assert.equal(n.tag, 'us-ricorda');
  assert.equal(n.target, 'lavagna');
});

test('nessun nome della coppia scritto a mano nei testi', () => {
  const src = fs.readFileSync(new URL('../supabase/functions/_shared/notification-core.mjs', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('// I richiami di US'), src.indexOf('function bachecaCopy'));
  assert.doesNotMatch(block, /Beatrice|Francesco|\bBea\b/);
});

test('il giro orario: una data vera o un richiamo, una chiave al giorno, il registro per il ritmo', async () => {
  const due = [
    { user_id: F, couple_id: C1, day: '2026-12-14', type: 'richiamo_mai', vars: { kind: 'mai_capsula', name: 'Marta', what: 'capsula' } },
    { user_id: B, couple_id: C1, day: '2026-12-14', type: 'ricorda_birthday', vars: { name: 'Luca' } },
  ];
  const admin = fakeAdmin({
    rpc: { us_richiami_due_v1: due },
    tables: { profiles: [{ id: F, locale: 'it' }, { id: B, locale: 'en' }], device_push_tokens: [device('df', F), device('db', B)], push_subscriptions: [] },
  });
  const native = fakeNative();
  assert.deepEqual(await ricorda.runRichiamiPushJob(admin, { hour: 8, native }), { ok: true, skipped: true, reason: 'outside-hours' });
  assert.deepEqual(await ricorda.runRichiamiPushJob(admin, { hour: 22, native }), { ok: true, skipped: true, reason: 'outside-hours' });
  const result = await ricorda.runRichiamiPushJob(admin, { hour: 21, native });
  assert.deepEqual(admin.log.rpc.at(-1), ['us_richiami_due_v1', { p_hour: 21 }]);
  assert.equal(result.delivered, 2);
  assert.deepEqual(admin.log.claims.map((c) => c.dedupe_key), [`us-ricorda:${F}:2026-12-14`, `us-ricorda:${B}:2026-12-14`]);
  assert.match(native.sent[0].notification.body, /capsula per Marta/);
  assert.match(native.sent[1].notification.body, /Luca/);
  assert.deepEqual(admin.log.inserts, [['us_richiami_log', { user_id: F, day: '2026-12-14', kind: 'mai_capsula' }]], 'solo il richiamo va nel registro');
  const again = await ricorda.runRichiamiPushJob(admin, { hour: 21, native });
  assert.equal(again.delivered, 0, 'una al giorno');
});

test('al lavoro o sui libri: nessun segno, si riprova l’ora dopo', async () => {
  const due = [{ user_id: F, couple_id: C1, day: '2026-12-14', type: 'richiamo_non_apri', vars: { kind: 'non_apri', name: 'Marta', what: 'foto' } }];
  const admin = fakeAdmin({
    rpc: { us_richiami_due_v1: due },
    tables: {
      profiles: [{ id: F, locale: 'it' }], device_push_tokens: [device('df', F)], push_subscriptions: [],
      member_status: [{ user_id: F, status: 'lavoro', expires_at: '2999-01-01T00:00:00Z', created_at: new Date().toISOString() }],
    },
  });
  const result = await ricorda.runRichiamiPushJob(admin, { hour: 15, native: fakeNative() });
  assert.equal(result.deferred, 1);
  assert.equal(result.delivered, 0);
  assert.equal(admin.log.claims.filter((c) => c.dedupe_key.startsWith('us-ricorda-wait')).length, 0);
});

test('il lavoro orario chiama i richiami dalle 9 alle 21 e si prova a mano', () => {
  const src = fs.readFileSync(new URL('../supabase/functions/us-ricorda-push-worker/index.ts', import.meta.url), 'utf8');
  assert.match(src, /runRichiamiPushJob\(admin, \{ hour: richiamiHour/);
  assert.match(src, /force === "richiami"/);
  assert.ok(core.NOTIFICATION_TARGETS.includes('lavagna'));
});

test('Android: il tipo giusto per ogni richiamo, i giorni come n, niente di privato', async () => {
  const transport = await import('../supabase/functions/_shared/native-push-transport.mjs');
  const dev = device('df', F);
  const packet = (type, vars, day = '2026-12-14') => transport.fcmMessage(ricorda.richiamoNotification({ user_id: F, couple_id: C1, day, type, vars }, 'it'), dev).message.data;
  assert.deepEqual(packet('richiamo_non_apri', { name: 'Marta', what: 'risposta', days: 2 }), { v: '2', installation: INSTALLATION, k: 'richiamo_risposta' });
  assert.deepEqual(packet('richiamo_non_apri', { name: 'Marta', what: 'domanda', days: 3, question: 'SEGRETA?' }), { v: '2', installation: INSTALLATION, k: 'richiamo_domanda', n: '3' });
  assert.deepEqual(packet('richiamo_ricordi', { date: '2026-12-01', place: 'PostoSegreto', days: 13 }), { v: '2', installation: INSTALLATION, k: 'richiamo_ricordi', n: '13' });
  assert.deepEqual(packet('richiamo_mai', { name: 'Marta', what: 'play_us' }), { v: '2', installation: INSTALLATION, k: 'richiamo_play_us' });
  assert.equal(packet('richiamo_ricordi', { days: 140 }).n, '99');
  const java = fs.readFileSync(new URL('../native-plugins/us-push-support/android/src/main/java/com/usapp/pushsupport/UsPushNotices.java', import.meta.url), 'utf8');
  for (const kind of Object.values(transport.ANDROID_RICHIAMO_KINDS)) assert.match(java, new RegExp(`case "${kind}":`));
  assert.doesNotMatch(java.slice(java.indexOf('case "richiamo_risposta"'), java.indexOf('case "status_reply"')), /Beatrice|Francesco|\bBea\b/);
});
