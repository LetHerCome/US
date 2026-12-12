// Rientro (13/12/2026, founder: «l'animazione solo all'apertura; dal background
// niente animazione e si torna sulla scheda dove avevi lasciato»).
// If Android or iOS close US while it is in the background, the WebView loads
// again from zero and the entry animation played at every return. Now:
// - when US goes to the background it keeps the tab and the scroll (us:resume:v1);
// - back within 30 minutes: UsForeground.resumed, no entry animation, same tab;
// - back in the foreground without a reload, the note goes (a crash on screen
//   later is a real opening).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const html = read('index.html');
const app = read('app.js');

function headModule() {
  const start = html.indexOf('// Avvio più veloce (27/11/2026). Two small facts');
  const open = html.lastIndexOf('<script>', start);
  const close = html.indexOf('</script>', start);
  return html.slice(open + '<script>'.length, close);
}

function storage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); }
  };
}

function runHead({ now = () => 0, seed = {}, page = 'home', scrollY = 0 } = {}) {
  const docListeners = {};
  const winListeners = {};
  const localStorage = storage(seed);
  const document = {
    hidden: false,
    documentElement: { classList: { add() {}, contains: () => false } },
    querySelector: (sel) => (sel === '.page.active' ? { id: page } : null),
    addEventListener: (type, fn) => { (docListeners[type] ||= []).push(fn); }
  };
  const window = {
    document,
    localStorage,
    scrollY,
    performance: { now: () => 1 },
    requestAnimationFrame: (fn) => fn(),
    addEventListener: (type, fn) => { (winListeners[type] ||= []).push(fn); },
    dispatchEvent: (event) => { (winListeners[event.type] || []).forEach((fn) => fn(event)); }
  };
  class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  vm.runInNewContext(headModule(), { window, document, localStorage, CustomEvent, JSON, Math, Number, String, Object, Date: { now }, setTimeout: () => 0, Promise });
  const setHidden = (value) => { document.hidden = value; (docListeners.visibilitychange || []).forEach((fn) => fn()); };
  const fire = (type) => (winListeners[type] || []).forEach((fn) => fn({ type }));
  return { window, document, localStorage, setHidden, fire, setPage: (id) => { page = id; }, setScroll: (y) => { window.scrollY = y; } };
}

const KEY = 'us:resume:v1';

test('rientro: going to the background keeps the tab, the scroll and the time', () => {
  let clock = 5000;
  const h = runHead({ now: () => clock, page: 'moments', scrollY: 812.6 });
  h.setHidden(true);
  assert.deepEqual(JSON.parse(h.localStorage.getItem(KEY)), { at: 5000, page: 'moments', y: 813 });
  // pagehide too (iOS may close the page without a last visibilitychange).
  clock = 9000; h.setPage('quiz'); h.setScroll(0); h.fire('pagehide');
  assert.deepEqual(JSON.parse(h.localStorage.getItem(KEY)), { at: 9000, page: 'quiz', y: 0 });
});

test('rientro: back on screen without a reload, the note goes', () => {
  let clock = 1000;
  const h = runHead({ now: () => clock, page: 'bond' });
  h.setHidden(true);
  assert.ok(h.localStorage.getItem(KEY));
  clock += 60000; h.setHidden(false);
  assert.equal(h.localStorage.getItem(KEY), null, 'a crash later on screen is a real opening');
});

test('rientro: a load within 30 minutes of going away is a return (no animation, same tab)', () => {
  const at = 1_000_000;
  const seed = { [KEY]: JSON.stringify({ at, page: 'moments', y: 640 }) };
  const back = runHead({ now: () => at + 29 * 60 * 1000, seed });
  const r = back.window.UsForeground.resumed;
  assert.ok(r, 'resumed');
  assert.equal(r.page, 'moments');
  assert.equal(r.y, 640);
  assert.ok(Object.isFrozen(r));
  // 30 minutes or more: a real opening, with the animation and Oggi.
  assert.equal(runHead({ now: () => at + 30 * 60 * 1000, seed }).window.UsForeground.resumed, null);
  // A clock that went back, garbage, nothing kept: an opening.
  assert.equal(runHead({ now: () => at - 1, seed }).window.UsForeground.resumed, null);
  assert.equal(runHead({ now: () => at, seed: { [KEY]: '{oops' } }).window.UsForeground.resumed, null);
  assert.equal(runHead({ now: () => at }).window.UsForeground.resumed, null);
});

