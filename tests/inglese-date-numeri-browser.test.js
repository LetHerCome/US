// Two defects seen in English while filming the app (Francesco, 29/12/2026): the
// letter of Lasciato per te said «OGGI ALLE 5:40 PM», and on the card of the month's
// numbers «Thinking of you» ran over «12 games». Both languages, the card on screen
// and the one saved as an image.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { start, pageFor } = require('./helpers/countdown-browser');
const { installMese, openCarte } = require('./helpers/mese-browser');

async function pageIn(h, lang) {
  const r = await pageFor(h, { at: '2026-12-15T16:00:00Z' });
  if (lang === 'en') {
    await r.page.goto(`${h.base}/?us-dev=1&us-lang=en`, { waitUntil: 'load' });
    await r.page.waitForFunction(() => window.usProfile && window.USCountdown?.open && document.documentElement.lang === 'en');
    await r.page.waitForTimeout(1700);
  }
  return r;
}
const shot = async (target, name) => { if (process.env.US_SHOTS) { fs.mkdirSync(process.env.US_SHOTS, { recursive: true }); await target.screenshot({ path: `${process.env.US_SHOTS}/${name}.png` }); } };

for (const lang of ['it', 'en']) {
  test(`${lang}: when a letter was left is in the language of the app`, async (t) => {
    const h = await start();
    if (!h) return t.skip('Playwright unavailable');
    try {
      const { page, errors } = await pageIn(h, lang);
      for (const [hours, it, en] of [[1, /oggi alle 16:00/i, /today at 4:00 PM/i], [24, /ieri alle 17:00/i, /yesterday at 5:00 PM/i], [24 * 12, /il 3 dicembre/i, /December 3/i]]) {
        await page.evaluate((ago) => {
          window.UsAngolo?.isola?.(false);
          window.__QA.tables.left_for_you = [{ id: `t${ago}`, kind: 'text', body: 'Ciao', couple_id: window.__QA.tables.profiles[0].couple_id, sender_id: 'b1', recipient_id: window.__QA.me, media_path: null, created_at: new Date(Date.now() - ago * 3600000).toISOString(), seen_at: null }];
          window.__QA.rpc.mark_left_item_seen = async () => ({ data: [{ status: 'seen' }], error: null });
          window.openLeftForYou();
        }, hours);
        await page.waitForSelector('#leftForYouContent .left-for-you-env.is-open', { timeout: 10000 });
        const small = await page.locator('#leftForYouContent .left-for-you-env-letter small').innerText();
        assert.match(small.replace(/\s+/g, ' '), lang === 'en' ? en : it);
        if (lang === 'en') assert.doesNotMatch(small, /oggi|ieri|alle|\bda\b/i);
        if (hours === 1) await shot(page, `lettera-${lang}`);
        await page.evaluate(() => window.UsLeftForYou.close());
        await page.waitForTimeout(400);
      }
      assert.deepEqual(errors, []);
    } finally { await h.close(); }
  });

  test(`${lang}: the card of the numbers keeps its words apart`, async (t) => {
    const h = await start();
    if (!h) return t.skip('Playwright unavailable');
    try {
      const { page, errors } = await pageIn(h, lang);
      await page.evaluate(installMese);
      // Each of the three numbers gets its turn as the big one.
      for (const [i, n] of [{ thinks: 47, games: 12, questions: 18 }, { thinks: 3, games: 40, questions: 18 }, { thinks: 3, games: 12, questions: 28 }].entries()) {
        await page.evaluate((v) => { for (const p of Object.values(window.__QA.mese.packs)) for (const c of p.cards) if (c.k === 'numeri') Object.assign(c, v); }, n);
        await openCarte(page);
        await page.evaluate(() => [...document.querySelectorAll('#ricordiCarte .slot:not(.closed):not(.future):not(.before)')].at(-1).click());
        await page.waitForSelector('#usMese .fan .mini');
        await page.evaluate(() => document.querySelectorAll('#usMese .fan .mini')[3].click());
        await page.waitForSelector('#usMese [data-um="vbox"] .um-card.t-numeri .lab47');
        await page.waitForTimeout(700);
        const gap = await page.evaluate(() => {
          const card = document.querySelector('#usMese [data-um="vbox"] .um-card.t-numeri');
          const boxes = (el) => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()]; };
          const words = boxes(card.querySelector('.lab47'));
          const hit = [...card.querySelectorAll('.minis b,.minis span'), card.querySelector('.sit47')].some((el) => (el.matches('.sit47') ? [el.getBoundingClientRect()] : boxes(el)).some((b) => words.some((a) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)));
          return { hit, text: card.querySelector('.lab47').innerText };
        });
        assert.equal(gap.hit, false, `«${gap.text}» runs over what is next to it`);
        await shot(page.locator('#usMese [data-um="vbox"]'), `numeri-${lang}-${i}`);
        if (process.env.US_SHOTS && i === 0) {
          await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async (o) => { window.__img = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(o.files[0]); }); }; });
          await page.click('#usMese [data-um="save"]');
          await page.waitForFunction(() => window.__img, null, { timeout: 20000 });
          fs.writeFileSync(`${process.env.US_SHOTS}/immagine-${lang}.jpg`, Buffer.from((await page.evaluate(() => window.__img)).split(',')[1], 'base64'));
        }
        await page.evaluate(() => { window.UsMese.back(); window.UsMese.back(); });
        await page.waitForTimeout(500);
      }
      assert.deepEqual(errors, []);
    } finally { await h.close(); }
  });
}
