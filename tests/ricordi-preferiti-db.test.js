// Ricordi: Preferiti al posto della Bacheca (founder, 07/12/2026, tavola
// approvata). US no longer pins anything by itself; the couple chooses the
// favourites with a heart (bacheca_preferito_v1): either partner puts or takes
// away, 12 for free, no practical limit with US Plus; what hung before stays.
// Full repo schema in disposable PGlite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_ricordi_preferiti\.sql$/.test(f));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
let n = 0;
const moment = (by, date, caption = null, couple = h.A) => q(
  'insert into public.moments(couple_id, created_by, storage_path, moment_date, caption) values ($1, $2, $3, $4::date, $5) returning id',
  [couple, by, `c/${by}/f${++n}.webp`, date, caption]).then((r) => r[0].id);
const heart = (who, ref, on) => h.as(db, who, 'select public.bacheca_preferito_v1($1, $2) r', [ref, on]);
const board = (who = h.F) => h.as(db, who, 'select public.get_bacheca_v1() r');

test.beforeEach(async () => { db = await h.database(); n = 0; });
test.afterEach(async () => { await db?.close(); db = null; });

test('migration is listed, idempotent; the heart is for the signed-in couple only', async () => {
  assert.ok(FILE, 'missing supabase/migrations/*_ricordi_preferiti.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  const sql = fs.readFileSync(path.join(DIR, FILE), 'utf8');
  assert.match(sql, /revoke all on function public\.bacheca_preferito_v1\(text, boolean\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.bacheca_preferito_v1\(text, boolean\) to authenticated;/);
  assert.match(sql, /security definer set search_path = ''/);
  await db.exec(sql);
  const m = await moment(h.F, '2026-08-10', 'Il mare');
  await assert.rejects(h.as(db, null, 'select public.bacheca_preferito_v1($1, true) r', [`moment:${m}`], 'anon'), /permission denied/);
  assert.equal((await heart(h.U1, `moment:${m}`, true)).status, 'no', 'someone without a couple');
  await assert.rejects(h.as(db, h.F, 'select private.us_bacheca_plan($1, current_date) r', [h.A]), /permission denied/);
});

test('US pins nothing by itself any more; what hung before stays a favourite', async () => {
  const first = await moment(h.F, '2026-04-22', 'Il primo');
  for (let i = 0; i < 5; i += 1) await moment(h.B, `2026-0${5 + i}-12`, `Ricordo ${i}`);
  await q("insert into public.us_bacheca_pins(couple_id, source, source_id, ref_key, reason, item_date) values ($1, 'moment', $2, $3, 'primo', '2026-04-22')", [h.A, first, `moment:${first}`]);
  await q('select private.us_bacheca_plan($1, $2::date)', [h.A, '2026-11-25']);
  await q('select private.us_bacheca_plan($1, $2::date)', [h.A, '2026-11-30']);
  assert.equal(await q('select private.us_bacheca_add($1, $2, $3, $4, $5, $6, $7) r', [h.A, 'traguardo:ricordi:10', 'traguardo', null, 'traguardo', {}, '2026-11-25']).then((r) => r[0].r), false);
  const b = await board();
  assert.deepEqual(b.pins.map((p) => [p.ref_key, p.by_us, p.why.reason]), [[`moment:${first}`, true, 'primo']], 'only the old one, with US\'s why');
  assert.deepEqual([b.limit, b.plus], [12, false]);
  assert.equal((await q('select count(*)::int c from public.us_bacheca_planned'))[0].c, 0, 'no day is planned');
});

test('the heart: either partner puts and takes away; who chose it; never twice; another couple\'s never', async () => {
  const sea = await moment(h.F, '2026-08-10', 'Il mare');
  const ref = `moment:${sea}`;
  assert.deepEqual(await heart(h.B, ref.toUpperCase(), true), { status: 'added', count: 1, limit: 12, plus: false });
  const pin = (await q('select pinned_by, fixed, reason, item_date::text d from public.us_bacheca_pins where ref_key = $1', [ref]))[0];
  assert.deepEqual([pin.pinned_by, pin.fixed, pin.reason, pin.d], [h.B, true, 'scelta', '2026-08-10']);
  const forBea = (await board(h.B)).pins[0], forFra = (await board(h.F)).pins[0];
  assert.deepEqual([forBea.mine, forBea.by_us, forFra.mine, forFra.by_us], [true, false, false, false], '«scelto da te» / «scelto da Beatrice»');
  assert.equal((await heart(h.F, ref, true)).status, 'already');
  assert.deepEqual(await heart(h.F, ref, false), { status: 'removed', count: 0, limit: 12, plus: false }, 'the other partner takes it away');
  assert.equal((await heart(h.F, ref, false)).status, 'none');
  // A banned thing (the old «Non appenderla più») comes back when chosen.
  await q("insert into public.us_bacheca_bans(couple_id, ref_key) values ($1, $2)", [h.A, ref]);
  assert.equal((await heart(h.F, ref, true)).status, 'added');
  assert.equal((await q('select count(*)::int c from public.us_bacheca_bans'))[0].c, 0);
  // Never another couple's memory, never a milestone, never nonsense.
  const other = (await h.create(db, h.U1)).couple_id;
  const theirs = await moment(h.U1, '2026-01-01', 'Loro', other);
  assert.equal((await heart(h.F, `moment:${theirs}`, true)).status, 'no');
  assert.equal((await heart(h.U1, ref, false)).status, 'none', 'another couple cannot take yours away');
  assert.equal((await heart(h.F, 'traguardo:ricordi:10', true)).status, 'no');
  assert.equal((await heart(h.F, 'moment:nonsense', true)).status, 'no');
  assert.equal((await heart(h.F, '', true)).status, 'no');
  // An old milestone among the favourites can be taken away.
  await q("insert into public.us_bacheca_pins(couple_id, source, ref_key, reason, vars, item_date) values ($1, 'traguardo', 'traguardo:ricordi:10', 'traguardo', '{\"what\":\"ricordi\",\"count\":10}', '2026-11-01')", [h.A]);
  assert.equal((await heart(h.B, 'traguardo:ricordi:10', false)).status, 'removed');
});

test('12 for free, then «full»; with US Plus no practical limit; kept letters and answers too', async () => {
  const ids = [];
  for (let i = 0; i < 13; i += 1) ids.push(await moment(i % 2 ? h.B : h.F, `2025-0${1 + (i % 9)}-1${i % 10}`, `R${i}`));
  for (const id of ids.slice(0, 12)) assert.equal((await heart(h.F, `moment:${id}`, true)).status, 'added');
  assert.deepEqual(await heart(h.B, `moment:${ids[12]}`, true), { status: 'full', count: 12, limit: 12, plus: false });
  await q("insert into public.plus_entitlements(user_id, source, product, status) values ($1, 'manuale', 'us_plus_annual', 'active')", [h.B]);
  const plus = await heart(h.B, `moment:${ids[12]}`, true);
  assert.deepEqual([plus.status, plus.count, plus.limit, plus.plus], ['added', 13, 500, true]);
  const item = (await q("insert into public.left_for_you(couple_id, sender_id, recipient_id, kind, body) values ($1, $2, $3, 'text', 'Ti aspetto') returning id", [h.A, h.B, h.F]))[0].id;
  const cc = (await q('insert into public.conserva_contributions(couple_id, source_item_id, source_sender_id, conserved_by) values ($1, $2, $3, $4) returning id', [h.A, item, h.B, h.F]))[0].id;
  assert.equal((await heart(h.F, `conserva:${cc}`, true)).status, 'added');
  const board14 = await board();
  assert.equal(board14.pins.length, 14);
  assert.ok(board14.pins.some((p) => p.source === 'conserva' && p.content.body === 'Ti aspetto'));
});
