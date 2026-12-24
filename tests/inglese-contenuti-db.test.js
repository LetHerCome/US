// L'inglese di domande e carte corretto il 24/12/2026: i testi nuovi ci sono, le
// opzioni restano quante e nell'ordine di prima, rifarla non cambia niente.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { database } = require('./helpers/mc2-db');

const SQL = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261224010000_inglese_contenuti.sql'), 'utf8');

test('inglese dei contenuti: testi nuovi, stesse opzioni, ripetibile', async () => {
  const db = await database();
  try {
    const q = async (sql) => (await db.query(sql)).rows;
    assert.equal((await q("select question_en e from public.daily_question_templates where id='noi_adesso-51'"))[0].e, 'What would you like to do tonight, with nothing planned?');
    const old = /be without\?|holiday sweet|watch again forever|thing wanted for|never tried|All by memory|place never heard of|as it should"|holiday photo of us|at the bar or slowly|^Scratches|^Change home/;
    const cards = await q('select id, version, question_text_en e, predict_text_en p, options, options_en o from public.game_v2_catalog where active');
    const swipe = await q('select id, version, question_text_en e, options, options_en o from private.game_swipe_v1_catalog where active');
    for (const row of [...cards, ...swipe]) {
      for (const text of [row.e, row.p, JSON.stringify(row.o)]) assert.doesNotMatch(String(text ?? ''), old, row.id);
      assert.equal((row.o || []).length, (row.options || []).length, `${row.id}: as many options as the Italian`);
      if (/\{subject\}/.test(row.p || '')) assert.doesNotMatch(row.e || '', /\{subject\}/, row.id);
    }
    const before = JSON.stringify([cards, swipe]);
    await db.exec(SQL);
    assert.equal(JSON.stringify([
      await q('select id, version, question_text_en e, predict_text_en p, options, options_en o from public.game_v2_catalog where active'),
      await q('select id, version, question_text_en e, options, options_en o from private.game_swipe_v1_catalog where active')
    ]), before, 'again: nothing moves');
  } finally { await db.close(); }
});
