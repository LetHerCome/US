/* Toccatevi (founder, 13/12/2026): «se io tocco quel punto inizia a vibrare il
   mio telefono ma pure il suo, anche se lei sta facendo altro… a quel punto lei
   capisce che deve mettere il dito lì sopra e ci sta questo tocco insieme».

   A long press on the lunetta (the island with the two of you) opens a dark page.
   Put a finger on it: the other phone feels it. In US, a call on the couple's
   channel (a banner and a beat); not in US, one push (at most one every 10
   minutes, the server keeps the same limit), whose phone beats like a heart.
   With both fingers down, the phones beat faster as the two points come close;
   when they meet, the heartbeat together and a heart. Nothing is saved: the
   points travel only on the couple's private channel (play-us.js sendCouple).
   The vibration follows the user's own switch (UsFeedback). */
(() => {
  'use strict';
  const w = window, d = document;
  if (!d || w.UsToccatevi) return;

  const HOLD_MS = 550, SEND_MS = 110, KEEP_MS = 400, STALE_MS = 900, MEET = 0.1, CALL_MS = 10 * 60 * 1000, BANNER_MS = 25000;
  const me = () => w.usProfile?.id || null;
  const paired = () => Boolean(w.usProfile?.couple_id && me());
  const partnerName = () => { try { const n = w.UsIdentity?.current?.()?.partnerName; return n && n !== 'La tua persona' ? n : 'la tua persona'; } catch (_) { return 'la tua persona'; } };
  const PN = () => { const n = partnerName(); return n.charAt(0).toUpperCase() + n.slice(1); };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const myRole = () => (w.usProfile?.role === 'beatrice' ? 'beatrice' : 'francesco');
  const otherRole = () => (myRole() === 'beatrice' ? 'francesco' : 'beatrice');
  const character = (role, size, reaction) => { try { return w.UsPersonaggi?.character?.(role, { size, mood: '', thing: '', ...(reaction ? { reaction } : {}) }) || ''; } catch (_) { return ''; } };
  const feedback = (k) => { try { w.UsFeedback?.[k]?.(); } catch (_) {} };
  const send = (k, extra = {}) => { try { return Boolean(w.UsPlayUs?.sendCouple?.('touch', { k, ...extra })); } catch (_) { return false; } };
  const partnerHere = () => { try { return Boolean(w.UsPlayUs?.state?.()?.partnerOnline); } catch (_) { return false; } };
  const clamp = (v) => Math.min(1, Math.max(0, Number(v) || 0));

  let root = null, pad = null, mine = null, theirs = null, theirsAt = 0, lastSend = 0, keepTimer = 0, pulseTimer = 0;
  let met = false, calledAt = 0, holdTimer = 0, swallow = false, holdFrom = null, banner = null, bannerTimer = 0;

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
    root.className = 'us-toccatevi';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Toccatevi');
    root.innerHTML = `<header class="us-toccatevi-head"><span class="us-toccatevi-duo" data-toccatevi-duo aria-hidden="true"></span>`
      + `<h2 class="us-toccatevi-title">Toccatevi</h2><p class="us-toccatevi-status" data-toccatevi-status aria-live="polite"></p>`
      + `<button type="button" class="us-toccatevi-close" data-toccatevi-close aria-label="Chiudi">✕</button></header>`
      + `<div class="us-toccatevi-pad" data-toccatevi-pad><span class="us-toccatevi-dot is-mine" data-toccatevi-mine hidden></span>`
      + `<span class="us-toccatevi-dot is-theirs" data-toccatevi-theirs hidden></span><span class="us-toccatevi-heart" aria-hidden="true">♡</span>`
      + `<p class="us-toccatevi-hint">Metti il dito sullo schermo. Quando i vostri punti si trovano, i telefoni battono insieme.</p></div>`;
    d.body.appendChild(root);
    pad = root.querySelector('[data-toccatevi-pad]');
    pad.addEventListener('pointerdown', down);
    pad.addEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, up);
    root.querySelector('[data-toccatevi-close]').addEventListener('click', close);
  }

  function paintDuo() {
    const duo = root?.querySelector('[data-toccatevi-duo]');
    if (!duo) return;
    const reaction = met ? 'cuore' : '';
    duo.innerHTML = character(myRole(), 54, reaction) + character(otherRole(), 54, reaction);
  }
  function paintStatus() {
    const el = root?.querySelector('[data-toccatevi-status]');
    if (!el) return;
    const dist = distance();
    el.textContent = met ? 'Vi state toccando ♡'
      : dist !== null ? `${PN()} ha il dito sullo schermo: cercatevi`
        : partnerHere() ? `${PN()} è in US: sente che la cerchi`
          : `Ho mandato a ${partnerName()} un tocco: quando apre, vi trovate qui`;
  }
  function place(el, point) {
    if (!el) return;
    el.hidden = !point;
    if (point) { el.style.left = `${(point.x * 100).toFixed(2)}%`; el.style.top = `${(point.y * 100).toFixed(2)}%`; }
  }
  function paint() {
    if (!root) return;
    place(root.querySelector('[data-toccatevi-mine]'), mine);
    place(root.querySelector('[data-toccatevi-theirs]'), theirs && Date.now() - theirsAt <= STALE_MS ? theirs : null);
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
  function down(event) {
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
    mine = point(event);
    share(false);
    paint();
    meetNow();
  }
  function up() {
    if (!mine) return;
    mine = null;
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
  function call() {
    send('call');
    if (partnerHere() || Date.now() - calledAt < CALL_MS) return;
    calledAt = Date.now();
    try { w.sendWebPushEvent?.('touch')?.catch?.(() => {}); } catch (_) {}
  }
  function hideBanner() { clearTimeout(bannerTimer); banner?.remove(); banner = null; }
  function showBanner() {
    if (isOpen() || !paired()) return;
    if (!banner) {
      banner = d.createElement('div');
      banner.className = 'us-toccatevi-call';
      banner.setAttribute('role', 'alertdialog');
      banner.setAttribute('aria-label', 'Toccatevi');
      banner.innerHTML = `<span class="us-toccatevi-call-char" aria-hidden="true">${character(otherRole(), 40, 'cuore')}</span>`
        + `<span class="us-toccatevi-call-text"><b>${esc(PN())} ti sta toccando</b><span>Metti il dito qui ♡</span></span>`
        + `<button type="button" class="us-toccatevi-call-go" data-toccatevi-answer>Tocca</button>`;
      banner.addEventListener('click', (event) => { event.stopPropagation(); hideBanner(); open({ called: true }); });
      d.body.appendChild(banner);
      feedback('attention');
    }
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(hideBanner, BANNER_MS);
  }

  // The partner's messages (play-us.js, the couple's channel).
  function onTouch(payload) {
    const k = payload?.k;
    if (k === 'call' || (k === 'move' && !isOpen())) { if (isOpen()) paint(); else showBanner(); return; }
    if (!isOpen()) return;
    if (k === 'move') {
      const fresh = !theirs || Date.now() - theirsAt > STALE_MS;
      theirs = { x: clamp(payload.x), y: clamp(payload.y) };
      theirsAt = Date.now();
      if (fresh) feedback('tap');
      paint();
      if (mine && fresh) pulse(); else meetNow();
    } else if (k === 'up' || k === 'bye') {
      theirs = null;
      if (met) { met = false; paintDuo(); }
      paint();
    }
  }

  function open({ called = false } = {}) {
    if (!paired()) return false;
    hideBanner();
    if (!root) build();
    if (root.hidden) {
      root.hidden = false;
      d.body.dataset.usToccatevi = 'open';
      met = false;
      paintDuo();
      root.querySelector('[data-toccatevi-close]')?.focus?.({ preventScroll: true });
    }
    // Opened from their call: they are already there; say hello on the channel only.
    if (called) send('call'); else call();
    paint();
    return true;
  }
  function close() {
    if (!root || root.hidden) return;
    up();
    send('bye');
    clearTimeout(pulseTimer);
    clearInterval(keepTimer);
    theirs = null;
    met = false;
    root.hidden = true;
    delete d.body.dataset.usToccatevi;
  }

  // ------------------------------------------------------------- the lunetta
  // A long press on the island opens Toccatevi; the click after it is not a tap.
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
    if (holdFrom && Math.hypot(event.clientX - holdFrom.x, event.clientY - holdFrom.y) > 12) { clearTimeout(holdTimer); holdFrom = null; }
  }, true);
  for (const type of ['pointerup', 'pointercancel']) d.addEventListener(type, () => { clearTimeout(holdTimer); holdFrom = null; }, true);
  d.addEventListener('click', (event) => {
    if (!swallow || !onIsola(event.target)) return;
    swallow = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  d.addEventListener('contextmenu', (event) => { if (onIsola(event.target)) event.preventDefault(); }, true);
  d.addEventListener('keydown', (event) => { if (event.key === 'Escape' && isOpen()) close(); });
  // Gone from US: the finger is gone too.
  d.addEventListener('visibilitychange', () => { if (d.hidden && isOpen()) { up(); send('bye'); } });
  w.addEventListener('us-identity-change', () => { close(); hideBanner(); });

  w.UsToccatevi = Object.freeze({ open, close, isOpen, onTouch, interval, MEET, HOLD_MS });
})();
