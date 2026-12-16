'use strict';
// 1.7.1 (founder's video, 15/12/2026): on Android a cold start showed 1.6 s of black
// between the system splash and the opening. The splash now stays until the page has
// painted its first frame (UsSplashTheme.painted), never longer than 2.5 s, and the
// window behind the WebView has the splash's own dark instead of black.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('android: the splash is installed before the bridge and kept until the page paints', () => {
  const activity = read('android/app/src/main/java/com/usapp/us/UsActivity.java');
  const install = activity.indexOf('SplashScreen.installSplashScreen(this)');
  assert.ok(install > 0 && install < activity.indexOf('super.onCreate(savedInstanceState)'), 'installed before super.onCreate');
  assert.match(activity, /setKeepOnScreenCondition\(\(\) -> UsSplashThemePlugin\.keepSplash\(SystemClock\.elapsedRealtime\(\) - shownAt\)\)/);
  const plugin = read('native-plugins/us-splash-theme/android/src/main/java/com/usapp/splash/UsSplashThemePlugin.java');
  assert.match(plugin, /static final long KEEP_MAX_MS = 2500L;/);
  assert.match(plugin, /public void painted\(PluginCall call\) \{\s*webPainted = true;/);
  assert.match(plugin, /launchKind = launchKindOf\(savedInstanceState != null\);\s*webPainted = false;/);
  const styles = read('android/app/src/main/res/values/styles.xml');
  const app = styles.slice(styles.indexOf('<style name="AppTheme.NoActionBar"'), styles.indexOf('</style>', styles.indexOf('<style name="AppTheme.NoActionBar"')));
  assert.match(app, /<item name="android:windowBackground">@color\/us_splash_background<\/item>/);
});

test('the page says it has painted: two frames after the opening is in the page, Android only', () => {
  const html = read('index.html');
  const hook = html.indexOf('cap.Plugins.UsSplashTheme.painted');
  assert.ok(hook > 0, 'the hook is there');
  assert.ok(hook < html.indexOf('<div class="us-launch-intro" id="usLaunchIntro"'), 'before the opening, so it runs as the page is parsed');
  const script = html.slice(html.lastIndexOf('<script>', hook), html.indexOf('</script>', hook));
  assert.match(script, /cap\.getPlatform\?\.\(\) !== 'android'/);
  assert.match(script, /requestAnimationFrame\(\(\) => requestAnimationFrame\(say\)\)/);
});
