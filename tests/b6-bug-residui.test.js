// 1.7.2, piano Antigravity B6 (approvato da Francesco): i bug residui piccoli.
// Ogni modulo gira in un vm con il server finto: una lettura che torna dopo un
// cambio di account non scrive più, e il cambio di account svuota lo stato.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const tick = async (n = 8) => { for (let i = 0; i < n; i += 1) await new Promise((r) => setImmediate(r)); };
const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
const localDay = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---------------------------------------------------------------- events.js

function eventsHarness() {
  const nodes = {};
  const node = (id) => (nodes[id] ||= {
    id, textContent: '', hidden: false, dataset: {}, value: '', style: {}, innerHTML: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, setAttribute() {}, focus() {}, reset() {}, closest: () => null, contains: () => true,
  });
  const gates = [];
  const tables = (couple) => ({
    shared_events: [{ id: `e-${couple}`, couple_id: couple, created_by: 'u', title: `Cena ${couple}`, event_date: localDay(1), event_time: null, location: null, note: null, recurs_yearly: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }],
    shared_event_completions: [], couples: [{ started_on: null }], relationship_milestones: [],
  });
  const sb = {
    from(table) {
      const couple = window.usProfile.couple_id;
      const gate = gates[0]?.promise;
      const answer = async (one) => { if (gate) await gate; const rows = tables(couple)[table] || []; return { data: one ? rows[0] || null : rows, error: null }; };
      const b = { select: () => b, eq: () => b, order: () => b, limit: () => b, maybeSingle: () => answer(true), then: (res, rej) => answer(false).then(res, rej) };
      return b;
    },
  };
  const listeners = {};
  const window = { usProfile: { id: 'u', couple_id: 'A' }, addEventListener(type, fn) { (listeners[type] ||= []).push(fn); }, removeEventListener() {} };
  const sandbox = {
    window, document: { getElementById: node, addEventListener() {}, body: { classList: { add() {}, remove() {} } } }, sb, navigator: { onLine: true },
    toast() {}, usConfirm: async () => true, console: { warn() {}, info() {} },
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, location: { href: 'https://us.test/' }, history: { replaceState() {} },
  };
  sandbox.window.document = sandbox.document;
  vm.runInNewContext(read('events.js'), sandbox, { filename: 'events.js' });
  return { window, node, gates, fire: (type) => (listeners[type] || []).forEach((fn) => fn({ detail: { identityKey: window.usProfile ? 'k' : '' } })) };
}

test('events: a read that comes back after a change of couple writes nothing; the change empties the list', async () => {
  const h = eventsHarness();
  await h.window.hydrateEvents();
  assert.equal((await h.window.getTodayEventPrioritySource({ fresh: true }))?.title, 'Cena A');

  h.gates.push(deferred());
  const late = h.window.getTodayEventPrioritySource({ fresh: true });
  h.window.usProfile = { id: 'u2', couple_id: 'B' };
  h.fire('us-identity-change');
  h.gates.shift().resolve();
  assert.equal(await late, null, 'the old couple\'s read gives nothing to the new one');
  assert.equal(h.node('usNextEventTitle').textContent, 'Cena A', 'nothing rendered after the reset');

  await h.window.hydrateEvents();
  assert.equal(h.node('usNextEventTitle').textContent, 'Cena B');
  assert.equal((await h.window.getTodayEventPrioritySource())?.title, 'Cena B');
});

test('events: an account change empties what was read, a name change keeps it', async () => {
  const h = eventsHarness();
  await h.window.hydrateEvents();
  h.fire('us-identity-change');
  assert.equal((await h.window.getTodayEventPrioritySource())?.title, 'Cena A', 'same account: the list stays');
  h.window.usProfile = null;
  h.fire('us-identity-change');
  h.window.usProfile = { id: 'u', couple_id: 'A' };
  h.gates.push(deferred());
  const pending = h.window.getTodayEventPrioritySource();
  h.gates.shift().resolve();
  assert.equal((await pending)?.title, 'Cena A', 'after a logout the list is read again, never served from memory');
});

// ---------------------------------------------------------------- bacheca.js

