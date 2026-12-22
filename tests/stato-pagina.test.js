// The state of the page is written on <html> and <body> (app.js usPaintState), not asked to the root
// with :has(): 44 such rules made the phone restyle at every frame of every animation (22/12/2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const CSS = fs.readdirSync(ROOT).filter((f) => f.endsWith('.css'));

test('no style asks html, body or :root with :has()', () => {
  for (const f of [...CSS, 'index.html']) {
    const found = bare(read(f)).match(/(?:^|[\s,>}(])(?:html|body|:root)(?:\[[^\]]*\]|\.[\w-]+|:not\([^)]*\))*:has\(/g);
    assert.equal(found, null, `${f}: ${found}`);
  }
});

test('the first paint already has the state, app.js keeps it', () => {
  const html = read('index.html');
  assert.match(html, /<html lang="it" data-us-page="home" data-us-senza-foto>/);
  assert.match(html, /<body data-us-page="home">/);
  const app = read('app.js');
  const paint = app.slice(app.indexOf('function usPaintState()'), app.indexOf('function go(id'));
  for (const key of ['usPage', 'usFocus', 'usSenzaFoto', 'usAvviso', 'usCountdownAperto']) assert.match(paint, new RegExp(`\\b${key}:`));
  assert.match(paint, /attributeFilter:\['class','hidden'\]/);
  assert.match(app, /classList\.toggle\('active',pageId===id\);\r?\n {2}\}\);\r?\n {2}usPaintState\(\);/, 'the colours are right as soon as go() returns');
});

test('every state a style reads is one app.js writes', () => {
  const known = new Set(['data-us-page', 'data-us-focus', 'data-us-senza-foto', 'data-us-avviso', 'data-us-countdown-aperto']);
  const css = CSS.map((f) => bare(read(f))).join('\n');
  for (const [, name] of css.matchAll(/(?:html|body|:root)(?:\[[^\]]*\])*:is\(\[(data-us-[\w-]+)/g)) assert.ok(known.has(name), name);
});

test('nothing moves for ever where it is not seen, and no blur in the breath of Oggi', () => {
  assert.match(read('state-system.css'), /#leftForYouOverlay\[aria-hidden="true"\] \.left-for-you-loading::after\{animation:none\}/);
  const css = read('ui-foundation.css');
  const at = css.indexOf('@keyframes us-attention-breathe{');
  assert.doesNotMatch(css.slice(at, css.indexOf('\n}', at)), /filter/);
  assert.doesNotMatch(read('member-status.css').match(/@keyframes us-status-beat\{.*\}/)[0], /box-shadow/);
  assert.match(read('due-colori.js'), /\n {2}return holeSupport;\n\}\n(?:\/\/.*\n)*canHole\(\);/, 'the hole is registered at the start, not at the first tap');
});
