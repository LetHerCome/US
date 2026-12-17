// L'intro di US con gli avatar (tavola approved 13/12/2026): seven stops on Oggi, under a minute,
// once per person (everyone again with the 1.7.0); «Salta» always; «Rivedi l'intro» in the Profilo.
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

test('intro: the seven stops of the tavola, both avatars acting, neutral words', () => {
  const ids = [...intro.matchAll(/\{ id: '([a-z]+)'/g)].map((m) => m[1]);
  // «crea» only for whoever never made their avatar; Trovami and the gestures only where the build has them.
  assert.deepEqual(ids, ['crea', 'ciao', 'domanda', 'tipenso', 'trovami', 'notifiche', 'posizione', 'lasciato', 'gesti', 'comestai', 'widget', 'profilo', 'giochi', 'gettoni', 'playus']);
  // Lasciato per te and the widgets (founder, 13/12/2026); the widgets only in the app.
  assert.match(intro, /id: 'lasciato', target: \(\) => firstVisible\('#leftForYouPartnerEntry'\)/);
  assert.match(intro, /\.\.\.\(nativeApp\(\) \? \[\{ id: 'widget'/);
  // Gioca has its own short tour, the first time it opens, after the intro: Play Us told there.
  assert.match(intro, /const SEEN = \(tour = 'oggi'\) => \(tour === 'gioca' \? `us:intro:gioca:v1:/);
  assert.match(intro, /if \(!store\.get\(SEEN\(\)\) \|\| store\.get\(SEEN\('gioca'\)\) \|\| !paired\(\)\) return;/);
  assert.match(intro, /other: 'Ti batto io, vedrai\.', otherExpr: 'occhiolino', cta: 'Giochiamo'/);
  assert.match(intro, /const trovamiOn = \(\) => Boolean\(w\.UsTrovami \|\| w\.UsToccatevi\);/);
  assert.match(intro, /const tabSwipeOn = \(\) => d\.documentElement\?\.dataset\?\.usTabSwipe === 'on';/);
  assert.match(intro, /const pinchOn = \(\) => Boolean\(w\.UsPinch\);/);
  // The other person's lines tell only what is true: the question as it stands, their Come stai.
  assert.match(intro, /ritual\(\) === 'invited' \? 'Io ho già risposto…'/);
  assert.match(intro, /theirMood\(\) \? 'Guarda la mia faccia: oggi sto così\.' : 'Io te lo dico dopo\.'/);
  assert.match(intro, /other: 'Arrivato ♡', otherExpr: 'innamorato'/);
  assert.match(intro, /other: 'Ti trovo io!', otherExpr: 'sorpreso'/);
  // The end: the two side by side, the kiss, «Entra in US»; the rest told by US vi ricorda.
  assert.match(intro, /expr: 'bacio', otherExpr: 'bacio', duo: true/);
  assert.match(intro, /Il resto te lo racconto io, una cosa al giorno\.', cta: 'Entra in US'/);
  // Your avatar looks at the lit thing.
  assert.match(intro, /look: s\.look, size: s\.g/);
  assert.doesNotMatch(intro, /Cupido/, 'the system is called US');
  assert.doesNotMatch(intro, /\bla stai pensando\b|\bmandale\b|\bprimo\b|\bprima\b(?! del giro)/i, 'no guess about who the other person is');
  // Nothing is done for you: the intro never opens the island nor sends anything.
  assert.doesNotMatch(intro, /isola\?\.\(true|sendWebPushEvent|usNavHeartTap/);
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
    // The test couple never made a character: the update starts from «crea».
    assert.equal(await page.evaluate(() => document.getElementById('usIntro').dataset.step), 'crea');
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

test('intro: in the real app it walks the nine stops and is not shown twice', async (t) => {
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
    // Nobody in the test couple made a character yet: first «crea», then the tour (Trovami and the
    // gestures are in this build; the widget only in the app).
    assert.deepEqual(seen, ['crea', 'ciao', 'domanda', 'tipenso', 'trovami', 'lasciato', 'gesti', 'comestai', 'profilo']);
    assert.deepEqual(await page.evaluate(() => ({ active: window.UsIntro.active(), seen: window.UsIntro.seen(), again: window.UsIntro.start() })), { active: false, seen: true, again: false });
    // «Salta» closes it at once.
    assert.equal(await page.evaluate(() => window.UsIntro.start({ force: true })), true);
    await page.click('[data-intro-skip]');
    assert.equal(await page.evaluate(() => window.UsIntro.active()), false);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

// Founder, 27/11/2026: who has US from before (the update) never made a character. Before the tour
// they make it: the five shapes and the colours, the other person's taken; the guardaroba stays in
// the angolo. Who already made it goes straight to the tour.
// Patch 1.7.2 (tavola approvata il 17/12/2026): after the first access the intro asks the
// notifications and the position, each only while it is off, with «Non ora» for that stop alone.
test('intro (patch 1.7.2): notifications and position in the first intro, only what is still off', async (t) => {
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
      if (step === 'posizione') {
        assert.equal(next, 'Attiva la posizione'); assert.equal(skip, 'Non ora');
        assert.match(await page.evaluate(() => document.getElementById('usIntroSay').textContent), /posizione approssimativa di questo telefono, solo ad app aperta\. .+ vede solo la distanza, mai dove sei\. Puoi smettere quando vuoi\./);
        await page.click('[data-intro-skip]'); continue;
      }
      assert.equal(skip, 'Salta');
      await page.click('[data-intro-next]');
    }
    assert.deepEqual(seen, ['crea', 'ciao', 'domanda', 'tipenso', 'trovami', 'notifiche', 'posizione', 'lasciato', 'gesti', 'comestai', 'profilo']);
    assert.deepEqual(await page.evaluate(() => window.__asked), ['push'], '«Attiva» asks the phone; «Non ora» asks nothing');
    assert.equal(await page.evaluate(() => window.UsLocation.isSharing()), false);
    // Again with the notifications on and the distance shared: neither stop.
    await page.evaluate(() => { window.UsNotifications.getState = async () => ({ kind: 'active' }); window.UsLocation.start(); });
    assert.equal(await page.evaluate(() => window.UsIntro.start({ force: true, firstRun: true })), true);
    const again = [];
    for (let i = 0; i < 16 && await page.evaluate(() => window.UsIntro.active()); i++) {
      await page.waitForTimeout(250);
      again.push(await page.evaluate(() => document.getElementById('usIntro').dataset.step));
      await page.click('[data-intro-next]');
    }
    assert.ok(!again.includes('notifiche') && !again.includes('posizione'), again.join());
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('intro: «crea» before the tour, shapes and colours only, saved with the usual rules', () => {
  // A shape or a colour picked at the first opening counts, also before the couple is read again.
  // Gli avatar (11/12/2026): on a server with the avatar column, «made» means an avatar built;
  // on an older one, a shape or a colour (also before the couple is read again).
  assert.ok(intro.includes("const avatarsOn = () => Boolean(w.UsAvatarEditor && P()?.hasAvatar && mine() && 'character_avatar' in mine());"));
  assert.ok(intro.includes('const made = () => (avatarsOn() ? P().hasAvatar(me()) : Boolean(mine()?.character_shape || mine()?.person_color || w.usProfile?.character_shape || w.usProfile?.person_color));'));
  // With avatars the maker is one button that opens the editor, instead of the shapes.
  assert.match(intro, /data-intro-avatar>\$\{character\(role, \{ size: 48 \}\)\}<span><b>\$\{P\(\)\.hasAvatar\(role\) \? 'Il tuo avatar' : 'Componi il tuo avatar'\}<\/b>/);
  assert.match(intro, /w\.UsAvatarEditor\?\.open\(\{ mode: P\(\)\?\.hasAvatar\?\.\(me\(\)\) \? 'edit' : 'first'/);
  assert.match(intro, /const maker = canMake\(\) && \(force \|\| !made\(\)\);/);
  assert.match(intro, /save\('set_my_character_shape', \{ p_shape: shape \}\)/);
  assert.match(intro, /save\('set_my_color', \{ p_color: colour \}\)/);
  assert.doesNotMatch(intro, /set_my_character_look|LOOK_HEAD|LOOK_FACE/, 'no guardaroba in the intro');
  assert.match(intro, /Gli accessori arrivano dopo: li sbloccate insieme, nel vostro angolo\./);
  assert.match(read('struttura.css'), /\.us-intro-swatch\{display:grid;place-items:center;width:100%;height:44px;/, 'each colour 44px tall (two rows of four on a narrow bubble, controllo-oggi-personaggi.test.js)');
});

test('intro: in the real app you make your character, then the tour; once made, no «crea»', async (t) => {
  const chromium = loadChromium();
  if (!chromium) return t.skip('Playwright unavailable');
  const { start, pageFor } = require('./helpers/countdown-browser');
  const h = await start();
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.evaluate(() => {
      const qa = window.__QA; qa.calls = [];
      const self = () => qa.tables.profiles.find((p) => p.id === qa.me);
      qa.rpc.set_my_character_shape = async (a) => { qa.calls.push(['shape', a.p_shape]); self().character_shape = a.p_shape; return { data: { shape: a.p_shape }, error: null }; };
      qa.rpc.set_my_color = async (a) => { qa.calls.push(['color', a.p_color]); self().person_color = a.p_color; return { data: { color: a.p_color }, error: null }; };
    });
    assert.equal(await page.evaluate(() => window.UsIntro.start()), true);
    await page.waitForTimeout(300);
    const first = await page.evaluate(() => {
      const r = document.getElementById('usIntro'), b = r.querySelector('[data-intro-bubble]').getBoundingClientRect();
      return { step: r.dataset.step, shapes: r.querySelectorAll('[data-intro-shape]').length, pressed: r.querySelector('[data-intro-shape][aria-pressed="true"]')?.dataset.introShape, taken: [...r.querySelectorAll('[data-intro-colour]:disabled')].map((x) => x.dataset.introColour), inside: b.top >= 0 && b.bottom <= innerHeight, wardrobe: r.querySelectorAll('[data-us-look]').length };
    });
    assert.deepEqual(first, { step: 'crea', shapes: 5, pressed: 'palla', taken: ['lilla'], inside: true, wardrobe: 0 });
    await page.click('[data-intro-shape="nuvola"]');
    await page.click('[data-intro-colour="blu"]');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => {
      const r = document.getElementById('usIntro');
      return { calls: window.__QA.calls, pressed: r.querySelector('[data-intro-shape][aria-pressed="true"]')?.dataset.introShape, colour: r.querySelector('[data-intro-colour][aria-pressed="true"]')?.dataset.introColour, guide: (() => { const t = document.createElement('div'); t.innerHTML = window.UsPersonaggi.character('francesco', { size: 78, reaction: '', expr: 'felice', look: [0.3, 0], shape: 'nuvola' }); const norm = (x) => x.replace(/uav[0-9a-z]+/g, 'U'); return norm(r.querySelector('[data-intro-guide]').innerHTML) === norm(t.innerHTML); })(), tu: ['#6f9bff', '#8faad6'].includes(getComputedStyle(document.documentElement).getPropertyValue('--us-rosa').trim().toLowerCase()) };
    });
    assert.deepEqual(after, { calls: [['shape', 'nuvola'], ['color', 'blu']], pressed: 'nuvola', colour: 'blu', guide: true, tu: true });
    await page.click('[data-intro-next]');
    assert.equal(await page.evaluate(() => document.getElementById('usIntro').dataset.step), 'ciao');
    await page.click('[data-intro-skip]');
    // Made now: the next first time (another phone) starts from «ciao».
    await page.evaluate(async () => { await window.UsCoupleContext?.hydrate?.(); localStorage.removeItem(`us:intro:v3:${window.usProfile.id}`); });
    assert.equal(await page.evaluate(() => window.UsIntro.start()), true);
    assert.equal(await page.evaluate(() => document.getElementById('usIntro').dataset.step), 'ciao');
    await page.click('[data-intro-skip]');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('intro with the avatars (13/12/2026): the held heart rings, the gestures move, the page holds its endless animations, never over the opening', () => {
  const css = read('struttura.css');
  assert.match(intro, /!d\.documentElement\.classList\.contains\('us-launch-play'\)/);
  assert.match(intro, /hole\.classList\.toggle\('is-hold', Boolean\(step\.hold\)\)/);
  assert.match(css, /\.us-intro-hole\.is-hold::before\{content:"";/);
  assert.match(css, /@keyframes us-intro-swipe\{/);
  assert.match(css, /\.us-intro-hole\.is-hold::before,\.us-intro-gestures span,\.us-intro-gestures svg\{animation:none!important\}/, 'reduced motion holds them still');
  assert.match(css, /html\.us-intro-open \.app \*,html\.us-intro-open \.app \*::before,html\.us-intro-open \.app \*::after\{animation-play-state:paused!important\}/);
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
