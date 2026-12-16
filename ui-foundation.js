(function initUsUiFoundation(globalScope, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
    return;
  }
  globalScope.UsUiFoundation = api;
  api.install(globalScope.document, globalScope);
  if (!globalScope.UsFeedback) globalScope.UsFeedback = api.createFeedback(globalScope);
})(typeof window !== 'undefined' ? window : globalThis, function createUsUiFoundation() {
  'use strict';

  let activeMotion = {
    isReducedMotion: () => false,
    onChange: () => () => {}
  };
  let activeSurfaceMotion = {
    cancelExit: () => {},
    exit: (_root, finalize) => finalize?.()
  };
  let activeAurora = () => false;
  let activePlayOnce = () => false;
  const AURORA_REACT_MS = 800;

  const FOCUSABLE = [
    'button:not([disabled])',
    '[href]',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
  ].join(',');
  // Safety only: normal completion comes from the panel's real transform transition.
  const SURFACE_EXIT_FALLBACK_MS = 1000;

  // Gesti fluidi (1.7.0): one gesture primitive for every drag of US. The
  // decisions below are pure (tests/gesti-primitiva.test.js); the drivers
  // (sheets here, tabs and pinch later) only feed them touch numbers.
  const GESTURE = Object.freeze({
    closeRatio: 0.3,        // a sheet let go past 30% of its height closes
    flingVelocity: 0.5,     // px/ms: a quick flick closes (or keeps) it at once
    flingMinDistance: 24,   // px: a flick shorter than this is a tap that slid
    sampleWindowMs: 100,    // velocity from the last 100 ms of the finger
    axisSlop: 10,           // px: the direction is decided in the first 10 px
    edgeGuard: 24           // px: the system Back lives at the screen edges
  });
  // Never start a drag from these: typing, drawing, the map, sliders, «scorri
  // per confermare», media controls, or anything that opts out explicitly.
  const GESTURE_EXCLUDE = [
    'input', 'textarea', 'select', '[contenteditable]:not([contenteditable="false"])',
    'canvas', 'video', 'audio', 'iframe', '[role="slider"]', '.us-confirm-slide',
    '.maplibregl-map', '[data-us-gesture="off"]'
  ].join(',');

  function gestureAxis(dx, dy, slop = 0) {
    const ax = Math.abs(Number(dx) || 0);
    const ay = Math.abs(Number(dy) || 0);
    if ((ax === 0 && ay === 0) || Math.max(ax, ay) < slop) return null;
    return ay >= ax ? 'y' : 'x';
  }

  // Samples: [{ t, x, y }] in time order. Returns px/ms on both axes over the
  // last window, so a finger that stopped before lifting has no fling.
  function gestureVelocity(samples, windowMs = GESTURE.sampleWindowMs) {
    if (!Array.isArray(samples) || samples.length < 2) return { x: 0, y: 0 };
    const last = samples[samples.length - 1];
    let first = last;
    for (let i = samples.length - 2; i >= 0; i -= 1) {
      if (last.t - samples[i].t > windowMs) break;
      first = samples[i];
    }
    const dt = last.t - first.t;
    if (!(dt > 0)) return { x: 0, y: 0 };
    return { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt };
  }

  // Where the sheet sits for a finger dy below its start: it follows down,
  // never lifts above its open place.
  function sheetOffset(dy) {
    const value = Number(dy) || 0;
    return value > 0 ? value : 0;
  }

  // On release: 'close' or 'stay'. A flick down closes, a flick up keeps it,
  // otherwise the 30% line decides.
  function sheetRelease({ offset = 0, height = 0, velocity = 0 } = {}) {
    if (!(offset > 0)) return 'stay';
    if (velocity <= -GESTURE.flingVelocity) return 'stay';
    if (velocity >= GESTURE.flingVelocity && offset >= GESTURE.flingMinDistance) return 'close';
    const tall = height > 0 ? height : 1;
    return offset >= tall * GESTURE.closeRatio ? 'close' : 'stay';
  }

  function gestureExcluded(target, boundary = null) {
    const hit = target?.closest?.(GESTURE_EXCLUDE);
    if (!hit) return false;
    return !boundary || boundary === hit || Boolean(boundary.contains?.(hit));
  }

  // True when the finger is on content scrolled away from its top (inside the
  // sheet, up to its root): then the finger scrolls, the sheet stays.
  function scrolledFromTop(target, boundary = null) {
    for (let el = target; el; el = el.parentElement) {
      if ((el.scrollTop || 0) > 0) return true;
      if (el === boundary) break;
    }
    return false;
  }

  function nearEdge(x, width, guard = GESTURE.edgeGuard) {
    const value = Number(x) || 0;
    return value < guard || (width > 0 && value > width - guard);
  }

  // Il pizzico (1.7.0, tavola 3kGWj1mkGVp9LCfQ8YQ6fZ): two fingers. On a grid it
  // steps between levels (spread = bigger photos, pinch = smaller); on an open
  // photo it zooms at the fingers. Pure numbers, the drivers feed them.
  const PINCH = Object.freeze({
    liveMin: 0.55,          // the grid follows the fingers between these…
    liveMax: 1.7,
    stepIn: 1.12,           // …and changes level past them when let go
    stepOut: 0.89,
    zoomMax: 4,             // an open photo: 1x to 4x
    doubleTapZoom: 2.5,     // a double tap goes to 2.5x at the tap point
    doubleTapMs: 300,
    doubleTapSlop: 24
  });
  function pinchDistance(a, b) {
    return Math.hypot((Number(a?.x) || 0) - (Number(b?.x) || 0), (Number(a?.y) || 0) - (Number(b?.y) || 0));
  }
  function pinchRatio(startDistance, distance) {
    const start = Number(startDistance) || 0;
    if (start <= 0) return 1;
    return Math.max(PINCH.liveMin, Math.min(PINCH.liveMax, (Number(distance) || 0) / start));
  }
  // -1 = one level bigger (fewer photos a row), 1 = one level smaller, 0 = stay.
  function pinchStep(ratio) {
    const value = Number(ratio) || 1;
    if (value > PINCH.stepIn) return -1;
    if (value < PINCH.stepOut) return 1;
    return 0;
  }
  function levelStep(levels, current, step) {
    const list = Array.isArray(levels) ? levels : [];
    if (!list.length) return null;
    const at = Math.max(0, list.indexOf(current));
    return list[Math.max(0, Math.min(list.length - 1, at + (Number(step) || 0)))];
  }
  // A view is {scale, x, y}: translate(x, y) scale(scale) with the origin at the
  // top left of a box of width w and height h. Keep the photo covering the box.
  function clampPan(view, w, h) {
    const scale = Math.max(1, Math.min(PINCH.zoomMax, Number(view?.scale) || 1));
    const width = Math.max(0, Number(w) || 0);
    const height = Math.max(0, Number(h) || 0);
    const clamp = (value, size) => Math.max(size - size * scale, Math.min(0, Number(value) || 0));
    return { scale, x: clamp(view?.x, width), y: clamp(view?.y, height) };
  }
  // Zoom to a new scale keeping the point under the fingers (box coordinates) still.
  function zoomAt(view, scale, point, w, h) {
    const from = Math.max(1, Number(view?.scale) || 1);
    const to = Math.max(1, Math.min(PINCH.zoomMax, Number(scale) || 1));
    const px = Number(point?.x) || 0;
    const py = Number(point?.y) || 0;
    const x = px - (px - (Number(view?.x) || 0)) * (to / from);
    const y = py - (py - (Number(view?.y) || 0)) * (to / from);
    return clampPan({ scale: to, x, y }, w, h);
  }
  // La foto aperta (1.7.0): two fingers zoom from 1x to 4x at the fingers, a
  // double tap goes to 2.5x where it touched (another one back to whole), one
  // finger moves the zoomed photo. While zoomed the stage says
  // data-us-photo-zoomed and data-us-gesture="off": the arrows, the swipe to
  // the next photo and «tira giù per chiudere» wait until it is whole again.
  // No number on screen. claimed() tells the stage's own swipe handlers that
  // this touch was a zoom, not a swipe.
  function photoZoom(stage, options = {}) {
    if (!stage) return null;
    if (stage.__usPhotoZoom) return stage.__usPhotoZoom;
    const target = typeof options.target === 'function' ? options.target : () => stage.querySelector('img');
    const reduced = typeof options.reduced === 'function' ? options.reduced : () => false;
    let view = { scale: 1, x: 0, y: 0 };
    let img = null;
    let box = null;
    let gesture = null;
    let claimed = false;
    let zoomed = false;
    let tap = null;
    let lastTap = null;
    let clearTimer = null;
    const priorGesture = stage.getAttribute('data-us-gesture');
    const point = (touch) => ({ x: touch.clientX, y: touch.clientY });
    function measure(el) {
      const rect = el.getBoundingClientRect();
      return { left: rect.left - view.x, top: rect.top - view.y, width: rect.width / view.scale, height: rect.height / view.scale };
    }
    function setZoomed(next) {
      if (next === zoomed) return;
      zoomed = next;
      if (next) {
        stage.setAttribute('data-us-photo-zoomed', '');
        stage.setAttribute('data-us-gesture', 'off');
      } else {
        stage.removeAttribute('data-us-photo-zoomed');
        if (priorGesture == null) stage.removeAttribute('data-us-gesture');
        else stage.setAttribute('data-us-gesture', priorGesture);
      }
      options.onChange?.(next);
    }
    function clearStyles(el) {
      if (!el) return;
      el.style.removeProperty('transform');
      el.style.removeProperty('transform-origin');
      el.style.removeProperty('transition');
      el.style.removeProperty('will-change');
    }
    function paint(animated) {
      if (!img) return;
      clearTimeout(clearTimer);
      const whole = view.scale <= 1.001 && Math.abs(view.x) < 0.5 && Math.abs(view.y) < 0.5;
      const animate = animated && !reduced();
      img.style.setProperty('transform-origin', '0 0');
      img.style.setProperty('transition', animate ? 'transform 280ms cubic-bezier(.2,.8,.2,1)' : 'none');
      img.style.setProperty('transform', `translate3d(${view.x.toFixed(1)}px, ${view.y.toFixed(1)}px, 0) scale(${view.scale.toFixed(4)})`);
      if (whole) {
        const el = img;
        if (animate) clearTimer = setTimeout(() => { if (!zoomed) clearStyles(el); }, 300);
        else clearStyles(el);
      }
      setZoomed(!whole);
    }
    function reset() {
      clearTimeout(clearTimer);
      clearStyles(img);
      view = { scale: 1, x: 0, y: 0 };
      img = null;
      box = null;
      gesture = null;
      lastTap = null;
      setZoomed(false);
    }
    function ensureTarget() {
      const el = target();
      if (!el) return null;
      if (el !== img) { clearStyles(img); view = { scale: 1, x: 0, y: 0 }; img = el; setZoomed(false); }
      return img;
    }
    function toggleAt(client) {
      if (!ensureTarget()) return;
      box = measure(img);
      if (zoomed) view = { scale: 1, x: 0, y: 0 };
      else view = zoomAt(view, PINCH.doubleTapZoom, { x: client.x - box.left, y: client.y - box.top }, box.width, box.height);
      paint(true);
    }
    function onStart(event) {
      const touches = event.touches;
      if (touches.length === 1 && event.target?.closest?.('button,a,input,textarea,select')) { tap = null; lastTap = null; return; }
      if (touches.length === 1) {
        claimed = zoomed;
        tap = { ...point(touches[0]), at: Date.now(), moved: false };
        if (zoomed && ensureTarget()) {
          box = measure(img);
          gesture = { kind: 'pan', from: point(touches[0]), view: { ...view } };
        }
        return;
      }
      if (touches.length !== 2 || !ensureTarget()) return;
      claimed = true;
      tap = null;
      box = measure(img);
      const a = point(touches[0]);
      const b = point(touches[1]);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      gesture = {
        kind: 'pinch',
        start: pinchDistance(a, b) || 1,
        view: { ...view },
        // the photo point under the fingers, in the photo's own pixels
        anchor: { x: (mid.x - box.left - view.x) / view.scale, y: (mid.y - box.top - view.y) / view.scale }
      };
      img.style.setProperty('will-change', 'transform');
    }
    function onMove(event) {
      if (tap && event.touches.length === 1) {
        const p = point(event.touches[0]);
        if (Math.hypot(p.x - tap.x, p.y - tap.y) > 10) tap.moved = true;
      }
      if (!gesture || !img || !box) return;
      if (gesture.kind === 'pinch') {
        if (event.touches.length !== 2) return;
        if (event.cancelable) event.preventDefault();
        const a = point(event.touches[0]);
        const b = point(event.touches[1]);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const raw = gesture.view.scale * (pinchDistance(a, b) / gesture.start);
        const scale = Math.max(0.8, Math.min(PINCH.zoomMax * 1.15, raw));
        view = { scale, x: mid.x - box.left - gesture.anchor.x * scale, y: mid.y - box.top - gesture.anchor.y * scale };
        if (scale < 1) view = { scale, x: (box.width - box.width * scale) / 2, y: (box.height - box.height * scale) / 2 };
        paint(false);
        return;
      }
      if (gesture.kind === 'pan' && event.touches.length === 1) {
        if (event.cancelable) event.preventDefault();
        const p = point(event.touches[0]);
        view = clampPan({ scale: gesture.view.scale, x: gesture.view.x + p.x - gesture.from.x, y: gesture.view.y + p.y - gesture.from.y }, box.width, box.height);
        paint(false);
      }
    }
    function onEnd(event) {
      if (gesture?.kind === 'pinch' && event.touches.length < 2) {
        gesture = null;
        view = view.scale < 1.02 ? { scale: 1, x: 0, y: 0 } : clampPan(view, box.width, box.height);
        paint(true);
        img?.style.removeProperty('will-change');
        if (event.touches.length === 1 && zoomed) {
          box = measure(img);
          gesture = { kind: 'pan', from: point(event.touches[0]), view: { ...view } };
        }
        return;
      }
      if (gesture?.kind === 'pan' && event.touches.length === 0) gesture = null;
      if (event.touches.length || !tap || tap.moved || Date.now() - tap.at > 260) { tap = null; return; }
      const here = { x: tap.x, y: tap.y, at: Date.now() };
      tap = null;
      if (lastTap && here.at - lastTap.at < PINCH.doubleTapMs && Math.hypot(here.x - lastTap.x, here.y - lastTap.y) < PINCH.doubleTapSlop) {
        lastTap = null;
        claimed = true;
        if (event.cancelable) event.preventDefault();
        toggleAt(here);
        return;
      }
      lastTap = here;
    }
    stage.addEventListener('touchstart', onStart, { passive: true });
    stage.addEventListener('touchmove', onMove, { passive: false });
    stage.addEventListener('touchend', onEnd, { passive: false });
    stage.addEventListener('touchcancel', () => { gesture = null; tap = null; if (img) { view = view.scale < 1.02 ? { scale: 1, x: 0, y: 0 } : view; paint(true); } }, { passive: true });
    // With a mouse: a double click does what the double tap does.
    stage.addEventListener('dblclick', (event) => {
      if (event.target?.closest?.('button,a,input')) return;
      event.preventDefault();
      toggleAt({ x: event.clientX, y: event.clientY });
    });
    const api = Object.freeze({ reset, zoomed: () => zoomed, claimed: () => claimed || zoomed, view: () => ({ ...view }) });
    stage.__usPhotoZoom = api;
    return api;
  }

  // A surface on its way out (data-us-motion-exiting) is closed already: the
  // page under it takes taps at once instead of after the exit (25/11/2026,
  // founder: «i tap non sono reattivi sul calendario»).
  function isOpen(modal) {
    return !modal.hidden && modal.getAttribute('aria-hidden') !== 'true' && !modal.hasAttribute('data-us-motion-exiting');
  }

  function canFocus(element) {
    if (!element || element.hidden || element.disabled || element.getAttribute('aria-hidden') === 'true') return false;
    if (element.getAttribute('tabindex') === '-1') return false;
    if (typeof element.getClientRects === 'function' && element.getClientRects().length === 0) return false;
    for (let current = element.parentElement; current; current = current.parentElement) {
      if (current.hidden || current.hasAttribute('inert') || current.getAttribute('aria-hidden') === 'true') return false;
    }
    return true;
  }

  function focusables(modal) {
    const panel = modal.querySelector('[data-us-modal-panel]') || modal;
    return Array.from(panel.querySelectorAll(FOCUSABLE)).filter(canFocus);
  }

  function backgroundFor(modal, body) {
    const background = new Set();
    let current = modal;
    while (current && current !== body) {
      const parent = current.parentElement;
      if (!parent) break;
      Array.from(parent.children).forEach((sibling) => {
        // Ambient decoration (the PET) takes no input and is aria-hidden:
        // it decides its own visibility instead of being frozen by a modal.
        if (sibling !== current && !sibling.hasAttribute?.('data-us-ambient')) background.add(sibling);
      });
      current = parent;
    }
    return background;
  }

  function install(documentRef, environment = {}) {
    if (!documentRef?.body) return { sync() {}, destroy() {} };

    const motionSubscribers = new Set();
    const motionQuery = typeof environment.matchMedia === 'function'
      ? environment.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    let reducedMotion = Boolean(motionQuery?.matches);
    const applyMotionPreference = (next, notify = true) => {
      reducedMotion = Boolean(next);
      documentRef.documentElement?.setAttribute('data-us-motion', reducedMotion ? 'reduced' : 'full');
      if (notify) motionSubscribers.forEach((listener) => listener(reducedMotion));
    };
    // The page scrolled off its top: a band under the status bar keeps the
    // clock readable over the content (styles.css, 06/11/2026).
    const syncScrolled = () => {
      const scrolled = (environment.scrollY ?? documentRef.documentElement?.scrollTop ?? 0) > 8;
      if (scrolled) documentRef.documentElement?.setAttribute?.('data-us-scrolled', '');
      else documentRef.documentElement?.removeAttribute?.('data-us-scrolled');
    };
    environment.addEventListener?.('scroll', syncScrolled, { passive: true });
    syncScrolled();
    const onMotionChange = (event) => applyMotionPreference(event.matches);
    if (motionQuery?.addEventListener) motionQuery.addEventListener('change', onMotionChange);
    else motionQuery?.addListener?.(onMotionChange);
    applyMotionPreference(reducedMotion, false);
    const motion = {
      isReducedMotion: () => reducedMotion,
      onChange(listener) {
        if (typeof listener !== 'function') return () => {};
        motionSubscribers.add(listener);
        return () => motionSubscribers.delete(listener);
      }
    };
    activeMotion = motion;
    const surfaceExits = new Map();
    const schedule = environment.setTimeout || setTimeout;
    const cancelSchedule = environment.clearTimeout || clearTimeout;
    const cancelSurfaceExit = (root) => {
      const exit = surfaceExits.get(root);
      if (exit) {
        exit.cancelled = true;
        if (exit.fallback !== undefined) cancelSchedule(exit.fallback);
        exit.surface.removeEventListener('transitionend', exit.onTransitionEnd);
      }
      surfaceExits.delete(root);
      root?.removeAttribute('data-us-motion-exiting');
    };
    const exitSurface = (root, finalize) => {
      if (!root || typeof finalize !== 'function') return false;
      if (surfaceExits.has(root)) return true;
      if (reducedMotion) {
        finalize();
        return true;
      }
      const surface = root.querySelector('[data-us-modal-panel]') || root;
      const exit = { surface, fallback: undefined, cancelled: false, onTransitionEnd: null };
      const complete = () => {
        if (exit.cancelled || surfaceExits.get(root) !== exit) return;
        exit.cancelled = true;
        if (exit.fallback !== undefined) cancelSchedule(exit.fallback);
        surface.removeEventListener('transitionend', exit.onTransitionEnd);
        surfaceExits.delete(root);
        root.removeAttribute('data-us-motion-exiting');
        finalize();
      };
      exit.onTransitionEnd = (event) => {
        if (event.target === surface && event.propertyName === 'transform') complete();
      };
      surfaceExits.set(root, exit);
      surface.addEventListener('transitionend', exit.onTransitionEnd);
      root.setAttribute('data-us-motion-exiting', '');
      exit.fallback = schedule(complete, SURFACE_EXIT_FALLBACK_MS);
      return true;
    };
    activeSurfaceMotion = { cancelExit: cancelSurfaceExit, exit: exitSurface };

    // M12A — document visibility drives decorative motion (CSS pauses ambient
    // animation while hidden); no JS animation loop exists anywhere.
    const applyVisibility = () => documentRef.documentElement?.setAttribute('data-us-visibility', documentRef.hidden ? 'hidden' : 'visible');
    documentRef.addEventListener?.('visibilitychange', applyVisibility);
    applyVisibility();

    // M12A — the shell aurora is ONE system: an ambient drift in CSS plus a
    // short reaction (intensity + travelling highlight) driven from here.
    let auroraTimer;
    const auroraBar = () => documentRef.querySelector?.('.top.us-premium-top') || null;
    const auroraPulse = () => {
      const bar = auroraBar();
      if (!bar || reducedMotion || documentRef.hidden) return false;
      bar.removeAttribute('data-us-aurora');
      void bar.offsetWidth;
      bar.setAttribute('data-us-aurora', 'react');
      if (auroraTimer !== undefined) cancelSchedule(auroraTimer);
      auroraTimer = schedule(() => { bar.removeAttribute('data-us-aurora'); auroraTimer = undefined; }, AURORA_REACT_MS);
      return true;
    };
    activeAurora = auroraPulse;
    const AttentionObserver = environment.MutationObserver;
    const attentionObserver = AttentionObserver ? new AttentionObserver((records) => {
      for (const record of records) {
        const target = record.target;
        if (target?.getAttribute?.('data-us-attention') !== 'on' || record.oldValue === 'on') continue;
        if (target.closest?.('.top.us-premium-top')) {
          // One generic reaction for any shell control: aurora + attention feedback.
          auroraPulse();
          try { environment.UsFeedback?.attention?.(); } catch (_) { /* feedback is never essential */ }
          break;
        }
      }
    }) : null;
    attentionObserver?.observe(documentRef.body, { subtree: true, attributes: true, attributeFilter: ['data-us-attention'], attributeOldValue: true });

    // One-shot decoration: add a class, drop it when it has played. Never
    // under reduced motion, so the final state is always simply "there".
    const oneShotTimers = new Map();
    const playOnce = (element, className, duration = 900) => {
      if (!element || !className || reducedMotion) return false;
      const previous = oneShotTimers.get(element);
      if (previous !== undefined) cancelSchedule(previous);
      element.classList.remove(className);
      void element.offsetWidth;
      element.classList.add(className);
      oneShotTimers.set(element, schedule(() => { element.classList.remove(className); oneShotTimers.delete(element); }, duration));
      return true;
    };
    activePlayOnce = playOnce;

    // Every tap answers (the mockup's core.js press/release, literally): on
    // pointerdown the control goes to scale .95 in 110 ms (ease out) and
    // stays there; on release it springs back from .95 in 420 ms. It runs on
    // the independent `scale` property, so a control's own transform (a
    // centring translate, a carousel offset) is untouched. A feature :active
    // rule that also scales (an older pressed state) is held at its resting
    // value while the press plays, so nothing presses twice. A drag (more
    // than 8 px) releases at once. Never under reduced motion.
    const PRESS_SELECTOR = 'button, [role="button"], [role="tab"], [role="switch"], a[href], summary, label[for], [data-us-tile], .tap';
    const PRESS_DOWN = [{ scale: 1 }, { scale: 0.95 }];
    const PRESS_UP = [{ scale: 0.95 }, { scale: 1 }];
    const pressed = new Map();
    const pureScale = (value) => /^matrix\(([-\d.e]+), 0, 0, \1, 0, 0\)$/.test(String(value || '').trim());
    const pressTarget = (event) => {
      const target = event.target?.closest?.(PRESS_SELECTOR);
      if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return null;
      if (target.closest('[data-us-motion-tap="off"]')) return null;
      return typeof target.animate === 'function' ? target : null;
    };
    const press = (target, event) => {
      if (reducedMotion) return;
      const previous = pressed.get(target);
      previous?.down?.cancel();
      previous?.hold?.cancel();
      const state = { down: null, hold: null, x: event?.clientX ?? 0, y: event?.clientY ?? 0, id: event?.pointerId };
      // Now and one frame later (when :active surely applies): if it scales
      // the control, keep the resting transform while our press plays.
      const raf = environment.requestAnimationFrame || ((fn) => schedule(fn, 16));
      const holdActive = () => {
        if (state.hold || (pressed.get(target) !== state && !state.released)) return;
        try {
          const view = target.ownerDocument?.defaultView || environment;
          const current = view.getComputedStyle?.(target)?.transform;
          if (current && current !== 'none' && pureScale(current)) {
            state.hold = target.animate([{ transform: 'none' }, { transform: 'none' }], { duration: Infinity });
            if (state.released) schedule(() => state.hold?.cancel(), 420);
          }
        } catch (_) { /* a press is never essential */ }
      };
      state.down = target.animate(PRESS_DOWN, { duration: 110, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
      pressed.set(target, state);
      holdActive();
      raf(holdActive);
    };
    const release = (target) => {
      const state = pressed.get(target);
      if (!state) return;
      pressed.delete(target);
      state.released = true;
      if (!reducedMotion) target.animate(PRESS_UP, { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      state.down.cancel();
      if (state.hold) schedule(() => state.hold?.cancel(), 420);
    };
    const releaseAll = () => Array.from(pressed.keys()).forEach(release);
    const onPressDown = (event) => {
      if (event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
      const target = pressTarget(event);
      if (target) press(target, event);
    };
    const onPressMove = (event) => {
      pressed.forEach((state, target) => {
        if (state.id !== undefined && event.pointerId !== state.id) return;
        if (Math.hypot((event.clientX ?? 0) - state.x, (event.clientY ?? 0) - state.y) > 8) release(target);
      });
    };
    documentRef.addEventListener('pointerdown', onPressDown, { capture: true, passive: true });
    documentRef.addEventListener('pointermove', onPressMove, { capture: true, passive: true });
    ['pointerup', 'pointercancel'].forEach((type) => documentRef.addEventListener(type, releaseAll, { capture: true, passive: true }));
    environment.addEventListener?.('blur', releaseAll);

    const modalState = new Map();
    const inertState = new Map();
    let order = 0;
    let activeModal = null;
    let syncing = false;

    // Gesti fluidi (1.7.0): every bottom sheet and the full-screen photo
    // surfaces follow the finger down. Let go past 30% (or flicked) it closes
    // through UsNavigation.closeSurface, the same path as Back, so history and
    // layers keep one authority; below that it springs back. It starts only
    // with the content at its top, never from GESTURE_EXCLUDE, never with two
    // fingers. Listeners live on the surfaces, not the document, so scrolling
    // the pages is never held by a non-passive touchmove.
    const SHEET_DRAG_EXTRA = '[data-us-sheet-drag],#momentViewer,#leftForYouOverlay';
    const SHEET_SPRING = 'transform 460ms cubic-bezier(.22,1.15,.36,1)';
    const dragBound = new WeakSet();
    const dragDirty = new Set();
    let drag = null;
    const dragPanel = (root) => root?.querySelector?.('[data-us-modal-panel]') || null;
    const draggable = (root) => {
      if (!root?.addEventListener) return false;
      if (root.matches?.(SHEET_DRAG_EXTRA)) return true;
      const panel = dragPanel(root);
      return Boolean(panel?.classList?.contains('us-sheet') && panel.classList.contains('is-bottom'));
    };
    // What fades while the sheet goes down: its scrim, or for a full-screen
    // surface without one the surface itself (the page shows through a bit).
    const dragShade = (root) => {
      const scrim = root?.querySelector?.('.us-modal-backdrop');
      return scrim ? { el: scrim, depth: 1 } : { el: root, depth: 0.6 };
    };
    const setImportant = (el, name, value) => el?.style?.setProperty?.(name, value, 'important');
    const clearDragStyles = (root) => {
      const panel = dragPanel(root);
      const shade = dragShade(root).el;
      ['transform', 'transition'].forEach((name) => panel?.style?.removeProperty?.(name));
      ['opacity', 'transition'].forEach((name) => shade?.style?.removeProperty?.(name));
      root.removeAttribute?.('data-us-sheet-dragging');
      root.removeAttribute?.('data-us-sheet-offset');
      dragDirty.delete(root);
    };
    const placeSheet = (state, offset) => {
      setImportant(state.panel, 'transform', `translate3d(0,${offset}px,0)`);
      const progress = Math.min(1, offset / state.height);
      setImportant(state.shade.el, 'opacity', String(1 - progress * state.shade.depth));
    };
    const springBack = (root) => {
      const panel = dragPanel(root);
      const shade = dragShade(root).el;
      if (reducedMotion || !panel) { clearDragStyles(root); return; }
      setImportant(panel, 'transition', SHEET_SPRING);
      setImportant(shade, 'transition', 'opacity 220ms linear');
      panel.style.removeProperty('transform');
      shade?.style?.removeProperty?.('opacity');
      const done = () => { if (drag?.root !== root && !dragDirty.has(root)) clearDragStyles(root); };
      schedule(done, 520);
    };
    const commitClose = (state, velocity) => {
      const { root, panel } = state;
      const close = environment.UsNavigation?.closeSurface;
      // Only the top layer closes; anything else (a sheet not in navigation,
      // a layer above) simply springs back: a drag never closes the wrong thing.
      const ownExit = root.getAttribute?.('data-us-sheet-drag') === 'own-exit';
      const offset = state.offset;
      root.setAttribute?.('data-us-sheet-offset', String(Math.round(offset)));
      // A surface with its own way out (the Galleria flies the photo back to
      // its thumbnail) gets its fade back: an important inline opacity would
      // hold its animation still.
      if (ownExit) ['opacity', 'transition'].forEach((name) => state.shade.el?.style?.removeProperty?.(name));
      if (!ownExit && !reducedMotion) {
        const remaining = Math.max(0, state.height - offset);
        const speed = Math.max(velocity, 1.2);
        const ms = Math.round(Math.min(280, Math.max(140, remaining / speed)));
        setImportant(panel, 'transition', `transform ${ms}ms cubic-bezier(.4,0,1,1)`);
        setImportant(state.shade.el, 'transition', `opacity ${ms}ms linear`);
        setImportant(panel, 'transform', `translate3d(0,${Math.ceil(state.height + 24)}px,0)`);
        setImportant(state.shade.el, 'opacity', '0');
      }
      let closed = false;
      try { closed = typeof close === 'function' && close(root) === true; } catch (_) { closed = false; }
      if (!closed) {
        root.removeAttribute?.('data-us-sheet-offset');
        springBack(root);
        return;
      }
      dragDirty.add(root);
      try { environment.UsFeedback?.selection?.(); } catch (_) { /* feedback is never essential */ }
      // Safety: if nothing closed it after all, the sheet comes back up.
      schedule(() => {
        if (!dragDirty.has(root)) return;
        if (isOpen(root)) { root.removeAttribute?.('data-us-sheet-offset'); springBack(root); }
        else if (!root.hasAttribute?.('data-us-motion-exiting')) clearDragStyles(root);
      }, 1500);
    };
    const endDrag = (cancelled = false, event = null) => {
      const state = drag;
      drag = null;
      if (!state || state.phase !== 'drag') return;
      state.root.removeAttribute?.('data-us-sheet-dragging');
      // The lift is a sample too: a finger that stopped, then lifted, has no
      // touchmove after it stopped and must not read as a flick.
      const lift = event?.changedTouches?.[0];
      if (lift) state.samples.push({ t: event.timeStamp || Date.now(), x: lift.clientX, y: lift.clientY });
      const velocity = gestureVelocity(state.samples).y;
      const decision = cancelled ? 'stay' : sheetRelease({ offset: state.offset, height: state.height, velocity });
      if (decision === 'close') commitClose(state, velocity);
      else springBack(state.root);
    };
    const touchPoint = (event) => event.touches?.[0] || null;
    const onDragStart = (event) => {
      if (drag) { endDrag(true); return; }
      if ((event.touches?.length || 0) !== 1) return;
      const root = event.currentTarget;
      const panel = dragPanel(root);
      const target = event.target;
      if (!panel || !isOpen(root) || dragDirty.has(root) || !panel.contains?.(target)) return;
      if (gestureExcluded(target, root) || scrolledFromTop(target, root)) return;
      const t = touchPoint(event);
      const rect = panel.getBoundingClientRect?.();
      const height = rect?.height > 0 ? rect.height : (environment.innerHeight || 600);
      drag = {
        root, panel, target, shade: dragShade(root), phase: 'wait', height, offset: 0,
        x: t.clientX, y: t.clientY, samples: [{ t: event.timeStamp || Date.now(), x: t.clientX, y: t.clientY }]
      };
    };
    const onDragMove = (event) => {
      if (!drag || drag.root !== event.currentTarget) return;
      if ((event.touches?.length || 0) !== 1) { endDrag(true); return; }
      const t = touchPoint(event);
      const dx = t.clientX - drag.x;
      const dy = t.clientY - drag.y;
      if (drag.phase === 'wait') {
        // The first move decides: down and mostly vertical, with the content
        // still at its top, is ours; anything else belongs to the page.
        const axis = gestureAxis(dx, dy);
        if (!axis) return;
        if (axis !== 'y' || dy <= 0 || scrolledFromTop(drag.target, drag.root)) { drag = null; return; }
        drag.phase = 'drag';
        drag.root.setAttribute?.('data-us-sheet-dragging', '');
        setImportant(drag.panel, 'transition', 'none');
        setImportant(drag.shade.el, 'transition', 'none');
      }
      if (event.cancelable) event.preventDefault();
      drag.samples.push({ t: event.timeStamp || Date.now(), x: t.clientX, y: t.clientY });
      if (drag.samples.length > 12) drag.samples.shift();
      drag.offset = sheetOffset(dy);
      placeSheet(drag, drag.offset);
    };
    const onDragEnd = (event) => {
      if (!drag || drag.root !== event.currentTarget) return;
      endDrag(event.type === 'touchcancel', event);
    };
    const bindDrag = (root) => {
      if (dragBound.has(root) || !draggable(root)) return;
      dragBound.add(root);
      root.addEventListener('touchstart', onDragStart, { passive: true });
      root.addEventListener('touchmove', onDragMove, { passive: false });
      root.addEventListener('touchend', onDragEnd, { passive: true });
      root.addEventListener('touchcancel', onDragEnd, { passive: true });
    };

    function setInert(elements) {
      inertState.forEach((wasInert, element) => {
        if (elements.has(element)) return;
        if (!wasInert) element.removeAttribute('inert');
        if ('inert' in element) element.inert = wasInert;
        inertState.delete(element);
      });
      elements.forEach((element) => {
        if (inertState.has(element)) return;
        const wasInert = element.hasAttribute('inert') || Boolean(element.inert);
        inertState.set(element, wasInert);
        element.setAttribute('inert', '');
        if ('inert' in element) element.inert = true;
      });
    }

    function syncNavigation() {
      Array.from(documentRef.querySelectorAll('.nav button')).forEach((button) => {
        if (button.classList.contains('active')) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      });
    }

    function sync() {
      if (syncing) return;
      syncing = true;
      try {
        const modals = Array.from(documentRef.querySelectorAll('[data-us-modal]'));
        const openModals = [];

        modals.forEach((modal) => {
          const open = isOpen(modal);
          bindDrag(modal);
          if (!open && drag?.root === modal) drag = null;
          // A dragged sheet that has finished closing gets its own styles back.
          if (!open && dragDirty.has(modal) && !modal.hasAttribute('data-us-motion-exiting')) clearDragStyles(modal);
          const state = modalState.get(modal) || { open: false, opener: null, order: 0 };
          if (open && !state.open) {
            state.open = true;
            state.opener = documentRef.activeElement && !modal.contains(documentRef.activeElement)
              ? documentRef.activeElement
              : null;
            state.order = ++order;
          } else if (!open && state.open) {
            state.open = false;
          }
          modalState.set(modal, state);
          if (open) openModals.push({ modal, state });
        });

        openModals.sort((left, right) => left.state.order - right.state.order);
        const nextActive = openModals.length ? openModals[openModals.length - 1].modal : null;
        setInert(nextActive ? backgroundFor(nextActive, documentRef.body) : new Set());
        // One public fact for ambient layers: is an exclusive surface (any
        // modal not marked data-us-transient) owning the screen right now?
        const exclusive = openModals.some(({ modal }) => !modal.hasAttribute('data-us-transient'));
        if (exclusive) documentRef.body.setAttribute?.('data-us-surface', 'open');
        else documentRef.body.removeAttribute?.('data-us-surface');

        const previousActive = activeModal;
        if (nextActive && nextActive !== previousActive && !nextActive.contains(documentRef.activeElement)) {
          const previousOpener = previousActive ? modalState.get(previousActive)?.opener : null;
          const close = nextActive.querySelector('[data-us-modal-close]');
          const target = previousOpener && nextActive.contains(previousOpener) && canFocus(previousOpener)
            ? previousOpener
            : (canFocus(close) ? close : focusables(nextActive)[0]);
          target?.focus({ preventScroll: true });
        } else if (!nextActive && previousActive) {
          const opener = modalState.get(previousActive)?.opener;
          if (canFocus(opener)) opener.focus({ preventScroll: true });
        }
        activeModal = nextActive;
        syncNavigation();
      } finally {
        syncing = false;
      }
    }

    function onKeydown(event) {
      if (event.key !== 'Tab' || !activeModal) return;
      const items = focusables(activeModal);
      if (!items.length) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (!activeModal.contains(documentRef.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      } else if (event.shiftKey && documentRef.activeElement === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && documentRef.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    }

    const Observer = environment.MutationObserver;
    const observer = Observer ? new Observer(sync) : null;
    observer?.observe(documentRef.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['aria-hidden', 'class', 'hidden', 'data-us-motion-exiting']
    });
    documentRef.addEventListener('keydown', onKeydown);
    sync();

    return {
      sync,
      destroy() {
        observer?.disconnect();
        documentRef.removeEventListener('keydown', onKeydown);
        documentRef.removeEventListener('pointerdown', onPressDown, { capture: true });
        documentRef.removeEventListener('pointermove', onPressMove, { capture: true });
        ['pointerup', 'pointercancel'].forEach((type) => documentRef.removeEventListener(type, releaseAll, { capture: true }));
        environment.removeEventListener?.('blur', releaseAll);
        releaseAll();
        if (motionQuery?.removeEventListener) motionQuery.removeEventListener('change', onMotionChange);
        else motionQuery?.removeListener?.(onMotionChange);
        motionSubscribers.clear();
        attentionObserver?.disconnect();
        documentRef.removeEventListener?.('visibilitychange', applyVisibility);
        if (auroraTimer !== undefined) cancelSchedule(auroraTimer);
        oneShotTimers.forEach((timer) => cancelSchedule(timer));
        oneShotTimers.clear();
        if (activeAurora === auroraPulse) activeAurora = () => false;
        if (activePlayOnce === playOnce) activePlayOnce = () => false;
        surfaceExits.forEach((exit) => {
          exit.cancelled = true;
          if (exit.fallback !== undefined) cancelSchedule(exit.fallback);
          exit.surface.removeEventListener('transitionend', exit.onTransitionEnd);
        });
        surfaceExits.clear();
        if (activeMotion === motion) {
          activeMotion = {
            isReducedMotion: () => false,
            onChange: () => () => {}
          };
        }
        if (activeSurfaceMotion.exit === exitSurface) {
          activeSurfaceMotion = {
            cancelExit: () => {},
            exit: (_root, finalize) => finalize?.()
          };
        }
        setInert(new Set());
        documentRef.body.removeAttribute?.('data-us-surface');
      },
      isReducedMotion: motion.isReducedMotion,
      onMotionPreferenceChange: motion.onChange,
      cancelSurfaceExit,
      exitSurface
    };
  }

  // M12A — US feedback engine: the ONE place that vibrates or makes a sound.
  // Progressive enhancement only: missing vibrate / AudioContext / storage is
  // harmless, nothing ever carries essential meaning, and nothing fires while
  // the document is hidden, before the first user gesture (no cold-launch
  // sound) or when the user switched that channel off. Web push sound on a
  // closed PWA is the OS/browser's, not ours.
  const FEEDBACK_KEYS = { sounds: 'us:feedback:sounds', haptics: 'us:feedback:haptics' };
  // US SONIC IDENTITY V1 — Apple-inspired interaction grammar, NOT Apple
  // copyrighted recordings. Short platform haptics, no long vibration motifs.
  // Web vibrate is only a graceful fallback; native uses Capacitor Haptics.
  const HAPTIC_PROFILES = Object.freeze({
    // Android needs a perceptible impact, while the native bridge keeps iOS
    // selection feedback subtle. No long buzz or repeated impacts.
    tap: ['light', [16]],
    selection: ['selection', [12]],
    action: ['medium', [22]],
    success: ['success', [16, 30, 20]],
    error: ['error', [22, 30, 22]],
    attention: ['medium', [14, 32, 16]],
    reveal: ['success', [18, 34, 24]],
    landing: ['light', [14]]
  });
  // Original Apple-inspired UI cues [Hz, start s, duration s, peak, wave].
  // Audible short clicks for ordinary controls; a slightly richer tone only
  // for meaningful results. No proprietary Apple sound assets.
  const SOUND_PROFILES = Object.freeze({
    tap: [[930, 0, 0.035, 0.035, 'sine']],
    selection: [[750, 0, 0.035, 0.028, 'sine']],
    action: [[659.26, 0, 0.095, 0.048, 'sine'], [988, 0.015, 0.055, 0.012, 'sine']],
    success: [[587.33, 0, 0.13, 0.035, 'sine'], [783.99, 0.065, 0.21, 0.050, 'sine'], [1174.66, 0.075, 0.12, 0.007, 'sine']],
    attention: [[783.99, 0, 0.14, 0.039, 'sine'], [1046.50, 0.065, 0.21, 0.048, 'sine']],
    reveal: [[587.33, 0, 0.16, 0.035, 'sine'], [783.99, 0.090, 0.20, 0.042, 'sine'], [987.77, 0.19, 0.24, 0.050, 'sine']]
  });

  // Ordinary user interactions get a tap by default; data-us-feedback is only
  // an override ("action", "success", ...) or an opt-out ("off").
  const INTERACTIVE_SELECTOR = 'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="menuitem"], summary';
  function isFeedbackEligible(element) {
    if (!element) return false;
    if (element.disabled) return false;
    const attr = (name) => element.getAttribute?.(name);
    if (attr('aria-disabled') === 'true') return false;
    if (element.hidden) return false;
    if (element.closest?.('[inert], [hidden]')) return false;
    return true;
  }

  function createFeedback(environment = {}) {
    const navigatorRef = environment.navigator;
    const documentRef = environment.document;
    const platform = environment.UsPlatform;
    const AudioContextClass = environment.AudioContext || environment.webkitAudioContext;
    const storage = (() => { try { return environment.localStorage || null; } catch (_) { return null; } })();
    const read = (key) => { try { return storage?.getItem(key); } catch (_) { return null; } };
    const write = (key, value) => { try { storage?.setItem(key, value); } catch (_) { /* preference stays in memory */ } };
    const preferences = { sounds: read(FEEDBACK_KEYS.sounds) !== '0', haptics: read(FEEDBACK_KEYS.haptics) !== '0' };
    const listeners = new Set();
    let context = null;
    let unlocked = false;

    const visible = () => !documentRef?.hidden;
    function vibrate(kind) {
      if (!preferences.haptics || !visible()) return false;
      const [nativeKind, pattern] = HAPTIC_PROFILES[kind];
      try {
        if (typeof platform?.haptic === 'function') { platform.haptic(nativeKind, pattern); return true; }
        if (typeof navigatorRef?.vibrate === 'function') return Boolean(navigatorRef.vibrate(pattern));
      } catch (_) { /* unsupported: silently nothing */ }
      return false;
    }

    function audioContext() {
      if (context) return context;
      if (typeof AudioContextClass !== 'function') return null;
      try { context = new AudioContextClass(); } catch (_) { context = null; }
      return context;
    }
    // Building the AudioContext costs a long frame (~40 ms on a phone), so the
    // first tap does not pay for it: it is built in the next idle moment after
    // the first gesture (or by the first meaningful sound), and every later
    // gesture only resumes it, which is cheap and is what iOS needs.
    let warming = false;
    function warmUp(force = true) {
      if (warming || context || !preferences.sounds) return;
      warming = true;
      // Never in the middle of a page change (Fluidità 2): it waits for the motion to end.
      const make = () => { warming = false; if (preferences.sounds && !context) audioContext(); };
      const build = () => { const later = environment.UsDueColori?.afterMotion; if (typeof later === 'function') later(make); else make(); };
      const idle = environment.requestIdleCallback;
      if (typeof idle === 'function') {
        const started = now();
        const wait = (deadline) => {
          const free = (deadline?.timeRemaining?.() ?? 50) >= 40;
          // At load (force = false) only a really free moment builds it; after a gesture, 4 s at most.
          if (free || (force && (deadline?.didTimeout || now() - started > 4000))) build();
          else if (!force && now() - started > 20000) warming = false;
          else idle.call(environment, wait, { timeout: 4000 });
        };
        idle.call(environment, wait, { timeout: 4000 });
      } else {
        timers.set(build, 0);
      }
    }
    function resumeInGesture() {
      if (!unlocked || !preferences.sounds || !context || context.state === 'running') return;
      try { context.resume?.()?.catch?.(() => {}); } catch (_) { /* stays suspended */ }
    }
    function unlock() {
      if (unlocked) return;
      unlocked = true;
      warmUp(); // nothing is allocated while muted
    }
    function playTones(ctx, tones) {
      const now = ctx.currentTime || 0;
      tones.forEach(([frequency, start, duration, peak, wave]) => {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = wave;
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.exponentialRampToValueAtTime(peak, now + start + Math.min(0.009, duration / 3));
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start(now + start);
        oscillator.stop(now + start + duration + 0.02);
      });
    }
    function sound(kind) {
      if (!preferences.sounds || !visible() || !unlocked) return false;
      const tones = SOUND_PROFILES[kind];
      if (!tones) return false; // errors and Maudit landing stay haptic-only
      // A routine tick never builds the audio session in the middle of a
      // transition: until the idle build, it stays silent.
      if (!context && (kind === 'tap' || kind === 'selection')) { warmUp(); return false; }
      const ctx = audioContext();
      if (!ctx) return false;
      try {
        if (ctx.state === 'running') { playTones(ctx, tones); return true; }
        // Android WebView can suspend its context until the first interaction,
        // including when sound was enabled in Settings just now.
        // Retry exactly this user cue after resume, never stale background audio.
        const requestedAt = now();
        Promise.resolve(ctx.resume?.()).then(() => {
          if (ctx.state === 'running' && visible() && preferences.sounds &&
            now() - requestedAt < 250) playTones(ctx, tones);
        }).catch(() => {});
      } catch (_) { /* a failed tone is never an error */ }
      return false;
    }

    // A tap is deferred by one task so that an explicit, stronger feedback from
    // the same gesture (action/success/reveal/attention) replaces it instead of
    // stacking on top of it. Confirmed async results arrive later and play.
    const timers = {
      set: environment.setTimeout ? environment.setTimeout.bind(environment) : globalThis.setTimeout,
      clear: environment.clearTimeout ? environment.clearTimeout.bind(environment) : globalThis.clearTimeout
    };
    const now = typeof environment.now === 'function' ? environment.now : () => Date.now();
    const ATTENTION_GAP_MS = 1500;
    const SAME_CUE_GAP_MS = 95; // capture and click handlers must not double-fire
    let pendingTap = null;
    let lastAttentionAt = -Infinity;
    let lastCueKind = null;
    let lastCueAt = -Infinity;
    const cancelPendingTap = () => { if (pendingTap !== null) { timers.clear(pendingTap); pendingTap = null; } };
    const emit = (kind) => {
      if (kind !== 'tap') cancelPendingTap();
      if (kind === 'attention') {
        // The same arrival can be announced by more than one generic path: one event.
        const at = now();
        if (at - lastAttentionAt < ATTENTION_GAP_MS) return false;
        lastAttentionAt = at;
      }
      const at = now();
      if (kind !== 'tap' && kind !== 'selection' && kind === lastCueKind && at - lastCueAt < SAME_CUE_GAP_MS) return false;
      lastCueKind = kind;
      lastCueAt = at;
      const played = sound(kind); const vibrated = vibrate(kind); return played || vibrated;
    };
    const deferTap = () => {
      if (pendingTap !== null) return;
      pendingTap = timers.set(() => { pendingTap = null; emit('tap'); }, 0);
    };
    const api = {
      tap: () => emit('tap'),
      selection: () => emit('selection'),
      action: () => emit('action'),
      success: () => emit('success'),
      error: () => emit('error'),
      attention: () => emit('attention'),
      reveal: () => emit('reveal'),
      landing: () => emit('landing'),
      testHaptic: () => { cancelPendingTap(); return vibrate('action'); },
      // Trovami (1.7.1): one real vibration of ms milliseconds, no sound; the
      // same switch and the same rule (only while US is in front) as the rest.
      buzz(ms) {
        if (!preferences.haptics || !visible()) return false;
        const duration = Math.max(10, Math.min(1000, Math.round(Number(ms) || 0)));
        try {
          if (typeof platform?.vibrateFor === 'function') { platform.vibrateFor(duration); return true; }
          if (typeof navigatorRef?.vibrate === 'function') return Boolean(navigatorRef.vibrate(duration));
        } catch (_) { /* unsupported: silently nothing */ }
        return false;
      },
      getPreferences: () => ({ ...preferences }),
      setSoundsEnabled(enabled) {
        preferences.sounds = Boolean(enabled);
        write(FEEDBACK_KEYS.sounds, preferences.sounds ? '1' : '0');
        // Called from an actual Settings button: resume inside that gesture
        // instead of silently losing the first preview after enabling sounds.
        if (preferences.sounds && unlocked) {
          try { audioContext()?.resume?.()?.catch?.(() => {}); } catch (_) {}
        }
        listeners.forEach((l) => l({ ...preferences }));
      },
      setHapticsEnabled(enabled) { preferences.haptics = Boolean(enabled); write(FEEDBACK_KEYS.haptics, preferences.haptics ? '1' : '0'); listeners.forEach((l) => l({ ...preferences })); },
      onPreferenceChange(listener) { if (typeof listener !== 'function') return () => {}; listeners.add(listener); return () => listeners.delete(listener); },
      unlock
    };

    // Ready from the opening (founder, 28/11/2026: «il suono si sente solo dopo un po»):
    // the audio session is built, silent and suspended, in the first idle moment after
    // the page has loaded, so the first gesture only resumes it and the first taps
    // already sound. Nothing plays before a gesture.
    if (documentRef && preferences.sounds) {
      const early = () => warmUp(false);
      if (documentRef.readyState === 'complete') early();
      else environment.addEventListener?.('load', early, { once: true });
    }
    // Audio is allowed only after a real gesture; one delegated listener also
    // gives declarative feedback: [data-us-feedback="tap|action|..."].
    if (documentRef?.addEventListener) {
      ['pointerdown', 'keydown', 'touchend'].forEach((type) => documentRef.addEventListener(type, unlock, { capture: true, passive: true, once: true }));
      ['pointerdown', 'keydown', 'touchend', 'click'].forEach((type) => documentRef.addEventListener(type, resumeInGesture, { capture: true, passive: true }));
      documentRef.addEventListener('click', (event) => {
        if (event.isTrusted === false) return; // programmatic click(): not a user gesture
        const target = event.target;
        if (!target?.closest) return;
        const control = target.closest(INTERACTIVE_SELECTOR);
        const declared = target.closest('[data-us-feedback]');
        // Only an interactive control (or a declared, focusable one) is a tap target.
        const host = control || (declared?.hasAttribute?.('tabindex') ? declared : null);
        if (!host || !isFeedbackEligible(host)) return;
        // The nearest declaration wins. Tabs/switches/menu choices use the OS selection tick.
        const role = host.getAttribute?.('role');
        const automatic = role === 'tab' || role === 'switch' || role === 'menuitem' ? 'selection' : 'tap';
        const kind = declared ? declared.getAttribute('data-us-feedback') : automatic;
        if (kind === 'off') return;
        if (!HAPTIC_PROFILES[kind]) return;
        if (kind === 'tap') deferTap(); else api[kind]();
      }, true);
    }
    return api;
  }

  // The one US confirmation (the Conferma form): a small sheet docked at the
  // bottom on the shared scrim and material, the choice first and the safe
  // choice under it, focus on the safe choice, Escape / backdrop / Annulla
  // cancel. tone:'danger' is only for what cannot be undone (red). `icon`
  // names one of the shared Phosphor icons (data-us-icon); the default is
  // trash for tone:'danger' and info otherwise.
  // Resolves true only for the explicit confirm button. Without a DOM (or if
  // building it fails) it degrades to the platform confirm.
  let openConfirm = null;
  function confirmSurface(options = {}, environment = globalThis) {
    const documentRef = environment.document;
    const text = (value) => String(value ?? '');
    const fallback = () => Promise.resolve(Boolean(environment.confirm?.(text(options.title || options.body))));
    if (!documentRef?.body || typeof documentRef.createElement !== 'function') return fallback();
    if (openConfirm) openConfirm(false);
    return new Promise((resolve) => {
      const id = `usConfirm${Date.now().toString(36)}`;
      const root = documentRef.createElement('div');
      const danger = options.tone === 'danger';
      root.className = danger ? 'us-confirm is-danger' : 'us-confirm';
      root.setAttribute('data-us-modal', '');
      root.setAttribute('data-us-motion-surface', '');
      root.setAttribute('aria-hidden', 'false');
      const tone = danger ? 'us-btn-danger' : 'primary';
      root.innerHTML = `<div class="us-modal-backdrop" data-us-confirm="cancel"></div>
        <section class="us-sheet us-confirm-sheet" role="alertdialog" aria-modal="true" aria-labelledby="${id}T" aria-describedby="${id}B" data-us-modal-panel>
          <span class="us-confirm-icon" aria-hidden="true" hidden><span class="us-icon"></span></span><span class="us-eyebrow"></span><h3 id="${id}T"></h3><p id="${id}B"></p>
          <div class="us-confirm-actions"><button type="button" class="${tone}" data-us-confirm="ok"></button><button type="button" class="ghost" data-us-confirm="cancel" data-us-modal-close></button></div>
        </section>`;
      // As in the mockup every Conferma carries an icon: trash when it cannot
      // be undone, info otherwise, unless the caller names one (icon:'' = none).
      const iconName = options.icon === undefined ? (danger ? 'trash' : 'info') : text(options.icon);
      if (iconName) {
        const icon = root.querySelector('.us-confirm-icon');
        icon.firstElementChild.setAttribute('data-us-icon', iconName);
        icon.hidden = false;
      }
      root.querySelector('.us-eyebrow').textContent = text(options.kicker || 'US');
      root.querySelector('h3').textContent = text(options.title);
      const body = root.querySelector('p');
      if (options.body) body.textContent = text(options.body); else body.remove();
      // One short line under the title (the partner's battery under the distance).
      if (options.note) {
        const note = documentRef.createElement('p');
        note.className = 'us-confirm-note';
        note.id = `${id}N`;
        note.textContent = text(options.note);
        root.querySelector('h3').after(note);
        root.querySelector('section').setAttribute('aria-describedby', options.body ? `${id}N ${id}B` : `${id}N`);
      }
      // A list (the Novità after an update), each line as plain text.
      if (Array.isArray(options.items) && options.items.length) {
        const list = documentRef.createElement('ul');
        list.className = 'us-confirm-list';
        options.items.forEach((item) => { const li = documentRef.createElement('li'); li.textContent = text(item); list.appendChild(li); });
        root.querySelector('h3').after(list);
      }
      const cancelButton = root.querySelector('[data-us-confirm="cancel"].ghost');
      if (options.single) cancelButton.remove(); else cancelButton.textContent = text(options.cancelLabel || 'Annulla');
      root.querySelector('[data-us-confirm="ok"]').textContent = text(options.confirmLabel || (options.single ? 'Chiudi' : 'Conferma'));
      let settled = false;
      let finish = () => {};
      // Scorri per confermare (09/12/2026): only for a danger confirm that asks
      // for it (slide:true), things that never come back. The red button becomes
      // a track: the paper drop is dragged to the end; let go halfway, it springs
      // back. A keyboard or a screen reader presses it like a normal button.
      if (danger && options.slide && !options.single) {
        const okButton = root.querySelector('[data-us-confirm="ok"]');
        const slide = documentRef.createElement('div');
        slide.className = 'us-confirm-slide';
        slide.innerHTML = '<span class="us-confirm-slide-label" aria-hidden="true"></span><button type="button" class="us-confirm-slide-thumb"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button>';
        slide.firstElementChild.textContent = text(options.slideLabel || 'Scorri per confermare');
        const thumb = slide.querySelector('button');
        thumb.setAttribute('aria-label', okButton.textContent);
        okButton.replaceWith(slide);
        const label = slide.firstElementChild;
        let drag = null;
        const room = () => Math.max(0, slide.clientWidth - thumb.offsetWidth - 10);
        const place = (x) => {
          thumb.style.transform = `translateX(${x}px)`;
          label.style.opacity = String(Math.max(0, 1 - x / Math.max(1, room() * 0.6)));
        };
        const back = () => { slide.classList.remove('is-dragging'); place(0); };
        thumb.addEventListener('pointerdown', (event) => {
          if (settled) return;
          drag = { start: event.clientX, x: 0, id: event.pointerId };
          slide.classList.add('is-dragging');
          try { thumb.setPointerCapture(event.pointerId); } catch (_) { /* capture is a nicety */ }
        });
        thumb.addEventListener('pointermove', (event) => {
          if (!drag || event.pointerId !== drag.id) return;
          drag.x = Math.min(room(), Math.max(0, event.clientX - drag.start));
          place(drag.x);
        });
        const release = () => {
          if (!drag) return;
          const done = drag.x >= room() * 0.92 && room() > 0;
          drag = null;
          if (!done) { back(); return; }
          slide.classList.remove('is-dragging');
          slide.classList.add('is-done');
          place(room());
          environment.UsFeedback?.success?.();
          environment.setTimeout ? environment.setTimeout(() => finish(true), 180) : finish(true);
        };
        thumb.addEventListener('pointerup', release);
        thumb.addEventListener('pointercancel', () => { drag = null; back(); });
        // A click with no pointer behind it (Enter, Space, a screen reader)
        // confirms; a tap that did not drag only nudges the drop.
        thumb.addEventListener('click', (event) => {
          if (event.detail === 0) { finish(true); return; }
          if (slide.classList.contains('is-done')) return;
          slide.classList.remove('is-nudge');
          void slide.offsetWidth;
          slide.classList.add('is-nudge');
        });
      }
      finish = (value) => {
        if (settled) return;
        settled = true;
        openConfirm = null;
        documentRef.removeEventListener('keydown', onKey, true);
        root.classList.remove('open');
        const remove = () => { root.setAttribute('aria-hidden', 'true'); root.remove(); };
        if (!activeSurfaceMotion.exit(root, remove)) remove();
        resolve(value);
      };
      const onKey = (event) => { if (event.key === 'Escape') { event.preventDefault(); finish(false); } };
      root.addEventListener('click', (event) => {
        const choice = event.target.closest?.('[data-us-confirm]')?.getAttribute('data-us-confirm');
        if (choice) finish(choice === 'ok');
      });
      documentRef.addEventListener('keydown', onKey, true);
      openConfirm = finish;
      documentRef.body.appendChild(root);
      const show = () => root.classList.add('open');
      if (typeof environment.requestAnimationFrame === 'function') environment.requestAnimationFrame(() => environment.requestAnimationFrame(show));
      else show();
    });
  }

  // Fluidità 2 — the «fatto!» of a small shared action (docs/missions/fluidita-2.md):
  // the cue, a short pop of what was touched and the Sintonia sparks around it.
  // With reduced motion only the cue stays (if the cues are on in Settings).
  const DONE_EASE = 'cubic-bezier(.2,.8,.2,1)';
  const SPARK_COLORS = ['var(--us-rosa)', 'var(--us-lilla)', 'var(--us-noi)'];
  function done(element, { feel = 'success', sparks = 6 } = {}) {
    const scope = typeof window !== 'undefined' ? window : globalThis;
    scope.UsFeedback?.[feel]?.();
    const d = element?.ownerDocument;
    if (!element?.getBoundingClientRect || !d?.body || activeMotion.isReducedMotion()) return false;
    if (typeof element.animate === 'function') element.animate([{ scale: 1 }, { scale: 1.06, offset: 0.4 }, { scale: 1 }], { duration: 260, easing: DONE_EASE });
    const r = element.getBoundingClientRect();
    if (!r.width && !r.height) return true;
    for (let i = 0; i < sparks; i++) {
      const s = d.createElement('span');
      s.className = 'us-spark';
      s.setAttribute('aria-hidden', 'true');
      s.style.background = SPARK_COLORS[i % 3];
      s.style.left = `${r.left + r.width / 2 - 6}px`;
      s.style.top = `${r.top + r.height / 2 - 6}px`;
      d.body.appendChild(s);
      if (typeof s.animate !== 'function') { s.remove(); continue; }
      const a = (i / sparks) * 6.283 - 1.57;
      const dist = 30 + Math.random() * 16;
      const anim = s.animate([
        { transform: 'translate(0px,0px) scale(1)', opacity: 1 },
        { transform: `translate(${(Math.cos(a) * dist).toFixed(1)}px,${(Math.sin(a) * dist).toFixed(1)}px) scale(.3)`, opacity: 0 }
      ], { duration: 520, easing: DONE_EASE });
      anim.onfinish = () => s.remove();
      anim.oncancel = () => s.remove();
    }
    return true;
  }
  // Ti penso animato (Premi Sintonia V2, livello 5): hearts in the couple's two
  // colours burst up from the bottom of the screen. Nothing with reduced motion.
  const HEART_COLORS = ['var(--us-rosa)', 'var(--us-lilla)'];
  function heartBurst({ doc = typeof document !== 'undefined' ? document : null, count = 18 } = {}) {
    const d = doc;
    if (!d?.body || activeMotion.isReducedMotion()) return false;
    const width = d.documentElement?.clientWidth || 400;
    const height = d.documentElement?.clientHeight || 800;
    for (let i = 0; i < count; i++) {
      const h = d.createElement('span');
      h.className = 'us-heart-burst';
      h.setAttribute('aria-hidden', 'true');
      h.style.background = HEART_COLORS[i % 2];
      const size = `${(16 + Math.random() * 22).toFixed(0)}px`;
      h.style.width = size;
      h.style.height = size;
      h.style.left = `${(width * (0.35 + Math.random() * 0.3)).toFixed(0)}px`;
      h.style.top = `${height}px`;
      d.body.appendChild(h);
      if (typeof h.animate !== 'function') { h.remove(); continue; }
      const dx = (Math.random() - 0.5) * width * 0.9;
      const dy = -height * (0.55 + Math.random() * 0.4);
      const anim = h.animate([
        { transform: 'translate(0px,0px) scale(.4)', opacity: 0 },
        { transform: `translate(${(dx * 0.3).toFixed(0)}px,${(dy * 0.3).toFixed(0)}px) scale(1) rotate(${(Math.random() * 30 - 15).toFixed(0)}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${dx.toFixed(0)}px,${dy.toFixed(0)}px) scale(.8) rotate(${(Math.random() * 40 - 20).toFixed(0)}deg)`, opacity: 0 }
      ], { duration: 1300 + Math.random() * 800, delay: i * 40, easing: DONE_EASE, fill: 'backwards' });
      anim.onfinish = () => h.remove();
      anim.oncancel = () => h.remove();
    }
    return true;
  }
  // Ti penso «lettera» (Sintonia V2, livello 15): a sealed envelope rises in the
  // middle of the screen, opens on its heart and fades away.
  const LETTER_ART = '/assets/derived/rewards/us-think-letter-';
  function letterOpen({ doc = typeof document !== 'undefined' ? document : null } = {}) {
    const d = doc;
    if (!d?.body || activeMotion.isReducedMotion()) return false;
    const box = d.createElement('span');
    box.className = 'us-think-letter';
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = `<img class="is-closed" src="${LETTER_ART}closed-v1.webp" alt="" draggable="false"><img class="is-open" src="${LETTER_ART}open-v1.webp" alt="" draggable="false">`;
    d.body.appendChild(box);
    if (typeof box.animate !== 'function') { box.remove(); return false; }
    const [closed, open] = box.querySelectorAll('img');
    const anim = box.animate([
      { transform: 'translate(-50%,-30%) scale(.6) rotate(-6deg)', opacity: 0, easing: DONE_EASE },
      { transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', opacity: 1, offset: 0.8, easing: 'ease-in' },
      { transform: 'translate(-50%,-62%) scale(.96) rotate(0deg)', opacity: 0 }
    ], { duration: 2600, fill: 'forwards' });
    closed.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0, offset: 0.42 }, { opacity: 0 }], { duration: 2600, fill: 'forwards' });
    open.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1, offset: 0.42 }, { opacity: 1 }], { duration: 2600, fill: 'forwards' });
    anim.onfinish = () => box.remove();
    anim.oncancel = () => box.remove();
    return true;
  }
  // A new item (a memory, an idea) arrives in its list once: a short fade and rise.
  function enter(element) {
    if (!element || typeof element.animate !== 'function' || activeMotion.isReducedMotion()) return false;
    element.animate([{ opacity: 0, transform: 'translateY(8px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: DONE_EASE });
    return true;
  }

  // Il cuore (founder, 29/10/2026, «più reattivo e satisfied, senza coriandoli»):
  // at the touch the heart squeezes and snaps past its size, and one soft wave
  // from rosa to lilla opens around it and fades. The big one (every third
  // heart) snaps higher, with a stronger cue and a second, wider wave. One layer
  // over the page, so a redraw of the button does not cut it.
  const LIKE_COLORS = ['--us-rosa', '--us-lilla'];
  const LIKE_FALLBACK = { '--us-rosa': '#ff7c96', '--us-lilla': '#a98bff', '--us-tu': '#ff7c96', '--us-partner': '#a98bff' };
  function heartColor(d, name) {
    try { return d.defaultView.getComputedStyle(d.documentElement).getPropertyValue(name).trim() || LIKE_FALLBACK[name]; } catch (_) { return LIKE_FALLBACK[name]; }
  }
  // Novità (founder, 30/10/2026): what changed, once per release, only on a
  // phone that already knew US (a new install has nothing to compare).
  function releaseNotesDue(id, { storage, returning = false } = {}) {
    const scope = typeof window !== 'undefined' ? window : globalThis;
    try {
      const store = storage || scope.localStorage;
      const seen = store.getItem('us:whats-new');
      if (seen === String(id)) return false;
      store.setItem('us:whats-new', String(id));
      return Boolean(returning);
    } catch (_) { return false; }
  }
  // Each person counts the hearts they give, on their phone: the 3rd, 6th, … is big.
  function heartTurn(owner, storage) {
    const scope = typeof window !== 'undefined' ? window : globalThis;
    const key = `us:hearts:${owner || 'me'}`;
    try {
      const store = storage || scope.localStorage;
      const count = (Number(store.getItem(key)) || 0) + 1;
      store.setItem(key, String(count));
      return { count, big: count % 3 === 0 };
    } catch (_) { return { count: 0, big: false }; }
  }
  function heart(element, { big = false } = {}) {
    const scope = typeof window !== 'undefined' ? window : globalThis;
    scope.UsFeedback?.[big ? 'success' : 'action']?.();
    const d = element?.ownerDocument;
    if (!element?.getBoundingClientRect || !d?.body || activeMotion.isReducedMotion()) return false;
    const glyph = element.querySelector?.('.us-icon, .think-reaction-glyph, .us-shell-icon') || element;
    const r = (glyph.getBoundingClientRect ? glyph : element).getBoundingClientRect();
    if (!r.width && !r.height) return true;
    const size = Math.round(Math.max(20, r.width) * 1.6);
    const rosa = heartColor(d, LIKE_COLORS[0]), lilla = heartColor(d, LIKE_COLORS[1]);
    const layer = d.createElement('span');
    layer.className = 'us-heart-fx';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = `${Math.round(r.left + r.width / 2)}px`;
    layer.style.top = `${Math.round(r.top + r.height / 2)}px`;
    let pending = 0;
    const settle = () => { if (--pending <= 0) layer.remove(); };
    // Easings go on each step, as in a CSS animation (an option would bend the whole run).
    const out = 'cubic-bezier(.16,1,.3,1)';
    const ring = (width, c) => `inset 0 0 0 ${width}px ${c}`;
    // A wave: a thick rosa ring that opens out, turns lilla and thins away.
    const wave = (reach, delay) => {
      const w = d.createElement('i');
      w.className = 'us-heart-wave';
      w.style.width = w.style.height = `${size}px`;
      w.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
      layer.appendChild(w);
      if (typeof w.animate !== 'function') return;
      pending++;
      const anim = w.animate([
        { scale: 0.8, boxShadow: ring(size / 7, rosa), opacity: 0.85, easing: out },
        { scale: reach, boxShadow: ring(0, lilla), opacity: 0 }
      ], { duration: big ? 520 : 420, delay, fill: 'both' });
      anim.onfinish = settle;
      anim.oncancel = settle;
    };
    wave(big ? 1.9 : 1.55, 30);
    if (big) wave(2.6, 150);
    // The heart: squeezed at the touch, snaps past its size, settles.
    if (typeof glyph.animate === 'function') {
      glyph.animate([
        { scale: 1, easing: 'cubic-bezier(.4,0,1,1)' },
        { scale: 0.72, offset: 0.14, easing: 'cubic-bezier(.2,1.4,.4,1)' },
        { scale: big ? 1.5 : 1.3, offset: 0.48, easing: 'ease-in-out' },
        { scale: big ? 0.94 : 0.96, offset: 0.74, easing: 'ease-out' },
        { scale: 1 }
      ], { duration: big ? 620 : 440 });
    }
    d.body.appendChild(layer);
    if (!pending) layer.remove();
    return true;
  }

  // I cuori (founder, 27/11/2026, prototype https://claude.ai/artifact/2NXZSrS4EypVcsAVBNDRVy):
  // rapid taps add up. Each tap squashes the heart and springs it back, and
  // little hearts fly out in your colour and theirs, on ONE canvas over the
  // page that exists only while they fly; stronger at 3, 6 and 10 (gold from
  // 10). Reduced motion: the light bounce and the number only, no canvas.
  const heartLevel = (n) => (n >= 10 ? 3 : n >= 6 ? 2 : n >= 3 ? 1 : 0);
  function heartCue(n) {
    const scope = typeof window !== 'undefined' ? window : globalThis;
    const feel = n >= 10 && n % 10 === 0 ? 'reveal' : n === 6 ? 'success' : n === 3 ? 'action' : 'tap';
    scope.UsFeedback?.[feel]?.();
    return feel;
  }
  const springs = new WeakMap();
  function heartSquash(element, { level = 0 } = {}) {
    const win = element?.ownerDocument?.defaultView;
    if (!element?.style || typeof win?.requestAnimationFrame !== 'function') return false;
    const reduced = activeMotion.isReducedMotion();
    let s = springs.get(element);
    if (!s) springs.set(element, (s = { x: 1, v: 0, raf: 0, last: 0 }));
    s.x = reduced ? 0.94 : 0.78 - level * 0.03;
    s.v = reduced ? 2 : 9 + level * 2.5;
    element.style.scale = s.x.toFixed(3);
    const step = (t) => {
      const dt = Math.min(0.032, (t - s.last) / 1000 || 0.016);
      s.last = t;
      s.v += (-520 * (s.x - 1) - 15 * s.v) * dt;
      s.x += s.v * dt;
      if (Math.abs(s.v) < 0.002 && Math.abs(s.x - 1) < 0.001) { element.style.scale = ''; s.raf = 0; return; }
      element.style.scale = s.x.toFixed(4);
      s.raf = win.requestAnimationFrame(step);
    };
    if (!s.raf) { s.last = win.performance?.now?.() ?? 0; s.raf = win.requestAnimationFrame(step); }
    return true;
  }
  const HEART_GOLD = '#ffd27a';
  let heartsLayer = null;
  function heartsFx(d) {
    if (heartsLayer?.doc === d) return heartsLayer;
    const win = d.defaultView;
    const canvas = d.createElement('canvas');
    const ctx = typeof win?.requestAnimationFrame === 'function' ? canvas.getContext?.('2d') : null;
    if (!ctx) return null;
    canvas.className = 'us-hearts-fx';
    canvas.setAttribute('aria-hidden', 'true');
    const clock = () => win.performance?.now?.() ?? Date.now();
    let parts = [], raf = 0, w = 0, h = 0, dpr = 1, last = 0;
    const shape = (x, y, s, rot, color, alpha) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha)); ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(0, 3.5); ctx.bezierCurveTo(-7, -1.5, -4.5, -8, 0, -4.2); ctx.bezierCurveTo(4.5, -8, 7, -1.5, 0, 3.5);
      ctx.fill(); ctx.restore();
    };
    // A heart reaching its place says so once (the island's character hops).
    const arrived = (p) => { const fn = p.arrive; p.arrive = null; try { fn(p.i); } catch (_) {} };
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 1 / 60);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      parts = parts.filter((p) => { const on = now - p.born < p.life; if (!on && p.arrive) arrived(p); return on; });
      for (const p of parts) {
        if (now < p.born) continue;
        const k = (now - p.born) / p.life;
        if (p.into) {
          // Into the island: a soft arc (one control point to the side), a little pop
          // at the start, then the heart shrinks into its place and is gone.
          const e = k * (1.6 - 0.6 * k), u = 1 - e;
          const x = u * u * p.x + 2 * u * e * p.cx + e * e * p.to.x, y = u * u * p.y + 2 * u * e * p.cy + e * e * p.to.y;
          shape(x, y, p.s * (k < 0.18 ? 0.7 + k * 2.6 : 1.17 - (k - 0.18)), p.rot + Math.sin(k * 6.2832) * 0.25, p.color, k > 0.9 ? (1 - k) / 0.1 : 1);
          if (k >= 0.92 && p.arrive) arrived(p);
          continue;
        }
        if (p.to) {
          // The send: each heart flies along a curve towards the other person.
          const e = 1 - Math.pow(1 - Math.min(1, k * 1.1), 3);
          shape(p.x + (p.to.x - p.x) * e + Math.sin(e * Math.PI) * p.curve, p.y + (p.to.y - p.y) * e - Math.sin(e * Math.PI) * 40,
            p.s * (1 - e * 0.6), p.rot, p.color, 1 - Math.max(0, (k - 0.8) * 5));
          continue;
        }
        p.vy += 520 * dt; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
        const a = k < 0.1 ? k * 10 : 1 - Math.pow(Math.max(0, k - 0.45) / 0.55, 1.6);
        if (p.dot) { ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.2832); ctx.fill(); }
        else shape(p.x, p.y, p.s * (k < 0.15 ? 0.4 + k * 4 : 1), p.rot, p.color, a);
      }
      ctx.globalAlpha = 1;
      if (parts.length) raf = win.requestAnimationFrame(tick);
      else { raf = 0; canvas.remove(); }
    };
    heartsLayer = {
      doc: d,
      clock,
      colors: () => [heartColor(d, '--us-tu'), heartColor(d, '--us-partner')],
      // below: an element (the bar) whose layer the hearts pass under, so its «×N» stays on top;
      // or a number, the layer itself (into the island: over the toast that says it).
      add(list, below = null) {
        let z = '';
        try { if (typeof below === 'number') z = String(below); else if (below) z = String((parseInt(win.getComputedStyle(below).zIndex, 10) || 1) - 1); } catch (_) { z = ''; }
        canvas.style.zIndex = z;
        if (!canvas.isConnected) {
          w = d.documentElement.clientWidth || win.innerWidth || 0;
          h = d.documentElement.clientHeight || win.innerHeight || 0;
          dpr = Math.min(2, win.devicePixelRatio || 1);
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
          d.body.appendChild(canvas);
        }
        parts.push(...list);
        if (!raf) { last = clock(); raf = win.requestAnimationFrame(tick); }
      }
    };
    return heartsLayer;
  }
  function heartsFrom(element) {
    const d = element?.ownerDocument;
    if (!element?.getBoundingClientRect || !d?.body || activeMotion.isReducedMotion()) return null;
    const r = element.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    const fx = heartsFx(d);
    return fx ? { fx, d, x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }
  function heartSpray(element, { level = 0, below = null } = {}) {
    const at = heartsFrom(element);
    if (!at) return false;
    const [tu, partner] = at.fx.colors(), born = at.fx.clock(), list = [];
    for (let i = 0; i < 7 + level * 4; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * (1.6 + level * 0.35);
      const v = 220 + Math.random() * 180 + level * 60;
      list.push({ x: at.x, y: at.y - 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: 1.1 + Math.random() * 0.9 + level * 0.15,
        rot: (Math.random() - 0.5) * 0.6, spin: (Math.random() - 0.5) * 3, color: level >= 3 && i % 5 === 0 ? HEART_GOLD : i % 2 ? tu : partner,
        born, life: 900 + Math.random() * 400 + level * 120, dot: Math.random() < 0.25 });
    }
    at.fx.add(list, below);
    return true;
  }
  // The send: the hearts leave towards the other person (by default up, on their side).
  // into (I cuoricini nell'isola, 27/11/2026): they rise in arcs to `to` (the other
  // person's character in the island, personaggi.js) and shrink into it; onArrive(i)
  // once per heart there. Returns the ms until the last one arrives (or false).
  function heartFlight(element, { to = null, count = 1, below = null, into = false, onArrive = null } = {}) {
    const at = heartsFrom(element);
    if (!at) return false;
    const target = to || { x: (at.d.documentElement.clientWidth || 360) * 0.74, y: 64 };
    const [tu, partner] = at.fx.colors(), born = at.fx.clock(), list = [];
    const n = Math.min(18, 4 + count);
    if (into && to) {
      let end = 0;
      for (let i = 0; i < n; i++) {
        const x = at.x + (Math.random() - 0.5) * 26, y = at.y + (Math.random() - 0.5) * 16;
        const side = i % 2 ? 1 : -1, lift = 70 + Math.random() * 110;
        const life = 820 + Math.random() * 180, start = born + i * 42;
        end = Math.max(end, start - born + life * 0.92);
        list.push({ into: true, i, x, y, to: target, cx: (x + target.x) / 2 + side * lift, cy: (y + target.y) / 2 + (Math.random() - 0.3) * 60,
          s: 1.3 + Math.random() * 0.7, rot: (Math.random() - 0.5) * 0.5, color: count >= 10 && i % 4 === 0 ? HEART_GOLD : i % 2 ? tu : partner,
          born: start, life, arrive: typeof onArrive === 'function' ? onArrive : null });
      }
      // Over the toast that says it (--us-layer-toast), so they reach the island unbroken.
      let z = 10401;
      try { z = (parseInt(at.d.defaultView.getComputedStyle(at.d.documentElement).getPropertyValue('--us-layer-toast'), 10) || 10400) + 1; } catch (_) { z = 10401; }
      at.fx.add(list, typeof below === 'number' ? below : z);
      return Math.round(end);
    }
    for (let i = 0; i < n; i++) {
      list.push({ x: at.x + (Math.random() - 0.5) * 30, y: at.y + (Math.random() - 0.5) * 20, to: target, curve: (Math.random() - 0.5) * 120,
        s: 1.4 + Math.random() * 0.8, rot: (Math.random() - 0.5) * 0.5, color: i % 2 ? tu : partner, born: born + i * 35, life: 760 + i * 20 });
    }
    at.fx.add(list, below);
    return true;
  }
  // What a screen reader hears («Cuore mandato», «3 cuori», «Cuore tolto»).
  function heartSay(text, status = null) {
    const d = status?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    let el = status || d?.getElementById('usHeartStatus');
    if (!el && d?.body) {
      el = d.createElement('p');
      el.id = 'usHeartStatus';
      el.className = 'us-sr';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      d.body.appendChild(el);
    }
    if (el) el.textContent = text;
  }
  // The reply heart («Resta e cresce»): the first tap gives it; every further
  // tap keeps it and adds a burst and «×N» on the button. Visual only.
  function heartMore(button, n, { status = null } = {}) {
    if (!button?.querySelector) return false;
    const level = Math.min(2, heartLevel(n));
    const glyph = button.querySelector('.us-icon, .think-reaction-glyph') || button;
    if (n > 1) heartSquash(glyph, { level });
    heartSpray(glyph, { level });
    if (n > 1) heartCue(n);
    let badge = button.querySelector('.us-heart-count');
    if (n > 1) {
      if (!badge) {
        badge = button.ownerDocument.createElement('span');
        badge.className = 'us-heart-count';
        badge.setAttribute('aria-hidden', 'true');
        button.appendChild(badge);
      }
      badge.textContent = `×${n}`;
      if (!activeMotion.isReducedMotion() && typeof badge.animate === 'function') badge.animate([{ scale: 1.5 }, { scale: 1 }], { duration: 300, easing: 'cubic-bezier(.2,1.6,.4,1)' });
    } else badge?.remove();
    heartSay(n > 1 ? `${n} cuori` : 'Cuore mandato', status);
    return true;
  }
  // Hold to take it back (~650 ms, a border fills while holding); Backspace or
  // Delete from the keyboard. A hold never also counts as a tap.
  function heartHoldRing(button, ms) {
    const d = button.ownerDocument;
    const r = button.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const w = Math.round(r.width) + 6, h = Math.round(r.height) + 6;
    let radius = 0;
    try { radius = parseFloat(d.defaultView.getComputedStyle(button).borderTopLeftRadius) || 0; } catch (_) { /* square */ }
    const ns = 'http://www.w3.org/2000/svg';
    const svg = d.createElementNS(ns, 'svg');
    const rect = d.createElementNS(ns, 'rect');
    Object.entries({ class: 'us-heart-hold', 'aria-hidden': 'true', width: w, height: h, viewBox: `0 0 ${w} ${h}` }).forEach(([k, v]) => svg.setAttribute(k, String(v)));
    Object.entries({ x: 1.5, y: 1.5, width: w - 3, height: h - 3, rx: Math.min(radius + 1.5, (h - 3) / 2), pathLength: 100 }).forEach(([k, v]) => rect.setAttribute(k, String(v)));
    svg.appendChild(rect);
    button.appendChild(svg);
    if (typeof rect.animate === 'function') rect.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: ms, easing: 'linear', fill: 'forwards' });
    else rect.style.strokeDashoffset = '0';
    return svg;
  }
  function heartPress(root, { selector, held = () => true, onHold, holdMs = 650 } = {}) {
    if (!root?.addEventListener || !selector || typeof onHold !== 'function') return false;
    const win = root.ownerDocument?.defaultView || globalThis;
    let timer = 0, ring = null, target = null, swallow = false, swallowTimer = 0;
    const stop = () => { if (timer) win.clearTimeout(timer); timer = 0; ring?.remove(); ring = null; target = null; };
    const release = () => {
      stop();
      if (swallow) { win.clearTimeout(swallowTimer); swallowTimer = win.setTimeout(() => { swallow = false; }, 450); }
    };
    root.addEventListener('pointerdown', (event) => {
      swallow = false;
      stop();
      const button = event.target?.closest?.(selector);
      if (!button || button.disabled || (event.pointerType === 'mouse' && event.button !== 0) || !held(button)) return;
      target = button;
      ring = heartHoldRing(button, holdMs);
      timer = win.setTimeout(() => {
        const el = target;
        stop();
        swallow = true;
        heartSay('Cuore tolto');
        onHold(el);
      }, holdMs);
    });
    root.addEventListener('pointerup', release);
    root.addEventListener('pointercancel', release);
    root.addEventListener('pointerout', (event) => { if (target && !target.contains(event.relatedTarget)) release(); });
    root.addEventListener('click', (event) => {
      if (!swallow || !event.target?.closest?.(selector)) return;
      swallow = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    root.addEventListener('contextmenu', (event) => { if (event.target?.closest?.(selector)) event.preventDefault(); });
    root.addEventListener('keydown', (event) => {
      if (event.key !== 'Backspace' && event.key !== 'Delete') return;
      const button = event.target?.closest?.(selector);
      if (!button || !held(button)) return;
      event.preventDefault();
      heartSay('Cuore tolto');
      onHold(button);
    });
    return true;
  }

  return {
    install,
    // Gesti fluidi (1.7.0): the shared decisions every drag uses.
    gesture: Object.freeze({
      config: GESTURE,
      exclude: GESTURE_EXCLUDE,
      axis: gestureAxis,
      velocity: gestureVelocity,
      sheetOffset,
      sheetRelease,
      excluded: gestureExcluded,
      scrolledFromTop,
      nearEdge
    }),
    pinch: Object.freeze({
      config: PINCH,
      distance: pinchDistance,
      ratio: pinchRatio,
      step: pinchStep,
      levelStep,
      clampPan,
      zoomAt
    }),
    photoZoom,
    createFeedback,
    done,
    enter,
    heartBurst,
    letterOpen,
    heart,
    heartTurn,
    heartLevel,
    heartCue,
    heartSquash,
    heartSpray,
    heartFlight,
    heartMore,
    heartPress,
    heartSay,
    releaseNotesDue,
    auroraPulse: () => activeAurora(),
    playOnce: (element, className, duration) => activePlayOnce(element, className, duration),
    confirm: (options) => confirmSurface(options),
    // A one-button information sheet on the same canonical surface.
    notice: (options) => confirmSurface({ ...options, single: true }),
    isReducedMotion: () => activeMotion.isReducedMotion(),
    onMotionPreferenceChange: (listener) => activeMotion.onChange(listener),
    cancelSurfaceExit: (root) => activeSurfaceMotion.cancelExit(root),
    exitSurface: (root, finalize) => activeSurfaceMotion.exit(root, finalize)
  };
});
