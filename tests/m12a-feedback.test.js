// M12A — the US feedback engine: one authority for haptics and sound.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const { createFeedback } = require('../ui-foundation.js');

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { getItem: (k) => (values.has(k) ? values.get(k) : null), setItem: (k, v) => values.set(k, String(v)), values };
}

function fakeDocument({ hidden = false } = {}) {
  const listeners = new Map();
  return {
    hidden,
    addEventListener(type, fn) { (listeners.get(type) || listeners.set(type, []).get(type)).push(fn); },
    fire(type, event = {}) { (listeners.get(type) || []).forEach((fn) => fn(event)); },
    listeners
  };
}

function fakeAudio({ state = 'running' } = {}) {
  const log = { contexts: 0, oscillators: 0, resumes: 0, pitches: [], peaks: [], waves: [] };
  class AudioContext {
    constructor() { log.contexts += 1; this.state = state; this.currentTime = 0; this.destination = {}; }
    resume() { log.resumes += 1; return Promise.resolve(); }
    createOscillator() { log.oscillators += 1; return { frequency: { set value(hz) { log.pitches.push(hz); } }, set type(wave) { log.waves.push(wave); }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime(value) { if (value > 0.0002) log.peaks.push(value); } }, connect() {} }; }
  }
  return { AudioContext, log };
}

function setup({ vibrate = true, audio = fakeAudio(), storage = memoryStorage(), doc = fakeDocument(), platform } = {}) {
  const vibrations = [];
  const navigatorRef = vibrate ? { vibrate: (pattern) => { vibrations.push(pattern); return true; } } : {};
  const feedback = createFeedback({ navigator: navigatorRef, document: doc, AudioContext: audio.AudioContext, localStorage: storage, UsPlatform: platform });
  return { feedback, vibrations, audio, doc, storage };
}

test('haptic: unsupported vibrate is harmless, supported vibrate fires short patterns only', () => {
  const none = setup({ vibrate: false, audio: { AudioContext: undefined, log: {} } });
  for (const kind of ['tap', 'selection', 'action', 'success', 'error', 'attention', 'reveal', 'landing']) assert.doesNotThrow(() => none.feedback[kind]());

  const ok = setup();
  ok.feedback.tap();
  ok.feedback.reveal();
  assert.equal(ok.vibrations.length, 2);
  for (const pattern of ok.vibrations) {
    assert.ok(pattern.reduce((a, b) => a + b, 0) <= 200, 'never a long vibration sequence');
  }
});

test('haptic: a throwing vibrate API is swallowed', () => {
  const doc = fakeDocument();
  const feedback = createFeedback({ navigator: { vibrate() { throw new Error('blocked'); } }, document: doc, localStorage: memoryStorage() });
  assert.doesNotThrow(() => feedback.action());
});

test('disabled haptics produce no vibration and the choice is persisted', () => {
  const { feedback, vibrations, storage } = setup();
  feedback.setHapticsEnabled(false);
  feedback.success();
  feedback.tap();
  assert.deepEqual(vibrations, []);
  assert.equal(storage.getItem('us:feedback:haptics'), '0');
  assert.deepEqual(feedback.getPreferences(), { sounds: true, haptics: false });
  // A new instance (next launch) honours the stored choice.
  const again = createFeedback({ navigator: { vibrate: () => assert.fail('must stay silent') }, document: fakeDocument(), localStorage: storage });
  again.tap();
});

test('disabled sounds produce no audio action at all', () => {
  const audio = fakeAudio();
  const { feedback, doc } = setup({ audio });
  doc.fire('pointerdown');
  feedback.setSoundsEnabled(false);
  feedback.tap();
  feedback.reveal();
  assert.equal(audio.log.oscillators, 0);
  assert.equal(feedback.getPreferences().sounds, false);
});

