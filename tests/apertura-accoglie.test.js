// L'apertura (patch 1.7.2, founder 22/12/2026: «abbiamo ancora il problema con l'apertura non
// fluida»; it replaces L'apertura che accoglie): at a cold start of the installed app the white
// letters of the splash hold still while the app loads (UsAppReady: 0.3 s at least, 3.2 s at
// most), then one movement: the logo flies into its place at the top and Oggi is there.
// Back after more than an hour: «Eccoti».
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start, pageFor } = require('./helpers/countdown-browser');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('index.html');
const launchScript = () => {
  const at = html.indexOf('<div class="us-launch-intro"');
  const from = html.indexOf('<script>', at) + 8;
  return html.slice(from, html.indexOf('</script>', from));
};

test('the opening: markup, one movement, the timings and the way out', () => {
  assert.match(html, /<div class="us-launch-intro" id="usLaunchIntro" aria-hidden="true"><span class="bg"><\/span><span class="puck"><span class="mark"><\/span><span class="logo"><\/span><\/span><span class="wait" translate="no"><\/span><\/div>/);
  const js = launchScript();
  assert.match(js, /if \(!intro \|\| \(!native && !standalone\)\) \{ intro\?\.remove\(\); return; \}/);
  assert.match(js, /const MIN_MS = 300, MAX_MS = 3200, FLY_MS = 540;/);
  assert.match(html, /\.us-launch-intro \.logo\{[^}]*url\("\/assets\/derived\/brand\/us-launch-letters-v3\.png"\)/);
  // The white letters turn, on the way, into the symbol of the lunetta (its same picture).
  assert.match(html, /\.us-launch-intro \.mark\{[^}]*url\("\/assets\/derived\/runtime\/us-symbol-256-v1\.png"\)/);
  assert.match(html, /<img class="us-top-brand-art" src="\/assets\/derived\/runtime\/us-symbol-256-v1\.png"/);
  assert.match(read('service-worker.js'), /versioned\("\/assets\/derived\/brand\/us-launch-letters-v3\.png"\)/);
  assert.match(js, /Promise\.race\(\[Promise\.all\(\[ready, wait\(min\)\]\), wait\(MAX_MS\)\]\)/);
  assert.match(js, /Promise\.resolve\(w\.UsAppReady\?\.whenReady\)/);
  assert.match(js, /good = last && now - last < 36 \? good \+ 1 : 0;/);
  for (const how of ['volo', 'calmo', 'dissolvenza']) assert.match(js, new RegExp(`'${how}'`));
  // The safety net always takes the overlay away, and a throw ends it at once.
  assert.match(js, /setTimeout\(\(\) => \{ if \(!over\) late = true; done\(\); \}, MAX_MS \+ 1600\);/);
  assert.match(js, /try \{ play\(\); \} catch \(_\) \{ done\(\); \}/);
  assert.match(js, /\}\)\.then\(done, done\);/);
  assert.doesNotMatch(js, /innerHTML|launch-duo|launch-hello|canvas/);
  // Only transform and opacity.
  assert.doesNotMatch(html.slice(html.indexOf('<style id="usLaunchIntroStyle">'), html.indexOf('</script>', html.indexOf('<div class="us-launch-intro"'))), /filter\s*:/);
  assert.match(js, /if \(native\) w\.UsFeedback\?\.landing\?\.\(\);/);
});

