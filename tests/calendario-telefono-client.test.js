// Noi: gli impegni dal calendario del telefono (founder, 07/12/2026, opzione A),
// the client side. The plugin exists only in the app: without it the button
// and the first sheet stay hidden, the partner's commitments are still read.
// A sync replaces all of this person's rows; with «Solo Impegnato» the title
// never leaves the phone. Plus the wiring of the native plugin.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const P = require('../phone-calendar.js');

const NOW = Date.parse('2026-12-07T10:00:00Z');
const events = [
  { id: '11:1765101600000', calendarId: '3', title: '  Palestra  ', allDay: false, start: 1765101600000, end: 1765105200000 },
  { id: '12:1765152000000', calendarId: '3', title: 'Ferie', allDay: true, startDate: '2026-12-10', endDate: '2026-12-12' },
  { id: '13:1765101600000', calendarId: '9', title: 'Dentista (altro calendario)', allDay: false, start: 1765101600000, end: 1765105200000 },
  { id: '', calendarId: '3', title: 'senza id', allDay: false, start: 1, end: 2 },
  { id: '14:x', calendarId: '3', title: 'date rotte', allDay: true, startDate: 'domani', endDate: '2026-12-12' }
];

test('prefs: whatever is in storage becomes safe choices', () => {
  assert.deepEqual(P.normalizePrefs(null), { asked: false, enabled: false, calendars: [], titles: 'full', lastSyncAt: 0 });
  const p = P.normalizePrefs({ asked: true, enabled: 'yes', calendars: [3, '3', '', 'x'.repeat(201), '7'], titles: 'nope', lastSyncAt: -5 });
  assert.deepEqual(p, { asked: true, enabled: false, calendars: ['3', '7'], titles: 'full', lastSyncAt: 0 });
  assert.equal(P.normalizePrefs({ titles: 'busy' }).titles, 'busy');
});

test('sync: only with the import on and a calendar, at most every 15 minutes, never hidden or twice at once', () => {
  const on = P.normalizePrefs({ enabled: true, calendars: ['3'] });
  assert.equal(P.shouldSync({ now: NOW, prefs: on }), true);
  assert.equal(P.shouldSync({ now: NOW, prefs: { ...on, lastSyncAt: NOW - 14 * 60000 } }), false);
  assert.equal(P.shouldSync({ now: NOW, prefs: { ...on, lastSyncAt: NOW - 15 * 60000 } }), true);
  assert.equal(P.shouldSync({ now: NOW, prefs: { ...on, lastSyncAt: NOW - 60000 }, force: true }), true, 'a change in the settings');
  assert.equal(P.shouldSync({ now: NOW, prefs: { ...on, enabled: false } }), false);
  assert.equal(P.shouldSync({ now: NOW, prefs: { ...on, calendars: [] } }), false);
  assert.equal(P.shouldSync({ now: NOW, prefs: on, hidden: true }), false);
  assert.equal(P.shouldSync({ now: NOW, prefs: on, inFlight: true }), false);
  const { from, to } = P.window60(NOW);
  assert.equal(new Date(from).getHours(), 0, 'from this local midnight');
  assert.equal(Math.round((to - from) / 864e5), 60, 'the next 60 days');
});

test('payload: only the chosen calendars, only id, title, times, all day, calendar id', () => {
  const sent = P.buildPayload(events, { enabled: true, calendars: ['3'], titles: 'full' });
  assert.deepEqual(sent, [
    { key: '11:1765101600000', calendar: '3', title: 'Palestra', all_day: false, start: new Date(1765101600000).toISOString(), end: new Date(1765105200000).toISOString() },
    { key: '12:1765152000000', calendar: '3', title: 'Ferie', all_day: true, start: '2026-12-10', end: '2026-12-12' }
  ]);
  for (const item of sent) assert.deepEqual(Object.keys(item).sort(), ['all_day', 'calendar', 'end', 'key', 'start', 'title']);
  const many = Array.from({ length: 700 }, (_, i) => ({ ...events[0], id: `e${i}` }));
  assert.equal(P.buildPayload(many, { calendars: ['3'] }).length, 500, 'at most 500');
});

