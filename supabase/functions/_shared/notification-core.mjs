// Native Notifications V1 — the one US notification domain.
//
// Pure/injectable (like the other *-core.mjs): runs unchanged under Deno (Edge
// Functions) and Node (tests, with fake admin and transports).
//
// A producer validates the event (actor, recipient, couple) and the content
// preference, builds ONE canonical notification with buildNotification() and
// hands it to deliverNotification(). Transports only serialize it:
//
//   * Web Push  → the payload the service worker already reads (unchanged keys);
//   * FCM v1    → Android (native-push-transport.mjs);
//   * APNs      → iOS     (native-push-transport.mjs).
//
// Dedupe stays LOGICAL: the dispatcher claims the event key in push_event_log
// once, then fans out to every device of every transport inside that claim.
// Transports never claim keys, so Web Push can never "use up" an event before
// the native transport sees it (and vice versa). Delivered to 0 devices → the
// key is released, so a later retry can still deliver.

import { selectIn } from './many-rows.mjs';

export const NOTIFICATION_SCHEMA_VERSION = 1;

// Allow-listed navigation targets. A payload can only name one of these; the
// app maps each to a surface. There is no URL in the contract.
// US 1.0: 'events' opens Eventi (mesiversario / anniversario).
// Lavagna V1 (03/11/2026): 'lavagna' opens the board in Noi.
// La bacheca, fase 2 (27/11/2026): 'bacheca' opens the board of Ricordi on a thing.
export const NOTIFICATION_TARGETS = Object.freeze(['home', 'today', 'think', 'left_for_you', 'quiz', 'bond', 'calendar', 'events', 'lavagna', 'bacheca']);
export const NOTIFICATION_CHANNELS = Object.freeze(['partner', 'reminders']);
export const NOTIFICATION_CATEGORIES = Object.freeze(['think', 'play']);
// iPhone sounds shipped in the app (ios/App/App/*.caf); anything else is the default sound.
export const NOTIFICATION_SOUNDS = Object.freeze(['trovami.caf']);
// US 1.0: the copy follows the RECIPIENT's profiles.locale; anything but 'en'
// (null = not chosen yet, a missing column, a failed read) is Italian.
export const NOTIFICATION_LOCALES = Object.freeze(['it', 'en']);
export const normalizeLocale = (value) => (value === 'en' ? 'en' : 'it');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAG = /^[a-z0-9:_-]{1,96}$/i;
const HOURS_12 = 60 * 60 * 12;
const name = (value, en = false) => value || (en ? 'Your person' : 'La tua persona');
const pick = (en, it, english) => (en ? english : it);
const own = (map, key) => (typeof key === 'string' && Object.hasOwn(map, key) ? map[key] : null);

// US 1.0 copy rules: Italian with no "Today", "Bond", "XP" or "quest"; US
// English with the app glossary (Thinking of you, Left for you, Question of
// the day, Missions, Sync, This or that). Android shows its own generic text
// (FCM data-only, #187): this copy reaches Web Push and iOS only.
const DAILY_TITLE = (en) => pick(en, 'US. · La domanda di oggi', 'US. · Question of the day');
const CHALLENGE_TITLE = (en) => pick(en, 'US. · La sfida della settimana', 'US. · This week’s challenge');
const THINK_REACTION_COPY = Object.freeze({
  heart: (n, en) => pick(en, `${n} ti manda un cuore ♥`, `${n} sends you a heart ♥`),
  hug: (n, en) => pick(en, `${n} ti manda un abbraccio`, `${n} sends you a hug`),
  miss_you: (n, en) => pick(en, `${n}: mi manchi`, `${n}: I miss you`),
});
const DAILY_REACTION_COPY = Object.freeze({
  heart: (n, en) => pick(en, `${n} ha messo ♥ alla tua risposta`, `${n} left a ♥ on your answer`),
  cry: (n, en) => pick(en, `${n}: mi hai fatto commuovere`, `${n}: you moved me`),
});
// Come stai che conta (27/11/2026, D7/D16): the gesture answering my Come
// stai, like a Ti penso («Bea: Ti mando un abbraccio»). The same nine as the
// SQL (respond_member_status) and member-status.js GESTURES.
export const STATUS_GESTURES = Object.freeze(['abbraccio', 'riposati', 'respira', 'cuore', 'festa', 'forza', 'spacca', 'buon_viaggio', 'buon_appetito']);
const STATUS_REPLY_COPY = Object.freeze({
  abbraccio: (n, en) => pick(en, `${n}: Ti mando un abbraccio`, `${n}: Sending you a hug`),
  riposati: (n, en) => pick(en, `${n}: Riposati`, `${n}: Get some rest`),
  respira: (n, en) => pick(en, `${n}: Respira, ci sono io`, `${n}: Breathe, I’m here`),
  cuore: (n, en) => pick(en, `${n} ti manda un cuore ♡`, `${n} sends you a heart ♡`),
  festa: (n) => `${n}: 🎉`,
  forza: (n, en) => pick(en, `${n}: Forza!`, `${n}: You’ve got this!`),
  spacca: (n, en) => pick(en, `${n}: Spacca tutto!`, `${n}: Crush it!`),
  buon_viaggio: (n, en) => pick(en, `${n}: Buon viaggio`, `${n}: Safe travels`),
  buon_appetito: (n, en) => pick(en, `${n}: Buon appetito`, `${n}: Enjoy your meal`),
});
function relationshipCopy(a, en) {
  const months = Number(a.months);
  if (a.kind === 'anniversary') {
    const years = Math.round(months / 12);
    return {
      title: pick(en, 'US. · Anniversario ♡', 'US. · Anniversary ♡'),
      body: years === 1 ? pick(en, 'Oggi fate un anno insieme', 'One year together today') : pick(en, `Oggi fate ${years} anni insieme`, `${years} years together today`),
    };
  }
  // Every 100 days together (29/10/2026); 1000 has its own name.
  if (a.kind === 'days') {
    const days = Number(a.days);
    return {
      title: days === 1000 ? pick(en, 'US. · Mille giorni ♡', 'US. · A thousand days ♡') : pick(en, `US. · ${days} giorni ♡`, `US. · ${days} days ♡`),
      body: pick(en, `Oggi fate ${days} giorni insieme`, `${days} days together today`),
    };
  }
  if (a.kind === 'monthiversary') {
    return {
      title: pick(en, 'US. · Mesiversario ♡', 'US. · Monthiversary ♡'),
      body: months === 1 ? pick(en, 'Oggi fate un mese insieme', 'One month together today') : pick(en, `Oggi fate ${months} mesi insieme`, `${months} months together today`),
    };
  }
  return { title: a.title, body: a.body };
}

