// US V3 — Oggi themes and background effects.
// One catalog, one renderer: the real Oggi hero and every gallery preview are
// painted by the same markup and the same CSS (oggi-look.css), so a preview is
// exactly what lands on Oggi. Entitlement is the existing Rewards V2 authority
// (USProgression): free looks have no reward; the others name the server
// reward that unlocks them, and are hidden while the server does not know it.
// The choice itself is device-local, stored by USProgression with the other
// cosmetics of this phone. This module never writes to Supabase.
(() => {
'use strict';
if (window.USOggiLook) return;

// O11 (1.0) — Italian names; the seasonal theme speaks of no month.
// Premi di Oggi (grill D4, D9, D14, 25/11/2026): Sogno pastello, Cinema and
// Il vostro cielo left; whoever had them is back on Originale.
// Temi di Oggi (tavola «Temi e countdown di Oggi», approved 26/11/2026):
// Pellicola free, Ora d'oro at 6, Stagioni at 12 drawn again; Romantico and
// Chiaro di luna left, whoever had them is back on Originale.
const THEMES = Object.freeze([
  { id: 'original', name: 'Originale', note: 'Il vostro Oggi di sempre, senza aggiunte.', reward: null },
  { id: 'film', name: 'Pellicola', note: 'Come una foto di una macchinetta usa e getta: grana, una luce che entra di lato e la data stampata.', reward: null },
  { id: 'golden', name: 'Ora d’oro', note: 'La luce calda del tramonto su qualsiasi foto, con un riflesso di sole che si muove piano.', reward: 'oggi_theme_golden', level: 10 },
  { id: 'seasonal', name: 'Stagioni', kicker: 'Stagioni', note: 'Cambia da solo con l’anno: lo stesso ramo di ciliegio, in fiore, con le ciliegie, con le foglie rosse, sotto la neve.', reward: 'oggi_theme_seasonal', level: 18 }
]);
// Premi di Oggi (grill D3, D8, D14 and the tavola, 25/11/2026): three steps
// that grow with the level, drawn by oggi-fx.js. Stelle luminose, Lucciole,
// Luci sfocate and Aurora left; whoever had them is back on Nessuno.
const EFFECTS = Object.freeze([
  { id: 'none', name: 'Nessuno', note: 'Solo la vostra foto.', reward: null },
  { id: 'hearts', name: 'Cuori', step: 'Base', note: 'Coppie di cuori nei vostri due colori che si cercano salendo e si incontrano.', reward: null },
  { id: 'petals', name: 'Petali', step: 'Base', note: 'Tre forme vere di petalo che girano mentre cadono nel vento.', reward: null },
  { id: 'dandelions', name: 'Soffioni', step: 'Natura', note: 'Semi di tarassaco col loro ombrellino di fili, uno per colore, che salgono piano.', reward: 'oggi_effect_dandelions', level: 6 },
  { id: 'snow', name: 'Neve', step: 'Natura', note: 'Fiocchi disegnati su tre profondità, lontani, a metà e vicini.', reward: 'oggi_effect_snow', level: 11 },
  { id: 'leaves', name: 'Foglie', step: 'Natura', note: 'Foglie d’acero e d’autunno che ondeggiano, si posano e svaniscono.', reward: 'oggi_effect_leaves', level: 16 },
  { id: 'shooting', name: 'Stelle cadenti', step: 'Vostri', note: 'Un cielo che brilla piano e ogni tanto una scia nei vostri colori.', reward: 'oggi_effect_shooting', level: 19 },
  { id: 'lanterns', name: 'Lanterne', step: 'Vostri', note: 'Lanterne di carta che salgono, ognuna con la luce di uno di voi due.', reward: 'oggi_effect_lanterns', level: 22 },
  { id: 'memories', name: 'Ricordi in volo', step: 'Vostri', kicker: 'Il più vostro', note: 'Le vostre foto, polaroid con la data, salgono piano ai lati di Oggi, col nastro di chi le ha aggiunte.', reward: 'oggi_effect_memories', level: 26 },
  // Le feste (tavola «Buon anno nuovo», approvata il 02/12/2026): it comes with
  // the Capodanno crest and lasts to 6 January; feste.js says when it is on.
  { id: 'fireworks', name: 'Fuochi', step: 'Feste', kicker: 'Fino al 6 gennaio', note: 'Fuochi d’artificio nei vostri due colori e in oro; ogni tanto scrivono l’anno nuovo.', reward: null, festa: 'fuochi' }
]);
// What the finger does in Foto a fuoco, said once in the preview.
const TOUCH = Object.freeze({
  hearts: 'Tocca un cuore: scoppia. Tocca il vuoto: parte una coppia dal dito.',
  petals: 'Tocca: i petali vicini volano via girando.',
  dandelions: 'Tocca: soffi via i semi vicini e ne liberi altri.',
  snow: 'Tocca: un soffio sul vetro e un po’ di neve fine.',
  leaves: 'Tocca: le foglie vicine saltano e ruzzolano.',
  shooting: 'Tocca: parte una stella. Scorri: la lanci tu.',
  lanterns: 'Tocca: una lanterna parte dal dito. Scorri: fai vento.',
  memories: 'Tocca una polaroid: si apre quel ricordo. Scorri: le lanci.',
  fireworks: 'Tocca: parte un fuoco fino al dito. Scorri: ne lanci tre.'
});
const CATALOG = { theme: THEMES, effect: EFFECTS };
const DEFAULTS = { theme: 'original', effect: 'none' };
const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name) => `<span class="us-icon" data-us-icon="${name}" aria-hidden="true"></span>`;
const find = (slot, id) => (CATALOG[slot] || []).find((look) => look.id === id) || null;
const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// ---------- entitlement (read-only view of the Rewards V2 state) ----------
function rewardFor(look) {
  if (!look?.reward) return null;
  return (window.USProgression?.getState?.()?.rewards || []).find((reward) => reward.id === look.reward) || null;
}
// included | unlocked | locked | unavailable (the server does not offer it yet)
function status(slot, id) {
  const look = find(slot, id);
  if (!look) return { state: 'unavailable' };
  if (look.festa) return window.UsFeste?.effectOn?.(look.festa) ? { state: 'included', festa: true } : { state: 'unavailable' };
  if (!look.reward) return { state: 'included' };
  const reward = rewardFor(look);
  if (!reward) return { state: 'unavailable' };
  if (reward.unlocked) return { state: 'unlocked' };
  return { state: 'locked', level: Number(reward.level_required) || look.level || 0, plus: Boolean(reward.requires_plus) };
}
const usable = (slot, id) => ['included', 'unlocked'].includes(status(slot, id).state);
function visibleLooks(slot) {
  return (CATALOG[slot] || []).filter((look) => status(slot, look.id).state !== 'unavailable');
}

// The season of a Rome day (YYYY-MM-DD, today by default): Tema delle stagioni.
function seasonFor(day) {
  let iso = day;
  if (!iso) { try { iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date()); } catch (_) { iso = new Date().toISOString().slice(0, 10); } }
  const month = Number(String(iso).slice(5, 7));
  return month >= 3 && month <= 5 ? 'spring' : month >= 6 && month <= 8 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter';
}

