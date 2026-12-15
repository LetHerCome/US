// Natale (founder, 02/12/2026; tavola «Natale in US» approvata) on the real
// migration chain in PGlite: the seasons, la scheda «Natale» in Gioca, the
// Natale rows only in their season (Gioca, Questo o quello, Play Us), the
// question of the day pinned to the holidays, and the wardrobe pair that comes
// and goes by itself. Migrations 20261202153759_natale_stagioni,
// 20261202153802_contenuti_natale, 20261202153806_guardaroba_natale.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const h = require('./helpers/mc2-db');

const ROOT = path.resolve(__dirname, '..');
const FILES = ['20261202153759_natale_stagioni.sql', '20261202153802_contenuti_natale.sql', '20261202153806_guardaroba_natale.sql'];
const sql = (f) => fs.readFileSync(path.join(ROOT, 'supabase/migrations', f), 'utf8');
const one = async (db, q, p = []) => (await db.query(q, p)).rows[0];
const all = async (db, q, p = []) => (await db.query(q, p)).rows;
const setClock = (db, iso) => db.exec(`create or replace function private.game_v2_clock() returns timestamptz
  language sql stable set search_path = '' as $$ select '${iso}'::timestamptz $$;`);
const start = (db, user, family) => h.as(db, user, 'select public.start_game_round($1::text,$2::uuid) r', [family, randomUUID()]);
const startSwipe = (db, user) => h.as(db, user, 'select public.start_swipe_round($1::uuid) r', [randomUUID()]);
const items = async (db, sid) => all(db, 'select source_ref, topic, family from public.game_session_items where session_id = $1 order by position', [sid]);
// A season window that holds today, or one that does not (Rome month-day).
const md = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', month: '2-digit', day: '2-digit' }).format(d).replace('/', '-');
const shift = (days) => md(new Date(Date.now() + days * 86400000));
const openToday = (db, key) => db.query('update private.content_seasons set starts_on = $2, ends_on = $3 where key = $1', [key, shift(-2), shift(2)]);
const closedToday = (db, key) => db.query('update private.content_seasons set starts_on = $2, ends_on = $3 where key = $1', [key, shift(10), shift(20)]);

let shared;
async function world() {
  if (shared) return shared;
  // Up to Natale: the pack of the month (20261202165602) rewrites start_game_round after it.
  const db = await h.database({ until: FILES[FILES.length - 1] });
  const fingerprint = async () => (await one(db, `select md5(string_agg(x, '|' order by x)) h from (
    select c::text x from public.game_v2_catalog c union all select s::text from private.game_swipe_v1_catalog s
    union all select t::text from public.daily_question_templates t union all select p::text from private.daily_question_pins p
    union all select s::text from private.content_seasons s) z`)).h;
  const before = await fingerprint();
  for (const f of FILES) await db.exec(sql(f));
  shared = { db, before, again: await fingerprint() };
  return shared;
}
test.after(async () => { if (shared) await shared.db.close(); });

test('natale: the three migrations re-apply without changing anything', async () => {
  const { before, again } = await world();
  assert.equal(again, before);
});

