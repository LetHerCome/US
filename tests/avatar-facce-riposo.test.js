// The faces look like their names (founder, 12/12/2026: «le espressioni non c'entrano», every
// face read as neutral): each one wears eyes and a mouth of its own at rest, no brows. And the two
// wardrobe items he found «terribili» are new things under the same ids.
const test = require('node:test');
const assert = require('node:assert/strict');

const A = require('../avatar.js');
const TI = require('../avatar-oggetti.js');
const FACES = [...A.FACES.lei, ...A.FACES.lui];
const look = (f, more = {}) => ({ face: f.id, hair: f.id.startsWith('lei') ? 'mossi' : 'corti_lui', hairColor: 'castano', skin: 'latte', color: '#FF7C96', ...more });
const last = (svg) => (svg.match(/<[^>]+>$/) || [''])[0]; // the mouth is the last thing drawn

test('every face has a mouth at rest, and no two faces of one person rest the same way', () => {
  for (const who of ['lei', 'lui']) {
    const seen = new Set();
    for (const f of A.FACES[who]) {
      assert.ok(f.rest && typeof f.rest.mouth === 'string', f.id + ' has a mouth');
      assert.equal(f.rest.brows, undefined, f.id + ' has no brows');
      seen.add(JSON.stringify(f.rest));
    }
    assert.equal(seen.size, A.FACES[who].length);
  }
});

test('the look at rest is drawn on the neutral face and kept while it blinks, not on other expressions', () => {
  for (const f of FACES) {
    const rest = A.layers(look(f), 'normale', 'u'), blink = A.layers(look(f), 'chiusi', 'u'), sad = A.layers(look(f), 'giu', 'u');
    assert.equal(rest.brows, '', f.id + ': no brows over the hair');
    assert.equal(last(blink.features), last(rest.features), f.id + ': the blink keeps the mouth');
    assert.notEqual(last(sad.features), last(rest.features), f.id + ': another expression draws its own mouth');
    assert.notEqual(rest.features, blink.features);
  }
});

test('the sleepy faces sleep: nearly closed eyes and the z, only at rest', () => {
  for (const f of FACES) {
    const sleepy = /assonnat/.test(f.id);
    assert.equal(Boolean(A.layers(look(f), 'normale', 'u').zz), sleepy, f.id);
    assert.equal(A.layers(look(f), 'felice', 'u').zz, '', f.id + ': no z while happy');
  }
});

test('the same face always gives the same drawing (the live head keeps pictures by their text)', () => {
  for (const f of FACES) for (const expr of ['normale', 'stanco']) {
    assert.equal(A.svg(look(f), { size: 100, uid: 'k', expr }), A.svg(look(f), { size: 100, uid: 'k', expr }), f.id + ' ' + expr);
  }
});

test('100 days: a golden laurel wreath, no writing; first year: heart boppers in the person’s colour', () => {
  assert.equal(A.HEAD_ITEMS.cento.name, "Corona d'alloro");
  assert.equal(A.HEAD_ITEMS.festa.name, 'Antenne a cuore');
  const f = A.FACES.lei[0];
  const wreath = (color) => A.layers(look(f, { headItem: 'cento', color }), 'normale', 'u').headItem;
  assert.doesNotMatch(wreath('#FF7C96'), /<text|>100</);
  assert.match(wreath('#FF7C96'), /#EFBC48/);
  assert.equal(wreath('#FF7C96'), wreath('#3366FF'), 'gold whatever the colour');
  const boppers = (color) => A.layers(look(f, { headItem: 'festa', color }), 'normale', 'u').headItem;
  assert.notEqual(boppers('#FF7C96'), boppers('#3366FF'), 'band and hearts follow the colour');
  assert.match(boppers('#FF7C96'), /fill-rule="evenodd"/);
  for (const k of ['cento', 'festa']) {
    assert.equal(TI[k].kind, 'head');
    assert.ok(TI[k].layers.every((l) => /^M[-\d. MLCQZ]+Z$/.test(l.d)), k + ': plain paths the head can bend');
  }
  // both wrap the hair like a band: they are not rigid hats that sit and lean
  for (const hair of ['chignon', 'caschetto', 'frangia']) assert.ok(A.svg(look(f, { hair, headItem: 'festa' }), { size: 100 }).length > 1000);
});

test('the names people read follow', () => {
  const fs = require('node:fs'), path = require('node:path');
  const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.match(read('personaggi.js'), /festa: 'Antenne a cuore', cento: "Corona d'alloro"/);
  assert.match(read('i18n-en.js'), /'Antenne a cuore': 'Heart boppers',\n\s+"Corona d'alloro": 'Laurel wreath',/);
  for (const file of ['personaggi.js', 'i18n-en.js', 'avatar.js']) assert.doesNotMatch(read(file), /Fascia dei 100|Cappello da festa/, file);
});