// ---------- Stagioni: what is drawn, still, on the edge of the photo ----------
// Tavola approvata il 13/12/2026 (artifact T7yRGNkDztW23o8411iu8N):
// the same cherry branch all year, entering from the right under the avatar:
// in bloom, then green leaves and cherries, then sparse red and gold leaves,
// then bare with buds and snow. Around it a few still things in the air
// (petals, fireflies, leaves, flakes) and two or three lying on the top edge of
// the daily question. The light of the season is CSS (oggi-look.css); the
// photo keeps its colours. Nothing falls (that is what the effects do).
// Each piece is one SVG, built once per season, then drawn once into a bitmap.
const SEASON_ART = (() => {
  const cache = {};
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const R = (a, b) => a + rnd() * (b - a);
  const f = (n) => (+n).toFixed(1);
  const img = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  const deg = (v) => v * 180 / Math.PI;
  const pt = (P, t) => { const u = 1 - t; return [u * u * u * P[0] + 3 * u * u * t * P[2] + 3 * u * t * t * P[4] + t * t * t * P[6], u * u * u * P[1] + 3 * u * u * t * P[3] + 3 * u * t * t * P[5] + t * t * t * P[7]]; };
  const tg = (P, t) => { const u = 1 - t; const dx = 3 * u * u * (P[2] - P[0]) + 6 * u * t * (P[4] - P[2]) + 3 * t * t * (P[6] - P[4]), dy = 3 * u * u * (P[3] - P[1]) + 6 * u * t * (P[5] - P[3]) + 3 * t * t * (P[7] - P[5]); const l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  function stem(P, w0, w1, fill, shift = [0, 0], k = 1) {
    const L = [], Rr = [];
    for (let i = 0; i <= 22; i++) { const t = i / 22, [x, y] = pt(P, t), [dx, dy] = tg(P, t), w = (w0 + (w1 - w0) * t) / 2 * k; L.push([x - dy * w + shift[0], y + dx * w + shift[1]]); Rr.push([x + dy * w + shift[0], y - dx * w + shift[1]]); }
    return `<path d="M${[...L, ...Rr.reverse()].map((p) => f(p[0]) + ' ' + f(p[1])).join('L')}Z" fill="${fill}"/>`;
  }
  // The branch, in the coordinates of a 390×844 phone (it enters past the right edge).
  const M = [400, 78, 356, 92, 336, 150, 331, 236];
  const D = [331, 236, 329, 290, 320, 340, 298, 388];
  const from = (P, t, a, b, c, d, e, g) => { const [x, y] = pt(P, t); return [x, y, a, b, c, d, e, g]; };
  const T1 = from(M, .44, 336, 116, 326, 110, 313, 116);
  const T2 = from(M, .74, 350, 206, 362, 236, 365, 272);
  const T3 = from(D, .34, 314, 296, 306, 312, 301, 330);
  const T4 = from(D, .62, 330, 352, 341, 378, 339, 412);
  const T5 = from(M, .2, 372, 110, 374, 130, 368, 152);
  const TWIGS = [[M, 7.5, 3.4], [D, 3.4, 1.1], [T1, 2.8, 1], [T2, 2.6, .9], [T3, 2, .8], [T4, 2, .8], [T5, 2.2, .8]];
  const ALL = [M, D, T1, T2, T3, T4, T5];
  function branch() {
    let out = '';
    for (const [P, a, b] of TWIGS.slice().reverse()) out += stem(P, a, b, '#2c1a20', [.7, .9], 1.12);
    for (const [P, a, b] of TWIGS.slice().reverse()) out += stem(P, a, b, '#4a2f33');
    for (const [P, a, b] of TWIGS) out += stem(P, a, b, '#8a6a62', [-.5, -.7], .3);
    return out;
  }
  function nodes(list, step, t0) { const out = []; for (const P of list) for (let t = t0; t <= 1.001; t += step) { const [x, y] = pt(P, Math.min(1, t)), [dx, dy] = tg(P, Math.min(1, t)); out.push({ x, y, a: Math.atan2(dy, dx), tip: t > .95 }); } return out; }
  const petal = (r) => `M0 0C${f(-r * .62)} ${f(-r * .25)} ${f(-r * .72)} ${f(-r * .95)} ${f(-r * .16)} ${f(-r * 1.03)}L0 ${f(-r * .84)}L${f(r * .16)} ${f(-r * 1.03)}C${f(r * .72)} ${f(-r * .95)} ${f(r * .62)} ${f(-r * .25)} 0 0Z`;
  function bloom(x, y, r, rot) {
    const p = petal(r), back = [0, 72, 144, 216, 288].map((a) => `<path d="${p}" transform="rotate(${a + 36}) scale(1.06)" fill="#e79bb2"/>`).join('');
    const front = [0, 72, 144, 216, 288].map((a, i) => `<path d="${p}" transform="rotate(${a})" fill="${i % 2 ? '#fbe2e9' : '#f8d2dd'}"/>`).join('');
    const st = [10, 62, 118, 170, 226, 280, 330].map((a) => { const q = a * Math.PI / 180, l = r * (.4 + (a % 3) * .06); return `<path d="M0 0L${f(Math.cos(q) * l)} ${f(Math.sin(q) * l)}" stroke="#c2587a" stroke-width="${f(Math.max(.45, r * .06))}"/><circle cx="${f(Math.cos(q) * l)}" cy="${f(Math.sin(q) * l)}" r="${f(r * .075)}" fill="#f7dc8c"/>`; }).join('');
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})">${back}${front}<circle r="${f(r * .2)}" fill="#dd7f9c"/>${st}</g>`;
  }
  const bud = (x, y, s, rot) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s)})"><path d="M0 0C-3.2-2.4-3.4-7.4 0-10.5C3.4-7.4 3.2-2.4 0 0Z" fill="#e58aa6"/><path d="M0 0C-1.2-2.4-1.2-6 0-8.4C1.2-6 1.2-2.4 0 0Z" fill="#f4bccb"/><path d="M-2.6-1.2C-1.6-3.4 1.6-3.4 2.6-1.2C1.6 1 -1.6 1 -2.6-1.2Z" fill="#6f3a42"/></g>`;
  const loosePetal = (x, y, s, rot) => `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s)})" d="${petal(6)}" fill="#f9d6e0"/><path transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s)})" d="M0 0C-1.5-1.5-2-4-1-5.2L0-4.4L1-5.2C2-4 1.5-1.5 0 0Z" fill="#e79bb2"/>`;
  const leaf = (x, y, l, wid, rot, c1, c2, rib) => { const w = wid / 2; return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})"><path d="M0 0C${f(l * .22)} ${f(-w * 1.25)} ${f(l * .68)} ${f(-w * 1.1)} ${f(l)} 0C${f(l * .68)} ${f(w * 1.1)} ${f(l * .22)} ${f(w * 1.25)} 0 0Z" fill="${c1}"/><path d="M0 0C${f(l * .22)} ${f(w * 1.25)} ${f(l * .68)} ${f(w * 1.1)} ${f(l)} 0Z" fill="${c2}"/><path d="M0 0L${f(l * .94)} 0" stroke="${rib}" stroke-width=".8" stroke-linecap="round"/></g>`; };
  const GREEN = [['#6f9a4d', '#4f7c3d', '#3c6230'], ['#83ab58', '#5f8b45', '#47703a'], ['#5d8a48', '#426f38', '#33592e']];
  const FALL = [['#d2683a', '#a94a2a', '#7c3220'], ['#e3a341', '#bd7d2c', '#8f5a1f'], ['#b23f35', '#8b2c2b', '#671f22'], ['#dd8a3c', '#b6652a', '#874618']];
  function leaves(pal, keep, droop) {
    seed = 41; let out = '';
    nodes(ALL, .17, .3).forEach((n, i) => {
      for (const side of [-1, 1]) {
        if (rnd() > keep) continue;
        const c = pal[Math.floor(rnd() * pal.length)], a = deg(n.a) + side * R(38, 66) + droop * R(6, 22) * (Math.cos(n.a) < 0 ? -1 : 1);
        out += leaf(n.x, n.y, R(22, 31), R(10, 13.5), a, c[0], c[1], c[2]);
      }
      if (n.tip && rnd() < keep + .2) { const c = pal[i % pal.length]; out += leaf(n.x, n.y, R(24, 30), 11.5, deg(n.a) + R(-12, 12), c[0], c[1], c[2]); }
    });
    return out;
  }
  const cherry = (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#8d1a2c"/><circle cx="${f(x - r * .1)}" cy="${f(y - r * .1)}" r="${f(r * .88)}" fill="#c5293d"/><ellipse cx="${f(x - r * .36)}" cy="${f(y - r * .4)}" rx="${f(r * .24)}" ry="${f(r * .13)}" transform="rotate(-35 ${f(x - r * .36)} ${f(y - r * .4)})" fill="#f29a9c"/>`;
  function cherries(x, y, s, lean) {
    const a = [x - 7 * s * lean, y + 25 * s], b = [x + 6 * s * lean, y + 31 * s];
    return `<path d="M${f(x)} ${f(y)}Q${f(x - 5 * lean)} ${f(y + 12 * s)} ${f(a[0])} ${f(a[1] - 6.5 * s)}M${f(x)} ${f(y)}Q${f(x + 6 * lean)} ${f(y + 14 * s)} ${f(b[0])} ${f(b[1] - 6.5 * s)}" fill="none" stroke="#6d7d3a" stroke-width="1.2" stroke-linecap="round"/>${cherry(a[0], a[1], 7 * s)}${cherry(b[0], b[1], 7.4 * s)}`;
  }
  function snowOn() {
    seed = 5; let sh = '', wh = '';
    for (const [P, w0, w1] of TWIGS) for (let t = .02; t <= 1; t += .05) {
      const [x, y] = pt(P, t), [dx] = tg(P, t), hz = Math.abs(dx), w = w0 + (w1 - w0) * t;
      if (hz < .5) continue;
      const rx = R(4.5, 7.5) * (.6 + hz * .5), ry = (2.4 + w * .5) * hz, cy = y - w / 2 - ry * .55;
      sh += `<ellipse cx="${f(x + .6)}" cy="${f(cy + 1.5)}" rx="${f(rx)}" ry="${f(ry)}" fill="#bccfe6"/>`;
      wh += `<ellipse cx="${f(x)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="#fbfdff"/>`;
    }
    return sh + wh;
  }
  function mound(x0, x1, y, h, sd) {
    seed = sd; const n = 7, pts = [];
    for (let i = 0; i <= n; i++) { const u = i / n; pts.push([x0 + (x1 - x0) * u, y - h * Math.sin(Math.PI * Math.pow(u, .8)) * R(.75, 1.05)]); }
    let d = `M${f(x0)} ${f(y)}`; for (let i = 1; i <= n; i++) { const a = pts[i - 1], b = pts[i]; d += `Q${f(a[0] + (b[0] - a[0]) * .5)} ${f(Math.min(a[1], b[1]) - 2.2)} ${f(b[0])} ${f(b[1])}`; }
    d += `L${f(x1)} ${f(y)}Z`;
    return `<path d="${d}" transform="translate(0 1.6)" fill="#bccfe6"/><path d="${d}" fill="#fbfdff"/>`;
  }
  function flake(x, y, r, rot) {
    let d = ''; for (let i = 0; i < 6; i++) { const a = (i * 60 + rot) * Math.PI / 180, cx = Math.cos(a), cy = Math.sin(a); d += `M0 0L${f(cx * r)} ${f(cy * r)}`; for (const s of [-1, 1]) { const b = a + s * .9; d += `M${f(cx * r * .55)} ${f(cy * r * .55)}l${f(Math.cos(b) * r * .34)} ${f(Math.sin(b) * r * .34)}`; } }
    return `<g transform="translate(${x} ${y})"><path d="${d}" stroke="rgba(70,110,170,.45)" stroke-width="2.6" stroke-linecap="round" fill="none"/><path d="${d}" stroke="#fff" stroke-width="1.2" stroke-linecap="round" fill="none"/></g>`;
  }
  const firefly = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${f(r * 3.4)}" fill="#ffd45e" opacity=".22"/><circle cx="${x}" cy="${y}" r="${f(r * 1.9)}" fill="#ffdf7e" opacity=".45"/><circle cx="${x}" cy="${y}" r="${f(r)}" fill="#fff6c8"/>`;
  // The still things in the air, beside the branch.
  const AIR = [[291, 80], [268, 104], [286, 350], [258, 388], [236, 352], [300, 412], [362, 446], [380, 492]];
  function air(season) {
    seed = 91; let out = '';
    AIR.forEach(([x, y], i) => {
      if (season === 'spring') out += loosePetal(x, y, R(1.3, 1.9), R(0, 360));
      else if (season === 'summer') out += firefly(x, y, R(1.6, 2.4));
      else if (season === 'autumn') { if (i === 3) return; const c = FALL[i % FALL.length]; out += leaf(x, y, R(15, 20), R(7, 9), R(20, 160), c[0], c[1], c[2]); }
      else out += flake(x, y, R(4.2, 6.4), R(0, 60));
    });
    return out;
  }
  function dress(season) {
    if (season === 'spring') {
      seed = 19; let out = branch(), bl = '', bd = '';
      nodes(ALL, .2, .28).forEach((n, i) => {
        if (n.tip) { bd += bud(n.x, n.y, R(.8, 1), deg(n.a) + 90 + R(-20, 20)); for (let k = 0; k < 3; k++) { const q = n.a + Math.PI + R(-1.3, 1.3), d = R(6, 13); bl += bloom(n.x + Math.cos(q) * d, n.y + Math.sin(q) * d, R(7.4, 9.6), R(0, 72)); } return; }
        if (rnd() < .82) { const side = i % 2 ? 1 : -1, q = n.a + side * Math.PI / 2, d = R(5, 10); bl += bloom(n.x + Math.cos(q) * d, n.y + Math.sin(q) * d, R(6.4, 9.4), R(0, 72)); }
        if (rnd() < .5) { const q = n.a - (i % 2 ? 1 : -1) * R(1, 1.9), d = R(7, 12); bl += bloom(n.x + Math.cos(q) * d, n.y + Math.sin(q) * d, R(5.4, 7.4), R(0, 72)); }
        if (rnd() < .4) bd += bud(n.x, n.y, R(.7, .95), deg(n.a) + (i % 2 ? 150 : 30));
        if (rnd() < .3) out += leaf(n.x, n.y, R(11, 15), 5.5, deg(n.a) + (i % 2 ? -50 : 50), '#9a8a45', '#7b6c33', '#5f5327');
      });
      return out + bd + bl;
    }
    if (season === 'summer') {
      let out = branch() + leaves(GREEN, .78, 0);
      for (const [P, t, s, l] of [[T1, .8, 1, 1], [T2, .7, 1.05, -1], [D, .45, .95, 1], [T4, .85, .9, -1], [T5, .9, .9, 1]]) { const [x, y] = pt(P, t); out += cherries(x, y, s, l); }
      return out;
    }
    if (season === 'autumn') return branch() + leaves(FALL, .5, 1);
    seed = 3; let out = branch(), bd = '';
    for (const n of nodes(ALL, .24, .3)) bd += `<g transform="translate(${f(n.x)} ${f(n.y)}) rotate(${f(deg(n.a) + (rnd() < .5 ? 40 : -40) + 90)})"><path d="M0 0C-1.6-1.4-1.7-4.2 0-6C1.7-4.2 1.6-1.4 0 0Z" fill="#7b3140"/></g>`;
    return out + bd + snowOn();
  }
  // What lies on the top edge of the daily question (its edge is y = 591 here).
  const CARD = 591;
  function lying(season) {
    if (season === 'spring') return loosePetal(258, CARD - 1, 2, 82) + loosePetal(296, CARD - 1.5, 1.7, -76) + loosePetal(322, CARD - 1, 2.1, 98) + loosePetal(346, CARD - 6, 1.6, 24) + loosePetal(232, CARD - 1, 1.5, -92);
    if (season === 'summer') return leaf(250, CARD - 2, 30, 13, -8, '#6f9a4d', '#4f7c3d', '#3c6230') + `<path d="M318 ${CARD - 8}Q306 ${CARD - 30} 286 ${CARD - 24}M318 ${CARD - 8}Q322 ${CARD - 30} 336 ${CARD - 33}" fill="none" stroke="#6d7d3a" stroke-width="1.2" stroke-linecap="round"/>` + cherry(318, CARD - 7.5, 7.5) + cherry(303, CARD - 7, 7);
    if (season === 'autumn') return leaf(244, CARD - 3, 30, 13, -6, FALL[1][0], FALL[1][1], FALL[1][2]) + leaf(300, CARD - 2.5, 27, 12, 172, FALL[0][0], FALL[0][1], FALL[0][2]) + leaf(322, CARD - 3, 24, 11, -14, FALL[2][0], FALL[2][1], FALL[2][2]);
    return mound(226, 366, CARD, 11, 9) + mound(196, 244, CARD, 5, 4);
  }
  // The two pieces: the branch with the air around it (x 220–405, y 50–520) and
  // what lies on the card (x 190–370, y 551–595); oggi-look.css places them.
  const svg = (vb, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${inner}</svg>`;
  function pieces(season) {
    const list = { ramo: [svg('220 50 185 470', dress(season) + air(season)), 600], posato: [svg('190 551 180 44', lying(season)), 560] };
    return Object.fromEntries(Object.entries(list).map(([key, [code, px]]) => [key, { svg: img(code), px, url: '' }]));
  }
  // Fluidity (26/11/2026): an SVG with hundreds of shapes is re-rasterised at every size it is
  // drawn (the hero, each gallery tile, each Premi tile). Each piece is drawn once into a bitmap
  // when the phone is idle; until then the SVG shows, then every element switches to the bitmap.
  function rasterize(season, set) {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
    for (const [key, piece] of Object.entries(set)) {
      if (piece.url || piece.busy || typeof document.createElement !== 'function') continue;
      piece.busy = true;
      idle(async () => {
        try {
          const image = new Image();
          image.src = piece.svg.slice(5, -2);
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = piece.px;
          canvas.height = Math.round(piece.px * image.naturalHeight / Math.max(1, image.naturalWidth));
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
          if (!blob) return;
          piece.url = `url("${URL.createObjectURL(blob)}")`;
          for (const el of document.querySelectorAll(`.us-season-art[data-season="${season}"]>[data-piece="${key}"]`)) el.style.backgroundImage = piece.url;
        } catch (_) { /* the SVG stays: same look, only slower to paint */ } finally { piece.busy = false; }
      });
    }
  }
  function markup(season) {
    const set = cache[season] ||= pieces(season);
    rasterize(season, set);
    const piece = (key) => `<span class="us-season-${key}" data-piece="${key}" style="background-image:${(set[key].url || set[key].svg).replace(/"/g, '&quot;')}"></span>`;
    return `<span class="us-season-art" data-season="${season}">${piece('ramo')}${piece('posato')}</span>`;
  }
  return markup;
})();
// Pellicola: today's date stamped like a disposable camera, "26 11 '26" (Rome).
function filmStamp() {
  let iso = '';
  try { iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date()); } catch (_) { iso = new Date().toISOString().slice(0, 10); }
  return `${iso.slice(8, 10)} ${iso.slice(5, 7)} ’${iso.slice(2, 4)}`;
}
function decoMarkup(theme) {
  if (theme === 'seasonal') return SEASON_ART(seasonFor());
  if (theme === 'film') return `<span class="us-film-stamp">${esc(filmStamp())}</span>`;
  return '';
}

