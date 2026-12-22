// «Prepara US» (tavola «US · La svolta», 22/12/2026): chi aspetta lascia la prima
// foto e un post-it; se qualcosa non va, l'invito resta quello di sempre.
const assert = require('node:assert/strict');
const test = require('node:test');
const OB = require('../onboarding.js');

const me = { id: 'u1', couple_id: 'c1' };
const io = (over = {}) => ({
  read: async () => ({ startedOn: '2024-02-14', photo: false, note: null }),
  savePhoto: async () => ({ id: 'm1' }),
  saveNote: async (_p, n) => ({ id: n.id || 'n1' }),
  ...over
});

test('foto o post-it: l’invito lo dice; la data da sola no', async () => {
  const g = OB.waitingGifts(io());
  await g.load(me);
  assert.equal(g.state.startedOn, '2024-02-14');
  assert.equal(g.prepared(), false);
  await g.saveNote(me, '  Benvenuto  ');
  assert.deepEqual(g.state.note, { id: 'n1', body: 'Benvenuto' });
  assert.equal(g.prepared(), true);
  const text = OB.inviteMessage('A'.repeat(26), undefined, 'https://www.uscouple.app', { answered: true, prepared: true });
  assert.deepEqual(text.split('\n').slice(0, 3), ['Ti ho lasciato una cosa su US ♡', 'Entra e la trovi.', 'Apri il mio invito:']);
  assert.match(OB.inviteMessage('A'.repeat(26), undefined, 'https://www.uscouple.app'), /^Ti aspetto su US ♡\n/);
});

test('il post-it si cambia, non se ne fa un secondo; vuoto non si salva', async () => {
  const sent = [];
  const g = OB.waitingGifts(io({ saveNote: async (_p, n) => { sent.push(n); return { id: n.id || 'n1' }; } }));
  await g.load(me);
  await g.saveNote(me, '   ');
  assert.equal(g.state.error, 'Scrivi qualcosa prima');
  await g.saveNote(me, 'uno');
  await g.saveNote(me, 'due');
  assert.deepEqual(sent, [{ id: '', body: 'uno' }, { id: 'n1', body: 'due' }]);
});

test('una foto sola, e una che non parte si può riprovare', async () => {
  let tries = 0;
  const g = OB.waitingGifts(io({ savePhoto: async () => { tries += 1; if (tries === 1) throw new Error('rete'); } }));
  await g.load(me);
  await g.addPhoto(me, {});
  assert.deepEqual([g.state.photo, g.state.error], [false, 'Caricamento non riuscito']);
  await Promise.all([g.addPhoto(me, {}), g.addPhoto(me, {})]);
  await g.addPhoto(me, {});
  assert.deepEqual([g.state.photo, g.state.error, tries], [true, '', 2]);
});

test('non si legge: niente righe, si richiede alla prossima; un altro account non vede le tue', async () => {
  let ok = false;
  const g = OB.waitingGifts(io({ read: async () => { if (!ok) throw new Error('rete'); return { startedOn: '', photo: true, note: null }; } }));
  await g.load(me);
  assert.equal(g.state.status, 'off');
  ok = true;
  await g.load(me);
  assert.equal(g.prepared(), true);
  const next = g.load({ id: 'u2', couple_id: 'c2' });
  assert.equal(g.prepared(), false);
  await next;
  assert.equal((await OB.waitingGifts(null).load(me)).status, 'off');
});
