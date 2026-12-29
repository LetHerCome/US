// Sending US to the stores (24/12/2026): App Review and Play production.
// Fake APIs: what is written, in what order, and what stops before writing.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { generateKeyPairSync } = require('node:crypto');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const load = (f) => import(pathToFileURL(path.join(ROOT, 'scripts', f)).href);
const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/store', f), 'utf8'));
const quiet = () => {};

// ---- Apple ----
function asc({ state = 'REJECTED', build = '514600', submissions = [], items = [], detail = {}, releaseType = 'MANUAL' } = {}) {
  const writes = [];
  const call = async (method, url, body) => {
    if (method !== 'GET') { writes.push([method, url, body.data]); return { data: { id: 'new', attributes: { state: 'WAITING_FOR_REVIEW' } } }; }
    if (url.startsWith('/v1/apps?')) return { data: [{ id: 'a1', attributes: { bundleId: 'app.uscouple' } }] };
    if (url.includes('/appStoreVersions?')) return { data: [{ id: 'v1', attributes: { versionString: '1.7.2', appVersionState: state, releaseType } }] };
    if (url.endsWith('/build')) return { data: { id: 'b1', attributes: { version: build, processingState: 'VALID' } } };
    if (url.endsWith('/appStoreReviewDetail')) return { data: { attributes: { contactPhone: '+39', demoAccountName: 'demo', notes: 'n', ...detail } } };
    if (url.startsWith('/v1/reviewSubmissions?')) return { data: submissions };
    if (url.includes('/items?')) return { data: items };
    throw new Error(url);
  };
  return { call, writes };
}
const appleConfig = { ...json('app-store-review-1-7-2.json'), buildNumber: '514600' };
const rejected = { submissions: [{ id: 's1', attributes: { state: 'UNRESOLVED_ISSUES' } }, { id: 's0', attributes: { state: 'COMPLETE' } }], items: [{ id: 'i1', attributes: { state: 'REJECTED' }, relationships: { appStoreVersion: { data: { id: 'v1' } } } }] };