test('«Solo Impegnato»: the title never leaves the phone', () => {
  const sent = P.buildPayload(events, { enabled: true, calendars: ['3', '9'], titles: 'busy' });
  assert.equal(sent.length, 3);
  assert.ok(sent.every((item) => item.title === null));
  const json = JSON.stringify(sent);
  for (const title of ['Palestra', 'Ferie', 'Dentista']) assert.ok(!json.includes(title), title);
});

test('dates: a whole day covers start to end, a timed one stops just before its end', () => {
  assert.deepEqual(P.datesOf({ is_all_day: true, start_date: '2026-12-30', end_date: '2027-01-01' }), ['2026-12-30', '2026-12-31', '2027-01-01']);
  const local = (d, h) => new Date(2026, 11, d, h).toISOString();
  assert.deepEqual(P.datesOf({ is_all_day: false, starts_at: local(7, 9), ends_at: local(7, 10) }), ['2026-12-07']);
  assert.deepEqual(P.datesOf({ is_all_day: false, starts_at: local(7, 22), ends_at: local(8, 0) }), ['2026-12-07'], 'ends at midnight: one day');
  assert.deepEqual(P.datesOf({ is_all_day: false, starts_at: local(7, 22), ends_at: local(9, 2) }), ['2026-12-07', '2026-12-08', '2026-12-09']);
  const rows = P.toEntries([{ user_id: 'u', event_key: 'k', title: null, is_all_day: true, start_date: '2026-12-10', end_date: '2026-12-10' }, { title: 'no key' }]);
  assert.deepEqual(rows, [{ id: 'k', owner_id: 'u', title: null, is_all_day: true, starts_at: null, ends_at: null, start_date: '2026-12-10', end_date: '2026-12-10', dates: ['2026-12-10'] }]);
});

test('account label: Google, the phone, or the account name', () => {
  assert.equal(P.accountLabel({ accountType: 'com.google', accountName: 'x@gmail.com' }), 'Google');
  assert.equal(P.accountLabel({ accountType: 'LOCAL' }), 'Sul telefono');
  assert.equal(P.accountLabel({ accountType: 'caldav', accountName: 'iCloud' }), 'iCloud');
  assert.equal(P.accountLabel({ accountType: 'exchange' }), 'Exchange');
});

// ---- The runtime, in a small fake page (its objects come from another realm).
const plain = (value) => JSON.parse(JSON.stringify(value));
function fakePage({ native = null, profile = { id: 'me', couple_id: 'c1' }, store = {}, rpc = null } = {}) {
  const elements = {};
  const el = (id) => elements[id] || (elements[id] = {
    id, hidden: true, textContent: '', innerHTML: '', attrs: {}, listeners: {},
    classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    querySelectorAll() { return []; }
  });
  for (const id of ['usNoiV2PhoneCal', 'usPhoneCalIntro', 'usPhoneCalSheet', 'usPhoneCalBody', 'usPhoneCalIntroText', 'bond']) el(id);
  const calls = [];
  const sb = { rpc: async (name, args) => { calls.push({ name, args }); if (rpc) return rpc(name, args); return name ==='phone_calendar_between' ? { data: [{ user_id: 'partner', event_key: 'p1', title: 'Lavoro', is_all_day: false, starts_at: '2026-12-08T08:00:00Z', ends_at: '2026-12-08T16:00:00Z' }], error: null } : { data: 1, error: null }; } };
  const window = {
    usProfile: profile,
    UsPlatform: { isNative: Boolean(native), isPluginAvailable: (name) => Boolean(native) && name === 'UsPhoneCalendar', getNativePlugin: () => native },
    UsIdentity: { current: () => ({ partnerName: 'Bea' }) },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    addEventListener() {}, dispatchEvent() {}, CustomEvent: class { constructor(type) { this.type = type; } },
    setTimeout: () => 0,
    document: { readyState: 'complete', hidden: false, body: { getAttribute: () => null }, getElementById: el, addEventListener() {} }
  };
  const context = vm.createContext({ window, sb, console: { warn() {}, info() {} }, Date, JSON, Set, Array, Object, Number, String, Math, Promise });
  vm.runInContext(read('phone-calendar.js'), context);
  return { api: window.UsPhoneCalendar, el, calls, store, window };
}