// ---------- applying to the real Oggi hero ----------
let applied = { theme: DEFAULTS.theme, effect: DEFAULTS.effect };
function ensureLayers() {
  const hero = $('homeHero');
  if (!hero) return null;
  let tint = hero.querySelector(':scope > .us-oggi-tint');
  if (!tint) {
    const shade = hero.querySelector(':scope > .home-photo-shade');
    tint = document.createElement('div');
    tint.className = 'us-oggi-tint';
    const deco = document.createElement('div');
    deco.className = 'us-oggi-deco';
    const fx = document.createElement('div');
    fx.className = 'us-oggi-fx';
    for (const node of [tint, deco, fx]) node.setAttribute('aria-hidden', 'true');
    const after = shade?.nextSibling || hero.firstChild;
    hero.insertBefore(fx, after);
    hero.insertBefore(deco, fx);
    hero.insertBefore(tint, deco);
  }
  // Foto a fuoco with an effect on: a tap plays with the effect, so the way
  // back to Oggi is this pill (and the back gesture).
  let exit = hero.querySelector(':scope > .us-oggi-focus-exit');
  if (!exit) {
    exit = document.createElement('button');
    exit.type = 'button';
    exit.className = 'us-oggi-focus-exit';
    exit.textContent = 'Torna a Oggi';
    exit.addEventListener('click', (event) => { event.stopPropagation(); window.toggleOggiFocusPhoto?.(); });
    hero.appendChild(exit);
  }
  return { hero, fx: hero.querySelector(':scope > .us-oggi-fx') };
}
// Stagioni: what lies on the card follows the top edge of the daily question, which
// changes height with the question (and moves with the dock); no card, nothing lies there.
let seasonWatch = null;
function placeSeasonCard() {
  const hero = $('homeHero');
  const deco = hero?.querySelector(':scope > .us-oggi-deco');
  if (!deco || document.documentElement.dataset.usOggiTheme !== 'seasonal') return;
  const card = $('usDailyRitual');
  const box = card && !card.hidden ? card.getBoundingClientRect() : null;
  if (!box || !box.height) { deco.dataset.noCard = ''; return; }
  delete deco.dataset.noCard;
  deco.style.setProperty('--us-season-card', `${Math.round(box.top - hero.getBoundingClientRect().top)}px`);
}
function watchSeasonCard() {
  placeSeasonCard();
  if (seasonWatch) return;
  seasonWatch = true;
  window.addEventListener('resize', placeSeasonCard);
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => placeSeasonCard());
    for (const id of ['homeHero', 'usOggiDock', 'usDailyRitual']) { const el = $(id); if (el) ro.observe(el); }
  }
}
let heroFx = null;
function apply(next = {}) {
  const theme = find('theme', next.theme) ? next.theme : DEFAULTS.theme;
  const effect = find('effect', next.effect) ? next.effect : DEFAULTS.effect;
  const root = document.documentElement;
  if (theme === DEFAULTS.theme) delete root.dataset.usOggiTheme; else root.dataset.usOggiTheme = theme;
  if (theme === 'seasonal') root.dataset.usOggiSeason = seasonFor(); else delete root.dataset.usOggiSeason;
  if (effect === DEFAULTS.effect) delete root.dataset.usOggiEffect; else root.dataset.usOggiEffect = effect;
  const layers = ensureLayers();
  const deco = layers?.hero.querySelector(':scope > .us-oggi-deco');
  if (deco) { const html = decoMarkup(theme), sign = `${theme}:${html.length}:${root.dataset.usOggiSeason || ''}`; if (deco.dataset.sign !== sign) { deco.innerHTML = html; deco.dataset.sign = sign; } }
  if (theme === 'seasonal') watchSeasonCard();
  if (layers?.fx && (layers.fx.dataset.fx || DEFAULTS.effect) !== effect) {
    layers.fx.dataset.fx = effect;
    if (effect === DEFAULTS.effect) { heroFx?.destroy(); heroFx = null; layers.fx.innerHTML = ''; }
    else if (heroFx && heroFx.canvas.isConnected) heroFx.set(effect);
    else heroFx = window.UsOggiFx?.mount(layers.fx, effect, { hero: true }) || null;
  }
  applied = { theme, effect };
  paintSettings();
  return applied;
}
// Grill D12: the effect shines brighter for a few seconds on a Ti penso
// received, a special day and a new level. Nothing with reduced motion.
function burst() { if (applied.effect !== DEFAULTS.effect) heroFx?.burst(); }

