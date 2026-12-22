// «Una cosa al giorno» (tavola «US · La svolta», 22/12/2026): la prima settimana di una
// coppia nuova, su Oggi. Quello già fatto si salta, all'ottavo giorno non c'è più niente.
const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { start, pageFor } = require('./helpers/countdown-browser');
const read = (f) => readFileSync(join(__dirname, '..', f), 'utf8');
require('../cosa-di-oggi.js');
const { passoDiOggi } = globalThis.UsCosaDiOggi;
const skip = !require('./helpers/oggi-browser').loadChromium() && 'Playwright unavailable';

const at = (n) => `2026-12-${String(10 + n).padStart(2, '0')}`;
const of = (n, done = {}) => { const p = passoDiOggi({ day: at(n), startedOn: at(0), done }); return p && [p.key, p.fatto, p.lit]; };

test('sette giorni in ordine, poi basta', () => {
  const done = {};
  const seen = [];
  for (let n = 0; n < 6; n++) { const [key] = of(n, done); seen.push(key); done[key] = at(n); assert.equal(of(n, done)[1], true, 'fatta oggi: resta detta'); }
  assert.deepEqual(seen, ['domanda', 'foto', 'partita', 'postit', 'tipenso', 'compleanni']);
  assert.deepEqual(of(6, done), ['settimana', false, 7]);
  assert.equal(of(7, done), null);
  assert.equal(of(-1), null);
  assert.equal(passoDiOggi({ day: 'x', startedOn: '' }), null);
});

test('il già fatto si salta, quello lasciato indietro torna, tutto fatto tace', () => {
  assert.deepEqual(of(1, { domanda: at(0), foto: at(-1) }), ['partita', false, 2], 'la foto preparata prima dell’invito');
  assert.deepEqual(of(5, { domanda: at(0), partita: at(2), compleanni: at(-1) }), ['foto', false, 3]);
  const all = Object.fromEntries(['domanda', 'foto', 'partita', 'postit', 'tipenso', 'compleanni'].map((k) => [k, at(0)]));
  assert.equal(of(3, all), null);
});

test('i personaggi non ripetono quello che è già scritto su Oggi; una lettura mancata non mostra niente', () => {
  assert.match(read('us-ricorda.js'), /server: server && !server\.seen && !written \? server : null/);
  assert.match(read('cosa-di-oggi.js'), /reads\.some\(\(r\) => !r \|\| r\.error\)/);
});

test('nell’app: l’etichetta sulla domanda, la riga della partita, «Fatta insieme», Noi e Gioca aperte', { skip, timeout: 60000 }, async () => {
  const h = await start();
  try {
    const { page, ctx, errors } = await pageFor(h, { at: '2026-12-14T12:00:00+01:00' });
    const week = (started, o = {}) => page.evaluate(async ([s, o]) => {
      const Q = window.__QA;
      Q.rpc.cosa_di_oggi = async () => ({ data: { streak: 0, today: {}, week: s && { started_on: s, steps: [{ key: 'daily', state: o.asked ? 'done' : 'current' }] } }, error: null });
      Q.rpc.get_game_intesa_v1 = async () => (o.broken ? { data: null, error: { message: 'x' } } : { data: { families: o.game ? { per_voi: { last_at: o.game } } : {} }, error: null });
      Object.assign(Q.tables, { moments: o.moments || [], couple_notes: [], shared_messages: [], shared_events: [], play_us_sessions: [] });
      await window.UsCosaDiOggi.refresh({ force: true });
    }, [started, o]);
    const seen = () => page.evaluate(() => { const t = (id) => { const e = document.getElementById(id); return e.hidden ? '' : e.innerText.replace(/\s+/g, ' ').trim(); }; return [t('usPrimiTag'), t('usPrimi'), document.querySelectorAll('#usOggiDock .us-primi-dots .is-on').length]; });
    assert.deepEqual(await seen(), ['', '', 0], 'chi usa già US non vede niente');
    await week('2026-12-14');
    assert.deepEqual(await seen(), ['Cominciate da qui', '', 0]);
    const moments = [{ id: 'm9', created_at: '2026-12-13T10:00:00Z' }];
    await week('2026-12-12', { asked: true, moments });
    assert.deepEqual(await seen(), ['', 'Oggi provate una partita insieme Gioca', 2]);
    assert.ok((await page.locator('.us-primi').boundingBox()).height >= 44);
    await page.evaluate(() => window.go('bond', { nav: true }));
    await page.locator('#usNoiBoardTag').waitFor({ state: 'visible', timeout: 5000 });
    await page.evaluate(() => window.go('home', { nav: true }));
    await page.click('[data-primi="partita"]');
    await page.waitForFunction(() => document.querySelector('#quizHub .us-gv2-giostra .us-gv2-game')?.dataset.gv2Slide === 'per_voi');
    assert.equal(await page.locator('[data-gv2-slide="per_voi"] .us-gv2-carta-badge').textContent(), 'Cominciate da qui');
    await page.evaluate(() => window.go('home', { nav: true }));
    await week('2026-12-12', { asked: true, moments, game: '2026-12-14T09:00:00Z' });
    assert.deepEqual(await seen(), ['', 'Fatta insieme! Domani ce n’è un’altra', 3]);
    await week('2026-12-12', { asked: true, moments, broken: true });
    assert.deepEqual(await seen(), ['', '', 0], 'non si legge: niente');
    await week('2026-12-07', { asked: true });
    assert.deepEqual(await seen(), ['', '', 0], 'l’ottavo giorno');
    await week(null);
    assert.deepEqual(await seen(), ['', '', 0]);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
