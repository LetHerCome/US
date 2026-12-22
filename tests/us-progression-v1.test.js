const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname,'..');
const read=(p)=>fs.readFileSync(path.join(ROOT,p),'utf8');
const html=read('index.html'), js=read('progression.js'), css=read('progression.css'), worker=read('service-worker.js'), native=read('scripts/build-capacitor-web.mjs');

test('Progression V1: user-facing Risonanza becomes the level and exposes Ritmo + full unlock catalog',()=>{
  const bond=html.match(/<main id="bond"[\s\S]*?<\/main>/)?.[0]||'';
  // US 1.0: the hidden old hub tile (kicker "Sintonia") is gone, and since 22/12/2026 the word itself: the app says «livello».
  assert.match(bond,/Come si sale di livello/);
  assert.match(bond,/aria-label="Livello attuale"/);
  assert.match(bond,/id="usProgressionRhythmValue"/);
  assert.match(bond,/id="usProgressionNext"/);
  assert.match(bond,/id="usProgressionRewards"/);
  assert.doesNotMatch(bond,/>Risonanza</);
});

test('Progression V1: unlock authority stays server-side while cosmetic equip is local to this device',()=>{
  assert.match(html,/id="usProgressionUnlock"[^>]*aria-hidden="true"/);
  assert.match(html,/id="usProgressionUnlockUse"/);
  assert.match(html,/id="usProgressionUnlockLater"/);
  assert.match(js,/sb\.rpc\('ack_progression_unlock'/);
  assert.match(js,/sb\.rpc\('get_progression_v1'/);
  assert.doesNotMatch(js,/sb\.rpc\('equip_progression_reward'/,'equipped cosmetics must not propagate to the partner');
  assert.match(js,/pending_unlocks/);
  assert.match(js,/DEVICE_PREFS_PREFIX = 'us:cosmetics:v1:'/);
  assert.match(js,/window\.localStorage\.setItem/);
  assert.match(css,/@keyframes us-progression-swoosh/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  // Round 3 (mockup parity): a tile in use says so; the slot's free look (Notte, Orchidea, Fermo) is the way back.
  assert.match(js,/`\$\{title\} è già in uso`/);
  assert.match(js,/data-progression-default=/);
});

test('Progression UI: collection uses two large columns, no inner scroll and collapsible categories',()=>{
  // US V3 — Sintonia (and its collection) lives in Il vostro angolo since the redesign (D3).
  const sintonia = read('noi-v2.css');
  assert.match(sintonia, /#usAngolo \.us-gioca-sintonia \.us-reward-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(sintonia, /#usAngolo \.us-gioca-sintonia \.us-progression-rewards\{max-height:none;overflow:visible;/);
  assert.match(js, /<summary class="us-reward-group-head"/);
});

test('Progression V1: cosmetic preferences map only to explicit theme/frame/effect datasets',()=>{
  assert.match(js,/dataset\.usTheme/);
  assert.match(js,/dataset\.usEffect/);
  assert.match(js,/dataset\.usFrame/);
  assert.match(css,/:root\[data-us-theme="rose"\]/);
  assert.match(css,/:root\[data-us-theme="midnight"\]/);
  // US V3 — frames are retired; Oggi looks use their own scoped attribute.
  assert.doesNotMatch(css,/#homeHero\[data-us-frame=/);
  assert.match(read('oggi-look.css'),/html\[data-us-oggi-theme="film"\]/);
  assert.match(css,/:root\[data-us-effect="pulse"\] \.us-top-brand-art/);
});

test('Progression V1: progression client has no direct writes to authority tables',()=>{
  assert.match(js,/sb\.rpc\('get_progression_v1'/);
  assert.doesNotMatch(js,/\.from\('(?:progression_events|progression_reward_catalog|couple_reward_unlocks|progression_reward_views|couple_progression_preferences)'\)/);
  assert.doesNotMatch(js,/\.insert\(|\.update\(|\.upsert\(|\.delete\(/);
});

test('Progression V1: new runtime files are versioned, offline-preached and staged for Capacitor',()=>{
  assert.match(html,/progression\.css\?v=/);
  assert.match(html,/progression\.js\?v=/);
  assert.match(worker,/versioned\("\/progression\.css"\)/);
  assert.match(worker,/versioned\("\/progression\.js"\)/);
  assert.match(native,/'progression\.css'/);
  assert.match(native,/'progression\.js'/);
});

test('Progression V1: old device-local level celebration is gone; server pending unlocks own the moment',()=>{
  const app=read('app.js');
  assert.doesNotMatch(app,/usBondLastLevel/);
  assert.match(app,/window\.renderBondProgress=renderBondProgress/);
  assert.match(app,/window\.USProgression\?\.refreshAfterAction\?\.\(\)/);
});
