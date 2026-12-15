// US Plus nell'app (piano docs/product/2026-12-02-us-plus.md §4 e §8, ramo 4;
// tavola «US Plus» approvata). Le regole del foglio (§4.1: mai nella prima
// settimana, di notte, in partita, quando l'altra persona sta giù, dopo un
// gesto; al massimo 1 al giorno e 3 a settimana; «Non ora» vale 7 giorni), i
// contatori, il modo «in arrivo»/«in vendita» e gli errori del server.
// Funzioni pure di plus.js, senza pagina.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../plus.js');

const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const DAY = 864e5;
// 10/12/2026 alle 11 di Roma (10:00 UTC, ora solare).
const NOON = Date.parse('2026-12-10T10:00:00Z');
const base = (over = {}) => ({ now: NOON, arrivedAt: '2026-11-01T10:00:00Z', shown: [], ...over });

test('il foglio sale da solo solo quando nessuna regola lo ferma', () => {
  assert.deepEqual(P.canAutoSheet(base()), { ok: true, why: '' });
});

test('le regole del foglio, nell’ordine del §4.1', () => {
  const why = (over) => P.canAutoSheet(base(over)).why;
  assert.equal(why({ active: true }), 'plus', 'con Plus mai');
  assert.equal(why({ waitlisted: true }), 'waitlisted', 'chi ha già chiesto l’avviso non lo rivede da solo');
  assert.equal(why({ arrivedAt: new Date(NOON - 6 * DAY).toISOString() }), 'first_week');
  assert.equal(why({ arrivedAt: '' }), 'first_week', 'senza la data di arrivo, prudenza');
  assert.equal(why({ guidedWeekOpen: true }), 'first_week');
  assert.equal(why({ notNowUntil: NOON + DAY }), 'not_now');
  assert.equal(why({ now: Date.parse('2026-12-10T22:30:00Z') }), 'night', 'le 23:30 di Roma');
  assert.equal(why({ now: Date.parse('2026-12-10T05:30:00Z') }), 'night', 'le 6:30 di Roma');
  assert.equal(why({ inGame: true }), 'in_game');
  for (const s of ['giu', 'malato', 'stanco']) assert.equal(why({ partnerStatus: s }), 'partner_down', s);
  assert.equal(why({ partnerStatus: 'bene' }), '');
  assert.equal(why({ lastGestureAt: NOON - 5 * 60000 }), 'after_gesture', 'dopo un Ti penso, un biglietto, una risposta');
  assert.equal(why({ lastGestureAt: NOON - 11 * 60000 }), '');
});

test('al massimo una volta al giorno e tre a settimana', () => {
  const why = (shown) => P.canAutoSheet(base({ shown })).why;
  assert.equal(why([NOON - 60 * 60000]), 'per_day');
  assert.equal(why([NOON - DAY, NOON - 2 * DAY]), '');
  assert.equal(why([NOON - DAY, NOON - 2 * DAY, NOON - 3 * DAY]), 'per_week');
  assert.equal(why([NOON - 8 * DAY, NOON - 9 * DAY, NOON - 10 * DAY]), '', 'la settimana scorre');
  assert.equal(why([NOON + DAY]), '', 'un orario nel futuro non conta');
});

test('il giorno è quello di Roma', () => {
  assert.deepEqual(P.romeParts(Date.parse('2026-12-10T23:30:00Z')), { day: '2026-12-11', hour: 0 });
  assert.deepEqual(P.romeParts(Date.parse('2026-07-10T22:30:00Z')), { day: '2026-07-11', hour: 0 }, 'ora legale');
});

test('in vendita solo dove Plus si vende e il codice degli acquisti c’è', () => {
  const sale = { sale: { android: true, ios: false } };
  assert.equal(P.modeOf({ active: true }, 'android', false), 'active');
  assert.equal(P.modeOf(sale, 'android', true), 'sale');
  assert.equal(P.modeOf(sale, 'android', false), 'soon', 'senza RevenueCat niente prezzi');
  assert.equal(P.modeOf(sale, 'ios', true), 'soon');
  assert.equal(P.modeOf(sale, 'web', true), 'soon', 'mai prezzi dal web');
  assert.equal(P.modeOf(null, 'android', true), 'soon', 'server di prima: in arrivo');
});

