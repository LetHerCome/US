// The scenes of Gioca (founder, 12/12/2026: «ogni cosa abbia la sua immagine»): one picture for
// Play Us, each game and each theme, with the couple's two avatars doing something.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../gioca-scene.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const TU = { face: 'lui_tranquillo', hair: 'corti_lui', hairColor: 'castano', skin: 'latte', color: '#3FA7D6', headItem: 'cappello' };
const PA = { face: 'lei_dolce', hair: 'mossi', hairColor: 'castano', skin: 'latte', color: '#59CD90' };

test('a scene for Play Us, every game and every theme of Gioca, each one different', () => {
  const games = read('games.js');
  const families = [...games.matchAll(/\{ id: '([a-z_]+)', name: '[^']+', icon: '[^']+', kind: '[^']+'(?:, genre: '[a-z]+')?(?:, seasonal: \[[^\]]+\])?(?:, pack: true)? \}/g)].map((m) => m[1]);
  assert.ok(families.length >= 7, families.join(','));
  const themes = [...games.matchAll(/^\s+(tema_[a-z]+): '/gm)].map((m) => m[1]);
  assert.equal(themes.length, 11, themes.join(','));
  for (const id of ['play_us', 'per_voi', 'swipe', ...families, ...themes]) assert.ok(S.has(id), `${id} has its scene`);
  assert.ok(!S.has('e_se'), 'the retired game keeps its icon');
  const seen = new Set(S.IDS.map((id) => S.svg(id, [TU, PA])));
  assert.equal(seen.size, S.IDS.length, 'no two scenes are the same picture');
});

test('each scene: the two avatars, in the couple’s colours, in one picture 320 × 170', () => {
  for (const id of S.IDS) {
    const svg = S.svg(id, [TU, PA]);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 320 170" width="320" height="170">/, id);
    assert.equal((svg.match(/<svg /g) || []).length, 3, `${id}: the picture and two heads`);
    assert.doesNotMatch(svg, /undefined|NaN|var\(--/, `${id}: nothing that needs the page to be drawn`);
    assert.doesNotMatch(svg, /#FF7C96|#A98BFF/i, `${id}: your two colours, not the starting ones`);
  }
  assert.match(S.svg('swipe', [TU, PA]), /fill="#3FA7D6"[\s\S]*fill="#59CD90"/, 'your card and the other one’s');
  // The same drawing every time: the page compares its HTML to skip repaints.
  assert.equal(S.svg('ridete', [TU, PA]), S.svg('ridete', [TU, PA]));
});

test('what the scene puts on takes the place of what the person wears, in that picture only', () => {
  const A = require('../avatar.js');
  const hat = (cfg) => A.svg(cfg, { expr: 'felice', size: 138, uid: 'gsa' }).replace(/^<svg [^>]*>/, '');
  assert.ok(S.svg('natale', [TU, PA]).includes(hat({ ...TU, headItem: 'natale' })), 'the Christmas hat instead of the cap');
  assert.ok(S.svg('rivivete', [TU, PA]).includes(hat(TU)), 'elsewhere the cap stays');
});

test('nothing to draw: no scene, no look', () => {
  assert.equal(S.svg('e_se', [TU, PA]), '');
  assert.equal(S.svg('ridete', [TU, null]), '');
  assert.equal(S.svg('ridete', null), '');
  assert.equal(S.image('ridete', [TU, PA], 148), '', 'outside a browser there is no image to make');
});

test('in the page: a still image, the same address until a look changes', () => {
  const made = [], gone = [];
  const win = { UsAvatar: require('../avatar.js'), Blob: class { constructor(parts, o) { this.text = parts.join(''); this.type = o.type; } }, URL: { createObjectURL: (b) => { made.push(b); return `blob:us/${made.length}`; }, revokeObjectURL: (u) => gone.push(u) } };
  const api = new Function('window', 'module', `${read('gioca-scene.js')}; return window.UsGiocaScene;`)(win, undefined);
  const a = api.image('ridete', [TU, PA], 148);
  assert.match(a, /^<img class="us-scena" data-scena="ridete" src="blob:us\/1" width="148" height="79" alt="" /);
  assert.equal(made[0].type, 'image/svg+xml');
  assert.equal(made[0].text, S.svg('ridete', [TU, PA]));
  assert.match(api.image('ridete', [TU, PA], 96), /src="blob:us\/1" width="96" height="51"/, 'another size, the same picture');
  assert.equal(made.length, 1);
  assert.equal(api.image('e_se', [TU, PA], 96), '');
  // A new look: new pictures; the old ones live until two more changes (a card may still show them).
  assert.match(api.image('ridete', [{ ...TU, hair: 'ricci_lui' }, PA], 148), /src="blob:us\/2"/);
  assert.match(api.image('ridete', [{ ...TU, color: '#112233' }, PA], 148), /src="blob:us\/3"/);
  assert.deepEqual(gone, []);
  api.image('ridete', [TU, PA], 148);
  assert.deepEqual(gone, ['blob:us/1']);
});

test('Gioca shows the scenes where the icons and the two faces were; the script is shipped', () => {
  const games = read('games.js'), play = read('play-us.js');
  assert.match(games, /const art = scena\(r\.game_family, 96\);\s+const face = art \|\| duo\(34/, 'Vi aspetta: the scene of the game, the two faces when it has none');
  assert.match(games, /const art = big \|\| scheda \? scena\(id, big \? 140 : 76\) : '';/, 'the cards of Oggi per voi and the rows of Tutti i giochi (18/12/2026)');
  assert.match(games, /\$\{art \|\| gameArt\(id\)\}/, 'the icon stays when the scene cannot be drawn');
  assert.match(games, /const pic = scena\(`tema_\$\{key\}`, 100\);/, 'the themes of Di cosa parlare');
  assert.match(play, /const scena = \(width = 166\) =>[\s\S]*?S\.image\('play_us', \[tu, pa\], width\)/, 'the card of Play Us');
  assert.match(play, /const pic = scena\(76\);/, 'and its row in Tutti i giochi');
  const index = read('index.html');
  assert.ok(index.indexOf('/avatar.js?') < index.indexOf('/gioca-scene.js?') && index.indexOf('/gioca-scene.js?') < index.indexOf('/games.js?'), 'after the avatar, before Gioca');
  for (const f of ['service-worker.js', 'scripts/build-cloudflare-pages.mjs', 'scripts/build-capacitor-web.mjs']) assert.match(read(f), /gioca-scene\.js/, f);
});