test('rientro: a tab that is not one of the five is never handed on', () => {
  const at = 50;
  const seed = { [KEY]: JSON.stringify({ at, page: '<img src=x>', y: -4 }) };
  const r = runHead({ now: () => at + 1000, seed }).window.UsForeground.resumed;
  assert.ok(r, 'still a return: no animation');
  assert.equal(r.page, '');
  assert.equal(r.y, 0);
});

test('rientro: without storage (private mode, tests) nothing breaks', () => {
  const h = runHead({ now: () => 1 });
  h.window.localStorage.setItem = () => { throw new Error('quota'); };
  assert.doesNotThrow(() => h.setHidden(true));
  assert.equal(h.window.UsForeground.resumed, null);
});

test('rientro: the entry animation does not play on a return', () => {
  const at = html.indexOf("const intro = d.getElementById('usLaunchIntro');");
  const skip = html.indexOf('w.UsForeground?.resumed', at);
  const play = html.indexOf('function play()', at);
  assert.ok(at > 0 && skip > at, 'the intro reads UsForeground.resumed');
  assert.ok(skip < play, 'before it plays');
  assert.match(html.slice(skip - 20, skip + 120), /intro\.remove\(\)/);
});

function resumeModule() {
  const start = app.indexOf('// Rientro (13/12/2026');
  assert.ok(start > 0, 'the return block is in app.js');
  const end = app.indexOf('})();', start);
  return app.slice(start, end + '})();'.length);
}

function runResume({ resumed, active = 'home' } = {}) {
  const pages = ['home', 'bond', 'moments', 'quiz', 'settings'];
  const els = Object.fromEntries(pages.map((id) => {
    const cls = new Set(id === active ? ['page', 'active'] : ['page']);
    return [id, { id, classList: { contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) }, cls }];
  }));
  const buttons = pages.map((id) => {
    const cls = new Set(id === active ? ['active'] : []);
    return { dataset: { page: id }, classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) }, cls };
  });
  const listeners = {};
  const scrolls = [];
  const timers = [];
  const document = {
    getElementById: (id) => els[id] || null,
    querySelector: (sel) => (sel === '.page.active' ? Object.values(els).find((e) => e.cls.has('active')) || null : null),
    querySelectorAll: (sel) => (sel === '.nav button' ? buttons : [])
  };
  const window = {
    UsForeground: { resumed },
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    scrollTo: (o) => scrolls.push(o.top)
  };
  vm.runInNewContext(resumeModule(), {
    pages, document, window,
    addEventListener: window.addEventListener,
    scrollTo: window.scrollTo,
    setTimeout: (fn, ms) => timers.push({ fn, ms })
  });
  const fire = (type) => (listeners[type] || []).forEach((fn) => fn({ type }));
  const runTimers = () => { timers.splice(0).forEach((t) => t.fn()); };
  const activeId = () => Object.values(els).find((e) => e.cls.has('active'))?.id;
  const navOn = () => buttons.filter((b) => b.cls.has('active')).map((b) => b.dataset.page);
  return { fire, runTimers, scrolls, activeId, navOn, els };
}

test('rientro: app.js opens the kept tab before the sign-in, with its button lit', () => {
  const r = runResume({ resumed: { page: 'moments', y: 0 } });
  assert.equal(r.activeId(), 'moments');
  assert.deepEqual(r.navOn(), ['moments']);
});

test('rientro: no return, Oggi or an unknown tab: nothing moves', () => {
  assert.equal(runResume({ resumed: null }).activeId(), 'home');
  assert.equal(runResume({ resumed: { page: 'home', y: 0 } }).activeId(), 'home');
  assert.equal(runResume({ resumed: { page: 'evil', y: 0 } }).activeId(), 'home');
  // Something already opened another tab (a widget, a notification): it wins.
  assert.equal(runResume({ resumed: { page: 'moments', y: 0 }, active: 'quiz' }).activeId(), 'quiz');
});

test('rientro: the scroll comes back when the first screen is ready, not after a touch', () => {
  const r = runResume({ resumed: { page: 'bond', y: 420 } });
  assert.deepEqual(r.scrolls, [], 'not before the first screen');
  r.fire('us:app-ready');
  r.runTimers();
  assert.ok(r.scrolls.length >= 1);
  assert.ok(r.scrolls.every((y) => y === 420));

  const touched = runResume({ resumed: { page: 'bond', y: 420 } });
  touched.fire('us:app-ready');
  touched.fire('touchstart');
  touched.runTimers();
  assert.deepEqual(touched.scrolls, [], 'the finger wins');

  const none = runResume({ resumed: { page: 'bond', y: 0 } });
  none.fire('us:app-ready');
  none.runTimers();
  assert.deepEqual(none.scrolls, []);
});
