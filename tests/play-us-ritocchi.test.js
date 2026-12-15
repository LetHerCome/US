// Play Us, the review of the shots (founder 06/12/2026: «esteticamente non va benissimo»).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('play us: joined maze walls, no unreadable label, gestures without the phone emoji', () => {
  const maze = read('play-us-maze.js'), js = read('play-us.js'), css = read('play-us.css');
  assert.doesNotMatch(maze, /TI PENSO/, 'the 9px label on the canvas is gone (the legend says it)');
  assert.doesNotMatch(maze, /roundRect\(x \* S \+ 3/, 'walls are no longer separate tiles');
  assert.match(maze, /ctx\.lineCap = 'round'/);
  assert.match(js, /class="us-play-legend"/);
  assert.doesNotMatch(js, /🤗|💋|💗/, 'gestures drawn with the characters and the heart sticker');
  assert.match(js, /const gestureArt = /);
  assert.match(js, /const optsClass = /, 'short answers side by side');
  assert.match(css, /\[data-play-end\]\{display:grid;gap:16px/, 'the memory, the forfeit and the points no longer touch');
  assert.match(css, /\.us-play-opt:disabled:not\(\.is-mine\):not\(\.is-hers\)\{opacity:\.42\}/);
  assert.match(css, /\.us-play-photo\{display:flex;flex-direction:column/);
});
