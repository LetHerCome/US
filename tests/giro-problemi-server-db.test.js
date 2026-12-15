// Giro dei problemi del 02/12/2026, la parte server (migrazione
// *_giro_problemi_server): Play Us senza barare (mosse del partner nascoste nel
// passo in corso, select solo delle proprie mosse, punteggio una volta sola e
// con un tetto), al massimo 6 inviti all'ora, niente punti per un pacchetto del
// mese vuoto, preferenze con search_path vuoto, export con bacheca, Play Us e
// silenziamenti. Tutta la catena delle migrazioni su PGlite (tests/helpers/mc2-db.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_giro_problemi_server\.sql$/.test(f));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const call = (user, sql, p = []) => h.as(db, user, sql, p);
const svc = (sql, p = []) => h.as(db, null, sql, p, 'service_role');
const today = (user) => call(user, 'select public.play_us_today() r');
const move = (user, sid, step, kind, slot, payload) => call(user, 'select public.play_us_move($1::uuid, $2, $3, $4, $5::jsonb) r', [sid, step, kind, slot, JSON.stringify(payload)]);
const theirs = (state, user, step, kind, slot = 0) => state.moves.find((m) => m.user_id === user && m.step === step && m.kind === kind && m.slot === slot) || null;
const startedAgo = (sid, seconds, step) => q(`update public.play_us_sessions set step = coalesce($3, step), step_started_at = now() - make_interval(secs => $2) where id = $1`, [sid, seconds, step ?? null]);

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('the migration exists, comes last and is in the cutoff', () => {
  assert.ok(FILE, 'missing supabase/migrations/*_giro_problemi_server.sql');
  assert.ok(FILE > '20261128141224_sfida_settimana_spenta.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
});

async function game() {
  const inv = await call(h.F, 'select public.play_us_invite() r');
  const st = await call(h.B, 'select public.play_us_answer($1::uuid, true) r', [inv.id]);
  await startedAgo(st.id, 0);
  return st.id;
}

test('Play Us: the partner sees that you answered, not what, until the question or the step is over', async () => {
  const sid = await game();

  // Quick question 1: Francesco answers first. Bea knows he did, not what.
  await move(h.F, sid, 1, 'answer', 0, { i: 1 });
  let forB = (await today(h.B)).session;
  assert.deepEqual(theirs(forB, h.F, 1, 'answer').payload, {}, 'his answer is there, without its content');
  assert.equal((await today(h.F)).session.moves.find((m) => m.user_id === h.F).payload.i, 1, 'he sees his own');
  // Nor by a direct read: each one reads only their own moves.
  assert.equal(await call(h.B, 'select count(*)::int r from public.play_us_moves'), 0);
  assert.equal(await call(h.F, 'select count(*)::int r from public.play_us_moves'), 1);
  // Once she answered too, both answers are shown.
  forB = await move(h.B, sid, 1, 'answer', 0, { i: 0 });
  assert.equal(theirs(forB, h.F, 1, 'answer').payload.i, 1);

  // Question 2 (12..23 s): Bea did not answer; at 24 s it is closed, then shown.
  await startedAgo(sid, 13);
  await move(h.F, sid, 1, 'answer', 1, { i: 0 });
  assert.deepEqual(theirs((await today(h.B)).session, h.F, 1, 'answer', 1).payload, {});
  await startedAgo(sid, 24);
  await assert.rejects(move(h.B, sid, 1, 'answer', 1, { i: 0 }), /time is up/, 'no answer after its question closed');
  assert.equal(theirs((await today(h.B)).session, h.F, 1, 'answer', 1).payload.i, 0, 'closed: shown');

  // Quanto mi conosci: hidden for the whole step, «done» stays visible.
  await startedAgo(sid, 0, 4);
  await move(h.F, sid, 4, 'guess', 0, { self: 1, guess: 0 });
  await move(h.F, sid, 4, 'done', 0, {});
  forB = (await today(h.B)).session;
  assert.deepEqual(theirs(forB, h.F, 4, 'guess').payload, {});
  assert.ok(theirs(forB, h.F, 4, 'done'), 'she sees he is done');
  await move(h.B, sid, 4, 'guess', 0, { self: 0, guess: 1 });
  forB = (await today(h.B)).session;
  assert.deepEqual(theirs(forB, h.F, 4, 'guess').payload, {}, 'answering does not open the guesses');
  await move(h.B, sid, 4, 'done', 0, {});
  forB = await call(h.B, 'select public.play_us_advance($1::uuid) r', [sid]);
  assert.equal(forB.step, 5);
  assert.deepEqual(theirs(forB, h.F, 4, 'guess').payload, { self: 1, guess: 0 }, 'next step: shown');
});

test('Play Us: the maze score is written once and at most 3000; every move touches the session', async () => {
  const sid = await game();
  await startedAgo(sid, 0, 6);
  const before = (await q('select updated_at from public.play_us_sessions where id = $1', [sid]))[0].updated_at;
  await assert.rejects(move(h.F, sid, 6, 'score', 0, { score: 5000 }), /score invalid/);
  await move(h.F, sid, 6, 'score', 0, { score: 420 });
  const after = (await q('select updated_at from public.play_us_sessions where id = $1', [sid]))[0].updated_at;
  assert.ok(after > before, 'the partner hears the move on play_us_sessions');
  await move(h.F, sid, 6, 'score', 0, { score: 990 });
  assert.equal((await q(`select payload->>'score' s from public.play_us_moves where session_id = $1 and kind = 'score'`, [sid]))[0].s, '420', 'not rewritten');
  assert.deepEqual(theirs((await today(h.B)).session, h.F, 6, 'score').payload, {}, 'her rival score stays hidden during the maze');
});

test('Play Us: at most 6 invites an hour per couple', async () => {
  for (let i = 0; i < 6; i += 1) {
    const inv = await call(i % 2 ? h.B : h.F, 'select public.play_us_invite() r');
    await call(h.F, 'select public.play_us_abandon($1::uuid) r', [inv.id]);
  }
  await assert.rejects(call(h.B, 'select public.play_us_invite() r'), /too many invites/);
  await q("update public.play_us_sessions set created_at = now() - interval '61 minutes'");
  assert.equal((await call(h.B, 'select public.play_us_invite() r')).status, 'invited', 'an hour later, again');
});

test('Il vostro mese: an empty pack opens but gives no points', async () => {
  const pack = (start, cards) => q('insert into public.us_mese_pacchi(couple_id, kind, period_start, cards) values ($1, $2, $3::date, $4::jsonb) returning id', [h.A, 'mese', start, cards]).then((r) => r[0].id);
  const empty = await pack('2026-09-01', '[]');
  assert.equal((await call(h.F, 'select public.apri_pacchetto_v1($1) r', [empty])).opened, true);
  assert.deepEqual(await q("select source_key from public.progression_events where source_kind = 'mese'"), []);
  const full = await pack('2026-10-01', '[{"kind":"ricordo"}]');
  await call(h.F, 'select public.apri_pacchetto_v1($1) r', [full]);
  assert.deepEqual((await q("select source_key, xp_awarded from public.progression_events where source_kind = 'mese'")), [{ source_key: full, xp_awarded: 20 }]);
});

test('notification preferences: empty search_path, same answers, client only', async () => {
  for (const fn of ['get_notification_preferences', 'set_notification_preference']) {
    const row = (await q('select prosecdef, proconfig from pg_proc where proname = $1', [fn]))[0];
    assert.equal(row.prosecdef, true);
    assert.deepEqual(row.proconfig, ['search_path=""'], fn);
  }
  assert.equal((await call(h.F, 'select public.get_notification_preferences() r')).ricorda, true);
  assert.equal((await call(h.F, "select public.set_notification_preference('ricorda', false) r")).ricorda, false);
  assert.equal((await call(h.F, 'select public.get_notification_preferences() r')).ricorda, false);
  for (const sig of ['get_notification_preferences()', 'set_notification_preference(text,boolean)']) {
    assert.equal((await q(`select has_function_privilege('anon', 'public.${sig}', 'execute') r`))[0].r, false, sig);
    assert.equal((await q(`select has_function_privilege('authenticated', 'public.${sig}', 'execute') r`))[0].r, true, sig);
  }
});

test('the export has the bacheca post-its, the Play Us moves and the mutes of the person, never the partner', async () => {
  const moment = (await q("insert into public.moments(couple_id, created_by, storage_path, moment_date) values ($1, $2, $3, current_date) returning id", [h.A, h.F, `${h.A}/${h.F}/m.webp`]))[0].id;
  await q("insert into public.us_bacheca_notes(couple_id, ref_key, author_id, body) values ($1, $2, $3, 'Postit_di_F'), ($1, $2, $4, 'Postit_di_B')", [h.A, `moment:${moment}`, h.F, h.B]);
  await q("insert into public.us_battute_mute(user_id, kind) values ($1, 'compleanno'), ($2, 'giorni')", [h.F, h.B]);
  const sid = (await q(`insert into public.play_us_sessions(couple_id, day, invited_by, status, step, seed, invite_expires_at)
    values ($1, current_date, $2, 'done', 8, 7, now()) returning id`, [h.A, h.F]))[0].id;
  const fPath = `${h.A}/${h.F}/play-us/${sid}/voice-1.webm`;
  await q(`insert into public.play_us_moves(session_id, couple_id, user_id, step, kind, slot, payload) values
    ($1, $2, $3, 5, 'voice', 0, jsonb_build_object('path', $5::text)), ($1, $2, $3, 1, 'answer', 0, '{"i":2}'),
    ($1, $2, $4, 3, 'edit', 0, jsonb_build_object('path', $6::text))`, [sid, h.A, h.F, h.B, fPath, `${h.A}/${h.B}/play-us/${sid}/edit-1.webp`]);
  await call(h.F, "select public.set_notification_preference('ricorda', false) r");

  const e = await svc('select public.s32_export_user_data($1) r', [h.F]);
  assert.deepEqual(e.created.bacheca_notes.map((n) => n.body), ['Postit_di_F']);
  assert.deepEqual(e.created.play_us_moves.map((m) => m.kind).sort(), ['answer', 'voice']);
  assert.deepEqual(e.created.play_us_moves.find((m) => m.kind === 'voice').payload, { path: fPath });
  assert.deepEqual(e.personal.battute_mute.map((m) => m.kind), ['compleanno']);
  assert.equal(e.personal.notification_preferences.ricorda, false);
  assert.ok(e.media.includes(fPath), 'the voice note is among the files');
  const json = JSON.stringify(e);
  assert.ok(!json.includes(h.B), 'no id of the partner');
  for (const words of ['Postit_di_B', '"giorni"', 'edit-1.webp']) assert.ok(!json.includes(words), words);
});
