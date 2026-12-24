// Gioca: «ne avete scoperte 12 su 84» (founder, 18/12/2026: «ogni volta che rigioco le domande
// sono sempre differenti, però dobbiamo specificarlo»; chosen «quante ne avete viste»). Since
// «Gioca a schede piccole» (18/12/2026, «per me righe») the rows of Gioca carry no bar: the first
// question of a round says that its questions are new and how many of the game you have met.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const COUNTS = { families: { scopritevi: { seen: 12, total: 84 }, ridete: { seen: 0, total: 85 }, quanto_mi_conosci: { seen: 104, total: 104 } }, swipe: { seen: 16, total: 123 } };
const item = (id, position) => ({ id, position, question_text: `Domanda ${position}?`, my_prompt: `Domanda ${position}?`, answer_kind: 'choice', options: ['Sì', 'No'], my_answer_index: null, partner_answer_index: null, mechanic: 'reciprocal', my_item_role: 'mutual', depth: 1, context: {} });
const session = (id, family) => ({ id, game_family: family, reveal_ready: false, my_complete: false, partner_complete: false, my_answered_count: 0, items: [1, 2, 3, 4, 5].map((n) => item(`${id}-${n}`, n)) });

async function openGioca(page, counts) {
  await page.waitForTimeout(3000);
  await page.evaluate((c) => {
    const qa = window.__QA;
    qa.rpc.get_game_discovery_v1 = async () => (c ? { data: c, error: null } : { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
  }, counts);
  await page.getByRole('button', { name: 'Gioca' }).last().click();
  await page.waitForTimeout(2000);
}
// The first question of a round of that game, as the hub opens it.
async function firstQuestion(page, family) {
  await page.evaluate((s) => { window.__QA.rpc.get_game_session = async () => ({ data: s, error: null }); }, session(family, family));
  await page.evaluate((id) => window.USGameV2.openSession(id), family);
  await page.waitForSelector('.us-gv2-play', { timeout: 5000 });
  return page.evaluate(() => document.querySelector('.us-gv2-play .us-gv2-scoperte-nota')?.textContent || null);
}

test('the rows carry no bar; the first question says the questions are new and how many you have met', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await openGioca(page, COUNTS);
    const rows = await page.evaluate(() => [...document.querySelectorAll('#quizHub .us-gv2-all .us-gv2-game.is-scheda[data-gv2-family]')].map((b) => ({ text: b.innerText, label: b.getAttribute('aria-label') })));
    assert.ok(rows.length >= 4);
    assert.ok(rows.every((r) => !/scoperte|nuove ogni partita/.test(r.text)), 'no count on the rows');
    assert.ok(rows.some((r) => /\d+ di \d+ domande scoperte$/.test(r.label)), 'still read aloud on the row');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#quizHub .us-gv2-carta-scoperte, #quizHub .us-gv2-carta-scoperte-bar').length), 0);
    assert.equal(await firstQuestion(page, 'scopritevi'), '5 domande nuove · ne avete già scoperte 12 di 84');
    assert.equal(await firstQuestion(page, 'quanto_mi_conosci'), 'Le avete scoperte tutte e 104: ora tornano', 'all met: they come back');
    assert.equal(await firstQuestion(page, 'confrontatevi'), null, 'a game without a count says nothing');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('without the server function the round says nothing about it', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await openGioca(page, null);
    assert.equal(await firstQuestion(page, 'scopritevi'), null);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