// ---------- Foto a fuoco: the finger plays with the effect ----------
const inFocus = () => Boolean($('homeHero')?.classList.contains('us-oggi-focus'));
const touchActive = () => inFocus() && applied.effect !== DEFAULTS.effect && Boolean(heroFx);
let gesture = null;
function local(event) { const r = heroFx.canvas.getBoundingClientRect(); return [event.clientX - r.left, event.clientY - r.top]; }
function bindTouch(hero) {
  if (!hero || hero.dataset.usOggiTouch) return;
  hero.dataset.usOggiTouch = '1';
  hero.addEventListener('pointerdown', (event) => {
    if (!touchActive() || event.button > 0 || event.target.closest?.('button,a,input')) return;
    const [x, y] = local(event);
    gesture = { x0: x, y0: y, pts: [[x, y, performance.now()]], moved: false };
    hero.setPointerCapture?.(event.pointerId);
  });
  hero.addEventListener('pointermove', (event) => {
    if (!gesture || !touchActive()) return;
    const [x, y] = local(event);
    gesture.pts.push([x, y, performance.now()]); if (gesture.pts.length > 30) gesture.pts.shift();
    if (!gesture.moved && Math.hypot(x - gesture.x0, y - gesture.y0) > 14) gesture.moved = true;
    if (gesture.moved && heroFx.answersSwipe()) heroFx.drag(x, y);
  });
  hero.addEventListener('pointerup', (event) => {
    if (!gesture || !touchActive()) { gesture = null; return; }
    const [x, y] = local(event), g = gesture; gesture = null;
    if (g.moved && heroFx.answersSwipe()) {
      const a = g.pts[Math.max(0, g.pts.length - 6)], ms = Math.max(16, performance.now() - a[2]);
      heroFx.swipe(g.x0, g.y0, x, y, (x - a[0]) / ms * 1000, (y - a[1]) / ms * 1000);
    } else heroFx.tap(g.x0, g.y0);
  });
  hero.addEventListener('pointercancel', () => { gesture = null; });
}
function paintSettings() {
  const theme = $('usOggiThemeValue');
  if (theme) theme.textContent = find('theme', applied.theme)?.name || 'Originale';
  const effect = $('usOggiEffectValue');
  if (effect) effect.textContent = find('effect', applied.effect)?.name || 'Nessuno';
}
// Animation only while Oggi is on screen and the app is visible.
function syncPause() {
  const home = $('home');
  const paused = document.hidden || !home?.classList.contains('active') || document.documentElement.classList.contains('us-app-locked');
  document.documentElement.classList.toggle('us-oggi-fx-paused', paused);
  if (!paused) { window.UsOggiFx?.wake(); specialDayBurst(); }
}
// Grill D12: on a special day (mesiversario, anniversary, 100, 200… days: the
// characters' festa) the effect shines brighter once, the first time Oggi shows.
function specialDayBurst() {
  if (applied.effect === DEFAULTS.effect) return;
  let festa = false;
  try { festa = window.UsPersonaggi?.reactionOf?.(window.usProfile?.role || '') === 'festa'; } catch (_) { festa = false; }
  if (!festa) return;
  const d = new Date();
  const localDay = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const key = `us:oggi-fx:festa:${localDay}`;
  try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (_) { /* no storage: still once per open */ }
  setTimeout(burst, 900);
}

