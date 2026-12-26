// Builds the site vetrina of US (www.uscouple.app) into dist/sito:
//   dist/sito/public     the static site (index.html in English, it.html in Italian,
//                        iphone.html and iphone-it.html: how to install the preview)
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

// Each store button is a link only with STORES_LIVE and its own link, otherwise
// «Coming soon». Google Play since 26/12/2026 (founder: «accendi il pulsante»);
// for the App Store fill in its link the day it is released.
export const STORES_LIVE = true;
export const STORE_LINKS = {
  appStore: '',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.usapp.us',
};
// Until the App Store link is there, iPhone gets the preview from TestFlight's
// public link (founder, 26/12/2026: «sì aprilo»), explained step by step on
// /iphone. A build lasts 90 days there: 1.7.2 (514524) until 24/03/2027.
export const IPHONE_PAGE = '/iphone';
export const TESTFLIGHT = {
  app: 'https://apps.apple.com/app/testflight/id899247664',
  join: 'https://testflight.apple.com/join/ssc8SRQH',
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
    preview: 'Preview for',
    iphone: {
      title: 'US on iPhone', h1: 'US on', h1em: 'iPhone.',
      sub: 'US is coming to the App Store. Until then you can install the preview: it’s free and takes a minute.',
      s1: 'Get TestFlight', s1text: 'It’s Apple’s free app for trying apps before they reach the App Store.', s1go: 'Get TestFlight',
      s2: 'Come back here and open US', s2text: 'Tap the button from your iPhone: the US page opens in TestFlight.', s2go: 'Open US in TestFlight',
      s3: 'Tap Accept, then Install', s3text: 'US appears among your apps. Create your account and invite your person, even if they have Android.',
      note: 'You need iOS 16 or later. Your memories stay in your account: when US reaches the App Store you’ll find everything there.',
      android: 'On Android? Get US on',
    },
  },
  it: {
    title: 'US · Un posto solo per voi due',
    t1: 'Un posto solo', t2: 'per voi due.', sub: 'L’app di coppia per te e la tua persona.',
    soon: 'Presto su', get: 'Scarica su', getPlay: 'Disponibile su',
    hintMouse: 'Muovi il mouse sulla pagina', afterMouse: 'Siete voi, in tutti i vostri modi.',
    hintTouch: 'Tocca lo schermo', afterTouch: 'Ancora, tocca dove vuoi.',
    contact: 'Contatti', privacy: '/privacy', privacyLabel: 'Privacy', terms: '/termini', termsLabel: 'Termini',
    del: 'Elimina l’account', langLabel: 'Lingua',
    preview: 'In anteprima su',
    iphone: {
      title: 'US su iPhone', h1: 'US su', h1em: 'iPhone.',
      sub: 'US sta arrivando sull’App Store. Intanto puoi installare l’anteprima: è gratis e ci vuole un minuto.',
      s1: 'Scarica TestFlight', s1text: 'È l’app gratuita di Apple per provare le app prima che arrivino sull’App Store.', s1go: 'Scarica TestFlight',
      s2: 'Torna qui e apri US', s2text: 'Tocca il pulsante dal tuo iPhone: si apre la pagina di US in TestFlight.', s2go: 'Apri US in TestFlight',
      s3: 'Tocca Accetta, poi Installa', s3text: 'US compare tra le tue app. Crea il tuo account e invita la tua persona, anche se ha Android.',
      note: 'Serve iOS 16 o successivo. I vostri ricordi restano nel tuo account: quando US arriva sull’App Store ritrovi tutto.',
      android: 'Hai Android? Scarica US da',
    },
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
  'invito.html', 'invito.js', 'i18n.js', 'i18n-en.js',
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
// The official marks of the two stores (founder, 14/12/2026: «metti quelle ufficiali»):
// Apple's apple in the colour of the text, Google Play's triangle in its four colours.
const APPLE = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>';
const PLAY = '<svg width="22" height="24" viewBox="1 0 22 24" aria-hidden="true"><path fill="#FBBC04" d="M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594z"/><path fill="#4285F4" d="M1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924z"/><path fill="#34A853" d="M13.544 10.989l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973z"/><path fill="#EA4335" d="M13.544 13.056l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z"/></svg>';

function storeButton(t, icon, name, href, getLabel) {
  const live = STORES_LIVE && href;
  if (!live && name === 'App Store') return `<a class="st pre" href="${IPHONE_PAGE}">${icon}<span><small>${esc(t.preview)}</small><b>iPhone</b></span></a>`;
  const attrs = live ? `href="${esc(href)}" rel="noopener"` : 'aria-disabled="true"';
  return `<a class="st" ${attrs}>${icon}<span><small>${esc(live ? getLabel : t.soon)}</small><b>${name}</b></span></a>`;
}

function footerLinks(t) {
  return [
    `<a href="${CONTACT}">${esc(t.contact)}</a>`,
    SOCIAL.tiktok && `<a href="${esc(SOCIAL.tiktok)}" rel="noopener">TikTok</a>`,
    SOCIAL.instagram && `<a href="${esc(SOCIAL.instagram)}" rel="noopener">Instagram</a>`,
    `<a href="${LEGAL}${t.privacy}">${esc(t.privacyLabel)}</a>`,
    `<a href="${LEGAL}${t.terms}">${esc(t.termsLabel)}</a>`,
    `<a href="${LEGAL}/elimina-account">${esc(t.del)}</a>`,
  ].filter(Boolean).join('');
}

function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (m, key) => {
    if (!(key in values)) throw new Error(`build-sito: unknown placeholder ${m}`);
    return values[key];
  });
}

