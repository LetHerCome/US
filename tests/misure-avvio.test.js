// Misure d'avvio (13/12/2026, piano D): how long an opening takes, on the phone.
// - UsBoot (index.html) keeps the steps of this opening and the long tasks;
// - at the end Android gets one «UsBoot» line and reportFullyDrawn() (UsSplashTheme.bootDone);
// - the last 10 stay on the phone for the hidden page of the Profile (seven taps on the version);
// - only numbers, the kind of opening and the build: never a personal datum.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const html = read('index.html');
const app = read('app.js');
const settings = read('settings.js');
const plugin = read('native-plugins/us-splash-theme/android/src/main/java/com/usapp/splash/UsSplashThemePlugin.java');

function bootModule() {
  const start = html.indexOf("// Misure d'avvio (13/12/2026, piano D)");
  assert.ok(start > 0, 'the measuring module is in index.html');
  const open = html.lastIndexOf('<script>', start);
  const close = html.indexOf('</script>', start);
  return html.slice(open + '<script>'.length, close);
}

function runBoot({ native = null, resumed = null, intro = false, saved = null } = {}) {
  let clock = 0;
  const store = new Map(saved ? [['us:boot-times:v1', JSON.stringify(saved)]] : []);
  const docListeners = {};
  const winListeners = {};
  const events = [];
  const calls = [];
  let observerCallback = null;
  let ready;
  const whenReady = new Promise((resolve) => { ready = resolve; });
  const introEl = { isConnected: intro };
  const document = {
    readyState: 'loading',
    addEventListener: (type, fn) => { (docListeners[type] ||= []).push(fn); },
    getElementById: (id) => (id === 'usLaunchIntro' ? introEl : null),
    querySelector: (sel) => (sel === 'meta[name="us-build"]' ? { content: 'us-staging-test-1' } : null)
  };
  class PerformanceObserver {
    constructor(fn) { observerCallback = fn; }
    observe(opts) { calls.push(['observe', opts]); }
  }
  const window = {
    document,
    performance: { now: () => clock },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    PerformanceObserver,
    requestAnimationFrame: (fn) => fn(),
    UsAppReady: { whenReady },
    UsForeground: { resumed },
    addEventListener: (type, fn) => { (winListeners[type] ||= []).push(fn); },
    dispatchEvent: (event) => { events.push(event); (winListeners[event.type] || []).forEach((fn) => fn(event)); },
    Capacitor: native && {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      isPluginAvailable: (name) => name === 'UsSplashTheme',
      Plugins: { UsSplashTheme: { bootDone: async (args) => { calls.push(['bootDone', args]); return native; } } }
    }
  };
  class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  vm.runInNewContext(bootModule(), { window, document, CustomEvent, Date: { now: () => 1765600000000 }, setTimeout: (fn, ms) => (ms >= 1000 ? 0 : fn()), clearTimeout: () => {}, Promise, JSON, Number, String, Math, Array, Object });
  const fireDoc = (type) => (docListeners[type] || []).forEach((fn) => fn());
  const measured = new Promise((resolve) => window.addEventListener('us:boot-measured', (e) => resolve(JSON.parse(JSON.stringify(e.detail)))));
  return {
    window, store, events, calls, measured,
    at: (ms) => { clock = ms; },
    interactive: () => { document.readyState = 'interactive'; fireDoc('readystatechange'); },
    loaded: () => fireDoc('DOMContentLoaded'),
    longTask: (duration) => observerCallback({ getEntries: () => [{ duration }] }),
    ready: (detail) => ready(detail),
    introDone: () => { introEl.isConnected = false; window.dispatchEvent({ type: 'us:launch-done' }); }
  };
}

test('UsBoot: in <head>, after UsAppReady and before every deferred script and the opening', () => {
  const at = html.indexOf("// Misure d'avvio (13/12/2026, piano D)");
  assert.ok(at > html.indexOf('w.UsAppReady = Object.freeze('), 'after UsAppReady');
  assert.ok(at < html.indexOf('<script defer'), 'before the deferred scripts');
  assert.ok(at < html.indexOf('</head>'));
  assert.ok(at < html.indexOf('id="usLaunchIntro"'));
  assert.match(bootModule(), /observe\(\{ type: 'longtask', buffered: true \}\)/);
});

