// Controllo dell'Indietro prima della produzione (14/12/2026): the Conferma,
// Play Us and the intro were surfaces navigation.js did not know, so Android
// Back (and the iOS edge swipe, the same handleNativeBack) closed the sheet
// under the Conferma, or changed page / left US with Play Us or the intro
// still on screen. Each is now a layer: Back closes it and only it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'navigation.js'), 'utf8');

// open: which surfaces are on screen at start, bottom to top as the user opened them.
function harness({ page = 'home', open = [], auth = null } = {}) {
  const listeners = new Map();
  const calls = { go: [], cancel: 0, playClose: 0, introStop: 0, viewerClose: 0, editorClose: 0, exit: 0, authBack: [] };
  // auth: null (signed in, the sign-in screen hidden) or the ids of the
  // «Indietro» buttons on screen in the step shown.
  const authButtons = Object.fromEntries(['usGoogleTermsCancel', 'usVerifyBack', 'usSignupBack', 'usForgotBack', 'mc3BackCreate', 'mc3BackJoin', 'mc3BackMe']
    .map((id) => [id, { hidden: false, disabled: false, getClientRects: () => (auth?.includes(id) ? [{}] : []), click() { calls.authBack.push(id); } }]));
  const shown = new Set(open);
  const el = (name, extra = {}) => ({
    isConnected: true,
    get hidden() { return !shown.has(name); },
    classList: { contains: (c) => shown.has(name) && (c === 'open' || c === 'show') },
    ...extra
  });
  const confirm = el('confirm');
  const cancel = { click() { calls.cancel += 1; shown.delete('confirm'); } };
  const nodes = {
    usPlayUs: el('play-us'),
    usIntro: el('intro'),
    momentViewer: el('moment-viewer'),
    usAvatarEditor: { get isConnected() { return shown.has('avatar-editor'); } },
    authOverlay: { classList: { contains: (c) => c === 'hidden' && !auth } },
    ...authButtons
  };
  const states = [{ __usNav: 1, kind: 'page', page: 'home', entryIndex: 0 }];
  if (page !== 'home') states.push({ __usNav: 1, kind: 'page', page, entryIndex: 1 });
  let position = states.length - 1;
  const document = {
    readyState: 'complete',
    body: {},
    querySelector(selector) {
      if (selector === '.page.active') return { id: page };
      if (selector === '.us-confirm.open') return shown.has('confirm') ? confirm : null;
      if (selector === '.us-confirm.open [data-us-confirm="cancel"]') return shown.has('confirm') ? cancel : null;
      return null;
    },
    getElementById(id) { return nodes[id] || null; },
    addEventListener() {}
  };
  const history = {
    get state() { return states[position]; },
    pushState(next) { states.splice(position + 1); states.push(next); position += 1; },
    replaceState(next) { states[position] = next; },
    back() {
      if (position === 0) return;
      position -= 1;
      listeners.get('popstate')?.({ state: states[position] });
    }
  };
  const window = {
    document,
    history,
    location: { href: 'https://app.test/' },
    go(id) { calls.go.push(id); page = id; },
    closeMomentViewer() { calls.viewerClose += 1; shown.delete('moment-viewer'); },
    UsPlayUs: { close() { calls.playClose += 1; shown.delete('play-us'); } },
    UsIntro: { isOpen: () => shown.has('intro'), stop() { calls.introStop += 1; shown.delete('intro'); } },
    UsAvatarEditor: { close() { calls.editorClose += 1; shown.delete('avatar-editor'); } },
    UsPlatform: { listenForNativeBackButton() {}, exitNativeApp() { calls.exit += 1; } },
    addEventListener(name, listener) { listeners.set(name, listener); },
    setTimeout(callback) { callback(); return 1; },
    queueMicrotask(callback) { callback(); },
    MutationObserver: class { observe() {} }
  };
  window.window = window;
  vm.runInContext(source, vm.createContext({ window, document, history, location: window.location, MutationObserver: window.MutationObserver, queueMicrotask: window.queueMicrotask, setTimeout: window.setTimeout, console: { info() {} } }), { filename: 'navigation.js' });
  return { nav: window.UsNavigation, calls, shown, history };
}

test('la Conferma sopra un Ricordo: Indietro è «Annulla», il Ricordo resta aperto', () => {
  const { nav, calls, shown } = harness({ open: ['moment-viewer', 'confirm'] });
  assert.equal(nav.handleNativeBack(), true);
  assert.equal(calls.cancel, 1);
  assert.equal(calls.viewerClose, 0);
  assert.ok(shown.has('moment-viewer'));
  // The next Back closes the Ricordo.
  assert.equal(nav.handleNativeBack(), true);
  assert.equal(calls.viewerClose, 1);
});

test('la Conferma su una pagina senza fogli: Indietro non cambia pagina e non esce da US', () => {
  const { nav, calls } = harness({ page: 'settings', open: ['confirm'] });
  assert.equal(nav.handleNativeBack(), true);
  assert.equal(calls.cancel, 1);
  assert.deepEqual(calls.go, []);
});

test('Play Us su Gioca: Indietro lo chiude come la sua X, Gioca resta', () => {
  const { nav, calls, shown } = harness({ page: 'quiz', open: ['play-us'] });
  assert.equal(nav.handleNativeBack(), true);
  assert.equal(calls.playClose, 1);
  assert.deepEqual(calls.go, []);
  assert.ok(!shown.has('play-us'));
});

test("l'intro: Indietro la chiude come Esc invece di uscire da US", () => {
  const { nav, calls } = harness({ open: ['intro'] });
  assert.equal(nav.handleNativeBack(), true);
  assert.equal(calls.introStop, 1);
});

test("l'editor dell'avatar aperto dall'intro: Indietro chiude l'editor, l'intro resta", () => {
  const { nav, calls, shown } = harness({ open: ['intro', 'avatar-editor'] });
  assert.equal(nav.handleNativeBack(), true);
  assert.equal(calls.editorClose, 1);
  assert.equal(calls.introStop, 0);
  assert.ok(shown.has('intro'));
});

test('la creazione dell\'account: Indietro è il pulsante «Indietro» del passo sullo schermo', () => {
  for (const id of ['mc3BackJoin', 'mc3BackCreate', 'mc3BackMe', 'usSignupBack', 'usForgotBack', 'usVerifyBack', 'usGoogleTermsCancel']) {
    const { nav, calls } = harness({ auth: [id] });
    assert.equal(nav.handleNativeBack(), true, id);
    assert.deepEqual(calls.authBack, [id]);
    assert.deepEqual(calls.go, []);
  }
});

test('la creazione dell\'account dal primo passo: Indietro esce da US, non cambia la pagina nascosta sotto', () => {
  const { nav, calls } = harness({ page: 'settings', auth: [] });
  assert.equal(nav.handleNativeBack(), false);
  assert.deepEqual(calls.go, []);
  assert.deepEqual(calls.authBack, []);
});

test('la Conferma sopra la creazione (Esci): Indietro chiude solo la Conferma', () => {
  const { nav, calls } = harness({ open: ['confirm'], auth: ['mc3BackMe'] });
  assert.equal(nav.handleNativeBack(), true);
  assert.equal(calls.cancel, 1);
  assert.deepEqual(calls.authBack, []);
});
