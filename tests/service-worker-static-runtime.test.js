const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://us.example.test';
const WORKER_SOURCE = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
const CURRENT_BUILD = WORKER_SOURCE.match(/const BUILD_ID = "([^"]+)";/)?.[1];
assert.ok(CURRENT_BUILD, 'service-worker BUILD_ID not found');
const CURRENT_SHELL = `us-shell-${CURRENT_BUILD}`;

function readRequiredRuntimeFile(name) {
  const file = path.join(ROOT, name);
  assert.ok(fs.existsSync(file), `${name} deve essere un file runtime del repository`);
  return fs.readFileSync(file, 'utf8');
}

function cacheKey(input) {
  if (typeof input === 'string') return new URL(input, ORIGIN).href;
  return input.url;
}

function createServiceWorkerHarness({ failPrecachePath = null, redirectRefresh = false, userAgent = '', failMediaCachePut = false, failRuntimeCachePut = false, documentHtml = null, vendor = 'cors' } = {}) {
  const source = WORKER_SOURCE;
  const listeners = new Map();
  const cacheBuckets = new Map();
  const deletedCaches = [];
  const notifications = [];
  const openedWindows = [];
  const clientWindows = [];
  const rawApp = 'window.__rawAppFromRepository = true;\n';
  let skipWaitingCalls = 0;
  let claimCalls = 0;
  let networkAvailable = true;
  let oneShotNotFoundPath = null;
  let runtimeCachePutFails = failRuntimeCachePut;

  const responseFor = (input) => {
    if (!networkAvailable) throw new Error('network offline');
    const url = new URL(cacheKey(input));
    if (oneShotNotFoundPath && url.pathname === oneShotNotFoundPath) {
      oneShotNotFoundPath = null;
      return new Response('transient not found', { status: 404 });
    }
    if (url.pathname === failPrecachePath) {
      throw new Error(`precache failed for ${url.pathname}`);
    }
    if (redirectRefresh && url.searchParams.has('us-refresh')) {
      return Response.redirect(`${ORIGIN}/index.html`, 302);
    }
    if (url.origin === 'https://cdn.jsdelivr.net') {
      if (vendor === 'offline') throw new Error('vendor offline');
      const response = new Response(`vendor:${url.pathname}`, { status: 200 });
      if (vendor === 'cors') Object.defineProperty(response, 'type', { value: 'cors' });
      return response;
    }
    if (documentHtml && url.pathname === '/') return new Response(documentHtml, { status: 200, headers: { 'Content-Type': 'text/html' } });
    if (url.pathname === '/app.js') {
      return new Response(rawApp, {
        status: 200,
        headers: { 'Content-Type': 'application/javascript' }
      });
    }
    return new Response(`asset:${url.pathname}`, { status: 200 });
  };

  function bucket(name) {
    if (!cacheBuckets.has(name)) cacheBuckets.set(name, new Map());
    return cacheBuckets.get(name);
  }

  const caches = {
    async open(name) {
      const entries = bucket(name);
      return {
        async addAll(paths) {
          const staged = [];
          for (const item of paths) {
            const request = typeof item === 'string' ? new Request(new URL(item, ORIGIN)) : item;
            staged.push([cacheKey(request), responseFor(request)]);
          }
          for (const [key, response] of staged) entries.set(key, response.clone());
        },
        async match(input) {
          return entries.get(cacheKey(input))?.clone();
        },
        async put(input, response) {
          if (failMediaCachePut && name === 'us-private-media-v1') throw new Error('media cache put failed');
          if (runtimeCachePutFails && name === CURRENT_SHELL) throw new Error('runtime cache put failed');
          entries.set(cacheKey(input), response.clone());
        },
        async keys() {
          return [...entries.keys()].map((key) => new Request(key));
        },
        async delete(input) {
          return entries.delete(cacheKey(input));
        }
      };
    },
    async match(input) {
      const key = cacheKey(input);
      for (const entries of cacheBuckets.values()) {
        if (entries.has(key)) return entries.get(key).clone();
      }
      return undefined;
    },
    async keys() {
      return [...cacheBuckets.keys()];
    },
    async delete(name) {
      deletedCaches.push(name);
      return cacheBuckets.delete(name);
    }
  };

  const self = {
    location: { origin: ORIGIN },
    navigator: { userAgent },
    registration: {
      async showNotification(title, options) { notifications.push({ title, options }); }
    },
    clients: {
      async claim() { claimCalls += 1; },
      async matchAll() { return clientWindows; },
      async openWindow(url) { openedWindows.push(url); }
    },
    addEventListener(type, handler) { listeners.set(type, handler); },
    async skipWaiting() { skipWaitingCalls += 1; }
  };

  class AbsoluteRequest extends Request {
    constructor(input, init) {
      super(typeof input === 'string' ? new URL(input, ORIGIN).href : input, init);
    }
  }

  const context = vm.createContext({
    self,
    caches,
    fetch: async (input) => responseFor(input),
    URL,
    Request: AbsoluteRequest,
    Response,
    console,
    setTimeout,
    clearTimeout
  });
  vm.runInContext(source, context, { filename: 'service-worker.js' });

  async function dispatchExtendable(type, fields = {}) {
    const waits = [];
    const event = {
      ...fields,
      waitUntil(promise) { waits.push(Promise.resolve(promise)); }
    };
    listeners.get(type)(event);
    await Promise.all(waits);
  }

  async function dispatchFetch(pathname, init = {}) {
    const waits = [];
    let responsePromise;
    const request = init.mode === 'navigate' || init.destination
      ? {
          url: new URL(pathname, ORIGIN).href,
          method: init.method || 'GET',
          mode: init.mode || 'same-origin',
          destination: init.destination || ''
        }
      : new Request(new URL(pathname, ORIGIN), init);
    listeners.get('fetch')({
      request,
      respondWith(promise) { responsePromise = Promise.resolve(promise); },
      waitUntil(promise) { waits.push(Promise.resolve(promise)); }
    });
    if (!responsePromise && init.allowPassthrough) return null;
    assert.ok(responsePromise, `nessuna risposta SW per ${pathname}`);
    const response = await responsePromise;
    await Promise.all(waits);
    return response;
  }

  return {
    rawApp,
    cacheBuckets,
    deletedCaches,
    notifications,
    openedWindows,
    clientWindows,
    dispatchExtendable,
    dispatchFetch,
    setOnline(value) { networkAvailable = value; },
    failNextPathWith404(pathname) { oneShotNotFoundPath = pathname; },
    setRuntimeCachePutFailure(value) { runtimeCachePutFails = value; },
    evictAppDocuments() {
      const shell = cacheBuckets.get(CURRENT_SHELL);
      shell?.delete(ORIGIN + '/index.html');
      shell?.delete(ORIGIN + '/');
    },
    get skipWaitingCalls() { return skipWaitingCalls; },
    get claimCalls() { return claimCalls; }
  };
}