function bachecaHarness() {
  const listeners = {};
  const gates = [];
  const calls = [];
  const document = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
  const window = { document, usProfile: { id: 'u', couple_id: 'A' }, addEventListener(type, fn) { (listeners[type] ||= []).push(fn); }, localStorage: { getItem: () => null, setItem() {} } };
  const sb = {
    rpc: async (name) => {
      calls.push(name);
      const couple = window.usProfile?.couple_id;
      const gate = gates.shift();
      if (gate) await gate.promise;
      return { data: { limit: 12, plus: false, pins: [{ id: `p-${couple}`, ref_key: `moment:${couple}`, source: 'moment', created_at: '2026-12-01T10:00:00Z', content: {} }] }, error: null };
    },
  };
  const sandbox = { window, sb, console: { warn() {}, info() {} }, setTimeout: () => 1, clearTimeout() {} };
  vm.runInNewContext(read('bacheca.js'), sandbox, { filename: 'bacheca.js' });
  return { window, api: window.UsBacheca, gates, calls, fire: () => (listeners['us-identity-change'] || []).forEach((fn) => fn({ detail: {} })) };
}

test('bacheca: the favourites read for the old couple never land on the new one', async () => {
  const h = bachecaHarness();
  const old = deferred();
  h.gates.push(old);
  const late = h.api.refresh();
  h.window.usProfile = { id: 'u2', couple_id: 'B' };
  h.fire();
  await h.api.refresh();
  assert.equal(h.calls.length, 2, 'a new read, not the old one still in flight');
  assert.deepEqual(Array.from(h.api.favorites(), (p) => p.id), ['p-B']);
  old.resolve();
  await late;
  assert.deepEqual(Array.from(h.api.favorites(), (p) => p.id), ['p-B'], 'the old read comes back and writes nothing');
});

// ---------------------------------------------------------------- settings.js

function settingsHarness() {
  const settings = read('settings.js');
  const source = settings.slice(settings.indexOf('async function notificationsModal'), settings.indexOf('async function privacyModal'));
  const opened = [];
  let gen = 0;
  const overlay = { open: false, classList: { contains: (c) => c === 'open' && overlay.open } };
  const body = {
    innerHTML: '', items: {},
    contains: (el) => Boolean(el && el.gen === gen),
    querySelector: (sel) => body.items[sel] || null,
    querySelectorAll: () => [],
  };
  const openModal = (title, html) => {
    gen += 1; overlay.open = true; body.innerHTML = html; opened.push(title);
    const item = (extra = {}) => ({ gen, disabled: false, handlers: {}, addEventListener(type, fn) { this.handlers[type] = fn; }, ...extra });
    body.items = { '.us-settings-loading': html.includes('us-settings-loading') ? item() : null, '#usSettingsPushAction': html.includes('usSettingsPushAction') ? item() : null };
  };
  const nodes = { usSettingsOverlay: overlay, usSettingsModalBody: body };
  const waits = [];
  const later = () => { const d = deferred(); waits.push(d); return d.promise; };
  const sandbox = {
    window: { usProfile: { couple_id: 'c' }, UsLocation: { isSharing: () => true }, disableWebPush: async () => {}, enableWebPush: async () => {} },
    $: (id) => (id === 'usSettingsPushAction' ? body.items['#usSettingsPushAction'] : nodes[id] || null),
    openModal, closeModal: () => { overlay.open = false; }, hydrated: 0, hydrateUsSettings() { sandbox.hydrated += 1; },
    pushState: async () => ({ native: false, active: false, permission: 'default' }),
    pushMasterMarkup: () => '<button id="usSettingsPushAction"></button>', preferenceToggle: () => '', vociToggle: () => '', vociKindsToggles: () => '',
    sb: { rpc: async () => ({ data: null }), from: () => ({ select: () => ({ eq: () => later().then(() => ({ data: [{ id: 'a' }, { id: 'b' }] })) }) }) },
    locationState: async () => 'granted', appVersion: async () => 'US', navigator: { onLine: true }, esc: String, currentBuild: () => '',
    toast() {}, nativePushAction: async () => {}, settingsSnapshot: null, setTimeout: () => { throw new Error('no timer'); }, console,
  };
  vm.runInNewContext(`${source};globalThis.api={notificationsModal,syncStatusModal};`, sandbox);
  return { api: sandbox.api, sandbox, overlay, body, opened, waits, openModal };
}

test('settings: the push switch refreshes Notifiche in place, never closes and reopens it after 250 ms', async () => {
  const h = settingsHarness();
  await h.api.notificationsModal();
  const button = h.body.items['#usSettingsPushAction'];
  await button.handlers.click();
  await tick();
  assert.deepEqual(h.opened, ['Notifiche', 'Notifiche'], 'drawn again in place, the sheet never closed');
  assert.equal(h.overlay.open, true);
  assert.equal(h.sandbox.hydrated, 1);

  // Closed (or another sheet opened) while the switch was working: nothing reopens.
  const again = h.body.items['#usSettingsPushAction'];
  h.sandbox.window.enableWebPush = async () => { h.openModal('Stato US', '<div class="us-settings-loading"></div>'); };
  await again.handlers.click();
  await tick();
  assert.deepEqual(h.opened, ['Notifiche', 'Notifiche', 'Stato US']);
});

