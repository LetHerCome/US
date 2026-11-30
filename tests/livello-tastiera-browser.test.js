// 30/11/2026, in the real app with the fake Supabase.
// Il nuovo livello col redesign (founder: «ci devi mettere gli omini, i
// personaggi, no i cerchi»): the moment shows your two characters, not the
// two circles of Due colori, and speaks of Il vostro angolo.
// La tastiera: the Android app (Capacitor 8 pads the WebView) and the iPhone
// app (@capacitor/keyboard, resize "native") shrink the whole page with the
// keyboard, innerHeight too; the keyboard must still be seen. And the native
// keyboard events move the bar away before the keyboard rises.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

test('a new level shows the two characters jumping together, not the circles', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844, reduced: true });
    await page.waitForFunction(() => window.usProfile?.couple_id && window.USProgression?.getState?.()?.level && window.UsPersonaggi, null, { timeout: 30000 });
    await page.evaluate(() => {
      window.UsAngolo?.isola?.(false);
      const p = window.usProfile;
      const level = window.USProgression.getState().level;
      localStorage.setItem(`us:sintonia:level-seen:v1:${p.couple_id}:${p.id}`, String(Math.max(1, level - 1)));
      return window.USProgression.hydrate({ force: true });
    });
    await page.waitForSelector('.us-level-moment');
    const seen = await page.evaluate(() => {
      const root = document.querySelector('.us-level-moment');
      return {
        kicker: root.querySelector('.us-level-moment-kicker')?.textContent,
        characters: root.querySelectorAll('.lvx-one .us-char').length,
        party: root.querySelectorAll('.lvx-one .us-char[data-reaction="festa"]').length,
        circles: root.querySelectorAll('.lvx-orbit, .lvx-ring, .lvx-noi, circle').length,
        title: root.querySelector('#usLevelMomentTitle')?.textContent,
        level: String(window.USProgression.getState().level),
        number: root.querySelector('.lvx-odo i:last-child')?.textContent,
      };
    });
    assert.equal(seen.kicker, 'Il vostro angolo');
    assert.equal(seen.characters, 2, 'the two of you');
    assert.equal(seen.party, 2, 'reduced motion: straight to the party');
    assert.equal(seen.circles, 0, 'no circles left');
    assert.equal(seen.title, `Livello ${seen.level}`);
    assert.equal(seen.number, seen.level);
    await page.click('[data-us-level-go]');
    await page.waitForFunction(() => !document.querySelector('.us-level-moment'));
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

test('the keyboard is seen when the whole page shrinks, and the native events come first', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    const open = () => page.evaluate(() => document.body.classList.contains('us-keyboard-open'));
    await page.evaluate(() => {
      const field = document.createElement('input');
      field.id = 'qaField';
      field.type = 'text';
      field.style.cssText = 'position:fixed;top:40px;left:20px;z-index:99999';
      document.body.appendChild(field);
    });
    await page.focus('#qaField');
    await page.waitForTimeout(300);
    assert.equal(await open(), false, 'a field in focus is not yet a keyboard');

    // As the Android app: the WebView itself gets shorter (innerHeight too).
    await page.setViewportSize({ width: 390, height: 500 });
    await page.waitForFunction(() => document.body.classList.contains('us-keyboard-open'), null, { timeout: 3000 });
    assert.equal(await page.evaluate(() => window.innerHeight), 500);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--us-viewport-height').trim()), '500px');

    // The keyboard goes back down, the field keeps its focus (Android Back).
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => !document.body.classList.contains('us-keyboard-open'), null, { timeout: 3000 });

    // The native plugin says it before anything moves.
    await page.evaluate(() => { const e = new Event('keyboardWillShow'); e.keyboardHeight = 336; window.dispatchEvent(e); });
    assert.equal(await open(), true, 'keyboardWillShow: at once');
    await page.evaluate(() => window.dispatchEvent(new Event('keyboardWillHide')));
    assert.equal(await open(), false, 'keyboardWillHide: at once');

    // Without a field in focus the page is only shorter (a split screen): no keyboard.
    await page.evaluate(() => document.getElementById('qaField').blur());
    await page.setViewportSize({ width: 390, height: 500 });
    await page.waitForTimeout(300);
    assert.equal(await open(), false);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});