function createIndexedDbHarness(initialEntries = []) {
  const records = new Map(initialEntries);
  const opens = [];
  let hasStore = false;

  const db = {
    objectStoreNames: { contains: (name) => hasStore && name === 'sessions' },
    createObjectStore(name) {
      assert.equal(name, 'sessions');
      hasStore = true;
    },
    transaction(name, mode) {
      assert.equal(name, 'sessions');
      const transaction = {
        objectStore() {
          return {
            get(key) {
              const request = {};
              queueMicrotask(() => {
                request.result = records.has(key) ? records.get(key) : undefined;
                request.onsuccess?.();
              });
              return request;
            },
            put(value, key) {
              records.set(key, value);
              queueMicrotask(() => transaction.oncomplete?.());
            },
            delete(key) {
              records.delete(key);
              queueMicrotask(() => transaction.oncomplete?.());
            }
          };
        }
      };
      assert.ok(mode === 'readonly' || mode === 'readwrite');
      return transaction;
    }
  };

  return {
    records,
    opens,
    indexedDB: {
      open(name, version) {
        opens.push({ name, version });
        const request = {};
        queueMicrotask(() => {
          request.result = db;
          if (!hasStore) request.onupgradeneeded?.();
          request.onsuccess?.();
        });
        return request;
      }
    }
  };
}

