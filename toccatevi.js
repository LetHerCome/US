/* Trovami (founder, 13/12/2026; first named Toccatevi): «se io tocco quel punto
   inizia a vibrare il mio telefono ma pure il suo, anche se lei sta facendo
   altro… a quel punto lei capisce che deve mettere il dito lì sopra e ci sta
   questo tocco insieme». Tavola approved on 13/12:
   https://claude.ai/artifact/U4939LiV2YvR7dyqkyjoPV

   Hold the heart of Ti penso in the bar (or the lunetta): a ring fills around it
   (from 150 ms, full at 0.65 s) and Trovami opens. A quick tap stays a Ti penso
   and taps in a row still add up: a hold never sends a Ti penso, a burst of taps
   never opens Trovami. Opening rings the other phone: a «call» on the couple's
   channel; if the other app does not answer «here» within 1.5 s, the push too
   (its phone vibrates for 30 s like a call). At most one ring a minute and five
   every ten minutes, as the server keeps them. Put a finger on the dark page:
   the other phone feels it; with both fingers down, the phones beat faster as
   the two points come close; when they meet, the screen warms, the heart beats,
   the phones beat together and the two characters kiss. Nothing is saved: the
   points travel only on the couple's private channel (play-us.js sendCouple).
   The vibration follows the user's own switch (UsFeedback). Once in a while your
   character says, above the heart, how it works (us-ricorda.js, kind trovami). */
