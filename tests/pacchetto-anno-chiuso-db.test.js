// Il pacchetto d'oro 2026 resta chiuso (grill del recap, D11 e D4, 20/12/2026): il
// pacchetto «anno» non si crea e non si offre finché sul server non c'è l'interruttore
// recap_anno (lo mette la versione col recap, a gennaio). Così l'app di oggi non lo apre
// con le sole carte e la sorpresa resta. Acceso, le carte si scelgono sull'anno intero
// anche a 31 dicembre passato. Una coppia su US da meno di 30 giorni al 31/12 non ha
// il pacchetto di quell'anno: il suo primo recap è gennaio.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_pacchetto_anno_chiuso\.sql$/.test(f));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const joined = (at) => q('update public.couples set created_at = $2::timestamptz where id = $1', [h.A, at]);
const memory = (date, caption) => q(
  "insert into public.moments(couple_id, created_by, storage_path, moment_date, caption) values ($1, $2, $3, $4::date, $5)",
  [h.A, h.F, `c/${h.F}/${date}.webp`, date, caption]);
const ensure = (day) => q('select private.us_mese_ensure($1, $2::date)', [h.A, day]);
const golds = async () => q("select period_start::text p, cards from public.us_mese_pacchi where couple_id = $1 and kind = 'anno'", [h.A]);
const switchOn = () => q("insert into private.feature_launches(feature) values ('recap_anno') on conflict do nothing");

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('the migration is listed and only redefines the two functions', () => {
  assert.ok(FILE, 'missing supabase/migrations/*_pacchetto_anno_chiuso.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  const sql = fs.readFileSync(path.join(DIR, FILE), 'utf8');
  assert.ok(sql.includes('revoke all on function private.us_mese_ensure(uuid, date) from public, anon, authenticated;'));
  assert.ok(sql.includes('revoke all on function public.get_carte_v1(int) from public, anon;'));
  assert.ok(sql.includes('grant execute on function public.get_carte_v1(int) to authenticated;'));
  assert.doesNotMatch(sql, /insert into private\.feature_launches/, 'the switch stays off: the recap turns it on');
});

test('switch off: no golden pack on 31 December nor after, the months go on', async () => {
  await joined('2026-03-10T10:00:00Z');
  await memory('2026-05-02', 'Maggio');
  await ensure('2026-12-31');
  await ensure('2027-01-05');
  assert.deepEqual(await golds(), []);
  assert.equal((await q("select count(*)::int c from public.us_mese_pacchi where couple_id = $1 and kind = 'mese'", [h.A]))[0].c, 10, 'March to December');
});

test('switch off: a golden pack already there is not offered', async () => {
  await joined('2026-03-10T10:00:00Z');
  await memory('2026-05-02', 'Maggio');
  await q("insert into public.us_mese_pacchi(couple_id, kind, period_start, cards) values ($1, 'anno', '2026-01-01', private.us_mese_build($1, '2026-01-01', '2027-01-01'))", [h.A]);
  const r = await h.as(db, h.F, 'select public.get_carte_v1(2026) r');
  assert.equal(r.gold.state, 'future');
  assert.equal(r.gold.pack, null);
  assert.equal(r.waiting.some((w) => w.kind === 'anno'), false);
  await switchOn();
  const on = await h.as(db, h.F, 'select public.get_carte_v1(2026) r');
  assert.equal(on.gold.state, 'closed');
  assert.equal(on.waiting.some((w) => w.kind === 'anno'), true);
});

test('switch on in January: the golden pack of 2026 is made then, from the whole year', async () => {
  await joined('2026-03-10T10:00:00Z');
  await memory('2026-05-02', 'Maggio');
  await memory('2026-12-30', 'Dicembre');
  await ensure('2027-01-02');
  await switchOn();
  await ensure('2027-01-12');
  const g = await golds();
  assert.equal(g.length, 1);
  assert.equal(g[0].p, '2026-01-01');
  assert.ok(g[0].cards.length > 0);
  assert.equal(g[0].cards.at(-1).rare, true);
});

test('30 days on US by 31 December: 1 December yes, 2 December no', async () => {
  await switchOn();
  await joined('2026-12-01T10:00:00Z');
  await memory('2026-12-03', 'Primo');
  await ensure('2027-01-05');
  assert.equal((await golds()).length, 1, 'joined on 1 December: 30 days');
  await q('delete from public.us_mese_pacchi where couple_id = $1', [h.A]);
  await joined('2026-12-02T10:00:00Z');
  await ensure('2027-01-05');
  assert.deepEqual(await golds(), [], 'joined on 2 December: the first recap is January');
  const r = await h.as(db, h.F, 'select public.get_carte_v1(2026) r');
  assert.equal(r.gold.state, 'future');
});
