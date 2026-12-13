// Toccatevi (founder, 13/12/2026): «se io tocco quel punto inizia a vibrare il mio
// telefono ma pure il suo, anche se lei sta facendo altro». A long press on the
// lunetta opens the touch page; the other phone is called on the couple's channel
// (in US) or with one push every 10 minutes at most (not in US), which on Android
// beats like a heart; the two points beat faster as they come close and meet in a heart.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const shared = (file) => import(pathToFileURL(path.join(ROOT, 'supabase/functions/_shared', file)).href);
const INSTALLATION = '5d9b2f4e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';

// ------------------------------------------------------------- the server
test('trovami: the push says who is looking for you without guessing a gender, opens Oggi, lives a minute', async () => {
  const { buildNotification } = await shared('notification-core.mjs');
  const n = buildNotification('touch', { senderName: 'Francesco' });
  assert.equal(n.title, 'US. · Trovami');
  assert.equal(n.body, 'Francesco ti cerca: metti il dito qui ♡');
  assert.doesNotMatch(n.body, /trova(la|lo)\b/, 'never «trovala» or «trovalo»');
  assert.equal(n.target, 'home');
  assert.equal(n.ttl, 60, 'a call older than a minute means nothing');
  assert.equal(n.urgency, 'high');
  assert.equal(n.tag, 'us-trovami');
  const en = buildNotification('touch', { senderName: 'Bea', locale: 'en' });
  assert.equal(en.title, 'US. · Find me');
  assert.equal(en.body, 'Bea is looking for you: put your finger here ♡');
  assert.equal(buildNotification('touch', {}).body, 'La tua persona ti cerca: metti il dito qui ♡');
});

test('trovami on the iPhone: Time Sensitive and our long heartbeat; the other notifications keep the default sound', async () => {
  const { buildNotification } = await shared('notification-core.mjs');
  const { apnsRequest } = await shared('native-push-transport.mjs');
  const n = buildNotification('touch', { senderName: 'Bea' });
  assert.equal(n.interruption, 'time-sensitive');
  assert.equal(n.sound, 'trovami.caf');
  const { body, headers } = apnsRequest(n, 1_000_000);
  assert.equal(body.aps['interruption-level'], 'time-sensitive');
  assert.equal(body.aps.sound, 'trovami.caf');
  assert.equal(headers['apns-priority'], '10');
  assert.equal(headers['apns-collapse-id'], 'us-trovami');
  // Every other kind: the iPhone's default sound, as before.
  assert.equal(apnsRequest(buildNotification('think', { senderName: 'Bea', messageId: '5d9b2f4e-1a2b-4c3d-8e9f-0a1b2c3d4e5f' })).body.aps.sound, 'default');
  // A sound outside the list never reaches APNs.
  assert.equal(apnsRequest({ ...n, sound: '../x.caf' }).body.aps.sound, 'default');
});

test('trovami on Android: only the kind and when the server sent it (digits), to measure the delay', async () => {
  const { buildNotification } = await shared('notification-core.mjs');
  const { fcmMessage, ANDROID_NOTICE_KINDS } = await shared('native-push-transport.mjs');
  assert.equal(ANDROID_NOTICE_KINDS.touch, 'touch', 'the kind stays: older apps still ring');
  const at = 1_797_180_000_123;
  const n = buildNotification('touch', { senderName: 'Francesco', sentAt: at });
  assert.equal(n.sentAt, at);
  const fcm = fcmMessage(n, { token: 't', platform: 'android', installation_id: INSTALLATION });
  assert.deepEqual(fcm.message.data, { v: '2', installation: INSTALLATION, k: 'touch', t: String(at) });
  assert.equal(fcm.message.android.priority, 'HIGH');
  assert.equal(fcm.message.android.ttl, '60s');
  // Without a time, or on another kind, no t at all.
  assert.deepEqual(fcmMessage(buildNotification('touch', {}), { token: 't', installation_id: INSTALLATION }).message.data, { v: '2', installation: INSTALLATION, k: 'touch' });
  const think = buildNotification('think', { senderName: 'B', messageId: '5d9b2f4e-1a2b-4c3d-8e9f-0a1b2c3d4e5f', sentAt: at });
  assert.equal(think.sentAt, 0, 'only Trovami carries the time');
  assert.equal(fcmMessage({ ...n, sentAt: 'x' }, { token: 't', installation_id: INSTALLATION }).message.data.t, undefined);
});

