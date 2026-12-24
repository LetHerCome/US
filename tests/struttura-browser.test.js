// Redesign definitivo, fase 2 (23/11/2026, D6), in the real app with the fake
// Supabase: your character opens the Profilo and the arrow goes back where you
// were; the heart in the middle of the bar sends a Ti penso with one tap.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

test('your character opens the Profilo from Ricordi, and the arrow goes back to Ricordi', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    // Gli avatar (11/12/2026): your avatar from the profile (migration *_avatar_profilo), top right.
    await page.evaluate(() => { window.__QA.tables.profiles[0].character_avatar = { face: 'lui_deciso', hair: 'ricci', hairColor: 'nero', skin: 'ambra' }; return window.UsCoupleContext.hydrate(); });
    await page.waitForFunction(() => document.querySelector('.top [data-us-self] svg.us-avatar') && window.UsPersonaggi.hasAvatar('francesco') && window.UsPersonaggi.avatarOf('francesco').hair === 'ricci');
    // <html> keeps its role: painting the characters leaves the page alone.
    assert.equal(await page.evaluate(() => document.documentElement.dataset.usMe), 'francesco');
    assert.ok(await page.evaluate(() => Boolean(document.getElementById('home'))));

    await page.evaluate(() => window.go('moments', { nav: true }));
    await page.waitForSelector('#moments .us-moments-head-actions [data-us-self]:not([hidden]) svg');
    await page.click('#moments .us-moments-head-actions [data-us-self]');
    await page.waitForFunction(() => document.querySelector('.page.active')?.id === 'settings');
    assert.equal(await page.locator('#usSettingsFromLabel').innerText(), 'Ricordi');
    assert.equal(await page.locator('#usProfileShape').count(), 0, 'no shape chip');
    assert.equal(await page.locator('.us-profile-look[data-us-avatar-editor]').innerText(), 'Cambia avatar');
    assert.equal(await page.locator('#usProfileName').innerText(), 'Francesco');
    assert.ok(await page.locator('#usProfileChar svg.us-avatar').count());

    await page.click('.us-settings2-back');
    await page.waitForFunction(() => document.querySelector('.page.active')?.id === 'moments');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

test('the island opens Il vostro angolo with Sintonia in three tabs; Gioca has no daily question', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    // L'isola (founder, 25/11/2026): the first time it opens by itself; since US vi ricorda the
    // characters introduce themselves in the bubble (us-ricorda.js), within the hours they speak.
    // Wait for the couple and the island, not for the first peek: with the whole suite in
    // parallel the peek can give up (12 tries) before the level arrives; the bubble opens it anyway.
    await page.waitForFunction(() => window.usProfile?.couple_id && window.UsAngolo && window.UsRicorda && document.getElementById('usIsola'), null, { timeout: 30000 });
    // The clock is fixed only now: a line the app may already have said with the
    // real clock (it depends on the day and hour the test runs) is forgotten first.
    await page.evaluate(() => {
      window.UsAngolo.isola(false);
      const me = window.usProfile.id;
      localStorage.removeItem(`us:ricorda:v1:${me}`); localStorage.removeItem(`us:ricorda:intro:v1:${me}`);
      window.__usRicordaNow = { day: '2026-11-25', hour: 10 }; window.UsRicorda.say();
    });
    await page.waitForFunction(() => !document.getElementById('usFumetto').hidden, null, { timeout: 20000 });
    assert.equal(await page.locator('#usIsola').getAttribute('aria-expanded'), 'true', 'the first time it opens by itself');
    assert.match(await page.locator('[data-us-fumetto-text]').innerText(), /^Ciao! Da oggi ogni tanto vi ricordiamo le vostre cose/);
    await page.evaluate(() => window.UsAngolo.isola(false));
    assert.equal(await page.locator('#usFumetto').isHidden(), true, 'the bubble closes with the island');
    assert.equal(await page.locator('#home .us-angolo-entry').count(), 0, 'no characters on the photo');
    await page.click('#usIsola');
    await page.waitForFunction(() => document.getElementById('usIsola').getAttribute('aria-expanded') === 'true');
    assert.equal(await page.locator('#usIsola [data-us-isola-duo] .us-char').count(), 2, 'the two characters lean out');
    assert.match(await page.locator('#usIsola [data-us-isola-level]').innerText(), /^Livello \d+ · tocca qui$/);
    await page.click('#usIsola');
    await page.waitForFunction(() => document.getElementById('usAngolo').classList.contains('open'));
    assert.equal(await page.locator('#usIsola').getAttribute('aria-expanded'), 'false', 'the island closes as the angolo opens');
    assert.ok(await page.locator('#usAngolo #usGiocaSintonia .noi-resonance').isVisible(), 'the level is in the angolo');
    assert.ok(await page.locator('#usAngoloVoi .us-progression-rhythm').isVisible(), 'Voi: the week');
    assert.equal(await page.locator('#usAngoloPremi').isVisible(), false, 'Premi waits behind its tab');
    await page.click('#usAngoloTabPremi');
    assert.ok(await page.locator('#usAngoloPremi .us-progression-rewards-section').isVisible(), 'Premi: the rewards');
    await page.click('#usAngoloTabVoi');
    // The cards stay inside the sheet (the reward chips scroll sideways on purpose).
    const spill = await page.evaluate(() => {
      const right = document.querySelector('.us-angolo-sheet').getBoundingClientRect().right;
      return ['.noi-resonance', '.us-progression-rhythm', '.us-progression-next'].filter((sel) => document.querySelector(`#usGiocaSintonia ${sel}`)?.getBoundingClientRect().right > right + 0.5);
    });
    assert.deepEqual(spill, []);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('usAngolo').classList.contains('open'));
    await page.evaluate(() => window.openQuizHub({ nav: true }));
    await page.waitForFunction(() => document.querySelector('.page.active')?.id === 'quiz');
    await page.waitForSelector('#quizHub .us-gv2-giostra');
    assert.equal(await page.locator('#quiz .us-gv2-daily, #quiz [data-gv4-daily-slot], #usGiocaTabs').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

test('the heart in the middle of the bar sends a Ti penso with one tap, on every page', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 360, height: 740 });
    await page.evaluate(() => {
      window.__QA.rpc.send_think = async () => { window.__QA.sent = (window.__QA.sent || 0) + 1; return { data: [{ message_id: `m${window.__QA.sent}`, duplicate: false }], error: null }; };
    });
    // Between Noi and Ricordi, visible on Gioca too.
    await page.evaluate(() => window.openQuizHub({ nav: true }));
    await page.waitForFunction(() => document.querySelector('.page.active')?.id === 'quiz');
    // Trovami (13/12/2026): TalkBack and VoiceOver get their «Trovami» button right after the heart; it is not drawn.
    assert.equal(await page.$eval('#thinkButton', (b) => b.nextElementSibling?.id), 'usTrovamiA11y');
    const boxes = await page.$$eval('.us-nav > button:not(#usTrovamiA11y)', (all) => all.map((b) => [b.dataset.page || b.id, b.getBoundingClientRect().left]));
    assert.deepEqual(boxes.map(([id]) => id), ['home', 'bond', 'thinkButton', 'moments', 'quiz']);
    assert.ok(boxes.every(([, x], i) => i === 0 || x > boxes[i - 1][1]), 'left to right');
    assert.ok(await page.locator('#thinkButton').isVisible());

    await page.click('#thinkButton');
    assert.ok(await page.locator('#thinkButton.is-full').count(), 'the heart fills at the tap');
    await page.waitForFunction(() => window.__QA.sent === 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

// Passaggio a Profilo (founder, 20/12/2026: «tagliato e bruttissimo»). From Oggi the
// top bar (envelope, logo, your character) stays on Oggi for the whole slide, pinned and
// moving with it, then goes at once; the Profilo slides in whole, no block rising behind
// it. Back to Oggi the bar comes back with Oggi. Animations slowed 10x through CDP.
test('the Profilo opens with your colour from your character, and the page comes back from there', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 393, height: 852 });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Animation.enable');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.1 });
    const flood = () => page.evaluate(() => {
      const layer = document.querySelector('.us-flood');
      const disc = layer?.querySelector('.us-flood-disc');
      if (!disc || layer.dataset.on !== '1') return null;
      return { x: parseFloat(disc.style.left) + 240, y: parseFloat(disc.style.top) + 240, color: disc.style.getPropertyValue('--us-flood').trim() };
    });
    const me = await page.evaluate(() => {
      const el = document.querySelector('.app>.top [data-us-self]');
      const b = el.getBoundingClientRect();
      const css = getComputedStyle(document.documentElement);
      return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), tu: css.getPropertyValue('--us-tu').trim() };
    });
    await page.click('.app>.top [data-us-self]');
    const open = await flood();
    assert.ok(open, 'the colour is on');
    assert.equal(open.color, me.tu, 'my colour');
    assert.ok(Math.abs(open.x - me.x) <= 1 && Math.abs(open.y - me.y) <= 1, `from the character (${open.x},${open.y} vs ${me.x},${me.y})`);
    assert.equal(await page.evaluate(() => document.querySelectorAll('.us-slide-ghost,.us-slide-veil').length), 0, 'no slide');
    await page.waitForFunction(() => document.getElementById('settings').classList.contains('active') && document.querySelector('.us-flood')?.dataset.on !== '1', null, { timeout: 20000 });

    const homeColor = await page.evaluate(() => getComputedStyle(document.querySelector('.us-nav button[data-page="home"]')).getPropertyValue('--us-nav-c').trim());
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => document.querySelector('.us-flood')?.dataset.on === '1', null, { timeout: 5000 });
    const back = await flood();
    assert.equal(back.color, homeColor, 'the colour of the page it goes back to');
    assert.ok(Math.abs(back.x - me.x) <= 1 && Math.abs(back.y - me.y) <= 1, 'from where the character is');
    await page.waitForFunction(() => document.getElementById('home').classList.contains('active') && document.querySelector('.us-flood')?.dataset.on !== '1', null, { timeout: 20000 });
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

