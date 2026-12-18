/* US Plus, gli acquisti nell'app (founder, 02/12/2026; piano
   docs/product/2026-12-02-us-plus.md §5.3 e §8, ramo 5).
   - Il plugin nativo di RevenueCat (@revenuecat/purchases-capacitor, nome
     «Purchases») c'è solo nelle build Android e iPhone che lo portano; sul web
     e senza chiave tutto resta spento: plus.js mostra «in arrivo».
   - RevenueCat conosce la persona con l'ID di Supabase (mai un id anonimo):
     configure / logIn prima di leggere i prodotti o comprare, logOut all'uscita.
   - I prezzi mostrati sono quelli dello store (policy di Play e Apple).
   - Il server resta l'autorità: dopo un acquisto plus-webhook scrive
     plus_entitlements e get_plus_v2 lo legge. Qui non si decide niente.
   Chiavi: le chiavi PUBBLICHE dell'SDK (non segrete, come la chiave
   pubblicabile di Supabase), una per app e progetto; vuote finché Francesco
   non crea il progetto RevenueCat (passo F8). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.UsPlusPurchase = api;
})(typeof window !== 'undefined' ? window : null, function (w) {
  'use strict';

  // Ambiente → piattaforma → chiave pubblica dell'SDK RevenueCat. Produzione è
  // il progetto Supabase di produzione; ogni altro progetto (US-STAGING) usa le
  // chiavi di staging, così il bundle Play non porta l'id di staging.
  const PRODUCTION_REF = 'iiakdfsxpywdkxravqjh';
  const KEYS = Object.freeze({
    production: Object.freeze({ android: '', ios: '' }),
    staging: Object.freeze({ android: '', ios: '' }),
  });
  const PUBLIC_KEY = /^(goog|appl)_[A-Za-z0-9]{10,80}$/;

  // ---- Funzioni pure -----------------------------------------------------------

  const projectRef = (url) => (String(url || '').match(/^https:\/\/([a-z0-9]{20})\.supabase\.co/) || [])[1] || '';
  function keyFor(url, platform, keys = KEYS) {
    const ref = projectRef(url);
    const k = (ref ? keys[ref === PRODUCTION_REF ? 'production' : 'staging'] : null)?.[platform] || '';
    return PUBLIC_KEY.test(k) ? k : '';
  }
  // The two packages of the current offering, with the store's price text.
  function packagesOf(offerings) {
    const cur = offerings?.current;
    if (!cur) return null;
    const annual = cur.annual || (cur.availablePackages || []).find((p) => p.packageType === 'ANNUAL');
    const monthly = cur.monthly || (cur.availablePackages || []).find((p) => p.packageType === 'MONTHLY');
    if (!annual || !monthly) return null;
    return { annual, monthly, prices: { annual: String(annual.product?.priceString || ''), monthly: String(monthly.product?.priceString || '') } };
  }
  const cancelled = (e) => Boolean(e?.userCancelled || /cancel/i.test(String(e?.code || '')) || e?.code === '1');

  const pure = { KEYS, keyFor, projectRef, packagesOf, cancelled };
  if (!w || !w.document) return Object.freeze(pure);

  // ---- Nella pagina ---------------------------------------------------------------

  const plugin = () => w.Capacitor?.Plugins?.Purchases || null;
  const platform = () => String(w.UsPlatform?.platformName || 'web');
  // eslint-disable-next-line no-undef
  const client = () => (typeof sb !== 'undefined' ? sb : (w.sb || null));
  const supabaseUrl = () => { const c = client(); return String(c?.supabaseUrl || c?.rest?.url || ''); };
  const uid = () => w.usProfile?.id || '';
  const apiKey = () => (platform() === 'web' ? '' : keyFor(supabaseUrl(), platform()));

  let configured = false;
  let configuredFor = '';
  let packages = null;
  let loading = null;

  async function ensureUser() {
    const P = plugin(), key = apiKey(), id = uid();
    if (!P || !key || !id) return false;
    if (!configured) { await P.configure({ apiKey: key, appUserID: id }); configured = true; configuredFor = id; }
    else if (configuredFor !== id) { await P.logIn({ appUserID: id }); configuredFor = id; packages = null; }
    return true;
  }
  async function load() {
    if (loading) return loading;
    loading = (async () => {
      try {
        if (!(await ensureUser())) return false;
        packages = packagesOf(await plugin().getOfferings());
        return Boolean(packages);
      } catch (error) { console.warn('[US Plus] offerings', error?.code || ''); packages = null; return false; }
      finally { loading = null; }
    })();
    return loading;
  }
  const ready = () => Boolean(plugin() && apiKey() && packages && configuredFor === uid());
  const prices = () => packages?.prices || null;

  // true when the store finished the purchase; false when the person closed it.
  async function buy(plan) {
    if (!ready() && !(await load())) throw new Error('purchases_unavailable');
    const pkg = plan === 'monthly' ? packages.monthly : packages.annual;
    try { await plugin().purchasePackage({ aPackage: pkg }); return true; }
    catch (error) { if (cancelled(error)) return false; throw error; }
  }
  async function restore() {
    if (!(await ensureUser())) throw new Error('purchases_unavailable');
    await plugin().restorePurchases();
    return true;
  }
  async function manage() {
    const P = plugin();
    if (P && typeof P.showManageSubscriptions === 'function') { try { await ensureUser(); await P.showManageSubscriptions(); return; } catch (_) { /* the store page below */ } }
    const url = platform() === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions?package=com.usapp.us';
    try { w.open(url, '_blank', 'noopener'); } catch (_) {}
  }

  // Signed out (no profile): the next person gets their own RevenueCat customer.
  w.addEventListener?.('us-identity-change', () => {
    if (!uid() && configured && configuredFor) { configuredFor = ''; packages = null; plugin()?.logOut?.().catch?.(() => {}); }
    else if (uid() && plugin() && apiKey()) load().then(() => w.UsPlus?.paintSettingsRow?.());
  });
  w.addEventListener?.('us-auth-resolved', () => { if (uid() && plugin() && apiKey()) load().then(() => w.UsPlus?.paintSettingsRow?.()); });

  return Object.freeze({ ...pure, ready, prices, load, buy, restore, manage });
});
