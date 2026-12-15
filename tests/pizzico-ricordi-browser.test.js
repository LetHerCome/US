// Il pizzico in Ricordi (1.7.0, tavola 3kGWj1mkGVp9LCfQ8YQ6fZ): two real
// fingers (CDP Input.dispatchTouchEvent) on the Raccolta of the app with the
// fake Supabase. Pinching in: polaroids 2 → 3 → 5 with the places → 9 with the
// year alone; spreading goes back; a small pinch changes nothing and never
// opens a photo. The level stays on the phone; Ctrl + / Ctrl − and the hidden
// buttons do the same; the hint comes once.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Two fingers on a horizontal line around (x, y), from distance `from` to `to`.
async function pinchGesture(cdp, { x, y, from, to, steps = 8, stepMs = 16 }) {
  const points = (d) => [{ x: x - d / 2, y, id: 0 }, { x: x + d / 2, y, id: 1 }];
  let clock = Date.now() / 1000;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(from), timestamp: clock });
  for (let i = 1; i <= steps; i += 1) {
    clock += stepMs / 1000;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(from + ((to - from) * i) / steps), timestamp: clock });
  }
  clock += 0.01;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: clock });
  await wait(420);
}

async function seedRaccolta(page) {
  await page.evaluate(async () => {
    try { window.UsIntro?.close?.(); } catch (_) {}
    const qa = window.__QA;
    const base = qa.tables.moments[0];
    const rows = [];
    const add = (date, n, places) => {
      for (let i = 0; i < n; i += 1) {
        rows.push({ ...base, id: `p-${date}-${i}`, storage_path: `c1/f1/qa-${date}-${i}.webp`, moment_date: date, created_at: `${date}T1${i % 10}:00:00.000Z`, place_label: places[i % places.length] || null, place_lat: null, place_lon: null });
      }
    };
    add('2026-12-02', 14, ['Pescara', 'Padova', 'Pescara', 'Roma', 'Pescara', 'Padova']);
    add('2026-11-10', 14, ['Padova']);
    add('2026-10-05', 9, []);
    add('2025-12-20', 6, ['Atene']);
    qa.tables.moments = rows;
    window.go('moments', { nav: true });
    await window.hydrateMoments({ forceMedia: true });
  });
  await page.waitForFunction(() => document.querySelectorAll('#momentsGrid .moment-card[data-moment-id]').length === 43, null, { timeout: 8000 });
  await wait(300);
}

const look = (page) => page.evaluate(() => {
  const grid = document.getElementById('momentsGrid');
  const shown = (el) => Boolean(el && el.getClientRects().length && getComputedStyle(el).display !== 'none');
  const periods = [...grid.querySelectorAll('.ricordi-period')];
  const first = periods[0];
  return {
    level: grid.getAttribute('data-ricordi-level'),
    stored: localStorage.getItem('us:ricordi-livello'),
    cols: getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length,
    transform: grid.style.transform,
    periodsShown: periods.filter(shown).length,
    month: shown(first.querySelector('b')) ? first.querySelector('b').textContent : null,
    short: shown(first.querySelector('.ricordi-period-short')) ? first.querySelector('.ricordi-period-short').textContent : null,
    places: shown(first.querySelector('.ricordi-period-places')) ? first.querySelector('.ricordi-period-places').textContent : null,
    year: shown(first.querySelector('.ricordi-period-year')) ? first.querySelector('.ricordi-period-year').textContent : null,
    yearsShown: periods.filter((p) => shown(p.querySelector('.ricordi-period-year'))).map((p) => p.querySelector('.ricordi-period-year').textContent),
    meta: shown(grid.querySelector('.moment-card .moment-meta')),
    album: document.getElementById('usAlbumOverlay')?.classList.contains('show') || false
  };
});