// L'apertura (20/12/2026, Xiaomi 17): the couple arriving rebuilt Gioca's hub with Oggi on
// screen, part of the longest freeze. Off Gioca the hub waits; opening Gioca paints it.
test('the couple arriving off Gioca leaves the hub for when Gioca opens', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 393, height: 852 });
    await page.waitForFunction(() => document.querySelector('#quizHub')?.firstElementChild);
    const mark = () => page.evaluate(() => { const el = document.querySelector('#quizHub').firstElementChild; el.dataset.qaOld = '1'; });
    const old = () => page.evaluate(() => Boolean(document.querySelector('#quizHub [data-qa-old]')));
    await mark();
    await page.evaluate(() => window.UsCoupleContext.hydrate());
    assert.equal(await old(), true, 'off Gioca the hub is not rebuilt');
    await page.evaluate(() => window.go('quiz', { nav: true }));
    await page.waitForFunction(() => !document.querySelector('#quizHub [data-qa-old]') && document.querySelector('#quizHub')?.firstElementChild, null, { timeout: 10000 });
    // On Gioca the couple's arrival rebuilds it at once, as before.
    await mark();
    await page.evaluate(() => window.UsCoupleContext.hydrate());
    assert.equal(await old(), false, 'on Gioca the hub follows the couple at once');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

