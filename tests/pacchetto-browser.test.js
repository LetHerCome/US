// Il pacchetto del mese in Gioca in the real app with the fake Supabase
// (tavola «Buon anno nuovo» approvata, 02/12/2026): with US Plus the pack in
// the spotlight is the first card of the giostra and its button starts
// start_game_round('pacchetto'); without Plus there is no card and the pack
// goes first, «Nuovo», among the locked themes of «Di cosa parlare».
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const DAY = '2027-01-10';
const home = {
  my_role: 'francesco', partner_role: 'beatrice',
  weekly: { week_start: DAY, next_unlock: '2099-01-05', assigned_role: 'francesco', next_role: 'beatrice', my_turn: false, created: false, created_by_me: false, partner_left_question: false, my_question: null },
  allowance: { day: DAY, week_start: DAY, resets_on: '2099-01-01', period: 'day', per_voi_used: 0, free_used: 0, free_limit: 3, used: 0, limit: 3, per_voi_available: true, free_available: true, open_count: 0, open_limit: 3, families: {} },
  per_voi: { state: 'idle' }, open_rounds: [], recent: [],
};
const preview = (hasPlus) => ({
  has_plus: hasPlus,
  pack: { key: 'annonuovo', title: 'Buon anno nuovo', until: '2027-02-06', count: 48 },
  items: [
    ...Array.from({ length: 48 }, (_, i) => ({ family: 'ridete', theme: 'annonuovo', q: `Domanda ${i}` })),
    ...Array.from({ length: 25 }, (_, i) => ({ family: 'ridete', theme: 'piccante', q: `Piccante ${i}` })),
  ],
});

async function gioca(h, hasPlus) {
  const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
  await page.evaluate(([s, p]) => {
    const qa = window.__QA;
    qa.started = [];
    qa.rpc.get_game_v2_home = async () => ({ data: structuredClone(s), error: null });
    qa.rpc.get_game_intesa_v1 = async () => ({ data: { compared: 0, same: 0, week_start: s.allowance.week_start, days: [], families: {} }, error: null });
    qa.rpc.get_plus_preview_v1 = async () => ({ data: structuredClone(p), error: null });
    qa.rpc.start_game_round = async (args) => { qa.started.push(args.target_family); return { data: null, error: { message: 'no pack' } }; };
    try { window.UsIntro?.close?.(); } catch (_) {}
    window.openQuizHub ? window.openQuizHub({ nav: true }) : window.go('quiz', { nav: true });
  }, [home, preview(hasPlus)]);
  await page.waitForFunction(() => document.querySelector('#quizHub .us-gv2-giostra'), null, { timeout: 8000 });
  await page.evaluate(() => window.USGameV2.load());
  await page.waitForTimeout(900);
  return { page, ctx, errors };
}

test('Pacchetto del mese: first in the giostra with Plus and plays the pack; first, «nuovo», in the vetrina without', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const plus = await gioca(h, true);
    const cards = await plus.page.evaluate(() => [...document.querySelectorAll('#quizHub .us-gv2-giostra .us-gv2-game')].map((b) => b.dataset.gv2Slide));
    assert.equal(cards[0], 'pacchetto', `the first card: ${cards}`);
    const card = await plus.page.evaluate(() => { const b = document.querySelector('#quizHub [data-gv2-slide="pacchetto"]'); return { text: b.innerText, family: b.dataset.gv2Family, art: Boolean(b.querySelector('img.us-scena[data-scena="pacchetto"]')) }; });
    assert.match(card.text, /Buon anno nuovo/);
    assert.match(card.text, /48 domande/);
    assert.match(card.text, /Nuovo/);
    assert.equal(card.family, 'pacchetto');
    assert.ok(card.art, 'its drawing');
    const tiles = await plus.page.evaluate(() => [...document.querySelectorAll('#quizHub .us-gv2-all .us-gv2-game')].map((b) => b.dataset.gv2Family));
    assert.ok(!tiles.includes('pacchetto'), 'not a tile of Tutti i giochi');
    assert.equal(await plus.page.evaluate(() => document.querySelectorAll('#quizHub .us-gv2-plus').length), 0, 'no vetrina with Plus');
    await plus.page.screenshot({ path: require('node:path').join(require('node:os').tmpdir(), 'us-pacchetto-gioca.png') });
    await plus.page.evaluate(() => document.querySelector('#quizHub [data-gv2-slide="pacchetto"]').click());
    await plus.page.waitForFunction(() => window.__QA.started.length > 0, null, { timeout: 5000 });
    assert.deepEqual(await plus.page.evaluate(() => window.__QA.started), ['pacchetto']);
    await plus.page.waitForFunction(() => /Il mese del pacchetto è finito/.test(document.body.innerText), null, { timeout: 5000 });
    assert.deepEqual(plus.errors, []);
    await plus.ctx.close();

    const free = await gioca(h, false);
    assert.equal(await free.page.evaluate(() => document.querySelectorAll('#quizHub [data-gv2-slide="pacchetto"]').length), 0, 'no card without Plus');
    // Selezione A (08/12/2026): the pack is the first locked theme, «Nuovo».
    const locked = await free.page.evaluate(() => [...document.querySelectorAll('#quizHub .us-gv2-temi[data-gv2-temi="locked"] .us-gv2-tema')].map((b) => ({ theme: b.dataset.gv2Theme, text: b.innerText.replace(/\s+/g, ' ').trim() })));
    assert.equal(locked[0].theme, 'annonuovo', JSON.stringify(locked));
    assert.match(locked[0].text, /^Buon anno nuovo .*Nuovo · 5 domande · con Plus$/);
    assert.equal(locked[1].theme, 'piccante');
    assert.equal(await free.page.evaluate(() => document.querySelectorAll('#quizHub .us-gv2-plus').length), 0, 'no vetrina any more');
    assert.deepEqual(free.errors, []);
    await free.ctx.close();
  } finally { await h.close(); }
});
