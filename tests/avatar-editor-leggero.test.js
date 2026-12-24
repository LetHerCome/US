// «Il tuo avatar» stays light (founder, 13/12/2026: «la creazione freezza e non funziona»).
// Every choice made the editor build a whole live head for the look just tried (about 2 s of
// drawing on a computer, many more on a phone, and one for every tap). While you compose, the
// big avatar is the drawing: it follows the finger, blinks and nods.
// The live head comes back when you stop (founder, 13/12/2026 sera: «l'unica parte dove l'avatar
// dovrebbe essere vivo»): the look you open with at once if it is built, a new look after
// SETTLE_MS without a tap, built once.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start, pageFor } = require('./helpers/countdown-browser');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the editor asks for a live head only when you stop', () => {
  const src = read('avatar-editor.js');
  assert.match(src, /const SETTLE_MS = 2000;/);
  // a choice: the drawing now (render), the live head later (settle)
  assert.match(src, /update\(\);\n      settle\(\);/);
  // the live drawing is put in only for the look that is ready
  assert.match(src, /if \(vivo\(\) && state\.step === 'edit' && liveKey && liveKey === lookKey\(\)\)/);
  // a build that is no longer wanted (the look changed, the editor closed) does not start
  assert.match(src, /entryFor\(cfg, \(\) => Boolean\(root\) && lookKey\(\) === key\)/);
  assert.match(read('avatar-vivo.js'), /entryFor, hasPack, scan/);
  assert.match(src, /UsAvatarVivo\?\.emote\?\.\(P\(\)\.myRole\?\.\(\), 'festa'\)/, 'after the save the avatar on the page still celebrates');
});

test('in the app: choices build nothing while you tap; the drawing follows the finger and nods; you stop, it comes alive', async (t) => {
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
    await page.waitForTimeout(800);
    const state = await page.evaluate(() => ({
      live: document.querySelectorAll('.us-ave bot-avatar').length,
      marked: document.querySelectorAll('.us-ave svg[data-av]').length,
      encoded: window.__encoded,
    }));
    assert.deepEqual(state, { live: 0, marked: 0, encoded: 0 }, 'while you choose: no live head, none asked for, nothing built');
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
    // you stop: the look you made is built once and comes alive in the editor
    await page.waitForFunction(() => window.__encoded > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => document.querySelector('.us-ave [data-ave-big] svg[data-av], .us-ave [data-ave-big] bot-avatar'), null, { timeout: 30000 });
    // another choice: the drawing again at once
    await page.click('.us-ave [data-ave-set="hairColor"]:nth-child(3)');
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => document.querySelectorAll('.us-ave [data-ave-big] bot-avatar, .us-ave [data-ave-big] svg[data-av]').length), 0, 'a new choice is the drawing until you stop');
    await page.click('.us-ave [data-ave-back]');
    await page.waitForFunction(() => !window.UsAvatarEditor.isOpen(), null, { timeout: 5000 });
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

