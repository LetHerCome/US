// Patch 1.7.2, controlli del server (revisione Antigravity, Blocco A4):
// (a) a «Lasciato per te» music link is only https:// in the database too;
// (b) set_member_status returns the partner's answer, null after a new state;
// (c) whoever leaves the couple (or deletes the account) takes their push
//     devices and widget credentials along, and the widgets' board copy goes.
// Full repo schema in disposable PGlite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const MIGRATION = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261219183554_controlli_server_1_7_2.sql'), 'utf8');

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('(a) music: only an https:// link is accepted by the database itself', async () => {
  const insert = (link) => q("insert into public.left_for_you(couple_id, sender_id, recipient_id, kind, media_path) values ($1, $2, $3, 'music', $4) returning id", [h.A, h.F, h.B, link]);
  for (const bad of ['http://open.spotify.com/track/x', 'javascript:alert(1)', `${h.A}/${h.F}/left/x.webp`, 'https://a b']) {
    await assert.rejects(insert(bad), /left_for_you_music_contract_check/, bad);
  }
  assert.equal((await insert('https://open.spotify.com/track/x')).length, 1);
});

test('(b) set_member_status: the answer to the old state is gone in the reply, kept when the same state is chosen again', async () => {
  const setStatus = (user, status) => h.as(db, user, 'select public.set_member_status($1) r', [status]);
  const first = await setStatus(h.B, 'giu');
  assert.equal(first.reply_gesture, null);
  await h.as(db, h.F, 'select public.respond_member_status($1::timestamptz, $2) r', [first.set_at, 'abbraccio']);
  const same = await setStatus(h.B, 'giu');
  assert.equal(same.reply_gesture, 'abbraccio', 'the same state still showing keeps its answer');
  assert.ok(same.reply_at);
  const changed = await setStatus(h.B, 'stanco');
  assert.deepEqual([changed.status, changed.reply_gesture, changed.reply_at], ['stanco', null, null]);
  const row = (await q('select reply_gesture, reply_at from public.member_status where user_id = $1', [h.B]))[0];
  assert.deepEqual(row, { reply_gesture: null, reply_at: null });
  assert.match(MIGRATION, /revoke all on function public\.set_member_status\(text\) from public, anon;\ngrant execute on function public\.set_member_status\(text\) to authenticated;/);
  assert.match(MIGRATION, /function public\.set_member_status\(p_status text\)[\s\S]*?security invoker\nset search_path = ''/);
});

async function seedDevicesAndBoard() {
  let n = 0;
  for (const user of [h.F, h.B]) {
    n += 1;
    await q("insert into public.device_push_tokens (user_id, couple_id, installation_id, token, platform, provider) values ($1, $2, $3, $4, 'android', 'fcm')",
      [user, h.A, `0e000000-0000-4000-8000-00000000000${n}`, `fcm${n}:${'a'.repeat(60)}`]);
    await q("insert into public.widget_action_tokens(couple_id, profile_id, device_id_hash, token_hash, scope, expires_at) values ($1, $2, $3, $4, 'think:send', now() + interval '1 day')",
      [h.A, user, String(n).repeat(64), String(n + 2).repeat(64)]);
  }
  await q("insert into public.widget_board_state(couple_id, kind, payload, updated_by) values ($1, 'postit', $2::jsonb, $3), ($1, 'lavagna', $4::jsonb, $5)",
    [h.A, JSON.stringify({ state: 'ready', text: 'Ti aspetto', by: h.B }), h.B, JSON.stringify({ state: 'empty', by: '' }), h.F]);
}
const owners = async (table, column) => (await q(`select ${column} as id from public.${table} order by 1`)).map((r) => r.id);

test('(c) leaving: the devices and widget credentials of who leaves go, the board copy goes, the partner keeps theirs', async () => {
  await seedDevicesAndBoard();
  assert.equal((await q("select public.s32_leave_couple($1, 'app') r", [h.B]))[0].r.mode, 'departed');
  assert.deepEqual(await owners('device_push_tokens', 'user_id'), [h.F]);
  assert.deepEqual(await owners('widget_action_tokens', 'profile_id'), [h.F]);
  assert.deepEqual(await q('select * from public.widget_board_state'), []);
  assert.equal((await q("select public.s32_leave_couple($1, 'app') r", [h.F]))[0].r.mode, 'couple_erased');
  assert.deepEqual(await owners('device_push_tokens', 'user_id'), []);
  assert.deepEqual(await owners('widget_action_tokens', 'profile_id'), []);
});

test('(c) deleting the account in a couple does the same', async () => {
  await seedDevicesAndBoard();
  assert.equal((await q("select public.s32_delete_account_data($1, 'app') r", [h.B]))[0].r.status, 'db_done');
  assert.deepEqual(await owners('device_push_tokens', 'user_id'), [h.F]);
  assert.deepEqual(await owners('widget_action_tokens', 'profile_id'), [h.F]);
  assert.deepEqual(await q('select * from public.widget_board_state'), []);
});

test('(c) the closing function is the lavagna_v1 one plus the board line, still private', () => {
  const body = (sql) => sql.slice(sql.indexOf('create or replace function private.s32_close_membership'), sql.indexOf('revoke all on function private.s32_close_membership'));
  const before = body(fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261103205050_lavagna_v1.sql'), 'utf8'));
  const added = '  -- Widget in tempo reale (patch 1.7.2): the widgets\' copy of the board was made\n'
    + '  -- for the other phone; with one member left it only kept the leaving member\'s\n'
    + '  -- id and post-its. The lavagna itself (lavagna_strokes) stays, below.\n'
    + '  delete from public.widget_board_state where couple_id = cid;\n';
  const anchor = '    and not exists (select 1 from public.conserva_contributions c where c.source_item_id = l.id);\n';
  assert.equal(body(MIGRATION), before.replace(anchor, anchor + added));
  assert.match(MIGRATION, /revoke all on function private\.s32_close_membership\(uuid\) from public, anon, authenticated;/);
  assert.doesNotMatch(MIGRATION.replace(/--.*$/gm, ''), /\bgrant\b(?! execute on function public\.set_member_status\(text\) to authenticated)/);
});
