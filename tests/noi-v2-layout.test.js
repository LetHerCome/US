const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root,name),'utf8');

test('Noi V2: calendar-first overview, full-size day detail, list toggle and retained destinations', () => {
  const html=read('index.html');
  const bond=html.match(/<main id="bond"[\s\S]*?<\/main>/)?.[0]||'';
  assert.match(bond, /id="usNoiV2"/);
  // 1.0 (N10): the old invisible Lavagna and hub are gone; Noi V2 is the page.
  assert.doesNotMatch(bond, /id="noiWeekBoard"|id="noiHub"/);
  // Noi, Fase A (24/11/2026): one calendar, «Vi rivedete tra» above it; no «Mese / Prossimi».
  assert.doesNotMatch(bond, /usNoiV2ModeCalendar|usNoiV2ModeList/);
  // Il giorno (founder, 25/11/2026): no day card under the calendar; the day opens in #usNoiDay.
  assert.doesNotMatch(bond,/id="usNoiV2Detail"/);
  assert.match(html,/<div class="us-cal-sheet-overlay us-noi-day" id="usNoiDay" aria-hidden="true" data-us-modal data-us-motion-surface>[\s\S]*?<section id="usNoiV2Detail"/);
  for (const id of ['usNoiV2Meet','usNoiV2Month','usNoiV2Content','usNoiV2Today','usNoiBoard']) {
    assert.match(bond,new RegExp(`id="${id}"`));
  }
  // Noi nuova (founder, 03/11/2026): no tiles and no «Il nostro giorno» (the
  // date of the relationship stays in Impostazioni).
  assert.doesNotMatch(bond,/data-noi-open-link|id="usNoiV2First"/);
  assert.match(bond,/id="noiCoupleDistance"/,'distance data hook is preserved');
  assert.match(bond,/id="noiSectionBar" hidden/,'legacy subview back/navigation still exists');
  assert.match(read('noi-v2.css'),/#bond \.noi-couple-link\{display:none!important\}/);
  assert.match(read('noi-v2.css'),/#bond \.noi-canonical-page\[data-noi-view="hub"\]/);
});

// Redesign definitivo (23/11/2026, D3): Sintonia is no longer a tab of Gioca;
// its original nodes move into «Il vostro angolo» (personaggi.js opens it).
test('Sintonia lives in Il vostro angolo, using the original progression nodes', () => {
  const html=read('index.html');
  const quiz=html.match(/<main id="quiz"[\s\S]*?<\/main>/)?.[0]||'';
  for(const id of ['usGiocaGames','quizHub','usGameV2Panel'])assert.match(quiz,new RegExp(`id="${id}"`));
  assert.doesNotMatch(quiz,/role="tablist"|usGiocaTabGames|usGiocaTabSintonia|usGiocaSintonia/);
  const angolo=html.match(/<div id="usAngolo"[\s\S]*?<div id="usStatusSheet"/)?.[0]||'';
  assert.match(angolo,/id="usGiocaSintonia"/);
  const js=read('noi-v2.js');
  for(const selector of ['.noi-resonance','.us-progression-next','.us-progression-rewards-section','.noi-resonance-history','.noi-resonance-guide'])assert.ok(js.includes(selector),selector);
  assert.match(js,/host\.appendChild\(element\)/,'original DOM nodes move; no duplicated progression state');
  // 25/11/2026: into the angolo's slots: the level on top, Voi, Premi.
  assert.ok(js.includes("const slots={livello:['.noi-resonance'],voi:['.us-progression-rhythm','.noi-resonance-history','.noi-resonance-guide'],premi:['.us-progression-next','.us-progression-rewards-section']};"));
  assert.match(read('personaggi.js'),/w\.USProgression\?\.hydrate\?\./);
  const nav=html.match(/<nav class="nav us-nav[\s\S]*?<\/nav>/)?.[0]||'';
  assert.equal((nav.match(/data-page=/g)||[]).length,4,'four primary pages remain');
});

test('Noi calendar: reads through current calendar authority, bounded to requested month and identity-safe', () => {
  const js=read('calendar.js');
  assert.match(js,/async function readNoiMonth\(year, month\)/);
  assert.match(js,/fetchEntriesForRange\(viewer\.couple_id,start,end\)/);
  assert.match(js,/window\.usProfile!==viewer/);
  assert.match(js,/window\.USNoiCalendarRead = Object\.freeze\(\{readMonth:readNoiMonth,readRange:readNoiRange,(readYear:readNoiYear,)?freeEvenings:noiFreeEvenings\}\)/);
  assert.doesNotMatch(read('noi-v2.js'),/\.insert\(|\.update\(|\.delete\(|sb\.rpc\(/,'new calendar display never writes');
  const ui=read('noi-v2.js');
  // 1.0: "+" is the one create door; a tapped Eventi date opens that event (N6).
  assert.match(ui,/window\.UsCalendarLinks\.createForDate\(selected\)/);
  assert.match(ui,/window\.UsCalendarLinks\?\.openEntry\?\./);
  assert.match(ui,/window\.openEventEditor\?\.\(item\.dataset\.id,item\.dataset\.day,\{from:'calendar'\}\)/);
  assert.doesNotMatch(ui,/openCalendarSurface|usCalendarOverlay/,'the old full-screen calendar is gone');
  assert.match(ui,/new MutationObserver/,'existing Calendar/Events changes refresh Noi after closing');
});

test('Noi assets ship in PWA and native, all release markers agree', () => {
  const html=read('index.html'), worker=read('service-worker.js');
  const version=JSON.parse(read('version.json')).version;
  assert.equal(html.match(/<meta name="us-build" content="([^"]+)"/)?.[1],version);
  assert.equal(worker.match(/const BUILD_ID = "([^"]+)"/)?.[1],version);
  for(const item of ['noi-v2.js','noi-v2.css']){
    assert.match(html,new RegExp(item.replace('.','\\.')));
    assert.ok(worker.includes(`versioned("/${item}")`));
    for(const build of ['scripts/build-cloudflare-pages.mjs','scripts/build-capacitor-web.mjs'])assert.ok(read(build).includes(`'${item}'`),build);
  }
});
