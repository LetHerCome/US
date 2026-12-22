/* I personaggi di US (redesign definitivo, founder 23/11/2026, D2 e D6;
   docs/missions/redesign-definitivo.md). The two characters as drawn on
   staging (diario.js 39–255, archivio/staging-diario-pulito-20261123), as one
   module that owns no data: shape, colour, outfit and mood come from the
   couple's profiles (UsCoupleContext) and from Come stai (UsMemberStatus).
   Fase 2 paints you top right on the four pages ([data-us-self], the way to the
   Profilo) and your card on top of the Profilo. The reactions, «Il vostro
   angolo» and the wardrobe come with Fase 4. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.UsPersonaggi = api;
})(typeof window !== 'undefined' ? window : null, function (w) {
  'use strict';
  const d = w && w.document;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const ell = (x, y, rx, ry) => `M${x - rx} ${y} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;

  // Five shapes (founder, 15/11/2026): each person picks one; two may share a
  // shape, never a colour. Without a choice: the ball for whoever created the
  // couple (role francesco), the square for whoever joined (role beatrice).
  const SHAPES = Object.freeze({
    palla: { body: 'M12 60 a38 36 0 1 0 76 0 a38 36 0 1 0 -76 0 Z', ex: [40, 60], ey: 58, feet: [37, 63], hl: [32, 40] },
    quadrato: { body: 'M36 24 H64 Q86 24 86 46 V72 Q86 94 64 94 H36 Q14 94 14 72 V46 Q14 24 36 24 Z', ex: [40, 60], ey: 56, feet: [36, 64], hl: [32, 40] },
    triangolo: { body: 'M50 16 Q57 16 61 24 L89 81 Q94 94 79 94 H21 Q6 94 11 81 L39 24 Q43 16 50 16 Z', ex: [41, 59], ey: 66, feet: [34, 66], hl: [45, 38] },
    goccia: { body: 'M50 14 C61 30 86 44 86 64 A36 32 0 0 1 14 64 C14 44 39 30 50 14 Z', ex: [40, 60], ey: 62, feet: [37, 63], hl: [38, 44] },
    nuvola: { body: 'M27 52 C17 38 31 24 43 31 C47 18 67 17 71 30 C83 23 97 37 87 51 C97 60 92 93 66 93 H34 C9 93 6 61 27 52 Z', ex: [40, 60], ey: 64, feet: [37, 63], hl: [52, 30] },
  });
  const SHAPE_NAMES = Object.freeze({ palla: 'Tondo', quadrato: 'Quadrato', triangolo: 'Triangolo', goccia: 'Goccia', nuvola: 'Nuvola' });
  const INK = '#14120E';
  // Stile unico (founder, 24/11/2026, tavola «Una mano sola»): the outline is
  // thin and in the dark of the character's own colour, never black; no halo.
  const edge = (color) => `color-mix(in srgb, ${color} 42%, #1a1020)`;

  // Il guardaroba (founder, 20–21/11/2026): one thing on the head, one on the
  // face or at the neck. Drawn here so what is already worn shows; choosing
  // it comes back with «Il vostro angolo» (Fase 4).
  const LOOK_HEAD = Object.freeze(['cappello', 'fiocco', 'cuffie', 'corona', 'coroncina', 'festa', 'cento', 'natale', 'capodanno']);
  const LOOK_FACE = Object.freeze(['occhiali', 'sole', 'sciarpina', 'gala', 'macchinetta', 'sciarpa_natale']);
  const LOOK_NAMES = Object.freeze({ cappello: 'Cappello', fiocco: 'Fiocco', cuffie: 'Cuffie', corona: 'Corona', coroncina: 'Coroncina', festa: 'Antenne a cuore', cento: 'Corona d’alloro', natale: 'Cappello di Natale', capodanno: 'Cappello di Capodanno', occhiali: 'Occhiali', sole: 'Occhiali da sole', sciarpina: 'Sciarpina', gala: 'Gala', macchinetta: 'Macchinetta', sciarpa_natale: 'Sciarpa di Natale' });
  // Natale (founder, 02/12/2026; tavola «Natale in US» approvata): the hat and
  // the scarf of Natale are for everyone, free, from 20 December to 6 January
  // (Europe/Rome, every year; the server's season «natale_guardaroba», migration
  // 20261202153806_guardaroba_natale). Out of it they are not in the wardrobe
  // and nobody wears them: the app stops drawing them the same day, a nightly
  // job takes them off the profiles.
  const LOOK_SEASON = Object.freeze({ natale: ['12-20', '01-06'], sciarpa_natale: ['12-20', '01-06'], capodanno: ['12-27', '01-06'] });
  const romeMonthDay = (at) => {
    const t = at ? new Date(at) : new Date();
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', month: '2-digit', day: '2-digit' }).format(t).replace('/', '-'); } catch (_) { return `${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }
  };
  function lookInSeason(item, at) {
    const s = LOOK_SEASON[item];
    if (!s) return true;
    const md = romeMonthDay(at);
    return s[0] <= s[1] ? md >= s[0] && md <= s[1] : md >= s[0] || md <= s[1];
  }
  // The Sintonia level of each accessory: the wardrobe sits on the one ladder,
  // a reward per level (il grande bilanciamento, 28/11/2026), the same the
  // server checks (migration 20261128104932_bilanciamento_v1), and the real moments.
  const LOOK_LEVELS = Object.freeze({ occhiali: 2, cappello: 4, fiocco: 7, sciarpina: 9, sole: 12, gala: 14, cuffie: 17, coroncina: 20, corona: 25 });
  const LOOK_MOMENTS = Object.freeze({ macchinetta: 'il primo Ricordo', cento: '100 giorni in US', festa: 'il primo anno in US' });
  // Where things sit on each shape: the top of the head [x, y, half width] and the sides [left, right, y].
  const ANCHOR = Object.freeze({ palla: { head: [50, 26, 19], ears: [12, 88, 56] }, quadrato: { head: [50, 25, 19], ears: [14, 86, 54] }, triangolo: { head: [50, 21, 11], ears: [23, 77, 60] }, goccia: { head: [50, 21, 10], ears: [16, 84, 60] }, nuvola: { head: [56, 22, 15], ears: [12, 88, 60] } });
  // The scarf clips to the body of its shape. The five clips live once in a
  // tiny svg that is always rendered: a clip defined inside a character broke
  // every scarf of that shape when the first character sat in a hidden part of
  // the page (a hidden clipPath is not applied).
  function scarfClips() {
    const d = typeof document !== 'undefined' ? document : null;
    if (!d?.body || d.getElementById('usScarfClips')) return;
    const holder = d.createElementNS?.('http://www.w3.org/2000/svg', 'svg');
    if (!holder) return;
    holder.id = 'usScarfClips';
    holder.setAttribute('width', '0'); holder.setAttribute('height', '0'); holder.setAttribute('aria-hidden', 'true'); holder.setAttribute('focusable', 'false');
    holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    holder.innerHTML = '<defs>' + Object.keys(SHAPES).map((k) => `<clipPath id="usc-${k}"><path d="${SHAPES[k].body}"/></clipPath>`).join('') + '</defs>';
    d.body.appendChild(holder);
  }
  // Premi, fase 4 (25/11/2026): a four-point sparkle for the precious accessories.
  const spark = (sx, sy, r, cls, fill = '#fff') => `<path class="${cls}" d="M${sx} ${sy - r} L${sx + r * 0.28} ${sy - r * 0.28} L${sx + r} ${sy} L${sx + r * 0.28} ${sy + r * 0.28} L${sx} ${sy + r} L${sx - r * 0.28} ${sy + r * 0.28} L${sx - r} ${sy} L${sx - r * 0.28} ${sy - r * 0.28} Z" fill="${fill}"/>`;
  const lp = (p, fill, sw = 2.6) => `<path d="${p}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
  function lookSvg(item, shape) {
    const s = SHAPES[shape], an = ANCHOR[shape];
    if (!s || !an) return '';
    const [x, y, w0] = an.head, [l, r, ey] = an.ears, [a, b] = s.ex, fy = s.ey, neck = s.ey + 21;
    switch (item) {
      case 'cappello': return lp(`M${x - w0 - 3} ${y + 3} Q${x - w0 - 3} ${y - 19} ${x} ${y - 21} Q${x + w0 + 3} ${y - 19} ${x + w0 + 3} ${y + 3} Z`, '#F7B58E') + lp(`M${x - w0 - 5} ${y - 1} H${x + w0 + 5} Q${x + w0 + 8} ${y + 3} ${x + w0 + 5} ${y + 7} H${x - w0 - 5} Q${x - w0 - 8} ${y + 3} ${x - w0 - 5} ${y - 1} Z`, '#E8875C') + lp(ell(x, y - 24, 5.5, 5.5), '#FFF4E6');
      case 'fiocco': { const fx = x + w0 * 0.85, f = y + 3; return lp(`M${fx} ${f} L${fx - 13} ${f - 10} Q${fx - 17} ${f} ${fx - 13} ${f + 10} Z`, '#FF5A7A') + lp(`M${fx} ${f} L${fx + 13} ${f - 10} Q${fx + 17} ${f} ${fx + 13} ${f + 10} Z`, '#FF5A7A') + lp(ell(fx, f, 4.2, 4.2), '#FF8DA2'); }
      case 'cuffie': { const top = y - 9, band = `M${l + 1} ${ey - 6} C${l - 2} ${top - 4} ${r + 2} ${top - 4} ${r - 1} ${ey - 6}`; const note = (nx, ny, c) => `<g class="us-acc-note${c}"><path d="M${nx} ${ny} v-11 l7 -2 v10" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/><path d="${ell(nx - 2, ny, 2.6, 2.1)} ${ell(nx + 5, ny - 2, 2.6, 2.1)}" fill="${INK}"/></g>`; return `<path d="${band}" fill="none" stroke="${INK}" stroke-width="7.5" stroke-linecap="round"/><path d="${band}" fill="none" stroke="#3A3446" stroke-width="3.6" stroke-linecap="round"/>` + lp(`M${l - 7} ${ey - 10} h12 v22 h-12 q-4 -11 0 -22 Z`, '#6FD6C8') + lp(`M${r + 7} ${ey - 10} h-12 v22 h12 q4 -11 0 -22 Z`, '#6FD6C8') + note(r + 10, ey - 12, '') + note(r + 14, ey - 4, ' n2'); }
      case 'corona': { const k = Math.max(w0, 14) + 2; return lp(`M${x - k} ${y + 4} L${x - k - 2} ${y - 16} L${x - k / 2} ${y - 6} L${x} ${y - 22} L${x + k / 2} ${y - 6} L${x + k + 2} ${y - 16} L${x + k} ${y + 4} Z`, '#F3D27A') + `<path d="M${x - k + 2} ${y} H${x + k - 2}" stroke="#D9A93F" stroke-width="2.4"/>` + lp(ell(x, y - 4, 3.2, 3.2), '#FF5A7A', 1.6) + lp(ell(x - k / 2 - 1, y - 1, 2.5, 2.5), '#6F9BFF', 1.4) + lp(ell(x + k / 2 + 1, y - 1, 2.5, 2.5), '#6F9BFF', 1.4) + [ell(x - k - 2, y - 16, 2, 2), ell(x, y - 22, 2.2, 2.2), ell(x + k + 2, y - 16, 2, 2)].map((d) => lp(d, '#FFF4C8', 1.2)).join('') + spark(x, y - 4, 6, 'us-acc-gem') + spark(x - k / 2 - 1, y - 1, 5, 'us-acc-gem g2') + spark(x + k / 2 + 1, y - 1, 5, 'us-acc-gem g3'); }
      case 'coroncina': { const k = w0 + 6, pts = [-1, -0.5, 0, 0.5, 1].map((t) => [x + t * k, y + 2 - (1 - t * t) * 8]), cols = ['#FF9FB5', '#FFE07A', '#FFFFFF', '#FFE07A', '#FF9FB5']; const flower = (fx, fy2, c, rr) => [0, 1, 2, 3, 4].map((i) => { const an = (i * 72 - 90) * Math.PI / 180; return `<path d="${ell(fx + Math.cos(an) * rr * 0.62, fy2 + Math.sin(an) * rr * 0.62, rr * 0.5, rr * 0.5)}" fill="${c}" stroke="${INK}" stroke-width="1.4"/>`; }).join('') + `<path d="${ell(fx, fy2, rr * 0.34, rr * 0.34)}" fill="#F2B33D" stroke="${INK}" stroke-width="1.2"/>`; return `<g class="us-acc-sway" style="transform-origin:${x}px ${y + 14}px"><path d="M${pts[0][0]} ${pts[0][1]} Q${x} ${y - 11} ${pts[4][0]} ${pts[4][1]}" fill="none" stroke="#5E9E6E" stroke-width="3.2" stroke-linecap="round"/>` + [[-0.75, 1], [0.25, -1], [0.8, 1]].map(([t, sg]) => `<path d="M${x + t * k} ${y - 3 - (1 - t * t) * 6} q${4 * sg} -6 ${9 * sg} -3 q${-4 * sg} 5 ${-9 * sg} 3 Z" fill="#7DBE86" stroke="${INK}" stroke-width="1.2"/>`).join('') + pts.map(([px, py], i) => flower(px, py, cols[i], i === 2 ? 7.5 : 6.5)).join('') + '</g>'; }
      case 'festa': { const k = Math.max(w0 * 0.75, 9); return `<g transform="rotate(-12 ${x} ${y})">` + lp(`M${x - k} ${y + 3} L${x} ${y - 25} L${x + k} ${y + 3} Z`, '#A98BFF') + `<path d="M${x - k * 0.62} ${y - 6} L${x + k * 0.35} ${y - 2} M${x - k * 0.3} ${y - 15} L${x + k * 0.15} ${y - 13}" stroke="#FFE07A" stroke-width="2.6" stroke-linecap="round"/>` + lp(ell(x, y - 26, 4, 4), '#FF5A7A') + '</g>'; }
      case 'cento': { const k = Math.max(w0, 13) + 3, arc = `M${x - k} ${y + 3} Q${x} ${y - 7} ${x + k} ${y + 3}`; return `<path d="${arc}" fill="none" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/><path d="${arc}" fill="none" stroke="#F3D27A" stroke-width="3" stroke-linecap="round"/>` + lp(ell(x, y - 7, 10, 8), '#FFFDF9', 2.2) + `<text x="${x}" y="${y - 4.3}" text-anchor="middle" font-family="Figtree,sans-serif" font-weight="800" font-size="8.5" fill="${INK}">100</text>`; }
      // Natale, version A of the tavola: the red tip falls to the side, white band and pompom.
      case 'natale': { const k = Math.max(w0, 12); return lp(`M${x - k - 2} ${y + 1} C${x - k} ${y - 20} ${x + 2} ${y - 30} ${x + k + 10} ${y - 20} Q${x + k + 13} ${y - 17} ${x + k + 11} ${y - 13} Q${x + k + 4} ${y - 15} ${x + k * 0.55} ${y - 12} Q${x + k + 3} ${y - 6} ${x + k + 2} ${y + 1} Z`, '#E8484A') + `<path d="M${x - k * 0.2} ${y - 18} Q${x + k * 0.5} ${y - 19} ${x + k + 6} ${y - 17}" fill="none" stroke="#C23A3E" stroke-width="2" stroke-linecap="round"/>` + lp(`M${x - k - 5} ${y - 3} Q${x} ${y - 8} ${x + k + 5} ${y - 3} Q${x + k + 9} ${y + 2} ${x + k + 5} ${y + 7} Q${x} ${y + 3} ${x - k - 5} ${y + 7} Q${x - k - 9} ${y + 2} ${x - k - 5} ${y - 3} Z`, '#FFFDF9') + lp(ell(x + k + 12, y - 15, 5.5, 5.5), '#FFFDF9'); }
      // Capodanno (tavola «Le feste», versione A «Mezzanotte», 02/12/2026): a blue-night
      // cone with gold stars, a gold fringe and a tinsel pompom; the sparkles only where it is big.
      case 'capodanno': {
        const k = Math.max(w0 * 0.85, 11), t = y - 30;
        const fringe = [-3, -2, -1, 0, 1, 2, 3].map((i) => { const u = i / 3; return `M${x + u * (k + 1)} ${y + 7.5 + (1 - u * u) * 2.4} l${u * 0.6} 3`; }).join(' ');
        const cols = ['#FFE07A', '#FFFFFF', '#FFE07A', '#FF9FB5', '#FFE07A', '#FFFFFF', '#FFE07A'];
        const strands = cols.map((c, i) => { const an = (-90 + (i - 3) * 30) * Math.PI / 180, len = i % 2 ? 6 : 7.5; return [`M${x} ${t - 1} L${x + Math.cos(an) * len} ${t - 1 + Math.sin(an) * len}`, c]; });
        return `<g transform="rotate(-12 ${x} ${y})">`
          + lp(`M${x - k} ${y + 3} Q${x - k * 0.45} ${y - 12} ${x} ${t} Q${x + k * 0.45} ${y - 12} ${x + k} ${y + 3} Z`, '#3A3392')
          + `<path d="M${x - k * 0.55} ${y - 1} Q${x - k * 0.3} ${y - 13} ${x - 1.5} ${t + 5}" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="2.2" stroke-linecap="round"/>`
          + [[-0.38, -5, 3.6], [0.34, -11, 3.1], [-0.08, -18, 2.8]].map(([u, dy, rr]) => spark(x + u * k, y + dy, rr, 'us-acc-star', '#FFE07A')).join('')
          + `<path d="${ell(x + k * 0.1, y - 3, 1.1, 1.1)} ${ell(x - k * 0.25, y - 12, 1, 1)} ${ell(x + k * 0.22, y - 19, 0.9, 0.9)}" fill="#FFE07A"/>`
          + lp(`M${x - k - 2} ${y} Q${x} ${y + 5} ${x + k + 2} ${y} L${x + k + 2.5} ${y + 5} Q${x} ${y + 10} ${x - k - 2.5} ${y + 5} Z`, '#F3D27A', 2.2)
          + `<path d="${fringe}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`
          + strands.map(([dd]) => `<path d="${dd}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`).join('')
          + strands.map(([dd, c]) => `<path d="${dd}" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`).join('')
          + lp(ell(x, t - 1, 3.2, 3.2), '#FFE07A', 1.6)
          + spark(x + 5, t - 7, 4.5, 'us-acc-gem') + spark(x - 6, t - 4, 3.5, 'us-acc-gem g2')
          + '</g>';
      }
      case 'occhiali': return lp(`${ell(a, fy, 10, 9)} ${ell(b, fy, 10, 9)}`, 'rgba(190,225,255,.3)', 2.8) + `<path d="M${a + 10} ${fy - 1} Q50 ${fy - 5} ${b - 10} ${fy - 1}" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/><path d="M${a - 5} ${fy - 3} l4 -3 M${b - 5} ${fy - 3} l4 -3" stroke="rgba(255,255,255,.85)" stroke-width="1.8" stroke-linecap="round"/>`;
      case 'sole': return lp(`M${a - 10} ${fy - 6} H${a + 9} Q${a + 9} ${fy + 8} ${a - 1} ${fy + 8} Q${a - 10} ${fy + 8} ${a - 10} ${fy - 6} Z M${b - 9} ${fy - 6} H${b + 10} Q${b + 10} ${fy + 8} ${b + 1} ${fy + 8} Q${b - 9} ${fy + 8} ${b - 9} ${fy - 6} Z M${a + 9} ${fy - 3} H${b - 9}`, '#231E2C') + `<path d="M${a - 6} ${fy - 2} l4 -2.5 M${b - 5} ${fy - 2} l4 -2.5" stroke="rgba(255,255,255,.7)" stroke-width="1.6" stroke-linecap="round"/>`;
      case 'sciarpina': { scarfClips(); const id = `usc-${shape}`; return `<g clip-path="url(#${id})"><path d="M0 ${neck - 7} Q50 ${neck + 3} 110 ${neck - 7} V${neck + 5} Q50 ${neck + 15} 0 ${neck + 5} Z" fill="#E8604C" stroke="${INK}" stroke-width="2.4"/><path d="M6 ${neck} Q50 ${neck + 9} 104 ${neck}" fill="none" stroke="#FFE07A" stroke-width="2.2" stroke-dasharray="5 5"/></g>` + lp(`M60 ${neck + 4} q6 2 8 9 l-3 14 q-4 2 -7 0 l1 -13 Z`, '#E8604C', 2.2) + lp(`M57 ${neck + 5} q-2 7 -8 18 q3 3 7 1 l5 -16 Z`, '#D9503D', 2.2) + lp(ell(59, neck + 4, 5, 4), '#F07A62', 2.2); }
      // The knitted scarf of Natale (tavola, the second scarf): a thick ribbed band
      // clipped to the body, a white stripe, a knot and two striped tails with fringe.
      case 'sciarpa_natale': {
        scarfClips();
        const n = fy + 18, kx = 62, ky = n + 3, RED = '#E8484A', DARK = '#C23A3E', WHITE = '#FFFDF9';
        const ribs = Array.from({ length: 13 }, (_, i) => { const rx = 4 + i * 8; return `M${rx} ${n - 6 + 9 * (1 - ((rx - 50) / 55) ** 2)} v11`; }).join(' ');
        const fringe = (x1, y1, x2, y2) => `<path d="${[0, 1, 2, 3].map((i) => `M${x1 + (x2 - x1) * i / 3} ${y1 + (y2 - y1) * i / 3} l0.6 4`).join('')}" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`;
        return `<g clip-path="url(#usc-${shape})">${lp(`M0 ${n - 7} Q50 ${n + 3} 110 ${n - 7} V${n + 5} Q50 ${n + 15} 0 ${n + 5} Z`, RED, 2.4)}<path d="${ribs}" stroke="${DARK}" stroke-width="1.6" stroke-linecap="round" opacity=".8"/><path d="M0 ${n - 1} Q50 ${n + 9} 110 ${n - 1}" fill="none" stroke="${WHITE}" stroke-width="3"/></g>`
          + lp(`M${kx + 3} ${ky + 1} Q${kx + 8} ${ky + 7} ${kx + 11} ${ky + 14} L${kx + 19} ${ky + 11} Q${kx + 14} ${ky + 5} ${kx + 9} ${ky - 1} Z`, RED, 2.4) + `<path d="M${kx + 8} ${ky + 6} l6 -3.5 M${kx + 10} ${ky + 10} l6 -3.5" stroke="${WHITE}" stroke-width="2.2" stroke-linecap="round"/>` + fringe(kx + 11, ky + 14, kx + 19, ky + 11)
          + lp(`M${kx - 3} ${ky + 2} Q${kx - 6} ${ky + 7} ${kx - 4} ${ky + 14} L${kx + 5} ${ky + 15} Q${kx + 4} ${ky + 7} ${kx + 5} ${ky + 3} Z`, RED, 2.4) + `<path d="M${kx - 5} ${ky + 7} h9 M${kx - 5} ${ky + 11} h9" stroke="${WHITE}" stroke-width="2.2" stroke-linecap="round"/>` + fringe(kx - 4, ky + 15, kx + 5, ky + 15)
          + lp(ell(kx, ky + 1, 6, 5), DARK, 2.4);
      }
      case 'gala': { const g = neck + 2; return lp(`M38 ${g - 6} L50 ${g + 4} L44 ${g + 10} Z`, '#FFFDF9', 2) + lp(`M62 ${g - 6} L50 ${g + 4} L56 ${g + 10} Z`, '#FFFDF9', 2) + lp(`M50 ${g + 2} L33 ${g - 8} Q30 ${g + 2} 33 ${g + 12} Z M50 ${g + 2} L67 ${g - 8} Q70 ${g + 2} 67 ${g + 12} Z`, '#2B2433', 2.4) + lp(ell(50, g + 2, 4.6, 4.2), '#4A3F57', 2.2) + `<path d="M36 ${g - 3} l5 3" stroke="rgba(255,255,255,.55)" stroke-width="1.6" stroke-linecap="round"/>` + spark(66, g - 8, 5, 'us-acc-glint'); }
      case 'macchinetta': { const m = neck - 2; return `<path d="M42 ${m - 4} L${l + 10} ${fy + 12} M58 ${m - 4} L${r - 10} ${fy + 12}" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>` + lp(`M39 ${m - 6} H61 Q63 ${m - 6} 63 ${m - 4} V${m + 8} Q63 ${m + 10} 61 ${m + 10} H39 Q37 ${m + 10} 37 ${m + 8} V${m - 4} Q37 ${m - 6} 39 ${m - 6} Z`, '#FFFDF9', 2.2) + lp(ell(50, m + 2, 4.6, 4.6), '#3A3446', 1.8) + lp(ell(58, m - 2.5, 1.6, 1.6), '#FF5A7A', 1); }
      default: return '';
    }
  }

  // Come stai che conta (founder, 27/11/2026, D8): what you hold or wear while
  // your Come stai says so. The same steps are in UsCharacterShapes.java and
  // .swift (thingOf, thing), so the widgets draw them too. Never while asleep.
  const THING = Object.freeze({ lavoro: 'valigetta', studio: 'libro', palestra: 'fascia', viaggio: 'valigia', tavola: 'forchetta', malato: 'termometro' });
  const ink = (p, sw, c = INK) => `<path d="${p}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
  function thingSvg(thing, shape) {
    const s = SHAPES[shape], an = ANCHOR[shape];
    if (!s || !an) return '';
    const y = s.ey, r = an.ears[1];
    switch (thing) {
      case 'valigetta': return ink('M5 72 V68 Q5 65 8 65 H12 Q15 65 15 68 V72', 2.6) + lp('M-3 75 Q-3 72 0 72 H20 Q23 72 23 75 V89 Q23 92 20 92 H0 Q-3 92 -3 89 Z', '#9B6A43', 2.4) + ink('M-3 79 H23', 1.8) + lp('M8 76.5 H12 V81.5 H8 Z', '#F3D27A', 1.2);
      case 'valigia': return ink('M4 66 V56 H12 V66', 2.6) + lp('M-4 69 Q-4 66 -1 66 H17 Q20 66 20 69 V91 Q20 94 17 94 H-1 Q-4 94 -4 91 Z', '#F3A64B', 2.4) + ink('M2 69 V91 M14 69 V91', 2.2, '#D9822B') + lp(`${ell(1, 96.5, 2.4, 2.4)} ${ell(15, 96.5, 2.4, 2.4)}`, '#3A3446', 1.4);
      case 'libro': return `<g transform="rotate(-12 9 83)">${lp('M-3 70 H19 Q22 70 22 73 V93 Q22 96 19 96 H-3 Z', '#A98BFF', 2.4)}${ink('M0 93 H19', 2.6, '#FFFDF9')}${ink('M3 76 H15 M3 81 H12', 2, '#FFFDF9')}</g>`;
      case 'forchetta': return lp('M5 66 H11 V93 Q11 96 8 96 Q5 96 5 93 Z', '#D7DCE3', 2.2) + ink('M2 49 V60 M8 49 V60 M14 49 V60 M2 58 Q2 66 8 66 Q14 66 14 58', 4.4) + ink('M2 49 V60 M8 49 V60 M14 49 V60 M2 58 Q2 66 8 66 Q14 66 14 58', 2, '#D7DCE3');
      case 'fascia': {
        scarfClips();
        const y0 = y - 18;
        return `<g clip-path="url(#usc-${shape})"><path d="M0 ${y0} Q50 ${y0 - 4} 110 ${y0} V${y0 + 7} Q50 ${y0 + 3} 0 ${y0 + 7} Z" fill="#FF5A7A" stroke="${INK}" stroke-width="2.2"/><path d="M0 ${y0 + 3.5} Q50 ${y0 - 0.5} 110 ${y0 + 3.5}" fill="none" stroke="#FFFFFF" stroke-width="1.6"/></g>`
          + lp(`M${r - 7} ${y0 + 3} l9 -6 l2 7 Z`, '#FF5A7A', 1.8) + lp(`M${r - 7} ${y0 + 4} l10 3 l-4 6 Z`, '#FF5A7A', 1.8);
      }
      case 'termometro': return ink(`M53 ${y + 12} L68 ${y + 5}`, 5.4) + ink(`M53 ${y + 12} L68 ${y + 5}`, 3, '#FFFFFF') + ink(`M53 ${y + 12} L59 ${y + 9.2}`, 3, '#E8484A') + lp(ell(53, y + 12, 2.6, 2.6), '#E8484A', 1.4);
      default: return '';
    }
  }

  // ---------------------------------------------------------------- who is who
  const profiles = () => {
    try { return w?.UsCoupleContext?.snapshot?.()?.profiles || []; } catch (_) { return []; }
  };
  // Who created the space and waits is in no couple the app has read yet (usProfile, the couple's
  // profiles): the first run says who they are (onboarding.js), or their own avatar, just built,
  // stayed «Lui» until the other one came in (22/12/2026). The couple's profiles always win.
  let alone = null;
  function aspetta(profile) {
    if (profile === undefined) return alone;
    const same = profile?.id && profile.id === alone?.id;
    alone = profile?.id ? { ...profile, ...(same && !profile.character_avatar && alone.character_avatar ? { character_avatar: alone.character_avatar } : {}) } : null;
    return alone;
  }
  const profileOf = (role) => profiles().find((p) => p?.role === role) || (alone?.role === role ? alone : null);
  const roleOf = (profile) => (profile?.role === 'beatrice' ? 'beatrice' : 'francesco');
  function myRole() { return roleOf(w?.usProfile || alone); }
  function shapeOf(role) {
    const own = profileOf(role)?.character_shape;
    return SHAPES[own] ? own : (role === 'beatrice' ? 'quadrato' : 'palla');
  }
  function lookOf(role) {
    const p = profileOf(role);
    const worn = (list, item) => (list.includes(item) && lookInSeason(item) ? item : null);
    return { head: worn(LOOK_HEAD, p?.character_head), face: worn(LOOK_FACE, p?.character_face) };
  }
  // The person's colour: the token their role paints (person-colors.js puts a
  // chosen colour on it), and its name from the palette.
  const colorVar = (role) => (role === 'beatrice' ? 'var(--us-lilla)' : 'var(--us-rosa)');
  function colorName(role) {
    const colors = w?.UsPersonColors;
    const id = colors?.idOf?.(profileOf(role)?.person_color) || (role === 'beatrice' ? 'lilla' : 'rosa');
    return colors?.NAMES?.[id] || (id === 'lilla' ? 'Lilla' : 'Rosa');
  }
  // How you are, from Come stai (twelve hours; nothing when not said).
  const FACE = Object.freeze({ dorme: 'dorme', occhiolino: 'felice', felice: 'felice', festa: 'innamorato', innamorato: 'innamorato', giu: 'giu', malato: 'giu', stanco: 'stanco', nervoso: 'teso', lavoro: 'felice', studio: 'felice', palestra: 'felice', viaggio: 'felice', tavola: 'felice' });
  function moodOf(role) {
    let st;
    try { st = w?.UsMemberStatus?.faces?.() || w?.UsMemberStatus?.widgetState?.(); } catch (_) { st = null; }
    const pick = role === myRole() ? st?.me : st?.partner;
    return { status: pick?.status || '', form: pick?.form || '' };
  }

  // ---------------------------------------------------------------- le reazioni
  // Personaggi (founder, 20/11/2026, D9; redesign definitivo D9): a few clear
  // reactions over the face of Come stai, only for things you do for each
  // other. The day of your mesiversario or anniversary, or of 100, 200… days
  // together (it was a card on Oggi until fase 5, D9): festa, both. A Ti penso
  // received in the last 3 hours: heart eyes, mine. The other answered today's
  // question and I have not yet: their character waves. From 22 to 6: sleepy.
  const REACTION_HOURS = 3;
  function reactionOf(role, now = new Date()) {
    let started = '';
    try { started = String(w?.UsCoupleContext?.snapshot?.()?.couple?.started_on || ''); } catch (_) { started = ''; }
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(started);
    if (m) {
      const yy = now.getFullYear(), mo = now.getMonth() + 1, day = now.getDate();
      const lastDay = new Date(yy, mo, 0).getDate();
      if (day === Math.min(+m[3], lastDay) && yy * 12 + mo > +m[1] * 12 + +m[2]) return 'festa';
      const iso = `${yy}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (w?.UsCalendarDomain?.daysMilestoneOn?.(started, iso)) return 'festa';
    }
    const mine = role === myRole();
    if (mine) {
      const at = Date.parse(w?.usThinkLastReceivedAt || '');
      if (Number.isFinite(at) && now.getTime() - at >= 0 && now.getTime() - at < REACTION_HOURS * 3600e3) return 'cuore';
      // Come stai che conta (D7/D16): the other person answered my Come stai.
      let reply = null;
      try { reply = w?.UsMemberStatus?.replyToMe?.({ now: now.getTime() }) || null; } catch (_) { reply = null; }
      const got = Date.parse(reply?.at || '');
      if (reply && Number.isFinite(got) && now.getTime() - got < REACTION_HOURS * 3600e3) return reply.gesture === 'festa' ? 'festa' : reply.gesture === 'cuore' ? 'cuore' : 'coccola';
    } else {
      const st = w?.todayState;
      if (w?.todayQuestion?.id && st?.partner_has_answer && st?.my_answer == null) return 'saluta';
    }
    const h = now.getHours();
    return h >= 22 || h < 6 ? 'sera' : '';
  }
  function reactionBack(reaction, shape, color) {
    const an = ANCHOR[shape];
    if (reaction === 'festa') return [[6, 30, '#FF5A7A', 20], [94, 26, '#6F9BFF', -25], [2, 70, '#F3D27A', 40], [98, 66, '#8FD49B', -10], [20, 12, '#A98BFF', 15], [82, 10, '#FF9F6E', -30]].map(([cx, cy, cc, r]) => `<rect class="us-char-confetto" x="${cx - 3}" y="${cy - 1.6}" width="6" height="3.2" rx="1" fill="${cc}" transform="rotate(${r} ${cx} ${cy})"/>`).join('');
    if (reaction === 'saluta' && an) { const [, er, ey] = an.ears, arm = `M${er - 3} ${ey + 14} Q${er + 8} ${ey + 6} ${er + 11} ${ey - 6}`; return `<g class="us-char-wave"><path d="${arm}" fill="none" stroke="${INK}" stroke-width="8.5" stroke-linecap="round"/><path d="${arm}" fill="none" style="stroke:${color}" stroke-width="4.2" stroke-linecap="round"/><path d="${ell(er + 12, ey - 9, 6, 6)}" style="fill:${color}" stroke="${INK}" stroke-width="2.8"/></g>`; }
    return '';
  }
  function reactionFront(reaction, shape) {
    const s = SHAPES[shape];
    // A little heart by the head: someone answered your Come stai with a hug, a «Forza!»…
    if (reaction === 'coccola' && s && ANCHOR[shape]) { const [hx, hy] = ANCHOR[shape].head, x = hx + 24, y = hy + 2; return `<path class="us-char-coccola" d="M${x} ${y + 6} C${x - 9} ${y} ${x - 6} ${y - 8} ${x} ${y - 3} C${x + 6} ${y - 8} ${x + 9} ${y} ${x} ${y + 6} Z" fill="#FF7C96" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`; }
    if (reaction !== 'cuore' || !s) return '';
    const [a, b] = s.ex, y = s.ey;
    const heart = (x) => `M${x} ${y + 5} C${x - 9} ${y - 1} ${x - 6} ${y - 9} ${x} ${y - 4} C${x + 6} ${y - 9} ${x + 9} ${y - 1} ${x} ${y + 5} Z`;
    return lp(`${heart(a)} ${heart(b)}`, '#FF4F6F', 1.8);
  }

  // ---------------------------------------------------------------- gli avatar
  // Gli avatar al posto dei personaggi (founder, grill del 10/12/2026, tavola
  // «Avatar di US»; «sostituisci ovunque», 11/12/2026). The same character()
  // every screen already calls now draws the person's avatar (avatar.js): a
  // chibi head with their face, skin, hair and earrings (profiles.character_avatar),
  // the outfit of the wardrobe (character_head/face) and the face of the moment
  // (Come stai, the reactions). The shapes stay only as the fallback without avatar.js.
  const AV = (() => {
    if (w?.UsAvatar) return w.UsAvatar;
    try { return typeof require === 'function' ? require('./avatar.js') : null; } catch (_) { return null; }
  })();
  // The starting avatar of each role, until the person builds their own (the editor opens once).
  const AVATAR_START = Object.freeze({
    francesco: Object.freeze({ face: 'lui_tranquillo', hair: 'corti_lui', hairColor: 'castano', skin: 'latte' }),
    beatrice: Object.freeze({ face: 'lei_dolce', hair: 'mossi', hairColor: 'castano', skin: 'latte' })
  });
  const AVATAR_KEYS = ['face', 'hair', 'hairColor', 'skin', 'earrings'];
  function avatarValid(a) {
    if (!AV || !a || typeof a !== 'object') return false;
    const faces = [...AV.FACES.lei, ...AV.FACES.lui].map((f) => f.id), hairs = [...AV.HAIRS.lei, ...AV.HAIRS.lui].map((h) => h.id);
    return faces.includes(a.face) && hairs.includes(a.hair) && Boolean(AV.HAIR_COLORS[a.hairColor]) && Boolean(AV.SKINS[a.skin])
      && (a.earrings == null || Boolean(AV.EARRINGS[a.earrings]));
  }
  const avatarClean = (a) => Object.fromEntries(AVATAR_KEYS.filter((k) => a[k] != null).map((k) => [k, a[k]]));
  function avatarOf(role) {
    const own = profileOf(role)?.character_avatar;
    return avatarValid(own) ? avatarClean(own) : { ...(AVATAR_START[role] || AVATAR_START.francesco) };
  }
  // Did this person build their avatar? (the editor opens once for whoever has not)
  const hasAvatar = (role) => avatarValid(profileOf(role)?.character_avatar);
  // Il personaggio da sbloccare (founder, 22/12/2026, tavola «Il primo giorno»): whoever has not
  // built their avatar is a neutral head with a «?», in their colour, never a face chosen for
  // them. Only where the server has avatars; a profile not read yet keeps the usual drawing.
  const locked = (role) => { const p = AV && role ? profileOf(role) : null; return Boolean(p && 'character_avatar' in p && !avatarValid(p.character_avatar)); };
  const blend = (hex, base, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * t + parseInt(base.slice(i, i + 2), 16) * (1 - t)).toString(16).padStart(2, '0')).join('');
  const LOCKED_HEAD = 'M60 14C92 14 107 34 107 60C107 86 87 101 60 101C33 101 13 86 13 60C13 34 28 14 60 14Z';
  const LOCKED_HAIR = 'M58 10C60 4 66 1 72 4C69 6 68 8 69 11C97 14 113 34 110 66C109 72 104 74 102 69C99 62 97 57 92 53C84 53 74 49 68 41C60 50 44 56 29 55C24 59 21 64 18 70C16 74 11 72 10 66C7 33 27 11 58 10Z';
  // The «?» is Fraunces' own, as a shape: drawn as an image an SVG has no fonts of the page.
  const LOCKED_ASK = 'M57.2 78.8 57.5 81.2Q57.7 81.8 58.1 82.2Q58.4 82.5 59.1 82.5Q59.7 82.5 60.1 82.2Q60.4 81.8 60.7 81.1L61 78.9Q61.1 78.4 61.3 78.1Q61.4 77.8 62 77.7L62.8 77.4Q66 76.6 67.3 74.9Q68.7 73.2 68.7 70.6Q68.7 67.4 66.5 65.7Q64.3 64 60.1 64Q57.6 64 55.6 64.9Q53.7 65.8 52.6 67.2Q51.4 68.6 51.4 70.3Q51.4 71.7 52.2 72.5Q52.9 73.2 54.1 73.2Q55.6 73.2 56.3 72.4Q57.1 71.5 57.1 70V68.8Q57.1 67.7 57.8 67Q58.4 66.4 59.8 66.4Q61.1 66.4 62 67.4Q62.8 68.3 62.8 70.2Q62.8 72 62.2 73.3Q61.5 74.5 59.8 75.4L58.6 76.1Q57.7 76.6 57.3 77.3Q57 77.9 57.2 78.8ZM58.9 91.4Q58 91.4 57.3 90.9Q56.5 90.5 56.1 89.7Q55.7 89 55.7 88.1Q55.7 87.2 56.1 86.4Q56.5 85.7 57.3 85.2Q58 84.8 58.9 84.8Q59.8 84.8 60.6 85.2Q61.3 85.7 61.7 86.4Q62.2 87.2 62.2 88.1Q62.2 89 61.7 89.7Q61.3 90.5 60.6 90.9Q59.8 91.4 58.9 91.4Z';
  // color: a CSS colour or a hex; none for the person who has not arrived (neutral).
  function mistero(size = 56, { color = '', role = '', label = '', className = '' } = {}) {
    const c = color ? colorHex(color, role) : '';
    const [hair, face, ask] = c ? [blend(c, '#7a6a72', .62), blend(c, '#f0f0f5', .25), blend(c, '#3c162d', .4)] : ['#b0a194', '#e2d7c9', '#6f6058'];
    return `<svg class="us-char us-avatar us-mistero${className ? ` ${esc(className)}` : ''}" xmlns="http://www.w3.org/2000/svg"${role ? ` data-chi="${role}"` : ''} viewBox="${AV_BOX.join(' ')}" overflow="visible" style="--av-size:${size}px;--av-below:0px" width="${size}" height="${Math.round(size * AV_BOX[3] / AV_BOX[2])}"${label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true"'} focusable="false">`
      + `<g stroke="none" transform="translate(4 20.5) scale(1.6)"><path d="${LOCKED_HEAD}" fill="${face}"/><path d="${LOCKED_HAIR}" fill="${hair}"/><path d="${LOCKED_ASK}" fill="${ask}"/></g></svg>`;
  }
  // Someone who is not a member yet ({ shape } of the intro and the tour): Lui for the
  // first one, Lei for the second, as the shapes were (palla / quadrato).
  const avatarForShape = (shape) => ({ ...(shape === 'quadrato' || shape === 'goccia' ? AVATAR_START.beatrice : AVATAR_START.francesco) });
  // The person's colour as a hex (the outfit's accent is mixed from it).
  function colorHex(color, role) {
    const fallback = role === 'beatrice' ? '#A98BFF' : '#FF7C96';
    const v = String(color || '');
    if (/^#[0-9a-f]{6}$/i.test(v)) return v;
    const m = /^var\((--[\w-]+)/.exec(v);
    if (m && d?.documentElement && typeof w.getComputedStyle === 'function') {
      // Asked once per burst of drawings: every question makes the browser work out the styles
      // of the whole page again when the page has just been written (a third of the app's own
      // start, measured 13/12/2026). The answers are forgotten as soon as the burst ends.
      const k = m[1] + '|' + role;
      if (hexSeen.has(k)) return hexSeen.get(k);
      if (!hexSeen.size) Promise.resolve().then(() => hexSeen.clear());
      const got = String(w.getComputedStyle(d.documentElement).getPropertyValue(m[1]) || '').trim();
      let hex = fallback;
      const rgb = /^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(got);
      if (/^#[0-9a-f]{6}$/i.test(got)) hex = got;
      else if (rgb) hex = '#' + rgb.slice(1, 4).map((n) => (+n).toString(16).padStart(2, '0')).join('');
      hexSeen.set(k, hex);
      return hex;
    }
    return fallback;
  }
  const hexSeen = new Map();
  // The face of the moment: Come stai, then the reactions over it.
  // Come stai coi personaggi (founder, 12/12/2026, «tutte le consigliate» on the tavola): nervi tesi
  // is the angry face (the tense one read as worried), the gym the determined one, a trip and the
  // table the happy one.
  const MOOD_EXPR = Object.freeze({ dorme: 'dorme', occhiolino: 'occhiolino', felice: 'felice', festa: 'festa', innamorato: 'innamorato', giu: 'giu', malato: 'malato', stanco: 'stanco', nervoso: 'arrabbiato', palestra: 'concentrato', viaggio: 'felice', tavola: 'felice' });
  // The avatars have their own things, drawn like them (avatar.js, THINGS); the shapes and the
  // widgets keep the old ones under the same names.
  const AV_THING = Object.freeze({ valigetta: 'portatile', libro: 'libro', fascia: 'palestra', valigia: 'valigia', forchetta: 'forchettata', termometro: 'termometro' });
  const REACTION_EXPR = Object.freeze({ festa: 'festa', cuore: 'innamorato', saluta: 'felice', coccola: 'felice', sera: 'dorme' });
  // The avatar's box: the head, framed like the shapes were (108 × 100); hats and long hair overflow it.
  const AV_BOX = [10, 22, 180, 168];
  // The old drawings (confetti, the things) live in the shapes' box: the same place on the head.
  const AV_OLD = `translate(${AV_BOX[0]} ${AV_BOX[1]}) scale(${(AV_BOX[2] / 108).toFixed(4)} ${(AV_BOX[3] / 100).toFixed(4)}) translate(4 -6)`;
  // Drawn as an image (a canvas: the monthly pack, Play Us) an SVG cannot overflow its box:
  // the wider box, same proportions, keeps the hats and most of the long hair.
  const AV_WIDE = [-14, -6, 228, 211];
  const wideBox = (svg) => String(svg || '').replace(`viewBox="${AV_BOX.join(' ')}"`, `viewBox="${AV_WIDE.join(' ')}"`);
  // How far each hairstyle hangs below the box (units of 180, measured on the tavola):
  // the names under a duo keep that room (avatar-editor.css, --av-below).
  const AV_BELOW = { lisci: 54, mossi: 54, caschetto: 7, chignon: 18, coda: 60, codini: 61, frangia: 61, lunghi_lui: 22 };
  const avCache = new Map();
  let avSeq = 0;
  // The look a live head is built from (avatar-vivo.js): the avatar, its outfit and its accent.
  const liveCfg = (a, accent, head, face) => ({ ...a, color: accent, ...(head ? { headItem: head } : {}), ...(face ? { faceItem: face } : {}) });
  function liveConfig(role) {
    if (!AV || !role || locked(role)) return null;
    const worn = lookOf(role);
    return liveCfg(avatarOf(role), colorHex(colorVar(role), role), worn.head, worn.face);
  }
  function avatarSvg(a, { size = 56, expr = 'normale', look = [0, 0], color, role = '', head = null, face = null, reaction = '', thing = '', label = '', className = '', live = false } = {}) {
    const accent = colorHex(color, role);
    // Avatar vivi (12/12/2026): only the lunetta (the isola, their home) and the editor's big
    // head come alive (avatar-vivo.js, live: true); everywhere else the face stays still
    // (founder, 12/12 sera: «nelle icone mettiamo la loro faccia ferma»).
    const avThing = (thing && AV_THING[thing]) || '';
    const liveAttrs = !live ? '' : ` data-av="${esc(JSON.stringify(liveCfg(a, accent, head, face)))}"${role ? ` data-role="${role}"` : ''}${expr !== 'normale' ? ` data-expr="${esc(expr)}"` : ''}${avThing ? ` data-thing="${avThing}"` : ''}`;
    const key = JSON.stringify([a, expr, look, accent, head, face]);
    let inner = avCache.get(key);
    if (inner === undefined) {
      const full = AV.svg({ ...a, color: accent, headItem: head || undefined, faceItem: face || undefined }, { expr, look, size: 100, uid: 'UAVQ' });
      inner = full.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
      // Patch 1.7.2: the oldest drawing goes, not all of them. The editor's big avatar makes a
      // new one for every place your finger looks from: emptying the cache threw away the tiles.
      if (avCache.size >= 240) avCache.delete(avCache.keys().next().value);
      avCache.set(key, inner);
    }
    const uid = `uav${++avSeq}`;
    const back = reaction === 'festa' ? `<g transform="${AV_OLD}">${reactionBack('festa', 'palla', accent)}</g>` : '';
    const wave = reaction === 'saluta' ? `<g class="us-char-wave"><path d="M176 138 C170 126 172 112 180 108 C184 106 187 109 186 114 L185 120 C188 112 194 110 197 114 C199 117 197 122 194 127 C199 124 203 127 202 132 C201 137 194 146 186 150 C180 152 178 146 176 138 Z" fill="${(AV.SKINS[a.skin] || AV.SKINS.latte)}"/><path d="M180 140 C182 134 186 130 190 128" fill="none" stroke="rgba(120,60,60,.25)" stroke-width="2.4" stroke-linecap="round"/></g>` : '';
    const coccola = reaction === 'coccola' ? '<path class="us-char-coccola" d="M168 40 C156 32 160 20 168 27 C176 20 180 32 168 40 Z" fill="#FF7C96"/>' : '';
    const parts = avThing && AV.thing ? AV.thing({ ...a, color: accent }, avThing) : null;
    const prop = parts ? `<g class="us-char-thing" data-thing="${thing}">${parts.on}${parts.by}</g>` : '';
    const aria = label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true"';
    return `<svg class="us-char us-avatar${size >= 90 ? ' is-big' : ''}${AV_BELOW[a && a.hair] ? ' is-long' : ''}${className ? ` ${esc(className)}` : ''}" xmlns="http://www.w3.org/2000/svg"${role ? ` data-chi="${role}"` : ''}${reaction ? ` data-reaction="${reaction}"` : ''} viewBox="${AV_BOX.join(' ')}" overflow="visible" style="--av-size:${size}px;--av-below:${Math.round(size * (AV_BELOW[a && a.hair] || 0) / 180)}px" width="${size}" height="${Math.round(size * AV_BOX[3] / AV_BOX[2])}"${aria} focusable="false"${liveAttrs}>`
      + back + inner.replace(/UAVQ/g, uid) + wave + coccola + prop + '</svg>';
  }

  // who: a role ('francesco' | 'beatrice') or { shape, color } / { avatar, color } for
  // someone who is not a member yet (the intro, the tour). o.react: the reaction of
  // the moment (reactionOf); o.reaction: a given one. o.avatar: an avatar to show
  // instead of the person's (the editor's previews). o.look: where the head turns.
  function character(who, o = {}) {
    if (!AV) return shapeCharacter(who, o);
    const role = typeof who === 'string' ? who : '';
    if (!o.avatar && locked(role)) return mistero(o.size || 56, { color: o.color || colorVar(role), role, label: o.label || '', className: o.className || '' });
    const a = o.avatar && avatarValid(o.avatar) ? avatarClean(o.avatar)
      : who?.avatar && avatarValid(who.avatar) ? avatarClean(who.avatar)
        : role ? avatarOf(role) : avatarForShape(o.shape || who?.shape);
    const mood = o.mood !== undefined ? o.mood : (role ? moodOf(role).status : '');
    const asked = o.reaction !== undefined ? o.reaction : (o.react && role ? reactionOf(role) : '');
    const reaction = asked === 'sera' && mood === 'malato' ? '' : asked;
    const expr = o.expr || REACTION_EXPR[reaction] || MOOD_EXPR[mood] || 'normale';
    const thing = o.thing !== undefined ? o.thing : (expr === 'dorme' ? '' : THING[mood] || '');
    const worn = role ? lookOf(role) : { head: null, face: null };
    return avatarSvg(a, {
      size: o.size || 56, expr, look: o.look || [0, 0], color: o.color || who?.color || colorVar(role), role,
      head: o.head !== undefined ? o.head : worn.head, face: o.face !== undefined ? o.face : worn.face,
      reaction, thing, label: o.label || '', className: o.className || '', live: Boolean(o.live)
    });
  }
  function shapeCharacter(who, o = {}) {
    const role = typeof who === 'string' ? who : '';
    const shape = SHAPES[o.shape] ? o.shape : SHAPES[who?.shape] ? who.shape : shapeOf(role);
    const color = o.color || who?.color || colorVar(role);
    const s = SHAPES[shape], size = o.size || 56, [a, b] = s.ex, y = s.ey;
    const mood = o.mood !== undefined ? o.mood : (role ? moodOf(role).status : '');
    const asked = o.reaction !== undefined ? o.reaction : (o.react && role ? reactionOf(role) : '');
    // Not feeling well never falls asleep at night (D8): the face of their state stays.
    const reaction = asked === 'sera' && mood === 'malato' ? '' : asked;
    const face = reaction === 'sera' ? 'dorme' : reaction ? 'felice' : (FACE[mood] || 'felice');
    const thing = o.thing !== undefined ? o.thing : (face === 'dorme' ? '' : THING[mood] || '');
    const shut = face === 'stanco' || face === 'innamorato' || face === 'dorme';
    const open = reaction === 'cuore' || shut ? [] : [a, b];
    const big = reaction === 'cuore' || reaction === 'festa';
    const lids = shut ? `<path d="${[a, b].map((x) => face === 'dorme' ? `M${x - 5} ${y} Q${x} ${y + 4.5} ${x + 5} ${y}` : face === 'innamorato' ? `M${x - 4.5} ${y + 1} Q${x} ${y - 5} ${x + 4.5} ${y + 1}` : `M${x - 4.5} ${y} Q${x} ${y + 3.5} ${x + 4.5} ${y}`).join(' ')}" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>` : '';
    const brows = face === 'teso' ? `<path d="M${a - 6} ${y - 10} L${a + 4} ${y - 7} M${b + 6} ${y - 10} L${b - 4} ${y - 7}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>` : '';
    const mouth = big ? `M44.5 ${y + 9} Q50 ${y + 17} 55.5 ${y + 9} Z` : face === 'dorme' ? ell(50, y + 12, 2.4, 1.9) : face === 'giu' ? `M46 ${y + 14} Q50 ${y + 9.5} 54 ${y + 14}` : face === 'teso' || face === 'stanco' ? `M46.5 ${y + 11.5} H53.5` : face === 'innamorato' ? `M44.5 ${y + 9} Q50 ${y + 16.5} 55.5 ${y + 9}` : `M46 ${y + 10} Q50 ${y + 14.5} 54 ${y + 10}`;
    const label = o.label ? ` role="img" aria-label="${esc(o.label)}"` : ' aria-hidden="true"';
    const worn = role ? lookOf(role) : { head: null, face: null };
    const head = o.head !== undefined ? o.head : worn.head;
    const faceItem = o.face !== undefined ? o.face : worn.face;
    const dress = `${faceItem ? lookSvg(faceItem, shape) : ''}${head ? lookSvg(head, shape) : ''}`;
    return `<svg class="us-char${size >= 90 ? ' is-big' : ''}${o.className ? ` ${esc(o.className)}` : ''}"${reaction ? ` data-reaction="${reaction}"` : ''} viewBox="-4 6 108 100" overflow="visible" width="${size}" height="${Math.round(size * 100 / 108)}"${label} focusable="false">`
      + reactionBack(reaction, shape, color)
      + `<path d="${ell(s.feet[0], 97, 9, 5)} ${ell(s.feet[1], 97, 9, 5)}" style="fill:${color};stroke:${edge(color)}" stroke-width="2.4"/>`
      + `<path d="${s.body}" style="fill:${color};stroke:${edge(color)}" stroke-width="2.6" stroke-linejoin="round"/>`
      + `<path d="${ell(s.hl[0], s.hl[1], 8, 5)}" fill="rgba(255,255,255,.5)"/>`
      + `<path d="${ell(a - 8, y + 9, 5, 3)} ${ell(b + 8, y + 9, 5, 3)}" style="fill:${edge(color)}" opacity=".3"/>`
      + (open.length ? `<g class="us-char-eyes"><path d="${open.map((x) => ell(x, y, 4.4, 5.8)).join(' ')}" fill="${INK}"/><path d="${open.map((x) => ell(x + 1.5, y - 2.3, 1.5, 1.5)).join(' ')}" fill="#fff"/></g>` : '')
      + lids + brows
      + `<path d="${mouth}" fill="${big ? '#7A2E3A' : face === 'dorme' ? INK : 'none'}" stroke="${face === 'dorme' && !big ? 'none' : INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
      + reactionFront(reaction, shape)
      + (face === 'dorme' ? `<text x="84" y="36" font-family="Figtree,sans-serif" font-weight="800" font-size="19" fill="currentColor">z</text><text x="97" y="22" font-family="Figtree,sans-serif" font-weight="800" font-size="13" fill="currentColor">z</text>` : '')
      + (thing ? `<g class="us-char-thing" data-thing="${thing}">${thingSvg(thing, shape)}</g>` : '')
      + dress
      + '</svg>';
  }
  // The place of someone who has not arrived yet: the same shape, dashed.
  function slot(shape, size, q = true) {
    if (AV) {
      const h = Math.round(size * AV_BOX[3] / AV_BOX[2]);
      return `<svg class="us-char us-char-slot" viewBox="${AV_BOX.join(' ')}" width="${size}" height="${h}" aria-hidden="true" focusable="false"><path d="M100 40 C148 40 176 74 176 118 C176 160 144 186 100 186 C56 186 24 160 24 118 C24 74 52 40 100 40 Z" fill="rgba(247,239,233,.04)" stroke="rgba(247,239,233,.4)" stroke-width="5" stroke-dasharray="12 10"/>${q ? '<text x="100" y="140" text-anchor="middle" font-family="Figtree,sans-serif" font-weight="800" font-size="56" fill="rgba(247,239,233,.4)">?</text>' : ''}</svg>`;
    }
    const s = SHAPES[shape] || SHAPES.quadrato;
    return `<svg class="us-char us-char-slot" viewBox="-4 6 108 100" width="${size}" height="${Math.round(size * 100 / 108)}" aria-hidden="true" focusable="false"><path d="${s.body}" fill="rgba(247,239,233,.04)" stroke="rgba(247,239,233,.4)" stroke-width="3" stroke-dasharray="7 6" stroke-linejoin="round"/>${q ? `<text x="50" y="${s.ey + 12}" text-anchor="middle" font-family="Figtree,sans-serif" font-weight="800" font-size="30" fill="rgba(247,239,233,.4)">?</text>` : ''}</svg>`;
  }

  // Patch 1.7.2 (tavola approvata il 18/12/2026): three sizes for the small avatars, never below
  // 32 px: in the pills (the chip of Come stai, the daily question, the window of the angolo),
  // at the top right (the round button of the Profilo), in the cards of the pages.
  const AV_SIZE = Object.freeze({ pill: 32, isola: 36, top: 44, card: 64 });

  // ---------------------------------------------------------------- you, top right
  // The same drawing as the last one written (its ids aside) is left where it is, as the
  // wardrobe and Come stai already do. Written again, avatar-vivo takes the live head out
  // and puts it back, and a head put back starts over (bot-avatar reset: size, layers):
  // about a quarter of the island's tap on the emulator (20/12/2026).
  function put(el, html) {
    const sig = String(html).replace(/uav\d+/g, 'uav');
    if (el.__usHtml === sig && (el.childElementCount || !html)) return false;
    el.innerHTML = html;
    el.__usHtml = sig;
    return true;
  }

  // D6: your character top right on the four pages opens the Profilo, and the
  // Profilo starts with your card (character, name, shape, colour, Come stai).
  function paintMe() {
    if (!d) return;
    const role = myRole();
    const signedIn = Boolean(w.usProfile?.id);
    d.querySelectorAll('[data-us-self]').forEach((el) => {
      el.hidden = !signedIn;
      put(el, signedIn ? character(role, { size: AV_SIZE.top, react: true }) : '');
    });
    const big = d.getElementById('usProfileChar');
    if (big) put(big, signedIn ? character(role, { size: 96 }) : '');
    let identity = {};
    try { identity = w.UsIdentity?.current?.() || {}; } catch (_) { identity = {}; }
    const name = d.getElementById('usProfileName');
    if (name) name.textContent = identity.ownName || 'Tu';
    const shape = d.getElementById('usProfileShape');
    if (shape) { shape.textContent = SHAPE_NAMES[shapeOf(role)]; shape.hidden = Boolean(AV); }
    const color = d.getElementById('usProfileColor');
    if (color) color.textContent = colorName(role);
    const mood = d.getElementById('usProfileMood');
    if (mood) {
      const now = moodOf(role);
      const said = now.status ? (w.UsMemberStatus?.word?.(now.status, now.form) || '') : '';
      mood.textContent = said ? said.charAt(0).toUpperCase() + said.slice(1) : '';
      mood.hidden = !said;
    }
  }

  // ---------------------------------------------------------------- voi due, in the angolo
  // D2 and D3: the two characters, big, at the top of Il vostro angolo (they left
  // the photo of Oggi for the island, 25/11/2026). Both phones show the same two
  // in the same order: whoever created the couple, then whoever joined. Nothing
  // until the other person is in.
  function paintDuo() {
    if (!d) return;
    let identity = {};
    try { identity = w.UsIdentity?.current?.() || {}; } catch (_) { identity = {}; }
    const both = ['francesco', 'beatrice'].every((role) => profiles().some((p) => p?.role === role));
    const name = (role) => identity.nameForRole?.(role) || (role === myRole() ? 'Tu' : 'La tua persona');
    d.querySelectorAll('[data-us-duo]').forEach((el) => {
      const big = el.dataset.usDuo === 'big';
      if (!both || !w.usProfile?.id) { put(el, ''); if (!big) el.hidden = true; return; }
      el.hidden = false;
      put(el, ['francesco', 'beatrice'].map((role) => `<span class="us-duo-one">${character(role, { size: big ? 96 : 58, react: true })}${big ? `<span class="us-duo-name" translate="no">${esc(name(role))}</span>` : ''}</span>`).join(''));
    });
  }

  // ---------------------------------------------------------------- Il vostro angolo
  // D3: Sintonia is no longer a tab of Gioca. Its blocks (moved into
  // #usGiocaSintonia by noi-v2.js, painted by progression.js) live in this
  // sheet, over the page you are on. The wardrobe comes with fase 4.
  const angolo = () => d?.getElementById('usAngolo');
  // place 'look': straight to the wardrobe (Cambia look, in the Profilo).
  function openAngolo(place = '') {
    const sheet = angolo();
    if (!sheet || !w.usProfile?.couple_id) return false;
    paintDuo();
    paintWardrobeNow();
    refreshLookUnlocks().then(paintWardrobe);
    // Cambia look (Profilo) opens the Guardaroba; anything else opens Voi.
    showTab(place === 'look' ? 'look' : 'voi', { focus: false });
    setIsola(false);
    w.UsUiFoundation?.cancelSurfaceExit?.(sheet);
    sheet.setAttribute('aria-hidden', 'false');
    sheet.classList.add('open');
    // What opening the Sintonia tab loaded before: the level, its history, the collection.
    w.hydrateBond?.();
    w.hydrateResonanceHistory?.();
    w.USProgression?.hydrate?.({ showUnlocks: true, force: true });
    return true;
  }
  function closeAngolo() {
    const sheet = angolo();
    if (!sheet?.classList.contains('open')) return;
    const finish = () => { sheet.classList.remove('open'); sheet.setAttribute('aria-hidden', 'true'); };
    sheet.classList.remove('open');
    if (!w.UsUiFoundation?.exitSurface?.(sheet, finish)) finish();
  }

  // ---------------------------------------------------------------- il guardaroba
  // D4 (redesign definitivo) on the rules of 20–21/11/2026 (grill-me D6–D19):
  // one thing on the head, one on the face or at the neck, all free; unlocked
  // by the couple's Sintonia points or by a real moment. The server keeps the
  // outfit and checks the same rule (set_my_character_look, my_character_unlocks,
  // set_my_character_shape: migrations 20261115183900 and 20261120232852).
  const client = () => (typeof sb !== 'undefined' ? sb : null); // eslint-disable-line no-undef
  let lookUnlocks = null;
  const totalPoints = () => Number(w?.USProgression?.getState?.()?.total_xp) || 0;
  // Where a level starts and the couple's level: the one curve of app.js (bondLevelStart, bondLevelInfo).
  const levelStart = (level) => (typeof w?.bondLevelStart === 'function' ? w.bondLevelStart(level) : null);
  const coupleLevel = () => (typeof w?.bondLevelInfo === 'function' ? w.bondLevelInfo(totalPoints()).level : 1);
  function unlockedLook() {
    if (Array.isArray(lookUnlocks)) return new Set(lookUnlocks);
    const out = new Set();
    const level = coupleLevel();
    for (const [item, need] of Object.entries(LOOK_LEVELS)) if (level >= need) out.add(item);
    for (const item of Object.keys(LOOK_SEASON)) if (lookInSeason(item)) out.add(item);
    return out;
  }
  function refreshLookUnlocks() {
    const db = client();
    if (!db?.rpc || !w.usProfile?.couple_id) return Promise.resolve();
    return Promise.resolve(db.rpc('my_character_unlocks')).then((r) => { if (!r?.error && Array.isArray(r?.data)) lookUnlocks = r.data; }).catch(() => {});
  }
  let saving = false;
  async function saveCharacter(rpc, args) {
    const db = client();
    if (!db?.rpc || saving) return false;
    saving = true;
    try {
      const r = await db.rpc(rpc, args);
      if (r?.error) {
        w.toast?.(/locked/.test(String(r.error.message || '')) ? 'Questo non è ancora sbloccato' : 'Non riesco a salvarlo, riprova');
        return false;
      }
      if (Array.isArray(r?.data?.unlocked)) lookUnlocks = r.data.unlocked;
      await Promise.resolve(w.UsCoupleContext?.hydrate?.()).catch(() => {});
      w.UsFeedback?.selection?.();
      return true;
    } catch (_) {
      w.toast?.('Non riesco a salvarlo, riprova');
      return false;
    } finally {
      saving = false;
      paintAll();
    }
  }
  // The avatar editor saves here (avatar-editor.js): the avatar, then the outfit if it
  // changed. Only my own profile; the server checks both (set_my_avatar, set_my_character_look).
  async function saveAvatar(avatar, look) {
    const db = client();
    if (!db?.rpc || saving) return false;
    saving = true;
    try {
      if (avatar) {
        const r = await db.rpc('set_my_avatar', { p_avatar: avatarClean(avatar) });
        if (r?.error) throw r.error;
        if (alone) alone.character_avatar = avatarClean(avatar);
      }
      const now = lookOf(myRole());
      if (look && (look.head !== now.head || look.face !== now.face)) {
        const r = await db.rpc('set_my_character_look', { p_head: look.head || null, p_face: look.face || null });
        if (r?.error) { w.toast?.(/locked/.test(String(r.error.message || '')) ? 'Questo non è ancora sbloccato' : 'Non riesco a salvare il guardaroba, riprova'); }
        else if (Array.isArray(r?.data?.unlocked)) lookUnlocks = r.data.unlocked;
      }
      await Promise.resolve(w.UsCoupleContext?.hydrate?.()).catch(() => {});
      w.UsFeedback?.selection?.();
      return true;
    } catch (_) {
      w.toast?.('Non riesco a salvare il tuo avatar, riprova');
      return false;
    } finally {
      saving = false;
      paintAll();
    }
  }
  function wardrobeMarkup() {
    const role = myRole(), mine = lookOf(role), open = unlockedLook(), shapeNow = shapeOf(role);
    const lockOf = (item) => (LOOK_LEVELS[item] ? `Livello ${LOOK_LEVELS[item]}` : LOOK_MOMENTS[item] || '');
    const chip = (slot, item) => {
      const on = (slot === 'head' ? mine.head : mine.face) === item;
      const free = item === null || open.has(item);
      const name = item === null ? 'Niente' : LOOK_NAMES[item];
      const lock = free ? '' : lockOf(item);
      const preview = character(role, { avatar: avatarOf(role), size: 44, reaction: '', thing: '', head: slot === 'head' ? item : mine.head, face: slot === 'face' ? item : mine.face });
      return `<button type="button" class="us-look-chip${free ? '' : ' is-locked'}" data-us-look="${slot}:${item || ''}" aria-pressed="${on}"${free ? '' : ' aria-disabled="true"'} aria-label="${esc(free ? name : /^Livello \d+$/.test(lock) ? `${name}: si sblocca al livello ${lock.slice(8)}` : `${name}: si sblocca con ${lock}`)}">${preview}<span class="us-look-name">${esc(name)}</span>${lock ? `<small>${esc(lock)}</small>` : ''}</button>`;
    };
    const shapeChip = (shape) => `<button type="button" class="us-look-chip" data-us-shape="${shape}" aria-pressed="${shape === shapeNow}">${character(role, { size: 44, reaction: '', thing: '', shape })}<span class="us-look-name">${esc(SHAPE_NAMES[shape])}</span></button>`;
    const next = Object.entries(LOOK_LEVELS).filter(([item]) => !open.has(item)).sort((x, y) => x[1] - y[1])[0];
    let nextRow = '<p class="us-look-next"><b>Avete sbloccato tutto il guardaroba</b></p>';
    const need = next ? levelStart(next[1]) : null;
    if (next && need !== null) {
      // The bar runs from the level of the accessory before to the level of this one.
      const prev = Math.max(0, ...Object.values(LOOK_LEVELS).filter((v) => v < next[1]).map(levelStart));
      const pct = Math.max(0, Math.min(100, Math.round(((totalPoints() - prev) / Math.max(1, need - prev)) * 100)));
      const left = Math.max(0, need - totalPoints());
      nextRow = `<p class="us-look-next"><b>${esc(`Prossimo: ${LOOK_NAMES[next[0]]}`)}</b>${left > 0 ? `<span>${esc(left === 1 ? 'manca 1 punto' : `mancano ${left} punti`)}</span>` : ''}<span class="us-look-meter" role="progressbar" aria-label="${esc(`Verso ${LOOK_NAMES[next[0]]}`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></span></p>`;
    }
    return `<h3 class="us-look-title">Il tuo guardaroba</h3>`
      + (AV ? `<div class="us-look-row us-look-avatar"><b>Il tuo avatar</b><button type="button" class="us-look-edit" data-us-avatar-editor>${character(role, { size: 44, reaction: '', thing: '' })}<span>Cambia faccia, capelli e colori</span></button></div>` : `<div class="us-look-row"><b>La forma</b><div class="us-look-chips">${Object.keys(SHAPES).map(shapeChip).join('')}</div></div>`)
      + `<div class="us-look-row"><b>In testa</b><div class="us-look-chips">${[null, ...LOOK_HEAD.filter((k) => lookInSeason(k))].map((k) => chip('head', k)).join('')}</div></div>`
      + `<div class="us-look-row"><b>Sul viso o al collo</b><div class="us-look-chips">${[null, ...LOOK_FACE.filter((k) => lookInSeason(k))].map((k) => chip('face', k)).join('')}</div></div>`
      + nextRow;
  }
  // The wardrobe is painted only where it is seen (20/12/2026, the opening on the Xiaomi 17:
  // every us-identity-change rebuilt it, a chip per look, inside the closed angolo).
  // openAngolo paints it as it opens; without a couple it is emptied at once.
  function paintWardrobe() {
    const root = d?.getElementById('usAngoloLook');
    if (!root) return;
    if (!w.usProfile?.couple_id) { root.innerHTML = ''; return; }
    if (!angolo()?.classList.contains('open')) return;
    paintWardrobeNow(root);
  }
  function paintWardrobeNow(root = d?.getElementById('usAngoloLook')) {
    if (!root || !w.usProfile?.couple_id) return;
    const rows = [...root.querySelectorAll('.us-look-chips')].map((row) => row.scrollLeft);
    // The chip with the keyboard focus keeps it across the repaint (a pick, the points growing).
    const had = d.activeElement && root.contains(d.activeElement) ? d.activeElement : null;
    const focusKey = had?.dataset?.usLook !== undefined ? `[data-us-look="${had.dataset.usLook}"]` : had?.dataset?.usShape ? `[data-us-shape="${had.dataset.usShape}"]` : '';
    const html = wardrobeMarkup();
    const sig = html.replace(/uav\d+/g, 'uav');
    if (root.__usHtml === sig && root.childElementCount) return; // nothing changed: leave it (and the focus) alone
    root.innerHTML = html;
    root.__usHtml = sig;
    root.querySelectorAll('.us-look-chips').forEach((row, i) => { row.scrollLeft = rows[i] || 0; });
    if (focusKey) root.querySelector(focusKey)?.focus({ preventScroll: true });
  }
  function pickLook(button) {
    if (button.getAttribute('aria-disabled') === 'true') { const lock = button.querySelector('small')?.textContent || '', n = /^(?:Livello|Level) (\d+)$/.exec(lock)?.[1]; w.toast?.(n ? `Si sblocca al livello ${n}` : lock ? `Si sblocca con ${lock}` : 'Si sblocca salendo di livello'); return; }
    const [slot, item] = String(button.dataset.usLook).split(':');
    const now = lookOf(myRole());
    const next = slot === 'head' ? { head: item || null, face: now.face } : { head: now.head, face: item || null };
    if (next.head === now.head && next.face === now.face) return;
    saveCharacter('set_my_character_look', { p_head: next.head, p_face: next.face });
  }
  function pickShape(button) {
    const shape = button.dataset.usShape;
    if (!SHAPES[shape] || shape === shapeOf(myRole())) return;
    saveCharacter('set_my_character_shape', { p_shape: shape });
  }

  // ---------------------------------------------------------------- the tabs
  // Tavola «US · Oggi e il vostro angolo» (founder, 25/11/2026): Voi,
  // Guardaroba, Premi under the level. Arrow keys move between the tabs.
  const TABS = ['voi', 'look', 'premi'];
  function showTab(name, { focus = true } = {}) {
    const sheet = angolo();
    if (!sheet || !TABS.includes(name)) return;
    sheet.querySelectorAll('[data-angolo-tab]').forEach((tab) => {
      const on = tab.dataset.angoloTab === name;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus({ preventScroll: true });
    });
    sheet.querySelectorAll('[data-angolo-panel]').forEach((panel) => { panel.hidden = panel.dataset.angoloPanel !== name; });
    sheet.dataset.angoloTab = name;
  }

  // ---------------------------------------------------------------- l'isola
  // Founder, 25/11/2026 (tavola, «Oggi · L'isola»): the US symbol at the top
  // is an island. A tap widens it into «Il vostro angolo · Livello N» and the
  // two characters lean out of it; a second tap opens the angolo; left alone
  // it closes after 6 s. It opens by itself once, the first time, and again
  // when you reach a new level (with a party). Not for a phone without the
  // couple yet: then it is only the symbol.
  // Patch 1.7.2 (tavola «US · La svolta», 22/12/2026): the two are always there, in place of
  // the symbol, on the coloured side of the island (struttura.css: --us-isola-duo-w, 96 px);
  // open, the words come beside them. ISOLA_THEM: the other person's centre, from its left.
  const ISOLA_MS = 6000, PEEK_MS = 4200, ISOLA_OPEN_W = 236, ISOLA_THEM = 71.5;
  const isola = () => d?.getElementById('usIsola');
  // Closed, now and then they blink: the same drawing with its eyes shut, laid over them for a
  // moment. The live heads (avatar-vivo.js) work only while the island is open.
  const BLINK_EVERY = 9000, BLINK_MS = 150;
  function blinkIsola() {
    const button = isola();
    if (!AV || !d || d.hidden || !button || button.hidden || button.getAttribute('aria-expanded') === 'true' || reducedMotion() || !isolaInVista()) return;
    const mine = myRole();
    button.querySelectorAll('[data-us-isola-duo] .us-char').forEach((head, i) => {
      const role = i ? (mine === 'beatrice' ? 'francesco' : 'beatrice') : mine;
      const reaction = head.getAttribute('data-reaction') || '';
      if (locked(role) || reaction || moodOf(role).status) return; // a face of its own keeps it
      const box = d.createElement('span');
      box.className = 'us-isola-blink';
      const at = head.getBoundingClientRect(), win = head.parentElement.getBoundingClientRect();
      box.style.transform = `translate(${at.left - win.left}px,${at.top - win.top}px)`;
      box.innerHTML = character(role, { size: AV_SIZE.isola, expr: 'chiusi', reaction: '' });
      head.parentElement.appendChild(box);
      setTimeout(() => box.remove(), BLINK_MS);
    });
  }
  let isolaTimer = 0, receiving = null, hopAt = 0;
  const paired = () => Boolean(w.usProfile?.couple_id) && ['francesco', 'beatrice'].every((role) => profiles().some((p) => p?.role === role));
  const levelNow = () => Number(w.USProgression?.getState?.()?.level) || 0;
  function paintIsola({ reaction } = {}) {
    const button = isola();
    if (!button) return;
    const on = paired();
    button.hidden = !on;
    button.closest?.('.top')?.classList?.toggle('has-duo', on);
    if (!on) { setIsola(false); return; }
    const level = levelNow();
    const words = button.querySelector('[data-us-isola-level]');
    if (words) words.textContent = level ? `Livello ${level} · tocca qui` : 'Tocca qui';
    labelIsola();
    const duo = button.querySelector('[data-us-isola-duo]');
    const mine = myRole(), duoRoles = [mine, mine === 'beatrice' ? 'francesco' : 'beatrice'];
    // Receiving the hearts, the other person keeps their heart eyes (and their hop) until the island closes.
    if (!duo || (receiving && duo.dataset.receiving)) return;
    put(duo, duoRoles.map((role) => character(role, { size: AV ? AV_SIZE.isola : 38, live: true, ...(receiving && role !== mine ? { reaction: 'cuore' } : reaction ? { reaction } : { react: true }) })).join(''));
    if (receiving) duo.dataset.receiving = '1'; else delete duo.dataset.receiving;
  }
  function labelIsola() {
    const button = isola(), level = levelNow();
    button?.setAttribute('aria-label', button.getAttribute('aria-expanded') === 'true' ? (level ? `Il vostro angolo, livello ${level}: tocca per entrare` : 'Il vostro angolo: tocca per entrare') : 'US: tocca per il vostro angolo');
  }
  function setIsola(open, { ms = ISOLA_MS, reaction } = {}) {
    const button = isola();
    clearTimeout(isolaTimer);
    if (!button) return;
    const top = button.closest('.top');
    const was = button.getAttribute('aria-expanded') === 'true';
    if (open && !paired()) open = false;
    // Painted closed first, then opened.
    if (open && !was) { paintIsola({ reaction }); void button.offsetWidth; }
    button.setAttribute('aria-expanded', String(open));
    if (top?.dataset) { if (open) top.dataset.usIsola = 'open'; else delete top.dataset.usIsola; }
    if (open) { labelIsola(); isolaTimer = setTimeout(() => setIsola(false), ms); }
    else { hideFumetto(); endCuori(button); endEccoti(); if (was) paintIsola(); }
  }
  // I cuoricini volano nell'isola (founder, 27/11/2026: «dove risiedono loro»). A
  // Ti penso ×N leaves: the island opens, the little hearts rise from the heart of
  // the bar into the other person's character, who gets heart eyes, a hop as each
  // wave arrives and «×N» by them; ~2 s after the last one it closes back to the
  // symbol. Only when the island is really there to see: paired, on screen, not
  // under a sheet, not during the intro, not while another island moment (the
  // first peek, a new level, US vi ricorda) is on. Otherwise app.js keeps the old
  // flight. cuoriVerso() is where the hearts land (null: not now).
  // The island on screen and there to see (paired, not under a sheet, not during the
  // intro, nothing over it): its button and centre, or null.
  function isolaInVista({ open = false } = {}) {
    const button = isola();
    if (!d || d.hidden || !button || button.hidden || !paired() || w.UsIntro?.active?.()) return null;
    if (d.body?.getAttribute?.('data-us-surface') === 'open') return null;
    if (!open && button.getAttribute('aria-expanded') === 'true') return null;
    const r = button.getBoundingClientRect?.();
    if (!r || !r.width || !r.height) return null;
    const vw = d.documentElement?.clientWidth || w.innerWidth || 0, vh = d.documentElement?.clientHeight || w.innerHeight || 0;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || (vw && x > vw) || (vh && y > vh)) return null;
    // Something over it (a sheet, a popup): not there to see.
    const top = button.closest?.('.top') || button;
    const hit = typeof d.elementFromPoint === 'function' ? d.elementFromPoint(x, y) : null;
    if (hit && !top.contains(hit)) return null;
    return { button, x, y };
  }
  function cuoriVerso() {
    const at = isolaInVista({ open: Boolean(receiving) });
    if (!at) return null;
    // The other person, measured when the island is open and drawn; otherwise their place in it once open.
    const them = at.button?.getAttribute?.('aria-expanded') === 'true' ? at.button.querySelectorAll?.('[data-us-isola-duo] .us-char')?.[1] : null;
    const r = them?.getBoundingClientRect?.();
    if (r && r.width && r.height) return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    const vw = d.documentElement?.clientWidth || w.innerWidth || 390;
    return { x: Math.round(at.x - Math.min(ISOLA_OPEN_W, vw - 100) / 2 + ISOLA_THEM), y: Math.round(at.y - 2) };
  }
  // Free for a moment of its own: there to see, no hearts arriving, no bubble, not in Impostazioni.
  function isolaLibera(options) {
    if (receiving || fumetto()?.hasAttribute?.('data-open')) return null;
    if (d?.getElementById('settings')?.classList.contains('active')) return null;
    return isolaInVista(options);
  }
  // The island is centred with translate(-50%, -50%) (struttura.css): a squeeze keeps it, around its centre.
  const squeeze = (scale, offset) => [{ transform: 'translate(-50%, -50%) scale(1)' }, { transform: `translate(-50%, -50%) scale(${scale})`, offset }, { transform: 'translate(-50%, -50%) scale(1)' }];
  const reducedMotion = () => Boolean(w.UsUiFoundation?.isReducedMotion?.() || w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  // L'apertura che accoglie (founder, 27/11/2026): at a cold start your two characters
  // fly from the opening (index.html) into the island. accogli() opens it at once,
  // under the opening, with its own two out of sight, and says where they stand;
  // land() shows them again, with a little squash. null: not now (the opening fades).
  // An island already open (its first time, US vi ricorda speaking) takes them too.
  function accogli({ ms = 3000 } = {}) {
    const at = receiving || d?.getElementById('settings')?.classList.contains('active') ? null : isolaInVista({ open: true });
    if (!at) return null;
    const { button } = at;
    const was = button.getAttribute('aria-expanded') === 'true';
    button.dataset.usArriving = '1';
    if (!was) setIsola(true, { ms });
    let landed = false;
    const land = (squash = true) => {
      if (landed) return;
      landed = true;
      delete button.dataset.usArriving;
      if (squash && !reducedMotion()) button.animate?.(squeeze('1.06, .94', 0.35), { duration: 380, easing: 'cubic-bezier(.22,1.45,.36,1)' });
    };
    const chars = [...button.querySelectorAll('[data-us-isola-duo] .us-char')];
    const rects = chars.map((c) => c.getBoundingClientRect?.());
    if (button.getAttribute('aria-expanded') !== 'true' || rects.length !== 2 || rects.some((r) => !r || !r.width || !r.height)) {
      land(false);
      if (!was) setIsola(false);
      return null;
    }
    const centre = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    return { me: centre(rects[0]), them: centre(rects[1]), width: rects[0].width, land };
  }
  // Back after more than an hour away (UsForeground): no opening, the two hop in the
  // island and it says «Eccoti, {nome}» for about 2.6 s, then it is as it was.
  const AWAY_MS = 3600000, ECCOTI_MS = 2600;
  let eccotiWas = null;
  function endEccoti() {
    const b = isola()?.querySelector('.us-isola-words b');
    if (eccotiWas !== null && b) { b.textContent = eccotiWas; }
    eccotiWas = null;
  }
  const nameOf = (role) => String(profileOf(role)?.display_name || (role === myRole() ? w.usProfile?.display_name : '') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  function eccoti() {
    const name = nameOf(myRole());
    const at = name ? isolaLibera() : null;
    if (!at) return false;
    const { button } = at;
    setIsola(true, { ms: ECCOTI_MS });
    if (button.getAttribute('aria-expanded') !== 'true') return false;
    const b = button.querySelector('.us-isola-words b');
    if (b) {
      eccotiWas = b.textContent;
      b.textContent = typeof w.usT === 'function' ? w.usT('Eccoti, {name}', { name }) : `Eccoti, ${name}`;
    }
    if (reducedMotion()) return true;
    button.animate?.(squeeze('1.08', 0.4), { duration: 460, easing: 'cubic-bezier(.22,1.45,.36,1)' });
    // After they have risen into the window: a hop each.
    button.querySelectorAll('[data-us-isola-duo] .us-char').forEach((c, i) => c.animate?.([
      { translate: '0 0', rotate: '0deg' },
      { translate: '0 -7px', rotate: `${i ? 8 : -8}deg`, offset: 0.3 },
      { translate: '0 0', rotate: '0deg', offset: 0.55 },
      { translate: '0 -4px', rotate: '0deg', offset: 0.75 },
      { translate: '0 0', rotate: '0deg' }
    ], { duration: 900, delay: 620 + i * 90, easing: 'ease-out' }));
    return true;
  }
  const awayLong = () => { const ms = w.UsForeground?.awayMs?.(); return Number.isFinite(ms) && ms > AWAY_MS; };
  function riceviCuori({ count = 1, ms = 2200 } = {}) {
    if (!cuoriVerso()) return false;
    const button = isola();
    const n = Math.max(1, Math.round(Number(count)) || 1);
    receiving = { count: n };
    if (button.getAttribute('aria-expanded') === 'true') {
      // Open only if it is already ours: a second Ti penso while the first is arriving, the same moment, longer.
      clearTimeout(isolaTimer);
      isolaTimer = setTimeout(() => setIsola(false), ms);
    } else setIsola(true, { ms });
    if (button.getAttribute('aria-expanded') !== 'true') { receiving = null; return false; }
    button.classList.add('is-receiving');
    let badge = button.querySelector('.us-isola-count');
    if (n > 1) {
      if (!badge) {
        badge = d.createElement('span');
        badge.className = 'us-isola-count';
        badge.setAttribute('aria-hidden', 'true');
        button.appendChild(badge);
      }
      badge.textContent = `×${n}`;
    } else badge?.remove();
    return true;
  }
  // One heart has arrived: the other person's character hops (not more than every 150 ms).
  function cuoriArrivo() {
    const button = isola();
    if (!receiving || !button) return false;
    const now = w.performance?.now?.() ?? Date.now();
    if (now - hopAt < 150) return false;
    hopAt = now;
    const them = button.querySelectorAll('[data-us-isola-duo] .us-char')[1];
    const reduced = w.UsUiFoundation?.isReducedMotion?.() || w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) return false;
    them?.animate?.([{ translate: '0 0', scale: '1 1' }, { translate: '0 -7px', scale: '1.07 .93', offset: 0.35 }, { translate: '0 0', scale: '1 1' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
    const badge = button.querySelector('.us-isola-count');
    badge?.animate?.([{ scale: 1.35 }, { scale: 1 }], { duration: 260, easing: 'cubic-bezier(.2,1.6,.4,1)' });
    return true;
  }
  function endCuori(button) {
    if (!receiving) return;
    receiving = null;
    button?.classList.remove('is-receiving');
    button?.querySelector('.us-isola-count')?.remove();
    const duo = button?.querySelector('[data-us-isola-duo]');
    if (duo) delete duo.dataset.receiving;
  }
  // US vi ricorda (founder, 25/11/2026, D11/D17; tavola «US · US vi ricorda»):
  // the island opens and a speech bubble comes out of the character who
  // speaks, yours (speaker 'me') or both ('both', from between them). A tap
  // on the bubble is onTap, a long press onHold; 8 s and both close.
  const fumetto = () => d?.getElementById('usFumetto');
  let fumettoTap = null, fumettoHold = null, holdTimer = 0, held = false;
  function hideFumetto() {
    const f = fumetto();
    if (!f) return;
    f.removeAttribute('data-open');
    f.hidden = true;
    fumettoTap = null; fumettoHold = null;
    spazioFumetto(false);
  }
  // Il fumetto non copre il countdown (giro dei problemi 02/12/2026, punto 8): on
  // Oggi the bubble hangs under the island, right where the countdown sits. While
  // it is open the countdown goes down below it, if it fits above the bottom
  // column (caption, Come stai, Domanda di oggi); if it does not (small phones) it
  // steps aside, faded, and comes back when the bubble closes. Measured on the
  // bubble's layout box, not its rect: it is still growing out of the island.
  function spazioFumetto(open) {
    const cd = d?.getElementById('usCountdownDisplay');
    if (!cd) return;
    delete cd.dataset.usFumetto;
    cd.style.removeProperty('--us-fumetto-push');
    cd.style.removeProperty('--us-fumetto-zoom');
    const f = fumetto();
    if (!open || !f || cd.hidden || !d.getElementById('home')?.classList.contains('active')) return;
    // The keyboard is up (a window this short): the countdown stays where it is, small.
    if (w.innerHeight <= 480) return;
    const box = cd.getBoundingClientRect();
    const parent = f.offsetParent?.getBoundingClientRect?.();
    if (!box.height || !parent) return;
    const below = parent.top + f.offsetTop + f.offsetHeight + 10;
    const push = Math.ceil(below - box.top);
    if (push <= 0) return;
    const dock = [...(d.getElementById('usOggiDock')?.children || [])]
      .map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.top);
    const floor = (dock.length ? Math.min(...dock) : w.innerHeight) - 10;
    if (box.bottom + push <= floor) {
      cd.style.setProperty('--us-fumetto-push', `${push}px`);
      cd.dataset.usFumetto = 'giu';
      return;
    }
    // The countdowns redrawn (13/12/2026) are taller: under the bubble they shrink to fit,
    // never below 60%; with less room they step aside as before.
    const k = Math.floor(((floor - below) / box.height) * 100) / 100;
    if (k >= 0.6) {
      cd.style.setProperty('--us-fumetto-zoom', String(k));
      cd.style.setProperty('--us-fumetto-push', `${push}px`);
      cd.dataset.usFumetto = 'giu';
    } else cd.dataset.usFumetto = 'via';
  }
  // The window changes (the keyboard, a rotation) while the bubble is open: measure again.
  w?.addEventListener?.('resize', () => { if (d?.getElementById('usCountdownDisplay')?.dataset.usFumetto) spazioFumetto(true); });
  function parla({ text, speaker = 'me', cta = '', reaction, onTap, onHold, ms = 8000 } = {}) {
    const f = fumetto();
    if (!f || !text || !paired() || receiving) return false;
    endEccoti();
    setIsola(true, { ms, reaction: reaction || (speaker === 'both' ? 'cuore' : undefined) });
    if (isola()?.getAttribute('aria-expanded') !== 'true') return false;
    f.querySelector('[data-us-fumetto-text]').textContent = text;
    const hint = f.querySelector('[data-us-fumetto-cta]');
    if (hint) { hint.textContent = cta ? `${w.usT ? w.usT(cta) : cta} ›` : ''; hint.hidden = !cta; }
    f.dataset.speaker = speaker === 'both' ? 'both' : 'me';
    fumettoTap = typeof onTap === 'function' ? onTap : null;
    fumettoHold = typeof onHold === 'function' ? onHold : null;
    f.hidden = false;
    void f.offsetWidth;
    f.setAttribute('data-open', '');
    spazioFumetto(true);
    return true;
  }
  function tapIsola() {
    if (!paired()) return;
    if (isola()?.getAttribute('aria-expanded') === 'true') { setIsola(false); openAngolo(); }
    else { setIsola(true); w.UsFeedback?.selection?.(); }
  }
  // Once, the first time; then at every new level. Only on Oggi, in view,
  // with nothing else open.
  const ISOLA_KEY = () => `us:isola:v1:${w.usProfile?.id || ''}`;
  function readSeen() { try { return JSON.parse(w.localStorage?.getItem(ISOLA_KEY()) || 'null'); } catch (_) { return null; } }
  function writeSeen(level) { try { w.localStorage?.setItem(ISOLA_KEY(), JSON.stringify({ level })); } catch (_) {} }
  let peekTimer = 0, peekTries = 0;
  // At launch the couple, the level and the first screens arrive in any
  // order, on a slow phone many seconds late: a moment that is not ready yet
  // is tried again, less and less often (up to every 15 s, for about ten
  // minutes), and at once when something changes (the couple, the points,
  // back on Oggi, back in the app, the intro closing). Never while the intro
  // is open (its end tries again); never twice (the level is written first).
  const PEEK_WAIT = [900, 1500, 2500, 4000, 6000, 10000, 15000], PEEK_TRIES = 50;
  function maybePeek(retry = false) {
    clearTimeout(peekTimer);
    if (!retry) peekTries = 0;
    peekTimer = setTimeout(() => {
      if (!d || d.hidden || !w.usProfile?.id) return;
      if (!d.getElementById('home')?.classList.contains('active')) return;
      if (w.UsIntro?.active?.()) return;
      const level = levelNow();
      // The hearts in the island first: the moment waits for them to close.
      const busy = !paired() || !level || receiving || d.body?.getAttribute?.('data-us-surface') === 'open';
      if (busy) { if (++peekTries < PEEK_TRIES) maybePeek(true); return; }
      if (isola()?.getAttribute('aria-expanded') === 'true') return;
      const seen = readSeen();
      if (!seen) { writeSeen(level); if (!w.UsRicorda) setIsola(true, { ms: PEEK_MS, reaction: 'cuore' }); return; }
      if (level > (Number(seen.level) || 0)) {
        writeSeen(level);
        const rank = typeof w.bondRankTitle === 'function' ? w.bondRankTitle(level) : '';
        if (!parla({ text: rank ? `Siete al livello ${level}: ${rank}!` : `Siete al livello ${level}!`, speaker: 'both', reaction: 'festa', cta: 'Il vostro angolo', onTap: () => { setIsola(false); openAngolo(); } })) setIsola(true, { ms: PEEK_MS, reaction: 'festa' });
        return;
      }
      if (level < (Number(seen.level) || 0)) writeSeen(level);
    }, retry ? PEEK_WAIT[Math.min(peekTries - 1, PEEK_WAIT.length - 1)] : 900);
  }

  // L'apertura che accoglie (27/11/2026; Apertura A before it): the opening shows your two
  // characters and says hello before anything loads, so they are kept here: the two with
  // their colours resolved (the page has no couple colours yet then), your names and
  // «Insieme dal» (the days are counted at the opening). Signing out forgets both (app.js).
  // Patch 1.7.2 (founder, 18/12/2026: «nello splash screen gli avatar hanno tagliato sotto»):
  // in the opening the two are pictures, and a picture ends at its box, overflow or not. Long
  // hair and the chin hung below it and were cut. The box grows to hold them (the hair's own
  // room, --av-below, and 6 units for the chin and what hangs from it); data-us-below tells the
  // opening how much of the picture hangs below the head, so the head stays where it was.
  function whole(svg) {
    const m = /viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"/.exec(svg), w0 = /^<svg[^>]*? width="(\d+)"/.exec(svg);
    if (!AV || !m || !w0) return svg;
    const [x, y, vw, vh] = m.slice(1).map(Number), pw = Number(w0[1]);
    const size = Number(/--av-size:(\d+)px/.exec(svg)?.[1]) || pw;
    const below = Math.round(((Number(/--av-below:(\d+)px/.exec(svg)?.[1]) || 0) * vw) / size) + 6;
    return svg.replace(/^<svg[^>]*>/, (open) => open
      .replace(m[0], `viewBox="${x} ${y} ${vw} ${vh + below}"`)
      .replace(/ height="\d+"/, ` height="${Math.round((pw * (vh + below)) / vw)}"`)
      .replace(' overflow="visible"', '')
      .replace(/^(<svg class="[^"]*")/, `$1 data-us-below="${below}"`));
  }
  function keepLaunchDuo() {
    try {
      if (!w.localStorage || !w.usProfile?.id) return;
      const me = myRole(), them = me === 'beatrice' ? 'francesco' : 'beatrice';
      if (!profileOf(me) || !profileOf(them)) return;
      const css = w.getComputedStyle?.(d.documentElement);
      const solid = (svg) => svg.replace(/var\((--us-[a-z-]+)\)/g, (all, name) => (css?.getPropertyValue(name) || '').trim() || all);
      // The avatars weigh more than the shapes did: written only when they change. Only the
      // counter of the ids is renamed: what follows it tells the clip from the shadow and the
      // eyelids (12/12/2026: renamed whole, every reference found the same thing and the faces
      // came out grey in the opening).
      const duo = JSON.stringify({ me: whole(solid(character(me, { size: 50, reaction: '', mood: '' }))).replace(/uav\d+/g, 'uavla'), them: whole(solid(character(them, { size: 50, reaction: '', mood: '' }))).replace(/uav\d+/g, 'uavlb') });
      if (w.localStorage.getItem('us:launch-duo:v1') !== duo) { w.localStorage.setItem('us:launch-duo:v1', duo); w.localStorage.removeItem('us:launch-duo-png:v1'); }
      keepLaunchPictures(duo);
      let since = '';
      try { since = String(w.UsCoupleContext?.snapshot?.()?.couple?.started_on || ''); } catch (_) { since = ''; }
      // The couple's row can arrive after the profiles: a date already kept stays until a new one is known.
      if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) { try { since = String(JSON.parse(w.localStorage.getItem('us:launch-hello:v1') || 'null')?.since || ''); } catch (_) { since = ''; } }
      const hello = { name: nameOf(me), partner: nameOf(them), since: /^\d{4}-\d{2}-\d{2}$/.test(since) ? since : '' };
      w.localStorage.setItem('us:launch-hello:v1', JSON.stringify(hello));
    } catch (_) {}
  }
  // The two of the opening as PNGs (founder, 14/12/2026: «non è ancora fluidissima proprio
  // nell'inizio»): at the start the phone has to paint an avatar drawing while the app loads; a
  // PNG it decodes aside. Made here when the app is quiet, 288 px wide (96 px at 3x), once for
  // each pair (us:launch-duo-png:v1 goes when the pair changes, and at sign-out).
  let picturesFor = '';
  function keepLaunchPictures(duo) {
    if (!d || typeof w.Image !== 'function' || picturesFor === duo) return;
    try { if (w.localStorage.getItem('us:launch-duo-png:v1')) { picturesFor = duo; return; } } catch (_) { return; }
    picturesFor = duo;
    let pair;
    try { pair = JSON.parse(duo); } catch (_) { return; }
    const one = (svg) => new Promise((resolve) => {
      const img = new w.Image();
      img.onload = () => {
        try {
          const c = d.createElement('canvas');
          c.width = 288;
          c.height = Math.max(1, Math.round(288 * (img.naturalHeight || 1) / (img.naturalWidth || 1)));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/png'));
        } catch (_) { resolve(''); }
      };
      img.onerror = () => resolve('');
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(/\sxmlns=/.test(svg.slice(0, 400)) ? svg : svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}`;
    });
    // Once the opening is gone and the phone is idle: never while the two fly (15/12/2026).
    const idle = w.requestIdleCallback ? (fn) => w.requestIdleCallback(fn, { timeout: 8000 }) : (fn) => setTimeout(fn, 4000);
    const after = Promise.resolve(w.UsAppReady?.whenShown).catch(() => {});
    const quiet = (fn) => after.then(() => setTimeout(() => idle(fn), 1500));
    quiet(() => Promise.all([one(pair.me), one(pair.them)]).then(([me, them]) => {
      if (!/^data:image\/png;base64,/.test(me) || !/^data:image\/png;base64,/.test(them)) return;
      try { if (w.localStorage.getItem('us:launch-duo:v1') === duo) w.localStorage.setItem('us:launch-duo-png:v1', JSON.stringify({ me, them })); } catch (_) {}
    }));
  }
  // Oggi before the first photo (tavola «Il primo giorno», 22/12/2026): the two of you, big, in the
  // photo's place; one thing to do, your avatar if it is still to unlock, else the first photo.
  function paintVuota() {
    const host = d?.getElementById('homeEmptyDuo');
    if (!host) return;
    const me = myRole(), them = me === 'beatrice' ? 'francesco' : 'beatrice', mine = locked(me), name = nameOf(me);
    const one = (role) => `<span class="home-empty-one" style="--us-c:${colorVar(role)}">${character(role, { size: 118, reaction: '', mood: '', thing: '' })}</span>`;
    if (put(host, one(me) + one(them))) w.layoutOggiEmptyState?.();
    const say = d.getElementById('homeEmptySay'), go = d.getElementById('homeEmptyAction');
    if (say) say.textContent = !mine ? 'La vostra prima foto prende il nostro posto' : name && name !== 'Tu' ? `${name}, il tuo personaggio è da sbloccare` : 'Il tuo personaggio è da sbloccare';
    if (go) {
      go.querySelector('span:last-child').textContent = mine ? 'Crea il tuo avatar' : 'Aggiungi la prima foto';
      go.querySelector('.us-icon').hidden = mine;
      go.dataset.go = mine ? 'avatar' : 'foto';
    }
  }
  // Someone you knew as «?» has their avatar now (theirs or yours): the «?» spins and the face
  // comes out, once, the first time their head is on screen with nothing over it.
  const TO_UNLOCK = () => `us:da-sbloccare:v1:${w.usProfile?.id || ''}`;
  let unlockTimer = 0, unlockTries = 0;
  function spinOut(svg) {
    const box = d.createElement('div');
    box.innerHTML = mistero(56, { color: colorVar(svg.dataset.chi), role: svg.dataset.chi });
    const ask = box.querySelector('g'), face = [...svg.children];
    if (!ask || typeof svg.animate !== 'function') return;
    face.forEach((n) => { n.style.visibility = 'hidden'; });
    svg.append(ask);
    svg.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(450deg)' }], { duration: 720, easing: 'cubic-bezier(.5,0,.75,.6)' }).finished.catch(() => {}).then(() => {
      ask.remove();
      face.forEach((n) => { n.style.visibility = ''; });
      if (svg.isConnected) svg.animate([{ transform: 'rotateY(-90deg) scale(.9)' }, { transform: 'rotateY(0) scale(1.12)', offset: .6 }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.7,.3,1)' });
    });
  }
  function checkUnlock() {
    clearTimeout(unlockTimer);
    if (!AV || !w.usProfile?.couple_id) return;
    let waiting = [];
    try { waiting = JSON.parse(w.localStorage.getItem(TO_UNLOCK()) || '[]'); } catch (_) { return; }
    if (!Array.isArray(waiting)) waiting = [];
    const keep = (list) => { try { w.localStorage.setItem(TO_UNLOCK(), JSON.stringify(list)); } catch (_) { /* private mode: no animation */ } };
    const now = ['francesco', 'beatrice'].filter(locked), more = now.filter((r) => !waiting.includes(r));
    if (more.length) keep(waiting = [...waiting, ...more]);
    const open = waiting.filter(hasAvatar);
    if (!open.length) { unlockTries = 0; return; }
    const html = d.documentElement;
    const free = !d.hidden && !['us-ave-open', 'us-launch-play', 'us-intro-open'].some((c) => html.classList.contains(c));
    const heads = free ? [...d.querySelectorAll('svg.us-avatar[data-chi]')].filter((el) => {
      if (!open.includes(el.dataset.chi)) return false;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (r.width < 20 || y < 0 || y > w.innerHeight || x < 0 || x > w.innerWidth) return false;
      const over = d.elementFromPoint(x, y);
      return !over || over.contains(el) || el.contains(over) || Boolean(el.closest('button,section,div')?.contains(over));
    }) : [];
    if (heads.length) {
      const done = new Set(heads.map((el) => el.dataset.chi));
      keep(waiting.filter((r) => !done.has(r)));
      unlockTries = 0;
      const still = html.dataset.usMotion === 'reduced' || Boolean(w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      if (!still) heads.forEach(spinOut);
      return;
    }
    if (unlockTries++ < 120) unlockTimer = setTimeout(checkUnlock, 120); else unlockTries = 0;
  }
  const paintAll = () => { paintMe(); paintDuo(); paintWardrobe(); paintIsola(); paintVuota(); keepLaunchDuo(); clearTimeout(unlockTimer); unlockTimer = setTimeout(checkUnlock, 60); };
  d?.addEventListener?.('click', (e) => {
    const go = e.target?.closest?.('#homeEmptyAction');
    if (!go) return;
    if (go.dataset.go === 'avatar' && w.UsAvatarEditor?.open?.({ mode: 'first' })) return;
    w.openMemoryComposer?.('');
  });
  if (d && w.addEventListener) {
    // The couple's profiles arrive after boot, and change with the account.
    let seenLevel = coupleLevel();
    w.addEventListener('us-identity-change', () => {
      lookUnlocks = null;
      seenLevel = coupleLevel();
      paintAll(); maybePeek();
      if (!w.usProfile?.couple_id) closeAngolo();
    });
    // A Ti penso arrives (heart eyes), the points grow (the wardrobe), the question changes (a wave).
    w.addEventListener('us:think-updated', paintAll);
    // Come stai changed (mine, theirs, an answer): the faces and the things follow at once
    // (they waited for the minute's repaint before, 27/11/2026). The open angolo keeps its focus.
    w.addEventListener('us:member-status-changed', () => {
      paintMe(); paintIsola();
      if (!angolo()?.classList.contains('open')) paintDuo();
    });
    // a new level unlocks things in the wardrobe: ask the server again, or what it unlocked
    // stays locked until the angolo opens again
    w.addEventListener('us:progression-updated', () => {
      paintWardrobe(); paintIsola(); maybePeek();
      const level = coupleLevel();
      if (level !== seenLevel) { seenLevel = level; refreshLookUnlocks().then(paintWardrobe); }
    });
    d.addEventListener('click', (event) => {
      const target = event.target;
      if (!target?.closest) return;
      if (target.closest('button[data-us-isola]')) { tapIsola(); return; }
      // The lunetta open, a tap anywhere else: back to the little lunetta with the logo
      // (founder, 14/12/2026: «qualsiasi altra parte dove tocco si chiude»). Its bubble keeps its own tap.
      if (isola()?.getAttribute('aria-expanded') === 'true' && !target.closest('[data-us-fumetto]')) setIsola(false);
      if (target.closest('[data-us-fumetto]')) {
        if (held) { held = false; return; }
        const go = fumettoTap;
        setIsola(false);
        if (go) go();
        return;
      }
      const entry = target.closest('[data-us-angolo]');
      if (entry) { openAngolo(entry.dataset.usAngolo || ''); return; }
      const tab = target.closest('#usAngolo [data-angolo-tab]');
      if (tab) { showTab(tab.dataset.angoloTab); return; }
      if (target.closest('[data-angolo-close]')) { closeAngolo(); return; }
      const look = target.closest('#usAngoloLook [data-us-look]');
      if (look) { pickLook(look); return; }
      const shape = target.closest('#usAngoloLook [data-us-shape]');
      if (shape) pickShape(shape);
    });
    d.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && angolo()?.classList.contains('open')) { closeAngolo(); return; }
      const tab = event.target?.closest?.('#usAngolo [data-angolo-tab]');
      if (tab && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        event.preventDefault();
        const at = TABS.indexOf(tab.dataset.angoloTab);
        showTab(TABS[(at + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]);
      }
    });
    // A long press on the bubble: «Non dirmelo più» (D8).
    d.addEventListener('pointerdown', (event) => {
      if (!event.target?.closest?.('[data-us-fumetto]')) return;
      held = false; clearTimeout(holdTimer);
      holdTimer = setTimeout(() => { held = true; const hold = fumettoHold; if (hold) { clearTimeout(isolaTimer); hold(); } }, 600);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) d.addEventListener(type, () => clearTimeout(holdTimer), true);
    // Back on Oggi, back in the app: maybe a new level to show.
    const home = d.getElementById('home');
    if (home && typeof w.MutationObserver === 'function') new w.MutationObserver(() => { if (home.classList.contains('active')) maybePeek(); else setIsola(false); }).observe(home, { attributes: true, attributeFilter: ['class'] });
    d.addEventListener('visibilitychange', () => {
      if (d.hidden) { setIsola(false); return; }
      maybePeek();
      // Back after more than an hour: «Eccoti» once the screen is back.
      if (awayLong()) setTimeout(() => { if (!d.hidden) eccoti(); }, 400);
    });
    // The intro held back the island's moment (a new level, the first time): tried again when it closes.
    w.addEventListener('us:intro-done', () => maybePeek());
    const boot = () => {
      paintAll();
      let tries = 0;
      // The island's first time waits for the couple and the level, whichever comes last.
      const wait = () => { paintAll(); maybePeek(); if (!w.usProfile?.couple_id && tries++ < 40) setTimeout(wait, 500); };
      wait();
      // Come stai turns twelve hours old while US stays open; the open angolo keeps its focus.
      setInterval(blinkIsola, BLINK_EVERY);
      setInterval(() => {
        if (d.hidden) return;
        paintMe(); paintIsola();
        if (!angolo()?.classList.contains('open')) { paintDuo(); paintWardrobe(); }
      }, 60000);
    };
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
    w.UsAngolo = Object.freeze({ open: openAngolo, close: closeAngolo, tab: showTab, isola: setIsola, parla, cuoriVerso, riceviCuori, cuoriArrivo, accogli, eccoti });
  }

  return Object.freeze({ AV_SIZE, SHAPES: Object.keys(SHAPES), SHAPE_NAMES, THING, thingSvg, LOOK_HEAD, LOOK_FACE, LOOK_NAMES, LOOK_LEVELS, LOOK_MOMENTS, LOOK_SEASON, lookInSeason, character, slot, shapeOf, lookOf, avatarOf, liveConfig, hasAvatar, avatarValid, AVATAR_START, avatarSvg, saveAvatar, refreshLookUnlocks, wideBox, colorName, myRole, reactionOf, unlockedLook, mistero, locked, aspetta, paintMe, paintDuo, paintWardrobe });
});
