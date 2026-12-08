// US V3 — Noi cleanup (icons, calendar, Lavagna), Gioca hierarchy and the
// Sintonia tab that scrolls like every other page.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const html = read('index.html');
const noiJs = read('noi-v2.js');
const noiCss = read('noi-v2.css');
const worker = read('service-worker.js');
const bond = html.match(/<main id="bond"[\s\S]*?<\/main>/)?.[0] || '';
// 1.0: the old Lavagna that followed Noi V2 is gone; the Sintonia card comes next.
const noi = bond.match(/<section class="us-noi-v2"[\s\S]*?<\/section>\s*\n\s*<article class="noi-resonance"/)?.[0] || '';

// ------------------------------------------------------------------ icons
test('Noi icons: well-formed markup, your character instead of the gear, a real list icon', () => {
  assert.ok(noi.length > 1000, 'Noi V2 markup found');
  assert.doesNotMatch(html, /<span class="us-icon"\s+<img/, 'no half-open icon tag (the old grey square)');
  // Redesign definitivo, fase 2 (D6): your character opens the Profilo; no gear.
  assert.doesNotMatch(noi, /us-noi-v2-settings/);
  assert.match(noi, /class="us-me us-noi-v2-me" data-us-self onclick="go\('settings',\{nav:true\}\)"/);
  // Noi, Fase A (24/11/2026): one calendar, no «Mese / Prossimi»; no tiles.
  assert.doesNotMatch(noi, /id="usNoiV2ModeList"|>Prossimi<\/button>/);
  assert.doesNotMatch(noi, /data-noi-open-link/);
});

test('Icons: every data-us-icon used by the shell is mapped to an official Phosphor SVG that is precached', () => {
  const css = ['ui-foundation.css', 'noi-v2.css', 'oggi-look.css', 'styles.css', 'settings2.css'].map(read).join('\n');
  const used = new Set();
  for (const source of [html, noiJs, read('oggi-look.js')]) {
    for (const m of source.matchAll(/data-us-icon="([a-z-]+)"/g)) used.add(m[1]);
    for (const m of source.matchAll(/\bicon\('([a-z-]+)'\)/g)) used.add(m[1]);
  }
  assert.ok(used.size > 15);
  for (const name of used) {
    const rule = css.match(new RegExp(`\\.us-icon\\[data-us-icon="${name}"\\]\\{--us-icon-src:url\\("(\\/assets\\/icons\\/phosphor\\/[a-z-]+\\.svg)"\\)(?:;--us-icon-fill:url\\("(\\/assets\\/icons\\/phosphor\\/[a-z-]+-fill\\.svg)"\\);--us-icon-tint-alpha:\\.5)?\\}`));
    assert.ok(rule, `${name} has a mapping`);
    assert.ok(fs.existsSync(path.join(ROOT, rule[1].slice(1))), `${rule[1]} exists`);
    assert.ok(worker.includes(`"${rule[1]}"`), `${rule[1]} is precached for offline/native`);
    // Icone a due toni (24/11/2026): the fill under the outline is the official Phosphor file too, precached.
    if (rule[2]) {
      assert.ok(fs.existsSync(path.join(ROOT, rule[2].slice(1))), `${rule[2]} exists`);
      assert.ok(worker.includes(`"${rule[2]}"`), `${rule[2]} is precached`);
    }
  }
  for (const file of ['list-bullets', 'chalkboard-simple', 'palette']) {
    const svg = read(`assets/icons/phosphor/${file}-regular.svg`);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 256 256" fill="currentColor"><path d="/, `${file} is the untouched Phosphor regular glyph`);
  }
});

