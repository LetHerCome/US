// US Plus, gli acquisti nell'app (piano docs/product/2026-12-02-us-plus.md
// §5.3 e §8, ramo 5): chiavi pubbliche per progetto e piattaforma, i due
// pacchetti con il prezzo dello store, l'acquisto annullato, lo sconto
// dell'annuale calcolato dai prezzi veri. Funzioni pure, senza pagina.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Purchase = require('../plus-purchase.js');
const Plus = require('../plus.js');

const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PROD = 'https://iiakdfsxpywdkxravqjh.supabase.co';
const STAGING = 'https://dugmhngrfkuieeletatb.supabase.co';

test('la chiave dell’SDK dipende dal progetto e dalla piattaforma; vuota resta tutto spento', () => {
  const keys = { production: { android: 'goog_ProdAndroidKey123', ios: 'appl_ProdIosKey12345' }, staging: { android: 'goog_StagingKey12345', ios: '' } };
  assert.equal(Purchase.keyFor(PROD, 'android', keys), 'goog_ProdAndroidKey123');
  assert.equal(Purchase.keyFor(PROD, 'ios', keys), 'appl_ProdIosKey12345');
  assert.equal(Purchase.keyFor(STAGING, 'android', keys), 'goog_StagingKey12345');
  assert.equal(Purchase.keyFor(STAGING, 'ios', keys), '');
  assert.equal(Purchase.keyFor('https://altro.example.com', 'android', keys), '');
  assert.equal(Purchase.keyFor(PROD, 'android', { production: { android: 'sk_secret_never' } }), '', 'mai una chiave segreta');
  assert.equal(Purchase.keyFor(PROD, 'android'), '', 'nel repo le chiavi sono vuote fino al passo F8');
  assert.doesNotMatch(read('plus-purchase.js'), /dugmhngrfkuieeletatb/, 'il bundle Play non porta il progetto di staging');
});

test('i due pacchetti dell’offerta corrente, col prezzo dello store', () => {
  const offerings = { current: { identifier: 'default', annual: { identifier: '$rc_annual', product: { priceString: '24,99 €' } }, monthly: { identifier: '$rc_monthly', product: { priceString: '4,99 €' } } } };
  const p = Purchase.packagesOf(offerings);
  assert.deepEqual(p.prices, { annual: '24,99 €', monthly: '4,99 €' });
  const byType = Purchase.packagesOf({ current: { availablePackages: [{ packageType: 'MONTHLY', product: { priceString: '$4.99' } }, { packageType: 'ANNUAL', product: { priceString: '$24.99' } }] } });
  assert.deepEqual(byType.prices, { annual: '$24.99', monthly: '$4.99' });
  assert.equal(Purchase.packagesOf({ current: { annual: offerings.current.annual } }), null, 'senza il mensile niente vendita');
  assert.equal(Purchase.packagesOf({}), null);
});

test('chiudere lo store non è un errore', () => {
  assert.equal(Purchase.cancelled({ userCancelled: true }), true);
  assert.equal(Purchase.cancelled({ code: 'PURCHASE_CANCELLED' }), true);
  assert.equal(Purchase.cancelled({ code: '1' }), true);
  assert.equal(Purchase.cancelled({ code: 'NETWORK_ERROR' }), false);
});

test('lo sconto dell’annuale viene dai prezzi dello store', () => {
  assert.equal(Plus.saving('24,99 €', '4,99 €'), 58);
  assert.equal(Plus.saving('US$24.99', 'US$4.99'), 58);
  assert.equal(Plus.saving('1.299,00 ₽', '249,00 ₽'), 57);
  assert.equal(Plus.saving('', '4,99 €'), 0);
  assert.equal(Plus.saving('99 €', '4,99 €'), 0, 'mai uno sconto finto');
});

test('plus-purchase.js è nella pagina, nelle build e nel service worker; nessuna chiave segreta nel client', () => {
  assert.match(read('index.html'), /<script defer src="\/plus-purchase\.js\?v=[^"]+"><\/script>/);
  for (const f of ['scripts/build-capacitor-web.mjs', 'scripts/build-cloudflare-pages.mjs']) assert.match(read(f), /'plus-purchase\.js'/, f);
  assert.match(read('service-worker.js'), /versioned\("\/plus-purchase\.js"\)/);
  const src = read('plus-purchase.js');
  assert.doesNotMatch(src, /sk_[A-Za-z0-9]|REVENUECAT_SECRET|Bearer/);
  assert.match(src, /appUserID: id/, 'RevenueCat conosce la persona con l’ID di Supabase');
});

