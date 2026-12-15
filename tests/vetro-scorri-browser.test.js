// Il vetro in due punti (founder, 09/12/2026; tavola approvata): glass on the
// bar and the toast, and «scorri per confermare» on danger confirms that ask
// for it, in the real app with the fake Supabase.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const OPEN = `window.__scorri = window.UsUiFoundation.confirm({ title: 'Scollegare il calendario?', body: 'Prova', confirmLabel: 'Scollega', tone: 'danger', slide: true, slideLabel: 'Scorri per scollegare' }).then((v) => { window.__scorriDone = v; return v; })`;

async function open(page) {
  await page.evaluate(() => { window.__scorriDone = undefined; });
  await page.evaluate(`${OPEN}; 0`);
  await page.waitForSelector('.us-confirm.open .us-confirm-slide-thumb');
  await page.waitForTimeout(450);
  return page.locator('.us-confirm.open .us-confirm-slide-thumb').boundingBox();
}

test('the bar and the toast are glass; the slide confirms only when dragged to the end', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx } = await pageFor(h, { width: 390, height: 844 });
    await page.evaluate(() => { try { window.UsIntro?.close?.(); } catch (_) {} });

    const glass = await page.evaluate(() => {
      window.toast('Salvato ♡');
      const nav = getComputedStyle(document.querySelector('.us-nav'));
      const toast = getComputedStyle(document.getElementById('toast'));
      return { nav: nav.backdropFilter || nav.webkitBackdropFilter, navBg: nav.backgroundImage, toast: toast.backdropFilter || toast.webkitBackdropFilter };
    });
    assert.match(glass.nav, /blur\(26px\)/, 'the bar is glass');
    assert.match(glass.navBg, /gradient/, 'the bar lets the page through');
    assert.match(glass.toast, /blur\(26px\)/, 'the toast is glass');

    // Without slide:true a danger confirm keeps its red button.
    await page.evaluate(() => { window.UsUiFoundation.confirm({ title: 'X', tone: 'danger' }); });
    await page.waitForSelector('.us-confirm.open [data-us-confirm="ok"]');
    assert.equal(await page.locator('.us-confirm.open .us-confirm-slide').count(), 0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // A tap that does not drag does not confirm.
    let box = await open(page);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.__scorriDone), undefined, 'a tap does not confirm');
    assert.equal(await page.locator('.us-confirm-slide-label').textContent(), 'Scorri per scollegare');
    assert.equal(await page.locator('.us-confirm-slide-thumb').getAttribute('aria-label'), 'Scollega');

    // Let go halfway: the drop springs back, still open.
    const track = await page.locator('.us-confirm.open .us-confirm-slide').boundingBox();
    await page.mouse.move(box.x + 30, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 30 + track.width * 0.4, box.y + box.height / 2, { steps: 6 });
    const fade = await page.evaluate(() => Number(document.querySelector('.us-confirm-slide-label').style.opacity));
    assert.ok(fade < 1, 'the label fades as the drop moves');
    await page.mouse.up();
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => window.__scorriDone), undefined, 'halfway does not confirm');
    assert.match(await page.locator('.us-confirm-slide-thumb').evaluate((el) => el.style.transform), /translateX\(0px\)/);

    // Dragged to the end: confirmed.
    await page.mouse.move(box.x + 30, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 30 + track.width, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.waitForFunction(() => window.__scorriDone !== undefined, null, { timeout: 3000 });
    assert.equal(await page.evaluate(() => window.__scorriDone), true);
    await page.waitForTimeout(500);

    // A keyboard (or a screen reader) presses it like a button.
    box = await open(page);
    await page.locator('.us-confirm.open .us-confirm-slide-thumb').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__scorriDone !== undefined, null, { timeout: 3000 });
    assert.equal(await page.evaluate(() => window.__scorriDone), true);
    await ctx.close();
  } finally { await h.close(); }
});
