// M10C — Domanda del giorno: una push di SISTEMA quando nasce la domanda del
// nuovo giorno (Europe/Rome), anche se nessuno apre US.
//
// Pure/injectable (come left-for-you-push-core.mjs): gira invariato sotto Deno
// (daily-question-push-worker, chiamato SOLO dal cron) e sotto Node (test, con
// admin/sendNotification finti).
//
// Semantica:
//   * una notifica logica per utente per daily_questions.id: la chiave di
//     dedupe è `daily-question:<question id>:<user id>`, quindi retry e run
//     sovrapposti convergono sulla stessa riga di push_event_log (unique) e il
//     giorno dopo, con un nuovo id, si notifica di nuovo;
//   * la chiave viene rilasciata quando nessun device ha ricevuto la push
//     (nessuna subscription, tutti gli invii falliti): un run successivo riprova;
//   * è una notifica di sistema: sender_id = null, nessun mittente finto;
//   * mai il testo della domanda nel payload (lock screen);
//   * notification_preferences.today=false la disattiva; nessuna riga = attiva;
//   * chi ha già risposto alla domanda di oggi non riceve "nuova domanda";
//   * 404/410 → subscription rimossa.
//   * Native Notifications V1: consegna dal dispatcher condiviso
//     (notification-core.mjs): Web Push + app native sotto la stessa chiave.
//   * US 1.0 (O3): promemoria serale, UNO al giorno, dalle 20:30 Europe/Rome
//     (stesso cron ogni 10 minuti, finestra fino alle 22), solo a chi non ha
//     ancora risposto mentre la sua persona ha già risposto prima delle 20:30.
//     Preferenza today; dedupe `daily-evening:<giorno>:<user id>`. Chi riceve
//     il promemoria serale non riceve anche "nuova domanda" nello stesso run.
//   * US 1.0: testo nella lingua di chi riceve (profiles.locale).
//   * Come stai che conta (27/11/2026, D11/D19): il promemoria serale aspetta
//     chi è «al lavoro» o «sui libri» (Come stai non scaduto); il run dopo
//     riprova, fino alle 22. La nuova domanda del mattino parte come sempre.

import { buildNotification, deliverNotification, recipientLocales, webPushPayload } from './notification-core.mjs';
import { quietRecipients } from './come-stai-push-core.mjs';
import { mapSome, selectAll, selectIn } from './many-rows.mjs';

export const DAILY_QUESTION_EVENT_TYPE = 'daily_question';
export const DAILY_QUESTION_PUSH_TTL_SECONDS = 60 * 60 * 12;
// Invito quotidiano, non urgente: stessa priorità della push "Today" delle risposte.
export const DAILY_QUESTION_PUSH_URGENCY = 'normal';
export const DAILY_QUESTION_TIMEZONE = 'Europe/Rome';
// Finestra di invio (ora locale Europe/Rome): la domanda nasce a mezzanotte,
// ma nessuno va svegliato. Prima delle 9 il worker non invia; dopo le 22 non
// ha più senso invitare a rispondere "oggi".
export const DAILY_QUESTION_SEND_START_HOUR = 9;
export const DAILY_QUESTION_SEND_END_HOUR = 22;

export const DAILY_EVENING_EVENT_TYPE = 'daily_evening';
// O3: il promemoria serale parte alle 20:30 Europe/Rome.
export const DAILY_EVENING_START_HOUR = 20;
export const DAILY_EVENING_START_MINUTE = 30;
const EVENING_START = DAILY_EVENING_START_HOUR * 60 + DAILY_EVENING_START_MINUTE;

export function dailyQuestionDedupeKey(questionId, userId) {
  return `daily-question:${questionId}:${userId}`;
}

export function dailyEveningDedupeKey(day, userId) {
  return `daily-evening:${day}:${userId}`;
}

export function dailyQuestionPushPayload({ questionId, locale = 'it' }) {
  // Mai il testo della domanda: solo l'invito.
  return webPushPayload(buildNotification('daily_question', { questionId, locale }));
}