test('natale: seasons by Rome month-day, crossing the new year; a theme without a season is always open', async () => {
  const { db } = await world();
  const open = async (key, at) => (await one(db, 'select private.season_open($1, $2::timestamptz) v', [key, at])).v;
  assert.equal(await open('natale', '2026-11-30T22:59:00Z'), false, '30 Nov 23:59 in Rome');
  assert.equal(await open('natale', '2026-11-30T23:00:00Z'), true, '1 Dec 00:00 in Rome');
  assert.equal(await open('natale', '2027-01-06T22:59:00Z'), true, '6 Jan 23:59 in Rome');
  assert.equal(await open('natale', '2027-01-06T23:00:00Z'), false, '7 Jan in Rome');
  assert.equal(await open('natale', '2027-07-15T10:00:00Z'), false);
  assert.equal(await open('natale', '2027-12-15T10:00:00Z'), true, 'back the next year');
  assert.equal(await open('natale_guardaroba', '2026-12-19T12:00:00Z'), false);
  assert.equal(await open('natale_guardaroba', '2026-12-20T12:00:00Z'), true);
  assert.equal(await open('musica', '2027-07-15T10:00:00Z'), true);
  assert.equal((await one(db, "select private.content_in_season('natale_dolce', '2027-07-15T10:00:00Z') v")).v, false);
  assert.equal((await one(db, "select private.content_in_season('viaggi_valigia', '2027-07-15T10:00:00Z') v")).v, true);
  for (const t of ['private.content_seasons', 'private.daily_question_pins']) {
    await assert.rejects(h.as(db, h.F, `select count(*) r from ${t}`), /permission denied/, t);
  }
  await assert.rejects(h.as(db, h.F, "select private.season_open('natale', now()) r"), /permission denied/);
});

test('natale: la scheda «Natale» plays five Natale prompts in December, mixing the families, and not in July', async () => {
  const { db } = await world();
  await setClock(db, '2026-12-10T10:00:00Z');
  const state = await start(db, h.F, 'natale');
  assert.equal(state.game_family, 'natale');
  const rows = await items(db, state.id);
  assert.equal(rows.length, 5);
  for (const r of rows) assert.match(r.topic, /^natale_/, r.source_ref);
  assert.ok(new Set(rows.map((r) => r.family)).size >= 3, 'families mixed like Per voi');
  // It spends a round of the day like any game.
  const usage = (await one(db, `select private.game_v2_week_usage('${h.A}', '2026-12-10T10:00:00Z') u`)).u;
  assert.ok(Number(usage.free_used ?? usage.used) >= 1);
  await db.query('delete from public.game_session_sides where session_id = $1', [state.id]);
  await db.query('delete from public.game_session_items where session_id = $1', [state.id]);
  await db.query('delete from public.game_sessions where id = $1', [state.id]);
  await setClock(db, '2027-07-15T10:00:00Z');
  await assert.rejects(start(db, h.F, 'natale'), /out of season/);
  await assert.rejects(start(db, h.F, 'pasqua'), /invalid family/);
});

test('natale: out of season no Natale prompt reaches Gioca or Questo o quello; in season they can', async () => {
  const { db } = await world();
  const count = async (family, at) => (await one(db, `select count(*)::int n from private.game_v2_candidates('${h.A}', $1, $2::timestamptz) c where c.topic like 'natale\\_%'`, [family, at])).n;
  for (const family of ['per_voi', 'ridete', 'quanto_mi_conosci', 'rivivete']) {
    assert.equal(await count(family, '2027-07-15T10:00:00Z'), 0, `${family} in July`);
    assert.ok(await count(family, '2026-12-10T10:00:00Z') > 0, `${family} in December`);
  }
  assert.equal(await count('natale', '2026-12-10T10:00:00Z'), 30, 'the whole pack, only it');
  assert.equal((await one(db, `select count(*)::int n from private.game_v2_candidates('${h.A}', 'natale', '2026-12-10T10:00:00Z') c where c.topic not like 'natale\\_%'`)).n, 0);
  // Questo o quello in July: eight cards, none of Natale.
  await setClock(db, '2027-07-20T10:00:00Z');
  const swipe = await startSwipe(db, h.B);
  const cards = await items(db, swipe.id);
  assert.equal(cards.length, 8);
  assert.ok(cards.every((c) => !/^natale_/.test(c.topic || '')), 'no Natale card in July');
});

