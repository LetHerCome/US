// Le feste in the real app with the fake Supabase (tavola «Buon anno nuovo»,
// sezione «Le feste», approvata il 02/12/2026): a new crest opens its moment
// once and is marked seen; it stays in the angolo, «I vostri stemmi»; with the
// Natale crest the Lucine hang on the US symbol; with the Capodanno crest the
// Fuochi go on Oggi and, after 6 January, Oggi goes back to the effect of before.
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { start, pageFor } = require('./helpers/countdown-browser');

const NATALE = { id: 'natale_2026', feast: 'natale', year: 2026, earned_at: '2026-12-10T18:00:00Z', seen: false };
const CAPODANNO = { id: 'capodanno_2027', feast: 'capodanno', year: 2027, earned_at: '2027-01-01T10:00:00Z', seen: true };

async function answer(page, value) {
  await page.evaluate((v) => {
    const qa = window.__QA;
    qa.seen ||= [];
    qa.rpc.get_feste_v1 = async () => ({ data: structuredClone(v), error: null });
    qa.rpc.see_crest_v1 = async ({ p_crest }) => { qa.seen.push(p_crest); return { data: true, error: null }; };
    return window.UsFeste.load({ force: true });
  }, value);
}

test('Le feste: the crest moment once, the angolo shelf, the Lucine and the Fuochi that come and go', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.evaluate(() => { try { window.UsIntro?.stop?.(); } catch (_) {} return window.USProgression.setLook('effect', 'hearts'); });

    // The Natale crest has just come: its moment, with the Lucine as the extra.
    await answer(page, { crests: [NATALE], effects: { lucine: true, fuochi: false }, until: '2027-01-06' });
    await page.waitForFunction(() => document.querySelector('#usFesteUnlock.open'), null, { timeout: 5000 });
    const moment = await page.evaluate(() => ({
      title: document.getElementById('usFesteUnlockTitle').textContent,
      text: document.getElementById('usFesteUnlockText').textContent,
      extra: document.getElementById('usFesteUnlockExtra').innerText,
      seal: Boolean(document.querySelector('#usFesteUnlockCrest svg.is-ceralacca')),
      duo: document.querySelectorAll('#usFesteUnlockDuo svg.us-char').length,
    }));
    assert.equal(moment.title, 'Natale 2026');
    assert.match(moment.text, /Lo tenete per sempre nel vostro angolo/);
    assert.match(moment.extra, /Le Lucine su voi due, in alto/);
    assert.ok(moment.seal, 'Natale is the red wax seal');
    assert.equal(moment.duo, 2, 'the two of you in festa');
    await page.waitForTimeout(800);
    await page.locator('#usFesteUnlock .us-progression-unlock-card').screenshot({ path: path.join(os.tmpdir(), 'us-feste-momento.png') });
    await page.click('#usFesteUnlockOk');
    await page.waitForFunction(() => window.__QA.seen.length === 1, null, { timeout: 3000 });
    assert.deepEqual(await page.evaluate(() => window.__QA.seen), ['natale_2026']);
    assert.equal(await page.evaluate(() => document.querySelector('#usFesteUnlock.open')), null);

    // The Lucine on the US symbol: fifteen bulbs, some on.
    const lucine = await page.evaluate(() => ({ bulbs: document.querySelectorAll('.us-top-brand .us-lucine .us-lucina').length, on: document.querySelectorAll('.us-top-brand .us-lucina.on').length, festa: document.documentElement.dataset.usFesta }));
    assert.equal(lucine.bulbs, 15);
    assert.ok(lucine.on > 0 && lucine.on < 15, `some on: ${lucine.on}`);
    assert.equal(lucine.festa, 'lucine');

    // The angolo keeps it.
    const shelf = await page.evaluate(() => { const box = document.getElementById('usAngoloStemmi'); return { hidden: box.hidden, title: box.querySelector('h3')?.textContent, crests: [...box.querySelectorAll('[data-feste-crest]')].map((b) => b.dataset.festeCrest) }; });
    assert.deepEqual(shelf, { hidden: false, title: 'I vostri stemmi', crests: ['natale_2026'] });

    // The Capodanno crest: the Fuochi go on Oggi by themselves, the effect of before is kept.
    await answer(page, { crests: [{ ...NATALE, seen: true }, CAPODANNO], effects: { lucine: true, fuochi: true }, until: '2027-01-06' });
    await page.waitForFunction(() => window.USOggiLook.current().effect === 'fireworks', null, { timeout: 3000 });
    assert.equal(await page.evaluate(() => window.USOggiLook.status('effect', 'fireworks').state), 'included');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#usAngoloStemmi [data-feste-crest]').length), 2);
    assert.ok(await page.evaluate(() => Boolean(document.querySelector('#usAngoloStemmi svg.is-calici'))), 'Capodanno is the two flutes');
    await page.evaluate(() => { window.go?.('home', { nav: true }); });
    await page.evaluate(() => window.UsAngolo?.isola?.(false));
    await page.waitForTimeout(2600);
    await page.locator('#homeHero').screenshot({ path: path.join(os.tmpdir(), 'us-feste-fuochi.png') });
    await page.locator('.us-top-brand').screenshot({ path: path.join(os.tmpdir(), 'us-feste-lucine.png') });

    // After 6 January: no effects, Oggi back to Cuori, the crests stay.
    await answer(page, { crests: [{ ...NATALE, seen: true }, CAPODANNO], effects: { lucine: false, fuochi: false }, until: null });
    await page.waitForFunction(() => window.USOggiLook.current().effect === 'hearts', null, { timeout: 3000 });
    assert.equal(await page.evaluate(() => document.querySelectorAll('.us-top-brand .us-lucine').length), 0);
    assert.equal(await page.evaluate(() => window.USOggiLook.status('effect', 'fireworks').state), 'unavailable');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#usAngoloStemmi [data-feste-crest]').length), 2);
    // A crest in the angolo opens its moment again, without marking anything.
    await page.evaluate(() => document.querySelector('#usAngoloStemmi [data-feste-crest="capodanno_2027"]').click());
    await page.waitForFunction(() => document.querySelector('#usFesteUnlock.open'), null, { timeout: 3000 });
    assert.equal(await page.evaluate(() => document.getElementById('usFesteUnlockTitle').textContent), 'Capodanno 2027');
    await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => document.querySelector('#usFesteUnlock .us-progression-unlock-card').scrollTop), 0, 'the card opens at its top, not where it was left');
    await page.locator('#usFesteUnlock .us-progression-unlock-card').screenshot({ path: path.join(os.tmpdir(), 'us-feste-capodanno.png') });
    await page.click('#usFesteUnlockOk');
    assert.deepEqual(await page.evaluate(() => window.__QA.seen), ['natale_2026']);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
