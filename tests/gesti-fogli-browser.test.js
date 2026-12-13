// Gesti fluidi (1.7.0): a bottom sheet follows the finger in the real app
// with the fake Supabase and real touches (CDP Input.dispatchTouchEvent).
// Short and slow: it springs back. Past 30% or flicked: it closes through
// Back (the history entry of the sheet is gone). Never from scrolled content,
// a text field or with two fingers. With reduced motion it still closes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function openStatus(page) {
  await page.evaluate(() => { try { window.UsIntro?.close?.(); } catch (_) {} window.UsMemberStatus.open('status'); });
  await page.waitForFunction(() => document.getElementById('usStatusSheet')?.classList.contains('open')
    && history.state?.kind === 'layer' && history.state.layer === 'status', null, { timeout: 5000 });
  await wait(700); // the rise has landed
  return page.evaluate(() => {
    const r = document.querySelector('#usStatusSheet [data-us-modal-panel]').getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), top: Math.round(r.top), height: Math.round(r.height) };
  });
}

// One finger (or two) from `from` down by `dy`, in `steps` moves of `stepMs`,
// then an optional still pause before lifting.
async function swipe(cdp, { x, y, dy, steps = 10, stepMs = 16, pause = 0, fingers = 1 }) {
  // Explicit timestamps: the finger's speed is the one asked, whatever the
  // latency of each CDP round trip.
  const points = (yy) => Array.from({ length: fingers }, (_, i) => ({ x: x + i * 60, y: yy, id: i }));
  let clock = Date.now() / 1000;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(y), timestamp: clock });
  for (let i = 1; i <= steps; i += 1) {
    clock += stepMs / 1000;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(y + (dy * i) / steps), timestamp: clock });
  }
  clock += (pause || 8) / 1000;
  if (pause) await wait(pause);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: clock });
}

const state = (page) => page.evaluate(() => {
  const root = document.getElementById('usStatusSheet');
  const panel = root.querySelector('[data-us-modal-panel]');
  return {
    open: root.classList.contains('open'),
    layer: history.state?.kind === 'layer' ? history.state.layer : null,
    inline: panel.style.getPropertyValue('transform'),
    dragging: root.hasAttribute('data-us-sheet-dragging')
  };
});

test('fogli trascinabili: torna su, si chiude oltre il 30% o col colpo, esclusioni', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    const cdp = await ctx.newCDPSession(page);

    // 1. A short slow drag (15% of the sheet, then still): it follows, then springs back.
    let sheet = await openStatus(page);
    const y0 = sheet.top + 24;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sheet.x, y: y0 }] });
    for (let i = 1; i <= 6; i += 1) {
      await wait(16);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sheet.x, y: y0 + (sheet.height * 0.15 * i) / 6 }] });
    }
    const mid = await state(page);
    assert.equal(mid.dragging, true, 'il foglio è preso dal dito');
    assert.match(mid.inline, /translate3d\(0px?, ?\d+/, 'il foglio segue il dito');
    await wait(180);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(700);
    let now = await state(page);
    assert.deepEqual({ open: now.open, layer: now.layer, inline: now.inline }, { open: true, layer: 'status', inline: '' }, 'torna su e lascia lo stile com\'era');

    // 2. Past 30%, slow: it closes as Back does.
    await swipe(cdp, { x: sheet.x, y: y0, dy: sheet.height * 0.45, steps: 14, pause: 180 });
    await page.waitForFunction(() => !document.getElementById('usStatusSheet').classList.contains('open'), null, { timeout: 3000 });
    await wait(400);
    now = await state(page);
    assert.equal(now.layer, null, 'la voce di storia del foglio non c\'è più');
    assert.equal(now.inline, '', 'chiuso, lo stile torna quello del CSS');

    // 3. A quick flick (70 px in 50 ms) closes too.
    sheet = await openStatus(page);
    await swipe(cdp, { x: sheet.x, y: sheet.top + 24, dy: 70, steps: 4, stepMs: 12 });
    await page.waitForFunction(() => !document.getElementById('usStatusSheet').classList.contains('open'), null, { timeout: 3000 });

    // 4. Scrolled content: the finger scrolls, the sheet stays.
    sheet = await openStatus(page);
    const box = await page.evaluate(() => {
      const panel = document.querySelector('#usStatusSheet [data-us-modal-panel]');
      const list = document.createElement('div');
      list.id = 'qaScroll';
      list.style.cssText = 'height:120px;overflow:auto';
      list.innerHTML = '<div style="height:900px">lungo</div>';
      panel.prepend(list);
      list.scrollTop = 200;
      const field = document.createElement('input');
      field.id = 'qaField';
      field.style.cssText = 'display:block;height:40px;width:100%';
      panel.prepend(field);
      const r = list.getBoundingClientRect();
      const f = field.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + 40), fx: Math.round(f.left + 20), fy: Math.round(f.top + 20) };
    });
    await swipe(cdp, { x: box.x, y: box.y, dy: 300, steps: 10, pause: 120 });
    await wait(500);
    now = await state(page);
    assert.equal(now.open, true, 'dal contenuto scrollato non si chiude');

    // 5. From a text field: never.
    await swipe(cdp, { x: box.fx, y: box.fy, dy: 320, steps: 10, pause: 120 });
    await wait(500);
    assert.equal((await state(page)).open, true, 'da un campo di testo non si chiude');

    // 6. Two fingers: never.
    await page.evaluate(() => { document.getElementById('qaScroll')?.remove(); document.getElementById('qaField')?.remove(); });
    sheet = await page.evaluate(() => {
      const r = document.querySelector('#usStatusSheet [data-us-modal-panel]').getBoundingClientRect();
      return { x: Math.round(r.left + 80), top: Math.round(r.top), height: Math.round(r.height) };
    });
    await swipe(cdp, { x: sheet.x, y: sheet.top + 24, dy: sheet.height * 0.6, steps: 12, pause: 120, fingers: 2 });
    await wait(600);
    now = await state(page);
    assert.equal(now.open, true, 'con due dita non si chiude');
    assert.equal(now.inline, '', 'e non resta spostato');

    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

