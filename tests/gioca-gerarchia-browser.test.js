// Gioca con una gerarchia (founder, 07/12/2026; tavola approvata) in the real
// app with the fake Supabase: the tokens are a small balance in the head, Play
// Us is a light card with its name on top until today's game is played, then
// it is the first tile of «Tutti i giochi»; day and night alike.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { start, pageFor } = require('./helpers/countdown-browser');

const DAY = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' });
const SHOTS = process.env.US_SHOTS_DIR || '';

function home() {
  const day = DAY();
  return {
    my_role: 'francesco', partner_role: 'beatrice',
    weekly: { week_start: day, next_unlock: '2099-01-05', assigned_role: 'francesco', next_role: 'beatrice', my_turn: true, created: false, created_by_me: false, partner_left_question: false, my_question: null },
    allowance: { day, week_start: day, resets_on: '2099-01-01', period: 'day', per_voi_used: 1, free_used: 1, free_limit: 3, used: 1, limit: 3, per_voi_available: true, free_available: true, open_count: 0, open_limit: 3, families: {} },
    per_voi: { state: 'idle' }, open_rounds: [], recent: [],
  };
}

async function gioca(h, { light = false, played = 0, limit = 1 } = {}) {
  const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: light ? 'light' : 'dark' });
  await page.evaluate(({ s, light, played, limit }) => {
    const qa = window.__QA;
    document.documentElement.dataset.usLuce = light ? 'giorno' : 'notte';
    qa.rpc.get_game_v2_home = async () => ({ data: structuredClone(s), error: null });
    qa.rpc.get_game_intesa_v1 = async () => ({ data: { compared: 12, same: 8, week_start: s.allowance.week_start, days: [], families: {} }, error: null });
    qa.rpc.play_us_today = async () => ({ data: { can_invite: played < limit, limit, spent_today: played, session: null, server_now: new Date().toISOString() }, error: null });
    try { window.UsIntro?.close?.(); } catch (_) {}
    window.openQuizHub ? window.openQuizHub({ nav: true }) : window.go('quiz', { nav: true });
  }, { s: home(), light, played, limit });
  await page.waitForFunction(() => document.querySelector('#quizHub .us-gv2-all'), null, { timeout: 8000 });
  await page.evaluate(() => window.USGameV2.load());
  await page.waitForTimeout(600);
  await page.evaluate(() => window.UsPlayUs?.refresh?.());
  await page.waitForTimeout(900);
  return { page, ctx, errors };
}

// rgb(…) in 0–255, or color(srgb …) in 0–1 (what color-mix() computes to).
const lum = (rgb) => {
  const unit = /^color\(/.test(rgb) ? 1 : 255;
  const [r, g, b] = (rgb.replace(/^color\(srgb/, '').match(/[\d.]+/g) || []).slice(0, 3).map(Number).map((v) => { const c = v / unit; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('Play Us on top, light and named, until today’s game; then the first tile of Tutti i giochi; the balance in the head', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    for (const light of [false, true]) {
      {
        const { page, ctx, errors } = await gioca(h, { light });
        const s = await page.evaluate(() => {
          const card = document.querySelector('#usPlayUsCard .us-play-card');
          const cs = card && getComputedStyle(card), title = card?.querySelector('h3');
          const pill = document.querySelector('#quiz .us-page-head #usGv2Tokens .us-gv2-tokens-pill');
          return {
            title: title?.textContent, titleColor: title && getComputedStyle(title).color, bg: cs?.backgroundColor,
            tile: document.querySelector('#usPlayUsTile')?.innerHTML || '',
            pill: pill?.textContent.replace(/\s+/g, ''),
            firstBlock: document.querySelector('#quizHub > :not(.us-gv2-sr):not(:empty)')?.id || '',
            weekly: document.querySelector('#quizHub .us-gv2-weekly .us-gv2-weekly-cta')?.textContent,
            weeklyBeforeAll: Boolean(document.querySelector('#quizHub .us-gv2-weekly')?.compareDocumentPosition(document.querySelector('#quizHub .us-gv2-all')) & Node.DOCUMENT_POSITION_FOLLOWING),
          };
        });
        assert.equal(s.title, 'Play Us');
        assert.equal(s.firstBlock, 'usPlayUsCard', 'Play Us first');
        assert.equal(s.tile, '', 'no tile while the game of today is still to play');
        assert.equal(s.pill, '2/3');
        assert.equal(s.weekly, 'Scrivila');
        assert.ok(s.weeklyBeforeAll, 'La vostra domanda above Tutti i giochi');
        assert.ok(contrast(s.titleColor, s.bg) >= 4.5, `${light ? 'day' : 'night'}: the name reads on the card (${s.titleColor} on ${s.bg})`);
        if (light) assert.ok(lum(s.bg) > 0.5, `day: the card is light, not black (${s.bg})`);
        else assert.ok(lum(s.bg) > lum('rgb(43,26,41)'), `night: lighter than the old black card (${s.bg})`);
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `gioca-prima-${light ? 'giorno' : 'notte'}.png`), fullPage: true });
        assert.deepEqual(errors, []);
        await ctx.close();
      }
      {
        const { page, ctx, errors } = await gioca(h, { light, played: 1 });
        const s = await page.evaluate(() => ({
          card: document.querySelector('#usPlayUsCard')?.innerHTML || '',
          first: document.querySelector('#quizHub .us-gv2-all .us-gv2-game-grid > *')?.id,
          tile: document.querySelector('#usPlayUsTile .us-play-tile')?.innerText.replace(/\s+/g, ' ').trim(),
          height: Math.round(document.querySelector('#usPlayUsTile .us-play-tile')?.getBoundingClientRect().height || 0),
        }));
        assert.equal(s.card, '', 'after today’s game the big card leaves the top');
        assert.equal(s.first, 'usPlayUsTile');
        // Selezione A (08/12/2026): the same card as the other games.
        assert.equal(s.tile, 'Play Us Domani di nuovo 8 tappe · 6 min Domani');
        assert.ok(s.height >= 44, 'a 44 px target');
        await page.click('#usPlayUsTile .us-play-tile');
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `gioca-dopo-${light ? 'giorno' : 'notte'}.png`), fullPage: true });
        assert.deepEqual(errors, []);
        await ctx.close();
      }
    }
    // US Plus: three a day; after the first the tile says how many are left.
    const { page, ctx } = await gioca(h, { played: 1, limit: 3 });
    assert.equal(await page.evaluate(() => document.querySelector('#usPlayUsTile .us-play-tile')?.innerText.replace(/\s+/g, ' ').trim()), 'Play Us Ancora 2 oggi 8 tappe · 6 min Gioca');
    await ctx.close();
  } finally { await h.close(); }
});
