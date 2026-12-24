// App Store review preparation of US (App Store Connect API): everything the
// version needs before «Add for Review» that the API can set. Never submits.
//
//   1. version number and copyright of the version being prepared;
//   2. the build (from TestFlight) attached to it;
//   3. support and marketing URL (version) and privacy URL (app info);
//   4. primary category and third-party content declaration;
//   5. age rating answers (only the questions App Store Connect returns);
//   6. App Review contact and notes. Phone and demo account stay to the
//      founder, by hand: they are personal data and credentials.
//
//   node scripts/ios-app-store-review.mjs docs/store/app-store-review-1-7-1.json
// US_DRY_RUN=false writes; anything else only reads and says what it would do.
// Reads ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH from the environment.
// App privacy («Privacy dell'app») has no API: it stays a manual step.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { ascToken, client, BUNDLE_ID } from './ios-asc-signing.mjs';

const EDITABLE = new Set(['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY']);
export const LOCALES = { it: 'it', en: 'en-US' };
const REVIEW_FIELDS = ['contactFirstName', 'contactLastName', 'contactEmail', 'notes'];
const stateOf = (v) => v?.attributes?.appVersionState || v?.attributes?.appStoreState || '';

// The build number is known only after TestFlight: it can come from the workflow.
export const withBuild = (config, build) => (build ? { ...config, buildNumber: String(build).trim() } : config);

