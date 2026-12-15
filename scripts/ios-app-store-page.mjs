// App Store page of US (App Store Connect API): screenshots and texts of the
// version being prepared, Italian and English. Never submits for review.
//
//   1. find the app and the editable App Store version (or create one);
//   2. name and subtitle (app info), description, keywords and promotional
//      text (version) for every locale in the texts file;
//   3. replace the 6.9" iPhone screenshots (APP_IPHONE_67) of each locale.
//
//   node scripts/ios-app-store-page.mjs <images-dir> <texts.json>
// Images: ios-it-01.png … ios-it-08.png, ios-en-01.png … (1320×2868).
// US_DRY_RUN=false writes; anything else only reads and says what it would do.
// Reads ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH from the environment.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ascToken, client, BUNDLE_ID } from './ios-asc-signing.mjs';
import { pngSize } from './play-listing-images.mjs';

export const DISPLAY_TYPE = 'APP_IPHONE_67';
export const SIZE = [1320, 2868];
export const SCREENSHOTS = 8;
export const LIMITS = { name: 30, subtitle: 30, promotionalText: 170, keywords: 100, description: 4000 };
// Text file group → App Store Connect locale.
export const LOCALES = { it: 'it', en: 'en-US' };
const EDITABLE = new Set(['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY']);

export function checkTexts(texts) {
  for (const group of Object.keys(LOCALES)) {
    for (const [field, max] of Object.entries(LIMITS)) {
      const value = texts?.[group]?.[field];
      if (typeof value !== 'string' || !value.trim()) throw new Error(`Manca ${field} (${group})`);
      if ([...value].length > max) throw new Error(`${field} (${group}) supera ${max} caratteri`);
    }
  }
  return texts;
}

export async function loadScreens(dir, read = readFile) {
  const out = {};
  for (const group of Object.keys(LOCALES)) {
    out[group] = [];
    for (let i = 1; i <= SCREENSHOTS; i += 1) {
      const name = `ios-${group}-${String(i).padStart(2, '0')}.png`;
      const bytes = new Uint8Array(await read(path.join(dir, name)));
      const size = pngSize(bytes);
      if (!size) throw new Error(`${name} non è un PNG`);
      if (size[0] !== SIZE[0] || size[1] !== SIZE[1]) throw new Error(`${name} è ${size[0]}×${size[1]}, serve ${SIZE[0]}×${SIZE[1]}`);
      out[group].push({ name, bytes });
    }
  }
  return out;
}

const stateOf = (v) => v?.attributes?.appVersionState || v?.attributes?.appStoreState || '';

async function uploadScreenshot({ call, put, setId, file }) {
  const reserved = await call('POST', '/v1/appScreenshots', { data: {
    type: 'appScreenshots',
    attributes: { fileName: file.name, fileSize: file.bytes.length },
    relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: setId } } }
  } });
  const id = reserved.data.id;
  for (const op of reserved.data.attributes.uploadOperations || []) {
    const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
    await put(op.method || 'PUT', op.url, headers, file.bytes.subarray(op.offset, op.offset + op.length));
  }
  await call('PATCH', `/v1/appScreenshots/${id}`, { data: {
    type: 'appScreenshots', id,
    attributes: { uploaded: true, sourceFileChecksum: createHash('md5').update(file.bytes).digest('hex') }
  } });
  return id;
}