(() => {
  'use strict';
  const w = window, d = document;
  if (!d || w.UsToccatevi) return;

  const HOLD_MS = 550, SEND_MS = 110, KEEP_MS = 400, STALE_MS = 900, MEET = 0.1, BANNER_MS = 25000;
  // The heart: the ring shows after 150 ms and is full at 650 ms; taps closer than 1.15 s are a burst (app.js US_THINK_COMBO_MS).
  const HEART_WAIT = 150, HEART_FILL = 500, BURST_MS = 1150, MOVE_PX = 12;
  // The ring: «here» within 1.5 s or the push; no answer after 30 s; one a minute, five every ten minutes.
  const ACK_MS = 1500, RING_MS = 30000, RECALL_MS = 60 * 1000, WINDOW_MS = 10 * 60 * 1000, MAX_RINGS = 5;
  const me = () => w.usProfile?.id || null;
  const paired = () => Boolean(w.usProfile?.couple_id && me());
  const partnerName = () => { try { const n = w.UsIdentity?.current?.()?.partnerName; return n && n !== 'La tua persona' ? n : 'la tua persona'; } catch (_) { return 'la tua persona'; } };
  const PN = () => { const n = partnerName(); return n.charAt(0).toUpperCase() + n.slice(1); };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = (s) => (typeof w.usT === 'function' ? w.usT(s) : s);
  const myRole = () => (w.usProfile?.role === 'beatrice' ? 'beatrice' : 'francesco');
  const otherRole = () => (myRole() === 'beatrice' ? 'francesco' : 'beatrice');
  const character = (role, size, opts = {}) => { try { return w.UsPersonaggi?.character?.(role, { size, mood: '', thing: '', ...opts }) || ''; } catch (_) { return ''; } };
  // On the iPhone the feedback ticks are too faint for Trovami (founder, 15/12/2026: «la
  // vibrazione non va» on TestFlight): there each beat is a real vibration, in ms; a pause
  // (a negative number) between two vibrations makes the heartbeat. Android keeps its own.
  const IOS_BEATS = { tap: [60], action: [100], success: [120, -140, 120], attention: [200] };
  let beatTimers = [];
  const iosBeat = (k) => {
    const beats = IOS_BEATS[k], buzz = w.UsFeedback?.buzz;
    if (!beats || w.UsPlatform?.platformName !== 'ios' || typeof buzz !== 'function') return false;
    beatTimers.forEach(clearTimeout); beatTimers = [];
    let at = 0;
    for (const ms of beats) {
      if (ms < 0) { at += -ms; continue; }
      if (!at) buzz.call(w.UsFeedback, ms);
      else beatTimers.push(setTimeout(() => { if (isOpen() || banner) buzz.call(w.UsFeedback, ms); }, at));
      at += ms;
    }
    return true;
  };
  const feedback = (k) => { try { if (!iosBeat(k)) w.UsFeedback?.[k]?.(); } catch (_) {} };
  const send = (k, extra = {}) => { try { return Boolean(w.UsPlayUs?.sendCouple?.('touch', { k, ...extra })); } catch (_) { return false; } };
  const clamp = (v) => Math.min(1, Math.max(0, Number(v) || 0));
  const reduced = () => Boolean(w.UsUiFoundation?.isReducedMotion?.()) || Boolean(w.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const store = (k, v) => { try { if (v === undefined) return w.localStorage?.getItem(k); w.localStorage?.setItem(k, v); } catch (_) { return null; } return null; };
  const USED = () => `us:trovami:used:v1:${me() || ''}`;
  const romeDay = () => { try { return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' }); } catch (_) { return new Date().toISOString().slice(0, 10); } };

  let root = null, pad = null, mine = null, theirs = null, theirsAt = 0, lastSend = 0, keepTimer = 0, pulseTimer = 0;
  let met = false, holdTimer = 0, swallow = false, holdFrom = null, banner = null, bannerTimer = 0, bannerBeat = 0;
  // The call: who rang, whether the other app said «here», whether the push left, whether they came.
  let ring = null, ackTimer = 0, quietTimer = 0, rings = [], theirOpen = false, wait = '', mineCall = false;
  // I closed Trovami: their finger still moving is not a new call (only open or call is).
  let iLeft = false;

  const isOpen = () => Boolean(root && !root.hidden);

  // The distance between the two points, 0 (together) … about 1.4 (opposite corners); null: not both down.
  function distance() {
    if (!mine || !theirs || Date.now() - theirsAt > STALE_MS) return null;
    return Math.hypot(mine.x - theirs.x, mine.y - theirs.y);
  }
  // Far: a beat every ~0.9 s; close: every ~0.16 s.
  const interval = (dist) => Math.round(160 + Math.min(1, dist / 0.9) * 740);

  function build() {
    root = d.createElement('section');
    root.id = 'usToccatevi';
    // Over a modal it must still take the finger: not frozen with the page under it.
    root.setAttribute('data-us-ambient', '');
    root.className = 'us-toccatevi';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Trovami');
    root.innerHTML = `<header class="us-toccatevi-head"><span class="us-toccatevi-duo" data-toccatevi-duo aria-hidden="true"></span>`
      + `<h2 class="us-toccatevi-title">Trovami</h2><p class="us-toccatevi-status" data-toccatevi-status aria-live="polite"></p>`
      + `<p class="us-toccatevi-sub" data-toccatevi-sub></p>`
      + `<button type="button" class="us-toccatevi-again" data-toccatevi-again hidden>Richiama</button>`
      + `<button type="button" class="us-toccatevi-close" data-toccatevi-close aria-label="Chiudi">✕</button></header>`
      + `<div class="us-toccatevi-pad" data-toccatevi-pad><span class="us-toccatevi-waves" aria-hidden="true"><i></i><i></i><i></i></span>`
      + `<span class="us-toccatevi-dot is-mine" data-toccatevi-mine hidden></span>`
      + `<span class="us-toccatevi-dot is-theirs" data-toccatevi-theirs hidden></span><span class="us-toccatevi-heart" aria-hidden="true">♥</span>`
      + `<span class="us-toccatevi-kiss" data-toccatevi-kiss aria-hidden="true"></span>`
      + `<p class="us-toccatevi-hint">Metti il dito sullo schermo. Quando i vostri punti si trovano, i telefoni battono insieme.</p></div>`;
    d.body.appendChild(root);
    pad = root.querySelector('[data-toccatevi-pad]');
    pad.addEventListener('pointerdown', down);
    pad.addEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, up);
    root.querySelector('[data-toccatevi-close]').addEventListener('click', close);
    root.querySelector('[data-toccatevi-again]').addEventListener('click', () => { feedback('action'); call(); });
  }

  function paintDuo() {
    const duo = root?.querySelector('[data-toccatevi-duo]');
    if (!duo) return;
    const opts = met ? { reaction: 'cuore' } : {};
    duo.innerHTML = character(myRole(), 54, opts) + character(otherRole(), 54, opts);
    // The meeting: the two characters kiss at the bottom of the page.
    const kiss = root.querySelector('[data-toccatevi-kiss]');
    if (kiss) kiss.innerHTML = met ? character(myRole(), 76, { expr: 'bacio' }) + character(otherRole(), 76, { expr: 'bacio', look: [-0.4, 0] }) : '';
  }
  function status() {
    const dist = distance();
    if (met) return { text: 'Vi siete trovati ♡' };
    if (dist !== null) return { text: `${PN()} ha il dito sullo schermo: cercatevi` };
    if (theirOpen) return { text: mineCall ? `${PN()} ha aperto US: mettete il dito` : `${PN()} ti cerca: metti il dito` };
    if (wait) return { text: wait === 'many' ? 'Hai chiamato tante volte: riprova tra qualche minuto' : 'Puoi richiamare tra un minuto', again: true };
    if (!ring) return { text: `${PN()} ha chiuso Trovami`, again: true };
    if (ring.quiet) return { text: `${PN()} ora non risponde`, again: true };
    return { text: `Sto chiamando ${partnerName()}…`, sub: ring.pushed ? 'Il suo telefono vibra per 30 secondi' : ring.acked ? 'È in US: lo vede adesso' : '' };
  }
  function paintStatus() {
    if (!root) return;
    const s = status();
    const el = root.querySelector('[data-toccatevi-status]'), sub = root.querySelector('[data-toccatevi-sub]'), again = root.querySelector('[data-toccatevi-again]');
    if (el) el.textContent = t(s.text);
    if (sub) { sub.textContent = s.sub ? t(s.sub) : ''; sub.hidden = !s.sub; }
    if (again) again.hidden = !s.again;
    root.classList.toggle('is-calling', Boolean(ring && !ring.quiet && !theirOpen && !met));
  }
  function place(el, point) {
    if (!el) return;
    el.hidden = !point;
    if (point) { el.style.left = `${(point.x * 100).toFixed(2)}%`; el.style.top = `${(point.y * 100).toFixed(2)}%`; }
  }
  function paint() {
    if (!root) return;
    place(root.querySelector('[data-toccatevi-mine]'), mine);
    const alive = theirs && Date.now() - theirsAt <= STALE_MS;
    place(root.querySelector('[data-toccatevi-theirs]'), alive ? theirs : null);
    clearTimeout(staleTimer);
    if (alive && isOpen()) {
      staleTimer = setTimeout(() => { if (isOpen()) paint(); }, Math.max(80, STALE_MS - (Date.now() - theirsAt) + 40));
    }
    const dist = distance();
    root.style.setProperty('--us-toccatevi-near', dist === null ? '0' : (1 - Math.min(1, dist / 0.9)).toFixed(2));
    root.classList.toggle('is-met', met);
    paintStatus();
  }

  // ------------------------------------------------------------- my finger
  function point(event) {
    const r = pad.getBoundingClientRect();
    return { x: clamp((event.clientX - r.left) / (r.width || 1)), y: clamp((event.clientY - r.top) / (r.height || 1)) };
  }
  let minePointerId = null, staleTimer = 0;
  function down(event) {
    if (mine && minePointerId !== null && event.pointerId !== minePointerId) return;
    minePointerId = event.pointerId ?? null;
    try { pad.setPointerCapture?.(event.pointerId); } catch (_) {}
    event.preventDefault?.();
    mine = point(event);
    feedback('tap');
    share(true);
    clearInterval(keepTimer);
    // A still finger still says it is there.
    keepTimer = setInterval(() => share(true), KEEP_MS);
    paint();
    pulse();
  }
  function move(event) {
    if (!mine) return;
    if (minePointerId !== null && event.pointerId !== undefined && event.pointerId !== minePointerId) return;
    mine = point(event);
    share(false);
    paint();
    meetNow();
  }
  function up(event) {
    if (!mine) return;
    if (event && minePointerId !== null && event.pointerId !== undefined && event.pointerId !== minePointerId) return;
    mine = null;
    minePointerId = null;
    clearInterval(keepTimer);
    send('up');
    met = false;
    paintDuo();
    paint();
  }
  function share(force) {
    const now = Date.now();
    if (!mine || (!force && now - lastSend < SEND_MS)) return;
    lastSend = now;
    send('move', { x: Number(mine.x.toFixed(3)), y: Number(mine.y.toFixed(3)) });
  }

  // ------------------------------------------------------------- the beat
  // Meeting or parting is felt at once, not at the next beat.
  function meetNow() {
    const dist = distance();
    if (mine && dist !== null && (dist < MEET) !== met) pulse();
  }
  function pulse() {
    clearTimeout(pulseTimer);
    if (!isOpen() || !mine) return;
    const dist = distance();
    if (dist === null) { if (met) { met = false; paintDuo(); } paint(); pulseTimer = setTimeout(pulse, 300); return; }
    if (dist < MEET) {
      if (!met) { met = true; paintDuo(); paint(); }
      // The heartbeat together: two beats, then a rest.
      feedback('success');
      pulseTimer = setTimeout(pulse, 900);
      return;
    }
    if (met) { met = false; paintDuo(); }
    paint();
    feedback(dist < 0.3 ? 'action' : 'tap');
    pulseTimer = setTimeout(pulse, interval(dist));
  }

  // ------------------------------------------------------------- the call
  // May this phone ring the other one now? The server keeps the same limits.
  function canRing(now = Date.now()) {
    rings = rings.filter((at) => now - at < WINDOW_MS);
    if (rings.length && now - rings[rings.length - 1] < RECALL_MS) return 'minute';
    return rings.length >= MAX_RINGS ? 'many' : '';
  }
  function push() {
    try {
      Promise.resolve(w.sendWebPushEvent?.('touch')).then((r) => {
        // The server said no (the minute or the ten minutes): the page says so.
        if (r && (r.reason === 'too-many' || r.deduplicated) && ring) { wait = r.reason === 'too-many' ? 'many' : 'minute'; ring.pushed = false; paintStatus(); }
      }, () => {});
    } catch (_) {}
  }
  function call() {
    const now = Date.now();
    const limit = canRing(now);
    if (limit) { wait = limit; paintStatus(); return false; }
    wait = '';
    rings.push(now);
    const id = `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    ring = { id, at: now, acked: false, pushed: false, quiet: false };
    theirOpen = false;
    send('call', { id });
    clearTimeout(ackTimer); clearTimeout(quietTimer);
    // No «here» from the other app within 1.5 s: it is not really there, the push rings it.
    ackTimer = setTimeout(() => { if (ring?.id === id && !ring.acked && !theirOpen) { ring.pushed = true; push(); paintStatus(); } }, ACK_MS);
    quietTimer = setTimeout(() => { if (ring?.id === id && !theirOpen) { ring.quiet = true; paintStatus(); } }, RING_MS);
    paintStatus();
    return true;
  }
  function hideBanner() { clearTimeout(bannerTimer); clearInterval(bannerBeat); banner?.remove(); banner = null; }
  function showBanner() {
    if (isOpen() || !paired()) return;
    if (!banner) {
      banner = d.createElement('div');
      banner.className = 'us-toccatevi-call';
      banner.setAttribute('data-us-ambient', '');
      banner.setAttribute('role', 'alertdialog');
      banner.setAttribute('aria-label', 'Trovami');
      banner.innerHTML = `<span class="us-toccatevi-call-char" aria-hidden="true">${character(otherRole(), 40, { reaction: 'cuore' })}</span>`
        + `<span class="us-toccatevi-call-text"><b>${esc(t(`${PN()} ti cerca`))}</b><span>${esc(t('Metti il dito qui ♡'))}</span></span>`
        + `<button type="button" class="us-toccatevi-call-go" data-toccatevi-answer>${esc(t('Eccomi'))}</button>`;
      banner.addEventListener('click', (event) => { event.stopPropagation(); hideBanner(); open({ called: true }); });
      d.body.appendChild(banner);
      // It beats like a heart while it is there (the user's own vibration switch).
      feedback('attention');
      bannerBeat = setInterval(() => { if (!d.hidden) feedback('attention'); }, 1300);
    }
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(hideBanner, BANNER_MS);
  }

  // The partner's messages (play-us.js, the couple's channel).
  function onTouch(payload) {
    const k = payload?.k;
    if (k === 'call') {
      // «here»: this app is open and saw it, so the other one does not need the push.
      if (!d.hidden) send('here', { id: payload.id || '' });
      iLeft = false;
      if (isOpen()) { theirOpen = true; paint(); } else showBanner();
      return;
    }
    if (k === 'here') {
      if (ring && (!payload.id || payload.id === ring.id)) { ring.acked = true; clearTimeout(ackTimer); paintStatus(); }
      return;
    }
    if (!isOpen()) {
      if (k === 'open') iLeft = false;
      if (k === 'open' || (k === 'move' && !iLeft)) showBanner();
      return;
    }
    if (k === 'open') { theirOpen = true; clearTimeout(quietTimer); if (ring) ring.quiet = false; paint(); return; }
    if (k === 'move') {
      theirOpen = true;
      const fresh = !theirs || Date.now() - theirsAt > STALE_MS;
      theirs = { x: clamp(payload.x), y: clamp(payload.y) };
      theirsAt = Date.now();
      if (fresh) feedback('tap');
      paint();
      if (mine && fresh) pulse(); else meetNow();
    } else if (k === 'up') {
      theirs = null;
      if (met) { met = false; paintDuo(); }
      paint();
    } else if (k === 'bye') {
      theirs = null; theirOpen = false; ring = null;
      if (met) { met = false; paintDuo(); }
      paint();
    }
  }

  function open({ called = false } = {}) {
    if (!paired()) return false;
    hideBanner();
    hideTip();
    if (!root) build();
    const was = isOpen();
    iLeft = false;
    if (!was) {
      root.hidden = false;
      d.body.dataset.usToccatevi = 'open';
      met = false; wait = ''; theirs = null;
      paintDuo();
      root.querySelector('[data-toccatevi-close]')?.focus?.({ preventScroll: true });
    }
    // Opened from their call: they are already there, it says so on the channel only.
    if (called) { ring = null; theirOpen = true; mineCall = false; send('open'); }
    else if (!was) { mineCall = true; store(USED(), romeDay()); call(); }
    paint();
    return true;
  }
  function close() {
    if (!root || root.hidden) return;
    up();
    send('bye');
    clearTimeout(pulseTimer); clearTimeout(ackTimer); clearTimeout(quietTimer);
    clearInterval(keepTimer);
    theirs = null; ring = null; theirOpen = false; wait = '';
    met = false; iLeft = true;
    root.hidden = true;
    delete d.body.dataset.usToccatevi;
  }

  // ------------------------------------------------------------- the lunetta
  // A long press on the island opens Trovami; the click after it is not a tap.
  const onIsola = (target) => target?.closest?.('button[data-us-isola]');
  d.addEventListener('pointerdown', (event) => {
    const button = onIsola(event.target);
    if (!button || button.hidden || !paired()) return;
    clearTimeout(holdTimer);
    swallow = false;
    holdFrom = { x: event.clientX, y: event.clientY };
    holdTimer = setTimeout(() => {
      holdFrom = null;
      swallow = true;
      setTimeout(() => { swallow = false; }, 1500);
      feedback('action');
      open();
    }, HOLD_MS);
  }, true);
  d.addEventListener('pointermove', (event) => {
    if (holdFrom && Math.hypot(event.clientX - holdFrom.x, event.clientY - holdFrom.y) > MOVE_PX) { clearTimeout(holdTimer); holdFrom = null; }
  }, true);
  for (const type of ['pointerup', 'pointercancel']) d.addEventListener(type, () => { clearTimeout(holdTimer); holdFrom = null; }, true);
  d.addEventListener('click', (event) => {
    if (!swallow || !onIsola(event.target)) return;
    swallow = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  d.addEventListener('contextmenu', (event) => { if (onIsola(event.target) || onHeart(event.target)) event.preventDefault(); }, true);

  // ------------------------------------------------------------- the heart of Ti penso
  // Hold it: after 150 ms a ring fills around it with «Trovami» above (small
  // vibration), full at 0.65 s it opens Trovami (strong vibration) and the
  // click after it is swallowed, so a hold never sends a Ti penso. A finger
  // that moves more than 12 px lets go. In a burst (a tap less than 1.15 s
  // ago) the ring never starts: taps in a row never open Trovami, and a
  // press held that long in a burst is not a tap either.
  const onHeart = (target) => target?.closest?.('#thinkButton');
  let heart = null, heartSwallow = false, heartSwallowTimer = 0, lastHeartTap = 0;
  function heartRing(btn, ms) {
    const el = d.createElement('span');
    el.className = 'us-trovami-hold';
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--us-trovami-fill', `${ms}ms`);
    el.innerHTML = '<svg viewBox="0 0 64 64" focusable="false"><circle cx="32" cy="32" r="29" pathLength="100"/></svg>'
      + `<span class="us-trovami-pill"><span>${esc(t('Trovami'))}</span></span>`;
    btn.appendChild(el);
    return el;
  }
  function cancelHeart() {
    if (!heart) return;
    clearTimeout(heart.wait); clearTimeout(heart.timer);
    heart.ring?.remove();
    heart = null;
  }
  d.addEventListener('pointerdown', (event) => {
    const btn = onHeart(event.target);
    heartSwallow = false;
    cancelHeart();
    if (!btn || btn.hidden || btn.disabled || !paired()) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const h = { btn, from: { x: event.clientX, y: event.clientY }, ring: null };
    // In a burst a press held as long as a hold counts for nothing: no Ti penso, no Trovami.
    if (Date.now() - lastHeartTap < BURST_MS) { h.timer = setTimeout(() => { heartSwallow = true; }, HEART_WAIT + HEART_FILL); heart = h; return; }
    h.wait = setTimeout(() => { h.ring = heartRing(btn, HEART_FILL); feedback('tap'); }, HEART_WAIT);
    h.timer = setTimeout(() => {
      cancelHeart();
      heartSwallow = true;
      clearTimeout(heartSwallowTimer);
      heartSwallowTimer = setTimeout(() => { heartSwallow = false; }, 1500);
      feedback('success');
      open();
    }, HEART_WAIT + HEART_FILL);
    heart = h;
  }, true);
  d.addEventListener('pointermove', (event) => {
    if (heart && Math.hypot(event.clientX - heart.from.x, event.clientY - heart.from.y) > MOVE_PX) cancelHeart();
  }, true);
  for (const type of ['pointerup', 'pointercancel']) d.addEventListener(type, cancelHeart, true);
  d.addEventListener('click', (event) => {
    if (!onHeart(event.target)) return;
    if (heartSwallow) {
      heartSwallow = false;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    lastHeartTap = Date.now();
  }, true);
  // TalkBack and VoiceOver: a button of its own, right after the heart, that only they see.
  function wireA11y() {
    const btn = d.getElementById('thinkButton');
    if (!btn || d.getElementById('usTrovamiA11y')) return;
    btn.setAttribute('aria-description', t('Tieni premuto per Trovami'));
    const a = d.createElement('button');
    a.type = 'button';
    a.id = 'usTrovamiA11y';
    a.className = 'us-trovami-a11y';
    a.textContent = t('Trovami');
    a.hidden = btn.hidden;
    a.addEventListener('click', () => open());
    btn.after(a);
    if (typeof w.MutationObserver === 'function') new w.MutationObserver(() => { a.hidden = btn.hidden; }).observe(btn, { attributes: true, attributeFilter: ['hidden'] });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', wireA11y, { once: true }); else wireA11y();

  // ------------------------------------------------------------- the reminder
  // Your character above the heart (us-ricorda.js decides when, kind trovami):
  // a tap is «Prova» (the ring fills once, nothing rings), a hold «Non dirmelo più».
  let tip = null, tipTimer = 0, tipHold = 0, tipHeld = false;
  function hideTip() { clearTimeout(tipTimer); clearTimeout(tipHold); tip?.remove(); tip = null; }
  // Held: it fades but stays under the finger a moment, so the click after the hold lands on it and does nothing.
  function held() { const el = tip; tip = null; clearTimeout(tipTimer); if (!el) return; el.style.opacity = '0'; setTimeout(() => el.remove(), 600); }
  function ricorda({ text, onTap, onHold, ms = 9000 } = {}) {
    const btn = d.getElementById('thinkButton');
    if (!text || !btn || btn.hidden || !paired() || isOpen()) return false;
    const r = btn.getBoundingClientRect();
    if (!r.width) return false;
    hideTip();
    tip = d.createElement('div');
    tip.className = 'us-trovami-tip';
    tip.setAttribute('role', 'status');
    tip.innerHTML = `<span class="us-trovami-tip-char" aria-hidden="true">${character(myRole(), 34)}</span>`
      + `<span class="us-trovami-tip-text">${esc(text)}</span><button type="button" class="us-trovami-tip-go" data-trovami-prova>${esc(t('Prova'))}</button>`;
    tip.style.setProperty('--us-trovami-x', `${Math.round(r.left + r.width / 2)}px`);
    tip.style.setProperty('--us-trovami-bottom', `${Math.round((w.innerHeight || 0) - r.top + 12)}px`);
    tip.addEventListener('pointerdown', () => { tipHeld = false; clearTimeout(tipHold); tipHold = setTimeout(() => { tipHeld = true; held(); onHold?.(); }, HOLD_MS); });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) tip.addEventListener(type, () => clearTimeout(tipHold));
    tip.addEventListener('click', (event) => { event.stopPropagation(); if (tipHeld) { tipHeld = false; return; } hideTip(); (onTap || prova)(); });
    d.body.appendChild(tip);
    tipTimer = setTimeout(hideTip, ms);
    return true;
  }
  // «Prova»: the heart fills its ring once and beats, without ringing anyone.
  function prova() {
    const btn = d.getElementById('thinkButton');
    if (!btn || btn.hidden) return false;
    const el = heartRing(btn, reduced() ? 1 : HEART_FILL);
    feedback('tap');
    setTimeout(() => { el.classList.add('is-full'); feedback('success'); }, reduced() ? 1 : HEART_FILL);
    setTimeout(() => el.remove(), (reduced() ? 1 : HEART_FILL) + 900);
    return true;
  }

  d.addEventListener('keydown', (event) => { if (event.key === 'Escape' && isOpen()) close(); });
  // Gone from US: the finger is gone too.
  d.addEventListener('visibilitychange', () => {
    if (d.hidden && isOpen()) {
      clearTimeout(ackTimer); clearTimeout(quietTimer); clearTimeout(staleTimer);
      ring = false;
      up(); send('bye');
    }
    // Back in US with Trovami still open: say so again, or the other one thinks it closed.
    else if (!d.hidden && isOpen()) send('open');
    if (d.hidden) hideTip();
  });
  w.addEventListener('us-identity-change', () => { close(); hideBanner(); hideTip(); });

  const api = Object.freeze({
    open, close, isOpen, onTouch, interval, canRing, ricorda, prova,
    usedDay: () => store(USED()) || '',
    MEET, HOLD_MS, HEART_WAIT, HEART_FILL, BURST_MS, ACK_MS, RING_MS
  });
  w.UsToccatevi = api;
  w.UsTrovami = api;
})();
