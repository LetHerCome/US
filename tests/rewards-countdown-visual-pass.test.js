const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const Countdown = require('../countdown.js');
const countdownCss = read('countdown.css');
const countdownJs = read('countdown.js');
const progressionJs = read('progression.js');
const progressionCss = read('progression.css');
const html = read('index.html');
const migration = read('supabase/migrations/20261004231911_countdown_oggi_v1.sql');

test('Countdown visual pass: style ids and entitlements are exactly what the server validates', () => {
  const serverIds = migration.match(/if style not in \(([^)]*)\)/)[1].match(/'([a-z]+)'/g).map((s) => s.slice(1, -1));
  assert.deepEqual(Countdown.STYLES.map((s) => s.id), serverIds);
  const serverRewards = Object.fromEntries([...migration.matchAll(/when '([a-z]+)' then '([a-z_]+)'/g)].map((m) => [m[1], m[2]]));
  for (const style of Countdown.STYLES) assert.equal(style.reward, serverRewards[style.id], style.id);
  assert.equal(new Set(Countdown.STYLES.map((s) => s.name)).size, 6);
});

test('Countdown visual pass: every style owns typography, composition and its own motion', () => {
  const block = (id) => countdownCss.split('\n').filter((line) => line.includes(`[data-countdown-style="${id}"]`)).join('\n');
  // 13/12/2026 (tavola «I countdown di US rifatti»): every style has a drawing of its own, the
  // number sized for each of the four moments.
  for (const style of Countdown.STYLES) assert.ok(block(style.id).length > 0, `${style.id} has its own drawing`);
  for (const moment of ['together', 'clock']) assert.match(countdownCss, new RegExp(`\\.us-cd\\[data-cd-moment="${moment}"\\] \\.us-cd-number\\{font-size:`), moment);
  assert.match(countdownCss, /\.us-cd-number\.is-word\{/, 'Ci siamo is a word, not digits');
  // The digits rise; the board's flaps turn. Vetro and the three reward styles are still.
  assert.match(countdownCss, /\.us-cd-digit\.is-changing\{animation:us-cd-rise/);
  assert.match(countdownCss, /\.us-cd-board \.us-cd-digit\.is-changing\{animation:us-cd-flap/);
  for (const id of ['glass', 'aurora', 'orbit']) assert.doesNotMatch(block(id), /animation:/, id);
  // Sotto le stelle (14/12/2026, tavola «Sotto le stelle, premium», B): no card, the couple's
  // constellation on the photo; the thread and the gold move once on opening (both), never in a loop.
  assert.doesNotMatch(block('chrome'), /min-height|border-radius|box-shadow|infinite/);
  assert.match(block('chrome'), /\.us-cd-thread\{[^}]*animation:us-cd-thread [^}]* both\}/);
  assert.match(block('chrome'), /\.us-cd-number\{[^}]*animation:us-cd-gold [^}]* both\}/);
  assert.doesNotMatch(countdownCss, /us-cd-sky|us-cd-moon|us-cd-hill|us-cd-front/);
  assert.match(countdownJs, /class="us-cd-stars"/);
  // Filo rosso left on 13/12/2026: no thread anywhere.
  assert.doesNotMatch(countdownCss, /us-cd-filo/);
  assert.doesNotMatch(countdownJs, /us-cd-filo|filoK/);
  assert.match(countdownCss, /\.us-cd :is\(\.us-cd-title,\.us-cd-date,\.us-cd-sub,\.us-cd-unit,\.us-cd-line,\.us-cd-kicker\):empty\{display:none\}/);
});

