// Password dimenticata (patch 1.7.2, 17/12/2026): the link in the recovery email opens
// app.uscouple.app with `#access_token=…&type=recovery`. The founder's phone went straight
// into the couple's US instead of asking for the new password.
// Real app, real supabase-js (the version index.html pins), fake network: nothing leaves.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { loadChromium, startServer } = require('./helpers/oggi-browser');

function realSupabaseJs() {
  try { return fs.readFileSync(require.resolve('@supabase/supabase-js/dist/umd/supabase.js'), 'utf8'); } catch (_) { return null; }
}
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const USER_ID = '00000000-0000-4000-8000-0000000000aa';
const NOW = Math.floor(Date.now() / 1000);
const ACCESS = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, aud: 'authenticated', role: 'authenticated', exp: NOW + 3600, iat: NOW, session_id: 'recovery-test' })}.c2lnbmF0dXJl`;
const USER = { id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'someone+test@example.invalid', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-10-01T00:00:00Z' };

async function openRecoveryLink(t, hash, { signedIn = false, putUser = null } = {}) {
  const chromium = loadChromium();
  const supabaseJs = realSupabaseJs();
  if (!chromium || !supabaseJs) { t.skip('Playwright or supabase-js unavailable'); return null; }
  const server = await startServer();
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); await new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const ctx = await browser.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  const reads = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === base) return route.continue();
    if (/supabase-js/.test(url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: supabaseJs });
    if (url.hostname.endsWith('.supabase.co')) {
      if (url.pathname === '/auth/v1/user' && putUser && route.request().method() === 'PUT') return route.fulfill(putUser);
      if (url.pathname === '/auth/v1/user') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(USER) });
      reads.push(`${route.request().method()} ${url.pathname}`);
      return route.fulfill({ contentType: 'application/json', body: url.pathname.startsWith('/rest/v1/rpc/') ? 'null' : '[]' });
    }
    return route.abort();
  });
  if (signedIn) {
    // This browser already has US open on this account (the founder's Chrome).
    await page.goto(`${base}/robots.txt`).catch(() => {});
    await page.evaluate(({ old, user, now }) => {
      localStorage.setItem('us:fix4:last-profile', JSON.stringify({ id: user.id, couple_id: '00000000-0000-4000-8000-0000000000cc', name: 'A' }));
      localStorage.setItem('sb-iiakdfsxpywdkxravqjh-auth-token', JSON.stringify({ access_token: old, refresh_token: 'old-refresh', expires_at: now + 3600, expires_in: 3600, token_type: 'bearer', user }));
    }, { old: ACCESS, user: USER, now: NOW });
  }
  await page.goto(`${base}/${hash}`, { waitUntil: 'load' });
  await page.waitForTimeout(3500);
  return { page, errors, reads };
}

const recoveryHash = (type) => `#access_token=${ACCESS}&expires_at=${NOW + 3600}&expires_in=3600&refresh_token=recovery-refresh&token_type=bearer&type=${type}`;

test('the recovery link asks for the new password and never opens the couple', async (t) => {
  const h = await openRecoveryLink(t, recoveryHash('recovery'));
  if (!h) return;
  const { page, reads } = h;
  const screen = await page.evaluate(() => ({
    overlay: !document.getElementById('authOverlay').classList.contains('hidden'),
    recovery: document.getElementById('usRecovery').classList.contains('active'),
    recoveryActive: Boolean(window.usS31Auth?.recoveryActive),
    profile: Boolean(window.usProfile)
  }));
  assert.deepEqual(screen, { overlay: true, recovery: true, recoveryActive: true, profile: false });
  assert.deepEqual(reads.filter((line) => /\/rest\/v1\/(profiles|couples)/.test(line)), [], 'no couple data is read');
  // The new password, then back to the sign-in: the link is not read a second time.
  await page.fill('#usRecoveryPassword', 'A-new-passphrase-17');
  await page.fill('#usRecoveryConfirm', 'A-new-passphrase-17');
  await page.click('#usRecoverySubmit');
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => ({
    step: document.querySelector('.auth-step.active')?.id,
    recoveryActive: Boolean(window.usS31Auth?.recoveryActive),
    profile: Boolean(window.usProfile)
  }));
  assert.deepEqual(after, { step: 'authLogin', recoveryActive: false, profile: false });
  assert.deepEqual(h.errors, []);
});

