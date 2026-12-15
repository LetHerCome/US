// Giro dei problemi 02/12/2026, punto 11 (founder: «sistemiamo il primo accesso
// scuro»): the first steps stayed night even on a phone in light mode, because
// giorno.css forced the night's tokens on them. Now Automatico reaches them too:
// carta and ink with the phone light, the night with the phone dark.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, qaFixture } = require('./helpers/countdown-browser');
const { FAKE_SUPABASE } = require('./helpers/oggi-browser');

async function firstRun(h, colorScheme) {
  const ctx = await h.browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT', timezoneId: 'Europe/Rome', serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const fake = FAKE_SUPABASE.replace('const session = () => ({', 'const session = () => Q().signedOut ? null : ({');
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith(h.base)) return route.continue();
    if (/supabase-js/.test(u)) return route.fulfill({ contentType: 'text/javascript', body: fake });
    return route.abort();
  });
  await page.addInitScript(qaFixture, { style: 'editorial', mode: 'days', unlocked: true, missing: false, started: '2022-06-23', active: 'custom' });
  await page.addInitScript(() => { window.__QA.signedOut = true; });
  await page.goto(`${h.base}/?us-dev=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('usTour')?.getClientRects().length > 0);
  const look = await page.evaluate(() => {
    const css = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop];
    return { luce: document.documentElement.dataset.usLuce, bg: css('.auth-overlay', 'backgroundColor'), title: css('#usTour .us-tour-slide h2', 'color'), field: css('#loginEmail', 'colorScheme'), box: css('#usSignupTerms', 'colorScheme') };
  });
  return { look, ctx, errors };
}

test('the first steps follow the phone: carta and ink in light mode, night in dark mode', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const day = await firstRun(h, 'light');
    assert.equal(day.look.luce, 'giorno');
    assert.equal(day.look.bg, 'rgb(243, 236, 225)', 'the tour is on carta');
    assert.equal(day.look.title, 'rgb(35, 27, 29)', 'its title in ink');
    assert.equal(day.look.field, 'light', 'the fields and menus are drawn light');
    assert.equal(day.look.box, 'light', 'and so is the 18+ box');
    assert.deepEqual(day.errors, []);
    await day.ctx.close();

    const night = await firstRun(h, 'dark');
    assert.equal(night.look.luce, 'notte');
    assert.equal(night.look.bg, 'rgb(20, 12, 20)', 'the night stays the night');
    assert.equal(night.look.field, 'dark');
    assert.deepEqual(night.errors, []);
    await night.ctx.close();
  } finally {
    await h.close();
  }
});