test('i contatori compaiono da 7 su 10 e da 35 su 40, mai con Plus', () => {
  assert.equal(P.counterLine('lasciato', { used: 6, limit: 10 }), '');
  assert.equal(P.counterLine('lasciato', { used: 7, limit: 10 }), '7 su 10 con foto e voce, questo mese');
  assert.equal(P.counterLine('lasciato', { used: 12, limit: 10 }), '10 su 10 con foto e voce, questo mese');
  assert.equal(P.counterLine('foto', { used: 34, limit: 40 }), '');
  assert.equal(P.counterLine('foto', { used: 38, limit: 40 }), '38 su 40 foto');
  assert.equal(P.counterLine('foto', { used: 50, limit: null }), '', 'con Plus nessun numero');
  assert.equal(P.counterLine('foto', null), '');
});

test('gli errori del server che chiedono Plus', () => {
  assert.deepEqual(P.quotaFromError({ message: 'plus quota reached', details: 'quota=lasciato;limit=10;resets_on=2027-01-01' }),
    { reason: 'lasciato', limit: 10, resetsOn: '2027-01-01' });
  assert.deepEqual(P.quotaFromError({ message: 'plus quota reached', detail: 'quota=foto;limit=40' }), { reason: 'foto', limit: 40, resetsOn: '' });
  assert.equal(P.quotaFromError({ message: 'plus required', details: 'feature=archivio;question_date=2026-12-01' }).reason, 'archivio');
  assert.deepEqual(P.quotaFromError({ message: 'weekly allowance exhausted', details: 'resets_on=2026-12-11' }), { reason: 'gioca', limit: null, resetsOn: '2026-12-11' });
  assert.equal(P.quotaFromError({ message: 'played today' }).reason, 'play_us');
  assert.equal(P.quotaFromError({ message: 'permission denied' }), null);
  assert.equal(P.quotaFromError(null), null);
});

test('i testi seguono la tavola: nessuno sconto, nessun conto alla rovescia, il testo resta libero', () => {
  assert.deepEqual([P.PRICE.annual, P.PRICE.monthly, P.PRICE.trialDays], ['24,99 €', '4,99 €', 7]);
  for (const k of ['gioca', 'vetrina', 'play_us', 'bacheca', 'archivio', 'lasciato', 'foto', 'icone', 'plus']) {
    assert.ok(P.COPY[k]?.title && P.COPY[k]?.text, k);
    assert.doesNotMatch(P.COPY[k].text, /sconto|offerta|scade|solo oggi|ultim/i, k);
  }
  assert.equal(P.COPY.lasciato.alt, 'Scrivi un biglietto');
  assert.match(P.COPY.lasciato.text, /biglietto scritto/);
});

test('plus.js e plus.css sono nella pagina, nelle due build e nel service worker', () => {
  const html = read('index.html');
  assert.match(html, /<script defer src="\/plus\.js\?v=[^"]+"><\/script>/);
  assert.match(html, /href="\/plus\.css\?v=[^"]+"/);
  for (const f of ['scripts/build-capacitor-web.mjs', 'scripts/build-cloudflare-pages.mjs']) {
    assert.match(read(f), /'plus\.js'/, f);
    assert.match(read(f), /'plus\.css'/, f);
  }
  assert.match(read('service-worker.js'), /versioned\("\/plus\.js"\)/);
  assert.match(read('service-worker.js'), /versioned\("\/plus\.css"\)/);
  assert.match(read('navigation.js'), /name:'plus'/, 'Indietro chiude il foglio');
  assert.doesNotMatch(read('plus.js'), /listenForNativeBackButton/, 'un solo ascoltatore di Indietro, in navigation.js');
});
