// US Plus nell'app (02/12/2026, tavola «US Plus» approvata): l'app vera in
// Chromium col finto Supabase. Il foglio «in arrivo» con «Avvisatemi», la
// schermata delle Impostazioni, l'archivio delle domande, Indietro che chiude,
// e le regole che lo tengono giù nella prima settimana.
// Saltato senza Playwright (PLAYWRIGHT_NODE_MODULES lo trova).
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { start, pageFor } = require('./helpers/countdown-browser');

const SHOTS = process.env.US_PLUS_SHOTS || '';
let h = null;
test.before(async () => { h = await start(); });
test.after(async () => { await h?.close(); });

const state = (over = {}) => ({
  active: false, by: null, mine: false, sale: { android: false, ios: false }, quotas_on: false,
  quotas: { gioca: { used: 3, limit: 3 }, play_us: { used: 1, limit: 1 }, bacheca: { used: 12, limit: 12 },
    lasciato: { used: 8, limit: 10, resets_on: '2027-01-01' }, foto: { used: 38, limit: 40 } },
  ...over,
});

async function plusPage(over = {}, opts = {}) {
  const { page, ctx, errors } = await pageFor(h, opts);
  await page.evaluate((s) => {
    const qa = window.__QA;
    qa.waitlist = [];
    qa.rpc.get_plus_v2 = async () => ({ data: s, error: null });
    qa.rpc.plus_waitlist = async ({ join }) => { if (join !== null) qa.waitlist.push(join); return { data: { joined: qa.waitlist.at(-1) === true }, error: null }; };
    qa.rpc.get_question_archive_v1 = async () => ({ data: { plus: s.active, next_before: null, items: [
      { date: '2026-12-01', question_id: 'q1', question: 'Cosa ti ha fatto ridere ieri?', mine: true, partner: true, can_answer: false, ...(s.active ? { my_answer: 'Il gatto', partner_answer: 'La pioggia' } : {}) },
      { date: '2026-11-30', question_id: 'q2', question: 'Dove vorresti svegliarti domani?', mine: false, partner: true, can_answer: s.active, ...(s.active ? { my_answer: null, partner_answer: null } : {}) },
    ] }, error: null });
  }, state(over));
  await page.evaluate(() => window.UsPlus.refresh());
  return { page, ctx, errors };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };

