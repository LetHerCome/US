// Gesti fluidi (1.7.0): the shared gesture decisions of ui-foundation.js and
// the one close path of a dragged surface (navigation.js closeSurface).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const foundation = require(path.join(ROOT, 'ui-foundation.js'));
const { gesture } = foundation;

test('la primitiva è una sola ed è esposta da UsUiFoundation', () => {
  assert.equal(typeof gesture, 'object');
  assert.equal(Object.isFrozen(gesture), true);
  assert.deepEqual(
    { ratio: gesture.config.closeRatio, fling: gesture.config.flingVelocity, slop: gesture.config.axisSlop, edge: gesture.config.edgeGuard },
    { ratio: 0.3, fling: 0.5, slop: 10, edge: 24 }
  );
});

test('soglia: oltre il 30% dell\'altezza si chiude, sotto torna su', () => {
  assert.equal(gesture.sheetRelease({ offset: 299, height: 1000, velocity: 0 }), 'stay');
  assert.equal(gesture.sheetRelease({ offset: 300, height: 1000, velocity: 0 }), 'close');
  assert.equal(gesture.sheetRelease({ offset: 0, height: 1000, velocity: 2 }), 'stay');
  assert.equal(gesture.sheetRelease({ offset: -20, height: 1000, velocity: 2 }), 'stay');
});

test('velocità: un colpo veloce in giù chiude anche corto, uno in su lo tiene', () => {
  assert.equal(gesture.sheetRelease({ offset: 40, height: 1000, velocity: 0.8 }), 'close');
  assert.equal(gesture.sheetRelease({ offset: 10, height: 1000, velocity: 0.8 }), 'stay', 'sotto i 24 px è un tocco che scivola');
  assert.equal(gesture.sheetRelease({ offset: 500, height: 1000, velocity: -0.6 }), 'stay', 'ributtato su resta aperto');
  assert.equal(gesture.sheetRelease({ offset: 40, height: 1000, velocity: 0.3 }), 'stay');
});

test('velocità misurata sugli ultimi 100 ms: un dito fermo prima di alzarsi non lancia', () => {
  const quick = [{ t: 0, x: 0, y: 0 }, { t: 50, x: 0, y: 30 }, { t: 100, x: 0, y: 80 }];
  assert.equal(gesture.velocity(quick).y, 0.8);
  const stopped = [{ t: 0, x: 0, y: 0 }, { t: 40, x: 0, y: 200 }, { t: 300, x: 0, y: 205 }];
  assert.equal(gesture.velocity(stopped).y, 0, 'fermo da 260 ms: nessun campione nella finestra');
  assert.deepEqual(gesture.velocity([{ t: 0, x: 0, y: 0 }]), { x: 0, y: 0 });
  assert.deepEqual(gesture.velocity(null), { x: 0, y: 0 });
});

test('direzione: verticale vince a parità, sotto la soglia non decide', () => {
  assert.equal(gesture.axis(0, 0), null);
  assert.equal(gesture.axis(3, 4), 'y');
  assert.equal(gesture.axis(5, 5), 'y');
  assert.equal(gesture.axis(-12, 4), 'x');
  assert.equal(gesture.axis(4, 6, 10), null, 'nei primi 10 px non si decide');
  assert.equal(gesture.axis(11, 2, 10), 'x');
});

test('il foglio segue il dito solo verso il basso', () => {
  assert.equal(gesture.sheetOffset(120), 120);
  assert.equal(gesture.sheetOffset(-40), 0);
  assert.equal(gesture.sheetOffset(undefined), 0);
});

test('bordi: entro 24 px dai lati c\'è l\'Indietro del telefono', () => {
  assert.equal(gesture.nearEdge(10, 400), true);
  assert.equal(gesture.nearEdge(390, 400), true);
  assert.equal(gesture.nearEdge(24, 400), false);
  assert.equal(gesture.nearEdge(200, 400), false);
});

