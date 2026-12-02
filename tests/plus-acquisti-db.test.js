// US Plus, gli acquisti (piano docs/product/2026-12-02-us-plus.md §5.3 e §8,
// ramo 5): gli eventi di RevenueCat tenuti una volta sola, lo stato degli
// store scritto solo dal servizio, «Scade il» per chi ha disdetto.
// Schema completo del repo su PGlite usa e getta: nessun Supabase vero.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_plus_acquisti\.sql$/.test(f));

let db;
const q = async (sql, params) => (await db.query(sql, params)).rows;
const apply = (user, status, { source = 'play', expires = "now() + interval '30 days'", renew = true, sandbox = false } = {}) => h.as(db, null,
  `select public.plus_apply_store_state($1::uuid, $2, 'us_plus:annual', $3, ${expires}, $4, $5)`, [user, source, status, renew, sandbox], 'service_role');
const plusV2 = (user) => h.as(db, user, 'select public.get_plus_v2() r');

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('la migrazione esiste, è nel cutoff e non cancella niente', () => {
  assert.ok(FILE, 'manca supabase/migrations/*_plus_acquisti.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  const sql = fs.readFileSync(path.join(DIR, FILE), 'utf8').replace(/--[^\n]*/g, '');
  assert.doesNotMatch(sql, /\b(truncate|drop\s+table|delete\s+from)\b/i);
});

test('un evento si tiene una volta sola; se il lavoro fallisce si ripete', async () => {
  const claim = (id) => h.as(db, null, `select public.plus_webhook_claim($1, 'RENEWAL', $2, 'PRODUCTION') r`, [id, h.F], 'service_role');
  assert.equal((await claim('evt_1')), true);
  assert.equal((await claim('evt_1')), true, 'non ancora fatto: si può ripetere');
  await h.as(db, null, `select public.plus_webhook_done('evt_1')`, [], 'service_role');
  assert.equal((await claim('evt_1')), false, 'già fatto: niente');
  const [row] = await q(`select type, app_user_id, environment from public.plus_webhook_events where id = 'evt_1'`);
  assert.deepEqual(row, { type: 'RENEWAL', app_user_id: h.F, environment: 'PRODUCTION' });
});

test('acquisto da Play: Plus per tutti e due, chi paga vede che si rinnova', async () => {
  await apply(h.F, 'active');
  const mine = (await plusV2(h.F));
  assert.deepEqual([mine.active, mine.mine, mine.source, mine.status, mine.will_renew], [true, true, 'play', 'active', true]);
  const partner = (await plusV2(h.B));
  assert.deepEqual([partner.active, partner.mine, partner.by, partner.source], [true, false, 'Francesco', undefined]);
});

test('disdetta: Plus resta fino alla scadenza; rimborso e scadenza lo tolgono', async () => {
  await apply(h.F, 'active', { renew: false });
  assert.deepEqual([(await plusV2(h.F)).active, (await plusV2(h.F)).will_renew], [true, false]);
  await apply(h.F, 'refunded');
  assert.equal((await plusV2(h.B)).active, false);
  await apply(h.F, 'active', { source: 'app_store' });
  assert.equal((await plusV2(h.B)).active, true, 'l’App Store vale come Play');
  await apply(h.F, 'expired', { source: 'app_store', expires: "now() - interval '1 day'" });
  assert.equal((await plusV2(h.B)).active, false);
});

test('tolleranza: Plus resta mentre lo store riprova il pagamento', async () => {
  await apply(h.F, 'grace', { expires: "now() + interval '6 days'" });
  const r = (await plusV2(h.F));
  assert.deepEqual([r.active, r.status], [true, 'grace']);
});

test('lo stato degli store lo scrive solo il servizio, mai i regali', async () => {
  await assert.rejects(h.as(db, h.F, `select public.plus_apply_store_state($1::uuid, 'play', 'x', 'active', null, true, false)`, [h.F]), /permission denied/);
  await assert.rejects(h.as(db, h.F, `select public.plus_webhook_claim('x', 'RENEWAL', null, null)`), /permission denied/);
  await assert.rejects(h.as(db, h.F, 'select * from public.plus_webhook_events'), /permission denied/);
  await assert.rejects(apply(h.F, 'active', { source: 'beta' }), /store source required/);
  await assert.rejects(h.as(db, null, `select public.plus_apply_store_state(gen_random_uuid(), 'play', 'x', 'active', null, true, false)`, [], 'service_role'), /unknown user/);
});
