// US Plus, gli acquisti (02/12/2026, ramo 5 del piano): l'app vera in Chromium
// col finto Supabase e un finto UsPlusPurchase al posto del plugin RevenueCat.
// I prezzi dello store, l'acquisto che aspetta il server, il secondo acquisto
// bloccato nella coppia, «Scade il» e l'avviso prima di eliminare l'account.
// Saltato senza Playwright (PLAYWRIGHT_NODE_MODULES lo trova).
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { start, pageFor } = require('./helpers/countdown-browser');

const SHOTS = process.env.US_PLUS_SHOTS || '';
const skip = !require('./helpers/oggi-browser').loadChromium() && 'Playwright unavailable';
let h = null;
test.before(async () => { h = await start(); });
test.after(async () => { await h?.close(); });

const base = {
  active: false, by: null, mine: false, sale: { android: true, ios: true }, quotas_on: true,
  quotas: { gioca: { used: 3, limit: 3 }, play_us: { used: 1, limit: 1 }, bacheca: { used: 12, limit: 12 },
    lasciato: { used: 8, limit: 10, resets_on: '2027-01-01' }, foto: { used: 38, limit: 40 } },
};

// states: what get_plus_v2 answers, one per call (the last one stays).
async function salePage(states, purchase = {}) {
  const { page, ctx, errors } = await pageFor(h, {});
  await page.evaluate(({ states, purchase }) => {
    const qa = window.__QA;
    qa.plusCalls = 0; qa.bought = []; qa.managed = 0; qa.toasts = [];
    qa.rpc.get_plus_v2 = async () => ({ data: states[Math.min(qa.plusCalls++, states.length - 1)], error: null });
    window.toast = (t) => qa.toasts.push(t);
    window.UsPlatform = { ...window.UsPlatform, platformName: 'android' };
    window.UsPlusPurchase = {
      ready: () => true,
      prices: () => purchase.prices || { annual: '24,99 €', monthly: '4,99 €' },
      buy: async (plan) => { qa.bought.push(plan); if (purchase.fail) throw Object.assign(new Error('x'), { code: 'STORE_PROBLEM' }); return !purchase.cancel; },
      restore: async () => true,
      manage: async () => { qa.managed += 1; },
    };
  }, { states, purchase });
  await page.evaluate(() => window.UsPlus.refresh());
  return { page, ctx, errors };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };

