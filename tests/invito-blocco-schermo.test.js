// L'invito di Play Us sulla schermata di blocco (founder, 13/12/2026: «importante»).
// Android: a notice of its own with «Accetta» and «Non ora», the countdown of
// its 3 minutes, gone when it expires. iPhone: category US_PLAY with «Accetta»,
// Time Sensitive. Both open US on the invite; «Accetta» accepts the partner's
// live invite at once (UsPlayUs.fromNotice); expired: a kind word.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const shared = (file) => import(pathToFileURL(path.join(ROOT, 'supabase/functions/_shared', file)).href);
const SESSION = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

test('invito: the server marks it «play» and Time Sensitive; the iPhone gets US_PLAY', async () => {
  const { buildNotification } = await shared('notification-core.mjs');
  const { apnsRequest, fcmMessage } = await shared('native-push-transport.mjs');
  const n = buildNotification('play_invite', { sessionId: SESSION, senderName: 'Bea' });
  assert.equal(n.category, 'play');
  assert.equal(n.interruption, 'time-sensitive');
  assert.equal(n.ttl, 180);
  const aps = apnsRequest(n).body.aps;
  assert.equal(aps.category, 'US_PLAY');
  assert.equal(aps['interruption-level'], 'time-sensitive');
  // Every other notification keeps the default level.
  const think = buildNotification('think', { messageId: SESSION, senderName: 'Bea' });
  assert.equal(think.interruption, null);
  // Android: still data only, the kind and nothing else.
  const fcm = fcmMessage(n, { token: 't', platform: 'android', installation_id: '5d9b2f4e-1a2b-4c3d-8e9f-0a1b2c3d4e5f' });
  assert.equal(fcm.message.data.k, 'play_invite');
  assert.equal(fcm.message.android.priority, 'HIGH');
  assert.equal(fcm.message.android.ttl, '180s');
  assert.equal(fcm.message.notification, undefined);
});

test('invito: «Accetta» from the notification is only for the Play Us invite', () => {
  const src = read('notifications.js');
  assert.match(src, /actionId !== 'accetta'/);
  assert.match(src, /actionId === 'accetta' && payload\.type === 'play_invite' \? 'accetta'/);
  const app = read('app.js');
  assert.match(app, /if\(intent\?\.type==='play_invite'\)\{window\.UsPlayUs\?\.fromNotice\?\.\(\{accept:intent\.action==='accetta'\}\);return;\}/);
});

test('invito: the iPhone registers US_PLAY with «Accetta» next to US_THINK', () => {
  const swift = read('native-plugins/us-push-support/ios/Sources/UsPushSupportPlugin/UsPushSupportPlugin.swift');
  assert.match(swift, /static let playCategory = "US_PLAY"/);
  assert.match(swift, /static let accettaAction = "accetta"/);
  assert.match(swift, /setNotificationCategories\(\[think, play\]\)/);
});

