// Le categorie di US Plus (founder, 06/12/2026: «io ho bisogno di sceglierle,
// ci devono stare le categorie separate») on the real migration chain in
// PGlite: start_game_round('tema_<theme>') only with US Plus, five prompts of
// that theme only, an open round resumed, and the old games unchanged.
// Migration 20261206120000_gioca_categorie_plus.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const h = require('./helpers/mc2-db');

const ROOT = path.resolve(__dirname, '..');
const FILE = '20261206120000_gioca_categorie_plus.sql';
const sql = () => fs.readFileSync(path.join(ROOT, 'supabase/migrations', FILE), 'utf8');
const all = async (db, q, p = []) => (await db.query(q, p)).rows;
const setClock = (db, iso) => db.exec(`create or replace function private.game_v2_clock() returns timestamptz
  language sql stable set search_path = '' as $$ select '${iso}'::timestamptz $$;`);
const start = (db, user, family) => h.as(db, user, 'select public.start_game_round($1::text,$2::uuid) r', [family, randomUUID()]);
const items = async (db, sid) => all(db, 'select source_ref, topic, family from public.game_session_items where session_id = $1 order by position', [sid]);
const P = 'cccccccc-0000-4000-8000-000000000701';
const SEED = `
insert into public.couples(id,name,started_on) values ('${P}','Plus','2026-03-01');
insert into public.profiles(id,display_name,couple_id,role) values ('${h.U1}','Alex','${P}','francesco'),('${h.U2}','Sam','${P}','beatrice');
insert into public.plus_entitlements(user_id,source,product,status) values ('${h.U1}','beta','us_plus','active');`;

let shared;
async function world() {
  if (shared) return shared;
  const db = await h.database({ until: FILE });
  await db.exec(SEED);
  await db.exec(sql()); // a re-apply changes nothing and does not abort
  shared = { db };
  return shared;
}
test.after(async () => { if (shared) await shared.db.close(); });

test('categorie: without Plus no round; a name that is not a theme is refused', async () => {
  const { db } = await world();
  await setClock(db, '2026-12-10T10:00:00Z');
  await assert.rejects(start(db, h.F, 'tema_piccante'), /plus required/);
  await assert.rejects(start(db, h.U1, 'tema_Piccante'), /invalid family/);
  await assert.rejects(start(db, h.U1, "tema_x'; --"), /invalid family/);
});

for (const theme of ['piccante', 'desideri', 'casa', 'viaggi']) {
  test(`categorie: with Plus «${theme}» is five prompts of that theme only, families mixed`, async () => {
    const { db } = await world();
    await setClock(db, '2026-12-11T10:00:00Z');
    await db.query("delete from public.game_session_items where session_id in (select id from public.game_sessions where couple_id = $1)", [P]);
    await db.query('delete from public.game_session_sides where session_id in (select id from public.game_sessions where couple_id = $1)', [P]);
    await db.query('delete from public.game_sessions where couple_id = $1', [P]);
    const state = await start(db, h.U1, `tema_${theme}`);
    assert.equal(state.game_family, `tema_${theme}`);
    assert.equal(state.resumed, false);
    const rows = await items(db, state.id);
    assert.equal(rows.length, 5);
    for (const r of rows) assert.ok(r.topic.startsWith(`${theme}_`), `${r.source_ref} ${r.topic}`);
    if (theme === 'piccante') assert.ok(new Set(rows.map((r) => r.family)).size >= 3, 'families mixed like Per voi');
    // The other phone opens the same round, it spends nothing more.
    const again = await start(db, h.U2, `tema_${theme}`);
    assert.equal(again.id, state.id);
    assert.equal(again.resumed, true);
  });
}

test('categorie: the old games still start', async () => {
  const { db } = await world();
  await setClock(db, '2026-12-12T10:00:00Z');
  const state = await start(db, h.U1, 'ridete');
  assert.equal(state.game_family, 'ridete');
  assert.equal((await items(db, state.id)).length, 5);
});