function createAuthStorageContext({ idbEntries = [], localEntries = [] } = {}) {
  const idb = createIndexedDbHarness(idbEntries);
  const local = new Map(localEntries);
  const sandbox = {
    console: { info() {}, warn() {} },
    navigator: { storage: { persist: async () => true } },
    setTimeout,
    clearTimeout,
    indexedDB: idb.indexedDB,
    supabase: { createClient() {} },
    localStorage: {
      getItem: (key) => local.get(key) ?? null,
      setItem: (key, value) => local.set(key, value),
      removeItem: (key) => local.delete(key)
    }
  };
  sandbox.window = sandbox;
  const context = vm.createContext(sandbox);
  vm.runInContext(readRequiredRuntimeFile('auth-storage.js'), context, {
    filename: 'auth-storage.js'
  });
  return { context, idb, local };
}

function createPageContext() {
  const effects = { styles: 0, authListeners: 0, documentListeners: 0, windowListeners: 0 };
  const createElement = () => ({
    id: '',
    textContent: '',
    style: {},
    classList: { add() {}, remove() {}, contains() { return false; } },
    setAttribute() {},
    addEventListener() {},
    appendChild() {}
  });
  const document = {
    hidden: false,
    body: { style: {}, appendChild() {} },
    head: { appendChild() { effects.styles += 1; } },
    getElementById() { return null; },
    querySelector() { return null; },
    createElement,
    addEventListener() { effects.documentListeners += 1; }
  };
  const sandbox = {
    console: { info() {}, warn() {} },
    document,
    navigator: {},
    localStorage: { getItem: () => null, setItem() {} },
    sb: { auth: { onAuthStateChange() { effects.authListeners += 1; } } },
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: () => 1,
    clearTimeout() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    addEventListener() { effects.windowListeners += 1; }
  };
  sandbox.window = sandbox;
  return { context: vm.createContext(sandbox), effects };
}

test('/app.js viene servito dal service worker senza trasformazioni', async () => {
  const harness = createServiceWorkerHarness();

  await harness.dispatchExtendable('install');
  const response = await harness.dispatchFetch(`/app.js?v=${CURRENT_BUILD}`);

  assert.equal(await response.text(), harness.rawApp);
});

test('index carica Supabase, auth storage, public auth e app in questo ordine', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const sources = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)]
    .map((match) => match[1]);
  const supabaseIndex = sources.findIndex((src) => src.includes('@supabase/supabase-js'));
  const authIndex = sources.findIndex((src) => src.startsWith('/auth-storage.js'));
  const appIndex = sources.findIndex((src) => src.startsWith('/app.js'));
  const onboardingIndex = sources.findIndex((src) => src.startsWith('/onboarding.js'));
  // S3.1: app.js mounts window.UsPublicAuthS31 at load, so it comes first.
  const publicAuthIndex = sources.findIndex((src) => src.startsWith('/public-auth.js'));
  // Accesso con Google: app.js creates window.usGoogleAuth at load as well.
  const googleAuthIndex = sources.findIndex((src) => src.startsWith('/google-auth.js'));
  const progressionIndex = sources.findIndex((src) => src.startsWith('/progression.js'));
  const firstExistingScriptIndex = sources.findIndex((src) => src.startsWith('/fix4.js'));

  assert.ok(supabaseIndex >= 0, 'script Supabase non trovato');
  assert.deepEqual(
    [authIndex, onboardingIndex, publicAuthIndex, googleAuthIndex, appIndex, progressionIndex, firstExistingScriptIndex],
    [supabaseIndex + 1, supabaseIndex + 2, supabaseIndex + 3, supabaseIndex + 4, supabaseIndex + 5, supabaseIndex + 6, supabaseIndex + 7]
  );
});

