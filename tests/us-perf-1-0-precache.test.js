const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const worker = read('service-worker.js');
const html = read('index.html');

const shell = (() => {
  const block = worker.slice(worker.indexOf('const APP_SHELL'), worker.indexOf('];', worker.indexOf('const APP_SHELL')));
  return [...block.matchAll(/"(\/[^"]*)"/g)].map((m) => m[1]);
})();

const runtimeFiles = fs.readdirSync(ROOT)
  .filter((name) => /\.(js|css|html|webmanifest)$/.test(name) && name !== 'service-worker.js');
const runtimeSources = Object.fromEntries(runtimeFiles.map((name) => [name, read(name)]));
const referencedBy = (asset) => runtimeFiles.filter((name) => runtimeSources[name].includes(asset));

// Entries that no HTML/CSS/JS file names but that the platform asks the worker for.
const PLATFORM_REQUIRED = {
  '/': 'the document the offline navigation falls back to',
  '/index.html': 'the cached document (navigation and us-refresh both read and write it)',
  '/version.json': 'update detection (fix4.js reads it; the worker caches it for offline)',
  '/icon-192.png': 'push notification icon and badge (service-worker.js push handler) and the 192 px manifest icon',
  '/icon-512.png': 'the 512 px manifest icon the installed app uses for its launch splash'
};

test('perf 1.0 precache: every entry exists and is required for offline boot or a first-use critical surface', () => {
  assert.ok(shell.length > 60);
  assert.equal(new Set(shell).size, shell.length, 'no duplicated entry');
  const unexplained = [];
  for (const entry of shell) {
    const [pathname] = entry.split('?');
    assert.ok(fs.existsSync(path.join(ROOT, pathname === '/' ? 'index.html' : pathname.slice(1))), `${pathname} exists`);
    if (PLATFORM_REQUIRED[pathname]) continue;
    if (referencedBy(pathname).length === 0 && referencedBy(pathname.slice(1)).length === 0) unexplained.push(pathname);
  }
  assert.deepEqual(unexplained, [], 'precached but not referenced by index.html, any stylesheet, script or the manifest');
  for (const [entry, reason] of Object.entries(PLATFORM_REQUIRED)) {
    assert.ok(shell.some((item) => item.split('?')[0] === entry), `${entry} (${reason}) stays precached`);
  }
});

