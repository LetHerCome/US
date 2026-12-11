// Builds the site vetrina of US (www.uscouple.app) into dist/sito:
//   dist/sito/public     the static site (index.html in English, it.html in Italian)
//   dist/sito/functions  the Pages middleware that picks the language
// Deploy (only with the founder's go): cd dist/sito && npx wrangler pages deploy public --project-name <project>
// The app is not here: it lives in the stores (and in its own web build).
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'sito');
const OUT = path.join(ROOT, 'dist', 'sito');
const PUB = path.join(OUT, 'public');

// The two store buttons stay «Coming soon» until both apps are published
// (founder, 02/12/2026): then set STORES_LIVE to true and the App Store link.
export const STORES_LIVE = false;
export const STORE_LINKS = {
  appStore: '',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.usapp.us',
};
// Shown in the footer only once the accounts exist.
export const SOCIAL = { tiktok: '', instagram: '' };
const CONTACT = 'mailto:moonee.team@gmail.com';
const LEGAL = 'https://www.uscouple.app';

const COPY = {
  en: {
    title: 'US · A place just for the two of you',
    t1: 'A place just for', t2: 'the two of you.', sub: 'The couple app for you and your person.',
    soon: 'Coming soon on', get: 'Download on', getPlay: 'Get it on',
    hintMouse: 'Move your mouse around the page', afterMouse: 'That’s you two, in all your moods.',
    hintTouch: 'Tap the screen', afterTouch: 'Again, tap anywhere.',
    contact: 'Contact', privacy: '/privacy-en', privacyLabel: 'Privacy', terms: '/termini-en', termsLabel: 'Terms',
    del: 'Delete your account', langLabel: 'Language',
  },
  it: {
    title: 'US · Un posto solo per voi due',
    t1: 'Un posto solo', t2: 'per voi due.', sub: 'L’app di coppia per te e la tua persona.',
    soon: 'Presto su', get: 'Scarica su', getPlay: 'Disponibile su',
    hintMouse: 'Muovi il mouse sulla pagina', afterMouse: 'Siete voi, in tutti i vostri modi.',
    hintTouch: 'Tocca lo schermo', afterTouch: 'Ancora, tocca dove vuoi.',
    contact: 'Contatti', privacy: '/privacy', privacyLabel: 'Privacy', terms: '/termini', termsLabel: 'Termini',
    del: 'Elimina l’account', langLabel: 'Lingua',
  },
};

// The twelve characters of the approved board, drawn by personaggi.js itself
// (approved assets are never redrawn), coloured through the CSS palette so
// they follow Notte and Giorno.
const NIGHT = { rosa: '#ff7c96', lilla: '#a98bff', blu: '#6f9bff', salvia: '#8fd49b', pesca: '#ff9f6e', prugna: '#c98bd6', menta: '#6fd6c8', perla: '#e8e1f0' };
// Gli avatar (11/12/2026): the twelve are avatars now, many faces, hair and skins.
export const CHARACTERS = [
  [{ face: 'lui_tranquillo', hair: 'corti_lui', hairColor: 'castano', skin: 'miele' }, 'rosa', { reaction: 'saluta', head: 'cappello' }],
  [{ face: 'lei_dolce', hair: 'mossi', hairColor: 'nero', skin: 'latte', earrings: 'perla' }, 'lilla', { reaction: 'cuore' }],
  [{ face: 'lei_birichina', hair: 'codini', hairColor: 'rosa', skin: 'cacao' }, 'menta', { reaction: 'festa', head: 'festa' }],
  [{ face: 'lui_dolce', hair: 'ricci', hairColor: 'castano', skin: 'ambra' }, 'pesca', { head: 'cuffie', face: 'occhiali' }],
  [{ face: 'lei_sognante', hair: 'caschetto', hairColor: 'biondo', skin: 'pesca' }, 'blu', { head: 'fiocco' }],
  [{ face: 'lui_sveglio', hair: 'ciuffo', hairColor: 'nero', skin: 'ebano' }, 'salvia', { face: 'sole' }],
  [{ face: 'lei_tenera', hair: 'chignon', hairColor: 'rosso', skin: 'latte' }, 'prugna', { reaction: 'festa', head: 'corona' }],
  [{ face: 'lui_assonnato', hair: 'spettinati', hairColor: 'grigio', skin: 'pesca' }, 'perla', { face: 'macchinetta' }],
  [{ face: 'lei_assonnata', hair: 'lisci', hairColor: 'lilla', skin: 'miele', earrings: 'cerchio' }, 'rosa', { reaction: 'saluta' }],
  [{ face: 'lui_deciso', hair: 'rasati', hairColor: 'castano', skin: 'cacao' }, 'pesca', { head: 'cappello' }],
  [{ face: 'lei_dolce', hair: 'frangia', hairColor: 'blu', skin: 'ambra', earrings: 'cuore' }, 'lilla', { reaction: 'cuore', head: 'fiocco' }],
  [{ face: 'lui_tranquillo', hair: 'lunghi_lui', hairColor: 'biondo', skin: 'latte' }, 'salvia', { reaction: 'festa', head: 'festa' }],
];

