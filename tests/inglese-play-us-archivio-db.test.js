'use strict';
// 1.7.1 (founder, 15/12/2026): «molti testi che dovrebbero essere in inglese sono in
// italiano, soprattutto le domande, i quiz e Play Us». The English was already in the
// catalog; migration 20261216090000_inglese_play_us_archivio_gioca hands it over:
// Play Us keeps q_en/o_en next to each question (each phone shows its own language),
// the archive of the questions answers in the caller's language, and a quiz whose
// prompt got a new version after a fix of its Italian still reads in English.
// The real migration chain on PGlite: no real Supabase.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const h = require('./helpers/mc2-db');

const FILE = '20261216090000_inglese_play_us_archivio_gioca.sql';
const SQL = fs.readFileSync(path.join(h.DIR, FILE), 'utf8');

let db;
const all = async (q, p = []) => (await db.query(q, p)).rows;
const one = async (q, p = []) => (await all(q, p))[0];
const setLocale = (user, locale) => h.as(db, user, 'select public.set_my_locale($1) r', [locale]);

test.before(async () => { db = await h.database(); });
test.after(async () => { await db?.close(); });

test('play us: every question keeps its English next to the Italian, with as many options', { timeout: 300000 }, async () => {
  const inv = await h.as(db, h.F, 'select public.play_us_invite() r');
  const st = await h.as(db, h.B, 'select public.play_us_answer($1::uuid, true) r', [inv.id]);
  assert.equal(st.items.length, 5);
  for (const item of st.items) {
    const c = await one('select question_text, question_text_en, options, options_en from public.game_v2_catalog where id = $1', [item.id]);
    assert.equal(item.q, c.question_text, 'the Italian is as before');
    assert.deepEqual(item.o, c.options);
    assert.equal(item.q_en, c.question_text_en, `English of ${item.id}`);
    assert.deepEqual(item.o_en, c.options_en);
    assert.equal(item.o_en.length, item.o.length);
  }
  await h.as(db, h.F, 'select public.play_us_abandon($1::uuid) r', [inv.id]);
  await db.query('delete from public.play_us_sessions where id = $1', [inv.id]);
});

test('play us: a question without English stays Italian only', { timeout: 300000 }, async () => {
  await db.exec('begin');
  try {
    await db.query("update public.game_v2_catalog set question_text_en = null where mechanic in ('reciprocal', 'prediction')");
    await db.exec('commit');
  } catch (e) { await db.exec('rollback'); throw e; }
  try {
    const inv = await h.as(db, h.F, 'select public.play_us_invite() r');
    const st = await h.as(db, h.B, 'select public.play_us_answer($1::uuid, true) r', [inv.id]);
    for (const item of st.items) assert.deepEqual(Object.keys(item).sort(), ['id', 'o', 'q'], item.id);
    await h.as(db, h.F, 'select public.play_us_abandon($1::uuid) r', [inv.id]);
    await db.query('delete from public.play_us_sessions where id = $1', [inv.id]);
  } finally {
    // Back to the catalog of the chain for the other tests.
    await db.close();
    db = await h.database();
  }
});

test('the archive of the questions: in the caller\'s language, the same day for both', { timeout: 300000 }, async () => {
  await db.query("update public.couples set created_at = now() - interval '5 days' where id = $1", [h.A]);
  const day = (await one("select (private.daily_question_day(now()) - 2)::text d")).d;
  const t = await one('select id, question, question_en from public.daily_question_templates where question_en is not null order by id limit 1');
  await db.query('insert into public.daily_questions(question_date, question, template_id) values ($1, $2, $3)', [day, t.question, t.id]);
  await setLocale(h.F, 'en');
  await setLocale(h.B, 'it');
  const pick = (r) => r.items.find((x) => x.date === day);
  assert.equal(pick(await h.as(db, h.F, 'select public.get_question_archive_v1(null, null) r')).question, t.question_en);
  assert.equal(pick(await h.as(db, h.B, 'select public.get_question_archive_v1(null, null) r')).question, t.question);
  await setLocale(h.F, 'it');
  assert.equal(pick(await h.as(db, h.F, 'select public.get_question_archive_v1(null, null) r')).question, t.question);
});

test('gioca: a prompt fixed after the round started (new version) still reads in English', { timeout: 300000 }, async () => {
  await setLocale(h.F, 'en');
  const round = await h.as(db, h.F, 'select public.start_game_round($1::text, $2::uuid) r', ['confrontatevi', randomUUID()]);
  const items = await all(`select source_ref from public.game_session_items where session_id = $1 and source_type = 'curated'`, [round.id]);
  assert.ok(items.length > 0, 'curated prompts in the round');
  const before = await h.as(db, h.F, 'select public.get_game_session($1::uuid) r', [round.id]);
  // A fix of the Italian wording: the catalog moves on to a new version.
  await db.query('update public.game_v2_catalog set version = version + 1 where id = any($1::text[])', [items.map((i) => i.source_ref)]);
  const after = await h.as(db, h.F, 'select public.get_game_session($1::uuid) r', [round.id]);
  assert.deepEqual(after.items.map((i) => i.question_text), before.items.map((i) => i.question_text), 'the English stays');
  const italian = await all('select question_text from public.game_session_items where session_id = $1', [round.id]);
  assert.ok(after.items.some((i) => !italian.some((x) => x.question_text === i.question_text)), 'English, not the stored Italian');
  await setLocale(h.F, 'it');
});

test('the migration: three functions, grants kept, nothing deleted', () => {
  const body = SQL.replace(/--[^\n]*/g, '');
  assert.doesNotMatch(body, /\b(drop|delete|truncate)\b/i);
  assert.match(body, /grant execute on function public\.play_us_answer\(uuid, boolean\) to authenticated;/);
  assert.match(body, /grant execute on function public\.get_question_archive_v1\(date, integer\) to authenticated;/);
  assert.match(body, /revoke all on function private\.game_v2_item_en\(public\.game_session_items, uuid\) from public, anon, authenticated, service_role;/);
  assert.equal((body.match(/create or replace function/g) || []).length, 3);
});

test('play us on the phone: an English phone shows q_en/o_en, an Italian one (or an old game) the Italian', () => {
  const src = fs.readFileSync(path.join(h.ROOT, 'play-us.js'), 'utf8');
  const line = src.split('\n').filter((l, i, a) => l.includes('const local = (item) =>') || a[i - 1]?.includes('const local = (item) =>')).join('\n');
  const make = (locale) => new Function('w', `${line}; return local;`)({ UsI18n: { locale } });
  const item = { id: 'x', q: 'Mare o montagna?', o: ['Mare', 'Montagna'], q_en: 'Sea or mountains?', o_en: ['Sea', 'Mountains'] };
  assert.deepEqual(make('en')(item), { ...item, q: 'Sea or mountains?', o: ['Sea', 'Mountains'] });
  assert.deepEqual(make('it')(item), item);
  const old = { id: 'y', q: 'Dolce o salato?', o: ['Dolce', 'Salato'] };
  assert.deepEqual(make('en')(old), old);
  assert.equal(make('en')(undefined), undefined);
  assert.match(src, /const item = local\(s\.items\?\.\[k\]\);/);
  assert.match(src, /const item = local\(s\.items\?\.\[3 \+ slot\]\);/);
});