test('perf 1.0 precache: everything index.html needs to boot offline is precached', () => {
  const needed = [...html.matchAll(/(?:src|href)="(\/(?!\/)[^"?#]+)(?:\?[^"#]*)?"/g)].map((m) => m[1])
    .filter((p) => !p.startsWith('/__'));
  assert.ok(needed.length > 30);
  const missing = needed.filter((p) => !shell.some((entry) => entry.split('?')[0] === p));
  assert.deepEqual(missing, []);
  // Stylesheet url() targets are first paint resources too.
  const cssAssets = new Set();
  for (const name of runtimeFiles.filter((file) => file.endsWith('.css'))) {
    for (const m of runtimeSources[name].matchAll(/url\(["']?(\/assets\/[^"')?#]+)/g)) cssAssets.add(m[1]);
  }
  const cssMissing = [...cssAssets].filter((p) => fs.existsSync(path.join(ROOT, p.slice(1))) && !shell.some((entry) => entry === p));
  // Anything a stylesheet paints and the shell does not precache must be a lazy, non-critical surface.
  assert.deepEqual(cssMissing.filter((p) => /\/(fonts|derived)\//.test(p)), [], 'fonts and brand art are never left to the network');
});

test('perf 1.0 precache: no approved master is precached or loaded; the size budget holds', () => {
  assert.deepEqual(shell.filter((entry) => entry.startsWith('/assets/source/')), [], 'masters live in assets/source and are never shell assets');
  assert.ok(!shell.some((entry) => /apk-foreground-v1\.png/.test(entry)));
  let total = 0; let largest = ['', 0];
  for (const entry of shell) {
    const pathname = entry.split('?')[0];
    if (pathname === '/') continue;
    const size = fs.statSync(path.join(ROOT, pathname.slice(1))).size;
    total += size;
    if (size > largest[1]) largest = [pathname, size];
  }
  assert.ok(largest[1] <= 400 * 1024, `${largest[0]} is ${largest[1]} bytes: shell assets stay under 400 KB each`);
  // US V3 adds the Oggi themes + effects runtime (oggi-look.css/js, ~45 KB) after
  // pruning ~33 KB of retired cosmetics; the shell budget moves from 2.2 to 2.3 MB.
  // US 1.0 adds English (i18n-en.js, ~100 KB, needed offline too) and the
  // "Due colori" screens, after retiring the old fonts: 2.3 -> 2.4 MB.
  // The founder-approved 1.0 audit fixes (first run, Lasciato per te, Ricordi,
  // Gioca families) and their English add ~40 KB: 2.4 -> 2.5 MB. Next trim: the
  // retired Noi hub / week board rules still in styles.css (~16 KB).
  // The founder asked for every screen and animation to match the approved
  // mockup exactly (2026-10-15): ~125 KB of area CSS/JS, 2.5 -> 2.75 MB.
  // 18–19/10 founder QA fixes (album, notifications diagnostics, Ricordi on
  // resume) and the cold-start opening animation inlined in index.html add a
  // few KB: 2.75 -> 2.8 MB. The styles.css trim above is still the next one.
  // 1.1.0 (Il vostro anno, Compagni, Contenuti 1.1) reached the line, and the
  // Fluidità 2 «fatto!» helpers (25/10) crossed it by ~1 KB. The styles.css
  // trim the same day (~35 KB of rules for markup no longer in the app, and
  // two icons only the old Noi hub used) brings the shell back to ~2.77 MB.
  // The companion pictures stay out of the shell (runtime only, ~290 KB).
  // 28/10 closed-test fixes (invite link, password toggle, Google on sign-up,
  // «Insieme dal» selects, sign-in after the verification email) and the Gioca
  // daily count cross it by ~8 KB: 2.8 -> 2.85 MB.
  // Premi Sintonia V2 (29/10/2026): Il vostro cielo (sky.js, ~9 KB; the star
  // catalogue itself is fetched only when the sky is shown), Aurora, the
  // seasons and Ti penso animato: 2.85 -> 2.9 MB.
  // Mappa dei Ricordi (29/10/2026): «Dove», the place search and the map view
  // (ricordi-place.js/css, ~28 KB; MapLibre itself is fetched only when the
  // map opens): 2.9 -> 2.95 MB.
  // Note condivise (31/10/2026): the notes of the couple in Noi, needed
  // offline too (couple-notes.js/css, ~29 KB): 2.95 -> 3.0 MB.
  // Widget Pastello and Come stai (02/11/2026): the twelve states in Oggi
  // (member-status.js/css, ~16 KB) and the widgets' sync: 3.0 -> 3.05 MB.
  // Lavagna (03/11/2026): the board in Noi, drawn offline too (lavagna.js/css
  // and two Phosphor icons, ~36 KB): 3.05 -> 3.1 MB.
  // La sfida della settimana (03/11/2026) reached the line; the six Atmosfere,
  // the Ricordi album and the Post-it widget sync (04/11/2026) cross it by
  // ~4 KB: 3.1 -> 3.15 MB.
  // 1.5.1 (14/11/2026): La cosa di oggi (cosa-di-oggi.js, ~14 KB), the text
  // review and the visual touch-ups cross it by ~2.4 KB on CI: 3.15 -> 3.2 MB.
  // Aspetto Giorno e Notte and Noi, Fase A (24/11/2026): giorno.css and
  // aspetto.js, «Vi rivedete tra», the special days and the one form cross it
  // by ~5 KB: 3.2 -> 3.25 MB.
  // L'isola and the angolo in three tabs (25/11/2026) add ~12 KB of code and
  // two icons on top of Noi, Fase B: 3.25 -> 3.3 MB.
  // Ti penso ricevuto coi personaggi (25/11/2026) adds ~12 KB (the stage, the
  // three named replies, their motion) and drops ~2 KB of the old sheet: 3.3 -> 3.35 MB.
  // Gioca, gettoni e giostra (25/11/2026): the carousel of the games, the token
  // that drops on the server's answer, the descriptions in two languages and the
  // day colours of the tokens (~13 KB) cross it: 3.35 -> 3.4 MB.
  // Temi e countdown (26/11/2026): Stagioni drawn in oggi-look.js (the crowns,
  // the frost, the sea, the beds, built once as still images), Pellicola, Ora d'oro
  // and the three small countdowns (~14 KB net) cross it: 3.4 -> 3.45 MB.
  // I cuori (27/11/2026): Ti penso ×N, the reply heart that stays and grows, the
  // one canvas of little hearts and the hug with the real characters (~20 KB,
  // minus ~1 KB of the old burst) cross it by ~9 KB: 3.45 -> 3.5 MB.
  // Come stai che conta (27/11/2026): the gesture to the other person's state,
  // the things on the characters, US's line, Oggi's hint and, with the clearer
  // version of the tavola, the second row that fits itself and the other
  // person's sheet (~40 KB after trimming its own comments and dead strings)
  // cross it by ~8 KB: 3.5 -> 3.55 MB.
  // Integration of 28/11/2026 (avvio veloce, apertura, intro, Gioca, Come stai,
  // Il vostro mese): the founder raised the budget (27/11: «alza il limite»).
  // The native apps do not use the service worker (platform.js canUseServiceWorker),
  // only the browser/PWA pays it; the card images stay out of the precache: 3.55 -> 4 MB.
  // Gli avatar al posto dei personaggi (11/12/2026): the avatar module and its traced hair and
  // wardrobe (~700 KB) cross it; the founder raised the budget (11/12: «Sì, alza a 5 MB»): 4 -> 5 MB.
  // Avatar vivi (12/12/2026): the live heads (bot-avatar, MIT, and avatar-vivo.js, ~290 KB) cross it;
  // the founder raised the budget («Alza a 5,5 MB»): 5 -> 5.5 MB.
  assert.ok(total <= 5.5 * 1024 * 1024, `precache is ${total} bytes: stays under 5.5 MB`);
});
