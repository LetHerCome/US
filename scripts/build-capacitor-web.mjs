import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetCopyFilter } from './build-asset-filter.mjs';
import { build } from 'esbuild';
import { minifyWebBundle } from './minify-web.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const OUTPUT = path.resolve(ROOT, 'dist', 'capacitor');
const EXPECTED_OUTPUT = path.join(ROOT, 'dist', 'capacitor');

if (OUTPUT !== EXPECTED_OUTPUT || !OUTPUT.startsWith(`${ROOT}${path.sep}`)) {
  throw new Error(`Unsafe Capacitor output path: ${OUTPUT}`);
}

const RUNTIME_FILES = [
  'index.html',
  'auth-storage.js',
  'public-auth.js',
  'google-auth.js',
  'public-auth.css',
  'app.js',
  'onboarding.js',
  'onboarding.css',
  'styles.css',
  'ui-foundation.css',
  'ui-foundation.js',
  'client-errors.js',
  'platform.js',
  'app-update.js',
  'person-colors.js',
  'aspetto.js',
  'avatar-capelli.js',
  'avatar-oggetti.js',
  'avatar.js',
  'personaggi.js',
  'avatar-editor.js',
  'bot-avatar.js',
  'bot-avatar-maker.js',
  'bot-avatar-layers.js',
  'avatar-vivo.js',
  'us-ricorda.js',
  'bacheca.js',
  'ricordi-cerca.js',
  'ricordi-cerca.css',
  'mese.js',
  'mese.css',
  'app-lock.js',
  'app-lock.css',
  'notifications.js',
  'widgets.js',
  'widget-hub.js',
  'widget-hub.css',
  'fix4.css',
  'fix4.js',
  'fastboot2.js',
  'events.css',
  'events.js',
  'moments-albums.css',
  'moments-albums.js',
  'ricordi-place.css',
  'ricordi-place.js',
  'partner-battery.js',
  'member-status.js',
  'weekly-challenge.js',
  'cosa-di-oggi.js',
  'navigation.js',
  'games.css',
  'gioca-scene.js',
  'games.js',
  'play-us.css',
  'plus.css',
  'play-us-maze.js',
  'play-us.js',
  'toccatevi.css',
  'toccatevi.js',
  'gioca-insieme.js',
  'progression.css',
  'progression.js',
  'countdown.css',
  'countdown.js',
  'year-recap.js',
  'year-recap.css',
  'couple-notes.js',
  'couple-notes.css',
  'lavagna.js',
  'lavagna.css',
  'distance.js',
  'distance.css',
  'member-status.css',
  'settings.css',
  'settings.js',
  'account-deletion.js',
  'identity.css',
  'top-chrome.css',
  'modal-center.css',
  'ricordi-carousel.css',
  'ricordi-inline-carousel.css',
  'ricordi-inline-carousel.js',
  'native-frameless.css',
  'identity.js',
  'settings2.css',
  'due-colori.css',
  'dc-oggi.css',
  'dc-noi.css',
  'dc-ricordi.css',
  'dc-gioca.css',
  'dc-popup.css',
  'dc-primo.css',
  'dc-settings.css',
  'struttura.css',
  'avatar-editor.css',
  'colori.css',
  'phone-calendar.css',
  'giorno.css',
  'vetro.css',
  'due-colori.js',
  'i18n.js',
  'i18n-en.js',
  'left-for-you.css',
  'left-for-you.js',
  'calendar-domain.js',
  'calendar.css',
  'calendar.js',
  'phone-calendar.js',
  'noi-v2.js',
  'noi-v2.css',
  'oggi-look.js',
  'oggi-fx.js',
  'feste.js',
  'intro.js',
  'plus.js',
  'plus-purchase.js',
  'think-reward.js',
  'oggi-look.css',
  'state-system.css',
  'auth-first-run.css',
  'auth-first-run.js',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
  'favicon-32.png',
  'favicon.svg'
];

const packageJson = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'));
const supabaseVersion = packageJson.dependencies?.['@supabase/supabase-js'];
if (!/^\d+\.\d+\.\d+$/.test(supabaseVersion || '')) {
  throw new Error('Supabase JS must use an exact package version');
}

await rm(OUTPUT, { recursive: true, force: true });
await mkdir(OUTPUT, { recursive: true });

for (const relative of RUNTIME_FILES) {
  const source = path.join(ROOT, relative);
  if (!(await stat(source).catch(() => null))?.isFile()) {
    throw new Error(`Missing runtime asset: ${relative}`);
  }
  const destination = path.join(OUTPUT, relative);
  await mkdir(path.dirname(destination), { recursive: true });
  await cp(source, destination);
}

await cp(path.join(ROOT, 'assets'), path.join(OUTPUT, 'assets'), { recursive: true, filter: assetCopyFilter(ROOT) });