// US vi ricorda (27/11/2026): the strongest dated lines of the characters and
// what US hung on the bacheca, at most one a day (us-ricorda-push-core.mjs).
// One tag: a newer line replaces the older. They open Oggi, where the line is.
const RICORDA = Object.freeze({ title: 'US.', tag: 'us-ricorda', target: 'home', channel: 'reminders', urgency: 'normal' });
// The name inside a sentence: lower case when there is none.
const midName = (value, en = false) => value || (en ? 'your person' : 'la tua persona');
// Italian prepositions with the name: «di Bea» but «della tua persona», «a Bea» but «alla tua persona».
const diName = (p) => (p === 'la tua persona' ? 'della tua persona' : `di ${p}`);
const aName = (p) => (p === 'la tua persona' ? 'alla tua persona' : `a ${p}`);
// Capsula del tempo: «il 25 dicembre» / «on 25 December», the day in Rome.
const capsuleDay = (value, en = false) => {
  const at = new Date(value);
  if (!value || Number.isNaN(at.getTime())) return en ? 'on its day' : 'il giorno scelto';
  const parts = new Intl.DateTimeFormat(en ? 'en-GB' : 'it-IT', { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' }).formatToParts(at);
  const n = Number(parts.find((p) => p.type === 'day')?.value);
  const month = parts.find((p) => p.type === 'month')?.value || '';
  if (en) return `on ${n} ${month}`;
  // il 1° gennaio, l'8 dicembre, l'11 marzo, il 25 dicembre.
  return n === 1 ? `il 1° ${month}` : n === 8 || n === 11 ? `l’${n} ${month}` : `il ${n} ${month}`;
};
const yearsCopy = (n, en) => (Number(n) === 1 ? pick(en, 'un anno', 'one year') : pick(en, `${Number(n)} anni`, `${Number(n)} years`));
function yearAgoCopy(a, en) {
  if (a.source === 'meet' && a.title) return pick(en, `Un anno fa, oggi: «${a.title}» ♡`, `A year ago today: “${a.title}” ♡`);
  if (a.source === 'idea' && a.title) return pick(en, `Un anno fa avete fatto «${a.title}» ♡`, `A year ago you did “${a.title}” ♡`);
  if (a.place) return pick(en, `Un anno fa, oggi, eravate a ${a.place} ♡`, `A year ago today you were in ${a.place} ♡`);
  return pick(en, 'Un anno fa, oggi: un vostro ricordo ♡', 'A year ago today: one of your memories ♡');
}
// I richiami di US (14/12/2026, tavola dei testi approvata): one true thing of the couple in
// every line. `variant` (0, 1, …) is chosen by the worker from the person and the day, so
// the same line never comes twice in a row. The partner's name comes from the profile.
const nth = (list, variant) => list[(Number.isInteger(Number(variant)) ? Math.abs(Number(variant)) : 0) % list.length];
const IT_NUMBERS = ['zero', 'un', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove', 'venti'];
// «due giorni», «dodici giorni», «35 giorni» / «2 days»; cap: at the start of a sentence
const dayWords = (n, en, cap = false) => {
  const w = en ? `${n} days` : `${n >= 2 && n <= 20 ? IT_NUMBERS[n] : n} giorni`;
  return cap ? w.charAt(0).toUpperCase() + w.slice(1) : w;
};
const memoryDay = (value, en) => {
  // «del 2 dicembre» / «from 2 December»; «dell’8 dicembre», «dell’11 marzo», «del 1° gennaio»
  const at = new Date(`${value}T12:00:00Z`);
  if (!value || Number.isNaN(at.getTime())) return '';
  const parts = new Intl.DateTimeFormat(en ? 'en-GB' : 'it-IT', { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' }).formatToParts(at);
  const n = Number(parts.find((x) => x.type === 'day')?.value);
  const month = parts.find((x) => x.type === 'month')?.value || '';
  if (en) return `from ${n} ${month}`;
  return n === 1 ? `del 1° ${month}` : n === 8 || n === 11 ? `dell’${n} ${month}` : `del ${n} ${month}`;
};
function richiamoNonApriCopy(a, en) {
  const P = name(a.name, en), p = midName(a.name, en), days = Math.max(2, Number(a.days) || 2);
  if (a.what === 'risposta') return nth([
    pick(en, `${P} ha risposto alla domanda di oggi. Manca solo la tua.`, `${P} answered today’s question. Only yours is missing.`),
    pick(en, `Sono ${dayWords(days, en)} che non passi. ${P} ti ha lasciato una risposta: la leggi appena rispondi anche tu.`, `${dayWords(days, en, true)} since you stopped by. ${P} left you an answer: you can read it once you answer too.`),
  ], a.variant);
  if (a.what === 'foto') return pick(en, `${P} ha messo una foto nuova mentre non c’eri.`, `${P} added a new photo while you were away.`);
  if (a.what === 'postit') return pick(en, `Sulla lavagna di Noi c’è un post-it ${diName(p)} per te.`, `There is a sticky note from ${p} for you on the Us board.`);
  const question = en ? a.questionEn : a.question;
  if (question && !(days >= 3 && Number(a.variant) % 2)) return pick(en, `La domanda di oggi: «${question}» Bastano due minuti.`, `Today’s question: “${question}” Two minutes is all it takes.`);
  return pick(en, `${dayWords(days, en, true)} senza di te in US. Oggi ${p} e la domanda del giorno ti aspettano.`, `${dayWords(days, en, true)} without you in US. Today ${p} and the question of the day are waiting for you.`);
}
function richiamoRicordiCopy(a, en) {
  const days = Math.max(10, Number(a.days) || 10), when = memoryDay(a.date, en);
  const list = [];
  if (when) list.push(pick(en, `L’ultima foto insieme è ${when}. Ne mettiamo una di questi giorni?`, `Your last photo together is ${when}. Shall we add one soon?`));
  if (a.place) list.push(pick(en, `Il vostro album si è fermato a ${a.place}, ${days} giorni fa. Cosa avete fatto dopo?`, `Your album stopped in ${a.place}, ${days} days ago. What have you done since?`));
  list.push(pick(en, `${dayWords(days, en, true)} senza un ricordo. Anche una foto di stasera va bene.`, `${dayWords(days, en, true)} without a memory. A photo from tonight will do.`));
  return nth(list, a.variant);
}
const RICHIAMO_MAI = Object.freeze({
  trovami: (p, en) => pick(en, `Tieni premuto il cuore in basso: il telefono ${diName(p)} vibra finché le vostre dita non si trovano.`, `Hold the heart at the bottom: ${p}’s phone vibrates until your fingers find each other.`),
  capsula: (p, en) => pick(en, `Puoi chiudere una capsula per ${p}: la apre il giorno che scegli tu, alle 9.`, `You can seal a capsule for ${p}: it opens on the day you choose, at 9 am.`),
  play_us: (p, en) => pick(en, `Play Us: una sfida al giorno da fare insieme, nello stesso momento. Stasera con ${p}?`, `Play Us: one challenge a day to play together, at the same time. Tonight with ${p}?`),
  lasciato: (p, en) => pick(en, `Lascia ${aName(p)} qualcosa da trovare: un biglietto, una foto o un vocale. Lo apre appena entra in US.`, `Leave ${p} something to find: a note, a photo or a voice message. They open it as soon as they open US.`),
});
// What a richiamo is about, the one word Android turns into its own kind (native-push-transport.mjs).
export const RICHIAMI = Object.freeze(['risposta', 'foto', 'postit', 'domanda', 'ricordi', 'trovami', 'capsula', 'play_us', 'lasciato']);
const RICHIAMI_DAYS = Object.freeze(['domanda', 'ricordi']);
const RICHIAMO_TARGET = Object.freeze({ trovami: 'home', capsula: 'left_for_you', play_us: 'quiz', lasciato: 'left_for_you' });

function bachecaCopy(a, en) {
  if (a.reason === 'un_anno_fa') return a.place
    ? pick(en, `In bacheca c’è ${a.place}, un anno fa ♡`, `On your board: ${a.place}, a year ago ♡`)
    : pick(en, 'US vi ha appeso in bacheca un ricordo di un anno fa ♡', 'US pinned a memory from a year ago on your board ♡');
  if (a.reason === 'traguardo' && Number(a.count) > 0) return pick(en, `In bacheca c’è un timbro nuovo: ${Number(a.count)} ricordi ♡`, `A new stamp on your board: ${Number(a.count)} memories ♡`);
  if (a.reason === 'tenuta') return pick(en, 'In bacheca c’è una cosa vostra di questa settimana ♡', 'Something of yours from this week is on your board ♡');
  return pick(en, 'In bacheca c’è il ricordo della settimana ♡', 'The memory of the week is on your board ♡');
}

// The catalogue: for every logical event, ONE title/body/target/channel/urgency.
// Each entry receives (args, en): en is true when the recipient reads English.
const CATALOGUE = Object.freeze({
  test: (a, en) => ({ title: 'US.', body: pick(en, 'Notifiche attive. US può raggiungerti anche quando è chiusa ♡', 'Notifications are on. US can reach you even when it is closed ♡'), target: 'home', tag: 'us-push-test', channel: 'reminders', urgency: 'normal' }),
  think: (a, en) => ({ title: 'US.', body: Number(a.count) > 1
    ? pick(en, `${name(a.senderName)} ti ha pensato ${Number(a.count)} volte ♡`, `${name(a.senderName, true)} thought of you ${Number(a.count)} times ♡`)
    : pick(en, `${name(a.senderName)} ti sta pensando ♡`, `${name(a.senderName, true)} is thinking of you ♡`), target: 'think', ref: a.messageId, tag: `think-${a.messageId}`, channel: 'partner', urgency: 'high', category: 'think', plural: Number(a.count) > 1, times: Number(a.count) }),
  // O7: the reaction itself, with the name ("Bea ti manda un abbraccio").
  think_reaction: (a, en) => ({ title: pick(en, 'US. · Ti penso', 'US. · Thinking of you'), body: own(THINK_REACTION_COPY, a.reaction)?.(name(a.senderName, en), en) || pick(en, `${name(a.senderName)} ha reagito al tuo Ti penso`, `${name(a.senderName, true)} reacted to your Thinking of you`), target: 'home', ref: a.messageId, tag: `think-reaction-${a.messageId}`, channel: 'partner', urgency: 'normal' }),
  daily_answer: (a, en) => ({ title: DAILY_TITLE(en), body: pick(en, `${name(a.senderName)} ha risposto. Ora tocca a te.`, `${name(a.senderName, true)} answered. Your turn now.`), target: 'today', ref: a.questionId, tag: `daily-answer-${a.questionId}`, channel: 'partner', urgency: 'normal' }),
  daily_reveal: (a, en) => ({ title: DAILY_TITLE(en), body: pick(en, 'Le vostre risposte sono pronte ♡', 'Your answers are ready ♡'), target: 'today', ref: a.questionId, tag: `daily-reveal-${a.questionId}`, channel: 'partner', urgency: 'normal' }),
  // O2: the partner reacted to MY answer of the Question of the day.
  daily_reaction: (a, en) => ({ title: DAILY_TITLE(en), body: own(DAILY_REACTION_COPY, a.reaction)?.(name(a.senderName, en), en) || pick(en, `${name(a.senderName)} ha reagito alla tua risposta`, `${name(a.senderName, true)} reacted to your answer`), target: 'today', ref: a.questionId, tag: `daily-reaction-${a.questionId}`, channel: 'partner', urgency: 'normal' }),
  // O3: one evening reminder when the partner already answered and you did not.
  daily_evening: (a, en) => ({ title: DAILY_TITLE(en), body: pick(en, `${name(a.senderName)} ha già risposto. Tocca a te ♡`, `${name(a.senderName, true)} already answered. Your turn ♡`), target: 'today', ref: a.questionId, tag: `daily-evening-${a.questionId}`, channel: 'reminders', urgency: 'normal' }),
  daily_question: (a, en) => ({ title: DAILY_TITLE(en), body: pick(en, 'C’è una nuova domanda per voi.', 'There is a new question for you two.'), target: 'today', ref: a.questionId, tag: `daily-question-${a.questionId}`, channel: 'reminders', urgency: 'normal' }),
  // N5: "Bea ha fatto «titolo». Ora tocca a te", opens Missioni (target bond).
  quest_confirmed: (a, en) => ({ title: pick(en, 'US. · Missioni', 'US. · Missions'), body: a.questTitle ? pick(en, `${name(a.senderName)} ha fatto «${a.questTitle}». Ora tocca a te`, `${name(a.senderName, true)} did “${a.questTitle}”. Your turn now`) : pick(en, `${name(a.senderName)} ha fatto una missione. Ora tocca a te`, `${name(a.senderName, true)} did a mission. Your turn now`), target: 'bond', ref: a.questId, tag: `quest-${a.questId}`, channel: 'partner', urgency: 'normal' }),
  left_for_you: (a, en) => ({ title: 'US.', body: pick(en, `${name(a.senderName)} ti ha lasciato qualcosa ♡`, `${name(a.senderName, true)} left something for you ♡`), target: 'left_for_you', ref: a.itemId, tag: `left-for-you:${a.itemId}`, channel: 'partner', urgency: 'high' }),
  // Capsula del tempo (13/12/2026): left today with its day, then on the day at
  // 9:00 «Oggi puoi aprire la capsula». One tag: the second replaces the first.
  // Never what is inside.
  capsule_sealed: (a, en) => ({ title: 'US.', body: pick(en, `${name(a.senderName)} ti ha lasciato una capsula del tempo: si apre ${capsuleDay(a.opensAt, en)} ♡`, `${name(a.senderName, true)} left you a time capsule: it opens ${capsuleDay(a.opensAt, en)} ♡`), target: 'left_for_you', ref: a.itemId, tag: `capsule-${a.itemId}`, channel: 'partner', urgency: 'high' }),
  capsule_open: (a, en) => ({ title: 'US.', body: pick(en, `Oggi puoi aprire la capsula ${diName(midName(a.senderName))} ♡`, `Today you can open ${midName(a.senderName, true)}’s time capsule ♡`), target: 'left_for_you', ref: a.itemId, tag: `capsule-${a.itemId}`, channel: 'partner', urgency: 'high', ttl: 60 * 60 * 24 }),
  // G11: game pushes name the game ("Bea ha giocato a «Ridete»: tocca a te").
  game_waiting: (a, en) => ({ title: pick(en, 'US. · Gioca', 'US. · Play'), body: a.gameName ? pick(en, `${name(a.senderName)} ha giocato a «${a.gameName}»: tocca a te`, `${name(a.senderName, true)} played “${a.gameName}”: your turn`) : pick(en, `${name(a.senderName)} ha giocato: tocca a te`, `${name(a.senderName, true)} played: your turn`), target: 'quiz', ref: a.sessionId, tag: a.tag, channel: 'partner', urgency: 'normal' }),
  game_reveal: (a, en) => ({ title: pick(en, 'US. · Gioca', 'US. · Play'), body: a.gameName ? pick(en, `Risposte pronte per «${a.gameName}» ♡`, `Answers ready for “${a.gameName}” ♡`) : pick(en, 'Le vostre risposte sono pronte ♡', 'Your answers are ready ♡'), target: 'quiz', ref: a.sessionId, tag: a.tag, channel: 'partner', urgency: 'normal' }),
  game_weekly_created: (a, en) => ({ title: pick(en, 'US. · Gioca', 'US. · Play'), body: pick(en, `${name(a.senderName)} ha lasciato la domanda della settimana ♡`, `${name(a.senderName, true)} left this week's question ♡`), target: 'quiz', tag: a.tag, channel: 'partner', urgency: 'normal' }),
  game_weekly_turn: (a, en) => ({ title: pick(en, 'US. · Gioca', 'US. · Play'), body: pick(en, 'Questa settimana la domanda la scegli tu.', 'This week you choose the question.'), target: 'quiz', tag: a.tag, channel: 'reminders', urgency: 'normal' }),
  // Play Us (28/11/2026): the live invite lasts 3 minutes, so the push dies with it.
  // Lock screen (13/12/2026): «Accetta» on the iPhone (category play), and Time
  // Sensitive so it passes a Focus: it lives 3 minutes.
  play_invite: (a, en) => ({ category: 'play', interruption: 'time-sensitive', title: pick(en, 'US. · Play Us', 'US. · Play Us'), body: pick(en, `${name(a.senderName)} ti sfida a Play Us ♡`, `${name(a.senderName, true)} challenges you to Play Us ♡`), target: 'quiz', ref: a.sessionId, tag: `play-invite-${a.sessionId}`, channel: 'partner', urgency: 'high', ttl: 180 }),
  // Trovami (13/12/2026, ex Toccatevi): the partner has a finger on the Trovami page and
  // calls you. «Bea ti cerca: metti il dito qui» never guesses a gender (founder, tavola
  // «US · Trovami»). Time Sensitive and our long heartbeat on the iPhone; on Android it rings
  // for 30 s (UsGuardedMessagingService). At most 1 a minute and 5 every 10 minutes
  // (trovami-push-core.mjs); it lives a minute: an old call means nothing. sentAt: when the
  // server sent it, so Android can measure the delay (UsTouch latency).
  touch: (a, en) => ({ interruption: 'time-sensitive', sound: 'trovami.caf', sentAt: a.sentAt, title: pick(en, 'US. · Trovami', 'US. · Find me'), body: pick(en, `${name(a.senderName)} ti cerca: metti il dito qui ♡`, `${name(a.senderName, true)} is looking for you: put your finger here ♡`), target: 'home', tag: 'us-trovami', channel: 'partner', urgency: 'high', ttl: 60 }),
  calendar_reminder: (a, en) => ({ title: pick(en, 'US. · Calendario', 'US. · Calendar'), body: a.body, target: 'calendar', ref: a.entryId, tag: `calendar-reminder-${a.reminderId}`, channel: 'reminders', urgency: 'high' }),
  // A11/N7: mesiversario / anniversario, no points in the text, opens Eventi.
  relationship: (a, en) => ({ ...relationshipCopy(a, en), target: a.kind ? 'events' : 'home', tag: a.tag, channel: 'reminders', urgency: 'normal', ttl: 60 * 60 * 24 }),
  // Lavagna V1: the partner drew; one tag, so a newer line replaces the older.
  lavagna: (a, en) => ({ title: pick(en, 'US. · Lavagna', 'US. · Board'), body: pick(en, `${name(a.senderName)} ha disegnato sulla lavagna`, `${name(a.senderName, true)} drew on the board`), target: 'lavagna', ref: a.strokeId, tag: 'us-lavagna', channel: 'partner', urgency: 'normal' }),
  // Noi, Fase B.3 (D15): a new post-it on the lavagna, same tag as the drawing
  // (one line for the board), it opens the board too.
  postit: (a, en) => ({ title: pick(en, 'US. · Lavagna', 'US. · Board'), body: pick(en, `${name(a.senderName)} ti ha lasciato un post-it`, `${name(a.senderName, true)} left you a sticky note`), target: 'lavagna', ref: a.noteId, tag: 'us-lavagna', channel: 'partner', urgency: 'normal' }),
  // La bacheca, fase 2 (27/11/2026): a post-it of the partner on a thing of the
  // board. Never its text; ref is the post-it, the app centres the board on its thing.
  bacheca_postit: (a, en) => ({ title: pick(en, 'US. · Preferiti', 'US. · Favourites'), body: pick(en, `${name(a.senderName)} ha scritto su un vostro preferito`, `${name(a.senderName, true)} wrote on one of your favourites`), target: 'bacheca', ref: a.noteId, tag: 'us-bacheca-postit', channel: 'partner', urgency: 'normal' }),
  // La sfida della settimana (03/11/2026): Monday its title, Saturday a
  // reminder, and for a couple apart the other one's photo. They open Gioca.
  challenge_new: (a, en) => ({ title: CHALLENGE_TITLE(en), body: a.title || pick(en, 'C’è una nuova sfida per voi ♡', 'There is a new challenge for you two ♡'), target: 'quiz', ref: a.challengeId, tag: `challenge-new-${a.challengeId}`, channel: 'reminders', urgency: 'normal' }),
  challenge_reminder: (a, en) => ({ title: CHALLENGE_TITLE(en), body: a.shortTitle ? pick(en, `Domani è l’ultimo giorno per «${a.shortTitle}» ♡`, `Tomorrow is the last day for “${a.shortTitle}” ♡`) : pick(en, 'Domani è l’ultimo giorno per la sfida ♡', 'Tomorrow is the last day for the challenge ♡'), target: 'quiz', ref: a.challengeId, tag: `challenge-reminder-${a.challengeId}`, channel: 'reminders', urgency: 'normal' }),
  challenge_photo: (a, en) => ({ title: CHALLENGE_TITLE(en), body: pick(en, `${name(a.senderName)} ha messo la sua foto: manca solo la tua`, `${name(a.senderName, true)} added their photo: only yours is missing`), target: 'quiz', ref: a.challengeId, tag: `challenge-photo-${a.challengeId}`, channel: 'partner', urgency: 'normal' }),
  ricorda_birthday_week: (a, en) => ({ ...RICORDA, body: pick(en, `Tra una settimana è il compleanno ${diName(midName(a.name))}. C’è tempo per una sorpresa ♡`, `${name(a.name, true)}’s birthday is a week away. There is time for a surprise ♡`) }),
  ricorda_birthday: (a, en) => ({ ...RICORDA, body: pick(en, `Oggi è il compleanno ${diName(midName(a.name))}. Un pensiero vale tantissimo ♡`, `Today is ${midName(a.name, true)}’s birthday. A thought means a lot ♡`) }),
  ricorda_anniversary_week: (a, en) => ({ ...RICORDA, body: pick(en, `Tra una settimana fate ${yearsCopy(a.years, en)} insieme. Ci pensiamo? ♡`, `One week until ${yearsCopy(a.years, en)} together. Shall we plan something? ♡`) }),
  ricorda_year_ago: (a, en) => ({ ...RICORDA, body: yearAgoCopy(a, en) }),
  // I richiami di US (14/12/2026): the same tag and title as US vi ricorda, one a day in all.
  richiamo_non_apri: (a, en) => ({ ...RICORDA, body: richiamoNonApriCopy(a, en), target: a.what === 'postit' ? 'lavagna' : 'home', richiamo: a.what, times: a.days }),
  richiamo_ricordi: (a, en) => ({ ...RICORDA, body: richiamoRicordiCopy(a, en), target: 'home', richiamo: 'ricordi', times: a.days }),
  richiamo_mai: (a, en) => ({ ...RICORDA, body: (own(RICHIAMO_MAI, a.what) || RICHIAMO_MAI.trovami)(midName(a.name, en), en), target: own(RICHIAMO_TARGET, a.what) || 'home', richiamo: own(RICHIAMO_MAI, a.what) ? a.what : 'trovami' }),
  ricorda_bacheca: (a, en) => ({ ...RICORDA, title: pick(en, 'US. · Bacheca', 'US. · Board'), body: bachecaCopy(a, en) }),
  // Come stai che conta: one answer per state (tag per person, a newer one replaces it). Opens Oggi.
  status_response: (a, en) => ({ title: pick(en, 'US. · Come stai', 'US. · How are you'), body: own(STATUS_REPLY_COPY, a.gesture)?.(name(a.senderName, en), en) || pick(en, `${name(a.senderName)} ha risposto al tuo Come stai ♡`, `${name(a.senderName, true)} answered how you are ♡`), target: 'home', tag: 'us-status-response', channel: 'partner', urgency: 'high', gesture: own(STATUS_REPLY_COPY, a.gesture) ? a.gesture : null }),
  // A2: the partner accepted the invite; sent once, to the creator.
  // L'invito che si rinnova (27/11/2026): to whoever still waits, day 1 and day 3.
  invite_reminder: (a, en) => ({ title: 'US.', body: Number(a.day) >= 3
    ? pick(en, 'Ancora in attesa: rimanda il codice alla tua persona. Vale 14 giorni.', 'Still waiting: send your person the code again. It lasts 14 days.')
    : pick(en, 'Il vostro spazio vi aspetta: manda il codice alla tua persona ♡', 'Your space is waiting: send the code to your person ♡'), target: 'home', tag: a.tag, channel: 'reminders', urgency: 'normal', ttl: 60 * 60 * 12 }),
  partner_joined: (a, en) => ({ title: 'US.', body: pick(en, `${name(a.senderName)} ha accettato l’invito: il vostro spazio è pronto`, `${name(a.senderName, true)} joined: your space is ready`), target: 'home', tag: 'us-partner-joined', channel: 'partner', urgency: 'normal' }),
});
export const NOTIFICATION_TYPES = Object.freeze(Object.keys(CATALOGUE));

const clean = (value, max) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');

/** The canonical, validated notification for one logical event. Throws on anything off-contract. */
export function buildNotification(type, args = {}) {
  const make = CATALOGUE[type];
  if (!make) throw new Error('notification_type_invalid');
  const raw = make(args, normalizeLocale(args?.locale) === 'en');
  const notification = {
    v: NOTIFICATION_SCHEMA_VERSION,
    type,
    title: clean(raw.title, 80),
    body: clean(raw.body, 180),
    target: raw.target,
    ref: typeof raw.ref === 'string' && UUID.test(raw.ref) ? raw.ref.toLowerCase() : null,
    tag: raw.tag,
    channel: raw.channel,
    category: raw.category || null,
    // iPhone interruption level: only 'time-sensitive' (the Play Us invite), otherwise the default.
    interruption: raw.interruption === 'time-sensitive' ? 'time-sensitive' : null,
    // iPhone sound: one shipped in the app (Trovami's heartbeat), otherwise the default.
    sound: NOTIFICATION_SOUNDS.includes(raw.sound) ? raw.sound : 'default',
    // Trovami (13/12/2026): when the server sent it, ms; 0 for every other kind.
    sentAt: type === 'touch' && Number.isSafeInteger(raw.sentAt) && raw.sentAt > 0 ? raw.sentAt : 0,
    urgency: raw.urgency === 'high' ? 'high' : 'normal',
    ttl: Number.isInteger(raw.ttl) && raw.ttl > 0 && raw.ttl <= 60 * 60 * 24 * 7 ? raw.ttl : HOURS_12,
    // Native badge semantics are intentionally binary: "US has something new".
    // The client clears it only after the private app is visible and unlocked.
    badge: Number.isInteger(raw.badge) && raw.badge >= 0 ? raw.badge : 1,
    // I cuori (27/11/2026): «N volte»: there were several, so Android picks
    // the plural kind (native-push-transport.mjs ANDROID_PLURAL_KINDS).
    plural: raw.plural === true,
    // Ti penso ×N (27/11/2026, founder: the number is not private): how many
    // times, 2..99, only on a plural notification; 0 otherwise. Android gets
    // it as the one numeric field n of the plural kinds (native-push-transport.mjs).
    // I richiami di US (14/12/2026): the days of the domanda and ricordi ones travel the same way.
    times: (raw.plural === true || (type.startsWith('richiamo_') && RICHIAMI_DAYS.includes(raw.richiamo))) && Number.isFinite(raw.times) && raw.times >= 2 ? Math.min(99, Math.floor(raw.times)) : 0,
    // I richiami di US: what this one is about (RICHIAMI) or null; Android turns it into its own kind.
    richiamo: type.startsWith('richiamo_') && RICHIAMI.includes(raw.richiamo) ? raw.richiamo : null,
    // Come stai che conta (27/11/2026): the gesture of a status_response, one
    // of STATUS_GESTURES or null; Android turns it into its own kind.
    gesture: type === 'status_response' && STATUS_GESTURES.includes(raw.gesture) ? raw.gesture : null,
  };
  if (!notification.title || !notification.body) throw new Error('notification_copy_missing');
  if (!NOTIFICATION_TARGETS.includes(notification.target)) throw new Error('notification_target_invalid');
  if (typeof notification.tag !== 'string' || !TAG.test(notification.tag)) throw new Error('notification_tag_invalid');
  if (!NOTIFICATION_CHANNELS.includes(notification.channel)) throw new Error('notification_channel_invalid');
  if (notification.category && !NOTIFICATION_CATEGORIES.includes(notification.category)) throw new Error('notification_category_invalid');
  return Object.freeze(notification);
}

/**
 * US 1.0: the language of each recipient (profiles.locale, added by
 * 20261014230000). A missing row, a missing column (Edge deployed before the
 * SQL) or a failed read means Italian: a push is never blocked by the language.
 * @returns Map<userId, 'it'|'en'>
 */
export async function recipientLocales(admin, userIds) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  const locales = new Map(ids.map((id) => [id, 'it']));
  if (!ids.length) return locales;
  try {
    const { data, error } = await selectIn(ids, (part) => admin.from('profiles').select('id,locale').in('id', part));
    if (error) return locales;
    for (const row of data || []) if (locales.has(row?.id)) locales.set(row.id, normalizeLocale(row.locale));
  } catch (_) {
    // Italian.
  }
  return locales;
}

export async function recipientLocale(admin, userId) {
  return (await recipientLocales(admin, [userId])).get(userId) || 'it';
}

/** Web Push wire format: exactly the keys service-worker.js has always read. */
export function webPushPayload(notification) {
  return JSON.stringify({
    title: notification.title,
    body: notification.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: notification.tag,
    target: notification.target,
    url: `/?open=${encodeURIComponent(notification.target)}&from=push`,
  });
}

export function webPushOptions(notification) {
  return { TTL: notification.ttl, urgency: notification.urgency };
}

async function releaseClaim(admin, dedupeKey) {
  if (dedupeKey) await admin.from('push_event_log').delete().eq('dedupe_key', dedupeKey);
}

function nativeReady(native) {
  return Boolean(native && typeof native.ready === 'function' && (native.ready('fcm') || native.ready('apns')));
}

/**
 * Delivers ONE logical notification to every device of the recipients.
 *
 * @param admin                 service-role client (or a fake)
 * @param options.notification  buildNotification(...) result
 * @param options.recipientIds  already authorized + preference-filtered by the producer
 * @param options.coupleId      couple of the event; native rows of another couple are skipped
 * @param options.senderId      push_event_log.sender_id (null for system events)
 * @param options.dedupeKey     logical key (null = no dedupe, e.g. the test notification)
 * @param options.eventType     push_event_log.event_type
 * @param options.web           { ensure?: async () => void, send: async (subscription, payload, options) => void }
 * @param options.native        native transport ({ ready(provider), send(device, notification) }) or null
 * @returns {delivered, failed} | {delivered:0, failed:0, deduplicated:true} | {delivered:0, failed:0, reason}
 */
export async function deliverNotification(admin, options) {
  const { notification, recipientIds = [], coupleId, senderId = null, dedupeKey = null, eventType, web = null, native = null } = options || {};
  const recipients = [...new Set(recipientIds.filter(Boolean))];
  if (!notification || !recipients.length) return { delivered: 0, failed: 0, reason: 'no-recipient' };

  // Configuration first, before any key is consumed (F2C rule). A missing Web
  // Push configuration only blocks the event when no native transport could
  // deliver it instead.
  let webError = null;
  const webEnabled = Boolean(web && typeof web.send === 'function');
  if (webEnabled && typeof web.ensure === 'function') {
    try { await web.ensure(); } catch (error) { webError = error; }
  }
  const nativeEnabled = nativeReady(native);
  if (webError && !nativeEnabled) throw webError;

  if (dedupeKey) {
    const { error: claimError } = await admin.from('push_event_log').insert({
      dedupe_key: dedupeKey,
      couple_id: coupleId,
      sender_id: senderId,
      event_type: eventType,
    });
    if (claimError?.code === '23505') return { delivered: 0, failed: 0, deduplicated: true };
    if (claimError) throw claimError;
  }

  let subscriptions = [];
  let devices = [];
  try {
    if (webEnabled) {
      const query = admin.from('push_subscriptions').select('id,endpoint,p256dh,auth_key');
      const { data, error } = await (recipients.length === 1 ? query.eq('user_id', recipients[0]) : query.in('user_id', recipients));
      if (error) throw error;
      subscriptions = data || [];
    }
    if (nativeEnabled) {
      const { data, error } = await admin.from('device_push_tokens')
        .select('id,user_id,couple_id,installation_id,token,platform,provider,apns_environment')
        .in('user_id', recipients);
      if (error) throw error;
      // A row registered under another couple (re-pair, stale row) never receives this couple's events.
      devices = (data || []).filter((device) => !coupleId || device.couple_id === coupleId);
    }
  } catch (error) {
    await releaseClaim(admin, dedupeKey);
    throw error;
  }

  const webTargets = webError ? [] : subscriptions;
  const nativeTargets = devices.filter((device) => native.ready(device.provider));
  if (!webTargets.length && !nativeTargets.length) {
    await releaseClaim(admin, dedupeKey);
    if (webError && subscriptions.length) throw webError;
    if (devices.length) return { delivered: 0, failed: 0, reason: 'transport-unconfigured' };
    return { delivered: 0, failed: 0, reason: 'recipient-not-subscribed' };
  }

  let delivered = 0;
  let failed = 0;
  if (webTargets.length) {
    const payload = webPushPayload(notification);
    const sendOptions = webPushOptions(notification);
    for (const subscription of webTargets) {
      try {
        await web.send({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth_key } }, payload, sendOptions);
        delivered += 1;
      } catch (error) {
        failed += 1;
        const status = Number(error?.statusCode || 0);
        if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('id', subscription.id);
      }
    }
  }
  for (const device of nativeTargets) {
    let result;
    try {
      result = await native.send(device, notification);
    } catch (_) {
      result = { ok: false, outcome: 'transient' };
    }
    if (result?.ok) { delivered += 1; continue; }
    failed += 1;
    // Only a provider verdict on the TOKEN removes it; transient, auth and payload errors keep it.
    if (result?.outcome === 'invalid-token') await admin.from('device_push_tokens').delete().eq('id', device.id);
  }

  if (!delivered) await releaseClaim(admin, dedupeKey);
  return { delivered, failed };
}
