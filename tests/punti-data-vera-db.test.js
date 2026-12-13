// Punti col giorno vero (controllo dell'esperienza, 14/12/2026): Ti penso e Ricordi davano
// punti sul giorno scritto in created_at, che chi è collegato poteva scegliere. Un Ti penso
// retrodatato a ogni giorno passato era una chiave nuova: punti senza fine. Ora, per chi è
// collegato, created_at è sempre l'ora del server; il server (cron, funzioni senza utente)
// può ancora scriverlo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_punti_data_vera\.sql$/.test(f));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const events = (kind) => q('select xp_awarded from public.progression_events where couple_id = $1 and source_kind = $2', [h.A, kind]);

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('la migrazione esiste ed è nel cutoff', () => {
  assert.ok(FILE, 'migrazione _punti_data_vera.sql');
  const cut = fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8');
  assert.equal(cut.split(FILE).length - 1, 2, 'nelle due liste del cutoff');
});

test('Ti penso retrodatati da chi è collegato: un solo premio, con la data di oggi', async () => {
  for (const day of ['2026-01-01', '2026-02-01', '2026-03-01', '2030-01-01']) {
    await h.as(db, h.F, `insert into public.shared_messages(couple_id, sender_id, recipient_id, kind, body, created_at)
      values ($1, $2, $3, 'think', 'ti penso', $4::timestamptz)`, [h.A, h.F, h.B, day + 'T09:00:00Z']);
  }
  assert.deepEqual((await events('think')).map((e) => e.xp_awarded), [3], 'una volta al giorno, il giorno vero');
  const days = await q("select distinct (created_at at time zone 'Europe/Rome')::date d from public.shared_messages where couple_id = $1 and kind = 'think'", [h.A]);
  assert.equal(days.length, 1);
  assert.equal(String(days[0].d.toISOString?.() ?? days[0].d).slice(0, 4), String(new Date().getFullYear()));
});

test('Ricordi retrodatati da chi è collegato: un solo premio', async () => {
  let n = 0;
  for (const day of ['2025-05-01', '2025-06-01', '2025-07-01']) {
    await h.as(db, h.F, `insert into public.moments(couple_id, created_by, storage_path, moment_date, created_at)
      values ($1, $2, $3, $4::date, $4::timestamptz)`, [h.A, h.F, `c/${h.F}/old${++n}.webp`, day]);
  }
  assert.deepEqual((await events('moment')).map((e) => e.xp_awarded), [10]);
  // la data del ricordo (moment_date) resta quella scelta: si possono ancora aggiungere foto vecchie
  const md = await q('select moment_date::text d from public.moments where couple_id = $1 order by moment_date', [h.A]);
  assert.deepEqual(md.map((r) => r.d), ['2025-05-01', '2025-06-01', '2025-07-01']);
});

test('il server può ancora scrivere created_at (senza utente)', async () => {
  await q(`insert into public.shared_messages(couple_id, sender_id, recipient_id, kind, body, created_at)
    values ($1, $2, $3, 'think', 'ti penso', '2026-01-01T09:00:00Z')`, [h.A, h.F, h.B]);
  const r = await q("select created_at::text c from public.shared_messages where couple_id = $1", [h.A]);
  assert.match(r[0].c, /^2026-01-01/);
});

test('evento annuale: i 60 punti solo se pianificato da almeno 7 giorni', async () => {
  const today = (await q("select ((now() at time zone 'Europe/Rome')::date)::text d"))[0].d;
  const got = [];
  for (const lead of [1, 3, 8]) {
    // a new day for each: one event with points a day
    await q('delete from public.shared_event_completions where couple_id = $1', [h.A]);
    const id = (await q(`insert into public.shared_events (couple_id, created_by, title, event_date, recurs_yearly, created_at)
      values ($1, $2, 'Anniversario', $3::date, true, (($3::date - $4::int)::timestamp + time '12:00') at time zone 'Europe/Rome') returning id`, [h.A, h.F, today, lead]))[0].id;
    const r = await h.as(db, h.F, 'select public.complete_shared_event($1::uuid, $2::date) r', [id, today]);
    got.push(r.xp_awarded);
  }
  assert.deepEqual(got, [25, 35, 60]);
});
