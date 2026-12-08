// Preferiti mostra solo i preferiti (founder, 08/12/2026: «preferiti deve
// mostrare solo i preferiti non anche le altre foto»). In the real app with the
// fake Supabase: Preferiti and Mappa hide the months of Raccolta, Raccolta
// shows them again.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const pins = [
  { id: 'p1', source: 'conserva', source_id: 'c1', ref_key: 'conserva:c1', reason: 'scelta', item_date: '2026-11-20', created_at: '2026-12-01T10:00:00Z', content: { body: 'Ti aspetto al binario.' }, notes: [] },
];

test('Preferiti and Mappa show only themselves; Raccolta brings the months back', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.evaluate((pins) => {
      window.__QA.rpc.get_bacheca_v1 = async () => ({ data: { pins, limit: 12, plus: false }, error: null });
      try { window.UsIntro?.close?.(); } catch (_) {}
      window.go('moments', { nav: true });
    }, pins);
    await page.waitForFunction(() => document.querySelector('#moments.page.active [data-ricordi-view="board"]'), null, { timeout: 8000 });
    const shown = (id) => page.evaluate((id) => {
      const el = document.getElementById(id);
      return Boolean(el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
    }, id);
    await page.waitForFunction(() => getComputedStyle(document.getElementById('momentsGrid')).display !== 'none');
    assert.equal(await shown('momentsGrid'), true, 'Raccolta: the months');

    await page.click('[data-ricordi-view="board"]');
    await page.waitForSelector('#ricordiBacheca .up-title');
    assert.equal(await shown('ricordiBacheca'), true);
    assert.equal(await shown('momentsGrid'), false, 'Preferiti: no months under the favourites');
    assert.equal(await shown('ricordiChapters'), false);

    await page.click('[data-ricordi-view="map"]');
    assert.equal(await shown('momentsGrid'), false, 'Mappa: no months under the map');

    await page.click('[data-ricordi-view="story"]');
    assert.equal(await shown('ricordiBacheca'), false);
    assert.equal(await shown('momentsGrid'), true, 'Raccolta again: the months');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
