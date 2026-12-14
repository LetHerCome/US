// I richiami di US (grill D1–D12 del 14/12/2026): US vi ricorda all'ora di ciascuno, al
// massimo uno al giorno; prima una data vera, poi «non apri da un po'», «ricordi fermi»,
// «mai provato»; rallenta se li ignori; l'interruttore «Consigli di US».
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers/mc2-db');

const DIR = path.join(__dirname, '../supabase/migrations');
const FILE = fs.readdirSync(DIR).find((f) => /_richiami_us\.sql$/.test(f));

let db;
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
// Rome day `ago` days back at hh:mm, as a timestamptz expression
const at = (ago, hm = '21:10') => `(((now() at time zone 'Europe/Rome')::date - ${Number(ago)})::timestamp + time '${hm}') at time zone 'Europe/Rome'`;
const open = (user, ago, hm) => q(`insert into public.us_app_opens (user_id, opened_at) values ($1, ${at(ago, hm)})`, [user]);
// five opens at 21 in the last two weeks (the usual hour), the last one `last` days ago
const habit = async (user, last = 3) => { for (let k = last; k < last + 5; k++) await open(user, k, '21:10'); };
const today = async () => (await q("select ((now() at time zone 'Europe/Rome')::date)::text d"))[0].d;
const due = async (hour = 21) => (await q('select public.us_richiami_due_v1($1, $2::date) r', [hour, await today()]))[0].r;
const mine = async (hour = 21, user = h.F) => (await due(hour)).find((r) => r.user_id === user) || null;
const oldProfile = (user) => q("update public.profiles set created_at = now() - interval '9 days' where id = $1", [user]);

test.beforeEach(async () => { db = await h.database(); });
test.afterEach(async () => { await db?.close(); db = null; });

test('la migrazione esiste ed è nel cutoff', () => {
  assert.ok(FILE);
  const cut = fs.readFileSync(path.join(__dirname, '../supabase/baseline/MIGRATION_CUTOFF.json'), 'utf8');
  assert.equal(cut.split(FILE).length - 1, 2);
});

test('note_app_open_v1: una apertura ogni 20 minuti, solo la propria, tenute 60 giorni', async () => {
  await open(h.F, 70);
  assert.equal(await h.as(db, h.F, 'select public.note_app_open_v1() r'), true);
  assert.equal(await h.as(db, h.F, 'select public.note_app_open_v1() r'), false, 'di nuovo subito: niente');
  const rows = await q('select opened_at from public.us_app_opens where user_id = $1', [h.F]);
  assert.equal(rows.length, 1, 'quella di 70 giorni fa è sparita');
  await assert.rejects(h.as(db, h.F, 'select * from public.us_app_opens'), /permission denied/);
  assert.equal(await h.as(db, null, 'select public.note_app_open_v1() r', [], 'anon').catch(() => 'no'), 'no');
});

test('chi non ha aperture registrate (app 1.6) resta al sistema di prima', async () => {
  assert.equal(await mine(21), null);
});

test('all’ora solita, dopo 2 giorni senza aprire: non apri da un po’, con la domanda vera', async () => {
  await habit(h.F, 3);
  await q("insert into public.daily_questions(question_date, question, category) values ((now() at time zone 'Europe/Rome')::date, 'Qual è il posto dove ti senti a casa?', 'x')");
  assert.equal(await mine(20), null, 'prima della sua ora no');
  const r = await mine(21);
  assert.equal(r.type, 'richiamo_non_apri');
  assert.equal(r.vars.what, 'domanda');
  assert.equal(r.vars.question, 'Qual è il posto dove ti senti a casa?');
  assert.ok(r.vars.days >= 2 && r.vars.days <= 3, 'i giorni interi dall’ultima apertura');
  assert.ok(r.vars.name, 'il nome della sua persona, dal profilo');
  const partner = (await q('select display_name from public.profiles where id = $1', [h.B]))[0].display_name;
  assert.equal(r.vars.name, partner);
  assert.equal((await mine(22)), null, 'dopo le 21 mai');
});

test('la cosa vera viene prima: la risposta della tua persona, poi una sua foto', async () => {
  await habit(h.F, 3);
  const qid = (await q("insert into public.daily_questions(question_date, question, category) values ((now() at time zone 'Europe/Rome')::date, 'Domanda?', 'x') returning id"))[0].id;
  await q(`insert into public.moments(couple_id, created_by, storage_path, moment_date) values ($1, $2, 'c/b/x.webp', current_date)`, [h.A, h.B]);
  assert.equal((await mine()).vars.what, 'foto');
  await q('insert into public.daily_answers(question_id, user_id, couple_id, answer) values ($1, $2, $3, $4)', [qid, h.B, h.A, 'sì']);
  assert.equal((await mine()).vars.what, 'risposta');
});

test('mai se oggi ha già aperto, mai due volte lo stesso giorno, mai con Consigli spento', async () => {
  await habit(h.F, 3);
  assert.ok(await mine());
  await q(`insert into public.push_event_log(dedupe_key, couple_id, sender_id, event_type, created_at) values ('us-ricorda:' || $1::text || ':' || $2, $3, null, 'richiamo_non_apri', now())`, [h.F, await today(), h.A]);
  assert.equal(await mine(), null, 'già avuto il suo avviso di oggi');
  await q('delete from public.push_event_log');
  await h.as(db, h.F, "select public.set_notification_preference('consigli', false) r");
  assert.equal(await mine(), null, 'Consigli di US spento');
  const prefs = await h.as(db, h.F, 'select public.get_notification_preferences() r');
  assert.equal(prefs.consigli, false);
  await h.as(db, h.F, "select public.set_notification_preference('consigli', true) r");
  await q("update public.app_flags set enabled = false where key = 'richiami'");
  assert.equal(await mine(), null, 'spenti dal server');
  await q("update public.app_flags set enabled = true where key = 'richiami'");
  await open(h.F, 0, '08:00');
  assert.equal(await mine(), null, 'ha aperto stamattina');
});