test('build marker, worker, tutti i riferimenti HTML e icone manifest restano allineati', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
  const build = html.match(/<meta\s+name=["']us-build["']\s+content=["']([^"']+)["']/i)?.[1];

  assert.ok(build, 'build marker HTML non trovato');
  assert.equal(build, version.version);
  assert.equal(build, CURRENT_BUILD, 'the worker uses the same build and shell cache identity');
  const references = [...html.matchAll(/(?:src|href)=["'](\/[^"']+\?v=[^"']+)["']/g)].map((match) => match[1]);
  assert.ok(references.length > 40);
  for (const ref of references) assert.equal(new URL(ref, ORIGIN).searchParams.get('v'), build, ref);
  const manifest = JSON.parse(readRequiredRuntimeFile('manifest.webmanifest'));
  for (const icon of manifest.icons) assert.equal(new URL(icon.src, ORIGIN).searchParams.get('v'), build, icon.src);
});

test('pagina mista: il vecchio wrapper auth può caricare il nuovo runtime con un solo client', () => {
  const authSource = readRequiredRuntimeFile('auth-storage.js');
  const appSource = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const clientBlock = appSource.match(/const SB_URL[\s\S]*?(?=const US_SIGNED_URL_CACHE)/)?.[0];
  assert.ok(clientBlock, 'blocco di inizializzazione Supabase non trovato');

  const { context, effects } = createPageContext();
  const calls = [];
  const legacyStorage = { getItem() {}, setItem() {}, removeItem() {} };
  context.navigator.storage = { persist: async () => true };
  context.localStorage.removeItem = () => {};
  context.localStorage.setItem = () => {};
  context.indexedDB = createIndexedDbHarness().indexedDB;
  context.supabase = {
    createClient(url, key, options) {
      calls.push({ url, key, options });
      return { auth: { onAuthStateChange() { effects.authListeners += 1; } } };
    }
  };
  context.window.supabase = context.supabase;

  vm.runInContext(authSource, context, { filename: 'auth-storage.js' });
  const originalCreateClient = context.supabase.createClient.bind(context.supabase);
  context.supabase.createClient = (url, key, options = {}) => originalCreateClient(url, key, {
    ...options,
    auth: {
      ...(options.auth || {}),
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: legacyStorage
    }
  });

  context.window.addEventListener ||= ()=>{};
  vm.runInContext(clientBlock, context, { filename: 'app-client.js' });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.auth.storage, legacyStorage);
  assert.equal(calls[0].options.auth.persistSession, true);
  assert.equal(effects.styles, 0);
});

test('auth storage conserva database, store e migra la sessione con expiry maggiore', async () => {
  const key = 'sb-project-auth-token';
  const older = JSON.stringify({ expires_at: 100 });
  const newer = JSON.stringify({ currentSession: { expires_at: 200 } });
  const { context, idb, local } = createAuthStorageContext({
    idbEntries: [[key, older]],
    localEntries: [[key, newer]]
  });

  const value = await context.window.usDurableAuthStorage.getItem(key);

  assert.equal(value, newer);
  assert.equal(idb.records.get(key), newer);
  assert.equal(local.has(key), false);
  assert.deepEqual(idb.opens, [{ name: 'us-pwa-auth', version: 1 }]);
});

test('auth storage conserva il guard quando Supabase non è disponibile', () => {
  const warnings = [];
  const sandbox = {
    console: { info() {}, warn(message) { warnings.push(message); } },
    navigator: {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }
  };
  sandbox.window = sandbox;
  const context = vm.createContext(sandbox);

  vm.runInContext(readRequiredRuntimeFile('auth-storage.js'), context, {
    filename: 'auth-storage.js'
  });

  assert.equal(context.window.usDurableAuthStorage, undefined);
  assert.deepEqual(warnings, ['[US Auth] Supabase non disponibile']);
});

test('auth storage mantiene una sola copia canonica durante setItem e removeItem', async () => {
  const key = 'sb-project-auth-token';
  const value = JSON.stringify({ session: { expires_at: 300 } });
  const { context, idb, local } = createAuthStorageContext({
    localEntries: [[key, 'stale']]
  });

  await context.window.usDurableAuthStorage.setItem(key, value);
  assert.equal(idb.records.get(key), value);
  assert.equal(local.has(key), false);

  local.set(key, value);
  await context.window.usDurableAuthStorage.removeItem(key);
  assert.equal(idb.records.has(key), false);
  assert.equal(local.has(key), false);
});

test('app inizializza Supabase con il nuovo adapter e le opzioni auth precedenti', () => {
  const { context } = createAuthStorageContext();
  const appSource = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const clientBlock = appSource.match(/const SB_URL[\s\S]*?(?=const US_SIGNED_URL_CACHE)/)?.[0];
  const calls = [];
  assert.ok(clientBlock, 'blocco di inizializzazione Supabase non trovato');
  context.supabase = {
    createClient(url, key, options) {
      calls.push({ url, key, options });
      return {};
    }
  };
  context.window.supabase = context.supabase;

  context.window.addEventListener ||= ()=>{};
  vm.runInContext(clientBlock, context, { filename: 'app-client.js' });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.auth.storage, context.window.usDurableAuthStorage);
  assert.equal(calls[0].options.auth.persistSession, true);
  assert.equal(calls[0].options.auth.autoRefreshToken, true);
  assert.equal(calls[0].options.auth.detectSessionInUrl, true);
});

test('installazione pulita precachea l’intero runtime statico prima di skipWaiting', async () => {
  const harness = createServiceWorkerHarness();

  await harness.dispatchExtendable('install');

  const shell = harness.cacheBuckets.get(CURRENT_SHELL);
  const v = (path) => `${ORIGIN}${path}?v=${CURRENT_BUILD}`;
  assert.ok(shell.has(v('/auth-storage.js')));
  assert.ok(shell.has(v('/app.js')));
  assert.ok(!shell.has(v('/stories.js')), 'Stories are retired');
  assert.ok(shell.has(v('/ui-foundation.css')));
  assert.ok(shell.has(v('/ui-foundation.js')));
  assert.ok(shell.has(v('/countdown.js')));
  assert.ok(shell.has(v('/countdown.css')));
  assert.ok(shell.has(v('/platform.js')));
  assert.ok(shell.has(v('/widgets.js')));
  assert.ok(shell.has(v('/widget-hub.js')));
  assert.ok(shell.has(v('/widget-hub.css')));
  assert.equal(shell.has(v('/ti-penso-widget.js')), false);
  assert.ok(shell.has(`${ORIGIN}/assets/third-party/spotify/spotify-full-logo-white.svg`));
  assert.equal(harness.skipWaitingCalls, 1);
});

// 1.7.2 (B6): the pinned supabase-js joins us-vendor-v1 at install, best effort.
test('installazione: supabase-js dell’index entra in us-vendor-v1, senza mai bloccare l’install', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const src = html.match(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^"]+/)[0];
  const harness = createServiceWorkerHarness({ documentHtml: html });
  harness.cacheBuckets.set('us-vendor-v1', new Map([['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.0.0/dist/umd/supabase.js', new Response('old')]]));
  await harness.dispatchExtendable('install');
  assert.deepEqual([...harness.cacheBuckets.get('us-vendor-v1').keys()], [src], 'the pinned file, the old version gone');
  assert.equal(await harness.cacheBuckets.get('us-vendor-v1').get(src).text(), `vendor:${new URL(src).pathname}`);
  assert.equal(harness.skipWaitingCalls, 1);
  assert.ok(harness.cacheBuckets.get(CURRENT_SHELL).has(`${ORIGIN}/`), 'the document is still the shell one');

  for (const vendor of ['offline', 'opaque']) {
    const other = createServiceWorkerHarness({ documentHtml: html, vendor });
    await other.dispatchExtendable('install');
    assert.equal(other.skipWaitingCalls, 1, `${vendor}: the install goes on`);
    assert.equal(other.cacheBuckets.get('us-vendor-v1')?.size || 0, 0, `${vendor}: nothing stored`);
  }
  const plain = createServiceWorkerHarness();
  await plain.dispatchExtendable('install');
  assert.equal(plain.cacheBuckets.get('us-vendor-v1')?.size || 0, 0, 'a document without the script: nothing to keep');
  assert.equal(plain.skipWaitingCalls, 1);
});

test('upgrade sullo stesso origin elimina la shell legacy ma preserva la cache privata', async () => {
  const harness = createServiceWorkerHarness();
  const privateKey = `${ORIGIN}/__us_media_cache__?path=private%2Fphoto.jpg`;
  harness.cacheBuckets.set('us-shell-static-runtime-6', new Map([
    [`${ORIGIN}/app.js`, new Response('legacy transformed app')]
  ]));
  harness.cacheBuckets.set('us-private-media-v1', new Map([
    [privateKey, new Response('private photo')]
  ]));

  await harness.dispatchExtendable('install');
  await harness.dispatchExtendable('activate');

  assert.equal(harness.cacheBuckets.has('us-shell-static-runtime-6'), false);
  assert.equal(harness.cacheBuckets.has(CURRENT_SHELL), true);
  assert.equal(harness.cacheBuckets.get('us-private-media-v1').has(privateKey), true);
  assert.equal(harness.claimCalls, 1);
});

test('cache privata continua a riusare il media per path con signed URL differenti', async () => {
  const harness = createServiceWorkerHarness();
  const firstUrl = 'https://iiakdfsxpywdkxravqjh.supabase.co/storage/v1/object/sign/us-media/private/photo.jpg?token=one';
  const secondUrl = 'https://iiakdfsxpywdkxravqjh.supabase.co/storage/v1/object/sign/us-media/private/photo.jpg?token=two';

  const first = await harness.dispatchFetch(firstUrl, { destination: 'image' });
  harness.setOnline(false);
  const cached = await harness.dispatchFetch(secondUrl, { destination: 'image' });

  assert.equal(await cached.text(), await first.text());
  assert.equal(harness.cacheBuckets.get('us-private-media-v1').size, 1);
});

test('iOS PWA: le immagini private bypassano il service worker e la vecchia media cache viene rimossa', async () => {
  const harness = createServiceWorkerHarness({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
  });
  const staleKey = `${ORIGIN}/__us_media_cache__?path=private%2Fphoto.jpg`;
  harness.cacheBuckets.set('us-private-media-v1', new Map([
    [staleKey, new Response('stale private photo')]
  ]));

  await harness.dispatchExtendable('install');
  await harness.dispatchExtendable('activate');

  assert.equal(harness.cacheBuckets.has('us-private-media-v1'), false);

  const signedUrl = 'https://iiakdfsxpywdkxravqjh.supabase.co/storage/v1/object/sign/us-media/private/photo.jpg?token=fresh';
  const intercepted = await harness.dispatchFetch(signedUrl, {
    destination: 'image',
    allowPassthrough: true
  });

  assert.equal(intercepted, null, 'iOS image request must be handled directly by Safari');
  assert.equal(harness.cacheBuckets.has('us-private-media-v1'), false);
});

test('media cache write failure never breaks a successful signed image response', async () => {
  const harness = createServiceWorkerHarness({ failMediaCachePut: true });
  const signedUrl = 'https://iiakdfsxpywdkxravqjh.supabase.co/storage/v1/object/sign/us-media/private/photo.jpg?token=fresh';

  const response = await harness.dispatchFetch(signedUrl, { destination: 'image' });

  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'asset:/storage/v1/object/sign/us-media/private/photo.jpg');
});

test('reload offline usa index e runtime della nuova shell cache', async () => {
  const harness = createServiceWorkerHarness();
  await harness.dispatchExtendable('install');
  await harness.dispatchExtendable('activate');
  harness.setOnline(false);

  const documentResponse = await harness.dispatchFetch('/home', { mode: 'navigate' });
  const appResponse = await harness.dispatchFetch(`/app.js?v=${CURRENT_BUILD}`);
  const cssResponse = await harness.dispatchFetch(`/styles.css?v=${CURRENT_BUILD}`);

  // The shell document is precached from "/", the canonical non-redirected URL.
  assert.equal(await documentResponse.text(), 'asset:/');
  assert.equal(await appResponse.text(), harness.rawApp);
  assert.equal(await cssResponse.text(), 'asset:/styles.css');
});

test('Android PWA: cache del documento assente + primo 404 ripiega sul documento canonico /', async () => {
  const harness = createServiceWorkerHarness();
  await harness.dispatchExtendable('install');
  await harness.dispatchExtendable('activate');
  harness.evictAppDocuments();
  harness.failNextPathWith404('/');

  const response = await harness.dispatchFetch('/', { mode: 'navigate' });

  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'asset:/');
});