test('prima di eliminare l’account: l’avviso sull’abbonamento viene prima della conferma', () => {
  const settings = read('settings.js');
  const start = settings.indexOf('async function accountDeletionModal(){');
  assert.ok(start > 0);
  assert.match(settings.slice(start, start + 300), /window\.UsPlus\.beforeDeleteAccount\(\)/);
});

// ---- Blocco D3 (piano Antigravity, 18/12/2026): choosing «Mensile» changes the button and
// the legal line, in the sheet and in the full screen. plus.js in a small fake page
// (tests/helpers/mini-dom.js), no browser.
const vm = require('node:vm');
const { createDocument, fire, flush } = require('./helpers/mini-dom');

function plusPage() {
  const document = createDocument();
  const store = {};
  const sandbox = {
    console: { warn() {}, info() {}, log() {} },
    document,
    sb: { rpc: async (name) => (name === 'get_plus_v2' ? { data: { active: false, sale: { android: true, ios: true }, quotas_on: true, quotas: {} }, error: null } : { data: null, error: null }) },
    usProfile: { id: 'me', couple_id: 'c1' },
    UsPlatform: { platformName: 'android' },
    UsPlusPurchase: { ready: () => true, prices: () => ({ annual: '24,99 €', monthly: '4,99 €' }) },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
    setTimeout: () => 0, clearTimeout() {},
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    addEventListener() {}, dispatchEvent() { return true; }
  };
  sandbox.window = sandbox;
  vm.runInContext(read('plus.js'), vm.createContext(sandbox), { filename: 'plus.js' });
  const sheet = () => document.getElementById('usPlusSheet');
  const buyText = () => sheet().querySelector('[data-us-plus-act="buy"]').textContent;
  const fineText = () => sheet().querySelector('.us-plus-fine').textContent;
  const choose = (plan) => fire(sheet().querySelector(`[data-us-plus-plan="${plan}"] b`), 'click');
  return { api: sandbox.UsPlus, sheet, buyText, fineText, choose };
}

function assertPlanTexts(page, where) {
  assert.equal(page.buyText(), 'Prova 7 giorni gratis', `${where}: all’inizio l’annuale`);
  assert.equal(page.fineText(), 'Poi 24,99 € l’anno. Disdici quando vuoi da Google Play.');

  page.choose('monthly');
  const monthly = page.sheet().querySelector('[data-us-plus-plan="monthly"]');
  assert.equal(monthly.getAttribute('aria-checked'), 'true', `${where}: il mensile è scelto`);
  assert.equal(page.buyText(), 'Attiva a 4,99 €/mese', `${where}: il bottone dice il prezzo del mese`);
  assert.equal(page.fineText(), '4,99 € al mese. Disdici quando vuoi da Google Play.', `${where}: la riga legale del mese`);
  for (const text of [page.buyText(), page.fineText()]) {
    assert.doesNotMatch(text, /7 giorni gratis/, `${where}: niente prova gratis sul mensile`);
    assert.doesNotMatch(text, /24,99/, `${where}: niente prezzo annuale sul mensile`);
  }

  page.choose('annual');
  assert.equal(page.buyText(), 'Prova 7 giorni gratis', `${where}: tornando all’annuale torna la prova`);
  assert.equal(page.fineText(), 'Poi 24,99 € l’anno. Disdici quando vuoi da Google Play.');
}

test('D3 piano mensile nel foglio: «Attiva a 4,99 €/mese» e «4,99 € al mese…», senza prova né prezzo annuale', async () => {
  const page = plusPage();
  await page.api.refresh();
  assert.equal(page.api.mode(), 'sale');
  assert.equal(page.api.openSheet('gioca'), true);
  assertPlanTexts(page, 'foglio');
});

test('D3 piano mensile nella schermata intera: stessi testi del foglio', async () => {
  const page = plusPage();
  await page.api.refresh();
  await page.api.openScreen();
  await flush();
  assert.equal(page.sheet().dataset.reason, 'screen');
  assertPlanTexts(page, 'schermata');
});