test('settings: Stato US writes its checks only into its own sheet, still open', async () => {
  const h = settingsHarness();
  const first = h.api.syncStatusModal();
  await tick();
  h.openModal('Notifiche', '<p>altro</p>');
  h.waits.shift().resolve();
  await first;
  assert.equal(h.body.innerHTML, '<p>altro</p>', 'another sheet opened meanwhile stays as it is');

  const second = h.api.syncStatusModal();
  await tick();
  h.overlay.open = false;
  h.waits.shift().resolve();
  await second;
  assert.match(h.body.innerHTML, /us-settings-loading/, 'closed: nothing written');

  const third = h.api.syncStatusModal();
  await tick();
  h.waits.shift().resolve();
  await third;
  assert.match(h.body.innerHTML, /us-settings2-status-list/);
});

// ---------------------------------------------------------------- moments-albums.js / app.js

const between = (src, from, to) => { const a = src.indexOf(from); const b = src.indexOf(to, a + from.length); assert.ok(a >= 0 && b > a, `${from} … ${to}`); return src.slice(a, b); };

test('album: a secondary photo that cannot be signed never takes «Elimina» away', async () => {
  const albums = read('moments-albums.js');
  const source = between(albums, 'async function loadAlbum(momentId){', '\n// M8A') + between(albums, 'function canDeleteCurrentAlbum(){', 'function momentCardById(');
  const rows = [{ id: 'p1', created_by: 'u', storage_path: 'a.webp' }, { id: 'p2', created_by: 'u', storage_path: 'b.webp' }];
  const query = (data) => { const b = { select: () => b, eq: () => b, order: () => b, then: (res) => Promise.resolve({ data, error: null }).then(res) }; return b; };
  const sandbox = {
    window: { usProfile: { id: 'u', couple_id: 'c' }, usGetSignedUrls: async () => new Map([['a.webp', 'https://x/a']]) },
    document: { getElementById: () => null },
    sb: { from: (t) => query(t === 'moment_photos' ? rows : [{ id: 'u', display_name: 'Tu' }]) },
    paintDeleteControl() {}, renderAlbum() {}, console,
  };
  vm.runInNewContext(`let albumLoadSeq=0,albumLoaded=false,albumRows=[],currentAlbum={id:'m',owner:'u'};${source};globalThis.t={loadAlbum,canDeleteCurrentAlbum,rows:()=>albumRows};`, sandbox);
  await sandbox.t.loadAlbum('m');
  assert.equal(sandbox.t.rows().length, 1, 'the photo without a link is only not shown');
  assert.equal(sandbox.t.canDeleteCurrentAlbum(), true);
});

test('album: uploadPhoto tells its caller why it failed (onError), and still answers false', async () => {
  const albums = read('moments-albums.js');
  const source = between(albums, 'window.UsMomentAlbums=Object.freeze({', '\n});') + '\n});';
  const quota = { message: 'plus quota reached', details: 'quota=foto;limit=40' };
  const sandbox = { window: {}, console: { warn() {} }, uploadAlbumPhoto: async () => { throw quota; } };
  vm.runInNewContext(source, sandbox);
  const seen = [];
  assert.equal(await sandbox.window.UsMomentAlbums.uploadPhoto('m', {}, { onError: (e) => seen.push(e) }), false);
  assert.deepEqual(seen, [quota]);
  assert.equal(await sandbox.window.UsMomentAlbums.uploadPhoto('m', {}), false, 'without onError as before (La sfida della settimana)');
});

