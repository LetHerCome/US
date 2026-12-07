// I vostri preferiti (founder, 07/12/2026, tavola approvata «preferiti
// approvati»): in Ricordi the Bacheca kept by US becomes «Preferiti», chosen
// by the couple with a heart. Pure helpers, the wiring, and the real app with
// the fake Supabase: the view, the sheet, the heart in the open memory, the
// long press in the Raccolta, «Condividi», both lights.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../bacheca.js');
const R = require('../us-ricorda.js');
const { start, pageFor } = require('./helpers/countdown-browser');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pin = (i, extra = {}) => ({ id: `p${i}`, ref_key: `moment:s${i}`, source: 'moment', source_id: `s${i}`, reason: 'scelta', vars: {}, item_date: `2025-0${1 + (i % 8)}-10`, by_us: false, mine: i % 2 === 0, fixed: true, x: null, y: null, created_at: `2026-12-0${1 + (i % 6)}T10:00:00Z`, why: null, notes: [], content: { path: `c/s${i}.webp`, caption: `Ricordo ${i}` }, ...extra });

test('pure: the newest chosen first, who chose it, the line under the photo, the counts', () => {
  assert.deepEqual(B.order([pin(1), pin(3), pin(2)]).map((p) => p.id), ['p3', 'p2', 'p1']);
  assert.equal(B.chosenBy(pin(2), 'Beatrice'), 'scelto da te');
  assert.equal(B.chosenBy(pin(1), 'Beatrice'), 'scelto da Beatrice');
  assert.equal(B.chosenBy(pin(1, { by_us: true }), 'Beatrice'), '', 'what US pinned before: no «scelto da»');
  assert.equal(B.captionOf(pin(1, { notes: [{ body: 'vecchio', at: '2026-01-01T00:00:00Z' }, { body: 'Il nostro mare', at: '2026-02-01T00:00:00Z' }] })), 'Il nostro mare', 'the newest post-it is the line');
  assert.equal(B.captionOf(pin(1)), 'Ricordo 1', 'else the memory\'s own words');
  assert.equal(B.captionOf(pin(1, { content: { path: 'x' }, by_us: true, reason: 'primo', why: { reason: 'primo', vars: {} } })), 'Il vostro primo ricordo', 'else US\'s why');
  assert.equal(B.countLine(7, 12, false), '7 su 12 · scelti da voi due');
  assert.equal(B.countLine(7, 500, true), '7 · scelti da voi due');
  assert.equal(B.addedToast({ count: 8, limit: 12, plus: false }), 'Tra i vostri preferiti · 8 su 12');
  assert.equal(B.addedToast({ count: 30, limit: 500, plus: true }), 'Tra i vostri preferiti ♡');
  assert.equal(B.fullToast(12), 'Ne avete già 12: togline uno o passa a Plus');
  const now = new Date('2026-12-07T12:00:00Z');
  assert.equal(B.monthLabel('2026-08-14', now), 'agosto');
  assert.equal(B.monthLabel('2025-08-14', now), 'agosto 2025');
  assert.equal(B.monthLabel('2025-08-14', now, 'en-US'), 'August 2025');
  assert.equal(B.monthLabel('', now), '');
});

test('pure: «Condividi» takes the newest six photos, never a letter, an answer or a milestone', () => {
  const pins = [...Array.from({ length: 8 }, (_, i) => pin(i + 1, { created_at: `2026-11-1${i}T10:00:00Z` })),
    pin(20, { source: 'keepsake', content: { question: 'Dove?' }, created_at: '2026-12-01T00:00:00Z' }),
    pin(21, { source: 'conserva', content: { kind: 'text', body: 'Ciao' }, created_at: '2026-12-02T00:00:00Z' }),
    pin(22, { source: 'conserva', content: { kind: 'photo', path: 'lf/x.webp' }, created_at: '2026-12-03T00:00:00Z' })];
  const set = B.shareSet(pins);
  assert.equal(set.length, 6);
  assert.deepEqual(set.map((p) => p.id), ['p22', 'p8', 'p7', 'p6', 'p5', 'p4']);
  assert.ok(set.every((p) => Object.keys(p).join() === 'id,path'), 'only what the picture needs: no place, no caption, no name');
  assert.deepEqual(B.shareSet([]), []);
});