function el(tag, { attrs = {}, cls = [], scrollTop = 0 } = {}) {
  return { tag, attrs, cls, scrollTop, parentElement: null, kids: [] };
}
function append(parent, child) { child.parentElement = parent; parent.kids.push(child); return child; }
function matchesOne(node, selector) {
  const s = selector.trim();
  if (s === node.tag) return true;
  if (s === '[contenteditable]:not([contenteditable="false"])') return 'contenteditable' in node.attrs && node.attrs.contenteditable !== 'false';
  const attr = s.match(/^\[([a-z-]+)(?:="([^"]*)")?\]$/);
  if (attr) return attr[1] in node.attrs && (attr[2] === undefined || node.attrs[attr[1]] === attr[2]);
  if (s.startsWith('.')) return node.cls.includes(s.slice(1));
  return false;
}
function decorate(node) {
  node.closest = (selector) => {
    for (let n = node; n; n = n.parentElement) if (selector.split(',').some((part) => matchesOne(n, part))) return n;
    return null;
  };
  node.contains = (other) => { for (let n = other; n; n = n.parentElement) if (n === node) return true; return false; };
  node.kids.forEach(decorate);
  return node;
}

test('esclusioni: mai da campi, lavagna, mappa, slider, «scorri per confermare»', () => {
  const panel = el('section');
  const cases = {
    input: append(panel, el('input')),
    textarea: append(panel, el('textarea')),
    editable: append(panel, el('div', { attrs: { contenteditable: 'true' } })),
    canvas: append(panel, el('canvas')),
    slider: append(panel, el('div', { attrs: { role: 'slider' } })),
    confirm: append(append(panel, el('div', { cls: ['us-confirm-slide'] })), el('button')),
    map: append(append(panel, el('div', { cls: ['maplibregl-map'] })), el('div')),
    off: append(append(panel, el('div', { attrs: { 'data-us-gesture': 'off' } })), el('img'))
  };
  const free = { title: append(panel, el('h3')), button: append(panel, el('button')), off: append(panel, el('div', { attrs: { contenteditable: 'false' } })) };
  decorate(panel);
  for (const [name, node] of Object.entries(cases)) assert.equal(gesture.excluded(node, panel), true, name);
  for (const [name, node] of Object.entries(free)) assert.equal(gesture.excluded(node, panel), false, name);
  assert.equal(gesture.excluded(null, panel), false);
});

test('parte solo col contenuto in cima: qualsiasi contenitore scrollato lo ferma', () => {
  const root = el('div');
  const panel = append(root, el('section'));
  const list = append(panel, el('div'));
  const row = append(list, el('button'));
  assert.equal(gesture.scrolledFromTop(row, root), false);
  list.scrollTop = 30;
  assert.equal(gesture.scrolledFromTop(row, root), true);
  list.scrollTop = 0;
  root.scrollTop = 1;
  assert.equal(gesture.scrolledFromTop(row, root), true, 'anche la radice del foglio conta');
  const outside = el('main', { scrollTop: 500 });
  root.scrollTop = 0;
  outside.kids.push(root); root.parentElement = outside;
  assert.equal(gesture.scrolledFromTop(row, root), false, 'la pagina sotto il foglio non conta');
});

// ---- closeSurface: the same close as Back, only for the top layer --------
function navigation({ albumOpen = false, lightboxOpen = false } = {}) {
  const listeners = new Map();
  const calls = { back: 0, albumClose: 0, lightboxClose: 0 };
  const node = (open) => ({
    open,
    classList: { contains(name) { return name === 'show' && this.owner.open; } },
    contains(other) { return other === this; }
  });
  const album = node(albumOpen); album.classList.owner = album;
  const lightbox = node(lightboxOpen); lightbox.classList.owner = lightbox;
  const stranger = { contains() { return false; } };
  const states = [{ __usNav: 1, kind: 'page', page: 'moments', entryIndex: 0 }];
  if (albumOpen) states.push({ __usNav: 1, kind: 'layer', layer: 'moment-album', page: 'moments', entryIndex: 1 });
  if (lightboxOpen) states.push({ __usNav: 1, kind: 'layer', layer: 'moment-lightbox', page: 'moments', entryIndex: states.length });
  let position = states.length - 1;
  const buttons = {
    usAlbumClose: { click() { calls.albumClose += 1; album.open = false; } },
    usAlbumLightboxClose: { click() { calls.lightboxClose += 1; lightbox.open = false; } }
  };
  const document = {
    readyState: 'complete',
    body: {},
    querySelector(selector) { return selector === '.page.active' ? { id: 'moments' } : null; },
    getElementById(id) {
      if (id === 'usAlbumOverlay') return album;
      if (id === 'usAlbumLightbox') return lightbox;
      return buttons[id] || null;
    },
    addEventListener() {}
  };
  const history = {
    get state() { return states[position]; },
    pushState(next) { states.splice(position + 1); states.push(next); position += 1; },
    replaceState(next) { states[position] = next; },
    back() {
      calls.back += 1;
      if (position === 0) return;
      position -= 1;
      listeners.get('popstate')?.({ state: states[position] });
    }
  };
  const window = {
    document, history, location: { href: 'https://app.test/' },
    go() {}, addEventListener(name, listener) { listeners.set(name, listener); },
    setTimeout(callback) { callback(); return 1; }, queueMicrotask(callback) { callback(); },
    MutationObserver: class { observe() {} }
  };
  window.window = window;
  const source = fs.readFileSync(path.join(ROOT, 'navigation.js'), 'utf8');
  vm.runInContext(source, vm.createContext({ window, document, history, location: window.location, MutationObserver: window.MutationObserver, queueMicrotask: window.queueMicrotask, setTimeout: window.setTimeout, console: { info() {} } }), { filename: 'navigation.js' });
  return { nav: window.UsNavigation, calls, album, lightbox, stranger, history };
}

test('closeSurface chiude il livello in cima come Indietro, passando dalla storia', () => {
  const { nav, calls, album } = navigation({ albumOpen: true });
  assert.equal(nav.closeSurface(album), true);
  assert.equal(calls.back, 1);
  assert.equal(calls.albumClose, 1);
  assert.equal(album.open, false);
});

test('closeSurface rifiuta un foglio che non è in cima: niente si chiude', () => {
  const { nav, calls, album, lightbox } = navigation({ albumOpen: true, lightboxOpen: true });
  assert.equal(nav.closeSurface(album), false, 'la foto aperta sta sopra l\'album');
  assert.deepEqual({ back: calls.back, album: calls.albumClose, lightbox: calls.lightboxClose }, { back: 0, album: 0, lightbox: 0 });
  assert.equal(nav.closeSurface(lightbox), true);
  assert.equal(calls.lightboxClose, 1);
  assert.equal(album.open, true, 'l\'album sotto resta aperto');
});

test('closeSurface rifiuta una superficie che la navigazione non conosce', () => {
  const { nav, calls, stranger } = navigation({ albumOpen: true });
  assert.equal(nav.closeSurface(stranger), false);
  assert.equal(nav.closeSurface(null), false);
  assert.equal(calls.back, 0);
});

test('i fogli dal basso che mancavano hanno un livello di navigazione', () => {
  const source = fs.readFileSync(path.join(ROOT, 'navigation.js'), 'utf8');
  for (const id of ['ricordiChapterOverlay', 'ricordiPlaceOverlay', 'usPhoneCalIntro', 'usPhoneCalSheet']) {
    assert.match(source, new RegExp(`getElementById\\('${id}'\\)`), id);
  }
  // Every bottom sheet in index.html is a navigation layer (directly, or its root is).
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const roots = [];
  const re = /<(?:div|main)\b([^>]*\bdata-us-modal\b[^>]*)>/g;
  for (let m; (m = re.exec(html));) {
    const id = m[1].match(/\bid="([^"]+)"/)?.[1];
    const next = html.slice(re.lastIndex, re.lastIndex + 400).match(/<section class="([^"]*)"/)?.[1] || '';
    if (id && /\bus-sheet\b/.test(next) && /\bis-bottom\b/.test(next)) roots.push(id);
  }
  assert.ok(roots.length >= 15, `fogli trovati: ${roots.length}`);
  const known = new Set([...source.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]));
  // The week board is the noi-week layer through its close button inside it.
  known.add('usNoiLavagna');
  assert.deepEqual(roots.filter((id) => !known.has(id)), []);
});

test('le due chiusure a dito alzato passano alla primitiva', () => {
  const source = fs.readFileSync(path.join(ROOT, 'moments-albums.js'), 'utf8');
  assert.doesNotMatch(source, /albumSwipeStart/);
  assert.doesNotMatch(source, /dy>70&&Math\.abs\(dy\)>Math\.abs\(dx\)\)\{closeLightbox/);
  assert.match(source, /id="usAlbumOverlay"[^>]*data-us-sheet-drag="own-exit"/);
  assert.match(source, /id="usAlbumLightbox"[^>]*data-us-sheet-drag/);
});
