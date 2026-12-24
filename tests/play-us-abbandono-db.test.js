// Bug hunting 18/12/2026: a spent Play Us game closed by the tidy-up (nobody came
// back) keeps its memory and points, as play_us_abandon already did. Whole
// migration chain on PGlite (tests/helpers/mc2-db.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const CUTOFF = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const call = (user, sql, p = []) => h.as(db, user, sql, p);

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('the migration exists and is in the cutoff', () => {
  for (const name of ['_play_us_abbandono_salvato.sql']) {
    const file = fs.readdirSync(DIR).find((f) => f.endsWith(name));
    assert.ok(file, `missing *${name}`);
    assert.ok(CUTOFF.executable_migrations.includes(file) && CUTOFF.forward_migrations.includes(file), `${file} in the cutoff`);
  }
});

test('Play Us: a spent game nobody came back to is closed with its memory and points', async () => {
  const inv = await call(h.F, 'select public.play_us_invite() r');
  const st = await call(h.B, 'select public.play_us_answer($1::uuid, true) r', [inv.id]);
  // Step 4 reached (the game is the day's one), then both phones locked for minutes.
  await q(`update public.play_us_sessions set step = 4, spent = true, step_started_at = now() - interval '1 hour' where id = $1`, [st.id]);
  const xpBefore = (await q('select bond_xp from public.couples where id = $1', [h.A]))[0].bond_xp;
  const today = await call(h.F, 'select public.play_us_today() r');
  assert.equal(today.can_invite, false, 'the day is used');
  const row = (await q('select status, result from public.play_us_sessions where id = $1', [st.id]))[0];
  assert.equal(row.status, 'abandoned');
  assert.ok(row.result?.finished_at, 'finished: the end is saved');
  assert.ok((await q('select bond_xp from public.couples where id = $1', [h.A]))[0].bond_xp > xpBefore, 'the points arrived');
});

test('Play Us: a game left before step 4 is still only abandoned', async () => {
  const inv = await call(h.F, 'select public.play_us_invite() r');
  const st = await call(h.B, 'select public.play_us_answer($1::uuid, true) r', [inv.id]);
  await q(`update public.play_us_sessions set step = 2, step_started_at = now() - interval '1 hour' where id = $1`, [st.id]);
  assert.equal((await call(h.F, 'select public.play_us_today() r')).can_invite, true, 'the day stays free');
  const row = (await q('select status, result from public.play_us_sessions where id = $1', [st.id]))[0];
  assert.equal(row.status, 'abandoned');
  assert.equal(Boolean(row.result?.finished_at), false);
});
