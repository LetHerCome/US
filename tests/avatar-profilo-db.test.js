// Gli avatar al posto dei personaggi (founder, 11/12/2026): each person builds
// their own avatar with set_my_avatar, only on their own profile; the column's
// check refuses unknown pieces and keys; null cannot be set back; the partner's
// phone is told (couple sync, as for the colour and the outfit). Full repo
// schema in disposable PGlite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_avatar_profilo\.sql$/.test(f));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const setAvatar = (user, avatar) => h.as(db, user, 'select public.set_my_avatar($1::jsonb) r', [avatar == null ? null : JSON.stringify(avatar)]);
const avatarOf = async (user) => (await q('select character_avatar a from public.profiles where id = $1', [user]))[0].a;
const LEI = { face: 'lei_dolce', hair: 'mossi', hairColor: 'castano', skin: 'latte', earrings: 'perla' };
const LUI = { face: 'lui_tranquillo', hair: 'corti_lui', hairColor: 'nero', skin: 'ambra' };

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('migration exists, is listed in the cutoff and says staging only', () => {
  assert.ok(FILE, 'missing supabase/migrations/*_avatar_profilo.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(ROOT, 'supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  assert.match(fs.readFileSync(path.join(DIR, FILE), 'utf8'), /STAGING ONLY/);
});

test('each one sets their own avatar, earrings optional; mixing Lui and Lei pieces is fine', async () => {
  await setAvatar(h.F, LUI);
  await setAvatar(h.B, { ...LEI, face: 'lui_deciso', hair: 'corti' });
  assert.deepEqual(await avatarOf(h.F), LUI);
  assert.deepEqual(await avatarOf(h.B), { ...LEI, face: 'lui_deciso', hair: 'corti' });
  await setAvatar(h.F, { ...LUI, earrings: null });
  assert.deepEqual(await avatarOf(h.F), { ...LUI, earrings: null });
});

test('unknown pieces, extra keys, missing pieces and null are refused', async () => {
  for (const bad of [{ ...LEI, face: 'boh' }, { ...LEI, hair: 'cresta' }, { ...LEI, hairColor: 'verde' }, { ...LEI, skin: 'blu' },
    { ...LEI, earrings: 'anello' }, { ...LEI, extra: 1 }, { face: 'lei_dolce' }, [LEI], null]) {
    await assert.rejects(setAvatar(h.B, bad), undefined, JSON.stringify(bad));
  }
  assert.equal(await avatarOf(h.B), null);
});

test('the column refuses an invalid avatar even from the service role', async () => {
  await assert.rejects(h.as(db, null, `update public.profiles set character_avatar = '{"face":"x"}'::jsonb where id = $1`, [h.F], 'service_role'));
  await h.as(db, null, 'update public.profiles set character_avatar = $2::jsonb where id = $1', [h.F, JSON.stringify(LUI)], 'service_role');
  assert.deepEqual(await avatarOf(h.F), LUI);
});

test('signed out cannot set an avatar; anon cannot even call it', async () => {
  await assert.rejects(h.as(db, null, 'select public.set_my_avatar($1::jsonb)', [JSON.stringify(LEI)], 'anon'));
});

test('a new avatar tells the partner’s phone (the looks sync trigger covers the column)', async () => {
  const trigger = await q(`select pg_get_triggerdef(oid) d from pg_trigger where tgname = 'profiles_looks_couple_sync'`);
  assert.equal(trigger.length, 1);
  assert.match(trigger[0].d, /character_avatar/);
});