test('pizzico in Ricordi: polaroid → 3 → 5 coi posti → 9 dell\'anno e ritorno', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    const cdp = await ctx.newCDPSession(page);
    await page.evaluate(() => { localStorage.removeItem('us:ricordi-livello'); localStorage.setItem('us:ricordi-pizzico-visto', '1'); });
    await seedRaccolta(page);
    const at = { x: 195, y: 520 };

    let now = await look(page);
    assert.deepEqual({ level: now.level, cols: now.cols, month: now.month, meta: now.meta }, { level: null, cols: 2, month: 'Dicembre', meta: true }, 'si parte dalle polaroid di oggi, 2 per riga');

    // A small pinch: nothing changes, the grid comes back, no photo opens.
    await pinchGesture(cdp, { ...at, from: 200, to: 188 });
    now = await look(page);
    assert.deepEqual({ level: now.level, transform: now.transform, album: now.album }, { level: null, transform: '', album: false }, 'un pizzico piccolo non cambia niente');

    await pinchGesture(cdp, { ...at, from: 220, to: 110 });
    now = await look(page);
    assert.deepEqual({ level: now.level, stored: now.stored, cols: now.cols, month: now.month, meta: now.meta, album: now.album }, { level: 'mese', stored: 'mese', cols: 3, month: 'Dicembre', meta: false, album: false }, '3 per riga, foto piatte');

    await pinchGesture(cdp, { ...at, from: 220, to: 110 });
    now = await look(page);
    assert.equal(now.level, 'fitto');
    assert.equal(now.cols, 5);
    assert.equal(now.month, null, 'nel fitto il mese è corto');
    assert.equal(now.short, 'dic 2026');
    assert.equal(now.places, '· Pescara e Padova', 'i due posti più frequenti del mese');

    await pinchGesture(cdp, { ...at, from: 220, to: 110 });
    now = await look(page);
    assert.equal(now.level, 'anno');
    assert.equal(now.cols, 9);
    assert.deepEqual(now.yearsShown, ['2026', '2025'], 'nell\'anno solo l\'anno');
    assert.equal(now.periodsShown, 2);

    await pinchGesture(cdp, { ...at, from: 220, to: 110 });
    assert.equal((await look(page)).level, 'anno', 'oltre l\'anno non si va');

    await pinchGesture(cdp, { ...at, from: 110, to: 230 });
    assert.equal((await look(page)).level, 'fitto', 'allargando si torna indietro');

    // The level stays on the phone (the fixture clears localStorage at every
    // load: put back what was stored, after it, and read it at the start).
    const stored = (await look(page)).stored;
    await page.addInitScript((level) => { localStorage.setItem('us:ricordi-livello', level); localStorage.setItem('us:ricordi-pizzico-visto', '1'); }, stored);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.usProfile && window.hydrateMoments);
    await seedRaccolta(page);
    now = await look(page);
    assert.deepEqual({ level: now.level, cols: now.cols }, { level: 'fitto', cols: 5 }, 'il livello resta dopo il riavvio');

    // Ctrl + and the hidden buttons.
    await page.keyboard.press('Control+Equal');
    await wait(300);
    assert.equal((await look(page)).level, 'mese', 'Ctrl + = più grandi');
    await page.keyboard.press('Control+Minus');
    await wait(300);
    assert.equal((await look(page)).level, 'fitto', 'Ctrl − = più piccole');
    const keys = await page.evaluate(() => {
      const box = document.getElementById('ricordiZoomKeys');
      const before = box.getBoundingClientRect().width;
      box.querySelector('[data-ricordi-zoom="in"]').focus();
      const after = box.getBoundingClientRect().width;
      return { before, after, label: box.getAttribute('aria-label') };
    });
    assert.ok(keys.before <= 1 && keys.after > 100, 'i tasti si vedono solo col fuoco');
    await page.keyboard.press('Enter');
    await wait(300);
    assert.equal((await look(page)).level, 'mese');
    await page.evaluate(() => document.querySelector('#ricordiZoomKeys [data-ricordi-zoom="in"]').click());
    await wait(300);
    now = await look(page);
    assert.deepEqual({ level: now.level, cols: now.cols, meta: now.meta }, { level: null, cols: 2, meta: true }, 'di nuovo le polaroid');
    assert.equal(await page.evaluate(() => document.querySelector('#ricordiZoomKeys [data-ricordi-zoom="in"]').getAttribute('aria-disabled')), 'true');

    // The hint, once, with 30 photos or more on a touch phone.
    const hint = await page.evaluate(async () => {
      localStorage.removeItem('us:ricordi-pizzico-visto');
      const seen = [];
      const node = document.getElementById('toast');
      const watch = new MutationObserver(() => seen.push(node.textContent));
      watch.observe(node, { childList: true, subtree: true, characterData: true });
      window.dispatchEvent(new CustomEvent('us:moments-updated'));
      await new Promise((r) => setTimeout(r, 900));
      window.dispatchEvent(new CustomEvent('us:moments-updated'));
      await new Promise((r) => setTimeout(r, 900));
      watch.disconnect();
      return { seen: seen.filter((s) => /Pizzica/.test(s)).length, stored: localStorage.getItem('us:ricordi-pizzico-visto') };
    });
    assert.ok(hint.seen >= 1, 'l\'avviso arriva');
    assert.equal(hint.stored, '1', 'e non torna');

    assert.deepEqual(errors, []);
  } finally {
    await h.close();
  }
});

