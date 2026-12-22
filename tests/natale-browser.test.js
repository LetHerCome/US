// Natale in Gioca in the real app with the fake Supabase (founder, 02/12/2026;
// tavola «Natale in US» approvata): on a December day of the server la scheda
// «Natale» is the first card of the giostra and its button starts
// start_game_round('natale'); in July it is not there, and «Tutti i giochi»
// never shows it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const home = (day) => ({
  my_role: 'francesco', partner_role: 'beatrice',
  weekly: { week_start: day, next_unlock: '2099-01-05', assigned_role: 'francesco', next_role: 'beatrice', my_turn: false, created: false, created_by_me: false, partner_left_question: false, my_question: null },
  allowance: { day, week_start: day, resets_on: '2099-01-01', period: 'day', per_voi_used: 0, free_used: 0, free_limit: 3, used: 0, limit: 3, per_voi_available: true, free_available: true, open_count: 0, open_limit: 3, families: {} },
  per_voi: { state: 'idle' }, open_rounds: [], recent: [],
});

async function gioca(h, day) {
  const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
  await page.evaluate((s) => {
    const qa = window.__QA;
    qa.started = [];
    qa.rpc.get_game_v2_home = async () => ({ data: structuredClone(s), error: null });
    qa.rpc.get_game_intesa_v1 = async () => ({ data: { compared: 0, same: 0, week_start: s.allowance.week_start, days: [], families: {} }, error: null });
    qa.rpc.start_game_round = async (args) => { qa.started.push(args.target_family); return { data: null, error: { message: 'out of season' } }; };
    try { window.UsIntro?.close?.(); } catch (_) {}
    window.openQuizHub ? window.openQuizHub({ nav: true }) : window.go('quiz', { nav: true });
  }, home(day));
  await page.waitForFunction(() => document.querySelector('#quizHub .us-gv2-giostra'), null, { timeout: 8000 });
  await page.evaluate(() => window.USGameV2.load());
  await page.waitForTimeout(900);
  return { page, ctx, errors };
}

test('Natale: first in the giostra in December, a Natale round from its button; gone in July', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await gioca(h, '2026-12-10');
    const cards = await page.evaluate(() => [...document.querySelectorAll('#quizHub .us-gv2-giostra .us-gv2-game')].map((b) => b.dataset.gv2Slide));
    assert.equal(cards[0], 'natale', `the first card: ${cards}`);
    const card = await page.evaluate(() => { const b = document.querySelector('#quizHub [data-gv2-slide="natale"]'); return { text: b.innerText, family: b.dataset.gv2Family, art: Boolean(b.querySelector('img.us-scena[data-scena="natale"]')) }; });
    assert.match(card.text, /Natale/);
    assert.match(card.text, /Fino al 6 gennaio/);
    assert.equal(card.family, 'natale');
    assert.ok(card.art, 'its drawing');
    const tiles = await page.evaluate(() => [...document.querySelectorAll('#quizHub .us-gv2-all .us-gv2-game')].map((b) => b.dataset.gv2Family));
    assert.ok(!tiles.includes('natale'), 'not a tile of Tutti i giochi');
    await page.screenshot({ path: require('node:path').join(require('node:os').tmpdir(), 'us-natale-gioca.png') });
    // The first card is in the middle: one tap plays it.
    await page.evaluate(() => document.querySelector('#quizHub [data-gv2-slide="natale"]').click());
    await page.waitForFunction(() => window.__QA.started.length > 0, null, { timeout: 5000 });
    assert.deepEqual(await page.evaluate(() => window.__QA.started), ['natale']);
    await page.waitForFunction(() => /Le domande di Natale tornano il 1° dicembre/.test(document.body.innerText), null, { timeout: 5000 });
    assert.deepEqual(errors, []);
    await ctx.close();

    const july = await gioca(h, '2027-07-15');
    const none = await july.page.evaluate(() => document.querySelectorAll('#quizHub [data-gv2-slide="natale"], #quizHub [data-gv2-family="natale"]').length);
    assert.equal(none, 0, 'no Natale card in July');
    assert.deepEqual(july.errors, []);
    await july.ctx.close();
  } finally { await h.close(); }
});