test('no sound on cold launch: nothing plays before the first user gesture', () => {
  const audio = fakeAudio();
  const { feedback, doc } = setup({ audio });
  feedback.attention();
  feedback.reveal();
  assert.equal(audio.log.contexts, 0, 'no AudioContext is even created without a gesture');
  assert.equal(audio.log.oscillators, 0);
  doc.fire('pointerdown');
  // The first tap does not pay for the audio session: it is built in the next
  // idle moment, or by the first meaningful sound, whichever comes first.
  assert.equal(audio.log.contexts, 0, 'the context is not built inside the first gesture');
  feedback.action();
  assert.equal(audio.log.contexts, 1, 'the first meaningful sound builds it');
  assert.ok(audio.log.oscillators >= 1);
  doc.fire('keydown');
  feedback.action();
  assert.equal(audio.log.contexts, 1, 'the AudioContext is never recreated');
});

test('a suspended AudioContext is handled: resumed, never throws, never queues sound', async () => {
  const audio = fakeAudio({ state: 'suspended' });
  const { feedback, doc } = setup({ audio });
  doc.fire('pointerdown');
  assert.doesNotThrow(() => feedback.action());
  assert.equal(audio.log.oscillators, 0);
  assert.ok(audio.log.resumes >= 1);

  class Broken {
    constructor() { this.state = 'suspended'; }
    resume() { return Promise.reject(new Error('autoplay')); }
  }
  const second = createFeedback({ navigator: {}, document: fakeDocument(), AudioContext: Broken, localStorage: memoryStorage() });
  second.unlock();
  assert.doesNotThrow(() => second.attention());
  await new Promise((resolve) => setImmediate(resolve));
});

test('nothing fires while the document is hidden', () => {
  const audio = fakeAudio();
  const doc = fakeDocument({ hidden: true });
  const { feedback, vibrations } = setup({ audio, doc });
  feedback.unlock();
  feedback.attention();
  feedback.success();
  assert.equal(audio.log.oscillators, 0);
  assert.deepEqual(vibrations, []);
});

test('native haptics go through the platform bridge when present', () => {
  const calls = [];
  const { feedback } = setup({ platform: { haptic: (kind, pattern) => { calls.push([kind, pattern]); return Promise.resolve(true); } } });
  feedback.success();
  feedback.tap();
  assert.deepEqual(calls.map(([kind]) => kind), ['success', 'light']);
});


test('buzz (Trovami, 1.7.1): one real vibration through the platform, same switch and same rule while hidden', () => {
  const calls = [];
  const doc = fakeDocument();
  const { feedback, vibrations } = setup({ doc, platform: { haptic() {}, vibrateFor: (ms) => { calls.push(ms); return Promise.resolve(true); } } });
  assert.equal(feedback.buzz(120), true);
  assert.equal(feedback.buzz(5000), true);
  assert.deepEqual(calls, [120, 1000], 'never longer than a second');
  assert.deepEqual(vibrations, []);
  feedback.setHapticsEnabled(false);
  assert.equal(feedback.buzz(120), false);
  feedback.setHapticsEnabled(true);
  doc.hidden = true;
  assert.equal(feedback.buzz(120), false);
  assert.deepEqual(calls, [120, 1000]);
  // The web: navigator.vibrate with the same length.
  const web = setup();
  assert.equal(web.feedback.buzz(80), true);
  assert.deepEqual(web.vibrations, [80]);
});

test('Apple-inspired sound grammar: audible taps, soft chimes, no piercing waveforms', async () => {
  const h = setup();
  h.doc.fire('pointerdown');
  await new Promise((resolve) => setTimeout(resolve, 0)); // the idle build after the first gesture
  h.feedback.tap();
  h.feedback.selection();
  assert.equal(h.audio.log.oscillators, 2, 'tap and selection have one short audible click each');
  h.feedback.error();
  h.feedback.landing();
  assert.equal(h.audio.log.oscillators, 2, 'errors and pet landing stay soundless');
  h.feedback.action();
  h.feedback.success();
  h.feedback.attention();
  h.feedback.reveal();
  assert.ok(h.audio.log.oscillators > 4, 'meaningful events have harmonized cues');
  assert.ok(h.audio.log.peaks.every((gain) => gain <= 0.055), 'short, bounded cue levels');
  assert.ok(h.audio.log.waves.every((wave) => wave === 'sine'), 'no harsh triangle/square UI tones');
  assert.ok(h.audio.log.pitches.every((hz) => hz < 2000), 'no piercing 2kHz tap feedback');
});