test('trovami: at most one ring a minute and five every ten minutes for each person', async () => {
  const core = await shared('trovami-push-core.mjs');
  const minute = 60_000, now = 1_797_180_000_000;
  // One a minute: the key of the minute, claimed atomically in push_event_log.
  assert.equal(core.trovamiDedupeKey('u1', now), `touch:u1:m${Math.floor(now / minute)}`);
  assert.equal(core.trovamiDedupeKey('u1', now + 59_000 - (now % minute)), core.trovamiDedupeKey('u1', now));
  assert.notEqual(core.trovamiDedupeKey('u1', now + minute), core.trovamiDedupeKey('u1', now));
  assert.notEqual(core.trovamiDedupeKey('u2', now), core.trovamiDedupeKey('u1', now));
  // Five every ten minutes: the rings this person really sent (the log keeps only delivered ones).
  const asked = [];
  const admin = (count, error = null) => ({ from: (table) => ({ select: (cols, opts) => { const q = { table, cols, opts, filters: [] }; asked.push(q); const chain = { eq: (k, v) => { q.filters.push(['eq', k, v]); return chain; }, gte: (k, v) => { q.filters.push(['gte', k, v]); return Promise.resolve({ count, error }); } }; return chain; } }) });
  assert.deepEqual(await core.trovamiAllowed(admin(4), 'u1', now), { ok: true });
  assert.deepEqual(await core.trovamiAllowed(admin(5), 'u1', now), { ok: false, reason: 'too-many' });
  assert.deepEqual(asked[0], { table: 'push_event_log', cols: 'dedupe_key', opts: { count: 'exact', head: true }, filters: [['eq', 'sender_id', 'u1'], ['eq', 'event_type', 'touch'], ['gte', 'created_at', new Date(now - 10 * minute).toISOString()]] });
  // A count that cannot be read does not block the call: the minute key still holds.
  assert.deepEqual(await core.trovamiAllowed(admin(null, { message: 'down' }), 'u1', now), { ok: true });
  assert.equal(core.TROVAMI_MAX_IN_WINDOW, 5);
  assert.equal(core.TROVAMI_WINDOW_MS, 10 * minute);
});

test('trovami: the Edge checks the ten minutes before it rings, keeps the Ti penso switch and stamps the time', () => {
  const src = read('supabase/functions/send-web-push/index.ts');
  assert.match(src, /"play_invite", "touch"\];/);
  assert.match(src, /import \{ trovamiAllowed, trovamiDedupeKey \} from "\.\.\/_shared\/trovami-push-core\.mjs";/);
  assert.doesNotMatch(src, /TOUCH_WINDOW_MS/, 'the old one-every-ten-minutes window is gone');
  const branch = src.slice(src.indexOf('if (type === "touch")'), src.indexOf('if (type === "partner_joined")'));
  assert.match(branch, /const now = Date\.now\(\);/);
  assert.match(branch, /const allowed = await trovamiAllowed\(admin, sender\.id, now\);\s*if \(!allowed\.ok\) return json\(\{ delivered: 0, reason: allowed\.reason \}\);/);
  assert.match(branch, /buildNotification\("touch", \{ senderName: sender\.display_name, locale, sentAt: now \}\)/);
  assert.match(branch, /dedupeKey = trovamiDedupeKey\(sender\.id, now\);/);
  assert.match(branch, /prefKey = "think";/);
  assert.match(branch, /recipientIds = \[partner\.id\];/);
});

