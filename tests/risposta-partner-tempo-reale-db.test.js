// Bug hunting 18/12/2026: the partner's answer to the question of the day never
// arrived live. The app listens to daily_answers, but its RLS lets each one read
// only their own row, so Realtime never delivers the partner's: Oggi waited for
// its 60 s poll or for the app to come back. A daily answer now moves
// couple_sync 'daily' (no answer in it), which both read. Whole chain on PGlite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const CUTOFF = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const revision = async () => (await q("select revision::int r from public.couple_sync where couple_id = $1 and kind = 'daily'", [h.A]))[0]?.r ?? 0;

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('the migration exists and is in the cutoff', () => {
  const file = fs.readdirSync(DIR).find((f) => f.endsWith('_risposta_partner_tempo_reale.sql'));
  assert.ok(file, 'missing *_risposta_partner_tempo_reale.sql');
  assert.ok(CUTOFF.executable_migrations.includes(file) && CUTOFF.forward_migrations.includes(file));
});

test('an answer moves couple_sync daily; the partner reads the signal, never the answer', async () => {
  // Today's question: an older one is the archive, Plus only (it failed from 20/12/2026 on).
  const qid = (await q("insert into public.daily_questions(question_date, question, category) values ((now() at time zone 'Europe/Rome')::date, 'Domanda?', 'x') returning id"))[0].id;
  assert.equal(await revision(), 0);
  await h.as(db, h.F, 'insert into public.daily_answers(question_id, user_id, couple_id, answer) values ($1, $2, $3, $4) returning 1 r', [qid, h.F, h.A, 'sì']);
  assert.equal(await revision(), 1);
  await h.as(db, h.F, "update public.daily_answers set answer = 'sì, molto' where question_id = $1 and user_id = $2 returning 1 r", [qid, h.F]);
  assert.equal(await revision(), 2, 'a changed answer moves it too');
  await h.as(db, h.F, "update public.daily_answers set answer = 'sì, molto' where question_id = $1 and user_id = $2 returning 1 r", [qid, h.F]);
  assert.equal(await revision(), 2, 'same answer: no signal');
  // The partner sees the signal (Realtime passes it), not the answer itself.
  assert.equal(await h.as(db, h.B, "select count(*)::int r from public.couple_sync where kind = 'daily'"), 1);
  assert.equal(await h.as(db, h.B, 'select count(*)::int r from public.daily_answers where user_id = $1', [h.F]), 0);
  const cols = (await q("select column_name c from information_schema.columns where table_schema = 'public' and table_name = 'couple_sync' order by 1")).map((r) => r.c);
  assert.deepEqual(cols, ['changed_at', 'couple_id', 'kind', 'revision'], 'couple_sync holds no answer');
  // Another couple sees nothing, nobody writes it.
  await h.create(db, h.U1, 'Other', '2026-02-02');
  assert.equal(await h.as(db, h.U1, "select count(*)::int r from public.couple_sync where kind = 'daily'"), 0);
  await assert.rejects(h.as(db, h.B, "update public.couple_sync set revision = 99 where kind = 'daily' returning 1 r"), /permission denied/);
  // The kinds of before are all still allowed.
  for (const kind of ['moments', 'notes', 'events', 'stories', 'calendar', 'looks']) {
    await q('insert into public.couple_sync(couple_id, kind) values ($1, $2) on conflict do nothing', [h.A, kind]);
  }
});