const nativePlugin = (overrides = {}) => ({
  status: async () => ({ access: 'granted' }),
  requestAccess: async () => ({ access: 'granted' }),
  listCalendars: async () => ({ calendars: [{ id: '3', name: 'Lavoro', accountType: 'com.google', color: '#3366ff', primary: true }] }),
  events: async () => ({ events }),
  openEvent: async () => ({ opened: true }),
  ...overrides
});

test('browser: no plugin, no button and nothing read from a phone; the partner is still shown', async () => {
  const page = fakePage();
  assert.equal(page.api.available(), false);
  assert.equal(page.el('usNoiV2PhoneCal').hidden, true, 'the button stays hidden');
  assert.equal(await page.api.sync({ force: true }), false);
  assert.ok(!page.calls.some((c) => c.name === 'phone_calendar_replace'));
  const rows = await page.api.readCouple('2026-12-01', '2026-12-31');
  assert.deepEqual(plain(page.calls.at(-1)), { name: 'phone_calendar_between', args: { p_from: '2026-12-01', p_to: '2026-12-31' } });
  assert.equal(rows[0].title, 'Lavoro');
  assert.equal(rows[0].owner_id, 'partner');
  assert.deepEqual(plain(await page.api.readCouple('2026-12-31', '2026-12-01')), [], 'a span backwards reads nothing');
});

test('app: the plugin shows the button; a sync replaces all of mine with the chosen calendars', async () => {
  let asked = null;
  const page = fakePage({ native: nativePlugin({ events: async (args) => { asked = args; return { events }; } }), store: { 'us:phone-calendar:v1:me': JSON.stringify({ asked: true, enabled: true, calendars: ['3'] }) } });
  assert.equal(page.api.available(), true);
  assert.equal(page.el('usNoiV2PhoneCal').hidden, false);
  assert.equal(await page.api.sync(), true);
  assert.deepEqual(plain(asked.calendarIds), ['3']);
  assert.equal(Math.round((asked.to - asked.from) / 864e5), 60);
  const call = page.calls.find((c) => c.name === 'phone_calendar_replace');
  assert.deepEqual(plain(call.args.p_events.map((e) => e.key)), ['11:1765101600000', '12:1765152000000']);
  assert.equal(await page.api.sync(), false, 'again at once: not before 15 minutes');
  assert.ok(JSON.parse(page.store['us:phone-calendar:v1:me']).lastSyncAt > 0);
});

test('app: «Solo Impegnato» sends no title; import off or permission gone sends nothing', async () => {
  const page = fakePage({ native: nativePlugin(), store: { 'us:phone-calendar:v1:me': JSON.stringify({ asked: true, enabled: true, calendars: ['3'], titles: 'busy' }) } });
  await page.api.sync({ force: true });
  const call = page.calls.find((c) => c.name === 'phone_calendar_replace');
  assert.ok(call.args.p_events.length && call.args.p_events.every((e) => e.title === null));
  assert.ok(!JSON.stringify(call.args).includes('Palestra'));

  const off = fakePage({ native: nativePlugin(), store: { 'us:phone-calendar:v1:me': JSON.stringify({ asked: true, enabled: false, calendars: ['3'] }) } });
  assert.equal(await off.api.sync({ force: true }), false);
  const denied = fakePage({ native: nativePlugin({ status: async () => ({ access: 'denied' }) }), store: { 'us:phone-calendar:v1:me': JSON.stringify({ asked: true, enabled: true, calendars: ['3'] }) } });
  assert.equal(await denied.api.sync({ force: true }), false);
  for (const p of [off, denied]) assert.ok(!p.calls.some((c) => c.name === 'phone_calendar_replace'));
});

test('app: unlinking deletes what was sent', async () => {
  const page = fakePage({ native: nativePlugin(), store: { 'us:phone-calendar:v1:me': JSON.stringify({ asked: true, enabled: true, calendars: ['3'] }) } });
  assert.equal(await page.api.clearServer(), true);
  assert.equal(page.calls.at(-1).name, 'phone_calendar_clear');
});

