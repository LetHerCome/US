// Tema Stagioni, rifatto il 13/12/2026 (tavola https://claude.ai/artifact/T7yRGNkDztW23o8411iu8N):
// the same cherry branch all year from the right edge, a few still things in the air,
// two or three lying on the top edge of the daily question, and the light of the season.
// The photo keeps its colours. (Before: two crowns, sun and sea, chestnuts, a ground band
// and a sepia filter on the photo: «sembrano finti o poveri, troppo invadenti».)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'oggi-look.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'oggi-look.js'), 'utf8');

test('stagioni: two pieces only, the branch and what lies on the card', () => {
  assert.match(js, /return `<span class="us-season-art" data-season="\$\{season\}">\$\{piece\('ramo'\)\}\$\{piece\('posato'\)\}<\/span>`;/);
  for (const old of ['us-season-tl', 'us-season-tr', 'us-season-sun', 'us-season-nut', 'us-season-ground', 'function crown', 'function frost', 'function chestnuts']) {
    assert.ok(!js.includes(old) && !css.includes(old), `${old} is gone`);
  }
  // The branch stays on the right edge, clear of the count in the middle.
  const ramo = css.match(/\.us-season-ramo\{([^}]*)\}/);
  assert.ok(ramo, 'branch rule');
  assert.match(ramo[1], /right:-3\.85%/);
  assert.ok(Number(ramo[1].match(/width:(\d+(?:\.\d+)?)%/)[1]) <= 48, 'half the photo at most');
  // What lies on the card follows the daily question, and goes when there is none.
  assert.match(css, /\.us-season-posato\{[^}]*top:var\(--us-season-card,70%\)/);
  assert.match(css, /\.us-oggi-deco\[data-no-card\] \.us-season-posato\{display:none\}/);
  assert.match(js, /deco\.style\.setProperty\('--us-season-card', `\$\{Math\.round\(box\.top - hero\.getBoundingClientRect\(\)\.top\)\}px`\)/);
  assert.match(js, /if \(theme === 'seasonal'\) watchSeasonCard\(\);/);
});

test('stagioni: the light of the season, and no filter on the photo', () => {
  const block = (season) => {
    const head = season ? `html[data-us-oggi-theme="seasonal"][data-us-oggi-season="${season}"],` : 'html[data-us-oggi-theme="seasonal"],\n';
    const at = css.indexOf(head);
    assert.ok(at >= 0, `block ${season || 'autumn'}`);
    return css.slice(at, css.indexOf('}', at));
  };
  const colours = { '': '242,150,58', spring: '255,219,232', summer: '255,197,82', winter: '191,228,255' };
  for (const [season, rgb] of Object.entries(colours)) {
    const b = block(season);
    assert.ok(b.includes(`radial-gradient(90% 41.5% at 103.6% 7.6%,rgba(${rgb},.62)`), `${season || 'autumn'}: glow from the corner of the branch`);
    assert.ok(b.includes(`linear-gradient(to top,rgba(${rgb},.8)`), `${season || 'autumn'}: thread along the bottom`);
    assert.doesNotMatch(b, /sepia|hue-rotate|saturate/, `${season || 'autumn'}: the photo keeps its colours`);
  }
  assert.match(block(''), /--oggi-photo-filter:none;/);
  assert.match(block(''), /--oggi-tint-blend:normal;/);
});

test('stagioni: drawn once per season, then a bitmap', () => {
  assert.match(js, /ramo: \[svg\('220 50 185 470', dress\(season\) \+ air\(season\)\), 600\]/);
  assert.match(js, /posato: \[svg\('190 551 180 44', lying\(season\)\), 560\]/);
  assert.match(js, /const set = cache\[season\] \|\|= pieces\(season\);/);
});
