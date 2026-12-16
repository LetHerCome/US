// App Store page: texts and screenshots checks, the API sequence, the dry run,
// and the workflow that runs it behind the ios-deploy environment.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const load = () => import(pathToFileURL(path.join(ROOT, 'scripts/ios-app-store-page.mjs')).href);
const texts = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/store/app-store-1-7-0.json'), 'utf8'));

function png(w, h) {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const v = new DataView(b.buffer);
  v.setUint32(16, w);
  v.setUint32(20, h);
  return b;
}
const reader = (bad = '') => async (p) => (path.basename(p) === bad ? png(1290, 2796) : png(1320, 2868));

function fakeAsc({ versions = [{ id: 'v1', attributes: { versionString: '1.0', appVersionState: 'PREPARE_FOR_SUBMISSION' } }], locales = ['it'] } = {}) {
  const calls = [];
  const puts = [];
  let n = 0;
  const call = async (method, url, body) => {
    calls.push({ method, url, body });
    if (url.startsWith('/v1/apps?')) return { data: [{ id: 'a1', attributes: { bundleId: 'app.uscouple', name: 'US', primaryLocale: 'it' } }] };
    if (url.includes('/appStoreVersions?')) return { data: versions };
    if (url === '/v1/appStoreVersions') return { data: { id: 'v9', attributes: { versionString: '1.7.0', appVersionState: 'PREPARE_FOR_SUBMISSION' } } };
    if (url.includes('/appInfos?')) return { data: [{ id: 'i1', attributes: { state: 'PREPARE_FOR_SUBMISSION' } }] };
    if (url.includes('/appInfoLocalizations?')) return { data: locales.map((l) => ({ id: `il-${l}`, attributes: { locale: l, name: 'US' } })) };
    if (url.includes('/appStoreVersionLocalizations?')) return { data: locales.map((l) => ({ id: `vl-${l}`, attributes: { locale: l } })) };
    if (method === 'POST' && url === '/v1/appInfoLocalizations') return { data: { id: 'il-new' } };
    if (method === 'POST' && url === '/v1/appStoreVersionLocalizations') return { data: { id: 'vl-new' } };
    if (url.includes('/appScreenshotSets?')) return { data: url.includes('vl-it') ? [{ id: 's-it', attributes: { screenshotDisplayType: 'APP_IPHONE_67' } }] : [] };
    if (method === 'POST' && url === '/v1/appScreenshotSets') return { data: { id: 's-new' } };
    if (url.includes('/appScreenshots?')) return { data: [{ id: 'old1' }, { id: 'old2' }] };
    if (method === 'POST' && url === '/v1/appScreenshots') {
      n += 1;
      const size = body.data.attributes.fileSize;
      return { data: { id: `shot${n}`, attributes: { uploadOperations: [{ method: 'PUT', url: `https://upload/${n}`, offset: 0, length: size, requestHeaders: [{ name: 'Content-Type', value: 'image/png' }] }] } } };
    }
    return { data: {} };
  };
  const put = async (method, url, headers, body) => { puts.push({ method, url, headers, length: body.length }); };
  return { calls, puts, call, put };
}

test('app store page: texts respect the App Store limits', async () => {
  const { checkTexts } = await load();
  checkTexts(texts);
  assert.equal(texts.it.name, 'US: il posto per voi due');
  assert.equal(texts.en.name, 'US: A Place for You Two');
  assert.throws(() => checkTexts({ ...texts, it: { ...texts.it, subtitle: 'x'.repeat(31) } }), /subtitle \(it\) supera 30/);
  assert.throws(() => checkTexts({ ...texts, en: { ...texts.en, keywords: '' } }), /Manca keywords \(en\)/);
});

test('app store page: screenshots must be 1320×2868 PNG, 8 per language', async () => {
  const { loadScreens } = await load();
  const screens = await loadScreens('/x', reader());
  assert.equal(screens.it.length, 8);
  assert.equal(screens.en[7].name, 'ios-en-08.png');
  await assert.rejects(loadScreens('/x', reader('ios-it-03.png')), /ios-it-03\.png è 1290×2796, serve 1320×2868/);
});

