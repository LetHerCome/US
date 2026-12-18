// US-HUMAN-UI-02 — compact density, couple hierarchy and game discovery.
// Presentation only: these tests pin the semantics the new layout must keep
// (destinations, actions, ownership, truthfulness of derived state) rather
// than its pixels.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const html = read('index.html');
const tick = async (n = 8) => { for (let i = 0; i < n; i += 1) await new Promise((r) => setImmediate(r)); };

// ---------------------------------------------------------------- shell / nav

test('nav: the same four destinations, in order, with the same handlers and names', () => {
  const nav = html.match(/<nav class="nav us-nav us-nav-premium"[\s\S]*?<\/nav>/)?.[0] || '';
  const buttons = [...nav.matchAll(/<button [^>]*data-page="([^"]+)" onclick="([^"]+)" aria-label="([^"]+)"/g)].map((m) => m.slice(1));
  assert.deepEqual(buttons, [
    ['home', "go('home',{nav:true})", 'Oggi'],
    ['bond', "go('bond',{nav:true})", 'Noi'],
    ['moments', "go('moments',{nav:true})", 'Ricordi'],
    ['quiz', 'openQuizHub({nav:true})', 'Gioca'],
  ]);
  assert.equal((nav.match(/aria-current="page"/g) || []).length, 1, 'one current page at boot');
  assert.match(nav, /class="active" data-page="home"[^>]*aria-current="page"/);
  assert.match(nav, /game-controller-regular\.svg/);
  assert.match(nav, /game-controller-fill\.svg/);
  assert.doesNotMatch(nav, /cards-three-(?:regular|fill)\.svg/, 'Gioca uses the minimal controller glyph');
});