test('US\'s old why and the old bubble still read; US pins nothing new', () => {
  assert.equal(B.postit({ by_us: true, reason: 'un_anno_fa', vars: { place: 'Padova' } }), 'Un anno fa, a Padova');
  const news = B.newsOf([pin(1, { by_us: true, reason: 'un_anno_fa', vars: { place: 'Padova' }, created_at: '2026-11-24T08:00:00Z' })], Date.parse('2026-11-23T00:00:00Z'));
  assert.equal(R.action(news, 'Bea').go, 'bacheca');
  assert.equal(B.newsOf([pin(1)], 0), null, 'a favourite chosen by you is never news');
});

test('wiring: the tab, the view, the sheet, the heart, the widget, Back, caches, builds, both lights', () => {
  const html = read('index.html');
  assert.match(html, /<script defer src="\/bacheca\.js\?v=[^"]+"><\/script>/);
  assert.match(html, /data-ricordi-view="story" aria-selected="true">Raccolta<\/button><button type="button" role="tab" data-ricordi-view="board" aria-selected="false">Preferiti<\/button><button type="button" role="tab" data-ricordi-view="map" aria-selected="false">Mappa<\/button>/);
  assert.match(html, /<div class="ricordi-bacheca ricordi-preferiti" id="ricordiBacheca" aria-label="I vostri preferiti" hidden><\/div>/);
  assert.match(html, /id="usBachecaSheet" aria-hidden="true" data-us-modal data-us-motion-surface>/);
  assert.match(html, /data-ub-act="open">Apri il ricordo<\/button>\s*<button type="button" class="is-never" data-ub-act="unfav">Togli dai preferiti<\/button>/);
  for (const old of ['data-ub-act="fix"', 'data-ub-act="ban"', 'data-ub-act="unpin"']) assert.ok(!html.includes(old), old);
  const nav = read('navigation.js');
  assert.match(nav, /name:'bacheca',\s*find:\(\)=>document\.getElementById\('usBachecaSheet'\)/);
  assert.doesNotMatch(nav, /bacheca-spazio/);
  assert.ok(read('service-worker.js').includes('versioned("/bacheca.js")'));
  for (const f of ['scripts/build-cloudflare-pages.mjs', 'scripts/build-capacitor-web.mjs']) assert.ok(read(f).includes("'bacheca.js'"), f);
  const place = read('ricordi-place.js');
  assert.match(place, /if \(next === 'board'\) w\.UsBacheca\?\.show\?\.\(\);/);
  assert.match(place, /board: 'Preferiti'/);
  const src = read('bacheca.js');
  assert.match(src, /db\(\)\.rpc\('get_bacheca_v1'\)/);
  assert.match(src, /db\(\)\.rpc\('bacheca_preferito_v1', \{ p_ref: ref, p_on: Boolean\(on\) \}\)/);
  assert.match(src, /w\.UsPlus\?\.row\?\.\('Con US Plus i preferiti non finiscono', 'bacheca'\)/);
  assert.doesNotMatch(src, /bacheca_pin_action_v1|roadPath|ub-cork/, 'the corkboard is gone');
  assert.match(src, /P\.shareNativeFiles\(\[file\], title\)/, 'the share sheet of the phone, as Il vostro mese');
  const album = read('moments-albums.js');
  assert.match(album, /<button type="button" class="us-album-fav" id="usAlbumFav" aria-pressed="false" hidden>/);
  assert.match(album, /window\.UsBacheca\?\.favButton\?\.\(fav,\{ref:`moment:\$\{id\}`/);
  assert.doesNotMatch(album, /usAlbumBacheca/);
  assert.match(read('widgets.js'), /addEventListener\('us:preferiti-changed', \(\) => \{ syncMemories\(\{ force: true \}\)/);
  assert.match(read('app.js'), /sb\.from\('us_bacheca_pins'\)\.select\('source_id'\)\.eq\('source','moment'\)/);
  // Giorno and Notte: the page around the polaroids speaks with the tokens; 44px targets.
  const css = read('dc-ricordi.css');
  assert.ok(css.includes('#moments .up-title{margin:0;font:400 26px/1.1 var(--us-font-display);color:var(--us-color-text)}'));
  for (const sel of ['#moments .up-share{flex:none;min-width:44px;min-height:44px', '#moments .up-add{display:grid;place-items:center;align-content:center;gap:8px;width:100%;min-height:44px', '#usAlbumOverlay .us-album-fav{display:inline-flex;align-items:center;gap:8px;min-height:44px', '.ub-row .ub-fav{display:inline-flex;align-items:center;gap:8px;min-height:44px']) assert.ok(css.includes(sel), sel);
  assert.doesNotMatch(css, /\.ub-item|\.ub-cork|\.ub-room|us-album-bacheca/);
});

const mk = (i, extra = {}) => ({ id: `p${i}`, ref_key: `moment:s${i}`, source: 'moment', source_id: `s${i}`, reason: 'scelta', vars: {}, item_date: `2025-0${i}-10`, by_us: false, mine: i !== 2, fixed: true, x: null, y: null, created_at: `2026-12-0${i}T10:00:00Z`, why: null, notes: [], content: { path: 'x', caption: `Ricordo ${i}` }, ...extra });
function prepare(board) {
  window.UsAngolo?.isola?.(false);
  window.__QA.calls = [];
  window.__toasts = [];
  const toast = window.toast;
  window.toast = (m, o) => { window.__toasts.push(m); return toast?.(m, o); };
  window.usGetSignedUrl = async () => '/icon-512.png';
  window.__QA.board = board;
  window.__QA.rpc.get_bacheca_v1 = async () => ({ data: structuredClone(window.__QA.board), error: null });
  window.__QA.rpc.bacheca_preferito_v1 = async (args) => {
    window.__QA.calls.push(args);
    const b = window.__QA.board;
    const has = b.pins.some((p) => p.ref_key === args.p_ref);
    let status;
    if (args.p_on) {
      if (has) status = 'already';
      else if (!b.plus && b.pins.length >= b.limit) status = 'full';
      else { b.pins.push({ id: `n${b.pins.length}`, ref_key: args.p_ref, source: 'moment', source_id: args.p_ref.split(':')[1], reason: 'scelta', vars: {}, item_date: '2026-12-07', by_us: false, mine: true, fixed: true, created_at: new Date().toISOString(), why: null, notes: [], content: { path: 'x', caption: 'Nuovo' } }); status = 'added'; }
    } else { b.pins = b.pins.filter((p) => p.ref_key !== args.p_ref); status = has ? 'removed' : 'none'; }
    return { data: { status, count: b.pins.length, limit: b.limit, plus: b.plus }, error: null };
  };
}
async function app(h, board, opts = {}) {
  const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844, ...opts });
  await page.waitForFunction(() => window.UsBacheca && window.UsRicordiPlace);
  await page.evaluate(prepare, board);
  return { page, ctx, errors };
}

test('in the app: «I vostri preferiti», who chose each one, its line, the sheet takes one away, «Scegli dai ricordi»', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const board = { limit: 12, plus: false, pins: [mk(1, { notes: [{ id: 'n1', by: 'b1', mine: false, body: 'Torniamo a giugno?', at: '2026-10-03T09:00:00Z' }] }), mk(2), mk(3)] };
    const { page, ctx, errors } = await app(h, board);
    await page.evaluate(() => window.go('moments', { nav: true }));
    await page.click('#moments [data-ricordi-view="board"]');
    await page.waitForSelector('#ricordiBacheca [data-up-pin="p3"]');
    assert.equal(await page.locator('#ricordiBacheca .up-title').innerText(), 'I vostri preferiti');
    assert.equal(await page.locator('#ricordiBacheca .up-sub').innerText(), '3 su 12 · scelti da voi due');
    assert.deepEqual(await page.locator('#ricordiBacheca .up-item:not(.is-add)').evaluateAll((els) => els.map((e) => e.dataset.upPin)), ['p3', 'p2', 'p1'], 'the newest chosen first');
    assert.equal(await page.locator('[data-up-pin="p2"] .up-by').innerText(), 'scelto da Beatrice');
    assert.equal(await page.locator('[data-up-pin="p3"] .up-by').innerText(), 'scelto da te');
    assert.equal(await page.locator('[data-up-pin="p1"] .up-cap').innerText(), 'Torniamo a giugno?', 'the post-it is the line under the photo');
    assert.equal(await page.locator('[data-up-pin="p1"] .up-month').innerText(), 'gennaio 2025');
    assert.equal(await page.locator('#ricordiBacheca .up-heart').count(), 3);
    const grid = await page.locator('#ricordiBacheca .up-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(grid, 2, 'two columns');
    for (const sel of ['[data-up-share]', '[data-up-choose]', '[data-up-open="p1"]']) {
      const b = await page.locator(`#ricordiBacheca ${sel}`).boundingBox();
      assert.ok(b.height >= 44 && b.width >= 44, sel);
    }
    assert.equal(await page.locator('#ricordiBacheca .up-full').count(), 0);
    await page.click('[data-up-open="p2"]');
    await page.waitForSelector('#usBachecaSheet.open');
    assert.equal(await page.locator('#usBachecaSheetTitle').innerText(), 'Ricordo 2');
    assert.equal((await page.locator('#usBachecaSheetWhy').innerText()).replace(/\s+/g, ' '), 'febbraio 2025 · scelto da Beatrice');
    await page.click('#usBachecaSheet [data-ub-act="unfav"]');
    await page.waitForFunction(() => window.__QA.calls.length === 1);
    assert.deepEqual(await page.evaluate(() => window.__QA.calls[0]), { p_ref: 'moment:s2', p_on: false });
    await page.waitForFunction(() => !document.querySelector('[data-up-pin="p2"]'));
    assert.equal(await page.locator('#ricordiBacheca .up-sub').innerText(), '2 su 12 · scelti da voi due');
    assert.ok((await page.evaluate(() => window.__toasts)).includes('Tolto dai preferiti'));
    await page.click('#ricordiBacheca [data-up-choose]');
    await page.waitForFunction(() => document.querySelector('#moments [data-ricordi-view="story"]').getAttribute('aria-selected') === 'true');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('in the app: twelve say «Ne avete già 12» with the Plus row; with Plus «7 · scelti da voi due»', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const pins = Array.from({ length: 12 }, (_, i) => mk((i % 9) + 1, { id: `p${i}`, ref_key: `moment:s${i}`, source_id: `s${i}` }));
    const { page, ctx, errors } = await app(h, { limit: 12, plus: false, pins });
    await page.evaluate(() => { window.go('moments', { nav: true }); window.UsRicordiPlace.setView('board'); });
    await page.waitForSelector('#ricordiBacheca .up-full');
    assert.match(await page.locator('#ricordiBacheca .up-full').innerText(), /Ne avete già 12: togline uno o passa a Plus/);
    assert.equal(await page.locator('#ricordiBacheca .up-sub').innerText(), '12 su 12 · scelti da voi due');
    // The thirteenth, from anywhere: the toast says so, nothing changes.
    assert.equal(await page.evaluate(() => window.UsBacheca.toggleFav('moment:m1', true)), 'full');
    assert.ok((await page.evaluate(() => window.__toasts)).includes('Ne avete già 12: togline uno o passa a Plus'));
    await page.evaluate(() => { window.__QA.board = { limit: 500, plus: true, pins: window.__QA.board.pins.slice(0, 7) }; return window.UsBacheca.refresh(); });
    await page.waitForFunction(() => document.querySelector('#ricordiBacheca .up-sub')?.textContent === '7 · scelti da voi due');
    assert.equal(await page.locator('#ricordiBacheca .up-full').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('in the app: «Preferito» in the open memory, a long press in the Raccolta, «Condividi» draws the picture', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await app(h, { limit: 12, plus: false, pins: [mk(1), mk(2), mk(3), mk(4), mk(5), mk(6), mk(7)] });
    await page.evaluate(() => window.go('moments', { nav: true }));
    await page.waitForSelector('#momentsGrid .moment-card[data-moment-id="m1"]');
    // A long press: the heart, and the memory does not open.
    const card = await page.locator('#momentsGrid .moment-card[data-moment-id="m1"]').boundingBox();
    await page.mouse.move(card.x + card.width / 2, card.y + card.height / 3);
    await page.mouse.down();
    await page.waitForTimeout(750);
    await page.mouse.up();
    await page.waitForFunction(() => window.__QA.calls.length === 1);
    assert.deepEqual(await page.evaluate(() => window.__QA.calls[0]), { p_ref: 'moment:m1', p_on: true });
    assert.ok((await page.evaluate(() => window.__toasts)).includes('Tra i vostri preferiti · 8 su 12'));
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.getElementById('usAlbumOverlay')?.classList.contains('show') || false), false, 'the long press never opens the memory');
    // The open memory: «Preferito» is pressed; a tap takes it away.
    await page.evaluate(() => document.querySelector('#momentsGrid .moment-card[data-moment-id="m1"]').click());
    await page.waitForSelector('#usAlbumFav:not([hidden])');
    await page.waitForFunction(() => document.getElementById('usAlbumFav').getAttribute('aria-pressed') === 'true');
    const fav = await page.locator('#usAlbumFav').boundingBox();
    assert.ok(fav.width >= 44 && fav.height >= 44);
    assert.equal(await page.locator('#usAlbumFav').getAttribute('aria-label'), null);
    assert.equal((await page.locator('#usAlbumFav').textContent()).trim(), 'Preferito');
    await page.click('#usAlbumFav');
    await page.waitForFunction(() => document.getElementById('usAlbumFav').getAttribute('aria-pressed') === 'false');
    assert.deepEqual(await page.evaluate(() => window.__QA.calls[1]), { p_ref: 'moment:m1', p_on: false });
    await page.click('#usAlbumFav');
    await page.waitForFunction(() => document.getElementById('usAlbumFav').getAttribute('aria-pressed') === 'true');
    await page.evaluate(() => window.closeMomentAlbum());
    // «Condividi»: one 1080x1350 picture, the newest six.
    await page.evaluate(() => {
      window.__QA.shared = [];
      navigator.canShare = () => true;
      navigator.share = async (o) => { window.__QA.shared.push(await Promise.all(o.files.map(async (f) => { const b = await createImageBitmap(f); return { name: f.name, type: f.type, w: b.width, h: b.height, title: o.title }; }))); };
      window.UsRicordiPlace.setView('board');
    });
    await page.waitForSelector('#ricordiBacheca [data-up-share]:not([disabled])');
    await page.click('#ricordiBacheca [data-up-share]');
    await page.waitForFunction(() => window.__QA.shared.length === 1, null, { timeout: 20000 });
    assert.deepEqual(await page.evaluate(() => window.__QA.shared[0].map((f) => [f.name, f.type, f.w, f.h, f.title])), [['us-preferiti.jpg', 'image/jpeg', 1080, 1350, 'I nostri preferiti']]);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('in the app: Giorno and Notte, the page follows the light, the polaroids stay paper', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await app(h, { limit: 12, plus: false, pins: [mk(1)] });
    await page.evaluate(() => { window.go('moments', { nav: true }); window.UsRicordiPlace.setView('board'); });
    await page.waitForSelector('#ricordiBacheca [data-up-pin="p1"]');
    const look = () => page.evaluate(() => ({ title: getComputedStyle(document.querySelector('#ricordiBacheca .up-title')).color, paper: getComputedStyle(document.querySelector('#ricordiBacheca .up-pol')).backgroundColor }));
    await page.evaluate(() => { document.documentElement.dataset.usLuce = 'notte'; });
    const night = await look();
    await page.evaluate(() => { document.documentElement.dataset.usLuce = 'giorno'; });
    const day = await look();
    assert.notEqual(night.title, day.title, 'the words change with the light');
    assert.equal(day.title, 'rgb(35, 27, 29)', 'ink on carta by day');
    assert.equal(night.paper, day.paper, 'the polaroid is paper in both');
    if (process.env.PREFERITI_SHOTS) await page.screenshot({ path: path.join(process.env.PREFERITI_SHOTS, 'preferiti-giorno.png') });
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