test('UsBoot: the steps of a cold start, the long tasks until Oggi is in view, the Android line', async () => {
  const h = runBoot({ native: { process: 3400, activity: 3100, versionCode: '1797200000' } });
  h.at(180); h.interactive();
  h.at(950); h.loaded();
  h.at(1010); h.window.UsBoot.step('session');
  h.at(1620); h.window.UsBoot.step('couple');
  h.window.UsBoot.step('couple');
  h.longTask(120); h.longTask(80);
  h.at(2350);
  h.ready({ reason: 'oggi', at: 2300 });
  const record = await h.measured;
  assert.equal(record.kind, 'freddo');
  assert.deepEqual([record.page, record.script, record.session, record.couple, record.oggi, record.shown], [180, 950, 1010, 1620, 2300, 2350]);
  assert.deepEqual(record.lt, { n: 2, ms: 200, max: 120 });
  assert.equal(record.process, 3400);
  assert.equal(record.versionCode, '1797200000');
  const [, args] = h.calls.find(([name]) => name === 'bootDone');
  assert.equal(args.line, 'resumed=0 reason=oggi page=180 script=950 session=1010 couple=1620 oggi=2300 shown=2350 long=2/200/120');
  assert.match(args.line, /^[a-z0-9=/ ]+$/, 'numbers and fixed words only');
  // Long tasks after Oggi is in view are not part of the opening.
  h.longTask(500);
  const kept = JSON.parse(h.store.get('us:boot-times:v1'));
  assert.equal(kept.length, 1);
  assert.equal(kept[0].lt.n, 2);
});

test('UsBoot: the opening counts until it is gone; a warm process and a return say so', async () => {
  const h = runBoot({ native: { process: 900000, activity: 2600 }, intro: true });
  h.at(2000);
  h.ready({ reason: 'oggi', at: 1900 });
  await new Promise((r) => setImmediate(r));
  h.at(2800); h.introDone();
  const record = await h.measured;
  assert.equal(record.shown, 2800, 'in view when the opening is gone');
  assert.equal(record.kind, 'tiepido', 'the process was alive before this screen');

  const back = runBoot({ native: { process: 2900, activity: 2700 }, resumed: { page: 'home', y: 0, awayMs: 60000 } });
  back.ready({ reason: 'oggi', at: 1200 });
  assert.equal((await back.measured).kind, 'rientro');
});

test('UsBoot: the browser and the iPhone keep the times without the Android call', async () => {
  const h = runBoot();
  h.at(1500);
  h.ready({ reason: 'auth', at: 1400 });
  const record = await h.measured;
  assert.equal(record.kind, 'freddo');
  assert.equal(record.reason, 'auth');
  assert.equal(record.process, undefined);
  assert.equal(h.calls.some(([name]) => name === 'bootDone'), false);
});

test('UsBoot: the last 10 only, median and p90', async () => {
  const saved = Array.from({ length: 10 }, (_, i) => ({ at: i, kind: 'freddo', shown: 1000 + i }));
  const h = runBoot({ saved });
  h.at(4000);
  h.ready({ reason: 'oggi', at: 3900 });
  await h.measured;
  const list = h.window.UsBoot.list();
  assert.equal(list.length, 10);
  assert.equal(list[0].shown, 4000, 'the newest first');
  const { stats } = h.window.UsBoot;
  assert.deepEqual(JSON.parse(JSON.stringify(stats([5, 1, 3]))), { n: 3, median: 3, p90: 5 });
  assert.deepEqual(JSON.parse(JSON.stringify(stats([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]))), { n: 10, median: 6, p90: 9 });
  assert.equal(stats([]), null);
});

test('app.js marks the session and the couple checked by the server', () => {
  const session = app.indexOf("window.UsBoot?.step?.('session')");
  const couple = app.indexOf("window.UsBoot?.step?.('couple')");
  assert.ok(session > 0 && couple > session);
  assert.ok(couple > app.indexOf('const result=await usOnboarding.load(session);'), 'after the server answered');
  assert.ok(couple < app.indexOf("window.dispatchEvent(new CustomEvent('us-auth-resolved',{detail:{paired:true}}));"));
});

