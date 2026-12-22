/* L'editor dell'avatar (founder, grill del 10/12/2026; tavola «Avatar di US»:
   Editor, Primo accesso, Chi ha già l'app). One full-screen sheet with three
   ways in:
   - 'edit'      from the angolo and the Profilo: change your avatar and outfit;
   - 'first'     the first time (onboarding, intro): Lui or Lei, then the editor;
                 «Da zero» starts from neither; «Più tardi» saves nothing: until you build
                 it you are the character to unlock (personaggi.js, mistero);
   - 'existing'  once after the update: your character became an avatar, start
                 from it («Sistemalo») or keep it («Va bene così»).
   The avatar follows your finger and nods when touched; it blinks. Saving goes
   through UsPersonaggi.saveAvatar (set_my_avatar, set_my_character_look). */
(function (w) {
  'use strict';
  if (!w || !w.document) return;
  const d = w.document;
  const A = () => w.UsAvatar;
  const P = () => w.UsPersonaggi;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const reduced = () => d.documentElement.dataset.usMotion === 'reduced' || Boolean(w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const SEEN_KEY = (id) => `us:avatar-esistenti:v1:${id || ''}`;

  let root = null, state = null, raf = 0, blinkTimer = 0, onDone = null;

  const genderOf = (face) => (String(face || '').startsWith('lui_') ? 'lui' : 'lei');
  const STARTS = () => ({
    lui: { face: 'lui_tranquillo', hair: 'corti_lui', hairColor: 'castano', skin: 'miele' },
    lei: { face: 'lei_dolce', hair: 'mossi', hairColor: 'nero', skin: 'latte' },
    zero: { face: 'lui_tranquillo', hair: 'caschetto', hairColor: 'castano', skin: 'miele' }
  });
  const seen = () => { try { w.localStorage?.setItem(SEEN_KEY(w.usProfile?.id), '1'); } catch (_) { /* private mode: it can ask again */ } };

  function colorOf() {
    const role = P()?.myRole?.() || 'francesco';
    const v = getComputedStyle(d.documentElement).getPropertyValue(role === 'beatrice' ? '--us-lilla' : '--us-rosa').trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v : (role === 'beatrice' ? '#A98BFF' : '#FF7C96');
  }
  // One avatar as an inline SVG (UsPersonaggi.avatarSvg caches and gives unique ids).
  // While you choose, the big one is the drawing (follows the finger, blinks, nods): a live head
  // built at every tap froze the phone (13/12/2026). The live head (founder, 13/12 sera: «l'unica
  // parte dove l'avatar dovrebbe essere vivo») comes when you stop: the look you opened with is
  // usually built already (no cost); a new look is built after SETTLE_MS without a tap, once.
  function draw(a, { size, expr = 'normale', look = [0, 0], head = state?.head, face = state?.face, live = false } = {}) {
    return P().avatarSvg(a, { size, expr, look, color: colorOf(), head, face, live });
  }
  const SETTLE_MS = 2000;
  const vivo = () => Boolean(w.UsAvatarVivo?.hasPack) && !reduced();
  const liveBig = () => root?.querySelector('.us-ave-stage [data-ave-big] bot-avatar');
  const lookKey = () => JSON.stringify([state?.avatar, state?.head || null, state?.face || null, colorOf()]);
  // the look as avatar-vivo.js reads it (the data-av of the live drawing)
  const liveCfgNow = () => {
    const m = /data-av="([^"]*)"/.exec(draw(state.avatar, { size: 40, live: true }));
    if (!m) return null;
    try { return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')); } catch (_) { return null; }
  };
  let liveKey = '', settleTimer = 0;
  // ready(): is this look's live head built? if so it is shown at once
  async function showLiveIfReady(key) {
    const cfg = liveCfgNow();
    if (!cfg || !vivo()) return false;
    let has = false;
    try { has = await w.UsAvatarVivo.hasPack(cfg); } catch (_) { has = false; }
    if (!has || !root || lookKey() !== key) return false;
    liveKey = key;
    paintBig();
    return true;
  }
  // after a tap: the drawing now, the live head when you stop
  function settle() {
    clearTimeout(settleTimer);
    if (!vivo() || !state || state.step !== 'edit') return;
    const key = lookKey();
    if (liveKey === key) return;
    settleTimer = setTimeout(async () => {
      if (!root || lookKey() !== key) return;
      if (await showLiveIfReady(key)) return;
      const cfg = liveCfgNow();
      if (!cfg) return;
      try { await w.UsAvatarVivo.entryFor(cfg, () => Boolean(root) && lookKey() === key); } catch (_) { return; }
      if (root && lookKey() === key) { liveKey = key; paintBig(); }
    }, SETTLE_MS);
  }

  // ------------------------------------------------------------------ markup
  function shell() {
    const el = d.createElement('div');
    el.className = 'us-ave';
    el.id = 'usAvatarEditor';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Il tuo avatar');
    // A modal of its own (13/12/2026): opened from «Il vostro angolo» (a modal) it sat outside it and
    // ui-foundation turned it inert, no tap answered. Opened last, it is the top one.
    el.setAttribute('data-us-modal', '');
    d.body.appendChild(el);
    el.addEventListener('click', onClick);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerdown', (e) => { if (settleTimer && !e.target.closest?.('.us-ave-stage')) settle(); }, { passive: true });
    el.addEventListener('pointerleave', () => setLook([0, 0]));
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state?.step === 'edit' && state.mode === 'edit') close(false); });
    return el;
  }

  function stagePrimo() {
    const s = STARTS();
    const card = (g, label) => `<button type="button" class="us-ave-card" data-ave-gender="${g}" aria-pressed="${state.gender === g}"><span class="us-ave-card-art" data-ave-card="${g}">${g === 'zero' ? P().mistero(80, { color: colorOf() }) : draw(s[g], { size: 80, head: null, face: null, expr: state.gender === g ? 'felice' : 'normale' })}</span><b>${label}</b></button>`;
    return `<div class="us-ave-primo">
      <p class="us-ave-kicker">IL TUO AVATAR</p>
      <h2 class="us-ave-h">Come sei?</h2>
      <p class="us-ave-p">Scegli da dove partire. Faccia, capelli e colori li sistemi subito dopo.</p>
      <div class="us-ave-cards">${card('lui', 'Lui')}${card('lei', 'Lei')}${card('zero', 'Da zero')}</div>
      <button type="button" class="us-ave-go" data-ave-go${state.gender ? '' : ' disabled'}>${state.gender ? 'Componi il tuo avatar' : 'Scegli da dove partire'}</button>
      <button type="button" class="us-ave-later" data-ave-later>Più tardi</button>
      <p class="us-ave-note">Con «Più tardi» resti un personaggio da sbloccare, nel tuo colore.</p>
    </div>`;
  }

  function stageEsistenti() {
    return `<div class="us-ave-primo is-esistenti">
      <div class="us-ave-hello" data-ave-big>${draw(state.avatar, { size: 160, look: [-0.25, 0.05] })}</div>
      <h2 class="us-ave-h">Il tuo personaggio è diventato un avatar</h2>
      <p class="us-ave-p">Siamo partiti dal tuo: stesso colore, stesso cappello. Sistemalo come vuoi, oppure tienilo così.</p>
      <button type="button" class="us-ave-go" data-ave-fix>Sistemalo</button>
      <button type="button" class="us-ave-later" data-ave-keep>Va bene così</button>
      <p class="us-ave-note">Si apre una volta sola, dopo l’aggiornamento.</p>
    </div>`;
  }

  // «Livello 12» (already «Level 12» in English) or a moment: «si sblocca al livello 12», «si sblocca con Natale».
  function unlockLine(lock, capital = false) {
    const n = /^(?:Livello|Level) (\d+)$/.exec(lock || '')?.[1];
    if (capital) return n ? `Si sblocca al livello ${n}` : lock ? `Si sblocca con ${lock}` : 'Si sblocca salendo di livello';
    return n ? `si sblocca al livello ${n}` : `si sblocca con ${lock}`;
  }

  // Patch 1.7.2 (tavola approvata il 18/12/2026): a tile is a still picture of the same drawing.
  // Inline, every tile was a whole vector avatar in the page (about 1,800 nodes in Oggetti) that
  // the phone laid out and painted again at every change. As an <img> it is painted once and
  // cached. The picture is drawn larger than the box (the hair and the things in the hair go
  // past it, overflow visible) and placed so that it lands exactly where the drawing was.
  // left, top, right, bottom, in the drawing's units: 30 is a whole pixel at both tile sizes
  // (60 and 66 px wide), so the picture is not shifted by a fraction of a pixel.
  const STILL_PAD = [30, 30, 30, 72];
  // look -> { url, img }: the Image keeps the painted picture in memory, so a tile seen before
  // comes back at once instead of being painted again.
  const stills = new Map();
  let touched = null; // the pictures one panel() asked for, while warm() is listening
  function still(drawn) {
    // each drawing gets fresh ids (uavN): the same look is the same picture
    const svg = drawn.replace(/\buav\d+/g, 'uavs');
    let url = stills.get(svg)?.url;
    const m = /viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"[^>]*? width="(\d+)" height="(\d+)"/.exec(svg);
    if (!m) return drawn;
    const [x, y, vw, vh, pw, ph] = m.slice(1).map(Number);
    const [l, t, r, b] = STILL_PAD;
    if (!url) {
      const pic = svg.replace(/^<svg[^>]*>/, (open) => open
        .replace(/ viewBox="[^"]*"/, ` viewBox="${x - l} ${y - t} ${vw + l + r} ${vh + t + b}"`)
        .replace(/ width="\d+" height="\d+"/, ` width="${Math.round(pw * (vw + l + r) / vw)}" height="${Math.round(ph * (vh + t + b) / vh)}"`)
        .replace(/ style="[^"]*"/, '').replace(/ overflow="visible"/, '')
        // what struttura.css does to a small drawing, written in the picture (no page CSS there)
        + '<style>.us-acc-glint,.us-acc-gem,.us-acc-note{opacity:0}</style>');
      url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pic)}`;
      if (stills.size >= 160) stills.delete(stills.keys().next().value);
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      stills.set(svg, { url, img });
    }
    touched?.push(stills.get(svg).img);
    // the box of the drawing it replaces (width × height), the drawing fitted inside it as the
    // browser fits a viewBox (scale k, centred), the picture around it by the padding
    const k = Math.min(pw / vw, ph / vh), ox = (pw - vw * k) / 2, oy = (ph - vh * k) / 2;
    const pct = (v, of) => `${(v / of * 100).toFixed(4)}%`;
    return `<span class="us-ave-art" style="width:${pw}px;aspect-ratio:${pw}/${ph}"><img src="${url}" alt="" draggable="false" decoding="async" style="left:${pct(ox - l * k, pw)};top:${pct(oy - t * k, ph)};width:${pct((vw + l + r) * k, pw)};height:${pct((vh + t + b) * k, ph)}"></span>`;
  }

  function tiles(list, key, selected, extra = {}) {
    return list.map((o) => {
      const over = { ...state.avatar, ...o.over };
      const art = still(draw(over, { size: o.size || 60, head: 'head' in o ? o.head : (extra.items ? state.head : null), face: 'face' in o ? o.face : (extra.items ? state.face : null) }));
      return `<button type="button" class="us-ave-tile${o.locked ? ' is-locked' : ''}" data-ave-set="${key}" data-ave-val="${esc(o.val)}" aria-pressed="${selected === o.val}"${o.locked ? ' aria-disabled="true"' : ''} aria-label="${esc(o.locked ? `${o.name}: ${unlockLine(o.locked)}` : o.name)}">${art}<span>${esc(o.name)}</span>${o.locked ? `<small>${esc(o.locked)}</small>` : ''}</button>`;
    }).join('');
  }

  function panel(tab = state.tab) {
    const a = A(), av = state.avatar, g = state.gender || genderOf(av.face), other = g === 'lei' ? 'lui' : 'lei';
    const sw = (key, map, names, prefix) => Object.keys(map).map((k) => `<button type="button" class="us-ave-sw" data-ave-set="${key}" data-ave-val="${k}" aria-pressed="${av[key] === k}" aria-label="${esc(`${prefix} ${names[k]}`)}" style="background:${map[k]}"></button>`).join('');
    if (tab === 'faccia') {
      return `<div class="us-ave-genders">${[['lei', 'Lei'], ['lui', 'Lui']].map(([k, l]) => `<button type="button" class="us-ave-pill" data-ave-gender-tab="${k}" aria-pressed="${g === k}">${l}</button>`).join('')}</div>
        <div class="us-ave-grid is-5">${tiles(a.FACES[g].map((f) => ({ val: f.id, name: f.name, over: { face: f.id } })), 'face', av.face)}</div>
        <p class="us-ave-label">CARNAGIONE</p>
        <div class="us-ave-sws">${sw('skin', a.SKINS, a.SKIN_NAMES, 'Carnagione')}</div>`;
    }
    if (tab === 'capelli') {
      return `<p class="us-ave-label">COLORE</p>
        <div class="us-ave-sws">${sw('hairColor', a.HAIR_COLORS, a.HAIR_COLOR_NAMES, 'Capelli')}</div>
        <div class="us-ave-grid is-4">${tiles([...a.HAIRS[g], ...a.HAIRS[other]].map((h) => ({ val: h.id, name: h.name, size: 66, over: { hair: h.id } })), 'hair', av.hair)}</div>`;
    }
    // Oggetti: the wardrobe (unlocked with the Sintonia or a moment) and the earrings (free).
    const p = P(), open = p.unlockedLook?.() || new Set();
    const lockOf = (item) => (open.has(item) ? '' : p.LOOK_LEVELS?.[item] ? `Livello ${p.LOOK_LEVELS[item]}` : p.LOOK_MOMENTS?.[item] || '');
    const inSeason = (k) => !p.lookInSeason || p.lookInSeason(k);
    const heads = [{ val: '', name: 'Niente', head: null }, ...p.LOOK_HEAD.filter(inSeason).map((k) => ({ val: k, name: p.LOOK_NAMES[k], head: k, locked: lockOf(k) }))];
    const faces = [{ val: '', name: 'Niente', face: null }, ...p.LOOK_FACE.filter(inSeason).map((k) => ({ val: k, name: p.LOOK_NAMES[k], face: k, locked: lockOf(k) }))];
    const ears = [{ val: '', name: 'Niente', over: { earrings: undefined } }, ...Object.entries(a.EARRINGS).map(([k, o]) => ({ val: k, name: o.name, over: { earrings: k } }))];
    return `<p class="us-ave-label">IN TESTA</p><div class="us-ave-grid is-4">${tiles(heads.map((o) => ({ ...o, face: state.face })), 'head', state.head || '', { items: true })}</div>
      <p class="us-ave-label">SUL VISO E AL COLLO</p><div class="us-ave-grid is-4">${tiles(faces.map((o) => ({ ...o, head: state.head })), 'faceItem', state.face || '', { items: true })}</div>
      <p class="us-ave-label">ORECCHINI</p><div class="us-ave-grid is-4">${tiles(ears, 'earrings', av.earrings || '', { items: true })}</div>`;
  }

  function stageEdit() {
    const first = state.mode !== 'edit';
    return `<header class="us-ave-top">
        <button type="button" class="us-ave-icon" data-ave-back aria-label="${first ? 'Indietro' : 'Chiudi senza salvare'}"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
        <b>Il tuo avatar</b>
        <button type="button" class="us-ave-save" data-ave-save>${first ? 'Fatto' : 'Salva'}</button>
      </header>
      <div class="us-ave-stage">
        <span class="us-ave-glow" aria-hidden="true"></span>
        <span class="us-ave-shadow" aria-hidden="true" data-ave-shadow></span>
        <button type="button" class="us-ave-big" data-ave-poke aria-label="Il tuo avatar. Toccalo: annuisce"><span data-ave-big></span></button>
      </div>
      <p class="us-ave-hint">Muovi il dito: ti guarda. Toccalo: annuisce.</p>
      <div class="us-ave-tabs" role="tablist" aria-label="Parti dell’avatar">${[['faccia', 'Faccia'], ['capelli', 'Capelli'], ['oggetti', 'Oggetti']].map(([k, l]) => `<button type="button" role="tab" class="us-ave-tab" data-ave-tab="${k}" aria-selected="${state.tab === k}">${l}</button>`).join('')}</div>
      <div class="us-ave-panel" data-ave-panel>${panel()}</div>`;
  }

  function render() {
    if (!root) return;
    const scroll = root.querySelector('[data-ave-panel]')?.scrollTop || 0;
    root.dataset.step = state.step;
    root.innerHTML = `<div class="us-ave-in">${state.step === 'primo' ? stagePrimo() : state.step === 'esistenti' ? stageEsistenti() : stageEdit()}</div>`;
    const p = root.querySelector('[data-ave-panel]');
    if (p) p.scrollTop = scroll;
    panelKey = p ? artKey() : '';
    paintBig();
    if (p) warm();
  }

  // Patch 1.7.2 (founder, 17/12/2026: «lenta, soprattutto nei cambi»): every tap rebuilt the
  // whole editor, each tile a full avatar drawing (0.2–0.5 s a tap on a phone's CPU). A tile
  // shows your avatar with its own part swapped, so choosing that part leaves every drawing
  // as it was: only the selection moves. A colour, a new face under the haircuts, an item in
  // Oggetti change the drawings: the tiles are redrawn. Stage, tabs and header stay.
  let panelKey = '';
  function artKey() {
    const av = { ...state.avatar };
    if (state.tab === 'faccia') delete av.face;
    if (state.tab === 'capelli') delete av.hair;
    return JSON.stringify([state.tab, state.gender || genderOf(state.avatar.face), av, state.tab === 'oggetti' ? [state.head, state.face] : 0, colorOf()]);
  }
  const SELECTED = {
    face: () => state.avatar.face, hair: () => state.avatar.hair, skin: () => state.avatar.skin, hairColor: () => state.avatar.hairColor,
    head: () => state.head, faceItem: () => state.face, earrings: () => state.avatar.earrings
  };
  function update() {
    const p = root?.querySelector('[data-ave-panel]');
    if (!p || state.step !== 'edit') { render(); return; }
    root.querySelectorAll('[data-ave-tab]').forEach((el) => el.setAttribute('aria-selected', String(el.dataset.aveTab === state.tab)));
    const key = artKey();
    if (key !== panelKey) {
      const scroll = p.scrollTop;
      p.innerHTML = panel();
      p.scrollTop = scroll;
      panelKey = key;
      warm();
    } else {
      p.querySelectorAll('[data-ave-set]').forEach((el) => {
        const selected = SELECTED[el.dataset.aveSet];
        if (selected) el.setAttribute('aria-pressed', String((el.dataset.aveVal || '') === (selected() || '')));
      });
    }
    paintBig();
  }

  // While you look at one tab, the pictures of the other two are made in the quiet moments
  // (one tab at a time, each picture made ready with decode()): opening Capelli or Oggetti
  // then shows pictures that are already there. A new tap starts again from the new look.
  let warmTimer = 0, warmIdle = 0;
  function warm() {
    clearTimeout(warmTimer);
    if (warmIdle) { if (w.cancelIdleCallback) w.cancelIdleCallback(warmIdle); else clearTimeout(warmIdle); warmIdle = 0; }
    const idle = (fn) => (w.requestIdleCallback ? w.requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 60));
    const look = artKey();
    const todo = ['faccia', 'capelli', 'oggetti'].filter((k) => state && k !== state.tab);
    const step = () => {
      warmIdle = 0;
      if (!root || state?.step !== 'edit' || artKey() !== look || !todo.length) return;
      touched = [];
      try { panel(todo.shift()); } finally {
        touched.forEach((img) => img.decode?.().catch(() => {}));
        touched = null;
      }
      warmIdle = idle(step);
    };
    warmTimer = setTimeout(() => { warmIdle = idle(step); }, 400);
  }

  // ------------------------------------------------------------------ the big one
  const q = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 8) / 8;
  function paintBig() {
    const host = root?.querySelector('.us-ave-stage [data-ave-big]');
    if (!host) return;
    if (vivo() && state.step === 'edit' && liveKey && liveKey === lookKey()) {
      // the live head: one drawing with data-av, avatar-vivo.js turns it into the head
      const key = 'live|' + liveKey;
      if (host.__key !== key) {
        host.innerHTML = draw(state.avatar, { size: 220, live: true }).replace(/^(<svg[^>]*?)viewBox="[^"]*"([^>]*?)width="\d+" height="\d+"/, '$1viewBox="-24 -14 248 266"$2width="220" height="236"');
        host.__key = key;
        w.UsAvatarVivo?.scan?.(host);
      }
      host.style.transform = '';
      return;
    }
    const a = A();
    const pose = state.anim ? a.pose(state.anim.id, state.anim.t) : a.pose('', 0);
    const look = [q(state.look[0] + pose.look[0]), q(state.look[1] + pose.look[1])];
    let expr = pose.expr || 'normale';
    if (state.blink && !['felice', 'dorme', 'innamorato', 'stanco', 'bacio', 'ride', 'sbadiglio', 'commosso', 'chiusi'].includes(expr)) expr = 'chiusi';
    const key = JSON.stringify([state.avatar, state.head, state.face, look, expr]);
    // The whole avatar in its box (the longest hair reaches y 250): it stays inside the stage, off the hint below.
    if (host.__key !== key) {
      host.innerHTML = draw(state.avatar, { size: 220, look, expr }).replace(/^(<svg[^>]*?)viewBox="[^"]*"([^>]*?)width="\d+" height="\d+"/, '$1viewBox="-24 -14 248 266"$2width="220" height="236"');
      host.__key = key;
    }
    const k = 220 / 248;
    host.style.transform = `translate(${(pose.tx * k).toFixed(1)}px, ${(pose.ty * k).toFixed(1)}px) rotate(${pose.rot.toFixed(1)}deg) scale(${pose.sx.toFixed(3)}, ${pose.sy.toFixed(3)})`;
    const sh = root.querySelector('[data-ave-shadow]');
    if (sh) sh.style.transform = `translateX(-50%) scale(${(1 + pose.ty / 90).toFixed(3)})`;
  }
  function setLook(look) {
    if (!state || state.step !== 'edit') return;
    if (q(look[0]) === q(state.look[0]) && q(look[1]) === q(state.look[1])) return;
    state.look = look;
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; paintBig(); });
  }
  function onMove(e) {
    if (reduced() || state?.step !== 'edit' || liveBig()) return;
    const stage = root.querySelector('.us-ave-stage');
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    setLook([(e.clientX - (r.left + r.width / 2)) / 150, (e.clientY - (r.top + r.height / 2)) / 200]);
  }
  function play(id) {
    const a = A().ANIMS[id];
    if (!a || reduced()) return;
    const t0 = performance.now();
    const step = (now) => {
      if (!state) return;
      const t = (now - t0) / a.dur;
      if (t >= 1) { state.anim = null; paintBig(); return; }
      state.anim = { id, t };
      paintBig();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ------------------------------------------------------------------ actions
  async function save(avatar, look) {
    const ok = await P().saveAvatar(avatar, look);
    if (ok) close(true);
    // the new avatar celebrates on the page (its heads are repainted after the save)
    if (ok) setTimeout(() => w.UsAvatarVivo?.emote?.(P().myRole?.(), 'festa'), 900);
  }
  function onClick(e) {
    const t = e.target.closest?.('button');
    if (!t || !root.contains(t)) return;
    const ds = t.dataset;
    if ('aveGender' in ds) { state.gender = ds.aveGender; render(); return; }
    if ('aveGo' in ds) { if (!state.gender) return; state.avatar = { ...STARTS()[state.gender] }; if (state.gender === 'zero') state.gender = genderOf(state.avatar.face); state.step = 'edit'; state.tab = 'faccia'; render(); settle(); return; }
    if ('aveLater' in ds) { close(false); return; }
    if ('aveFix' in ds) { state.step = 'edit'; render(); settle(); return; }
    if ('aveKeep' in ds) { save(state.avatar, null); return; }
    if ('aveBack' in ds) {
      if (state.mode === 'first') { state.step = 'primo'; render(); return; }
      if (state.mode === 'existing') { state.step = 'esistenti'; render(); return; }
      close(false); return;
    }
    if ('aveSave' in ds) { save(state.avatar, { head: state.head || null, face: state.face || null }); return; }
    if ('avePoke' in ds) { const el = liveBig(); if (el) w.UsAvatarVivo.play(el, 'annuisce'); else play('annuisce'); return; }
    if ('aveTab' in ds) { state.tab = ds.aveTab; root.querySelector('[data-ave-panel]')?.scrollTo?.(0, 0); update(); return; }
    if ('aveGenderTab' in ds) {
      const g = ds.aveGenderTab;
      if (g !== (state.gender || genderOf(state.avatar.face))) { state.gender = g; state.avatar = { ...state.avatar, face: A().FACES[g][0].id }; update(); settle(); }
      return;
    }
    if ('aveSet' in ds) {
      if (t.getAttribute('aria-disabled') === 'true') { w.toast?.(unlockLine(t.querySelector('small')?.textContent, true)); return; }
      const key = ds.aveSet, val = ds.aveVal || '';
      if (key === 'head') state.head = val || null;
      else if (key === 'faceItem') state.face = val || null;
      else if (key === 'earrings') { const next = { ...state.avatar }; if (val) next.earrings = val; else delete next.earrings; state.avatar = next; }
      else state.avatar = { ...state.avatar, [key]: val };
      w.UsFeedback?.selection?.();
      update();
      settle();
    }
  }

  function open({ mode = 'edit', onClose } = {}) {
    const p = P();
    if (!A() || !p?.avatarSvg) return false;
    if (root) return true;
    const role = p.myRole();
    const look = p.lookOf(role);
    state = {
      mode,
      step: mode === 'first' ? 'primo' : mode === 'existing' ? 'esistenti' : 'edit',
      avatar: p.avatarOf(role), gender: mode === 'first' ? '' : '',
      head: look.head || null, face: look.face || null,
      tab: 'faccia', look: [0, 0], anim: null, blink: false
    };
    state.gender = mode === 'first' ? '' : genderOf(state.avatar.face);
    onDone = typeof onClose === 'function' ? onClose : null;
    p.refreshLookUnlocks?.().then(() => { if (state?.step === 'edit' && state.tab === 'oggetti') render(); });
    root = shell();
    liveKey = '';
    render();
    if (state.step === 'edit') { const key = lookKey(); showLiveIfReady(key).then((ok) => { if (!ok) settle(); }); }
    d.documentElement.classList.add('us-ave-open');
    requestAnimationFrame(() => root?.classList.add('is-in'));
    root.querySelector('button')?.focus({ preventScroll: true });
    blinkTimer = setInterval(() => {
      if (!state || state.anim || reduced() || d.hidden) return;
      state.blink = true; paintBig();
      setTimeout(() => { if (state) { state.blink = false; paintBig(); } }, 150);
    }, 3600);
    return true;
  }
  function close(saved) {
    clearInterval(blinkTimer);
    clearTimeout(settleTimer);
    clearTimeout(warmTimer);
    if (warmIdle) { if (w.cancelIdleCallback) w.cancelIdleCallback(warmIdle); else clearTimeout(warmIdle); warmIdle = 0; }
    liveKey = '';
    const el = root, done = onDone, mode = state?.mode;
    root = null; state = null; onDone = null;
    d.documentElement.classList.remove('us-ave-open');
    // Whoever put it off has been asked: not again at the first Oggi (22/12/2026).
    if (mode === 'existing' || mode === 'first') seen();
    if (el) { el.classList.remove('is-in'); setTimeout(() => el.remove(), reduced() ? 0 : 260); }
    if (done) done(Boolean(saved));
  }

  // Chi ha già l'app (D: «dopo l'aggiornamento si apre da solo l'editor, una volta»):
  // a member with a couple and no avatar yet, once per account and phone, on Oggi.
  function maybeExisting() {
    const p = P();
    if (root || !p || !A() || !w.usProfile?.id || !w.usProfile?.couple_id) return;
    if (w.UsIntro?.isOpen?.() || d.documentElement.classList.contains('us-intro-open')) return;
    // Never over the sign-in, the first run or the phone setup (controllo del 14/12/2026:
    // a new account that had just joined saw it over «Chi sei in US?» and could not go on).
    const setup = d.getElementById('usDeviceSetup');
    if ((setup && !setup.hidden) || (d.getElementById('authOverlay') && !d.getElementById('authOverlay').classList.contains('hidden'))) return;
    let asked = false;
    try { asked = w.localStorage?.getItem(SEEN_KEY(w.usProfile.id)) === '1'; } catch (_) { asked = false; }
    const mine = (w.UsCoupleContext?.snapshot?.()?.profiles || []).find((row) => row?.id === w.usProfile.id);
    // Only who had a character before the avatars: a new account never had one to turn into.
    if (asked || !mine || !('character_avatar' in mine) || !mine.character_shape || p.hasAvatar(p.myRole())) return;
    if (!d.getElementById('home')?.classList.contains('active')) return;
    open({ mode: 'existing' });
  }
  w.addEventListener('us-identity-change', () => { if (!w.usProfile?.couple_id && root) close(false); else setTimeout(maybeExisting, 1200); });
  w.addEventListener('us:intro-done', () => setTimeout(maybeExisting, 800));

  d.addEventListener('click', (e) => {
    const t = e.target?.closest?.('[data-us-avatar-editor]');
    if (!t) return;
    e.preventDefault();
    open({ mode: 'edit' });
  });

  w.UsAvatarEditor = Object.freeze({ open, close: () => close(false), isOpen: () => Boolean(root) });
})(typeof window !== 'undefined' ? window : null);
