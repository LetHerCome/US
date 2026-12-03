// Widget in tempo reale (founder, 03/12/2026: «i widget dovrebbero essere a
// tempo reale», «soprattutto la lavagna»). Edge cores with a fake admin and
// fake providers:
//  * the silent signals 'think' (instant and taps) and 'board' (which board),
//    FCM v3 and APNs background, never any content;
//  * widget-board-publish keeps the lavagna pictures / post-its with authors
//    as profile ids and tells the partner's phones;
//  * widget-board-read gives them back to the device credential's owner with
//    «me»/«partner» turned around.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as transport from '../supabase/functions/_shared/native-push-transport.mjs';
import * as signals from '../supabase/functions/_shared/widget-signal-core.mjs';
import * as board from '../supabase/functions/_shared/widget-board-core.mjs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const C1 = '11111111-1111-4111-8111-111111111111';
const F = 'aaaaaaaa-0000-4000-8000-00000000000f';
const B = 'aaaaaaaa-0000-4000-8000-00000000000b';
const M = 'eeeeeeee-0000-4000-8000-000000000001';
const INSTALLATION = '8f248b96-e0af-475b-8b87-0f22236ed062';
const device = (id, userId, provider = 'fcm') => ({
  id, user_id: userId, couple_id: C1, installation_id: INSTALLATION, token: provider === 'fcm' ? `fcm:${'a'.repeat(60)}` : 'ab'.repeat(32),
  platform: provider === 'fcm' ? 'android' : 'ios', provider, apns_environment: provider === 'apns' ? 'production' : null,
});
// A real 1x1 png, base64.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x40, 0, 0, 0]), Buffer.from('WEBPVP8 '), Buffer.alloc(60, 1)]).toString('base64');

function fakeAdmin({ tables = {}, rpc = {} } = {}) {
  const log = { upserts: [], rpc: [] };
  const from = (name) => {
    const filters = [];
    const rows = () => (tables[name] || []).filter((row) => filters.every((f) => f(row)));
    const builder = {
      select(_cols, options) { builder.head = options?.head; return builder; },
      eq(column, value) { filters.push((row) => row[column] === value); return builder; },
      neq(column, value) { filters.push((row) => row[column] !== value); return builder; },
      in(column, values) { filters.push((row) => values.includes(row[column])); return builder; },
      is(column, value) { filters.push((row) => (row[column] ?? null) === value); return builder; },
      gt(column, value) { filters.push((row) => String(row[column]) > String(value)); return builder; },
      maybeSingle() { return Promise.resolve({ data: rows()[0] || null, error: null }); },
      then(resolve, reject) {
        const data = rows();
        return Promise.resolve(builder.head ? { count: data.length, error: null } : { data, error: null }).then(resolve, reject);
      },
      upsert(row, options) { log.upserts.push({ name, row, options }); (tables[name] ||= []).push(row); return Promise.resolve({ error: null }); },
      insert() { return Promise.resolve({ error: null }); },
      delete() { return { eq: () => Promise.resolve({ error: null }) }; },
    };
    return builder;
  };
  return {
    log,
    from,
    rpc(name, args) { log.rpc.push({ name, args }); return Promise.resolve(rpc[name] ? rpc[name](args) : { data: null, error: { message: 'missing' } }); },
  };
}
function fakeNative() {
  const sent = [];
  return { sent, ready: () => true, sendSignal: (device, signal, owner) => { sent.push({ device, signal, owner }); return Promise.resolve({ ok: true }); } };
}
const owner = async () => 'f'.repeat(64);