test('nav: aria-current still follows the .active tab (ui-foundation sync is unchanged)', () => {
  const src = read('ui-foundation.js');
  assert.match(src, /function syncNavigation\(\) \{\s*Array\.from\(documentRef\.querySelectorAll\('\.nav button'\)\)\.forEach\(\(button\) => \{\s*if \(button\.classList\.contains\('active'\)\) button\.setAttribute\('aria-current', 'page'\);\s*else button\.removeAttribute\('aria-current'\);/);
});

test('nav: ~56px before the safe area, 44px+ targets, 24px icons, no looping animation', () => {
  const tokens = read('ui-foundation.css');
  assert.match(tokens, /--us-nav-height:56px;/);
  const id = read('identity.css');
  const block = id.slice(id.indexOf('/* --- M1 APK shell navigation'), id.indexOf('/* M1 top chrome'));
  assert.match(block, /\.us-nav-premium button\{[\s\S]*?min-width:44px!important;[\s\S]*?min-height:46px!important/);
  assert.match(block, /\.us-nav-icon\{position:relative;display:block;width:24px;height:24px;/);
  assert.match(block, /\.us-nav-icon--quiz\{transform:translateY\(-2px\)\}/, 'only the controller glyph gets optical vertical alignment');
  assert.doesNotMatch(block, /infinite/, 'no looping animation on the nav');
  assert.doesNotMatch(block, /button\.active::after/, 'no extra dot under the active label');
  assert.match(block, /button\.active \.us-nav-icon-on\{display:block!important\}/, 'active is still unmistakable: filled icon');
  assert.match(tokens, /\.us-nav:has\(> button:nth-of-type\(4\)\.active\)\{--us-nav-index:3\}/, 'the sliding indicator still marks the active tab');
  assert.match(tokens, /@media \(prefers-reduced-motion:reduce\)\{\.us-nav-indicator\{transition:none\}\}/);
  assert.match(read('fix4.css'), /@media \(orientation:landscape\) and \(max-height:560px\)\{:root\{--us-nav-height:52px\}/);
});

test('top: the pill is only as tall as its 44px controls and content starts right after it', () => {
  const tokens = read('ui-foundation.css');
  assert.match(tokens, /--us-top-chrome-height:46px;/);
  assert.match(tokens, /--us-top-chrome-clearance:56px;/);
  assert.match(read('identity.css'), /\.top\.us-premium-top\{top:calc\(var\(--us-safe-top\) \+ 6px\);left:max\(34px,var\(--us-safe-left\)\);right:max\(34px,var\(--us-safe-right\)\);padding:0 1px!important;/);
  // Redesign definitivo, fase 2 (23/11/2026, D6): Lasciato per te and your
  // character flank the product mark; Ti penso is the heart of the bottom bar.
  const top = html.split('\n').find((line) => line.includes('<div class="top us-premium-top">')) || '';
  assert.doesNotMatch(top, /id="thinkButton"/);
  assert.match(top, /data-us-self onclick="go\('settings',\{nav:true\}\)"/);
  assert.match(top, /id="leftForYouPartnerEntry"/);
  assert.match(top, /class="us-top-brand"/);
  assert.doesNotMatch(top, /id="usPerVoiTop"/, 'Per voi belongs to Gioca, not global chrome');
  assert.equal((html.match(/id="thinkButton"/g) || []).length, 1, 'one global Ti penso action');
});

test('HUMAN-UI-01 is not reintroduced: no capsule, no floating envelope shell', () => {
  assert.doesNotMatch(html, /us-capsule|usCapsuleMark|usNavGioca/);
  assert.doesNotMatch(read('ui-foundation.js'), /capsule\(/);
  assert.match(html, /<div class="top us-premium-top"><span class="us-aurora"/, 'the production top pill (with its aurora) stays');
});

test('page labels: Ricordi and Gioca stay accessible without a visible top-left title', () => {
  const moments = html.match(/<main id="moments"[\s\S]*?<\/main>/)?.[0] || '';
  assert.match(moments, /<h2 class="noi-sr">Ricordi<\/h2>/);
  assert.doesNotMatch(moments, /<h2>Ricordi<\/h2>/);
  const games = read('games.js');
  assert.match(games, /<h2 class="us-gv2-sr">Gioca<\/h2>/);
  // Redesign definitivo (D11): la domanda di oggi left Gioca; since fase 6 the hub starts with the tokens.
  assert.doesNotMatch(games, /us-gv4-daily-pending-title/);
  assert.match(games, /<section class="us-gv2-tokens" id="usGv2Tokens"/);
  assert.doesNotMatch(games, /id="usGv2Week"/);
  assert.doesNotMatch(games, /rhythmStrip|us-gv2-head"/);
});

// ---------------------------------------------------------------- Gioca

function gioca(homeState, rpcLog = []) {
  const nodes = {};
  const listeners = {};
  const node = (id) => (nodes[id] ||= {
    id, innerHTML: '', dataset: {}, classList: { add() {}, remove() {}, contains: () => false },
    setAttribute() {}, removeAttribute() {}, querySelector: () => null,
    addEventListener(type, fn) { (listeners[`${id}:${type}`] ||= []).push(fn); },
  });
  const store = { localStorage: [], sessionStorage: [] };
  const storage = (name) => ({ getItem() { return null; }, setItem(k) { store[name].push(k); }, removeItem() {} });
  const window = { usProfile: { role: 'francesco' }, crypto: { randomUUID: () => 'req-1' }, go() {}, UsUiFoundation: { confirm: async () => true } };
  const sandbox = {
    window,
    document: { readyState: 'complete', hidden: false, getElementById: node, addEventListener() {}, querySelector: () => ({ id: 'quiz' }) },
    sb: { rpc: async (name, args) => { rpcLog.push([name, args]); return name === 'get_game_v2_home' ? { data: homeState, error: null } : { data: null, error: { message: 'qa' } }; } },
    localStorage: storage('localStorage'), sessionStorage: storage('sessionStorage'),
    toast() {}, FormData: class {}, console: { warn() {} }, setTimeout: () => 1, setInterval: () => 1,
  };
  node('quizHub'); node('usGameV2Panel'); node('usPerVoiTop');
  require('./helpers/identity-fixture').install(sandbox);
  vm.runInNewContext(read('games.js'), sandbox);
  const click = async (dataset) => {
    for (const fn of listeners['quizHub:click'] || []) fn({ target: { closest: () => ({ dataset }) } });
    await tick();
  };
  return { nodes, store, window, click, hubHtml: async () => { await tick(); return nodes.quizHub.innerHTML; } };
}

const weekly = { week_start: '2026-09-28', next_unlock: '2026-10-05', assigned_role: 'francesco', next_role: 'beatrice', my_turn: false, created: false, created_by_me: false, partner_left_question: false, my_question: null };
const allowance = (over = {}) => ({ week_start: '2026-09-28', resets_on: '2026-10-05', per_voi_used: 0, per_voi_limit: 1, free_used: 0, free_limit: 2, used: 0, limit: 3, per_voi_available: true, free_available: true, open_count: 0, open_limit: 3, families: {}, ...over });
const homeOf = (over = {}) => ({ my_role: 'francesco', partner_role: 'beatrice', weekly, allowance: allowance(), per_voi: { state: 'idle' }, open_rounds: [], recent: [], ...over });
const round = (id, family, over = {}) => ({ id, game_family: family, item_count: 5, my_answered_count: 0, my_complete: false, partner_complete: false, reveal_ready: false, my_reveal_seen_at: null, started_by_role: 'francesco', completed_at: null, ...over });

// US V3 — the six families (and Swipe) are one ordered grid after Per voi:
// no sideways deck, no filter chips; rounds that wait for you are shown
// directly in "Da continuare", completed ones in one disclosure at the end.
const todayOf = (html) => html.match(/class="us-gv2-game[^"]*is-oggi[^"]*" data-gv2-family="([a-z_]+)"/)?.[1] || '';

test('Gioca V4: six existing game IDs and hero are in one bento grid', async () => {
  const html = await gioca(homeOf()).hubHtml();
  const all = html.slice(html.indexOf('class="us-gv2-all"'));
  const ids = [...all.matchAll(/data-gv2-family="([a-z_]+)"/g)].map((m) => m[1]);
  // G7 1.0 — "E se…?" is no longer offered (old rounds still open by id).
  // 18/12/2026: the game of the day is in the giostra, not again in the list.
  const today = todayOf(html);
  assert.ok(today);
  assert.deepEqual(ids, ['scopritevi', 'confrontatevi', 'ridete', 'quanto_mi_conosci', 'rivivete'].filter((id) => id !== today));
  assert.ok(html.indexOf('us-gv2-giostra-track') < html.indexOf('data-gv2-action="per-voi"'), 'Per voi is the first card of the giostra');
  assert.ok(html.indexOf('data-gv2-action="per-voi"') < html.indexOf('data-gv2-action="swipe"'), 'Per voi precedes Swipe in visual and keyboard order');
  assert.equal((html.match(/data-gv2-action="per-voi"/g) || []).length, 1);
  assert.equal((html.match(/data-gv2-action="swipe"/g) || []).length, 1, 'Swipe has exactly one entry');
  assert.match(html, /<section class="us-gv2-choose" aria-labelledby="usGv2ChooseTitle">[\s\S]*?<h3 class="us-gv2-section-title" id="usGv2ChooseTitle">Oggi per voi<\/h3>[\s\S]*?<div class="us-gv2-giostra" data-s>/);
  assert.match(html, /<section class="us-gv2-all" aria-labelledby="usGv2AllTitle">[\s\S]*?id="usGv2AllTitle">Tutti i giochi<\/h3>[\s\S]*?<div class="us-gv2-game-grid us-gv2-righe" data-s>/);
  assert.doesNotMatch(html, /us-gv2-deck|us-gv2-filters|data-gv2-filter/);
  // La giostra (founder, 25/11/2026) replaces «no sideways deck»: one track, snap to the middle, dots.
  assert.match(read('dc-gioca.css'), /\.us-gv2-giostra-track\{[^}]*overflow-x:auto[^}]*scroll-snap-type:x mandatory/);
});

test('Gioca: a fresh week shows no "Da continuare" and no completed list (nothing is invented)', async () => {
  const html = await gioca(homeOf()).hubHtml();
  assert.doesNotMatch(html, /us-gv2-continue|us-gv2-done|data-gv2-session/);
});

// Round 3 parity (062): a round of an offered family lives on its own tile
// (the mockup has no list above the games); "Da continuare" keeps only rounds
// no tile stands for (a retired family such as E se…?), after the games.
test('Gioca: rounds are plain readings of open_rounds / recent, on their tiles; "Da continuare" holds the rest', async () => {
  const state = homeOf({
    open_rounds: [round('o1', 'ridete', { partner_complete: true }), round('o2', 'e_se', { my_answered_count: 2 }), round('o3', 'scopritevi', { my_complete: true })],
    recent: [round('r1', 'rivivete', { my_complete: true, partner_complete: true, reveal_ready: true, completed_at: '2026-09-30T10:00:00Z' }),
      round('r2', 'confrontatevi', { my_complete: true, partner_complete: true, reveal_ready: true, my_reveal_seen_at: '2026-09-29T10:00:00Z', completed_at: '2026-09-29T09:00:00Z' })],
  });
  const html = await gioca(state).hubHtml();
  const section = html.match(/<section class="us-gv2-continue"[\s\S]*?<\/section>/)?.[0] || '';
  const rows = [...section.matchAll(/data-gv2-session="([^"]+)" data-tone="([a-z]+)"/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(rows, [['o2', 'progress']]);
  assert.match(section, /<b>E se…\?<\/b>/);
  const all = html.slice(html.indexOf('class="us-gv2-all"'));
  const tiles = [...all.matchAll(/data-gv2-family="([a-z_]+)" data-gv2-mode-state="open" data-gv2-chip="[a-z]+" data-gv2-session="([^"]+)" data-tone="([a-z]+)"[^>]*>[\s\S]*?<small>([^<]+)<\/small>/g)].map((m) => m.slice(1));
  // 18/12/2026: the game of the day shows its round on its card of the giostra, the others on their rows.
  const today = todayOf(html);
  assert.deepEqual(tiles, [['scopritevi', 'o3', 'waiting', 'Aspetti Beatrice'], ['ridete', 'o1', 'turn', 'Tocca a te'], ['rivivete', 'r1', 'ready', 'Risposte pronte']].filter(([id]) => id !== today));
  const giostra = html.match(/<div class="us-gv2-giostra-track"[\s\S]*?<div class="us-gv2-giostra-dots"/)?.[0] || '';
  const mine = { scopritevi: 'o3', ridete: 'o1', rivivete: 'r1' }[today];
  if (mine) assert.match(giostra, new RegExp(`data-gv2-family="${today}"[^>]*data-gv2-session="${mine}"`), 'its round is on its card of the giostra');
  // Fase 6 (D11): what waits for me is «Vi aspetta», first, the answers ready before my turn.
  const waiting = html.match(/<section class="us-gv2-vi-aspetta"[\s\S]*?<\/section>/)?.[0] || '';
  assert.deepEqual([...waiting.matchAll(/data-gv2-session="([^"]+)" data-tone="([a-z]+)"/g)].map((m) => [m[1], m[2]]), [['r1', 'ready'], ['o1', 'turn']]);
  assert.match(waiting, /<b>Ridete<\/b><small>Beatrice ha giocato, tocca a te<\/small>/);
  assert.ok(html.indexOf('us-gv2-vi-aspetta') < html.indexOf('us-gv2-choose'), 'Vi aspetta before the games');
  assert.ok(html.indexOf('us-gv2-continue') > html.indexOf('us-gv2-choose'), 'the rest comes after the games');
  const done = html.match(/<details class="us-gv2-done">[\s\S]*?<\/details>/)?.[0] || '';
  // Gioca più piena (grill 27/11/2026, D1): the diary of your rounds, at the bottom.
  assert.match(done, /<summary><span>Il diario delle partite<\/span><b>1<\/b><\/summary>/);
  assert.deepEqual([...done.matchAll(/data-gv2-session="([^"]+)"/g)].map((m) => m[1]), ['r2']);
  assert.ok(html.indexOf('us-gv2-done') > html.indexOf('us-gv2-choose'), 'completed rounds stay at the end');
});

test('Gioca: a round row opens the existing session action and keeps no client state', async () => {
  const log = [];
  const state = homeOf({ open_rounds: [round('o1', 'ridete', { partner_complete: true }), round('o3', 'scopritevi', { my_complete: true })] });
  const g = gioca(state, log);
  await g.hubHtml();
  await g.click({ gv2Session: 'o1' });
  assert.deepEqual(log.filter(([n]) => n === 'get_game_session').map(([, a]) => a.target_session_id), ['o1']);
  assert.deepEqual(g.store, { localStorage: [], sessionStorage: [] }, 'the hub is view state only');
});

test('Gioca: game cards keep the existing mode action (start_game_round with the same family id)', async () => {
  const log = [];
  const g = gioca(homeOf(), log);
  await g.hubHtml();
  await g.click({ gv2Family: 'quanto_mi_conosci' });
  assert.deepEqual(log.filter(([n]) => n === 'start_game_round').map(([, a]) => JSON.stringify(a)), [JSON.stringify({ target_family: 'quanto_mi_conosci', request_id: 'req-1' })]);
  await g.click({ gv2Action: 'per-voi' });
  assert.ok(log.some(([n, a]) => n === 'start_game_round' && a.target_family === 'per_voi'), 'Per voi still starts the per_voi round');
});

test('Gioca: RPC surface is explicit; Swipe adds only its start authority and no client storage', () => {
  const src = read('games.js');
  const rpcs = [...new Set([...src.matchAll(/sb\.rpc\('([a-z_0-9]+)'/g)].map((m) => m[1]))].sort();
  assert.deepEqual(rpcs, ['complete_game_session_side', 'create_weekly_question', 'get_carte_v1', 'get_game_discovery_v1', 'get_game_intesa_v1', 'get_game_session', 'get_game_v2_home', 'get_plus_preview_v1', 'mark_game_session_reveal_seen', 'plus_waitlist', 'save_game_session_answer', 'start_game_round', 'start_swipe_round']);
  // Il vostro mese (27/11/2026): the shortcut reads get_carte_v1 to say a pack is waiting.
  // Patch 1.7.2 (18/12/2026): get_game_discovery_v1 reads how many questions the couple has seen.
  assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB/);
});

// ---------------------------------------------------------------- Noi

const app = read('app.js');
const locationBlock = app.slice(app.indexOf('let locationRefreshInFlight=false;'), app.indexOf('function setAvatarSlot('));

function noi() {
  const els = {};
  const el = (id) => (els[id] ||= { id, hidden: true, textContent: '', dataset: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
  ['distanceWidget', 'distanceValue', 'noiCoupleLink', 'noiCoupleDistance'].forEach(el);
  const sandbox = {
    window: { usProfile: { id: 'me', couple_id: 'c', role: 'francesco' } },
    document: { hidden: false, getElementById: (id) => els[id] || null },
    navigator: { geolocation: {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sb: {}, toast() {}, setInterval: () => 1, clearInterval() {}, console: { warn() {} },
    Date, Number, Math, Promise, JSON, Infinity, Object, Array, String, Boolean, isFinite: Number.isFinite, parseFloat,
  };
  require('./helpers/identity-fixture').install(sandbox);
  vm.runInNewContext(`${locationBlock}\nthis.api={distanceCapsuleModel,noiDistanceLine,renderDistanceCapsule};`, sandbox);
  return { api: sandbox.api, els };
}
const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
// couple_distance() answers: never coordinates, only a rounded distance or "near".
const server = (mineAge, partnerAge, extra = {}) => ({ sharing: true, my_updated_at: ago(mineAge), partner_sharing: true, partner_updated_at: ago(partnerAge), near: false, distance_km: 477, ...extra });

test('Noi distance: only a real reading carries a number; every other state stays unknown', () => {
  const { api } = noi();
  const ready = api.noiDistanceLine(api.distanceCapsuleModel({ server: server(2, 2) }));
  assert.equal(ready.state, 'ready');
  assert.match(ready.text, /^\d{3} km$/);
  const stale = api.noiDistanceLine(api.distanceCapsuleModel({ server: server(180, 2) }));
  assert.equal(stale.state, 'stale');
  assert.match(stale.label, /^Ultima distanza nota: \d{3} km$/);
  const unknownInputs = [
    { supported: false }, { permission: 'denied' }, { permission: 'granted' }, { permission: 'prompt' },
    { server: { ...server(2, 2), partner_sharing: false, partner_updated_at: null, distance_km: null } },
    { server: server(2, 2, { distance_km: 'x' }) }, { server: { ...server(2, 2), sharing: false }, consent: true, permission: 'denied' },
  ];
  for (const input of unknownInputs) {
    const line = api.noiDistanceLine(api.distanceCapsuleModel(input));
    assert.deepEqual({ ...line }, { state: 'unknown', text: 'distanza non nota', label: 'Distanza tra voi non nota' }, JSON.stringify(input));
  }
  assert.equal(api.noiDistanceLine(undefined).state, 'unknown');
  assert.doesNotMatch(locationBlock, /insieme'|"insieme"|`insieme/, 'no "together" state is invented');
});

test('Noi distance: the existing capsule render also fills the couple row, and only reads', () => {
  const { api, els } = noi();
  api.renderDistanceCapsule(api.distanceCapsuleModel({ server: server(2, 2) }));
  assert.equal(els.noiCoupleLink.dataset.usDistanceState, 'ready');
  assert.match(els.noiCoupleDistance.textContent, /^\d{3} km$/);
  assert.equal(els.distanceValue.textContent, els.noiCoupleDistance.textContent, 'one source for both surfaces');
  api.renderDistanceCapsule(api.distanceCapsuleModel({ permission: 'denied' }));
  assert.equal(els.noiCoupleLink.dataset.usDistanceState, 'unknown');
  assert.equal(els.noiCoupleDistance.textContent, 'distanza non nota');
  const render = app.slice(app.indexOf('function noiDistanceLine('), app.indexOf('function renderDistanceCapsule('));
  assert.doesNotMatch(render, /sb\.|localStorage|upsert|insert|update\(/);
});

// US 1.0 (N3/N10): the old board and hidden hub are gone. "La nostra settimana",
// Missioni and Eventi are the three links under the one Noi calendar.
test('Noi: the couple row stays centered, "La nostra settimana" owns the week, and destinations stay focused', () => {
  const bond = html.match(/<main id="bond"[\s\S]*?<\/main>/)?.[0] || '';
  const head = bond.match(/<header class="noi-canonical-head noi-couple-head">[\s\S]*?<\/header>/)?.[0] || '';
  assert.match(head, /id="pairAvatarFrancesco"><img alt="" hidden><span class="fallback"/);
  assert.match(head, /id="pairAvatarBeatrice"><img alt="" hidden><span class="fallback"/);
  assert.match(head, /id="noiCoupleCard" role="group" aria-label="Voi due e la distanza"/);
  assert.match(head, /id="noiCoupleLink" data-us-distance-state="unknown"/);
  // No gear in Noi since the redesign (fase 2): your character, top right on every page, opens the Profilo.
  assert.doesNotMatch(bond, /id="usSettingsEntry"/);
  assert.match(bond, /class="us-me us-noi-v2-me" data-us-self/);
  assert.match(app, /if\(profile\.role==='francesco'\)setAvatarSlot\('pairAvatarFrancesco',url\);/);
  assert.match(app, /if\(profile\.role==='beatrice'\)setAvatarSlot\('pairAvatarBeatrice',url\);/);
  assert.doesNotMatch(bond, /id="noiWeekBoard"|id="noiHub"|id="usCalendarEntry"|noi-hub-card/);
  const targets = [...bond.matchAll(/data-noi-open-link="([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, [], 'Noi nuova (03/11/2026): no tiles, the calendar and the board');
  assert.match(app, /document\.querySelector\(`#usNoiV2 \[data-noi-open-link="\$\{from\}"\]`\)\?\.focus\(\{preventScroll:true\}\)/, 'closing a section focuses its link again');
});



test('Noi density: the one calendar comes first, then the board; no second hero', () => {
  const bond = html.match(/<main id="bond"[\s\S]*?<\/main>/)?.[0] || '';
  assert.ok(bond.indexOf('id="usNoiV2Content"') < bond.indexOf('id="usNoiBoard"'), 'the calendar sits above the board');
  assert.match(bond, /<h2 id="usNoiBoardTitle">La lavagna<\/h2>/);
  assert.doesNotMatch(bond, /data-noi-open-link/);
  assert.doesNotMatch(bond, /class="noi-week-board"|noi-hub-card--resonance/);
});

test('Quest → Sfida della settimana (03/11/2026): the weekly board and its actions are gone from the app', () => {
  assert.doesNotMatch(app, /sb\.rpc\('confirm_bond_quest'|sb\.rpc\('reroll_bond_quest'|sb\.rpc\('ensure_bond_week'/);
  const bond = html.match(/<main id="bond"[\s\S]*?<\/main>/)?.[0] || '';
  assert.doesNotMatch(bond, /id="questWeekBoard"|id="bondQuestList"/);
});

// ---------------------------------------------------------------- Settings

const settingsPage = html.match(/<main id="settings"[\s\S]*?<\/main>/)?.[0] || '';
const scope = (name) => settingsPage.match(new RegExp(`<section class="us-settings2-section" data-us-settings-scope="${name}"[\\s\\S]*?\\n      </section>`))?.[0] || '';
const settingsIn = (chunk) => [...chunk.matchAll(/data-us-setting="([a-z-]+)"/g)].map((m) => m[1]);

test('Settings: TU holds what is the actor\'s or this phone\'s, VOI what the couple shares', () => {
  // US V3 — Personalizza Oggi was this phone's own choice in TU; since 29/10/2026 (founder) it lives in Sintonia only.
  // US Plus, in arrivo (13/11/2026): «Avvisatemi» is this account's own answer, so it sits in TU.
  // L'intro col tuo personaggio (26/11/2026): «Rivedi l'intro» is this phone's, so it sits in TU.
  assert.deepEqual(settingsIn(scope('tu')), ['profile-photo', 'person-color', 'status-form', 'plus', 'notifications', 'location', 'app-lock', 'distance', 'feedback', 'intro', 'widgets', 'optimize-ricordi', 'home-photo', 'sync-status', 'report']);
  assert.deepEqual(settingsIn(scope('voi')), ['relationship-date', 'together-mode', 'story-archive', 'leave-couple']);
  assert.match(scope('voi'), /<article class="us-couple-id-card" id="usCoupleIdCard"/, 'the couple card is shared state');
  assert.match(scope('tu'), /<h3 id="usSettingsTuTitle">Tu<\/h3>/);
  assert.match(scope('voi'), /<h3 id="usSettingsVoiTitle">Voi due<\/h3>/);
});

test('Settings: every control exists exactly once and keeps its existing action', () => {
  const all = settingsIn(settingsPage);
  assert.equal(new Set(all).size, all.length, 'no duplicated control');
  assert.deepEqual([...all].sort(), ['app-lock', 'distance', 'feedback', 'home-photo', 'intro', 'leave-couple', 'location', 'logout', 'notifications', 'optimize-ricordi', 'person-color', 'plus', 'privacy', 'profile-photo', 'relationship-date', 'report', 'status-form', 'story-archive', 'sync-status', 'together-mode', 'widgets']);
  const settingsJs = read('settings.js');
  for (const name of all) assert.match(settingsJs, new RegExp(`if\\(name==='${name}'\\)`), `${name} is still handled`);
  for (const id of ['usRelationshipDateValue', 'usNotificationsValue', 'usDistanceUnitValue', 'usLocationState', 'usFeedbackValue', 'usSyncValue', 'usStoryArchiveValue', 'usSettingsBuild', 'usCoupleAvatars', 'usCoupleNames', 'usTogetherLine', 'usSettingsDeviceDot']) {
    assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, id);
  }
});

test('Settings: ownership matches storage (shared rows write couple data, personal rows do not)', () => {
  const s = read('settings.js');
  assert.match(s, /sb\.from\('couples'\)\.update\(\{started_on:value\}\)/, 'relationship date is couple data (VOI)');
  assert.match(s, /localStorage\.setItem\('us:settings:distance-unit'/, 'distance unit is this phone (TU)');
  assert.match(s, /sb\.rpc\('set_notification_preference'/, 'notification preferences are per user (TU)');
});

// ---------------------------------------------------------------- release

test('release: one BUILD_ID owns HTML, version marker and atomic shell cache', () => {
  const build = html.match(/<meta name="us-build" content="([^"]+)"\/>/)?.[1];
  assert.ok(build, 'HTML exposes a build id');
  assert.equal(JSON.parse(read('version.json')).version, build);

  const worker = read('service-worker.js');
  const workerBuild = worker.match(/const BUILD_ID = "([^"]+)";/)?.[1];
  assert.equal(workerBuild, build);
  assert.match(worker, /const CACHE_NAME = `\$\{SHELL_CACHE_PREFIX\}\$\{BUILD_ID\}`;/);
  assert.match(worker, /const MEDIA_CACHE_NAME = "us-private-media-v1";/);
  assert.match(worker, /new Request\(url, \{ cache: "reload" \}\)/, 'install precache is atomic and bypasses stale HTTP cache');
  assert.match(worker, /url\.searchParams\.get\("v"\) === BUILD_ID/, 'build assets are immutable inside a release');

  const versionedHtml = [...html.matchAll(/(?:href|src)="([^"]+\?v=([^"&]+))"/g)];
  assert.ok(versionedHtml.length > 10, 'critical shell assets are versioned');
  for (const [, asset, version] of versionedHtml) assert.equal(version, build, asset);

  const manifest = read('manifest.webmanifest');
  for (const match of manifest.matchAll(/"src":\s*"([^"]+\?v=([^"&]+))"/g)) {
    assert.equal(match[2], build, match[1]);
  }
});

test('no new dependencies', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['@capacitor/android', '@capacitor/app', '@capacitor/core', '@capacitor/filesystem', '@capacitor/haptics', '@capacitor/ios', '@capacitor/keyboard', '@capacitor/push-notifications', '@capacitor/share', '@capawesome/capacitor-app-update', '@revenuecat/purchases-capacitor', '@supabase/supabase-js', '@us/app-icon', '@us/app-lock', '@us/apple-signin', '@us/google-signin', '@us/phone-calendar', '@us/photo-place', '@us/push-support', '@us/splash-theme', '@us/widget-bridge']); // Noi, calendario del telefono (07/12/2026, tavola approvata): local phone-calendar plugin, read only; US Plus (02/12/2026): RevenueCat plugin for Play and App Store subscriptions, founder go-ahead in chat; La tastiera (30/11/2026): official Keyboard plugin (iPhone WebView resized with the keyboard, events before it moves); Il vostro mese (27/11/2026): official Share + Filesystem plugins, to share the 9:16 images on Android; Accedi con Apple (05/11/2026, iOS Store V1): local apple-signin plugin, iOS only; Mappa dei Ricordi (29/10/2026): local photo-place plugin; Icone dell'app (29/10/2026, Premi Sintonia V2): local app-icon plugin; Aggiornamento dell'app (29/10/2026, founder): Play in-app updates plugin; Accesso con Google (25/10/2026): local Credential Manager plugin; M15: iOS platform; Native Security V1: local app-lock plugin; Native Notifications V1: official push plugin + local push-support; 18/10/2026: local splash-theme plugin (Android splash follows the app theme)
  assert.deepEqual(Object.keys(pkg.devDependencies).sort(), ['@capacitor/cli', '@electric-sql/pglite', 'esbuild']);
});


test('Gioca density: played Per voi, game grid and weekly question use compact hub geometry', () => {
  const css = read('games.css');
  assert.match(css, /US-GIOCA-DENSITY-01/);
  // The old Per voi hero (.us-gv2-pervoi) left Gioca; its styles went on 27/11/2026.
  assert.doesNotMatch(css, /\.us-gv2-pervoi\b/);
  assert.match(css, /US-GIOCA-V3/);
  assert.match(css, /#quiz \.us-gv2-game-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /#quiz \.us-gv2-game\.is-swipe\{[^}]*grid-column:1\/-1/, 'Swipe stands out without taking the page');
  assert.match(css, /#quiz \.us-gv2-weekly\.is-open\{[\s\S]*?grid-template-columns:minmax\(0,1fr\) auto/);
  // The Ti penso heart stays in the bar on Gioca (redesign definitivo, fase 2).
  assert.doesNotMatch(css, /#thinkButton\{display:none/);
});


test('Settings density: utility rows, couple card and footer stay compact without changing controls', () => {
  const css = read('settings2.css');
  assert.match(css, /US-SETTINGS-DENSITY-01/);
  assert.match(css, /US-SETTINGS-ORGANIZE-01/);
  assert.match(css, /#settings \.us-settings2-row\{min-height:58px!important;/);
  assert.match(css, /#settings \.us-settings2-icon\{[\s\S]*?width:28px;[\s\S]*?height:28px;/);
  assert.match(css, /#settings \.us-couple-id-card\{[\s\S]*?padding:10px 11px;/);
  // The Ti penso heart stays in the bar on the Profilo (redesign definitivo, fase 2).
  assert.doesNotMatch(css, /#thinkButton\{\s*display:none/);
  const page = html.match(/<main id="settings"[\s\S]*?<\/main>/)?.[0] || '';
  for (const name of ['profile-photo','notifications','location','distance','feedback','home-photo','sync-status','relationship-date','story-archive']) {
    assert.match(page, new RegExp(`data-us-setting="${name}"`), name);
  }
});


// Redesign D9: the dock above the nav holds the Domanda di oggi only;
// arbitration stays authoritative, the card keeps the mockup geometry (dc-oggi.css).
test('Oggi density: arbitration stays authoritative; the dock holds the daily card', () => {
  const dcOggi = read('dc-oggi.css');
  // Parity 2026-10 (mockup .og-bottom / .dq): a 12px column; the card is ring + kicker,
  // the question across, then the status line and the button; short screens keep it smaller (03/11/2026).
  assert.match(dcOggi, /#home \.us-oggi-dock\{[\s\S]*?display:grid;\s*gap:12px;/);
  assert.match(dcOggi, /#home #usDailyRitual\{[\s\S]*?grid-template-columns:auto minmax\(0,1fr\);[\s\S]*?padding:13px 14px 13px 16px;[\s\S]*?border-radius:22px;/);
  assert.match(dcOggi, /#home #usDailyRitual \.dq-foot\{grid-column:1\/-1;display:flex;/);
  assert.match(dcOggi, /@media\(max-height:600px\)\{\n  #home #usDailyRitual \.us-daily-ritual-question\{font-size:15px\}/);
  const app = read('app.js');
  assert.match(app, /US_OGGI_SURFACES=Object\.freeze\(\['usDailyRitual','usOggiCalendarWidget','usDailyRevealLink'\]\)/);
  assert.match(app, /winner\.evidence===id\?'evidence':winner\.daily===id\?'daily':'suppressed'/);
});


test('shell: Ti penso lives in the middle of the bottom bar and Per voi stays inside Gioca', () => {
  const top = html.split('\n').find((line) => line.includes('<div class="top us-premium-top">')) || '';
  assert.doesNotMatch(top, /id="thinkButton"/);
  assert.match(html, /<nav class="nav us-nav[\s\S]*?id="thinkButton" class="us-nav-think"/);
  assert.match(top, /id="leftForYouPartnerEntry"/);
  assert.doesNotMatch(top, /usPerVoiTop/);
  assert.equal((html.match(/id="thinkButton"/g) || []).length, 1);
  assert.match(read('identity.css'), /US-SHELL-THINK-01/);
  // T1 1.0 — polish4.css is gone; the top-chrome rule lives in identity.css.
  assert.equal(fs.existsSync(path.join(ROOT, 'polish4.css')), false);
  assert.match(read('games.js'), /data-gv2-action="per-voi"/);
});


test('secondary surfaces: internal destinations use the same compact sheet and row rhythm', () => {
  const calendar = read('calendar.css');
  const events = read('events.css');
  const moments = read('moments-albums.css');
  const left = read('left-for-you.css');
  const settings = read('settings.css');
  const styles = read('styles.css');
  for (const css of [calendar, events, moments, left, settings, styles]) assert.match(css, /US-SECONDARY-SURFACES-01/);
  assert.match(calendar, /\.us-cal-day\{min-height:50px/);
  assert.match(events, /\.us-event-item\{[\s\S]*?min-height:60px/);
  assert.match(moments, /\.conservati-card\{[\s\S]*?min-height:60px/);
  assert.match(left, /\.left-for-you-head h2\{font-size:22px/);
  assert.match(settings, /\.us-setting-choice button\{min-height:48px/);
  assert.match(styles, /#today \.question\{padding:14px/);
});


test('state system: loading, empty, error, retry and connectivity share one visual authority', () => {
  const css = read('state-system.css');
  assert.match(css, /US-STATE-SYSTEM-01/);
  assert.match(css, /\.app-status-bar\[data-kind="error"\]/);
  assert.match(css, /\.app-status-bar\[data-kind="online"\]/);
  assert.match(css, /\.conservati-error/);
  assert.match(css, /\.left-for-you-error/);
  assert.match(css, /\.us-gv2-error/);
  assert.match(css, /\.us-cal-empty/);
  assert.match(css, /\.us-settings-empty/);
  const build = html.match(/<meta name="us-build" content="([^"]+)"\/>/)?.[1];
  assert.match(html, new RegExp(`/state-system\\.css\\?v=${build}`));
  assert.match(read('service-worker.js'), /versioned\("\/state-system\.css"\)/);
  assert.match(read('fix4.js'), /showStatus\('Sei offline\. Riprendo appena torni online\.', 'offline'\)/);
});


test('PWA hardening: update navigation refreshes index and version checks do not leak timestamp cache keys', () => {
  const worker = read('service-worker.js');
  const fix = read('fix4.js');
  assert.match(worker, /const versionKey = new Request\("\/version\.json"\);/);
  assert.match(worker, /cache\.put\(versionKey, copy\)/);
  assert.doesNotMatch(worker, /cache\.put\(request, copy\)[\s\S]{0,180}version\.json/);
  assert.match(worker, /if \(url\.searchParams\.has\("us-refresh"\)\)/);
  // The refreshed document still lands in the shell, through the same-build guard.
  assert.match(worker, /if \(url\.searchParams\.has\("us-refresh"\)\)[\s\S]*?usCacheDocumentForThisBuild\(response\.clone\(\)\)/);
  assert.match(worker, /await cache\.put\("\/index\.html", response\)/);
  assert.match(fix, /refreshUrl\.searchParams\.set\('us-refresh', String\(Date\.now\(\)\)\)/);
  assert.match(fix, /window\.location\.replace\(refreshUrl\.href\)/);
  assert.match(fix, /currentUrl\.searchParams\.delete\('us-refresh'\)/);
});


test('Auth first-run: private entry is compact, device-aware and keeps backend ownership unchanged', () => {
  const auth = html.match(/<div class="auth-overlay" id="authOverlay">[\s\S]*?<div class="app">/)?.[0] || '';
  const css = read('auth-first-run.css');
  const firstRun = read('auth-first-run.js');
  const app = read('app.js');

  assert.match(css, /US-AUTH-FIRST-RUN-01/);
  assert.match(auth, /US · SPAZIO PRIVATO/);
  assert.match(auth, /Eccoti <em>di nuovo<\/em>/);
  assert.match(auth, /Accedi con la tua email e password\./);
  assert.match(auth, /id="usAuthInstall"/);
  assert.doesNotMatch(auth, /authPair|pairBtn|pairCode|Magic Link/);
  assert.match(app, /showAuthStep\('authLogin'\)/);
  assert.match(app, /Accedi per entrare in US\./);
  assert.match(app, /passwordEnter\.addEventListener\('keydown'/);

  assert.match(app, /sb\.auth\.signInWithPassword\(\{email,password\}\)/);
  assert.doesNotMatch(app, /claim_us_role|signInAnonymously|signInWithOtp|shouldCreateUser:false/);

  assert.match(firstRun, /beforeinstallprompt/);
  assert.match(firstRun, /event\.preventDefault\(\)/);
  assert.match(firstRun, /deferredInstallPrompt\.prompt\(\)/);
  assert.match(firstRun, /appinstalled/);
  assert.match(firstRun, /navigator\.standalone === true/);
  assert.match(auth, /Aggiungi alla schermata Home/);
});

test('Auth first-run: new assets follow the canonical BUILD_ID contract', () => {
  const build = html.match(/<meta name="us-build" content="([^"]+)"\/>/)?.[1];
  assert.ok(build);
  assert.match(html, new RegExp(`/auth-first-run\\.css\\?v=${build}`));
  assert.match(html, new RegExp(`/auth-first-run\\.js\\?v=${build}`));
  const worker = read('service-worker.js');
  assert.match(worker, /versioned\("\/auth-first-run\.css"\)/);
  assert.match(worker, /versioned\("\/auth-first-run\.js"\)/);
  assert.equal(JSON.parse(read('version.json')).version, build);
});


test('Pre-native polish: Settings has one explicit home inside the couple card and Home no longer shows distance', () => {
  const css = read('styles.css');
  const identity = read('identity.css');
  assert.match(css, /#bond \.noi-couple-card\{/);
  assert.match(css, /#bond \.noi-couple-card #usSettingsEntry\{/);
  assert.match(css, /right:8px;/);
  assert.match(css, /top:8px;/);
  assert.match(identity, /#home \.home-distance-pill\{display:none!important\}/);
});
