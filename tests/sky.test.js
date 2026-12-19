// «Il vostro cielo» (Premi Sintonia V2, livello 20) is gone from the app.
// Premi di Oggi (founder, 25/11/2026, grill D14): «questa roba fa cacare perché
// non uscirà mai bene». Il vostro cielo left Oggi: the theme, the city and hour,
// the picture. Antigravity B3 (19/12/2026): sky.js, unloaded since then, left
// the repository too; couples.sky_city/sky_minutes stay unused.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('Il vostro cielo left Oggi: not offered, not loaded, not cached', () => {
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'sky.js')), false);
  const look = read('oggi-look.js');
  assert.doesNotMatch(look, /id: 'sky'|sky_ours|UsSky|Dove eravate quella sera/);
  assert.doesNotMatch(read('index.html'), /\/sky\.js\?v=/);
  assert.doesNotMatch(read('service-worker.js'), /versioned\("\/sky\.js"\)/);
  for (const list of ['scripts/build-cloudflare-pages.mjs', 'scripts/build-capacitor-web.mjs']) assert.doesNotMatch(read(list), /'sky\.js',/, list);
  assert.match(read('supabase/migrations/20261126000000_premi_oggi_effetti.sql'), /'sky_ours'\);/);
});
