// Constant-time check of a presented key (x-us-cron-key) against the expected
// one from the Vault. Both are hashed with SHA-256 first, so neither the length
// nor the first different character changes how long the check takes.
// PURE: WebCrypto only (Deno Edge and Node tests).

/**
 * @param {unknown} presented
 * @param {unknown} expected
 * @returns {Promise<boolean>}
 */
export async function sameSecret(presented, expected) {
  const a = typeof presented === 'string' ? presented : '';
  const b = typeof expected === 'string' ? expected : '';
  if (!a || !b) return false;
  const encoder = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map((value) => globalThis.crypto.subtle.digest('SHA-256', encoder.encode(value))));
  const left = new Uint8Array(x), right = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}
