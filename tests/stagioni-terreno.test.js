// Tema Stagioni (founder 05/12/2026): the ground (snow, petals, sea, leaves) stays
// low around the bar and fades into the photo; it never sits behind the daily question.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'oggi-look.css'), 'utf8');

test('stagioni: the ground is low and fades into the photo', () => {
  const rule = css.match(/\.us-season-art>\.us-season-ground\{([^}]*)\}/);
  assert.ok(rule, 'ground rule');
  const height = Number((rule[1].match(/height:(\d+(?:\.\d+)?)%/) || [])[1]);
  assert.ok(height > 0 && height <= 16, `ground height ${height}% (was 36%)`);
  assert.match(rule[1], /mask-image:linear-gradient\(to bottom,transparent/);
  assert.match(rule[1], /-webkit-mask-image:linear-gradient\(to bottom,transparent/);
});
