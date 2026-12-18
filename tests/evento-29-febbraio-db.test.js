// Bug hunting 18/12/2026: a yearly event of 29 February shows on 28 February in
// the years without a 29th (events.js addMonthsDay, noi-v2.js), but the server
// wanted the same day and month: «Segna come vissuto» failed every such year.
// Whole migration chain on PGlite (tests/helpers/mc2-db.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const CUTOFF = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const complete = (id, date) => h.as(db, h.F, 'select public.complete_shared_event($1::uuid, $2::date) r', [id, date]);
const yearly = async (date) => (await q(`insert into public.shared_events (couple_id, created_by, title, event_date, recurs_yearly, created_at)
  values ($1, $2, 'Compleanno', $3::date, true, '2023-01-10T12:00:00Z') returning id`, [h.A, h.F, date]))[0].id;

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('the migration exists and is in the cutoff', () => {
  const file = fs.readdirSync(DIR).find((f) => f.endsWith('_evento_29_febbraio.sql'));
  assert.ok(file, 'missing *_evento_29_febbraio.sql');
  assert.ok(CUTOFF.executable_migrations.includes(file) && CUTOFF.forward_migrations.includes(file));
});

test('29 February: lived on the 28th in a year without the 29th, on the 29th in a leap year', async () => {
  const id = await yearly('2024-02-29');
  const r = await complete(id, '2025-02-28');
  assert.equal(r.completed, true);
  assert.equal(r.occurrence_date, '2025-02-28');
  assert.equal((await complete(id, '2024-02-29')).completed, true, 'a leap year keeps its 29th');
});

test('29 February: the 28th of a leap year, the 1st of March and other days stay refused', async () => {
  const id = await yearly('2024-02-29');
  await assert.rejects(complete(id, '2024-02-28'), /Invalid recurring occurrence/);
  await assert.rejects(complete(id, '2025-03-01'), /Invalid recurring occurrence/);
  const other = await yearly('2023-02-27');
  await assert.rejects(complete(other, '2025-02-28'), /Invalid recurring occurrence/, 'only the 29th moves');
});
