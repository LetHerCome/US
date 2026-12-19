// Le categorie di US Plus in Gioca in the real app with the fake Supabase
// (founder, 06/12/2026): with Plus a section «Le vostre categorie» holds one
// tile per theme (the hot ones first, at least five questions, not the pack of
// the month, not the Questo o quello cards) and its button starts
// start_game_round('tema_<theme>'). Since selezione A (08/12/2026) they are
// the chapter «Di cosa parlare» of Tutti i giochi; without Plus the same
// themes are seen locked, and the old vetrina is gone.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const { start, pageFor } = require('./helpers/countdown-browser');

const SHOTS = process.env.US_SHOTS_DIR || '';
const DAY = '2026-12-10';
const home = {
  my_role: 'francesco', partner_role: 'beatrice',
  weekly: { week_start: DAY, next_unlock: '2099-01-05', assigned_role: 'francesco', next_role: 'beatrice', my_turn: false, created: false, created_by_me: false, partner_left_question: false, my_question: null },
  allowance: { day: DAY, week_start: DAY, resets_on: '2099-01-01', period: 'day', per_voi_used: 0, free_used: 0, free_limit: 3, used: 0, limit: 3, per_voi_available: true, free_available: true, open_count: 1, open_limit: 3, families: {} },
  per_voi: { state: 'idle' },
  open_rounds: [{ id: 'aaaaaaaa-0000-4000-8000-000000000001', game_family: 'tema_desideri', started_at: `${DAY}T09:00:00Z`, started_by_role: 'beatrice', item_count: 5, my_answered_count: 0, partner_complete: true, my_complete: false, reveal_ready: false }],
  recent: [],
};
const many = (n, theme, family = 'ridete') => Array.from({ length: n }, (_, i) => ({ family, theme, q: `${theme} ${i}` }));
const preview = (hasPlus) => ({
  has_plus: hasPlus,
  pack: null,
  items: [...many(10, 'casa'), ...many(21, 'piccante'), ...many(21, 'desideri'), ...many(5, 'viaggi'), ...many(3, 'amici'), ...many(4, 'piccante', 'swipe'), ...many(6, 'cibo', 'swipe')],
});

async function gioca(h, hasPlus) {
  const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
  await page.evaluate(([s, p]) => {
    const qa = window.__QA;
    qa.started = [];
    qa.rpc.get_game_v2_home = async () => ({ data: structuredClone(s), error: null });
    qa.rpc.get_game_intesa_v1 = async () => ({ data: { compared: 0, same: 0, week_start: s.allowance.week_start, days: [], families: {} }, error: null });
    qa.rpc.get_plus_preview_v1 = async () => ({ data: structuredClone(p), error: null });
    qa.rpc.start_game_round = async (args) => { qa.started.push(args.target_family); return { data: null, error: { message: 'plus required' } }; };
    try { window.UsIntro?.close?.(); } catch (_) {}
    window.openQuizHub ? window.openQuizHub({ nav: true }) : window.go('quiz', { nav: true });
  }, [home, preview(hasPlus)]);
  await page.waitForFunction(() => document.querySelector('#quizHub .us-gv2-giostra'), null, { timeout: 8000 });
  await page.evaluate(() => window.USGameV2.load());
  await page.waitForTimeout(900);
  return { page, ctx, errors };
}