test('Countdown visual pass: reduced motion freezes everything, background and inactive Oggi pause it', () => {
  assert.match(countdownCss, /@media\(prefers-reduced-motion:reduce\)\{\.us-countdown-art \*,\.us-countdown-art::after\{animation:none!important;transition:none!important;\}/);
  assert.match(countdownCss, /:root\[data-us-motion="reduced"\] \.us-countdown-art \*,:root\[data-us-motion="reduced"\] \.us-countdown-art::after\{animation:none!important;transition:none!important;\}/);
  assert.match(countdownCss, /html\[data-us-visibility="hidden"\] \.us-countdown-art \*/);
  assert.match(countdownCss, /#home:not\(\.active\) \.us-countdown-art \*/);
  // Only compositor-friendly properties are animated by the new keyframes.
  for (const name of ['rise', 'flap']) {
    const frames = countdownCss.match(new RegExp(`@keyframes us-cd-${name}\\{(.*)\\}`))[1];
    assert.doesNotMatch(frames, /\b(width|height|top|left|margin|padding|font-size)\s*:/, name);
  }
});

test('Countdown visual pass: separators are marked, the moment travels with the drawing', () => {
  assert.match(countdownJs, /us-cd-digit\$\{\/\\d\/\.test\(c\)\?'':' is-sep'\}/);
  assert.match(countdownJs, /data-cd-moment="\$\{m\}"/);
  assert.match(countdownJs, /\$\{e\.style\}:\$\{moment\}:/, 'a new moment redraws');
  assert.doesNotMatch(countdownJs, /data-sweep-jump/);
  assert.match(countdownJs, /api\.previewMarkup=style=>STYLES\.some/);
});

function fakeElement(id) {
  const attrs = {};
  const listeners = {};
  return {
    id, hidden: false, dataset: {}, innerHTML: '', textContent: '',
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    setAttribute(name, v) { attrs[name] = String(v); },
    getAttribute: (name) => attrs[name] ?? null,
    removeAttribute(name) { delete attrs[name]; },
    addEventListener(type, fn) { listeners[type] = fn; },
    emit(type, event) { return listeners[type]?.(event); },
    querySelector: () => null,
    querySelectorAll: () => [],
    insertAdjacentHTML() {}
  };
}

const catalog = [
  { id: 'badge_day_one', level_required: 1, category: 'badge', title: 'Day One', description: 'Spilla', token: 'badge_day_one' },
  { id: 'frame_aurora', level_required: 5, category: 'frame', title: 'Countdown Post-it', description: 'Post-it', token: 'frame_aurora' },
  { id: 'ring_orbit', level_required: 15, category: 'ring', title: 'Countdown Biglietto', description: 'Biglietto', token: 'ring_orbit' },
  { id: 'frame_chrome', level_required: 24, category: 'frame', title: 'Countdown Filo rosso', description: 'Filo rosso', token: 'frame_chrome' }
];

function runProgression({ level, pending = [], withCountdown = true }) {
  const elements = new Map();
  const seen = new Set();
  const reactions = [];
  const applied = [];
  let activeCountdownStyle = 'editorial';
  const state = () => ({
    total_xp: 100, level, rhythm_days: 0, rhythm_today: false,
    rewards: catalog.map((r) => ({ ...r, unlocked: r.level_required <= level, equipped: false })),
    pending_unlocks: catalog.filter((r) => pending.includes(r.id) && !seen.has(r.id)), next_reward: null, preferences: {}
  });
  const document = {
    documentElement: { dataset: {} }, readyState: 'complete', hidden: false,
    getElementById: (id) => { if (!elements.has(id)) elements.set(id, fakeElement(id)); return elements.get(id); },
    addEventListener() {}
  };
  const sb = { rpc: async (name, args) => { if (name === 'ack_progression_unlock') seen.add(args.target_reward_id); return { data: state(), error: null }; } };
  const storage = new Map();
  const window = {
    document, usProfile: null,
    localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    UsFeedback: { action() {}, success() {} }, dispatchEvent() {},
    USPet: { react: (reason) => reactions.push(reason) },
    USCountdown: withCountdown ? {
      STYLES: Countdown.STYLES,
      previewMarkup: (id) => `<span class="us-countdown-art" data-countdown-style="${id}"></span>`,
      activeStyle: () => activeCountdownStyle,
      hasActive: () => true,
      setStyle: async (id) => { activeCountdownStyle = id; applied.push(id); return true; }
    } : undefined,
    toast() {}
  };
  vm.runInNewContext(progressionJs, { window, document, sb, console, CustomEvent, setTimeout: () => 0, clearTimeout() {}, requestAnimationFrame: (fn) => fn() }, { filename: 'progression.js' });
  window.usProfile = { id: 'f', couple_id: 'c', role: 'francesco' };
  return { api: window.USProgression, el: document.getElementById, reactions, applied };
}

// US V3 — frames, stickers, badges and rings are no longer rewards: a pending
// one is never announced. A legacy reward that entitles a Countdown style is
// announced as that style, where it really lives.
test('Unlock moment: tells where the piece lives; retired pieces are never announced', async () => {
  const { api, el, reactions, applied } = runProgression({ level: 5, pending: ['badge_day_one', 'frame_aurora'] });
  await api.hydrate({ showUnlocks: true, force: true });
  assert.equal(el('usProgressionUnlock').dataset.category, 'countdown', 'the badge is skipped, Post-it comes first');
  assert.equal(el('usProgressionUnlockCount').textContent, '', 'a single real unlock, not "1 di 2"');
  assert.equal(el('usProgressionUnlockKicker').textContent, 'Nuovo stile countdown');
  assert.equal(el('usProgressionUnlockTitle').textContent, 'Post-it', 'the mockup names the style itself');
  assert.equal(el('usProgressionUnlockPlace').textContent, 'Il countdown di Oggi');
  assert.equal(el('usProgressionUnlockPlace').hidden, false);
  assert.equal(el('usProgressionUnlockExtra').hidden, true, 'the style is the reward itself, not an extra');
  assert.match(el('usProgressionUnlockPreview').innerHTML, /class="cd cd-real"><span class="us-countdown-art" data-countdown-style="aurora"/, 'the real countdown markup');
  assert.equal(el('usProgressionUnlockUse').textContent, 'Usalo nel countdown');
  assert.deepEqual(reactions, [], 'no companion reacts');
  await el('usProgressionUnlockUse').emit('click');
  assert.deepEqual(applied, ['aurora'], '"Usalo" applies the countdown style through USCountdown');
  // The companions are retired (redesign definitivo, D5): nobody hops afterwards.
  assert.deepEqual(reactions, []);
});

test('Collection: Countdown styles are a visible group whose locks follow the existing reward rows', async () => {
  const { api, el, applied } = runProgression({ level: 15 });
  await api.hydrate({ showUnlocks: false, force: true });
  let markup = el('usProgressionRewards').innerHTML;
  assert.match(markup, /data-category="countdown" aria-label="Countdown"/);
  assert.match(markup, /<em>5\/6<\/em>/, 'three free + Post-it (L5) + Biglietto (L15); Sotto le stelle (L24) still locked');
  // Round 3 (mockup parity): a locked tile still answers a tap ("Si sblocca al livello 24 di Sintonia").
  assert.match(markup, /data-countdown-style-select="chrome" data-locked="true" data-level="24"/);
  assert.match(markup, />Sotto le stelle<\/b><small>Livello 24<\/small>/);
  assert.doesNotMatch(markup, /data-countdown-style-select="orbit" data-locked/);
  assert.match(markup, /class="[^"]*us-progression-countdown-style[^"]*is-equipped[^"]*"[^>]*data-countdown-style-select="editorial"[^>]*aria-pressed="true"/);
  assert.equal((markup.match(/us-progression-reward-plus/g) || []).length, 0, 'Post-it, Biglietto and Filo rosso are presented as the styles themselves, not as frames/rings');
  assert.doesNotMatch(markup, /data-progression-reward="(?:badge|frame|ring)_/, 'retired categories have no tile');
  assert.equal(el('usProgressionRewardsCount').textContent, '5 di 6', 'the count covers every piece with a visible destination, the styles included (the mockup\'s 18 di 33)');
  await el('usProgressionRewards').emit('click', { target: { closest: () => ({ disabled: false, dataset: { countdownStyleSelect: 'orbit' }, getAttribute: () => null }) } });
  assert.deepEqual(applied, ['orbit']);
  markup = el('usProgressionRewards').innerHTML;
  assert.match(markup, /class="[^"]*us-progression-countdown-style[^"]*is-equipped[^"]*"[^>]*data-countdown-style-select="orbit"[^>]*aria-pressed="true"/);
  assert.match(markup, />Biglietto<\/b><small>In uso<\/small>/);
});

test('Collection: without the Countdown runtime the collection is unchanged', async () => {
  const { api, el } = runProgression({ level: 15, withCountdown: false });
  await api.hydrate({ showUnlocks: false, force: true });
  assert.doesNotMatch(el('usProgressionRewards').innerHTML, /data-category="countdown"|us-progression-reward-plus/);
});

test('Unlock moment markup: staged, tinted per category and fully static under reduced motion', () => {
  assert.match(html, /<div class="us-progression-unlock-stage" aria-hidden="true">\s*<span class="us-progression-unlock-burst"><\/span>\s*<span class="us-progression-unlock-sparks"><\/span>\s*<div class="us-progression-unlock-preview" id="usProgressionUnlockPreview" aria-hidden="true"><\/div>/);
  assert.match(html, /id="usProgressionUnlockPlace" hidden/);
  assert.match(html, /id="usProgressionUnlockExtra" hidden/);
  for (const category of ['oggi_theme', 'oggi_effect', 'countdown', 'theme', 'accent', 'effect']) {
    assert.match(progressionCss, new RegExp(`\\.us-progression-unlock\\[data-category="${category}"\\]`), category);
  }
  assert.match(progressionCss, /:root\[data-us-motion="reduced"\] \.us-progression-unlock \*,:root\[data-us-motion="reduced"\] \.us-progression-unlock \*::before\{animation:none!important\}/);
  assert.match(progressionCss, /@media\(prefers-reduced-motion:reduce\)\{\.us-progression-unlock \*,\.us-progression-unlock \*::before\{animation:none!important\}\}/);
});
