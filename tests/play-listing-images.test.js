// Play store listing images: file checks, the API sequence, the dry run,
// and the workflow that runs it behind the play-deploy environment.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { generateKeyPairSync } = require('node:crypto');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const load = () => import(pathToFileURL(path.join(ROOT, 'scripts/play-listing-images.mjs')).href);
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = {
  email: 'us-play@example.iam.gserviceaccount.com',
  key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  tokenUri: 'https://oauth2.googleapis.com/token'
};

function png(w, h) {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const v = new DataView(b.buffer);
  v.setUint32(16, w);
  v.setUint32(20, h);
  return b;
}

function files(overrides = {}) {
  const map = { 'icon.png': png(512, 512) };
  for (const g of ['it', 'en']) {
    for (let i = 1; i <= 8; i += 1) map[`${g}-0${i}.png`] = png(1080, 1920);
    map[`${g}-feature.png`] = png(1024, 500);
  }
  Object.assign(map, overrides);
  return async (p) => {
    const name = path.basename(p);
    if (!map[name]) throw new Error(`ENOENT ${name}`);
    return map[name];
  };
}

function fakeFetch(languages = ['it-IT', 'en-US', 'de-DE']) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, method: options.method || 'GET', headers: options.headers || {} });
    const reply = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (url === account.tokenUri) return reply({ access_token: 'tok' });
    if (url.endsWith('/edits')) return reply({ id: 'e1' });
    if (url.endsWith('/edits/e1/listings')) return reply({ listings: languages.map((language) => ({ language })) });
    if (url.endsWith('/phoneScreenshots') && (options.method || 'GET') === 'GET') return reply({ images: [{}, {}, {}] });
    return reply({});
  };
  return { calls, fetchImpl };
}

const short = (c) => `${c.method} ${c.url.replace(/https:\/\/[^/]+/, '').replace('/androidpublisher/v3/applications/com.usapp.us', '')}`;

test('play listing: reads PNG sizes and refuses wrong sizes', async () => {
  const { pngSize, loadSet } = await load();
  assert.deepEqual(pngSize(png(1080, 1920)), [1080, 1920]);
  assert.equal(pngSize(new Uint8Array(30)), null);
  const set = await loadSet('/x', files());
  assert.equal(set.it.phone.length, 8);
  assert.equal(set.en.phone.length, 8);
  await assert.rejects(loadSet('/x', files({ 'en-03.png': png(1320, 2868) })), /en-03\.png è 1320×2868, serve 1080×1920/);
  await assert.rejects(loadSet('/x', files({ 'icon.png': png(1024, 1024) })), /icon\.png/);
});

test('play listing: maps listing languages to the Italian or English set', async () => {
  const { groupFor } = await load();
  assert.equal(groupFor('it-IT'), 'it');
  assert.equal(groupFor('en-US'), 'en');
  assert.equal(groupFor('en-GB'), 'en');
  assert.equal(groupFor('de-DE'), null);
});

test('play listing: dry run reads and throws the edit away', async () => {
  const { loadSet, replaceListingImages } = await load();
  const set = await loadSet('/x', files());
  const { calls, fetchImpl } = fakeFetch();
  const result = await replaceListingImages({ account, set, dryRun: true, fetchImpl, log: () => {} });
  assert.deepEqual(result, { committed: false, languages: ['it-IT', 'en-US'] });
  assert.ok(!calls.some((c) => c.url.includes(':commit')));
  assert.ok(!calls.some((c) => c.url.includes('/upload/')));
  assert.equal(short(calls.at(-1)), 'DELETE /edits/e1');
});