test('Le vostre categorie: one tile per theme with Plus, plays that theme; none without Plus', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const plus = await gioca(h, true);
    const tiles = await plus.page.evaluate(() => [...document.querySelectorAll('#quizHub .us-gv2-temi .us-gv2-tema')].map((b) => ({ family: b.dataset.gv2Family, text: b.innerText, label: b.getAttribute('aria-label'), art: b.querySelector('img.us-scena')?.dataset.scena === b.dataset.gv2Family, hot: b.classList.contains('is-hot') })));
    assert.deepEqual(tiles.map((x) => x.family), ['tema_piccante', 'tema_desideri', 'tema_casa', 'tema_viaggi'], JSON.stringify(tiles));
    assert.match(tiles[0].text, /Piccante/);
    assert.match(tiles[0].label, /21 domande/, 'the Questo o quello cards are not counted');
    // Gioca a schede piccole (18/12/2026, «per me righe»): a theme is its scene and its name, in one row you slide.
    assert.doesNotMatch(tiles[0].text, /5 domande|Gioca/);
    const row = await plus.page.evaluate(() => { const f = document.querySelector('#quizHub .us-gv2-temi-fila'); return { tops: new Set([...f.querySelectorAll('.us-gv2-tema')].map((b) => Math.round(b.getBoundingClientRect().top))).size, slides: f.scrollWidth > f.clientWidth, more: Boolean(document.querySelector('#quizHub .us-gv2-temi-more')) }; });
    assert.deepEqual(row, { tops: 1, slides: true, more: false }, 'every theme in one row that slides, no «Altri N temi»');
    assert.ok(tiles.every((x) => x.art), 'every theme has its own scene with the two of you (12/12/2026)');
    assert.ok(tiles[0].hot && tiles[1].hot && !tiles[2].hot);
    assert.match(tiles[1].text, /Rispondi/, 'the open round of a category shows on its tile');
    assert.equal(await plus.page.evaluate(() => document.querySelectorAll('#quizHub .us-gv2-plus').length), 0, 'no vetrina with Plus');
    assert.doesNotMatch(await plus.page.evaluate(() => document.querySelector('#quizHub').innerText), /Da continuare/, 'the open round is on its tile, not a row');
    await plus.page.evaluate(() => document.querySelector('#quizHub .us-gv2-temi').scrollIntoView({ block: 'center' }));
    await plus.page.waitForTimeout(300);
    await plus.page.screenshot({ path: path.join(os.tmpdir(), 'us-gioca-categorie.png') });
    if (SHOTS) {
      for (const light of [false, true]) {
        await plus.page.evaluate((l) => { document.documentElement.dataset.usLuce = l ? 'giorno' : 'notte'; }, light);
        await plus.page.waitForTimeout(300);
        await plus.page.screenshot({ path: path.join(SHOTS, `gioca-temi-${light ? 'giorno' : 'notte'}.png`), fullPage: true });
      }
    }
    await plus.page.evaluate(() => document.querySelector('#quizHub [data-gv2-family="tema_piccante"]').click());
    await plus.page.waitForFunction(() => window.__QA.started.length > 0, null, { timeout: 5000 });
    assert.deepEqual(await plus.page.evaluate(() => window.__QA.started), ['tema_piccante']);
    await plus.page.waitForFunction(() => /Le categorie sono di US Plus/.test(document.body.innerText), null, { timeout: 5000 });
    assert.deepEqual(plus.errors, []);
    await plus.ctx.close();

    const free = await gioca(h, false);
    // Selezione A (08/12/2026): without Plus the themes are seen, locked, in
    // «Di cosa parlare»; a tap opens US Plus; the old vetrina is gone.
    const locked = await free.page.evaluate(() => [...document.querySelectorAll('#quizHub .us-gv2-all .us-gv2-temi[data-gv2-temi="locked"] .us-gv2-tema')].map((b) => ({ theme: b.dataset.gv2Theme, family: b.dataset.gv2Family || '', action: b.dataset.gv2Action, text: b.innerText })));
    assert.deepEqual(locked.map((x) => x.theme), ['piccante', 'desideri', 'casa', 'viaggi'], JSON.stringify(locked));
    assert.ok(locked.every((x) => x.action === 'plus-join' && !x.family && /con Plus/i.test(x.text)), 'locked, they never start a round');
    assert.match(await free.page.evaluate(() => document.querySelector('#quizHub .us-gv2-temi-plus').innerText), /US Plus arriva presto[\s\S]*Avvisatemi/);
    assert.equal(await free.page.evaluate(() => document.querySelectorAll('#quizHub .us-gv2-plus').length), 0, 'no vetrina any more');
    assert.deepEqual(free.errors, []);
    await free.ctx.close();
  } finally { await h.close(); }
});
