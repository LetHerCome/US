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
