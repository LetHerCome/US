// Le feste (founder, 02/12/2026; tavola «Buon anno nuovo», sezione «Le feste»,
// approvata) on the real migration chain in PGlite: the Capodanno hat in the
// wardrobe only in its season and off by itself, the crests with the year
// (Natale: a round of la scheda «Natale» finished in its season; Capodanno:
// both answers to the question of the day between 31/12 and 6/01), seen once
// per person, and the effects that come with the crest and last to 6 January.
// Migration 20261202170607_feste_stemmi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const ROOT = path.resolve(__dirname, '..');
const FILE = '20261202170607_feste_stemmi.sql';
const sql = () => fs.readFileSync(path.join(ROOT, 'supabase/migrations', FILE), 'utf8');
const one = async (db, q, p = []) => (await db.query(q, p)).rows[0];
const all = async (db, q, p = []) => (await db.query(q, p)).rows;
const md = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', month: '2-digit', day: '2-digit' }).format(d).replace('/', '-');
const shift = (days) => md(new Date(Date.now() + days * 86400000));
const openToday = (db, key) => db.query('update private.content_seasons set starts_on = $2, ends_on = $3 where key = $1', [key, shift(-2), shift(2)]);
const closedToday = (db, key) => db.query('update private.content_seasons set starts_on = $2, ends_on = $3 where key = $1', [key, shift(10), shift(20)]);
const reset = (db) => db.exec(`update private.content_seasons set starts_on = '12-01', ends_on = '01-06' where key = 'natale';
  update private.content_seasons set starts_on = '12-31', ends_on = '01-06' where key = 'capodanno';
  update private.content_seasons set starts_on = '12-27', ends_on = '01-06' where key = 'capodanno_guardaroba';`);
const crests = async (db) => (await all(db, `select feast || '_' || year id from private.couple_crests where couple_id = '${h.A}' order by 1`)).map((r) => r.id);

let shared;
async function world() {
  if (shared) return shared;
  const db = await h.database({ until: '20261202165606_contenuti_buon_anno_nuovo.sql' });
  await db.exec(sql());
  const fingerprint = async () => (await one(db, `select md5(string_agg(x, '|' order by x)) h from (
    select s::text x from private.content_seasons s union all select p.prosrc from pg_proc p
     where p.proname in ('character_unlocks', 'set_my_character_look', 'character_season_tidy', 'get_feste_v1', 'see_crest_v1', 'crest_year')) z`)).h;
  const before = await fingerprint();
  await db.exec(sql());
  shared = { db, before, again: await fingerprint() };
  return shared;
}
test.after(async () => { if (shared) await shared.db.close(); });

test('feste: the migration re-applies without changing anything; the tables are closed', async () => {
  const { db, before, again } = await world();
  assert.equal(again, before);
  for (const t of ['private.couple_crests', 'private.couple_crest_views']) {
    await assert.rejects(h.as(db, h.F, `select count(*) r from ${t}`), /permission denied/, t);
  }
  const open = async (key, at) => (await one(db, 'select private.season_open($1, $2::timestamptz) v', [key, at])).v;
  assert.equal(await open('capodanno', '2026-12-30T12:00:00Z'), false);
  assert.equal(await open('capodanno', '2026-12-31T12:00:00Z'), true);
  assert.equal(await open('capodanno', '2027-01-06T12:00:00Z'), true);
  assert.equal(await open('capodanno_guardaroba', '2026-12-26T12:00:00Z'), false);
  assert.equal(await open('capodanno_guardaroba', '2026-12-27T12:00:00Z'), true);
  assert.equal((await one(db, "select private.crest_year('natale', '2027-01-03') y")).y, 2026);
  assert.equal((await one(db, "select private.crest_year('natale', '2026-12-10') y")).y, 2026);
  assert.equal((await one(db, "select private.crest_year('capodanno', '2026-12-31') y")).y, 2027);
  assert.equal((await one(db, "select private.crest_year('capodanno', '2027-01-05') y")).y, 2027);
});

test('feste: the Capodanno hat is in the wardrobe only in its season and comes off by itself', async () => {
  const { db } = await world();
  const unlocks = async () => (await one(db, `select private.character_unlocks('${h.A}') u`)).u;
  await openToday(db, 'capodanno_guardaroba');
  await closedToday(db, 'natale_guardaroba');
  assert.ok((await unlocks()).includes('capodanno'));
  assert.equal((await h.as(db, h.F, "select public.set_my_character_look('capodanno', null) r")).head, 'capodanno');
  assert.equal((await one(db, 'select private.character_season_tidy() n')).n, 0, 'in season nothing comes off');
  await closedToday(db, 'capodanno_guardaroba');
  assert.ok(!(await unlocks()).includes('capodanno'));
  await assert.rejects(h.as(db, h.F, "select public.set_my_character_look('capodanno', null) r"), /locked/);
  assert.equal((await one(db, 'select private.character_season_tidy() n')).n, 1);
  assert.equal((await one(db, `select character_head from public.profiles where id = '${h.F}'`)).character_head, null);
  // The Natale pair still follows its own season.
  await openToday(db, 'natale_guardaroba');
  await h.as(db, h.B, "select public.set_my_character_look('natale', 'sciarpa_natale') r");
  assert.equal((await one(db, 'select private.character_season_tidy() n')).n, 0, 'the Natale pair is in season');
  await db.query("update private.content_seasons set starts_on = '12-20', ends_on = '01-06' where key = 'natale_guardaroba'");
  await reset(db);
});