// ---------- shared preview (gallery tiles and full preview) ----------
function heroSnapshot() {
  const layer = document.querySelector('#homeHero .home-photo-layer.active') || document.querySelector('#homeHero .home-photo-layer');
  const photo = layer ? getComputedStyle(layer).backgroundImage : '';
  const art = $('usCountdownDisplay');
  const visible = art && !art.hidden;
  const text = (selector) => (visible ? art.querySelector(selector)?.textContent?.trim() : '') || '';
  return {
    photo: photo && photo !== 'none' ? photo : '',
    title: text('.us-cd-title') || 'Insieme da',
    value: text('.us-cd-number') || '1204',
    unit: text('.us-cd-unit') || 'giorni'
  };
}
function phoneMarkup(theme, effect, snapshot, { compact = false } = {}) {
  const photo = snapshot.photo ? ` style="${esc(`--look-photo:${snapshot.photo}`)}"` : '';
  return `<span class="us-look-phone${compact ? ' is-compact' : ''}" data-oggi-theme="${esc(theme)}"${theme === 'seasonal' ? ` data-oggi-season="${esc(seasonFor())}"` : ''}${photo}>
    <span class="us-look-photo"></span><span class="us-look-shade"></span><span class="us-oggi-tint"></span><span class="us-oggi-deco">${decoMarkup(theme)}</span>
    <span class="us-oggi-fx" data-fx="${esc(effect)}" data-fx-scale="${compact ? '0.55' : '0.9'}"></span>
    <span class="us-look-chrome"><i></i><b></b><i></i></span>
    <span class="us-look-count" data-countdown-style="editorial"><small>${esc(snapshot.title)}</small><b>${esc(snapshot.value)}</b><em>${esc(snapshot.unit)}</em></span>
    <span class="us-look-card"><small>DOMANDA DI OGGI</small><i></i><i></i></span>
    <span class="us-look-nav"><i></i><i></i><i></i><i></i></span>
  </span>`;
}

