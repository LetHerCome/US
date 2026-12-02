// Giro dei problemi 02/12/2026, punto 8: on Oggi the bubble of US vi ricorda
// hung under the island right over the countdown, which disappeared (360 px) or
// was cut in half (390 px). While the bubble is open the countdown goes down
// below it if it fits above the bottom column, or steps aside on small phones,
// and comes back when the bubble closes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

async function openBubble(page) {
  await page.waitForFunction(() => window.usProfile?.couple_id && window.UsAngolo && window.UsRicorda && document.getElementById('usIsola') && !document.getElementById('usCountdownDisplay').hidden, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.UsAngolo.isola(false);
    const me = window.usProfile.id;
    localStorage.removeItem(`us:ricorda:v1:${me}`); localStorage.removeItem(`us:ricorda:intro:v1:${me}`);
    window.__usRicordaNow = { day: '2026-11-25', hour: 10 }; window.UsRicorda.say();
  });
  await page.waitForFunction(() => document.getElementById('usFumetto').hasAttribute('data-open'), null, { timeout: 20000 });
  await page.waitForTimeout(900);
  return page.evaluate(() => {
    const rect = (el) => el.getBoundingClientRect();
    const cd = document.getElementById('usCountdownDisplay');
    const dock = [...document.getElementById('usOggiDock').children].map(rect).filter((r) => r.height > 0).map((r) => r.top);
    return { bubble: rect(document.querySelector('#usFumetto .us-fumetto-body')).bottom, top: rect(cd).top, bottom: rect(cd).bottom, dock: Math.min(...dock), state: cd.dataset.usFumetto || '', opacity: Number(getComputedStyle(cd).opacity) };
  });
}

test('the US vi ricorda bubble no longer covers the countdown: it goes down at 360 and 390, steps aside at 320', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    for (const [width, height] of [[360, 640], [390, 844]]) {
      const { page, ctx, errors } = await pageFor(h, { width, height });
      const at = await openBubble(page);
      assert.equal(at.state, 'giu', `${width}: the countdown goes down`);
      assert.ok(at.top >= at.bubble, `${width}: the countdown starts below the bubble (${at.top} < ${at.bubble})`);
      assert.ok(at.bottom <= at.dock, `${width}: and ends above the bottom column (${at.bottom} > ${at.dock})`);
      assert.equal(at.opacity, 1, `${width}: and stays visible`);
      await page.evaluate(() => window.UsAngolo.isola(false));
      assert.equal(await page.evaluate(() => document.getElementById('usCountdownDisplay').dataset.usFumetto || ''), '', `${width}: back in its place when the bubble closes`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    const { page, ctx, errors } = await pageFor(h, { width: 320, height: 568 });
    const small = await openBubble(page);
    assert.equal(small.state, 'via', '320: no room below, the countdown steps aside');
    assert.equal(small.opacity, 0);
    await page.evaluate(() => window.UsAngolo.isola(false));
    await page.waitForFunction(() => Number(getComputedStyle(document.getElementById('usCountdownDisplay')).opacity) === 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});