// The rallentamenti (20/12/2026): the same drawing is not written again (a live head put back
// starts over), a page already at the top is not scrolled, Come stai measures only what changed.
test('a repaint with nothing new leaves the avatars, the scroll and the pill alone', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 393, height: 852 });
    await page.waitForFunction(() => document.querySelector('.app>.top [data-us-self]')?.firstElementChild);
    const same = await page.evaluate(() => {
      const holder = document.querySelector('.app>.top [data-us-self]');
      const before = holder.firstElementChild;
      window.dispatchEvent(new CustomEvent('us:think-updated'));
      return holder.firstElementChild === before;
    });
    assert.equal(same, true, 'the same avatar stays in place');
    const calls = await page.evaluate(() => {
      let n = 0;
      const real = window.scrollTo;
      window.scrollTo = function (...a) { n += 1; return real.apply(this, a); };
      window.go('bond', { nav: true, motionCommit: true });
      window.go('home', { nav: true, motionCommit: true });
      window.scrollTo = real;
      return n;
    });
    assert.equal(calls, 0, 'at the top already: no scrollTo');
    const scrolled = await page.evaluate(async () => {
      window.go('bond', { motionCommit: true });
      document.body.style.minHeight = '4000px';
      window.scrollTo(0, 600);
      await new Promise((r) => setTimeout(r, 50));
      window.go('home', { motionCommit: true });
      await new Promise((r) => setTimeout(r, 50));
      const y = window.scrollY;
      document.body.style.minHeight = '';
      return y;
    });
    assert.equal(scrolled, 0, 'scrolled down: back to the top');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});
