// M10A/M10B — Oggi reads top-down (personal priority → today's Calendar →
// Daily Question → passive widgets) and the Daily Question card is a compact
// entry point whose state comes only from get_or_create_daily_question +
// get_daily_state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const html = read('index.html');
const css = read('styles.css');
const app = read('app.js');
const hero = html.match(/<section class="hero home-hero-only" id="homeHero"[\s\S]*?<\/section>/)?.[0] || '';

function installCard() {
  const source = app.slice(app.indexOf('let usTodayPriorityRefreshId=0;'), app.indexOf('function localDateISO()'));
  const card = { hidden: true, innerHTML: '', dataset: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
  const window = { usProfile: { role: 'francesco' }, usBondProfiles: [] };
  const context = vm.createContext({
    console, Promise, window,
    document: { getElementById: (id) => (id === 'usDailyRitual' ? card : null) },
    escapeHtml: (v) => String(v).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])),
    partnerFromProfiles: () => null,
  });
  vm.runInContext(source, context);
  return { api: window.UsDailyRitual, card };
}
const question = { id: 'q-1', question: 'Cosa ti farebbe partire bene questa settimana?', question_date: '2026-10-05' };

test('M10A follow-up → redesign D9: Oggi keeps the Domanda di oggi outside the retired Calendar/Daily stack', () => {
  const stack = hero.match(/<div class="us-oggi-stack" id="usOggiStack">[\s\S]*?\n {6}<\/div>/)?.[0] || '';
  assert.ok(stack, 'legacy Oggi stack remains mounted for existing authorities');
  for (const gone of ['id="usTodayPriorityRegion"', 'id="pushOptInCard"']) assert.equal(hero.indexOf(gone), -1, `${gone}: no cards of suggestions on Oggi (D9)`);
  for (const legacy of ['id="usOggiCalendarWidget"', 'id="usDailyRevealLink"']) assert.ok(stack.indexOf(legacy) >= 0, `${legacy} remains mounted for its authority`);
  for (const passive of ['id="distanceWidget"', 'id="homeEmptyState"', 'id="usDailyRitual"']) {
    assert.equal(stack.indexOf(passive), -1, `${passive} is not in the retired stack`);
  }
  assert.match(css, /#home #usOggiStack\{height:0!important;[^}]*visibility:hidden!important;[^}]*pointer-events:none!important\}/);
  // Redesign D9: one dock above the nav — the caption, the row, then the Domanda di oggi.
  const dock = hero.match(/<div class="us-oggi-dock[^"]*" id="usOggiDock">[\s\S]*?\n {6}<\/div>/)?.[0] || '';
  const order = ['id="usOggiCaption"', 'id="usOggiRow"', 'id="usDailyRitual"'].map((id) => dock.indexOf(id));
  assert.ok(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])), `dock order ${order}`);
  assert.ok(hero.indexOf('id="usOggiDock"') < hero.indexOf('id="usOggiStack"'));
  const dcOggi = read('dc-oggi.css');
  // Founder 25/11/2026: Maudit is gone, so the column sits down near the nav (above the heart).
  assert.match(dcOggi, /#home \.us-oggi-dock\{[\s\S]*?position:fixed;[\s\S]*?bottom:calc\(var\(--us-safe-bottom\) \+ var\(--us-nav-height\) \+ 44px\);/, 'down near the nav');
  assert.doesNotMatch(dcOggi, /usPetLayer/);
  assert.equal((html.match(/id="usOggiCalendarWidget"/g) || []).length, 1);
  assert.match(app, /const fact=await window\.getOggiCalendarInsightSource\?\.\(\);/);
  assert.match(app, /target\.closest\('\.us-oggi-dock,\.us-oggi-stack,/);
  assert.match(app, /const fadeTargets=\[document\.getElementById\('usOggiCalendarWidget'\),document\.getElementById\('usDailyRitual'\)/);
});

test('M10A: gli impegni del Calendario sono informazione, mai attenzione animata', () => {
  const render = app.slice(app.indexOf('function renderOggiCalendarWidget'), app.indexOf("document.getElementById('usOggiCalendarWidget')?.addEventListener"));
  assert.doesNotMatch(render, /us-attention-orbit|usAttention|data-us-attention/);
  assert.doesNotMatch(hero.match(/id="usOggiCalendarWidget"[^>]*>/)[0], /us-attention-orbit|data-us-attention/);
});

// 1.0 (O1): one name, "La domanda di oggi"; "Aspetta te" when the other already
// answered; after my answer the card waits; both answered without the reveal
// state loaded → no card (the "Risposte pronte" notice speaks for the day).
test('1.0 O1: stati della card — da rispondere, Aspetta te, in attesa, errore; entrambi senza meta nessuna card', () => {
  const { api } = installCard();
  const m = (state) => api.viewModel({ question, state, partnerName: 'Beatrice' });
  const a = m({ my_answer: null, partner_has_answer: false, both_answered: false });
  assert.deepEqual({ state: a.state, kicker: a.kicker, cta: a.cta, meta: a.meta }, { state: 'answer', kicker: 'La domanda di oggi', cta: 'Rispondi', meta: 'Una domanda, due risposte' });
  const a2 = m({ my_answer: null, partner_has_answer: true, both_answered: false });
  assert.deepEqual({ state: a2.state, kicker: a2.kicker, cta: a2.cta, meta: a2.meta }, { state: 'invited', kicker: 'Aspetta te', cta: 'Rispondi', meta: 'Beatrice ha già risposto · tocca a te' });
  const w = m({ my_answer: 'Mia', partner_has_answer: false, both_answered: false });
  assert.deepEqual({ state: w.state, kicker: w.kicker, cta: w.cta, meta: w.meta, attention: w.attention }, { state: 'waiting', kicker: 'La domanda di oggi', cta: 'Apri', meta: 'Hai risposto · aspettiamo Beatrice', attention: false });
  assert.equal(m({ my_answer: 'Mia', partner_has_answer: true, both_answered: true, partner_answer: 'Sua' }), null);
  const d = api.viewModel({ status: 'error' });
  assert.deepEqual({ state: d.state, cta: d.cta }, { state: 'error', cta: 'Riprova' });
});

test('1.0: la card contiene kicker, domanda, una riga di stato e il bottone — niente risposte', () => {
  const { api, card } = installCard();
  const secret = 'RISPOSTA-PARTNER';
  for (const state of [
    { my_answer: null, partner_has_answer: false, both_answered: false },
    { my_answer: null, partner_has_answer: true, both_answered: false, partner_answer: secret },
  ]) {
    api.render(api.viewModel({ question, state, partnerName: 'Beatrice' }));
    const text = card.innerHTML.replace(/<[^>]+>/g, '|').split('|').filter(Boolean);
    assert.equal(text.length, 4, `kicker + question + state + CTA: ${text.join(' / ')}`);
    assert.equal(text[0], state.partner_has_answer ? 'Aspetta te' : 'La domanda di oggi');
    assert.equal(text[1], question.question);
    assert.equal(text[3], 'Rispondi');
    assert.doesNotMatch(card.innerHTML + JSON.stringify(card.attrs), new RegExp(secret));
  }
  assert.doesNotMatch(app, /Rispondete entrambi, poi scopritevi|Aspettiamo \$\{name\}|ti aspetta`,cta/);
  assert.match(css, /\.us-daily-ritual-question\{[^}]*-webkit-line-clamp:2/);
});

test('M10B: un errore non mostra mai una risposta finta o modificabile', () => {
  const { api, card } = installCard();
  api.render(api.viewModel({ status: 'error' }));
  assert.equal(card.dataset.state, 'error');
  assert.doesNotMatch(card.innerHTML, /<textarea|<input|contenteditable/);
  assert.match(card.innerHTML, /Riprova/);
});

test('M10A: invito empty-state e opt-in notifiche non si sovrappongono alla colonna Oggi', () => {
  // The empty state is placed in the free band under the countdown (1.0: visible without a photo)
  // and above the dock, and sheds its secondary lines when short.
  const layout = app.slice(app.indexOf('function layoutOggiEmptyState'), app.indexOf("if(typeof ResizeObserver==='function')"));
  assert.match(layout, /stack\.getBoundingClientRect\(\)/);
  assert.match(layout, /\['usCountdownDisplay','usCountdownEntry'\]/);
  assert.match(layout, /\['distanceWidget','usOggiDock'\]/);
  // 1.7.2: the two avatars shrink with the band, then only the button stays.
  assert.match(layout, /setProperty\('--duo'/);
  assert.match(layout, /classList\.add\('is-tiny'\)/);
  assert.match(app, /new ResizeObserver\(\(\)=>layoutOggiEmptyState\(\)\)/);
  assert.match(css, /\.home-empty-state\.is-tiny [^{]*\{display:none\}/);
  // Ti penso lives in the top shell; the opt-in only needs to clear the ambient distance capsule.
  assert.match(read('identity.css'), /#home \.push-optin-card\{bottom:calc\(var\(--us-nav-height\) \+ var\(--us-safe-bottom\) \+ 70px\)!important\}/);
});