// Giorno e ora correnti in Europe/Rome (stessa autorità di
// private.daily_question_day nella migration M9E).
export function romeClock(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: DAILY_QUESTION_TIMEZONE,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((part) => [part.type, part.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

// Minuti dalla mezzanotte, Europe/Rome.
export function romeMinutes(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: DAILY_QUESTION_TIMEZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((part) => [part.type, part.value]));
  return Number(parts.hour) * 60 + Number(parts.minute);
}

export function inDailyEveningWindow(now = new Date()) {
  const minutes = romeMinutes(now);
  return minutes >= EVENING_START && minutes < DAILY_QUESTION_SEND_END_HOUR * 60;
}

// La risposta della persona è arrivata prima delle 20:30 di oggi (Rome)? Chi
// risponde dopo ha già fatto partire la push immediata "ora tocca a te": niente
// promemoria subito dopo. Una data illeggibile non blocca il promemoria.
function answeredBeforeEvening(createdAt, day) {
  const at = new Date(createdAt);
  if (!createdAt || Number.isNaN(at.getTime())) return true;
  const answeredDay = romeClock(at).day;
  if (answeredDay !== day) return answeredDay < day;
  return romeMinutes(at) < EVENING_START;
}

async function deliverToUser(admin, { question, user, locale = 'it', ensureVapid, sendNotification, native }) {
  const result = await deliverNotification(admin, {
    notification: buildNotification('daily_question', { questionId: question.id, locale }),
    recipientIds: [user.id],
    coupleId: user.couple_id,
    senderId: null,
    dedupeKey: dailyQuestionDedupeKey(question.id, user.id),
    eventType: DAILY_QUESTION_EVENT_TYPE,
    web: typeof sendNotification === 'function' ? { ensure: ensureVapid, send: sendNotification } : null,
    native,
  });
  return outcomeOf(result);
}

async function deliverEveningToUser(admin, { question, day, user, partner, locale = 'it', ensureVapid, sendNotification, native }) {
  const result = await deliverNotification(admin, {
    notification: buildNotification('daily_evening', { questionId: question.id, senderName: partner.display_name, locale }),
    recipientIds: [user.id],
    coupleId: user.couple_id,
    senderId: null,
    dedupeKey: dailyEveningDedupeKey(day, user.id),
    eventType: DAILY_EVENING_EVENT_TYPE,
    web: typeof sendNotification === 'function' ? { ensure: ensureVapid, send: sendNotification } : null,
    native,
  });
  return outcomeOf(result);
}

function outcomeOf(result) {
  if (result.deduplicated) return { outcome: 'deduplicated', delivered: 0, failed: 0 };
  if (result.reason === 'recipient-not-subscribed') return { outcome: 'not-subscribed', delivered: 0, failed: 0 };
  if (result.reason) return { outcome: result.reason, delivered: 0, failed: 0 };
  if (!result.delivered) return { outcome: 'failed', delivered: 0, failed: result.failed };
  return { outcome: 'delivered', delivered: result.delivered, failed: result.failed };
}

/**
 * Notifica la domanda di OGGI (Europe/Rome) a ogni membro di coppia idoneo.
 * Nessun input dal chiamante oltre all'orologio: domanda e destinatari sono
 * decisi qui, lato server.
 *
 * @param admin  client Supabase service-role (o finto nei test)
 * @param options.now               Date corrente (iniettabile nei test)
 * @param options.ensureVapid       async () => void, validato PRIMA di consumare una chiave
 * @param options.sendNotification  async (subscription, payload, options) => void
 * @param options.native            trasporto nativo (native-push-transport.mjs) o null
 */
export async function dispatchDailyQuestionPush(admin, options) {
  const { now = new Date(), sendNotification, native = null } = options || {};
  // Read once for everyone sent together; a failed read is tried again by the next one.
  let vapid = null;
  const ensureVapid = typeof options?.ensureVapid === 'function'
    ? () => (vapid ||= Promise.resolve(options.ensureVapid()).catch((error) => { vapid = null; throw error; }))
    : undefined;
  const clock = romeClock(now);
  if (clock.hour < DAILY_QUESTION_SEND_START_HOUR || clock.hour >= DAILY_QUESTION_SEND_END_HOUR) {
    return { day: clock.day, reason: 'outside-window', delivered: 0, recipients: [] };
  }

  // La riga viene materializzata dal cron (private.materialize_daily_question)
  // subito prima di chiamare il worker; se manca ancora, riprova il run dopo.
  const { data: question, error: questionError } = await admin.from('daily_questions')
    .select('id,question_date')
    .eq('question_date', clock.day)
    .maybeSingle();
  if (questionError) throw questionError;
  if (!question?.id) return { day: clock.day, reason: 'question-not-ready', delivered: 0, recipients: [] };

  const { data: profiles, error: profilesError } = await selectAll((from, to) => admin.from('profiles')
    .select('id,couple_id,display_name').order('id').range(from, to));
  if (profilesError) throw profilesError;
  const members = (profiles || []).filter((profile) => profile.id && profile.couple_id);
  if (!members.length) return { day: clock.day, questionId: question.id, reason: 'no-members', delivered: 0, recipients: [] };
  const memberIds = members.map((member) => member.id);

  // Preferenza today: riga assente o lettura fallita = attiva (come send-web-push).
  const { data: preferences, error: preferenceError } = await selectIn(memberIds, (ids) => admin.from('notification_preferences')
    .select('user_id,today')
    .in('user_id', ids));
  const disabled = new Set(preferenceError ? [] : (preferences || [])
    .filter((preference) => preference.today === false)
    .map((preference) => preference.user_id));

  const { data: answers, error: answersError } = await selectAll((from, to) => admin.from('daily_answers')
    .select('user_id,created_at')
    .eq('question_id', question.id).order('user_id').range(from, to));
  if (answersError) throw answersError;
  const answered = new Set((answers || []).map((answer) => answer.user_id));
  const answeredAt = new Map((answers || []).map((answer) => [answer.user_id, answer.created_at]));
  const locales = await recipientLocales(admin, memberIds);

  // O3: chi aspetta stasera. Stessa coppia, due membri, la persona ha
  // risposto prima delle 20:30, io no, preferenza today attiva.
  const evening = inDailyEveningWindow(now);
  const eveningPartner = new Map();
  if (evening) {
    const byCouple = new Map();
    for (const member of members) byCouple.set(member.couple_id, [...(byCouple.get(member.couple_id) || []), member]);
    for (const couple of byCouple.values()) {
      if (couple.length !== 2) continue;
      for (const [user, partner] of [[couple[0], couple[1]], [couple[1], couple[0]]]) {
        if (disabled.has(user.id) || answered.has(user.id) || !answered.has(partner.id)) continue;
        if (!answeredBeforeEvening(answeredAt.get(partner.id), clock.day)) continue;
        eveningPartner.set(user.id, partner);
      }
    }
  }

  const { data: logged, error: loggedError } = await selectIn(memberIds.map((id) => dailyQuestionDedupeKey(question.id, id)), (keys) => admin.from('push_event_log')
    .select('dedupe_key')
    .in('dedupe_key', keys));
  if (loggedError) throw loggedError;
  const alreadyNotified = new Set((logged || []).map((row) => row.dedupe_key));

  // Più persone insieme (mapSome): con tante coppie il giro resta breve.
  const recipients = await mapSome(members, async (user) => {
    if (disabled.has(user.id)) return { userId: user.id, outcome: 'disabled-by-preference' };
    if (answered.has(user.id)) return { userId: user.id, outcome: 'already-answered' };
    if (eveningPartner.has(user.id)) return { userId: user.id, outcome: 'evening-reminder' };
    if (alreadyNotified.has(dailyQuestionDedupeKey(question.id, user.id))) return { userId: user.id, outcome: 'deduplicated' };
    // Un errore su un utente non blocca l'altro; nessuna chiave resta consumata
    // senza consegna, quindi il run successivo riprova.
    try {
      return { userId: user.id, ...await deliverToUser(admin, { question, user, locale: locales.get(user.id), ensureVapid, sendNotification, native }) };
    } catch (error) {
      return { userId: user.id, outcome: 'error', delivered: 0, failed: 0, error: error instanceof Error ? error.message : 'unknown' };
    }
  });
  const delivered = recipients.filter((recipient) => recipient.outcome === 'delivered').length;
  if (!evening) return { day: clock.day, questionId: question.id, delivered, recipients };

  let eveningRecipients = [];
  if (eveningPartner.size) {
    const { data: eveningLogged, error: eveningLoggedError } = await selectIn([...eveningPartner.keys()].map((id) => dailyEveningDedupeKey(clock.day, id)), (keys) => admin.from('push_event_log')
      .select('dedupe_key')
      .in('dedupe_key', keys));
    if (eveningLoggedError) throw eveningLoggedError;
    const eveningDone = new Set((eveningLogged || []).map((row) => row.dedupe_key));
    // Come stai che conta (D11/D19): at work or studying, the reminder waits
    // (no key claimed): this same run, every 10 minutes until 22, tries again.
    const quiet = await quietRecipients(admin, [...eveningPartner.keys()], now);
    const byId = new Map(members.map((member) => [member.id, member]));
    eveningRecipients = await mapSome([...eveningPartner], async ([userId, partner]) => {
      if (eveningDone.has(dailyEveningDedupeKey(clock.day, userId))) return { userId, outcome: 'deduplicated' };
      if (quiet.has(userId)) return { userId, outcome: 'deferred' };
      try {
        return { userId, ...await deliverEveningToUser(admin, { question, day: clock.day, user: byId.get(userId), partner, locale: locales.get(userId), ensureVapid, sendNotification, native }) };
      } catch (error) {
        return { userId, outcome: 'error', delivered: 0, failed: 0, error: error instanceof Error ? error.message : 'unknown' };
      }
    });
  }
  const eveningDelivered = eveningRecipients.filter((recipient) => recipient.outcome === 'delivered').length;
  return { day: clock.day, questionId: question.id, delivered, recipients, evening: { delivered: eveningDelivered, recipients: eveningRecipients } };
}