test('Android PWA: cache assente + rete offline restituisce comunque una Response HTML valida', async () => {
  const harness = createServiceWorkerHarness();
  await harness.dispatchExtendable('install');
  await harness.dispatchExtendable('activate');
  harness.evictAppDocuments();
  harness.setOnline(false);

  const response = await harness.dispatchFetch('/qualunque-stato-ripristinato', { mode: 'navigate' });

  assert.equal(response.status, 503);
  assert.match(response.headers.get('content-type') || '', /text\/html/);
  assert.match(await response.text(), /US non è raggiungibile/);
});

test('iOS PWA: un redirect durante us-refresh non viene servito o salvato come documento', async () => {
  const harness = createServiceWorkerHarness({ redirectRefresh: true });
  await harness.dispatchExtendable('install');
  await harness.dispatchExtendable('activate');

  const before = await harness.cacheBuckets.get(CURRENT_SHELL).get(`${ORIGIN}/index.html`).clone().text();
  const response = await harness.dispatchFetch('/?us-refresh=123', { mode: 'navigate' });
  const after = await harness.cacheBuckets.get(CURRENT_SHELL).get(`${ORIGIN}/index.html`).clone().text();

  assert.equal(response.redirected, false);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'asset:/');
  assert.equal(after, before, 'redirected navigation must not poison cached index.html');
});