const supabaseCandidates = [
  path.join(ROOT, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js'),
  path.join(ROOT, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.min.js')
];
let supabaseSource = null;
for (const candidate of supabaseCandidates) {
  if ((await stat(candidate).catch(() => null))?.isFile()) {
    supabaseSource = candidate;
    break;
  }
}
if (!supabaseSource) throw new Error('Supabase UMD bundle not found in node_modules');
await mkdir(path.join(OUTPUT, 'vendor'), { recursive: true });
await cp(supabaseSource, path.join(OUTPUT, 'vendor', 'supabase.js'));

await build({
  entryPoints: [path.join(ROOT, 'native-entry.mjs')],
  outfile: path.join(OUTPUT, 'native-entry.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  legalComments: 'none',
  sourcemap: false,
  logLevel: 'silent'
});

const sourceCdn = `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@${supabaseVersion}`;
const stagedIndexPath = path.join(OUTPUT, 'index.html');
let html = await readFile(stagedIndexPath, 'utf8');
if (!html.includes(sourceCdn)) throw new Error(`index.html does not use Supabase JS ${supabaseVersion}`);
const topChromeLink = /(<link rel="stylesheet" href="\/top-chrome\.css(?:\?v=[^"]+)?"\/>)/;
if (!topChromeLink.test(html)) throw new Error('Native build missing top-chrome.css anchor');
// Do NOT add this link to the shared PWA index. Only the Capacitor bundle
// receives this stylesheet, and only the native platform gets the layout.
html = html.replace(topChromeLink, '$1\n<link rel="stylesheet" href="/native-frameless.css"/>');

html = html
  .replace(/<link\s+rel=["']manifest["'][^>]*>\s*/i, '')
  // Stories were retired from the product surface (stories.js/css are gone
  // since 27/11/2026). The web archive row stays web-only.
  .replace(/<button\b(?=[^>]*\bdata-us-setting=["']story-archive["'])[^>]*>[\s\S]*?<\/button>\s*/i, '')
  .replace(/<link\s+rel=["']preconnect["']\s+href=["']https:\/\/cdn\.jsdelivr\.net["'][^>]*>\s*/i, '')
  .replace(/<link\s+rel=["']dns-prefetch["']\s+href=["']\/\/cdn\.jsdelivr\.net["'][^>]*>\s*/i, '')
  // The PWA tag carries the CDN path, integrity and crossorigin (audit 05/11):
  // the native bundle swaps the whole tag for the local copy.
  .replace(/<script defer src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^"]*"[^>]*><\/script>/, '<script defer src="/vendor/supabase.js"></script>')
  .replace(
    /(<script defer src="\/platform\.js(?:\?v=[^"]+)?"><\/script>)/,
    '<script defer src="/native-entry.js"></script>\n$1'
  )
  // Native Security V1: the native shell starts behind the app-lock shield so
  // nothing private paints before app-lock.js has asked the native lock state.
  .replace(/<html lang="it">/, '<html lang="it" class="us-app-lock-pending">');
if (
  html.includes(sourceCdn) ||
  !html.includes('src="/vendor/supabase.js"') ||
  !html.includes('src="/native-entry.js"') ||
  !html.includes('href="/native-frameless.css"') ||
  !html.includes('<html lang="it" class="us-app-lock-pending">') ||
  !html.includes('id="usAppLock"') ||
  html.includes('rel="manifest"') ||
  html.includes('src="/stories.js') ||
  html.includes('href="/stories.css') ||
  html.includes('data-us-setting="story-archive"') ||
  !html.includes('id="leftForYouPartnerEntry"') ||
  !html.includes('id="leftForYouOverlay"') ||
  !html.includes('window.__US_LEFT_FOR_YOU_ACTIVE__ = true') ||
  html.includes('window.__US_LEFT_FOR_YOU_RENDERER_ONLY__ = true')
) {
  throw new Error('Native index transformation incomplete');
}
await writeFile(stagedIndexPath, html, 'utf8');

// Avvio più veloce (27/11/2026): the same per-file minification as the web
// build (scripts/minify-web.mjs), before the manifest hashes the files. The
// app parses about 2.2 MB instead of 3.1 MB at every cold start.
const minified = await minifyWebBundle(OUTPUT);
if (minified.skipped) console.warn(`Capacitor web bundle: esbuild missing, ${minified.files} files unminified`);

async function collectFiles(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const absolute = path.join(directory, entry.name);
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...await collectFiles(absolute, relative));
    else if (entry.isFile() && relative !== 'native-asset-manifest.json') files.push(relative);
  }
  return files;
}

function localReferences(source, type) {
  const expression = type === 'html'
    ? /(?:src|href)=["'](\/(?!\/)[^"'#?]+)(?:[?#][^"']*)?["']/g
    : /url\(["']?(\/(?!\/)[^"')?#]+)(?:[?#][^"')]*)?["']?\)/g;
  return [...source.matchAll(expression)].map((match) => match[1]);
}

const filesBeforeManifest = await collectFiles(OUTPUT);
const available = new Set(filesBeforeManifest.map((file) => `/${file}`));
const references = new Set(localReferences(html, 'html'));
for (const file of filesBeforeManifest.filter((name) => name.endsWith('.css'))) {
  const css = await readFile(path.join(OUTPUT, ...file.split('/')), 'utf8');
  localReferences(css, 'css').forEach((reference) => references.add(reference));
}
for (const reference of references) {
  if (!available.has(reference)) throw new Error(`Missing staged asset reference: ${reference}`);
}

const fileEntries = [];
for (const file of filesBeforeManifest) {
  const bytes = await readFile(path.join(OUTPUT, ...file.split('/')));
  fileEntries.push({
    path: file,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex')
  });
}
const bundleHash = createHash('sha256')
  .update(fileEntries.map((entry) => `${entry.path}\0${entry.bytes}\0${entry.sha256}\n`).join(''))
  .digest('hex');
const manifest = { version: 1, bundleHash, files: fileEntries };
await writeFile(
  path.join(OUTPUT, 'native-asset-manifest.json'),
  `${JSON.stringify(manifest, null, 2)}\n`,
  'utf8'
);

console.log(`Capacitor web bundle: ${fileEntries.length} files · ${bundleHash}`);
