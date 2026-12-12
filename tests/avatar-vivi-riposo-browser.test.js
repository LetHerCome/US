// Avatar vivi, a riposo l'app è libera (founder, 13/12/2026: «dobbiamo capire perché
// l'app si è rallentata e fixarlo»). Measured: the two heads inside the CLOSED
// lunetta kept blinking (the library looks only at their rectangle in the window,
// not at the isola that cuts them off) and every frame copies the WebGL canvas;
// and the heads were built while the app started. In the real app with the fake
// Supabase: nothing is live or built at the start, the heads come alive when the
// lunetta opens, and with the lunetta closed not one frame is drawn.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const heads = (page) => page.evaluate(() => [...document.querySelectorAll('bot-avatar.us-live')].map((el) => ({ blink: el.getAttribute('blink'), idle: el.getAttribute('idle') })));

test('avatar vivi: fermi all\'avvio e a lunetta chiusa, vivi a lunetta aperta', { timeout: 120000 }, async (t) => {
  const h = await start();
  if (!h) return t.skip('Chromium non disponibile');
  try {
    const { page, errors } = await pageFor(h, {});
    // every frame a live head draws is a copy of the WebGL canvas into its own
    await page.evaluate(() => {
      window.__draws = 0;
      const P = CanvasRenderingContext2D.prototype, draw = P.drawImage;
      P.drawImage = function (...a) { if (this.canvas?.getRootNode?.()?.host?.localName === 'bot-avatar') window.__draws++; return draw.apply(this, a); };
    });
    assert.ok(await page.evaluate(() => Boolean(window.UsAvatarVivo)), 'avatar-vivo.js è caricato');
    assert.equal(await page.evaluate(() => document.querySelectorAll('bot-avatar').length), 0, 'all\'avvio nessuna testa viva: restano i disegni');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#usIsola svg.us-avatar[data-av]').length), 2, 'nella lunetta i due disegni che possono prendere vita');
    assert.equal(await page.evaluate(() => document.querySelectorAll('svg.us-avatar[data-av]').length), 2, 'fuori dalla lunetta solo facce ferme');

    // the two heads are built (in the app: once per look, when the app is quiet)
    await page.evaluate(async () => {
      for (const r of ['francesco', 'beatrice']) await window.UsAvatarVivo.entryFor(window.UsPersonaggi.liveConfig(r));
      window.UsAngolo.isola(false);
    });
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => document.querySelectorAll('bot-avatar').length), 0, 'a lunetta chiusa i disegni non diventano teste');

    // the lunetta opens: the two come alive, awake (they blink), looking straight ahead
    await page.evaluate(() => window.UsAngolo.isola(true, { ms: 60000 }));
    await page.waitForFunction(() => document.querySelectorAll('#usIsola bot-avatar.us-live').length === 2, null, { timeout: 30000 });
    await page.waitForTimeout(600);
    for (const x of await heads(page)) {
      assert.equal(x.blink, null, 'a lunetta aperta sbatte gli occhi');
      assert.equal(x.idle, '0 0', 'a riposo guarda dritto');
    }
    assert.ok(await page.evaluate(() => window.__draws) > 0, 'a lunetta aperta la testa è disegnata');

    // closed again: asleep, and not one frame in eight seconds (a blink came every 2–6 s)
    await page.evaluate(() => window.UsAngolo.isola(false));
    await page.waitForTimeout(3000); // a reaction that was playing ends, the heads slide away
    for (const x of await heads(page)) assert.equal(x.blink, 'off', 'a lunetta chiusa non sbatte gli occhi');
    await page.evaluate(() => { window.__draws = 0; });
    await page.waitForTimeout(8000);
    assert.equal(await page.evaluate(() => window.__draws), 0, 'a lunetta chiusa nessun fotogramma');
    assert.deepEqual(errors, []);
  } finally { await h.close(); }
});
