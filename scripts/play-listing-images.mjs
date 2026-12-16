// Replaces the graphics of the Google Play store listing (Android Publisher
// API v3): phone screenshots, feature graphic and icon, for every listing
// language whose code starts with "it" or "en"; with a texts file (JSON,
// it/en: title, shortDescription, fullDescription) also the listing texts.
// Other image types and other languages are left as they are.
//
// Run only by android-play-listing.yml, from main, in the GitHub environment
// `play-deploy`. With dryRun it reads the listing and throws the edit away.
// The files come from a GitHub release, flat names:
//   it-01.png … it-08.png, it-feature.png, en-01.png … en-08.png,
//   en-feature.png, icon.png
//
// Never prints the service-account key or the access token.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseServiceAccount, signedAssertion, PACKAGE_NAME } from './play-upload-internal.mjs';

const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const UPLOAD = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications';
export const SCREENSHOTS = 8;
export const SIZES = { phone: [1080, 1920], feature: [1024, 500], icon: [512, 512] };

// PNG width and height from the IHDR chunk.
export function pngSize(bytes) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!(bytes instanceof Uint8Array) || bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return [view.getUint32(16), view.getUint32(20)];
}

export function groupFor(language) {
  const code = String(language).toLowerCase();
  if (code === 'it' || code.startsWith('it-')) return 'it';
  if (code === 'en' || code.startsWith('en-')) return 'en';
  return null;
}

function check(name, bytes, [w, h]) {
  const size = pngSize(bytes);
  if (!size) throw new Error(`${name} non è un PNG`);
  if (size[0] !== w || size[1] !== h) throw new Error(`${name} è ${size[0]}×${size[1]}, serve ${w}×${h}`);
  if (bytes.length > 8 * 1024 * 1024) throw new Error(`${name} supera 8 MB`);
  return bytes;
}

// { it: { phone: [8 PNG], feature }, en: {...}, icon }
export async function loadSet(dir, read = readFile) {
  const file = async (name) => new Uint8Array(await read(path.join(dir, name)));
  const set = { icon: check('icon.png', await file('icon.png'), SIZES.icon) };
  for (const group of ['it', 'en']) {
    const phone = [];
    for (let i = 1; i <= SCREENSHOTS; i += 1) {
      const name = `${group}-${String(i).padStart(2, '0')}.png`;
      phone.push(check(name, await file(name), SIZES.phone));
    }
    set[group] = { phone, feature: check(`${group}-feature.png`, await file(`${group}-feature.png`), SIZES.feature) };
  }
  return set;
}

export const LIMITS = { title: 30, shortDescription: 80, fullDescription: 4000 };

// { it: { title, shortDescription, fullDescription }, en: {...} }
export function checkTexts(texts) {
  for (const group of ['it', 'en']) {
    for (const [field, max] of Object.entries(LIMITS)) {
      const value = texts?.[group]?.[field];
      if (typeof value !== 'string' || !value.trim()) throw new Error(`Manca ${field} (${group})`);
      if ([...value].length > max) throw new Error(`${field} (${group}) supera ${max} caratteri`);
    }
  }
  return texts;
}

async function call(fetchImpl, url, options, step) {
  const response = await fetchImpl(url, options);
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!response.ok) {
    const reason = body?.error?.message || body?.error_description || body?.error || `HTTP ${response.status}`;
    throw new Error(`${step}: ${String(reason).slice(0, 300)}`);
  }
  return body;
}

