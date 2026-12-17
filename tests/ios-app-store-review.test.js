// App Store review preparation: the config file, the age rating plan, the API
// sequence in dry run and for real, and the workflow behind ios-deploy.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const load = () => import(pathToFileURL(path.join(ROOT, 'scripts/ios-app-store-review.mjs')).href);
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/store/app-store-review-1-7-1.json'), 'utf8'));

function fakeAsc({ detail = null, attachedBuild = null, availability = null, rating = { gambling: null, violenceRealistic: 'NONE', messagingAndChat: null, kidsAgeBand: null } } = {}) {
  const calls = [];
  const call = async (method, url, body) => {
    calls.push({ method, url, body });
    if (url.startsWith('/v1/apps?')) return { data: [{ id: 'a1', attributes: { bundleId: 'app.uscouple', name: 'US' } }] };
    if (url.includes('/appStoreVersions?')) return { data: [{ id: 'v1', attributes: { versionString: '1.0', appVersionState: 'PREPARE_FOR_SUBMISSION' } }] };
    if (url.startsWith('/v1/builds?')) return { data: url.includes('502604') ? [{ id: 'b1', attributes: { version: '502604', processingState: 'VALID' } }] : [] };
    if (url === '/v1/appStoreVersions/v1/build') return { data: attachedBuild };
    if (url.includes('/appStoreVersionLocalizations?')) return { data: [{ id: 'vl-it', attributes: { locale: 'it' } }, { id: 'vl-en', attributes: { locale: 'en-US', supportUrl: config.urls.en.supportUrl, marketingUrl: config.urls.en.marketingUrl } }] };
    if (url.includes('/appInfos?')) return { data: [{ id: 'i1', attributes: { state: 'PREPARE_FOR_SUBMISSION' } }] };
    if (url.includes('/appInfoLocalizations?')) return { data: [{ id: 'il-it', attributes: { locale: 'it' } }, { id: 'il-en', attributes: { locale: 'en-US', privacyPolicyUrl: config.urls.en.privacyPolicyUrl } }] };
    if (url === '/v1/appInfos/i1/primaryCategory') return { data: { id: 'LIFESTYLE' } };
    if (url === '/v1/appInfos/i1/ageRatingDeclaration') return { data: { id: 'r1', attributes: rating } };
    if (url === '/v1/appStoreVersions/v1/appStoreReviewDetail') return { data: detail };
    if (url.endsWith('/appAvailabilityV2')) { if (availability) return { data: availability }; throw new Error('GET → 404'); }
    if (url === '/v1/territories?limit=200') return { data: [{ id: 'ITA' }, { id: 'USA' }, { id: 'CHN' }] };
    if (url.endsWith('/appPriceSchedule')) throw new Error('404');
    return { data: {} };
  };
  return { calls, call };
}
const writes = (calls) => calls.filter((c) => c.method !== 'GET');

test('app store review: the 1.7.1 file is complete and keeps credentials out', async () => {
  const { checkConfig } = await load();
  checkConfig(config);
  assert.equal(config.versionString, '1.7.1');
  assert.equal(config.buildNumber, '502604');
  assert.throws(() => checkConfig({ ...config, review: { ...config.review, demoAccountPassword: 'x' } }), /a mano/);
  assert.throws(() => checkConfig({ ...config, review: { ...config.review, contactPhone: '+39' } }), /a mano/);
  assert.throws(() => checkConfig({ ...config, urls: { ...config.urls, en: {} } }), /supportUrl \(en\)/);
  assert.throws(() => checkConfig({ ...config, versionString: '1.7' }), /versionString/);
  assert.doesNotMatch(JSON.stringify(config), /Beatrice|Bea\b/);
});

test('app store review: age rating answers only the questions App Store Connect has', async () => {
  const { ageRatingPlan } = await load();
  const plan = ageRatingPlan({ gambling: null, violenceRealistic: 'NONE', lootBox: null, kidsAgeBand: null }, { gambling: false, violenceRealistic: 'NONE', newThing: true, kidsAgeBand: null });
  assert.deepEqual(plan.set, { gambling: false });
  assert.deepEqual(plan.unknown, ['newThing']);
  assert.deepEqual(plan.unanswered, ['lootBox']);
});

test('app store review: the dry run only reads', async () => {
  const { prepareReview } = await load();
  const asc = fakeAsc();
  const log = [];
  const result = await prepareReview({ call: asc.call, config, log: (l) => log.push(l) });
  assert.equal(result.dryRun, true);
  assert.deepEqual(writes(asc.calls), []);
  const text = log.join('\n');
  assert.match(text, /Farei: versione 1\.0 → .*1\.7\.1/);
  assert.match(text, /Farei: collego la build 502604/);
  assert.match(text, /Revisione: ancora da creare/);
  assert.match(text, /Farei: disponibilità: 2 paesi su 3 \(esclusi: CHN\)/);
  assert.match(text, /Prova: niente scritto/);
});

