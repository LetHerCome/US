// Correzioni della 1.7.2 «primo giorno» (22/12/2026, docs/audit/2026-12-22-opus/BUG.md):
// ora e batteria leggibili, Oggi senza foto, frase onesta di Plus, conteggio dei
// ricordi, «Come stai» con Esc, guardaroba, inglese. App vera col finto Supabase.
// Saltato senza Playwright (PLAYWRIGHT_NODE_MODULES lo trova).
const assert = require('node:assert/strict');
const test = require('node:test');
const { start, pageFor } = require('./helpers/countdown-browser');

const skip = !require('./helpers/oggi-browser').loadChromium() && 'Playwright unavailable';
let h = null;
test.before(async () => { if (!skip) h = await start(); });
test.after(async () => { await h?.close(); });

// The phone's shell with only SystemBars: what the app asks of it is kept.
const shell = (platform) => {
  window.__bars = [];
  window.UsCapacitorRuntime = {
    isNativePlatform: () => true, getPlatform: () => platform, isPluginAvailable: (n) => n === 'SystemBars',
    registerPlugin: () => ({ setStyle: async (o) => { window.__bars.push(o); } }),
  };
};
const clock = (page, style) => page.waitForFunction((s) => window.__bars.filter((o) => o.bar === 'StatusBar').at(-1)?.style === s, style, { timeout: 5000 });