test('natale: Play Us picks no Natale prompt out of its season', async () => {
  const { db } = await world();
  await closedToday(db, 'natale');
  try {
    for (let i = 0; i < 3; i++) {
      const inv = await h.as(db, h.F, 'select public.play_us_invite() r');
      const st = await h.as(db, h.B, 'select public.play_us_answer($1::uuid, true) r', [inv.id]);
      const ids = st.items.map((x) => x.id);
      const natale = await one(db, "select count(*)::int n from public.game_v2_catalog where id = any ($1::text[]) and topic like 'natale\\_%'", [ids]);
      assert.equal(natale.n, 0);
      await h.as(db, h.F, 'select public.play_us_abandon($1::uuid) r', [inv.id]);
      await db.query('delete from public.play_us_sessions where id = $1', [inv.id]);
    }
  } finally {
    await db.query("update private.content_seasons set starts_on = '12-01', ends_on = '01-06' where key = 'natale'");
  }
});

test('natale: the question of the day is pinned on the holidays, every year, and never elsewhere', async () => {
  const { db } = await world();
  const q = async (date) => (await one(db, 'select q.question, q.template_id from private.materialize_daily_question($1::date) q', [date]));
  assert.deepEqual(await q('2026-12-24'), { question: 'Cosa ti piace di più della vigilia di Natale?', template_id: 'vicinanza-902' });
  assert.equal((await q('2026-12-31')).template_id, 'ricordi-901');
  assert.equal((await q('2027-01-01')).template_id, 'desideri-903');
  assert.equal((await q('2027-12-25')).template_id, 'noi_adesso-901', 'back the next year');
  const ordinary = await q('2026-12-27');
  assert.ok(!/-9\d\d$/.test(ordinary.template_id), 'an ordinary day keeps the rotation');
  const pinned = await all(db, 'select t.id, t.active, t.question_en from private.daily_question_pins p join public.daily_question_templates t on t.id = p.template_id');
  assert.equal(pinned.length, 9);
  for (const t of pinned) { assert.equal(t.active, false, t.id); assert.ok(t.question_en, t.id); }
  // English for an English reader, through the template as for every day.
  const en = await one(db, `select t.question_en from public.daily_questions q join public.daily_question_templates t on t.id = q.template_id where q.question_date = '2026-12-24'`);
  assert.equal(en.question_en, 'What do you love most about Christmas Eve?');
});

test('natale: the hat and the scarf are in the wardrobe only in their season, and come off by themselves', async () => {
  const { db } = await world();
  const unlocks = async () => (await one(db, `select private.character_unlocks('${h.A}') u`)).u;
  await openToday(db, 'natale_guardaroba');
  assert.ok((await unlocks()).includes('natale') && (await unlocks()).includes('sciarpa_natale'));
  const set = await h.as(db, h.F, "select public.set_my_character_look('natale', 'sciarpa_natale') r");
  assert.equal(set.head, 'natale');
  await h.as(db, h.B, "select public.set_my_character_look('natale', null) r");
  assert.equal((await one(db, 'select private.character_season_tidy() n')).n, 0, 'in season nothing comes off');
  await closedToday(db, 'natale_guardaroba');
  assert.ok(!(await unlocks()).includes('natale'));
  await assert.rejects(h.as(db, h.F, "select public.set_my_character_look('natale', null) r"), /locked/);
  // Something else on the face stays when the hat comes off.
  await db.query(`update public.profiles set character_face = 'macchinetta' where id = '${h.B}'`);
  assert.equal((await one(db, 'select private.character_season_tidy() n')).n, 2);
  const look = await all(db, `select id, character_head, character_face from public.profiles where id in ('${h.F}', '${h.B}') order by id`);
  assert.deepEqual(look.map((r) => [r.character_head, r.character_face]), [[null, null], [null, 'macchinetta']]);
  await assert.rejects(db.query(`update public.profiles set character_head = 'renna' where id = '${h.F}'`), /character_head_check/);
  await assert.rejects(h.as(db, h.F, 'select private.character_season_tidy() r'), /permission denied/);
  await db.query("update private.content_seasons set starts_on = '12-20', ends_on = '01-06' where key = 'natale_guardaroba'");
});