// Patch 1.7.2 (founder, 17/12/2026: «la creazione dell'avatar è lenta, soprattutto nei cambi»).
// Every tap rebuilt the whole editor: stage, tabs and every tile, each a full avatar drawing
// (about 0.2–0.5 s a tap with the phone's CPU). A choice that leaves the tiles' drawings as
// they were now only moves the selection; one that changes them (a colour) redraws the tiles.
test('in the app: a choice redraws only what it changes', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.evaluate(() => window.UsAvatarEditor.open({ mode: 'edit' }));
    await page.click('.us-ave [data-ave-tab="capelli"]');
    await page.waitForSelector('.us-ave [data-ave-set="hair"]');
    await page.evaluate(() => {
      const ave = document.getElementById('usAvatarEditor');
      window.__nodes = { stage: ave.querySelector('.us-ave-stage'), tiles: [...ave.querySelectorAll('[data-ave-set="hair"]')] };
    });
    await page.click('.us-ave [data-ave-set="hair"]:nth-child(4)');
    const afterHair = await page.evaluate(() => {
      const ave = document.getElementById('usAvatarEditor');
      const tiles = [...ave.querySelectorAll('[data-ave-set="hair"]')];
      return {
        sameStage: ave.querySelector('.us-ave-stage') === window.__nodes.stage,
        sameTiles: tiles.length === window.__nodes.tiles.length && tiles.every((el, i) => el === window.__nodes.tiles[i]),
        pressed: tiles.map((el) => el.getAttribute('aria-pressed')).indexOf('true'),
        pressedCount: tiles.filter((el) => el.getAttribute('aria-pressed') === 'true').length
      };
    });
    assert.deepEqual(afterHair, { sameStage: true, sameTiles: true, pressed: 3, pressedCount: 1 }, 'another haircut: only the selection moves');
    const before = await page.evaluate(() => document.querySelector('.us-ave [data-ave-set="hair"] img').src);
    await page.click('.us-ave [data-ave-set="hairColor"]:nth-child(3)');
    const afterColour = await page.evaluate(() => ({
      art: document.querySelector('.us-ave [data-ave-set="hair"] img').src,
      sameStage: document.querySelector('.us-ave .us-ave-stage') === window.__nodes.stage,
      colourPressed: [...document.querySelectorAll('.us-ave [data-ave-set="hairColor"]')].map((el) => el.getAttribute('aria-pressed')).indexOf('true')
    }));
    assert.notEqual(afterColour.art, before, 'a new colour redraws the tiles');
    assert.equal(afterColour.sameStage, true, 'the stage stays');
    assert.equal(afterColour.colourPressed, 2);
    // a tab still shows its own tiles, with the selection
    await page.click('.us-ave [data-ave-tab="faccia"]');
    assert.equal(await page.evaluate(() => document.querySelector('.us-ave [data-ave-tab="faccia"]').getAttribute('aria-selected')), 'true');
    assert.ok(await page.evaluate(() => document.querySelectorAll('.us-ave [data-ave-set="face"][aria-pressed="true"]').length === 1));
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

// Patch 1.7.2 (tavola approvata il 18/12/2026): the tiles are still pictures of the same drawing.
// Inline, Oggetti alone put about 1,800 drawing nodes in the page, laid out and painted again at
// every change (the jolt of about a second when opening it on a phone). A picture is painted
// once and kept; the other tabs' pictures are made while the finger rests. Only the big avatar
// at the top is a drawing that moves.
test('in the app: the tiles are still pictures, drawn where the drawing was; only the big one moves', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.evaluate(() => window.UsAvatarEditor.open({ mode: 'edit' }));
    await page.waitForSelector('.us-ave [data-ave-big] svg.us-avatar');
    for (const tab of ['faccia', 'capelli', 'oggetti']) {
      await page.click(`.us-ave [data-ave-tab="${tab}"]`);
      const panel = await page.evaluate(() => {
        const p = document.querySelector('.us-ave [data-ave-panel]');
        const tiles = [...p.querySelectorAll('.us-ave-tile')];
        return {
          tiles: tiles.length,
          pictures: tiles.filter((el) => el.querySelector(':scope > .us-ave-art > img[src^="data:image/svg+xml"]')).length,
          drawings: p.querySelectorAll('svg').length,
          nodes: p.querySelectorAll('*').length
        };
      });
      assert.ok(panel.tiles > 0, tab);
      assert.equal(panel.pictures, panel.tiles, `${tab}: every tile is a picture`);
      assert.equal(panel.drawings, 0, `${tab}: no drawing in the tiles`);
      assert.ok(panel.nodes < 200, `${tab}: ${panel.nodes} nodes`);
    }
    assert.equal(await page.locator('.us-ave [data-ave-big] svg.us-avatar').count(), 1, 'the big one is still the drawing');
    // long hair and hats go past the box, as the drawing did; the name stays on top
    await page.click('.us-ave [data-ave-tab="capelli"]');
    const long = await page.evaluate(() => {
      const tile = [...document.querySelectorAll('.us-ave [data-ave-set="hair"]')].find((el) => el.dataset.aveVal === 'lisci');
      const box = tile.querySelector('.us-ave-art'), img = box.querySelector('img'), name = tile.querySelector(':scope > span:not(.us-ave-art)');
      const b = box.getBoundingClientRect(), i = img.getBoundingClientRect();
      const svg = decodeURIComponent(img.src.split(',')[1]);
      return {
        overflow: getComputedStyle(box).overflow,
        around: i.top < b.top && i.left < b.left && i.right > b.right && i.bottom > b.bottom,
        nameOnTop: getComputedStyle(name).position === 'relative',
        ids: /id="uavs/.test(svg),
        glint: /\.us-acc-glint,\.us-acc-gem,\.us-acc-note\{opacity:0\}/.test(svg)
      };
    });
    assert.deepEqual(long, { overflow: 'visible', around: true, nameOnTop: true, ids: true, glint: true });
    // the same look is the same picture: back to a tab, nothing new to paint
    const first = await page.evaluate(() => [...document.querySelectorAll('.us-ave [data-ave-panel] img')].map((el) => el.src));
    await page.click('.us-ave [data-ave-tab="faccia"]');
    await page.click('.us-ave [data-ave-tab="capelli"]');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.us-ave [data-ave-panel] img')].map((el) => el.src)), first);
    await page.click('.us-ave [data-ave-back]');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
