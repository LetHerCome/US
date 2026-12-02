// US Plus, le quote nuove (piano docs/product/2026-12-02-us-plus.md §8, ramo 2;
// decisioni 15–17 del 02/12/2026 in docs/DECISIONS.md).
// - Lasciato per te: il testo resta libero; 10 cose al mese per persona con
//   foto, vocale, video o musica (mese di Roma); con Plus senza limite.
// - Ricordi: 40 foto per coppia in totale (copertine e album); le foto dei
//   ricordi di Play Us non contano; quelle oltre restano; cancellare libera.
// - Bloccano solo con plus_quotas_on (Plus in vendita su Android e iOS);
//   prima si contano soltanto, per i contatori dell'app.
// Schema completo del repo su PGlite usa e getta: nessun Supabase vero.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_plus_quote_nuove\.sql$/.test(f));
const C2 = '22222222-2222-4222-8222-222222222222';

let db;
const quotasOn = (on = true) => db.query(
  `update public.app_flags set enabled = $1 where key in ('plus_on_sale_android', 'plus_on_sale_ios', 'plus_quotas_on')`, [on]);
const grant = (user) => db.query(
  `insert into public.plus_entitlements(user_id, source, product, status) values ($1, 'manuale', 'us_plus_annual', 'active')`, [user]);
const other = (user) => (user === h.F ? h.B : h.F);
const leave = (user, kind, extra = {}) => {
  const media = kind === 'music' ? 'https://open.spotify.com/track/x' : kind === 'text' ? null : `${h.A}/${user}/left/${randomUUID()}.webp`;
  const row = { couple_id: h.A, sender_id: user, recipient_id: other(user), kind, body: kind === 'text' ? 'Ti amo' : null, media_path: media, ...extra };
  const cols = Object.keys(row);
  return h.as(db, user, `insert into public.left_for_you (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')}) returning id`, Object.values(row));
};
const leaveMany = async (user, n, kind = 'photo') => { for (let i = 0; i < n; i += 1) await leave(user, kind); };
const quotaError = (quota) => (e) => e.code === 'P0001' && e.message === 'plus quota reached' && e.detail.startsWith(`quota=${quota};`);
// Ricordi già caricati, scritti direttamente (come se fossero di prima).
const oldMoments = (n, couple = h.A, by = h.F) => db.query(
  `insert into public.moments (id, couple_id, created_by, storage_path, moment_date, created_at)
   select gen_random_uuid(), $1::uuid, $2::uuid, $1::text || '/' || $2::text || '/old-' || g || '.webp', '2026-11-01', now() - interval '10 days'
   from generate_series(1, $3::int) g`, [couple, by, n]);
const newMoment = (user = h.F) => h.as(db, user,
  `insert into public.moments (couple_id, created_by, storage_path, moment_date) values ($1, $2, $3, '2026-12-02') returning id`,
  [h.A, user, `${h.A}/${user}/${randomUUID()}.webp`]);
const newPhoto = (momentId, user = h.F) => h.as(db, user,
  `insert into public.moment_photos (moment_id, couple_id, created_by, storage_path, position) values ($1, $2, $3, $4, 1) returning id`,
  [momentId, h.A, user, `${h.A}/${user}/${randomUUID()}.webp`]);
