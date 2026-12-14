// The US app icon from 14/12/2026 (founder): the new logo, white U and S with the
// star on a pink-violet gradient, wherever the usual icon shows. The reward icons
// (Notte, Oro, Neon) and the lunetta keep theirs.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8');
const sha = (relative) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, relative))).digest('hex');
const LAYERS = ['assets/source/brand/app-icon/us-launcher-background-v3.png', 'assets/source/brand/app-icon/us-launcher-symbol-v3.png'];
const manifest = JSON.parse(read('assets/source/brand/app-icon/app-icon-v3-manifest.json'));
const approved = new Map(JSON.parse(read('assets/ASSET_MANIFEST.json')).assets.map((asset) => [asset.path, asset]));

test('icona del 14/12: due strati APPROVED e ogni file derivato verificato per hash', () => {
  assert.deepEqual(Object.keys(manifest.sources).sort(), LAYERS);
  for (const layer of LAYERS) {
    const entry = approved.get(layer);
    assert.equal(entry?.status, 'APPROVED', layer);
    assert.equal(entry.immutable, true);
    assert.equal(manifest.sources[layer], entry.sha256, `${layer}: hash diverso dal manifest degli asset`);
    assert.equal(sha(layer), entry.sha256, `${layer} cambiato`);
  }
  for (const { path: file, sha256 } of manifest.derivatives) {
    assert.equal(sha(file), sha256, `${file} cambiato a mano: rigeneralo con scripts/build-app-icon-v3.py`);
  }
  assert.deepEqual(manifest.derivatives.map((d) => d.path).filter((p) => !p.includes('/mipmap-')), [
    'android/app/src/main/res/drawable-nodpi/us_launcher_bg_us.webp',
    'android/app/src/main/res/drawable-nodpi/us_launcher_fg_us.webp',
    'android/app/src/main/res/drawable-nodpi/us_splash_symbol.png',
    'apple-touch-icon.png',
    'assets/derived/brand/us-app-icon-v3-256.png',
    'assets/derived/brand/us-launch-letters-v3.png',
    'assets/derived/rewards/us-app-icon-us-v2.webp',
    'favicon-32.png',
    'favicon.svg',
    'icon-192.png',
    'icon-512.png'
  ]);
  assert.equal(manifest.derivatives.filter((d) => /mipmap-[^/]+\/ic_launcher(_round)?\.png$/.test(d.path)).length, 10);
});

test('icona del 14/12: launcher Android, iPhone e schermata d’avvio', () => {
  for (const name of ['ic_launcher', 'ic_launcher_round']) {
    const xml = read(`android/app/src/main/res/mipmap-anydpi-v26/${name}.xml`);
    assert.match(xml, /<background android:drawable="@drawable\/us_launcher_bg_us"\/>/, name);
    assert.match(xml, /<foreground android:drawable="@drawable\/us_launcher_fg_us"\/>/, name);
  }
  // The reward icons keep their own layers.
  for (const id of ['night', 'gold', 'neon']) {
    assert.match(read(`android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_${id}.xml`), new RegExp(`us_launcher_fg_${id}`));
  }
  const ios = JSON.parse(read('ios/brand-assets-manifest.json'));
  const icon = ios.derivatives.find((d) => d.path.endsWith('/AppIcon.appiconset/AppIcon-1024.png'));
  assert.deepEqual(Object.keys(icon.sources).sort(), LAYERS);
  // The iPhone launch screen is the same picture as the Android splash.
  assert.equal(sha('ios/App/App/Assets.xcassets/Splash.imageset/us-launch-symbol@3x.png'), sha('android/app/src/main/res/drawable-nodpi/us_splash_symbol.png'));
});

test('icona del 14/12: sito, collezione delle icone e animazione d’apertura', () => {
  assert.match(read('scripts/build-sito.mjs'), /\['assets\/derived\/brand\/us-app-icon-v3-256\.png', 'us\.png'\]/);
  assert.match(read('progression.js'), /us-app-icon-\$\{esc\(id\)\}-\$\{id==='us'\?'v2':'v1'\}\.webp/);
  // The opening animation and the splash show the white letters alone (founder, 14/12: «non deve entrare proprio l'icona»).
  assert.match(read('index.html'), /\.us-launch-intro \.logo\{[^}]*url\("\/assets\/derived\/brand\/us-launch-letters-v3\.png"\)/);
  assert.match(read('favicon.svg'), /data:image\/png;base64,/);
});
