// Sends the prepared App Store version of US to App Review (App Store Connect
// API). Run after ios-app-store-review.mjs, which prepares everything and
// never submits. Before sending it checks that the version is the right one,
// that its build is the right one and that phone and demo account are there.
//
//   node scripts/ios-app-store-submit.mjs docs/store/app-store-review-1-7-2.json
// US_BUILD = build number. US_DRY_RUN=false sends; anything else only reads.
//
// The version keeps the MANUAL release: approved does not mean published.
// A version Apple rejected lives in a submission with unresolved issues: its
// item is marked resolved and the same submission goes back to Apple.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { ascToken, client, BUNDLE_ID } from './ios-asc-signing.mjs';
import { checkConfig, withBuild } from './ios-app-store-review.mjs';

const SENDABLE = new Set(['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED']);
const OPEN = new Set(['READY_FOR_REVIEW', 'UNRESOLVED_ISSUES']);
const BUSY = new Set(['WAITING_FOR_REVIEW', 'IN_REVIEW', 'CANCELING', 'COMPLETING']);
const stateOf = (v) => v?.attributes?.appVersionState || v?.attributes?.appStoreState || '';

export async function submitReview({ call, config, dryRun = true, bundleIdentifier = BUNDLE_ID, log = console.log }) {
  const write = async (method, url, body, what) => {
    log(`${dryRun ? 'Farei' : 'Faccio'}: ${what}`);
    return dryRun ? null : call(method, url, body);
  };
  const apps = (await call('GET', `/v1/apps?filter[bundleId]=${encodeURIComponent(bundleIdentifier)}&limit=10`)).data || [];
  const app = apps.find((a) => a.attributes?.bundleId === bundleIdentifier);
  if (!app) throw new Error(`App ${bundleIdentifier} non trovata in App Store Connect.`);

  const versions = (await call('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=20`)).data || [];
  const version = versions.find((v) => v.attributes?.versionString === config.versionString);
  if (!version) throw new Error(`Versione ${config.versionString} non trovata: prima «iOS App Store review prep»`);
  log(`Versione ${config.versionString}: ${stateOf(version)}, rilascio ${version.attributes?.releaseType || '—'}`);
  if (!SENDABLE.has(stateOf(version))) throw new Error(`La versione ${config.versionString} non si può inviare ora (${stateOf(version)})`);

  const build = (await call('GET', `/v1/appStoreVersions/${version.id}/build`)).data;
  if (build?.attributes?.version !== config.buildNumber) throw new Error(`Alla versione è collegata la build ${build?.attributes?.version || 'nessuna'}, non la ${config.buildNumber}`);
  if (build.attributes.processingState !== 'VALID') throw new Error(`Build ${config.buildNumber} non pronta (${build.attributes.processingState})`);
  const detail = (await call('GET', `/v1/appStoreVersions/${version.id}/appStoreReviewDetail`)).data?.attributes || {};
  if (!detail.contactPhone || !detail.demoAccountName || !detail.notes) throw new Error('Mancano telefono, account demo o note per la revisione');
  log(`Build ${config.buildNumber} collegata; telefono, account demo e note ci sono`);

  if (version.attributes?.releaseType !== 'MANUAL') {
    await write('PATCH', `/v1/appStoreVersions/${version.id}`, { data: { type: 'appStoreVersions', id: version.id, attributes: { releaseType: 'MANUAL' } } }, 'rilascio manuale dopo l’approvazione');
  }

  const submissions = (await call('GET', `/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&limit=50`)).data || [];
  for (const s of submissions) log(`Invio ${s.id}: ${s.attributes?.state}`);
  const busy = submissions.find((s) => BUSY.has(s.attributes?.state));
  if (busy) throw new Error(`C'è già un invio in corso (${busy.attributes.state})`);
  let submission = submissions.find((s) => OPEN.has(s.attributes?.state));
  let item = null;
  if (submission) {
    const items = (await call('GET', `/v1/reviewSubmissions/${submission.id}/items?include=appStoreVersion&limit=50`)).data || [];
    for (const i of items) log(`Elemento ${i.id}: ${i.attributes?.state}`);
    item = items.find((i) => i.relationships?.appStoreVersion?.data?.id === version.id) || null;
    if (items.some((i) => i !== item)) throw new Error('Nell’invio aperto c’è altro oltre a questa versione: guardarlo a mano');
  } else {
    submission = (await write('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: app.id } } } } }, 'apro un invio nuovo'))?.data || { id: '(nuovo)' };
  }
  if (!item) {
    await write('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: {
      reviewSubmission: { data: { type: 'reviewSubmissions', id: submission.id } },
      appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } }
    } } }, `metto la ${config.versionString} nell’invio`);
  } else if (submission.attributes?.state === 'UNRESOLVED_ISSUES') {
    await write('PATCH', `/v1/reviewSubmissionItems/${item.id}`, { data: { type: 'reviewSubmissionItems', id: item.id, attributes: { resolved: true } } }, 'segno il problema come risolto');
  }
  const sent = await write('PATCH', `/v1/reviewSubmissions/${submission.id}`, { data: { type: 'reviewSubmissions', id: submission.id, attributes: { submitted: true } } }, `invio la ${config.versionString} (${config.buildNumber}) ad Apple`);
  log(dryRun ? 'Prova: niente inviato' : `Inviata ad Apple: ${sent?.data?.attributes?.state || 'stato non letto'}`);
  return { dryRun, state: sent?.data?.attributes?.state || null };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const privateKeyPem = await readFile(process.env.ASC_KEY_PATH, 'utf8');
    const call = client({ token: ascToken({ keyId: process.env.ASC_KEY_ID, issuerId: process.env.ASC_ISSUER_ID, privateKeyPem }) });
    const config = checkConfig(withBuild(JSON.parse(await readFile(process.argv[2], 'utf8')), process.env.US_BUILD));
    await submitReview({ call, config, dryRun: process.env.US_DRY_RUN !== 'false' });
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