export async function updatePage({ call, put, texts, screens, versionString = '1.7.0', dryRun = true, bundleIdentifier = BUNDLE_ID, log = console.log }) {
  const apps = (await call('GET', `/v1/apps?filter[bundleId]=${encodeURIComponent(bundleIdentifier)}&limit=10`)).data || [];
  const app = apps.find((a) => a.attributes?.bundleId === bundleIdentifier);
  if (!app) throw new Error(`App ${bundleIdentifier} non trovata in App Store Connect.`);
  log(`App «${app.attributes?.name}», lingua principale ${app.attributes?.primaryLocale}`);

  const versions = (await call('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=20`)).data || [];
  for (const v of versions) log(`Versione ${v.attributes?.versionString}: ${stateOf(v)}`);
  let version = versions.find((v) => EDITABLE.has(stateOf(v)));
  if (!version) {
    log(`Nessuna versione in preparazione: ${dryRun ? 'creerei' : 'creo'} la ${versionString}`);
    if (dryRun) return { dryRun: true };
    version = (await call('POST', '/v1/appStoreVersions', { data: {
      type: 'appStoreVersions', attributes: { platform: 'IOS', versionString },
      relationships: { app: { data: { type: 'apps', id: app.id } } }
    } })).data;
  }
  log(`Versione in preparazione: ${version.attributes?.versionString} (${stateOf(version)})`);

  const infos = (await call('GET', `/v1/apps/${app.id}/appInfos?limit=10`)).data || [];
  const info = infos.find((i) => EDITABLE.has(i.attributes?.appStoreState || i.attributes?.state)) || infos.find((i) => !['READY_FOR_DISTRIBUTION', 'READY_FOR_SALE', 'REPLACED_WITH_NEW_INFO'].includes(i.attributes?.state || i.attributes?.appStoreState));
  if (!info) throw new Error('Nessuna scheda App Info modificabile');
  const infoLocs = (await call('GET', `/v1/appInfos/${info.id}/appInfoLocalizations?limit=50`)).data || [];
  const versionLocs = (await call('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`)).data || [];

  for (const [group, locale] of Object.entries(LOCALES)) {
    const t = texts[group];
    let infoLoc = infoLocs.find((l) => l.attributes?.locale === locale);
    let verLoc = versionLocs.find((l) => l.attributes?.locale === locale);
    if (dryRun) {
      log(`${locale}: nome «${infoLoc?.attributes?.name || '—'}» → «${t.name}», sottotitolo «${infoLoc?.attributes?.subtitle || '—'}» → «${t.subtitle}»${verLoc ? '' : ' (lingua nuova)'}`);
      if (verLoc) {
        const sets = (await call('GET', `/v1/appStoreVersionLocalizations/${verLoc.id}/appScreenshotSets?limit=50`)).data || [];
        log(`${locale}: gruppi di schermate ora: ${sets.map((s) => s.attributes?.screenshotDisplayType).join(', ') || 'nessuno'}; metterei ${screens[group].length} schermate ${DISPLAY_TYPE}`);
      }
      continue;
    }
    const infoAttrs = { name: t.name, subtitle: t.subtitle };
    if (infoLoc) await call('PATCH', `/v1/appInfoLocalizations/${infoLoc.id}`, { data: { type: 'appInfoLocalizations', id: infoLoc.id, attributes: infoAttrs } });
    else infoLoc = (await call('POST', '/v1/appInfoLocalizations', { data: { type: 'appInfoLocalizations', attributes: { locale, ...infoAttrs }, relationships: { appInfo: { data: { type: 'appInfos', id: info.id } } } } })).data;
    // A new app info language makes Apple create the version language too.
    if (!verLoc) verLoc = ((await call('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`)).data || []).find((l) => l.attributes?.locale === locale);
    const verAttrs = { description: t.description, keywords: t.keywords, promotionalText: t.promotionalText };
    if (verLoc) await call('PATCH', `/v1/appStoreVersionLocalizations/${verLoc.id}`, { data: { type: 'appStoreVersionLocalizations', id: verLoc.id, attributes: verAttrs } });
    else verLoc = (await call('POST', '/v1/appStoreVersionLocalizations', { data: { type: 'appStoreVersionLocalizations', attributes: { locale, ...verAttrs }, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } } } } })).data;
    log(`${locale}: nome, sottotitolo e testi scritti («${t.name}»)`);

    const sets = (await call('GET', `/v1/appStoreVersionLocalizations/${verLoc.id}/appScreenshotSets?limit=50`)).data || [];
    let set = sets.find((s) => s.attributes?.screenshotDisplayType === DISPLAY_TYPE);
    if (set) {
      const old = (await call('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots?limit=50`)).data || [];
      for (const s of old) await call('DELETE', `/v1/appScreenshots/${s.id}`);
    } else {
      set = (await call('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: DISPLAY_TYPE }, relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: verLoc.id } } } } })).data;
    }
    const ids = [];
    for (const file of screens[group]) ids.push(await uploadScreenshot({ call, put, setId: set.id, file }));
    await call('PATCH', `/v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, { data: ids.map((id) => ({ type: 'appScreenshots', id })) });
    log(`${locale}: ${ids.length} schermate caricate`);
  }
  log(dryRun ? 'Prova: niente scritto' : 'Pagina App Store aggiornata. Non è stata inviata in revisione.');
  return { dryRun };
}

async function putPart(method, url, headers, body) {
  const response = await fetch(url, { method, headers, body });
  if (!response.ok) throw new Error(`Caricamento schermata → ${response.status}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const privateKeyPem = await readFile(process.env.ASC_KEY_PATH, 'utf8');
    const call = client({ token: ascToken({ keyId: process.env.ASC_KEY_ID, issuerId: process.env.ASC_ISSUER_ID, privateKeyPem }) });
    const texts = checkTexts(JSON.parse(await readFile(process.argv[3], 'utf8')));
    const screens = await loadScreens(process.argv[2]);
    await updatePage({ call, put: putPart, texts, screens, dryRun: process.env.US_DRY_RUN !== 'false' });
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