// ---- Blocco D4 (piano Antigravity, 18/12/2026): a sync in flight must not swallow the
// switch to «Solo Impegno», nor bring back the rows after «Scollega».
const flush = async (times = 8) => { for (let i = 0; i < times; i += 1) await new Promise((resolve) => setImmediate(resolve)); };
const onPrefs = (extra = {}) => ({ 'us:phone-calendar:v1:me': JSON.stringify({ asked: true, enabled: true, calendars: ['3'], titles: 'full', ...extra }) });

test('D4 «Solo Impegno» scelto mentre un sync è in volo: il sync forzato va in coda e parte subito dopo, senza titoli', async () => {
  const replaces = [];
  const rpc = (name, args) => (name === 'phone_calendar_replace' ? new Promise((resolve) => replaces.push({ args, resolve })) : { data: 1, error: null });
  const page = fakePage({ native: nativePlugin(), rpc, store: onPrefs() });
  const first = page.api.sync();
  await flush();
  assert.equal(replaces.length, 1, 'il primo invio è in volo');
  assert.ok(replaces[0].args.p_events.some((e) => e.title === 'Palestra'), 'partito con «Titolo e orario»');

  // Impostazioni: «Solo Impegno», poi chiudi il foglio (closeSettings → sync forzato).
  await page.api.openSettings();
  const sheet = page.el('usPhoneCalSheet');
  await sheet.listeners.change[0]({ target: { value: 'busy', matches: (s) => s === 'input[name="usPhoneCalTitles"]' } });
  sheet.listeners.click[0]({ target: { closest: (s) => (s === '[data-phone-cal-close]' ? {} : null) } });
  await flush();
  assert.equal(replaces.length, 1, 'mai due invii insieme');
  assert.equal(page.api.readPrefs().titles, 'busy');

  replaces[0].resolve({ data: 2, error: null });
  assert.equal(await first, true);
  await flush();
  assert.equal(replaces.length, 2, 'il sync forzato in coda parte appena finisce il primo');
  const sent = replaces[1].args.p_events;
  assert.ok(sent.length && sent.every((e) => e.title === null), 'con la preferenza nuova: nessun titolo');
  assert.ok(!JSON.stringify(replaces[1].args).includes('Palestra'));
  replaces[1].resolve({ data: 2, error: null });
  await flush();
  assert.equal(replaces.length, 2, 'una sola ripetizione');
});

test('D4 clearServer() durante una phone_calendar_replace in volo: i dati non tornano dopo', async () => {
  const server = { rows: [{ key: 'vecchio' }] };
  const landing = [];
  const rpc = (name, args) => {
    if (name === 'phone_calendar_replace') return new Promise((resolve) => landing.push(() => { server.rows = args.p_events; resolve({ data: args.p_events.length, error: null }); }));
    if (name === 'phone_calendar_clear') { server.rows = []; return { data: 1, error: null }; }
    return { data: 1, error: null };
  };
  const page = fakePage({ native: nativePlugin(), rpc, store: onPrefs() });
  const run = page.api.sync();
  await flush();
  assert.equal(landing.length, 1, 'la sostituzione è partita');
  assert.equal(await page.api.clearServer(), true);
  assert.deepEqual(server.rows, []);
  landing[0](); // the replace reaches the server after the clear
  assert.equal(await run, false, 'il sync superato non conta come riuscito');
  await flush();
  assert.deepEqual(plain(server.rows), [], 'dopo la cancellazione gli impegni non tornano');
  assert.equal(page.calls.at(-1).name, 'phone_calendar_clear', 'l’ultima parola è la cancellazione');
  assert.equal(page.api.readPrefs().lastSyncAt, 0, 'nessun sync segnato come fatto');
});

