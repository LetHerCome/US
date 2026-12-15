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
    // At midday: from 22 to 6 the two have their sleepy face and keep their eyes shut (personaggi.js).
    // US vi ricorda kept quiet (15/12/2026): at midday it speaks from the isola just after the start
    // and keeps it open ~9 s; on a slow machine (CI) the two rightly came alive in it before this
    // test closed it. The test measures the lunetta closed, so nothing else opens it.
    const { page, errors } = await pageFor(h, { at: '2026-12-14T12:00:00+01:00', ricordaHour: 23 });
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

    // behind the chin the back layer is the chin's own colour: no grey crescent when the head moves
    const chin = await page.evaluate(async () => {
      const out = [];
      for (const r of ['francesco', 'beatrice']) {
        const E = await window.UsAvatarVivo.entryFor(window.UsPersonaggi.liveConfig(r));
        const px = async (src) => { const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = src; }); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }; };
        const F = await px(E.pack.layers.face), B = await px(E.pack.layers.back);
        const x = Math.round(F.w / 2); let low = -1;
        for (let y = 0; y < F.h; y++) if (F.d[(y * F.w + x) * 4 + 3] > 200) low = y;
        const at = (I, y) => [0, 1, 2].map((c) => I.d[(y * I.w + x) * 4 + c]);
        const y = low - Math.round(F.h / 64), f = at(F, y), b = at(B, y);
        out.push({ r, gap: Math.max(...f.map((v, i) => Math.abs(v - b[i]))) });
      }
      return out;
    });
    for (const c of chin) assert.ok(c.gap < 24, `sotto il mento di ${c.r} lo strato dietro ha il colore del mento (scarto ${c.gap})`);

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