// ---------- gallery ----------
let sheet = null;
let tab = 'theme';
let focus = null; // look id shown in the full preview
let returnFocus = null;
function chip(slot, look) {
  const current = applied[slot] === look.id;
  const s = status(slot, look.id);
  if (current) return `<em class="us-look-chip is-current">${icon('check')}In uso</em>`;
  if (s.state === 'locked') return `<em class="us-look-chip is-locked">${icon('lock-simple')}Livello ${s.level}${s.plus ? ' · US Plus' : ''}</em>`;
  if (s.festa) return '<em class="us-look-chip">Fino al 6 gennaio</em>';
  if (s.state === 'included') return '<em class="us-look-chip">Incluso</em>';
  return '<em class="us-look-chip">Sbloccato</em>';
}
function tileMarkup(slot, look, snapshot) {
  const s = status(slot, look.id);
  const theme = slot === 'theme' ? look.id : applied.theme;
  const effect = slot === 'effect' ? look.id : 'none';
  return `<button type="button" class="us-look-tile${applied[slot] === look.id ? ' is-current' : ''}${s.state === 'locked' ? ' is-locked' : ''}" data-look-open="${esc(look.id)}" aria-label="${esc(look.name)}: ${esc(s.state === 'locked' ? `si sblocca al livello ${s.level}` : applied[slot] === look.id ? 'in uso' : 'anteprima')}">
    ${phoneMarkup(theme, effect, snapshot, { compact: true })}
    <span class="us-look-tile-copy"><b>${esc(look.name)}</b>${chip(slot, look)}</span>
  </button>`;
}
function galleryMarkup() {
  const snapshot = heroSnapshot();
  const looks = visibleLooks(tab);
  const hidden = (CATALOG[tab] || []).length - looks.length;
  const lead = tab === 'theme'
    ? 'Cambia il tema di Oggi: luce, colori e dettagli. La vostra foto non cambia.'
    : 'Un tocco leggero sopra la foto. Uno alla volta, mai sopra i comandi.';
  return `<p class="us-look-lead">${lead}</p>
    <div class="us-look-grid" data-slot="${tab}">${looks.map((look) => tileMarkup(tab, look, snapshot)).join('')}</div>
    ${hidden ? '<p class="us-look-foot">Altri arrivano crescendo insieme in Sintonia.</p>' : '<p class="us-look-foot">I nuovi si sbloccano crescendo insieme in Sintonia.</p>'}`;
}
function detailMarkup() {
  const look = find(tab, focus);
  if (!look) return '';
  const s = status(tab, look.id);
  const theme = tab === 'theme' ? look.id : applied.theme;
  const effect = tab === 'effect' ? look.id : applied.effect;
  const current = applied[tab] === look.id;
  const touch = tab === 'effect' && TOUCH[look.id] ? `<p class="us-look-touch">${esc(TOUCH[look.id])} In Foto a fuoco.</p>` : '';
  const action = s.state === 'locked'
    ? `<button type="button" class="us-look-apply" disabled>${icon('lock-simple')}Si sblocca al livello ${s.level} di Sintonia${s.plus ? ' con US Plus' : ''}</button>`
    : current
      ? `<button type="button" class="us-look-apply is-current" disabled>${icon('check')}In uso su Oggi</button>`
      : `<button type="button" class="us-look-apply primary" data-look-apply="${esc(look.id)}">Usa su Oggi</button>`;
  return `<div class="us-look-detail-stage">${phoneMarkup(theme, effect, heroSnapshot())}</div>
    <div class="us-look-detail-copy">
      <small>${esc(look.kicker || (tab === 'theme' ? 'TEMA DI OGGI' : look.step ? `EFFETTO DI OGGI · ${look.step.toUpperCase()}` : 'EFFETTO DI OGGI'))}</small>
      <h3>${esc(look.name)}</h3><p>${esc(look.note)}</p>
      ${touch}${action}
    </div>`;
}
function build() {
  if (sheet) return sheet;
  sheet = document.createElement('div');
  sheet.className = 'us-look-overlay';
  sheet.id = 'usLookSheet';
  sheet.setAttribute('aria-hidden', 'true');
  sheet.innerHTML = `<section class="us-look-sheet" role="dialog" aria-modal="true" aria-labelledby="usLookTitle">
      <header class="us-look-head">
        <div class="us-look-head-copy"><span class="us-look-kicker">Solo su questo telefono</span><h2 id="usLookTitle">Personalizza Oggi</h2></div>
        <button type="button" class="us-look-icon-btn" data-look-close aria-label="Chiudi">${icon('x')}</button>
      </header>
      <div class="us-look-tabs" role="tablist" aria-label="Temi ed effetti" data-active="theme">
        <button type="button" role="tab" id="usLookTabTheme" data-look-tab="theme" aria-selected="true">Temi</button>
        <button type="button" role="tab" id="usLookTabEffect" data-look-tab="effect" aria-selected="false">Effetti</button>
      </div>
      <div class="us-look-body" id="usLookBody" role="tabpanel" aria-labelledby="usLookTabTheme"></div>
      <div class="us-look-actions"><button type="button" class="us-look-reset" data-look-reset>Ripristina</button></div>
      <p class="us-look-status" id="usLookStatus" role="status" aria-live="polite"></p>
    </section>
    <section class="us-look-detail" id="usLookDetail" role="dialog" aria-modal="true" aria-labelledby="usLookDetailTitle" aria-hidden="true">
      <header class="us-look-head">
        <button type="button" class="us-look-icon-btn" data-look-back aria-label="Torna alla galleria">${icon('caret-left')}</button>
        <h2 id="usLookDetailTitle">Anteprima</h2><span class="us-look-head-spacer" aria-hidden="true"></span>
      </header>
      <div class="us-look-detail-body" id="usLookDetailBody"></div>
    </section>`;
  document.body.appendChild(sheet);
  sheet.addEventListener('click', onClick);
  sheet.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); back(); }
  });
  return sheet;
}
function renderGallery() {
  if (!sheet) return;
  const tabs = sheet.querySelector('.us-look-tabs');
  tabs.dataset.active = tab;
  for (const button of tabs.querySelectorAll('[data-look-tab]')) button.setAttribute('aria-selected', String(button.dataset.lookTab === tab));
  const body = $('usLookBody');
  body.setAttribute('aria-labelledby', tab === 'theme' ? 'usLookTabTheme' : 'usLookTabEffect');
  body.innerHTML = galleryMarkup();
  mountPreviews(body);
  const reset = sheet.querySelector('[data-look-reset]');
  reset.disabled = applied.theme === DEFAULTS.theme && applied.effect === DEFAULTS.effect;
}
function renderDetail() {
  const body = $('usLookDetailBody');
  if (body) { body.innerHTML = detailMarkup(); mountPreviews(body); }
  const title = $('usLookDetailTitle');
  if (title) title.textContent = find(tab, focus)?.name || 'Anteprima';
}
function openGallery({ tab: requested = 'theme', look = null } = {}) {
  build();
  window.USProgression?.hydrate?.({ showUnlocks: false });
  tab = requested === 'effect' ? 'effect' : 'theme';
  returnFocus = document.activeElement;
  $('usLookStatus').textContent = '';
  renderGallery();
  sheet.classList.add('open');
  sheet.setAttribute('aria-hidden', 'false');
  document.body.classList.add('us-look-open');
  if (look && find(tab, look)) openDetail(look);
  else requestAnimationFrame(() => sheet.querySelector('[data-look-close]')?.focus({ preventScroll: true }));
}
function openDetail(id) {
  focus = id;
  renderDetail();
  const detail = $('usLookDetail');
  detail.classList.add('open');
  detail.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => detail.querySelector('[data-look-back]')?.focus({ preventScroll: true }));
}
function closeDetail() {
  const detail = $('usLookDetail');
  if (!detail?.classList.contains('open')) return false;
  detail.classList.remove('open');
  detail.setAttribute('aria-hidden', 'true');
  $('usLookDetailBody').innerHTML = '';
  const tile = sheet?.querySelector(`[data-look-open="${CSS.escape(focus || '')}"]`);
  focus = null;
  renderGallery();
  (sheet?.querySelector(`[data-look-open="${CSS.escape(tile?.dataset.lookOpen || '')}"]`) || sheet?.querySelector('[data-look-close]'))?.focus({ preventScroll: true });
  return true;
}
function closeGallery() {
  if (!sheet?.classList.contains('open')) return;
  closeDetail();
  sheet.classList.remove('open');
  sheet.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('us-look-open');
  $('usLookBody').innerHTML = '';
  returnFocus?.focus?.({ preventScroll: true });
  returnFocus = null;
}
function back() {
  if (!closeDetail()) closeGallery();
}
async function choose(slot, id) {
  if (!usable(slot, id)) return false;
  const ok = await window.USProgression?.setLook?.(slot, id);
  if (!ok) {
    $('usLookStatus').textContent = 'Non riesco a salvarlo ora. Riprova.';
    return false;
  }
  window.UsFeedback?.success?.();
  return true;
}
async function onClick(event) {
  const target = event.target.closest('button');
  if (!target || target.disabled) return;
  if (target.hasAttribute('data-look-close')) return closeGallery();
  if (target.hasAttribute('data-look-back')) return back();
  if (target.dataset.lookTab) {
    if (target.dataset.lookTab !== tab) { tab = target.dataset.lookTab; renderGallery(); window.UsFeedback?.selection?.(); }
    return;
  }
  if (target.dataset.lookOpen) return openDetail(target.dataset.lookOpen);
  if (target.dataset.lookApply) {
    const ok = await choose(tab, target.dataset.lookApply);
    if (ok) { renderDetail(); $('usLookStatus').textContent = `${find(tab, applied[tab])?.name || ''} è su Oggi.`; }
    return;
  }
  if (target.hasAttribute('data-look-reset')) {
    const okTheme = await window.USProgression?.setLook?.('theme', DEFAULTS.theme);
    const okEffect = await window.USProgression?.setLook?.('effect', DEFAULTS.effect);
    $('usLookStatus').textContent = okTheme && okEffect ? 'Oggi è tornato come in origine.' : 'Non riesco a salvarlo ora. Riprova.';
    renderGallery();
  }
}
// The previews are painted by the same engine as Oggi, so a preview is what lands on Oggi.
function mountPreviews(root) {
  if (!window.UsOggiFx || !root?.querySelectorAll) return;
  for (const el of root.querySelectorAll('.us-oggi-fx[data-fx]')) {
    const id = el.dataset.fx;
    if (id && id !== DEFAULTS.effect && window.UsOggiFx.supports(id)) window.UsOggiFx.mount(el, id, { scale: Number(el.dataset.fxScale) || 0.6 });
  }
}
function refreshOpenSheet() {
  if (!sheet?.classList.contains('open')) return;
  if ($('usLookDetail')?.classList.contains('open')) renderDetail();
  else renderGallery();
}

function boot() {
  ensureLayers();
  bindTouch($('homeHero'));
  syncPause();
  document.addEventListener('visibilitychange', syncPause);
  const home = $('home');
  if (home && typeof MutationObserver === 'function') new MutationObserver(syncPause).observe(home, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('us:progression-updated', refreshOpenSheet);
  // Reduced motion can change while US is open: the effect starts again, still or moving.
  window.matchMedia?.('(prefers-reduced-motion: reduce)')?.addEventListener?.('change', () => {
    if (heroFx) heroFx.set(applied.effect); else window.UsOggiFx?.wake();
  });
  paintSettings();
}

window.USOggiLook = Object.freeze({
  THEMES, EFFECTS, DEFAULTS,
  find, status, usable, apply, burst, touchActive, mountPreviews,
  current: () => ({ ...applied }),
  previewMarkup: (slot, id) => phoneMarkup(slot === 'theme' ? id : applied.theme, slot === 'effect' ? id : 'none', heroSnapshot(), { compact: true }),
  openGallery, closeGallery, back,
  isOpen: () => Boolean(sheet?.classList.contains('open')),
  isDetailOpen: () => Boolean($('usLookDetail')?.classList.contains('open')),
  reducedMotion
});
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
})();
