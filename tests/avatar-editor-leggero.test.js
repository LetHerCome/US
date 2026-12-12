// «Il tuo avatar» stays light (founder, 13/12/2026: «la creazione freezza e non funziona»).
// Every choice made the editor build a whole live head for the look just tried (about 2 s of
// drawing on a computer, many more on a phone, and one for every tap). While you compose, the
// big avatar is the drawing: it follows the finger, blinks and nods; the live head is built
// once, in the background, for the look you save.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start, pageFor } = require('./helpers/countdown-browser');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the editor never asks for a live head', () => {
  const src = read('avatar-editor.js');
  assert.doesNotMatch(src, /live: true/, 'no drawing of the editor is marked to become a live head');
  assert.doesNotMatch(src, /bot-avatar/, 'nothing in the editor looks for one');
  assert.match(src, /UsAvatarVivo\?\.emote\?\.\(P\(\)\.myRole\?\.\(\), 'festa'\)/, 'after the save the avatar on the page still celebrates');
});

test('in the app: choices build no live head; the drawing follows the finger and nods', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    // past the quiet start of avatar-vivo.js (no head is built in the first seconds anyway)
    await page.waitForTimeout(6500);
    await page.mouse.click(5, 5); // a real touch: the quiet seconds are counted from it
    await page.evaluate(() => {
      window.__encoded = 0;
      const enc = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function (...a) { window.__encoded++; return enc.apply(this, a); };
      window.UsAvatarEditor.open({ mode: 'edit' });
    });
    await page.waitForSelector('.us-ave [data-ave-big] svg.us-avatar');
    const big = () => page.evaluate(() => document.querySelector('.us-ave [data-ave-big]').innerHTML);
    const first = await big();
    for (const sel of ['[data-ave-set="face"][data-ave-val="lui_deciso"]', '[data-ave-tab="capelli"]', '[data-ave-set="hairColor"]:nth-child(2)']) {
      await page.click(`.us-ave ${sel}`);
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(1800);
    const state = await page.evaluate(() => ({
      live: document.querySelectorAll('.us-ave bot-avatar').length,
      marked: document.querySelectorAll('.us-ave svg[data-av]').length,
      encoded: window.__encoded,
    }));
    assert.deepEqual(state, { live: 0, marked: 0, encoded: 0 }, 'no live head, none asked for, nothing built');
    const chosen = await big();
    assert.notEqual(chosen, first, 'the big avatar shows what was chosen');
    // it looks at the finger
    const box = await page.locator('.us-ave .us-ave-stage').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.waitForTimeout(200);
    const left = await big();
    assert.notEqual(left, chosen, 'it looks towards the finger');
    await page.mouse.move(box.x + box.width - 20, box.y + box.height - 10);
    await page.waitForTimeout(200);
    assert.notEqual(await big(), left, 'and follows it');
    // it nods when touched
    await page.click('.us-ave [data-ave-poke]');
    await page.waitForFunction(() => /rotate\((?!0\.0deg)/.test(document.querySelector('.us-ave [data-ave-big]').style.transform) || /translate\((?!0\.0px, 0\.0px)/.test(document.querySelector('.us-ave [data-ave-big]').style.transform), null, { timeout: 3000 });
    // The couple's own live heads are built in the background when nobody touches the app for a
    // few seconds: never while the editor is open (a build holds the page for seconds on a phone).
    await page.waitForFunction(() => performance.now() > 19000, null, { timeout: 25000 });
    assert.equal(await page.evaluate(() => window.__encoded), 0, 'nothing is built behind the open editor, however long you think');
    await page.click('.us-ave [data-ave-back]');
    await page.waitForFunction(() => window.__encoded > 0, null, { timeout: 30000 });
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