test('Safari CacheStorage failure non rompe una navigazione di update riuscita', async () => {
  const harness = createServiceWorkerHarness();
  await harness.dispatchExtendable('install');
  await harness.dispatchExtendable('activate');
  harness.setRuntimeCachePutFailure(true);

  const response = await harness.dispatchFetch('/?us-refresh=456', { mode: 'navigate' });

  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'asset:/');
});

test('push e notification click mantengono payload e navigazione esistenti', async () => {
  const harness = createServiceWorkerHarness();
  await harness.dispatchExtendable('push', {
    data: {
      json: () => ({ title: 'US test', body: 'Nuovo messaggio', target: 'today' })
    }
  });

  assert.deepEqual(JSON.parse(JSON.stringify(harness.notifications)), [{
    title: 'US test',
    options: {
      body: 'Nuovo messaggio',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'us-notification',
      renotify: false,
      // Native Notifications V1: the URL is rebuilt from the allow-listed target.
      data: { target: 'today', url: '/?open=today&from=push' }
    }
  }]);

  let closed = 0;
  await harness.dispatchExtendable('notificationclick', {
    notification: {
      data: harness.notifications[0].options.data,
      close() { closed += 1; }
    }
  });

  assert.equal(closed, 1);
  assert.deepEqual(harness.openedWindows, [`${ORIGIN}/?open=today&from=push`]);

  // A payload URL or an unknown target never leaves the allow-list.
  await harness.dispatchExtendable('notificationclick', {
    notification: { data: { target: 'javascript:alert(1)', url: 'https://evil.example/' }, close() {} }
  });
  assert.equal(harness.openedWindows.at(-1), `${ORIGIN}/?open=home&from=push`);
});

test('fallimento del precache non chiama skipWaiting e lascia intatta la shell precedente', async () => {
  const harness = createServiceWorkerHarness({ failPrecachePath: '/ui-foundation.js' });
  const legacyEntries = new Map([[`${ORIGIN}/app.js`, new Response('legacy app')]]);
  harness.cacheBuckets.set('us-shell-static-runtime-6', legacyEntries);

  await assert.rejects(harness.dispatchExtendable('install'), /precache failed/);

  assert.equal(harness.skipWaitingCalls, 0);
  assert.equal(harness.cacheBuckets.get('us-shell-static-runtime-6'), legacyEntries);
  assert.equal(harness.deletedCaches.length, 0);
});
