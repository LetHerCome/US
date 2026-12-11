// Natale in the app (founder, 02/12/2026; tavola «Natale in US» approvata):
// the hat and the scarf in the wardrobe only from 20 December to 6 January,
// drawn the same on the widgets; la scheda «Natale» first in the giostra of
// Gioca from 1 December to 6 January; the line «C’è un cappello nuovo nel
// guardaroba» once a season. The server side is in tests/natale-db.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const P = require('../personaggi.js');
const R = require('../us-ricorda.js');

test('natale: the hat and the scarf live from 20 December to 6 January (Rome), every year', () => {
  const at = (iso) => [P.lookInSeason('natale', iso), P.lookInSeason('sciarpa_natale', iso)];
  assert.deepEqual(at('2026-12-19T12:00:00Z'), [false, false]);
  assert.deepEqual(at('2026-12-19T23:30:00Z'), [true, true], '20 December has begun in Rome');
  assert.deepEqual(at('2026-12-25T12:00:00Z'), [true, true]);
  assert.deepEqual(at('2027-01-06T22:30:00Z'), [true, true], 'still 6 January in Rome');
  assert.deepEqual(at('2027-01-06T23:30:00Z'), [false, false], '7 January: they come off');
  assert.deepEqual(at('2027-07-15T12:00:00Z'), [false, false]);
  assert.deepEqual(at('2027-12-24T12:00:00Z'), [true, true], 'back the next year');
  // Every other accessory has no season.
  for (const item of ['cappello', 'corona', 'sciarpina', 'macchinetta']) assert.equal(P.lookInSeason(item, '2027-07-15T12:00:00Z'), true, item);
  assert.ok(P.LOOK_HEAD.includes('natale') && P.LOOK_FACE.includes('sciarpa_natale'));
  assert.equal(P.LOOK_NAMES.natale, 'Cappello di Natale');
  assert.equal(P.LOOK_NAMES.sciarpa_natale, 'Sciarpa di Natale');
});

test('natale: the hat (version A) and the knitted scarf are drawn on every shape', () => {
  // The shapes are the fallback without avatar.js (gli avatar, 11/12/2026).
  const P = require('./helpers/personaggi-forme').loadShapes();
  for (const shape of P.SHAPES) {
    const hat = P.character('', { shape, color: '#FF9F6B', mood: '', reaction: '', thing: '', head: 'natale', face: null });
    assert.match(hat, /fill="#E8484A"/, `${shape}: the red hat`);
    assert.equal((hat.match(/fill="#FFFDF9"/g) || []).length, 2, `${shape}: the white band and the pompom`);
    const scarf = P.character('', { shape, color: '#FF9F6B', mood: '', reaction: '', thing: '', head: null, face: 'sciarpa_natale' });
    assert.match(scarf, new RegExp(`clip-path="url\\(#usc-${shape}\\)"`), `${shape}: the band inside the body`);
    assert.equal((scarf.match(/l0\.6 4/g) || []).length, 8, `${shape}: two fringes of four threads`);
  }
  // The wardrobe shows them only in their season; worn out of it they are not drawn.
  const src = read('personaggi.js');

  assert.match(src, /LOOK_HEAD\.filter\(\(k\) => lookInSeason\(k\)\)/);
  assert.match(src, /LOOK_FACE\.filter\(\(k\) => lookInSeason\(k\)\)/);
  assert.match(src, /list\.includes\(item\) && lookInSeason\(item\) \? item : null/);
});

test('natale: the avatars wear the hat and the knitted scarf too', () => {
  const A = require('../avatar.js');
  assert.ok(A.HEAD_ITEMS.natale && A.FACE_ITEMS.sciarpa_natale);
  const norm = (svg) => svg.replace(/uav[0-9a-z]+/g, 'U');
  const base = { color: '#FF9F6B', mood: '', reaction: '', thing: '' };
  for (const avatar of [P.AVATAR_START.francesco, P.AVATAR_START.beatrice]) {
    const bare = norm(P.character({ avatar }, { ...base, head: null, face: null }));
    assert.notEqual(norm(P.character({ avatar }, { ...base, head: 'natale', face: null })), bare, 'the hat');
    assert.notEqual(norm(P.character({ avatar }, { ...base, head: null, face: 'sciarpa_natale' })), bare, 'the scarf');
  }
});