test('ricordi fermi dopo 10 giorni, col giorno e il posto dell’ultima foto, una volta ogni 10 giorni', async () => {
  await habit(h.F, 1); // aperta ieri: non è «non apri»
  await q(`insert into public.moments(couple_id, created_by, storage_path, moment_date, created_at, place_label, place_lat, place_lon, place_source) values ($1, $2, 'c/f/old.webp', '2026-12-01', now() - interval '12 days', 'Padova', 45.4, 11.9, 'search')`, [h.A, h.F]);
  const r = await mine();
  assert.equal(r.type, 'richiamo_ricordi');
  assert.equal(r.vars.place, 'Padova');
  assert.equal(r.vars.date, '2026-12-01');
  assert.equal(r.vars.days, 12);
  await q(`insert into public.us_richiami_log(user_id, day, kind, sent_at) values ($1, current_date - 2, 'ricordi_fermi', now() - interval '2 days')`, [h.F]);
  assert.notEqual((await mine())?.type, 'richiamo_ricordi', 'già detto 2 giorni fa');
});

test('mai provato: dopo 7 giorni, una funzione alla volta, ognuna una volta sola', async () => {
  await habit(h.F, 1);
  assert.equal(await mine(), null, 'profilo nuovo: ancora no');
  await oldProfile(h.F);
  let r = await mine();
  assert.equal(r.type, 'richiamo_mai');
  assert.equal(r.vars.what, 'trovami');
  await q(`insert into public.us_richiami_log(user_id, day, kind, sent_at) values ($1, current_date - 5, 'mai_trovami', now() - interval '5 days')`, [h.F]);
  r = await mine();
  assert.equal(r.vars.what, 'capsula');
});

test('se li ignori rallenta: dopo 3 di fila uno ogni 3 giorni; un’apertura azzera', async () => {
  await habit(h.F, 6);
  for (const k of [3, 2, 1]) await q(`insert into public.us_richiami_log(user_id, day, kind, sent_at) values ($1, current_date - ${k}, 'non_apri', now() - interval '${k} days')`, [h.F]);
  assert.equal(await mine(), null, '3 ignorati, l’ultimo ieri');
  await q("update public.us_richiami_log set sent_at = sent_at - interval '2 days', day = day - 2 where user_id = $1", [h.F]);
  assert.ok(await mine(), 'passati 3 giorni dall’ultimo');
});

test('l’ora solita: con meno di 5 aperture le 18; poi quella più frequente, tra le 9 e le 21', async () => {
  await open(h.F, 3, '07:00');
  assert.equal((await q('select private.us_usual_hour($1) h', [h.F]))[0].h, 18);
  for (let k = 4; k < 9; k++) await open(h.F, k, '07:30');
  assert.equal((await q('select private.us_usual_hour($1) h', [h.F]))[0].h, 9, 'le 7 diventano le 9');
  for (let k = 3; k < 10; k++) await open(h.F, k, '23:40');
  assert.equal((await q('select private.us_usual_hour($1) h', [h.F]))[0].h, 21, 'le 23 diventano le 21');
});

test('una data vera della coppia viene prima del richiamo', async () => {
  await habit(h.F, 3);
  // a birthday line planned for today, unseen
  await q(`insert into public.us_battute(couple_id, recipient_id, day, kind, ref_key, slot, vars) values ($1, $2, (now() at time zone 'Europe/Rome')::date, 'compleanno', 'bday:test', 'mattina', '{"days":"0","name":"Bea"}')`, [h.A, h.F]);
  const r = await mine();
  assert.equal(r.type, 'ricorda_birthday');
  assert.equal(r.vars.name, 'Bea');
});

test('le aperture e i richiami escono con l’export e se ne vanno con l’account', async () => {
  await open(h.F, 1);
  await q(`insert into public.us_richiami_log(user_id, day, kind) values ($1, current_date, 'non_apri')`, [h.F]);
  const out = (await q('select public.s32_export_user_data($1) r', [h.F]))[0].r;
  assert.equal(out.personal.app_opens.length, 1);
  assert.equal(out.personal.richiami[0].kind, 'non_apri');
  assert.equal(out.personal.richiami[0].user_id, undefined);
  const fks = await q(`select c.conrelid::regclass::text t, c.confdeltype d from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass and c.conrelid in ('public.us_app_opens'::regclass, 'public.us_richiami_log'::regclass)`);
  assert.deepEqual(fks.map((r) => r.d).sort(), ['c', 'c']);
});

test('le aperture di più di 60 giorni spariscono anche a chi non apre più', async () => {
  await open(h.B, 61);
  await open(h.F, 3);
  await due(21);
  assert.equal((await q('select count(*)::int n from public.us_app_opens where user_id = $1', [h.B]))[0].n, 0);
  assert.equal((await q('select count(*)::int n from public.us_app_opens where user_id = $1', [h.F]))[0].n, 1);
});
