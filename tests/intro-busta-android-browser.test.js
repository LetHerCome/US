// 01/12/2026, founder on Android: in the intro the bubble's button «esce fuori e non è ben
// centrato»; the envelope of Il vostro mese «non si taglia bene». On a 360 px phone, in the
// real app with the fake Supabase.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');
const mese = require('./helpers/mese-browser');

test('intro on a 360 px phone: the dots centred on their own row, Salta and the button inside the bubble', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 360, height: 780 });
    // The first entry, notifications off: the four stops, «Non ora» and «Attiva le notifiche» too.
    await page.evaluate(() => {
      window.UsNotifications = { ...window.UsNotifications, supported: () => true, getState: async () => ({ kind: 'inactive' }), enable: async () => ({ ok: true }) };
      window.UsIntro.start({ firstRun: true });
    });
    const labels = [];
    for (let i = 0; i < 4; i += 1) {
      await page.waitForTimeout(900);
      const m = await page.evaluate(() => {
        const R = (s) => document.querySelector(s).getBoundingClientRect();
        const b = R('.us-intro-bubble'), dots = [...document.querySelectorAll('.us-intro-dots i')].map((d) => d.getBoundingClientRect());
        return { b, next: R('.us-intro-next'), skip: R('.us-intro-skip'), dotsL: dots[0].left, dotsR: dots[dots.length - 1].right, label: document.querySelector('.us-intro-next').textContent };
      });
      assert.ok(m.next.right <= m.b.right - 12 && m.next.left >= m.b.left, `«${m.label}» inside the bubble: ${m.next.left}–${m.next.right} in ${m.b.left}–${m.b.right}`);
      labels.push(m.label);
      // The last stop has only its button.
      if (m.skip.width) {
        assert.ok(m.skip.left >= m.b.left, 'Salta inside the bubble');
        assert.ok(m.next.top >= m.skip.top - 1 && m.next.bottom <= m.skip.bottom + 1, 'Salta and the button on one row');
      }
      assert.ok(Math.abs((m.dotsL + m.dotsR) / 2 - (m.b.left + m.b.right) / 2) <= 2, 'the dots centred');
      await page.evaluate(() => document.querySelector('.us-intro-next').click());
    }
    assert.deepEqual(labels, ['Avanti', 'Avanti', 'Attiva le notifiche', 'Entra in US']);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

test('the envelope tears with teeth: the flap lifts only as far as the finger, the rest stays on', async (t) => {
  const h = await mese.start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, errors } = await mese.mesePage(h, { width: 360, height: 780 });
    await mese.openCarte(page);
    await mese.openLastPack(page);
    const look = () => page.evaluate(() => {
      const css = (s) => getComputedStyle(document.querySelector(`#usMese .pack ${s}`));
      return { body: css('.body').clipPath, flap: css('.lid-flap i').transform, rest: css('.lid-rest i').transform, restClip: css('.lid-rest').clipPath };
    });
    const still = await look();
    assert.match(still.body, /^polygon\(/, 'a torn edge, not a straight inset');
    assert.ok((still.body.match(/calc\(/g) || []).length >= 30, 'with its teeth');
    assert.equal(still.rest, 'none');
    await mese.tear(page, 0.5);
    const torn = await look();
    assert.notEqual(torn.flap, 'none', 'the torn part lifts');
    assert.equal(torn.rest, 'none', 'what is not torn yet stays on the pack');
    await page.mouse.up();
    await page.waitForTimeout(400);
    await mese.tear(page, 1);
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelector('#usMese [data-um-part="pile"]')?.hidden === false);
    assert.deepEqual(errors, []);
  } finally {
    await h.close();
  }
});