test('natale: la scheda «Natale» is first in the giostra in its season, never a tile, and says when it is out of season', () => {
  const games = read('games.js');
  assert.match(games, /\{ id: 'natale', name: 'Natale', icon: 'sparkle', kind: 'Le domande delle feste', seasonal: \['12-01', '01-06'\] \}/);
  assert.match(games, /const OFFERED = FAMILIES\.filter\(\(f\) => !f\.retired && !f\.seasonal && !f\.pack\);/);
  assert.match(games, /const order=\(cards\.pacchetto\?\['pacchetto'\]:\[\]\)\.concat\(xmasOn\?\['natale'\]:\[\]\)\.concat\(/, 'first in the giostra (after the pack of the month, which starts on 7 January)');
  assert.match(games, /badge:'Fino al 6 gennaio'/);
  assert.ok(games.includes("natale: '<path class=\"f-pa s-pa\""), 'its drawing in the two colours');
  assert.match(games, /\/out of season\/\.test\(msg\) \? 'Le domande di Natale tornano il 1° dicembre\.'/);
  // The window, as the card reads it (copied from games.js, which runs only in the page).
  const body = games.match(/function inSeason\(f, day\) \{([\s\S]*?)\n\}/)[1];
  const inSeason = new Function('f', 'day', body);
  const f = { seasonal: ['12-01', '01-06'] };
  assert.deepEqual(['2026-11-30', '2026-12-01', '2026-12-25', '2027-01-06', '2027-01-07', '2027-07-15'].map((d) => inSeason(f, d)), [false, true, true, true, false, false]);
  assert.equal(inSeason({}, '2026-12-10'), false);
});

test('natale: «C’è un cappello nuovo nel guardaroba» once a season, opening the wardrobe, without a switch of its own', () => {
  const line = { kind: 'guardaroba', ref_key: 'guardaroba:2026', speaker: 'me', slot: 'mattina', vars: {} };
  assert.equal(R.sentence(line, 'Bea'), 'C’è un cappello nuovo nel guardaroba.');
  assert.deepEqual(R.action(line, 'Bea'), { label: 'Apri il guardaroba', go: 'look' });
  // A birthday comes first; a memory of a year ago comes after.
  const base = { tocca: '', introduced: true, mutedKinds: new Set() };
  assert.equal(R.choose({ ...base, server: { kind: 'compleanno', vars: { days: 0 } }, stagione: line }).kind, 'compleanno');
  assert.equal(R.choose({ ...base, server: { kind: 'un_anno_fa', vars: {} }, stagione: line }).kind, 'guardaroba');
  assert.equal(R.choose({ ...base, server: null, stagione: null }), null);
  const src = read('us-ricorda.js');
  assert.match(src, /const at = `\$\{day\}T12:00:00Z`;\s*if \(!w\.UsPersonaggi\?\.lookInSeason\?\.\('natale', at\)\) return null;/);
  // Le feste (02/12/2026): once more for the Capodanno hat, from 27 December.
  assert.match(src, /lookInSeason\?\.\('capodanno', at\) \? `guardaroba:capodanno:\$\{year\}` : `guardaroba:\$\{year\}`/);
  assert.match(src, /if \(b\.kind === 'guardaroba'\) store\(STAGIONE\(\), b\.ref_key\);/);
  assert.match(src, /case 'look': w\.UsAngolo\?\.open\?\.\('look'\); break;/);
  assert.ok(!Object.hasOwn(R.KIND_NAMES, 'guardaroba'), 'no switch in Profilo › Notifiche');
});
