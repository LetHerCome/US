// Rientro (13/12/2026), in the real app (headless Chromium, fake Supabase): a load
// within 30 minutes of going to the background opens the tab you left, with its
// button lit and its content; a load after 30 minutes opens Oggi as always; going
// to the background keeps the tab.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadChromium, startServer, FAKE_SUPABASE } = require('./helpers/oggi-browser');
const { qaFixture } = require('./helpers/countdown-browser');

const PROBE = () => {
  window.__ready = [];
  window.addEventListener('us:app-ready', (event) => window.__ready.push({ ...event.detail }));
  let hidden = false;
  Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(Document.prototype, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  window.__setHidden = (value) => { hidden = value; document.dispatchEvent(new Event('visibilitychange')); };
};

async function open(t, kept) {
  const chromium = loadChromium();
  if (!chromium) { t.skip('Playwright unavailable'); return null; }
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
  await page.addInitScript(PROBE);
  if (kept) {
    await page.addInitScript(({ page: tab, agoMs }) => {
      if (sessionStorage.getItem('qa-seeded')) return;
      sessionStorage.setItem('qa-seeded', '1');
      localStorage.setItem('us:resume:v1', JSON.stringify({ at: Date.now() - agoMs, page: tab, y: 0 }));
    }, kept);
  }
  await page.goto(`${base}/?us-dev=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready.length > 0 && window.usProfile, null, { timeout: 20000 });
  return { page, errors };
}

const state = (page) => page.evaluate(() => ({
  active: document.querySelector('.page.active')?.id,
  nav: [...document.querySelectorAll('.nav button.active')].map((b) => b.dataset.page),
  resumed: window.UsForeground?.resumed ? { ...window.UsForeground.resumed } : null
}));

test('rientro: back within 30 minutes, the app opens on Ricordi with its button lit', async (t) => {
  const h = await open(t, { page: 'moments', agoMs: 4 * 60 * 1000 });
  if (!h) return;
  const s = await state(h.page);
  assert.equal(s.active, 'moments');
  assert.deepEqual(s.nav, ['moments']);
  assert.equal(s.resumed.page, 'moments');
  // Going to the background again keeps Ricordi; back on screen the note goes.
  await h.page.evaluate(() => window.__setHidden(true));
  assert.equal(JSON.parse(await h.page.evaluate(() => localStorage.getItem('us:resume:v1'))).page, 'moments');
  await h.page.evaluate(() => window.__setHidden(false));
  assert.equal(await h.page.evaluate(() => localStorage.getItem('us:resume:v1')), null);
  assert.deepEqual(h.errors, []);
});

test('rientro: after 30 minutes it is an opening: Oggi', async (t) => {
  const h = await open(t, { page: 'moments', agoMs: 31 * 60 * 1000 });
  if (!h) return;
  const s = await state(h.page);
  assert.equal(s.active, 'home');
  assert.equal(s.resumed, null);
  assert.deepEqual(h.errors, []);
});