export function characterSvgs() {
  const P = createRequire(import.meta.url)(path.join(ROOT, 'personaggi.js'));
  return CHARACTERS.map(([avatar, colour, opts]) => {
    const svg = P.character({ avatar, color: NIGHT[colour] }, { size: 120, mood: '', ...opts });
    return `<div class="tr">${svg.split(NIGHT[colour]).join(`var(--${colour})`)}</div>`;
  });
}

// The web app moved from www to its own address (founder, 02/12/2026).
export const WEB_APP = 'https://app.uscouple.app';
export const PUBLIC_PAGES = [
  'invito.html', 'invito.js',
  'elimina-account.html', 'elimina-account.js', 'account-deletion.js',
  'legal.css', 'privacy.html', 'privacy-en.html', 'termini.html', 'termini-en.html',
  '.well-known/assetlinks.json', '.well-known/apple-app-site-association',
];
const WEB_APP_LINKS = [
  ['invito.html', 'id="openWeb" href="/"', `id="openWeb" href="${WEB_APP}/"`],
  ['invito.js', "$('openWeb').href=`/#invito=${code}`", `$('openWeb').href=\`${WEB_APP}/#invito=\${code}\``],
];
export const RETIRE_WORKER = `// www.uscouple.app is the site now; the web app lives on ${WEB_APP}.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const key of await caches.keys()) await caches.delete(key);
  await self.registration.unregister();
  for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
})()));
`;

const esc = (v) => String(v).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const APPLE = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 7.5c-1.6-1.3-4.8-1.2-6.2 1.3-1.6 2.9-.3 7.6 1.8 9.8 1 1 2 1.3 3 .8.9-.4 1.9-.4 2.8 0 1 .5 2 .2 3-.8 2.1-2.2 3.4-6.9 1.8-9.8-1.4-2.5-4.6-2.6-6.2-1.3Z"/><path d="M12 7.5c0-2.2 1.2-3.8 3.2-4.3"/></svg>';
const PLAY = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.8v16.4c0 .6.7 1 1.2.7l13.2-8.2c.5-.3.5-1 0-1.3L7.2 3.1C6.7 2.8 6 3.2 6 3.8Z"/></svg>';

function storeButton(t, icon, name, href, getLabel) {
  const live = STORES_LIVE && href;
  const attrs = live ? `href="${esc(href)}" rel="noopener"` : 'aria-disabled="true"';
  return `<a class="st" ${attrs}>${icon}<span><small>${esc(live ? getLabel : t.soon)}</small><b>${name}</b></span></a>`;
}