test('D4 clearServer() mentre il telefono si legge: nessuna phone_calendar_replace parte', async () => {
  let release;
  const page = fakePage({ native: nativePlugin({ events: () => new Promise((resolve) => { release = () => resolve({ events }); }) }), store: onPrefs() });
  const run = page.api.sync();
  await flush();
  assert.equal(typeof release, 'function', 'il telefono si sta leggendo');
  assert.equal(await page.api.clearServer(), true);
  release();
  assert.equal(await run, false);
  assert.ok(!page.calls.some((c) => c.name === 'phone_calendar_replace'), 'niente ripopola il server');
});

test('Noi: the calendar read carries the phone commitments; Noi shows them apart, read only', () => {
  const calendar = read('calendar.js');
  assert.match(calendar, /window\.UsPhoneCalendar\?\.readCouple\?\.\(start,end\)/);
  assert.match(calendar, /phone:Array\.isArray\(phone\)\?phone:\[\]/);
  const noi = read('noi-v2.js');
  assert.match(noi, /for\(const e of data\?\.phone\|\|\[\]\)/);
  assert.match(noi, /title:e\.title\|\|'Impegno'/);
  assert.match(noi, /'dal tuo calendario':`dal calendario di \$\{personName\(item\.ownerId\)\}`/);
  assert.match(noi, /us-noi-v2-item is-phone/);
  assert.match(noi, /icon\('device-mobile'\)/);
  // «Liberi insieme» is not fed with them (rimandata).
  assert.doesNotMatch(noi.match(/function freeEvenings[\s\S]*?\n}\n/)[0], /phone/);
});

