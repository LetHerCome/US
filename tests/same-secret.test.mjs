// Giro dei problemi (02/12/2026, punto 24): the cron key of the two workers of
// 27/11 is checked in constant time (SHA-256 of both, then every byte).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sameSecret } from '../supabase/functions/_shared/same-secret.mjs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('sameSecret: equal only when both are the same non-empty string', async () => {
  const key = 'a'.repeat(64);
  assert.equal(await sameSecret(key, key), true);
  assert.equal(await sameSecret(key, `${'a'.repeat(63)}b`), false);
  assert.equal(await sameSecret(key.slice(1), key), false);
  for (const [a, b] of [['', ''], ['', key], [key, ''], [null, key], [key, undefined], [42, 42]]) assert.equal(await sameSecret(a, b), false, `${a}/${b}`);
});

test('the ricorda and invite reminder workers no longer compare the key with !==', () => {
  for (const file of ['supabase/functions/us-ricorda-push-worker/index.ts', 'supabase/functions/invite-reminder-job/index.ts']) {
    const src = read(file);
    assert.match(src, /import \{ sameSecret \} from "\.\.\/_shared\/same-secret\.mjs";/, file);
    assert.match(src, /!\(await sameSecret\(supplied, expected\)\)/, file);
    assert.doesNotMatch(src, /supplied !== expected/, file);
  }
});
