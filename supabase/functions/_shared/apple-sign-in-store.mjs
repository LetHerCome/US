// Accedi con Apple, the wiring (17/12/2026) around apple-sign-in.mjs:
//   - handleAppleCode: the app, right after «Continua con Apple», sends the
//     one-time authorization code; it becomes Apple's refresh token, kept in
//     public.apple_sign_in_tokens (service role only, never sent back);
//   - revokeStoredAppleToken: account deletion revokes that token at Apple
//     before the Auth user is deleted (App Store 5.1.1(v), TN3194).
// Best effort on both sides: a missing key, Apple down or no token never
// blocks a sign-in or a deletion. Logs carry step names and outcomes only.
import { bearerToken, isOriginAllowed } from './s32-account-deletion-core.mjs';
import { exchangeAuthorizationCode, revokeRefreshToken } from './apple-sign-in.mjs';

export const APPLE_TOKENS_TABLE = 'apple_sign_in_tokens';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noop = (_entry) => {};
const usesApple = (user) => (Array.isArray(user?.identities) ? user.identities : []).some((i) => i?.provider === 'apple')
  || user?.app_metadata?.provider === 'apple'
  || (Array.isArray(user?.app_metadata?.providers) && user.app_metadata.providers.includes('apple'));

export async function handleAppleCode({ method, origin, authorization, readBody, env, createClient, config, exchange = exchangeAuthorizationCode, log = noop }) {
  if (!isOriginAllowed(origin, env?.US_ALLOWED_ORIGINS)) return { status: 403, body: { error: 'origin_denied' } };
  if (method === 'OPTIONS') return { status: 204, body: null };
  if (method !== 'POST') return { status: 405, body: { error: 'method_not_allowed' } };
  const jwt = bearerToken(authorization);
  if (!jwt) return { status: 401, body: { error: 'auth_required' } };

  let code;
  try {
    const body = await readBody();
    code = body?.code;
  } catch (_) { code = null; }
  if (typeof code !== 'string' || !code) return { status: 400, body: { error: 'code_required' } };

  if (!config) {
    log({ step: 'config', outcome: 'not_configured' });
    return { status: 200, body: { stored: false, outcome: 'not_configured' } };
  }
  const client = createClient();
  if (!client) return { status: 500, body: { error: 'server_config' } };

  let user;
  try {
    const { data, error } = await client.auth.getUser(jwt);
    user = data?.user;
    if (error || !UUID.test(String(user?.id || ''))) {
      log({ step: 'get_user', outcome: 'error' });
      return { status: 401, body: { error: 'invalid_session' } };
    }
  } catch (_) {
    log({ step: 'get_user', outcome: 'error' });
    return { status: 401, body: { error: 'invalid_session' } };
  }
  if (!usesApple(user)) {
    log({ step: 'get_user', outcome: 'not_apple' });
    return { status: 200, body: { stored: false, outcome: 'not_apple' } };
  }

  const exchanged = await exchange(config, code);
  if (!exchanged?.ok) {
    const outcome = ['invalid-code', 'transient', 'config'].includes(exchanged?.outcome) ? exchanged.outcome : 'failed';
    log({ step: 'exchange', outcome });
    return { status: 200, body: { stored: false, outcome } };
  }
  try {
    const { error } = await client.from(APPLE_TOKENS_TABLE).upsert(
      { user_id: user.id, refresh_token: exchanged.refreshToken, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' }
    );
    if (error) throw error;
  } catch (_) {
    log({ step: 'store', outcome: 'error' });
    return { status: 500, body: { error: 'store_failed' } };
  }
  log({ step: 'store', outcome: 'ok' });
  return { status: 200, body: { stored: true } };
}

/** 'revoked' | 'none' | 'not_configured' | 'transient' | 'config' | 'error'. Never throws. */
export async function revokeStoredAppleToken({ client, uid, config, revoke = revokeRefreshToken, log = noop }) {
  let token = '';
  try {
    const { data, error } = await client.from(APPLE_TOKENS_TABLE).select('refresh_token').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    token = typeof data?.refresh_token === 'string' ? data.refresh_token : '';
  } catch (_) {
    log({ step: 'apple_revoke', outcome: 'error' });
    return 'error';
  }
  if (!token) { log({ step: 'apple_revoke', outcome: 'none' }); return 'none'; }
  if (!config) { log({ step: 'apple_revoke', outcome: 'not_configured' }); return 'not_configured'; }
  const result = await revoke(config, token).catch(() => ({ ok: false, outcome: 'transient' }));
  if (!result?.ok) {
    const outcome = result?.outcome === 'config' ? 'config' : 'transient';
    log({ step: 'apple_revoke', outcome });
    return outcome;
  }
  try { await client.from(APPLE_TOKENS_TABLE).delete().eq('user_id', uid); } catch (_) { /* the cascade removes it with the user */ }
  log({ step: 'apple_revoke', outcome: 'ok' });
  return 'revoked';
}
