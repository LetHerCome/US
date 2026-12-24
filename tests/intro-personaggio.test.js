// L'intro di US con gli avatar (tavola approved 13/12/2026; four stops since the 1.7.2, tavola «Il primo
// giorno», 22/12/2026), once per person; «Salta» always; «Rivedi l'intro» in the Profilo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, loadChromium } = require('./helpers/oggi-browser');

const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const intro = read('intro.js');

test('intro: shipped like every other script (page, service worker, both builds)', () => {
  assert.match(read('index.html'), /<script defer src="\/intro\.js\?v=[^"]+"><\/script>/);
  assert.match(read('service-worker.js'), /versioned\("\/intro\.js"\)/);
  assert.match(read('scripts/build-capacitor-web.mjs'), /'intro\.js'/);
  assert.match(read('scripts/build-cloudflare-pages.mjs'), /'intro\.js'/);
});

test('intro: the four stops of the tavola, both avatars acting, neutral words', () => {
  const ids = [...intro.matchAll(/\{ id: '([a-z]+)'/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['domanda', 'tipenso', 'notifiche', 'profilo', 'giochi', 'gettoni', 'playus']);
  // Gioca has its own short tour, the first time it opens, after the intro: Play Us told there.
  assert.match(intro, /const SEEN = \(tour = 'oggi'\) => \(tour === 'gioca' \? `us:intro:gioca:v1:/);
  assert.match(intro, /if \(!store\.get\(SEEN\(\)\) \|\| store\.get\(SEEN\('gioca'\)\) \|\| !paired\(\)\) return;/);
  assert.match(intro, /other: 'Ti batto io, vedrai\.', otherExpr: 'occhiolino', cta: 'Giochiamo'/);
  // The other person's lines tell only what is true: the question as it stands.
  assert.match(intro, /ritual\(\) === 'invited' \? 'Io ho già risposto…'/);
  assert.match(intro, /other: 'Arrivato ♡', otherExpr: 'innamorato'/);
  // The end: the two side by side, the kiss, «Entra in US»; the rest told by US vi ricorda.
  assert.match(intro, /expr: 'bacio', otherExpr: 'bacio', duo: true/);
  assert.match(intro, /Il resto te lo racconto un po’ alla volta, una cosa al giorno\.', cta: 'Entra in US'/);
  // Your avatar looks at the lit thing.
  assert.match(intro, /look: s\.look, size: s\.g/);
  assert.doesNotMatch(intro, /Cupido/, 'the system is called US');
  const code = intro.split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code, /\bla stai pensando\b|\bmandale\b|\bprimo\b|\bprima\b/i, 'no guess about who the other person is');
  // Nothing is done for you, and nothing asked twice: avatar and colour belong to the setup, the position to the distance.
  assert.doesNotMatch(intro, /isola\?\.\(true|sendWebPushEvent|usNavHeartTap|set_my_color|set_my_character_shape|UsAvatarEditor|UsLocation/);
  // What the four stops leave out has its line in US vi ricorda.
  assert.match(read('us-ricorda.js'), /\['lasciato', 'comestai', 'gesti', \.\.\.\(native\(\) \? \['widget'\] : \[\]\), 'noi', 'mese'\]/);
});

test('intro: only the first entry starts it, on this phone, and the Profilo starts it again', () => {
  const onboarding = read('onboarding.js');
  assert.match(onboarding, /const firstEntry=!silent&&mode!=='device';/);
  // Patch 1.7.2: the first entry also asks notifications and position, in the intro.
  assert.match(onboarding, /if\(firstEntry\)setTimeout\(\(\)=>window\.UsIntro\?\.start\?\.\(\{firstRun:true\}\)/);
  assert.doesNotMatch(onboarding, /playIntro|usSetupIntro/, 'the two circles are gone');
  assert.match(intro, /`us:intro:v3:\$\{w\.usProfile\?\.id \|\| ''\}`/);
  assert.match(intro, /if \(!force && store\.get\(SEEN\(which\)\)\) return false;/);
  assert.match(read('index.html'), /data-us-setting="intro"[\s\S]{0,260}Rivedi l’intro/);
  assert.match(read('settings.js'), /if\(name==='intro'\)\{window\.usSettingsReturn\?\.\(\);return window\.UsIntro\?\.start\?\.\(\{force:true\}\);\}/);
});

test('intro: nothing else talks over it; reduced motion keeps it still', () => {
  assert.match(read('us-ricorda.js'), /muted \|\| w\.UsIntro\?\.active\?\.\(\)\) return;/);
  // The island waits for the intro's end (us:intro-done) instead of retrying under it.
  assert.match(read('personaggi.js'), /if \(w\.UsIntro\?\.active\?\.\(\)\) return;/);
  const css = read('struttura.css');
  assert.match(css, /html\.us-intro-open \.us-fumetto\{visibility:hidden\}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\.us-intro,\.us-intro-hole,\.us-intro-guide,\.us-intro-bubble,\.us-intro-other\{transition:none!important\}/);
  assert.match(css, /\.us-intro-skip\{min-height:44px;/);
  assert.match(css, /\.us-intro-next\{min-height:44px;/);
});

test('intro: who already has US gets it once with the update, on Oggi, by itself', async (t) => {
  assert.match(intro, /function autoStart\(\)/);
  assert.match(intro, /const automated = \(\) => Boolean\(w\.navigator\?\.webdriver\) && !w\.__usIntroAuto;/);
  const chromium = loadChromium();
  if (!chromium) return t.skip('Playwright unavailable');
  const { start, qaFixture } = require('./helpers/countdown-browser');
  const { FAKE_SUPABASE } = require('./helpers/oggi-browser');
  const h = await start();
  try {
    const ctx = await h.browser.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Europe/Rome', serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => { const u = route.request().url(); if (u.startsWith(h.base)) return route.continue(); if (/supabase-js/.test(u)) return route.fulfill({ contentType: 'text/javascript', body: FAKE_SUPABASE }); return route.abort(); });
    await page.addInitScript(qaFixture, { style: 'editorial', mode: 'days', unlocked: true, missing: false, started: '2022-06-23', active: 'custom' });
    await page.addInitScript(() => { window.__usIntroAuto = true; });
    await page.goto(`${h.base}/?us-dev=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.UsIntro?.active(), null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => document.getElementById('usIntro').dataset.step), 'domanda');
    await page.click('[data-intro-skip]');
    // Back to the app later (the fixture wipes storage on reload, so the return is simulated): it does not come back.
    assert.equal(await page.evaluate(() => window.UsIntro.seen()), true);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(4500);
    assert.equal(await page.evaluate(() => window.UsIntro.active()), false);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('intro: in the real app it walks its stops and is not shown twice', async (t) => {
  const chromium = loadChromium();
  if (!chromium) return t.skip('Playwright unavailable');
  const { start, pageFor } = require('./helpers/countdown-browser');
  const h = await start();
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    assert.equal(await page.evaluate(() => window.UsIntro.start()), true);
    const seen = [];
    for (let i = 0; i < 12 && await page.evaluate(() => window.UsIntro.active()); i++) {
      await page.waitForTimeout(250);
      seen.push(await page.evaluate(() => document.getElementById('usIntro').dataset.step));
      const inside = await page.evaluate(() => { const b = document.querySelector('[data-intro-bubble]').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; });
      assert.ok(inside, `bubble on screen at ${seen[i]}`);
      await page.click('[data-intro-next]');
    }
    // The notifications only in the first intro after the first access.
    assert.deepEqual(seen, ['domanda', 'tipenso', 'profilo']);
    assert.deepEqual(await page.evaluate(() => ({ active: window.UsIntro.active(), seen: window.UsIntro.seen(), again: window.UsIntro.start() })), { active: false, seen: true, again: false });
    // «Salta» closes it at once.
    assert.equal(await page.evaluate(() => window.UsIntro.start({ force: true })), true);
    await page.click('[data-intro-skip]');
    assert.equal(await page.evaluate(() => window.UsIntro.active()), false);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

// Patch 1.7.2: after the first access the intro asks the notifications, only while they are off,
// with «Non ora» for that stop alone. The position is asked by the distance, not here (22/12/2026).
test('intro (patch 1.7.2): the notifications in the first intro, only while they are off', async (t) => {
  const chromium = loadChromium();
  if (!chromium) return t.skip('Playwright unavailable');
  const { start, pageFor } = require('./helpers/countdown-browser');
  const h = await start();
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.evaluate(() => {
      window.__asked = [];
      window.UsNotifications = { ...window.UsNotifications, supported: () => true, getState: async () => ({ kind: 'inactive' }), enable: async () => { window.__asked.push('push'); return { ok: true }; } };
    });
    assert.equal(await page.evaluate(() => window.UsIntro.start({ firstRun: true })), true);
    const seen = [];
    for (let i = 0; i < 16 && await page.evaluate(() => window.UsIntro.active()); i++) {
      await page.waitForTimeout(250);
      const [step, next, skip] = await page.evaluate(() => [document.getElementById('usIntro').dataset.step, document.querySelector('[data-intro-next]').textContent, document.querySelector('[data-intro-skip]').textContent]);
      seen.push(step);
      if (step === 'notifiche') { assert.equal(next, 'Attiva le notifiche'); assert.equal(skip, 'Non ora'); await page.click('[data-intro-next]'); continue; }
      assert.equal(skip, 'Salta');
      await page.click('[data-intro-next]');
    }
    assert.deepEqual(seen, ['domanda', 'tipenso', 'notifiche', 'profilo']);
    assert.deepEqual(await page.evaluate(() => window.__asked), ['push'], '«Attiva» asks the phone');
    assert.equal(await page.evaluate(() => window.UsLocation.isSharing()), false);
    // Again with the notifications on: no stop for them.
    await page.evaluate(() => { window.UsNotifications.getState = async () => ({ kind: 'active' }); });
    assert.equal(await page.evaluate(() => window.UsIntro.start({ force: true, firstRun: true })), true);
    const again = [];
    for (let i = 0; i < 16 && await page.evaluate(() => window.UsIntro.active()); i++) {
      await page.waitForTimeout(250);
      again.push(await page.evaluate(() => document.getElementById('usIntro').dataset.step));
      await page.click('[data-intro-next]');
    }
    assert.deepEqual(again, ['domanda', 'tipenso', 'profilo']);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

// App Review 5.1.1(iv), 23/12/2026.
test('intro on iPhone: the notifications with «Continua» only, then the system asks', async (t) => {
  const chromium = loadChromium();
  if (!chromium) return t.skip('Playwright unavailable');
  const { start, pageFor } = require('./helpers/countdown-browser');
  const h = await start();
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.evaluate(() => {
      window.__asked = 0;
      window.UsPlatform = { ...window.UsPlatform, platformName: 'ios', asksPlainly: true };
      window.UsNotifications = { ...window.UsNotifications, supported: () => true, getState: async () => ({ kind: 'inactive' }), enable: async () => { window.__asked += 1; return { ok: false, kind: 'denied' }; } };
    });
    assert.equal(await page.evaluate(() => window.UsIntro.start({ firstRun: true })), true);
    for (let i = 0; i < 16 && await page.evaluate(() => document.getElementById('usIntro').dataset.step) !== 'notifiche'; i++) { await page.waitForTimeout(250); await page.click('[data-intro-next]'); await page.waitForTimeout(100); }
    assert.equal(await page.locator('[data-intro-next]').innerText(), 'Continua');
    assert.equal(await page.locator('[data-intro-skip]').isHidden(), true);
    assert.doesNotMatch(await page.locator('#usIntroSay').innerText(), /Attiva/);
    if (process.env.US_SHOTS) await page.waitForTimeout(900).then(() => page.screenshot({ path: `${process.env.US_SHOTS}/iphone-intro.png` }));
    await page.click('[data-intro-next]');
    assert.equal(await page.evaluate(() => window.__asked), 1);
    await page.waitForFunction(() => document.getElementById('usIntro').dataset.step === 'profilo');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('intro: never over the opening, and the page holds its endless animations', () => {
  assert.match(intro, /!d\.documentElement\.classList\.contains\('us-launch-play'\)/);
  assert.match(read('struttura.css'), /html\.us-intro-open \.app \*,html\.us-intro-open \.app \*::before,html\.us-intro-open \.app \*::after\{animation-play-state:paused!important\}/);
});

test('Gioca tour (13/12/2026): the first time Gioca opens after the intro, the games, the tokens and Play Us; never twice', async (t) => {
  const chromium = loadChromium();
  if (!chromium) return t.skip('Playwright unavailable');
  const { start, pageFor } = require('./helpers/countdown-browser');
  const h = await start();
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.evaluate(async () => {
      window.__usIntroAuto = true;
      // A day of Play Us still to play: its card on top of Gioca.
      window.__QA.rpc.play_us_today = async () => ({ data: { can_invite: true, session: null, server_now: new Date().toISOString() }, error: null });
      await window.UsPlayUs?.refresh?.();
    });
    // Before the intro, Gioca says nothing.
    await page.evaluate(() => window.go('quiz', { nav: true }));
    await page.waitForTimeout(2000);
    assert.equal(await page.evaluate(() => window.UsIntro.active()), false);
    await page.evaluate(() => { window.go('home', { nav: true }); localStorage.setItem(`us:intro:v3:${window.usProfile.id}`, '1'); });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.go('quiz', { nav: true }));
    await page.waitForFunction(() => window.UsIntro.active(), null, { timeout: 6000 });
    const seen = [];
    for (let i = 0; i < 5 && await page.evaluate(() => window.UsIntro.active()); i++) {
      const step = await page.evaluate(() => document.getElementById('usIntro').dataset.step);
      seen.push(step);
      // The page scrolls the thing into the middle (founder, 13/12/2026): the light and the words on screen.
      await page.waitForTimeout(1100);
      const where = await page.evaluate(() => { const h = document.querySelector('[data-intro-hole]').getBoundingClientRect(), b = document.querySelector('[data-intro-bubble]').getBoundingClientRect(); return { top: h.top, bottom: h.bottom, bt: b.top, bb: b.bottom, vh: innerHeight }; });
      assert.ok(where.top >= -12 && where.bottom <= where.vh + 12, `${step}: the light is on screen ${JSON.stringify(where)}`);
      assert.ok(where.bt >= 0 && where.bb <= where.vh, `${step}: the words are on screen ${JSON.stringify(where)}`);
      await page.click('[data-intro-next]');
      // A stop whose thing is missing is waited for a moment, then left out.
      await page.waitForFunction((was) => !window.UsIntro.active() || document.getElementById('usIntro').dataset.step !== was, step, { timeout: 4000 });
    }
    // The test couple's hub has no balance (no wallet in the fake server): that stop is left out.
    // Play Us sits above the games: its stop scrolls back up.
    assert.deepEqual(seen, ['giochi', 'playus']);
    // at the end the page is back where it was
    await page.waitForTimeout(900);
    assert.ok(await page.evaluate(() => window.scrollY < 40), 'back at the top');
    assert.equal(await page.evaluate(() => window.UsIntro.seen('gioca')), true);
    await page.evaluate(() => window.go('home', { nav: true }));
    await page.waitForTimeout(400);
    await page.evaluate(() => window.go('quiz', { nav: true }));
    await page.waitForTimeout(2000);
    assert.equal(await page.evaluate(() => window.UsIntro.active()), false, 'once');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