// One finger: a tap at (x, y), or a drag by (dx, dy).
async function finger(cdp, { x, y, dx = 0, dy = 0, steps = 6, stepMs = 16 }) {
  let clock = Date.now() / 1000;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }], timestamp: clock });
  for (let i = 1; i <= (dx || dy ? steps : 0); i += 1) {
    clock += stepMs / 1000;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps, id: 0 }], timestamp: clock });
  }
  clock += 0.03;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: clock });
}

test('la foto aperta: doppio tocco a 2,5×, un dito la sposta, il tira giù aspetta, due dita fino a 4×', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    const cdp = await ctx.newCDPSession(page);
    await page.evaluate(() => { try { window.UsIntro?.close?.(); } catch (_) {} window.go('moments', { nav: true }); });
    await page.waitForSelector('#momentsGrid .moment-card[data-moment-id]', { timeout: 8000 });
    await page.click('#momentsGrid .moment-card[data-moment-id]');
    await page.waitForFunction(() => document.getElementById('usAlbumOverlay')?.classList.contains('show')
      && history.state?.layer === 'moment-album', null, { timeout: 5000 });
    await wait(1400);
    const at = await page.evaluate(() => {
      const r = document.getElementById('usAlbumCarousel').getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    });
    const photo = () => page.evaluate(() => {
      const stage = document.getElementById('usAlbumCarousel');
      const img = document.getElementById('usAlbumCover');
      const m = /scale\(([\d.]+)\)/.exec(img.style.transform || '');
      const t = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(img.style.transform || '');
      return {
        zoomed: stage.hasAttribute('data-us-photo-zoomed'),
        gesture: stage.getAttribute('data-us-gesture'),
        scale: m ? Number(m[1]) : 1,
        x: t ? Number(t[1]) : 0,
        y: t ? Number(t[2]) : 0,
        inline: img.style.transform,
        open: document.getElementById('usAlbumOverlay').classList.contains('show'),
        overlayZoomed: document.getElementById('usAlbumOverlay').classList.contains('is-photo-zoomed')
      };
    });

    // Double tap: 2.5x right where it touched.
    await finger(cdp, at); await wait(90); await finger(cdp, at);
    await wait(400);
    let now = await photo();
    assert.deepEqual({ zoomed: now.zoomed, gesture: now.gesture, scale: now.scale, overlayZoomed: now.overlayZoomed }, { zoomed: true, gesture: 'off', scale: 2.5, overlayZoomed: true }, 'doppio tocco: 2,5×');

    // Zoomed, a finger down moves the photo: the album does not close.
    const before = now;
    await finger(cdp, { ...at, dy: 160, steps: 10 });
    await wait(500);
    now = await photo();
    assert.equal(now.open, true, 'ingrandita, il tira giù non chiude');
    assert.ok(now.y > before.y, 'la foto segue il dito');
    assert.equal(now.scale, 2.5);

    // Another double tap: whole again, the inline style goes away.
    await finger(cdp, at); await wait(90); await finger(cdp, at);
    await wait(500);
    now = await photo();
    assert.deepEqual({ zoomed: now.zoomed, gesture: now.gesture, inline: now.inline, overlayZoomed: now.overlayZoomed }, { zoomed: false, gesture: null, inline: '', overlayZoomed: false }, 'di nuovo intera');

    // Two fingers: free zoom, never past 4x; pinching under 1x springs back.
    await pinchGesture(cdp, { ...at, from: 60, to: 360, steps: 10 });
    now = await photo();
    assert.equal(now.zoomed, true);
    assert.equal(now.scale, 4, 'fino a 4×');
    await pinchGesture(cdp, { ...at, from: 360, to: 40, steps: 10 });
    await wait(300);
    now = await photo();
    assert.deepEqual({ zoomed: now.zoomed, inline: now.inline, open: now.open }, { zoomed: false, inline: '', open: true }, 'sotto 1× torna intera');

    // Whole again, the pull-down closes as before.
    await finger(cdp, { ...at, dy: 360, steps: 14 });
    await page.waitForFunction(() => !document.getElementById('usAlbumOverlay').classList.contains('show'), null, { timeout: 3000 });
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});