test('feste: the Natale crest comes with a Natale round finished in its season, once, with the year of that December', async () => {
  const { db } = await world();
  const round = async (family, done) => {
    const r = await one(db, `insert into public.game_sessions (couple_id, game_family, content_source, started_by_role, create_request_id, engine_version, started_at)
      values ('${h.A}', $1, 'curated', 'francesco', gen_random_uuid(), 2, $2::timestamptz - interval '1 hour') returning id`, [family, done]);
    await db.query('update public.game_sessions set completed_at = $2 where id = $1', [r.id, done]);
  };
  await round('ridete', '2026-12-10T10:00:00Z');
  assert.deepEqual(await crests(db), [], 'another game gives nothing');
  await round('natale', '2027-01-08T10:00:00Z');
  assert.deepEqual(await crests(db), [], 'finished out of its season');
  await round('natale', '2027-01-03T10:00:00Z');
  assert.deepEqual(await crests(db), ['natale_2026']);
  await round('natale', '2026-12-20T10:00:00Z');
  assert.deepEqual(await crests(db), ['natale_2026'], 'once a year');
});

test('feste: the Capodanno crest comes when both answer the question of a day between 31/12 and 6/01', async () => {
  const { db } = await world();
  const day = async (date) => (await one(db, "insert into public.daily_questions (question_date, question) values ($1, 'Una domanda?') returning id", [date])).id;
  const answer = (q, user) => db.query('insert into public.daily_answers (question_id, user_id, couple_id, answer) values ($1, $2, $3, $4)', [q, user, h.A, 'Sì']);
  const late = await day('2027-01-07');
  await answer(late, h.F); await answer(late, h.B);
  assert.deepEqual(await crests(db), ['natale_2026'], '7 January is too late');
  const eve = await day('2026-12-31');
  await answer(eve, h.F);
  assert.deepEqual(await crests(db), ['natale_2026'], 'one answer is not enough');
  await answer(eve, h.B);
  assert.deepEqual(await crests(db), ['capodanno_2027', 'natale_2026']);
});

test('feste: get_feste_v1 lists the crests, the moment is seen once per person, and the effects follow crest and season', async () => {
  const { db } = await world();
  const feste = (user) => h.as(db, user, 'select public.get_feste_v1() r');
  // Out of every season (by the real clock): the crests stay, no effect.
  await closedToday(db, 'natale'); await closedToday(db, 'capodanno');
  let f = await feste(h.F);
  assert.deepEqual(f.crests.map((c) => [c.id, c.feast, c.year, c.seen]).sort(), [['capodanno_2027', 'capodanno', 2027, false], ['natale_2026', 'natale', 2026, false]]);
  assert.deepEqual(f.effects, { lucine: false, fuochi: false });
  assert.equal(await h.as(db, h.F, "select public.see_crest_v1('natale_2026') r"), true);
  assert.equal(await h.as(db, h.F, "select public.see_crest_v1('natale_2026') r"), true, 'idempotent');
  assert.equal(await h.as(db, h.F, "select public.see_crest_v1('natale_1999') r"), false);
  await assert.rejects(h.as(db, h.F, "select public.see_crest_v1('pasqua_2027') r"), /invalid crest/);
  f = await feste(h.F);
  assert.equal(f.crests.find((c) => c.id === 'natale_2026').seen, true);
  assert.equal((await feste(h.B)).crests.find((c) => c.id === 'natale_2026').seen, false, 'each person sees the moment');
  // In season the effects need this season's crest: give the couple the crests of today's season.
  await openToday(db, 'natale'); await openToday(db, 'capodanno');
  await db.query(`insert into private.couple_crests (couple_id, feast, year) values
    ('${h.A}', 'natale', private.crest_year('natale', (now() at time zone 'Europe/Rome')::date)),
    ('${h.A}', 'capodanno', private.crest_year('capodanno', (now() at time zone 'Europe/Rome')::date)) on conflict do nothing`);
  f = await feste(h.B);
  assert.deepEqual(f.effects, { lucine: true, fuochi: true });
  assert.ok(f.until, 'the last day of the feasts');
  await db.query(`delete from private.couple_crests where couple_id = '${h.A}' and feast = 'capodanno' and year = private.crest_year('capodanno', (now() at time zone 'Europe/Rome')::date) and year <> 2027`);
  await closedToday(db, 'capodanno');
  assert.deepEqual((await feste(h.B)).effects, { lucine: true, fuochi: false });
  // Someone without a couple gets nothing.
  assert.deepEqual((await feste(h.U3)).crests, []);
  await reset(db);
});
