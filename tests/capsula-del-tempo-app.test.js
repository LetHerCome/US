// Capsula del tempo (13/12/2026), the app: «Da aprire il…» in the composer of
// Lasciato per te, the seal with the days on the envelope, the sealed ones on
// top of the composer with the countdown, a capsule- file for its media.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const L = require('../left-for-you.js');

// Bug hunting 18/12/2026: a failed send left its uploaded file in storage, one more at every «Riprova».
test('a failed send: the file goes when the server refused the row, stays for the retry when the answer was lost', () => {
  assert.equal(L.sendLeftNoRow({ code: '42501', message: 'new row violates row-level security policy' }), true);
  assert.equal(L.sendLeftNoRow({ code: 'P0001', message: 'capsule_day_invalid' }), true);
  assert.equal(L.sendLeftNoRow({ code: '', message: 'TypeError: Failed to fetch' }), false, 'no answer: the row may be there');
  assert.equal(L.sendLeftNoRow(new TypeError('Failed to fetch')), false);
  assert.equal(L.sendLeftNoRow(null), false);
});

const XMAS = Date.parse('2026-12-25T08:00:00Z'); // 9:00 in Rome
const at = (iso) => Date.parse(iso);

test('capsula app: the day said well', () => {
  assert.equal(L.capsuleDayLabel(XMAS), 'il 25 dicembre');
  assert.equal(L.capsuleDayLabel(at('2027-01-01T08:00:00Z')), 'il 1° gennaio');
  assert.equal(L.capsuleDayLabel(at('2027-12-08T08:00:00Z')), 'l’8 dicembre');
  assert.equal(L.capsuleDayLabel(at('2027-04-11T07:00:00Z')), 'l’11 aprile');
});

test('capsula app: the countdown, in days, then hours and minutes on the day', () => {
  assert.equal(L.capsuleCountdown(XMAS, at('2026-12-13T18:00:00Z')), 'mancano 12 giorni');
  assert.equal(L.capsuleCountdown(XMAS, at('2026-12-24T20:00:00Z')), 'si apre domani');
  assert.equal(L.capsuleCountdown(XMAS, at('2026-12-25T05:30:00Z')), 'mancano 2 ore e 30 minuti');
  assert.equal(L.capsuleCountdown(XMAS, at('2026-12-25T06:50:00Z')), 'manca 1 ora e 10 minuti');
  assert.equal(L.capsuleCountdown(XMAS, at('2026-12-25T07:59:30Z')), 'manca 1 minuto');
  assert.equal(L.capsuleCountdown(XMAS, XMAS), 'si apre adesso');
  // Bug hunting 18/12/2026: never «2 ore e 1 minuto» at exactly 2 hours, nor «1 ora e 60 minuti».
  assert.equal(L.capsuleCountdown(XMAS, at('2026-12-25T06:00:00Z')), 'mancano 2 ore');
  assert.equal(L.capsuleCountdown(XMAS, at('2026-12-25T06:00:30Z')), 'mancano 2 ore');
  assert.equal(L.capsuleCountdown(XMAS, at('2026-12-25T06:00:01Z')), 'mancano 2 ore', '1h 59m 59s rounds up to 2 hours (piano Antigravity D5)');
  assert.equal(L.capsuleCountdown(XMAS, at('2026-12-25T07:00:00Z')), 'manca 1 ora');
  assert.equal(L.capsuleCountdown(XMAS, at('2026-12-25T06:59:30Z')), 'manca 1 ora e 1 minuto');
  assert.equal(L.capsuleSealText(XMAS, at('2026-12-13T18:00:00Z')), '12g');
  assert.equal(L.capsuleSealText(XMAS, at('2026-12-25T05:00:00Z')), 'oggi');
});

test('capsula app: before Christmas the 25th, otherwise tomorrow; from tomorrow to a year', () => {
  assert.equal(L.defaultCapsuleDay(at('2026-12-13T18:00:00Z')), '2026-12-25');
  assert.equal(L.defaultCapsuleDay(at('2026-12-24T18:00:00Z')), '2026-12-25');
  assert.equal(L.defaultCapsuleDay(at('2026-12-25T18:00:00Z')), '2026-12-26');
  assert.equal(L.defaultCapsuleDay(at('2027-03-03T10:00:00Z')), '2027-03-04');
  // Half past midnight in Rome on New Year's Day is already 1 January.
  assert.deepEqual(L.capsuleBounds(at('2026-12-31T23:30:00Z')), { min: '2027-01-02', max: '2028-01-02' });
});

