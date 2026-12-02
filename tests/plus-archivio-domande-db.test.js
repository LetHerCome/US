// US Plus, l'archivio delle domande (piano docs/product/2026-12-02-us-plus.md
// §8, ramo 3). Gratis la lista dei giorni passati con le domande e chi ha
// risposto; con Plus anche le vostre risposte e «Rispondete anche adesso» a
// quelle perse. Mai la risposta dell'altra persona prima della propria (come il
// reveal di Oggi). Rispondere a una domanda più vecchia di ieri chiede Plus, e
// non dà punti: Plus dà di più, non più livello.
// Schema completo del repo su PGlite usa e getta: nessun Supabase vero.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_plus_archivio_domande\.sql$/.test(f));
const C2 = '22222222-2222-4222-8222-222222222222';

let db;
const q = async (sql, params) => (await db.query(sql, params)).rows;
const today = async () => (await q(`select private.daily_question_day(now())::text d`))[0].d;
const shift = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
// Domande dei giorni da -n a 0 (oggi), una per giorno.
async function questions(n) {
  const t = await today();
  const ids = {};
  for (let i = n; i >= 0; i -= 1) {
    const d = shift(t, -i);
    ids[i] = (await q(`insert into public.daily_questions(question_date, question) values ($1, $2) returning id`, [d, `Domanda di ${d}?`]))[0].id;
  }
  return ids;
}
const seedAnswer = (qid, user, text) => q(
  'insert into public.daily_answers(question_id, user_id, couple_id, answer) values ($1, $2, $3, $4)', [qid, user, h.A, text]);
const answer = (user, qid, text = 'Adesso sì') => h.as(db, user,
  `insert into public.daily_answers(question_id, user_id, couple_id, answer, updated_at) values ($1, $2, $3, $4, now())
   on conflict (question_id, user_id) do update set answer = excluded.answer, updated_at = excluded.updated_at returning id`, [qid, user, h.A, text]);
const archive = (user, before = null, limit = null) => h.as(db, user, 'select public.get_question_archive_v1($1::date, $2::int) r', [before, limit]);
const grant = (user) => q(`insert into public.plus_entitlements(user_id, source, product, status) values ($1, 'manuale', 'us_plus_annual', 'active')`, [user]);
const dailyXp = async () => (await q(`select coalesce(sum(xp_awarded), 0)::int n from public.progression_events where couple_id = $1 and source_kind = 'daily'`, [h.A]))[0].n;
const plusRequired = (e) => e.code === 'P0001' && e.message === 'plus required' && /^feature=archivio/.test(e.detail || '');

test.beforeEach(async () => {
  db = await h.database();
  // La coppia è su US da 20 giorni.
  await q(`update public.couples set created_at = now() - interval '20 days' where id = $1`, [h.A]);
});
test.afterEach(async () => { await db?.close(); db = null; });