test('invito: Android posts its own notice with the countdown, «Accetta», «Non ora», gone when it expires', () => {
  const java = read('android/app/src/main/java/com/usapp/us/UsGuardedMessagingService.java');
  assert.match(java, /if \(known && "play_invite"\.equals\(kind\)\) \{\s*postPlayInvite\(/);
  for (const call of ['.setUsesChronometer(true)', '.setChronometerCountDown(true)', '.setTimeoutAfter(left)', '.setWhen(expires)', '.setPublicVersion(hidden)']) assert.ok(java.includes(call), call);
  assert.match(java, /appLink\(launch, "playus-accetta", 1703\)/);
  assert.match(java, /appLink\(launch, "playus", 1702\)/);
  assert.match(java, /\.addAction\(0, en \? "Accept" : "Accetta", accept\)/);
  assert.match(java, /\.addAction\(0, en \? "Not now" : "Non ora", later\)/);
  assert.match(java, /message\.getSentTime\(\)/);
  assert.match(java, /if \(left < 5_000L\) return;/);
  assert.match(java, /manager\.notify\(INVITE_TAG, INVITE_ID, notification\)/);
  const receiver = read('android/app/src/main/java/com/usapp/us/UsPlayInviteDismissReceiver.java');
  assert.match(receiver, /manager\.cancel\(UsGuardedMessagingService\.INVITE_TAG, UsGuardedMessagingService\.INVITE_ID\)/);
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /<receiver\s+android:name="\.UsPlayInviteDismissReceiver"\s+android:exported="false" \/>/);
});

test('invito: the app links playus and playus-accetta open Gioca and hand the invite to Play Us', async () => {
  const links = await import(pathToFileURL(path.join(ROOT, 'app-links.mjs')).href);
  assert.deepEqual(links.parseAppLink('com.usapp.us://open/playus-accetta'), { page: 'quiz', play: 'accept', url: 'com.usapp.us://open/playus-accetta' });
  assert.deepEqual(links.parseAppLink('com.usapp.us://open/PlayUs'), { page: 'quiz', play: 'open', url: 'com.usapp.us://open/PlayUs' });
  assert.equal(links.parseAppLink('com.usapp.us://open/playus/accetta'), null);
  assert.equal(links.parseAppLink('com.usapp.us://open/gioca').play, undefined);
  const calls = [];
  const target = { openQuizHub: () => calls.push('hub'), UsPlayUs: { fromNotice: (o) => { calls.push(o); return Promise.resolve(true); } } };
  links.openAppPage(target, 'quiz', 'accept');
  links.openAppPage(target, 'quiz', 'open');
  links.openAppPage(target, 'quiz');
  assert.deepEqual(calls, ['hub', { accept: true }, 'hub', { accept: false }, 'hub']);
  // A cold start: held until the couple is ready, then the same.
  const listeners = {};
  const cold = { ...target, addEventListener: (type, fn) => { listeners[type] = fn; } };
  calls.length = 0;
  const app = { addListener: () => Promise.resolve(), getLaunchUrl: () => Promise.resolve(null) };
  const installed = links.installAppLinks({ app, target: cold });
  installed.accept('com.usapp.us://open/playus-accetta');
  assert.deepEqual(calls, []);
  cold.usProfile = { id: 'me' };
  listeners['us-auth-resolved']({ detail: { paired: true } });
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.deepEqual(calls, ['hub', { accept: true }]);
});

// ------------------------------------------------------------- in the app
const { loadChromium, startServer, FAKE_SUPABASE } = require('./helpers/oggi-browser');
const { qaFixture } = require('./helpers/countdown-browser');

async function openApp(t, expiresInMs) {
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
  await page.addInitScript(({ id, ms }) => {
    const Q = window.__QA;
    window.__ANSWERS = [];
    const session = () => ({ id, couple_id: Q.tables.profiles[0].couple_id, status: 'invited', invited_by: 'b1', invite_expires_at: new Date(Date.now() + ms).toISOString(), step: 0, server_now: new Date().toISOString() });
    Q.rpc = { ...(Q.rpc || {}),
      play_us_today: () => ({ data: { server_now: new Date().toISOString(), played_today: 0, limit: 1, session: session() }, error: null }),
      play_us_answer: (args) => { window.__ANSWERS.push(args); return { data: { ...session(), status: 'playing', step: 0, step_started_at: new Date().toISOString(), step_seconds: 4 }, error: null }; },
    };
  }, { id: SESSION, ms: expiresInMs });
  await page.goto(`${base}/?us-dev=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.usProfile && typeof window.UsPlayUs?.fromNotice === 'function', null, { timeout: 20000 });
  return { page, errors };
}

test('invito in the app: «Accetta» accepts the live invite and opens the game', async (t) => {
  const h = await openApp(t, 120000);
  if (!h) return;
  const ok = await h.page.evaluate(() => window.UsPlayUs.fromNotice({ accept: true }));
  assert.equal(ok, true);
  assert.deepEqual(await h.page.evaluate(() => window.__ANSWERS), [{ p_session: SESSION, p_accept: true }]);
  assert.equal(await h.page.evaluate(() => window.UsPlayUs.isOpen()), true);
  assert.deepEqual(h.errors, []);
});

test('invito in the app: expired, nothing is accepted and a kind word says so', async (t) => {
  const h = await openApp(t, -5000);
  if (!h) return;
  const ok = await h.page.evaluate(() => window.UsPlayUs.fromNotice({ accept: true }));
  assert.equal(ok, false);
  assert.deepEqual(await h.page.evaluate(() => window.__ANSWERS), []);
  assert.match(await h.page.evaluate(() => document.getElementById('toast')?.textContent || ''), /L’invito di Beatrice è scaduto: rilancia tu la sfida ♡/);
  assert.deepEqual(h.errors, []);
});
