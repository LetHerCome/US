// US Plus in vetrina (founder, 28/11/2026): the Plus questions are played only with
// Plus but seen in Gioca, by theme (never the questions), with «Avvisatemi».
// Since selezione A (08/12/2026) they are the locked cards of «Di cosa parlare».
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('Gioca: the locked themes, the sheet and the waitlist', () => {
  const src = read('games.js');
  assert.match(src, /sb\.rpc\('get_plus_preview_v1'\)/);
  assert.match(src, /if \(!d \|\| !Array\.isArray\(d\.items\) \|\| !d\.items\.length\) return \[\];/);
  assert.match(src, /\$\{temiSection\(tileStatus,fam\)\}/);
  assert.doesNotMatch(src, /plusTile|Sbloccabili con US Plus/, 'the old vetrina is gone');
  assert.match(src, /class="us-gv2-tema is-locked\$\{hot\}" data-gv2-action="plus-join"/);
  // 28/11/2026 (founder): only how many and of which themes, never the questions themselves.
  assert.doesNotMatch(src, /showPlusPreview|plus-preview/);
  assert.match(src, /function plusThemes\(items, packKey = ''\)/);
  assert.match(src, /piccante: 'Piccante', desideri: 'Desideri'/);
  assert.match(src, /data-gv2-action="plus-join">\$\{sale \? 'Scopri US Plus' : 'Avvisatemi'\}/);
  assert.match(src, /sb\.rpc\('plus_waitlist', \{ join: true \}\)/);
  assert.match(read('games.css'), /data-gv2-icon="lock-simple"\]\{-webkit-mask-image:url\("\/assets\/icons\/phosphor\/lock-simple-fill\.svg"\)/);
  const sql = read('supabase/migrations/20261128113629_contenuti_plus_vetrina.sql');
  assert.match(sql, /security definer/);
  assert.match(sql, /grant execute on function public\.get_plus_preview_v1\(\) to authenticated;/);
  assert.doesNotMatch(sql, /'options'|options_en|'id'/, 'only the words, never the answers or ids');
});