test('a new memory with more photos: past the 40 of US Plus the rest are not tried and Plus says why', async () => {
  const app = read('app.js');
  const source = between(app, 'async function uploadMoment(){', '\nwindow.uploadMoment=uploadMoment;');
  const quota = { message: 'plus quota reached', details: 'quota=foto;limit=40' };
  const tried = [], toasts = [], plus = [];
  const btn = { disabled: false, textContent: '' };
  const insert = { select: () => ({ single: async () => ({ data: { id: 'm1' }, error: null }) }) };
  const sandbox = {
    window: {
      usProfile: { id: 'u', couple_id: 'c' },
      UsMomentAlbums: { uploadPhoto: async (id, file, o) => { tried.push(file); if (file !== 'x1') { o.onError(quota); return false; } return true; } },
      UsPlus: { atLimit: () => false, quotaFromError: (e) => (/plus quota reached/.test(e?.message) ? { reason: 'foto' } : null), handleError: (e, ctx) => { plus.push(ctx.reason); return true; }, refresh() {}, noteGesture() {} },
    },
    document: { getElementById: (id) => (id === 'momentUploadBtn' ? btn : id === 'momentCaption' ? { value: '' } : null) },
    pendingMomentFile: 'main', pendingMomentExtras: ['x1', 'x2', 'x3'], pendingMomentSource: null, pendingMomentDate: '', pendingMomentPlace: null,
    validMomentDate: () => '2026-12-19', localDateISO: () => '2026-12-19', momentUpBar() {}, compressImageVariants: async () => ['a', 'b'],
    crypto: { randomUUID: () => 'r' }, sb: { storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({}) }) }, from: () => ({ insert: () => insert }) },
    markFreshRicordo() {}, resetMomentComposer() {}, hydrateMoments: async () => {}, homePhotoPath: 'x', hydrateHomePhoto: async () => {},
    toast: (m) => toasts.push(m), console: { warn() {} }, Date,
  };
  vm.runInNewContext(`${source};globalThis.run=uploadMoment;`, sandbox);
  await sandbox.run();
  assert.deepEqual(tried, ['x1', 'x2'], 'x3 is not tried after the quota');
  assert.deepEqual(plus, ['foto'], 'US Plus speaks (its sheet, or «Avete 40 foto…»)');
  assert.deepEqual(toasts, [], 'no second message over it');
});

// ---------------------------------------------------------------- couple-notes.js

test('post-it: two quick ticks on one note are saved one after the other, and both stay', async () => {
  const notesSrc = read('couple-notes.js');
  const source = between(notesSrc, '  const tickQueues=new Map();', '  // A new item written at the foot of a list');
  const sent = [];
  const gates = [];
  const client = {
    from: () => ({ update: (patch) => ({ eq: () => ({ select: () => ({ maybeSingle: async () => {
      const items = patch.items.map((i) => ({ ...i }));
      sent.push(items.map((i) => `${i.id}:${i.done}`).join(','));
      const gate = deferred(); gates.push(gate); await gate.promise;
      return { data: { id: 'n1', items }, error: null };
    } }) }) }) }),
  };
  const painted = [];
  const sandbox = {
    notes: [{ id: 'n1', items: [{ id: 'a', text: 'Pane', done: false }, { id: 'b', text: 'Latte', done: false }] }],
    db: () => client, repaintTile: (id) => painted.push(id), cols: () => '*', console: { warn() {} },
    items: (n) => (Array.isArray(n?.items) ? n.items.filter((i) => i && typeof i.text === 'string') : []),
    payload: (n) => ({ items: n.items }),
  };
  vm.runInNewContext(`${source};globalThis.tick=tick;globalThis.state=()=>notes;`, sandbox);
  const first = sandbox.tick('n1', 'a', true);
  const second = sandbox.tick('n1', 'b', true);
  await tick();
  assert.deepEqual(sent, ['a:true,b:true'], 'the second waits for the first');
  gates[0].resolve();
  await first;
  await tick();
  assert.equal(sent.length, 2);
  assert.equal(sent[1], 'a:true,b:true', 'from the note the first save left, with both ticks');
  gates[1].resolve();
  await second;
  assert.deepEqual(Array.from(sandbox.state()[0].items, (i) => i.done), [true, true]);
});

test('post-it «Le vostre idee»: the line under the title ends in an ellipsis, never cut', () => {
  const css = read('couple-notes.css');
  const lines = css.match(/\.us-postit-lines\{[^}]*\}/)[0];
  // In the pin (a flex column aligned at the start) the lines took their text's width and the post-it cut it.
  assert.match(lines, /align-self:stretch/);
  assert.match(lines, /min-width:0/);
  assert.match(lines, /max-width:100%/);
  assert.match(css, /\.us-postit-lines span\{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%\}/);
  assert.match(css, /\.us-postit-pin\{display:flex;flex-direction:column;align-items:flex-start;[^}]*width:100%;min-width:0/);
});

// ---------------------------------------------------------------- logout and Escape

test('progression: logging out takes the Ti penso effect away with the other looks', () => {
  const src = read('progression.js');
  const source = between(src, 'let lookIdentity = null;', "window.addEventListener?.('us-identity-change'");
  const dataset = { usTheme: 'notte', usThinkFx: 'cuori', usAccent: 'rosa' };
  let key = 'u';
  const sandbox = { document: { documentElement: { dataset } }, devicePreferenceKey: () => key, state: {}, syncSplashTheme() {}, applyLook() {}, earlyPreferences: () => null };
  vm.runInNewContext(`${source};globalThis.sync=syncIdentityLook;`, sandbox);
  sandbox.sync();
  key = '';
  sandbox.sync();
  assert.deepEqual(Object.keys(dataset), []);
});

