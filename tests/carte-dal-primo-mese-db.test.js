// Le vostre carte dal primo mese su US (grill del recap, D5, 20/12/2026): l'album di un
// anno non ha più le caselle «prima di voi» (i mesi prima dell'arrivo su US) e dice da
// quando la coppia sta insieme (couples.started_on) e da quando è su US (created_at).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_carte_dal_primo_mese\.sql$/.test(f));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('the migration is listed and keeps the grants of get_carte_v1', () => {
  assert.ok(FILE, 'missing supabase/migrations/*_carte_dal_primo_mese.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  const sql = fs.readFileSync(path.join(DIR, FILE), 'utf8');
  assert.ok(sql.includes('revoke all on function public.get_carte_v1(int) from public, anon;'));
  assert.ok(sql.includes('grant execute on function public.get_carte_v1(int) to authenticated;'));
  assert.ok(sql.includes("'recap_anno'"), 'the golden pack stays closed until the recap');
});

test('the first year starts with the first month on US; the dates of the couple come along', async () => {
  const year = Number((await q("select extract(year from now() at time zone 'Europe/Rome')::int y"))[0].y);
  await q("update public.couples set created_at = make_timestamptz($2, 1, 15, 10, 0, 0, 'Europe/Rome'), started_on = '2015-10-10' where id = $1", [h.A, year]);
  const r = await h.as(db, h.F, 'select public.get_carte_v1() r');
  assert.equal(r.year, year);
  assert.equal(r.months.some((m) => m.state === 'before'), false, 'no «prima di voi»');
  assert.equal(r.months[0].month, 1);
  assert.equal(r.started_on, '2015-10-10');
  assert.equal(r.joined_on, `${year}-01-15`);
  await q("update public.couples set created_at = make_timestamptz($2 - 1, 10, 15, 10, 0, 0, 'Europe/Rome') where id = $1", [h.A, year]);
  const first = await h.as(db, h.F, 'select public.get_carte_v1($1) r', [year - 1]);
  assert.deepEqual(first.months.map((m) => m.month), [10, 11, 12], 'the year they arrived: from October');
  assert.equal(first.months.some((m) => m.state === 'before'), false);
  const now = await h.as(db, h.F, 'select public.get_carte_v1() r');
  assert.equal(now.months.length, 12, 'a whole year after');
});
