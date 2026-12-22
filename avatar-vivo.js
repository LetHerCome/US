/* Avatar vivi (founder, 12/12/2026: «voglio questi avatar in tutto e anche le rispettive emote
 * quando servono»; 12/12 sera: vivi solo nella lunetta, la loro casa, e nella testa grande
 * dell'editor, le animazioni solo quando servono). The avatar drawn by avatar.js becomes a live head with <bot-avatar>
 * (bot-avatar-*.js, MIT, github.com/Jaciezyt/bot-avatar): it turns toward the finger, blinks,
 * breathes and plays the emotes of US (an expression of avatar.js + a head movement).
 *
 * How: personaggi.js keeps drawing the SVG (instant, the first frame, and the picture where a
 * live head does not go: everywhere but the lunetta and the editor's big head). Every SVG avatar
 * that carries data-av is upgraded here: its four layers (back hair, face, eyes, front hair) are
 * drawn from avatar.js, the maker turns them into a pack, and a <bot-avatar> takes the SVG's
 * place, sized so that at rest it covers the drawing exactly. Packs are kept in IndexedDB: an
 * avatar is built once per look, then it comes alive at once.
 *
 * UsAvatarVivo.emote(roleOrElement, id) plays an emote; the reactions of personaggi.js
 * (festa, cuore, saluta, coccola, sera) and the face of Come stai play theirs when they appear;
 * a tap on a head plays a cheerful one. Nothing plays on its own: at rest a head only blinks.
 */