const plusV2 = (user) => h.as(db, user, 'select public.get_plus_v2() r');

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('la migrazione esiste, è nel cutoff e non cancella niente', () => {
  assert.ok(FILE, 'manca supabase/migrations/*_plus_quote_nuove.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  const sql = fs.readFileSync(path.join(DIR, FILE), 'utf8').replace(/--[^\n]*/g, '');
  assert.doesNotMatch(sql, /\b(truncate|drop\s+table|delete\s+from|update\s+public\.)/i);
});

// --- Lasciato per te -----------------------------------------------------------

test('Lasciato per te, quote spente: si conta e basta, anche oltre 10', async () => {
  await leaveMany(h.F, 11);
  const q = (await plusV2(h.F)).quotas.lasciato;
  assert.deepEqual([q.used, q.limit], [11, 10]);
  assert.match(q.resets_on, /^\d{4}-\d{2}-01$/);
});

test('Lasciato per te, quote accese: 10 con foto, vocale, video o musica, l\'undicesima no', async () => {
  await quotasOn();
  await leaveMany(h.F, 4, 'photo');
  await leaveMany(h.F, 3, 'audio');
  await leaveMany(h.F, 2, 'video');
  await leave(h.F, 'music');
  await assert.rejects(leave(h.F, 'photo'), quotaError('lasciato'));
  await assert.rejects(leave(h.F, 'music'), quotaError('lasciato'), 'anche la musica');
  const [row] = await leave(h.F, 'text');
  assert.ok(row.id, 'il testo resta sempre libero');
  await leaveMany(h.B, 10);
  await assert.rejects(leave(h.B, 'audio'), quotaError('lasciato'), 'dieci a testa');
});

test('Lasciato per te: il mese nuovo riparte, e la data non si può spostare dal telefono', async () => {
  await quotasOn();
  await db.query(
    `insert into public.left_for_you (id, couple_id, sender_id, recipient_id, kind, media_path, created_at)
     select gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, 'photo', $1::text || '/' || $2::text || '/left/old' || g || '.webp',
       (date_trunc('month', now() at time zone 'Europe/Rome') - interval '2 days') at time zone 'Europe/Rome'
     from generate_series(1, 10) g`, [h.A, h.F, h.B]);
  await leaveMany(h.F, 9);
  // Il telefono prova a datare l'invio al mese scorso: vale l'ora del server.
  const lastMonth = new Date(Date.now() - 40 * 864e5).toISOString();
  await leave(h.F, 'photo', { created_at: lastMonth });
  await assert.rejects(leave(h.F, 'photo', { created_at: lastMonth }), quotaError('lasciato'));
});

test('Lasciato per te con Plus: senza limite, anche per l\'altra persona', async () => {
  await quotasOn();
  await grant(h.B);
  await leaveMany(h.F, 12);
  const q = (await plusV2(h.F)).quotas.lasciato;
  assert.deepEqual([q.used, q.limit], [12, null]);
});

// --- Foto dei Ricordi ------------------------------------------------------------

test('foto, quote spente: si contano copertine e album, senza blocchi', async () => {
  await oldMoments(39);
  const mid = (await newMoment())[0].id;
  await newPhoto(mid);
  await newPhoto(mid, h.B);
  assert.deepEqual((await plusV2(h.B)).quotas.foto, { used: 42, limit: 40 });
});

test('foto, quote accese: la 41ª no, né come ricordo né nell\'album; cancellare libera un posto', async () => {
  await quotasOn();
  await oldMoments(38);
  const mid = (await newMoment())[0].id;
  await newPhoto(mid, h.B);
  await assert.rejects(newMoment(), quotaError('foto'));
  await assert.rejects(newPhoto(mid), quotaError('foto'));
  await h.as(db, h.B, 'delete from public.moment_photos where created_by = $1', [h.B]);
  assert.ok((await newPhoto(mid))[0].id, 'un posto libero di nuovo');
});

test('foto oltre il limite restano tutte leggibili', async () => {
  await oldMoments(45);
  await quotasOn();
  const seen = await h.as(db, h.B, 'select count(*)::int n from public.moments');
  assert.equal(seen[0].n, 45);
  await assert.rejects(newMoment(h.B), quotaError('foto'));
});

test('foto: i ricordi di Play Us e un\'altra coppia non contano', async () => {
  await quotasOn();
  await oldMoments(39);
  await db.query(`insert into public.couples(id, name, started_on) values ($1, 'Altri', '2026-01-01')`, [C2]);
  await db.query(`insert into public.profiles(id, display_name, couple_id, role) values ($1, 'Alex', $2, 'francesco')`, [h.U1, C2]);
  await oldMoments(30, C2, h.U1);
  // Un ricordo di Play Us con due foto: scritto dal server, fuori dal conto.
  const pu = randomUUID();
  await db.query(
    `insert into public.play_us_sessions (couple_id, day, invited_by, status, step, spent, seed, invite_expires_at, moment_id)
     values ($1, private.play_us_today(), $2, 'done', 8, true, 1, now(), $3)`, [h.A, h.F, pu]);
  await db.query(`insert into public.moments (id, couple_id, created_by, storage_path, moment_date, created_at)
    values ($1::uuid, $2::uuid, $3::uuid, $2::text || '/pu.webp', '2026-12-02', now())`, [pu, h.A, h.F]);
  await db.query(`insert into public.moment_photos (id, moment_id, couple_id, created_by, storage_path, position, created_at)
    values (gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $2::text || '/pu2.webp', 1, now())`, [pu, h.A, h.F]);
  assert.equal((await plusV2(h.F)).quotas.foto.used, 39);
  assert.ok((await newMoment())[0].id, 'la 40ª entra');
  await assert.rejects(newMoment(), quotaError('foto'));
});

test('foto con Plus: senza limite', async () => {
  await quotasOn();
  await grant(h.F);
  await oldMoments(40);
  assert.ok((await newMoment(h.B))[0].id);
  assert.deepEqual((await plusV2(h.B)).quotas.foto, { used: 41, limit: null });
});

test('quote accese: chi scrive per un’altra coppia è rifiutato dalle regole di accesso, non dalla quota', async () => {
  await quotasOn();
  await db.query(`insert into public.couples(id, name, started_on) values ($1, 'Altri', '2026-01-01')`, [C2]);
  await db.query(`insert into public.profiles(id, display_name, couple_id, role) values ($1, 'Alex', $2, 'francesco')`, [h.U1, C2]);
  await oldMoments(40);
  await leaveMany(h.F, 10);
  const denied = (e) => e.code === '42501';
  await assert.rejects(h.as(db, h.U1, `insert into public.moments (couple_id, created_by, storage_path, moment_date) values ($1, $2, 'x.webp', '2026-12-02')`, [h.A, h.U1]), denied);
  await assert.rejects(h.as(db, h.U1, `insert into public.left_for_you (couple_id, sender_id, recipient_id, kind, media_path) values ($1, $2, $3, 'photo', $4)`,
    [h.A, h.U1, h.F, `${h.A}/${h.U1}/left/x.webp`]), denied);
});