test('play listing: replaces screenshots, feature graphic and icon, then commits', async () => {
  const { loadSet, replaceListingImages } = await load();
  const set = await loadSet('/x', files());
  const { calls, fetchImpl } = fakeFetch();
  const result = await replaceListingImages({ account, set, dryRun: false, fetchImpl, log: () => {} });
  assert.deepEqual(result, { committed: true, languages: ['it-IT', 'en-US'] });
  const it = calls.map(short).filter((s) => s.includes('/it-IT/'));
  assert.deepEqual(it.slice(0, 3), [
    'DELETE /edits/e1/listings/it-IT/phoneScreenshots',
    'DELETE /edits/e1/listings/it-IT/featureGraphic',
    'DELETE /edits/e1/listings/it-IT/icon'
  ]);
  assert.equal(it.filter((s) => s.includes('phoneScreenshots?uploadType=media')).length, 8);
  assert.ok(it.some((s) => s.includes('featureGraphic?uploadType=media')));
  assert.ok(it.some((s) => s.includes('icon?uploadType=media')));
  assert.ok(!calls.some((c) => c.url.includes('/de-DE/')));
  assert.equal(short(calls.at(-1)), 'POST /edits/e1:commit');
  assert.equal(calls[1].headers.Authorization, 'Bearer tok');
});

test('play listing: texts are checked against the Play limits and patched per language', async () => {
  const { loadSet, replaceListingImages, checkTexts } = await load();
  const texts = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/store/play-listing-1-7-0.json'), 'utf8'));
  checkTexts(texts);
  assert.equal(texts.it.title, 'US: il posto per voi due');
  assert.throws(() => checkTexts({ ...texts, en: { ...texts.en, title: 'x'.repeat(31) } }), /title \(en\) supera 30/);
  assert.throws(() => checkTexts({ it: texts.it }), /Manca title \(en\)/);
  const set = await loadSet('/x', files());
  const { calls, fetchImpl } = fakeFetch();
  const bodies = [];
  const spy = async (url, options = {}) => { if (options.method === 'PATCH') bodies.push({ url, body: JSON.parse(options.body) }); return fetchImpl(url, options); };
  await replaceListingImages({ account, set, texts, dryRun: false, fetchImpl: spy, log: () => {} });
  assert.deepEqual(bodies.map((b) => b.url.replace(/.*\/listings\//, '')), ['it-IT', 'en-US']);
  assert.equal(bodies[1].body.title, texts.en.title);
  assert.equal(bodies[0].body.fullDescription, texts.it.fullDescription);
  assert.ok(!calls.some((c) => c.method === 'PATCH' && c.url.includes('de-DE')));
});

test('play listing: a new listing language is created with its texts, then gets the images', async () => {
  const { loadSet, replaceListingImages } = await load();
  const texts = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/store/play-listing-1-7-0.json'), 'utf8'));
  const set = await loadSet('/x', files());
  const { calls, fetchImpl } = fakeFetch(['it-IT']);
  const dry = await replaceListingImages({ account, set, texts, addLanguages: ['en-US'], dryRun: true, fetchImpl, log: () => {} });
  assert.deepEqual(dry.languages, ['it-IT', 'en-US']);
  assert.ok(!calls.some((c) => c.method === 'PUT'));
  const real = fakeFetch(['it-IT']);
  const result = await replaceListingImages({ account, set, texts, addLanguages: ['en-US'], dryRun: false, fetchImpl: real.fetchImpl, log: () => {} });
  assert.deepEqual(result, { committed: true, languages: ['it-IT', 'en-US'] });
  const en = real.calls.map(short).filter((x) => x.includes('/en-US'));
  assert.equal(en[0], 'PUT /edits/e1/listings/en-US');
  assert.equal(en.filter((x) => x.includes('phoneScreenshots?uploadType=media')).length, 8);
  await assert.rejects(replaceListingImages({ account, set, addLanguages: ['en-US'], dryRun: true, fetchImpl, log: () => {} }), /servono i testi/);
});

test('play listing: workflow runs from main, in play-deploy, dry run by default', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/android-play-listing.yml'), 'utf8');
  assert.match(yml, /workflow_dispatch:/);
  assert.match(yml, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(yml, /environment: play-deploy/);
  assert.match(yml, /prova:[\s\S]*?default: true/);
  assert.match(yml, /permissions:\s*\n\s*contents: read/);
  assert.match(yml, /secrets\.PLAY_SERVICE_ACCOUNT_JSON/);
  assert.match(yml, /node scripts\/play-listing-images\.mjs/);
  assert.match(yml, /aggiungi_lingue:[\s\S]*?default: ''/);
});