test('the signals: think carries only its instant and taps, board only which board', () => {
  assert.deepEqual(transport.widgetSignal({ s: 'think', at: '2026-12-03T02:00:00.123456+00:00', n: 5 }), { s: 'think', at: '2026-12-03T02:00:00.123Z', n: '5' });
  assert.equal(transport.widgetSignal({ s: 'think', at: '2026-12-03T02:00:00Z', n: 400 }).n, '99');
  assert.equal(transport.widgetSignal({ s: 'think', at: '2026-12-03T02:00:00Z' }).n, '1');
  assert.throws(() => transport.widgetSignal({ s: 'think', at: 'yesterday' }), /widget_signal_invalid/);
  assert.deepEqual(transport.widgetSignal({ s: 'board', kind: 'lavagna', text: 'secret' }), { s: 'board', kind: 'lavagna' });
  assert.throws(() => transport.widgetSignal({ s: 'board', kind: 'photo' }), /widget_signal_invalid/);
  const fcm = transport.fcmSignalMessage({ s: 'board', kind: 'postit' }, device('d1', B)).message;
  assert.deepEqual(fcm.data, { v: '3', installation: INSTALLATION, s: 'board', kind: 'postit' });
  assert.deepEqual(fcm.android, { priority: 'HIGH', ttl: '86400s', collapse_key: 'us-widget-board-postit' });
  const think = transport.fcmSignalMessage({ s: 'think', at: '2026-12-03T02:00:00Z', n: 3 }, device('d1', B)).message;
  assert.deepEqual(think.android, { priority: 'HIGH', ttl: '86400s', collapse_key: 'us-widget-think' });
  const apns = transport.apnsSignalRequest({ s: 'board', kind: 'lavagna' }, 'f'.repeat(64), 1_700_000_000_000);
  assert.equal(apns.headers['apns-collapse-id'], 'us-widget-board-lavagna');
  assert.deepEqual(apns.body.us.widget, { s: 'board', kind: 'lavagna' });
  // The ones of before do not change.
  assert.deepEqual(transport.fcmSignalMessage({ s: 'clear' }, device('d1', B)).message.android, { priority: 'HIGH', ttl: '604800s', collapse_key: 'us-widget-clear' });
});

