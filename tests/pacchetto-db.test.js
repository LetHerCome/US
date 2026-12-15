// Il pacchetto del mese and «Buon anno nuovo» (founder, 02/12/2026; tavola
// approvata) on the real migration chain in PGlite: the packs and their month
// in the spotlight (Europe/Rome), la scheda «pacchetto» in Gioca only in its
// month and only with US Plus, an open round resumed whatever the date, the
// pack in get_plus_preview_v1, and the annonuovo rows kept away from couples
// without Plus. Migrations 20261202165602_pacchetto_del_mese and
// 20261202165606_contenuti_buon_anno_nuovo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const h = require('./helpers/mc2-db');

const ROOT = path.resolve(__dirname, '..');
const FILES = ['20261202165602_pacchetto_del_mese.sql', '20261202165606_contenuti_buon_anno_nuovo.sql'];
const sql = (f) => fs.readFileSync(path.join(ROOT, 'supabase/migrations', f), 'utf8');
const one = async (db, q, p = []) => (await db.query(q, p)).rows[0];
const all = async (db, q, p = []) => (await db.query(q, p)).rows;
const setClock = (db, iso) => db.exec(`create or replace function private.game_v2_clock() returns timestamptz
  language sql stable set search_path = '' as $$ select '${iso}'::timestamptz $$;`);
const start = (db, user, family) => h.as(db, user, 'select public.start_game_round($1::text,$2::uuid) r', [family, randomUUID()]);
const items = async (db, sid) => all(db, 'select source_ref, topic, family from public.game_session_items where session_id = $1 order by position', [sid]);
const P = 'cccccccc-0000-4000-8000-000000000601'; // the couple with Plus: U1 + U2
const SEED = `
insert into public.couples(id,name,started_on) values ('${P}','Plus','2026-03-01');
insert into public.profiles(id,display_name,couple_id,role) values ('${h.U1}','Alex','${P}','francesco'),('${h.U2}','Sam','${P}','beatrice');
insert into public.plus_entitlements(user_id,source,product,status) values ('${h.U1}','beta','us_plus','active');`;

let shared;
async function world() {
  if (shared) return shared;
  const db = await h.database({ until: '20261202153806_guardaroba_natale.sql' });
  await db.exec(SEED);
  const fingerprint = async () => (await one(db, `select md5(string_agg(x, '|' order by x)) h from (
    select c::text x from public.game_v2_catalog c union all select s::text from private.game_swipe_v1_catalog s
    union all select p::text from private.content_packs p) z`)).h;
  for (const f of FILES) await db.exec(sql(f));
  const before = await fingerprint();
  for (const f of FILES) await db.exec(sql(f));
  shared = { db, before, again: await fingerprint() };
  return shared;
}
test.after(async () => { if (shared) await shared.db.close(); });

test('pacchetto: the two migrations re-apply without changing anything', async () => {
  const { db, before, again } = await world();
  assert.equal(again, before);
  assert.equal((await one(db, "select count(*)::int n from public.game_v2_catalog where topic like 'annonuovo\\_%' and plus and active")).n, 40);
  assert.equal((await one(db, "select count(*)::int n from private.game_swipe_v1_catalog where topic like 'annonuovo\\_%' and plus and active")).n, 8);
});

test('pacchetto: «Buon anno nuovo» is in the spotlight from 7 January to 6 February, Rome time', async () => {
  const { db } = await world();
  const at = async (iso) => (await one(db, 'select private.featured_pack($1::timestamptz) k', [iso])).k;
  assert.equal(await at('2027-01-06T22:59:00Z'), null, '6 Jan 23:59 in Rome');
  assert.equal(await at('2027-01-06T23:00:00Z'), 'annonuovo', '7 Jan 00:00 in Rome');
  assert.equal(await at('2027-02-06T22:59:00Z'), 'annonuovo', '6 Feb 23:59 in Rome');
  assert.equal(await at('2027-02-06T23:00:00Z'), null, '7 Feb in Rome');
  await assert.rejects(h.as(db, h.F, 'select count(*) r from private.content_packs'), /permission denied/);
  await assert.rejects(h.as(db, h.F, 'select private.featured_pack(now()) r'), /permission denied/);
});

test('pacchetto: no round outside the month, none without Plus; with Plus five prompts of the pack, families mixed', async () => {
  const { db } = await world();
  await setClock(db, '2026-12-20T10:00:00Z');
  await assert.rejects(start(db, h.U1, 'pacchetto'), /no pack/);
  await setClock(db, '2027-01-10T10:00:00Z');
  await assert.rejects(start(db, h.F, 'pacchetto'), /plus required/);
  const state = await start(db, h.U1, 'pacchetto');
  assert.equal(state.game_family, 'pacchetto');
  assert.equal(state.resumed, false);
  const rows = await items(db, state.id);
  assert.equal(rows.length, 5);
  for (const r of rows) assert.match(r.topic, /^annonuovo_/, r.source_ref);
  assert.ok(new Set(rows.map((r) => r.family)).size >= 3, 'families mixed like Per voi');
  // It spends a round of the day like any game.
  const usage = (await one(db, `select private.game_v2_week_usage('${P}', '2027-01-10T10:00:00Z') u`)).u;
  assert.ok(Number(usage.free_used ?? usage.used) >= 1, JSON.stringify(usage));
  // In March the card is gone, but the open round comes back.
  await setClock(db, '2027-03-01T10:00:00Z');
  const again = await start(db, h.U2, 'pacchetto');
  assert.equal(again.id, state.id);
  assert.equal(again.resumed, true);
});

test('pacchetto: without Plus the annonuovo rows never reach a Gioca round', async () => {
  const { db } = await world();
  await setClock(db, '2027-01-12T10:00:00Z');
  for (const family of ['per_voi', 'ridete', 'scopritevi']) {
    const state = await start(db, h.F, family);
    for (const r of await items(db, state.id)) assert.doesNotMatch(r.topic || '', /^annonuovo_/, `${family} ${r.source_ref}`);
  }
});

test('pacchetto: get_plus_preview_v1 says which pack is in the spotlight, in the reader’s language', async () => {
  const { db } = await world();
  const preview = (user) => h.as(db, user, 'select public.get_plus_preview_v1() r');
  // Today (the real clock) is outside the month unless it is January: move the month around today.
  await db.query("update private.content_packs set featured_from = current_date + 20, featured_until = current_date + 50 where key = 'annonuovo'");
  assert.equal((await preview(h.F)).pack, null);
  await db.query("update private.content_packs set featured_from = current_date - 1, featured_until = current_date + 30 where key = 'annonuovo'");
  const off = await preview(h.F);
  assert.equal(off.has_plus, false);
  assert.equal(off.pack.key, 'annonuovo');
  assert.equal(off.pack.title, 'Buon anno nuovo');
  assert.equal(off.pack.count, 48);
  assert.equal(off.items.filter((i) => i.theme === 'annonuovo').length, 48, 'the vetrina shows them by theme');
  await db.query(`update public.profiles set locale = 'en' where id = '${h.U2}'`);
  const on = await preview(h.U2);
  assert.equal(on.has_plus, true);
  assert.equal(on.pack.title, 'Happy New Year');
  await db.query("update private.content_packs set featured_from = '2027-01-07', featured_until = '2027-02-06' where key = 'annonuovo'");
});
