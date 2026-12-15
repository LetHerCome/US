// La bacheca, fasi 2 e 3 (founder, grill 27/11/2026 D1–D16, tavola approvata),
// then I vostri preferiti (07/12/2026): your lines (the old post-its) in a
// favourite's sheet and under its photo, the lens of Ricordi with its results
// and their heart. Pure helpers, the wiring, and the real app with the fake
// Supabase.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../bacheca.js');
const C = require('../ricordi-cerca.js');
const { start, pageFor } = require('./helpers/countdown-browser');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('post-its: US\'s why stays with the thing, 80 characters, the newest of the other person', () => {
  assert.equal(B.whyOf({ by_us: false, reason: 'scelta', why: { reason: 'primo', vars: {} } }), 'Il vostro primo ricordo', 'yours now, US\'s why still shows');
  assert.equal(B.whyOf({ by_us: true, reason: 'primo', why: null }), '', 'the server says there is none');
  assert.equal(B.whyOf({ by_us: true, reason: 'settimana' }), 'Il ricordo della settimana', 'an older server: the pin\'s own reason');
  assert.equal(B.cleanNote('  Il giorno   che\nhai perso  '), 'Il giorno che hai perso');
  assert.equal(B.noteCount('x'.repeat(46)), '46/80');
  const pins = [{ id: 'a', notes: [{ id: 'n1', mine: false, at: '2026-11-26T10:00:00Z' }, { id: 'n2', mine: true, at: '2026-11-27T10:00:00Z' }] }, { id: 'b', notes: [{ id: 'n3', mine: false, at: '2026-11-27T09:00:00Z' }] }];
  assert.deepEqual([B.newestPartnerNote(pins).pin.id, B.newestPartnerNote(pins).note.id], ['b', 'n3']);
  assert.equal(B.newestPartnerNote([]), null);
  assert.equal(B.whenShort(new Date().toISOString()), 'oggi');
  assert.equal(B.titleOf({ source: 'keepsake', content: { question: 'Il posto dove vorresti tornare?' } }), 'Il posto dove vorresti tornare?');
});

test('the lens: month by month, the count, the quick searches of the empty field', () => {
  const groups = C.groupByMonth([{ date: '2025-08-20' }, { date: '2025-08-02' }, { date: '2024-08-12' }]);
  assert.deepEqual(groups.map((g) => [g.label, g.items.length]), [['agosto 2025', 2], ['agosto 2024', 1]]);
  assert.deepEqual([0, 1, 9].map(C.countLabel), ['Nessun ricordo', 'Un ricordo', '9 ricordi']);
  assert.equal(C.criteria({ q: 'm' }), false, 'one letter is not a search');
  assert.equal(C.criteria({ q: 'ma' }), true);
  assert.equal(C.criteria({ q: '', who: 'me' }), true);
  const quick = C.quickSearches({ years: [2026, 2025, 2024, 2023, 2022], places: ['Padova', 'Pescara', 'Sperlonga', 'Vasto'], year_ago: { year: 2025, month: 11, count: 3 } }, 'Bea');
  assert.deepEqual(quick.map((q) => q.label), ['Un anno fa', '2026', '2025', '2024', '2023', 'Padova', 'Pescara', 'Sperlonga', 'Le mie', 'Di Bea']);
  assert.deepEqual(quick[0].set, { year: 2025, month: 11 });
  assert.ok(!C.quickSearches({ years: [], places: [], year_ago: { count: 0 } }, 'Bea').some((q) => q.kind === 'ago'), 'no «Un anno fa» without memories then');
});

