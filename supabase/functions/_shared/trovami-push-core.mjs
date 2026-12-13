// Trovami (founder, 13/12/2026; ex Toccatevi): the caller has a finger on the
// Trovami page and the other phone must ring. «Al massimo uno squillo al minuto e
// 5 ogni 10 minuti per persona» (piano-trovami-gesti-avvio.md, A.3).
//
// One a minute is the dedupe key of the minute, claimed atomically in
// push_event_log by deliverNotification (a ring that reaches no device gives
// its key back, so it never counts). Five every ten minutes is read from the
// same log: the rings this person really sent in the last ten minutes. A count
// that cannot be read does not block the call: the minute key still holds.
export const TROVAMI_MINUTE_MS = 60 * 1000;
export const TROVAMI_WINDOW_MS = 10 * 60 * 1000;
export const TROVAMI_MAX_IN_WINDOW = 5;

export function trovamiDedupeKey(senderId, nowMs = Date.now()) {
  return `touch:${senderId}:m${Math.floor(nowMs / TROVAMI_MINUTE_MS)}`;
}

export async function trovamiAllowed(admin, senderId, nowMs = Date.now()) {
  const since = new Date(nowMs - TROVAMI_WINDOW_MS).toISOString();
  const { count, error } = await admin.from('push_event_log')
    .select('dedupe_key', { count: 'exact', head: true })
    .eq('sender_id', senderId)
    .eq('event_type', 'touch')
    .gte('created_at', since);
  if (error || !Number.isFinite(count)) return { ok: true };
  return count < TROVAMI_MAX_IN_WINDOW ? { ok: true } : { ok: false, reason: 'too-many' };
}