// ------------------------------------------------------------- iPhone
test('trovami on the iPhone: our heartbeat ships in the app, under 30 s; Time Sensitive waits for the capability', () => {
  const caf = fs.readFileSync(path.join(ROOT, 'ios/App/App/trovami.caf'));
  assert.equal(caf.subarray(0, 4).toString('latin1'), 'caff');
  assert.equal(caf.subarray(8, 12).toString('latin1'), 'desc');
  const rate = caf.readDoubleBE(20), format = caf.subarray(28, 32).toString('latin1'), channels = caf.readUInt32BE(44), bits = caf.readUInt32BE(48);
  assert.deepEqual({ rate, format, channels, bits }, { rate: 16000, format: 'ulaw', channels: 1, bits: 8 });
  assert.equal(caf.subarray(52, 56).toString('latin1'), 'data');
  const frames = Number(caf.readBigInt64BE(56)) - 4;
  assert.equal(56 + 8 + 4 + frames, caf.length, 'one data chunk, to the end');
  const seconds = frames / rate;
  assert.ok(seconds > 20 && seconds <= 30, `iOS plays at most 30 s (${seconds} s)`);
  // Made by our script, the same every time: no licence.
  assert.match(read('scripts/make-trovami-sound.py'), /CAF = os\.path\.join\(ROOT, 'ios', 'App', 'App', 'trovami\.caf'\)/);
  // A resource of the app target (not only a file in the folder).
  const project = read('ios/App/App.xcodeproj/project.pbxproj');
  assert.match(project, /A15A00052F00000000000002 \/\* trovami\.caf in Resources \*\/ = \{isa = PBXBuildFile; fileRef = A15A00052F00000000000001/);
  const appResources = project.slice(project.indexOf('504EC3021FED79650016851F /* Resources */ = {'), project.indexOf('B1D6E700000000000000000B /* Resources */ = {'));
  assert.match(appResources, /trovami\.caf in Resources/);
  // Founder (13/12/2026): the capability on the App ID is not on yet; with the entitlement
  // and without the capability the TestFlight build would not sign. It goes in only after.
  assert.doesNotMatch(read('ios/App/App/App.entitlements'), /usernotifications\.time-sensitive/);
});

// ------------------------------------------------------------- Android
test('trovami on Android: a new channel that rings like a call for 30 s, the old one deleted', () => {
  const notices = read('native-plugins/us-push-support/android/src/main/java/com/usapp/pushsupport/UsPushNotices.java');
  assert.match(notices, /"play_invite", "touch",/);
  assert.match(notices, /case "touch":[\s\S]{0,260}" ti cerca: metti il dito qui ♡"[\s\S]{0,160}"trovami"\);/);
  const trovami = read('native-plugins/us-push-support/android/src/main/java/com/usapp/pushsupport/UsTrovami.java');
  assert.match(trovami, /public static final String CHANNEL = "us_trovami";/);
  assert.match(trovami, /public static final String OLD_CHANNEL = "us_touch";/);
  assert.match(trovami, /public static final long RING_MS = 30_000L;/);
  const java = read('android/app/src/main/java/com/usapp/us/UsGuardedMessagingService.java');
  assert.match(java, /if \(known && "touch"\.equals\(kind\)\) \{\s*postTouch\(manager, launch, notice, touchAt\);/);
  // The time comes only from FCM t, digits only; a call older than a minute is not shown.
  assert.match(java, /final long touchAt = "touch"\.equals\(data\.get\("k"\)\) \? UsTrovami\.sentAt\(data\.get\("t"\)\) : 0L;/);
  assert.match(java, /if \(UsTrovami\.stale\(touchAt, System\.currentTimeMillis\(\)\)\) return;/);
  // On a lock screen that hides what notifications say: no name.
  assert.match(java, /\.setPublicVersion\(hidden\)/);
  assert.match(java, /manager\.deleteNotificationChannel\(UsTrovami\.OLD_CHANNEL\);/);
  assert.match(java, /created\.setVibrationPattern\(UsTrovami\.RING\);/);
  assert.match(java, /notification\.flags \|= Notification\.FLAG_INSISTENT;/);
  assert.match(java, /\.setTimeoutAfter\(UsTrovami\.RING_MS\)/);
  assert.match(java, /\.setCategory\(NotificationCompat\.CATEGORY_CALL\)/);
  assert.doesNotMatch(java, /setFullScreenIntent/, 'no full-screen intent: no new permission');
  assert.match(java, /appLink\(launch, "trovami", 1705\)/);
  assert.match(java, /Log\.i\("UsTouch", UsTrovami\.latencyLine\(/);
  // The channel is made once: the user's own choices on it stay.
  assert.match(java, /if \(manager\.getNotificationChannel\(UsTrovami\.CHANNEL\) == null\)/);
  // At app start the old channel goes too (UsPushSupportPlugin.load).
  assert.match(read('native-plugins/us-push-support/android/src/main/java/com/usapp/pushsupport/UsPushSupportPlugin.java'), /manager\.deleteNotificationChannel\(UsTrovami\.OLD_CHANNEL\);/);
  // No new permission in the manifest.
  assert.doesNotMatch(read('android/app/src/main/AndroidManifest.xml'), /USE_FULL_SCREEN_INTENT|MANAGE_OWN_CALLS|FOREGROUND_SERVICE_PHONE_CALL/);
});

test('toccatevi: the app link and the push tap open Oggi and the touch page', async () => {
  const links = await import(pathToFileURL(path.join(ROOT, 'app-links.mjs')).href);
  assert.deepEqual(links.parseAppLink('com.usapp.us://open/trovami'), { page: 'home', play: 'touch', url: 'com.usapp.us://open/trovami' });
  // The old name stays an alias: the notices and the APKs of before still open it.
  assert.deepEqual(links.parseAppLink('com.usapp.us://open/toccatevi'), { page: 'home', play: 'touch', url: 'com.usapp.us://open/toccatevi' });
  assert.equal(links.parseAppLink('com.usapp.us://open/trovami/x'), null);
  const calls = [];
  links.openAppPage({ go: (page) => calls.push(page), UsToccatevi: { open: (o) => calls.push(o) } }, 'home', 'touch');
  assert.deepEqual(calls, ['home', { called: true }]);
  assert.match(read('app.js'), /if\(intent\?\.type==='touch'\)\{go\('home',\{nav:true\}\);window\.UsToccatevi\?\.open\?\.\(\{called:true\}\);return;\}/);
  // The points ride the couple's private channel of Play Us.
  const play = read('play-us.js');
  assert.match(play, /\.on\('broadcast', \{ event: 'touch' \}, \(\{ payload \}\) => \{ if \(payload\?\.u && payload\.u !== me\(\)\)/);
  assert.match(play, /couple\.send\(\{ type: 'broadcast', event, payload: \{ \.\.\.payload, u: me\(\) \} \}\)/);
});

test('toccatevi: shipped with the app (page, builds, offline)', () => {
  const html = read('index.html');
  assert.match(html, /<script defer src="\/toccatevi\.js\?v=[^"]+"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="\/toccatevi\.css\?v=[^"]+"/);
  for (const file of ['scripts/build-capacitor-web.mjs', 'scripts/build-cloudflare-pages.mjs']) {
    assert.ok(read(file).includes("'toccatevi.js'"), file);
    assert.ok(read(file).includes("'toccatevi.css'"), file);
  }
  assert.match(read('service-worker.js'), /versioned\("\/toccatevi\.js"\)/);
});

// ------------------------------------------------------------- in the app
const { loadChromium, startServer, FAKE_SUPABASE } = require('./helpers/oggi-browser');
const { qaFixture } = require('./helpers/countdown-browser');

test('toccatevi in the app: a long press on the lunetta opens it, calls the other phone, and the two points meet', async (t) => {
  const chromium = loadChromium();
  if (!chromium) { t.skip('Playwright unavailable'); return; }
  const server = await startServer();
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); await new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const ctx = await browser.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Rome', serviceWorkers: 'block' });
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
  await page.goto(`${base}/?us-dev=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.usProfile && window.UsToccatevi && window.UsPlayUs && !document.getElementById('usIsola')?.hidden, null, { timeout: 20000 });
  // The couple's channel and the push, as they leave this phone.
  await page.evaluate(() => {
    window.__SENT = []; window.__PUSH = [];
    window.UsPlayUs.sendCouple = (event, payload) => { window.__SENT.push({ event, ...payload }); return true; };
    window.sendWebPushEvent = (type) => { window.__PUSH.push(type); return Promise.resolve(null); };
  });
  await page.waitForTimeout(400);

  const isola = await page.locator('#usIsola').boundingBox();
  await page.mouse.move(isola.x + isola.width / 2, isola.y + isola.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(750);
  await page.mouse.up();
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.UsToccatevi.isOpen()), true, 'the long press opens Toccatevi');
  assert.equal(await page.evaluate(() => document.getElementById('usIsola').getAttribute('aria-expanded')), 'false', 'the click after the long press is not a tap on the island');
  assert.deepEqual(await page.evaluate(() => window.__PUSH), ['touch'], 'not in US: one push');
  assert.deepEqual(await page.evaluate(() => window.__SENT.map((m) => m.k)), ['call']);

  // My finger at the centre of the pad; theirs far, then on the same point.
  const pad = await page.locator('[data-toccatevi-pad]').boundingBox();
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(150);
  const moves = await page.evaluate(() => window.__SENT.filter((m) => m.k === 'move'));
  assert.ok(moves.length >= 1);
  assert.deepEqual({ x: moves[0].x, y: moves[0].y }, { x: 0.5, y: 0.5 });
  await page.evaluate(() => window.UsToccatevi.onTouch({ u: 'b1', k: 'move', x: 0.1, y: 0.1 }));
  assert.match(await page.locator('[data-toccatevi-status]').textContent(), /ha il dito sullo schermo: cercatevi/);
  assert.equal(await page.evaluate(() => document.getElementById('usToccatevi').classList.contains('is-met')), false);
  await page.evaluate(() => window.UsToccatevi.onTouch({ u: 'b1', k: 'move', x: 0.52, y: 0.49 }));
  await page.waitForTimeout(450);
  assert.equal(await page.evaluate(() => document.getElementById('usToccatevi').classList.contains('is-met')), true, 'together: the heart');
  assert.equal(await page.locator('[data-toccatevi-status]').textContent(), 'Vi state toccando ♡');
  await page.screenshot({ path: path.join(ROOT, '.claude', 'prova-toccatevi.png') });

  // Their finger goes: no heart any more; mine goes: «up» on the channel; closed: «bye».
  await page.evaluate(() => window.UsToccatevi.onTouch({ u: 'b1', k: 'up' }));
  assert.equal(await page.evaluate(() => document.getElementById('usToccatevi').classList.contains('is-met')), false);
  await page.mouse.up();
  await page.click('[data-toccatevi-close]');
  assert.equal(await page.evaluate(() => window.UsToccatevi.isOpen()), false);
  const tail = await page.evaluate(() => window.__SENT.slice(-2).map((m) => m.k));
  assert.deepEqual(tail, ['up', 'bye']);

  // Their call while I am elsewhere in US: the banner; a tap opens it without a new push.
  await page.evaluate(() => window.UsToccatevi.onTouch({ u: 'b1', k: 'call' }));
  assert.match(await page.locator('.us-toccatevi-call').textContent(), /ti sta toccando/);
  await page.click('.us-toccatevi-call');
  assert.equal(await page.evaluate(() => window.UsToccatevi.isOpen()), true);
  assert.deepEqual(await page.evaluate(() => window.__PUSH), ['touch']);
  assert.deepEqual(errors, []);
});

test('toccatevi: far apart a beat every ~0.9 s, close every ~0.16 s', async (t) => {
  // The rule is plain arithmetic, read from the file itself.
  const src = read('toccatevi.js');
  assert.match(src, /const interval = \(dist\) => Math\.round\(160 \+ Math\.min\(1, dist \/ 0\.9\) \* 740\);/);
  const interval = (dist) => Math.round(160 + Math.min(1, dist / 0.9) * 740);
  assert.equal(interval(0), 160);
  assert.equal(interval(0.9), 900);
  assert.equal(interval(1.4), 900);
  void t;
});
