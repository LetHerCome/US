// Avvisi di US vi ricorda (founder, 27/11/2026). The characters' lines were
// seen only by opening US; the strongest dated ones now reach the phone:
// a birthday in 7 days and on the day, the anniversary in 7 days (10 in
// Rome), «un anno fa» and a memory US hung on the bacheca (18 in Rome).
//
// The server decides (public.us_ricorda_push_due_v1, rules, no AI): who, which
// line, the switch notification_preferences.ricorda, «Non dirmelo più», a line
// already seen. This worker only writes the words (notification-core, in the
// recipient's language) and claims us-ricorda:<user>:<day>, so a person gets
// at most one of these a day whatever the two runs find. Never at night: it
// acts only at the two hours below. Pure and injectable like the other cores.
//
// Come stai che conta (27/11/2026, D11/D19): whoever is «al lavoro» or «sui
// libri» at 10 or 18 is not told then. Their line waits (a marker
// us-ricorda-wait:<slot>:<user>:<day> in push_event_log, never their day's
// key) and the same hourly run tries it again at every later hour of the day
// up to 21, once the state is over: the same server rules decide it again
// (a line seen in the app meanwhile is gone), still one a day.
import { selectIn } from './many-rows.mjs';
import { buildNotification, deliverNotification, recipientLocales } from './notification-core.mjs';
import { quietRecipients } from './come-stai-push-core.mjs';