(function (w, d) {
  'use strict';
  if (!w || !d) return;
  const A = w.UsAvatar;
  if (!A || !w.BotAvatar || !w.AvatarMaker || !w.customElements) return;
  // v2 (12/12/2026): items out of the hanging locks; v3: no grey under the chin; v4: the faces at
  // rest (eyes, mouth, the z of sleep), the laurel wreath and the heart boppers; v5: glasses closer to the face (they bent and slid on a turn);
  // v6 (patch 1.7.2): rounded tips for Corti, Ciuffo and Spettinati (avatar.js ROUND_TIPS)
  const VERSION = 'v6';
  const reduced = () => Boolean(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ------------------------------------------------------------------ the layers
  const SIZE = 1024;
  const BLUSH_RE = /<ellipse[^>]*fill="#F7BAB7"[^>]*\/>/g;
  // wider box than the app's (-24 -14 248 248): long hair and tails reach y ≈ 247
  const VB = '-40 -24 280 280', VB0 = -40, VBY0 = -24, VBW = 280;
  const px = (v) => ((v - VB0) / VBW) * SIZE;
  // face shapes of avatar.js: [half width, chin]; the face runs from y 52 to the chin, widest at y 124
  const SHAPE = { tonda: [58, 184], mela: [60, 182], ovale: [56, 188], cuore: [57, 188], squadrata: [59, 182] };
  const BUN = { chignon: [100, 16, 40], raccolti: [100, 20, 30] }; // x, y, r (svg units)
  const faceOf = (id) => [...A.FACES.lei, ...A.FACES.lui].find((f) => f.id === id) || A.FACES.lei[0];
  const traced = () => w.UsAvatarTraced || {};
  const bottomOf = (hair) => {
    const h = traced()[hair];
    return h ? Math.max(...(h.front.match(/-?\d+\.?\d*/g) || []).map(Number).filter((_, i) => i % 2)) : 0;
  };

  const loadImg = (u) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('avatar-vivo: immagine')); im.src = u; });
  const canvas = (n = SIZE) => { const c = d.createElement('canvas'); c.width = c.height = n; return c; };
  // Lag on the phone (founder, 12/12/2026): the drawing work waits for a quiet moment and
  // gives the page a frame between one picture and the next.
  // between two steps of a build: the browser's turn; a build made in the background (calm) also
  // stops while the couple is touching the app
  const breathe = async () => {
    await new Promise((r) => (w.requestIdleCallback ? w.requestIdleCallback(() => r(), { timeout: 400 }) : setTimeout(r, 40)));
    for (let i = 0; calm && i < 40 && Date.now() - touched < 1500; i++) await new Promise((r) => setTimeout(r, 400));
  };
  let calm = false;
  // PNG encoded off the main thread when the browser can (toBlob)
  const toBlob = (c) => new Promise((r) => { try { c.toBlob((b) => r(b || null), 'image/png'); } catch (_) { r(null); } });
  async function raster(svgText) {
    const im = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText));
    const c = canvas(); c.getContext('2d').drawImage(im, 0, 0, SIZE, SIZE);
    return c.toDataURL('image/png');
  }
  async function stack(urls) {
    const c = canvas(), g = c.getContext('2d');
    for (const u of urls) g.drawImage(await loadImg(u), 0, 0, SIZE, SIZE);
    return c.toDataURL('image/png');
  }

  // Under the chin the front hair keeps only real locks: anything thinner than ~2r px (the
  // anti-aliased rim of the hole the dark back hair showed through, thin streak lines) is dropped.
  async function dropSlivers(url, box, r = 4) {
    const c = canvas(), g = c.getContext('2d');
    g.drawImage(await loadImg(url), 0, 0);
    const im = g.getImageData(0, 0, SIZE, SIZE), A8 = im.data;
    const [x0, y0, x1, y1] = box.map((v) => Math.max(0, Math.min(SIZE - 1, Math.round(px(v)))));
    const W = x1 - x0 + 1, H = y1 - y0 + 1, P = r + 1, EW = W + 2 * P;
    const solid = (x, y) => (x < 0 || y < 0 || x >= SIZE || y >= SIZE ? 0 : A8[(y * SIZE + x) * 4 + 3] > 127 ? 1 : 0);
    const ero = new Uint8Array(EW * (H + 2 * P));
    for (let y = -P; y < H + P; y++)
      for (let x = -P; x < W + P; x++) {
        let ok = 1;
        for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r && !solid(x0 + x + dx, y0 + y + dy)) { ok = 0; break; }
        ero[(y + P) * EW + x + P] = ok;
      }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let keep = 0;
        for (let dy = -r - 1; dy <= r + 1 && !keep; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) if (dx * dx + dy * dy <= (r + 1) * (r + 1) && ero[(y + P + dy) * EW + x + P + dx]) { keep = 1; break; }
        if (!keep) A8[((y0 + y) * SIZE + x0 + x) * 4 + 3] = 0;
      }
    // and small islands left in the box (pieces not attached to any lock)
    const lab = new Int32Array(W * H).fill(-1), sizes = [], touches = [];
    const alphaAt = (q) => A8[((y0 + ((q / W) | 0)) * SIZE + x0 + (q % W)) * 4 + 3];
    for (let s0 = 0; s0 < W * H; s0++) {
      if (lab[s0] >= 0 || alphaAt(s0) < 8) continue;
      const id = sizes.length, st = [s0]; lab[s0] = id; let n = 0, edge = 0;
      while (st.length) {
        const q = st.pop(), qx = q % W, qy = (q / W) | 0; n++;
        if (qx === 0 || qy === 0 || qx === W - 1) edge = 1; // joins hair outside the box
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = qx + ax, ny = qy + ay;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const nq = ny * W + nx;
          if (lab[nq] >= 0 || alphaAt(nq) < 8) continue;
          lab[nq] = id; st.push(nq);
        }
      }
      sizes.push(n); touches.push(edge);
    }
    for (let q = 0; q < W * H; q++) { const id = lab[q]; if (id >= 0 && !touches[id] && sizes[id] < 1500) A8[((y0 + ((q / W) | 0)) * SIZE + x0 + (q % W)) * 4 + 3] = 0; }
    g.putImageData(im, 0, 0);
    return c.toDataURL('image/png');
  }

  // Behind the face the maker paints the back layer dark hair at the top and, toward the chin,
  // «shaded skin» (the skin × 0.72): the underside of the jaw and the neck of a character that
  // has a body. Ours are heads without a neck: as soon as the head looks up, turns or jumps,
  // that grey showed under the chin as a crescent that the drawing does not have (the bench of
  // 13/12/2026, every look with the chin uncovered). Under the face the back layer takes the
  // colour of the chin above it instead: what shows is the chin itself, a little longer.
  async function chinSkin(layers) {
    // layers = { back, face, hair, eyes, flat }: data URLs
    if (!layers || typeof layers.back !== 'string' || typeof layers.face !== 'string') return layers;
    const [bi, fi] = await Promise.all([loadImg(layers.back), loadImg(layers.face)]);
    const W = bi.naturalWidth, H = bi.naturalHeight;
    if (!W || W !== fi.naturalWidth || H !== fi.naturalHeight) return layers;
    const mk = (im) => { const c = d.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return [c, g, g.getImageData(0, 0, W, H)]; };
    const [bc, bg, bd] = mk(bi), [, , fd] = mk(fi);
    const B = bd.data, F = fd.data;
    // the face's box and, per column, its lowest solid row
    let y0 = H, y1 = -1; const low = new Int32Array(W).fill(-1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (F[(y * W + x) * 4 + 3] > 200) { if (y < y0) y0 = y; if (y > y1) y1 = y; low[x] = y; }
    if (y1 < 0) return layers;
    const fh = y1 - y0 + 1, inset = Math.max(4, Math.round(W / 128));
    const step = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    for (let x = 0; x < W; x++) {
      if (low[x] < 0) continue;
      const cy = Math.max(y0, low[x] - inset), ci = (cy * W + x) * 4; // the chin's colour, off its soft edge
      if (F[ci + 3] < 200) continue;
      for (let y = Math.round(y0 + 0.55 * fh); y <= low[x]; y++) {
        const i = (y * W + x) * 4;
        if (F[i + 3] < 128 || B[i + 3] < 8) continue;
        // only where the back is the maker's flat tone (dark hair → shaded skin): a drawn lock stays
        const k = step(y0 + 0.6 * fh, y0 + 0.9 * fh, y);
        if (k <= 0) continue;
        const far = Math.abs(B[i] - F[ci] * 0.72) + Math.abs(B[i + 1] - F[ci + 1] * 0.72) + Math.abs(B[i + 2] - F[ci + 2] * 0.72);
        if (k > 0.98 && far > 90) continue;
        for (let c = 0; c < 3; c++) B[i + c] = Math.round(B[i + c] * (1 - k) + F[ci + c] * k);
      }
    }
    bg.putImageData(bd, 0, 0);
    let src = '';
    try { src = bc.toDataURL('image/webp', 0.96); } catch (_) { src = ''; }
    if (!src.startsWith('data:image/webp')) src = bc.toDataURL('image/png');
    return { ...layers, back: src };
  }

  // Holes of the drawing (background between the hair cap and a tail, at the temples): pockets the
  // closing of back+hair+face bridges, at the sides of the head above the chin, become hair.
  async function fillHoles(backUrl, others, yMax, hw) {
    const [bk, ...ot] = await Promise.all([backUrl, ...others].map(loadImg));
    const c = canvas(), g = c.getContext('2d');
    const u = canvas(), ug = u.getContext('2d');
    ug.drawImage(bk, 0, 0); ot.forEach((im) => ug.drawImage(im, 0, 0));
    const U8 = ug.getImageData(0, 0, SIZE, SIZE).data;
    g.drawImage(bk, 0, 0);
    const im = g.getImageData(0, 0, SIZE, SIZE), B = im.data;
    const N = SIZE * SIZE, ym = Math.round(px(yMax)), seen = new Uint8Array(N);
    const solid = new Uint8Array(N); for (let p = 0; p < N; p++) solid[p] = U8[p * 4 + 3] >= 128 ? 1 : 0;
    const fc = canvas(), fg = fc.getContext('2d'); fg.drawImage(ot[0], 0, 0);
    const F8 = fg.getImageData(0, 0, SIZE, SIZE).data;
    const skin = new Uint8Array(N); for (let p = 0; p < N; p++) skin[p] = F8[p * 4 + 3] >= 64 ? 1 : 0;
    // separable square filters with running sums
    const pass = (src, r, keepIf, horiz) => {
      const out = new Uint8Array(N);
      for (let i = 0; i < SIZE; i++) {
        let sum = 0; const at = (j) => (horiz ? i * SIZE + j : j * SIZE + i);
        for (let j = -r; j < SIZE + r; j++) {
          if (j + r < SIZE && j + r >= 0) sum += src[at(j + r)];
          if (j - r - 1 >= 0 && j - r - 1 < SIZE) sum -= src[at(j - r - 1)];
          if (j >= 0 && j < SIZE) out[at(j)] = keepIf(sum, 2 * r + 1) ? 1 : 0;
        }
      }
      return out;
    };
    const dil = (m, r) => pass(pass(m, r, (s) => s > 0, true), r, (s) => s > 0, false);
    const ero = (m, r) => pass(pass(m, r, (s, n) => s === n, true), r, (s, n) => s === n, false);
    const closed = ero(dil(solid, 18), 18);
    const near = dil(skin, 3);
    const yLo = Math.round(px(100)), xL = Math.round(px(100 - hw)), xR = Math.round(px(100 + hw));
    const open = (p) => !solid[p] && closed[p] && p >= yLo * SIZE && (p % SIZE < xL || p % SIZE > xR);
    let col = [0, 0, 0];
    for (let s0 = 0; s0 < SIZE * ym; s0++) {
      if (seen[s0] || !open(s0)) continue;
      const st = [s0], comp = []; seen[s0] = 1;
      while (st.length) {
        const q = st.pop(); comp.push(q); const x = q % SIZE;
        for (const nq of [q - 1, q + 1, q - SIZE, q + SIZE]) {
          if (nq < 0 || nq >= SIZE * ym || seen[nq] || !open(nq)) continue;
          if ((nq === q - 1 && x === 0) || (nq === q + 1 && x === SIZE - 1)) continue;
          seen[nq] = 1; st.push(nq);
        }
      }
      if (comp.length < 6) continue;
      // colour of the hair right around it
      const hh = new Map(); let hb = 0;
      for (let i = 0; i < comp.length; i += 3) for (let dy = -12; dy <= 12; dy += 3) for (let dx = -12; dx <= 12; dx += 3) {
        const p = comp[i] + dy * SIZE + dx;
        if (p < 0 || p >= N || U8[p * 4 + 3] < 250 || near[p]) continue;
        const k = (U8[p * 4] >> 3) << 10 | (U8[p * 4 + 1] >> 3) << 5 | U8[p * 4 + 2] >> 3; const n = (hh.get(k) || 0) + 1; hh.set(k, n);
        if (n > hb) { hb = n; col = [U8[p * 4], U8[p * 4 + 1], U8[p * 4 + 2]]; }
      }
      // grown by 2 px so the anti-aliased rim is covered too
      for (const q of comp) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const p = q + dy * SIZE + dx; if (p < 0 || p >= N) continue;
        const a0 = B[p * 4 + 3] / 255;
        B[p * 4] = Math.round(B[p * 4] * a0 + col[0] * (1 - a0)); B[p * 4 + 1] = Math.round(B[p * 4 + 1] * a0 + col[1] * (1 - a0)); B[p * 4 + 2] = Math.round(B[p * 4 + 2] * a0 + col[2] * (1 - a0)); B[p * 4 + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    return c.toDataURL('image/png');
  }

  // The SVG of each layer, for any expression (cheap: no pixels).
  function svgsFor(a) {
    const UID = 'p';
    const L0 = A.layers(a, 'normale', UID);
    const [hw, chin] = SHAPE[faceOf(a.face).shape] || SHAPE.tonda;
    const defs = (L0.back.match(/<defs>[\s\S]*?<\/defs>/g) || []).slice(0, 2).join('');
    // nothing under the chin between the two sides of short hair (the engine grows it into a dark
    // bowl): erase the face's columns below its widest line, except the face itself
    const fpath = (A.layers(a, 'normale', 'k').sil.match(/<path d="([^"]*)"\/>$/) || [])[1] || '';
    const chinMask = `<defs><mask id="chinm" maskUnits="userSpaceOnUse" x="-60" y="-60" width="400" height="400"><rect x="-60" y="-60" width="400" height="400" fill="#fff"/><rect x="${100 - hw + 1}" y="124" width="${2 * hw - 2}" height="200" fill="#000"/><path d="${fpath}" fill="#fff"/></mask></defs>`;
    const G_RE = /(<g transform="translate\([^"]*\) rotate\([^"]*\)">)/;
    const wrap = (t, pre, attr) => t.replace(G_RE, pre + '$1' + `<g ${attr}>`).replace(/<\/g><\/svg>$/, '</g></g></svg>');
    const s = (only, cut, expr = 'normale') => {
      let t = A.svg(a, { only, size: SIZE, uid: UID, expr }).replace('viewBox="-24 -14 248 248"', `viewBox="${VB}"`);
      t = t.replace(G_RE, defs + '$1');
      return cut ? wrap(t, chinMask, 'mask="url(#chinm)"') : t;
    };
    // the eyes of every expression sit in these two boxes; mouth, blush, tears, hearts outside them
    const boxes = [[50, 104, 40, 40], [110, 104, 40, 40]].map(([x, y, bw, bh]) => `<rect x="${x}" y="${y}" width="${bw}" height="${bh}"/>`).join('');
    const eyeMask = `<defs><mask id="eyem" maskUnits="userSpaceOnUse" x="-60" y="-60" width="400" height="400"><g fill="#fff">${boxes}</g></mask><mask id="resm" maskUnits="userSpaceOnUse" x="-60" y="-60" width="400" height="400"><rect x="-60" y="-60" width="400" height="400" fill="#fff"/><g fill="#000">${boxes}</g></mask></defs>`;
    const NO_BANG_SHADOW = /<g clip-path="url\(#pc\)"><g filter="url\(#psb\)">[\s\S]*?<\/g><\/g>/;
    // face = neck items + skin + ears + the expression but its eyes (blush, mouth, tears…), without
    // the bangs' shadow (it would stay painted while the bangs slide)
    // The camera's straps run from behind the neck to the camera: in the face layer they close a
    // hole under the chin that the maker fills with skin. With short hair they go under the front
    // hair, cut where the face covers them (as in the drawing); with long hair the camera hangs below
    // the chin, where the head's surface bends away and crumples it: camera and straps go on the
    // back hair, flat behind the head.
    const STRAPS = a.faceItem === 'macchinetta';
    const long = bottomOf(a.hair) >= 205; // caschetto 192, chignon's locks 203: nothing to fill under the chin
    const CAM_BACK = STRAPS && long;
    const noFace = `<defs><mask id="nfm" maskUnits="userSpaceOnUse" x="-60" y="-60" width="400" height="400"><rect x="-60" y="-60" width="400" height="400" fill="#fff"/><path d="${fpath}" fill="#000"/></mask></defs>`;
    const face = (expr) => {
      const rest = (wrap(s(['features'], false, expr), eyeMask, 'mask="url(#resm)"').match(/<svg[^>]*>([\s\S]*)<\/svg>$/) || [])[1] || '';
      return s(STRAPS ? ['head', 'ears'] : ['neck', 'head', 'ears'], false, expr).replace(NO_BANG_SHADOW, '').replace(/<\/svg>$/, rest + '</svg>');
    };
    const eyes = (expr) => wrap(s(['features'], false, expr).replace(BLUSH_RE, ''), eyeMask, 'mask="url(#eyem)"');
    // over the hair: sweat drops, the vein, the gloom lines, the z of sleep
    const over = (expr) => s(['brows', 'zz'], false, expr);
    const itemParts = CAM_BACK ? ['cups', 'headItem'] : ['cups', 'faceItem', 'headItem'];
    return {
      hw, chin, face, eyes, over,
      // a face at rest may wear marks over the hair: the z of sleep (avatar.js, FACES.rest)
      marks: (() => { const L0 = A.layers(a, 'normale', 'k'); return Boolean(L0.brows || L0.zz); })(),
      back: () => s(['back'], !long),
      front: () => s(['front']),
      items: a.headItem || (a.faceItem && !CAM_BACK) ? () => s(itemParts) : null,
      under: STRAPS && !CAM_BACK ? () => wrap(s(['neck']), noFace, 'mask="url(#nfm)"') : null,
      camera: CAM_BACK ? () => s(['neck', 'faceItem']) : null,
    };
  }

  async function layersFor(S) {
    await breathe();
    const face = await raster(S.face('normale'));
    await breathe();
    // hats, glasses, headphones over the front hair, added after its clean-up under the chin
    const front = await dropSlivers(await raster(S.front()), [100 - S.hw - 6, 150, 100 + S.hw + 6, 256]);
    await breathe();
    const items = S.items ? await raster(S.items()) : null;
    const under = S.under ? await raster(S.under()) : null;
    const hair = items || under ? await stack([under, front, items].filter(Boolean)) : front;
    const itemsLow = items ? await itemsBottom(items) : 0;
    await breathe();
    // long hair keeps its mass behind and under the chin, as in the drawing
    const back0 = await raster(S.back());
    const back = await fillHoles(S.camera ? await stack([back0, await raster(S.camera())]) : back0, [face, hair], S.chin - 10, S.hw);
    await breathe();
    return { back, face, hair, itemsLow, eyes: await raster(S.eyes('normale')) };
  }
  // The lowest point (svg y) of the items in the front-hair layer (glasses, the cups of the
  // headphones, the camera): the side locks of the front hair must hang only below it, or the item,
  // which lives in the same layer, hangs and comes apart with them (founder, 12/12/2026).
  async function itemsBottom(url) {
    const c = canvas(), g = c.getContext('2d');
    g.drawImage(await loadImg(url), 0, 0);
    const A8 = g.getImageData(0, 0, SIZE, SIZE).data;
    for (let y = SIZE - 1; y >= 0; y--)
      for (let x = 0; x < SIZE; x++) if (A8[(y * SIZE + x) * 4 + 3] > 24) return -24 + (y * VBW) / SIZE;
    return 0;
  }

  // Rin's head rig (the library's demo), in units of the distance between the eyes, mapped onto
  // ours: the maker guesses the skull from the outline, and long hair turned it into a bowl.
  function ourRig(r, a, chin, makerBumps, itemsLow = 0, fr) {
    if (!r.eyes || !r.eyes.at) return;
    // Our drawing's measures in the pack's UV (the maker crops the layers to the frame): the eyes
    // sit at x 70 and 130, y 130. Not read off the eyes the maker found: a face at rest may have
    // them half closed, moved aside or cut by a lid, and the whole skull moved with them.
    const k = ((SIZE / VBW) * fr.k) / OUT, ed = 60 * k;
    const U = (x) => (((x - VB0) / VBW) * SIZE - fr.x0) * (fr.k / OUT), V = (y) => (((y - VBY0) / VBW) * SIZE - fr.y0) * (fr.k / OUT);
    const cx = U(100), vE = V(130);
    // short hair: the maker's own skull fits the cap + face + ears; pigtails: a short cap whose two
    // tails still swing as side locks
    const tails = a.hair === 'codini';
    const short = bottomOf(a.hair) < 190 || tails;
    if (!short) r.head = { x: cx, y: vE - 0.254 * ed, rx: 1.393 * ed, ry: 1.234 * ed, depth: 1.215 * ed, profile: 0.8 };
    r.bumps = [
      { x: cx, y: vE + 0.03 * ed, rx: 1.52 * ed, ry: 1.44 * ed, depth: 1.25 * ed, power: 1, mode: 'max' }, // face plate
      { x: cx, y: vE + 0.372 * ed, r: 1.14 * ed, depth: 0.114 * ed, mode: 'add' }, // mochi cheeks
    ];
    const bun = BUN[a.hair];
    if (bun) r.bumps.unshift({ x: U(bun[0]), y: V(bun[1]), r: bun[2] * k, depth: 0.45 * bun[2] * k, mode: 'max' });
    delete r.eyes.light; // our eye colours are already chosen per skin: never blacken them
    r.hairDepth = 0.228 * ed;
    r.backDepth = -0.266 * ed;
    r.hairRamp = [V(52 + 0.42 * (chin - 52)), V(52 + 0.75 * (chin - 52))];
    if (!short) r.backShell = { depth: 1.29 * ed, taper: [vE - 0.12 * ed, vE + 0.866 * ed], uv: 0.92 };
    if (short && !tails) r.locks.x = [-1, 2]; // short hair keeps its sideburns on the head
    // glasses: the front hair goes from the back plane (cap) to the front one (bangs) above them, so
    // the whole frame lies in one plane and turns as one piece, and much less deep (at the outline
    // every layer meets the head: the arms would split off the lenses)
    if (['occhiali', 'sole'].includes(a.faceItem)) {
      r.hairRamp = [V(56), V(104)];
      r.hairDepth *= 0.25;
    }
    // glasses, headphones: the locks start hanging below them, so the item stays whole on the head
    if (itemsLow && r.locks && r.locks.root != null) {
      const gap = Math.max(0.04, (r.locks.full ?? r.locks.root) - r.locks.root);
      const root = Math.max(r.locks.root, V(itemsLow + 4));
      r.locks.root = root;
      r.locks.full = root + gap;
      if (Array.isArray(r.locks.width)) r.locks.width = [r.locks.width[0], root + gap - 0.04, root + gap + 0.06];
    }
    if (tails) r.bumps.push(...makerBumps); // the maker's lumps for the two tails
  }

  // The maker crops every layer to the bbox of all of them (content = FILL of the texture): the
  // same crop for the pictures of the expressions, so they sit exactly on the pack's layers.
  const FILL = 0.84, OUT = 1024;
  // An SVG of the whole drawing painted over one layer of the pack, in the pack's crop.
  async function overHair(layerUrl, svgText, fr) {
    const [base, im] = await Promise.all([loadImg(layerUrl), loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText))]);
    const c = canvas(base.naturalWidth || OUT), g = c.getContext('2d'), s = c.width / OUT;
    g.imageSmoothingQuality = 'high';
    g.drawImage(base, 0, 0, c.width, c.height);
    g.drawImage(im, -fr.x0 * fr.k * s, -fr.y0 * fr.k * s, SIZE * fr.k * s, SIZE * fr.k * s);
    let src = '';
    try { src = c.toDataURL('image/webp', 0.96); } catch (_) { src = ''; }
    return src.startsWith('data:image/webp') ? src : c.toDataURL('image/png');
  }
  async function frameOf(urls) {
    const c = canvas(), g = c.getContext('2d');
    for (const im of await Promise.all(urls.map(loadImg))) g.drawImage(im, 0, 0, SIZE, SIZE);
    const px8 = g.getImageData(0, 0, SIZE, SIZE).data;
    let x0 = SIZE, y0 = SIZE, x1 = -1, y1 = -1;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (px8[(y * SIZE + x) * 4 + 3] > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const side = Math.max(x1 - x0 + 1, y1 - y0 + 1) / FILL;
    return { x0: (x0 + x1 + 1) / 2 - side / 2, y0: (y0 + y1 + 1) / 2 - side / 2, k: OUT / side };
  }


  // ------------------------------------------------------------------ packs (memory + IndexedDB)
  const AV_KEYS = ['face', 'hair', 'hairColor', 'skin', 'earrings', 'headItem', 'faceItem', 'color'];
  const keyOf = (a) => VERSION + ':' + JSON.stringify(AV_KEYS.map((k) => (a && a[k] != null ? a[k] : null)));
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const DB = 'us-avatar-vivo', STORE = 'packs', LAYERS = 'layers', KEEP = 12, KEEP_LAYERS = 160;
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res) => {
      try {
        const rq = w.indexedDB.open(DB, 2);
        rq.onupgradeneeded = () => {
          const h = rq.result;
          if (!h.objectStoreNames.contains(STORE)) h.createObjectStore(STORE);
          if (!h.objectStoreNames.contains(LAYERS)) h.createObjectStore(LAYERS);
        };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => res(null);
      } catch (_) { res(null); }
    });
    return dbp;
  }
  async function idb(mode, fn, store = STORE) {
    const h = await db();
    if (!h) return undefined;
    return new Promise((res) => {
      try {
        const tx = h.transaction(store, mode), st = tx.objectStore(store), rq = fn(st);
        tx.oncomplete = () => res(rq && rq.result);
        tx.onerror = tx.onabort = () => res(undefined);
      } catch (_) { res(undefined); }
    });
  }
  const readStored = (key) => idb('readonly', (st) => st.get(key));
  async function writeStored(key, value) {
    await idb('readwrite', (st) => st.put({ ...value, at: Date.now() }, key));
    // keep the last few looks only (each one is a few hundred KB)
    const all = await idb('readonly', (st) => st.getAllKeys());
    if (Array.isArray(all) && all.length > KEEP) {
      const rows = await Promise.all(all.map(async (k) => [k, (await readStored(k))?.at || 0]));
      rows.sort((x, y) => x[1] - y[1]);
      await idb('readwrite', (st) => { rows.slice(0, rows.length - KEEP).forEach(([k]) => st.delete(k)); return null; });
    }
  }

  // A head is built (≈1 s of drawing on a phone, once per look) only when the couple is not using
  // the app: a few seconds without a touch or a scroll, the app in front.
  let touched = Date.now();
  const stamp = () => { touched = Date.now(); };
  d.addEventListener('pointerdown', stamp, { passive: true, capture: true });
  d.addEventListener('scroll', stamp, { passive: true, capture: true });
  const BORN = Date.now();
  // Never behind «Il tuo avatar» (13/12/2026): there you stop to look and choose, and a build that
  // starts in that pause holds the page for seconds on a phone, just when you tap the next choice.
  // Nor during Play Us (12/12/2026): a game is live, every second of it counts for both.
  const composing = () => d.documentElement.classList.contains('us-ave-open') || d.documentElement.classList.contains('us-play-open');
  const quiet = () => !d.hidden && !composing() && Date.now() - BORN > 12000 && Date.now() - touched > 4000;
  const wanted = new Map(); // key -> avatar, built one at a time, each one starting in a quiet moment
  let pumping = false;
  async function pump() {
    if (pumping) return;
    pumping = true;
    try {
      while (wanted.size) {
        while (!quiet()) await new Promise((r) => setTimeout(r, 1500));
        const [key, a] = wanted.entries().next().value;
        calm = true;
        try { await entryFor(a); scan(d.body); } catch (_) {}
        calm = false;
        wanted.delete(key);
      }
    } finally { pumping = false; }
  }
  function buildWhenQuiet(a) {
    const key = keyOf(a);
    if (!wanted.has(key)) wanted.set(key, a);
    pump();
  }
  const hasPack = async (a) => { const key = keyOf(a); return packs.has(key) || (await idb('readonly', (st) => st.getKey(key))) !== undefined; };

  const packs = new Map(); // key -> Promise<entry>
  let queue = Promise.resolve();
  // One build at a time (each is ~1 s of drawing on a phone), in the background.
  const serial = (job) => { const p = queue.then(job, job); queue = p.catch(() => {}); return p; };
  // alive(): still wanted when its turn to be built comes (the drawing may be gone by then)
  function entryFor(a, alive) {
    const key = keyOf(a);
    if (packs.has(key)) return packs.get(key);
    const p = (async () => {
      const S = svgsFor(a);
      let stored = await readStored(key);
      if (!stored || !stored.pack) {
        stored = await serial(async () => {
          if (alive && !alive()) throw new Error('avatar-vivo: non serve più');
          const L = await layersFor(S);
          const pack = await w.AvatarMaker.buildFromSvgLayers([
            { id: 'back', name: 'back', src: L.back, role: 'back' },
            { id: 'face', name: 'face', src: L.face, role: 'face' },
            { id: 'eyes', name: 'eyes', src: L.eyes, role: 'eyes' },
            { id: 'hair', name: 'hair', src: L.hair, role: 'hair' },
          ], { name: 'us' });
          await breathe();
          pack.layers = await chinSkin(pack.layers);
          const frame = await frameOf([L.back, L.face, L.eyes, L.hair]);
          ourRig(pack.rig, a, S.chin, (pack.rig.bumps || []).slice(2), L.itemsLow, frame);
          const out = { pack: { rig: pack.rig, layers: pack.layers }, frame };
          // The marks of the face at rest (the z of sleep) go over the hair once the head is made: they
          // are not hair (the maker would build them into the skull). hair0 is the hair without
          // them: an expression draws its own marks on that.
          if (S.marks) {
            out.hair0 = pack.layers.hair;
            out.pack.layers = { ...pack.layers, hair: await overHair(pack.layers.hair, S.over('normale'), frame) };
          }
          writeStored(key, out);
          return out;
        });
      }
      const id = 'usav-' + hash(key);
      // No zoom of the maker (it scales each drawing to the same face width, up to +19% for long
      // hair or a hat): the head lies exactly over its SVG, and the SVGs all have the same height
      // (founder, 12/12/2026: «devono essere tutte uguali così nella lunetta entrano tutte»).
      const rig = { ...stored.pack.rig };
      delete rig.zoom;
      w.BotAvatar.define(id, { ...stored.pack, rig });
      return { id, key, a, S, pack: stored.pack, frame: stored.frame, hair0: stored.hair0, exprs: new Map(), pics: new Map(), hairImg: null };
    })();
    p.catch(() => packs.delete(key));
    packs.set(key, p);
    return p;
  }
  // The pictures of the expressions are 512 px (the pack's own layers stay 1024): a quarter of the
  // drawing and of the video memory (each one is a texture that stays). The SVG is drawn straight
  // into the pack's crop, the same picture is made once (the frames of the crying share their eyes
  // and hair, most expressions share an empty «over»), and it is kept in IndexedDB: the next time
  // the app opens, an emote costs nothing to draw.
  const EXPR_OUT = 512;
  function picture(E, svgText, overHair) {
    const k = E.key + '|' + hash(svgText) + (overHair ? '|h' : '');
    if (E.pics.has(k)) return E.pics.get(k);
    const p = (async () => {
      const kept = await idb('readonly', (st) => st.get(k), LAYERS);
      if (kept && kept.blob) return URL.createObjectURL(kept.blob);
      await breathe();
      const c = canvas(EXPR_OUT), g = c.getContext('2d'), s = EXPR_OUT / OUT, fr = E.frame;
      g.imageSmoothingQuality = 'high';
      if (overHair) {
        E.hairImg = E.hairImg || loadImg(E.hair0 || E.pack.layers.hair);
        g.drawImage(await E.hairImg, 0, 0, EXPR_OUT, EXPR_OUT);
      }
      const im = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText));
      g.drawImage(im, -fr.x0 * fr.k * s, -fr.y0 * fr.k * s, SIZE * fr.k * s, SIZE * fr.k * s);
      const blob = await toBlob(c);
      if (!blob) return c.toDataURL('image/png');
      keepPicture(k, blob).catch(() => {});
      return URL.createObjectURL(blob);
    })();
    p.catch(() => E.pics.delete(k));
    E.pics.set(k, p);
    return p;
  }
  let keptSince = 0;
  async function keepPicture(k, blob) {
    await idb('readwrite', (st) => st.put({ blob, at: Date.now() }, k), LAYERS);
    if (++keptSince < 20) return;
    keptSince = 0;
    const keys = await idb('readonly', (st) => st.getAllKeys(), LAYERS);
    if (!Array.isArray(keys) || keys.length <= KEEP_LAYERS) return;
    const rows = await Promise.all(keys.map(async (key) => [key, (await idb('readonly', (st) => st.get(key), LAYERS))?.at || 0]));
    rows.sort((x, y) => x[1] - y[1]);
    await idb('readwrite', (st) => { rows.slice(0, rows.length - KEEP_LAYERS).forEach(([key]) => st.delete(key)); return null; }, LAYERS);
  }
  // A face may come with the thing of Come stai that is worn or held in the mouth (the gym's band,
  // the thermometer: avatar.js, THINGS.on): «expr+thing». It is painted over the hair with the
  // marks of the expression, so it moves with the head.
  const plain = (expr) => String(expr || 'normale').split('+')[0] || 'normale';
  const thingIn = (expr) => String(expr || '').split('+')[1] || '';
  const withThing = (E, svgText, th) => { const on = th && A.thing ? A.thing(E.a, th).on : ''; return on ? svgText.replace(/<\/g><\/svg>$/, on + '</g></svg>') : svgText; };
  // face / eyes / hair pictures of one expression of avatar.js
  function exprLayers(E, key) {
    if (E.exprs.has(key)) return E.exprs.get(key);
    const expr = plain(key), th = thingIn(key);
    const p = (async () => ({
      src: await picture(E, E.S.face(expr)),
      eyes: await picture(E, E.S.eyes(expr)),
      hair: await picture(E, withThing(E, E.S.over(expr), th), true),
    }))();
    p.catch(() => E.exprs.delete(key));
    E.exprs.set(key, p);
    return p;
  }

  // ------------------------------------------------------------------ the emotes
  const C = w.BotAvatar.clips;
  // head movements (degrees; x, y in avatar widths, y up; sy squash). Every track ends at 0.
  const jitter = (n, t0, step, amp) => Array.from({ length: n }, (_, i) => [t0 + i * step, (i % 2 ? -1 : 1) * amp]);
  const MOVES = {
    hop: { y: [[0, 0], [0.12, 0, 'in'], [0.3, 0.05, 'out'], [0.46, 0, 'in'], [0.6, 0.035, 'out'], [0.74, 0, 'in']],
      sy: [[0, 0], [0.1, -0.06, 'out'], [0.2, 0.04, 'out'], [0.3, 0], [0.44, 0, 'in'], [0.48, -0.05, 'out'], [0.56, 0.03], [0.64, 0], [0.74, 0, 'in'], [0.78, -0.04, 'out'], [0.95, 0, 'outBack']],
      roll: [[0.05, 0], [0.32, 7], [0.72, -6], [1.1, 3], [1.5, 0]], pitch: [[0, 0], [0.25, -5], [1.2, -5], [1.5, 0]] },
    jump: { y: [[0, 0], [0.14, 0, 'in'], [0.42, 0.13, 'out'], [0.7, 0, 'in'], [1.0, 0]],
      sy: [[0, 0], [0.12, -0.09, 'out'], [0.22, 0.06, 'out'], [0.42, 0], [0.66, 0, 'in'], [0.72, -0.08, 'out'], [0.95, 0, 'outBack']],
      pitch: [[0, 0], [0.42, -8], [0.8, 0]], roll: [[0.2, 0], [0.42, 6], [0.7, 0]] },
    giggle: { y: [[0, 0], [0.1, 0.022, 'out'], [0.2, 0], [0.3, 0.022, 'out'], [0.4, 0], [0.5, 0.02, 'out'], [0.6, 0], [0.7, 0.016, 'out'], [0.8, 0], [0.9, 0.012, 'out'], [1.0, 0]],
      roll: [[0, 0], [0.3, 4], [0.7, -4], [1.1, 0]], pitch: [[0, 0], [0.2, -6], [1.0, -6], [1.2, 0]] },
    sway: { roll: [[0, 0], [0.6, 7], [1.4, -7], [2.2, 5], [2.8, 0]], y: [[0, 0], [0.6, 0.012], [1.4, 0], [2.2, 0.012], [2.8, 0]], pitch: [[0, 0], [0.5, -3], [2.4, -3], [2.8, 0]] },
    kiss: { y: [[0, 0], [0.35, 0.03, 'out'], [1.3, 0.03], [1.7, 0]], sy: [[0, 0], [0.2, -0.04, 'out'], [0.4, 0.03, 'out'], [0.6, 0], [1.7, 0]], pitch: [[0, 0], [0.35, -6], [1.3, -6], [1.7, 0]], roll: [[0, 0], [0.35, -6], [1.3, -6], [1.7, 0]] },
    tilt: { roll: [[0, 0], [0.4, -13, 'outBack'], [1.6, -13], [2.0, 0]], pitch: [[0, 0], [0.4, -5], [1.6, -5], [2.0, 0]] },
    tiltR: { roll: [[0, 0], [0.3, 9, 'outBack'], [1.3, 9], [1.7, 0]] },
    shy: { pitch: [[0, 0], [0.4, 7, 'out'], [1.8, 7], [2.2, 0]], yaw: [[0, 0], [0.4, -9, 'out'], [1.8, -9], [2.2, 0]], roll: [[0, 0], [0.4, 5], [1.0, 2], [1.4, 5], [1.8, 2], [2.2, 0]] },
    startle: { y: [[0, 0], [0.1, 0.035, 'out'], [0.3, 0.02], [1.4, 0.02], [1.7, 0]], sy: [[0, 0], [0.1, 0.06, 'out'], [0.3, 0.02], [1.4, 0.02], [1.7, 0]], pitch: [[0, 0], [0.1, -8, 'out'], [1.4, -6], [1.7, 0]] },
    focus: { pitch: [[0, 0], [0.4, 5, 'out'], [0.8, 7], [1.2, 5], [1.6, 7], [2.0, 5], [2.4, 0]] },
    moved: { pitch: [[0, 0], [0.6, 4], [2.2, 4], [2.8, 0]], roll: [[0, 0], [0.8, 4], [1.6, -3], [2.4, 2], [2.8, 0]] },
    cry: { pitch: [[0, 0], [0.3, 7, 'out'], [2.0, 7], [2.4, 0]], x: [[0.3, 0], ...jitter(16, 0.36, 0.1, 0.006), [2.0, 0]], sy: [[0, 0], [0.3, -0.03], [2.0, -0.03], [2.4, 0]] },
    down: { pitch: [[0, 0], [0.9, 10, 'inOut'], [2.2, 10], [2.8, 0]], sy: [[0, 0], [0.9, -0.03], [2.2, -0.03], [2.8, 0]], roll: [[0, 0], [0.9, 4], [2.2, 4], [2.8, 0]] },
    pout: { yaw: [[0, 0], [0.3, -12, 'outBack'], [1.8, -12], [2.2, 0]], roll: [[0, 0], [0.3, 7], [1.8, 7], [2.2, 0]], sy: [[0.3, 0], [0.45, 0.04, 'out'], [0.6, 0], [1.0, 0], [1.15, 0.04, 'out'], [1.3, 0]] },
    tired: { pitch: [[0, 0], [0.8, 6], [1.2, 9], [1.4, 4], [2.2, 7], [2.8, 0]], roll: [[0, 0], [1.4, 5], [2.8, 0]] },
    yawn: { pitch: [[0, 0], [0.5, -10, 'out'], [1.4, -10], [1.9, 2], [2.3, 0]], sy: [[0, 0], [0.5, 0.05, 'out'], [1.4, 0.05], [1.9, 0], [2.3, 0]] },
    tremble: { x: [[0, 0], ...jitter(20, 0.04, 0.045, 0.007), [0.95, 0]], pitch: [[0, 0], [0.2, 4], [0.9, 4], [1.1, 0]] },
    sick: { roll: [[0, 0], [0.9, 5], [1.8, -5], [2.7, 3], [3.2, 0]], pitch: [[0, 0], [0.6, 5], [2.7, 5], [3.2, 0]] },
    angry: { pitch: [[0, 0], [0.22, 7, 'out'], [1.5, 7], [1.8, 0]], yaw: [[0.22, 0], [0.27, 2.5], [0.32, -2.5], [0.37, 2.2], [0.42, -2.2], [0.47, 1.8], [0.52, -1.4], [0.57, 1], [0.62, 0]], sy: [[0.75, 0], [0.88, 0.05, 'out'], [1.02, -0.03], [1.18, 0]] },
    sleep: { pitch: [[0, 0], [1.4, 11, 'inOut'], [3.6, 11], [4.0, 0]], roll: [[0, 0], [1.4, 9, 'inOut'], [3.6, 9], [4.0, 0]], y: [[1.4, 0], [2.0, -0.008], [2.6, 0], [3.2, -0.008], [3.6, 0]] },
    wave: { roll: [[0, 0], [0.18, 10, 'out'], [0.4, -8], [0.62, 7], [0.84, -4], [1.1, 0]], pitch: [[0, 0], [0.2, -4], [0.9, -4], [1.1, 0]] },
    cuddle: { roll: [[0, 0], [0.45, 15, 'out'], [1.6, 15], [2.0, 0]], x: [[0, 0], [0.45, 0.035, 'out'], [1.6, 0.035], [2.0, 0]], yaw: [[0, 0], [0.45, 8], [1.6, 8], [2.0, 0]] },
    look: { yaw: [[0, 0], [0.35, 0], [0.75, -17, 'inOut'], [1.3, -17], [1.85, 17, 'inOut'], [2.4, 17], [2.9, 0, 'inOut']], pitch: [[0, 0], [0.6, -3], [2.6, -3], [2.9, 0]] },
    nod: C.nod.tracks,
    shake: C.shake.tracks,
  };
  for (const [k, tracks] of Object.entries(MOVES)) C['us_' + k] = { tracks };

  // expr: an expression of avatar.js (or a timeline [[seconds, expr], …]); move; hold: seconds after it
  const EMOTES = Object.freeze({
    felice: { expr: 'felice', move: 'hop' },
    ride: { expr: 'ride', move: 'giggle' },
    festa: { expr: 'festa', move: 'jump' },
    innamorato: { expr: 'innamorato', move: 'sway' },
    bacio: { expr: 'bacio', move: 'kiss' },
    occhiolino: { expr: 'occhiolino', move: 'tiltR' },
    imbarazzato: { expr: 'imbarazzato', move: 'shy' },
    sorpreso: { expr: 'sorpreso', move: 'startle' },
    curioso: { expr: 'curioso', move: 'tilt' },
    concentrato: { expr: 'concentrato', move: 'focus' },
    commosso: { expr: 'commosso', move: 'moved' },
    // the drops fall: 4 frames looping every 0.2 s for the whole movement
    piange: { expr: Array.from({ length: 12 }, (_, i) => [i * 0.2, 'piange@' + (i % 4)]), move: 'cry', hold: 0.4 },
    giu: { expr: 'giu', move: 'down' },
    broncio: { expr: 'broncio', move: 'pout' },
    stanco: { expr: 'stanco', move: 'tired' },
    sbadiglio: { expr: 'sbadiglio', move: 'yawn' },
    teso: { expr: 'teso', move: 'tremble', hold: 0.8 },
    malato: { expr: 'malato', move: 'sick' },
    arrabbiato: { expr: 'arrabbiato', move: 'angry' },
    dorme: { expr: [[0, 'sbadiglio'], [0.9, 'stanco'], [1.6, 'dorme']], move: 'sleep', hold: 0.3 },
    saluta: { expr: 'felice', move: 'wave' },
    coccola: { expr: 'felice', move: 'cuddle' },
    intorno: { expr: 'curioso', move: 'look' },
    annuisce: { expr: 'felice', move: 'nod', hold: 0.5 },
    scuote: { expr: 'broncio', move: 'shake', hold: 0.5 },
  });
  const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

  // The face the head holds (the mood of Come stai, a reaction): '' or 'normale' = the plain one.
  async function hold(el, expr) {
    const E = el.__usav;
    if (!E) return;
    el.__usavHold = expr || 'normale';
    if (el.__usavRun || !visible(el)) return; // after the emote / when it comes into view
    await show(el, el.__usavHold);
  }
  async function show(el, expr) {
    const E = el.__usav;
    if (!expr || expr === 'normale') {
      el.__usavShown = 'normale';
      el.removeAttribute('src'); el.removeAttribute('eyes'); el.removeAttribute('hair');
      return;
    }
    el.__usavShown = expr;
    const L = await exprLayers(E, expr);
    if (!el.isConnected || el.__usavShown !== expr) return;
    const loaded = new Promise((r) => { el.addEventListener('load', r, { once: true }); setTimeout(r, 600); });
    el.setAttribute('eyes', L.eyes); el.setAttribute('hair', L.hair); el.setAttribute('src', L.src);
    await loaded;
  }
  async function playOn(el, id) {
    const e = EMOTES[id], E = el && el.__usav;
    if (!e || !E || reduced() || !visible(el)) return false;
    const token = {};
    el.__usavRun = token;
    // what is worn stays on through the emote
    const worn = thingIn(el.__usavHold), steps = (Array.isArray(e.expr) ? e.expr : [[0, e.expr]]).map(([t, x]) => [t, worn ? x + '+' + worn : x]);
    el.setAttribute('blink', 'off');
    try {
      // all pictures ready first, so the swaps don't lag behind the movement
      await Promise.all(steps.map(([, x]) => exprLayers(E, x)));
      if (el.__usavRun !== token) return false;
      await show(el, steps[0][1]);
      const moving = el.play('us_' + e.move).catch(() => {});
      let prev = steps[0][0];
      for (const [t, x] of steps.slice(1)) {
        await wait(t - prev); prev = t;
        if (el.__usavRun !== token) return false;
        await show(el, x);
      }
      await moving;
      await wait(e.hold ?? 0.6);
      return true;
    } finally {
      if (el.__usavRun === token) {
        el.__usavRun = null;
        awake(el, visible(el));
        if (el.isConnected && visible(el)) show(el, el.__usavHold);
        else el.__usavShown = '';
      }
    }
  }

  // ------------------------------------------------------------------ SVG → live head
  // The live head is laid over the SVG's box (its viewBox, in avatar units: AV_BOX of
  // personaggi.js, or the editor's taller one), at the size the page gives the SVG.
  const MIN_PX = 24; // smaller ones (the badges of 17–22 px) stay drawings
  const live = new Set();
  function boxOf(svg) {
    const vb = String(svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    return vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 ? vb : [10, 22, 180, 168];
  }
  function cssWidth(svg) {
    let wpx = 0;
    try { wpx = parseFloat(w.getComputedStyle(svg).width) || 0; } catch (_) { wpx = 0; }
    return wpx || parseFloat(svg.getAttribute('width')) || 0;
  }
  function placeOver(el, E, box, unitPx) {
    const fr = E.frame, k = VBW / SIZE;
    const left = VB0 + fr.x0 * k, top = -24 + fr.y0 * k, side = (OUT / fr.k) * k;
    const st = el.style, f = (v) => (v * unitPx).toFixed(2) + 'px';
    st.width = f(side);
    st.height = f(side);
    st.marginLeft = f(left - box[0]);
    st.marginTop = f(top - box[1]);
    st.marginRight = f(box[0] + box[2] - left - side);
    st.marginBottom = f(box[1] + box[3] - top - side);
  }
  const cfgOf = (svg) => { try { return JSON.parse(svg.getAttribute('data-av') || 'null'); } catch (_) { return null; } };

  // The reactions of personaggi.js play their emote when they appear; the isola, the avatar
  // at the top and the duo are repainted every minute: the same one waits 20 minutes.
  const REACTION_EMOTE = { festa: 'festa', cuore: 'innamorato', saluta: 'saluta', coccola: 'coccola', sera: 'sbadiglio' };
  const AGAIN_MS = 20 * 60e3;
  const played = new Map();
  // The face of Come stai: when it changes, every head of that person plays its emote.
  const EXPR_EMOTE = { felice: 'felice', innamorato: 'innamorato', festa: 'festa', dorme: 'dorme', stanco: 'stanco', giu: 'giu', malato: 'malato', teso: 'teso', arrabbiato: 'arrabbiato', concentrato: 'concentrato', occhiolino: 'occhiolino' };
  const lastExpr = new Map(), changed = new Map();
  function emoteOnAppear(el, role, reaction, expr) {
    if (!role) return '';
    const now = Date.now();
    const before = lastExpr.get(role);
    lastExpr.set(role, expr);
    if (before !== undefined && before !== expr) changed.set(role, { id: EXPR_EMOTE[expr] || '', at: now });
    const ch = changed.get(role);
    if (ch && ch.id && now - ch.at < 1500) return ch.id; // every head repainted with the new face
    const id = REACTION_EMOTE[reaction];
    const k = role + ':' + reaction;
    if (!id || now - (played.get(k) || 0) < AGAIN_MS) return '';
    played.set(k, now);
    return id;
  }

  // Only the heads on screen work (founder, 12/12/2026: the app lagged): those of the pages that
  // are not shown keep still, show their face and play their emotes when they come into view.
  // A hidden head must not even blink: the library looks only at its rectangle in the window, so
  // the two heads inside the closed lunetta (cut off by the isola, not off the screen) kept
  // blinking, and every frame of a blink copies the WebGL canvas: a third of the phone's time with
  // the app at rest (measured 13/12/2026). Its blinking is on only while it is really seen.
  const onScreen = new Set();
  function awake(el, on) {
    if (el.__usavRun) return; // an emote holds the blinking off; it calls back when it ends
    if (on) el.removeAttribute('blink'); else el.setAttribute('blink', 'off');
  }
  // Patch 1.7.2 (22/12/2026): the lunetta's two are there also when it is closed, in place of
  // the US symbol. Closed they are not «seen»: they stay drawings, or live heads asleep.
  const isolaOf = (el) => el.closest?.('button.us-isola');
  const shut = (el) => { const b = isolaOf(el); return Boolean(b) && b.getAttribute('aria-expanded') !== 'true'; };
  const lunetta = new Set();
  const door = w.MutationObserver ? new w.MutationObserver((list) => {
    const b = list[0].target;
    // observed again: the observer says at once what is in view, with the door as it is now
    b.querySelectorAll('.us-avatar').forEach((el) => { if (el.localName !== 'svg' || el.hasAttribute('data-av')) { io?.unobserve(el); io?.observe(el); } });
  }) : null;
  function watchDoor(el) {
    const b = isolaOf(el);
    if (!b || !door || lunetta.has(b)) return;
    lunetta.add(b);
    door.observe(b, { attributes: true, attributeFilter: ['aria-expanded'] });
  }
  const io = w.IntersectionObserver ? new w.IntersectionObserver((list) => {
    for (const en of list) {
      const el = en.target, seen = en.isIntersecting && el.isConnected && !shut(el);
      if (el.localName === 'svg') { // a drawing that waits to come alive
        if (seen) { io.unobserve(el); later(el); }
        continue;
      }
      if (seen) {
        onScreen.add(el);
        awake(el, true);
        if ((el.__usavShown || 'normale') !== el.__usavHold && !el.__usavRun) show(el, el.__usavHold);
        const id = el.__usavPending;
        el.__usavPending = '';
        if (id && Date.now() - (el.__usavPendingAt || 0) < 4000) setTimeout(() => playOn(el, id), 300);
      } else { onScreen.delete(el); awake(el, false); }
    }
  }) : null;
  // A drawing becomes a live head only once it is seen, and after a short pause: the lunetta's
  // two stay drawings (nothing is built, nothing is loaded) until it opens. The editor has no
  // live head (13/12/2026): it was built again for every look tried, and the phone froze.
  // Never while the app is starting: the lunetta opens by itself at the start (the first glance),
  // and two heads that load, come alive and wave took most of the first ten seconds. In the first
  // glance they are the drawings; from then on, live.
  const QUIET_FROM = Date.now() + 6000;
  function later(svg) {
    clearTimeout(svg.__usavWait);
    const pause = Math.max(120, QUIET_FROM - Date.now());
    svg.__usavWait = setTimeout(() => { if (!svg.isConnected) return; if (shut(svg)) io?.observe(svg); else upgrade(svg); }, pause);
  }
  const visible = (el) => (io ? onScreen.has(el) : el.isConnected);
  // what a repaint must match to keep the head that was there
  // The face is not part of it (founder, 14/12/2026: in the lunetta «i 2 avatar compaiono e
  // scompaiono»): a new face on the same head is the same head showing another face, not the
  // drawing for a moment and a new head built again.
  const sigOf = (svg) => [svg.getAttribute('data-av'), svg.getAttribute('data-role') || '', svg.getAttribute('data-thing') || '', svg.getAttribute('viewBox'), svg.getAttribute('width'), svg.getAttribute('class')].join('|');

  function appear(el, svg, expr) {
    el.__usavHold = expr;
    const id = emoteOnAppear(el, svg.getAttribute('data-role') || '', svg.getAttribute('data-reaction') || '', plain(expr));
    if (!id) return;
    el.__usavPending = id;
    el.__usavPendingAt = Date.now();
    setTimeout(() => { if (el.__usavPending === id && visible(el)) { el.__usavPending = ''; playOn(el, id); } }, 450);
  }

  // The isola, the avatar at the top, the duo are repainted every minute with innerHTML: the
  // same person with the same face takes back the live head that was there (no new canvas, no
  // reload, no flash of the drawing).
  function reuse(svg, gone) {
    if (!gone || !gone.length) return false;
    const sig = sigOf(svg);
    const i = gone.findIndex((el) => el.__usavSig === sig && !el.isConnected);
    if (i < 0) return false;
    const el = gone.splice(i, 1)[0];
    if (svg.hasAttribute('data-reaction')) el.setAttribute('data-reaction', svg.getAttribute('data-reaction')); else el.removeAttribute('data-reaction');
    if (svg.hasAttribute('data-expr')) el.setAttribute('data-expr', svg.getAttribute('data-expr')); else el.removeAttribute('data-expr');
    // the face asked now, with the thing it wears (that part of the old face stays: same thing)
    const expr = (svg.getAttribute('data-expr') || 'normale') + (String(el.__usavHold || '').match(/\+.*$/)?.[0] || '');
    svg.replaceWith(el);
    live.add(el);
    appear(el, svg, expr);
    if (visible(el) && !el.__usavRun && (el.__usavShown || 'normale') !== expr) show(el, expr);
    return true;
  }

  async function upgrade(svg) {
    if (svg.__usavBusy || reduced()) return;
    const cfg = cfgOf(svg);
    if (!cfg) return;
    svg.__usavBusy = true;
    // not built yet: it stays a drawing now and is built when the app is quiet, never at once
    if (!(await hasPack(cfg).catch(() => true))) { svg.__usavBusy = false; buildWhenQuiet(cfg); return; }
    let E;
    try { E = await entryFor(cfg, () => svg.isConnected); } catch (_) { return; }
    if (!svg.isConnected || !svg.parentNode) return;
    const box = boxOf(svg), wpx = cssWidth(svg);
    if (wpx < MIN_PX) return;
    const el = d.createElement('bot-avatar');
    el.className = svg.getAttribute('class') + ' us-live';
    for (const at of ['data-reaction', 'data-role', 'data-expr', 'role', 'aria-label', 'aria-hidden', 'style'])
      if (svg.hasAttribute(at)) el.setAttribute(at, svg.getAttribute(at));
    el.setAttribute('rig', E.id);
    // It turns to a touch (glance, below) and follows a finger only on itself: nothing moves
    // while scrolling.
    el.setAttribute('track', 'self');
    // at rest it looks straight ahead, as in the drawing (the library's packs rest a little
    // up-right: «guardano sempre verso l'alto», founder 12/12/2026)
    el.setAttribute('idle', '0 0');
    el.setAttribute('blink', 'off'); // until it is seen (awake)
    el.__usav = E;
    el.__usavSig = sigOf(svg);
    placeOver(el, E, box, wpx / box[2]);
    // the thing of Come stai: what is worn goes with the face it holds, what stands in front or
    // beside is a still drawing over the head (in the element's own shadow, in avatar units)
    const th = svg.getAttribute('data-thing') || '', parts = th && A.thing ? A.thing(cfg, th) : null;
    const expr = (svg.getAttribute('data-expr') || 'normale') + (parts && parts.on ? '+' + th : '');
    if (parts && parts.by && el.shadowRoot) {
      const k = VBW / SIZE, fr = E.frame, side = (OUT / fr.k) * k;
      const over = d.createElementNS('http://www.w3.org/2000/svg', 'svg');
      over.setAttribute('viewBox', `${(VB0 + fr.x0 * k).toFixed(2)} ${(-24 + fr.y0 * k).toFixed(2)} ${side.toFixed(2)} ${side.toFixed(2)}`);
      over.setAttribute('style', 'position:absolute;left:0;top:0;z-index:2;width:100%;height:100%;overflow:visible;pointer-events:none');
      over.setAttribute('data-thing', th);
      over.innerHTML = parts.by;
      el.shadowRoot.appendChild(over);
    }
    svg.replaceWith(el);
    live.add(el);
    if (io) io.observe(el);
    appear(el, svg, expr);
    el.dispatchEvent(new CustomEvent('us:avatar-vivo', { bubbles: true }));
  }

  function scan(root, gone) {
    if (!root || !root.querySelectorAll) return;
    const one = (svg) => { watchDoor(svg); if (reuse(svg, gone) || svg.__usavBusy) return; if (io) io.observe(svg); else later(svg); };
    if (root.matches && root.matches('svg.us-avatar[data-av]')) one(root);
    root.querySelectorAll('svg.us-avatar[data-av]').forEach(one);
  }
  function cleanup() { live.forEach((el) => { if (!el.isConnected) { live.delete(el); onScreen.delete(el); if (io) io.unobserve(el); } }); }

  // A touch anywhere: the heads on screen glance at it for a moment (one look, not a chase).
  function glance(ev) {
    const n = [...onScreen].filter((el) => el.isConnected && !el.__usavRun && el.getAttribute('track') !== 'page').slice(0, 8);
    for (const el of n) {
      el.lookAt(ev.clientX, ev.clientY);
      clearTimeout(el.__usavGlance);
      el.__usavGlance = setTimeout(() => el.rest(), 1400);
    }
  }

  // ------------------------------------------------------------------ taps, app moments
  const CHEERFUL = ['felice', 'saluta', 'occhiolino', 'ride', 'innamorato', 'curioso', 'annuisce'];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  function onTap(ev) {
    const el = ev.target && ev.target.closest && ev.target.closest('bot-avatar.us-live');
    if (!el || el.__usavRun) return;
    playOn(el, pick(CHEERFUL));
  }

  // emote(role | element, id): every live head of that person, or that one head.
  function emote(who, id) {
    cleanup();
    const els = typeof who === 'string' ? [...live].filter((el) => el.getAttribute('data-role') === who && visible(el)) : who ? [who] : [];
    els.forEach((el) => playOn(el, id));
    return els.length;
  }

  function start() {
    scan(d.body);
    new MutationObserver((list) => {
      const gone = [];
      for (const m of list) for (const n of m.removedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.matches && n.matches('bot-avatar.us-live')) gone.push(n);
        else if (n.querySelectorAll) gone.push(...n.querySelectorAll('bot-avatar.us-live'));
      }
      for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) scan(n, gone);
      for (const el of gone) {
        if (el.isConnected) continue;
        live.delete(el);
        try { io?.unobserve?.(el); } catch (_) {}
      }
    }).observe(d.documentElement, { childList: true, subtree: true });
    d.addEventListener('pointerdown', onTap, { passive: true });
    d.addEventListener('pointerdown', (ev) => { if (!reduced()) glance(ev); }, { passive: true, capture: true });
    // The couple's two heads are built once per look (then they are in IndexedDB), well after the
    // app has opened and only when the phone has nothing to do: never while it starts (13/12/2026:
    // the build took most of the first ten seconds).
    const roles = ['francesco', 'beatrice'];
    setTimeout(() => roles.forEach((r) => { try { const a = w.UsPersonaggi?.liveConfig?.(r); if (a) hasPack(a).then((h) => h || buildWhenQuiet(a), () => {}); } catch (_) {} }), 9000);
  }

  w.UsAvatarVivo = Object.freeze({ EMOTES, emote, play: playOn, hold, entryFor, hasPack, scan, keyOf, _svgsFor: svgsFor });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