export function renderIphone(template, lang, v) {
  const t = COPY[lang];
  const words = Object.fromEntries(Object.entries(t.iphone).map(([key, text]) => [key, esc(text)]));
  return fill(template, {
    lang, v, ...words, links: footerLinks(t),
    testflightApp: esc(TESTFLIGHT.app), testflightJoin: esc(TESTFLIGHT.join), googlePlay: esc(STORE_LINKS.googlePlay),
  });
}

export function renderPage(template, lang, characters, v) {
  const t = COPY[lang];
  return fill(template, {
    lang, v,
    title: esc(t.title), t1: esc(t.t1), t2: esc(t.t2), sub: esc(t.sub),
    hintMouse: esc(t.hintMouse), hintTouch: esc(t.hintTouch), afterMouse: esc(t.afterMouse), afterTouch: esc(t.afterTouch),
    langLabel: esc(t.langLabel),
    enCurrent: lang === 'en' ? ' aria-current="true"' : '',
    itCurrent: lang === 'it' ? ' aria-current="true"' : '',
    stores: storeButton(t, APPLE, 'App Store', STORE_LINKS.appStore, t.get) + storeButton(t, PLAY, 'Google Play', STORE_LINKS.googlePlay, t.getPlay),
    links: footerLinks(t),
    characters: characters.join(''),
  });
}

async function build() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(path.join(PUB, 'fonts'), { recursive: true });

  const [template, iphone, css, js] = await Promise.all(['index.html', 'iphone.html', 'sito.css', 'sito.js'].map((f) => readFile(path.join(SRC, f), 'utf8')));
  const v = createHash('sha256').update(css).update(js).digest('hex').slice(0, 10);
  const characters = characterSvgs();
  await writeFile(path.join(PUB, 'index.html'), renderPage(template, 'en', characters, v));
  await writeFile(path.join(PUB, 'it.html'), renderPage(template, 'it', characters, v));
  await writeFile(path.join(PUB, 'iphone.html'), renderIphone(iphone, 'en', v));
  await writeFile(path.join(PUB, 'iphone-it.html'), renderIphone(iphone, 'it', v));
  await writeFile(path.join(PUB, 'sito.css'), css);
  await writeFile(path.join(PUB, 'sito.js'), js);

  const copies = [
    // 14/12/2026 (founder): the site shows the new app icon (scripts/build-app-icon-v3.py).
    ['assets/derived/brand/us-app-icon-v3-256.png', 'us.png'],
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
  console.log(`Sito vetrina -> ${path.relative(ROOT, OUT)} (v ${v}, live stores: ${STORES_LIVE ? Object.keys(STORE_LINKS).filter((k) => STORE_LINKS[k]).join(', ') || 'none' : 'none'})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();