export const MORNING_HOUR = 10;
export const EVENING_HOUR = 18;
export const CATCH_UP_LAST_HOUR = 21;
export const RICORDA_TYPES = Object.freeze(['ricorda_birthday_week', 'ricorda_birthday', 'ricorda_anniversary_week', 'ricorda_year_ago', 'ricorda_bacheca']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function romeHour(at = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  return Number(parts.find((p) => p.type === 'hour')?.value);
}

// 'mattina', 'sera' or null. `force` ("mattina" / "sera") is for trying it by
// hand on staging, where the crons are off: the caller already holds the key.
export function ricordaSlot(hour, force) {
  if (force === 'mattina' || force === 'sera') return force;
  if (force) return null;
  if (hour === MORNING_HOUR) return 'mattina';
  if (hour === EVENING_HOUR) return 'sera';
  return null;
}

// The slots whose waiting lines may go at this Rome hour (never at 10 or 18
// themselves, never after 21): the morning's from 11, the evening's from 19.
export function ricordaCatchUp(hour) {
  if (!Number.isInteger(hour) || hour <= MORNING_HOUR || hour > CATCH_UP_LAST_HOUR || hour === EVENING_HOUR) return [];
  return hour > EVENING_HOUR ? ['mattina', 'sera'] : ['mattina'];
}
export const waitKey = (slot, userId, day) => `us-ricorda-wait:${slot}:${userId}:${day}`;

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** One due row of us_ricorda_push_due_v1 → the canonical notification, or null when off-contract. */
export function ricordaNotification(row, locale) {
  if (!row || !RICORDA_TYPES.includes(row.type)) return null;
  const v = row.vars && typeof row.vars === 'object' ? row.vars : {};
  return buildNotification(row.type, {
    locale,
    name: text(v.name, 40),
    years: Number.isInteger(Number(v.years)) && Number(v.years) > 0 ? Number(v.years) : 1,
    source: ['moment', 'meet', 'idea'].includes(v.source) ? v.source : '',
    place: text(v.place, 60),
    title: text(v.title, 80),
    reason: text(v.reason, 24),
    count: Number.isInteger(Number(v.count)) ? Number(v.count) : 0,
  });
}

// catchUp: only the lines that waited for this slot (a marker), now that the state is over.
export async function runRicordaPushJob(admin, { slot, day = null, web = null, native = null, now = new Date(), catchUp = false } = {}) {
  const { data, error } = await admin.rpc('us_ricorda_push_due_v1', day ? { p_slot: slot, p_day: day } : { p_slot: slot });
  if (error) throw error;
  let rows = (Array.isArray(data) ? data : []).filter((row) => UUID.test(String(row?.user_id || '')) && UUID.test(String(row?.couple_id || '')) && DAY.test(String(row?.day || '')));
  if (catchUp && rows.length) {
    const { data: waiting, error: waitError } = await selectIn(rows.map((row) => waitKey(slot, row.user_id, row.day)), (keys) => admin.from('push_event_log').select('dedupe_key').in('dedupe_key', keys));
    if (waitError) throw waitError;
    const marked = new Set((waiting || []).map((row) => row.dedupe_key));
    rows = rows.filter((row) => marked.has(waitKey(slot, row.user_id, row.day)));
  }
  const quiet = await quietRecipients(admin, rows.map((row) => row.user_id), now);
  const locales = await recipientLocales(admin, rows.map((row) => row.user_id));
  let delivered = 0;
  let skipped = 0;
  let deferred = 0;
  for (const row of rows) {
    if (quiet.has(row.user_id)) {
      // At work or studying: the line waits; the day's key stays free.
      deferred += 1;
      if (!catchUp) {
        try {
          const { error: markError } = await admin.from('push_event_log').insert({ dedupe_key: waitKey(slot, row.user_id, row.day), couple_id: row.couple_id, sender_id: null, event_type: 'ricorda_wait' });
          if (markError && markError.code !== '23505') throw markError;
        } catch (markFailure) {
          console.error('us ricorda wait', markFailure instanceof Error ? markFailure.message : 'unknown');
        }
      }
      continue;
    }
    const notification = ricordaNotification(row, locales.get(row.user_id));
    if (!notification) { skipped += 1; continue; }
    try {
      const result = await deliverNotification(admin, {
        notification,
        recipientIds: [row.user_id],
        coupleId: row.couple_id,
        dedupeKey: `us-ricorda:${row.user_id}:${row.day}`,
        eventType: row.type,
        web,
        native,
      });
      if (result.delivered) delivered += 1; else skipped += 1;
    } catch (error) {
      skipped += 1;
      console.error('us ricorda push', error instanceof Error ? error.message : 'unknown');
    }
  }
  return { ok: true, slot, due: rows.length, delivered, skipped, deferred, ...(catchUp ? { catchUp: true } : {}) };
}

// I richiami di US (14/12/2026, grill D1–D12). Every hour from 9 to 21 in Rome the server
// (public.us_richiami_due_v1) says who has reached their usual hour today without their
// US vi ricorda yet: a dated line of the couple first, else a richiamo (non apri da un po',
// ricordi fermi, mai provato). The same daily key us-ricorda:<user>:<day> as above, so one
// a day in all. Whoever is at work or studying is simply asked again the next hour.
export const RICHIAMO_TYPES = Object.freeze(['richiamo_non_apri', 'richiamo_ricordi', 'richiamo_mai']);
export const FIRST_RICHIAMO_HOUR = 9;
const MAI = ['trovami', 'capsula', 'play_us', 'lasciato'];
const WHAT = ['risposta', 'foto', 'postit', 'domanda'];

/** One richiamo row → the canonical notification, or null when off-contract. variant from the day. */
export function richiamoNotification(row, locale) {
  if (!row || !RICHIAMO_TYPES.includes(row.type)) return null;
  const v = row.vars && typeof row.vars === 'object' ? row.vars : {};
  const what = row.type === 'richiamo_mai' ? (MAI.includes(v.what) ? v.what : null) : row.type === 'richiamo_non_apri' ? (WHAT.includes(v.what) ? v.what : 'domanda') : '';
  if (what === null) return null;
  return buildNotification(row.type, {
    locale,
    name: text(v.name, 40),
    what,
    days: Number.isInteger(Number(v.days)) && Number(v.days) > 0 ? Number(v.days) : 0,
    question: text(v.question, 200),
    questionEn: text(v.question_en, 200),
    date: DAY.test(String(v.date || '')) ? String(v.date) : '',
    place: text(v.place, 60),
    variant: Number(String(row.day || '').slice(8, 10)) || 0,
  });
}

export async function runRichiamiPushJob(admin, { hour, day = null, web = null, native = null, now = new Date() } = {}) {
  if (!Number.isInteger(hour) || hour < FIRST_RICHIAMO_HOUR || hour > CATCH_UP_LAST_HOUR) return { ok: true, skipped: true, reason: 'outside-hours' };
  const { data, error } = await admin.rpc('us_richiami_due_v1', day ? { p_hour: hour, p_day: day } : { p_hour: hour });
  if (error) throw error;
  const rows = (Array.isArray(data) ? data : []).filter((row) => UUID.test(String(row?.user_id || '')) && UUID.test(String(row?.couple_id || '')) && DAY.test(String(row?.day || '')));
  const quiet = await quietRecipients(admin, rows.map((row) => row.user_id), now);
  const locales = await recipientLocales(admin, rows.map((row) => row.user_id));
  let delivered = 0;
  let skipped = 0;
  let deferred = 0;
  for (const row of rows) {
    if (quiet.has(row.user_id)) { deferred += 1; continue; }
    const richiamo = RICHIAMO_TYPES.includes(row.type);
    const notification = richiamo ? richiamoNotification(row, locales.get(row.user_id)) : ricordaNotification(row, locales.get(row.user_id));
    if (!notification) { skipped += 1; continue; }
    try {
      const result = await deliverNotification(admin, {
        notification,
        recipientIds: [row.user_id],
        coupleId: row.couple_id,
        dedupeKey: `us-ricorda:${row.user_id}:${row.day}`,
        eventType: row.type,
        web,
        native,
      });
      if (result.delivered) {
        delivered += 1;
        if (richiamo) {
          // the rhythm (ignored ones) and «una volta sola» read this
          const { error: logError } = await admin.from('us_richiami_log').insert({ user_id: row.user_id, day: row.day, kind: String(row.vars?.kind || 'non_apri') });
          if (logError && logError.code !== '23505') console.error('us richiami log', logError.message || 'unknown');
        }
      } else skipped += 1;
    } catch (failure) {
      skipped += 1;
      console.error('us richiami push', failure instanceof Error ? failure.message : 'unknown');
    }
  }
  return { ok: true, hour, due: rows.length, delivered, skipped, deferred };
}
