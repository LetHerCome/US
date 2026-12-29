// Il sito vetrina (www.uscouple.app, tavola approvata il 02/12/2026): English
// for everyone, Italian only from Italy or by choice, a store button is
// a link only once that app is out (Google Play since 26/12/2026), our characters, the app nowhere in it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PUB = path.join(ROOT, 'dist', 'sito', 'public');
const middleware = () => import(path.join(ROOT, 'sito', 'functions', '_middleware.js').replace(/\\/g, '/').replace(/^(\w):/, 'file:///$1:'));

function request(url, { cookie, country, method = 'GET' } = {}) {
  const req = new Request(url, { method, headers: cookie ? { Cookie: cookie } : {} });
  if (country) Object.defineProperty(req, 'cf', { value: { country } });
  return req;
}

function context(req) {
  const calls = { next: 0, assets: [] };
  return {
    calls,
    request: req,
    next: async () => { calls.next += 1; return new Response('<html lang="en">', { headers: { 'Content-Type': 'text/html' } }); },
    env: { ASSETS: { fetch: async (u) => { calls.assets.push(String(u)); return new Response('<html lang="it">', { headers: { 'Content-Type': 'text/html' } }); } } },
  };
}

test('the language: Italy gets Italian, everyone else English, the kept choice wins', async () => {
  const { pickLanguage } = await middleware();
  assert.equal(pickLanguage(request('https://www.uscouple.app/', { country: 'IT' })), 'it');
  assert.equal(pickLanguage(request('https://www.uscouple.app/', { country: 'US' })), 'en');
  assert.equal(pickLanguage(request('https://www.uscouple.app/', { country: 'CH' })), 'en');
  assert.equal(pickLanguage(request('https://www.uscouple.app/')), 'en');
  assert.equal(pickLanguage(request('https://www.uscouple.app/', { country: 'IT', cookie: 'us_lingua=en' })), 'en');
  assert.equal(pickLanguage(request('https://www.uscouple.app/', { country: 'DE', cookie: 'a=1; us_lingua=it' })), 'it');
  assert.equal(pickLanguage(request('https://www.uscouple.app/', { country: 'DE', cookie: 'us_lingua=fr' })), 'en');
});

test('the home page from Italy is the Italian page, and it varies by cookie', async () => {
  const { onRequest } = await middleware();
  const ctx = context(request('https://www.uscouple.app/', { country: 'IT' }));
  const res = await onRequest(ctx);
  assert.equal(await res.text(), '<html lang="it">');
  assert.deepEqual(ctx.calls.assets, ['https://www.uscouple.app/it']);
  assert.equal(res.headers.get('Content-Language'), 'it');
  assert.equal(res.headers.get('Vary'), 'Cookie');

  const en = context(request('https://www.uscouple.app/', { country: 'FR' }));
  const enRes = await onRequest(en);
  assert.equal(await enRes.text(), '<html lang="en">');
  assert.equal(en.calls.next, 1);
  assert.equal(enRes.headers.get('Content-Language'), 'en');
});

test('the EN/IT switch keeps the choice for a year and goes back home', async () => {
  const { onRequest } = await middleware();
  const res = await onRequest(context(request('https://www.uscouple.app/?lingua=it', { country: 'US' })));
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('Location'), '/');
  assert.match(res.headers.get('Set-Cookie'), /^us_lingua=it; Path=\/; Max-Age=31536000; SameSite=Lax; Secure$/);
  assert.equal((await onRequest(context(request('https://www.uscouple.app/iphone?lingua=en', { country: 'IT' })))).headers.get('Location'), '/iphone');
  const odd = context(request('https://www.uscouple.app/?lingua=xx', { country: 'US' }));
  assert.equal((await onRequest(odd)).status, 200);
});

test('/iphone is in Italian from Italy, in English elsewhere', async () => {
  const { onRequest } = await middleware();
  const it = context(request('https://www.uscouple.app/iphone', { country: 'IT' }));
  await onRequest(it);
  assert.deepEqual(it.calls.assets, ['https://www.uscouple.app/iphone-it']);
  const en = context(request('https://www.uscouple.app/iphone', { country: 'US' }));
  await onRequest(en);
  assert.equal(en.calls.next, 1);
});

test('every other address passes through untouched (legal pages, invites later)', async () => {
  const { onRequest } = await middleware();
  for (const url of ['https://www.uscouple.app/privacy', 'https://www.uscouple.app/it', 'https://www.uscouple.app/sito.css']) {
    const ctx = context(request(url, { country: 'IT' }));
    const res = await onRequest(ctx);
    assert.equal(ctx.calls.next, 1, url);
    assert.equal(res.headers.get('Content-Language'), null, url);
  }
  const post = context(request('https://www.uscouple.app/', { country: 'IT', method: 'POST' }));
  await onRequest(post);
  assert.equal(post.calls.next, 1);
});