test('a Ti penso reaches the recipient widgets at once, read back from the server', async () => {
  const admin = fakeAdmin({ tables: {
    shared_messages: [{ id: M, couple_id: C1, sender_id: F, recipient_id: B, kind: 'think', created_at: '2026-12-03T02:00:00Z', think_taps: 7 }],
    device_push_tokens: [device('d1', B), device('d2', B, 'apns'), device('d3', F)],
  } });
  const native = fakeNative();
  const result = await signals.dispatchThinkSignal(admin, { messageId: M, native, ownerHash: owner });
  assert.equal(result.delivered, 2);
  assert.deepEqual(native.sent.map((s) => s.device.user_id), [B, B], 'only the recipient');
  assert.deepEqual(native.sent[0].signal, { s: 'think', at: '2026-12-03T02:00:00.000Z', n: '7' });
  assert.equal((await signals.dispatchThinkSignal(admin, { messageId: 'nope', native })).reason, 'no-message');
  // The two senders call it, best effort, after the visible push.
  assert.match(read('supabase/functions/send-web-push/index.ts'), /try \{\s*await dispatchThinkSignal\(admin, \{ messageId: message\.id, native: nativeTransport\(\) \}\);/);
  assert.match(read('supabase/functions/widget-think-send/index.ts'), /if \(!result\.duplicate\) \{\s*try \{\s*await dispatchThinkSignal\(admin, \{ messageId: result\.message_id, native: nativeTransport\(\) \}\);/);
});

test('publish: the lavagna pictures and who drew are kept, the partner phones are told', async () => {
  const admin = fakeAdmin({ tables: {
    widget_action_tokens: [{ id: 't1', profile_id: B, scope: 'think:send', revoked_at: null, expires_at: '2099-01-01T00:00:00Z' }],
    device_push_tokens: [device('d1', B)],
  } });
  const native = fakeNative();
  const sender = { id: F, couple_id: C1 };
  const out = await board.publishBoard(admin, { sender, partner: { id: B }, native, ownerHash: owner,
    body: { kind: 'lavagna', payload: { state: 'ready', by: 'me', at: '2026-12-03T02:00:00Z' }, light: PNG, dark: WEBP } });
  assert.equal(out.stored, true);
  assert.equal(out.signal.delivered, 1);
  const row = admin.log.upserts[0].row;
  assert.equal(admin.log.upserts[0].options.onConflict, 'couple_id,kind');
  assert.deepEqual(row.payload, { state: 'ready', by: F, at: '2026-12-03T02:00:00.000Z' });
  assert.equal(row.light, PNG);
  assert.equal(row.dark, WEBP);
  assert.deepEqual(native.sent[0].signal, { s: 'board', kind: 'lavagna' });
  // A picture that is not a png/webp, or missing, is refused; an empty board needs none.
  await assert.rejects(board.publishBoard(admin, { sender, partner: { id: B }, native, body: { kind: 'lavagna', payload: { state: 'ready' }, light: Buffer.from('<svg>'.repeat(30)).toString('base64'), dark: PNG } }), /invalid_picture/);
  await assert.rejects(board.publishBoard(admin, { sender, partner: { id: B }, native, body: { kind: 'photo' } }), /invalid_kind/);
  const empty = await board.publishBoard(admin, { sender, partner: { id: B }, native, body: { kind: 'lavagna', payload: { state: 'empty' } } });
  assert.equal(empty.stored, true);
  assert.equal(admin.log.upserts.at(-1).row.light, null);
});

test('publish: nothing is kept when the partner has no widget credential', async () => {
  const admin = fakeAdmin({ tables: { widget_action_tokens: [{ id: 't1', profile_id: B, scope: 'think:send', revoked_at: '2026-12-01T00:00:00Z', expires_at: '2099-01-01T00:00:00Z' }] } });
  const out = await board.publishBoard(admin, { sender: { id: F, couple_id: C1 }, partner: { id: B }, native: fakeNative(), body: { kind: 'postit', payload: { state: 'ready', text: 'ciao' } } });
  assert.deepEqual(out, { stored: false, partnerWidgets: false });
  assert.equal(admin.log.upserts.length, 0);
});

test('post-its: one clean line each, authors as ids, turned around for the reader', () => {
  const clean = board.postitPayload({ state: 'ready', text: '  ciao\n\tamore  ', color: 'purple', by: 'me', more: 250, at: '2026-12-03T02:00:00Z', second: { text: 'pizza?', color: 'pink', by: 'partner' } });
  assert.deepEqual(clean, { state: 'ready', text: 'ciao amore', color: 'yellow', by: 'me', more: 99, at: '2026-12-03T02:00:00.000Z', second: { text: 'pizza?', color: 'pink', by: 'partner' } });
  const stored = board.storedPayload('postit', clean, F, B);
  assert.equal(stored.by, F);
  assert.equal(stored.second.by, B);
  const forB = board.readerPayload('postit', stored, B);
  assert.equal(forB.by, 'partner');
  assert.equal(forB.second.by, 'me');
  assert.equal(board.postitPayload({ state: 'ready', text: '   ' }).state, 'none');
  assert.equal(board.postitPayload({ state: 'ready', text: 'x'.repeat(300) }).text.length, 120);
});

test('read: the credential owner gets the board with «me»/«partner» for themselves', async () => {
  const admin = fakeAdmin({ rpc: { widget_board_read_internal: ({ p_kind }) => ({ data: [{
    profile_id: B, couple_id: C1, payload: { state: 'ready', by: F, at: '2026-12-03T02:00:00Z' }, light: PNG, dark: PNG, updated_by: F, updated_at: '2026-12-03T02:00:01Z',
  }].map((row) => (p_kind === 'lavagna' ? row : { ...row, updated_at: null })), error: null }) } });
  const lavagna = await board.readBoard(admin, { tokenHash: 'h', kind: 'lavagna' });
  assert.deepEqual(lavagna.payload, { state: 'ready', by: 'partner', at: '2026-12-03T02:00:00.000Z' });
  assert.equal(lavagna.light, PNG);
  assert.deepEqual(admin.log.rpc[0], { name: 'widget_board_read_internal', args: { p_token_hash: 'h', p_kind: 'lavagna' } });
  assert.deepEqual(await board.readBoard(admin, { tokenHash: 'h', kind: 'postit' }), { kind: 'postit', ready: false });
  await assert.rejects(board.readBoard(admin, { tokenHash: 'h', kind: 'photo' }), /invalid_kind/);
  const revoked = fakeAdmin({ rpc: { widget_board_read_internal: () => ({ data: null, error: { code: '28000' } }) } });
  assert.deepEqual(await board.readBoard(revoked, { tokenHash: 'h', kind: 'lavagna' }), { unauthorized: true });
});

test('SQL and Edge: service role only, the credential checked like Ti penso, the token never in the URL', () => {
  const sql = read('supabase/migrations/20261203025438_widget_tempo_reale.sql');
  assert.match(sql, /alter table public\.widget_board_state enable row level security;/);
  assert.match(sql, /revoke all on table public\.widget_board_state from public, anon, authenticated;/);
  assert.match(sql, /security definer\s+set search_path to ''/);
  assert.match(sql, /token\.scope = 'think:send'\s+and token\.revoked_at is null\s+and token\.expires_at > now\(\)/);
  assert.match(sql, /member\.couple_id = credential\.couple_id/);
  assert.match(sql, /grant execute on function public\.widget_board_read_internal\(text, text\) to service_role;/);
  assert.doesNotMatch(sql, /create policy/i);
  const config = read('supabase/config.toml');
  assert.match(config, /\[functions\.widget-board-publish\]\r?\nverify_jwt = true/);
  assert.match(config, /\[functions\.widget-board-read\]\r?\nverify_jwt = false/);
  const reader = read('supabase/functions/widget-board-read/index.ts');
  assert.match(reader, /searchParams\.has\("token"\)\) return json\(\{ error: "query_token_forbidden" \}, 400\)/);
  assert.match(reader, /x-us-widget-token/);
});
