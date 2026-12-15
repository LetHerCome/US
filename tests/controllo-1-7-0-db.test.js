'use strict';
// Controllo della 1.7.0 (14/12/2026): the level 24 text follows the new «Sotto le stelle»,
// and the operator export carries the phone calendar, US Plus and the avatar look.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SQL = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261214150000_controllo_1_7_0.sql'), 'utf8');

test('frame_chrome: no hill and no moon any more, the constellation on the photo', () => {
  assert.match(SQL, /'frame_chrome', 'Il conto di Oggi direttamente sulla foto, con sopra la vostra costellazione: una stella per ogni anno insieme\.'/);
  assert.doesNotMatch(SQL, /collina|sotto la luna/);
  const en = fs.readFileSync(path.join(ROOT, 'i18n-en.js'), 'utf8');
  assert.ok(en.includes("'Il conto di Oggi direttamente sulla foto, con sopra la vostra costellazione: una stella per ogni anno insieme.'"), 'the English text exists');
});

test('export: phone calendar, US Plus and the avatar look, still only for service_role', () => {
  assert.match(SQL, /'phone_calendar', \(select .* from public\.phone_calendar_events x where x\.user_id = p_user\)/);
  assert.match(SQL, /'plus', \(select .* from public\.plus_entitlements x where x\.user_id = p_user\)/);
  for (const col of ['person_color', 'character_head', 'character_face', 'character_avatar']) assert.match(SQL, new RegExp(`'${col}', p\\.${col}`));
  // Everything the richiami export already had stays.
  for (const key of ['app_opens', 'richiami', 'battute_mute', 'personal_calendar']) assert.ok(SQL.includes(`'${key}'`), key);
  assert.match(SQL, /revoke all on function public\.s32_export_user_data\(uuid\) from public, anon, authenticated;/);
  assert.match(SQL, /grant execute on function public\.s32_export_user_data\(uuid\) to service_role;/);
  assert.match(SQL, /security definer/);
  assert.match(SQL, /set search_path = ''/);
});

test('export on the real chain: the shared phone calendar comes out, without the ids', async () => {
  const h = require('./helpers/mc2-db');
  const db = await h.database();
  try {
    const q = async (sql, p = []) => (await db.query(sql, p)).rows;
    const [{ couple_id: cid }] = await q('select couple_id from public.profiles where id = $1', [h.F]);
    await q(`insert into public.phone_calendar_events (user_id, couple_id, event_key, calendar_key, title, is_all_day, start_date, end_date)
             values ($1, $2, 'k1', 'c1', 'Palestra', true, current_date, current_date)`, [h.F, cid]);
    const out = (await q('select public.s32_export_user_data($1) r', [h.F]))[0].r;
    assert.equal(out.personal.phone_calendar.length, 1);
    assert.equal(out.personal.phone_calendar[0].title, 'Palestra');
    assert.equal(out.personal.phone_calendar[0].user_id, undefined);
    assert.equal(out.personal.phone_calendar[0].couple_id, undefined);
    assert.deepEqual(out.personal.plus, []);
    assert.ok('person_color' in out.profile);
    assert.ok('character_avatar' in out.profile);
    assert.ok(Array.isArray(out.personal.app_opens), 'the richiami part is still there');
    const [{ d }] = await q("select description d from public.progression_reward_catalog where id = 'frame_chrome'");
    assert.match(d, /costellazione/);
  } finally { await db.close(); }
});