export async function replaceListingImages({ account, set, texts = null, addLanguages = [], dryRun = true, fetchImpl = fetch, log = console.log }) {
  const token = await call(fetchImpl, account.tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signedAssertion(account) }).toString()
  }, 'Accesso a Google');
  const auth = { Authorization: `Bearer ${token.access_token}` };
  const app = `${API}/${PACKAGE_NAME}`;

  const edit = await call(fetchImpl, `${app}/edits`, { method: 'POST', headers: auth }, 'Apertura modifica');
  const base = `${app}/edits/${edit.id}`;
  const upBase = `${UPLOAD}/${PACKAGE_NAME}/edits/${edit.id}`;
  log(`Modifica Play aperta (${edit.id})`);

  const listings = (await call(fetchImpl, `${base}/listings`, { headers: auth }, 'Lettura scheda'))?.listings || [];
  const languages = listings.map((l) => l.language);
  log(`Lingue della scheda: ${languages.join(', ') || 'nessuna'}`);
  const targets = languages.filter((l) => groupFor(l));
  // New listing languages (e.g. en-US): created with their texts, then they
  // get the images like the others.
  for (const language of addLanguages) {
    if (languages.includes(language)) continue;
    const text = texts?.[groupFor(language)];
    if (!text) throw new Error(`Per aggiungere ${language} servono i testi`);
    if (dryRun) log(`${language}: scheda nuova, la creerei con «${text.title}»`);
    else {
      await call(fetchImpl, `${base}/listings/${language}`, {
        method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ language, title: text.title, shortDescription: text.shortDescription, fullDescription: text.fullDescription })
      }, `Nuova scheda ${language}`);
      log(`${language}: scheda nuova creata`);
    }
    targets.push(language);
  }
  if (!targets.length) throw new Error('Nessuna lingua italiana o inglese nella scheda');
  for (const l of languages.filter((x) => !groupFor(x))) log(`${l}: lasciata com'è`);

  const done = [];
  for (const language of targets) {
    const group = set[groupFor(language)];
    const text = texts?.[groupFor(language)];
    if (dryRun && !languages.includes(language)) continue;
    if (dryRun) {
      const now = await call(fetchImpl, `${base}/listings/${language}/phoneScreenshots`, { headers: auth }, `Schermate ${language}`);
      const current = listings.find((l) => l.language === language);
      log(`${language}: ora ${(now?.images || []).length} schermate, ne metterei ${group.phone.length} + primo piano + icona`);
      if (text) log(`${language}: titolo «${current?.title || ''}» → «${text.title}»`);
      continue;
    }
    if (text) {
      await call(fetchImpl, `${base}/listings/${language}`, {
        method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: text.title, shortDescription: text.shortDescription, fullDescription: text.fullDescription })
      }, `Testi ${language}`);
      log(`${language}: titolo e descrizioni aggiornati («${text.title}»)`);
    }
    const put = async (type, bytes) => call(fetchImpl, `${upBase}/listings/${language}/${type}?uploadType=media`, {
      method: 'POST', headers: { ...auth, 'Content-Type': 'image/png' }, body: bytes
    }, `Caricamento ${type} ${language}`);
    for (const type of ['phoneScreenshots', 'featureGraphic', 'icon']) {
      await call(fetchImpl, `${base}/listings/${language}/${type}`, { method: 'DELETE', headers: auth }, `Pulizia ${type} ${language}`);
    }
    for (const bytes of group.phone) await put('phoneScreenshots', bytes);
    await put('featureGraphic', group.feature);
    await put('icon', set.icon);
    log(`${language}: ${group.phone.length} schermate, primo piano e icona caricati`);
    done.push(language);
  }

  if (dryRun) {
    await call(fetchImpl, base, { method: 'DELETE', headers: auth }, 'Chiusura senza modifiche');
    log('Prova: nessuna modifica salvata');
    return { committed: false, languages: targets };
  }
  await call(fetchImpl, `${base}:commit`, { method: 'POST', headers: auth }, 'Invio a Google Play');
  log(`Inviata a Google Play: ${done.join(', ')}. La scheda cambia dopo la revisione di Google.`);
  return { committed: true, languages: done };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const account = parseServiceAccount(process.env.PLAY_SERVICE_ACCOUNT_JSON);
    const set = await loadSet(process.argv[2]);
    const texts = process.argv[3] ? checkTexts(JSON.parse(await readFile(process.argv[3], 'utf8'))) : null;
    const addLanguages = String(process.env.US_ADD_LANGUAGES || '').split(',').map((x) => x.trim()).filter(Boolean);
    for (const l of addLanguages) if (!groupFor(l)) throw new Error(`Lingua non gestita: ${l}`);
    await replaceListingImages({ account, set, texts, addLanguages, dryRun: process.env.US_DRY_RUN !== 'false' });
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