// ------------------------------------------------------------------ Lavagna, add, Quest, Eventi
test('Noi: + and «Aggiungi a questo giorno» open the existing create form; the week stays inside Noi', () => {
  assert.match(noiJs, /mode=requestedMode==='week'\?'week':'calendar';/, 'La nostra settimana stays inside Noi');
  assert.doesNotMatch(noiJs, /data-noi-open-link|function openLink/, 'Noi nuova: no tiles to Missioni, Eventi, Note');
  assert.match(noiJs, /window\.UsCalendarLinks\.createForDate\(selected\)/);
  const cal = read('calendar.js');
  // The old full-screen calendar is gone: its entry point now opens Noi.
  assert.match(cal, /function openCalendarSurface\(targetDateISO, options = \{\}\) \{\s*window\.USNoiV2\?\.openCalendar\?\.\(/);
  assert.match(cal, /async function createCalendarEntryForDate\(dateISO\)[\s\S]*?startCreateForDate\(dateISO\)/, 'the existing editor, no second one');
  assert.match(cal, /createForDate: createCalendarEntryForDate/);
  assert.doesNotMatch(noiJs, /\.insert\(|\.update\(|\.delete\(|sb\.rpc\(|sb\.from\(/, 'Noi stays read-only');
});

// ------------------------------------------------------------------ calendar render (vm)
function fakeNode(id) {
  const attrs = {};
  const listeners = {};
  return {
    id, hidden: false, dataset: {}, innerHTML: '', textContent: '',
    classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); }, toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); } },
    setAttribute(n, v) { attrs[n] = String(v); }, getAttribute: (n) => attrs[n] ?? null, removeAttribute(n) { delete attrs[n]; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); }, emit(type, e) { (listeners[type] || []).forEach((fn) => fn(e)); },
    querySelector: () => null, querySelectorAll: () => [], focus() {}, scrollIntoView() {}
  };
}
async function noiRender({ snapshot, fail = false } = {}) {
  const nodes = new Map();
  const node = (id) => { if (!nodes.has(id)) nodes.set(id, fakeNode(id)); return nodes.get(id); };
  node('bond').classList.add('active');
  const opened = [];
  const window = {
    usProfile: { id: 'f', couple_id: 'c' },
    matchMedia: () => ({ matches: true }),
    USNoiCalendarRead: { readMonth: async () => { if (fail) throw new Error('offline'); return snapshot; } },
    openCalendarSurface: (...args) => opened.push(['calendar', ...args]),
    UsCalendarLinks: { createForDate: (d) => opened.push(['create', d]), openEntry: (id) => opened.push(['entry', id]) },
    openNoiSection: (v) => opened.push(['section', v]),
    addEventListener() {}
  };
  const document = { readyState: 'complete', hidden: false, getElementById: node, querySelector: () => null, addEventListener() {} };
  vm.runInNewContext(noiJs, { window, document, console: { warn() {} }, MutationObserver: class { observe() {} }, Date, Map, Set, Promise, setTimeout });
  for (let i = 0; i < 6; i += 1) await new Promise((r) => setImmediate(r));
  return { node, opened, click: (target) => node('usNoiV2').emit('click', { target: { closest: (sel) => (sel.split(',').some((s) => target.matches(s.trim())) ? target : null) } }) };
}
const pad = (n) => String(n).padStart(2, '0');
// Today is the Europe/Rome day, as Noi decides it (noi-v2.js): the machine's own clock
// (UTC on the CI) gave the day before between 23 and midnight UTC, and the test failed.
const [ry, rm, rd] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-').map(Number);
const now = new Date(ry, rm - 1, rd, 12);
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayIso = ymd(now);

test('Noi calendar: only the weeks the month spans, today selected, a label per commitment in its owner colour, items in time order', async () => {
  // Another day of this month (tomorrow, or yesterday on the last day): never today.
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const later = new Date(now.getFullYear(), now.getMonth(), now.getDate() < last ? now.getDate() + 1 : now.getDate() - 1, 12);
  const snapshot = {
    // The anniversary is today, whatever today is (2020 is a leap year: 29 February exists too).
    startedOn: `2020-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    events: [{ id: 'e1', title: 'Cena', event_date: todayIso, event_time: '20:30:00' }],
    appointments: [
      { id: 'a2', title: 'Palestra', entry_type: 'personal', owner_id: 'f', is_all_day: false, starts_at: `${todayIso}T18:00:00`, dates: [todayIso] },
      { id: 'a3', title: 'Lago', entry_type: 'personal', owner_id: 'b', is_all_day: true, dates: [ymd(later)] }
    ]
  };
  const { node } = await noiRender({ snapshot });
  const grid = node('usNoiV2Content').innerHTML;
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const weeks = Math.ceil((((first.getDay() + 6) % 7) + new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) / 7);
  assert.match(grid, new RegExp(`data-weeks="${weeks}"`));
  assert.equal((grid.match(/class="us-noi-v2-(?:day|blank)[" ]/g) || []).length, weeks * 7, 'no empty sixth row');
  const today = grid.match(new RegExp(`<button[^>]*data-noi-day="${todayIso}"[\\s\\S]*?<\\/button>`))?.[0] || '';
  assert.match(today, /is-selected/);
  assert.match(today, /aria-current="date"/);
  // Noi nuova (03/11/2026): a label per commitment with its name, in the
  // colour of whose it is (mine, theirs, ours); two at most, then +n.
  // In a square the anniversary says how much («6 anni», 04/11/2026).
  assert.match(today, new RegExp(`<span class="us-noi-v2-bar is-milestone" data-owner="noi">${now.getFullYear() - 2020} anni</span><span class="us-noi-v2-bar" data-owner="tu" translate="no">Palestra</span><span class="us-noi-v2-more">\\+1</span>`), 'labels in the owner colour');
  if (ymd(later) !== todayIso) {
    const next = grid.match(new RegExp(`<button[^>]*data-noi-day="${ymd(later)}"[\\s\\S]*?<\\/button>`))?.[0] || '';
    assert.match(next, /data-owner="partner" translate="no">Lago</, 'the other person\'s commitment takes their colour');
  }
  assert.doesNotMatch(grid, /us-noi-v2-legend|us-noi-v2-day-marks/, 'no key, no dots');
  const detail = node('usNoiV2Detail').innerHTML;
  assert.match(detail, /<span class="us-noi-v2-today-pill">Oggi<\/span>/);
  const titles = [...detail.matchAll(/<b(?: translate="no")?>([^<]+)<\/b>/g)].map((m) => m[1]);
  // 1.0 (N2): the yearly date is called Anniversario, as in Eventi.
  assert.deepEqual(titles, ['Anniversario', 'Palestra', 'Cena'], 'anniversary first, then by time');
  assert.equal(node('usNoiV2Today').hidden, true, '"Torna a oggi" only when you are elsewhere');
});

test('Noi calendar: a failed read keeps the grid and offers Riprova', async () => {
  const { node } = await noiRender({ fail: true });
  const content = node('usNoiV2Content').innerHTML;
  assert.match(content, /role="alert"[\s\S]*data-noi-retry/);
  assert.match(content, /class="us-noi-v2-grid"/, 'the month is still readable');
  assert.equal(node('usNoiV2Content').dataset.state, 'error');
  assert.equal(node('usNoiV2Detail').hidden, false, 'the chosen day stays under the grid');
});

test('Noi calendar: month change animates once and only without reduced motion', () => {
  assert.match(noiJs, /function playEnter\(container,direction\)\{\n  if\(!direction\|\|reducedMotion\(\)\)return;/);
  assert.match(noiCss, /@keyframes us-noi-month-next\{from\{opacity:\.25;transform:translate3d\(14px,0,0\)\}to\{opacity:1;transform:none\}\}/);
  assert.match(noiCss, /@media\(prefers-reduced-motion:reduce\)\{\s*\.us-noi-v2 \*,#quiz \.us-gioca-tab,#quiz \.us-gioca-tabs::before\{transition:none!important;animation:none!important\}/);
  assert.match(noiCss, /--noi-day-h:clamp\(42px,calc\(\(100svh - 440px\) \/ 7\.4\),56px\)/, 'day rows adapt to small and large Android screens');
  assert.match(noiCss, /#bond \.noi-couple-link\{display:none!important\}/, 'distance stays computed but hidden');
  assert.match(bond, /id="noiCoupleDistance"/);
});

// ------------------------------------------------------------------ Gioca + Sintonia
// Round 3 parity (062): the mockup's order — Sfida di oggi, the 7-day strip,
// the bento games, La vostra domanda; rounds no tile stands for and the
// completed ones follow. The daily slot is painted by app.js.
// Redesign definitivo (D11): la domanda di oggi left Gioca, the week leads.
test('Gioca fase 6: tokens, Vi aspetta, the games, weekly question, then the rest', () => {
  const games = read('games.js');
  const hub = games.slice(games.indexOf('function renderHub() {'), games.indexOf('function renderHubError() {'));
  assert.doesNotMatch(hub, /us-gv2-daily-slot/);
  // Gioca più piena (grill 27/11/2026, D1): tokens and the week, Voi due, the
  // rileggete card when the tokens are spent, Vi aspetta, the giostra, Cosa
  // avete scoperto, Tutti i giochi, the rest and the diary at the bottom.
  // Gioca con una gerarchia (07/12/2026, tavola approvata): the tokens (moved to
  // the head), Play Us, rileggete, Vi aspetta, the giostra, La vostra domanda as
  // a row, Tutti i giochi, the rest, Voi due thin near the bottom, the diary.
  const order = ['${tokensCard()}', 'id="usPlayUsCard"', '${rileggeteSection()}', '${waitingSection(home)}', 'us-gv2-choose', 'giostra(order.map', 'weeklyCard(home?.weekly)', 'us-gv2-all', '${discoveriesSection()}', '${voiDueCard(home)}', 'continueSection(home,onTiles)', 'doneSection(home)'];
  const positions = order.map((needle) => hub.indexOf(needle));
  assert.ok(positions.every((p) => p >= 0), JSON.stringify(positions));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
  assert.doesNotMatch(hub, /dayRail\(\)/);
  assert.match(games, /\$\{knownPartner\(\) \|\| 'La tua persona'\} la troverà in Gioca: risponderete tutti e due\./, 'write → discover, in one line (mockup wording)');
});

// Redesign definitivo (D3): no segmented control in Gioca; Sintonia scrolls inside Il vostro angolo.
test('Sintonia: no tabs in Gioca, and a sheet that scrolls without a nested scroller', () => {
  assert.doesNotMatch(html, /id="usGiocaTabs"/);
  assert.doesNotMatch(noiJs, /usGiocaTabs|giocaTab/);
  // The nested scroller (max-height + overflow:auto + overscroll contain) swallowed the page scroll.
  assert.match(noiCss, /#usAngolo \.us-gioca-sintonia \.us-progression-rewards\{max-height:none;overflow:visible;overscroll-behavior:auto;/);
  assert.doesNotMatch(noiCss, /#usAngolo \.us-gioca-sintonia[^{]*\{[^}]*overflow-y:auto/);
});
