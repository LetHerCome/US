// Correzioni delle domande (controllo del 03/12/2026) su un Postgres vero
// (PGlite), con tutta la catena del repo:
// * i testi nuovi ci sono e quelli vecchi non restano fra le righe attive;
// * le opzioni restano quattro (o due) e nello stesso ordine;
// * una voce cambiata prende versione + 1 una volta sola;
// * i giorni futuri prendono il testo nuovo, quelli già usciti tengono il loro;
// * riapplicarla non cambia niente.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { database } = require('./helpers/mc2-db');

const FILE = '20261203020000_correzioni_domande.sql';
const BEFORE = '20261202165606_contenuti_buon_anno_nuovo.sql';
const SQL = () => fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations', FILE), 'utf8');
const rows = async (db, sql) => (await db.query(sql)).rows;

const OLD = [
  /anche solo tra te, “che fortuna”/, /dove speri che ci mandino/, /nell’ultimo anno\?/, /del nostro ultimo anno/,
  /metteresti in casa nostra/, /di cosa ti piacerebbe che ci fosse/, /speri che scopriremmo/, /più infallibile/,
  /ci fa ridere come non succedeva/, /come siamo cambiati come coppia/, /cosa vietiamo per legge in casa nostra/,
  /^Come ti addormenti in un attimo$/,
  /^Chiamo e chiedo subito$/, /^Mamma ho perso l’aereo$/, /^Un piccante che non ti aspetti$/,
  /^Mangiamo tutto prima dei giudici$/, /^Una lingua nuova$/, /sdraiati su un prato/, /a casa nostra o in un albergo/,
  /^Casa nostra$/, /^A letto presto$/,
];

async function activeItalian(db) {
  return rows(db, `select 'daily ' || id as id, question as t from public.daily_question_templates where active
    union all select 'game ' || id, question_text from public.game_v2_catalog where active
    union all select 'option ' || id, o from public.game_v2_catalog, jsonb_array_elements_text(options) as o where active
    union all select 'swipe ' || id, question_text from private.game_swipe_v1_catalog where active
    union all select 'swipe option ' || id, o from private.game_swipe_v1_catalog, jsonb_array_elements_text(options) as o where active`);
}

const ITEMS = `select id, version, jsonb_array_length(options) as n, jsonb_array_length(coalesce(options_en, '[]')) as n_en
  from public.game_v2_catalog where id in ('confrontatevi-014','confrontatevi-051','confrontatevi-086','e_se-002','quanto_mi_conosci-103',
    'quanto_mi_conosci-126','ridete-075','ridete-076','ridete-093','ridete-108','rivivete-034','rivivete-087','scopritevi-048')
  union all select id, version, jsonb_array_length(options), jsonb_array_length(coalesce(options_en, '[]'))
  from private.game_swipe_v1_catalog where id in ('swipe-099','swipe-140','swipe-149') order by 1`;

test('le domande corrette si leggono bene e le vecchie non restano', async () => {
  const db = await database({ seed: false });
  try {
    // Le opzioni vecchie (^…$) possono esistere uguali in altre domande, dove
    // sono giuste: si guardano solo sulle voci corrette.
    const changed = new Set((await rows(db, ITEMS)).map((r) => r.id));
    for (const row of await activeItalian(db)) {
      const id = row.id.split(' ').pop();
      for (const old of OLD) if (!old.source.startsWith('^') || changed.has(id)) assert.doesNotMatch(row.t, old, row.id);
    }

    const [d] = await rows(db, "select question from public.daily_question_templates where id = 'gioco-06'");
    assert.equal(d.question, 'Se vincessimo un viaggio a sorpresa domani, dove vorresti che ci mandassero?');
    const [o] = await rows(db, "select options from public.game_v2_catalog where id = 'confrontatevi-086'");
    assert.deepEqual(o.options, ['Quando ti prepari per uscire', 'Quando sei in pigiama', 'Quando ridi senza freni', 'Quando parli di ciò che ami']);
    const [s] = await rows(db, "select question_text, options from private.game_swipe_v1_catalog where id = 'swipe-140'");
    assert.equal(s.question_text, 'Una notte speciale: a casa o in un albergo con vista?');
    assert.deepEqual(s.options, ['A casa', 'Albergo con vista']);

    // Le risposte sono salvate come indice: il numero delle opzioni non cambia
    // e l'inglese ne ha quante l'italiano.
    for (const r of await rows(db, ITEMS)) if (r.n_en) assert.equal(r.n_en, r.n, r.id);
  } finally { await db.close(); }
});

test('versione + 1 una volta sola, giorni già usciti intatti, riapplicarla non cambia niente', async () => {
  const db = await database({ seed: false, until: BEFORE });
  try {
    await db.exec(`insert into public.daily_questions (question_date, question, category, template_id)
      values ('2026-01-03', 'Se vincessimo un viaggio a sorpresa domani, dove speri che ci mandino?', 'gioco', 'gioco-06'),
             ('2099-01-03', 'Se vincessimo un viaggio a sorpresa domani, dove speri che ci mandino?', 'gioco', 'gioco-06');`);
    const before = new Map((await rows(db, ITEMS)).map((r) => [r.id, r]));
    await db.exec(SQL());
    const after = await rows(db, ITEMS);
    assert.equal(after.length, 16);
    for (const r of after) {
      assert.equal(r.version, before.get(r.id).version + 1, r.id);
      assert.equal(r.n, before.get(r.id).n, `${r.id}: stesso numero di opzioni`);
    }
    await db.exec(SQL());
    assert.deepEqual(await rows(db, ITEMS), after, 'riapplicarla non cambia niente');

    const days = await rows(db, "select question_date::text as d, question from public.daily_questions where template_id = 'gioco-06' order by 1");
    assert.match(days[0].question, /speri che ci mandino/, 'un giorno già uscito tiene il testo a cui si è risposto');
    assert.match(days[1].question, /vorresti che ci mandassero/, 'un giorno futuro prende il testo nuovo');
  } finally { await db.close(); }
});
