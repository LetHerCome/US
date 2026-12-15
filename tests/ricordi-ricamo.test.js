// Il ricamo (founder 04/12/2026): the photos in Ricordi sit in a stitched felt
// frame in the colour of who put them there, with their character's shape.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const css = read('dc-ricordi.css');
const SHAPES = ['palla', 'quadrato', 'triangolo', 'goccia', 'nuvola'];

test('ricamo: every frame and stitched shape the CSS names exists and is APPROVED', () => {
  const files = [...new Set([...css.matchAll(/url\((assets\/ricordi\/[a-z-]+\.webp)\)/g)].map((m) => m[1]))];
  for (const f of ['ricamo-quadrata-feltro', 'ricamo-quadrata-punto', 'ricamo-larga-feltro', 'ricamo-larga-punto', ...SHAPES.map((s) => `firma-${s}`)]) {
    assert.ok(files.includes(`assets/ricordi/${f}.webp`), `${f} used by dc-ricordi.css`);
  }
  const manifest = JSON.parse(read('assets/ASSET_MANIFEST.json')).assets;
  for (const f of files) {
    const entry = manifest.find((a) => a.path === f);
    assert.ok(entry, `${f} in the manifest`);
    assert.equal(entry.status, 'APPROVED');
    assert.equal(entry.sha256, crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex'), `${f} sha256`);
  }
});

test('ricamo: the stitches follow who put the photo there, the tape is gone', () => {
  assert.match(css, /\[data-moment-by="tu"\]\{--rc-felt:var\(--us-tu\);--rc-thread:/);
  assert.match(css, /--rc-felt:var\(--us-partner\);--rc-thread:/);
  for (const s of SHAPES.slice(1)) assert.match(css, new RegExp(`\\[data-moment-shape="${s}"\\]>\\.moment-meta::after`));
  assert.match(css, /\[data-moment-orphan\]>\.moment-meta::after\{display:none\}/);
});

test('ricamo: the card carries the shape of its author, never an unknown value', () => {
  const app = read('app.js');
  assert.match(app, /function ricordiShapeOf\(row\)/);
  assert.match(app, /data-moment-shape="\$\{ricordiShapeOf\(row\)\}"/);
  assert.match(app, /\/\^\[a-z\]\{3,12\}\$\/\.test/);
});