test('wiring: the lens in the head of Ricordi, the sheets, Back, caches, builds, the memory, English', () => {
  const html = read('index.html');
  // The lens loads its code and styles when first tapped: the search needs the network anyway.
  assert.doesNotMatch(html, /src="\/ricordi-cerca\.js/);
  assert.match(read('bacheca.js'), /const LENS = 'ricordi-cerca';[\s\S]*script\.src = `\/\$\{LENS\}\.js\$\{version\}`/);
  assert.match(read('bacheca.js'), /link\.href = `\/\$\{LENS\}\.css\$\{version\}`/);
  assert.match(html, /data-ricordi-view="map" aria-selected="false">Mappa<\/button><button type="button" role="tab" data-ricordi-view="carte" aria-selected="false" hidden>Carte<\/button><\/div><button type="button" class="ricordi-lens" data-ricordi-cerca aria-label="Cerca nei ricordi"/);
  assert.ok(html.indexOf('id="usRicordiCerca"') < html.indexOf('id="usBachecaSheet"'), 'the favourites\' sheet opens over the search');
  assert.match(html, /<div class="ub-notes-sec" id="usBachecaNotes"><\/div>/);
  const nav = read('navigation.js');
  assert.match(nav, /name:'ricordi-cerca',\s*find:\(\)=>document\.getElementById\('usRicordiCerca'\)/);
  const sw = read('service-worker.js');
  assert.ok(!sw.includes('ricordi-cerca'), 'out of the offline shell');
  assert.ok(sw.includes('"/assets/icons/phosphor/magnifying-glass-regular.svg"'));
  for (const f of ['scripts/build-cloudflare-pages.mjs', 'scripts/build-capacitor-web.mjs']) assert.ok(read(f).includes("'ricordi-cerca.js',\n  'ricordi-cerca.css'"), f);
  assert.ok(read('ui-foundation.css').includes('.us-icon[data-us-icon="magnifying-glass"]{--us-icon-src:url("/assets/icons/phosphor/magnifying-glass-regular.svg")}'));
  assert.match(read('assets/icons/phosphor/magnifying-glass-regular.svg'), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 256 256" fill="currentColor"><path d="/);
  assert.ok(JSON.parse(read('assets/ICON_REGISTRY.json')).icons.some((i) => i.id === 'search' && i.phosphorName === 'MagnifyingGlass'));
  assert.match(read('tests/i18n-coverage.test.js'), /'bacheca\.js', 'ricordi-cerca\.js'/);
  const cerca = read('ricordi-cerca.js');
  assert.match(cerca, /db\(\)\.rpc\('search_ricordi_v1'/);
  assert.match(cerca, /w\.UsBacheca\?\.memoryRow\?\.\(\$\('usRicordiCercaRow'\)/, 'a result still opens with its favourites row');
  assert.doesNotMatch(cerca, /localStorage|sessionStorage/, 'the words typed are never kept on the phone');
  const css = read('dc-ricordi.css') + read('ricordi-cerca.css');
  for (const sel of ['.ub-row .ub-row-write{justify-self:start;min-height:44px', '#usRicordiCerca .rc-chip{display:inline-flex;align-items:center;gap:6px;min-height:44px', '#moments .ricordi-lens{grid-column:2;grid-row:1;display:grid;place-items:center;width:52px;height:52px']) assert.ok(css.includes(sel), sel);
  assert.doesNotMatch(read('dc-ricordi.css'), /#usRicordiCerca \.rc-/, 'the search styles come with the lens');
});

const mk = (i, extra = {}) => ({ id: `p${i}`, ref_key: `moment:s${i}`, source: 'moment', source_id: `s${i}`, reason: 'storia', vars: {}, item_date: `2024-0${i}-10`, by_us: true, mine: false, fixed: false, x: null, y: null, created_at: `2026-11-2${i}T10:00:00Z`, why: { reason: 'storia', vars: {} }, notes: [], content: { path: 'x', caption: `Ricordo ${i}` }, ...extra });
// The couple of the fixture, the favourites given, every call and toast written down.
function prepare(board) {
  window.UsAngolo?.isola?.(false);
  window.__QA.calls = [];
  window.__QA.pushes = [];
  window.__toasts = [];
  const toast = window.toast;
  window.toast = (m, o) => { window.__toasts.push(m); return toast?.(m, o); };
  window.sendWebPushEvent = async (type, id) => { window.__QA.pushes.push([type, id]); return {}; };
  window.usGetSignedUrl = async () => '/icon-512.png';
  window.__QA.board = board;
  window.__QA.rpc.get_bacheca_v1 = async () => ({ data: structuredClone(window.__QA.board), error: null });
}
async function app(h, board) {
  const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
  await page.waitForFunction(() => window.UsBacheca && window.UsRicordiPlace);
  await page.evaluate(prepare, board);
  return { page, ctx, errors };
}

test('in the app: a favourite\'s sheet shows US\'s why and the other one\'s line; yours is counted, written, pushed and shown under the photo', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const board = { limit: 12, plus: false, pins: [mk(1, { reason: 'primo', why: { reason: 'primo', vars: {} }, notes: [{ id: 'n-bea', by: 'b1', mine: false, body: 'Torniamo a giugno?', at: '2026-10-03T09:00:00Z' }] }), mk(2), mk(3)] };
    const { page, ctx, errors } = await app(h, board);
    await page.evaluate(() => {
      window.__QA.rpc.bacheca_postit_v1 = async (args) => {
        window.__QA.calls.push(args);
        window.__QA.board.pins[0].notes.push({ id: 'n-me', by: 'f1', mine: true, body: args.p_body, at: new Date().toISOString() });
        return { data: { status: 'saved', id: 'n-me', created: true }, error: null };
      };
      window.go('moments', { nav: true });
    });
    await page.click('#moments [data-ricordi-view="board"]');
    await page.waitForSelector('#ricordiBacheca [data-up-pin="p1"] .up-cap');
    assert.equal(await page.locator('[data-up-pin="p1"] .up-cap').innerText(), 'Torniamo a giugno?');
    // Keyboard: the favourite opens its sheet with Enter.
    await page.focus('[data-up-open="p1"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#usBachecaSheet.open #usBachecaNoteInput');
    const list = await page.locator('#usBachecaSheet .ub-notes-list .ub-pn').allInnerTexts();
    assert.deepEqual(list.map((x) => x.replace(/\s+/g, ' ').trim()), ['Il vostro primo ricordo US', 'Torniamo a giugno? Beatrice · 3 ottobre']);
    assert.equal(await page.locator('#usBachecaSheet [data-ub-note="remove"]').isHidden(), true, 'nothing of yours to take away yet');
    await page.fill('#usBachecaNoteInput', 'Il giorno che hai perso le ciabatte nell\'acqua');
    assert.equal(await page.locator('#usBachecaNoteCount').innerText(), '46/80');
    assert.equal(await page.getAttribute('#usBachecaNoteInput', 'maxlength'), '80');
    const save = await page.locator('#usBachecaSheet [data-ub-note="save"]').boundingBox();
    assert.ok(save.height >= 44, 'a tap target of 44px at least');
    await page.click('#usBachecaSheet [data-ub-note="save"]');
    await page.waitForFunction(() => window.__QA.pushes.length === 1);
    assert.deepEqual(await page.evaluate(() => window.__QA.calls[0]), { p_ref: 'moment:s1', p_body: 'Il giorno che hai perso le ciabatte nell\'acqua' });
    assert.deepEqual(await page.evaluate(() => window.__QA.pushes[0]), ['bacheca_postit', 'n-me']);
    await page.waitForFunction(() => document.querySelector('[data-up-pin="p1"] .up-cap')?.textContent.startsWith('Il giorno che hai perso'));
    assert.ok((await page.evaluate(() => window.__toasts)).includes('Scritta ♡'));
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('in the app: «Solo la foto» hides the heart with the rest, and brings it back', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await app(h, { limit: 12, plus: false, pins: [mk(1)] });
    await page.evaluate(() => window.go('moments', { nav: true }));
    await page.waitForSelector('#momentsGrid .moment-card[data-moment-id="m1"]');
    await page.evaluate(() => document.querySelector('#momentsGrid .moment-card[data-moment-id="m1"]').click());
    await page.waitForSelector('#usAlbumFav:not([hidden])');
    const fav = await page.locator('#usAlbumFav').boundingBox();
    const solo = await page.locator('#usAlbumSolo').boundingBox();
    assert.ok(fav.x < 40, 'top left, where the post-it was');
    assert.ok(Math.abs(fav.y - solo.y) < 4, `at the height of the buttons (${fav.y} vs ${solo.y})`);
    await page.click('#usAlbumSolo');
    assert.equal(await page.getAttribute('#usAlbumSolo', 'aria-pressed'), 'true');
    for (const sel of ['#usAlbumFav', '#usAlbumTitle', '#usAlbumSavePhoto', '#usAlbumPlace']) assert.equal(await page.locator(sel).evaluate((el) => getComputedStyle(el).visibility), 'hidden', sel);
    for (const sel of ['#usAlbumSolo', '#usAlbumClose', '#usAlbumCarousel']) assert.equal(await page.locator(sel).evaluate((el) => getComputedStyle(el).visibility), 'visible', sel);
    await page.click('#usAlbumCarousel', { position: { x: 120, y: 300 } });
    assert.equal(await page.getAttribute('#usAlbumSolo', 'aria-pressed'), 'false');
    assert.equal(await page.locator('#usAlbumFav').evaluate((el) => getComputedStyle(el).visibility), 'visible');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('in the app: the lens searches on the server, shows months and the favourite badge; a result has its heart and «Vedilo nei preferiti»', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await app(h, { limit: 12, plus: false, pins: [mk(1), mk(2, { id: 'p-sea', ref_key: 'moment:sea', source_id: 'sea' })] });
    await page.evaluate(() => {
      window.__QA.searches = [];
      const hints = { years: [2026, 2025, 2024], places: ['Padova', 'Pescara', 'Sperlonga', 'Vasto'], year_ago: { year: 2025, month: 11, count: 2 }, pinned: 2, limit: 12 };
      const results = [
        { kind: 'moment', id: 'sea', ref_key: 'moment:sea', date: '2025-08-20', by: 'f1', mine: true, content: { caption: 'Il mare', place: 'Sperlonga', path: 'x' }, pin: 'p-sea' },
        { kind: 'conserva', id: 'cc1', ref_key: 'conserva:cc1', date: '2025-08-02', by: 'b1', mine: false, content: { kind: 'text', body: 'Il mare d’inverno con te' }, pin: null },
        { kind: 'keepsake', id: 'k1', ref_key: 'keepsake:k1', date: '2025-06-20', by: 'f1', mine: true, content: { question: 'Dove vorresti tornare?', francesco: 'Il mare, sempre il mare', beatrice: 'Vasto' }, pin: null },
      ];
      window.__QA.rpc.search_ricordi_v1 = async (args) => { window.__QA.searches.push(args); const any = args.p_query || args.p_year || args.p_place || args.p_who; return { data: { results: any ? results : [], hints }, error: null }; };
      window.__QA.rpc.get_bacheca_thing_v1 = async ({ p_ref }) => ({ data: { ref_key: p_ref, source: p_ref.split(':')[0], source_id: p_ref.split(':')[1], pin: window.__QA.board.pins.some((p) => p.ref_key === p_ref) ? { id: 'x', fixed: true, by_us: false } : null, why: null, notes: [], count: window.__QA.board.pins.length, limit: 12 }, error: null });
      window.__QA.rpc.bacheca_preferito_v1 = async (args) => {
        window.__QA.calls.push(args);
        const b = window.__QA.board;
        if (args.p_on) b.pins.push({ ...b.pins[0], id: 'p-new', ref_key: args.p_ref, source: args.p_ref.split(':')[0], source_id: args.p_ref.split(':')[1] });
        else b.pins = b.pins.filter((p) => p.ref_key !== args.p_ref);
        return { data: { status: args.p_on ? 'added' : 'removed', count: b.pins.length, limit: 12, plus: false }, error: null };
      };
      window.go('moments', { nav: true });
    });
    await page.waitForSelector('#moments [data-ricordi-cerca]', { state: 'visible' });
    const lens = await page.locator('#moments [data-ricordi-cerca]').boundingBox();
    assert.ok(lens.width >= 44 && lens.height >= 44);
    await page.click('#moments [data-ricordi-cerca]');
    await page.waitForSelector('#usRicordiCerca.open .rc-quick [data-rc-quick]');
    assert.deepEqual(await page.locator('#usRicordiCerca [data-rc-quick]').allInnerTexts(), ['Un anno fa', '2026', '2025', '2024', 'Padova', 'Pescara', 'Sperlonga', 'Le mie', 'Di Beatrice']);
    await page.fill('#usRicordiCercaInput', 'mare');
    await page.waitForSelector('#usRicordiCerca .rc-month');
    assert.deepEqual(await page.evaluate(() => window.__QA.searches.at(-1)), { p_query: 'mare', p_year: null, p_place: null, p_who: null, p_month: null });
    assert.deepEqual(await page.locator('#usRicordiCerca .rc-month-title').allInnerTexts(), ['Agosto 2025', 'Giugno 2025']);
    assert.equal(await page.locator('#usRicordiCerca .rc-count').innerText(), '3 ricordi');
    assert.equal(await page.getAttribute('#usRicordiCerca .rc-pol .rc-pinned', 'aria-label'), 'Tra i preferiti', 'the favourite has its badge');
    assert.equal(await page.locator('#usRicordiCerca .rc-letter').count(), 1);
    assert.equal(await page.locator('#usRicordiCerca .rc-note').count(), 1);
    // A kept letter: its heart puts it among the favourites.
    await page.click('#usRicordiCerca [data-rc-open="1"]');
    await page.waitForSelector('#usRicordiCercaRow [data-ub-row="fav"][aria-pressed="false"]');
    await page.click('#usRicordiCercaRow [data-ub-row="fav"]');
    await page.waitForSelector('#usRicordiCercaRow [data-ub-row="fav"][aria-pressed="true"]');
    assert.deepEqual(await page.evaluate(() => window.__QA.calls.at(-1)), { p_ref: 'conserva:cc1', p_on: true });
    assert.ok((await page.evaluate(() => window.__toasts)).includes('Tra i vostri preferiti · 3 su 12'));
    // The result among the favourites: «Vedilo nei preferiti» opens them on it.
    await page.click('#usRicordiCerca [data-rc-back]');
    await page.click('#usRicordiCerca [data-rc-open="0"]');
    await page.waitForSelector('#usRicordiCercaRow [data-ub-row="see"]');
    assert.equal(await page.locator('#usRicordiCerca .rc-detail-count').innerText(), '«mare» · 1 di 3');
    await page.click('#usRicordiCercaRow [data-ub-row="see"]');
    await page.waitForSelector('#ricordiBacheca:not([hidden]) [data-up-pin="p-sea"].is-focus');
    await page.waitForSelector('#usRicordiCerca[aria-hidden="true"]', { state: 'attached' });
    assert.equal(await page.inputValue('#usRicordiCercaInput'), '', 'nothing typed stays behind');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
