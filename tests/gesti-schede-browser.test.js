// Scorri tra le schede (1.7.0): one real finger (CDP) sideways on the app with
// the fake Supabase. Past 30% or flicked: the next tab (Oggi → Noi → Ricordi →
// Gioca, never the Profilo), the page beside following the finger; short: it
// springs back. Never from the screen edge, vertically, with two fingers, with
// a sheet open or with the switch off; on the month of Noi it moves the month.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function swipe(cdp, { x, y, dx = 0, dy = 0, steps = 12, stepMs = 16, pause = 0, fingers = 1, probe = null }) {
  const points = (px, py) => Array.from({ length: fingers }, (_, i) => ({ x: px, y: py + i * 70, id: i }));
  let clock = Date.now() / 1000;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(x, y), timestamp: clock });
  let seen = null;
  for (let i = 1; i <= steps; i += 1) {
    clock += stepMs / 1000;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(x + (dx * i) / steps, y + (dy * i) / steps), timestamp: clock });
    if (probe && i === steps) seen = await probe();
  }
  clock += (pause || 8) / 1000;
  if (pause) await wait(pause);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: clock });
  await wait(650);
  return seen;
}

const state = (page) => page.evaluate(() => {
  const ids = ['home', 'bond', 'moments', 'quiz', 'settings'];
  return {
    active: document.querySelector('.page.active')?.id || null,
    inline: ids.filter((id) => document.getElementById(id)?.getAttribute('style')),
    previews: document.querySelectorAll('[data-us-tab-preview]').length
  };
});

test('swipe tra le schede: segue il dito, scatta oltre il 30% o col colpo, mai dal bordo, in verticale o con due dita', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    const cdp = await ctx.newCDPSession(page);
    await page.evaluate(() => { try { window.UsIntro?.close?.(); } catch (_) {} window.go('home', { nav: true }); });
    await wait(900);
    const mid = { x: 230, y: 420 };
    assert.equal(await page.evaluate(() => document.documentElement.dataset.usTabSwipe), 'on', 'acceso: l\'intro lo sa');
    assert.deepEqual(await page.evaluate(() => Object.keys(window.UsPinch || {}).sort()), ['noi', 'ricordi']);

    // Short and slow: it follows, then comes back.
    const during = await swipe(cdp, { ...mid, dx: -70, pause: 160, probe: () => page.evaluate(() => ({
      moved: document.getElementById('home').style.transform,
      preview: document.querySelector('[data-us-tab-preview]')?.id || null
    })) });
    assert.match(during.moved, /translate3d\(-\d/, 'la pagina segue il dito');
    assert.equal(during.preview, 'bond', 'si vede Noi accanto');
    assert.deepEqual(await state(page), { active: 'home', inline: [], previews: 0 }, 'corto: torna e lascia tutto pulito');

    // Past 30%: Noi.
    await swipe(cdp, { ...mid, dx: -200, pause: 120 });
    assert.deepEqual(await state(page), { active: 'bond', inline: [], previews: 0 });

    // Back with a quick flick to the right: Oggi.
    await swipe(cdp, { x: 160, y: 700, dx: 90, steps: 4, stepMs: 12 });
    assert.equal((await state(page)).active, 'home', 'un colpo veloce basta');

    // From the edge, vertical, two fingers: nothing.
    await swipe(cdp, { x: 12, y: 420, dx: 260, pause: 80 });
    await swipe(cdp, { x: 378, y: 420, dx: -260, pause: 80 });
    assert.equal((await state(page)).active, 'home', 'dal bordo resta l\'Indietro del telefono');
    await swipe(cdp, { ...mid, dx: -160, dy: 260, steps: 12 });
    assert.equal((await state(page)).active, 'home', 'in verticale scorre la pagina');
    await swipe(cdp, { ...mid, dx: -220, fingers: 2, pause: 80 });
    assert.deepEqual(await state(page), { active: 'home', inline: [], previews: 0 }, 'con due dita no');

    // Gioca is the last: the Profilo never comes.
    await page.evaluate(() => window.go('quiz', { nav: true }));
    await wait(900);
    await swipe(cdp, { ...mid, dx: -240, pause: 80 });
    assert.deepEqual(await state(page), { active: 'quiz', inline: [], previews: 0 }, 'dopo Gioca non c\'è niente');

    // On the month of Noi: the month moves, the tab stays.
    await page.evaluate(() => window.go('bond', { nav: true }));
    await page.waitForSelector('#usNoiV2Content .us-noi-v2-calendar .us-noi-v2-day', { timeout: 8000 });
    await wait(800);
    const before = await page.evaluate(() => document.getElementById('usNoiV2Month').textContent);
    const cal = await page.evaluate(() => {
      const r = document.querySelector('#usNoiV2Content .us-noi-v2-grid').getBoundingClientRect();
      return { x: Math.round(r.left + r.width * 0.7), y: Math.round(r.top + r.height / 2) };
    });
    await swipe(cdp, { ...cal, dx: -160, pause: 60 });
    await wait(500);
    const after = await page.evaluate(() => document.getElementById('usNoiV2Month').textContent);
    assert.equal((await state(page)).active, 'bond', 'sul mese resta Noi');
    assert.notEqual(after, before, 'e cambia mese');

    // A sheet open: no swipe.
    await page.evaluate(() => window.UsMemberStatus.open('status'));
    await page.waitForFunction(() => history.state?.layer === 'status', null, { timeout: 4000 });
    await wait(600);
    await swipe(cdp, { x: 230, y: 160, dx: -220, pause: 80 });
    assert.equal((await state(page)).active, 'bond', 'con un foglio aperto no');
    await page.evaluate(() => history.back());
    await wait(700);

    // The switch in Impostazioni › Aspetto.
    const sw = await page.evaluate(() => {
      const row = document.getElementById('usTabSwipeSetting');
      const was = row?.getAttribute('aria-checked');
      row?.click();
      return { was, now: row?.getAttribute('aria-checked'), stored: localStorage.getItem('us:scorri-schede'), flag: document.documentElement.dataset.usTabSwipe, inAspetto: Boolean(row?.closest('.us-settings2-group')?.previousElementSibling?.classList.contains('us-aspetto')) };
    });
    assert.deepEqual(sw, { was: 'true', now: 'false', stored: '0', flag: 'off', inAspetto: true }, 'acceso di partenza, sotto Aspetto');
    await page.evaluate(() => window.go('home', { nav: true }));
    await wait(800);
    await swipe(cdp, { ...mid, dx: -220, pause: 80 });
    assert.equal((await state(page)).active, 'home', 'spento: niente swipe');

    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});
