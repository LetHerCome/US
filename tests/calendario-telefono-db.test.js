// Noi: gli impegni dal calendario del telefono (founder, 07/12/2026, opzione A).
// The phone sends the next 60 days of the chosen calendars and they replace
// all of its own; the couple reads them in a span; «Scollega» deletes them.
// The table is closed: only the three functions reach it. With «Solo
// Impegnato» the title arrives as null. Leaving the couple or deleting the
// account takes them away. Full repo schema in disposable PGlite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_calendario_telefono\.sql$/.test(f));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const svc = (sql, p = []) => h.as(db, null, sql, p, 'service_role');
const replace = (user, events) => h.as(db, user, 'select public.phone_calendar_replace($1::jsonb) r', [JSON.stringify(events)]);
const between = (user, from, to) => h.as(db, user, 'select coalesce(json_agg(t order by t.event_key), \'[]\'::json) r from public.phone_calendar_between($1::date, $2::date) t', [from, to]);
const owned = async (user) => (await q('select event_key from public.phone_calendar_events where user_id = $1 order by event_key', [user])).map((r) => r.event_key);

const day = (offset) => { const d = new Date(Date.now() + offset * 864e5); return d.toISOString().slice(0, 10); };
const at = (offset, hour) => new Date(`${day(offset)}T${String(hour).padStart(2, '0')}:00:00.000Z`).toISOString();
const timed = (key, offset = 1, title = 'Palestra') => ({ key, calendar: 'cal-1', title, all_day: false, start: at(offset, 9), end: at(offset, 10) });
const whole = (key, offset = 2, title = 'Ferie') => ({ key, calendar: 'cal-2', title, all_day: true, start: day(offset), end: day(offset + 1) });

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('migration exists and is listed in the cutoff', () => {
  assert.ok(FILE, 'missing supabase/migrations/*_calendario_telefono.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(ROOT, 'supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
});

test('a member sends the commitments; both partners read them, timed and whole days', async () => {
  assert.equal(await replace(h.F, [timed('a'), whole('b')]), 2);
  for (const user of [h.F, h.B]) {
    const rows = await between(user, day(-1), day(40));
    assert.deepEqual(rows.map((r) => [r.event_key, r.title, r.is_all_day, r.user_id]), [['a', 'Palestra', false, h.F], ['b', 'Ferie', true, h.F]]);
    assert.equal(rows[1].start_date, day(2));
    assert.equal(rows[1].end_date, day(3));
    assert.equal(rows[0].start_date, null);
    assert.ok(!('calendar_key' in rows[0]), 'the calendar id never leaves');
  }
});

test('replace-all: a new sync replaces every own row and never touches the partner', async () => {
  await replace(h.F, [timed('a'), timed('b', 3)]);
  await replace(h.B, [timed('z')]);
  assert.equal(await replace(h.F, [timed('c', 4)]), 1);
  assert.deepEqual(await owned(h.F), ['c']);
  assert.deepEqual(await owned(h.B), ['z']);
  assert.equal(await replace(h.F, []), 0);
  assert.deepEqual(await owned(h.F), []);
});

test('«Solo Impegnato»: a null title stays null; titles are trimmed and cut to 200', async () => {
  await replace(h.F, [{ ...timed('a'), title: null }, { ...timed('b'), title: '   ' }, { ...timed('c'), title: `  ${'x'.repeat(260)} ` }]);
  const rows = await between(h.B, day(-1), day(40));
  assert.deepEqual(rows.map((r) => r.title === null ? null : r.title.length), [null, null, 200]);
});

test('at most 500, only objects; out of range or malformed rows are left out', async () => {
  await assert.rejects(replace(h.F, Array.from({ length: 501 }, (_, i) => timed(`k${i}`))), /phone_calendar_too_many/);
  await assert.rejects(replace(h.F, ['x']), /phone_calendar_invalid/);
  await assert.rejects(h.as(db, h.F, "select public.phone_calendar_replace('{}'::jsonb) r"), /phone_calendar_invalid/);
  assert.equal(await replace(h.F, Array.from({ length: 500 }, (_, i) => timed(`k${i}`))), 500);
  const saved = await replace(h.F, [
    timed('ok'),
    timed('ok'), // the same id twice: once
    timed('far', 90), // after the next 62 days
    timed('old', -10), // long gone
    { ...timed('backwards'), start: at(2, 11), end: at(2, 9) },
    { ...timed('nokey'), key: '' },
    { ...timed('nocal'), calendar: '' },
    { ...whole('long'), end: day(80) },
    { ...whole('wrongshape'), start: at(2, 0) },
    { ...timed('alsowrong'), start: 'domani' }
  ]);
  assert.equal(saved, 1);
  assert.deepEqual(await owned(h.F), ['ok']);
});

test('the other couple, anon and the table itself are closed', async () => {
  await replace(h.F, [timed('a')]);
  const c = await h.create(db, h.U1, 'Other', '2025-06-01');
  assert.ok(c.couple_id);
  assert.deepEqual(await between(h.U1, day(-1), day(40)), []);
  await replace(h.U1, [timed('mine')]);
  assert.deepEqual((await between(h.F, day(-1), day(40))).map((r) => r.event_key), ['a']);
  for (const sql of ['select * from public.phone_calendar_events', "insert into public.phone_calendar_events(user_id, couple_id, event_key, calendar_key, is_all_day, start_date, end_date) values ('" + h.F + "','" + h.A + "','x','c',true,current_date,current_date)", 'delete from public.phone_calendar_events']) {
    await assert.rejects(h.as(db, h.F, sql), /permission denied/);
  }
  for (const sql of ['select public.phone_calendar_replace(\'[]\'::jsonb) r', 'select public.phone_calendar_clear() r', "select * from public.phone_calendar_between(current_date, current_date + 1)"]) {
    await assert.rejects(h.as(db, null, sql, [], 'anon'), /permission denied/);
  }
  // No profile, no couple: refused.
  await assert.rejects(replace(h.U4, [timed('a')]), /authentication required/);
  await assert.rejects(between(h.U4, day(0), day(1)), /authentication required/);
  // A span backwards or longer than 400 days is refused.
  await assert.rejects(between(h.F, day(5), day(1)), /phone_calendar_range/);
  await assert.rejects(between(h.F, day(0), day(401)), /phone_calendar_range/);
});

test('functions are definer with a pinned search_path and are not for anon', async () => {
  const rows = await q(`select p.proname, p.prosecdef, p.proconfig, has_function_privilege('anon', p.oid, 'EXECUTE') anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') auth
    from pg_proc p where p.proname like 'phone_calendar%' order by 1`);
  assert.deepEqual(rows.map((r) => r.proname), ['phone_calendar_between', 'phone_calendar_clear', 'phone_calendar_left_couple', 'phone_calendar_replace']);
  for (const r of rows) {
    assert.equal(r.prosecdef, true, r.proname);
    assert.ok((r.proconfig || []).includes('search_path=""'), r.proname);
    assert.equal(r.anon, false, r.proname);
    assert.equal(r.auth, r.proname !== 'phone_calendar_left_couple', r.proname);
  }
});

test('«Scollega il calendario» deletes only the own rows', async () => {
  await replace(h.F, [timed('a'), whole('b')]);
  await replace(h.B, [timed('z')]);
  assert.equal(await h.as(db, h.F, 'select public.phone_calendar_clear() r'), 2);
  assert.deepEqual(await owned(h.F), []);
  assert.deepEqual(await owned(h.B), ['z']);
});

test('leaving the couple and deleting the account take the rows away', async () => {
  await replace(h.F, [timed('a')]);
  await replace(h.B, [timed('z')]);
  await svc('select public.s32_leave_couple($1,$2) r', [h.B, 'app']);
  assert.deepEqual(await owned(h.B), []);
  assert.deepEqual(await owned(h.F), ['a']);
  await svc('select public.s32_delete_account_data($1,$2) r', [h.F, 'app']);
  assert.deepEqual(await owned(h.F), []);
});

test('moving to another couple takes the rows away (trigger on profiles)', async () => {
  await replace(h.F, [timed('a')]);
  const c = await h.create(db, h.U1, 'Other', '2025-06-01');
  // The other couple's founder has one role; F takes the other one there.
  await q("update public.profiles set couple_id = $1, role = (select case when role = 'francesco' then 'beatrice' else 'francesco' end from public.profiles where id = $3) where id = $2", [c.couple_id, h.F, h.U1]);
  assert.deepEqual(await owned(h.F), []);
});

test('re-applying the migration changes nothing', async () => {
  await replace(h.F, [timed('a')]);
  await db.exec(fs.readFileSync(path.join(DIR, FILE), 'utf8'));
  assert.deepEqual(await owned(h.F), ['a']);
});
