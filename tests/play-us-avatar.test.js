// Play Us with the new avatars (founder, 12/12/2026: «in Play Us non ci devono più essere i
// personaggi ma gli avatar nuovi», «devono essere fluidi in egual modo»).
// Each moment of the game has its own face; nothing of Come stai in the game; the maze draws the
// avatar once, not every frame; no live head is built while a game is open.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('play us: the avatars with the face of each moment, never the thing of Come stai', () => {
  const src = read('play-us.js');
  assert.match(src, /character\?\.\(role, \{ size, mood: '', thing: ''/, 'the game face, not the mood of Come stai');
  assert.doesNotMatch(src, /'sera'/, 'nobody falls asleep in a game (the other one is thinking while choosing)');
  assert.match(src, /'curioso'/, 'while choosing, curious');
  assert.match(src, /\['bacio', '', 'Bacio', 'bacio'\]/, 'the kiss gesture is the avatar’s kiss');
  assert.match(src, /\['festa', 'broncio'\]/, 'at the end the winner celebrates and the other pouts');
  assert.match(src, /us-play-duo is-end/, 'the two avatars over the memory');
  assert.match(src, /function mazeArt\(\)/, 'the maze avatar is made one step before');
  assert.match(src, /if \(view === 'step5'\) mazeArt\(\)/, 'during the voice note step');
});

test('play us: the maze draws the avatar from a small canvas made once', () => {
  const src = read('play-us-maze.js');
  assert.match(src, /flat\[k\] = c/, 'the SVG is drawn once on a canvas when it loads');
  assert.match(src, /const pic = st\.power > 0 \? flat\.love : flat\.img/, 'each frame draws the canvas');
});

test('no live head is built while Play Us is open', () => {
  assert.match(read('avatar-vivo.js'), /classList\.contains\('us-play-open'\)/);
});

test('the shapes stay only as the fallback: the character() of Play Us still works without avatar.js', () => {
  const src = read('play-us.js');
  assert.match(src, /w\.UsPersonaggi\?\.character\?\./);
  assert.match(read('personaggi.js'), /if \(!AV\) return shapeCharacter\(who, o\)/);
});
