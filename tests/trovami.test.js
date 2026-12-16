// Trovami (founder, 13/12/2026, first Toccatevi): «se io tocco quel punto inizia a
// vibrare il mio telefono ma pure il suo, anche se lei sta facendo altro». Hold the
// heart of Ti penso (or the lunetta): Trovami opens and rings the other phone, on
// the couple's channel and, without a «here» within 1.5 s, with the push (30 s like
// a call, one a minute, five every ten minutes); the two points beat faster as they
// come close and meet in a heart. Tavola https://claude.ai/artifact/U4939LiV2YvR7dyqkyjoPV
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

test('trovami: the app link and the push tap open Oggi and the page', async () => {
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

test('trovami: shipped with the app (page, builds, offline)', () => {
  const html = read('index.html');
  assert.match(html, /<script defer src="\/toccatevi\.js\?v=[^"]+"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="\/toccatevi\.css\?v=[^"]+"/);
  for (const file of ['scripts/build-capacitor-web.mjs', 'scripts/build-cloudflare-pages.mjs']) {
    assert.ok(read(file).includes("'toccatevi.js'"), file);
    assert.ok(read(file).includes("'toccatevi.css'"), file);
  }
  assert.match(read('service-worker.js'), /versioned\("\/toccatevi\.js"\)/);
});

test('trovami: the timings of the heart and of the ring, as the tavola and the server want them', () => {
  const src = read('toccatevi.js');
  assert.match(src, /const HEART_WAIT = 150, HEART_FILL = 500, BURST_MS = 1150, MOVE_PX = 12;/);
  assert.match(src, /const ACK_MS = 1500, RING_MS = 30000, RECALL_MS = 60 \* 1000, WINDOW_MS = 10 \* 60 \* 1000, MAX_RINGS = 5;/);
  // The burst is the same 1.15 s after which app.js sends the Ti penso of the taps.
  assert.match(read('app.js'), /const US_THINK_COMBO_MS=1150;/);
  // The server's limits are the same.
  assert.match(read('supabase/functions/_shared/trovami-push-core.mjs'), /TROVAMI_MAX_IN_WINDOW = 5;/);
});

test('trovami: the reminder above the heart, the day after the update, then every 7 days, then once a month', () => {
  const R = require('../us-ricorda.js');
  const due = (o) => R.trovamiDue({ day: '2026-12-20', first: '2026-12-13', said: '', used: '', ...o });
  assert.equal(due({ day: '2026-12-13' }), false, 'not on the day of the update');
  assert.equal(due({ day: '2026-12-14' }), true, 'the day after');
  assert.equal(due({ first: '' }), false);
  assert.equal(due({ said: '2026-12-14' }), false, '6 days after the last time');
  assert.equal(due({ said: '2026-12-13', day: '2026-12-20' }), true, '7 days after, never used');
  assert.equal(due({ said: '2026-12-14', used: '2026-12-15', day: '2026-12-30' }), false, 'used: once a month');
  assert.equal(due({ said: '2026-12-14', used: '2026-12-15', day: '2027-01-13' }), true);
  assert.equal(R.sentence({ kind: 'trovami', ref_key: 'trovami:2026-12-14' }, 'bea'), 'Tieni premuto il cuore: Bea sente il tuo dito e vi cercate.');
  assert.deepEqual(R.action({ kind: 'trovami' }, 'Bea'), { label: 'Prova', go: 'trovami' });
  assert.equal(R.KIND_NAMES.trovami, 'Il promemoria di Trovami');
  // The weakest line: anything else of the day comes first; «Non dirmelo più» switches it off.
  const trovami = { kind: 'trovami', ref_key: 'trovami:x', speaker: 'me', slot: 'mattina', vars: {} };
  assert.equal(R.choose({ server: null, tocca: '', introduced: true, mutedKinds: new Set(), trovami }).kind, 'trovami');
  assert.equal(R.choose({ server: null, tocca: 'daily', introduced: true, mutedKinds: new Set(), trovami }).kind, 'ti_aspetta');
  assert.equal(R.choose({ server: null, tocca: '', introduced: true, mutedKinds: new Set(['trovami']), trovami }), null);
  assert.equal(R.inWindow(trovami, 8), false);
  assert.equal(R.inWindow(trovami, 9), true);
  assert.equal(R.inWindow(trovami, 21), false);
  // The server keeps it muted: its check accepts 'trovami'.
  const dir = path.join(ROOT, 'supabase/migrations');
  const last = fs.readdirSync(dir).sort().filter((f) => /constraint us_battute_mute_kind\s+check/.test(fs.readFileSync(path.join(dir, f), 'utf8'))).pop();
  assert.equal(last, '20261213200000_trovami_muto.sql');
  assert.match(fs.readFileSync(path.join(dir, last), 'utf8'), /'come_sta', 'trovami'\)\);/);
});