test('app store page: the dry run only reads', async () => {
  const { loadScreens, updatePage } = await load();
  const screens = await loadScreens('/x', reader());
  const asc = fakeAsc();
  await updatePage({ call: asc.call, put: asc.put, texts, screens, dryRun: true, log: () => {} });
  assert.ok(asc.calls.every((c) => c.method === 'GET'));
  assert.equal(asc.puts.length, 0);
});

test('app store page: writes texts, replaces screenshots, creates the missing language, never submits', async () => {
  const { loadScreens, updatePage } = await load();
  const screens = await loadScreens('/x', reader());
  const asc = fakeAsc();
  await updatePage({ call: asc.call, put: asc.put, texts, screens, dryRun: false, log: () => {} });
  const it = asc.calls.find((c) => c.method === 'PATCH' && c.url === '/v1/appInfoLocalizations/il-it');
  assert.deepEqual(it.body.data.attributes, { name: texts.it.name, subtitle: texts.it.subtitle });
  const en = asc.calls.find((c) => c.method === 'POST' && c.url === '/v1/appInfoLocalizations');
  assert.equal(en.body.data.attributes.locale, 'en-US');
  assert.deepEqual(asc.calls.filter((c) => c.method === 'DELETE').map((c) => c.url), ['/v1/appScreenshots/old1', '/v1/appScreenshots/old2']);
  assert.ok(asc.calls.some((c) => c.method === 'POST' && c.url === '/v1/appScreenshotSets' && c.body.data.attributes.screenshotDisplayType === 'APP_IPHONE_67'));
  assert.equal(asc.puts.length, 16);
  const commit = asc.calls.find((c) => c.method === 'PATCH' && c.url === '/v1/appScreenshots/shot1');
  assert.equal(commit.body.data.attributes.uploaded, true);
  assert.equal(commit.body.data.attributes.sourceFileChecksum, createHash('md5').update(png(1320, 2868)).digest('hex'));
  assert.ok(!asc.calls.some((c) => /appStoreVersionSubmissions|reviewSubmissions/.test(c.url)));
});

test('app store page: a version language that Apple made with the app info one is updated, not created again', async () => {
  const { loadScreens, updatePage } = await load();
  const screens = await loadScreens('/x', reader());
  const asc = fakeAsc();
  let created = false;
  const call = async (method, url, body) => {
    if (method === 'POST' && url === '/v1/appInfoLocalizations') created = true;
    if (created && method === 'GET' && url.includes('/appStoreVersionLocalizations?')) {
      asc.calls.push({ method, url });
      return { data: [{ id: 'vl-it', attributes: { locale: 'it' } }, { id: 'vl-en', attributes: { locale: 'en-US' } }] };
    }
    return asc.call(method, url, body);
  };
  await updatePage({ call, put: asc.put, texts, screens, dryRun: false, log: () => {} });
  assert.ok(!asc.calls.some((c) => c.method === 'POST' && c.url === '/v1/appStoreVersionLocalizations'));
  assert.ok(asc.calls.some((c) => c.method === 'PATCH' && c.url === '/v1/appStoreVersionLocalizations/vl-en'));
});

test('app store page: creates the 1.7.0 version only when none is being prepared', async () => {
  const { loadScreens, updatePage } = await load();
  const screens = await loadScreens('/x', reader());
  const asc = fakeAsc({ versions: [{ id: 'v0', attributes: { versionString: '1.0', appVersionState: 'READY_FOR_DISTRIBUTION' } }] });
  await updatePage({ call: asc.call, put: asc.put, texts, screens, dryRun: false, log: () => {} });
  const created = asc.calls.find((c) => c.method === 'POST' && c.url === '/v1/appStoreVersions');
  assert.equal(created.body.data.attributes.versionString, '1.7.0');
});

test('app store page: workflow is manual, main only, ios-deploy, dry run by default', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/ios-app-store-page.yml'), 'utf8');
  assert.match(yml, /workflow_dispatch:/);
  assert.match(yml, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(yml, /environment: ios-deploy/);
  assert.match(yml, /prova:[\s\S]*?default: true/);
  assert.match(yml, /permissions:\s*\n\s*contents: read/);
  assert.match(yml, /rm -rf "\$RUNNER_TEMP\/asc"/);
});