test('the opening keeps nothing about the two of you any more; what it kept leaves the phone', () => {
  const p = read('personaggi.js');
  assert.match(p, /\['us:launch-duo:v1', 'us:launch-duo-png:v1', 'us:launch-hello:v1'\]\.forEach\(\(key\) => w\.localStorage\?\.removeItem\(key\)\)/);
  assert.doesNotMatch(p, /setItem\('us:launch/);
  assert.match(read('app.js'), /'us:launch-duo:v1',\n    'us:launch-duo-png:v1',\n    'us:launch-hello:v1',\n    'us:resume:v1'\n  \];/);
  const en = require('../i18n-en.js');
  for (const key of ['Un attimo, vi preparo la giornata', 'Eccoti, {name}']) assert.ok(en[key], key);
  // Never «Bentornato»: it has a gender.
  assert.doesNotMatch(p + launchScript(), /Bentornat/);
});

// The real app, installed (display-mode: standalone), with the moment it is ready
// decided by the test: a frozen UsAppReady the page cannot replace.
async function launch(h, { readyAt = 2600, reason = 'oggi', reduced = false, hideLogo = false, coverTop = false, throwAnimate = false, rejectReady = false } = {}) {
  // US vi ricorda opens the lunetta at its hour of the day (on CI, around the
  // morning in Rome): kept quiet, the lunetta is only the opening's.
  const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844, reduced, ricordaHour: 3 });
  await page.addInitScript((o) => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q === '(display-mode: standalone)' ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : real(q));
    const log = window.__launch = { calls: [], playAt: 0, removedAt: 0, flyEnd: null, readyAt: 0, how: '' };
    window.addEventListener('us:launch-done', (e) => { log.how = e.detail.how; });
    let open;
    const whenReady = o.rejectReady ? Promise.reject(new Error('not ready')) : new Promise((resolve) => { open = resolve; });
    whenReady.catch(() => {});
    if (!o.rejectReady && o.readyAt >= 0) setTimeout(() => { log.readyAt = performance.now(); open({ reason: o.reason, at: log.readyAt }); }, o.readyAt);
    Object.defineProperty(window, 'UsAppReady', { value: Object.freeze({ mark() {}, whenReady, ready: false, detail: null }), writable: false, configurable: false });
    if (o.hideLogo) document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.us-top-brand{display:none!important}'; document.head.appendChild(s); });
    // A sheet over the top (as the Novità after an update): the logo flies there all the same.
    if (o.coverTop) document.addEventListener('DOMContentLoaded', () => { const c = document.createElement('div'); c.id = 'testCover'; c.style.cssText = 'position:fixed;left:0;right:0;top:0;height:120px;z-index:2147482000;background:transparent'; document.body.appendChild(c); });
    const animate = Element.prototype.animate;
    const box = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && { x: r.left, y: r.top, w: r.width, h: r.height }; };
    Element.prototype.animate = function (frames, opts) {
      const mine = Boolean(this.closest?.('#usLaunchIntro'));
      if (o.throwAnimate && mine) throw new Error('animate broke');
      const a = animate.call(this, frames, opts);
      if (mine) {
        const who = this.id || String(this.className);
        log.calls.push({ at: performance.now(), who, duration: opts?.duration, props: [...new Set(frames.flatMap(Object.keys))].filter((k) => !['offset', 'easing', 'composite'].includes(k)) });
        if (who === 'puck') a.finished.then(() => { log.flyEnd = { puck: box('#usLaunchIntro .puck'), logo: box('.us-top-brand-art') }; }, () => {});
      }
      return a;
    };
    let seen = false;
    new MutationObserver(() => {
      const intro = document.getElementById('usLaunchIntro');
      if (intro) seen = true;
      if (!log.playAt && document.documentElement.classList.contains('us-launch-play')) log.playAt = performance.now();
      if (seen && !intro && !log.removedAt) log.removedAt = performance.now();
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  }, { readyAt, reason, hideLogo, coverTop, throwAnimate, rejectReady });
  await page.reload({ waitUntil: 'commit' });
  return { page, ctx, errors };
}
const gone = (page, timeout = 6000) => page.waitForFunction(() => window.__launch?.removedAt && !document.documentElement.classList.contains('us-launch-play'), null, { timeout });
const log = (page) => page.evaluate(() => window.__launch);
const exitOf = (l) => l.calls.find((c) => c.who === 'puck' || c.who === 'usLaunchIntro');
const landed = (l) => { for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(l.flyEnd.puck[k] - l.flyEnd.logo[k]) < 1, `${k}: ${JSON.stringify(l.flyEnd)}`); };

