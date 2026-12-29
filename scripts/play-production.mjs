// Puts a version already in the Play internal testing track on the PRODUCTION
// track (Android Publisher API v3), with release notes in every listing
// language and, if a texts file is given, the full descriptions. One edit, so
// Google reviews everything together. Run only by android-play-production.yml.
//
//   node scripts/play-production.mjs docs/store/play-release-1-7-2.json
// US_DRY_RUN=false publishes; anything else builds the edit, asks Google to
// validate it and throws it away.
//
// Never prints the service-account key or the access token.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parseServiceAccount, signedAssertion, PACKAGE_NAME } from './play-upload-internal.mjs';

const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}`;

export function checkRelease(release) {
  if (!/^\d+\.\d+\.\d+$/.test(release?.versionName || '')) throw new Error('versionName deve essere nel formato x.y.z');
  if (!/^\d+$/.test(release?.versionCode || '')) throw new Error('versionCode deve essere un numero tra virgolette');
  for (const lang of ['it-IT', 'en-US']) {
    const text = release.releaseNotes?.[lang];
    if (!text?.trim()) throw new Error(`Mancano le note ${lang}`);
    if ([...text].length > 500) throw new Error(`Le note ${lang} superano 500 caratteri`);
  }
  return release;
}

export async function publishToProduction({ account, release, texts = null, dryRun = true, fetchImpl = fetch, log = console.log }) {
  const call = async (method, url, step, { auth, body, type = 'application/json' } = {}) => {
    const response = await fetchImpl(url, { method, headers: { ...(auth ? { Authorization: auth } : {}), ...(body ? { 'Content-Type': type } : {}) }, ...(body ? { body } : {}) });
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (!response.ok) throw new Error(`${step}: ${String(json?.error?.message || json?.error_description || `HTTP ${response.status}`).slice(0, 600)}`);
    return json || {};
  };
  const token = await call('POST', account.tokenUri, 'Accesso a Google', { type: 'application/x-www-form-urlencoded', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signedAssertion(account) }).toString() });
  const auth = `Bearer ${token.access_token}`;
  const edit = await call('POST', `${API}/edits`, 'Apertura modifica', { auth });
  const base = `${API}/edits/${edit.id}`;

  const tracks = (await call('GET', `${base}/tracks`, 'Lettura canali', { auth })).tracks || [];
  for (const t of tracks) log(`Canale ${t.track}: ${(t.releases || []).map((r) => `${r.name || '—'} (${(r.versionCodes || []).join(',')}) ${r.status}`).join('; ') || 'vuoto'}`);
  const internal = tracks.find((t) => t.track === 'internal');
  if (!(internal?.releases || []).some((r) => (r.versionCodes || []).includes(release.versionCode))) throw new Error(`La ${release.versionCode} non è nel test interno: in produzione va solo ciò che è già lì`);
  const countries = await call('GET', `${base}/countryAvailability/production`, 'Lettura paesi', { auth });
  const list = (countries.countries || []).map((c) => c.countryCode);
  log(`Paesi in produzione: ${list.length}${countries.restOfWorld ? ' + resto del mondo' : ''}${list.includes('IT') || countries.restOfWorld ? '' : ' (ITALIA MANCANTE)'}`);
  const listings = (await call('GET', `${base}/listings`, 'Lettura scheda', { auth })).listings || [];
  log(`Lingue della scheda: ${listings.map((l) => l.language).join(', ') || 'nessuna'}`);

  const releaseNotes = listings.filter((l) => release.releaseNotes[l.language]).map((l) => ({ language: l.language, text: release.releaseNotes[l.language].trim() }));
  await call('PUT', `${base}/tracks/production`, 'Produzione', { auth, body: JSON.stringify({ track: 'production', releases: [{ name: release.versionName, versionCodes: [release.versionCode], status: 'completed', releaseNotes }] }) });
  log(`Produzione: ${release.versionName} (${release.versionCode}), note in ${releaseNotes.map((n) => n.language).join(', ') || 'nessuna lingua'}`);
  for (const l of listings) {
    const text = texts?.[l.language.slice(0, 2)]?.fullDescription;
    if (!text || text === l.fullDescription) continue;
    await call('PATCH', `${base}/listings/${l.language}`, `Descrizione ${l.language}`, { auth, body: JSON.stringify({ fullDescription: text }) });
    log(`${l.language}: descrizione aggiornata`);
  }
  await call('POST', `${base}:validate`, 'Controllo di Google', { auth });
  log('Google accetta la modifica');
  if (!list.length && !countries.restOfWorld) log('::warning::Nessun paese in produzione: vanno scelti in Play Console › Produzione › Paesi/aree geografiche');
  if (dryRun) {
    await call('DELETE', base, 'Chiusura senza modifiche', { auth });
    log('Prova: niente inviato');
    return { committed: false };
  }
  if (!list.length && !countries.restOfWorld) throw new Error('Nessun paese in produzione: niente inviato');
  await call('POST', `${base}:commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW`, 'Invio a Google', { auth });
  log(`Inviata a Google per la produzione: ${release.versionName} (${release.versionCode})`);
  return { committed: true };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const account = parseServiceAccount(process.env.PLAY_SERVICE_ACCOUNT_JSON);
    const release = checkRelease(JSON.parse(await readFile(process.argv[2], 'utf8')));
    const texts = release.texts ? JSON.parse(await readFile(release.texts, 'utf8')) : null;
    await publishToProduction({ account, release, texts, dryRun: process.env.US_DRY_RUN !== 'false' });
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
