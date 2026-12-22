// Il pacchetto del mese da almeno 5 carte (Francesco, 22/12/2026): una coppia arrivata a
// fine mese non trova il 1° un pacchetto quasi vuoto. Con meno di 5 carte il mese resta
// nell'album come «empty» col suo numero; chi l'ha già aperto continua a vederlo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_pacchetto_almeno_cinque_carte\.sql$/.test(f));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const lastMonth = async () => (await q("select (date_trunc('month', now() at time zone 'Europe/Rome') - interval '1 month')::date::text d"))[0].d;
// A pack with n cards, already saved: only how many there are matters here.
const pack = async (month, n) => (await q(
  "insert into public.us_mese_pacchi(couple_id, kind, period_start, cards) values ($1, 'mese', $2::date, (select coalesce(jsonb_agg(jsonb_build_object('k', 'numeri', 'src', 'numeri', 'rare', g = $3::int, 'v', jsonb_build_object('thinks', g, 'games', 0, 'questions', 0))), '[]'::jsonb) from generate_series(1, $3::int) g)) returning id",
  [h.A, month, n]))[0].id;
const read = async (who, month) => {
  const r = await h.as(db, who, 'select public.get_carte_v1($1) r', [Number(month.slice(0, 4))]);
  return { slot: r.months.find((m) => m.month === Number(month.slice(5, 7))), waiting: r.waiting.map((w) => w.pack) };
};

test.beforeEach(async () => {
  db = await h.database();
  await q("update public.couples set created_at = date_trunc('month', now()) - interval '5 days' where id = $1", [h.A]);
});
test.afterEach(async () => { await db?.close(); db = null; });

test('the migration is listed, only get_carte_v1, same grants', () => {
  assert.ok(FILE, 'missing supabase/migrations/*_pacchetto_almeno_cinque_carte.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  const sql = fs.readFileSync(path.join(DIR, FILE), 'utf8');
  assert.equal(sql.match(/create or replace function/g).length, 1);
  assert.ok(sql.includes('revoke all on function public.get_carte_v1(int) from public, anon;'));
  assert.ok(sql.includes('grant execute on function public.get_carte_v1(int) to authenticated;'));
  assert.ok(sql.includes("'recap_anno'"), 'the golden pack stays closed until the recap');
});

test('four cards: not offered, the slot says how many; five: offered', async () => {
  const month = await lastMonth();
  const id = await pack(month, 4);
  let r = await read(h.F, month);
  assert.equal(r.slot.state, 'empty');
  assert.equal(r.slot.count, 4);
  assert.deepEqual(r.waiting, []);
  await q('delete from public.us_mese_pacchi where id = $1', [id]);
  const five = await pack(month, 5);
  r = await read(h.F, month);
  assert.equal(r.slot.state, 'closed');
  assert.deepEqual(r.waiting, [five]);
});

test('a small pack I had already opened stays mine to see', async () => {
  const month = await lastMonth();
  const id = await pack(month, 2);
  await h.as(db, h.F, 'select public.apri_pacchetto_v1($1) r', [id]);
  assert.equal((await read(h.F, month)).slot.state, 'opened');
  assert.equal((await read(h.B, month)).slot.state, 'empty');
});
