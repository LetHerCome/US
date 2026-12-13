'use strict';
// «Il tuo avatar» opened from «Il vostro angolo» (founder, 13/12/2026: «non posso cliccare niente,
// non si aggiorna niente»). The angolo is a modal: everything outside the top modal turns inert,
// and the editor lives on <body>, outside it. The editor is a modal of its own, opened last: on top.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start, pageFor } = require('./helpers/countdown-browser');

test('the editor is a modal of its own (the top one when opened from another)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'avatar-editor.js'), 'utf8');
  assert.match(src, /el\.setAttribute\('data-us-modal', ''\);/);
});

test('in the app: opened from Il vostro angolo, every choice answers the finger', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.waitForFunction(() => window.usProfile && window.UsAvatarEditor && window.UsAngolo, null, { timeout: 20000 });
    await page.evaluate(() => { window.UsIntro?.stop?.(); window.UsAngolo.open(); window.UsAngolo.tab?.('look'); });
    await page.waitForFunction(() => document.querySelector('#usAngolo [data-us-avatar-editor]'), null, { timeout: 5000 });
    await page.waitForTimeout(500);
    const edit = await page.locator('#usAngolo [data-us-avatar-editor]').boundingBox();
    await page.touchscreen.tap(edit.x + edit.width / 2, edit.y + edit.height / 2);
    await page.waitForSelector('.us-ave [data-ave-big] svg');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => Boolean(document.querySelector('.us-ave').closest('[inert]'))), false, 'the editor is not inert');
    const tap = async (sel) => {
      const b = await page.locator(`.us-ave ${sel}`).first().boundingBox();
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(300);
    };
    const big = () => page.evaluate(() => document.querySelector('.us-ave [data-ave-big]').innerHTML);
    const first = await big();
    await tap('[data-ave-set="face"][data-ave-val="lui_deciso"]');
    assert.notEqual(await big(), first, 'a face changes the big avatar');
    await tap('[data-ave-tab="capelli"]');
    assert.equal(await page.evaluate(() => document.querySelector('.us-ave [data-ave-tab="capelli"]').getAttribute('aria-selected')), 'true', 'the tab opens');
    // closed, the angolo answers again
    await tap('[data-ave-back]');
    await page.waitForFunction(() => !window.UsAvatarEditor.isOpen(), null, { timeout: 5000 });
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => Boolean(document.getElementById('usAngolo').closest('[inert]') || document.getElementById('usAngolo').inert)), false, 'the angolo is alive again');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});
