// US Plus, il webhook di RevenueCat (founder, 02/12/2026; piano
// docs/product/2026-12-02-us-plus.md §5.3 e §8, ramo 5).
// - Only RevenueCat: the Authorization header must match the secret.
// - Each event once (plus_webhook_claim / plus_webhook_done); an event that
//   fails is answered 500 and RevenueCat sends it again.
// - The event says who changed, never what is true now: the customer is read
//   again from RevenueCat (GET /v1/subscribers) and that state is written,
//   so events out of order, repeated or late cannot leave a wrong state.
// - TRANSFER: both sides are read again (the one who loses and the one who
//   gets the purchases).
// - Sandbox purchases count only where PLUS_SANDBOX_ALLOW says: "all" on
//   staging, the founders' user ids in production.
// Pure functions, no Deno: tests run them under Node.

export const ENTITLEMENT = 'plus';
const STORES = Object.freeze({ play_store: 'play', app_store: 'app_store', PLAY_STORE: 'play', APP_STORE: 'app_store' });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Same length and every character compared: no early exit on the first difference.
export function authorized(header, secret) {
  const a = String(header || '').trim();
  const b = String(secret || '').trim();
  if (!b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const storeSource = (store) => STORES[String(store || '')] || null;

// The US people an event is about: Supabase user ids only (never the
// anonymous ids RevenueCat makes before logIn).
export function usersOf(event = {}) {
  const ids = [event.app_user_id, event.original_app_user_id, ...(event.transferred_from || []), ...(event.transferred_to || [])];
  return [...new Set(ids.filter((id) => typeof id === 'string' && UUID.test(id)).map((id) => id.toLowerCase()))];
}

export function sandboxAllowed(allow, user) {
  const list = String(allow || '').trim();
  if (list === 'all') return true;
  return list.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(String(user).toLowerCase());
}

const ms = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? t : null; };

// The state of one subscription as RevenueCat reports it now.
export function subscriptionState(product, sub, now = Date.now()) {
  const expires = ms(sub.expires_date);
  const grace = ms(sub.grace_period_expires_date);
  let status;
  let until = sub.expires_date || null;
  if (sub.refunded_at) status = 'refunded';
  else if (grace && grace > now) { status = 'grace'; until = sub.grace_period_expires_date; }
  else if (expires === null || expires > now) status = sub.billing_issues_detected_at ? 'grace' : 'active';
  else status = sub.unsubscribe_detected_at ? 'canceled' : 'expired';
  return {
    source: storeSource(sub.store), product, status, expires: until,
    willRenew: !sub.unsubscribe_detected_at && !sub.refunded_at && status !== 'expired' && status !== 'canceled',
    sandbox: Boolean(sub.is_sandbox),
  };
}

const RANK = { active: 4, grace: 3, canceled: 2, expired: 1, refunded: 0 };
// One state per store: the best subscription of that store (an active one
// over an expired one, then the one that lasts longer). Sandbox ones only
// when allowed.
export function storeStates(subscriber, { now = Date.now(), allowSandbox = false } = {}) {
  const out = {};
  for (const [product, sub] of Object.entries(subscriber?.subscriptions || {})) {
    if (!sub || typeof sub !== 'object') continue;
    const s = subscriptionState(product, sub, now);
    if (!s.source || (s.sandbox && !allowSandbox)) continue;
    const prev = out[s.source];
    const better = !prev || RANK[s.status] > RANK[prev.status]
      || (RANK[s.status] === RANK[prev.status] && (ms(s.expires) ?? Infinity) > (ms(prev.expires) ?? Infinity));
    if (better) out[s.source] = s;
  }
  return out;
}

export async function fetchSubscriber(user, { apiKey, fetchImpl = fetch }) {
  const res = await fetchImpl(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(user)}`, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`revenuecat ${res.status}`);
  const body = await res.json();
  return body?.subscriber || {};
}

const rpc = async (admin, name, args) => {
  const { data, error } = await admin.rpc(name, args);
  if (error) throw Object.assign(new Error(error.message || name), { code: error.code });
  return data;
};

// Reads one person again and writes Play and the App Store as they are now.
// A store with nothing (any more) and a row in US becomes expired.
export async function syncUser(user, { admin, apiKey, fetchImpl, now = Date.now(), sandboxAllow = '' }) {
  const subscriber = await fetchSubscriber(user, { apiKey, fetchImpl });
  const states = storeStates(subscriber, { now, allowSandbox: sandboxAllowed(sandboxAllow, user) });
  const { data: rows, error } = await admin.from('plus_entitlements').select('source').eq('user_id', user).in('source', ['play', 'app_store']);
  if (error) throw new Error(error.message || 'plus_entitlements');
  const had = new Set((rows || []).map((r) => r.source));
  const written = [];
  for (const source of ['play', 'app_store']) {
    const s = states[source] || (had.has(source) ? { source, product: '', status: 'expired', expires: new Date(now).toISOString(), willRenew: false, sandbox: false } : null);
    if (!s) continue;
    try {
      await rpc(admin, 'plus_apply_store_state', {
        p_user: user, p_source: source, p_product: s.product, p_status: s.status,
        p_expires: s.expires, p_will_renew: s.willRenew, p_sandbox: s.sandbox,
      });
      written.push(`${source}:${s.status}`);
    } catch (e) {
      // An id RevenueCat knows but US does not (deleted account): nothing to write.
      if (/unknown user/.test(e.message)) return written;
      throw e;
    }
  }
  return written;
}

// The whole request: { status, body } for index.ts.
export async function handleWebhook({ authorization, payload, env, admin, fetchImpl, now = Date.now() }) {
  if (!env?.secret || !env?.apiKey) return { status: 500, body: { error: 'server_configuration_missing' } };
  if (!authorized(authorization, env.secret)) return { status: 401, body: { error: 'unauthorized' } };
  const event = payload?.event;
  if (!event || typeof event.id !== 'string' || typeof event.type !== 'string') return { status: 400, body: { error: 'invalid_event' } };
  if (event.type === 'TEST') return { status: 200, body: { ok: true, test: true } };
  const users = usersOf(event);
  if (!users.length) return { status: 200, body: { ok: true, ignored: 'no_us_user' } };
  if (event.environment === 'SANDBOX' && !users.some((u) => sandboxAllowed(env.sandboxAllow, u))) {
    return { status: 200, body: { ok: true, ignored: 'sandbox' } };
  }
  const fresh = await rpc(admin, 'plus_webhook_claim', {
    p_id: event.id.slice(0, 200), p_type: event.type.slice(0, 60), p_user: String(event.app_user_id || '').slice(0, 200) || null,
    p_env: event.environment || null,
  });
  if (!fresh) return { status: 200, body: { ok: true, duplicate: true } };
  const written = [];
  for (const user of users) written.push(...await syncUser(user, { admin, apiKey: env.apiKey, fetchImpl, now, sandboxAllow: env.sandboxAllow }));
  await rpc(admin, 'plus_webhook_done', { p_id: event.id.slice(0, 200) });
  return { status: 200, body: { ok: true, written } };
}
