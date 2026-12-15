// US Plus, i limiti sul server (piano docs/product/2026-12-02-us-plus.md §8,
// ramo 1; decisioni del grill del 02/12/2026 in docs/DECISIONS.md).
// - Gioca: 3 partite nuove al giorno senza Plus; con Plus «senza limite» con
//   un tetto invisibile di 30. L'app installata (1.6) legge ancora limit /
//   free_limit e disegna un gettone per unità: per lei il limite resta 3,
//   così non disegna 30 cuori; il server decide con free_available.
// - Play Us: 1 partita al giorno senza Plus, 3 con Plus.
// - Due interruttori: dove si vende (Android, iOS) e quando le quote nuove
//   bloccano (solo se si vende su tutti e due). I colori seguono le quote.
// - get_plus_v2(): un'unica lettura di Plus e delle quote.
// Schema completo del repo su PGlite usa e getta: nessun Supabase vero.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_plus_limiti_v1\.sql$/.test(f));

// Giovedì 5 novembre 2026, CET: il giorno di Roma finisce alle 23:00Z.
const THU = '2026-11-05T09:00:00Z';
const THU_START = '2026-11-04T23:00:00Z';

let db;
const setClock = (iso) => db.exec(`create or replace function private.game_v2_clock() returns timestamptz
  language sql stable set search_path = '' as $$ select '${iso}'::timestamptz $$;`);
const grant = (user, over = {}) => db.query(
  `insert into public.plus_entitlements(user_id, source, product, status, expires_at) values ($1, $2, $3, $4, $5)`,
  [user, over.source || 'manuale', over.product || 'us_plus_annual', over.status || 'active', over.expires_at ?? null]);
const flag = (key, on = true) => db.query(
  `insert into public.app_flags(key, enabled) values ($1, $2) on conflict (key) do update set enabled = excluded.enabled`, [key, on]);
const start = (user, family = 'ridete') => h.as(db, user, 'select public.start_game_round($1::text,$2::uuid) r', [family, randomUUID()]);
const home = (user) => h.as(db, user, 'select public.get_game_v2_home() r');
const plusV2 = (user) => h.as(db, user, 'select public.get_plus_v2() r');
const refused = (e) => e.code === 'P0001' && /weekly allowance exhausted/.test(e.message) && e.detail === 'resets_on=2026-11-06';
// Partite di oggi già finite, scritte direttamente: il budget conta le righe.
const playedToday = (n) => db.query(
  `insert into public.game_sessions (couple_id, game_family, content_source, started_by_role, create_request_id, started_at, completed_at, engine_version)
   select $1, 'ridete', 'curated', 'francesco', gen_random_uuid(), $2::timestamptz + (g || ' minutes')::interval, $2::timestamptz + (g || ' minutes')::interval, 2
   from generate_series(1, $3::int) g`, [h.A, THU_START, n]);
// Partite di Play Us di oggi già spese (finite).
const playUsSpent = (n) => db.query(
  `insert into public.play_us_sessions (couple_id, day, invited_by, status, step, spent, seed, invite_expires_at)
   select $1, private.play_us_today(), $2, 'done', 8, true, g, now() - interval '1 hour'
   from generate_series(1, $3::int) g`, [h.A, h.F, n]);
const playUsToday = (user) => h.as(db, user, 'select public.play_us_today() r');
const playUsInvite = (user) => h.as(db, user, 'select public.play_us_invite() r');

test.beforeEach(async () => { db = await h.database(); await setClock(THU); });
test.afterEach(async () => { await db?.close(); db = null; });