test('in the installed app: the logo holds still until the app is ready, then flies exactly into its place', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await launch(h, { readyAt: 1500 });
    await gone(page);
    const l = await log(page);
    assert.equal(l.how, 'volo');
    assert.ok(l.calls.every((c) => c.at >= l.readyAt - 5), 'nothing moves before the app is ready');
    assert.deepEqual([...new Set(l.calls.flatMap((c) => c.props))].sort(), ['opacity', 'transform']);
    const fly = exitOf(l);
    // Timers on a loaded machine run late: never before the app is ready, soon after.
    assert.ok(fly.at - l.readyAt < 600, `soon after it is ready (${Math.round(fly.at - l.readyAt)} ms)`);
    assert.ok(l.removedAt - fly.at >= 500 && l.removedAt - fly.at < 940, `about 540 ms (${Math.round(l.removedAt - fly.at)})`);
    landed(l);
    // Then the real one is there, and the island under it is closed.
    assert.deepEqual(await page.evaluate(() => [getComputedStyle(document.querySelector('.us-top-brand')).visibility, getComputedStyle(document.getElementById('usIsola')).visibility, document.getElementById('usIsola').getAttribute('aria-expanded')]), ['visible', 'visible', 'false']);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

test('the opening waits for the app: at least 0.3 s, at most 3.2 s, and always goes away', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    {
      const { page, ctx, errors } = await launch(h, { readyAt: 0 });
      await gone(page);
      const l = await log(page);
      const exit = exitOf(l).at - l.playAt;
      // A page busy loading can only make the timer late, never past the cap.
      assert.ok(exit >= 290 && exit < 3300, `the minimum (${Math.round(exit)} ms)`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    // Never ready: a kind word, and it stops at 3.2 s anyway.
    {
      const { page, ctx, errors } = await launch(h, { readyAt: -1 });
      await page.waitForFunction(() => document.querySelector('#usLaunchIntro .wait')?.textContent === 'Un attimo, vi preparo la giornata', null, { timeout: 4000 });
      await gone(page);
      const l = await log(page);
      const exit = exitOf(l).at - l.playAt;
      assert.ok(exit >= 3190 && exit < 4000, `the maximum (${Math.round(exit)} ms)`);
      assert.ok(l.removedAt - l.playAt < 4850, 'gone within the safety net');
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    // Something breaks (the ready promise fails, an animation throws): the overlay still goes.
    for (const broken of [{ rejectReady: true }, { throwAnimate: true }]) {
      const { page, ctx } = await launch(h, broken);
      await gone(page, 5500);
      await ctx.close();
    }
  } finally {
    await h.close();
  }
});

test('a sheet over the top changes nothing; the login, the lock or no logo: a plain fade; Riduci movimento too', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    {
      const { page, ctx, errors } = await launch(h, { readyAt: 900, coverTop: true });
      await gone(page);
      const l = await log(page);
      assert.equal(l.how, 'volo');
      landed(l);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    for (const [options, how] of [[{ hideLogo: true }, 'dissolvenza'], [{ reason: 'auth' }, 'dissolvenza'], [{ reason: 'lock' }, 'dissolvenza'], [{ reduced: true }, 'calmo']]) {
      const { page, ctx, errors } = await launch(h, { readyAt: 900, ...options });
      await gone(page);
      const l = await log(page);
      assert.equal(l.how, how, JSON.stringify(options));
      assert.deepEqual(l.calls.map((c) => [c.who, c.duration]), [['usLaunchIntro', 300]]);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally {
    await h.close();
  }
});

test('back after more than an hour: «Eccoti» in the island, then as it was', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.waitForFunction(() => !document.getElementById('usIsola').hidden, null, { timeout: 10000 });
    await page.evaluate(() => window.UsAngolo.isola(false));
    const away = (ms) => page.evaluate((gap) => {
      let hidden = false;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      hidden = true; document.dispatchEvent(new Event('visibilitychange'));
      const real = Date.now.bind(Date), shift = gap;
      Date.now = () => real() + shift;
      hidden = false; document.dispatchEvent(new Event('visibilitychange'));
      Date.now = real;
    }, ms);
    const title = () => page.evaluate(() => ({ open: document.getElementById('usIsola').getAttribute('aria-expanded'), b: document.querySelector('#usIsola .us-isola-words b').textContent }));
    // Under an hour: nothing.
    await away(20 * 60000);
    await page.waitForTimeout(900);
    assert.deepEqual(await title(), { open: 'false', b: 'Il vostro angolo' });
    // More than an hour: the island says hello, then closes as it was.
    await away(2 * 3600000);
    await page.waitForFunction(() => document.querySelector('#usIsola .us-isola-words b').textContent === 'Eccoti, Francesco', null, { timeout: 3000 });
    assert.equal((await title()).open, 'true');
    await page.waitForFunction(() => document.getElementById('usIsola').getAttribute('aria-expanded') === 'false', null, { timeout: 5000 });
    assert.equal((await title()).b, 'Il vostro angolo');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});

test('what can wait waits for the opening to be gone (Play Us)', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(html, /const whenShown = whenReady\.then\(\(\) => new Promise\(\(resolve\) => \{/);
  assert.match(html, /w\.UsAppReady = Object\.freeze\(\{ mark, whenReady, whenShown,/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'play-us.js'), 'utf8'), /Promise\.resolve\(w\.UsAppReady\?\.whenShown \|\| w\.UsAppReady\?\.whenReady\)\.then\(go, go\)/);
});