test('capsula app: the composer has «Da aprire il…» and the sealed list; media in a capsule- file', () => {
  const html = read('index.html');
  assert.match(html, /id="leftForYouCapsuleToggle"[^>]*aria-pressed="false"/);
  assert.match(html, /id="leftForYouCapsuleDay"[^>]*type="date"|type="date" id="leftForYouCapsuleDay"/);
  assert.match(html, /id="leftForYouCapsules" hidden/);
  const js = read('left-for-you.js');
  assert.match(js, /left\/\$\{capsule \? 'capsule-' : ''\}/);
  assert.match(js, /opens_at: `\$\{capsuleDay\}T12:00:00Z`/);
  assert.match(js, /client\.rpc\('left_for_you_capsules'\)/);
  // The plain read of Lasciato per te does not ask for opens_at: it keeps working before the migration.
  assert.match(js, /\.select\('id,sender_id,recipient_id,kind,body,media_path,created_at,seen_at'\)/);
});

// ------------------------------------------------------------- in the app
const { loadChromium, startServer, FAKE_SUPABASE } = require('./helpers/oggi-browser');
const { qaFixture } = require('./helpers/countdown-browser');

test('capsula app, in the browser: seal on the envelope, sealed on top, a capsule leaves with its day', async (t) => {
  const chromium = loadChromium();
  if (!chromium) { t.skip('Playwright unavailable'); return; }
  const server = await startServer();
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); await new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const ctx = await browser.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Europe/Rome', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (/supabase-js/.test(url)) return route.fulfill({ contentType: 'text/javascript', body: FAKE_SUPABASE });
    return route.abort();
  });
  await page.addInitScript(qaFixture, { style: 'editorial', mode: 'days', unlocked: true, missing: false, started: '2022-06-23', active: 'custom' });
  await page.addInitScript(() => {
    const Q = window.__QA;
    Q.persistWrites = true;
    Q.tables.left_for_you = [];
    const day = new Date(Date.now() + 12 * 864e5);
    Q.rpc = { ...(Q.rpc || {}), left_for_you_capsules: () => ({ data: [{ id: 'c0ffee00-0000-4000-8000-000000000001', sender_id: 'b1', opens_at: day.toISOString(), created_at: new Date().toISOString() }], error: null }) };
  });
  await page.goto(`${base}/?us-dev=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.usProfile && document.querySelector('#leftForYouPartnerEntry .us-envelope-seal:not([hidden])'), null, { timeout: 20000 });
  const seal = await page.evaluate(() => ({
    text: document.querySelector('#leftForYouPartnerEntry .us-envelope-seal b')?.textContent,
    label: document.getElementById('leftForYouPartnerEntry').getAttribute('aria-label'),
  }));
  assert.match(seal.text, /^1[23]g$/);
  await page.screenshot({ path: path.join(ROOT, '.claude', 'prova-capsula-busta.png'), clip: { x: 0, y: 0, width: 390, height: 120 } }).catch(() => {});
  assert.match(seal.label, /^Beatrice ti ha lasciato una capsula: si apre (il|l’) /);

  // The envelope (nothing unseen) opens the composer: the sealed one on top.
  await page.evaluate(() => window.usEnvelopeTap());
  await page.waitForFunction(() => !document.getElementById('leftForYouCapsules').hidden);
  const strip = await page.evaluate(() => document.getElementById('leftForYouCapsules').innerText);
  assert.match(strip, /Una capsula di Beatrice/);
  assert.match(strip, /alle 9 · mancano 1[23] giorni/);

  // «Da aprire il…», a letter, «Chiudi la capsula per Beatrice».
  await page.click('#leftForYouCapsuleToggle');
  const pick = await page.evaluate(() => ({
    pressed: document.getElementById('leftForYouCapsuleToggle').getAttribute('aria-pressed'),
    shown: !document.getElementById('leftForYouCapsuleDayWrap').hidden,
    value: document.getElementById('leftForYouCapsuleDay').value,
    min: document.getElementById('leftForYouCapsuleDay').min,
  }));
  assert.equal(pick.pressed, 'true');
  assert.ok(pick.shown);
  assert.ok(pick.value >= pick.min);
  await page.fill('#leftForYouComposerText', 'Aprila la mattina di Natale ♡');
  await page.evaluate(() => document.getElementById('leftForYouComposerText').dispatchEvent(new Event('input', { bubbles: true })));
  assert.equal(await page.textContent('#leftForYouComposerSend'), 'Chiudi la capsula per Beatrice');
  await page.click('#leftForYouComposerSend');
  await page.waitForFunction(() => (window.__QA.tables.left_for_you || []).length === 1);
  const row = await page.evaluate(() => window.__QA.tables.left_for_you[0]);
  assert.equal(row.kind, 'text');
  assert.equal(row.opens_at, `${pick.value}T12:00:00Z`);
  assert.match(await page.textContent('#leftForYouComposerStatus'), /^Capsula chiusa: Beatrice la apre (il|l’) .+ alle 9 ♡$/);
  await page.screenshot({ path: path.join(ROOT, '.claude', 'prova-capsula.png') }).catch(() => {});
  assert.deepEqual(errors, []);
});