test('app store review: for real it renames, attaches the build, fills URLs, age and review notes, never submits', async () => {
  const { prepareReview } = await load();
  const asc = fakeAsc();
  await prepareReview({ call: asc.call, config, dryRun: false, log: () => {} });
  const w = writes(asc.calls);
  const find = (method, url) => w.find((c) => c.method === method && c.url === url);
  assert.deepEqual(find('PATCH', '/v1/appStoreVersions/v1').body.data.attributes, { versionString: '1.7.1', copyright: '2026 Francesco Monti' });
  assert.deepEqual(find('PATCH', '/v1/appStoreVersions/v1/relationships/build').body, { data: { type: 'builds', id: 'b1' } });
  assert.equal(find('PATCH', '/v1/appStoreVersionLocalizations/vl-it').body.data.attributes.supportUrl, 'https://www.uscouple.app/privacy');
  assert.equal(find('PATCH', '/v1/appStoreVersionLocalizations/vl-en'), undefined, 'English URLs already right');
  assert.equal(find('PATCH', '/v1/appInfoLocalizations/il-it').body.data.attributes.privacyPolicyUrl, 'https://www.uscouple.app/privacy');
  assert.equal(find('PATCH', '/v1/appInfos/i1'), undefined, 'category already Lifestyle');
  assert.equal(find('PATCH', '/v1/apps/a1').body.data.attributes.contentRightsDeclaration, 'USES_THIRD_PARTY_CONTENT');
  assert.deepEqual(find('PATCH', '/v1/ageRatingDeclarations/r1').body.data.attributes, { gambling: false, messagingAndChat: true });
  assert.equal(find('POST', '/v1/appStoreReviewDetails'), undefined, 'Apple wants the phone to create it: Francesco does');
  const availability = find('POST', '/v2/appAvailabilities').body;
  assert.deepEqual(availability.data.relationships.app.data, { type: 'apps', id: 'a1' });
  assert.deepEqual(availability.included.map((t) => [t.relationships.territory.data.id, t.attributes.available]), [['ITA', true], ['USA', true], ['CHN', false]]);
  assert.ok(!w.some((c) => /reviewSubmission|appStoreVersionSubmissions/.test(c.url)), 'never sends for review');
});

test('app store review: an existing review detail keeps phone and demo account', async () => {
  const { prepareReview } = await load();
  const asc = fakeAsc({ detail: { id: 'd1', attributes: { contactPhone: '+39 000', demoAccountName: 'demo', contactFirstName: 'Francesco' } }, attachedBuild: { id: 'b1' } });
  await prepareReview({ call: asc.call, config, dryRun: false, log: () => {} });
  const patch = writes(asc.calls).find((c) => c.url === '/v1/appStoreReviewDetails/d1').body.data.attributes;
  assert.ok(!('contactFirstName' in patch));
  assert.ok(!('contactPhone' in patch) && !('demoAccountName' in patch));
  assert.ok(!writes(asc.calls).some((c) => c.url.endsWith('/relationships/build')), 'build already attached');
});

test('app store review: availability is created once, every territory but the excluded ones', async () => {
  const { availabilityRequest, prepareReview } = await load();
  const body = availabilityRequest('a1', ['ITA', 'CHN', 'FRA'], { exclude: ['CHN'] });
  assert.equal(body.data.type, 'appAvailabilities');
  assert.equal(body.data.attributes.availableInNewTerritories, true);
  // Apple wants every territory in the request: the excluded ones as not available.
  assert.deepEqual(body.data.relationships.territoryAvailabilities.data.map((d) => d.id), ['${ta-ITA}', '${ta-CHN}', '${ta-FRA}']);
  assert.deepEqual(body.included.map((t) => [t.id, t.attributes.available, t.attributes.preOrderEnabled]), [['${ta-ITA}', true, false], ['${ta-CHN}', false, false], ['${ta-FRA}', true, false]]);
  assert.deepEqual(body.included.map((t) => t.relationships.territory.data.id), ['ITA', 'CHN', 'FRA']);
  assert.throws(() => availabilityRequest('a1', ['CHN'], { exclude: ['CHN'] }), /Nessun paese/);
  assert.deepEqual(config.availability, { exclude: ['CHN'], availableInNewTerritories: true });
  const asc = fakeAsc({ availability: { id: 'av1' } });
  await prepareReview({ call: asc.call, config, dryRun: false, log: () => {} });
  assert.ok(!writes(asc.calls).some((c) => c.url === '/v2/appAvailabilities'), 'an availability already set stays as it is');
});

test('app store review: a missing build stops before anything else', async () => {
  const { prepareReview } = await load();
  const asc = fakeAsc();
  await assert.rejects(prepareReview({ call: asc.call, config: { ...config, buildNumber: '1' }, dryRun: false, log: () => {} }), /Build 1 non trovata/);
});

test('app store review: workflow runs from main only, behind ios-deploy, dry run by default', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/ios-app-store-review.yml'), 'utf8');
  assert.match(yml, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(yml, /environment: ios-deploy/);
  assert.match(yml, /prova:[\s\S]*?default: true/);
  assert.match(yml, /node scripts\/ios-app-store-review\.mjs "\$US_CONFIG"/);
  assert.match(yml, /docs\/store\/\*\.json/);
  assert.match(yml, /rm -rf "\$RUNNER_TEMP\/asc"/);
});
