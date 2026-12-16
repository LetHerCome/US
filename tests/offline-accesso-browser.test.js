// 1.7.1 (founder, 15/12/2026): opening US without the network on a phone that was
// signed in ended on the login («Eccoti di nuovo»). An expired access token cannot be
// renewed offline: getSession answers null with a network error, but the session is
// still saved. Now the offline page says so and US comes back by itself; the login is
// only for a phone with no saved session (or a server that really says no).
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const step = (page) => page.evaluate(() => ({
  active: document.querySelector('.auth-step.active')?.id || '',
  overlay: !document.getElementById('authOverlay').classList.contains('hidden') && getComputedStyle(document.getElementById('authOverlay')).display !== 'none',
  offline: document.documentElement.classList.contains('us-auth-offline')
}));

test('offline with a saved session: the offline page, never the login; back online, Oggi', async (t) => {
  const h = await start(); if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h);
    await page.waitForFunction(() => window.usProfile && document.documentElement.classList.contains('us-auth-ready'));
    await page.evaluate(() => {
      window.__realGetSession = sb.auth.getSession;
      // supabase-js keeps its storage key on the client (sb-<project>-auth-token).
      sb.auth.storageKey = 'sb-qa-auth-token';
      window.__saved = JSON.stringify({ access_token: 'old', refresh_token: 'still-here' });
      window.usDurableAuthStorage = { ...window.usDurableAuthStorage, getItem: async (key) => (key === 'sb-qa-auth-token' ? window.__saved : null) };
      // Offline: the token cannot be renewed, the session stays saved.
      sb.auth.getSession = async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 } });
    });
    await page.evaluate(() => initCloud());
    await page.waitForFunction(() => document.querySelector('.auth-step.active')?.id === 'usAuthOffline');
    assert.deepEqual(await step(page), { active: 'usAuthOffline', overlay: true, offline: true });
    assert.equal(await page.locator('#usAuthOffline h2').innerText(), 'Sei offline');
    assert.equal(await page.locator('#loginEmail').isVisible(), false, 'no email and password to type');

    // The network is back: US opens again by itself.
    await page.evaluate(() => { sb.auth.getSession = window.__realGetSession; window.dispatchEvent(new Event('online')); });
    await page.waitForFunction(() => document.documentElement.classList.contains('us-auth-ready') && !document.documentElement.classList.contains('us-auth-offline'), null, { timeout: 15000 });
    assert.equal((await step(page)).overlay, false);

    // «Riprova» does the same by hand.
    await page.evaluate(() => { sb.auth.getSession = async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 } }); });
    await page.evaluate(() => initCloud());
    await page.waitForFunction(() => document.querySelector('.auth-step.active')?.id === 'usAuthOffline');
    await page.evaluate(() => { sb.auth.getSession = window.__realGetSession; });
    await page.locator('#usAuthOfflineRetry').click();
    await page.waitForFunction(() => document.documentElement.classList.contains('us-auth-ready') && !document.documentElement.classList.contains('us-auth-offline'), null, { timeout: 15000 });

    // No saved session on this phone (signed out): the login, as before.
    await page.evaluate(() => { window.__saved = null; sb.auth.getSession = async () => ({ data: { session: null }, error: null }); });
    await page.evaluate(() => initCloud());
    await page.waitForFunction(() => document.querySelector('.auth-step.active')?.id === 'authLogin');
    assert.equal((await step(page)).offline, false);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
