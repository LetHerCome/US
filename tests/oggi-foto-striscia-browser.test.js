// 1.7.1 (founder, 15/12/2026: «Striscia con fondo sfocato»): a photo with black bands of its
// own (a saved story) left a small strip in the middle of Oggi, the faces under the names.
// Now the real photo shows whole under the names and the same photo blurred behind it.
// A photo without bands stays as it always was.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const STORY = '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><rect width="1080" height="1920" fill="#000"/><rect y="700" width="1080" height="520" fill="#6fa8dc"/><rect y="700" width="1080" height="150" fill="#d9534f"/></svg>';
const PLAIN = '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="#3a6ea5"/><rect y="200" width="900" height="200" fill="#111"/></svg>';

const show = (page, svg, path) => page.evaluate(({ svg, path }) => {
  const url = 'data:image/svg+xml;base64,' + btoa(svg);
  sb.storage.from = () => ({ createSignedUrl: async () => ({ data: { signedUrl: url }, error: null }), createSignedUrls: async (p) => ({ data: p.map((x) => ({ path: x, signedUrl: url, error: null })), error: null }) });
  window.__QA.tables.moments[0].storage_path = path;
  try { US_SIGNED_URL_CACHE.clear(); } catch (_) {}
  localStorage.removeItem('us:boot:home-photo:v1');
  return hydrateHomePhoto(true);
}, { svg, path });

test('oggi: a photo with black bands shows whole under the names, blurred behind; a plain one does not change', async (t) => {
  const h = await start(); if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 412, height: 915, active: 'together' });
    await show(page, STORY, 'c1/f1/story.webp');
    await page.waitForFunction(() => document.querySelector('#homeHero .home-photo-layer.active.has-strip'));
    const r = await page.evaluate(() => {
      const layer = document.querySelector('#homeHero .home-photo-layer.active');
      const box = (el) => el.getBoundingClientRect();
      const strip = layer.querySelector('.home-photo-strip'), fill = layer.querySelector('.home-photo-fill');
      return {
        saved: JSON.parse(localStorage.getItem('us:home-photo-bands:v1'))['c1/f1/story.webp'],
        strip: { top: box(strip).top, bottom: box(strip).bottom, width: box(strip).width, height: box(strip).height },
        names: box(document.getElementById('usCountdownDisplay')).bottom,
        dock: box([...document.getElementById('usOggiDock').children].find((el) => !el.hidden && el.offsetHeight)).top,
        fill: getComputedStyle(fill).filter, fillShown: getComputedStyle(fill).display
      };
    });
    assert.deepEqual(r.saved, { x: 0, y: 0.3646, w: 1, h: 0.2708, r: 0.5625 });
    // The layer settles from scale(1.006) to 1: about 1% of play.
    assert.ok(Math.abs(r.strip.width - 412) < 6, 'the whole width');
    assert.ok(Math.abs(r.strip.height / r.strip.width - 520 / 1080) < 0.01, 'the real photo, its own shape');
    assert.ok(r.strip.top >= r.names + 8, 'under the names');
    assert.ok(r.strip.bottom <= r.dock, 'above the caption and the Domanda');
    assert.equal(r.fillShown, 'block');
    assert.match(r.fill, /blur\(22px\)/);

    // A photo without bands (a dark stripe inside is not a band): as before, no strip.
    await show(page, PLAIN, 'c1/f1/plain.webp');
    await page.waitForFunction(() => 'c1/f1/plain.webp' in JSON.parse(localStorage.getItem('us:home-photo-bands:v1') || '{}'));
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.querySelector('#homeHero .home-photo-layer.active').classList.contains('has-strip')), false);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('us:home-photo-bands:v1'))['c1/f1/plain.webp']), null);

    // Back to the story: known on this phone, the strip is there at once, without measuring again.
    await show(page, STORY, 'c1/f1/story.webp');
    await page.waitForFunction(() => document.querySelector('#homeHero .home-photo-layer.active.has-strip'));
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('the band finder: rows and columns almost black and flat, never a night photo', async (t) => {
  const h = await start(); if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx } = await pageFor(h);
    const r = await page.evaluate(() => {
      const img = (w, h, at) => { const px = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = at(x, y); px.set([v, v, v, 255], (y * w + x) * 4); } return px; };
      return {
        story: usFindPhotoBands(img(10, 20, (x, y) => (y >= 6 && y < 12 ? 180 : 4)), 10, 20),
        sides: usFindPhotoBands(img(20, 10, (x) => (x >= 5 && x < 15 ? 160 : 0)), 20, 10),
        night: usFindPhotoBands(img(10, 20, (x, y) => (y === 10 && x === 5 ? 200 : 6)), 10, 20),
        plain: usFindPhotoBands(img(10, 20, () => 120), 10, 20),
        thin: usFindPhotoBands(img(10, 20, (x, y) => (y === 0 ? 0 : 140)), 10, 20)
      };
    });
    assert.deepEqual(r.story, { x: 0, y: 0.3, w: 1, h: 0.3 });
    assert.deepEqual(r.sides, { x: 0.25, y: 0, w: 0.5, h: 1 });
    assert.equal(r.night, null, 'a dark photo with one light point is not a strip');
    assert.equal(r.plain, null);
    assert.equal(r.thin, null, 'a thin dark edge is not worth it');
    await ctx.close();
  } finally { await h.close(); }
});