test('in vendita: i prezzi sono quelli dello store e lo sconto viene da lì', { skip }, async () => {
  const { page, ctx, errors } = await salePage([base], { prices: { annual: '29,99 €', monthly: '5,99 €' } });
  assert.equal(await page.evaluate(() => window.UsPlus.mode()), 'sale');
  await page.evaluate(() => window.UsPlus.openSheet('gioca'));
  await page.locator('#usPlusSheet .us-plus-plans').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await shot(page, 'vendita-foglio');
  const text = await page.locator('#usPlusSheet').innerText();
  assert.match(text, /Annuale · 29,99 € l’anno/);
  assert.match(text, /Mensile · 5,99 € al mese/);
  assert.match(text, /−58%/);
  assert.doesNotMatch(text, /24,99/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('comprare: lo store risponde, l’app aspetta il server e chiude il foglio', { skip }, async () => {
  const active = { ...base, active: true, mine: true, by: 'Francesco', source: 'play', status: 'active', expires_at: '2027-12-09T10:00:00Z', will_renew: true };
  // 1ª lettura all'apertura, 2ª prima di comprare (nessuno paga ancora), poi attivo.
  const { page, ctx, errors } = await salePage([base, base, base, active]);
  await page.evaluate(() => window.UsPlus.openSheet('gioca'));
  await page.locator('[data-us-plus-plan="monthly"]').click();
  await page.locator('[data-us-plus-act="buy"]').click();
  await page.waitForFunction(() => window.__QA.toasts.length > 0, null, { timeout: 15000 });
  assert.deepEqual(await page.evaluate(() => window.__QA.bought), ['monthly']);
  assert.deepEqual(await page.evaluate(() => window.__QA.toasts), ['US Plus è attivo ♡']);
  await page.waitForFunction(() => !document.getElementById('usPlusSheet').classList.contains('open'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('un abbonamento per coppia: se l’altra persona paga già, niente secondo acquisto', { skip }, async () => {
  const partnerPays = { ...base, active: true, mine: false, by: 'Beatrice' };
  const { page, ctx, errors } = await salePage([base, partnerPays]);
  await page.evaluate(() => window.UsPlus.openSheet('gioca'));
  await page.locator('[data-us-plus-act="buy"]').click();
  await page.waitForFunction(() => window.__QA.toasts.length > 0);
  assert.deepEqual(await page.evaluate(() => window.__QA.bought), []);
  assert.deepEqual(await page.evaluate(() => window.__QA.toasts), ['US Plus è già attivo per voi due ♡']);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('lo store dice di no: si resta sul foglio con una frase chiara', { skip }, async () => {
  const { page, ctx, errors } = await salePage([base], { fail: true });
  await page.evaluate(() => window.UsPlus.openSheet('gioca'));
  await page.locator('[data-us-plus-act="buy"]').click();
  await page.waitForFunction(() => window.__QA.toasts.length > 0);
  assert.deepEqual(await page.evaluate(() => window.__QA.toasts), ['L’acquisto non è andato. Non ti è stato addebitato niente.']);
  assert.equal(await page.evaluate(() => document.getElementById('usPlusSheet').classList.contains('open')), true);
  assert.equal(await page.locator('[data-us-plus-act="buy"]').isDisabled(), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('disdetto: la scheda dice «Scade il» e che poi tutto resta gratis', { skip }, async () => {
  const ending = { ...base, active: true, mine: true, by: 'Francesco', source: 'play', status: 'active', expires_at: '2027-01-07T10:00:00Z', will_renew: false };
  const { page, ctx, errors } = await salePage([ending]);
  await page.evaluate(() => window.UsPlus.openScreen());
  await page.locator('#usPlusSheet .us-plus-card').waitFor({ state: 'visible' });
  const text = await page.locator('#usPlusSheet').innerText();
  assert.match(text, /Scade il 7 gennaio 2027, poi tutto resta gratis/);
  assert.doesNotMatch(text, /Si rinnova/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('prima di eliminare l’account: chi paga su Play legge l’avviso; Annulla ferma, «Ho capito» prosegue', { skip }, async () => {
  const pays = { ...base, active: true, mine: true, by: 'Francesco', source: 'play', status: 'active', expires_at: '2027-12-09T10:00:00Z', will_renew: true };
  const { page, ctx, errors } = await salePage([pays]);
  await page.evaluate(() => { window.__QA.answer = window.UsPlus.beforeDeleteAccount().then((v) => { window.__QA.answered = v; }); });
  const sheet = page.locator('#usPlusSheet .is-delete');
  await sheet.waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await shot(page, 'elimina-account');
  const text = await sheet.innerText();
  assert.match(text, /L’abbonamento non si disdice da solo/);
  assert.match(text, /Google Play continua a rinnovarlo finché non lo disdici tu/);
  await sheet.locator('[data-us-plus-act="manage"]').click();
  assert.equal(await page.evaluate(() => window.__QA.managed), 1);
  await page.locator('#usPlusSheet .is-delete [data-us-plus-act="close"]').click();
  await page.waitForFunction(() => window.__QA.answered === false);

  await page.evaluate(() => { window.__QA.answered = undefined; window.UsPlus.beforeDeleteAccount().then((v) => { window.__QA.answered = v; }); });
  await page.locator('#usPlusSheet .is-delete [data-us-plus-act="delete-go"]').click();
  await page.waitForFunction(() => window.__QA.answered === true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('prima di eliminare l’account: senza abbonamento che si rinnova nessun avviso', { skip }, async () => {
  const partnerPays = { ...base, active: true, mine: false, by: 'Beatrice', source: 'play' };
  const { page, ctx, errors } = await salePage([partnerPays]);
  assert.equal(await page.evaluate(() => window.UsPlus.beforeDeleteAccount()), true);
  assert.equal(await page.evaluate(() => document.getElementById('usPlusSheet')?.classList.contains('open') || false), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});
