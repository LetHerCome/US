// Three visual defects of 1.6.0, seen making the Play shots (28/11/2026, 360x640 @3x):
// the shadow of the countdown title and of the caption cut into a dark rectangle; the
// board's buttons under the bar on short screens; the «×» of Play Us off centre and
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
  assert.match(css, /#home #homeHero \.us-countdown-title\{max-width:calc\(100% \+ 32px\);padding:12px 16px;margin:-12px -16px\}/);
});

test('Bacheca: it ends above the bar and the heart, wherever the page starts it', () => {
  const js = read('bacheca.js');
  assert.match(js, /el\.style\.height = `\$\{Math\.max\(260, Math\.round\(bar - top - 34\)\)\}px`;/);
  assert.match(js, /function draw\(\{ keep = false \} = \{\}\) \{\n      const el = box\(\);\n      if \(!el\) return;\n      fitHeight\(\);/);
  assert.match(read('dc-ricordi.css'), /#moments \.ricordi-bacheca\{[^}]*min-height:260px\}/);
});

test('Play Us: the X in the middle of its circle, «Avanti» always in sight', () => {
  const css = read('play-us.css');
  assert.match(css, /\.us-play-close\{display:flex;align-items:center;justify-content:center;padding:0;font-size:0;line-height:0\}/);
  assert.match(css, /\.us-play-close::before\{content:"";width:18px;height:18px;background:currentColor;-webkit-mask:url\("\/assets\/icons\/phosphor\/x-regular\.svg"\)/);
  assert.match(css, /\.us-play-body>\.us-play-btn\[data-play="ready"\]\{position:sticky;bottom:0;/);
});

test('in the app at 360x640: the board\'s buttons stay above the bar', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 360, height: 640 });
    await page.waitForFunction(() => window.UsBacheca && window.UsRicordiPlace);
    await page.evaluate(() => {
      window.UsAngolo?.isola?.(false);
      const mk = (i) => ({ id: `p${i}`, source: 'moment', source_id: `s${i}`, reason: 'storia', vars: {}, item_date: `2024-0${i}-10`, by_us: true, mine: false, fixed: false, x: null, y: null, created_at: '2026-11-20T10:00:00Z', content: { path: 'x', caption: `Ricordo ${i}` } });
      window.__QA.rpc.get_bacheca_v1 = async () => ({ data: { limit: 12, plus: false, pins: [mk(1), mk(2), mk(3)] }, error: null });
      window.usGetSignedUrl = async () => '/icon-512.png';
      window.go('moments', { nav: true });
    });
    await page.click('#moments [data-ricordi-view="board"]');
    await page.waitForSelector('#ricordiBacheca [data-ub-now]');
    const m = await page.evaluate(() => ({
      now: document.querySelector('#ricordiBacheca [data-ub-now]').getBoundingClientRect().bottom,
      mini: document.querySelector('#ricordiBacheca .ub-mini').getBoundingClientRect().bottom,
      bar: document.querySelector('.us-nav').getBoundingClientRect().top,
    }));
    assert.ok(m.now < m.bar && m.mini < m.bar, JSON.stringify(m));
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});