test('ricordi inline: a change of account forgets the signed links, and a late one is not kept', async () => {
  const src = read('ricordi-inline-carousel.js');
  const source = between(src, '  const urlCache = new Map();', '  function createButton(direction)');
  const listeners = {};
  const gates = [];
  let signed = 0;
  const window = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    usGetSignedUrls: async (paths) => { signed += 1; const g = deferred(); gates.push(g); await g.promise; return new Map(paths.map((p) => [p, `https://x/${p}?n=${signed}`])); },
  };
  const sandbox = { window, console: { warn() {} }, IntersectionObserver: undefined };
  vm.runInNewContext(`${source};globalThis.get=requestedPhotoUrl;`, sandbox);
  const first = sandbox.get('a.webp');
  await tick();
  gates[0].resolve();
  assert.equal(await first, 'https://x/a.webp?n=1');
  assert.equal(await sandbox.get('a.webp'), 'https://x/a.webp?n=1', 'cached');

  const late = sandbox.get('b.webp');
  await tick();
  listeners['us-identity-change']();
  gates[1].resolve();
  assert.equal(await late, null, 'signed for the old account: dropped');
  const again = sandbox.get('a.webp');
  await tick();
  gates[2].resolve();
  assert.equal(await again, 'https://x/a.webp?n=3', 'signed again for the new account');
});

test('Il vostro anno: Escape closes it', () => {
  const R = require('../year-recap.js');
  const node = (id) => ({ id, hidden: false, innerHTML: '', classes: new Set(), classList: { add(c) { this.owner.classes.add(c); }, remove(c) { this.owner.classes.delete(c); }, contains(c) { return this.owner.classes.has(c); } }, setAttribute() {}, addEventListener() {} });
  const nodes = {};
  const get = (id) => { if (!nodes[id]) { nodes[id] = node(id); nodes[id].classList.owner = nodes[id]; } return nodes[id]; };
  const keys = [];
  const w = { document: { getElementById: get, addEventListener: (type, fn) => { if (type === 'keydown') keys.push(fn); } }, setInterval: () => 1, UsYearRecap: {} };
  R.install(w);
  get('usRecapSheet').classList.add('open');
  let prevented = false;
  keys.forEach((fn) => fn({ key: 'Escape', preventDefault() { prevented = true; } }));
  assert.equal(get('usRecapSheet').classList.contains('open'), false);
  assert.ok(prevented);
});

test('Dove (the place sheet): Escape closes it, stops there, and is let go once closed', async () => {
  const listeners = [];
  const el = () => ({ value: '', textContent: '', hidden: false, replaceChildren() {}, focus() {}, querySelector: () => null, setAttribute() {}, classList: { add() {}, remove() {} } });
  const parts = { '#ricordiPlaceInput': el(), '#ricordiPlaceResults': el(), '#ricordiPlaceStatus': el(), '#ricordiPlaceRemove': el() };
  const overlay = { ...el(), querySelector: (sel) => parts[sel] };
  const window = {
    document: {
      body: { insertAdjacentHTML() {} }, getElementById: () => overlay,
      addEventListener: (type, fn, capture) => listeners.push({ type, fn, capture }),
      removeEventListener: (type, fn) => { const i = listeners.findIndex((l) => l.fn === fn); if (i >= 0) listeners.splice(i, 1); },
    },
  };
  const sandbox = { window, console, setTimeout: () => 1, clearTimeout() {}, AbortController };
  sandbox.module = undefined;
  vm.runInNewContext(read('ricordi-place.js'), sandbox, { filename: 'ricordi-place.js' });
  const chosen = window.UsRicordiPlace.choose({});
  const esc = listeners.find((l) => l.type === 'keydown');
  assert.ok(esc && esc.capture === true, 'listened on the document, before the memory under it');
  let stopped = false;
  esc.fn({ key: 'a', preventDefault() {}, stopPropagation() { stopped = true; } });
  assert.equal(stopped, false, 'other keys pass');
  esc.fn({ key: 'Escape', preventDefault() {}, stopPropagation() { stopped = true; } });
  assert.equal(await chosen, undefined, 'closed, nothing chosen');
  assert.ok(stopped);
  assert.equal(listeners.filter((l) => l.type === 'keydown').length, 0);
});