test('the opening tells UsBoot when it is gone', () => {
  assert.match(html, /intro\.remove\(\);\n\s+\/\/ Misure d'avvio[^\n]*\n[^\n]*\n\s+const detail = Object\.freeze\(\{ how: how \|\| 'errore', gap: Math\.round\(gap\), late \}\);\n\s+try \{ w\.UsLaunchDone = detail; \} catch \(_\) \{\}\n\s+try \{ w\.dispatchEvent\(new CustomEvent\('us:launch-done', \{ detail \}\)\); \} catch \(_\) \{\}/);
});

test('Profile: seven taps on the version open the hidden page of the times', () => {
  assert.match(settings, /function bindBootTimes\(\)\{/);
  assert.match(settings, /if\(taps>=7\)\{taps=0;bootTimesModal\(\);\}/);
  assert.match(settings, /\n  bindBootTimes\(\);\n/);
  assert.match(settings, /mediana \$\{bootMs\(s\.median\)\} · p90 \$\{bootMs\(s\.p90\)\}/);
});

test('Android: bootDone reports fully drawn and logs one clean UsBoot line', () => {
  assert.match(plugin, /public void bootDone\(PluginCall call\)/);
  assert.match(plugin, /current\.reportFullyDrawn\(\);/);
  assert.match(plugin, /Log\.i\(BOOT_TAG, cleanLine\(call\.getString\("line", ""\)\)/);
  assert.match(plugin, /static final String BOOT_TAG = "UsBoot";/);
  assert.match(plugin, /replaceAll\("\[\^A-Za-z0-9=\/ \._-\]", ""\)/);
});

test('scripts/misura-avvio.mjs reads am start, Fully drawn, the UsBoot line and the video', async () => {
  const m = await import(require('node:url').pathToFileURL(path.join(ROOT, 'scripts', 'misura-avvio.mjs')).href);
  assert.deepEqual(m.parseAmStart('Starting: Intent { }\nStatus: ok\nLaunchState: COLD\nActivity: x\nTotalTime: 812\nWaitTime: 830\nComplete\n'),
    { totalTime: 812, waitTime: 830, launchState: 'COLD', ok: true });
  assert.equal(m.parseDuration('Fully drawn com.usapp.us.staging/com.usapp.us.MainActivity: +2s345ms'), 2345);
  assert.equal(m.parseDuration('+845ms'), 845);
  assert.equal(m.parseDuration('+1m2s3ms'), 62003);
  assert.equal(m.parseFullyDrawn('I/ActivityTaskManager( 1): Fully drawn com.usapp.us.staging/com.usapp.us.MainActivity: +3s12ms\n', 'com.usapp.us.staging'), 3012);
  assert.equal(m.parseFullyDrawn('nothing here', 'com.usapp.us.staging'), null);
  const b = m.parseBootLine('I/UsBoot  ( 4242): resumed=1 reason=oggi page=180 script=950 oggi=2300 shown=2350 long=2/200/120 process=3400 activity=3100 vc=1797200000');
  assert.equal(b.resumed, true);
  assert.equal(b.shown, 2350);
  assert.equal(b.session, undefined);
  assert.equal(b.process, 3400);
  assert.equal(b.longMs, 200);
  assert.equal(b.vc, '1797200000');
  assert.deepEqual(m.stats([3, 1, 2, 10]), { n: 4, median: 3, p90: 10 });
  // Home still, the tap, the splash and the opening moving, then Oggi at rest.
  const frames = [{ t: 0, diff: 0 }, { t: 0.5, diff: 0.2 }, { t: 1.0, diff: 40 }, { t: 1.4, diff: 8 }, { t: 2.9, diff: 3 }, { t: 3.1, diff: 0.5 }, { t: 4.6, diff: 0.3 }];
  assert.deepEqual(m.videoTimes(frames), { tapToRestMs: 1900 });
  assert.equal(m.videoTimes([{ t: 0, diff: 0 }]), null);
});