test('la migrazione esiste, è nel cutoff e non cancella niente', () => {
  assert.ok(FILE, 'manca supabase/migrations/*_plus_archivio_domande.sql');
  const cutoff = JSON.parse(fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8'));
  assert.ok(cutoff.executable_migrations.includes(FILE) && cutoff.forward_migrations.includes(FILE));
  const sql = fs.readFileSync(path.join(DIR, FILE), 'utf8').replace(/--[^\n]*/g, '');
  assert.doesNotMatch(sql, /\b(truncate|drop\s+table|delete\s+from|update\s+public\.)/i);
  assert.match(sql, /grant execute on function public\.get_question_archive_v1\(date, integer\) to authenticated;/);
});

test('gratis: i giorni passati con la domanda e chi ha risposto, senza le risposte', async () => {
  const ids = await questions(3);
  await seedAnswer(ids[1], h.F, 'La mia di ieri');
  await seedAnswer(ids[1], h.B, 'La sua di ieri');
  await seedAnswer(ids[2], h.B, 'Solo lei');
  const a = await archive(h.F);
  assert.equal(a.plus, false);
  const t = await today();
  assert.deepEqual(a.items.map((i) => i.date), [shift(t, -1), shift(t, -2), shift(t, -3)], 'da ieri indietro, oggi resta in Oggi');
  assert.deepEqual(a.items.map((i) => [i.mine, i.partner]), [[true, true], [false, true], [false, false]]);
  assert.equal(a.items[0].question, `Domanda di ${shift(t, -1)}?`);
  for (const item of a.items) {
    assert.equal(item.my_answer, undefined, 'niente risposte senza Plus');
    assert.equal(item.partner_answer, undefined);
    assert.equal(item.can_answer, false);
  }
});

test('con Plus: le risposte, ma quella dell\'altra persona solo dopo la propria', async () => {
  const ids = await questions(3);
  await grant(h.B);
  await seedAnswer(ids[1], h.F, 'La mia di ieri');
  await seedAnswer(ids[1], h.B, 'La sua di ieri');
  await seedAnswer(ids[2], h.B, 'Solo lei');
  const [one, two, three] = (await archive(h.F)).items;
  assert.deepEqual([one.my_answer, one.partner_answer, one.can_answer], ['La mia di ieri', 'La sua di ieri', false]);
  assert.deepEqual([two.my_answer, two.partner_answer, two.partner, two.can_answer], [null, null, true, true], 'lei ha risposto, ma non si legge prima di rispondere');
  assert.deepEqual([three.my_answer, three.partner_answer, three.can_answer], [null, null, true]);
});

test('rispondere a una domanda persa: oggi e ieri sempre, più indietro solo con Plus e senza punti', async () => {
  const ids = await questions(3);
  await seedAnswer(ids[2], h.B, 'Solo lei');
  assert.ok((await answer(h.F, ids[0]))[0].id, 'oggi');
  assert.ok((await answer(h.F, ids[1]))[0].id, 'ieri, come chi finiva dopo mezzanotte');
  await assert.rejects(answer(h.F, ids[2]), plusRequired, 'l\'altro ieri chiede Plus');
  await grant(h.F);
  const before = await dailyXp();
  assert.ok((await answer(h.F, ids[2], 'Recuperata'))[0].id);
  assert.equal(await dailyXp(), before, 'nessun punto per le domande recuperate');
  const two = (await archive(h.F)).items.find((i) => i.question_id === ids[2]);
  assert.deepEqual([two.my_answer, two.partner_answer], ['Recuperata', 'Solo lei'], 'ora si legge anche la sua');
});

test('senza Plus non si cambia una risposta vecchia; con Plus scaduto torna il lucchetto', async () => {
  const ids = await questions(5);
  await seedAnswer(ids[4], h.F, 'Vecchia');
  await assert.rejects(answer(h.F, ids[4], 'Cambiata'), plusRequired);
  await q(`insert into public.plus_entitlements(user_id, source, product, status, expires_at) values ($1, 'manuale', 'x', 'active', now() - interval '1 hour')`, [h.F]);
  await assert.rejects(answer(h.F, ids[4], 'Cambiata'), plusRequired);
  assert.equal((await archive(h.F)).plus, false);
});

test('l\'archivio comincia dal giorno in cui la coppia è su US e va a pagine', async () => {
  await questions(30);
  const t = await today();
  const first = await archive(h.F, null, 7);
  assert.equal(first.items.length, 7);
  assert.equal(first.next_before, shift(t, -7));
  const rest = await archive(h.F, first.next_before, 60);
  assert.equal(rest.items[0].date, shift(t, -8));
  assert.equal(rest.items.at(-1).date, shift(t, -20), 'non prima del giorno di arrivo su US');
  assert.equal(rest.next_before, null);
  assert.equal((await archive(h.F, null, 500)).items.length, 20, 'al massimo 60 per pagina, qui 20 in tutto');
});

test('solo la propria coppia; senza coppia o da anonimo niente', async () => {
  const ids = await questions(2);
  await q(`insert into public.couples(id, name, started_on, created_at) values ($1, 'Altri', '2026-01-01', now() - interval '20 days')`, [C2]);
  await q(`insert into public.profiles(id, display_name, couple_id, role) values ($1, 'Alex', $2, 'francesco')`, [h.U1, C2]);
  await q('insert into public.daily_answers(question_id, user_id, couple_id, answer) values ($1, $2, $3, $4)', [ids[1], h.U1, C2, 'Di un\'altra coppia']);
  await grant(h.F);
  const one = (await archive(h.F)).items[0];
  assert.deepEqual([one.partner, one.partner_answer], [false, null]);
  await assert.rejects(archive(h.U2), /not a couple member/);
  await assert.rejects(h.as(db, h.F, 'select public.get_question_archive_v1(null, null) r', [], 'anon'), /permission denied/);
});