export function checkConfig(config) {
  const fail = (m) => { throw new Error(m); };
  if (!/^\d+\.\d+\.\d+$/.test(config?.versionString || '')) fail('versionString deve essere tipo 1.7.1');
  if (!/^\d+$/.test(String(config?.buildNumber || ''))) fail('buildNumber deve essere un numero');
  for (const group of Object.keys(LOCALES)) {
    for (const key of ['supportUrl', 'privacyPolicyUrl']) {
      if (!/^https:\/\//.test(config?.urls?.[group]?.[key] || '')) fail(`Manca ${key} (${group})`);
    }
  }
  for (const key of REVIEW_FIELDS) if (!String(config?.review?.[key] || '').trim()) fail(`Manca review.${key}`);
  if ((config.review.notes || '').length > 4000) fail('review.notes supera 4000 caratteri');
  if (!config.ageRating || typeof config.ageRating !== 'object') fail('Manca ageRating');
  for (const key of ['demoAccountName', 'demoAccountPassword', 'contactPhone']) {
    if (key in config.review) fail(`review.${key} non va nel file: lo mette Francesco a mano`);
  }
  return config;
}

// Only the age rating questions App Store Connect actually has: an answer it
// does not know would make the whole PATCH fail, a question with no answer is
// reported so the file can be completed.
export function ageRatingPlan(current, answers) {
  const known = current || {};
  const set = {};
  const unknown = [];
  for (const [key, value] of Object.entries(answers)) {
    if (key in known) { if (known[key] !== value) set[key] = value; } else unknown.push(key);
  }
  const unanswered = Object.keys(known).filter((k) => known[k] === null && !(k in answers));
  return { set, unknown, unanswered };
}

// The first availability: every App Store territory but the excluded ones
// (China mainland needs an ICP filing number US does not have). Apple wants
// every territory in the request: the excluded ones go as not available.
export function availabilityRequest(appId, territoryIds, { exclude = [], availableInNewTerritories = true } = {}) {
  const skip = new Set(exclude);
  if (!territoryIds.some((id) => !skip.has(id))) throw new Error('Nessun paese da rendere disponibile');
  const local = (id) => '${ta-' + id + '}';
  return {
    data: {
      type: 'appAvailabilities',
      attributes: { availableInNewTerritories },
      relationships: {
        app: { data: { type: 'apps', id: appId } },
        territoryAvailabilities: { data: territoryIds.map((id) => ({ type: 'territoryAvailabilities', id: local(id) })) }
      }
    },
    included: territoryIds.map((id) => ({
      type: 'territoryAvailabilities',
      id: local(id),
      attributes: { available: !skip.has(id), preOrderEnabled: false },
      relationships: { territory: { data: { type: 'territories', id } } }
    }))
  };
}

async function optional(call, url) {
  try { return await call('GET', url); } catch (error) { return { error: error.message }; }
}

export async function prepareReview({ call, config, dryRun = true, bundleIdentifier = BUNDLE_ID, log = console.log }) {
  const write = async (method, url, body, what) => {
    log(`${dryRun ? 'Farei' : 'Faccio'}: ${what}`);
    if (!dryRun) return call(method, url, body);
    return null;
  };

  const apps = (await call('GET', `/v1/apps?filter[bundleId]=${encodeURIComponent(bundleIdentifier)}&limit=10`)).data || [];
  const app = apps.find((a) => a.attributes?.bundleId === bundleIdentifier);
  if (!app) throw new Error(`App ${bundleIdentifier} non trovata in App Store Connect.`);
  log(`App «${app.attributes?.name}», contenuti di terzi: ${app.attributes?.contentRightsDeclaration || '—'}`);

  // 1. Version.
  const versions = (await call('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=20`)).data || [];
  for (const v of versions) log(`Versione ${v.attributes?.versionString}: ${stateOf(v)}`);
  const version = versions.find((v) => EDITABLE.has(stateOf(v)));
  if (!version) throw new Error('Nessuna versione in preparazione: prima ios-app-store-page.');
  const verAttrs = {};
  if (version.attributes?.versionString !== config.versionString) verAttrs.versionString = config.versionString;
  if (config.copyright && version.attributes?.copyright !== config.copyright) verAttrs.copyright = config.copyright;
  if (Object.keys(verAttrs).length) {
    await write('PATCH', `/v1/appStoreVersions/${version.id}`, { data: { type: 'appStoreVersions', id: version.id, attributes: verAttrs } },
      `versione ${version.attributes?.versionString} → ${JSON.stringify(verAttrs)}`);
  } else log(`Versione ${config.versionString} e copyright già a posto`);

  // 2. Build.
  const builds = (await call('GET', `/v1/builds?filter[app]=${app.id}&filter[version]=${encodeURIComponent(config.buildNumber)}&limit=5`)).data || [];
  const build = builds[0];
  if (!build) throw new Error(`Build ${config.buildNumber} non trovata (ancora in elaborazione?)`);
  log(`Build ${config.buildNumber}: ${build.attributes?.processingState}, scade ${build.attributes?.expirationDate || '—'}, cifratura non esente: ${build.attributes?.usesNonExemptEncryption}`);
  const attached = (await optional(call, `/v1/appStoreVersions/${version.id}/build`)).data;
  if (attached?.id === build.id) log('Build già collegata alla versione');
  else await write('PATCH', `/v1/appStoreVersions/${version.id}/relationships/build`, { data: { type: 'builds', id: build.id } },
    `collego la build ${config.buildNumber} (ora: ${attached?.attributes?.version || 'nessuna'})`);

  // 3. URLs.
  const versionLocs = (await call('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`)).data || [];
  const infos = (await call('GET', `/v1/apps/${app.id}/appInfos?limit=10`)).data || [];
  const info = infos.find((i) => EDITABLE.has(i.attributes?.appStoreState || i.attributes?.state)) || infos[0];
  if (!info) throw new Error('Nessuna scheda App Info');
  const infoLocs = (await call('GET', `/v1/appInfos/${info.id}/appInfoLocalizations?limit=50`)).data || [];
  for (const [group, locale] of Object.entries(LOCALES)) {
    const urls = config.urls[group];
    const verLoc = versionLocs.find((l) => l.attributes?.locale === locale);
    const infoLoc = infoLocs.find((l) => l.attributes?.locale === locale);
    if (!verLoc || !infoLoc) { log(`${locale}: lingua mancante, prima ios-app-store-page`); continue; }
    const v = {};
    if (verLoc.attributes?.supportUrl !== urls.supportUrl) v.supportUrl = urls.supportUrl;
    const description = config.descriptions?.[group];
    if (description && verLoc.attributes?.description !== description) v.description = description;
    if (urls.marketingUrl && verLoc.attributes?.marketingUrl !== urls.marketingUrl) v.marketingUrl = urls.marketingUrl;
    if (Object.keys(v).length) await write('PATCH', `/v1/appStoreVersionLocalizations/${verLoc.id}`, { data: { type: 'appStoreVersionLocalizations', id: verLoc.id, attributes: v } }, `${locale}: ${JSON.stringify({ ...v, ...(v.description ? { description: `${v.description.length} caratteri` } : {}) })}`);
    if (infoLoc.attributes?.privacyPolicyUrl !== urls.privacyPolicyUrl) {
      await write('PATCH', `/v1/appInfoLocalizations/${infoLoc.id}`, { data: { type: 'appInfoLocalizations', id: infoLoc.id, attributes: { privacyPolicyUrl: urls.privacyPolicyUrl } } }, `${locale}: privacy ${urls.privacyPolicyUrl}`);
    }
  }

  // 4. Category and third-party content.
  if (config.primaryCategory) {
    const category = (await optional(call, `/v1/appInfos/${info.id}/primaryCategory`)).data;
    if (category?.id === config.primaryCategory) log(`Categoria già ${config.primaryCategory}`);
    else await write('PATCH', `/v1/appInfos/${info.id}`, { data: { type: 'appInfos', id: info.id, relationships: { primaryCategory: { data: { type: 'appCategories', id: config.primaryCategory } } } } },
      `categoria ${category?.id || 'nessuna'} → ${config.primaryCategory}`);
  }
  if (config.contentRightsDeclaration && app.attributes?.contentRightsDeclaration !== config.contentRightsDeclaration) {
    await write('PATCH', `/v1/apps/${app.id}`, { data: { type: 'apps', id: app.id, attributes: { contentRightsDeclaration: config.contentRightsDeclaration } } },
      `contenuti di terzi → ${config.contentRightsDeclaration}`);
  }

  // 5. Age rating.
  const rating = (await call('GET', `/v1/appInfos/${info.id}/ageRatingDeclaration`)).data;
  if (!rating) throw new Error('Questionario dell\'età non trovato');
  log(`Età, risposte ora: ${JSON.stringify(rating.attributes)}`);
  const plan = ageRatingPlan(rating.attributes, config.ageRating);
  if (plan.unknown.length) log(`Età: domande che App Store Connect non ha, saltate: ${plan.unknown.join(', ')}`);
  if (plan.unanswered.length) log(`::warning::Età: domande senza risposta nel file: ${plan.unanswered.join(', ')}`);
  if (Object.keys(plan.set).length) {
    await write('PATCH', `/v1/ageRatingDeclarations/${rating.id}`, { data: { type: 'ageRatingDeclarations', id: rating.id, attributes: plan.set } }, `età: ${JSON.stringify(plan.set)}`);
  } else log('Età già a posto');

  // 6. App Review contact and notes.
  const detail = (await optional(call, `/v1/appStoreVersions/${version.id}/appStoreReviewDetail`)).data;
  const want = Object.fromEntries(REVIEW_FIELDS.map((k) => [k, config.review[k]]));
  want.demoAccountRequired = true;
  if (detail?.id) {
    const a = detail.attributes || {};
    log(`Revisione ora: contatto ${a.contactFirstName || '—'} ${a.contactLastName || ''}, email ${a.contactEmail || '—'}, telefono ${a.contactPhone ? 'c\'è' : 'MANCA'}, account demo ${a.demoAccountName ? 'c\'è' : 'MANCA'}`);
    const diff = Object.fromEntries(Object.entries(want).filter(([k, v]) => a[k] !== v));
    if (Object.keys(diff).length) await write('PATCH', `/v1/appStoreReviewDetails/${detail.id}`, { data: { type: 'appStoreReviewDetails', id: detail.id, attributes: diff } }, `revisione: ${Object.keys(diff).join(', ')}`);
    else log('Contatto e note per la revisione già a posto');
  } else {
    // Apple creates this record only with a phone number, which Francesco types himself.
    log('::warning::Revisione: ancora da creare. Telefono e account demo li mette Francesco in App Store Connect; poi un nuovo giro aggiunge contatto e note.');
  }

  // Read-only extras, so the dry run says everything that is still missing.
  const availability = await optional(call, `/v1/apps/${app.id}/appAvailabilityV2`);
  const missing = /\b404\b/.test(availability.error || '');
  if (missing && config.availability) {
    const territories = ((await call('GET', '/v1/territories?limit=200')).data || []).map((t) => t.id);
    const body = availabilityRequest(app.id, territories, {
      exclude: config.availability.exclude || [],
      availableInNewTerritories: config.availability.availableInNewTerritories !== false
    });
    await write('POST', '/v2/appAvailabilities', body,
      `disponibilità: ${body.included.filter((t) => t.attributes.available).length} paesi su ${territories.length} (esclusi: ${(config.availability.exclude || []).join(', ') || 'nessuno'})`);
  } else {
    log(`Disponibilità: ${missing ? 'NON impostata: va scelta in App Store Connect › Prezzi e disponibilità' : availability.error ? `non letta (${availability.error})` : 'già impostata'}`);
  }
  const price = await optional(call, `/v1/apps/${app.id}/appPriceSchedule`);
  log(`Prezzo: ${price.error ? `non letto (${price.error})` : 'impostato'}`);

  log(dryRun ? 'Prova: niente scritto' : 'Fatto. Restano a mano telefono, account demo e Privacy dell\'app. Non è stato inviato.');
  return { dryRun, versionId: version.id, buildId: build.id };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const privateKeyPem = await readFile(process.env.ASC_KEY_PATH, 'utf8');
    const call = client({ token: ascToken({ keyId: process.env.ASC_KEY_ID, issuerId: process.env.ASC_ISSUER_ID, privateKeyPem }) });
    const config = checkConfig(withBuild(JSON.parse(await readFile(process.argv[2], 'utf8')), process.env.US_BUILD));
    if (config.texts) {
      const texts = JSON.parse(await readFile(config.texts, 'utf8'));
      config.descriptions = { it: texts.it.description, en: texts.en.description };
    }
    await prepareReview({ call, config, dryRun: process.env.US_DRY_RUN !== 'false' });
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