test('the same action from capture and handler is deduplicated', () => {
  let clock = 100;
  const audio = fakeAudio();
  const vibrations = [];
  const feedback = createFeedback({
    document: fakeDocument(), AudioContext: audio.AudioContext,
    navigator: { vibrate: (p) => { vibrations.push(p); return true; } },
    localStorage: memoryStorage(), now: () => clock
  });
  feedback.unlock();
  feedback.action();
  feedback.action();
  assert.equal(vibrations.length, 1);
  clock += 130;
  feedback.action();
  assert.equal(vibrations.length, 2);
});


test('an explicit haptic hardware test uses one medium pulse without playing a sound', () => {
  const audio = fakeAudio();
  const ok = setup({ audio });
  ok.doc.fire('pointerdown');
  ok.feedback.testHaptic();
  assert.deepEqual(ok.vibrations, [[22]]);
  assert.equal(audio.log.oscillators, 0, 'hardware probe does not add a sound');

  ok.feedback.setHapticsEnabled(false);
  ok.feedback.testHaptic();
  assert.equal(ok.vibrations.length, 1, 'device preferences still own the haptic test');
});

test('re-enabling sound after a muted first gesture allows a first audible confirmation', async () => {
  const storage = memoryStorage({ 'us:feedback:sounds': '0' });
  const log = { started: 0, contexts: 0, resumes: 0 };
  class ResumingAudio {
    constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; log.contexts++; }
    resume() { this.state = 'running'; log.resumes++; return Promise.resolve(); }
    createOscillator() { log.started++; return { frequency: {}, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  }
  const { feedback, doc } = setup({ storage, audio: { AudioContext: ResumingAudio } });
  doc.fire('pointerdown');
  assert.equal(log.contexts, 0, 'muted launch does not allocate audio');
  feedback.setSoundsEnabled(true);
  feedback.action();
  await new Promise((r) => setImmediate(r));
  assert.ok(log.resumes >= 1);
  assert.ok(log.started > 0, 'enabling sounds does not silently swallow first cue');
});

// ------------------------------------------------ default tap (M12A review fix)

// Minimal element tree: enough selector support for the feedback authority.
function node(tag, attrs = {}, parent = null) {
  const el = {
    tag, attrs, parent, disabled: 'disabled' in attrs, hidden: 'hidden' in attrs,
    getAttribute: (k) => (k in attrs ? String(attrs[k]) : null),
    hasAttribute: (k) => k in attrs,
    matches: (selector) => matchesSelector(el, selector),
    closest(selector) { for (let cur = el; cur; cur = cur.parent) if (matchesSelector(cur, selector)) return cur; return null; }
  };
  return el;
}
function matchesSelector(el, selector) {
  return selector.split(',').map((part) => part.trim()).some((part) => {
    const m = part.match(/^([a-z]*)((?:\[[^\]]+\])*)$/);
    if (!m) return false;
    if (m[1] && m[1] !== el.tag) return false;
    return [...m[2].matchAll(/\[([a-z-]+)(?:="([^"]*)")?\]/g)].every(([, name, value]) => (value === undefined ? name in el.attrs : String(el.attrs[name]) === value));
  });
}
const click = (doc, target, extra = {}) => doc.fire('click', { target, ...extra });
const settle = () => new Promise((resolve) => setTimeout(resolve, 8));

test('default tap: an ordinary button needs no data-us-feedback attribute', async () => {
  const { vibrations, doc } = setup();
  click(doc, node('button'));
  await settle();
  assert.equal(vibrations.length, 1);
  assert.deepEqual(vibrations[0], [16], 'audible tap pairs with a perceptible light haptic');
});

test('default tap: links, role=button and role=tab count; passive areas and plain text do not', async () => {
  const { vibrations, doc } = setup();
  click(doc, node('a', { href: '/x' }));
  click(doc, node('div', { role: 'button' }));
  click(doc, node('span', { role: 'tab' }));
  await settle();
  assert.equal(vibrations.length, 1, 'taps of one gesture burst collapse, never machine-gun');
  for (const passive of [node('div'), node('a'), node('p')]) { click(doc, passive); await settle(); }
  assert.equal(vibrations.length, 1, 'no feedback for passive areas or links without href');
  click(doc, node('span', { role: 'tab' })); await settle();
  assert.equal(vibrations.length, 2);
  // A tap inside a button (icon/label) resolves to the button.
  const button = node('button'); click(doc, node('span', {}, button)); await settle();
  assert.equal(vibrations.length, 3);
});

test('native grammar: tabs and switches use selection instead of generic tap', async () => {
  const calls = [];
  const { doc } = setup({ platform: { haptic: (kind, pattern) => { calls.push([kind, pattern]); return Promise.resolve(true); } } });
  click(doc, node('span', { role: 'tab' })); await settle();
  click(doc, node('button', { role: 'switch' })); await settle();
  assert.deepEqual(calls.map(([kind]) => kind), ['selection', 'selection']);
});

test('native grammar: error and Maudit landing are explicit haptic-only events', () => {
  const calls = [];
  const audio = fakeAudio();
  const { feedback, doc } = setup({ audio, platform: { haptic: (kind, pattern) => { calls.push([kind, pattern]); return Promise.resolve(true); } } });
  doc.fire('pointerdown');
  feedback.error();
  feedback.landing();
  assert.deepEqual(calls.map(([kind]) => kind), ['error', 'light']);
  assert.equal(audio.log.oscillators, 0, 'error e landing non aggiungono suoni sintetici');
  // Maudit 1.0 no longer falls or lands (it sits still, as in the mockup): landing stays available.
  assert.match(read('countdown.js'), /UsFeedback\?\.error\?\.\(\)/);
  assert.ok((read('app.js').match(/UsFeedback\?\.error\?\.\(\)/g) || []).length >= 2);
});

test('default tap: disabled, aria-disabled, hidden and inert controls stay silent', async () => {
  const { vibrations, doc } = setup();
  const inert = node('div', { inert: '' });
  const hiddenBox = node('section', { hidden: '' });
  for (const target of [node('button', { disabled: '' }), node('button', { 'aria-disabled': 'true' }), node('button', { hidden: '' }), node('button', {}, inert), node('button', {}, hiddenBox)]) {
    click(doc, target); await settle();
  }
  assert.deepEqual(vibrations, []);
  click(doc, node('button', { 'aria-disabled': 'false' })); await settle();
  assert.equal(vibrations.length, 1);
});

test('default tap: programmatic clicks (isTrusted false) are not user gestures', async () => {
  const { vibrations, doc } = setup();
  click(doc, node('button'), { isTrusted: false });
  click(doc, node('button'), { isTrusted: true });
  await settle();
  assert.equal(vibrations.length, 1);
});

test('override: data-us-feedback="action" replaces the tap, "off" (also on a container) is silent', async () => {
  const { vibrations, doc } = setup();
  click(doc, node('button', { 'data-us-feedback': 'action' })); await settle();
  assert.deepEqual(vibrations, [[22]], 'action only, no tap on top');
  click(doc, node('button', { 'data-us-feedback': 'off' })); await settle();
  click(doc, node('button', {}, node('div', { 'data-us-feedback': 'off' }))); await settle();
  click(doc, node('button', { 'data-us-feedback': 'nonsense' })); await settle();
  assert.equal(vibrations.length, 1);
  click(doc, node('button', { 'data-us-feedback': 'tap' })); await settle();
  assert.equal(vibrations.length, 2, 'an explicit tap still works');
});

test('double feedback: an explicit action/success in the same gesture replaces the tap; confirmed async success follows it', async () => {
  const { feedback, vibrations, doc } = setup();
  // Handler calls action() synchronously during the click.
  click(doc, node('button')); feedback.action(); await settle();
  assert.deepEqual(vibrations, [[22]], 'one action, the tap was superseded');

  // A tap now, and a confirmed success after the async work: two distinct moments.
  vibrations.length = 0;
  click(doc, node('button'));
  await settle();
  feedback.success();
  assert.deepEqual(vibrations, [[16], [16, 30, 20]]);
});

test('default tap obeys preferences, hidden document and cold launch like every other feedback', async () => {
  const off = setup();
  off.feedback.setHapticsEnabled(false);
  click(off.doc, node('button')); await settle();
  assert.deepEqual(off.vibrations, []);

  const hidden = setup({ doc: fakeDocument({ hidden: true }) });
  click(hidden.doc, node('button')); await settle();
  assert.deepEqual(hidden.vibrations, []);

  const audio = fakeAudio();
  const cold = setup({ audio });
  click(cold.doc, node('button')); await settle();
  assert.equal(audio.log.oscillators, 0, 'no sound before the first gesture unlocked audio');
  cold.doc.fire('pointerdown');
  click(cold.doc, node('button')); await settle();
  assert.ok(audio.log.oscillators >= 1, 'routine button taps are audible after unlock');
  cold.feedback.success();
  assert.ok(audio.log.oscillators >= 1, 'a meaningful confirmation has a sound');
});

// ------------------------------------------------ attention from the shell

function attentionHarness({ hidden = false } = {}) {
  const { install } = require('../ui-foundation.js');
  const audio = fakeAudio();
  const doc = fakeDocument({ hidden });
  const vibrations = [];
  let clock = 1000;
  const feedback = createFeedback({ navigator: { vibrate: (p) => { vibrations.push(p); return true; } }, document: doc, AudioContext: audio.AudioContext, localStorage: memoryStorage(), now: () => clock });
  let observerCallback;
  class Observer { constructor(cb) { this.cb = cb; } observe(t, o) { if (o.attributeFilter?.includes('data-us-attention')) observerCallback = this.cb; } disconnect() {} }
  const bar = { offsetWidth: 0, setAttribute() {}, removeAttribute() {} };
  const documentRef = Object.assign(doc, {
    body: {}, documentElement: { setAttribute() {} }, querySelector: (s) => (s === '.top.us-premium-top' ? bar : null), querySelectorAll: () => [], removeEventListener() {}
  });
  const handle = install(documentRef, { matchMedia: () => ({ matches: false, addEventListener() {} }), MutationObserver: Observer, setTimeout: () => 1, clearTimeout() {}, UsFeedback: feedback });
  const topTarget = (value) => ({ getAttribute: () => value, closest: (s) => (s === '.top.us-premium-top' ? {} : null) });
  return { handle, feedback, vibrations, audio, doc, fire: (value, old) => observerCallback([{ target: topTarget(value), oldValue: old }]), advance: (ms) => { clock += ms; } };
}

test('top-bar attention: off -> on emits ONE attention feedback; on -> on and on -> off emit none', () => {
  const h = attentionHarness();
  h.doc.fire('pointerdown');
  h.fire('on', 'off');
  assert.deepEqual(h.vibrations, [[14, 32, 16]]);
  h.fire('on', 'on');
  h.fire('off', 'on');
  assert.equal(h.vibrations.length, 1);
  h.handle.destroy();
});

test('top-bar attention: a burst from several controls is still one event', () => {
  const h = attentionHarness();
  h.doc.fire('pointerdown');
  h.fire('on', 'off'); h.fire('on', null);
  assert.equal(h.vibrations.length, 1);
  h.advance(5000);
  h.fire('on', 'off');
  assert.equal(h.vibrations.length, 2, 'a genuinely new transition later plays again');
  h.handle.destroy();
});

test('top-bar attention: silent while hidden, before audio is unlocked, and when preferences are off', () => {
  const hidden = attentionHarness({ hidden: true });
  hidden.doc.fire('pointerdown');
  hidden.fire('on', 'off');
  assert.deepEqual(hidden.vibrations, []);
  assert.equal(hidden.audio.log.oscillators, 0);

  const cold = attentionHarness();
  cold.fire('on', 'off');
  assert.equal(cold.audio.log.contexts, 0, 'cold launch: no AudioContext, no sound');
  assert.equal(cold.audio.log.oscillators, 0);

  const muted = attentionHarness();
  muted.doc.fire('pointerdown');
  muted.feedback.setSoundsEnabled(false);
  muted.feedback.setHapticsEnabled(false);
  muted.fire('on', 'off');
  assert.deepEqual(muted.vibrations, []);
  assert.equal(muted.audio.log.oscillators, 0);
});

test('Ti penso does not double-fire: the explicit call and the shell transition share one attention event', () => {
  const h = attentionHarness();
  h.doc.fire('pointerdown');
  h.feedback.attention(); // handleIncomingThink
  h.fire('on', 'off');   // a top control reacting to the same arrival
  assert.equal(h.vibrations.length, 1);
  const app = read('app.js');
  assert.equal((app.match(/UsFeedback\?\.attention\?\.\(\)/g) || []).length, 1, 'Ti penso keeps exactly one explicit call');
  assert.match(read('ui-foundation.js'), /environment\.UsFeedback\?\.attention\?\.\(\)/);
});

test('no scattered vibration or playback-audio APIs outside the feedback authority', () => {
  const offenders = [];
  for (const file of fs.readdirSync(ROOT).filter((name) => /\.(js|mjs)$/.test(name))) {
    if (['ui-foundation.js', 'platform.js', 'service-worker.js'].includes(file)) continue;
    const source = read(file);
    // Play Us (28/11/2026): the other one's voice note, played on a tap, is content, not feedback.
    if (/navigator\.vibrate/.test(source) || (/new Audio\(/.test(source) && file !== 'play-us.js')) offenders.push(file);
    if (/AudioContext/.test(source) && file !== 'left-for-you.js') offenders.push(file);
  }
  assert.deepEqual(offenders, []);
  const voice = read('left-for-you.js');
  assert.match(voice, /createMediaStreamSource\(stream\)/, 'Left for You may analyse the live microphone only');
  assert.doesNotMatch(voice, /createOscillator|\.destination/, 'capture analysis must never become a feedback sound path');
});

test('settings exposes one row to switch sounds and haptics off', () => {
  const html = read('index.html');
  const settings = read('settings.js');
  assert.match(html, /data-us-setting="feedback"/);
  assert.match(settings, /setSoundsEnabled/);
  assert.match(settings, /setHapticsEnabled/);
});

test('ready from the opening (28/11/2026): after load the audio is built silent, the first gesture only resumes it and the first tap sounds', async () => {
  const audio = fakeAudio({ state: 'suspended' });
  class Resuming extends audio.AudioContext { resume() { this.state = 'running'; return super.resume(); } }
  const doc = fakeDocument();
  doc.readyState = 'complete';
  const feedback = createFeedback({ navigator: {}, document: doc, AudioContext: Resuming, localStorage: memoryStorage(), setTimeout, clearTimeout });
  await new Promise((resolve) => setTimeout(resolve, 5)); // the idle build after load
  assert.equal(audio.log.contexts, 1, 'built at the opening, before any gesture');
  feedback.attention();
  assert.equal(audio.log.oscillators, 0, 'nothing plays before a gesture');
  doc.fire('pointerdown');
  assert.ok(audio.log.resumes >= 1, 'the first gesture resumes it');
  feedback.tap();
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(audio.log.oscillators >= 1, 'the first tap already sounds');
  // Sounds off in Settings: nothing is built at the opening.
  const muted = fakeAudio();
  const doc2 = fakeDocument(); doc2.readyState = 'complete';
  createFeedback({ navigator: {}, document: doc2, AudioContext: muted.AudioContext, localStorage: memoryStorage({ 'us:feedback:sounds': '0' }), setTimeout, clearTimeout });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(muted.log.contexts, 0);
});
