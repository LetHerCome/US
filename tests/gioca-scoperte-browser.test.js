// Gioca: «ne avete scoperte 12 su 84» (founder, 18/12/2026: «ogni volta che rigioco le domande
// sono sempre differenti, però dobbiamo specificarlo»; chosen «quante ne avete viste»). Each game
// card says that every round draws new questions and how many of them you have met.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const COUNTS = { families: { scopritevi: { seen: 12, total: 84 }, ridete: { seen: 0, total: 85 }, quanto_mi_conosci: { seen: 104, total: 104 } }, swipe: { seen: 16, total: 123 } };

async function openGioca(page, counts) {
  await page.waitForTimeout(3000);
  await page.evaluate((c) => {
    window.__QA.rpc.get_game_discovery_v1 = async () => (c ? { data: c, error: null } : { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
  }, counts);
  await page.getByRole('button', { name: 'Gioca' }).last().click();
  await page.waitForTimeout(2000);
  return page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#quizHub .us-gv2-all .us-gv2-game.is-scheda[data-gv2-family]')].map((b) => [b.dataset.gv2Family, {
    meta: b.querySelector('.us-gv2-carta-meta')?.textContent.replace(/\s+/g, ' ').trim(),
    bar: b.querySelector('.us-gv2-carta-scoperte-bar i')?.style.width || null,
    label: b.getAttribute('aria-label')
  }])));
}

test('the cards say every round is new and how many questions you have met', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    const cards = await openGioca(page, COUNTS);
    assert.equal(cards.scopritevi.meta, '5 nuove ogni partita · 3 min12 di 84 scoperte');
    assert.equal(cards.scopritevi.bar, '14%');
    assert.match(cards.scopritevi.label, /12 di 84 domande scoperte$/, 'read aloud too');
    assert.equal(cards.ridete.bar, '0%', 'none yet: an empty bar');
    assert.equal(cards.quanto_mi_conosci.meta, '5 nuove ogni partita · 3 min104 di 104: ora tornano', 'all met: they come back');
    assert.equal(cards.confrontatevi.meta, '5 domande · 3 min', 'a game without a count keeps its line');
    assert.equal(cards.confrontatevi.bar, null);
    // The line and the bar stay inside the card.
    const fits = await page.evaluate(() => [...document.querySelectorAll('#quizHub .us-gv2-all .us-gv2-game.is-scheda .us-gv2-carta-scoperte')].every((s) => {
      const card = s.closest('.us-gv2-game').getBoundingClientRect(), r = s.getBoundingClientRect();
      return r.left >= card.left - 0.5 && r.right <= card.right + 0.5;
    }));
    assert.equal(fits, true);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('without the server function the cards say what they said before', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    const cards = await openGioca(page, null);
    for (const c of Object.values(cards)) {
      assert.equal(c.meta, '5 domande · 3 min');
      assert.equal(c.bar, null);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