test('the build: two pages, our twelve characters, Google Play live, iPhone in preview, no app', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-sito.mjs')], { cwd: ROOT, stdio: 'pipe' });
  const en = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  const it = fs.readFileSync(path.join(PUB, 'it.html'), 'utf8');
  assert.ok(fs.existsSync(path.join(ROOT, 'dist', 'sito', 'functions', '_middleware.js')));
  for (const file of ['sito.css', 'sito.js', 'us.png', 'favicon.svg', '_headers', 'fonts/Fraunces-Soft-Roman.woff2', 'fonts/Fraunces-Soft-Italic.woff2', 'fonts/Figtree-Latin.woff2']) {
    assert.ok(fs.existsSync(path.join(PUB, file)), file);
  }

  assert.match(en, /<html lang="en">/);
  assert.match(en, /A place just for <em>the two of you\.<\/em>/);
  assert.match(it, /<html lang="it">/);
  assert.match(it, /Un posto solo <em>per voi due\.<\/em>/);
  for (const page of [en, it]) {
    assert.doesNotMatch(page, /\{\{/);
    assert.equal((page.match(/<div class="tr">/g) || []).length, 12);
    assert.match(page, /var\(--rosa\)/);
    // Google Play is out; iPhone goes to the preview, never called App Store.
    assert.equal((page.match(/<a class="st pre" href="\/iphone">/g) || []).length, 1);
    assert.doesNotMatch(page, /<b>App Store/);
    assert.deepEqual(page.match(/<a class="st" href="[^"]*"/g), ['<a class="st" href="https://play.google.com/store/apps/details?id=com.usapp.us"']);
    // The app is not on the site: no app shell, no Supabase.
    assert.doesNotMatch(page, /app\.js|supabase|service-worker/);
    assert.match(page, /href="mailto:moonee\.team@gmail\.com"/);
    assert.match(page, /href="https:\/\/www\.uscouple\.app\/elimina-account"/);
    assert.equal((page.match(/data-keep/g) || []).length, 3);
  }
  assert.match(en, /Preview for<\/small><b>iPhone/);
  assert.match(en, /Get it on<\/small><b>Google Play/);
  assert.match(en, /href="https:\/\/www\.uscouple\.app\/privacy-en"/);
  assert.match(en, /href="\/\?lingua=en"[^>]*aria-current="true"/);
  assert.match(it, /In anteprima su<\/small><b>iPhone/);
  assert.match(it, /Disponibile su<\/small><b>Google Play/);
  assert.match(it, /href="https:\/\/www\.uscouple\.app\/termini"/);
  assert.match(it, /href="\/\?lingua=it"[^>]*aria-current="true"/);
});

test('the iPhone page: TestFlight, then US, in both languages', () => {
  for (const [file, lang, words] of [['iphone.html', 'en', /Tap Accept, then Install/], ['iphone-it.html', 'it', /Tocca Accetta, poi Installa/]]) {
    const page = fs.readFileSync(path.join(PUB, file), 'utf8');
    assert.match(page, new RegExp(`<html lang="${lang}">`));
    assert.match(page, words);
    assert.doesNotMatch(page, /\{\{/);
    const steps = [page.indexOf('https://apps.apple.com/app/testflight/id899247664'), page.indexOf('https://testflight.apple.com/join/ssc8SRQH')];
    assert.ok(steps[0] > 0 && steps[1] > steps[0], file);
    assert.match(page, /play\.google\.com\/store\/apps\/details\?id=com\.usapp\.us/);
  }
});

test('www keeps the invite, the legal pages and the app links; the web app moves to app.uscouple.app', () => {
  // Built by the test above (node --test runs a file's tests in order).
  for (const page of ['invito.html', 'invito.js', 'elimina-account.html', 'elimina-account.js', 'account-deletion.js', 'legal.css',
    'privacy.html', 'privacy-en.html', 'termini.html', 'termini-en.html']) {
    assert.ok(fs.existsSync(path.join(PUB, page)), page);
  }
  for (const file of ['.well-known/assetlinks.json', '.well-known/apple-app-site-association']) {
    assert.equal(fs.readFileSync(path.join(PUB, file), 'utf8'), fs.readFileSync(path.join(ROOT, file), 'utf8'), file);
  }
  assert.match(fs.readFileSync(path.join(PUB, 'invito.html'), 'utf8'), /id="openWeb" href="https:\/\/app\.uscouple\.app\/"/);
  assert.match(fs.readFileSync(path.join(PUB, 'invito.js'), 'utf8'), /\$\('openWeb'\)\.href=`https:\/\/app\.uscouple\.app\/#invito=\$\{code\}`/);
  const worker = fs.readFileSync(path.join(PUB, 'service-worker.js'), 'utf8');
  assert.match(worker, /caches\.delete/);
  assert.match(worker, /registration\.unregister\(\)/);
  const headers = fs.readFileSync(path.join(PUB, '_headers'), 'utf8');
  assert.match(headers, /\/\.well-known\/apple-app-site-association\n  Content-Type: application\/json/);
  assert.match(headers, /\/service-worker\.js\n  Cache-Control: no-cache, no-store, must-revalidate/);
  // The app shell itself is not on www any more.
  for (const gone of ['app.js', 'index.html.app', 'manifest.webmanifest', 'version.json']) assert.ok(!fs.existsSync(path.join(PUB, gone)), gone);
});
