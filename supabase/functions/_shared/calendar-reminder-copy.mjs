// Testo della notifica dei promemoria del calendario (calendar-reminders-worker).
// Modulo puro: niente Deno, niente rete, così i test Node lo eseguono davvero.
// Le Edge Function girano in UTC: ora e giorno si leggono sempre nel fuso
// dell'app, mai dall'orologio del server.
// Lingua (1.7.2): `locale` è quella del destinatario (profiles.locale, letta con
// recipientLocales); 'en' dà il testo inglese, tutto il resto l'italiano di sempre.

export const REMINDER_TIMEZONE = 'Europe/Rome';

export function humanOffset(offsetMinutes, locale = 'it') {
  const en = locale === 'en';
  if (offsetMinutes === 1440) return en ? 'Tomorrow' : 'Domani';
  if (offsetMinutes === 60) return en ? 'In one hour' : 'Tra un’ora';
  return en ? `In ${offsetMinutes} minutes` : `Tra ${offsetMinutes} minuti`;
}

// { date: 'YYYY-MM-DD', time: 'HH:MM' } dell'istante `ms` nel fuso indicato.
function inZone(ms, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

function nextDay(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

// Se il destinatario è chi ha chiesto il promemoria → «Tra un’ora: Titolo»,
// «Domani alle 20:30: Cena»; se è l'altra persona → «<nome> ti ricorda:
// Cena alle 20:30 ♡», e «…: Cena, domani alle 20:30 ♡» quando l'evento cade
// il giorno dopo (i «1 giorno prima» e quelli di tutto il giorno, la sera prima).
// In inglese: «In one hour: Title», «Tomorrow at 20:30: Dinner»,
// «<name> reminds you: Dinner, tomorrow at 20:30 ♡». Il nome viene dal profilo
// di chi l'ha chiesto; senza nome «La tua persona» / «Your person».
export function reminderBody({ selfRecipient, requesterName, title, allDay, startsAt, startDate, offsetMinutes, nowMs, timeZone = REMINDER_TIMEZONE, locale = 'it' }) {
  const en = locale === 'en';
  const startMs = allDay ? NaN : Date.parse(startsAt || '');
  const start = Number.isFinite(startMs) ? inZone(startMs, timeZone) : null;
  const at = start ? `${en ? 'at' : 'alle'} ${start.time}` : '';
  if (selfRecipient) {
    const lead = humanOffset(offsetMinutes, locale);
    return `${offsetMinutes === 1440 && at ? `${lead} ${at}` : lead}: ${title}`;
  }
  const eventDay = allDay ? String(startDate || '') : start?.date;
  const tomorrow = Boolean(eventDay) && eventDay === nextDay(inZone(nowMs, timeZone).date);
  const tomorrowWord = en ? 'tomorrow' : 'domani';
  const when = tomorrow ? `, ${at ? `${tomorrowWord} ${at}` : tomorrowWord}` : at ? ` ${at}` : '';
  const who = requesterName || (en ? 'Your person' : 'La tua persona');
  return `${who} ${en ? 'reminds you' : 'ti ricorda'}: ${title}${when} ♡`;
}
