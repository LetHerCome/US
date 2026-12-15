(() => {
  'use strict';

  const BUILD = document.querySelector('meta[name="us-build"]')?.content || 'fix4-unknown';
  // A refresh navigation is only a cache-bypass transport. Keep the user's
  // actual deep-link query, but remove the temporary update token once loaded.
  try {
    const currentUrl = new URL(window.location.href);
    if (currentUrl.searchParams.has('us-refresh')) {
      currentUrl.searchParams.delete('us-refresh');
      history.replaceState(history.state, '', currentUrl.pathname + currentUrl.search + currentUrl.hash);
    }
  } catch (_) {}
  const statusBar = document.getElementById('appStatusBar');
  const updateBar = document.getElementById('appUpdateBar');
  const updateBtn = document.getElementById('appUpdateBtn');
  const onlineBadge = document.getElementById('onlineBadge');
  const PROFILE_CACHE_KEY = 'us:fix4:last-profile';
  // I cuori (27/11/2026): the Ti penso heart counts rapid taps (one send per combo, app.js usNavHeartTap).
  const IMPORTANT_ACTIONS = '#todaySaveBtn,#momentUploadBtn,.quest-confirm,.quest-reroll,#pushDisableBtn';
  let statusTimer = null;
  let updateCheckTimer = null;
  let keyboardOpen = false;

  function canUsePwaUpdates() {
    return !window.__US_LOCAL_DEV__ && window.UsPlatform?.canUsePwaUpdates !== false;
  }

  function syncRuntimeLayout() {
    document.body.classList.toggle('us-status-visible', Boolean(statusBar && !statusBar.hidden));
    document.body.classList.toggle('us-update-visible', Boolean(updateBar && !updateBar.hidden));
  }

  // The fields that bring up the keyboard (a checkbox or a range does not).
  const TYPING_FIELD = 'textarea,select,[contenteditable="true"],input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="file"]):not([type="color"]):not([type="image"])';
  const isTypingField = (el) => Boolean(el?.matches?.(TYPING_FIELD));
  // La tastiera (30/11/2026). The Android app (Capacitor 8 pads the WebView
  // over the keyboard) and the iPhone app (@capacitor/keyboard, resize
  // "native") shrink the whole page with the keyboard, innerHeight too; a
  // browser shrinks only the visible part. So the keyboard is measured
  // against the tallest page seen at this width with a field in focus (the
  // whole page whenever nothing is in focus), never against innerHeight.
  let fullHeight = 0;
  let fullWidth = 0;
  // The native keyboard says it before it moves (keyboardWillShow/Hide):
  // its height, 0 once it goes; -1 without the plugin (browser, older apps).
  let nativeKeyboard = -1;

  function setKeyboardOpen(next) {
    if (next === keyboardOpen) return;
    keyboardOpen = next;
    document.body.classList.toggle('us-keyboard-open', keyboardOpen);
  }

  function setViewportHeight() {
    const viewport = window.visualViewport;
    const height = Math.max(320, Math.round(viewport?.height || window.innerHeight || document.documentElement.clientHeight));
    document.documentElement.style.setProperty('--us-viewport-height', `${height}px`);
    // iOS pans the visible area down over the page to show the field being typed in.
    document.documentElement.style.setProperty('--us-viewport-top', `${Math.max(0, Math.round(viewport?.offsetTop || 0))}px`);
    const focused = isTypingField(document.activeElement);
    const page = Math.max(window.innerHeight || height, document.documentElement.clientHeight || height, height);
    const width = Math.round(window.innerWidth || document.documentElement.clientWidth || 0);
    if (width !== fullWidth) { fullWidth = width; fullHeight = 0; }
    fullHeight = focused ? Math.max(fullHeight, page) : page;
    setKeyboardOpen(Boolean(focused && nativeKeyboard !== 0 && (nativeKeyboard > 0 || fullHeight - height > 120)));
  }

  // iPhone app only. The keyboard plugin hides the bar with «Fine» over the
  // keys, so a tap outside the fields puts the keyboard away, as in the
  // iPhone's own apps (a tap on a button or a field keeps it; a scroll is no
  // tap). The keyboard takes the colours of Giorno or Notte, not the phone's.
  function setupNativeKeyboard() {
    const platform = window.UsPlatform;
    if (platform?.platformName !== 'ios' || !platform.isPluginAvailable?.('Keyboard')) return;
    const keyboard = platform.getNativePlugin?.('Keyboard');
    const paintKeyboard = () => {
      try { keyboard?.setStyle?.({ style: document.documentElement.dataset.usLuce === 'giorno' ? 'LIGHT' : 'DARK' })?.catch?.(() => {}); } catch (_) {}
    };
    paintKeyboard();
    try { new MutationObserver(paintKeyboard).observe(document.documentElement, { attributes: true, attributeFilter: ['data-us-luce'] }); } catch (_) {}
    const KEEPS_KEYBOARD = `${TYPING_FIELD},label,button,a,summary,[role="button"],[role="option"],[role="switch"],[role="tab"]`;
    let down = null;
    document.addEventListener('pointerdown', (event) => {
      down = keyboardOpen && event.isPrimary !== false ? { x: event.clientX, y: event.clientY } : null;
    }, true);
    document.addEventListener('pointerup', (event) => {
      const start = down;
      down = null;
      if (!start || !keyboardOpen || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
      if (event.target?.closest?.(KEEPS_KEYBOARD)) return;
      const active = document.activeElement;
      if (isTypingField(active)) active.blur();
    }, true);
    document.addEventListener('pointercancel', () => { down = null; }, true);
  }

  function keepFocusedControlVisible() {
    const active = document.activeElement;
    if (!isTypingField(active)) return;
    const viewportBottom = window.visualViewport?.height || window.innerHeight;
    const rect = active.getBoundingClientRect();
    if (rect.bottom > viewportBottom - 18 || rect.top < 8) {
      active.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    }
  }

  function showStatus(message, kind = 'offline', timeout = 0) {
    if (!statusBar) return;
    if (statusTimer) clearTimeout(statusTimer);
    const replaced = !statusBar.hidden && statusBar.textContent !== message;
    statusBar.dataset.kind = kind;
    statusBar.textContent = message;
    statusBar.hidden = false;
    // A new line comes in again from above, as a new pill does in the design.
    if (replaced && statusBar.style && typeof statusBar.getBoundingClientRect === 'function') {
      statusBar.style.animation = 'none';
      statusBar.getBoundingClientRect();
      statusBar.style.animation = '';
    }
    syncRuntimeLayout();
    if (timeout > 0) statusTimer = setTimeout(() => hideStatus(), timeout);
  }

  // The pill leaves as in the design: a 220 ms fade in place. The bar itself
  // hides at once (state, layout, screen readers); a still copy fades.
  function fadeAway(bar) {
    try {
      if (!bar || bar.hidden || typeof bar.cloneNode !== 'function' || typeof bar.animate !== 'function') return;
      const root = document.documentElement;
      if (root?.dataset?.usMotion === 'reduced' || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
      const r = bar.getBoundingClientRect();
      if (!r.width) return;
      const copy = bar.cloneNode(true);
      copy.removeAttribute('id');
      copy.removeAttribute('role');
      copy.removeAttribute('aria-live');
      copy.setAttribute('aria-hidden', 'true');
      copy.classList.add('us-pill-ghost');
      const set = (k, v) => copy.style.setProperty(k, v, 'important');
      set('position', 'fixed'); set('left', `${r.left}px`); set('top', `${r.top}px`);
      set('right', 'auto'); set('bottom', 'auto'); set('width', `${r.width}px`); set('margin', '0');
      set('transform', 'none'); set('pointer-events', 'none'); set('animation', 'none');
      bar.after(copy);
      const out = copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
      const drop = () => copy.remove();
      out.finished.then(drop, drop);
      setTimeout(drop, 400);
    } catch (_) {}
  }

  function hideStatus() {
    if (!statusBar) return;
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = null;
    fadeAway(statusBar);
    statusBar.hidden = true;
    syncRuntimeLayout();
  }

  // M12A — healthy connectivity shows nothing. A definite offline state is
  // shown at once; a mere "connecting…" badge must last CONNECTING_GRACE_MS
  // before it is worth the user's attention (no flashes of network noise).
  const CONNECTING_GRACE_MS = 5000;
  let connectingTimer = null;
  function clearConnectingTimer() {
    if (connectingTimer !== null) clearTimeout(connectingTimer);
    connectingTimer = null;
  }
  function syncNetworkUi() {
    if (!navigator.onLine) {
      clearConnectingTimer();
      showStatus('Sei offline. Riprendo appena torni online.', 'offline');
      return;
    }
    if (onlineBadge?.classList.contains('warn')) {
      const show = () => {
        connectingTimer = null;
        if (!navigator.onLine || !onlineBadge?.classList.contains('warn')) return;
        const detail = onlineBadge.textContent?.replace(/^●\s*/, '').trim() || 'Connessione in corso…';
        showStatus(detail, 'offline');
      };
      if (statusBar && !statusBar.hidden) show();
      else if (connectingTimer === null) connectingTimer = setTimeout(show, CONNECTING_GRACE_MS);
      return;
    }
    clearConnectingTimer();
    hideStatus();
  }

  function saveProfileSnapshot() {
    try {
      if (window.usProfile?.id && window.usProfile?.couple_id) {
        localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(window.usProfile));
        return true;
      }
    } catch (_) {}
    return false;
  }

  function rescueOfflineProfile() {
    if (navigator.onLine || window.usProfile) return;
    // MC3: offline snapshots are not membership authority. initCloud keeps the
    // private shell covered until both server checks succeed.
    showStatus('Sei offline. Riconnettiti per verificare il tuo spazio.', 'offline');
  }

  function updateBusyElement(el) {
    if (!(el instanceof Element)) return;
    if (el.matches('button')) {
      const text = (el.textContent || '').trim();
      const busy = el.disabled && /salv|caric|attiv|aggiorn|invio|preparo|sincron/i.test(text);
      el.classList.toggle('us-action-busy', busy);
      if (busy) el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy');
    }
    if (el.matches('.empty-state')) {
      const text = (el.textContent || '').toLowerCase();
      if (/caric|preparo|aggiorn|sincron/.test(text)) el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy');
    }
  }

  function markBusyStates(root = document) {
    if (root instanceof Element) updateBusyElement(root);
    root.querySelectorAll?.('button,.empty-state').forEach(updateBusyElement);
  }

  const A11Y_LABELS = [
    ['.memory-refresh', 'Aggiorna il ricordo'],
    ['.moment-delete', 'Elimina ricordo'],
    ['.us-story-close', 'Chiudi la Story'],
    ['.us-story-add-only', 'Aggiungi una Story'],
    ['.us-camera-icon-btn', 'Azione fotocamera']
  ];
  function ensureAccessibility(root = document) {
    A11Y_LABELS.forEach(([selector, label]) => {
      if (root instanceof Element && root.matches(selector) && !root.getAttribute('aria-label')) root.setAttribute('aria-label', label);
      root.querySelectorAll?.(selector).forEach((el) => { if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', label); });
    });
  }

  function localizeRuntimeLabels() {
    if (typeof window.bondRankTitle === 'function') {
      window.bondRankTitle = (level) => {
        // Same names as app.js bondRankTitle (founder decision, 2026-10-14).
        if (level <= 1) return 'Primo legame';
        if (level === 2) return 'Complici';
        if (level === 3) return 'In sintonia';
        if (level === 4) return 'Stessa frequenza';
        if (level <= 7) return 'Intesa rara';
        if (level <= 12) return 'Indivisibili';
        if (level <= 20) return 'Legame leggendario';
        return 'Noi, senza limite';
      };
    }
    if (typeof window.questCategoryLabel === 'function') {
      const map = { connection: 'Connessione', fun: 'Divertimento', adventure: 'Avventura', discover: 'Scoperta', memory: 'Ricordo', surprise: 'Sorpresa', chill: 'Relax' };
      window.questCategoryLabel = (category) => map[category] || category;
    }
  }

  function isImportantError(message) {
    return /errore|non riesco|non disponibile|offline|connessione non pronta|sync non pronta|permess|disattivat/i.test(message || '');
  }

  function wrapToast() {
    const original = window.toast;
    if (typeof original !== 'function' || original.__fix4Wrapped) return;
    // An important error becomes the status pill at the top; it is not also
    // shown as a toast under it (one Avviso, one message). Options pass through.
    const wrapped = function(message, options) {
      if (statusBar && isImportantError(String(message || ''))) showStatus(String(message), 'error', 6500);
      else original(message, options);
    };
    wrapped.__fix4Wrapped = true;
    window.toast = wrapped;
  }

  function preventRapidDoubleTap(event) {
    const button = event.target?.closest?.(IMPORTANT_ACTIONS);
    if (!button || button.disabled) return;
    const now = performance.now();
    const last = Number(button.dataset.usLastTap || 0);
    if (last && now - last < 650) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    button.dataset.usLastTap = String(now);
  }

  async function checkForUpdate() {
    if (!canUsePwaUpdates() || !navigator.onLine || !updateBar) return;
    try {
      const response = await fetch(`/version.json?ts=${Date.now()}`, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } });
      if (!response.ok) return;
      const payload = await response.json();
      if (payload?.version && payload.version !== BUILD) {
        updateBar.hidden = false;
        syncRuntimeLayout();
      }
    } catch (_) {}
  }

  async function applyUpdate() {
    if (!canUsePwaUpdates() || !updateBtn) return;
    updateBtn.disabled = true;
    updateBtn.textContent = 'Aggiorno…';
    try {
      const registration = await navigator.serviceWorker?.getRegistration?.();
      await registration?.update?.();
      registration?.waiting?.postMessage?.({ type: 'US_SKIP_WAITING' });
    } catch (_) {
      // The navigation below is still the source-of-truth refresh path.
    }
    const refreshUrl = new URL(window.location.href);
    refreshUrl.searchParams.set('us-refresh', String(Date.now()));
    window.location.replace(refreshUrl.href);
  }

  function setupUpdateChecks() {
    if (!canUsePwaUpdates()) {
      if (updateBar) updateBar.hidden = true;
      syncRuntimeLayout();
      return;
    }
    if (updateBtn) updateBtn.addEventListener('click', applyUpdate, { passive: true });
    checkForUpdate();
    if (updateCheckTimer) clearInterval(updateCheckTimer);
    updateCheckTimer = setInterval(() => { if (!document.hidden) checkForUpdate(); }, 5 * 60 * 1000);
  }

  function setupMutationObserver() {
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.target === onlineBadge || onlineBadge?.contains(record.target)) syncNetworkUi();
        if (record.target instanceof Element) updateBusyElement(record.target);
        record.addedNodes.forEach((node) => {
          if (node.nodeType !== Node.ELEMENT_NODE) return;
          markBusyStates(node);
          ensureAccessibility(node);
        });
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled'] });
  }

  window.addEventListener('online', () => {
    showStatus('Di nuovo online. Sincronizzo…', 'online', 2200);
    setTimeout(() => {
      if (typeof window.hydrateCloud === 'function' && window.usProfile) window.hydrateCloud().catch?.(() => {});
      if (typeof window.refreshWebPushUi === 'function') window.refreshWebPushUi().catch?.(() => {});
      checkForUpdate();
    }, 250);
  });
  window.addEventListener('offline', () => { rescueOfflineProfile(); syncNetworkUi(); });
  window.addEventListener('resize', setViewportHeight, { passive: true });
  window.visualViewport?.addEventListener('resize', () => { setViewportHeight(); setTimeout(keepFocusedControlVisible, 60); }, { passive: true });
  window.visualViewport?.addEventListener('scroll', setViewportHeight, { passive: true });
  document.addEventListener('focusin', () => setTimeout(() => { setViewportHeight(); keepFocusedControlVisible(); }, 220));
  document.addEventListener('focusout', () => setTimeout(setViewportHeight, 120));
  // The native keyboard (@capacitor/keyboard sends these on window): the bar
  // and the floating pills leave as the keyboard starts to rise, not after.
  window.addEventListener('keyboardWillShow', (event) => {
    nativeKeyboard = Math.max(0, Math.round(Number(event?.keyboardHeight) || 0));
    setViewportHeight();
  });
  window.addEventListener('keyboardDidShow', () => { setViewportHeight(); keepFocusedControlVisible(); });
  window.addEventListener('keyboardWillHide', () => { nativeKeyboard = 0; setViewportHeight(); });
  setupNativeKeyboard();
  document.addEventListener('click', preventRapidDoubleTap, true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      setViewportHeight();
      saveProfileSnapshot();
      rescueOfflineProfile();
      if (!window.UsForeground?.shortAway?.()) (window.usAfterForeground || ((task) => task()))(checkForUpdate, 2500);
    }
  });

  setViewportHeight();
  localizeRuntimeLabels();
  wrapToast();
  ensureAccessibility();
  markBusyStates();
  setupMutationObserver();
  setupUpdateChecks();
  syncNetworkUi();
  syncRuntimeLayout();

  let profileAttempts = 0;
  const profileTimer = setInterval(() => {
    profileAttempts += 1;
    if (saveProfileSnapshot() || profileAttempts > 40) clearInterval(profileTimer);
    if (!navigator.onLine) rescueOfflineProfile();
    wrapToast();
  }, 250);
})();