test('page: button in Noi top right, the two sheets, the scripts and styles everywhere they are served', () => {
  const html = read('index.html');
  assert.match(html, /<div class="us-noi-v2-tools">\s*<!--[^>]*-->\s*<button type="button" class="us-noi-v2-phone" id="usNoiV2PhoneCal" aria-label="Calendario del telefono" aria-haspopup="dialog" hidden>/);
  assert.match(html, /id="usPhoneCalIntro"[\s\S]*Porta i tuoi impegni in Noi[\s\S]*US legge, non cambia né cancella niente[\s\S]*Solo i prossimi 60 giorni[\s\S]*Lo cambi quando vuoi da Noi, in alto a destra[\s\S]*Collega il calendario[\s\S]*Non ora/);
  assert.match(html, /id="usPhoneCalSheet"[^>]*data-us-modal[\s\S]*Calendario del telefono/);
  assert.match(html, /<script defer src="\/phone-calendar\.js\?v=[^"]+"><\/script>\s*<script defer src="\/noi-v2\.js/);
  assert.match(html, /<link rel="stylesheet" href="\/phone-calendar\.css\?v=[^"]+"\/>/);
  for (const file of ['scripts/build-cloudflare-pages.mjs', 'scripts/build-capacitor-web.mjs']) {
    assert.match(read(file), /'phone-calendar\.js'/, file);
    assert.match(read(file), /'phone-calendar\.css'/, file);
  }
  const sw = read('service-worker.js');
  assert.match(sw, /versioned\("\/phone-calendar\.js"\)/);
  assert.match(sw, /versioned\("\/phone-calendar\.css"\)/);
  const app = read('app.js');
  assert.match(app, /usRunWhenIdle\(\(\)=>window\.UsPhoneCalendar\?\.onForeground\?\.\('launch'\)/);
  assert.match(app, /usAfterForeground\(\(\)=>window\.UsPhoneCalendar\?\.onForeground\?\.\('resume'\)/);
  // Light and dark: tokens, plus the Giorno actions in ceralacca.
  const css = read('phone-calendar.css');
  assert.match(css, /var\(--us-color-surface\)/);
  assert.match(css, /:root\[data-us-luce="giorno"\] \.us-phone-cal \.primary/);
  assert.match(css, /min-height:44px|height:44px/);
});

test('native plugin: read only, wired like the other local plugins on Android and iOS', () => {
  const pkg = JSON.parse(read('native-plugins/us-phone-calendar/package.json'));
  assert.equal(pkg.name, '@us/phone-calendar');
  assert.deepEqual(pkg.capacitor, { android: { src: 'android' }, ios: { src: 'ios' } });
  assert.match(read('package.json'), /"@us\/phone-calendar": "file:native-plugins\/us-phone-calendar"/);
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.packages[''].dependencies['@us/phone-calendar'], 'file:native-plugins/us-phone-calendar');
  assert.equal(lock.packages['node_modules/@us/phone-calendar'].link, true);
  assert.match(read('android/capacitor.settings.gradle'), /project\(':us-phone-calendar'\)\.projectDir = new File\('\.\.\/native-plugins\/us-phone-calendar\/android'\)/);
  assert.match(read('android/app/capacitor.build.gradle'), /implementation project\(':us-phone-calendar'\)/);
  const spm = read('ios/App/CapApp-SPM/Package.swift');
  assert.match(spm, /\.package\(name: "UsPhoneCalendar", path: "\.\.\/\.\.\/\.\.\/native-plugins\/us-phone-calendar"\)/);
  assert.match(spm, /\.product\(name: "UsPhoneCalendar", package: "UsPhoneCalendar"\)/);
  assert.match(read('native-plugins/us-phone-calendar/Package.swift'), /name: "UsPhoneCalendar"/);

  const manifest = read('native-plugins/us-phone-calendar/android/src/main/AndroidManifest.xml');
  assert.match(manifest, /android\.permission\.READ_CALENDAR/);
  assert.doesNotMatch(manifest, /<uses-permission[^>]*WRITE_CALENDAR/);
  const java = read('native-plugins/us-phone-calendar/android/src/main/java/com/usapp/phonecalendar/UsPhoneCalendarPlugin.java');
  assert.match(java, /@CapacitorPlugin\(\s*name = "UsPhoneCalendar"/);
  for (const method of ['status', 'requestAccess', 'listCalendars', 'events', 'openEvent']) assert.match(java, new RegExp(`public void ${method}\\(PluginCall call\\)`), method);
  assert.match(java, /CalendarContract\.Instances/);
  assert.doesNotMatch(java, /EVENT_LOCATION|DESCRIPTION|Attendees|ORGANIZER|\.insert\(|\.update\(|\.delete\(/, 'never place, notes, guests; never a write');
  const swift = read('native-plugins/us-phone-calendar/ios/Sources/UsPhoneCalendarPlugin/UsPhoneCalendarPlugin.swift');
  assert.match(swift, /jsName = "UsPhoneCalendar"/);
  assert.match(swift, /requestFullAccessToEvents/);
  assert.match(swift, /requestAccess\(to: \.event/);
  assert.doesNotMatch(swift, /\.location|\.notes|\.attendees|\.organizer|\.save\(|\.remove\(/, 'never place, notes, guests; never a write');

  const plist = read('ios/App/App/Info.plist');
  const text = 'US legge i tuoi impegni per mostrarli nel calendario di Noi. Non cambia niente.';
  for (const key of ['NSCalendarsFullAccessUsageDescription', 'NSCalendarsUsageDescription']) {
    assert.match(plist, new RegExp(`<key>${key}</key>\\s*<string>${text.replace(/\./g, '\\.')}</string>`), key);
    assert.match(read('ios/App/App/it.lproj/InfoPlist.strings'), new RegExp(`"${key}" = "${text.replace(/\./g, '\\.')}";`));
    assert.match(read('ios/App/App/en.lproj/InfoPlist.strings'), new RegExp(`"${key}" = "US reads your calendar events to show them in the Us calendar`));
  }
});

test('privacy: what is read, what is kept, and that it goes when unlinking or deleting the account', () => {
  const it = read('privacy.html');
  assert.match(it, /<b>Calendario del telefono\.<\/b>/);
  assert.match(it, /Mai luogo, invitati o note/);
  assert.match(it, /cancellati quando scolleghi il calendario, esci dalla coppia o elimini l’account/);
  assert.match(it, /la batteria, gli impegni del calendario del telefono, le preferenze di notifica/);
  const en = read('privacy-en.html');
  assert.match(en, /<b>Phone calendar\.<\/b>/);
  assert.match(en, /Never the place, the guests or the notes/);
  assert.match(en, /deleted when you disconnect the calendar, leave the couple or delete your account/);
});
