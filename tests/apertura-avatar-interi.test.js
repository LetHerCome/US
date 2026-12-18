// The opening shows the two avatars the app kept last time (personaggi.js keepLaunchDuo,
// read by index.html before any script of the app). Founder, 12/12/2026: «nella splash non
// si vedeva bene»: the faces came out grey, because every id of the drawing (clip, shadow,
// blur, eyelids) was renamed to the same one and each reference found the wrong thing.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../avatar.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ids = (svg) => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);

test('the avatars kept for the opening keep every id of their drawing apart', () => {
  const src = read('personaggi.js');
  const line = src.split('\n').find((l) => l.includes('const duo = JSON.stringify({ me: whole(solid('));
  assert.ok(line, 'keepLaunchDuo writes the two avatars');
  const renames = [...line.matchAll(/\.replace\((\/[^/]+\/g), '([^']+)'\)/g)].map((m) => [new RegExp(m[1].slice(1, -2), 'g'), m[2]]);
  assert.equal(renames.length, 2, 'one rename for you, one for the other');
  assert.notEqual(renames[0][1], renames[1][1], 'your ids never meet the other one’s');
  const drawn = A.svg({ face: 'lei_dolce', hair: 'mossi', hairColor: 'castano', skin: 'latte', color: '#B48CFF' }, { expr: 'normale', size: 50, uid: 'uav37' });
  const before = ids(drawn);
  assert.ok(new Set(before).size === before.length && before.length >= 4, `the drawing has its own ids: ${before.length}`);
  for (const [re, to] of renames) {
    const kept = drawn.replace(re, to), after = ids(kept);
    assert.equal(new Set(after).size, before.length, `every id still its own: ${[...new Set(after)].join(' ')}`);
    assert.doesNotMatch(kept, /uav37/, 'no trace of the counter: the same avatar is always the same text');
    for (const ref of kept.matchAll(/url\(#([^)]+)\)/g)) assert.ok(after.includes(ref[1]), `${ref[1]} is there`);
    assert.equal(kept.replace(new RegExp(to, 'g'), 'uav37'), drawn, 'only the counter changed');
  }
});

test('the opening never shows a pair kept by the build that mixed the ids up', () => {
  const index = read('index.html');
  const m = /const safe = \(svg\) => ([^;]+);/.exec(index);
  assert.ok(m, 'the opening checks what it reads');
  const safe = new Function('svg', `return ${m[1]};`);
  const good = '<svg class="us-char us-avatar"><defs><clipPath id="uavlaq"></clipPath><filter id="uavlas"></filter></defs></svg>';
  assert.equal(safe(good), true);
  assert.equal(safe('<svg class="us-char us-avatar"><defs><clipPath id="uavl1"></clipPath><filter id="uavl1"></filter></defs></svg>'), false, 'the logo alone, once, instead of grey faces');
  assert.equal(safe('<svg class="us-char"><script>1</script></svg>'), false);
});

// Patch 1.7.2 (founder, 18/12/2026: «nello splash screen gli avatar hanno tagliato sotto»): in
// the opening the two are pictures, and a picture ends at its box: long hair was cut straight.
test('the avatars kept for the opening hold their long hair, and it hangs below the head', () => {
  const src = read('personaggi.js');
  const body = /  function whole\(svg\) \{[\s\S]*?\n  \}\n/.exec(src)?.[0];
  assert.ok(body, 'personaggi.js grows the picture');
  const whole = new Function('AV', `${body}; return whole;`)(true);
  const box = [10, 22, 180, 168];
  const drawn = (hair, below) => `<svg class="us-char us-avatar is-long" xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" overflow="visible" style="--av-size:50px;--av-below:${below}px" width="50" height="47" aria-hidden="true" focusable="false"><g/></svg>`;
  const long = whole(drawn('lisci', 15));
  assert.match(long, /^<svg class="us-char us-avatar is-long" data-us-below="60" /, 'the class first, as the opening checks');
  assert.match(long, /viewBox="10 22 180 228"/, 'the hair (54) and 6 for the chin below the box');
  assert.match(long, / height="63"/);
  assert.doesNotMatch(long, /overflow=/);
  assert.match(whole(drawn('corti', 0)), /data-us-below="6" .*viewBox="10 22 180 174"/, 'short hair: only the chin room');
  const index = read('index.html');
  const safe = new Function('svg', `return ${/const safe = \(svg\) => ([^;]+);/.exec(index)[1]};`);
  assert.equal(safe(long), true, 'the opening still takes it');
  assert.match(index, /img\.style\.marginBottom = `-\$\{\(\(96 \* below\) \/ Number\(box\[1\]\)\)\.toFixed\(1\)\}px`;/, 'the head stays where it was');
});