for (const platform of ['android', 'ios']) {
  test(`${platform}: in Giorno ora e batteria scure sulla carta, chiare su foto e in Notte`, { skip }, async () => {
    const { page, ctx, errors } = await pageFor(h);
    await ctx.addInitScript(shell, platform);
    await page.evaluate(() => localStorage.setItem('us:aspetto:v1', 'giorno'));
    await page.reload();
    await page.waitForFunction(() => document.getElementById('homeHero').classList.contains('has-home-photo'));
    await clock(page, 'DARK');
    for (const name of ['bond', 'moments', 'quiz', 'settings']) {
      await page.evaluate((n) => window.go(n), name);
      await clock(page, 'LIGHT');
      await page.evaluate(() => window.go('home'));
      await clock(page, 'DARK');
    }
    await page.evaluate(() => crossfadeHomePhoto('')); // eslint-disable-line no-undef
    await clock(page, 'LIGHT');
    await page.evaluate(() => window.UsAspetto.set('notte'));
    await clock(page, 'DARK');
    // iOS has one style whatever the bar named: the gesture bar would repaint the clock.
    const gesture = await page.evaluate(() => window.__bars.some((o) => o.bar === 'NavigationBar'));
    assert.equal(gesture, platform === 'android');
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test('Oggi senza foto, di giorno: nessun velo scuro e parole d’inchiostro', { skip }, async () => {
  const { page, ctx, errors } = await pageFor(h);
  await page.evaluate(() => { window.UsAspetto.set('giorno'); crossfadeHomePhoto(''); }); // eslint-disable-line no-undef
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.home-photo-shade')).opacity === '0');
  const seen = await page.evaluate(() => ({
    stain: getComputedStyle(document.querySelector('#homeHero .us-countdown-display'), '::before').display,
    number: getComputedStyle(document.querySelector('#homeHero .us-cd-number')).color,
  }));
  assert.deepEqual(seen, { stain: 'none', number: 'rgb(35, 27, 29)' });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('US Plus: promette gratis solo ciò che non avrà un limite, e «PLUS» si legge solo se si compra', { skip }, async () => {
  const { page, ctx, errors } = await pageFor(h);
  for (const reason of ['plus', 'foto', 'lasciato']) {
    await page.evaluate((r) => window.UsPlus.openSheet(r), reason);
    const text = await page.locator('#usPlusSheet').innerText();
    assert.doesNotMatch(text, /Quello che usate oggi/);
    assert.equal(text.match(/gratis, per sempre/g)?.length, 1, 'said once');
  }
  assert.equal(await page.locator('.us-plus-primary').evaluate((b) => getComputedStyle(b).color), 'rgb(26, 16, 32)');
  assert.equal(await page.locator('[data-us-plus-archive] i').evaluate((i) => i.hidden), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Ricordi non dice «Nessun ricordo» finché non ha letto; Esc chiude Come stai', { skip }, async () => {
  const { page, ctx, errors } = await pageFor(h);
  await page.evaluate(() => window.go('moments'));
  await page.waitForFunction(() => document.getElementById('usMomentsTotal')?.textContent === '1 ricordo');
  const count = (loaded) => page.evaluate(async (l) => {
    const grid = document.getElementById('momentsGrid');
    if (l) grid.dataset.loaded = '1'; else delete grid.dataset.loaded;
    grid.innerHTML = '<div></div>';
    await new Promise((r) => setTimeout(r, 50));
    return document.getElementById('usMomentsTotal').textContent;
  }, loaded);
  assert.equal(await count(false), '');
  assert.equal(await count(true), 'Nessun ricordo');
  await page.evaluate(() => { window.go('home'); window.UsMemberStatus.open(); });
  await page.waitForFunction(() => document.getElementById('usStatusSheet')?.classList.contains('open'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('usStatusSheet').classList.contains('open'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

// La tavola «Il primo giorno» (approvata il 22/12/2026): il personaggio da sbloccare.
const noAvatar = (page) => page.evaluate(async () => {
  const qa = window.__QA, me = () => qa.tables.profiles.find((p) => p.id === qa.me);
  window.__saved = [];
  qa.rpc.set_my_avatar = async (a) => { window.__saved.push(a.p_avatar); me().character_avatar = a.p_avatar; return { data: {}, error: null }; };
  for (const p of qa.tables.profiles) p.character_avatar = p.id === qa.me ? null : { face: 'lui_deciso', hair: 'corti_lui', hairColor: 'nero', skin: 'latte' };
  await window.UsCoupleContext.hydrate();
  crossfadeHomePhoto(''); // eslint-disable-line no-undef
});

test('senza avatar si è un personaggio da sbloccare: «Più tardi» non salva niente, «Da zero» sì, e si vede sbloccare', { skip }, async () => {
  const { page, ctx, errors } = await pageFor(h);
  await noAvatar(page);
  const say = () => page.evaluate(() => [document.getElementById('homeEmptySay').textContent, document.getElementById('homeEmptyAction').innerText.trim(), document.querySelectorAll('#homeEmptyDuo .us-mistero').length]);
  await page.waitForFunction(() => document.querySelectorAll('#homeEmptyDuo svg').length === 2);
  assert.deepEqual(await say(), ['Francesco, il tuo personaggio è da sbloccare', 'Crea il tuo avatar', 1]);
  assert.equal(await page.evaluate(() => window.UsPersonaggi.liveConfig('francesco')), null, 'never a face chosen for you in the scenes');
  await page.click('#homeEmptyAction');
  assert.deepEqual(await page.locator('.us-ave-card b').allTextContents(), ['Lui', 'Lei', 'Da zero']);
  await page.click('[data-ave-later]');
  assert.deepEqual(await page.evaluate(() => window.__saved), []);
  await page.waitForFunction(() => !document.getElementById('usAvatarEditor'));
  await page.click('#homeEmptyAction');
  await page.click('[data-ave-gender="zero"]');
  await page.click('[data-ave-go]');
  await page.click('[data-ave-save]');
  await page.waitForFunction(() => document.getElementById('homeEmptyAction').dataset.go === 'foto');
  // The «?» spins in its place, then the face stays.
  await page.waitForFunction(() => JSON.parse(localStorage.getItem(`us:da-sbloccare:v1:${window.usProfile.id}`)).length === 0);
  await page.waitForFunction(() => { const f = [...document.querySelectorAll('#homeEmptyDuo svg:first-child > *')]; return f.length > 1 && f.every((n) => n.style.visibility !== 'hidden'); });
  assert.deepEqual(await say(), ['La vostra prima foto prende il nostro posto', 'Aggiungi la prima foto', 0]);
  assert.equal((await page.evaluate(() => window.__saved)).length, 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Oggi senza foto: i due avatar non toccano né il conto né la domanda, su ogni telefono', { skip }, async () => {
  const { page, ctx, errors } = await pageFor(h);
  await noAvatar(page);
  for (const [width, height] of [[390, 844], [412, 915], [375, 667], [360, 640], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    const m = await page.evaluate(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(); return { cd: r('usCountdownDisplay').bottom, top: r('homeEmptyState').top, bottom: r('homeEmptyState').bottom, dock: r('usOggiDock').top, go: r('homeEmptyAction').height }; });
    assert.ok(m.top >= m.cd && m.bottom <= m.dock && m.go >= 44, `${width}x${height}: ${JSON.stringify(m)}`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

// La lunetta (founder, 22/12/2026: «il logo di US nella lunetta mi piace di più», «i due colori divisi
// non mi piacciono per niente»): chiusa è il logo, voi due uscite solo quando si apre.
test('la lunetta: chiusa è il logo, al tocco uscite voi due su un fondo solo', { skip }, async () => {
  const { page, ctx, errors } = await pageFor(h, { at: '2026-12-14T12:00:00+01:00', ricordaHour: 23 });
  await page.waitForFunction(() => window.USProgression?.getState?.()?.level && !document.getElementById('usIsola').hidden);
  await page.evaluate(() => window.UsAngolo.isola(false));
  await page.waitForTimeout(700);
  const look = () => page.evaluate(() => {
    const R = (e) => e.getBoundingClientRect(), isola = document.getElementById('usIsola'), b = R(isola), logo = document.querySelector('.us-top-brand'), art = R(logo.firstElementChild);
    return { w: Math.round(b.width), h: Math.round(b.height), logo: Number(getComputedStyle(logo).opacity), art: [Math.round(art.width), Math.round(art.height)], same: Math.abs(art.left - b.left) < 1 && Math.abs(art.top - b.top) < 1,
      heads: [...document.querySelectorAll('#usIsola .us-char')].filter((c) => { const r = R(c); return r.top < b.bottom - 4 && r.left >= b.left && r.right <= b.right; }).length,
      split: getComputedStyle(document.querySelector('.us-isola-window')).backgroundImage, live: document.querySelectorAll('bot-avatar').length };
  });
  assert.deepEqual(await look(), { w: 76, h: 46, logo: 1, art: [76, 46], same: true, heads: 0, split: 'none', live: 0 });
  await page.click('#usIsola');
  await page.waitForFunction(() => document.getElementById('usIsola').getAttribute('aria-expanded') === 'true');
  await page.waitForTimeout(900);
  const open = await look();
  assert.deepEqual([open.w, open.logo, open.heads, open.split], [236, 0, 2, 'none']);
  // Not two yet: the logo alone, in the same capsule.
  await page.evaluate(async () => { window.__QA.tables.profiles = window.__QA.tables.profiles.filter((p) => p.id === window.__QA.me); await window.UsCoupleContext.hydrate(); });
  await page.waitForFunction(() => document.getElementById('usIsola').hidden && getComputedStyle(document.querySelector('.us-top-brand')).opacity === '1');
  assert.deepEqual(errors, []);
  await ctx.close();
});
