/* US Plus nell'app (founder, 02/12/2026; tavola «US Plus» approvata,
   docs/product/2026-12-02-us-plus.md §4 e §8, ramo 4).
   - Lo stato viene da get_plus_v2(): Plus attivo, chi paga, dove si vende,
     ogni quota. Il server resta l'unica autorità: qui si dipinge e basta.
   - Due modi: «in arrivo» (nessun prezzo, «Avvisatemi quando arriva») e «in
     vendita» (prezzi e prova), solo dove Plus si vende su questa piattaforma
     e c'è il codice degli acquisti (window.UsPlusPurchase, ramo 5).
   - Una riga, sempre, dove la quota finisce; il foglio solo da un'azione
     contro una quota e con le regole del §4.1 (funzioni pure, sotto).
   - Nessuna push per vendere, nessun conto alla rovescia, nessuno sconto. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.UsPlus = api;
})(typeof window !== 'undefined' ? window : null, function (w) {
  'use strict';

  const ZONE = 'Europe/Rome';
  const DAY_MS = 86400000;
  // §4.1, decise il 02/12/2026.
  const RULES = Object.freeze({ perDay: 1, perWeek: 3, firstWeekDays: 7, notNowDays: 7, quietFrom: 23, quietTo: 7, afterGestureMs: 10 * 60000 });
  // Tavola approvata (§6.4): i contatori compaiono da qui in su.
  const COUNTER_FROM = Object.freeze({ lasciato: 7, foto: 35 });
  const DOWN = new Set(['giu', 'malato', 'stanco']);
  const PRICE = Object.freeze({ annual: '24,99 €', monthly: '4,99 €', trialDays: 7 });

  // ---- Funzioni pure ------------------------------------------------------

  const romeParts = (now) => {
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' })
        .formatToParts(new Date(now)).map((x) => [x.type, x.value]));
      return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
    } catch (_) {
      const d = new Date(now);
      return { day: d.toISOString().slice(0, 10), hour: d.getHours() };
    }
  };

  // Il foglio può salire da solo dopo un'azione contro una quota?
  // Risponde { ok, why }: why dice la prima regola che lo ferma.
  function canAutoSheet(o = {}) {
    const now = Number(o.now ?? Date.now());
    if (o.active) return { ok: false, why: 'plus' };
    if (o.waitlisted) return { ok: false, why: 'waitlisted' };
    const arrived = Date.parse(o.arrivedAt || '');
    if (!Number.isFinite(arrived) || now - arrived < RULES.firstWeekDays * DAY_MS) return { ok: false, why: 'first_week' };
    if (o.guidedWeekOpen) return { ok: false, why: 'first_week' };
    if (Number(o.notNowUntil) > now) return { ok: false, why: 'not_now' };
    const hour = romeParts(now).hour;
    if (hour >= RULES.quietFrom || hour < RULES.quietTo) return { ok: false, why: 'night' };
    if (o.inGame) return { ok: false, why: 'in_game' };
    if (DOWN.has(String(o.partnerStatus || ''))) return { ok: false, why: 'partner_down' };
    if (Number(o.lastGestureAt) && now - Number(o.lastGestureAt) < RULES.afterGestureMs) return { ok: false, why: 'after_gesture' };
    const shown = (Array.isArray(o.shown) ? o.shown : []).map(Number).filter((t) => Number.isFinite(t) && t <= now);
    const today = romeParts(now).day;
    if (shown.filter((t) => romeParts(t).day === today).length >= RULES.perDay) return { ok: false, why: 'per_day' };
    if (shown.filter((t) => now - t < 7 * DAY_MS).length >= RULES.perWeek) return { ok: false, why: 'per_week' };
    return { ok: true, why: '' };
  }

  // «in vendita» solo se Plus si vende su questa piattaforma e il codice degli
  // acquisti c'è; altrimenti «in arrivo». Con Plus: «attivo».
  function modeOf(state, platform, purchaseReady) {
    if (state?.active) return 'active';
    const where = platform === 'ios' ? 'ios' : platform === 'android' ? 'android' : '';
    return where && state?.sale?.[where] && purchaseReady ? 'sale' : 'soon';
  }

  // «7 su 10 questo mese», «38 su 40 foto»; vuoto sotto la soglia o con Plus.
  function counterLine(quota, q) {
    if (!q || q.limit == null) return '';
    const used = Math.max(0, Number(q.used) || 0), limit = Number(q.limit) || 0;
    if (!limit || used < (COUNTER_FROM[quota] ?? limit)) return '';
    if (quota === 'lasciato') return `${Math.min(used, limit)} su ${limit} con foto e voce, questo mese`;
    if (quota === 'foto') return `${Math.min(used, limit)} su ${limit} foto`;
    return `${Math.min(used, limit)} su ${limit}`;
  }

  // −58%: how much the year saves on twelve months, from the store's prices.
  const amount = (s) => Number(String(s || '').replace(/[^\d,.]/g, '').replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'));
  function saving(annual, monthly) {
    const a = amount(annual), m = amount(monthly);
    if (!(a > 0) || !(m > 0)) return 0;
    const pct = Math.round((1 - a / (m * 12)) * 100);
    return pct > 0 && pct < 100 ? pct : 0;
  }

  // Gli errori del server che dicono «serve Plus».
  function quotaFromError(error) {
    const msg = String(error?.message || error || '');
    const detail = String(error?.details || error?.detail || '');
    const kv = Object.fromEntries(detail.split(';').map((p) => p.split('=')).filter((p) => p.length === 2));
    if (/plus quota reached/.test(msg)) return { reason: kv.quota || 'quota', limit: Number(kv.limit) || null, resetsOn: kv.resets_on || '' };
    if (/plus required/.test(msg)) return { reason: kv.feature || 'plus', limit: null, resetsOn: '' };
    if (/weekly allowance exhausted/.test(msg)) return { reason: 'gioca', limit: null, resetsOn: (detail.match(/resets_on=([\d-]+)/) || [])[1] || '' };
    if (/played today/.test(msg)) return { reason: 'play_us', limit: null, resetsOn: '' };
    return null;
  }

  // Testi del foglio per ogni quota (§4.2, tavola approvata).
  const CHECKS = ['Gioca senza limite', 'Play Us tre volte al giorno', 'Più di 100 domande in più, e un pacchetto nuovo ogni mese'];
  const COPY = Object.freeze({
    gioca: { title: 'Ancora una partita?', text: 'Con US Plus le partite non finiscono, per tutti e due. Paga una persona, vale per voi due.' },
    vetrina: { title: 'Piccante, Desideri e tanti altri temi', text: 'Più di 100 domande che arrivano solo con US Plus, da giocare in due. Una persona paga, tutti e due giocano.' },
    play_us: { title: 'Rivincita?', text: 'Con US Plus Play Us si gioca fino a tre volte al giorno, e Gioca senza limiti.' },
    bacheca: { title: 'Tenete tutto', text: 'Con US Plus i vostri preferiti non hanno limite: scegliete tutti i ricordi che volete, senza toglierne nessuno.' },
    archivio: { title: 'Le vostre domande, tutte', text: 'Con US Plus rileggete ogni domanda e le vostre risposte, e rispondete a quelle che avete perso.' },
    lasciato: { title: 'Le parole restano sempre libere', text: 'Questo mese hai lasciato 10 cose con foto, voce, video o musica. Con US Plus non c’è limite, per tutti e due. Un biglietto scritto puoi lasciarlo anche adesso.', alt: 'Scrivi un biglietto' },
    foto: { title: 'I vostri ricordi, tutti', text: 'Avete 40 foto nei Ricordi. Con US Plus non c’è limite, per tutti e due; quelle che avete restano sempre vostre.' },
    icone: { title: 'L’icona che volete', text: 'Con US Plus scegliete l’icona di US sul telefono, e i vestiti in più per i vostri avatar.' },
    plus: { title: 'Di più, per voi due', text: 'Una persona paga, vale per tutti e due.' },
  });
  const copyOf = (reason) => COPY[reason] || COPY.plus;

  const UNLOCKS = [
    ['Gioca quanto volete', 'gratis 3 partite al giorno'],
    ['Play Us tre volte al giorno', 'gratis una'],
    ['Più di 100 domande in più', 'e un pacchetto nuovo ogni mese'],
    ['Lasciato per te senza limite', 'gratis 10 al mese con foto, voce, video o musica'],
    ['Foto dei Ricordi senza limite', 'gratis 40 per coppia'],
    ['Preferiti senza limite', 'gratis 12'],
    ['L’archivio delle vostre risposte', 'tutte le domande, rilette quando volete'],
    ['Colori, icone e vestiti in più', 'per i vostri avatar e per l’app'],
  ];
  // Only what no quota will ever touch: photos, Lasciato per te and Gioca have one (22/12/2026).
  const FREE_FOREVER = 'Ti penso, la domanda di oggi, i widget e il calendario restano gratis, per sempre.';
  const ALWAYS_FREE = 'Ti penso, la domanda di oggi, Come stai, i biglietti scritti, il calendario, Noi, i widget, la cosa di oggi, Trovami, i premi e i vostri avatar.';

  const pure = { RULES, COUNTER_FROM, PRICE, COPY, canAutoSheet, modeOf, counterLine, quotaFromError, romeParts, saving };
  if (!w || !w.document) return Object.freeze({ ...pure });

  // ---- Nella pagina ---------------------------------------------------------

  const d = w.document;
  // sb è un globale lessicale di app.js (non window.sb).
  // eslint-disable-next-line no-undef
  const db = () => (typeof sb !== 'undefined' ? sb : (w.sb || null));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const toast = (t) => { try { w.toast?.(t); } catch (_) {} };
  const platform = () => String(w.UsPlatform?.platformName || 'web');
  const uid = () => w.usProfile?.id || '';
  let state = null;
  let loading = null;
  let lastGestureAt = 0;

  const KEY = () => `us:plus:v1:${uid()}`;
  const readLocal = () => { try { return JSON.parse(w.localStorage.getItem(KEY()) || '{}') || {}; } catch (_) { return {}; } };
  const writeLocal = (v) => { try { w.localStorage.setItem(KEY(), JSON.stringify(v)); } catch (_) {} };

  let readAt = 0;
  async function refresh() {
    const client = db();
    const who = uid();
    if (!client || !who) { state = null; return null; }
    if (loading) return loading;
    readAt = Date.now();
    loading = (async () => {
      try {
        const { data, error } = await client.rpc('get_plus_v2');
        if (error) throw error;
        if (uid() !== who) return null;
        state = data && typeof data === 'object' ? data : null;
      } catch (error) {
        // Un server senza get_plus_v2 (prima della migrazione): «in arrivo», senza contatori.
        if (!/get_plus_v2/.test(String(error?.message || ''))) console.warn('[US Plus]', error);
        if (uid() !== who) return null;
        state = state || null;
      } finally { loading = null; }
      try { w.dispatchEvent(new CustomEvent('us:plus-changed', { detail: { state } })); } catch (_) {}
      paintSettingsRow();
      paintSlots();
      paintArchiveEntry();
      return state;
    })();
    return loading;
  }
  const current = () => state;
  const purchaseReady = () => Boolean(w.UsPlusPurchase?.ready?.());
  const mode = () => modeOf(state, platform(), purchaseReady());
  const active = () => Boolean(state?.active);
  const quota = (name) => state?.quotas?.[name] || null;
  const counter = (name) => (state?.quotas_on ? counterLine(name, quota(name)) : '');
  // The quota is over and the server would refuse (quotas on, no Plus): the
  // app says so before uploading. The server stays the authority.
  const atLimit = (name) => {
    const q = quota(name);
    return Boolean(state?.quotas_on && !active() && q && q.limit != null && Number(q.used) >= Number(q.limit));
  };

  // The door to the past questions, under today's: «PLUS» is said only when it
  // can be bought (22/12/2026). Free: the questions and who answered.
  function paintArchiveEntry() {
    const entry = d.querySelector('[data-us-plus-archive]');
    if (!entry) return;
    const sale = !active() && mode() === 'sale';
    const small = entry.querySelector('small'), tag = entry.querySelector('i');
    const text = active() ? 'Le vostre risposte, e quelle perse' : sale ? 'Le risposte, e quelle perse, con US Plus' : 'Giorno per giorno, chi ha risposto';
    if (small && small.textContent !== text) small.textContent = text;
    if (tag) tag.hidden = !sale;
  }

  // ---- Righe ----------------------------------------------------------------

  // Una riga piccola e fissa dove la quota finisce. Toccata apposta, apre
  // sempre il foglio.
  function row(text, reason) {
    if (active()) return '';
    const tail = mode() === 'sale' ? '' : ' · in arrivo';
    return `<button type="button" class="us-plus-row" data-us-plus-open="${esc(reason)}" data-us-feedback="tap">${esc(text)}${esc(tail)}</button>`;
  }

  // ---- Il foglio --------------------------------------------------------------

  function duo(size) {
    const P = w.UsPersonaggi;
    if (!P?.character) return '';
    try { return ['francesco', 'beatrice'].map((r) => P.character(r, { size, reaction: 'cuore' })).join(''); } catch (_) { return ''; }
  }
  function host() {
    let el = d.getElementById('usPlusSheet');
    if (el) return el;
    el = d.createElement('div');
    el.id = 'usPlusSheet';
    el.className = 'us-plus-sheet';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('aria-labelledby', 'usPlusSheetTitle');
    el.addEventListener('click', onSheetClick);
    d.body.appendChild(el);
    return el;
  }
  // The price the store shows (Play and Apple policy), the plan's own when not read yet.
  const priceOf = (plan) => w.UsPlusPurchase?.prices?.()?.[plan] || PRICE[plan];
  function plansHtml() {
    const annual = priceOf('annual'), monthly = priceOf('monthly');
    const each = /€/.test(annual) ? `circa 1 € a testa al mese · ${PRICE.trialDays} giorni gratis` : `${PRICE.trialDays} giorni gratis`;
    const save = saving(annual, monthly);
    return `<div class="us-plus-plans" role="radiogroup" aria-label="Piani">
      <button type="button" role="radio" aria-checked="true" class="us-plus-plan is-on" data-us-plus-plan="annual"><span class="us-plus-plan-dot" aria-hidden="true"></span><span class="us-plus-plan-main"><b>Annuale · ${esc(annual)} l’anno</b><small>${esc(each)}</small></span>${save ? `<span class="us-plus-plan-badge">−${save}%</span>` : ''}</button>
      <button type="button" role="radio" aria-checked="false" class="us-plus-plan" data-us-plus-plan="monthly"><span class="us-plus-plan-dot" aria-hidden="true"></span><span class="us-plus-plan-main"><b>Mensile · ${esc(monthly)} al mese</b></span></button>
    </div>`;
  }
  // Where the payer bought it (the store to manage it in), else this phone's store.
  function storeName() {
    if (state?.source === 'app_store') return 'App Store';
    if (state?.source === 'play') return 'Google Play';
    return platform() === 'ios' ? 'App Store' : 'Google Play';
  }
  function buyCtaText(plan = 'annual') {
    return plan === 'monthly' ? `Attiva a ${priceOf('monthly')}/mese` : `Prova ${PRICE.trialDays} giorni gratis`;
  }
  function legalFineText(plan = 'annual') {
    return plan === 'monthly'
      ? `${priceOf('monthly')} al mese. Disdici quando vuoi da ${storeName()}.`
      : `Poi ${priceOf('annual')} l’anno. Disdici quando vuoi da ${storeName()}.`;
  }
  function legalHtml(plan = 'annual') {
    const suffix = w.UsI18n?.locale === 'en' ? '-en' : '';
    return `<p class="us-plus-fine">${esc(legalFineText(plan))}</p>
      <div class="us-plus-links"><button type="button" data-us-plus-act="restore">Ripristina acquisti</button><a href="https://www.uscouple.app/termini${suffix}" target="_blank" rel="noopener">Termini</a><a href="https://www.uscouple.app/privacy${suffix}" target="_blank" rel="noopener">Privacy</a></div>`;
  }
  let sheetReason = 'plus';
  function sheetHtml(reason) {
    const c = copyOf(reason);
    const sale = mode() === 'sale';
    const lock = c.alt ? `<button type="button" class="us-plus-secondary" data-us-plus-act="alt">${esc(c.alt)}</button>` : `<button type="button" class="us-plus-secondary" data-us-plus-act="later">Non ora</button>`;
    const checks = reason === 'lasciato' || reason === 'foto' || reason === 'archivio' ? '' : `<ul class="us-plus-checks">${CHECKS.map((t) => `<li><span class="us-icon" data-us-icon="check" aria-hidden="true"></span>${esc(t)}</li>`).join('')}</ul>`;
    return `<div class="us-plus-scrim" data-us-plus-act="close"></div>
      <div class="us-plus-panel" data-us-modal-panel>
        <span class="us-plus-handle" aria-hidden="true"></span>
        <button type="button" class="us-plus-x" data-us-plus-act="close" aria-label="Chiudi"><span class="us-icon" data-us-icon="x" aria-hidden="true"></span></button>
        <div class="us-plus-duo" aria-hidden="true">${duo(64)}</div>
        <p class="us-plus-kicker">${sale ? 'US PLUS' : 'US PLUS · IN ARRIVO'}</p>
        <h2 class="us-plus-title" id="usPlusSheetTitle">${esc(c.title)}</h2>
        <p class="us-plus-text">${esc(c.text)}</p>
        ${sale ? plansHtml() : checks}
        ${sale && reason !== 'plus' ? '' : `<p class="us-plus-free">${FREE_FOREVER}</p>`}
        ${sale ? `<button type="button" class="us-plus-primary" data-us-plus-act="buy">${esc(buyCtaText('annual'))}</button>${legalHtml('annual')}`
    : `<button type="button" class="us-plus-primary" data-us-plus-act="waitlist">Avvisatemi quando arriva</button><p class="us-plus-joined" hidden>Ti avviseremo quando arriva ♡</p>`}
        ${lock}
      </div>`;
  }
  function openSheet(reason = 'plus', opts = {}) {
    if (active() && reason !== 'plus') return false;
    sheetReason = reason;
    const el = host();
    el.innerHTML = sheetHtml(reason);
    el.dataset.reason = reason;
    el.dataset.mode = mode();
    w.UsUiFoundation?.cancelSurfaceExit?.(el);
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    if (opts.auto) { const v = readLocal(); v.shown = [...(v.shown || []).slice(-9), Date.now()]; writeLocal(v); }
    setTimeout(() => el.querySelector('.us-plus-primary')?.focus?.({ preventScroll: true }), 60);
    return true;
  }
  let deleteAnswer = null;
  function closeSheet() {
    if (deleteAnswer) { const answer = deleteAnswer; deleteAnswer = null; answer(false); }
    const el = d.getElementById('usPlusSheet');
    if (!el?.classList.contains('open')) return;
    const done = () => { el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); };
    if (w.UsUiFoundation?.exitSurface) w.UsUiFoundation.exitSurface(el, done); else done();
  }
  async function joinWaitlist(button) {
    const client = db();
    if (!client) return;
    button.disabled = true;
    try {
      const { error } = await client.rpc('plus_waitlist', { join: true });
      if (error) throw error;
      const v = readLocal(); v.waitlisted = true; writeLocal(v);
      waitlistShown(button.parentElement, true);
      toast('Ti avviseremo quando arriva ♡');
    } catch (error) {
      console.warn('[US Plus] waitlist', error);
      button.disabled = false;
      toast('Non riesco a salvarlo. Riprova.');
    }
  }
  // «Avvisatemi» or «Ti avviseremo» + «Non avvisarmi più» (the privacy page
  // promises the waitlist can be left from Impostazioni › US Plus).
  function waitlistShown(root, joined) {
    if (!root) return;
    const join = root.querySelector('[data-us-plus-act="waitlist"]');
    if (join) { join.hidden = joined; join.disabled = false; }
    const ok = root.querySelector('.us-plus-joined'); if (ok) ok.hidden = !joined;
    const leave = root.querySelector('[data-us-plus-act="unwait"]'); if (leave) { leave.hidden = !joined; leave.disabled = false; }
  }
  async function leaveWaitlist() {
    const client = db(), root = host();
    const leave = root?.querySelector('[data-us-plus-act="unwait"]');
    if (!client || !leave) return;
    leave.disabled = true;
    try {
      const { error } = await client.rpc('plus_waitlist', { join: false });
      if (error) throw error;
      const v = readLocal(); v.waitlisted = false; writeLocal(v);
      waitlistShown(leave.parentElement, false);
      toast('Non ti avviseremo più');
    } catch (error) {
      console.warn('[US Plus] waitlist', error);
      leave.disabled = false;
      toast('Non riesco a salvarlo. Riprova.');
    }
  }
  function selectedPlan(root) { return root.querySelector('.us-plus-plan.is-on')?.dataset.usPlusPlan || 'annual'; }
  // The store answered: the server learns it from RevenueCat a moment later.
  async function waitActive(tries = 8, gap = 1500) {
    for (let i = 0; i < tries; i += 1) {
      await refresh();
      if (active()) return true;
      await new Promise((r) => setTimeout(r, gap));
    }
    return active();
  }
  let buying = false;
  async function buy(root) {
    if (buying) return;
    const plan = selectedPlan(root);
    if (!purchaseReady()) { toast('Gli acquisti non sono ancora attivi'); return; }
    const button = root?.querySelector?.('[data-us-plus-act="buy"]');
    buying = true; if (button) button.disabled = true;
    try {
      // One subscription per couple: never a second one when the other person already pays.
      await refresh();
      if (active()) { closeSheet(); toast('US Plus è già attivo per voi due ♡'); return; }
      if (!(await w.UsPlusPurchase.buy(plan))) return;
      toast(await waitActive() ? 'US Plus è attivo ♡' : 'Acquisto fatto: US Plus si attiva tra poco');
      if (active()) closeSheet();
    } catch (error) {
      console.warn('[US Plus] buy', error?.code || '');
      toast('L’acquisto non è andato. Non ti è stato addebitato niente.');
    } finally { buying = false; if (button) button.disabled = false; }
  }
  async function restore() {
    if (!w.UsPlusPurchase?.restore) { toast('Gli acquisti non sono ancora attivi'); return; }
    try { await w.UsPlusPurchase.restore(); toast(await waitActive(4) ? 'US Plus è attivo ♡' : 'Nessun acquisto da ripristinare'); }
    catch (error) { console.warn('[US Plus] restore', error?.code || ''); toast('Non riesco a ripristinare adesso. Riprova.'); }
  }
  // Gestisci abbonamento: la pagina dello store (il codice degli acquisti, ramo 5).
  function manage() {
    if (w.UsPlusPurchase?.manage) { w.UsPlusPurchase.manage(); return; }
    const url = platform() === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions';
    try { w.open(url, '_blank', 'noopener'); } catch (_) {}
  }
  function onSheetClick(event) {
    const t = event.target;
    if (onArchiveClick(event)) return;
    const plan = t?.closest?.('[data-us-plus-plan]');
    if (plan) {
      const chosen = plan.dataset.usPlusPlan === 'monthly' ? 'monthly' : 'annual';
      plan.parentElement.querySelectorAll('[data-us-plus-plan]').forEach((b) => { const on = b === plan; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
      const panel = plan.closest('.us-plus-panel');
      const buyBtn = panel?.querySelector?.('[data-us-plus-act="buy"]');
      if (buyBtn) buyBtn.textContent = buyCtaText(chosen);
      const fine = panel?.querySelector?.('.us-plus-fine');
      if (fine) fine.textContent = legalFineText(chosen);
      return;
    }
    const act = t?.closest?.('[data-us-plus-act]')?.dataset.usPlusAct;
    if (!act) return;
    if (act === 'close') closeSheet();
    else if (act === 'later') {
      const v = readLocal(); v.notNow = { ...(v.notNow || {}), [sheetReason]: Date.now() + RULES.notNowDays * DAY_MS }; writeLocal(v);
      closeSheet();
    } else if (act === 'alt') { closeSheet(); try { w.dispatchEvent(new CustomEvent('us:plus-alt', { detail: { reason: sheetReason } })); } catch (_) {} }
    else if (act === 'waitlist') joinWaitlist(t.closest('[data-us-plus-act]'));
    else if (act === 'unwait') leaveWaitlist();
    else if (act === 'buy') buy(t.closest('.us-plus-panel'));
    else if (act === 'restore') restore();
    else if (act === 'manage') manage();
    else if (act === 'delete-go') { const answer = deleteAnswer; deleteAnswer = null; closeSheet(); answer?.(true); }
  }

  // Tavola «Prima di eliminare l'account»: who pays in a store learns that
  // deleting US does not cancel the subscription. true = go on deleting.
  async function beforeDeleteAccount() {
    try { await refresh(); } catch (_) {}
    const pays = state?.active && state?.mine && (state.source === 'play' || state.source === 'app_store') && state.will_renew !== false;
    if (!pays) return true;
    const store = storeName();
    const partner = (() => { try { return w.usIdentity?.()?.partnerName || ''; } catch (_) { return ''; } })();
    const el = host();
    if (deleteAnswer) { deleteAnswer(false); deleteAnswer = null; }
    el.innerHTML = `<div class="us-plus-scrim" data-us-plus-act="close"></div>
      <div class="us-plus-panel is-delete" data-us-modal-panel>
        <span class="us-plus-handle" aria-hidden="true"></span>
        <p class="us-plus-kicker">ACCOUNT</p>
        <h2 class="us-plus-title" id="usPlusSheetTitle">L’abbonamento non si disdice da solo</h2>
        <p class="us-plus-text">Hai US Plus attivo. Se elimini l’account, ${esc(store)} continua a rinnovarlo finché non lo disdici tu. Fallo prima, così non paghi più nulla.</p>
        <p class="us-plus-free">${partner ? `Anche ${esc(partner)} perde US Plus quando l’account sparisce. I suoi ricordi restano suoi.` : 'Anche l’altra persona perde US Plus quando l’account sparisce. I suoi ricordi restano suoi.'}</p>
        <button type="button" class="us-plus-primary" data-us-plus-act="manage">Apri gli abbonamenti di ${esc(store)}</button>
        <button type="button" class="us-plus-secondary" data-us-plus-act="delete-go">Ho capito, continua a eliminare</button>
        <button type="button" class="us-plus-secondary" data-us-plus-act="close">Annulla</button>
      </div>`;
    el.dataset.reason = 'delete';
    w.UsUiFoundation?.cancelSurfaceExit?.(el);
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    return new Promise((resolve) => { deleteAnswer = resolve; });
  }

  // Dopo un'azione contro una quota: il foglio solo se le regole lo
  // permettono; altrimenti resta la riga. Restituisce true se è salito.
  function offer(reason, ctx = {}) {
    const v = readLocal();
    let partnerStatus = '';
    try { partnerStatus = w.UsMemberStatus?.faces?.()?.partner?.status || ''; } catch (_) {}
    let arrivedAt = '';
    try { arrivedAt = w.UsCoupleContext?.snapshot?.()?.couple?.created_at || ''; } catch (_) {}
    const verdict = canAutoSheet({
      now: Date.now(), active: active(), waitlisted: Boolean(v.waitlisted) && mode() !== 'sale',
      arrivedAt, notNowUntil: v.notNow?.[reason], partnerStatus, lastGestureAt,
      inGame: Boolean(ctx.inGame), shown: v.shown || [],
    });
    if (!verdict.ok) return false;
    return openSheet(reason, { auto: true });
  }
  // Un errore del server che chiede Plus: aggiorna lo stato e propone il foglio.
  function handleError(error, ctx = {}) {
    const q = quotaFromError(error);
    if (!q) return false;
    refresh();
    const reason = ctx.reason || q.reason;
    if (!offer(reason, ctx) && !ctx.quiet) toast(reason === 'lasciato' ? 'Questo mese hai finito le 10 cose con foto e voce' : reason === 'foto' ? 'Avete 40 foto: con US Plus non c’è limite' : 'Si sblocca con US Plus');
    return true;
  }
  const noteGesture = () => { lastGestureAt = Date.now(); };

  // ---- Impostazioni: la riga e la schermata intera -----------------------------

  function settingsLine() {
    if (active()) return state?.mine ? ['US Plus attivo', 'Attivo'] : [`US Plus attivo, grazie a ${state?.by || 'l’altra persona'}`, 'Attivo'];
    if (mode() === 'sale') return ['Di più, per voi due', ''];
    return ['In arrivo · avvisatemi', 'In arrivo'];
  }
  function paintSettingsRow() {
    const btn = d.querySelector('[data-us-setting="plus"]');
    if (!btn) return;
    const [small, value] = settingsLine();
    const s = btn.querySelector('.us-setting-main small'); if (s) s.textContent = small;
    const v = btn.querySelector('.us-setting-value'); if (v) v.textContent = value;
  }
  const fmtDate = (iso) => {
    try { return new Intl.DateTimeFormat(w.UsI18n?.tag || 'it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONE }).format(new Date(iso)); } catch (_) { return ''; }
  };
  function activeHtml() {
    if (state?.mine) {
      const until = state.expires_at ? fmtDate(state.expires_at) : '';
      if (state.source === 'beta' || state.source === 'manuale') {
        return `<div class="us-plus-card is-gift"><b>US Plus regalato</b><span>${until ? `fino al ${esc(until)} · ` : ''}grazie per esserci dall’inizio</span></div>`;
      }
      const grace = state.status === 'grace';
      const when = !until ? '' : state.will_renew === false ? `Scade ${globalThis.usIl?.(esc(until),'il')??`il ${esc(until)}`}, poi tutto resta gratis. ` : `Si rinnova ${globalThis.usIl?.(esc(until),'il')??`il ${esc(until)}`}. `;
      return `<div class="us-plus-card"><b>US Plus attivo</b><span>${when}Vale anche per l’altra persona.</span>
        <button type="button" class="us-plus-secondary" data-us-plus-act="manage">Gestisci abbonamento</button></div>
        ${grace ? `<div class="us-plus-card is-warn"><b>Il pagamento non è passato</b><span>US Plus resta attivo ancora qualche giorno. Controlla il metodo di pagamento su ${esc(storeName())}.</span><button type="button" class="us-plus-secondary" data-us-plus-act="manage">Apri ${esc(storeName())}</button></div>` : ''}`;
    }
    return `<div class="us-plus-card"><b>US Plus attivo</b><span>grazie a ${esc(state?.by || 'l’altra persona')}</span></div>`;
  }
  function screenHtml() {
    const sale = mode() === 'sale';
    const list = UNLOCKS.map(([b, s]) => `<li><span class="us-icon" data-us-icon="check" aria-hidden="true"></span><span><b>${esc(b)}</b><small>${esc(s)}</small></span></li>`).join('');
    return `<div class="us-plus-scrim" data-us-plus-act="close"></div>
      <div class="us-plus-panel is-screen" data-us-modal-panel>
        <button type="button" class="us-plus-x" data-us-plus-act="close" aria-label="Chiudi"><span class="us-icon" data-us-icon="x" aria-hidden="true"></span></button>
        <div class="us-plus-duo" aria-hidden="true">${duo(76)}</div>
        <p class="us-plus-kicker">${active() || sale ? 'US PLUS' : 'US PLUS · IN ARRIVO'}</p>
        <h2 class="us-plus-title" id="usPlusSheetTitle">Di più, per voi due</h2>
        <p class="us-plus-text">Una persona paga, vale per tutti e due.</p>
        ${active() ? activeHtml() : ''}
        <h3 class="us-plus-h">Cosa sblocca</h3>
        <ul class="us-plus-unlocks">${list}</ul>
        <div class="us-plus-always"><h3 class="us-plus-h">Sempre gratis</h3><p>${esc(ALWAYS_FREE)}</p></div>
        ${active() ? '' : sale ? `${plansHtml()}<button type="button" class="us-plus-primary" data-us-plus-act="buy">${esc(buyCtaText('annual'))}</button>${legalHtml('annual')}`
    : `<p class="us-plus-free">Arriva presto. Nessun prezzo e nessun acquisto per ora.</p><button type="button" class="us-plus-primary" data-us-plus-act="waitlist">Avvisatemi quando arriva</button><p class="us-plus-joined" hidden>Ti avviseremo quando arriva ♡</p><button type="button" class="us-plus-leave" data-us-plus-act="unwait" hidden>Non avvisarmi più</button>`}
      </div>`;
  }
  async function openScreen() {
    sheetReason = 'plus';
    const el = host();
    el.innerHTML = screenHtml();
    el.dataset.reason = 'screen';
    el.dataset.mode = mode();
    w.UsUiFoundation?.cancelSurfaceExit?.(el);
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    const before = mode() + String(active());
    await refresh();
    if (el.dataset.reason === 'screen' && before !== mode() + String(active())) el.innerHTML = screenHtml();
    if (mode() === 'soon' && db()) {
      try {
        const { data } = await db().rpc('plus_waitlist', { join: null });
        if (data?.joined) waitlistShown(el, true);
      } catch (_) {}
    }
  }

  // ---- L'archivio delle domande (ramo 3, get_question_archive_v1) ----------------
  // Gratis: i giorni passati con la domanda e chi ha risposto. Con Plus: le
  // vostre risposte (quella dell'altra persona solo dopo la propria) e
  // «Rispondi anche adesso» a quelle perse, senza punti.

  let archive = { items: [], next: null, plus: false, loading: false };
  const partnerLabel = () => { try { return w.usIdentity?.()?.partnerName || 'l’altra persona'; } catch (_) { return 'l’altra persona'; } };
  const dayLabel = (iso) => {
    try { return new Intl.DateTimeFormat(w.UsI18n?.tag || 'it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)); } catch (_) { return iso; }
  };
  function whoAnswered(it) {
    if (it.mine && it.partner) return 'Avete risposto tutti e due';
    if (it.mine) return 'Hai risposto tu';
    if (it.partner) return `Ha risposto ${partnerLabel()}`;
    return 'Persa';
  }
  function archiveItemHtml(it) {
    const pn = partnerLabel();
    let body = '';
    if (archive.plus) {
      if (it.my_answer) body += `<p class="us-plus-arch-ans"><b>Tu</b>${esc(it.my_answer)}</p>`;
      if (it.partner_answer) body += `<p class="us-plus-arch-ans"><b>${esc(pn)}</b>${esc(it.partner_answer)}</p>`;
      else if (it.partner && !it.mine) body += `<p class="us-plus-arch-note">La risposta di ${esc(pn)} si legge dopo la tua.</p>`;
      if (it.can_answer) {
        body += `<div class="us-plus-arch-form" hidden><textarea rows="3" maxlength="1000" placeholder="Scrivi…" aria-label="La tua risposta"></textarea><button type="button" class="us-plus-primary" data-us-plus-arch="save">Lascia la risposta</button></div>
          <button type="button" class="us-plus-secondary" data-us-plus-arch="answer">Rispondi anche adesso</button>`;
      }
    }
    return `<li class="us-plus-arch-item" data-question="${esc(it.question_id)}"><small>${esc(dayLabel(it.date))} · ${esc(whoAnswered(it))}</small><b>${esc(it.question)}</b>${body}</li>`;
  }
  function archiveHtml() {
    const list = archive.items.length ? `<ul class="us-plus-arch-list">${archive.items.map(archiveItemHtml).join('')}</ul>`
      : `<p class="us-plus-free">${archive.loading ? 'Carico…' : 'Le domande dei giorni passati arriveranno qui.'}</p>`;
    return `<div class="us-plus-scrim" data-us-plus-act="close"></div>
      <div class="us-plus-panel is-screen is-archive" data-us-modal-panel>
        <button type="button" class="us-plus-x" data-us-plus-act="close" aria-label="Chiudi"><span class="us-icon" data-us-icon="x" aria-hidden="true"></span></button>
        <p class="us-plus-kicker">LE VOSTRE DOMANDE</p>
        <h2 class="us-plus-title" id="usPlusSheetTitle">Le domande dei giorni passati</h2>
        ${archive.plus ? '' : row('Con US Plus rileggete le vostre risposte', 'archivio')}
        ${list}
        ${archive.next ? '<button type="button" class="us-plus-secondary" data-us-plus-arch="more">Mostra i giorni prima</button>' : ''}
      </div>`;
  }
  function paintArchive() {
    const el = d.getElementById('usPlusSheet');
    if (el?.dataset.reason !== 'archive') return;
    const top = el.querySelector('.us-plus-panel')?.scrollTop || 0;
    el.innerHTML = archiveHtml();
    const panel = el.querySelector('.us-plus-panel'); if (panel) panel.scrollTop = top;
  }
  async function loadArchive(before = null) {
    const client = db();
    if (!client || archive.loading) return;
    archive.loading = true;
    try {
      const { data, error } = await client.rpc('get_question_archive_v1', { p_before: before, p_limit: 30 });
      if (error) throw error;
      archive.items = before ? [...archive.items, ...(data?.items || [])] : (data?.items || []);
      archive.next = data?.next_before || null;
      archive.plus = Boolean(data?.plus);
    } catch (error) {
      console.warn('[US Plus] archive', error);
      toast('L’archivio non risponde. Riprova.');
    } finally { archive.loading = false; paintArchive(); }
  }
  async function openArchive() {
    sheetReason = 'archivio';
    const el = host();
    archive = { items: [], next: null, plus: false, loading: true };
    el.dataset.reason = 'archive';
    el.dataset.mode = mode();
    el.innerHTML = archiveHtml();
    w.UsUiFoundation?.cancelSurfaceExit?.(el);
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    archive.loading = false;
    await loadArchive(null);
  }
  async function saveArchiveAnswer(item, button) {
    const client = db();
    const text = item.querySelector('textarea')?.value.trim() || '';
    if (!client || !text) return;
    const qid = item.dataset.question;
    button.disabled = true;
    try {
      const { error } = await client.from('daily_answers').upsert({ question_id: qid, user_id: uid(), couple_id: w.usProfile?.couple_id, answer: text, updated_at: new Date().toISOString() }, { onConflict: 'question_id,user_id' });
      if (error) throw error;
      noteGesture();
      toast('Risposta lasciata ♡');
      await loadArchive(null);
    } catch (error) {
      button.disabled = false;
      if (!handleError(error, { reason: 'archivio' })) { console.warn('[US Plus] archive answer', error); toast('Non riesco a salvarla. Riprova.'); }
    }
  }
  function onArchiveClick(event) {
    const btn = event.target?.closest?.('[data-us-plus-arch]');
    if (!btn) return false;
    const act = btn.dataset.usPlusArch;
    const item = btn.closest('.us-plus-arch-item');
    if (act === 'more') loadArchive(archive.next);
    else if (act === 'answer' && item) { const f = item.querySelector('.us-plus-arch-form'); if (f) { f.hidden = false; btn.hidden = true; f.querySelector('textarea')?.focus?.(); } }
    else if (act === 'save' && item) saveArchiveAnswer(item, btn);
    return true;
  }

  // ---- Ricordi: il contatore delle foto e la riga ----------------------------------
  function paintSlots() {
    const slot = d.getElementById('ricordiPlusLine');
    if (!slot) return;
    const line = counter('foto');
    slot.innerHTML = line ? `<p class="us-plus-counter">${esc(line)}</p>${row('Con US Plus foto senza limite', 'foto')}` : '';
    slot.hidden = !line;
  }

  // ---- Avvio ---------------------------------------------------------------------

  d.addEventListener('click', (event) => {
    if (event.target?.closest?.('[data-us-plus-archive]')) { event.preventDefault(); openArchive(); return; }
    const open = event.target?.closest?.('[data-us-plus-open]');
    if (!open) return;
    event.preventDefault();
    openSheet(open.dataset.usPlusOpen || 'plus');
  });
  d.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeSheet(); });
  w.addEventListener?.('us:status-reply', noteGesture);
  w.addEventListener?.('us-auth-resolved', () => { state = null; refresh(); });
  w.addEventListener?.('us-identity-change', () => { state = null; loading = null; refresh(); });
  // Back in the app: read again only after a real absence (a minute), like Oggi; a quick trip rereads nothing.
  let hiddenAt = 0;
  d.addEventListener('visibilitychange', () => {
    if (d.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt > 60000 && Date.now() - readAt > 60000) refresh();
  });
  // Indietro: navigation.js (livello «plus») chiama closeSheet.

  return Object.freeze({ ...pure, refresh, current, mode, active, quota, counter, atLimit, row, beforeDeleteAccount, openSheet, openScreen, openArchive, closeSheet, offer, handleError, noteGesture, paintSettingsRow });
});
