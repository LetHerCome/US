// Widget in tempo reale (founder, 03/12/2026: «i widget dovrebbero essere a
// tempo reale», «soprattutto la lavagna»). The couple's lavagna and post-its
// reach the partner's widgets with US closed:
//
//   1. the phone of whoever draws or writes publishes what the widgets show
//      (widget-board-publish, user session): the drawing already painted by
//      lavagna.js as two pictures (light and dark paper), or the two newest
//      post-its as couple-notes.js gives them to the widgets;
//   2. a silent signal {s:'board', kind} tells the partner's phones (no content);
//   3. their widget fetches it (widget-board-read) with the device widget
//      credential of «Ti penso» and redraws itself.
//
// Pure/injectable like the other *-core.mjs: Deno in the Edge, Node in tests.
// Authors travel as «me»/«partner» to and from the phones and are kept as
// profile ids (the reader's «me» is not the writer's).

import { dispatchBoardSignal } from './widget-signal-core.mjs';

export const BOARD_KINDS = Object.freeze(['lavagna', 'postit']);
export const BOARD_PICTURE_MAX_BYTES = 384 * 1024;
const PAPERS = Object.freeze(['yellow', 'pink', 'blue', 'green']);
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

const instant = (value) => {
  if (typeof value !== 'string' || !ISO_INSTANT.test(value)) return '';
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
};
// The widgets' own rule (widgets.js cleanText): one line, no control characters.
const text = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const paper = (value) => (PAPERS.includes(value) ? value : 'yellow');
const who = (value) => (value === 'me' || value === 'partner' ? value : '');

function decodedLength(b64) {
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

/** A picture as lavagna.js sends it: base64 of a webp or png, small. '' when missing or wrong. */
export function boardPicture(value) {
  if (typeof value !== 'string' || !value || value.length > Math.ceil(BOARD_PICTURE_MAX_BYTES / 3) * 4 || !BASE64.test(value)) return '';
  if (decodedLength(value) < 64) return '';
  const head = atob(value.slice(0, 24));
  const png = head.charCodeAt(0) === 0x89 && head.slice(1, 4) === 'PNG';
  const webp = head.slice(0, 4) === 'RIFF' && head.slice(8, 12) === 'WEBP';
  return png || webp ? value : '';
}

/** The lavagna as the widget snapshot holds it (UsWidgetContract): state, by, at. */
export function lavagnaPayload(input) {
  const drawn = input?.state === 'ready';
  return { state: drawn ? 'ready' : 'empty', by: drawn ? who(input?.by) : '', at: drawn ? instant(input?.at) : '' };
}

/** The post-its as widgets.js syncPostit writes them: the newest, how many more, the one before. */
export function postitPayload(input) {
  const first = text(input?.text, 120);
  if (input?.state !== 'ready' || !first) return { state: 'none', text: '', color: '', by: '', more: 0, at: '', second: { text: '', color: '', by: '' } };
  const second = text(input?.second?.text, 120);
  return {
    state: 'ready',
    text: first,
    color: paper(input?.color),
    by: who(input?.by),
    more: Math.max(0, Math.min(99, Math.trunc(Number(input?.more) || 0))),
    at: instant(input?.at),
    second: second ? { text: second, color: paper(input?.second?.color), by: who(input?.second?.by) } : { text: '', color: '', by: '' },
  };
}

/** The body of widget-board-publish, cleaned; throws on what cannot be a board. */
export function parsePublishBody(body) {
  const kind = body?.kind;
  if (!BOARD_KINDS.includes(kind)) throw new Error('invalid_kind');
  if (kind === 'postit') return { kind, payload: postitPayload(body?.payload), light: null, dark: null };
  const payload = lavagnaPayload(body?.payload);
  if (payload.state === 'empty') return { kind, payload, light: null, dark: null };
  const light = boardPicture(body?.light);
  const dark = boardPicture(body?.dark);
  if (!light || !dark) throw new Error('invalid_picture');
  return { kind, payload, light, dark };
}

// «me»/«partner» of one phone <-> profile ids, both ways.
const toId = (by, me, partner) => (by === 'me' ? me : by === 'partner' ? partner : '');
const toWho = (id, reader) => (!id ? '' : id === reader ? 'me' : 'partner');

export function storedPayload(kind, payload, senderId, partnerId) {
  if (kind === 'lavagna') return { ...payload, by: toId(payload.by, senderId, partnerId) };
  return { ...payload, by: toId(payload.by, senderId, partnerId), second: { ...payload.second, by: toId(payload.second?.by, senderId, partnerId) } };
}

export function readerPayload(kind, stored, readerId) {
  if (kind === 'lavagna') return lavagnaPayload({ ...stored, by: toWho(stored?.by, readerId) });
  return postitPayload({ ...stored, by: toWho(stored?.by, readerId), second: { ...(stored?.second || {}), by: toWho(stored?.second?.by, readerId) } });
}

/** Whether the partner has a widget credential (a native US that may show widgets). */
export async function partnerHasWidgets(admin, partnerId) {
  const { count, error } = await admin.from('widget_action_tokens')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', partnerId).eq('scope', 'think:send').is('revoked_at', null).gt('expires_at', new Date().toISOString());
  if (error) throw error;
  return Number(count) > 0;
}

/**
 * widget-board-publish: the caller's phone leaves the couple's lavagna or
 * post-its for the partner's widgets and the partner's phones are told.
 * Nothing is kept when the partner has no widget credential: the answer says
 * so and the app asks again later.
 */
export async function publishBoard(admin, { sender, partner, body, native, ownerHash = null }) {
  if (!sender?.id || !sender.couple_id || !partner?.id) return { stored: false, reason: 'no-partner' };
  const clean = parsePublishBody(body);
  if (!(await partnerHasWidgets(admin, partner.id))) return { stored: false, partnerWidgets: false };
  const { error } = await admin.from('widget_board_state').upsert({
    couple_id: sender.couple_id,
    kind: clean.kind,
    payload: storedPayload(clean.kind, clean.payload, sender.id, partner.id),
    light: clean.light,
    dark: clean.dark,
    updated_by: sender.id,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'couple_id,kind' });
  if (error) throw error;
  let signal = null;
  try {
    signal = await dispatchBoardSignal(admin, { sender, partner, kind: clean.kind, native, ownerHash });
  } catch (_) {
    signal = { delivered: 0, failed: 1 };
  }
  return { stored: true, partnerWidgets: true, signal };
}

/** widget-board-read: what this device credential's widget shows, «me»/«partner» for its owner. */
export async function readBoard(admin, { tokenHash, kind }) {
  if (!BOARD_KINDS.includes(kind)) throw new Error('invalid_kind');
  const { data, error } = await admin.rpc('widget_board_read_internal', { p_token_hash: tokenHash, p_kind: kind });
  if (error) {
    if (error.code === '28000') return { unauthorized: true };
    throw error;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.profile_id) return { unauthorized: true };
  if (!row.updated_at) return { kind, ready: false };
  const payload = readerPayload(kind, row.payload || {}, row.profile_id);
  const out = { kind, ready: true, updatedAt: instant(row.updated_at) || row.updated_at, payload };
  if (kind === 'lavagna' && payload.state === 'ready') {
    out.light = boardPicture(row.light);
    out.dark = boardPicture(row.dark);
  }
  return out;
}
