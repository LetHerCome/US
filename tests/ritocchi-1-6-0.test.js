// Three visual defects of 1.6.0, seen making the Play shots (28/11/2026, 360x640 @3x):
// the shadow of the countdown title and of the caption cut into a dark rectangle; the
// board's buttons under the bar on short screens (the board is now I vostri preferiti); the «×» of Play Us off centre and
// «Avanti» cut at the bottom.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start, pageFor } = require('./helpers/countdown-browser');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('Oggi: the one-line title and caption keep their «…» and give their shadow room', () => {
  const css = read('dc-oggi.css');
  assert.match(css, /#home #usOggiCaption em\{padding:12px 16px;margin:-12px -16px\}/);
  assert.match(css, /#home #homeHero \.us-cd\[data-countdown-style="editorial"\] \.us-cd-title\{max-width:calc\(100% \+ 32px\);padding:12px 16px;margin:-12px -16px\}/);
});

// I vostri preferiti (07/12/2026): the corkboard with its own height is gone;
// the favourites are a grid that scrolls with the page.
test('Preferiti: no fixed height any more, the grid scrolls with the page', () => {
  const js = read('bacheca.js');
  assert.doesNotMatch(js, /el\.style\.height = /);
  assert.match(read('dc-ricordi.css'), /#moments \.up-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test('Play Us: the X in the middle of its circle, «Avanti» always in sight', () => {
  const css = read('play-us.css');
  assert.match(css, /\.us-play-close\{display:flex;align-items:center;justify-content:center;padding:0;font-size:0;line-height:0\}/);
  assert.match(css, /\.us-play-close::before\{content:"";width:18px;height:18px;background:currentColor;-webkit-mask:url\("\/assets\/icons\/phosphor\/x-regular\.svg"\)/);
  assert.match(css, /\.us-play-body>\.us-play-btn\[data-play="ready"\]\{position:sticky;bottom:0;/);
});

test('in the app at 360x640: the last tile of the favourites comes above the bar', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 360, height: 640 });
    await page.waitForFunction(() => window.UsBacheca && window.UsRicordiPlace);
    await page.evaluate(() => {
      window.UsAngolo?.isola?.(false);
      const mk = (i) => ({ id: `p${i}`, source: 'moment', source_id: `s${i}`, reason: 'scelta', vars: {}, item_date: `2024-0${i}-10`, by_us: false, mine: true, fixed: true, x: null, y: null, created_at: '2026-11-20T10:00:00Z', content: { path: 'x', caption: `Ricordo ${i}` } });
      window.__QA.rpc.get_bacheca_v1 = async () => ({ data: { limit: 12, plus: false, pins: [mk(1), mk(2), mk(3), mk(4), mk(5)] }, error: null });
      window.usGetSignedUrl = async () => '/icon-512.png';
      window.go('moments', { nav: true });
    });
    await page.click('#moments [data-ricordi-view="board"]');
    await page.waitForSelector('#ricordiBacheca [data-up-choose]');
    await page.locator('#ricordiBacheca [data-up-choose]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => ({
      add: document.querySelector('#ricordiBacheca [data-up-choose]').getBoundingClientRect().bottom,
      bar: document.querySelector('.us-nav').getBoundingClientRect().top,
    }));
    assert.ok(m.add <= m.bar, JSON.stringify(m));
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});
