// Il sito vetrina (www.uscouple.app, tavola approvata il 02/12/2026): English
// for everyone, Italian only from Italy or by choice, store buttons «Coming
// soon» until both apps are out, our characters, the app nowhere in it.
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
  const odd = context(request('https://www.uscouple.app/?lingua=xx', { country: 'US' }));
  assert.equal((await onRequest(odd)).status, 200);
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

test('the build: two pages, our twelve characters, stores coming soon, no app', () => {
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
    // Coming soon: the buttons are not links yet.
    assert.equal((page.match(/<a class="st" aria-disabled="true">/g) || []).length, 2);
    assert.doesNotMatch(page, /<a class="st" href=/);
    // The app is not on the site: no app shell, no Supabase.
    assert.doesNotMatch(page, /app\.js|supabase|service-worker/);
    assert.match(page, /href="mailto:moonee\.team@gmail\.com"/);
    assert.match(page, /href="https:\/\/www\.uscouple\.app\/elimina-account"/);
    assert.equal((page.match(/data-keep/g) || []).length, 3);
  }
  assert.match(en, /Coming soon on/);
  assert.match(en, /href="https:\/\/www\.uscouple\.app\/privacy-en"/);
  assert.match(en, /href="\/\?lingua=en"[^>]*aria-current="true"/);
  assert.match(it, /Presto su/);
  assert.match(it, /href="https:\/\/www\.uscouple\.app\/termini"/);
  assert.match(it, /href="\/\?lingua=it"[^>]*aria-current="true"/);
});
