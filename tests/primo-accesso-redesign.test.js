// Primo accesso col redesign (02/12/2026, tavola «US · Primo accesso col redesign»,
// approved by the founder: «Approvo»). The approved US symbol where the two circles
// were, the characters at the door, the main button in the two colours at night
// and in ceralacca by day.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start, qaFixture } = require('./helpers/countdown-browser');
const { FAKE_SUPABASE } = require('./helpers/oggi-browser');

const ROOT = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('the two circles are gone: the approved symbol at the door, places for the characters', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /class="us-duo-mark"/, 'no two-circles mark left');
  assert.equal(html.match(/<div class="us-auth-brand" aria-hidden="true"><img class="us-auth-symbol" src="\/assets\/derived\/runtime\/us-symbol-256-v1\.png"/g).length, 2, 'sign-in and phone setup');
  assert.match(html, /data-us-auth-chars="duo"/);
  assert.match(html, /data-us-auth-chars="saluta"/);
  assert.match(html, /<span class="us-ob-me-char" id="mc3MeChar"><\/span><span class="us-ob-me-name" id="mc3MeName">Tu<\/span>/);
  assert.match(html, /data-us-pick="create"/);
  assert.match(html, /data-us-pick="join"/);
  const manifest = read('assets/ASSET_MANIFEST.json');
  assert.match(manifest, /us-symbol-256-v1\.png/, 'the symbol is an approved asset');
});

test('night: the button in the two colours; day: ceralacca, fields on foglio, the empty place in ink', () => {
  const css = read('dc-primo.css');
  assert.match(css, /\.us-setup \.us-auth-primary\{background:linear-gradient\(90deg,var\(--us-tu\),var\(--us-partner,var\(--us-lilla\)\)\)!important/);
  const day = read('giorno.css');
  assert.match(day, /:root\[data-us-luce="giorno"\] \.auth-overlay \.us-auth-primary,[^{]*\{background:var\(--us-ceralacca\)!important/);
  assert.match(day, /:root\[data-us-luce="giorno"\] \.us-char-slot path\{fill:rgba\(35,27,29,\.03\);stroke:rgba\(35,27,29,\.45\)\}/);
  assert.match(day, /\.auth-card :is\(input:not\(\[type="checkbox"\]\),textarea,select\)\{background-color:var\(--us-color-paper\)!important\}/);
});

async function door(h, colorScheme) {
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
  const tour = await page.evaluate(() => ({
    symbol: document.querySelector('.auth-overlay .us-auth-symbol')?.getBoundingClientRect().width,
    waves: Boolean(document.querySelector('#usTour .us-tour-slide [data-tour-char="a"] svg[data-reaction="saluta"]')),
  }));
  const look = await page.evaluate(() => {
    const s = getComputedStyle(document.getElementById('usTourNext'));
    return { image: s.backgroundImage, color: s.backgroundColor };
  });
  await page.click('#usTourSkip');
  await page.waitForFunction(() => document.getElementById('authLogin')?.getClientRects().length > 0);
  const login = await page.evaluate(() => ({
    chars: document.querySelectorAll('#authLogin .us-auth-chars svg.us-char').length,
    tinyHidden: getComputedStyle(document.querySelector('#authLogin>.tiny')).display === 'none',
  }));
  return { tour, look, login, ctx, errors };
}

test('at the door: the symbol, the two of you waving, the button of the light', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const night = await door(h, 'dark');
    assert.equal(night.tour.symbol, 40, 'the symbol, 40 px');
    assert.ok(night.tour.waves, 'your character waves on the first card');
    assert.match(night.look.image, /linear-gradient/, 'at night the two colours');
    assert.equal(night.login.chars, 2, 'the two of you on the sign-in');
    assert.ok(night.login.tinyHidden, 'in place of the small label');
    assert.deepEqual(night.errors, []);
    await night.ctx.close();

    const day = await door(h, 'light');
    assert.equal(day.look.image, 'none', 'by day no gradient');
    assert.equal(day.look.color, 'rgb(184, 69, 47)', 'ceralacca');
    assert.equal(day.login.chars, 2);
    assert.deepEqual(day.errors, []);
    await day.ctx.close();
  } finally {
    await h.close();
  }
});