export function renderPage(template, lang, characters, v) {
  const t = COPY[lang];
  const links = [
    `<a href="${CONTACT}">${esc(t.contact)}</a>`,
    SOCIAL.tiktok && `<a href="${esc(SOCIAL.tiktok)}" rel="noopener">TikTok</a>`,
    SOCIAL.instagram && `<a href="${esc(SOCIAL.instagram)}" rel="noopener">Instagram</a>`,
    `<a href="${LEGAL}${t.privacy}">${esc(t.privacyLabel)}</a>`,
    `<a href="${LEGAL}${t.terms}">${esc(t.termsLabel)}</a>`,
    `<a href="${LEGAL}/elimina-account">${esc(t.del)}</a>`,
  ].filter(Boolean).join('');
  const values = {
    lang, v,
    title: esc(t.title), t1: esc(t.t1), t2: esc(t.t2), sub: esc(t.sub),
    hintMouse: esc(t.hintMouse), hintTouch: esc(t.hintTouch), afterMouse: esc(t.afterMouse), afterTouch: esc(t.afterTouch),
    langLabel: esc(t.langLabel),
    enCurrent: lang === 'en' ? ' aria-current="true"' : '',
    itCurrent: lang === 'it' ? ' aria-current="true"' : '',
    stores: storeButton(t, APPLE, 'App Store', STORE_LINKS.appStore, t.get) + storeButton(t, PLAY, 'Google Play', STORE_LINKS.googlePlay, t.getPlay),
    links,
    characters: characters.join(''),
  };
  const html = template.replace(/\{\{(\w+)\}\}/g, (m, key) => {
    if (!(key in values)) throw new Error(`build-sito: unknown placeholder ${m}`);
    return values[key];
  });
  return html;
}

async function build() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(path.join(PUB, 'fonts'), { recursive: true });

  const [template, css, js] = await Promise.all(['index.html', 'sito.css', 'sito.js'].map((f) => readFile(path.join(SRC, f), 'utf8')));
  const v = createHash('sha256').update(css).update(js).digest('hex').slice(0, 10);
  const characters = characterSvgs();
  await writeFile(path.join(PUB, 'index.html'), renderPage(template, 'en', characters, v));
  await writeFile(path.join(PUB, 'it.html'), renderPage(template, 'it', characters, v));
  await writeFile(path.join(PUB, 'sito.css'), css);
  await writeFile(path.join(PUB, 'sito.js'), js);

  const copies = [
    ['assets/derived/runtime/us-symbol-256-v1.png', 'us.png'],
    ['assets/fonts/Fraunces-Soft-Roman.woff2', 'fonts/Fraunces-Soft-Roman.woff2'],
    ['assets/fonts/Fraunces-Soft-Italic.woff2', 'fonts/Fraunces-Soft-Italic.woff2'],
    ['assets/fonts/Figtree-Latin.woff2', 'fonts/Figtree-Latin.woff2'],
    ['favicon.svg', 'favicon.svg'],
    ['favicon-32.png', 'favicon-32.png'],
    ['apple-touch-icon.png', 'apple-touch-icon.png'],
    ['icon-512.png', 'icon-512.png'],
  ];
  for (const [from, to] of copies) await cp(path.join(ROOT, from), path.join(PUB, to));

  // The pages that stay on www.uscouple.app with the site: the invite that
  // opens the apps, the legal pages the stores point to, account deletion,
  // and the files with which the site vouches for the Android and iPhone apps.
  for (const page of PUBLIC_PAGES) {
    await mkdir(path.dirname(path.join(PUB, page)), { recursive: true });
    await cp(path.join(ROOT, page), path.join(PUB, page));
  }
  // «Usa US dal browser» on the invite goes to the web app's own address.
  for (const [file, from, to] of WEB_APP_LINKS) {
    const target = path.join(PUB, file);
    const source = await readFile(target, 'utf8');
    if (source.split(from).length !== 2) throw new Error(`build-sito: expected one ${from} in ${file}`);
    await writeFile(target, source.replace(from, to));
  }
  // Whoever had the old web app installed on www has its service worker: this
  // one replaces it, empties its caches, unregisters and reloads the page.
  await writeFile(path.join(PUB, 'service-worker.js'), RETIRE_WORKER);

  await writeFile(path.join(PUB, '_headers'), [
    '/*',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  X-Frame-Options: DENY',
    '',
    '/fonts/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/service-worker.js',
    '  Cache-Control: no-cache, no-store, must-revalidate',
    '',
    '/.well-known/assetlinks.json',
    '  Content-Type: application/json',
    '  Cache-Control: no-cache',
    '',
    '/.well-known/apple-app-site-association',
    '  Content-Type: application/json',
    '  Cache-Control: no-cache',
    '',
  ].join('\n'));
  await cp(path.join(SRC, 'functions'), path.join(OUT, 'functions'), { recursive: true });
  console.log(`Sito vetrina -> ${path.relative(ROOT, OUT)} (v ${v}, stores ${STORES_LIVE ? 'live' : 'coming soon'})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();