// ------------------------------------------------------------- in the app
const { loadChromium, startServer, FAKE_SUPABASE } = require('./helpers/oggi-browser');
const { qaFixture } = require('./helpers/countdown-browser');

async function openApp(t) {
  const chromium = loadChromium();
  if (!chromium) { t.skip('Playwright unavailable'); return null; }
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
  // Date.now can jump ahead (window.__skew), to pass the minute between two rings.
  await page.addInitScript(() => { const real = Date.now.bind(Date); window.__skew = 0; Date.now = () => real() + window.__skew; });
  // US vi ricorda's first line (9–21) opens the island by itself, at its own time: said already, so it
  // never lands in the middle of the long press (with more code loading, it came after the test closed it).
  await page.addInitScript(() => { try { localStorage.setItem('us:ricorda:intro:v1:f1', '1'); } catch (_) {} });
  await page.goto(`${base}/?us-dev=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.usProfile && window.UsTrovami && window.UsPlayUs && !document.getElementById('usIsola')?.hidden && document.getElementById('thinkButton')?.hidden === false, null, { timeout: 20000 });
  // The couple's channel, the push and the Ti penso, as they leave this phone.
  await page.evaluate(() => {
    window.__SENT = []; window.__PUSH = []; window.__QA.thinks = [];
    window.UsPlayUs.sendCouple = (event, payload) => { window.__SENT.push({ event, ...payload }); return true; };
    window.sendWebPushEvent = (type) => { window.__PUSH.push(type); return Promise.resolve({ delivered: 1 }); };
    window.__QA.rpc.send_think = async (args) => { window.__QA.thinks.push(args || {}); return { data: [{ message_id: `m${window.__QA.thinks.length}`, duplicate: false }], error: null }; };
  });
  await page.waitForTimeout(400);
  return { page, errors };
}
const center = async (page, selector) => { const b = await page.locator(selector).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const isOpen = (page) => page.evaluate(() => window.UsTrovami.isOpen());
const sent = (page) => page.evaluate(() => window.__SENT.map((m) => m.k));

test('trovami in the app: hold the heart and it opens; a tap stays a Ti penso; taps in a row never open it', async (t) => {
  const app = await openApp(t);
  if (!app) return;
  const { page, errors } = app;
  const heart = await center(page, '#thinkButton');

  // A quick tap: a Ti penso, no Trovami, no ring.
  await page.mouse.click(heart.x, heart.y);
  await page.waitForTimeout(1400);
  assert.equal(await isOpen(page), false);
  assert.equal(await page.evaluate(() => window.__QA.thinks.length), 1, 'the tap sent one Ti penso');
  assert.equal(await page.locator('#thinkButton .us-trovami-hold').count(), 0);

  // Taps in a row, then one held for a second: the two taps leave as one Ti penso of 2; the hold is nothing.
  await page.mouse.click(heart.x, heart.y);
  await page.waitForTimeout(150);
  await page.mouse.click(heart.x, heart.y);
  await page.waitForTimeout(150);
  await page.mouse.move(heart.x, heart.y);
  await page.mouse.down();
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('#thinkButton .us-trovami-hold').count(), 0, 'in a burst the ring never starts');
  await page.mouse.up();
  await page.waitForTimeout(1500);
  assert.equal(await isOpen(page), false, 'a burst never opens Trovami');
  assert.deepEqual(await page.evaluate(() => window.__QA.thinks.map((a) => a.p_taps || 1)), [1, 2]);

  // A finger that slides away lets go.
  await page.mouse.move(heart.x, heart.y);
  await page.mouse.down();
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#thinkButton .us-trovami-hold').count(), 1, 'the ring after 150 ms');
  assert.equal(await page.locator('#thinkButton .us-trovami-pill').innerText(), 'Trovami');
  await page.mouse.move(heart.x, heart.y - 30);
  await page.waitForTimeout(700);
  await page.mouse.up();
  await page.waitForTimeout(1300);
  assert.equal(await isOpen(page), false);
  assert.equal(await page.locator('#thinkButton .us-trovami-hold').count(), 0);

  // The hold: the ring fills, Trovami opens, and the click after it is no Ti penso.
  const thinks = await page.evaluate(() => window.__QA.thinks.length);
  await page.mouse.move(heart.x, heart.y);
  await page.mouse.down();
  await page.waitForTimeout(800);
  assert.equal(await isOpen(page), true, 'held 0.65 s: Trovami');
  await page.mouse.up();
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.__QA.thinks.length), thinks, 'a hold never sends a Ti penso');
  assert.equal(await page.evaluate(() => usThinkCombo.taps), 0); // eslint-disable-line no-undef
  assert.deepEqual(await sent(page), ['call']);
  assert.deepEqual(await page.evaluate(() => window.__PUSH.filter((p) => p === 'touch')), ['touch'], 'no «here» within 1.5 s: the push');
  assert.match(await page.locator('[data-toccatevi-status]').textContent(), /^Sto chiamando \S+…$/);
  assert.equal(await page.locator('[data-toccatevi-sub]').textContent(), 'Il suo telefono vibra per 30 secondi');
  await page.screenshot({ path: path.join(ROOT, '.claude', 'prova-trovami-chiamata.png') });

  // TalkBack and VoiceOver have their own «Trovami» right after the heart.
  assert.equal(await page.evaluate(() => document.getElementById('thinkButton').nextElementSibling?.id), 'usTrovamiA11y');
  assert.equal(await page.evaluate(() => document.getElementById('thinkButton').getAttribute('aria-description')), 'Tieni premuto per Trovami');
  assert.deepEqual(errors, []);
});

test('trovami in the app: the ring, the «here», one a minute, the meeting, the banner and the reminder', async (t) => {
  const app = await openApp(t);
  if (!app) return;
  const { page, errors } = app;

  // The lunetta's long press still opens it; the other app answers «here» at once: no push.
  // The island may have opened by itself at launch (a level, a line of US vi ricorda): closed first.
  await page.evaluate(() => window.UsAngolo?.isola?.(false));
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.getElementById('usIsola').getAttribute('aria-expanded')), 'false');
  const isola = await center(page, '#usIsola');
  await page.mouse.move(isola.x, isola.y);
  await page.mouse.down();
  await page.waitForTimeout(750);
  await page.mouse.up();
  await page.waitForTimeout(150);
  assert.equal(await isOpen(page), true, 'the long press on the lunetta opens Trovami');
  const why = await page.evaluate(() => JSON.stringify({ fumetto: document.querySelector('[data-us-fumetto-text]')?.textContent || '', open: Boolean(document.querySelector('[data-us-fumetto-text]')?.closest('[data-open]')), angolo: document.body.getAttribute('data-us-surface') }));
  assert.equal(await page.evaluate(() => document.getElementById('usIsola').getAttribute('aria-expanded')), 'false', `the click after it is not a tap on the island ${why}`);
  const id = await page.evaluate(() => window.__SENT[0].id);
  assert.ok(id);
  await page.evaluate((callId) => window.UsTrovami.onTouch({ u: 'b1', k: 'here', id: callId }), id);
  await page.waitForTimeout(1700);
  assert.deepEqual(await page.evaluate(() => window.__PUSH.filter((p) => p === 'touch')), [], 'the other app said «here»: no push');
  assert.equal(await page.locator('[data-toccatevi-sub]').textContent(), 'È in US: lo vede adesso');

  // Closed and opened again within the minute: it does not ring, it says to wait.
  await page.click('[data-toccatevi-close]');
  await page.evaluate(() => window.UsTrovami.open());
  assert.deepEqual(await sent(page), ['call', 'bye']);
  assert.equal(await page.locator('[data-toccatevi-status]').textContent(), 'Puoi richiamare tra un minuto');
  // A minute later «Richiama» rings again (and hides while it rings); five in ten minutes, then it waits.
  await page.evaluate(() => { window.__skew += 61 * 1000; });
  await page.click('[data-toccatevi-again]');
  assert.equal(await page.evaluate(() => window.__SENT.filter((m) => m.k === 'call').length), 2);
  assert.equal(await page.locator('[data-toccatevi-again]').isVisible(), false);
  const again = async () => { await page.click('[data-toccatevi-close]'); await page.evaluate(() => { window.__skew += 61 * 1000; window.UsTrovami.open(); }); };
  for (let i = 0; i < 3; i++) await again();
  assert.equal(await page.evaluate(() => window.__SENT.filter((m) => m.k === 'call').length), 5);
  await again();
  assert.equal(await page.evaluate(() => window.__SENT.filter((m) => m.k === 'call').length), 5, 'never six in ten minutes');
  assert.equal(await page.locator('[data-toccatevi-status]').textContent(), 'Hai chiamato tante volte: riprova tra qualche minuto');

  // They open it: «mettete il dito»; their finger; the two points meet.
  await page.evaluate(() => window.UsTrovami.onTouch({ u: 'b1', k: 'open' }));
  assert.match(await page.locator('[data-toccatevi-status]').textContent(), /^\S+ ha aperto US: mettete il dito$/);
  const pad = await page.locator('[data-toccatevi-pad]').boundingBox();
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(150);
  const moves = await page.evaluate(() => window.__SENT.filter((m) => m.k === 'move'));
  assert.deepEqual({ x: moves[0].x, y: moves[0].y }, { x: 0.5, y: 0.5 });
  await page.evaluate(() => window.UsTrovami.onTouch({ u: 'b1', k: 'move', x: 0.1, y: 0.1 }));
  assert.match(await page.locator('[data-toccatevi-status]').textContent(), /ha il dito sullo schermo: cercatevi/);
  await page.evaluate(() => window.UsTrovami.onTouch({ u: 'b1', k: 'move', x: 0.52, y: 0.49 }));
  await page.waitForTimeout(450);
  assert.equal(await page.evaluate(() => document.getElementById('usToccatevi').classList.contains('is-met')), true, 'together: the heart');
  assert.equal(await page.locator('[data-toccatevi-status]').textContent(), 'Vi siete trovati ♡');
  assert.equal(await page.locator('[data-toccatevi-kiss] svg').count(), 2, 'the two characters kiss');
  await page.screenshot({ path: path.join(ROOT, '.claude', 'prova-trovami-incontro.png') });
  await page.evaluate(() => window.UsTrovami.onTouch({ u: 'b1', k: 'up' }));
  assert.equal(await page.locator('[data-toccatevi-kiss] svg').count(), 0);
  await page.mouse.up();
  await page.click('[data-toccatevi-close]');
  assert.deepEqual((await sent(page)).slice(-2), ['up', 'bye']);

  // Their call while I am elsewhere in US: «here» at once, the banner; «Eccomi» opens it, no ring of mine.
  const before = await page.evaluate(() => [window.__PUSH.filter((p) => p === 'touch').length, window.__SENT.filter((m) => m.k === 'call').length]);
  await page.evaluate(() => window.UsTrovami.onTouch({ u: 'b1', k: 'call', id: 'abc' }));
  assert.deepEqual(await page.evaluate(() => window.__SENT.slice(-1)[0]), { event: 'touch', k: 'here', id: 'abc' });
  assert.match(await page.locator('.us-toccatevi-call').textContent(), /\S+ ti cerca/);
  assert.equal(await page.locator('.us-toccatevi-call-go').textContent(), 'Eccomi');
  await page.click('.us-toccatevi-call');
  assert.equal(await isOpen(page), true);
  assert.equal(await page.evaluate(() => window.__SENT.slice(-1)[0].k), 'open');
  assert.match(await page.locator('[data-toccatevi-status]').textContent(), /^\S+ ti cerca: metti il dito$/);
  assert.deepEqual(await page.evaluate(() => [window.__PUSH.filter((p) => p === 'touch').length, window.__SENT.filter((m) => m.k === 'call').length]), before);
  await page.click('[data-toccatevi-close]');

  // The reminder above the heart: «Prova» fills the ring once and rings no one; a hold is «Non dirmelo più».
  const n = await page.evaluate(() => window.__SENT.length);
  let held = 0;
  await page.exposeFunction('__held', () => { held += 1; });
  assert.equal(await page.evaluate(() => window.UsTrovami.ricorda({ text: 'Tieni premuto il cuore: la tua persona sente il tuo dito e vi cercate.', onHold: () => window.__held() })), true);
  assert.equal(await page.locator('.us-trovami-tip-go').textContent(), 'Prova');
  await page.screenshot({ path: path.join(ROOT, '.claude', 'prova-trovami-promemoria.png') });
  await page.click('.us-trovami-tip-go');
  assert.equal(await page.locator('.us-trovami-tip').count(), 0);
  assert.equal(await page.locator('#thinkButton .us-trovami-hold').count(), 1, 'the ring fills once');
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.__SENT.length), n, 'Prova rings no one');
  assert.equal(await isOpen(page), false);
  await page.evaluate(() => window.UsTrovami.ricorda({ text: 'x', onHold: () => window.__held() }));
  const tip = await center(page, '.us-trovami-tip-text');
  await page.mouse.move(tip.x, tip.y);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await page.waitForTimeout(100);
  assert.equal(held, 1, 'the hold asks «Non dirmelo più»');
  assert.deepEqual(errors, []);
});

test('trovami on the iPhone (1.7.1): real vibrations, not the faint ticks; the heartbeat is two; Android keeps its own', async (t) => {
  const app = await openApp(t);
  if (!app) return;
  const { page, errors } = app;
  await page.evaluate(() => {
    window.__BUZZ = []; window.__TICKS = [];
    window.UsFeedback.buzz = (ms) => { window.__BUZZ.push(ms); return true; };
    for (const k of ['tap', 'action', 'success', 'attention']) window.UsFeedback[k] = () => { window.__TICKS.push(k); return true; };
    window.UsPlatform = { ...window.UsPlatform, platformName: 'ios' };
    window.UsTrovami.open();
  });
  const pad = await page.locator('[data-toccatevi-pad]').boundingBox();
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(100);
  assert.equal((await page.evaluate(() => window.__BUZZ))[0], 60, 'the finger down: a short real vibration');
  // Their finger on the same point: the heartbeat, two vibrations with a pause.
  await page.evaluate(() => { window.__BUZZ = []; window.UsTrovami.onTouch({ u: 'b1', k: 'move', x: 0.5, y: 0.5 }); });
  await page.waitForTimeout(500);
  const beat = await page.evaluate(() => window.__BUZZ);
  assert.ok(beat.filter((ms) => ms === 120).length >= 2, `the heartbeat together: ${JSON.stringify(beat)}`);
  assert.deepEqual(await page.evaluate(() => window.__TICKS), [], 'on the iPhone no tick goes through the generic feedback');
  await page.mouse.up();
  // Android (and the web): the feedback engine, as before.
  await page.evaluate(() => { window.__BUZZ = []; window.UsPlatform = { ...window.UsPlatform, platformName: 'android' }; });
  await page.mouse.down();
  await page.waitForTimeout(100);
  assert.deepEqual(await page.evaluate(() => window.__BUZZ), []);
  assert.ok((await page.evaluate(() => window.__TICKS)).includes('tap'));
  await page.mouse.up();
  assert.deepEqual(errors, []);
});

test('trovami: far apart a beat every ~0.9 s, close every ~0.16 s', () => {
  // The rule is plain arithmetic, read from the file itself.
  const src = read('toccatevi.js');
  assert.match(src, /const interval = \(dist\) => Math\.round\(160 \+ Math\.min\(1, dist \/ 0\.9\) \* 740\);/);
  const interval = (dist) => Math.round(160 + Math.min(1, dist / 0.9) * 740);
  assert.equal(interval(0), 160);
  assert.equal(interval(0.9), 900);
  assert.equal(interval(1.4), 900);
});