test('Apple: the 1.7.2 file is complete, takes the build from outside and keeps credentials out', async () => {
  const { checkConfig, withBuild } = await load('ios-app-store-review.mjs');
  const config = json('app-store-review-1-7-2.json');
  assert.throws(() => checkConfig(config), /buildNumber/);
  checkConfig(withBuild(config, ' 514600 '));
  assert.match(config.review.notes, /single "Continue" button/);
  assert.doesNotMatch(config.review.notes, /only when a feature is used: location/);
  assert.doesNotMatch(JSON.stringify(config), /Beatrice|password"/);
  const { checkTexts } = await load('ios-app-store-page.mjs');
  checkTexts(json('app-store-1-7-2.json'));
});

test('Apple: a rejected version goes back in its own submission, marked resolved', async () => {
  const { submitReview } = await load('ios-app-store-submit.mjs');
  const a = asc(rejected);
  assert.equal((await submitReview({ call: a.call, config: appleConfig, dryRun: false, log: quiet })).state, 'WAITING_FOR_REVIEW');
  assert.deepEqual(a.writes.map(([m, u, d]) => [m, u, d.attributes]), [
    ['PATCH', '/v1/reviewSubmissionItems/i1', { resolved: true }],
    ['PATCH', '/v1/reviewSubmissions/s1', { submitted: true }]
  ]);
});

test('Apple: with no open submission a new one is made; the release is always manual', async () => {
  const { submitReview } = await load('ios-app-store-submit.mjs');
  const a = asc({ state: 'PREPARE_FOR_SUBMISSION', releaseType: 'AFTER_APPROVAL' });
  await submitReview({ call: a.call, config: appleConfig, dryRun: false, log: quiet });
  assert.deepEqual(a.writes.map(([m, u]) => `${m} ${u}`), ['PATCH /v1/appStoreVersions/v1', 'POST /v1/reviewSubmissions', 'POST /v1/reviewSubmissionItems', 'PATCH /v1/reviewSubmissions/new']);
  assert.deepEqual(a.writes[0][2].attributes, { releaseType: 'MANUAL' });
});

test('Apple: the dry run writes nothing, and a wrong state, build or detail stops before writing', async () => {
  const { submitReview } = await load('ios-app-store-submit.mjs');
  const dry = asc(rejected);
  await submitReview({ call: dry.call, config: appleConfig, log: quiet });
  assert.deepEqual(dry.writes, []);
  for (const [setup, error] of [
    [{ state: 'WAITING_FOR_REVIEW' }, /non si può inviare/],
    [{ build: '502604' }, /502604/],
    [{ detail: { contactPhone: '' } }, /Mancano telefono/],
    [{ submissions: [{ id: 's9', attributes: { state: 'IN_REVIEW' } }] }, /invio in corso/],
    [{ ...rejected, items: [...rejected.items, { id: 'i2', attributes: {}, relationships: {} }] }, /altro oltre/]
  ]) {
    const a = asc(setup);
    await assert.rejects(submitReview({ call: a.call, config: appleConfig, dryRun: false, log: quiet }), error);
    assert.deepEqual(a.writes, []);
  }
});

// ---- Google ----
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = { email: 'x@example.iam.gserviceaccount.com', key: privateKey.export({ type: 'pkcs8', format: 'pem' }), tokenUri: 'https://oauth2.googleapis.com/token' };
const release = json('play-release-1-7-2.json');
const texts = json('play-listing-1-7-2.json');
function play({ internal = release.versionCode, countries = [{ countryCode: 'IT' }], fail = '' } = {}) {
  const calls = [];
  const fetchImpl = async (url, { method, body } = {}) => {
    const u = url.replace(/^.*applications\/com\.usapp\.us/, '');
    calls.push([method, u, body]);
    const reply = (status, b) => ({ ok: status < 300, status, text: async () => JSON.stringify(b) });
    if (fail && u.includes(fail)) return reply(400, { error: { message: 'manca una dichiarazione' } });
    if (url === account.tokenUri) return reply(200, { access_token: 't' });
    if (u === '/edits') return reply(200, { id: 'e1' });
    if (u.endsWith('/tracks')) return reply(200, { tracks: [{ track: 'internal', releases: [{ name: '1.7.2', versionCodes: [internal], status: 'completed' }] }] });
    if (u.endsWith('/countryAvailability/production')) return reply(200, { countries });
    if (u.endsWith('/listings')) return reply(200, { listings: [{ language: 'it-IT', fullDescription: 'x' }, { language: 'en-US', fullDescription: texts.en.fullDescription }] });
    return reply(200, {});
  };
  return { calls, fetchImpl, did: () => calls.slice(2).filter(([m]) => m !== 'GET').map(([m, u]) => `${m} ${u}`) };
}

test('Play: production gets the version of the internal track, notes in both languages, one edit', async () => {
  const { checkRelease, publishToProduction } = await load('play-production.mjs');
  checkRelease(release);
  (await load('play-listing-images.mjs')).checkTexts(texts);
  const p = play();
  assert.deepEqual(await publishToProduction({ account, release, texts, dryRun: false, fetchImpl: p.fetchImpl, log: quiet }), { committed: true });
  assert.deepEqual(p.did(), ['PUT /edits/e1/tracks/production', 'PATCH /edits/e1/listings/it-IT', 'POST /edits/e1:validate', 'POST /edits/e1:commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW']);
  const body = JSON.parse(p.calls.find(([m]) => m === 'PUT')[2]);
  assert.deepEqual(body.releases[0].versionCodes, [release.versionCode]);
  assert.deepEqual(body.releases[0].releaseNotes.map((n) => n.language), ['it-IT', 'en-US']);
});

test('Play: the dry run throws the edit away; a version not in the internal track, no country or a refusal send nothing', async () => {
  const { checkRelease, publishToProduction } = await load('play-production.mjs');
  const dry = play();
  await publishToProduction({ account, release, texts, fetchImpl: dry.fetchImpl, log: quiet });
  assert.equal(dry.did().at(-1), 'DELETE /edits/e1');
  for (const [setup, error] of [[{ internal: '1' }, /non è nel test interno/], [{ countries: [] }, /Nessun paese/], [{ fail: ':validate' }, /manca una dichiarazione/]]) {
    const p = play(setup);
    await assert.rejects(publishToProduction({ account, release, texts, dryRun: false, fetchImpl: p.fetchImpl, log: quiet }), error);
    assert.ok(!p.did().some((c) => c.includes(':commit')));
  }
  assert.throws(() => checkRelease({ ...release, releaseNotes: { ...release.releaseNotes, 'it-IT': 'x'.repeat(501) } }), /500/);
});

test('both workflows run by hand, from main only, dry run by default', () => {
  for (const [file, env] of [['ios-app-store-submit.yml', 'ios-deploy'], ['android-play-production.yml', 'play-deploy']]) {
    const yml = fs.readFileSync(path.join(ROOT, '.github/workflows', file), 'utf8');
    assert.match(yml, /if: github\.ref == 'refs\/heads\/main'/);
    assert.match(yml, new RegExp(`environment: ${env}`));
    assert.match(yml, /prova:[\s\S]*?default: true/);
    assert.doesNotMatch(yml, /\n {2}(push|pull_request|schedule):/);
  }
});