test('a signup confirmation link is not a password recovery', async (t) => {
  const h = await openRecoveryLink(t, recoveryHash('signup'));
  if (!h) return;
  assert.equal(await h.page.evaluate(() => Boolean(window.usS31Auth?.recoveryActive)), false);
});

const EXPIRED = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';

test('a link that no longer works says so and does not open the account already saved here', async (t) => {
  const h = await openRecoveryLink(t, EXPIRED, { signedIn: true });
  if (!h) return;
  const { page, reads } = h;
  const screen = await page.evaluate(() => ({
    overlay: !document.getElementById('authOverlay').classList.contains('hidden'),
    step: document.querySelector('.auth-step.active')?.id,
    status: document.getElementById('usForgotStatus').textContent,
    hash: location.hash
  }));
  assert.equal(screen.overlay, true);
  assert.equal(screen.step, 'usForgotPassword');
  assert.match(screen.status, /link non è più valido/);
  assert.equal(screen.hash, '', 'the error leaves the address bar: a reload does not repeat it');
  assert.deepEqual(reads.filter((line) => /\/rest\/v1\/(profiles|rpc\/get_couple_membership)/.test(line)), [], 'no couple data is read');
  // «Indietro»: US goes on as before, into the account saved on this phone.
  await page.click('#usForgotBack');
  await page.waitForTimeout(1500);
  assert.ok(reads.some((line) => /\/rest\/v1\/profiles/.test(line)), 'back, the saved account opens as usual');
});

test('without a saved account, the expired link still explains itself', async (t) => {
  const h = await openRecoveryLink(t, EXPIRED);
  if (!h) return;
  assert.equal(await h.page.evaluate(() => document.querySelector('.auth-step.active')?.id), 'usForgotPassword');
  assert.deepEqual(h.errors, []);
});

// Bug hunting 18/12/2026, with the real supabase-js: its signOut announces SIGNED_OUT
// before it resolves, which reset the screen and lost «Password aggiornata».
const newPassword = async (page) => {
  await page.fill('#usRecoveryPassword', 'A-new-passphrase-17');
  await page.fill('#usRecoveryConfirm', 'A-new-passphrase-17');
  await page.click('#usRecoverySubmit');
  await page.waitForTimeout(1500);
};
const screenOf = (page) => page.evaluate(() => ({
  step: document.querySelector('.auth-step.active')?.id,
  status: document.querySelector('.auth-step.active [role="status"]')?.textContent.trim() || '',
  profile: Boolean(window.usProfile)
}));

test('after the new password the sign-in says it is updated', async (t) => {
  const h = await openRecoveryLink(t, recoveryHash('recovery'));
  if (!h) return;
  await newPassword(h.page);
  assert.deepEqual(await screenOf(h.page), { step: 'authLogin', status: 'Password aggiornata. Ora accedi con la nuova password.', profile: false });
  assert.deepEqual(h.errors, []);
});

test('the same password as before says so, and Annulla leaves without opening the couple', async (t) => {
  const refusal = { status: 422, contentType: 'application/json', body: JSON.stringify({ code: 422, error_code: 'same_password', msg: 'New password should be different from the old password.' }) };
  const h = await openRecoveryLink(t, recoveryHash('recovery'), { putUser: refusal });
  if (!h) return;
  await newPassword(h.page);
  assert.deepEqual(await screenOf(h.page), { step: 'usRecovery', status: 'La nuova password deve essere diversa da quella di prima.', profile: false });
  await h.page.click('#usRecoveryCancel');
  await h.page.waitForTimeout(1500);
  const after = await screenOf(h.page);
  assert.equal(after.step, 'authLogin');
  assert.equal(after.profile, false);
  assert.equal(await h.page.evaluate(() => Boolean(window.usS31Auth?.recoveryActive)), false);
  assert.deepEqual(h.reads.filter((line) => /\/rest\/v1\/(profiles|couples)/.test(line)), [], 'no couple data is read');
  assert.deepEqual(h.errors, []);
});