test('il foglio «in arrivo»: niente prezzi, «Avvisatemi» salva, Indietro lo chiude', { skip: !require('./helpers/oggi-browser').loadChromium() && 'Playwright unavailable' }, async () => {
  const { page, ctx, errors } = await plusPage();
  assert.equal(await page.evaluate(() => window.UsPlus.mode()), 'soon');
  await page.evaluate(() => window.UsPlus.openSheet('gioca'));
  const sheet = page.locator('#usPlusSheet');
  await sheet.locator('.us-plus-primary').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await shot(page, 'foglio-gioca');
  const text = await sheet.innerText();
  assert.match(text, /US PLUS · IN ARRIVO/);
  assert.match(text, /Ancora una partita\?/);
  assert.match(text, /Gioca senza limite/);
  assert.doesNotMatch(text, /€|Prova 7 giorni/, 'nessun prezzo prima della vendita');
  await sheet.locator('[data-us-plus-act="waitlist"]').click();
  await sheet.locator('.us-plus-joined').waitFor({ state: 'visible' });
  assert.deepEqual(await page.evaluate(() => window.__QA.waitlist), [true]);
  assert.equal(await page.evaluate(() => window.UsNavigation.handleNativeBack()), true);
  await page.waitForFunction(() => !document.getElementById('usPlusSheet').classList.contains('open'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('il foglio non sale da solo nella prima settimana; la riga lo apre sempre', { skip: !require('./helpers/oggi-browser').loadChromium() && 'Playwright unavailable' }, async () => {
  const { page, ctx, errors } = await plusPage();
  // La coppia di prova è arrivata oggi (nessuna data): prima settimana.
  assert.equal(await page.evaluate(() => window.UsPlus.offer('gioca')), false);
  await page.evaluate(() => {
    const slot = document.createElement('div');
    slot.id = 'qaRow';
    slot.style.cssText = 'position:fixed;top:120px;left:16px;right:16px;z-index:10050';
    slot.innerHTML = window.UsPlus.row('Con US Plus giocate quanto volete', 'gioca');
    document.body.appendChild(slot);
  });
  assert.equal(await page.locator('#qaRow .us-plus-row').innerText(), 'Con US Plus giocate quanto volete · in arrivo');
  await page.locator('#qaRow .us-plus-row').click();
  await page.locator('#usPlusSheet.open .us-plus-primary').waitFor({ state: 'visible' });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Impostazioni: la schermata dice cosa sblocca e cosa resta gratis; con Plus la scheda di chi paga', { skip: !require('./helpers/oggi-browser').loadChromium() && 'Playwright unavailable' }, async () => {
  let { page, ctx, errors } = await plusPage();
  await page.evaluate(() => window.UsPlus.openScreen());
  await page.locator('#usPlusSheet .us-plus-unlocks').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await shot(page, 'schermata-in-arrivo');
  let text = await page.locator('#usPlusSheet').innerText();
  assert.match(text, /Cosa sblocca/i);
  assert.match(text, /Sempre gratis/i);
  assert.match(text, /Arriva presto/);
  assert.equal(await page.locator('[data-us-setting="plus"] .us-setting-main small').innerText(), 'In arrivo · avvisatemi');
  assert.doesNotMatch(text, /gennaio/, 'no month written by hand: the sale date may move');
  // The privacy page promises the waitlist can be left from here (07/12/2026).
  const sheet = page.locator('#usPlusSheet');
  assert.equal(await sheet.locator('[data-us-plus-act="unwait"]').isVisible(), false);
  await sheet.locator('[data-us-plus-act="waitlist"]').click();
  await sheet.locator('[data-us-plus-act="unwait"]').waitFor({ state: 'visible' });
  await sheet.locator('[data-us-plus-act="unwait"]').click();
  await sheet.locator('[data-us-plus-act="waitlist"]').waitFor({ state: 'visible' });
  assert.deepEqual(await page.evaluate(() => window.__QA.waitlist), [true, false]);
  assert.equal(await sheet.locator('.us-plus-joined').isVisible(), false);
  assert.deepEqual(errors, []);
  await ctx.close();

  ({ page, ctx, errors } = await plusPage({ active: true, mine: true, by: 'Francesco', source: 'revenuecat', status: 'active', expires_at: '2028-01-07T10:00:00Z' }));
  await page.evaluate(() => window.UsPlus.openScreen());
  await page.locator('#usPlusSheet .us-plus-card').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await shot(page, 'schermata-attivo');
  text = await page.locator('#usPlusSheet').innerText();
  assert.match(text, /US Plus attivo/);
  assert.match(text, /Si rinnova il 7 gennaio 2028/);
  assert.match(text, /Gestisci abbonamento/);
  assert.doesNotMatch(text, /Avvisatemi/);
  assert.equal(await page.locator('[data-us-setting="plus"] .us-setting-value').innerText(), 'Attivo');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('l’archivio delle domande: gratis la lista, con Plus le risposte e «Rispondi anche adesso»', { skip: !require('./helpers/oggi-browser').loadChromium() && 'Playwright unavailable' }, async () => {
  let { page, ctx, errors } = await plusPage();
  await page.evaluate(() => window.UsPlus.openArchive());
  await page.locator('.us-plus-arch-item').first().waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  await shot(page, 'archivio-gratis');
  let text = await page.locator('#usPlusSheet').innerText();
  assert.match(text, /Cosa ti ha fatto ridere ieri\?/);
  assert.match(text, /Avete risposto tutti e due/);
  assert.match(text, /Ha risposto Beatrice/);
  assert.match(text, /Con US Plus rileggete le vostre risposte · in arrivo/);
  assert.doesNotMatch(text, /Il gatto|Rispondi anche adesso/);
  await ctx.close();

  ({ page, ctx, errors } = await plusPage({ active: true, mine: false, by: 'Beatrice' }));
  await page.evaluate(() => window.UsPlus.openArchive());
  await page.locator('.us-plus-arch-item').first().waitFor({ state: 'visible' });
  text = await page.locator('#usPlusSheet').innerText();
  assert.match(text, /Il gatto/);
  assert.match(text, /La risposta di Beatrice si legge dopo la tua/);
  await page.locator('[data-us-plus-arch="answer"]').click();
  await page.locator('.us-plus-arch-form textarea').fill('Al mare');
  await shot(page, 'archivio-plus');
  await page.locator('[data-us-plus-arch="save"]').click();
  await page.waitForTimeout(300);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('la domanda di oggi porta all’archivio', { skip: !require('./helpers/oggi-browser').loadChromium() && 'Playwright unavailable' }, async () => {
  const { page, ctx, errors } = await plusPage();
  await page.evaluate(() => document.querySelector('[data-us-plus-archive]').click());
  await page.locator('#usPlusSheet.open .us-plus-arch-list').waitFor({ state: 'visible' });
  assert.deepEqual(errors, []);
  await ctx.close();
});