test('la migrazione esiste, è nel cutoff e non tocca le righe delle coppie', () => {
  assert.ok(FILE, 'manca supabase/migrations/*_plus_limiti_v1.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  const sql = fs.readFileSync(path.join(DIR, FILE), 'utf8').replace(/--[^\n]*/g, '');
  assert.doesNotMatch(sql, /\b(truncate|drop\s+table|update\s+public\.(?!app_flags))/i);
  assert.match(sql, /grant execute on function public\.get_plus_v2\(\) to authenticated;/);
  assert.match(sql, /revoke all on function public\.get_plus_v2\(\) from public, anon/);
});

// --- Gioca -----------------------------------------------------------------

test('Gioca senza Plus: tre al giorno, la quarta rifiutata col messaggio di prima', async () => {
  await playedToday(3);
  await assert.rejects(start(h.F), refused);
  const a = (await home(h.F)).allowance;
  assert.deepEqual([a.used, a.limit, a.free_available, a.plus], [3, 3, false, false]);
});

test('Gioca con Plus: oltre le tre, fino al tetto invisibile di 30', async () => {
  await grant(h.F);
  await playedToday(3);
  const four = await start(h.B);
  assert.equal(four.resumed, false, 'la quarta parte');
  await db.query(`update public.game_sessions set completed_at = started_at where completed_at is null`);
  const a = (await home(h.F)).allowance;
  // L'app installata legge limit/free_limit: resta 3, così non disegna 30 gettoni.
  assert.deepEqual([a.limit, a.free_limit, a.used, a.free_available, a.plus], [3, 3, 3, true, true]);
  assert.equal(a.day_used, 4, 'il conto vero per l\'app nuova');
  await playedToday(26);
  await assert.rejects(start(h.F), refused, 'la trentunesima no, con lo stesso errore');
});

test('Gioca: Plus in grace vale, Plus scaduto o rimborsato no', async () => {
  await playedToday(3);
  await grant(h.F, { status: 'grace', expires_at: '2026-11-08T00:00:00Z' });
  assert.equal((await start(h.F)).resumed, false, 'grace non scaduta');
  await db.query(`update public.game_sessions set completed_at = started_at where completed_at is null`);
  await db.query(`update public.plus_entitlements set status = 'active', expires_at = '2026-11-05T08:00:00Z'`);
  await assert.rejects(start(h.F), refused, 'scaduto un\'ora prima, sull\'orologio del server');
  await db.query(`update public.plus_entitlements set status = 'refunded', expires_at = null`);
  await assert.rejects(start(h.F), refused, 'rimborsato');
});

test('Gioca: paga Beatrice, vale per Francesco; chiusa la coppia, lui lo perde subito', async () => {
  await grant(h.B);
  await playedToday(3);
  assert.equal((await start(h.F)).resumed, false);
  await db.query(`update public.game_sessions set completed_at = started_at where completed_at is null`);
  await db.query(`update public.profiles set couple_id = null where id = $1`, [h.B]);
  await assert.rejects(start(h.F), refused);
});

// --- Play Us ---------------------------------------------------------------

test('Play Us senza Plus: una al giorno, poi «played today» come prima', async () => {
  await playUsSpent(1);
  const t = await playUsToday(h.F);
  assert.deepEqual([t.limit, t.spent_today, t.can_invite], [1, 1, false]);
  await assert.rejects(playUsInvite(h.F), /played today/);
});

test('Play Us con Plus: tre al giorno, la quarta no', async () => {
  await grant(h.B);
  await playUsSpent(2);
  const t = await playUsToday(h.F);
  assert.deepEqual([t.limit, t.spent_today, t.can_invite], [3, 2, true]);
  const inv = await playUsInvite(h.F);
  assert.equal(inv.status, 'invited');
  await db.query(`update public.play_us_sessions set status = 'done', step = 8, spent = true where id = $1`, [inv.id]);
  assert.equal((await playUsToday(h.B)).can_invite, false);
  await assert.rejects(playUsInvite(h.B), /played today/);
});

// --- Interruttori ------------------------------------------------------------

test('interruttori: tutto spento all\'inizio; le quote partono solo con la vendita su tutti e due', async () => {
  const sale = async () => (await db.query(`select private.plus_sale() s, private.plus_quotas_on() q, private.plus_on_sale() c`)).rows[0];
  assert.deepEqual(await sale(), { s: { android: false, ios: false }, q: false, c: false });
  await flag('plus_on_sale_android');
  await flag('plus_quotas_on');
  assert.deepEqual(await sale(), { s: { android: true, ios: false }, q: false, c: false }, 'iPhone non vende ancora: niente muri');
  await flag('plus_on_sale_ios');
  assert.deepEqual(await sale(), { s: { android: true, ios: true }, q: true, c: true });
  await flag('plus_quotas_on', false);
  assert.equal((await sale()).q, false, 'l\'interruttore delle quote resta a sé');
  const old = await db.query(`select count(*)::int n from public.app_flags where key = 'plus_on_sale'`);
  assert.equal(old.rows[0].n, 0, 'il vecchio interruttore unico non c\'è più');
});

test('i colori seguono le quote: liberi finché Plus non si compra su Android e iPhone', async () => {
  const setColor = (user, color) => h.as(db, user, 'select public.set_my_color($1) r', [color]);
  await flag('plus_on_sale_android');
  assert.deepEqual(await setColor(h.F, 'salvia'), { color: 'salvia' }, 'solo Android: ancora libero');
  await flag('plus_on_sale_ios');
  await flag('plus_quotas_on');
  await assert.rejects(setColor(h.F, 'pesca'), /plus required/);
});

// --- get_plus_v2 -------------------------------------------------------------

test('get_plus_v2 senza Plus: stato, vendita spenta e quote di oggi', async () => {
  await playedToday(2);
  await playUsSpent(1);
  const p = await plusV2(h.F);
  assert.equal(p.active, false);
  assert.equal(p.by, null);
  assert.equal(p.mine, false);
  assert.deepEqual(p.sale, { android: false, ios: false });
  assert.equal(p.quotas_on, false);
  assert.deepEqual(p.quotas.gioca, { used: 2, limit: 3, resets_on: '2026-11-06' });
  assert.deepEqual([p.quotas.play_us.used, p.quotas.play_us.limit], [1, 1]);
  assert.match(p.quotas.play_us.resets_on, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(p.quotas.bacheca, { used: 0, limit: 12 });
});

test('get_plus_v2 con Plus: chi paga, quando scade, quote senza limite visibile', async () => {
  await grant(h.B, { source: 'play', status: 'active', expires_at: '2027-11-05T00:00:00Z' });
  await playedToday(4);
  const forF = await plusV2(h.F);
  assert.deepEqual([forF.active, forF.by, forF.mine], [true, 'Beatrice', false]);
  assert.equal(forF.status, undefined, 'l\'altra persona non vede i dettagli dell\'abbonamento');
  assert.deepEqual(forF.quotas.gioca, { used: 4, limit: null, resets_on: '2026-11-06' });
  assert.equal(forF.quotas.play_us.limit, 3);
  assert.equal(forF.quotas.bacheca.limit, null);
  const forB = await plusV2(h.B);
  assert.deepEqual([forB.mine, forB.source, forB.status, forB.expires_at], [true, 'play', 'active', '2027-11-05T00:00:00+00:00']);
});

test('get_plus_v2: solo per chi è in una coppia', async () => {
  await assert.rejects(plusV2(h.U1), /authentication required|not a couple member/);
  await assert.rejects(h.as(db, h.F, 'select public.get_plus_v2() r', [], 'anon'), /permission denied/);
});
