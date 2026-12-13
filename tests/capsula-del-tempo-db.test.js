// Capsula del tempo (founder, 13/12/2026): inside Lasciato per te, «Da aprire
// il…». The day is kept at 9:00 Rome; until then whoever receives it knows it is
// there (left_for_you_capsules: when and from whom, never what) but cannot read
// the row nor its photo, voice or video, cannot mark it seen nor keep it. On the
// day everything is as a normal Lasciato per te. Full repo schema in disposable PGlite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_capsula_del_tempo\.sql$/.test(f));
const A = h.A, F = h.F, B = h.B;

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const leave = (user, cols) => {
  const keys = Object.keys(cols);
  return h.as(db, user, `insert into public.left_for_you(couple_id, sender_id, recipient_id, ${keys.join(',')})
    values ($1, auth.uid(), $2, ${keys.map((_, i) => `$${i + 3}`).join(',')}) returning id r`,
    [A, user === F ? B : F, ...Object.values(cols)]);
};
const rome = async (id) => (await q(`select to_char(opens_at at time zone 'Europe/Rome', 'YYYY-MM-DD HH24:MI') t from public.left_for_you where id = $1`, [id]))[0].t;
const inDays = async (n) => (await q(`select to_char((now() at time zone 'Europe/Rome')::date + $1::int, 'YYYY-MM-DD') d`, [n]))[0].d;
const seesRow = async (user, id) => Number((await h.as(db, user, 'select count(*)::int r from public.left_for_you where id = $1', [id])));
// Time passes: the day comes (service role only moves it, as in production the clock does).
const arrive = (id) => {
  assert.match(id, /^[0-9a-f-]{36}$/);
  return db.exec(`alter table public.left_for_you disable trigger user; update public.left_for_you set opens_at = now() - interval '1 minute' where id = '${id}'; alter table public.left_for_you enable trigger user`);
};

test.beforeEach(async () => {
  db = await h.database();
  await q('grant select, insert on storage.objects to authenticated');
});
test.afterEach(async () => { await db?.close(); db = null; });

test('migration exists, is listed in the cutoff and says staging only', () => {
  assert.ok(FILE, 'missing supabase/migrations/*_capsula_del_tempo.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(ROOT, 'supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  assert.match(fs.readFileSync(path.join(DIR, FILE), 'utf8'), /STAGING ONLY/);
});

test('the day is kept at 9:00 in Rome, whatever hour the phone sent', async () => {
  const day = await inDays(12);
  const id = await leave(F, { kind: 'text', body: 'Aprila a Natale ♡', opens_at: `${day}T22:47:00+01:00` });
  assert.equal(await rome(id), `${day} 09:00`);
  // A plain Lasciato per te stays as it was.
  const plain = await leave(F, { kind: 'text', body: 'ciao' });
  assert.equal((await q('select opens_at from public.left_for_you where id = $1', [plain]))[0].opens_at, null);
});

test('a day already gone, today after 9 or more than a year away is refused', async () => {
  const past = await inDays(-1);
  await assert.rejects(leave(F, { kind: 'text', body: 'x', opens_at: `${past}T12:00:00+01:00` }), /capsule_day_invalid/);
  await assert.rejects(leave(F, { kind: 'text', body: 'x', opens_at: `${await inDays(400)}T12:00:00+01:00` }), /capsule_day_invalid/);
  assert.ok(await leave(F, { kind: 'text', body: 'x', opens_at: `${await inDays(1)}T12:00:00+01:00` }));
});

test('until the day she knows it is there, from whom and when; never what', async () => {
  const id = await leave(F, { kind: 'text', body: 'segreto', opens_at: `${await inDays(5)}T09:00:00+01:00` });
  assert.equal(await seesRow(B, id), 0, 'the row (body, media) is hidden from her');
  assert.equal(await seesRow(F, id), 1, 'he sees his own');
  const list = await h.as(db, B, 'select public.left_for_you_capsules() r');
  assert.equal(list.length, 1);
  assert.deepEqual(Object.keys(list[0]).sort(), ['created_at', 'id', 'opens_at', 'sender_id']);
  assert.equal(list[0].id, id);
  assert.equal(list[0].sender_id, F);
  assert.equal((await h.as(db, F, 'select public.left_for_you_capsules() r')).length, 0, 'his own are not waiting for him');
  await assert.rejects(h.as(db, B, 'select public.mark_left_item_seen($1) r', [id]));
  await assert.rejects(h.as(db, B, 'select public.conserve_left_for_you($1) r', [id]));
});

test('on the day it is a normal Lasciato per te: she reads it, opens it, keeps it', async () => {
  const id = await leave(F, { kind: 'text', body: 'buon Natale', opens_at: `${await inDays(3)}T09:00:00+01:00` });
  await arrive(id);
  assert.equal(await seesRow(B, id), 1);
  assert.equal((await h.as(db, B, 'select public.left_for_you_capsules() r')).length, 0);
  assert.equal((await h.as(db, B, 'select public.mark_left_item_seen($1) r', [id])).status, 'seen');
  assert.equal((await h.as(db, B, 'select public.conserve_left_for_you($1) r', [id])).status, 'created');
});

test('a sealed photo: only a capsule- file, hidden from her until the day', async () => {
  const day = `${await inDays(4)}T09:00:00+01:00`;
  const file = `${A}/${F}/left/capsule-1-x.jpg`;
  await h.as(db, F, "insert into storage.objects(bucket_id,name,owner_id) values('us-media',$1,auth.uid()::text) returning 1 r", [file]);
  // A capsule photo with an ordinary name would be readable before the day.
  await assert.rejects(leave(F, { kind: 'photo', media_path: `${A}/${F}/left/1-y.jpg`, opens_at: day }), /capsule_media_name/);
  const id = await leave(F, { kind: 'photo', media_path: file, opens_at: day });
  const sees = (u) => h.as(db, u, "select count(*)::int r from storage.objects where bucket_id='us-media' and name = $1", [file]);
  assert.equal(await sees(B), 0, 'she cannot sign or list it');
  assert.equal(await sees(F), 1, 'he can');
  await arrive(id);
  assert.equal(await sees(B), 1, 'on the day she can');
  // The other photos of the couple are unchanged.
  const other = `${A}/${F}/left/2-z.jpg`;
  await h.as(db, F, "insert into storage.objects(bucket_id,name,owner_id) values('us-media',$1,auth.uid()::text) returning 1 r", [other]);
  assert.equal(await h.as(db, B, "select count(*)::int r from storage.objects where name = $1", [other]), 1);
});

test('a capsule- file without its capsule row stays his alone', async () => {
  const file = `${A}/${F}/left/capsule-9-orphan.jpg`;
  await h.as(db, F, "insert into storage.objects(bucket_id,name,owner_id) values('us-media',$1,auth.uid()::text) returning 1 r", [file]);
  assert.equal(await h.as(db, B, "select count(*)::int r from storage.objects where name = $1", [file]), 0);
});

test('the service role (push worker) still reads every row', async () => {
  const id = await leave(F, { kind: 'text', body: 'x', opens_at: `${await inDays(2)}T09:00:00+01:00` });
  const rows = await h.as(db, null, 'select id, opens_at from public.left_for_you where id = $1', [id], 'service_role');
  assert.equal(rows.length, 1);
  assert.ok(rows[0].opens_at);
});
