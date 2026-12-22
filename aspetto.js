/* Aspetto: Giorno e Notte (founder, 24/11/2026, tavola «US · Quaderno, giorno
   e notte»: «applica il tema light e quello dark con la possibilità di scelta
   nelle impostazioni»). Giorno is the Quaderno (carta, foglio, inchiostro,
   ceralacca: giorno.css); Notte is the night US already has. The choice is
   per phone (localStorage): Automatico follows the phone's light or dark
   theme (the founder's pick), or Giorno, or Notte. It sets <html
   data-us-luce="giorno|notte">; index.html runs the same few lines before
   the first paint, so the page never flashes the wrong light. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.UsAspetto = api;
})(typeof window !== 'undefined' ? window : null, function (win) {
  'use strict';

  const KEY = 'us:aspetto:v1';
  const CHOICES = Object.freeze(['auto', 'giorno', 'notte']);
  const THEME = Object.freeze({ giorno: '#f3ece1', notte: '#120d11' });

  const read = () => {
    try { const v = win?.localStorage?.getItem(KEY); return CHOICES.includes(v) ? v : 'auto'; } catch (_) { return 'auto'; }
  };
  const dark = () => {
    try { return Boolean(win?.matchMedia?.('(prefers-color-scheme: dark)').matches); } catch (_) { return true; }
  };
  // The light a choice gives right now.
  const luceOf = (choice, isDark) => (choice === 'giorno' || choice === 'notte' ? choice : (isDark ? 'notte' : 'giorno'));

  function apply() {
    const doc = win?.document;
    if (!doc) return null;
    const luce = luceOf(read(), dark());
    const html = doc.documentElement;
    if (html.dataset.usLuce !== luce) html.dataset.usLuce = luce;
    doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME[luce]);
    doc.querySelector('meta[name="color-scheme"]')?.setAttribute('content', luce === 'giorno' ? 'light' : 'dark');
    return luce;
  }

  function set(choice) {
    if (!CHOICES.includes(choice)) return null;
    try { win?.localStorage?.setItem(KEY, choice); } catch (_) { /* this visit only */ }
    const luce = apply();
    try { win?.dispatchEvent?.(new win.CustomEvent('us:aspetto', { detail: { choice, luce } })); } catch (_) { /* old webview */ }
    return luce;
  }

  // Automatico: the phone switching light or dark (often at sunset) follows at once.
  try {
    const query = win?.matchMedia?.('(prefers-color-scheme: dark)');
    const onChange = () => { if (read() === 'auto') apply(); };
    if (query?.addEventListener) query.addEventListener('change', onChange);
    else if (query?.addListener) query.addListener(onChange);
  } catch (_) { /* no media queries */ }
  apply();

  // The phone's clock and battery (22/12/2026): dark on paper, light on the
  // photo and on every dark cover. The shell starts light (capacitor.config);
  // in Giorno the app looks at what is really under the status bar, so a new
  // sheet or viewer needs no list to be added to.
  const parseColor = (value) => {
    const n = String(value || '').match(/rgba?\(([^)]+)\)/)?.[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return n && n.length >= 3 ? [n[0], n[1], n[2], n.length > 3 ? n[3] : 1] : null;
  };
  // layers: from the top one down, [r,g,b,alpha]; base: the page under them.
  const isLight = (layers, base) => {
    const rgb = [0, 0, 0];
    let left = 1;
    for (const [r, g, b, a] of [...layers, base]) {
      rgb[0] += r * a * left; rgb[1] += g * a * left; rgb[2] += b * a * left;
      left *= 1 - a;
      if (left < 0.02) break;
    }
    return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) > 140;
  };
  const PAPER = [243, 236, 225, 1], NIGHT = [18, 13, 17, 1];
  function lightUnderBar() {
    const doc = win.document, html = doc.documentElement;
    if (html.dataset.usLuce !== 'giorno') return false;
    const home = doc.getElementById('homeHero');
    const photo = Boolean(doc.getElementById('home')?.classList.contains('active') && home?.classList.contains('has-home-photo') && !html.hasAttribute('data-us-scrolled'));
    const layers = [];
    for (const el of doc.elementsFromPoint(Math.round(win.innerWidth * 0.2), 10)) {
      if (el === doc.body || el === html || (el.closest('.app') && !el.closest('[role="dialog"],[data-us-modal]'))) break;
      if (/^(IMG|VIDEO|CANVAS)$/.test(el.tagName)) { layers.push(NIGHT); break; }
      const style = win.getComputedStyle(el);
      if (style.backgroundImage.includes('url(')) { layers.push(NIGHT); break; }
      const color = parseColor(style.backgroundImage) || parseColor(style.backgroundColor);
      if (color && color[3] > 0) layers.push([color[0], color[1], color[2], color[3] * Number(style.opacity || 1)]);
    }
    return isLight(layers, photo ? NIGHT : PAPER);
  }
  let barShown = null, gestureShown = null, barTimer = 0, barSettle = 0;
  function paintBar() {
    const platform = win?.UsPlatform, bars = platform?.isNative ? platform.getNativePlugin?.('SystemBars') : null;
    if (!bars) return;
    const send = (options) => { try { Promise.resolve(bars.setStyle(options)).catch(() => {}); } catch (_) { /* old shell */ } };
    let style = 'DARK';
    try { style = lightUnderBar() ? 'LIGHT' : 'DARK'; } catch (_) { /* old webview: as before */ }
    if (style !== barShown) { barShown = style; send({ style, bar: 'StatusBar' }); }
    // The gesture handle sits on the page's paper. Android only: iOS has one
    // style and would give it to the clock whatever the bar named.
    const gesture = win.document.documentElement.dataset.usLuce === 'giorno' ? 'LIGHT' : 'DARK';
    if (platform.platformName === 'android' && gesture !== gestureShown) { gestureShown = gesture; send({ style: gesture, bar: 'NavigationBar' }); }
  }
  // Once soon after a change, once when its entrance or exit has ended.
  function queueBar() {
    if (!barTimer) barTimer = win.setTimeout(() => { barTimer = 0; paintBar(); }, 120);
    win.clearTimeout(barSettle);
    barSettle = win.setTimeout(paintBar, 520);
  }
  function watchBar() {
    if (!win?.UsPlatform?.isNative || typeof win.MutationObserver !== 'function') return;
    const observer = new win.MutationObserver(queueBar);
    observer.observe(win.document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'aria-hidden'] });
    observer.observe(win.document.documentElement, { attributes: true, attributeFilter: ['data-us-luce', 'data-us-scrolled'] });
    queueBar();
  }

  // Profilo › Aspetto: three choices, one checked; a tap applies it at once.
  function paintChoices() {
    const current = read();
    win?.document?.querySelectorAll('[data-us-aspetto]').forEach((button) => {
      button.setAttribute('aria-checked', String(button.dataset.usAspetto === current));
    });
  }
  function bind() {
    const doc = win?.document;
    if (!doc) return;
    paintChoices();
    watchBar();
    doc.addEventListener('click', (event) => {
      const button = event.target?.closest?.('[data-us-aspetto]');
      if (!button) return;
      set(button.dataset.usAspetto);
      paintChoices();
    });
  }
  if (win?.document) {
    if (win.document.readyState === 'loading') win.document.addEventListener('DOMContentLoaded', bind, { once: true });
    else bind();
  }

  return Object.freeze({ KEY, CHOICES, choice: read, luce: () => luceOf(read(), dark()), luceOf, set, apply, isLight });
});
