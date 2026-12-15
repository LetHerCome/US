/* gioca-scene.js: one picture for each thing of Gioca (founder, 12/12/2026: «ogni
   cosa abbia la sua immagine», tavola «Gioca: un'immagine diversa per ogni cosa»).
   The two of you doing something: Play Us, every game, every theme of «Di cosa
   parlare». You are always on the left, the other one on the right, far enough
   apart that what sits between you never covers a face.
   Plain functions that own no data: games.js and play-us.js pass the two looks
   (personaggi.js liveConfig) and show the text as a still image, so a page full
   of scenes costs the phone nothing while it scrolls. The colours read on the
   dark page and on the light one alike. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.UsGiocaScene = api;
})(typeof window !== 'undefined' ? window : null, function (w) {
  'use strict';

  const A = (w && w.UsAvatar) || (typeof require === 'function' ? require('./avatar.js') : null);
  const W = 320, H = 170;
  // Where the two heads sit and how big they are (avatar units: the head's centre is 100, 112 of 248).
  const SIZE = 138, TU_X = 70, PA_X = 250, HEAD_Y = 120;
  const CARTA = '#FFF7EC', INK = '#6E5A7C', ORO = '#FFD166', NEUTRO = '#B79CC6';

  const heart = (x, y, s, fill, extra = '') => `<path ${extra} d="M${x} ${y + 0.9 * s}C${x - 1.7 * s} ${y - 0.2 * s} ${x - 0.9 * s} ${y - 1.35 * s} ${x} ${y - 0.45 * s}C${x + 0.9 * s} ${y - 1.35 * s} ${x + 1.7 * s} ${y - 0.2 * s} ${x} ${y + 0.9 * s}Z" fill="${fill}"/>`;
  const star = (x, y, r, fill) => `<path d="M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="${fill}"/>`;
  const ln = (d, c, sw, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const txt = (x, y, s, size, fill, rot = 0) => `<text x="${x}" y="${y}" font-family="Georgia,'Times New Roman',serif" font-weight="700" font-style="italic" font-size="${size}" fill="${fill}" text-anchor="middle" transform="rotate(${rot} ${x} ${y})">${s}</text>`;
  const burst = (x, y, r, c) => ln(Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, c0 = Math.cos(a), s0 = Math.sin(a); return `M${(x + c0 * r * 0.4).toFixed(1)} ${(y + s0 * r * 0.4).toFixed(1)}L${(x + c0 * r).toFixed(1)} ${(y + s0 * r).toFixed(1)}`; }).join(''), c, 3.4);
  const note = (x, y, c) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="5.5" fill="${c}" transform="rotate(-18 ${x} ${y})"/>${ln(`M${x + 6} ${y - 1}V${y - 26}Q${x + 14} ${y - 24} ${x + 16} ${y - 15}`, c, 3.6)}`;
  const bolt = (x, y, c) => `<path d="M${x} ${y}l-9 15h8l-5 14 14-19h-8Z" fill="${c}"/>`;

  // tu / pa: { expr, look, head, face, dx, dy, rot }. back(T, P): behind the heads; over(T, P): in
  // front, between them or above. T and P are your two colours. y lifts the whole drawing so that
  // what it shows sits in the middle of the picture, with or without something above the heads.
  const SCENES = {
    play_us: { y: -24, tu: { expr: 'festa' }, pa: { expr: 'festa' },
      over: (T) => `<circle cx="160" cy="120" r="27" fill="${INK}"/><rect x="153" y="86" width="14" height="10" rx="3" fill="${INK}"/><circle cx="160" cy="120" r="21" fill="${CARTA}"/>${ln('M160 120L170 107', T, 4.5)}<circle cx="160" cy="120" r="3.5" fill="${INK}"/>${bolt(136, 46, ORO)}${bolt(192, 40, ORO)}` },
    per_voi: { y: -35, tu: { expr: 'felice' }, pa: { expr: 'occhiolino' },
      over: (T, P) => `<defs><clipPath id="gs-h"><rect x="160" y="70" width="60" height="110"/></clipPath></defs>${heart(160, 118, 20, T)}${heart(160, 118, 20, P, 'clip-path="url(#gs-h)"')}${star(186, 78, 10, ORO)}${star(134, 156, 7, ORO)}${star(150, 66, 5, NEUTRO)}` },
    swipe: { y: -35, tu: { expr: 'curioso' }, pa: { expr: 'felice' },
      over: (T, P) => `<g transform="rotate(-13 146 110)"><rect x="130" y="86" width="32" height="46" rx="7" fill="${T}"/>${heart(146, 109, 8, CARTA)}</g><g transform="rotate(13 176 114)"><rect x="160" y="90" width="32" height="46" rx="7" fill="${P}"/>${star(176, 113, 10, CARTA)}</g>${ln('M134 156l-10 8 10 8', T, 4.5)}${ln('M186 156l10 8-10 8', P, 4.5)}` },
    scopritevi: { y: -35, tu: { expr: 'curioso' }, pa: { expr: 'sorpreso' },
      over: (T, P) => `<g transform="rotate(-8 148 110)"><rect x="130" y="86" width="34" height="48" rx="7" fill="${P}"/>${txt(147, 120, '?', 30, CARTA)}</g><circle cx="172" cy="132" r="15" fill="#FFFFFF" fill-opacity=".3" stroke="${NEUTRO}" stroke-width="5.5"/>${ln('M183 143l11 11', NEUTRO, 6.5)}${heart(172, 132, 5.5, T)}` },
    confrontatevi: { y: -8, tu: { expr: 'normale' }, pa: { expr: 'curioso' },
      over: (T, P) => `<path d="M104 8h34a14 14 0 0 1 14 14v8a14 14 0 0 1-14 14h-18l-12 10v-10.5A14 14 0 0 1 90 30v-8a14 14 0 0 1 14-14Z" fill="${T}"/><circle cx="108" cy="26" r="3.4" fill="${CARTA}"/><circle cx="121" cy="26" r="3.4" fill="${CARTA}"/><circle cx="134" cy="26" r="3.4" fill="${CARTA}"/><path d="M216 18h-34a14 14 0 0 0-14 14v8a14 14 0 0 0 14 14h18l12 10v-10.5A14 14 0 0 0 230 40v-8a14 14 0 0 0-14-14Z" fill="${P}"/>${heart(199, 36, 7, CARTA)}` },
    ridete: { y: -15, tu: { expr: 'ride', rot: -5 }, pa: { expr: 'ride', rot: 5 },
      over: (T) => `${txt(160, 50, 'ah ah', 26, T, -6)}${txt(160, 170, 'ah', 20, ORO, 8)}${star(120, 30, 7, ORO)}${star(204, 40, 6, ORO)}` },
    quanto_mi_conosci: { y: -7, tu: { expr: 'curioso' }, pa: { expr: 'occhiolino' },
      over: (T, P) => `<circle cx="106" cy="56" r="4.5" fill="${CARTA}" stroke="${NEUTRO}" stroke-width="2"/><circle cx="118" cy="44" r="6.5" fill="${CARTA}" stroke="${NEUTRO}" stroke-width="2"/><ellipse cx="152" cy="26" rx="30" ry="19" fill="${CARTA}" stroke="${NEUTRO}" stroke-width="2"/>${txt(152, 37, '?', 30, T)}${heart(208, 50, 8, P)}` },
    rivivete: { y: -35, tu: { expr: 'felice' }, pa: { expr: 'commosso' },
      over: (T) => `<g transform="rotate(-6 160 116)"><rect x="136" y="86" width="48" height="58" rx="5" fill="${CARTA}" stroke="${NEUTRO}" stroke-width="2"/><rect x="141" y="91" width="38" height="34" rx="2" fill="#D9C2FF"/>${heart(160, 108, 8, T)}<rect x="150" y="80" width="20" height="9" rx="2" fill="${ORO}"/></g>` },
    natale: { y: -20, tu: { expr: 'felice', head: 'natale' }, pa: { expr: 'festa', head: 'natale' },
      over: (T) => `<path d="M160 92l15 20h-7l12 17h-40l12-17h-7Z" fill="#58B98A"/><rect x="156" y="129" width="8" height="9" rx="2" fill="#9B6A43"/>${star(160, 90, 7, ORO)}<circle cx="153" cy="118" r="3" fill="${T}"/><circle cx="168" cy="123" r="3" fill="${ORO}"/>${[[22, 34], [304, 30], [160, 30], [128, 166], [198, 164], [140, 62], [186, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#C9DEFF"/>`).join('')}` },
    pacchetto: { y: -35, tu: { expr: 'sorpreso' }, pa: { expr: 'festa' },
      over: (T, P) => `<rect x="137" y="114" width="46" height="36" rx="5" fill="${P}"/><rect x="132" y="104" width="56" height="13" rx="4" fill="${T}"/><rect x="156" y="104" width="8" height="46" fill="${CARTA}"/><path d="M160 104c-14-16-26-4-14 2 5 2 10 0 14-2ZM160 104c14-16 26-4 14 2-5 2-10 0-14-2Z" fill="${CARTA}" stroke="${NEUTRO}" stroke-width="1.5"/>${star(190, 74, 9, ORO)}${star(132, 78, 6, ORO)}` },
    tema_piccante: { y: -33, tu: { expr: 'imbarazzato' }, pa: { expr: 'occhiolino' },
      over: () => `<path d="M136 98C132 126 152 148 188 146c-6-4-20-10-26-26-3-8-4-16-10-22-5-5-14-3-16 4Z" fill="#F0503C"/>${ln('M142 102q6 14 18 26', '#FF8A75', 3.2)}<path d="M144 92q-2-10 4-16 6 4 4 14Z" fill="#58B98A"/><path d="M178 84c8-10 0-18-2-24-8 8-12 16-6 24 2 3 6 3 8 0Z" fill="#FF9F43"/>` },
    tema_desideri: { y: -6, tu: { expr: 'felice', look: [0, -0.5] }, pa: { expr: 'curioso', look: [0, -0.5] },
      over: () => `<path d="M158 8a20 20 0 1 0 19 26a16 16 0 1 1-19-26Z" fill="${ORO}"/>${star(120, 30, 8, ORO)}${star(206, 22, 9, ORO)}${star(190, 56, 5, NEUTRO)}${ln('M56 6l34 16', NEUTRO, 3, 'stroke-dasharray="1 8"')}${star(96, 25, 6, ORO)}` },
    tema_viaggi: { y: -5, tu: { expr: 'felice', face: 'sole' }, pa: { expr: 'felice' },
      over: (T, P) => `${ln('M64 30Q130 0 196 20', NEUTRO, 3.4, 'stroke-dasharray="1 9"')}<path d="M196 28L240 10L222 50L216 35Z" fill="${CARTA}" stroke="${NEUTRO}" stroke-width="1.5" stroke-linejoin="round"/><path d="M216 35L240 10L222 50Z" fill="#DCD2E6"/>${ln('M150 118v-8q0-4 4-4h12q4 0 4 4v8', INK, 4.5)}<rect x="138" y="116" width="44" height="38" rx="8" fill="${P}"/><rect x="146" y="116" width="6" height="38" fill="#000000" fill-opacity=".16"/><rect x="168" y="116" width="6" height="38" fill="#000000" fill-opacity=".16"/>${heart(160, 135, 6, CARTA)}` },
    tema_casa: { y: -8, tu: { expr: 'felice' }, pa: { expr: 'felice' },
      over: (T) => `<rect x="212" y="20" width="16" height="28" rx="3" fill="${INK}"/>${ln('M22 68L160 14L298 68', NEUTRO, 10)}${heart(160, 52, 9, T)}` },
    tema_infanzia: { y: -4, tu: { expr: 'ride' }, pa: { expr: 'felice', look: [0, -0.4] },
      over: (T, P) => `<path d="M160 4L186 34L160 64L134 34Z" fill="${T}"/><path d="M160 4L186 34L160 64Z" fill="${P}"/>${ln('M160 4V64M134 34H186', CARTA, 2.4)}${ln('M160 64q-10 12 0 22t0 22 0 22', NEUTRO, 3)}<path d="M150 84l10 4-10 5ZM170 106l-10 4 10 5Z" fill="${ORO}"/>` },
    tema_cibo: { y: -35, tu: { expr: 'felice' }, pa: { expr: 'festa' },
      over: (T, P) => `${ln('M148 98q-5 8 0 15M160 92q-5 9 0 18M172 98q-5 8 0 15', NEUTRO, 3.2)}<path d="M128 128H192Q190 158 160 158Q130 158 128 128Z" fill="${P}"/><ellipse cx="160" cy="128" rx="32" ry="7" fill="#000000" fill-opacity=".14"/><ellipse cx="160" cy="125" rx="26" ry="9" fill="#F8D780"/>${ln('M139 126q10-9 21-2 11-7 21 2', '#E2B24E', 2.6)}<ellipse cx="162" cy="121" rx="9" ry="4.5" fill="#E8563F"/>` },
    tema_musica: { y: -13, tu: { expr: 'felice', head: 'cuffie' }, pa: { expr: 'ride', rot: 6 },
      over: (T, P) => `${note(138, 70, P)}${note(160, 44, T)}${note(176, 98, ORO)}` },
    tema_futuro: { y: -27, tu: { expr: 'curioso' }, pa: { expr: 'sorpreso' },
      over: () => `<path d="M138 146h44l8 14h-60Z" fill="${INK}"/><circle cx="160" cy="118" r="28" fill="#CDB4FF"/><circle cx="160" cy="118" r="28" fill="#FFFFFF" fill-opacity=".18"/>${ln('M142 106q5-12 16-14', '#FFFFFF', 4, 'opacity=".8"')}${star(164, 122, 11, ORO)}${star(148, 128, 5, CARTA)}${star(136, 62, 7, ORO)}${star(186, 54, 8, ORO)}` },
    tema_amici: { y: -24, tu: { expr: 'felice' }, pa: { expr: 'felice' },
      back: () => `<circle cx="134" cy="74" r="29" fill="#7FD3A6"/><circle cx="125" cy="68" r="3.4" fill="#2E5B45"/><circle cx="143" cy="68" r="3.4" fill="#2E5B45"/>${ln('M126 80q8 7 16 0', '#2E5B45', 3)}<circle cx="186" cy="70" r="29" fill="${ORO}"/><circle cx="177" cy="64" r="3.4" fill="#7A5A12"/><circle cx="195" cy="64" r="3.4" fill="#7A5A12"/>${ln('M178 76q8 7 16 0', '#7A5A12', 3)}` },
    tema_tenerezza: { y: -4, tu: { expr: 'felice', dx: 38, rot: 9 }, pa: { expr: 'felice', dx: -38, rot: -9 },
      over: (T, P) => `${heart(160, 30, 15, T)}${heart(192, 14, 7, P)}${heart(130, 12, 6, ORO)}` },
    tema_annonuovo: { y: -9, tu: { expr: 'festa' }, pa: { expr: 'festa', head: 'capodanno' },
      over: (T, P) => `${burst(160, 44, 26, ORO)}${burst(66, 26, 17, T)}${burst(130, 150, 13, P)}${burst(184, 162, 9, T)}${star(160, 44, 6, ORO)}` }
  };
  const IDS = Object.keys(SCENES);
  const has = (id) => Object.prototype.hasOwnProperty.call(SCENES, id);

  // One head as a nested drawing: its centre lands on (cx, HEAD_Y). What the scene puts on
  // (Christmas hat, headphones, sunglasses) takes the place of what the person wears, here only.
  function head(a, o, cx, uid) {
    const k = SIZE / 248, x = cx + (o.dx || 0), y = HEAD_Y + (o.dy || 0);
    const look = { ...a, ...(o.head ? { headItem: o.head } : {}), ...(o.face ? { faceItem: o.face } : {}) };
    const svg = A.svg(look, { expr: o.expr || 'normale', look: o.look || [0, 0], size: SIZE, uid })
      .replace(/^<svg /, `<svg x="${(x - 124 * k).toFixed(1)}" y="${(y - 126 * k).toFixed(1)}" overflow="visible" `);
    return o.rot ? `<g transform="rotate(${o.rot} ${x} ${y})">${svg}</g>` : svg;
  }
  const hex = (c, fallback) => (/^#[0-9a-f]{6}$/i.test(String(c || '')) ? c : fallback);

  // The scene as SVG text, 320 × 170: people = [you, the other one] (avatar looks with their colour).
  // '' when there is no such scene or a look is missing: the caller keeps what it showed before.
  function svg(id, people) {
    const s = SCENES[id], tu = people && people[0], pa = people && people[1];
    if (!A || !s || !tu || !pa) return '';
    const T = hex(tu.color, '#FF7C96'), P = hex(pa.color, '#A98BFF');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><g transform="translate(0 ${s.y || 0})">${s.back ? s.back(T, P) : ''}${head(tu, s.tu, TU_X, 'gsa')}${head(pa, s.pa, PA_X, 'gsb')}${s.over ? s.over(T, P) : ''}</g></svg>`;
  }

  // The same scene as a still image for the page: drawn once for each scene and pair of looks,
  // then the same address every time (the page compares its HTML to skip repaints).
  // A change of look keeps the pictures of the last two looks alive: a card painted before the
  // change may still show one of them.
  let made = new Map();
  let madeFor = '';
  const old = [];
  function image(id, people, width, className = '') {
    if (!has(id) || !w || !w.URL || typeof w.URL.createObjectURL !== 'function' || typeof w.Blob !== 'function') return '';
    let sig = '';
    try { sig = JSON.stringify(people); } catch (_) { return ''; }
    if (sig !== madeFor) {
      if (made.size) old.push(made);
      while (old.length > 2) old.shift().forEach((url) => { try { w.URL.revokeObjectURL(url); } catch (_) {} });
      made = new Map();
      madeFor = sig;
    }
    let url = made.get(id);
    if (!url) {
      const text = svg(id, people);
      if (!text) return '';
      try { url = w.URL.createObjectURL(new w.Blob([text], { type: 'image/svg+xml' })); } catch (_) { return ''; }
      made.set(id, url);
    }
    const px = Math.round(width), py = Math.round(width * H / W);
    return `<img class="us-scena${className ? ' ' + className : ''}" data-scena="${id}" src="${url}" width="${px}" height="${py}" alt="" decoding="async" draggable="false">`;
  }

  return { IDS, W, H, has, svg, image };
});
