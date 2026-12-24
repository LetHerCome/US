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
  assert.equal(A.HEAD_ITEMS.cento.name, 'Corona d’alloro');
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
  assert.match(read('personaggi.js'), /festa: 'Antenne a cuore', cento: 'Corona d’alloro'/);
  assert.match(read('i18n-en.js'), /'Antenne a cuore': 'Heart boppers',\n\s+'Corona d’alloro': 'Laurel wreath',/);
  for (const file of ['personaggi.js', 'i18n-en.js', 'avatar.js']) assert.doesNotMatch(read(file), /Fascia dei 100|Cappello da festa/, file);
});

// Come stai coi personaggi (founder, 12/12/2026, «tutte le consigliate»): the avatar with the face
// and the thing of each state instead of the emoji.
test('Come stai: every state has its face, and what you are doing has its thing', () => {
  const P = require('../personaggi.js');
  const who = { avatar: look(A.FACES.lui[0]), color: '#6F9BFF' };
  const norm = (svg) => svg.replace(/uav\d+/g, 'U');
  const of = (mood, more = {}) => norm(P.character(who, { mood, reaction: '', ...more }));
  for (const [mood, expr] of [['innamorato', 'innamorato'], ['felice', 'felice'], ['stanco', 'stanco'], ['giu', 'giu'], ['nervoso', 'arrabbiato'], ['festa', 'festa'], ['viaggio', 'felice'], ['tavola', 'felice'], ['palestra', 'concentrato'], ['malato', 'malato']]) {
    assert.equal(of(mood, { thing: '' }), norm(P.character(who, { expr, reaction: '', mood: '', thing: '' })), mood);
  }
  // the six things, flat like the avatar: no ink line of the old drawings
  for (const [mood, id] of [['lavoro', 'portatile'], ['studio', 'libro'], ['palestra', 'palestra'], ['viaggio', 'valigia'], ['tavola', 'forchettata'], ['malato', 'termometro']]) {
    const parts = A.thing({ ...who.avatar, color: who.color }, id);
    assert.ok((parts.on + parts.by).length > 100, id);
    assert.ok(of(mood).includes(parts.on + parts.by), mood + ' wears ' + id);
    assert.doesNotMatch(parts.on + parts.by, /#2E1222|stroke="#1/, id);
  }
  assert.deepEqual(A.thing(who.avatar, 'niente'), { on: '', by: '' });
  // what takes the person's colour
  for (const id of ['portatile', 'libro', 'palestra', 'valigia']) {
    const p1 = A.thing({ ...who.avatar, color: '#6F9BFF' }, id), p2 = A.thing({ ...who.avatar, color: '#FF7C96' }, id);
    assert.notEqual(p1.on + p1.by, p2.on + p2.by, id);
  }
  // the band is as wide as the hair of each hairstyle, the dumbbell stays where it is
  const band = (hair, face) => (A.thing({ ...look(face), hair }, 'palestra').on.match(/M(\d+) 101Q100 86 (\d+) 101/) || []).slice(1).map(Number);
  const short = band('rasato', A.FACES.lui[0]), long = band('mossi', A.FACES.lei[0]);
  assert.ok(short.length === 2 && long.length === 2);
  assert.ok(long[1] - long[0] > short[1] - short[0], 'wider on long hair');
  // worn (it moves with the head) or beside it (it stands still): the live head needs to know
  assert.ok(A.thing(who.avatar, 'palestra').on && A.thing(who.avatar, 'palestra').by);
  assert.ok(A.thing(who.avatar, 'termometro').on && !A.thing(who.avatar, 'termometro').by);
  assert.ok(!A.thing(who.avatar, 'portatile').on && A.thing(who.avatar, 'portatile').by);
});

test('Come stai: my avatar in the sheet and in the pill, the emoji stay without the characters', () => {
  const fs = require('node:fs'), path = require('node:path');
  const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const js = read('member-status.js');
  assert.match(js, /putFace\(button\.querySelector\('\.us-status-emoji'\), myFace\(s\.key, 54\), s\.emoji\)/);
  // Patch 1.7.2: the pill size (UsPersonaggi.AV_SIZE.pill, 32 px)
  assert.match(js, /putFace\(pill\.querySelector\('\[data-status-mine-emoji\]'\), mine \? myFace\(mine\.key, w\.UsPersonaggi\?\.AV_SIZE\?\.pill \|\| 32\) : '', mine \? mine\.emoji : ''\)/);
  assert.match(js, /if \(!html\) \{ if \(el\.__usHtml !== emoji\) \{ el\.textContent = emoji;/);
  assert.match(js, /if \(opened\(\)\) paintFaces\(\);/);
  assert.match(read('member-status.css'), /\.us-status-emoji\.is-char\{/);
  // the live head: what is worn goes with the face it holds, the rest is a still drawing over it
  const vivo = read('avatar-vivo.js');
  assert.match(vivo, /hair: await picture\(E, withThing\(E, E\.S\.over\(expr\), th\), true\)/);
  assert.match(vivo, /svg\.getAttribute\('data-thing'\) \|\| '', svg\.getAttribute\('viewBox'\)/);
  assert.match(vivo, /el\.shadowRoot\.appendChild\(over\);/);
});
