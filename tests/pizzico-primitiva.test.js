// Il pizzico (1.7.0): the pure numbers of the two-finger gestures
// (ui-foundation.js pinch.*) and the places in the head of a Ricordi month.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pinch, photoZoom } = require('../ui-foundation.js');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const close = (a, b) => Math.abs(a - b) < 1e-9;

test('le soglie del pizzico sono quelle della tavola', () => {
  assert.deepEqual(
    { liveMin: pinch.config.liveMin, liveMax: pinch.config.liveMax, stepIn: pinch.config.stepIn, stepOut: pinch.config.stepOut, zoomMax: pinch.config.zoomMax, doubleTapZoom: pinch.config.doubleTapZoom },
    { liveMin: 0.55, liveMax: 1.7, stepIn: 1.12, stepOut: 0.89, zoomMax: 4, doubleTapZoom: 2.5 }
  );
  assert.ok(Object.isFrozen(pinch.config));
});

test('distanza e rapporto delle dita, con i limiti', () => {
  assert.equal(pinch.distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.equal(pinch.ratio(200, 100), 0.55, 'non si rimpicciolisce oltre 0.55 sotto le dita');
  assert.equal(pinch.ratio(100, 400), 1.7);
  assert.equal(pinch.ratio(100, 120), 1.2);
  assert.equal(pinch.ratio(0, 50), 1, 'senza distanza iniziale non succede niente');
});

test('il passo: aprire = più grandi, chiudere = più piccole, poco = niente', () => {
  assert.equal(pinch.step(1.2), -1);
  assert.equal(pinch.step(0.8), 1);
  assert.equal(pinch.step(1.1), 0);
  assert.equal(pinch.step(0.9), 0);
});

test('i livelli si fermano ai bordi', () => {
  const levels = ['polaroid', 'mese', 'fitto', 'anno'];
  assert.equal(pinch.levelStep(levels, 'polaroid', 1), 'mese');
  assert.equal(pinch.levelStep(levels, 'fitto', 1), 'anno');
  assert.equal(pinch.levelStep(levels, 'anno', 1), 'anno');
  assert.equal(pinch.levelStep(levels, 'polaroid', -1), 'polaroid');
  assert.equal(pinch.levelStep(levels, 'sconosciuto', 1), 'mese', 'un valore strano riparte dalle polaroid');
  assert.equal(pinch.levelStep([], 'mese', 1), null);
});

test('lo zoom resta sul punto sotto le dita e la foto copre sempre il suo riquadro', () => {
  // 2.5x on the centre of a 300 x 400 box: the centre stays.
  const v = pinch.zoomAt({ scale: 1, x: 0, y: 0 }, 2.5, { x: 150, y: 200 }, 300, 400);
  assert.equal(v.scale, 2.5);
  assert.ok(close(v.x + 150 * 2.5, 150) && close(v.y + 200 * 2.5, 200));
  // On a corner: the photo cannot leave a gap, the corner stays put.
  const corner = pinch.zoomAt({ scale: 1, x: 0, y: 0 }, 2, { x: 0, y: 0 }, 300, 400);
  assert.deepEqual(corner, { scale: 2, x: 0, y: 0 });
  // Never past 4x, never under 1x.
  assert.equal(pinch.zoomAt({ scale: 1, x: 0, y: 0 }, 9, { x: 10, y: 10 }, 300, 400).scale, 4);
  assert.deepEqual(pinch.zoomAt({ scale: 2, x: -100, y: -100 }, 0.5, { x: 10, y: 10 }, 300, 400), { scale: 1, x: 0, y: 0 });
});

test('lo spostamento della foto ingrandita si ferma ai bordi', () => {
  assert.deepEqual(pinch.clampPan({ scale: 2, x: 50, y: -900 }, 300, 400), { scale: 2, x: 0, y: -400 });
  assert.deepEqual(pinch.clampPan({ scale: 2, x: -120, y: -150 }, 300, 400), { scale: 2, x: -120, y: -150 });
  assert.deepEqual(pinch.clampPan({ scale: 1, x: -30, y: 30 }, 300, 400), { scale: 1, x: 0, y: 0 });
  assert.equal(typeof photoZoom, 'function');
  assert.equal(photoZoom(null), null);
});

test('Ricordi scrive i due posti del mese e l\'anno; il CSS li mostra solo al livello giusto', () => {
  const app = read('app.js');
  const start = app.indexOf('function ricordiPeriodPlaces(');
  assert.ok(start > 0);
  const end = app.indexOf('\n}\n', start) + 2;
  // eslint-disable-next-line no-new-func
  const places = new Function(`${app.slice(start, end)}; return ricordiPeriodPlaces;`)();
  assert.equal(places(['Pescara', 'Padova', 'Pescara', 'Roma', null, ' ']), 'Pescara e Padova');
  assert.equal(places(['Atene']), 'Atene');
  assert.equal(places([null, '']), '');
  assert.equal(places(undefined), '');
  assert.match(app, /data-year-start/);
  assert.match(app, /class="ricordi-period-short"/);
  assert.match(app, /class="ricordi-period-places"/);

  const css = read('dc-ricordi.css');
  assert.match(css, /\.ricordi-period :is\(\.ricordi-period-short,\.ricordi-period-places,\.ricordi-period-year\)\{display:none\}/, 'alle polaroid restano nascosti');
  for (const [level, cols] of [['mese', 3], ['fitto', 5], ['anno', 9]]) {
    assert.match(css, new RegExp(`\\[data-ricordi-level="${level}"\\]\\{grid-template-columns:repeat\\(${cols},`));
  }
  assert.match(css, /\[data-ricordi-level="anno"\] \.ricordi-period:not\(\[data-year-start\]\)\{display:none!important\}/);
  assert.match(css, /content-visibility:auto/, 'ai livelli piccoli le foto fuori schermo non si disegnano');
});

test('l\'album e la foto a tutto schermo lasciano lo scorrere allo zoom', () => {
  const albums = read('moments-albums.js');
  assert.match(albums, /coverZoom\(\)\?\.claimed\(\)/, 'lo swipe dell\'album aspetta lo zoom');
  assert.match(albums, /lightboxZoom\(\)\?\.claimed\(\)/, 'lo swipe della foto aspetta lo zoom');
  assert.match(albums, /lightboxZoom\(\)\?\.reset\(\)/);
  assert.match(albums, /coverZoom\(\)\?\.reset\(\)/);
  assert.match(albums, /const LEVEL_KEY='us:ricordi-livello'/);
});
