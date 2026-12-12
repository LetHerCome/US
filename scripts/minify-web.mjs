// Minify the published web bundle (audit 05/11/2026, punto 3).
//
// Usage: node scripts/minify-web.mjs <dist directory>
//
// Runs as the LAST step of a web build: the staging preview rewrites exact
// lines of app.js, index.html, public-auth.js and elimina-account.js before
// this step, so it must still find them unminified.
//
// Every .js and .css file at the top level of the bundle (the runtime files
// listed in build-cloudflare-pages.mjs) is minified one by one with esbuild,
// without bundling and without changing the syntax level. In a classic script
// esbuild keeps every top-level name (globals such as usRecoverPrivateImage
// stay callable from inline handlers) and renames only local ones. Assets,
// vendor files and HTML are left as they are.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLACEHOLDER_HTML } from './build-s31-staging-preview.mjs';

// esbuild is a devDependency. If a build host skips devDependencies, the site
// still ships, unminified, with a warning: a missing optimisation must never
// block a release.
const esbuild = await import('esbuild').catch(() => null);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// dist/capacitor since 27/11/2026 (Avvio più veloce): the web bundle inside the
// Android and iOS apps is parsed from scratch at every cold start (no code
// cache for files served by the Capacitor bridge), so it ships minified too.
const ALLOWED_OUTPUTS = ['dist/cloudflare-pages', 'dist/s31-staging-preview', 'dist/capacitor'].map((dir) => path.join(ROOT, ...dir.split('/')));

export async function minifyWebBundle(directory) {
  const target = path.resolve(directory);
  if (!ALLOWED_OUTPUTS.includes(target)) {
    throw new Error(`minify-web: refusing to rewrite ${target}; only the web build outputs are allowed`);
  }
  const entries = await readdir(target, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && /\.(js|css)$/.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  // Cloudflare builds of branches other than the staging one publish only the
  // static placeholder: nothing to minify. Any other content still has to be a
  // full bundle.
  const names = entries.map((entry) => entry.name);
  if (names.length === 1 && names[0] === 'index.html'
    && await readFile(path.join(target, 'index.html'), 'utf8') === PLACEHOLDER_HTML) {
    return { files: 0, before: 0, after: 0, placeholder: true };
  }
  if (!files.includes('app.js') || !files.includes('styles.css')) {
    throw new Error(`minify-web: ${target} does not look like a US web bundle`);
  }
  if (!esbuild) return { files: files.length, before: 0, after: 0, skipped: true };
  let before = 0;
  let after = 0;
  for (const name of files) {
    const file = path.join(target, name);
    const source = await readFile(file, 'utf8');
    const { code } = await esbuild.transform(source, {
      loader: name.endsWith('.css') ? 'css' : 'js',
      minify: true,
      // only /*! … */ notices survive: the MIT licence of bot-avatar (avatar vivi, 12/12/2026)
      legalComments: 'inline',
      charset: 'utf8',
      sourcefile: name,
      logLevel: 'silent'
    });
    if (!code.trim()) throw new Error(`minify-web: ${name} became empty`);
    before += Buffer.byteLength(source);
    after += Buffer.byteLength(code);
    await writeFile(file, code, 'utf8');
  }
  return { files: files.length, before, after };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const directory = process.argv[2];
  if (!directory) throw new Error('minify-web: pass the dist directory');
  const { files, before, after, skipped, placeholder } = await minifyWebBundle(path.resolve(ROOT, directory));
  const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;
  if (placeholder) console.log('minify-web: placeholder page only, nothing to minify');
  else if (skipped) console.warn(`minify-web: esbuild is not installed, ${files} files ship unminified`);
  else console.log(`Web bundle minified: ${files} files, ${kb(before)} -> ${kb(after)}`);
}
