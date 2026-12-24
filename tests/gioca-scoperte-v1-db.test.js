// Gioca: «ne avete scoperte 12 su 84» (founder, 18/12/2026: the rounds draw new questions
// every time, and the cards must say so). get_game_discovery_v1 counts, per game, the
// questions of the catalog the couple can play and how many of them its rounds have drawn.
// Counts only, never a text. Full repo schema in disposable PGlite; nothing here touches a
// real Supabase project.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_gioca_scoperte_v1\.sql$/.test(f));
const THU = '2026-11-05T09:00:00Z';

let db;
const setClock = (iso) => db.exec(`create or replace function private.game_v2_clock() returns timestamptz
  language sql stable set search_path = '' as $$ select '${iso}'::timestamptz $$;`);
const discovery = (user) => h.as(db, user, 'select public.get_game_discovery_v1() r');
const start = (user, family) => h.as(db, user, 'select public.start_game_round($1::text,$2::uuid) r', [family, randomUUID()]);
const startSwipe = (user) => h.as(db, user, 'select public.start_swipe_round($1::uuid) r', [randomUUID()]);
const offered = async (family) => Number((await db.query(
  "select count(*) n from public.game_v2_catalog where active and family = $1 and not coalesce(plus, false) and private.content_in_season(topic, private.game_v2_clock())", [family])).rows[0].n);

test.beforeEach(async () => { db = await h.database(); await setClock(THU); });
test.afterEach(async () => { await db?.close(); db = null; });

test('migration exists, is listed, defines one read-only SECURITY DEFINER function for authenticated', async () => {
  assert.ok(FILE, 'missing supabase/migrations/*_gioca_scoperte_v1.sql');
  const sql = fs.readFileSync(path.join(DIR, FILE), 'utf8').replace(/--[^\n]*/g, '');
  const cutoff = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  assert.doesNotMatch(sql, /\b(drop|truncate|delete\s+from|alter\s+table|create\s+table|insert\s+into|update\s+public\.)/i, 'no schema or row change');
  assert.doesNotMatch(sql, /answer_text|question_text/, 'never reads a text');
  assert.match(sql, /security definer\s+set search_path to ''/);
  assert.match(sql, /revoke all on function public\.get_game_discovery_v1\(\) from public, anon, authenticated, service_role;/);
  assert.match(sql, /grant execute on function public\.get_game_discovery_v1\(\) to authenticated;/);
  const fn = (await db.query("select p.prosecdef, p.provolatile, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'get_game_discovery_v1'")).rows[0];
  assert.equal(fn.prosecdef, true);
  assert.equal(fn.provolatile, 's');
  assert.deepEqual(fn.proconfig, ['search_path=""']);
});

test('only a couple member can read it; anon and people without a couple are refused', async () => {
  await assert.rejects(h.as(db, h.ANON, 'select public.get_game_discovery_v1() r', [], 'anon'), /permission denied/);
  await assert.rejects(discovery(h.U1), (e) => e.code === '42501');
  await assert.rejects(discovery(null), (e) => e.code === '42501');
});

test('a new couple: every game at 0, the totals are the free questions in season', async () => {
  const r = await discovery(h.F);
  for (const family of ['scopritevi', 'confrontatevi', 'ridete', 'quanto_mi_conosci', 'rivivete']) {
    assert.ok(r.families[family], `${family} is counted`);
    assert.equal(r.families[family].seen, 0);
    assert.equal(r.families[family].total, await offered(family), `${family}: the free ones in season`);
    assert.ok(r.families[family].total >= 10);
  }
  assert.equal(r.swipe.seen, 0);
  assert.ok(r.swipe.total >= 20, `Questo o quello has its cards (${r.swipe.total})`);
});

test('a round draws its questions: they count for both phones, once, never above the total', async () => {
  const round = await start(h.F, 'scopritevi');
  const drawn = Number((await db.query("select count(distinct source_ref) n from public.game_session_items where session_id = $1 and source_ref in (select id from public.game_v2_catalog where family = 'scopritevi')", [round.id])).rows[0].n);
  assert.ok(drawn >= 1, `the round drew curated questions (${drawn})`);
  const f = await discovery(h.F), b = await discovery(h.B);
  assert.equal(f.families.scopritevi.seen, drawn, 'the round counts even before it is finished');
  assert.deepEqual(b, f, 'the same for both phones');
  assert.equal(f.families.ridete.seen, 0, 'the other games stay where they were');
  const swipe = await startSwipe(h.B);
  const cards = Number((await db.query("select count(distinct source_ref) n from public.game_session_items where session_id = $1 and source_ref like 'swipe:%'", [swipe.id])).rows[0].n);
  const after = await discovery(h.F);
  assert.equal(after.swipe.seen, cards, `Questo o quello: ${cards} cards drawn`);
  for (const g of [...Object.values(after.families), after.swipe]) assert.ok(g.seen <= g.total);
});

test('US Plus: the Plus questions join the totals only with Plus', async () => {
  const free = await discovery(h.F);
  const plusIds = Number((await db.query("select count(*) n from public.game_v2_catalog where active and plus and family = 'scopritevi' and private.content_in_season(topic, private.game_v2_clock())")).rows[0].n);
  await db.exec(`create or replace function private.couple_has_plus(p_couple uuid, at_time timestamptz default now()) returns boolean
    language sql stable set search_path = '' as $$ select true $$;`);
  const plus = await discovery(h.F);
  assert.equal(plus.families.scopritevi.total, free.families.scopritevi.total + plusIds);
  assert.ok(plus.swipe.total >= free.swipe.total);
});