test('con «Riduci movimento» il foglio si chiude lo stesso, senza molla', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844, reduced: true });
    const cdp = await ctx.newCDPSession(page);
    let sheet = await openStatus(page);
    await swipe(cdp, { x: sheet.x, y: sheet.top + 24, dy: sheet.height * 0.15, steps: 6, pause: 160 });
    let now = await state(page);
    assert.deepEqual({ open: now.open, inline: now.inline }, { open: true, inline: '' }, 'sotto la soglia torna subito al suo posto');
    await swipe(cdp, { x: sheet.x, y: sheet.top + 24, dy: sheet.height * 0.5, steps: 10, pause: 160 });
    await page.waitForFunction(() => !document.getElementById('usStatusSheet').classList.contains('open'), null, { timeout: 3000 });
    now = await state(page);
    assert.equal(now.layer, null);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

test('album di un Ricordo: segue il dito, torna su, e tirato giù torna alla sua foto', async (t) => {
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
    await wait(1400); // the photo has landed
    const album = () => page.evaluate(() => {
      const root = document.getElementById('usAlbumOverlay');
      const shell = root.querySelector('[data-us-modal-panel]');
      return { open: root.classList.contains('show'), layer: history.state?.layer || null, shell: shell.style.getPropertyValue('transform'), fade: root.style.getPropertyValue('opacity') };
    });
    const at = await page.evaluate(() => {
      const r = document.getElementById('usAlbumCarousel').getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    });

    await swipe(cdp, { x: at.x, y: at.y, dy: 90, steps: 8, pause: 180 });
    await wait(700);
    assert.deepEqual(await album(), { open: true, layer: 'moment-album', shell: '', fade: '' }, 'corto e lento: torna su');

    await swipe(cdp, { x: at.x, y: at.y, dy: 360, steps: 14, pause: 180 });
    await page.waitForFunction(() => !document.getElementById('usAlbumOverlay').classList.contains('show'), null, { timeout: 3000 });
    await wait(300);
    const closed = await album();
    assert.equal(closed.layer, null, 'Indietro ha tolto la voce dell\'album');
    assert.deepEqual({ shell: closed.shell, fade: closed.fade }, { shell: '', fade: '' }, 'lo stile torna quello del CSS');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});
