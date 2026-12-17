/* Gli avatar di US (grill del 10/12/2026), v3 sul riferimento di Francesco:
   tutto piatto, senza contorni. Faccia chiara a mochi, occhi ovali alti e
   pieni, guance rosa, niente bocca (solo nelle espressioni). Il carattere è
   nei capelli: colore pieno, ombre nette più scure, ciocche appuntite
   irregolari e ciuffetti sottili ai lati. Lui o Lei, 5 facce per gruppo,
   6 carnagioni, 8 + 8 acconciature in 8 colori, oggetti e 3 orecchini.
   viewBox 0 0 200 200. Generato dalla tavola (export-app.js). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.UsAvatar = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  // ---- colours -------------------------------------------------------------
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const toHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  const EYE = '#79395B';
  const BLUSH = '#F7BAB7';
  const SKINS = Object.freeze({ latte: '#FDEBDB', pesca: '#FAE2CD', miele: '#EFCAA5', ambra: '#D8A47D', cacao: '#A9744F', ebano: '#6F4630' });
  const SKIN_NAMES = Object.freeze({ latte: 'Latte', pesca: 'Pesca', miele: 'Miele', ambra: 'Ambra', cacao: 'Cacao', ebano: 'Ebano' });
  const HAIR_COLORS = Object.freeze({ castano: '#8A5A40', nero: '#3A3040', biondo: '#EEC777', rosso: '#CF6544', grigio: '#B9B2BB', rosa: '#F3A6C0', lilla: '#A68DEB', blu: '#4F6E9E' });
  const HAIR_COLOR_NAMES = Object.freeze({ castano: 'Castano', nero: 'Nero', biondo: 'Biondo', rosso: 'Rosso', grigio: 'Grigio', rosa: 'Rosa', lilla: 'Lilla', blu: 'Blu' });
  const P = (x, y) => `${+x.toFixed(1)} ${+y.toFixed(1)}`;
  const K = 0.5523;
  const ell = (x, y, rx, ry) => `M${x - rx} ${y}C${x - rx} ${y - ry * K} ${x - rx * K} ${y - ry} ${x} ${y - ry}C${x + rx * K} ${y - ry} ${x + rx} ${y - ry * K} ${x + rx} ${y}C${x + rx} ${y + ry * K} ${x + rx * K} ${y + ry} ${x} ${y + ry}C${x - rx * K} ${y + ry} ${x - rx} ${y + ry * K} ${x - rx} ${y}Z`;
  const rrect = (x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); if (!r) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`; const k = r * (1 - K); return `M${x + r} ${y}H${x + w - r}C${x + w - k} ${y} ${x + w} ${y + k} ${x + w} ${y + r}V${y + h - r}C${x + w} ${y + h - k} ${x + w - k} ${y + h} ${x + w - r} ${y + h}H${x + r}C${x + k} ${y + h} ${x} ${y + h - k} ${x} ${y + h - r}V${y + r}C${x} ${y + k} ${x + k} ${y} ${x + r} ${y}Z`; };

  // ---- 3D: points slide on an ellipsoid, the outline stays --------------------
  function sphereWarp(cx, cy, rx, ry, yaw, pitch) {
    return (x, y) => {
      let u = (x - cx) / rx, v = (y - cy) / ry;
      if (yaw) { const r = Math.sqrt(Math.max(0, 1 - v * v)); if (r > 1e-3 && Math.abs(u) < r) { const l = Math.asin(u / r); u = r * Math.sin(l + yaw * Math.cos(l)); } }
      if (pitch) { const r = Math.sqrt(Math.max(0, 1 - u * u)); if (r > 1e-3 && Math.abs(v) < r) { const b = Math.asin(v / r); v = r * Math.sin(b + pitch * Math.cos(b)); } }
      return [cx + u * rx, cy + v * ry];
    };
  }
  function pathSegs(d) {
    const tok = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g) || [];
    const out = []; let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lc = null, lq = null;
    const n = () => parseFloat(tok[i++]);
    while (i < tok.length) {
      if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
      const rel = cmd !== cmd.toUpperCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === 'Z') { out.push({ c: 'Z' }); x = sx; y = sy; lc = lq = null; continue; }
      if (C === 'M') { x = ox + n(); y = oy + n(); sx = x; sy = y; out.push({ c: 'M', p: [x, y] }); cmd = rel ? 'l' : 'L'; lc = lq = null; continue; }
      if (C === 'L') { x = ox + n(); y = oy + n(); out.push({ c: 'L', p: [x, y] }); lc = lq = null; continue; }
      if (C === 'H') { x = ox + n(); out.push({ c: 'L', p: [x, y] }); lc = lq = null; continue; }
      if (C === 'V') { y = oy + n(); out.push({ c: 'L', p: [x, y] }); lc = lq = null; continue; }
      if (C === 'C' || C === 'S') { const r = C === 'S' ? (lc ? [2 * x - lc[0], 2 * y - lc[1]] : [x, y]) : [ox + n(), oy + n()]; const a = [r[0], r[1], ox + n(), oy + n(), ox + n(), oy + n()]; out.push({ c: 'C', p: a }); lc = [a[2], a[3]]; lq = null; x = a[4]; y = a[5]; continue; }
      if (C === 'Q' || C === 'T') { const r = C === 'T' ? (lq ? [2 * x - lq[0], 2 * y - lq[1]] : [x, y]) : [ox + n(), oy + n()]; const a = [r[0], r[1], ox + n(), oy + n()]; out.push({ c: 'Q', p: a }); lq = [a[0], a[1]]; lc = null; x = a[2]; y = a[3]; continue; }
      if (C === 'A') { n(); n(); n(); n(); n(); x = ox + n(); y = oy + n(); out.push({ c: 'L', p: [x, y] }); continue; }
      i++;
    }
    return out;
  }
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  function parseT(t) {
    let m = [1, 0, 0, 1, 0, 0];
    (t.match(/\w+\([^)]*\)/g) || []).forEach((fn) => {
      const v = (fn.match(/-?[\d.]+/g) || []).map(Number), k = fn.slice(0, fn.indexOf('('));
      if (k === 'translate') m = mul(m, [1, 0, 0, 1, v[0], v[1] || 0]);
      else if (k === 'scale') m = mul(m, [v[0], 0, 0, v[1] === undefined ? v[0] : v[1], 0, 0]);
      else if (k === 'rotate') { const r = v[0] * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), cx = v[1] || 0, cy = v[2] || 0; m = mul(mul(mul(m, [1, 0, 0, 1, cx, cy]), [c, sn, -sn, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]); }
    });
    return m;
  }
  function warpD(d, m, w) {
    const T = (x, y) => apply(m, x, y);
    const f = (q) => w(q[0], q[1]);
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let o = '', px = 0, py = 0, sx = 0, sy = 0;
    for (const g of pathSegs(d)) {
      if (g.c === 'Z') { o += 'Z'; px = sx; py = sy; continue; }
      const p = g.p, ex = p[p.length - 2], ey = p[p.length - 1];
      if (g.c === 'M') { const q = f(T(ex, ey)); o += 'M' + P(q[0], q[1]); sx = ex; sy = ey; px = ex; py = ey; continue; }
      const a = T(px, py);
      if (g.c === 'L') {
        const b = T(ex, ey), k = Math.max(1, Math.ceil(dist(a, b) / 8));
        for (let i = 0; i < k; i++) {
          const t0 = i / k, t1 = (i + 1) / k, tm = (t0 + t1) / 2;
          const L = (t) => f([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
          const A0 = L(t0), B1 = L(t1), M = L(tm);
          o += 'Q' + P(2 * M[0] - (A0[0] + B1[0]) / 2, 2 * M[1] - (A0[1] + B1[1]) / 2) + ' ' + P(B1[0], B1[1]);
        }
      } else if (g.c === 'Q') {
        const c = T(p[0], p[1]), b = T(p[2], p[3]), k = Math.max(1, Math.ceil((dist(a, c) + dist(c, b)) / 8));
        const B = (t) => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
        for (let i = 0; i < k; i++) {
          const t0 = i / k, t1 = (i + 1) / k;
          const cc = [a[0] * (1 - t0) * (1 - t1) + c[0] * ((1 - t0) * t1 + t0 * (1 - t1)) + b[0] * t0 * t1, a[1] * (1 - t0) * (1 - t1) + c[1] * ((1 - t0) * t1 + t0 * (1 - t1)) + b[1] * t0 * t1];
          const q1 = f(cc), q2 = f(B(t1));
          o += 'Q' + P(q1[0], q1[1]) + ' ' + P(q2[0], q2[1]);
        }
      } else {
        const c1 = T(p[0], p[1]), c2 = T(p[2], p[3]), b = T(p[4], p[5]), k = Math.max(1, Math.ceil((dist(a, c1) + dist(c1, c2) + dist(c2, b)) / 8));
        const B = (t) => { const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b[0], u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b[1]]; };
        const D = (t) => { const u = 1 - t; return [3 * u * u * (c1[0] - a[0]) + 6 * u * t * (c2[0] - c1[0]) + 3 * t * t * (b[0] - c2[0]), 3 * u * u * (c1[1] - a[1]) + 6 * u * t * (c2[1] - c1[1]) + 3 * t * t * (b[1] - c2[1])]; };
        for (let i = 0; i < k; i++) {
          const t0 = i / k, t1 = (i + 1) / k, h = (t1 - t0) / 3, P0 = B(t0), P3 = B(t1), d0 = D(t0), d1 = D(t1);
          const q1 = f([P0[0] + d0[0] * h, P0[1] + d0[1] * h]), q2 = f([P3[0] - d1[0] * h, P3[1] - d1[1] * h]), q3 = f(P3);
          o += 'C' + P(q1[0], q1[1]) + ' ' + P(q2[0], q2[1]) + ' ' + P(q3[0], q3[1]);
        }
      }
      px = ex; py = ey;
    }
    return o;
  }
  function warpSvg(str, w) {
    const stack = [[1, 0, 0, 1, 0, 0]];
    return str.replace(/<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g, (all, close, tag, attrs, self) => {
      if (close) { if (tag === 'g') stack.pop(); return all; }
      const A = {}; attrs.replace(/([\w:-]+)="([^"]*)"/g, (_, k, v) => { A[k] = v; return ''; });
      const top = stack[stack.length - 1], m = A.transform ? mul(top, parseT(A.transform)) : top;
      const rest = (skip) => Object.entries(A).filter(([k]) => k !== 'transform' && !skip.includes(k)).map(([k, v]) => ` ${k}="${v}"`).join('');
      if (tag === 'g') { if (!self) stack.push(m); return `<g${rest([])}${self ? '/' : ''}>`; }
      let d = null;
      if (tag === 'path') d = A.d;
      else if (tag === 'ellipse') d = ell(+A.cx, +A.cy, +A.rx, +A.ry);
      else if (tag === 'circle') d = ell(+A.cx, +A.cy, +A.r, +A.r);
      else if (tag === 'rect') d = rrect(+(A.x || 0), +(A.y || 0), +A.width, +A.height, +(A.rx || 0));
      else if (tag === 'text') { const q = w(...apply(m, +A.x, +A.y)); return `<text x="${q[0].toFixed(1)}" y="${q[1].toFixed(1)}"${rest(['x', 'y'])}>`; }
      else return all;
      return `<path d="${warpD(d, m, w)}"${rest(['d', 'cx', 'cy', 'rx', 'ry', 'r', 'x', 'y', 'width', 'height'])}${self ? '/' : ''}>`;
    });
  }
  const stroke = (d, w, c, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

  // ---- head geometry: a wide soft mochi --------------------------------------
  const face = (w, s, chin) => `M100 52C${100 + w * 0.78} 52 ${100 + w} 72 ${100 + w} 124C${100 + w} 166 ${100 + s} ${chin} 100 ${chin}C${100 - s} ${chin} ${100 - w} 166 ${100 - w} 124C${100 - w} 72 ${100 - w * 0.78} 52 100 52Z`;
  const SHAPES = Object.freeze({ tonda: face(58, 44, 184), mela: face(60, 48, 182), ovale: face(56, 38, 188), cuore: face(57, 30, 188), squadrata: face(59, 52, 182) });
  const EY = 130, EX = [70, 130], EAR_Y = 142;

  // ---- eyes: tall full ovals, measured on the Nano Banana heads ---------------
  const EYE_STYLES = Object.freeze({
    ovali: { rx: 8, ry: 15 },
    grandi: { rx: 9.2, ry: 16.4 },
    tondi: { rx: 9.4, ry: 12.2 },
    piccoli: { rx: 6.8, ry: 11.8 },
    mandorla: { rx: 8, ry: 13.6, flick: true },
    assonnati: { rx: 8.4, ry: 14.4, lid: 0.42 },
  });
  const BY = 108, MY = 159;
  const TEAR = '#A9DBF5', TEAR_HI = '#E6F6FF', MOUTH_IN = '#8E3550', TONGUE = '#F28CA3', RED = '#E9506F';
  // A filled crescent: from (x1,y1) to (x2,y2) bending through (cx,cy); t is the thickness in the middle (signed).
  const cres = (x1, y1, cx, cy, x2, y2, t, fill = EYE) => `<path d="M${P(x1, y1)}Q${P(cx, cy)} ${P(x2, y2)}Q${P(cx, cy + 2 * t)} ${P(x1, y1)}Z" fill="${fill}"/>`;
  // A tapered bar from (xo,yo) (thin) to (xi,yi) (thick), with a skin halo so it reads over hair.
  const bar = (xo, yo, xi, yi, t, bend, halo) => {
    const nx = -(yi - yo), ny = xi - xo, L = Math.hypot(nx, ny) || 1, ux = nx / L, uy = ny / L;
    const mx = (xo + xi) / 2 + ux * bend, my = (yo + yi) / 2 + uy * bend;
    const d = `M${P(xo, yo)}Q${P(mx, my)} ${P(xi + ux * t / 2, yi + uy * t / 2)}Q${P(xi + (xi - xo) / L * 1.6, yi + (yi - yo) / L * 1.6)} ${P(xi - ux * t / 2, yi - uy * t / 2)}Q${P(mx - ux * t * 0.9, my - uy * t * 0.9)} ${P(xo, yo)}Z`;
    return (halo ? `<path d="${d}" fill="${halo}" stroke="${halo}" stroke-width="3.2" stroke-linejoin="round"/>` : '') + `<path d="${d}" fill="${EYE}"/>`;
  };
  const drop = (x, y, s = 1, fill = TEAR) => `<path d="M${P(x, y - 9 * s)}C${P(x - 2 * s, y - 4 * s)} ${P(x - 6 * s, y - 1 * s)} ${P(x - 6 * s, y + 3 * s)}C${P(x - 6 * s, y + 7 * s)} ${P(x - 3 * s, y + 9 * s)} ${P(x, y + 9 * s)}C${P(x + 3 * s, y + 9 * s)} ${P(x + 6 * s, y + 7 * s)} ${P(x + 6 * s, y + 3 * s)}C${P(x + 6 * s, y - 1 * s)} ${P(x + 2 * s, y - 4 * s)} ${P(x, y - 9 * s)}Z" fill="${fill}"/><ellipse cx="${x - 2.4 * s}" cy="${y + 3 * s}" rx="${1.3 * s}" ry="${2.2 * s}" fill="#fff" opacity=".85"/>`;
  const heartPath = (x, y, s) => `M${P(x, y + 10 * s)}C${P(x - 14 * s, y + 1 * s)} ${P(x - 11 * s, y - 12 * s)} ${P(x, y - 5.5 * s)}C${P(x + 11 * s, y - 12 * s)} ${P(x + 14 * s, y + 1 * s)} ${P(x, y + 10 * s)}Z`;
  // An eye cut by a lid: keeps what is below the line from (xa,ya) to (xb,yb).
  function lidEye(x, y, o, xa, ya, xb, yb, uid, bend = 0) {
    const id = `${uid}l${Math.round(x)}`; // one lid per eye: the same face always gives the same SVG
    return `<defs><clipPath id="${id}"><path d="M${P(xa - 4, ya)}Q${P((xa + xb) / 2, (ya + yb) / 2 + bend)} ${P(xb + 4, yb)}L${P(xb + 4, y + o.ry + 4)}L${P(xa - 4, y + o.ry + 4)}Z"/></clipPath></defs>`
      + `<g clip-path="url(#${id})"><ellipse cx="${x}" cy="${y}" rx="${o.rx}" ry="${o.ry}" fill="${EYE}"/></g>`
      + stroke(`M${P(xa - 1.5, ya)}Q${P((xa + xb) / 2, (ya + yb) / 2 + bend)} ${P(xb + 1.5, yb)}`, 3.2, EYE);
  }
  function eye(x, y, side, o, skin, uid) {
    let s = o.lid ? lidEye(x, y, o, x - o.rx - 1, y - o.ry + 2 * o.ry * o.lid, x + o.rx + 1, y - o.ry + 2 * o.ry * o.lid, uid, 1.5)
      : `<ellipse cx="${x}" cy="${y}" rx="${o.rx}" ry="${o.ry}" fill="${EYE}"/>`;
    if (o.flick) s += cres(x + side * o.rx * 0.45, y - o.ry * 0.86, x + side * (o.rx + 2.5), y - o.ry - 1, x + side * (o.rx + 5.5), y - o.ry - 4.5, 1.1);
    return s;
  }
  // The eye of a face at rest (FACES.rest): a lid of its own, a cheek that lifts the lower edge,
  // a different size, lights in the eye.
  function restEye(x, y, side, o0, uid, ex) {
    const o = ex.eyeSize ? { ...o0, rx: +(o0.rx * ex.eyeSize[0]).toFixed(2), ry: +(o0.ry * ex.eyeSize[1]).toFixed(2) } : o0;
    const oval = `<ellipse cx="${x}" cy="${y}" rx="${o.rx}" ry="${o.ry}" fill="${EYE}"/>`;
    let s = oval;
    if (ex.lid) {
      // [how far down 0..1, how much lower the outer corner (negative: the inner one), bend]
      const [at, outer, bend] = ex.lid, yl = y - o.ry + 2 * o.ry * at;
      s = lidEye(x, y, o, x - o.rx - 1, yl + (side < 0 ? outer : -outer), x + o.rx + 1, yl + (side < 0 ? -outer : outer), uid, bend);
    } else if (ex.cheek) {
      const id = `${uid}k${Math.round(x)}`, yb = y + o.ry - ex.cheek * 0.45;
      s = `<defs><clipPath id="${id}"><path d="M${P(x - o.rx - 4, y - o.ry - 4)}H${+(x + o.rx + 4).toFixed(1)}V${+yb.toFixed(1)}Q${P(x, y + o.ry - ex.cheek * 2)} ${P(x - o.rx - 4, yb)}Z"/></clipPath></defs><g clip-path="url(#${id})">${oval}</g>`;
    }
    if (o.flick) s += cres(x + side * o.rx * 0.45, y - o.ry * 0.86, x + side * (o.rx + 2.5), y - o.ry - 1, x + side * (o.rx + 5.5), y - o.ry - 4.5, 1.1);
    const dot = (dx, dy, r, op) => `<circle cx="${+(x + dx).toFixed(1)}" cy="${+(y + dy).toFixed(1)}" r="${r}" fill="#fff"${op ? ` opacity="${op}"` : ''}/>`;
    const top = ex.lid ? o.ry * (2 * ex.lid[0] - 1) + 4.5 : -o.ry * 0.5;
    if (ex.shine === 'uno') s += dot(2.4, top, 2.5);
    if (ex.shine === 'due') s += dot(2.6, top, 3.1) + dot(-2.6, o.ry * 0.46, 1.6, 0.9);
    if (ex.shine === 'grande') s += dot(2.2, top + 0.6, 3.9) + dot(-3, o.ry * 0.42, 2.1, 0.92) + dot(3.4, o.ry * 0.58, 1.1, 0.8);
    if (ex.shine === 'stella') {
      const cx = x + 2.2, cy = y + top + 0.4, r = 4.6, q = 1.15;
      s += `<path d="M${P(cx, cy - r)}Q${P(cx + q, cy - q)} ${P(cx + r, cy)}Q${P(cx + q, cy + q)} ${P(cx, cy + r)}Q${P(cx - q, cy + q)} ${P(cx - r, cy)}Q${P(cx - q, cy - q)} ${P(cx, cy - r)}Z" fill="#fff"/>` + dot(-3, o.ry * 0.45, 1.6, 0.92);
    }
    return s;
  }
  // Expression eyes: (x, y, side, o, uid) -> svg. side -1 is the left eye (on screen).
  const EXPR_EYES = Object.freeze({
    chiusi: (x, y, s, o) => cres(x - o.rx - 1.5, y + 1, x, y + 11, x + o.rx + 1.5, y + 1, -2.9),
    felice: (x, y, s, o) => cres(x - o.rx - 1.5, y + 5, x, y - 10, x + o.rx + 1.5, y + 5, 2.9),
    triste: (x, y, s, o) => cres(x - o.rx - 1.5, y - 1 + s * 2, x, y + 5, x + o.rx + 1.5, y - 1 - s * 2, 2.6),
    stella: (x, y) => `<path d="M${x} ${y - 14}Q${x + 2.6} ${y - 2.6} ${x + 12.5} ${y}Q${x + 2.6} ${y + 2.6} ${x} ${y + 14}Q${x - 2.6} ${y + 2.6} ${x - 12.5} ${y}Q${x - 2.6} ${y - 2.6} ${x} ${y - 14}Z" fill="${EYE}"/><circle cx="${x + 3}" cy="${y - 3.5}" r="1.9" fill="#fff"/><path d="M${x + 11} ${y - 13}l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2z" fill="#FFD25E"/>`,
    chevron: (x, y, s) => stroke(s < 0 ? `M${x - 7} ${y - 8}L${x + 6} ${y}L${x - 7} ${y + 8}` : `M${x + 7} ${y - 8}L${x - 6} ${y}L${x + 7} ${y + 8}`, 4, EYE),
    strizzati: (x, y, s) => stroke(s < 0 ? `M${x - 8} ${y - 5}L${x + 6} ${y + 1}L${x - 8} ${y + 6}` : `M${x + 8} ${y - 5}L${x - 6} ${y + 1}L${x + 8} ${y + 6}`, 3.6, EYE),
    piccoli: (x, y) => `<ellipse cx="${x}" cy="${y}" rx="6.4" ry="7.2" fill="${EYE}"/><circle cx="${x + 2}" cy="${y - 2.4}" r="1.7" fill="#fff"/>`,
    concentrato: (x, y, s, o, uid) => lidEye(x, y + 1, o, s < 0 ? x - o.rx - 1 : x - o.rx - 1, s < 0 ? y - 9 : y - 2, x + o.rx + 1, s < 0 ? y - 2 : y - 9, uid),
    arrabbiato: (x, y, s, o, uid) => lidEye(x, y + 1, o, x - o.rx - 1, s < 0 ? y - 11 : y - 1, x + o.rx + 1, s < 0 ? y - 1 : y - 11, uid),
    stanco: (x, y, s, o, uid) => lidEye(x, y + 1, o, x - o.rx - 1, y - 1, x + o.rx + 1, y - 1, uid, 2),
    malato: (x, y, s, o, uid) => lidEye(x, y + 2, o, x - o.rx - 1, s < 0 ? y - 2 : y + 1, x + o.rx + 1, s < 0 ? y + 1 : y - 2, uid, 2),
    // closed sad eyes, a drop beading at the outer corner (the falling ones: ex.cry in faceParts)
    piange: (x, y, s, o) => cres(x - o.rx - 2, y - 1, x, y + 4, x + o.rx + 2, y - 1, 2.7)
      + drop(x + s * (o.rx + 1), y + 7, 0.62),
    innamorato: (x, y) => `<path d="${heartPath(x, y + 1, 1.05)}" fill="${RED}"/><ellipse cx="${x - 5}" cy="${y - 3}" rx="2.2" ry="1.5" fill="#fff" opacity=".85" transform="rotate(-35 ${x - 5} ${y - 3})"/>`,
  });
  const EXPR_BROWS = Object.freeze({
    su: (x, s, h) => cres(x - 8, BY - 3, x, BY - 11, x + 8, BY - 3, 2.3, EYE).replace('<path', `<path stroke="${h}" stroke-width="3" paint-order="stroke"`),
    deciso: (x, s, h) => bar(x - s * 9, BY - 3, x + s * 6, BY + 1, 4.2, 0, h),
    arrabbiato: (x, s, h) => bar(x - s * 9, BY - 6, x + s * 6, BY + 3, 4.6, 0, h),
    giu: (x, s, h) => bar(x - s * 9, BY + 2, x + s * 6, BY - 5, 4, 0, h),
    curioso: (x, s, h) => s > 0 ? cres(x - 8, BY - 5, x, BY - 14, x + 8, BY - 6, 2.3, EYE).replace('<path', `<path stroke="${h}" stroke-width="3" paint-order="stroke"`) : bar(x - 9, BY - 1, x + 6, BY - 1, 3.8, 0, h),
  });
  const smile = (w, d, t = 2.4) => stroke(`M${100 - w} ${MY}Q100 ${MY + d} ${100 + w} ${MY}`, t, EYE);
  const MOUTHS = Object.freeze({
    sorriso: smile(3.6, 3.4),
    // the mouths of the faces at rest (FACES.rest)
    sereno: smile(5, 2.3, 2.3),
    sorrisone: smile(6, 5, 2.5),
    ghigno: stroke(`M95 ${MY + 1.6}Q101 ${MY + 3} 106 ${MY - 2.4}`, 2.4, EYE),
    dentino: stroke(`M94.6 ${MY + 1}Q100.6 ${MY + 3.6} 106.4 ${MY - 2.2}`, 2.4, EYE) + `<path d="M101.4 ${MY + 2.3}L102.9 ${MY + 6}L104.6 ${MY + 1.1}Z" fill="#fff" stroke="${EYE}" stroke-width=".9" stroke-linejoin="round"/>`,
    socchiusa: `<ellipse cx="100" cy="${MY + 1}" rx="3" ry="2.6" fill="${MOUTH_IN}"/>`,
    sospiro: `<ellipse cx="100" cy="${MY + 1.2}" rx="2.4" ry="2.9" fill="${MOUTH_IN}"/>`,
    gatto: stroke(`M93.5 ${MY - 0.5}Q96.8 ${MY + 3.4} 100 ${MY}Q103.2 ${MY + 3.4} 106.5 ${MY - 0.5}`, 2.2, EYE),
    aperta: `<path d="M93 ${MY - 2.5}Q100 ${MY - 1} 107 ${MY - 2.5}Q106.4 ${MY + 8.5} 100 ${MY + 8.5}Q93.6 ${MY + 8.5} 93 ${MY - 2.5}Z" fill="${MOUTH_IN}"/><path d="M95.6 ${MY + 5.2}Q100 ${MY + 2} 104.4 ${MY + 5.2}Q102.6 ${MY + 8} 100 ${MY + 8}Q97.4 ${MY + 8} 95.6 ${MY + 5.2}Z" fill="${TONGUE}"/>`,
    risata: `<path d="M89.5 ${MY - 3.5}Q100 ${MY - 1.5} 110.5 ${MY - 3.5}Q109.5 ${MY + 11.5} 100 ${MY + 11.5}Q90.5 ${MY + 11.5} 89.5 ${MY - 3.5}Z" fill="${MOUTH_IN}"/><path d="M93.5 ${MY + 7.4}Q100 ${MY + 2.6} 106.5 ${MY + 7.4}Q103.6 ${MY + 11} 100 ${MY + 11}Q96.4 ${MY + 11} 93.5 ${MY + 7.4}Z" fill="${TONGUE}"/><path d="M92 ${MY - 2.8}Q100 ${MY - 1} 108 ${MY - 2.8}L107.4 ${MY - 0.4}Q100 ${MY + 1.2} 92.6 ${MY - 0.4}Z" fill="#fff" opacity=".9"/>`,
    o: `<ellipse cx="100" cy="${MY + 1.5}" rx="3.8" ry="4.6" fill="${MOUTH_IN}"/><ellipse cx="100" cy="${MY + 3.6}" rx="2.2" ry="1.4" fill="${TONGUE}"/>`,
    bacio: stroke(`M97.4 ${MY - 4.2}Q103.6 ${MY - 2.6} 100 ${MY}Q103.6 ${MY + 2.6} 97.4 ${MY + 4.2}`, 2.4, EYE),
    broncio: stroke(`M96 ${MY + 2.6}Q100 ${MY - 1.6} 104 ${MY + 2.6}`, 2.4, EYE),
    lato: stroke(`M97.5 ${MY + 1.2}Q102 ${MY + 0.4} 105.5 ${MY - 2}`, 2.3, EYE),
    sbadiglio: `<path d="M100 ${MY - 5}C106.5 ${MY - 5} 108 ${MY + 2} 108 ${MY + 5}C108 ${MY + 10} 104.5 ${MY + 12} 100 ${MY + 12}C95.5 ${MY + 12} 92 ${MY + 10} 92 ${MY + 5}C92 ${MY + 2} 93.5 ${MY - 5} 100 ${MY - 5}Z" fill="${MOUTH_IN}"/><ellipse cx="100" cy="${MY + 8.6}" rx="4.4" ry="2.8" fill="${TONGUE}"/>`,
    piange: `<path d="M92.5 ${MY + 4}Q94.5 ${MY - 1.5} 97 ${MY + 0.5}Q100 ${MY - 2} 103 ${MY + 0.5}Q105.5 ${MY - 1.5} 107.5 ${MY + 4}Q100 ${MY + 7.5} 92.5 ${MY + 4}Z" fill="${MOUTH_IN}"/>`,
    giu: stroke(`M95.6 ${MY + 2.6}Q100 ${MY - 1.6} 104.4 ${MY + 2.6}`, 2.3, EYE),
    piatta: stroke(`M96.4 ${MY + 0.8}H103.6`, 2.3, EYE),
    onda: stroke(`M92.5 ${MY + 0.5}Q94.4 ${MY - 2} 96.2 ${MY + 0.5}T100 ${MY + 0.5}T103.8 ${MY + 0.5}T107.5 ${MY + 0.5}`, 2.1, EYE),
    arrabbiato: `<path d="M94 ${MY + 3.4}Q100 ${MY - 3.4} 106 ${MY + 3.4}Q100 ${MY + 0.6} 94 ${MY + 3.4}Z" fill="${EYE}" stroke="${EYE}" stroke-width="1.6" stroke-linejoin="round"/>`,
    dorme: `<ellipse cx="100" cy="${MY + 1}" rx="2.6" ry="2.4" fill="${MOUTH_IN}"/>`,
  });

  // ---- the faces -----------------------------------------------------------
  // rest: what a face wears when nothing else is happening, so that it looks like its name: eyes,
  // mouth, blush. Founder, 12/12/2026: the faces only changed the shape of the head and the size of
  // the eyes, and none had a mouth; chosen on the tavola of that day, then «togli le sopracciglia»:
  // no brows. It joins the neutral expression and the blink; every other expression draws as before.
  //   eyeShift [x, y] · eyeSize [x, y] · lid [how far down 0..1, outer corner lower by, bend]
  //   cheek: the eye's lower edge lifted by a smile · shine: lights in the eye · mouth · zz
  const FACES = Object.freeze({
    lui: [
      { id: 'lui_tranquillo', name: 'Tranquillo', shape: 'tonda', eyes: 'ovali', rest: { mouth: 'sereno' } },
      { id: 'lui_sveglio', name: 'Sveglio', shape: 'squadrata', eyes: 'tondi', rest: { eyeSize: [1.04, 1.12], shine: 'due', mouth: 'sorrisone' } },
      { id: 'lui_dolce', name: 'Dolce', shape: 'mela', eyes: 'piccoli', rest: { eyeSize: [1.15, 1.12], cheek: 5, shine: 'uno', mouth: 'sorriso', blush: 1.35 } },
      { id: 'lui_assonnato', name: 'Assonnato', shape: 'ovale', eyes: 'assonnati', rest: { lid: [0.6, 0.8, 6.5], mouth: 'socchiusa', zz: true } },
      { id: 'lui_deciso', name: 'Deciso', shape: 'cuore', eyes: 'mandorla', noFlick: true, rest: { lid: [0.2, -3.2, 0], shine: 'uno', mouth: 'ghigno' } },
    ],
    lei: [
      { id: 'lei_dolce', name: 'Dolce', shape: 'tonda', eyes: 'ovali', rest: { shine: 'uno', mouth: 'sorriso', blush: 1.15 } },
      { id: 'lei_sognante', name: 'Sognante', shape: 'ovale', eyes: 'grandi', rest: { eyeShift: [3, -4], shine: 'stella', mouth: 'sospiro', blush: 1.2 } },
      { id: 'lei_birichina', name: 'Birichina', shape: 'cuore', eyes: 'mandorla', rest: { eyeShift: [5, 0], lid: [0.2, -3, 0], shine: 'uno', mouth: 'dentino' } },
      { id: 'lei_tenera', name: 'Tenera', shape: 'mela', eyes: 'tondi', rest: { eyeSize: [1.08, 1.2], shine: 'grande', mouth: 'sorriso', blush: 1.4 } },
      { id: 'lei_assonnata', name: 'Assonnata', shape: 'ovale', eyes: 'assonnati', rest: { lid: [0.6, 0.8, 6.5], mouth: 'socchiusa', blush: 1.1, zz: true } },
    ],
  });
  const faceById = (id) => [...FACES.lui, ...FACES.lei].find((f) => f.id === id) || FACES.lei[0];

  // ---- hair builders ---------------------------------------------------------
  const V = (x, y) => ({ x, y });
  const crown = (lb, rb, L = 25, R = 175, top = 21) => `M${P(lb.x, lb.y)}C${P(L - 3, lb.y - 34)} ${P(L - 6, 98)} ${P(L, 80)}C${P(L + 10, 42)} ${P(64, top)} 100 ${top}C${P(136, top)} ${P(R - 10, 42)} ${P(R, 80)}C${P(R + 6, 98)} ${P(R + 3, rb.y - 34)} ${P(rb.x, rb.y)}`;
  // Sharp locks: seq alternates tip, valley, tip, … tip (right to left).
  function locks(seq) {
    let s = '';
    for (let i = 1; i < seq.length; i++) {
      const a = seq[i - 1], b = seq[i];
      const c = i % 2 ? V(b.x + (a.x - b.x) * 0.12, b.y + (a.y - b.y) * 0.8) : V(a.x + (b.x - a.x) * 0.12, a.y + (b.y - a.y) * 0.8);
      s += `Q${P(c.x, c.y)} ${P(b.x, b.y)}`;
    }
    return s;
  }
  const fringe = (seq, o = {}) => crown(seq[seq.length - 1], seq[0], o.L, o.R, o.top) + locks(seq) + 'Z';
  // Dark streaks: thin lenses from each valley up into the hair.
  const streaks = (seq, k = 0.42) => seq.filter((_, i) => i % 2).map((v, j) => {
    const kk = k * (j % 2 ? 0.75 : 1);
    const e = V(v.x + (100 - v.x) * kk * 0.5, v.y + (28 - v.y) * kk);
    const m = V((v.x + e.x) / 2, (v.y + e.y) / 2), w = 2.2;
    return `M${P(v.x, v.y + 2)}Q${P(m.x - w, m.y)} ${P(e.x, e.y)}Q${P(m.x + w, m.y)} ${P(v.x, v.y + 2)}Z`;
  }).join('');
  // A thin tapered strand hanging by the cheek (dir -1 left, +1 right).
  const wisp = (x, y, len, dir) => dir < 0 ? `M${x} ${y}Q${x - 1} ${y + len * 0.6} ${x - 5} ${y + len}Q${x - 7} ${y + len * 0.5} ${x - 9} ${y}Z` : `M${x + 9} ${y}Q${x + 7} ${y + len * 0.5} ${x + 5} ${y + len}Q${x + 1} ${y + len * 0.6} ${x} ${y}Z`;
  function scallop(cx, cy, rx, ry, a0, a1, n, bump) {
    let s = '';
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * i / n, p = V(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
      if (!i) { s += `M${P(p.x, p.y)}`; continue; }
      const m = a0 + (a1 - a0) * (i - 0.5) / n, q = V(cx + (rx + bump) * Math.cos(m), cy + (ry + bump) * Math.sin(m));
      s += `Q${P(q.x, q.y)} ${P(p.x, p.y)}`;
    }
    return s;
  }
  const PI = Math.PI;

  // Fringe sequences: tip, valley, tip, … (right to left). Deep valleys: the forehead shows between locks.
  const S = {
    lisci: [V(176, 196), V(164, 100), V(156, 114), V(146, 74), V(138, 116), V(102, 56), V(98, 122), V(88, 64), V(64, 108), V(58, 84), V(48, 112), V(38, 98), V(24, 196)],
    mossi: [V(170, 112), V(160, 96), V(154, 112), V(144, 72), V(136, 114), V(100, 56), V(96, 120), V(86, 64), V(64, 108), V(58, 82), V(48, 112), V(40, 96), V(30, 112)],
    caschetto: [V(168, 172), V(160, 104), V(152, 111), V(144, 96), V(134, 111), V(124, 94), V(114, 112), V(104, 96), V(94, 112), V(84, 94), V(74, 111), V(64, 96), V(54, 111), V(40, 104), V(32, 172)],
    chignon: [V(166, 114), V(156, 94), V(150, 110), V(142, 72), V(134, 114), V(100, 58), V(96, 120), V(86, 66), V(64, 108), V(58, 82), V(48, 110), V(42, 96), V(34, 114)],
    coda: [V(166, 114), V(158, 96), V(152, 110), V(142, 82), V(136, 108), V(114, 66), V(104, 120), V(100, 58), V(66, 114), V(58, 72), V(50, 110), V(44, 94), V(34, 114)],
    codini: [V(166, 116), V(156, 94), V(150, 110), V(140, 72), V(130, 112), V(100, 58), V(70, 112), V(60, 72), V(50, 110), V(44, 94), V(34, 116)],
    frangia: [V(178, 196), V(164, 104), V(158, 114), V(150, 104), V(140, 114), V(130, 104), V(120, 114), V(110, 104), V(100, 114), V(90, 104), V(80, 114), V(70, 104), V(60, 114), V(50, 104), V(42, 114), V(36, 104), V(22, 196)],
    corti: [V(166, 122), V(156, 94), V(150, 110), V(142, 72), V(134, 114), V(100, 58), V(96, 120), V(86, 66), V(64, 108), V(58, 82), V(48, 110), V(42, 96), V(34, 122)],
    corti_lui: [V(164, 132), V(158, 98), V(152, 112), V(142, 84), V(134, 108), V(114, 68), V(104, 120), V(100, 60), V(66, 114), V(58, 76), V(50, 112), V(44, 98), V(36, 132)],
    spettinati: [V(166, 126), V(156, 94), V(150, 110), V(142, 72), V(134, 114), V(100, 58), V(96, 120), V(86, 66), V(64, 108), V(58, 82), V(48, 110), V(42, 96), V(34, 126)],
    lunghi_lui: [V(176, 186), V(162, 102), V(152, 124), V(140, 76), V(130, 104), V(100, 46), V(70, 104), V(60, 76), V(48, 124), V(38, 102), V(24, 186)],
  };
  const front = (crownD, seq) => crownD + locks(seq) + 'Z';
  // Wavy outer edge from the bottom-left tip up, over the top, down to the bottom-right tip.
  const wavyCrown = (lb, rb, top = 24) => `M${P(lb.x, lb.y)}Q${P(lb.x - 14, lb.y - 12)} ${P(lb.x - 6, lb.y - 24)}Q${P(lb.x + 2, lb.y - 36)} ${P(lb.x - 8, lb.y - 46)}Q${P(lb.x - 18, lb.y - 58)} ${P(lb.x - 8, lb.y - 70)}Q${P(lb.x - 2, lb.y - 82)} ${P(lb.x - 10, lb.y - 94)}C${P(16, 56)} ${P(60, top)} 100 ${top}C${P(140, top)} ${P(184, 56)} ${P(rb.x + 10, rb.y - 94)}Q${P(rb.x + 2, rb.y - 82)} ${P(rb.x + 8, rb.y - 70)}Q${P(rb.x + 18, rb.y - 58)} ${P(rb.x + 8, rb.y - 46)}Q${P(rb.x - 2, rb.y - 36)} ${P(rb.x + 6, rb.y - 24)}Q${P(rb.x + 14, rb.y - 12)} ${P(rb.x, rb.y)}`;
  // A long strand: clockwise, from a top-left root to a pointed tip.
  const strand = (x, y, w, len, bend) => `M${x} ${y}L${x + w} ${y}Q${x + w + bend} ${y + len * 0.55} ${x + w / 2 + bend * 1.6} ${y + len}Q${x + bend * 0.6} ${y + len * 0.55} ${x} ${y}Z`;
  // Wavy curtain hanging by the face, clockwise.
  const curtain = (x, y, w, len, s) => `M${x} ${y}L${x + w} ${y}Q${x + w + 8 * s} ${y + len * 0.25} ${x + w - 2 * s} ${y + len * 0.45}Q${x + w - 10 * s} ${y + len * 0.65} ${x + w + 2 * s} ${y + len * 0.82}Q${x + w + 6 * s} ${y + len} ${x + w / 2} ${y + len}Q${x - 6 * s} ${y + len * 0.86} ${x + 2 * s} ${y + len * 0.7}Q${x + 10 * s} ${y + len * 0.5} ${x} ${y + len * 0.32}Q${x - 6 * s} ${y + len * 0.15} ${x} ${y}Z`;
  const CAP = 'M30 110C22 58 60 28 100 28C140 28 178 58 170 110Z';
  const W2 = (len = 64, y = 100) => wisp(40, y, len, -1) + wisp(160, y, len, 1);
  const HAIRS = Object.freeze({
    lei: [
      { id: 'lisci', name: 'Lunghi lisci', front: front(crown(S.lisci[12], S.lisci[0], 18, 182, 22), S.lisci), streak: streaks(S.lisci) + 'M24 124Q20 160 28 188Q24 158 24 124ZM176 124Q180 160 172 188Q176 158 176 124Z',
        back: 'M24 100C18 52 60 22 100 22C140 22 182 52 176 100L178 190Q150 182 128 194Q112 200 100 198Q88 200 72 194Q50 182 22 190Z' },
      { id: 'mossi', name: 'Lunghi mossi', front: front(crown(S.mossi[12], S.mossi[0], 20, 180, 22), S.mossi) + curtain(16, 96, 22, 98, -1) + curtain(162, 96, 22, 98, 1), streak: streaks(S.mossi) + 'M26 120Q20 150 28 176Q26 150 26 120ZM174 120Q180 150 172 176Q174 150 174 120Z',
        back: 'M24 100C18 52 60 22 100 22C140 22 182 52 176 100C190 128 172 150 186 176L176 196Q156 184 138 196Q120 190 100 198Q80 190 62 196Q44 184 24 196L14 176C28 150 10 128 24 100Z' },
      { id: 'caschetto', name: 'Caschetto', hideEars: true, front: front('M32 172C18 160 14 140 16 112C16 56 58 24 100 24C142 24 184 56 184 112C186 140 182 160 168 172', S.caschetto), streak: streaks(S.caschetto, 0.3) + 'M26 128Q24 150 30 166Q28 148 26 128ZM174 128Q176 150 170 166Q172 148 174 128Z',
        back: 'M20 110C16 56 58 24 100 24C142 24 184 56 180 110C184 140 180 162 166 174Q100 186 34 174C20 162 16 140 20 110Z' },
      { id: 'chignon', name: 'Chignon', top: ell(100, 22, 22, 18), topStreak: 'M84 16Q98 4 114 12Q100 9 84 16ZM88 30Q102 24 116 26Q102 28 88 30Z',
        front: front(crown(S.chignon[12], S.chignon[0], 26, 174, 32), S.chignon) + strand(38, 100, 8, 72, -3) + strand(154, 100, 8, 72, 3), streak: streaks(S.chignon), back: CAP },
      { id: 'coda', name: 'Coda', front: front(crown(S.coda[12], S.coda[0], 26, 174, 30), S.coda) + strand(154, 100, 8, 58, 3), streak: streaks(S.coda) + 'M22 70Q8 110 22 160Q14 112 22 70Z',
        back: `${CAP}M54 40C20 30 6 64 12 104C16 134 4 160 18 196C24 176 34 160 34 132C34 104 38 72 56 52Z`,
        extra: (c) => `<rect x="38" y="34" width="18" height="12" rx="6" fill="${c}" transform="rotate(-32 47 40)"/>` },
      { id: 'codini', name: 'Codini', front: front(crown(S.codini[10], S.codini[0], 26, 174, 30), S.codini), streak: streaks(S.codini) + 'M22 158Q14 176 24 194Q20 174 22 158ZM178 158Q186 176 176 194Q180 174 178 158Z',
        back: `${CAP}M40 142C14 144 6 168 16 198C22 190 30 190 30 180C36 172 44 162 44 150ZM160 142C186 144 194 168 184 198C178 190 170 190 170 180C164 172 156 162 156 150Z`,
        extra: (c) => `<rect x="32" y="140" width="16" height="12" rx="6" fill="${c}"/><rect x="152" y="140" width="16" height="12" rx="6" fill="${c}"/>` },
      { id: 'frangia', name: 'Frangia', front: front(crown(S.frangia[16], S.frangia[0], 18, 182, 22), S.frangia), streak: streaks(S.frangia, 0.22) + 'M26 120V190Q24 156 26 120ZM174 120V190Q176 156 174 120Z',
        back: 'M24 100C18 52 60 22 100 22C140 22 182 52 176 100L178 198H22Z' },
      { id: 'corti', name: 'Corti', front: 'M34 120L26 108L32 98L22 84L34 76C30 50 54 30 76 26L72 14L90 22L100 12L106 24L124 16L122 28C148 34 168 52 166 76L178 84L168 98L174 108L166 120' + locks(S.corti) + 'Z', streak: streaks(S.corti) + 'M84 24Q98 18 108 26Q96 22 84 24Z', back: CAP },
    ],
    lui: [
      { id: 'corti_lui', name: 'Corti', front: front(crown(S.corti_lui[12], S.corti_lui[0], 28, 172, 28), S.corti_lui), streak: streaks(S.corti_lui), back: CAP },
      { id: 'ciuffo', name: 'Ciuffo', front: 'M38 118C30 88 32 64 44 50Q38 40 34 32Q46 32 54 36C56 20 72 10 88 10Q90 2 94 -2Q100 6 108 8C124 2 142 8 150 20Q158 14 166 12Q162 22 160 32C170 44 172 60 166 70C172 84 170 102 162 118L156 94Q150 78 136 74Q118 70 100 80Q82 70 64 74Q50 78 44 94Z',
        streak: 'M60 50Q78 22 108 12Q82 30 70 52ZM98 44Q116 18 146 20Q120 28 108 46ZM132 56Q150 40 160 54Q146 48 136 60ZM46 70Q50 56 60 50Q54 60 52 72Z', back: CAP },
      { id: 'ricci', name: 'Ricci', front: scallop(100, 88, 74, 66, PI * 0.82, PI * 2.18, 15, 11) + 'Q170 140 160 134Q164 120 156 112Q154 98 144 100Q138 90 128 98Q120 88 110 98Q100 90 92 98Q82 88 72 98Q62 90 56 100Q46 98 44 112Q36 120 40 134Q30 140 30 126Z',
        streak: 'M54 70q10 8 20 0q-10 3-20 0ZM90 48q10 8 20 0q-10 3-20 0ZM126 62q10 8 20 0q-10 3-20 0ZM70 92q8 6 16 0q-8 2-16 0ZM114 90q8 6 16 0q-8 2-16 0ZM30 100q6 8 4 18q0-10-4-18ZM170 100q-6 8-4 18q0-10 4-18Z', back: CAP },
      { id: 'rasati', name: 'Rasati ai lati', front: 'M48 92C44 56 70 28 106 26C142 24 170 42 176 66L188 68L174 80L184 94L166 92L164 114L156 92Q144 70 120 68Q92 66 72 76Q56 82 48 92Z',
        streak: 'M70 62Q100 36 150 40Q104 46 76 66ZM96 80Q126 60 166 74Q130 70 102 82Z', sides: 'M36 118C32 98 36 82 46 74L52 92Q44 100 42 118Z', back: 'M40 108C34 64 64 36 100 36C136 36 166 64 160 108Z' },
      { id: 'spettinati', name: 'Spettinati', front: 'M34 126Q24 118 18 110Q26 106 28 100Q16 92 10 82Q22 80 28 76Q22 64 22 54Q32 58 40 56Q38 42 44 32Q54 40 62 40Q64 26 74 16Q80 28 88 30Q96 16 108 8Q108 22 114 28Q124 18 138 14Q134 28 138 40Q150 34 162 36Q156 48 160 58Q172 58 180 62Q174 72 174 80Q184 84 190 92Q180 98 174 102Q182 108 182 116Q174 120 166 126' + locks(S.spettinati) + 'Z', streak: streaks(S.spettinati) + 'M90 30Q100 20 110 30Q100 26 90 30Z', back: CAP },
      { id: 'lunghi_lui', name: 'Lunghi', front: front(crown(S.lunghi_lui[10], S.lunghi_lui[0], 18, 182, 24), S.lunghi_lui), streak: streaks(S.lunghi_lui, 0.3) + 'M26 124Q22 156 28 180Q24 154 26 124ZM174 124Q178 156 172 180Q176 154 174 124Z',
        back: 'M24 100C18 52 60 24 100 24C140 24 182 52 176 100L178 182Q150 192 100 190Q50 192 22 182Z' },
      { id: 'raccolti', name: 'Raccolti', top: ell(100, 26, 18, 16), topStreak: 'M88 20Q100 12 112 20Q100 17 88 20Z',
        front: 'M34 116C28 64 60 32 100 32C140 32 172 64 166 116Q160 96 148 88Q126 76 100 80Q74 76 52 88Q40 96 34 116Z' + strand(46, 92, 6, 40, -2) + strand(148, 92, 6, 40, 2),
        streak: 'M62 86Q74 58 100 44Q80 62 68 86ZM138 86Q126 58 100 44Q120 62 132 86Z', back: CAP, extra: (c) => `<rect x="88" y="38" width="24" height="8" rx="4" fill="${c}"/>` },
      { id: 'rasato', name: 'Quasi rasato', front: 'M36 114C30 68 62 40 100 40C138 40 170 68 164 114L158 104Q156 90 146 86Q124 82 108 86L100 92L92 86Q76 82 54 86Q44 90 42 104Z', streak: '', back: '', soft: true },
    ],
  });
  const TRACED = (typeof window !== 'undefined' && window.UsAvatarTraced) || (typeof require === 'function' ? require('./avatar-capelli.js') : {});

  // Patch 1.7.2 (tavola approvata il 18/12/2026): the haircuts with sharp locks get rounded tips,
  // with the same shape. The traced outline is walked in small steps; where it turns more than
  // SHARP degrees within `radius` on each side, at the point of a lock (not in the notch between
  // two), that short stretch is cut out and replaced by a curve that passes close to the corner. The
  // rest of the outline is the traced one. Nothing grows: the thin locks stay thin. Worked out
  // once per haircut.
  const ROUND_TIPS = Object.freeze({ corti: 6, corti_lui: 6, ciuffo: 6, spettinati: 6 });
  const SHARP = 80;
  const rounded = new Map();
  function roundTips(d, radius) {
    const num = (v) => +v.toFixed(2);
    const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const at = (g, t) => (g.q ? lerp(lerp(g.a, g.q, t), lerp(g.q, g.b, t), t) : lerp(g.a, g.b, t));
    // the piece of a segment between t0 and t1 (de Casteljau for a curve)
    const part = (g, t0, t1) => {
      if (!g.q) return { a: at(g, t0), b: at(g, t1) };
      const lq = lerp(g.a, g.q, t1), lb = at(g, t1), u = t1 ? t0 / t1 : 0;
      return { a: at(g, t0), q: lerp(lq, lb, u), b: lb };
    };
    const emit = (g) => (g.q ? `Q${num(g.q[0])} ${num(g.q[1])} ${num(g.b[0])} ${num(g.b[1])}` : `L${num(g.b[0])} ${num(g.b[1])}`);
    const subs = [];
    let cur = null, pen = null;
    const re = /([MLQZ])([^MLQZ]*)/g;
    let m;
    while ((m = re.exec(d))) {
      const n = m[2].trim() ? m[2].trim().split(/[\s,]+/).map(Number) : [];
      if (m[1] === 'M') { cur = { start: [n[0], n[1]], segs: [], closed: false }; subs.push(cur); pen = cur.start; }
      else if (m[1] === 'L') { cur.segs.push({ a: pen, b: [n[0], n[1]] }); pen = [n[0], n[1]]; }
      else if (m[1] === 'Q') { cur.segs.push({ a: pen, q: [n[0], n[1]], b: [n[2], n[3]] }); pen = [n[2], n[3]]; }
      else {
        if (Math.hypot(pen[0] - cur.start[0], pen[1] - cur.start[1]) > 0.01) cur.segs.push({ a: pen, b: cur.start });
        cur.closed = true; pen = cur.start;
      }
    }
    return subs.map((sp) => {
      const segs = sp.segs;
      if (!sp.closed || segs.length < 3) return `M${num(sp.start[0])} ${num(sp.start[1])}` + segs.map(emit).join('') + (sp.closed ? 'Z' : '');
      // walk the outline: points about every 0.4 units, each with its segment, t and distance
      const pts = [];
      let total = 0;
      segs.forEach((g, k) => {
        let prev = g.a, l = 0;
        for (let j = 1; j <= 8; j++) { const p = at(g, j / 8); l += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
        const steps = Math.max(1, Math.ceil(l / 0.4));
        for (let j = 0; j < steps; j++) pts.push({ k, t: j / steps, p: at(g, j / steps), s: total + l * j / steps });
        total += l;
      });
      const N = pts.length;
      // the point at distance s along the closed outline (between two walked points)
      const locate = (s) => {
        s = ((s % total) + total) % total;
        let lo = 0, hi = N - 1;
        while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (pts[mid].s <= s) lo = mid; else hi = mid - 1; }
        const a = pts[lo], b = pts[(lo + 1) % N];
        const span = ((b.s - a.s) + total) % total || total;
        const f = (s - a.s) / span;
        if (b.k === a.k) return { k: a.k, t: a.t + (b.t - a.t) * f };
        return { k: a.k, t: a.t + (1 - a.t) * f };
      };
      const pointAt = (s) => { const c = locate(s); return at(segs[c.k], c.t); };
      // which way the outline goes round (a point turns that way, a notch the other)
      let area = 0;
      pts.forEach((o, i) => { const q = pts[(i + 1) % N].p; area += o.p[0] * q[1] - q[0] * o.p[1]; });
      const turn = pts.map((o) => {
        const b = pointAt(o.s - radius), f = pointAt(o.s + radius);
        const v1 = [o.p[0] - b[0], o.p[1] - b[1]], v2 = [f[0] - o.p[0], f[1] - o.p[1]];
        const l1 = Math.hypot(...v1), l2 = Math.hypot(...v2);
        if (l1 < 1e-6 || l2 < 1e-6) return 0;
        if ((v1[0] * v2[1] - v1[1] * v2[0]) * area <= 0) return 0;
        return Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2)))) * 180 / Math.PI;
      });
      // the corners: the sharpest point of each run of sharp points, never two within 2 × radius
      const tips = [];
      pts.map((o, i) => i).filter((i) => turn[i] >= SHARP && turn[i] >= turn[(i + N - 1) % N] && turn[i] >= turn[(i + 1) % N])
        .sort((x, y) => turn[y] - turn[x])
        .forEach((i) => {
          const near = tips.some((j) => { const dd = Math.abs(pts[i].s - pts[j].s); return Math.min(dd, total - dd) < radius * 2.05; });
          if (!near) tips.push(i);
        });
      if (!tips.length) return `M${num(sp.start[0])} ${num(sp.start[1])}` + segs.map(emit).join('') + 'Z';
      tips.sort((x, y) => pts[x].s - pts[y].s);
      const cuts = tips.map((i) => ({ from: locate(pts[i].s - radius), to: locate(pts[i].s + radius), corner: pts[i].p }));
      // from the end of one rounded corner to the start of the next, the traced outline
      const stretch = (from, to) => {
        let out = '';
        let k = from.k, t0 = from.t;
        for (let guard = 0; guard <= segs.length + 1; guard++) {
          const last = k === to.k && (t0 <= to.t || guard > 0);
          const t1 = last ? to.t : 1;
          if (t1 > t0 + 1e-6) out += emit(part(segs[k], t0, t1));
          if (last) break;
          k = (k + 1) % segs.length; t0 = 0;
        }
        return out;
      };
      const start = at(segs[cuts[0].to.k], cuts[0].to.t);
      let path = `M${num(start[0])} ${num(start[1])}`;
      cuts.forEach((c, i) => {
        const next = cuts[(i + 1) % cuts.length];
        path += stretch(c.to, next.from);
        const end = at(segs[next.to.k], next.to.t);
        path += `Q${num(next.corner[0])} ${num(next.corner[1])} ${num(end[0])} ${num(end[1])}`;
      });
      return path + 'Z';
    }).join('');
  }
  // the front and the darker layer behind it (same points, a little larger) are rounded alike
  const softOf = (id, layer, d) => {
    if (!ROUND_TIPS[id] || !d) return d;
    const key = `${id}:${layer}`;
    if (!rounded.has(key)) rounded.set(key, roundTips(d, ROUND_TIPS[id]));
    return rounded.get(key);
  };

  const hairById = (id) => {
    const h = [...HAIRS.lei, ...HAIRS.lui].find((x) => x.id === id) || HAIRS.lei[0];
    const t = TRACED[h.id];
    return t ? { id: h.id, name: h.name, hideEars: h.hideEars, front: softOf(h.id, 'front', t.front), gaps: t.gaps, streak: t.streak, shine: t.shine, back: softOf(h.id, 'back', t.back), anchor: t.anchor, traced: true } : h;
  };

  // ---- wardrobe: flat too, shading by a darker shape --------------------------
  const dk = (c, t = 0.25) => mix(c, '#1a1020', t);
  const lt = (c, t = 0.4) => mix(c, '#ffffff', t);
  // ---- wardrobe: drawn on a reference dome (top 22, half-width 70 at y 80), then fitted to each hairstyle.
  // Light from the upper left: a lighter crescent there, a cel shadow on the right, bands that curve round the head.
  const HL = (c, t = 0.42) => lt(c, t);
  const SH = (c, t = 0.16) => dk(c, t);
  const LIGHT_AT = {"cappello":[66,34,150],"fiocco":[128,30,46],"cuffie":[60,30,170],"corona":[80,18,90],"coroncina":[80,40,120],"festa":[88,14,70],"cento":[70,76,140],"natale":[70,36,200],"capodanno":[80,24,100],"occhiali":[66,112,110],"sole":[66,112,110],"sciarpina":[70,180,110],"gala":[92,186,40],"macchinetta":[88,206,44],"sciarpa_natale":[70,180,110]};
  const TI = (typeof window !== 'undefined' && window.UsAvatarItems) || (typeof require === 'function' ? require('./avatar-oggetti.js') : {});
  const HEAD_ITEMS0 = ({
    cappello: { name: 'Cappello', covers: true, svg: (c) => `<path d="M30 86C28 42 60 14 100 14C140 14 172 42 170 86Z" fill="${c}"/>`
      + `<path d="M126 18C154 28 172 52 170 86H150C152 58 144 34 126 18Z" fill="${SH(c)}"/>`
      + `<path d="M50 46C58 30 72 22 86 18C72 28 62 40 57 56Z" fill="${HL(c)}" opacity=".8"/>`
      + `<g fill="none" stroke="${SH(c, 0.22)}" stroke-width="2.6" stroke-linecap="round" opacity=".55"><path d="M66 24Q54 52 56 84"/><path d="M83 17Q76 50 78 86"/><path d="M100 14V87"/><path d="M117 17Q124 50 122 86"/><path d="M134 24Q146 52 144 84"/></g>`
      + `<path d="M24 78Q100 92 176 78L177 96Q100 112 23 96Z" fill="${lt(c, 0.3)}"/>`
      + `<path d="M23 91Q100 107 177 91L177 96Q100 112 23 96Z" fill="${SH(lt(c, 0.3), 0.14)}"/>`
      + `<g stroke="${SH(lt(c, 0.3), 0.12)}" stroke-width="2" stroke-linecap="round">${[36, 52, 68, 84, 100, 116, 132, 148, 164].map((x) => { const y = 80 + 14 * (1 - ((x - 100) / 76) ** 2); return `<path d="M${x} ${y.toFixed(1)}v${12}"/>`; }).join('')}</g>`
      + `<circle cx="100" cy="11" r="12" fill="${lt(c, 0.55)}"/><path d="M108 3A12 12 0 0 1 104 22A10 10 0 0 0 108 3Z" fill="${SH(lt(c, 0.55), 0.1)}"/><circle cx="95.5" cy="6.5" r="3.6" fill="#fff" opacity=".6"/>` },
    fiocco: { name: 'Fiocco', svg: (c) => `<g transform="translate(140 44) rotate(16)">`
      + `<path d="M0 0C-8 -19 -32 -22 -32 -3C-32 14 -10 15 0 0Z" fill="${c}"/><path d="M0 0C8 -19 32 -22 32 -3C32 14 10 15 0 0Z" fill="${c}"/>`
      + `<path d="M0 0C-9 -6 -22 -6 -30 2C-27 11 -9 11 0 0ZM0 0C9 -6 22 -6 30 2C27 11 9 11 0 0Z" fill="${SH(c)}"/>`
      + `<path d="M-24 -13C-20 -16 -14 -15 -10 -11C-15 -12 -20 -12 -24 -9Z" fill="${HL(c)}"/>`
      + `<path d="M-4 4L-12 24L-6 23L0 6ZM4 4L12 24L6 23L0 6Z" fill="${SH(c, 0.08)}"/>`
      + `<ellipse rx="7.5" ry="8.5" fill="${SH(c, 0.1)}"/><ellipse cx="-2" cy="-2.5" rx="3" ry="3.4" fill="${HL(c, 0.3)}"/></g>` },
    cuffie: { name: 'Cuffie', svg: (c) => `<path d="M26 112C22 52 58 14 100 14C142 14 178 52 174 112" fill="none" stroke="${SH(c, 0.34)}" stroke-width="10" stroke-linecap="round"/><path d="M36 76C44 42 70 22 100 20" fill="none" stroke="${lt(SH(c, 0.34), 0.35)}" stroke-width="3" stroke-linecap="round"/>`,
      cup: (c, x, d) => [[x, d]].map(([x, d]) => `<rect x="${x - 13}" y="${EAR_Y - 21}" width="26" height="40" rx="12" fill="${c}"/><rect x="${x - 13 + (d > 0 ? 14 : 0)}" y="${EAR_Y - 21}" width="12" height="40" rx="6" fill="${SH(c)}"/><rect x="${x - 9}" y="${EAR_Y - 15}" width="7" height="14" rx="3.5" fill="${HL(c)}" opacity=".8"/><rect x="${x - (d < 0 ? -9 : 13)}" y="${EAR_Y - 17}" width="4" height="32" rx="2" fill="${SH(c, 0.4)}"/>`).join('') },
    corona: { name: 'Corona', covers: false, svg: () => `<path d="M60 52L63 14L82 34L100 4L118 34L137 14L140 52Q100 60 60 52Z" fill="#F4C452"/>`
      + `<path d="M100 4L118 34L137 14L140 52Q120 57 100 57Z" fill="#DDA63A"/>`
      + `<path d="M66 22L68 44L76 36Z" fill="#FFE59A"/>`
      + `<path d="M58 48Q100 58 142 48L142 58Q100 68 58 58Z" fill="#E8B444"/><path d="M58 55Q100 65 142 55L142 58Q100 68 58 58Z" fill="#C98F2C"/>`
      + `<ellipse cx="100" cy="44" rx="5.4" ry="6" fill="#E9506F"/><ellipse cx="98.4" cy="42" rx="1.6" ry="2" fill="#fff" opacity=".8"/><circle cx="79" cy="46" r="3.8" fill="#7FB6F0"/><circle cx="121" cy="46" r="3.8" fill="#7FB6F0"/>`
      + `<circle cx="63" cy="13" r="3.2" fill="#FFE59A"/><circle cx="100" cy="3" r="3.6" fill="#FFE59A"/><circle cx="137" cy="13" r="3.2" fill="#DDA63A"/>` },
    coroncina: { name: 'Coroncina', svg: () => {
      const pts = [[44, 72, 0.78], [58, 56, 0.88], [76, 44, 0.96], [100, 39, 1.04], [124, 44, 0.96], [142, 56, 0.88], [156, 72, 0.78]];
      const leaves = pts.slice(0, -1).map(([x, y], i) => { const [x2, y2] = pts[i + 1]; const mx = (x + x2) / 2, my = (y + y2) / 2 - 2; return `<ellipse cx="${mx}" cy="${my}" rx="6" ry="2.8" fill="#8CC48A" transform="rotate(${(Math.atan2(y2 - y, x2 - x) * 180 / Math.PI).toFixed(1)} ${mx} ${my})"/>`; }).join('');
      const fl = pts.map(([x, y, s], i) => { const k = ['#F6A9C2', '#FFFFFF', '#F4C452', '#C9B6FF'][i % 4]; return `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-6" rx="4.8" ry="6.2" fill="${k}" transform="rotate(${a})"/>`).join('')}<path d="M0 -12A6 6 0 0 1 5.5 -3" fill="none" stroke="${dk(k, 0.12)}" stroke-width="1.4" opacity=".5"/><circle r="3.6" fill="#E8B444"/><circle cx="-1" cy="-1" r="1.2" fill="#fff" opacity=".7"/></g>`; }).join('');
      return leaves + fl; } },
    // festa and cento keep their ids (what people own stays theirs) but are new things since
    // 12/12/2026: the drawings are in avatar-oggetti.js (scripts/build-avatar-oggetti-mano.mjs)
    festa: { name: 'Antenne a cuore', svg: (c) => `<path d="M34 84Q100 -14 166 84" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round"/><circle cx="66" cy="2" r="11" fill="${c}"/><circle cx="134" cy="2" r="11" fill="${c}"/>` },
    cento: { name: 'Corona d’alloro', svg: () => `<path d="M34 84Q100 -14 166 84" fill="none" stroke="#EFBC48" stroke-width="9" stroke-linecap="round" stroke-dasharray="14 5"/>` },
    natale: { name: 'Cappello di Natale', covers: true, press: '<path d="M-30 116L22 80Q100 92 178 80L230 116V-80H-30Z"/>', svg: () => {
      // fluffy brim with quadratic bumps (arcs do not survive the head turn)
      const yT = (x) => 66 + 12 * (1 - ((x - 100) / 78) ** 2), xs = [], HB = 19;
      for (let x = 22; x <= 178.1; x += 19.5) xs.push(x);
      const L = xs[0], R = xs[xs.length - 1], f = (v) => v.toFixed(1);
      const bumps = (pts, off, amp) => pts.slice(1).map((x, n) => { const x0 = pts[n], mx = (x0 + x) / 2; return 'Q' + f(mx) + ' ' + f(yT(mx) + off + amp) + ' ' + f(x) + ' ' + f(yT(x) + off); }).join('');
      const rev = xs.slice().reverse();
      const d = 'M' + L + ' ' + f(yT(L) + 3) + bumps(xs, 1, -11) + 'Q' + f(R + 12) + ' ' + f(yT(R) + HB / 2) + ' ' + f(R) + ' ' + f(yT(R) + HB) + bumps(rev, HB, 7) + 'Q' + f(L - 12) + ' ' + f(yT(L) + HB / 2) + ' ' + L + ' ' + f(yT(L) + 3) + 'Z';
      const under = 'M' + L + ' ' + f(yT(L) + 12) + 'Q100 ' + f(yT(100) + 16) + ' ' + f(R) + ' ' + f(yT(R) + 12) + 'L' + f(R) + ' ' + f(yT(R) + HB) + bumps(rev, HB, 7) + 'Z';
      const fur = '';
      const pom = (cx, cy) => [[0, -8], [7.5, -4], [8, 4.5], [2, 9.5], [-6.5, 7], [-9, -1], [-5, -7.5]].map(([x, y]) => '<circle cx="' + (cx + x) + '" cy="' + (cy + y) + '" r="7.4"/>').join('');
      return '<path d="M30 80C28 40 60 12 104 8C138 5 162 16 172 38C175 52 174 66 173 80Z" fill="#D94545"/>'
        + '<path d="M128 13C152 20 168 32 172 40C175 52 174 66 173 80H154C154 54 146 30 128 13Z" fill="#BE3B3B"/>'
        + '<path d="M48 58C56 38 72 26 92 20C76 32 65 44 58 64Z" fill="#E86660" opacity=".5"/>'
        + '<path d="M108 10C148 -6 190 6 199 52C203 74 199 98 192 118L179 115C185 96 186 78 183 62C178 44 166 32 150 29C136 27 124 28 114 29Z" fill="#D24242"/>'
        + '<path d="M192 118L179 115C185 96 186 78 183 62C178 44 166 32 150 29C172 32 188 50 192 74C195 90 194 106 192 118Z" fill="#A53131"/>'
        + '<path d="M116 31C130 26 146 26 160 32" fill="none" stroke="#A53131" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>'
        + '<path d="M140 4Q176 8 190 42" fill="none" stroke="#E86660" stroke-width="3" stroke-linecap="round" opacity=".55"/>'
        + '<path d="' + d + '" fill="#FFFFFF"/><path d="' + under + '" fill="#EFE8EA"/>' + fur
        + '<g fill="#FFFFFF">' + pom(186, 124) + '</g><g fill="#F1EBEC"><circle cx="191" cy="130" r="6"/><circle cx="186" cy="133.5" r="5"/></g><circle cx="181.5" cy="118" r="3.2" fill="#fff"/>';
    } },
    capodanno: { name: 'Cappello di Capodanno', covers: true, press: '<g transform="translate(0 3) rotate(-9 100 60) translate(100 60) scale(1.08) translate(-100 -60)"><path d="M38 58A62 15 0 0 0 162 58V-90H38Z"/></g>', svg: () => '<g transform="translate(0 3) rotate(-9 100 60) translate(100 60) scale(1.08) translate(-100 -60)">'
      + '<ellipse cx="100" cy="61" rx="62" ry="15" fill="#1E1824"/>'
      + '<ellipse cx="100" cy="58" rx="62" ry="15" fill="#4A4052"/><ellipse cx="100" cy="57" rx="50" ry="10" fill="#3A3142"/>'
      + '<path d="M62 58C64 40 62 22 60 4H140C138 22 136 40 138 58Q100 67 62 58Z" fill="#3A3040"/>'
      + '<path d="M118 4H140C138 22 136 40 138 58Q128 61 118 62C120 42 120 22 118 4Z" fill="#2A2230"/>'
      + '<path d="M71 12C72 26 72 40 71 54" fill="none" stroke="#6A5E74" stroke-width="5" stroke-linecap="round" opacity=".75"/>'
      + '<path d="M62 42Q100 51 138 42L138 55Q100 64 62 55Z" fill="#F4C452"/><path d="M62 51Q100 60 138 51L138 55Q100 64 62 55Z" fill="#C99A35"/><path d="M68 46Q80 49 92 50" fill="none" stroke="#FFE59A" stroke-width="1.8" stroke-linecap="round"/>'
      + '<ellipse cx="100" cy="4" rx="40" ry="8.5" fill="#4F4558"/><ellipse cx="96" cy="3" rx="26" ry="4.4" fill="#5E5468"/>'
      + '<path d="M40 62Q100 82 160 62" fill="none" stroke="#6A5E74" stroke-width="2" stroke-linecap="round" opacity=".8"/></g>'
      + '<path d="M156 -2l1.8 4.4 4.4 1.8-4.4 1.8-1.8 4.4-1.8-4.4-4.4-1.8 4.4-1.8z" fill="#F4C452"/><circle cx="46" cy="12" r="2" fill="#fff"/><circle cx="166" cy="20" r="1.6" fill="#F4C452"/>' },
  });
  const FACE_ITEMS0 = ({
    occhiali: { name: 'Occhiali', svg: (c) => { const f = SH(c, 0.3); return `<g fill="${lt(c, 0.85)}" fill-opacity=".35" stroke="${f}" stroke-width="3.4"><rect x="51" y="113" width="38" height="34" rx="15"/><rect x="111" y="113" width="38" height="34" rx="15"/></g>`
      + `<path d="M89 126Q100 118 111 126" fill="none" stroke="${f}" stroke-width="3.4" stroke-linecap="round"/><path d="M51 124Q46 124 42 128M149 124Q154 124 158 128" fill="none" stroke="${f}" stroke-width="3.2" stroke-linecap="round"/>`
      + `<path d="M58 121L66 116M118 121L126 116M60 128L72 119M120 128L132 119" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".75"/>`; } },
    sole: { name: 'Occhiali da sole', svg: () => `<path d="M48 116H92Q94 146 71 149Q50 146 48 116ZM108 116H152Q150 146 129 149Q106 146 108 116Z" fill="#3A3040"/>`
      + `<path d="M50 134Q70 140 91 132Q88 147 71 149Q53 147 50 134ZM110 134Q130 140 151 132Q148 147 129 149Q111 147 110 134Z" fill="#55485F"/>`
      + `<path d="M92 120Q100 113 108 120M48 118Q44 119 41 124M152 118Q156 119 159 124" stroke="#3A3040" stroke-width="3.6" fill="none" stroke-linecap="round"/>`
      + `<path d="M56 123L68 120M60 129L80 123M116 123L128 120M120 129L140 123" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".5"/>` },
    sciarpina: { name: 'Sciarpina', neck: true, band: (c) => `<path d="M46 146Q50 168 60 176Q100 192 140 176Q150 168 154 146L170 166Q168 194 152 206Q100 236 48 206Q32 194 30 166Z" fill="${c}"/><path d="M30 166Q32 194 48 206Q100 236 152 206Q168 194 170 166L168 158Q166 186 150 198Q100 226 50 198Q34 186 32 158Z" fill="${SH(c)}"/><path d="M34 164Q38 186 52 196" fill="none" stroke="${HL(c)}" stroke-width="2.6" stroke-linecap="round"/>`
      + `<g stroke="${SH(c, 0.12)}" stroke-width="1.8" stroke-linecap="round" opacity=".55">${[44, 58, 72, 86, 100, 114, 128, 142, 156].map((x) => { const y = 196 + 14 * (1 - ((x - 100) / 64) ** 2); return `<path d="M${x} ${(y - 2).toFixed(1)}v12"/>`; }).join('')}</g>`,
      tail: (c) => `<path d="M122 206L126 236L146 232L140 202Z" fill="${SH(c, 0.04)}"/><path d="M134 204L140 233L146 232L140 202Z" fill="${SH(c, 0.14)}"/><path d="M126 232L146 228L146 232L126 236Z" fill="${SH(c, 0.22)}"/><path d="M128 236l2 6M134 235l2 6M140 234l2 6" stroke="${SH(c, 0.06)}" stroke-width="2.4" stroke-linecap="round"/><path d="M118 200Q132 196 142 202L140 210Q130 206 120 208Z" fill="${c}"/>` },
    gala: { name: 'Gala', neck: true, band: () => `<path d="M52 176Q100 186 148 176L150 184Q100 212 50 184Z" fill="#2E2636"/>`,
      tail: () => `<g transform="translate(0 -4)"><path d="M100 200L76 187Q70 200 76 213ZM100 200L124 187Q130 200 124 213Z" fill="#3A3040"/><path d="M100 200L76 187Q74 192 75 196ZM100 200L124 187Q126 192 125 196Z" fill="#55465C"/><path d="M80 192Q78 200 80 208" fill="none" stroke="#6A5C72" stroke-width="2" stroke-linecap="round"/><rect x="94" y="193.5" width="12" height="13" rx="4" fill="#4A3E52"/><rect x="96" y="195" width="4" height="5" rx="2" fill="#6A5C72"/></g>` },
    macchinetta: { name: 'Macchinetta', neck: true, band: () => '<path d="M56 160Q62 188 79 205" fill="none" stroke="#6E4430" stroke-width="4.4" stroke-linecap="round"/><path d="M144 160Q138 188 121 205" fill="none" stroke="#6E4430" stroke-width="4.4" stroke-linecap="round"/><path d="M57.5 166Q63 186 76 200" fill="none" stroke="#9A6648" stroke-width="1.4" stroke-linecap="round"/>',
      tail: () => '', front: () => '<path d="M71 183Q75 195 79 205" fill="none" stroke="#6E4430" stroke-width="4.4" stroke-linecap="round"/><path d="M129 183Q125 195 121 205" fill="none" stroke="#6E4430" stroke-width="4.4" stroke-linecap="round"/>'
      + '<g transform="rotate(-6 100 214)"><rect x="72" y="200" width="56" height="32" rx="8" fill="#4A4258"/><rect x="72" y="200" width="56" height="9" rx="4.5" fill="#5E5570"/><rect x="72" y="224" width="56" height="8" rx="4" fill="#3A3346"/>'
      + '<rect x="80" y="194" width="14" height="8" rx="2.6" fill="#4A4258"/><rect x="82" y="195" width="6" height="2.6" rx="1.3" fill="#6E6684"/><rect x="113" y="196" width="9" height="5" rx="2" fill="#E9506F"/>'
      + '<rect x="69" y="203" width="6" height="7" rx="2" fill="#2E2838"/><rect x="125" y="203" width="6" height="7" rx="2" fill="#2E2838"/>'
      + '<circle cx="101" cy="216" r="12.5" fill="#2A2434"/><circle cx="101" cy="216" r="9.6" fill="#3A3346"/><circle cx="101" cy="216" r="7.4" fill="#8FB4E2"/><circle cx="101" cy="216" r="3.8" fill="#2E2838"/><circle cx="97.6" cy="212.6" r="2.2" fill="#fff" opacity=".9"/><circle cx="104" cy="219" r="1" fill="#fff" opacity=".6"/>'
      + '<circle cx="121" cy="212" r="2.4" fill="#F4C452"/><path d="M76 205H90" stroke="#7A7090" stroke-width="1.6" stroke-linecap="round"/></g>' },
    sciarpa_natale: { name: 'Sciarpa di Natale', neck: true, band: () => `<path d="M46 146Q50 168 60 176Q100 192 140 176Q150 168 154 146L170 166Q168 194 152 206Q100 236 48 206Q32 194 30 166Z" fill="#DE4A4A"/><path d="M30 166Q32 194 48 206Q100 236 152 206Q168 194 170 166L168 158Q166 186 150 198Q100 226 50 198Q34 186 32 158Z" fill="#B53535"/><path d="M34 164Q38 186 52 196" fill="none" stroke="#F07A72" stroke-width="2.6" stroke-linecap="round"/>`
      + `<g stroke="#fff" stroke-width="3" stroke-linecap="round">${[46, 66, 86, 106, 126, 146].map((x) => { const y = 196 + 14 * (1 - ((x - 100) / 64) ** 2); return `<path d="M${x - 4} ${(y + 4).toFixed(1)}l8 -4"/>`; }).join('')}</g>`,
      tail: () => `<path d="M122 206L126 236L146 232L140 202Z" fill="#2E8B57"/><path d="M134 204L140 233L146 232L140 202Z" fill="#23704A"/><path d="M125 220L144 216" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M126 232L146 228L146 232L126 236Z" fill="#1C5C3C"/><path d="M118 200Q132 196 142 202L140 210Q130 206 120 208Z" fill="#DE4A4A"/>` },
  });
  const EARRINGS0 = ({
    perla: { name: 'Perla', svg: (x) => `<circle cx="${x}" cy="${EAR_Y + 14}" r="4.6" fill="#FFF8EE"/><path d="M${x + 4.6} ${EAR_Y + 14}A4.6 4.6 0 0 1 ${x - 2} ${EAR_Y + 18.2}A4 4 0 0 0 ${x + 4.6} ${EAR_Y + 14}Z" fill="#E6D8C6"/><circle cx="${x - 1.6}" cy="${EAR_Y + 12.4}" r="1.4" fill="#fff"/>` },
    cerchio: { name: 'Cerchio', svg: (x) => `<circle cx="${x}" cy="${EAR_Y + 17}" r="6.6" fill="none" stroke="#E2B04A" stroke-width="2.8"/><path d="M${x - 5.4} ${EAR_Y + 13}A6.6 6.6 0 0 1 ${x} ${EAR_Y + 10.4}" fill="none" stroke="#FFE59A" stroke-width="1.4" stroke-linecap="round"/>` },
    cuore: { name: 'Cuoricino', svg: (x) => `<path d="M${x} ${EAR_Y + 25}C${x - 9} ${EAR_Y + 18} ${x - 7} ${EAR_Y + 9} ${x} ${EAR_Y + 14}C${x + 7} ${EAR_Y + 9} ${x + 9} ${EAR_Y + 18} ${x} ${EAR_Y + 25}Z" fill="${RED}"/><ellipse cx="${x - 3}" cy="${EAR_Y + 15}" rx="1.6" ry="1.1" fill="#fff" opacity=".8"/><path d="M${x} ${EAR_Y + 7}V${EAR_Y + 12}" stroke="#E2B04A" stroke-width="1.6" stroke-linecap="round"/>` },
  });

  // traced wardrobe: flat layers; accent layers keep their tone (darker/lighter than the base) on the person's colour
  const tone = (c, t) => (t < 0 ? mix(c, '#1a1020', Math.min(0.6, -t * 0.013)) : mix(c, '#ffffff', Math.min(0.75, t * 0.032)));
  const tiSvg = (id, c) => (TI[id] ? TI[id].layers.map((l) => `<path d="${l.d}" fill="${l.tone != null && c ? tone(c, l.tone) : l.fill}"${l.op ? ` fill-opacity="${l.op}"` : ''}${l.rule ? ` fill-rule="${l.rule}"` : ''}/>`).join('') : '');
  // small placement fixes on the reference dome: the top hat sits down on the hair, the flower crown hugs it
  // things that do not bend with the head when it turns: they move and lean as one piece
  const RIGID = ['capodanno', 'corona', 'fiocco'];
  const TI_FIX = { capodanno: 'translate(11 19)', coroncina: 'translate(100 0) scale(0.92 1) translate(-100 0)' };
  const fixT = (k, str) => (TI_FIX[k] ? `<g transform="${TI_FIX[k]}">${str}</g>` : str);
  const withTI = (src) => Object.freeze(Object.fromEntries(Object.entries(src).map(([k, v]) => {
    const t = TI[k];
    if (!t) return [k, v];
    if (t.kind === 'head') return [k, { name: v.name, covers: !!t.press && !RIGID.includes(k), press: t.press && !RIGID.includes(k) ? fixT(k, `<path d="${t.press}"/>`) : undefined, top: t.top, box: t.box, base: RIGID.includes(k) ? [t.base[0] + (k === 'capodanno' ? 11 : 0), t.base[1] + (k === 'capodanno' ? 19 : 0)] : undefined, svg: (c) => fixT(k, tiSvg(k, c)), nofit: k === 'cuffie' }];
    if (t.kind === 'neck') return [k, k === 'macchinetta' ? { name: v.name, neck: true, band: (c) => tiSvg(k, c), tail: () => '' } : { name: v.name, neck: true, band: () => '', tail: () => '', front: (c) => tiSvg(k, c) }];
    if (t.kind === 'ear') return [k, { name: v.name, svg: (x) => { const [ax, ay] = t.at; const tx = x - ax, ty = EAR_Y + 10 - ay, es = 2.3; const m = (x > 100 ? `translate(${(2 * x - tx).toFixed(1)} ${ty.toFixed(1)}) scale(-1 1)` : `translate(${tx.toFixed(1)} ${ty.toFixed(1)})`) + ` translate(${ax} ${ay}) scale(${es}) translate(${-ax} ${-ay})`; return `<g transform="${m}">${tiSvg(k)}</g>`; } }];
    return [k, { name: v.name, svg: (c) => tiSvg(k, c) }];
  })));
  const HEAD_ITEMS = withTI(HEAD_ITEMS0), FACE_ITEMS = withTI(FACE_ITEMS0), EARRINGS = withTI(EARRINGS0);
  for (const k of Object.keys(TI)) delete LIGHT_AT[k];

  // ---- the outline of a hairdo: for each row its left/right edge, for each column its top ----
  const PROF = {};
  function flatten(d, cb) {
    const tk = d.match(/[MLHVCQZmlhvcqz]|-?\d*\.?\d+(?:e-?\d+)?/g) || []; let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0;
    const num = () => +tk[i++];
    const seg = (pts) => { const n = 8; for (let s = 1; s <= n; s++) { const t = s / n; let px, py;
      if (pts.length === 2) { px = x + (pts[1][0] - x) * t; py = y + (pts[1][1] - y) * t; }
      else if (pts.length === 3) { const u = 1 - t; px = u * u * x + 2 * u * t * pts[1][0] + t * t * pts[2][0]; py = u * u * y + 2 * u * t * pts[1][1] + t * t * pts[2][1]; }
      else { const u = 1 - t; px = u * u * u * x + 3 * u * u * t * pts[1][0] + 3 * u * t * t * pts[2][0] + t * t * t * pts[3][0]; py = u * u * u * y + 3 * u * u * t * pts[1][1] + 3 * u * t * t * pts[2][1] + t * t * t * pts[3][1]; }
      cb(px, py); } };
    while (i < tk.length) { if (/[a-zA-Z]/.test(tk[i])) cmd = tk[i++]; const C = cmd.toUpperCase(), rel = cmd !== C;
      const ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === 'M') { x = ox + num(); y = oy + num(); sx = x; sy = y; cmd = rel ? 'l' : 'L'; cb(x, y, true); }
      else if (C === 'L') { const p = [ox + num(), oy + num()]; seg([0, p]); [x, y] = p; }
      else if (C === 'H') { const p = [(rel ? x : 0) + num(), y]; seg([0, p]); [x, y] = p; }
      else if (C === 'V') { const p = [x, (rel ? y : 0) + num()]; seg([0, p]); [x, y] = p; }
      else if (C === 'Q') { const a1 = [ox + num(), oy + num()], p = [ox + num(), oy + num()]; seg([0, a1, p]); [x, y] = p; }
      else if (C === 'C') { const a1 = [ox + num(), oy + num()], a2 = [ox + num(), oy + num()], p = [ox + num(), oy + num()]; seg([0, a1, a2, p]); [x, y] = p; }
      else if (C === 'Z') { seg([0, [sx, sy]]); x = sx; y = sy; }
      else i++; }
  }
  function hairProfile(hair, shape) {
    const key = hair.id + '|' + shape; if (PROF[key]) return PROF[key];
    const rows = {}, top = {};
    const put1 = (px, py) => { const ry = Math.round(py), rx = Math.round(px);
      if (!rows[ry]) rows[ry] = [px, px]; else { rows[ry][0] = Math.min(rows[ry][0], px); rows[ry][1] = Math.max(rows[ry][1], px); }
      if (top[rx] == null || py < top[rx]) top[rx] = py; };
    let prev = null;
    const put = (px, py) => { if (prev) { const n = Math.ceil(Math.max(Math.abs(px - prev[0]), Math.abs(py - prev[1]))); for (let q = 1; q <= n; q++) put1(prev[0] + (px - prev[0]) * q / n, prev[1] + (py - prev[1]) * q / n); } else put1(px, py); prev = [px, py]; };
    for (const d of [hair.back, hair.front, SHAPES[shape]]) if (d) { prev = null; flatten(d, (x, y, mv) => { if (mv) prev = null; put(x, y); }); }
    const row = (y) => { for (let k = 0; k < 6; k++) { const r = rows[Math.round(y) + k] || rows[Math.round(y) - k]; if (r) return r; } return null; };
    // the volume of the hair, without thin spikes and strands: an opening of the top line over 16 columns
    const xs = Object.keys(top).map(Number), x0 = Math.min(...xs), x1 = Math.max(...xs), R = 8, er = {}, op = {};
    for (let x = x0; x <= x1; x++) { let m = -1e9; for (let q = x - R; q <= x + R; q++) m = Math.max(m, top[q] == null ? 1e9 : top[q]); er[x] = m; }
    for (let x = x0; x <= x1; x++) { let m = 1e9; for (let q = x - R; q <= x + R; q++) if (er[q] != null) m = Math.min(m, er[q]); op[x] = m > 1e8 ? null : m; }
    for (const q of Object.keys(op)) top[q] = op[q] == null ? top[q] : Math.max(top[q], op[q]);
    const topAt = (x, w = 5) => { let m = 1e9; for (let q = Math.round(x - w); q <= Math.round(x + w); q++) if (top[q] != null) m = Math.min(m, top[q]); return m; };
    return (PROF[key] = { row, topAt });
  }
  // items that sit on the hair (where their base touches it) and bands that wrap it (as wide as the hair there)
  // the lowest point of an item, column by column (on the reference dome)
  const BOTTOM = {};
  const bottomOf = (k) => { if (BOTTOM[k]) return BOTTOM[k]; const b = {}; flatten(TI[k].layers[0].d, (x, y) => { const q = Math.round(x); if (b[q] == null || y > b[q]) b[q] = y; }); return (BOTTOM[k] = b); };
  const SIT = { capodanno: ['base', 10], corona: ['base', 9], fiocco: ['mid', 4] };
  // hats worn to one side, at a jaunty angle: where across the head (-1 left edge .. 1 right edge) and how much they lean
  const SIDE = { capodanno: [-0.42, -13], corona: [-0.4, -12] };
  const GROW = { corona: 1.22 };
  const WRAP = { cento: 0.5, coroncina: 0.45, festa: 0.78 };

  // ---- expressions -------------------------------------------------------------
  const EXPRESSIONS = Object.freeze({
    normale: { name: 'Normale', use: 'sempre' },
    chiusi: { name: 'Sbatte gli occhi', eyes: 'chiusi', use: 'da solo, ogni tanto' },
    felice: { name: 'Felice', eyes: 'felice', blush: 1.12, use: 'Come stai «Felice», lavoro, studio, palestra, viaggio, a tavola' },
    occhiolino: { name: 'Occhiolino', wink: true, mouth: 'gatto', blush: 1.08, use: 'Come stai «Occhiolino»' },
    festa: { name: 'Festa', eyes: 'stella', mouth: 'aperta', blush: 1.2, use: 'Come stai «Festa», reazione festa, traguardi' },
    ride: { name: 'Ride', eyes: 'chevron', mouth: 'risata', blush: 1.22, use: 'vittoria a Gioca, risposta giusta' },
    innamorato: { name: 'Innamorato', eyes: 'innamorato', mouth: 'gatto', blush: 1.3, use: 'Come stai «Innamorato», reazione cuore' },
    bacio: { name: 'Bacio', eyes: 'chiusi', mouth: 'bacio', blush: 1.3, heart: true, use: 'Ti penso, reazione coccola' },
    imbarazzato: { name: 'Imbarazzato', eyeShift: [-4, 3], mouth: 'onda', blush: 1.5, hatch: true, sweat: true, use: 'un complimento, il partner ha indovinato' },
    sorpreso: { name: 'Sorpreso', eyes: 'piccoli', mouth: 'o', use: 'una novità, il partner ha risposto' },
    curioso: { name: 'Curioso', eyeShift: [4, -4], mouth: 'lato', use: 'la domanda del giorno, in attesa' },
    concentrato: { name: 'Concentrato', eyes: 'concentrato', mouth: 'piatta', use: 'durante una partita' },
    commosso: { name: 'Commosso', eyes: 'felice', tear: true, mouth: 'onda', blush: 1.25, use: 'Ricordi, anniversari, Lasciato per te' },
    piange: { name: 'Piange', eyes: 'piange', mouth: 'piange', blush: 1.1, cry: 0, use: 'partita persa (per finta), mi manchi' },
    giu: { name: 'Giù', eyes: 'triste', mouth: 'giu', use: 'Come stai «Giù»' },
    broncio: { name: 'Broncio', mouth: 'broncio', blush: 1.45, puff: true, use: 'il partner non ha ancora risposto' },
    stanco: { name: 'Stanco', eyes: 'stanco', mouth: 'piatta', bags: true, use: 'Come stai «Stanco»' },
    sbadiglio: { name: 'Sbadiglio', eyes: 'strizzati', mouth: 'sbadiglio', tear: true, use: 'la sera, prima di dormire' },
    teso: { name: 'Teso', mouth: 'onda', sweat: true, use: 'Come stai «Nervoso»' },
    malato: { name: 'Malato', eyes: 'malato', mouth: 'onda', gloom: true, sweat: true, blush: 0.6, use: 'Come stai «Malato»' },
    arrabbiato: { name: 'Arrabbiato', eyes: 'arrabbiato', mouth: 'arrabbiato', blush: 1.35, vein: true, use: 'per gioco, una sfida persa' },
    dorme: { name: 'Dorme', eyes: 'chiusi', mouth: 'dorme', zz: true, use: 'reazione sera, di notte' },
  });
  // The face for an expression: features under the hair, brows and marks over it.
  function faceParts(ex, f, skin, uid) {
    const eo = { ...EYE_STYLES[f.eyes] };
    if (f.noFlick) eo.flick = false;
    const sh = ex.eyeShift || [0, 0];
    const eyeAt = (i) => [EX[i] + sh[0], EY + sh[1], i ? 1 : -1];
    const draw = (kind, i) => { const [x, y, s] = eyeAt(i); return kind ? EXPR_EYES[kind](x, y, s, eo, uid) : ex.lid || ex.cheek || ex.shine || ex.eyeSize ? restEye(x, y, s, eo, uid, ex) : eye(x, y, s, eo, skin, uid); };
    const eyes = ex.wink ? draw('', 0) + draw('felice', 1) : draw(ex.eyes, 0) + draw(ex.eyes, 1);
    const k = ex.blush || 1;
    const blush = [57, 143].map((x) => `<ellipse cx="${x}" cy="148" rx="${(9.5 * Math.sqrt(k)).toFixed(2)}" ry="${(4.5 * k).toFixed(2)}" fill="${BLUSH}"${k < 1 ? ` opacity="${k}"` : ''}/>`).join('');
    const hatch = ex.hatch ? [57, 143].map((x) => stroke(`M${x - 6} 151l2.6-5.6M${x - 1} 151l2.6-5.6M${x + 4} 151l2.6-5.6`, 1.5, '#E8798C')).join('') : '';
    const puff = ex.puff ? [57, 143].map((x) => `<ellipse cx="${x}" cy="149" rx="5" ry="2.4" fill="#fff" opacity=".35"/>`).join('') : '';
    const bags = ex.bags ? EX.map((x) => stroke(`M${x - 6} ${EY + 13}Q${x} ${EY + 16} ${x + 6} ${EY + 13}`, 1.4, mix(skin, '#8A5A8C', 0.35))).join('') : '';
    const tear = ex.tear ? drop(EX[1] + eo.rx + 5, EY + 6, 0.62) : '';
    const heart = ex.heart ? `<path d="${heartPath(116, MY - 2, 0.42)}" fill="${RED}"/>` : '';
    // drops running down the cheeks: two per side, half a loop apart; ex.cry 0–3 is the frame
    const cry = ex.cry == null ? '' : EX.map((x, i) => [0, 2].map((o) => {
      const p = (ex.cry + o) % 4;
      return drop(x + (i ? 8 : -8) + (i ? 1 : -1) * p * 0.8, EY + 18 + p * 8.5, 0.8 - p * 0.07);
    }).join('')).join('');
    const features = blush + puff + hatch + bags + eyes + tear + cry + heart + (ex.mouth ? MOUTHS[ex.mouth] : '');
    const h = mix(skin, '#ffffff', 0.15);
    const brows = (ex.brows ? EX.map((x, i) => EXPR_BROWS[ex.brows](x, i ? 1 : -1, h)).join('') : '')
      + (ex.sweat ? drop(152, 104, 0.85) : '')
      + (ex.gloom ? [86, 98, 110].map((x, i) => stroke(`M${x} ${92 + (i % 2) * 2}V${110 + (i % 2) * 2}`, 2.4, '#8FA8E8', ' opacity=".9"')).join('') : '')
      + (ex.vein ? `<g transform="translate(148 96) rotate(12)">${stroke('M-7 -2Q-2 -2 -2 -7M2 -7Q2 -2 7 -2M7 2Q2 2 2 7M-2 7Q-2 2 -7 2', 2.6, RED)}</g>` : '');
    return { features, brows };
  }

  // ---- head movements: pose(t) for t in 0..1 --------------------------------------
  // look: where the face points (-1..1); rot: degrees; tx, ty: px on a 200 box; sx, sy: scale.
  const ease = (t) => t * t * (3 - 2 * t);
  const ANIMS = Object.freeze({
    respira: { name: 'Respira', dur: 3200, use: 'fermo, sull\'isola e nei widget', f: (t) => ({ sy: 1 + 0.018 * Math.sin(t * 2 * Math.PI), ty: -1.5 * Math.sin(t * 2 * Math.PI), expr: t > 0.55 && t < 0.6 ? 'chiusi' : '' }) },
    annuisce: { name: 'Annuisce', dur: 1200, use: 'sì, d\'accordo, risposta giusta', f: (t) => ({ look: [0, 0.8 * Math.sin(t * Math.PI * 4) * (1 - t * 0.6)], expr: 'felice' }) },
    scuote: { name: 'Scuote', dur: 1200, use: 'no, risposta sbagliata', f: (t) => ({ look: [0.85 * Math.sin(t * Math.PI * 4) * (1 - t * 0.5), 0], expr: 'broncio' }) },
    saluta: { name: 'Saluta', dur: 1400, use: 'reazione saluta, quando entri', f: (t) => ({ rot: 12 * Math.sin(t * Math.PI * 4) * (1 - t * 0.5), look: [0.3 * Math.sin(t * Math.PI * 4), -0.2], expr: 'felice' }) },
    salta: { name: 'Salta', dur: 1100, use: 'reazione festa, traguardo', f: (t) => { const p = t < 0.75 ? t / 0.75 : 1; const h = Math.sin(p * Math.PI); const land = t > 0.75 ? Math.sin((t - 0.75) / 0.25 * Math.PI) : (p < 0.12 ? Math.sin(p / 0.12 * Math.PI) : 0); return { ty: -34 * h, sx: 1 + 0.12 * land - 0.05 * h, sy: 1 - 0.12 * land + 0.07 * h, look: [0, -0.4 * h], expr: 'festa' }; } },
    coccola: { name: 'Coccola', dur: 2000, use: 'reazione coccola e abbraccio', f: (t) => { const k = ease(Math.min(1, t * 3)) * (t > 0.8 ? 1 - ease((t - 0.8) / 0.2) : 1); return { rot: 16 * k, tx: 10 * k, look: [0.35 * k, 0.15 * k], expr: k > 0.4 ? 'felice' : '' }; } },
    bacio: { name: 'Bacio', dur: 1600, use: 'Ti penso', f: (t) => { const k = Math.sin(Math.min(1, t * 1.25) * Math.PI); return { sx: 1 + 0.14 * k, sy: 1 + 0.14 * k, ty: -4 * k, look: [0, -0.15 * k], expr: k > 0.3 ? 'bacio' : '' }; } },
    dorme: { name: 'Si addormenta', dur: 3600, use: 'reazione sera, di notte', f: (t) => { const k = ease(Math.min(1, t / 0.6)); return { look: [0.15 * k, 0.75 * k], rot: 9 * k, ty: 4 * k + (t > 0.6 ? 1.2 * Math.sin((t - 0.6) * 18) : 0), expr: t < 0.25 ? 'sbadiglio' : t < 0.6 ? 'stanco' : 'dorme' }; } },
    intorno: { name: 'Si guarda intorno', dur: 3000, use: 'aspetta il partner', f: (t) => ({ look: [t < 0.15 ? 0 : t < 0.45 ? -0.9 * ease(Math.min(1, (t - 0.15) / 0.12)) : t < 0.8 ? -0.9 + 1.8 * ease(Math.min(1, (t - 0.45) / 0.15)) : 0.9 * (1 - ease((t - 0.8) / 0.2)), -0.1], expr: 'curioso' }) },
    curioso: { name: 'Inclina la testa', dur: 1800, use: 'una domanda, «?»', f: (t) => { const k = Math.sin(Math.min(1, t * 1.1) * Math.PI); return { rot: -15 * k, look: [-0.3 * k, -0.45 * k], expr: k > 0.3 ? 'curioso' : '' }; } },
    trema: { name: 'Trema', dur: 1000, use: 'Come stai «Nervoso», il countdown', f: (t) => ({ tx: 2.4 * Math.sin(t * Math.PI * 22) * (t < 0.8 ? 1 : (1 - t) * 5), expr: 'teso' }) },
    ride: { name: 'Ride', dur: 1200, use: 'vittoria, una risposta buffa', f: (t) => ({ ty: -3 * Math.abs(Math.sin(t * Math.PI * 6)), rot: 3 * Math.sin(t * Math.PI * 3), look: [0, -0.2], expr: 'ride' }) },
    giravolta: { name: 'Giravolta', dur: 1400, use: 'una vittoria grande', f: (t) => { const a = ease(Math.min(1, t / 0.8)) * Math.PI * 2; return { sx: Math.cos(a) * 0.96 + (Math.cos(a) >= 0 ? 0.04 : -0.04), look: [Math.sin(a) > 0 ? 0.6 : -0.6, 0].map((v, i) => i ? v : v * Math.abs(Math.sin(a))), ty: -10 * Math.sin(Math.min(1, t / 0.8) * Math.PI), expr: 'festa' }; } },
    appare: { name: 'Appare', dur: 1300, use: 'primo avvio, avatar nuovo', f: (t) => { const p = Math.min(1, t / 0.5); const sc = p < 1 ? (1 - Math.pow(1 - p, 3)) * (1 + 0.25 * Math.sin(p * Math.PI)) : 1; return { sx: sc, sy: sc, expr: t > 0.5 ? 'felice' : '' }; } },
  });
  function pose(id, t) {
    const a = ANIMS[id];
    const p = Object.assign({ look: [0, 0], rot: 0, tx: 0, ty: 0, sx: 1, sy: 1, expr: '' }, a ? a.f(((t % 1) + 1) % 1) : {});
    return p;
  }

  // ---- the layers ----------------------------------------------------------------
  let seq = 0;
  function layers(a, exprId = 'normale', uid, look = [0, 0]) {
    const id = uid || 'a' + (++seq);
    const ids = { skin: id + 's', clip: id + 'c', mask: id + 'm' };
    const f = faceById(a.face);
    const hair = hairById(a.hair);
    const skin = SKINS[a.skin] || SKINS.latte;
    const hc = HAIR_COLORS[a.hairColor] || HAIR_COLORS.castano;
    const accent = a.color || '#FF7C96';
    // 'piange@2': an expression at one frame of its animation (the falling drops)
    const [eid, frame] = String(exprId).split('@');
    const ex0 = EXPRESSIONS[eid] || EXPRESSIONS.normale;
    const ex1 = frame != null && ex0.cry != null ? { ...ex0, cry: +frame % 4 } : ex0;
    // at rest, and while it blinks, the face wears its own look (FACES.rest)
    const ex = f.rest && (ex1 === EXPRESSIONS.normale || ex1 === EXPRESSIONS.chiusi) ? { ...f.rest, ...ex1 } : ex1;
    const shade = mix(skin, '#B9707A', 0.2);
    const hBack = mix(hc, '#1A1020', 0.24), hStreak = mix(hc, '#1A1020', 0.3);
    const lx = (0.42 + 0.14 * (look[0] || 0)).toFixed(3), ly = (0.34 + 0.1 * (look[1] || 0)).toFixed(3);
    const defs = `<defs><radialGradient id="${ids.skin}" cx="${lx}" cy="${ly}" r=".78"><stop offset="0" stop-color="${mix(skin, '#ffffff', 0.22)}"/><stop offset=".5" stop-color="${skin}"/><stop offset="1" stop-color="${mix(skin, '#C47F72', 0.24)}"/></radialGradient></defs>`;
    const halo = hair.traced && hair.front ? `<defs><clipPath id="${id}k"><path d="${SHAPES[f.shape]}" transform="translate(100 118) scale(1.12) translate(-100 -118)"/></clipPath></defs><g clip-path="url(#${id}k)"><path d="${hair.front}" fill="${hc}" stroke="${hc}" stroke-width="10" stroke-linejoin="round"/></g>` : '';
    const blur = `<defs><filter id="${id}sb" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="1.8"/></filter><filter id="${id}sc" x="-15%" y="-15%" width="130%" height="140%"><feGaussianBlur stdDeviation="4"/></filter><clipPath id="${id}hb">${hair.back ? `<path d="${hair.back}"/>` : ''}</clipPath></defs>`;
    const chinShadow = hair.back ? `<g clip-path="url(#${id}hb)"><path d="${SHAPES[f.shape]}" fill="#1A1020" opacity=".38" transform="translate(1 6)" filter="url(#${id}sc)"/></g>` : '';
    const back = defs + blur + (hair.back ? `<path d="${hair.back}" fill="${hBack}"/>` : '') + (hair.gaps ? `<defs><clipPath id="${id}gp"><path d="${SHAPES[f.shape]}" transform="translate(100 118) scale(1.14) translate(-100 -118)"/></clipPath></defs><path clip-path="url(#${id}gp)" d="${hair.gaps}" fill="${mix(skin, '#C47F72', 0.2)}"/>` : '') + chinShadow;
    const earSkin = mix(skin, '#C47F72', 0.12), earIn = mix(skin, '#C47F72', 0.34), earAO = mix(skin, '#8A4A5A', 0.45);
    const earT = `translate(${(5 * (look[0] || 0)).toFixed(2)} ${(2 * (look[1] || 0)).toFixed(2)})`;
    const ring = a.earrings && EARRINGS[a.earrings];
    const earOne = ([x, d, ex]) => {
      const k = d * (look[0] || 0), sx = k > 0 ? 1 - 0.42 * k : 1 - 0.28 * k, bx = x + 2 * d;
      const shape = `<path d="M${x + 2 * d} ${EAR_Y - 13}C${x + 18 * d} ${EAR_Y - 18} ${x + 21 * d} ${EAR_Y + 13} ${x + 2 * d} ${EAR_Y + 12}Z" fill="${earSkin}"/><path d="M${x + 4 * d} ${EAR_Y - 6}C${x + 12 * d} ${EAR_Y - 9} ${x + 14 * d} ${EAR_Y + 7} ${x + 4 * d} ${EAR_Y + 6}C${x + 8 * d} ${EAR_Y + 3} ${x + 8 * d} ${EAR_Y - 3} ${x + 4 * d} ${EAR_Y - 6}Z" fill="${earIn}"/>`;
      return `<g transform="translate(${bx} 0) scale(${sx.toFixed(3)} 1) translate(${-bx} 0)">${shape}</g>` + (ring ? `<path d="M${(bx + (ex - bx) * sx).toFixed(1)} ${EAR_Y + 6}V${EAR_Y + 10}" stroke="#D9A441" stroke-width="1.6" stroke-linecap="round"/><g transform="translate(0 -3)">${ring.svg(bx + (ex - bx) * sx)}</g><!--r-->` : '');
    };
    const earShapes = hair.hideEars ? '' : [[42, -1, 31], [158, 1, 169]].map(earOne).join('');
    const cupItem = a.headItem && HEAD_ITEMS[a.headItem] && HEAD_ITEMS[a.headItem].cup;
    const cups = cupItem ? [[42, -1], [158, 1]].map(([x, d]) => { const k = d * (look[0] || 0), sx = k > 0 ? 1 - 0.42 * k : 1 - 0.28 * k, bx = x + 2 * d; return `<g transform="translate(${bx} 0) scale(${sx.toFixed(3)} 1) translate(${-bx} 0)">${cupItem(accent, x + 14 * d, d)}</g>`; }).join('') : '';
    const earClip = earShapes.replace(/<path d="M[^"]*V[^"]*" stroke[^>]*\/>/g, '').replace(/<g transform="translate\(0 -3\)">[\s\S]*?<\/g><!--r-->/g, '').replace(/fill="[^"]*"/g, 'fill="#fff"');
    const earShade = earShapes ? `<defs><mask id="${id}e" maskUnits="userSpaceOnUse" x="-40" y="-30" width="280" height="280">${earClip}</mask></defs><g mask="url(#${id}e)"><path d="${SHAPES[f.shape]}" fill="none" stroke="${earAO}" stroke-width="7" opacity=".45" filter="url(#${id}sb)"/></g>` : '';
    const ears = earShapes ? `<defs><mask id="${ids.mask}" maskUnits="userSpaceOnUse" x="-40" y="-30" width="280" height="280"><rect x="-40" y="-30" width="280" height="280" fill="#fff"/><path d="${SHAPES[f.shape]}" fill="#000"/></mask></defs><g mask="url(#${ids.mask})">${earShapes}${earShade}</g>` : '';
    const earsAll = ears;
    const head = `<defs><clipPath id="${ids.clip}"><path d="${SHAPES[f.shape]}"/></clipPath></defs><path d="${SHAPES[f.shape]}" fill="url(#${ids.skin})"/>`
      + (hair.front ? `<g clip-path="url(#${ids.clip})"><g filter="url(#${id}sb)"><path d="${hair.front}" fill="${mix(skin, '#9A5560', 0.42)}" transform="translate(0 4.5)" opacity=".5"/></g></g>` : '');
    let { features, brows } = faceParts(ex, f, skin, id);
    const lumOf = (c) => { const n = parseInt(c.slice(1), 16); return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };
    if (lumOf(skin) < 0.62) { const ink = lumOf(skin) < 0.42 ? '#2E1222' : '#5A2442'; features = features.split(EYE).join(ink); brows = brows.split(EYE).join(ink); }
    const front = (hair.top ? `<path d="${hair.top}" fill="${hc}"/>` + (hair.topStreak ? `<path d="${hair.topStreak}" fill="${hStreak}"/>` : '') : '') + (hair.sides ? `<path d="${hair.sides}" fill="${mix(hc, skin, 0.5)}"/>` : '')
      + (hair.front && !hair.soft && !hair.traced ? `<path d="${hair.front}" fill="${hStreak}" transform="translate(3 4)"/>` : '')
      + (hair.front ? `<path d="${hair.front}" fill="${hc}"/>` : '')
      + (hair.streak ? `<path d="${hair.streak}" fill="${hStreak}"/>` : '') + (hair.shine ? `<path d="${hair.shine}" fill="${mix(hc, '#ffffff', 0.2)}"/>` : '')
      + (hair.extra ? hair.extra(accent) : '');
    const fi = a.faceItem && FACE_ITEMS[a.faceItem];
    const neck = fi && fi.neck ? fi.band(accent) + fi.tail(accent) : '';
    const faceItem = !fi ? '' : fi.neck ? (fi.front ? fi.front(accent) : '') : fi.svg(accent);
    const hi = a.headItem && HEAD_ITEMS[a.headItem];
    const an = hair.anchor || { T: 22, H: 70, cx: 100 };
    const fit = `translate(${an.cx} ${an.T}) scale(${(an.H / 70).toFixed(3)}) translate(-100 -22)`;
    let headItem = hi ? (hi.nofit ? hi.svg(accent) : `<g transform="${fit}">${hi.svg(accent)}</g>`) : '';
    if (hi && hi.nofit && a.headItem === 'cuffie') {
      const T0 = 26.8, H0 = 83.7, sx = an.H / H0;
      headItem = warpSvg(headItem, (x, y) => { if (y >= 112) return [x, y]; const t = (112 - y) / (112 - T0); return [100 + (x - 100) * (1 + (sx - 1) * Math.min(1, t * 1.6)), 112 - (112 - y) * (112 - an.T + 2) / (112 - T0)]; });
    }
    let rigFix = null, sitDy = 0;
    if (hi && hi.box && (SIT[a.headItem] || WRAP[a.headItem])) {
      const P = hairProfile(hair, f.shape), s = an.H / 70, X = (x) => an.cx + (x - 100) * s, Y = (y) => an.T + (y - 22) * s;
      const fx = a.headItem === 'capodanno' ? 11 : 0, fy = a.headItem === 'capodanno' ? 19 : 0;
      const bx0 = X(hi.box[0] + fx), bx1 = X(hi.box[2] + fx), by0 = Y(hi.box[1] + fy), by1 = Y(hi.box[3] + fy);
      if (WRAP[a.headItem]) {
        const ym = by0 + (by1 - by0) * WRAP[a.headItem], [l, r] = P.row(ym), w = r - l + 3, sx = w / (bx1 - bx0);
        headItem = `<g transform="translate(${((l + r) / 2).toFixed(1)} 0) scale(${sx.toFixed(3)} 1) translate(${(-(bx0 + bx1) / 2).toFixed(1)} 0)">${headItem}</g>`;
      } else {
        const [ref, sink] = SIT[a.headItem], cx = (bx0 + bx1) / 2, g = GROW[a.headItem] || 1, half = (bx1 - bx0) / 2 * g;
        // slide sideways so it stays over the hair, then down/up until its underside touches the hair and sinks in a little
        const lr = P.row((by0 + by1) / 2 + 20) || P.row(an.T + 30), cl = a.headItem === 'fiocco' ? 1.0 : 0.7, sd = SIDE[a.headItem];
        const lw = P.row(an.T + 34 * s) || lr, mx = lr ? (sd ? (lw[0] + lw[1]) / 2 + sd[0] * (lw[1] - lw[0]) / 2 : Math.min(Math.max(cx, lr[0] + half * cl), lr[1] - half * cl)) : cx, dx = mx - cx;
        const ang = sd ? sd[1] * Math.PI / 180 : 0, ca = Math.cos(ang), sa = Math.sin(ang);
        const rot = (x0, y0) => { const x = cx + (x0 - cx) * g, y = by1 + (y0 - by1) * g; return [cx + (x - cx) * ca - (y - by1) * sa, by1 + (x - cx) * sa + (y - by1) * ca]; };
        const B = bottomOf(a.headItem); let dy = 1e9;
        for (const q of Object.keys(B)) { const pr = rot(X(+q + fx), Y(B[q] + fy)), xf = pr[0] + dx; if (Math.abs(xf - mx) > half * (ref === 'mid' ? 0.35 : 0.7)) continue;
          // buns, quiffs and tall tufts above the head's dome do not hold the item up: it sits in front of them
          const u = (xf - an.cx) / (72.8 * s), dome = Math.abs(u) < 1 ? an.T + 80 * s - 80 * s * Math.sqrt(1 - u * u) : 1e9;
          const yb = pr[1], ht = Math.max(P.topAt(xf, 1), dome - 5 * s); if (ht < 1e8) dy = Math.min(dy, ht - yb); }
        if (dy > 1e8) dy = 0;
        dy += (ref === 'mid' ? (by1 - by0) * 0.45 : 0) + (sink + (sd ? 3 : 0)) * s;
        const l = lr && lr[0], r = lr && lr[1], ry = by1;
        sitDy = dy;
        // too tall for the frame: the whole item gets smaller around where it sits (never squashed)
        const topY = Math.min(...[[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1]].map(([x, y]) => rot(x, y)[1])) + dy, baseY = by1 + dy;
        const k = topY < -2 ? Math.max(0.55, (baseY + 2) / (baseY - topY)) : 1;
        if (k < 1) sitDy = 1e6;
        headItem = `<g transform="translate(${dx.toFixed(1)} ${dy.toFixed(1)})${sd ? ` rotate(${sd[1]} ${cx.toFixed(1)} ${by1.toFixed(1)})` : ''}${g !== 1 ? ` translate(${cx.toFixed(1)} ${by1.toFixed(1)}) scale(${g}) translate(${(-cx).toFixed(1)} ${(-by1).toFixed(1)})` : ''}">${headItem}</g>`;
        if (k < 1) headItem = `<g transform="translate(${mx.toFixed(1)} ${baseY.toFixed(1)}) scale(${k.toFixed(3)}) translate(${(-mx).toFixed(1)} ${(-baseY).toFixed(1)})">${headItem}</g>`;
        rigFix = [dx, dy];
      }
    }
    // tall hats: what rises above the hair top is pressed down so the hat stays in the frame
    if (hi && hi.top != null && !hi.nofit) {
      const top = sitDy > 1e5 ? 0 : an.T + (hi.top - 22) * an.H / 70 + sitDy;
      if (top < -10) { const c = (an.T + 10) / (an.T - top); headItem = warpSvg(headItem, (x, y) => [x, y < an.T ? an.T - (an.T - y) * c : y]); }
    }
    const rigF = ['occhiali', 'sole'].includes(a.faceItem) ? [100, 128] : null;
    const rig = hi && hi.base ? [an.cx + (hi.base[0] - 100) * an.H / 70, an.T + (hi.base[1] - 22) * an.H / 70] : null;
    // headphone cups follow the ears (same squeeze as the ear shapes), the band follows the head
    const cupRig = hi && a.headItem === 'cuffie' ? [[42, -1], [158, 1]].map(([x, d]) => { const k = d * (look[0] || 0), sx = k > 0 ? 1 - 0.42 * k : 1 - 0.28 * k, bx = x + 2 * d, e0 = x + 6 * d; return { e0: [e0, EAR_Y], e1: [bx + (e0 - bx) * sx, EAR_Y], s: 0.55 + 0.45 * sx }; }) : null;
    const zz = ex.zz ? `<text x="158" y="58" font-family="Figtree, sans-serif" font-weight="900" font-size="26" fill="${mix(accent, '#1a1020', 0.15)}" stroke="#fff" stroke-width="3" paint-order="stroke">z</text><text x="178" y="36" font-family="Figtree, sans-serif" font-weight="900" font-size="17" fill="${mix(accent, '#1a1020', 0.15)}" stroke="#fff" stroke-width="2.5" paint-order="stroke">z</text>` : '';
    const sil = (hair.back ? `<path d="${hair.back}"/>` : '') + `<path d="${SHAPES[f.shape]}"/>`;
    const sc = an.H / 70, toHead = ([x, y, r]) => [an.cx + (x - 100) * sc, an.T + (y - 22) * sc, r * sc];
    const chin = ['sciarpina', 'gala', 'macchinetta', 'sciarpa_natale'].includes(a.faceItem) ? `<path d="${SHAPES[f.shape]}" transform="translate(0 3)"/>` : '';
    const lights = { neck: fi && fi.neck && LIGHT_AT[a.faceItem] ? LIGHT_AT[a.faceItem] : null, headItem: hi && LIGHT_AT[a.headItem] ? toHead(LIGHT_AT[a.headItem]) : null, faceItem: a.faceItem && LIGHT_AT[a.faceItem] ? LIGHT_AT[a.faceItem] : null };
    if (hi && hi.covers) {
      const cy = (an.T + 14 * an.H / 70).toFixed(1);
      const press = hi.press ? `<defs><mask id="${id}h" maskUnits="userSpaceOnUse" x="-60" y="-100" width="320" height="380"><rect x="-60" y="-100" width="320" height="380" fill="#fff"/><g transform="${fit}" fill="#000">${hi.press}</g></mask></defs>` : `<defs><clipPath id="${id}h"><rect x="-60" y="${cy}" width="320" height="320"/></clipPath></defs>`;
      const pa = hi.press ? `mask="url(#${id}h)"` : `clip-path="url(#${id}h)"`;
      return { id, sil, chin, lights, neck, back: press + `<g ${pa}>${back}</g>`, ears: earsAll, cups, head, features, front: `<g ${pa}>${front}</g>`, brows, faceItem, headItem, zz, rig: rig && rigFix ? [rig[0] + rigFix[0], rig[1] + rigFix[1]] : rig, cupRig, rigF };
    }
    return { id, sil, chin, lights, neck, back, ears: earsAll, cups, head, features, front, brows, faceItem, headItem, zz, rig: rig && rigFix ? [rig[0] + rigFix[0], rig[1] + rigFix[1]] : rig, cupRig, rigF };
  }

  // ONE head: the face ball (E) turns most, the hair ball (H) around it turns less, everything outside H only follows
  // the whole head. Every layer goes through the same map, so hair, ears and items stay where they are attached.
  const HEAD = Object.freeze({ E: [100, 118, 62, 70], H: [100, 118, 112, 132], yawE: 0.2, yawH: 0.08, pitchE: 0.12, pitchH: 0.05, shift: [3, 2] });
  const ORDER = ['back', 'neck', 'head', 'ears', 'features', 'front', 'cups', 'brows', 'faceItem', 'headItem', 'zz'];
  function headMap(dx, dy) {
    const { E, H } = HEAD;
    const wE = sphereWarp(E[0], E[1], E[2], E[3], dx * HEAD.yawE, dy * HEAD.pitchE);
    const wH = sphereWarp(H[0], H[1], H[2], H[3], dx * HEAD.yawH, dy * HEAD.pitchH);
    return (x, y) => { const q = wE(x, y); return wH(q[0], q[1]); };
  }
  function svg(a, { expr = 'normale', look = [0, 0], size = 120, title = '', uid, only } = {}) {
    const L = layers(a, expr, uid, look);
    const [dx, dy] = look;
    const map = dx || dy ? headMap(dx, dy) : null;
    const W = (str) => (map ? warpSvg(str, map) : str);
    const id = L.id;
    const rigidMap = (a0) => { const p = map(a0[0], a0[1]), e = 6, r = map(a0[0] + e, a0[1]), u = map(a0[0], a0[1] + e);
      const ax = [(r[0] - p[0]) / e, (r[1] - p[1]) / e], ay = [(u[0] - p[0]) / e, (u[1] - p[1]) / e];
      return (x, y) => [p[0] + (x - a0[0]) * ax[0] + (y - a0[1]) * ay[0], p[1] + (x - a0[0]) * ax[1] + (y - a0[1]) * ay[1]]; };
    const cupMap = (cr) => { const side = cr.map((c) => { const p = map(c.e1[0], c.e1[1]); return (x, y) => [p[0] + (x - c.e0[0]) * c.s, p[1] + (y - c.e0[1])]; });
      return (x, y) => { const a1 = map(x, y), b1 = side[x < 100 ? 0 : 1](x, y), t = Math.max(0, Math.min(1, (y - 96) / 14)); return [a1[0] + (b1[0] - a1[0]) * t, a1[1] + (b1[1] - a1[1]) * t]; }; };
    const Wk = (k) => (!map ? (s) => s : k === 'headItem' && L.rig ? (s) => warpSvg(s, rigidMap(L.rig)) : k === 'headItem' && L.cupRig ? (s) => warpSvg(s, cupMap(L.cupRig)) : k === 'faceItem' && L.rigF ? (s) => { const r = rigidMap(L.rigF); return warpSvg(s, (x, y) => { const p = r(x, y), q = map(x, y); return [p[0] + (q[0] - p[0]) * 0.6, p[1] + (q[1] - p[1]) * 0.6]; }); } : W);
    const solid = (k) => {
      const it = Wk(k)(L[k]), lt = L.lights[k];
      const shadow = `<g clip-path="url(#${id}q)"><g filter="url(#${id}f)">${it}</g></g>`;
      const light = lt ? `<defs><radialGradient id="${id}${k}g" gradientUnits="userSpaceOnUse" cx="${lt[0].toFixed(1)}" cy="${lt[1].toFixed(1)}" r="${lt[2].toFixed(1)}"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".34" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#2A1530" stop-opacity="0"/><stop offset="1" stop-color="#2A1530" stop-opacity=".3"/></radialGradient><mask id="${id}${k}m" style="mask-type:alpha" mask-type="alpha" maskUnits="userSpaceOnUse" x="-40" y="-30" width="280" height="280">${it}</mask></defs><rect x="-40" y="-30" width="280" height="280" fill="url(#${id}${k}g)" mask="url(#${id}${k}m)"/>` : '';
      const chinSh = k === 'neck' && L.chin ? `<defs><mask id="${id}cm" style="mask-type:alpha" mask-type="alpha" maskUnits="userSpaceOnUse" x="-40" y="-30" width="280" height="280">${it}</mask><filter id="${id}cb" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur stdDeviation="2.6"/></filter></defs><g mask="url(#${id}cm)"><g filter="url(#${id}cb)" fill="#3A1E2E" opacity=".4">${W(L.chin)}</g></g>` : '';
      return shadow + it + chinSh + light;
    };
    const defs = `<defs><clipPath id="${id}q">${W(L.sil)}</clipPath><filter id="${id}f" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur in="SourceAlpha" stdDeviation="2.4"/><feOffset dx="1.4" dy="3.4" result="b"/><feFlood flood-color="#3A1E2E" flood-opacity=".2"/><feComposite in2="b" operator="in"/></filter></defs>`;
    const body = defs + ORDER.map((k) => (!L[k] || (only && !only.includes(k)) ? '' : k === 'faceItem' || k === 'headItem' || k === 'neck' ? solid(k) : k === 'zz' ? L[k] : W(L[k]))).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-24 -14 248 248" ${title ? `role="img" aria-label="${title}"` : 'aria-hidden="true"'}><g transform="translate(${(HEAD.shift[0] * dx).toFixed(2)} ${(HEAD.shift[1] * dy).toFixed(2)}) rotate(${(dx * 3).toFixed(2)} 100 112)">${body}</g></svg>`;
  }
  // One layer alone, as its own SVG: for stacking images that slide.
  function layerSvg(a, key, { expr = 'normale', uid = 'L' } = {}) {
    const L = layers(a, expr, uid);
    const defs = key === 'back' ? '' : L.back.slice(0, L.back.indexOf('</defs>') + 7);
    return L[key] ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${defs}${L[key]}</svg>` : '';
  }

  // ---- the things of Come stai (founder, 12/12/2026: the avatar with a small thing instead of the
  // emoji; chosen on the tavola of that day). Drawn like the avatars (flat, no ink line), in the
  // avatar's own units. `on` is worn or held in the mouth and moves with the head; `by` stands in
  // front of it or beside it. What takes the person's colour: book, suitcase, band, the laptop's heart.
  const tdk = (c, t = 0.22) => mix(c, '#3A1830', t), tlt = (c, t = 0.4) => mix(c, '#FFFFFF', t);
  const tLine = (d, c, sw, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${o < 1 ? ` opacity="${o}"` : ''}/>`;
  const tHeart = (x, y, s, fill) => `<path d="M${x} ${(y + 0.9 * s).toFixed(1)}C${(x - 1.7 * s).toFixed(1)} ${(y - 0.2 * s).toFixed(1)} ${(x - 0.9 * s).toFixed(1)} ${(y - 1.35 * s).toFixed(1)} ${x} ${(y - 0.45 * s).toFixed(1)}C${(x + 0.9 * s).toFixed(1)} ${(y - 1.35 * s).toFixed(1)} ${(x + 1.7 * s).toFixed(1)} ${(y - 0.2 * s).toFixed(1)} ${x} ${(y + 0.9 * s).toFixed(1)}Z" fill="${fill}"/>`;
  const dumbbell = '<g transform="rotate(-24 176 184)"><rect x="150" y="179" width="52" height="10" rx="5" fill="#CFC6D8"/><rect x="143" y="164" width="15" height="40" rx="6" fill="#5B4868"/><rect x="135" y="171" width="10" height="26" rx="5" fill="#74607F"/><rect x="194" y="164" width="15" height="40" rx="6" fill="#5B4868"/><rect x="207" y="171" width="10" height="26" rx="5" fill="#74607F"/>' + tLine('M147 170V186', '#FFFFFF', 3, 0.3) + tLine('M198 170V186', '#FFFFFF', 3, 0.3) + '</g>';
  const THINGS = Object.freeze({
    // the lid of a laptop seen from the front: the eyes look over it
    portatile: { name: 'Portatile', by: (c) => `<path d="M48 160Q48 151 57 151H143Q152 151 152 160V207H48Z" fill="#EFE9F3"/><path d="M48 198H152V207H48Z" fill="#DAD0E2"/>${tLine('M58 158H104', '#FFFFFF', 3, 0.7)}${tHeart(100, 177, 9, c)}<path d="M35 206H165Q168 206 167 209L164 214Q163 217 159 217H41Q37 217 36 214L33 209Q32 206 35 206Z" fill="#C9BED3"/>` },
    // an open book held up: we see its cover
    libro: { name: 'Libro', by: (c) => `<path d="M45 157Q72 146 100 157Q128 146 155 157V165Q128 154 100 165Q72 154 45 165Z" fill="#FFFDF7"/><path d="M43 162Q72 151 100 162Q128 151 157 162V210Q128 199 100 210Q72 199 43 210Z" fill="${c}"/><path d="M100 162Q128 151 157 162V210Q128 199 100 210Z" fill="${tdk(c, 0.14)}"/>${tLine('M100 162V210', tdk(c, 0.4), 4)}<path d="M56 175Q70 170 86 175V186Q70 181 56 186Z" fill="#FFFDF7" opacity=".92"/>${tLine('M52 168Q70 161 90 167', tlt(c, 0.55), 3, 0.8)}` },
    // a sweatband round the forehead, as wide as the hair, knot on the side; a dumbbell beside
    palestra: { name: 'Fascia e manubrio',
      on: (c, [l, r]) => `<path d="M${r - 3} 104Q${r + 10} 112 ${r + 8} 132L${r - 1} 128Q${r + 1} 116 ${r - 8} 108Z" fill="${tdk(c, 0.16)}"/><path d="M${r} 102Q${r + 18} 106 ${r + 22} 124L${r + 12} 124Q${r + 9} 112 ${r - 4} 108Z" fill="${c}"/>${tLine(`M${l} 101Q100 86 ${r} 101`, c, 18)}${tLine(`M${l + 3} 95Q100 81 ${r - 3} 95`, tlt(c, 0.45), 3.4, 0.8)}<circle cx="${r}" cy="102" r="7" fill="${tdk(c, 0.2)}"/>`,
      by: () => dumbbell },
    valigia: { name: 'Valigia', by: (c) => `<g transform="rotate(7 178 186)">${tLine('M167 160V150Q167 146 171 146H185Q189 146 189 150V160', tdk(c, 0.45), 5)}<rect x="149" y="158" width="58" height="54" rx="10" fill="${c}"/><rect x="160" y="158" width="7" height="54" fill="${tdk(c, 0.18)}"/><rect x="189" y="158" width="7" height="54" fill="${tdk(c, 0.18)}"/>${tLine('M156 165H176', tlt(c, 0.5), 3, 0.8)}${tHeart(178, 186, 7.5, '#FFFDF7')}<circle cx="160" cy="214" r="4.5" fill="#4A3A55"/><circle cx="196" cy="214" r="4.5" fill="#4A3A55"/></g>` },
    // a forkful of spaghetti near the mouth
    forchettata: { name: 'Forchettata di spaghetti', by: () => `<g transform="translate(140 172) scale(1.4) translate(-140 -172)"><g transform="rotate(38 150 176)">${tLine('M150 190V226', '#E4DFEA', 7)}${tLine('M142 172V186Q142 192 150 192Q158 192 158 186V172M150 172V190', '#E4DFEA', 4.6)}</g><ellipse cx="139" cy="170" rx="17" ry="14" fill="#F8D780"/>${tLine('M127 168Q139 158 151 168M126 174Q139 164 152 174M131 180Q140 172 149 180', '#E2B24E', 2.6)}<circle cx="145" cy="163" r="4.6" fill="#E8563F"/><path d="M133 161Q136 155 141 159Q137 163 133 161Z" fill="#6BBF7B"/></g>` },
    // a thermometer in the mouth
    termometro: { name: 'Termometro', on: () => `${tLine('M101 161L138 187', '#FFFFFF', 10)}${tLine('M118 173L138 187', '#E8484A', 4)}<circle cx="140" cy="188.5" r="7.2" fill="#E8484A"/>${tLine('M106 162L114 168', '#D9D2E0', 2.4, 0.9)}<circle cx="138" cy="186.5" r="2" fill="#FFFFFF" opacity=".7"/>` }
  });
  // The two parts of a thing for this avatar ('' when it has none): { on, by }.
  function thing(a, id) {
    const t = THINGS[id];
    if (!t) return { on: '', by: '' };
    const c = (a && a.color) || '#FF7C96';
    let span = [34, 166];
    if (t.on && t.on.length > 1) {
      const row = hairProfile(hairById(a && a.hair), faceById(a && a.face).shape).row(99);
      if (row) span = [Math.round(row[0]) + 8, Math.round(row[1]) - 8]; // the round ends reach the edge of the hair
    }
    return { on: t.on ? t.on(c, span) : '', by: t.by ? t.by(c) : '' };
  }

  return { SKINS, SKIN_NAMES, HAIR_COLORS, HAIR_COLOR_NAMES, FACES, HAIRS, HEAD_ITEMS, FACE_ITEMS, EARRINGS, EXPRESSIONS, ANIMS, THINGS, thing, pose, HEAD, headMap, ORDER, layers, svg, layerSvg, mix };
});
