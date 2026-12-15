// Le X centrate (founder, 08/12/2026: «alcune X sono centrate male»). A button
// with only an icon must cancel the global `button{padding:13px 16px}`, or a
// 44 px circle leaves the icon a 12 px box and pushes it off to the right.
// Found by measuring every icon-only control: the Look gallery, the item X of
// the Post-it, the close of Il vostro mese (a «×» letter, now the Phosphor X).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start, pageFor } = require('./helpers/countdown-browser');

const ROOT = path.join(__dirname, '..');

test('Il vostro mese closes with the Phosphor X, not a «×» letter', () => {
  const mese = fs.readFileSync(path.join(ROOT, 'mese.js'), 'utf8');
  assert.doesNotMatch(mese, />×<\/button>/);
  assert.equal(mese.split('class="um-close" data-um="close" aria-label="Chiudi"><span class="us-icon" data-us-icon="x" aria-hidden="true"></span></button>').length - 1, 4);
});

test('icon-only X buttons sit in the middle of their circle', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    const offset = (sel) => page.evaluate((sel) => {
      const b = document.querySelector(sel);
      const i = b.querySelector('.us-icon');
      const br = b.getBoundingClientRect(), ir = i.getBoundingClientRect();
      return { w: br.width, dx: (ir.left + ir.width / 2) - (br.left + br.width / 2), dy: (ir.top + ir.height / 2) - (br.top + br.height / 2) };
    }, sel);
    const centred = (o, name) => {
      assert.ok(o.w > 0, `${name}: shown`);
      assert.ok(Math.abs(o.dx) <= 0.5 && Math.abs(o.dy) <= 0.5, `${name}: off by ${o.dx}, ${o.dy}`);
    };

    // Oggi › Look: the real gallery.
    await page.evaluate(() => window.USOggiLook.openGallery());
    await page.waitForFunction(() => document.querySelector('[data-look-close]')?.getBoundingClientRect().width > 0);
    centred(await offset('[data-look-close]'), 'Look');

    // Post-it: the X that takes an item away, as couple-notes.js writes it.
    // Il vostro mese: its close as mese.js writes it, with mese.css.
    await page.evaluate(() => new Promise((resolve) => {
      document.body.insertAdjacentHTML('beforeend', '<div id="qaNotes" style="position:fixed;left:40px;top:120px;z-index:99999"><button type="button" class="us-notes-item-x" aria-label="Togli la voce"><span class="us-icon" data-us-icon="x" aria-hidden="true"></span></button></div><div id="usMese" class="open" style="z-index:99998"><div class="um-layer"><button type="button" class="um-close" data-um="close" aria-label="Chiudi"><span class="us-icon" data-us-icon="x" aria-hidden="true"></span></button></div></div>');
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/mese.css'; l.onload = resolve; document.head.appendChild(l);
    }));
    centred(await offset('#qaNotes .us-notes-item-x'), 'Post-it');
    centred(await offset('#usMese.open .um-close'), 'Il vostro mese');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
