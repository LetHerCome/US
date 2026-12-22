// Le feste (founder, 02/12/2026; tavola «Buon anno nuovo», sezione «Le feste»,
// approvata; stemmi del terzo giro): every feast brings a hat (personaggi.js), a
// crest with the year and an effect. The crests are earned on the server
// (migration 20261202170607_feste_stemmi): Natale with a round of la scheda
// «Natale», Capodanno with both answers to the question of a day between 31/12
// and 6/01. Natale is the red wax seal with the tree, Capodanno the two flutes
// with the year (founder, 02/12: «quella prima rossa e i bicchieri con scritto
// 2027 un po' inclinati»). They stay for ever in the angolo, «I vostri stemmi»;
// the moment they arrive is shown once per person. The effects come with the
// crest and last to 6 January: the Lucine on the US symbol (Natale) and the
// Fuochi on Oggi (Capodanno, oggi-fx.js), which then go back to the effect of
// before. Free for everyone, not US Plus.
(() => {
'use strict';
const w = window, d = document;
if (w.UsFeste) return;

const INK = '#14120E';
const GOLD = '#FFD66B';
const db = () => (typeof sb !== 'undefined' ? sb : null); // eslint-disable-line no-undef
const $ = (id) => d.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const me = () => w.usProfile?.id || '';
const reducedMotion = () => Boolean(w.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const store = {
  get(key) { try { return w.localStorage.getItem(key); } catch (_) { return null; } },
  set(key, value) { try { w.localStorage.setItem(key, value); } catch (_) {} },
  del(key) { try { w.localStorage.removeItem(key); } catch (_) {} }
};
function romeDay() {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date()); } catch (_) { return new Date().toISOString().slice(0, 10); }
}

// ---------- the drawings ----------
const r1 = (n) => Math.round(n * 10) / 10;
const NAMES = { natale: 'Natale', capodanno: 'Capodanno' };
let uid = 0;

function roles() {
  const mine = w.UsPersonaggi?.myRole?.() || (w.usProfile?.role === 'beatrice' ? 'beatrice' : 'francesco');
  return [mine, mine === 'beatrice' ? 'francesco' : 'beatrice'];
}

// A closed smooth path through points (Catmull-Rom to cubic Bézier): the edge of the wax.
function smooth(pts) {
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < pts.length; i += 1) {
    const p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i], p2 = pts[(i + 1) % pts.length], p3 = pts[(i + 2) % pts.length];
    d += ` C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return d + ' Z';
}
const sparkle = (x, y, r) => `M${x} ${r1(y - r)} Q${r1(x + r * .16)} ${r1(y - r * .16)} ${r1(x + r)} ${y} Q${r1(x + r * .16)} ${r1(y + r * .16)} ${x} ${r1(y + r)} Q${r1(x - r * .16)} ${r1(y + r * .16)} ${r1(x - r)} ${y} Q${r1(x - r * .16)} ${r1(y - r * .16)} ${x} ${r1(y - r)} Z`;
const TU = 'var(--us-tu,#FF9F6B)', PARTNER = 'var(--us-partner,#7FB8FF)';

// Natale: a red wax seal, the tree pressed in, NATALE and the year round the
// ring, two ribbon tails in your two colours.
const WAX = (() => {
  const cx = 60, cy = 54;
  const pts = Array.from({ length: 40 }, (_, i) => { const t = i / 40 * Math.PI * 2, r = 38 + 2.4 * Math.sin(5 * t + .7) + 1.7 * Math.sin(9 * t + 2.1) + 1.1 * Math.sin(14 * t + .3) + (Math.abs(t - 1.95) < .18 ? 5 : 0) + (Math.abs(t - 1.2) < .12 ? 3.4 : 0); return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; });
  return { edge: smooth(pts), inner: smooth(pts.map(([x, y]) => [cx + (x - cx) * .86, cy + (y - cy) * .86])) };
})();
function seal(year, size = 120) {
  const id = `usf${uid += 1}`, cx = 60, cy = 54, wax = ['#E0544F', '#A3242B', '#6E1219'];
  const tail = (x0, dir, col) => { const x1 = x0 + dir * 20; return `<path d="M${x0 - 7} 74 L${x0 + 7} 74 L${x1 + 7} 114 L${x1} 107 L${x1 - 7} 114 Z" style="fill:${col}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`; };
  const defs = `<defs><radialGradient id="${id}w" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="${wax[0]}"/><stop offset=".55" stop-color="${wax[1]}"/><stop offset="1" stop-color="${wax[2]}"/></radialGradient>`
    + `<path id="${id}r" d="M${cx - 31} ${cy} A31 31 0 1 1 ${cx + 31} ${cy} A31 31 0 1 1 ${cx - 31} ${cy}"/></defs>`;
  // Pressed: a dark fill with a light lip below and right.
  const press = (d, w) => `<path d="${d}" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="${w}" transform="translate(.7 .9)"/><path d="${d}" fill="${wax[2]}" fill-opacity=".55" stroke="${wax[2]}" stroke-width="${w * .8}" stroke-linejoin="round"/>`;
  const tree = `M${cx} ${cy - 17} L${cx + 8} ${cy - 6} L${cx + 4} ${cy - 6} L${cx + 11} ${cy + 4} L${cx + 5} ${cy + 4} L${cx + 13} ${cy + 13} L${cx - 13} ${cy + 13} L${cx - 5} ${cy + 4} L${cx - 11} ${cy + 4} L${cx - 4} ${cy - 6} L${cx - 8} ${cy - 6} Z M${cx - 2.5} ${cy + 13} h5 v5 h-5 Z`;
  const ring = `<circle cx="${cx}" cy="${cy}" r="25" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="1" transform="translate(.6 .8)"/><circle cx="${cx}" cy="${cy}" r="25" fill="none" stroke="${wax[2]}" stroke-width="1.6" stroke-opacity=".75"/>`;
  const label = `${String(globalThis.UsI18n?.tag || 'it').startsWith('en') ? 'CHRISTMAS' : 'NATALE'} · ${esc(year)} · `;
  const text = (dx, dy, fill) => `<text font-family="Figtree,sans-serif" font-weight="800" font-size="7" letter-spacing="1.2" fill="${fill}" transform="translate(${dx} ${dy})"><textPath href="#${id}r" startOffset="4%">${label}${label}</textPath></text>`;
  const gloss = `<path d="M${cx - 30} ${cy - 10} Q${cx - 26} ${cy - 30} ${cx - 6} ${cy - 34}" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="3" stroke-linecap="round"/><ellipse cx="${cx - 18}" cy="${cy - 24}" rx="4" ry="2.2" transform="rotate(-35 ${cx - 18} ${cy - 24})" fill="rgba(255,255,255,.6)"/>`;
  return `<svg class="us-stemma is-ceralacca" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true" focusable="false">${defs}`
    + `<ellipse cx="${cx + 2}" cy="${cy + 42}" rx="32" ry="4" fill="rgba(0,0,0,.25)"/>${tail(52, -1, TU)}${tail(68, 1, PARTNER)}`
    + `<path d="${WAX.edge}" fill="url(#${id}w)" stroke="${INK}" stroke-width="2.4"/><path d="${WAX.inner}" fill="none" stroke="${wax[2]}" stroke-opacity=".45" stroke-width="1.4"/>`
    + `${ring}${press(tree, 1.2)}${text(.6, .8, 'rgba(255,255,255,.35)')}${text(0, 0, wax[2])}${gloss}</svg>`;
}

// Capodanno: two flutes leaning in to touch, champagne inside, a bow in each
// of your colours, a spark where they meet, the year on a night-blue plate.
function flutes(year, size = 120) {
  const id = `usf${uid += 1}`;
  const bowl = 'M-10 -46 Q-11 -16 -4 -6 Q0 -2 4 -6 Q11 -16 10 -46 Z';
  const flute = (fx, rot, col, sid) => `<g transform="translate(${fx} 86) rotate(${rot})">`
    + `<clipPath id="${id}${sid}"><path d="${bowl}"/></clipPath><path d="${bowl}" fill="rgba(255,255,255,.16)"/>`
    + `<g clip-path="url(#${id}${sid})"><rect x="-14" y="-36" width="28" height="34" fill="#F6CF6A"/><rect x="-14" y="-37" width="28" height="3" fill="#FFF3C4"/>`
    + [[-4, -16, 1.2], [1, -26, .9], [4, -12, 1.1], [-2, -30, .8], [2, -19, .7]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFF8DE"/>`).join('') + '</g>'
    + `<path d="${bowl}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`
    + `<path d="M0 -1 V18" stroke="${INK}" stroke-width="2.4"/><path d="M-10 20 Q0 15 10 20 Q0 23 -10 20 Z" fill="#fff" fill-opacity=".55" stroke="${INK}" stroke-width="2"/>`
    + `<path d="M-7 -42 Q-8 -24 -5 -12" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="1.6" stroke-linecap="round"/>`
    + `<path d="M0 3 C-6 -1 -9 5 -5 7 C-2 8 -1 5 0 3 C1 5 2 8 5 7 C9 5 6 -1 0 3 Z" style="fill:${col}" stroke="${INK}" stroke-width="1.4"/><path d="M-1.5 4 L-4 11 M1.5 4 L4 11" style="stroke:${col}" stroke-width="2.2" stroke-linecap="round"/></g>`;
  const spark = `<g class="us-stemma-glint"><path d="${sparkle(60, 33, 7)}" fill="#FFE07A" stroke="${INK}" stroke-width="1.4"/></g>`
    + [[47, 22, 2.6], [74, 20, 3], [69, 12, 1.8], [52, 11, 1.6], [60, 16, 1.4]].map(([x, y, r]) => `<path d="${sparkle(x, y, r)}" fill="#fff"/>`).join('');
  const plate = `<rect x="36" y="104" width="48" height="15" rx="7.5" fill="#1D1A4A" stroke="${INK}" stroke-width="2"/><text x="60" y="115.5" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-weight="600" font-size="12" fill="#FFE7A3">${esc(year)}</text>`;
  return `<svg class="us-stemma is-calici" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true" focusable="false">${flute(39, 16, TU, 'l')}${flute(81, -16, PARTNER, 'r')}${spark}${plate}</svg>`;
}
const crestSvg = (crest, size) => (crest.feast === 'natale' ? seal(crest.year, size) : flutes(crest.year, size));
const crestName = (crest) => `${NAMES[crest.feast] || ''} ${crest.year}`;

// ---------- the server's answer ----------
let data = null, loading = null, lastAt = 0;
const ready = () => Boolean(data);
const effectOn = (name) => Boolean(data?.effects?.[name]);

async function load({ force = false } = {}) {
  const client = db();
  const who = me();
  const cid = w.usProfile?.couple_id || '';
  if (!client || !who || !cid) return data;
  if (!force && data && Date.now() - lastAt < 15000) return data;
  if (loading) return loading;
  loading = (async () => {
    try {
      const { data: answer, error } = await client.rpc('get_feste_v1');
      if (error) throw error;
      if (me() !== who || (w.usProfile?.couple_id || '') !== cid) return null;
      data = { crests: Array.isArray(answer?.crests) ? answer.crests : [], effects: { lucine: Boolean(answer?.effects?.lucine), fuochi: Boolean(answer?.effects?.fuochi) }, until: answer?.until || null };
      lastAt = Date.now();
      paintAngolo();
      paintLucine();
      followFuochi();
      maybeMoment();
      w.dispatchEvent(new CustomEvent('us:feste'));
    } catch (error) {
      console.warn('[US Feste]', error?.message || error);
    } finally { loading = null; }
    return data;
  })();
  return loading;
}

// ---------- the angolo: «I vostri stemmi» ----------
function nextCrest(crests) {
  const day = romeDay(), y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)), md = day.slice(5);
  const has = (feast, year) => crests.some((c) => c.feast === feast && Number(c.year) === year);
  const inFeste = m === 12 || md <= '01-06';
  const natale = m === 12 ? y : y - 1, capodanno = m === 12 ? y + 1 : y;
  if (!inFeste) return { feast: 'natale', year: y, hint: 'A dicembre, con la scheda Natale in Gioca' };
  if (!has('natale', natale)) return { feast: 'natale', year: natale, hint: 'Finite insieme una partita della scheda Natale in Gioca' };
  if (!has('capodanno', capodanno)) return { feast: 'capodanno', year: capodanno, hint: md >= '12-31' || m === 1 ? 'Rispondete tutti e due alla domanda di oggi' : 'Dal 31 dicembre, con la domanda di oggi' };
  return null;
}
function paintAngolo() {
  const box = $('usAngoloStemmi');
  if (!box || !data) return;
  const crests = data.crests.slice().sort((a, b) => String(a.earned_at).localeCompare(String(b.earned_at)));
  const day = romeDay(), inFeste = day.slice(5, 7) === '12' || day.slice(5) <= '01-06';
  box.hidden = !crests.length && !inFeste;
  if (box.hidden) { box.innerHTML = ''; return; }
  const next = nextCrest(crests);
  box.innerHTML = `<h3 id="usAngoloStemmiTitle">I vostri stemmi</h3>
    <div class="us-stemmi-row">${crests.map((c) => `<button type="button" class="us-stemmi-item" data-feste-crest="${esc(c.id)}" aria-label="${esc(crestName(c))}">${crestSvg(c, 66)}<b>${esc(crestName(c))}</b></button>`).join('')}${next ? `<div class="us-stemmi-item is-next"><span class="us-stemmi-empty" aria-hidden="true"><span class="us-icon" data-us-icon="sparkle"></span></span><b>${esc(crestName(next))}</b><small>${esc(next.hint)}</small></div>` : ''}</div>`;
}

// ---------- the Lucine on the two of you, at the top (the lunetta, 96 x 46 px, drawn at 3x) ----------
const q = (p0, p1, p2, t) => [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
const SEGS = [[[4, 84], [-2, 14], [62, -4]], [[62, -4], [103, 10], [144, -6]], [[144, -6], [185, 10], [226, -4]], [[226, -4], [290, 14], [284, 84]]];
const GARLAND = (() => {
  let wire = `M${SEGS[0][0].join(' ')}`;
  const bulbs = [];
  SEGS.forEach((sg, k) => { wire += ` Q${sg[1].join(' ')} ${sg[2].join(' ')}`; [0.2, 0.5, 0.8].forEach((t) => bulbs.push(q(...sg, t).map(r1))); if (k < 3) bulbs.push(sg[2]); });
  const cols = ['var(--us-tu,#FF9F6B)', GOLD, 'var(--us-partner,#7FB8FF)'];
  return `<path d="${wire}" fill="none" stroke="#1F3B2A" stroke-width="4" stroke-linecap="round"/><path d="${wire}" fill="none" stroke="#3E6B4D" stroke-width="1.6" stroke-linecap="round"/>`
    + bulbs.map(([x, y], i) => `<g class="us-lucina" data-i="${i}"><circle class="us-lucina-glow" cx="${x}" cy="${y + 9}" r="15" style="fill:${cols[i % 3]}"/><rect x="${x - 3.5}" y="${y - 2}" width="7" height="6" rx="1.5" fill="#2B2A33"/><ellipse class="us-lucina-core" cx="${x}" cy="${y + 10}" rx="6" ry="8.5" style="fill:${cols[i % 3]}" stroke="${INK}" stroke-width="2"/><ellipse cx="${x - 2}" cy="${y + 7}" rx="1.6" ry="2.6" fill="rgba(255,255,255,.7)"/></g>`).join('');
})();
let lucineTimer = 0, tick = 0, allOn = 0;
function light() {
  tick += 1;
  for (const g of d.querySelectorAll('.us-lucine .us-lucina')) g.classList.toggle('on', reducedMotion() || allOn > 0 || (Number(g.dataset.i) + tick) % 3 === 0);
  if (allOn > 0) allOn -= 1;
}
function syncLucineTimer() {
  const on = effectOn('lucine') && !d.hidden && !reducedMotion() && d.querySelector('.us-lucine');
  if (on && !lucineTimer) lucineTimer = setInterval(light, 520);
  if (!on && lucineTimer) { clearInterval(lucineTimer); lucineTimer = 0; }
}
function paintLucine() {
  const on = effectOn('lucine');
  if (on) d.documentElement.dataset.usFesta = 'lucine'; else if (d.documentElement.dataset.usFesta === 'lucine') delete d.documentElement.dataset.usFesta;
  for (const brand of d.querySelectorAll('.us-top-brand')) {
    let svg = brand.querySelector(':scope > .us-lucine');
    if (!on) { svg?.remove(); brand.classList.remove('has-lucine'); continue; }
    if (!svg) {
      brand.insertAdjacentHTML('beforeend', `<svg class="us-lucine" viewBox="0 0 288 138" aria-hidden="true" focusable="false">${GARLAND}</svg>`);
      brand.classList.add('has-lucine');
      // A touch lights them all together for a moment.
      const isola = brand.closest('.top')?.querySelector('.us-isola') || brand;
      if (!isola.dataset.festeTap) { isola.dataset.festeTap = '1'; isola.addEventListener('pointerdown', () => { if (effectOn('lucine')) { allOn = 4; light(); } }); }
    }
  }
  light();
  syncLucineTimer();
}

// ---------- the Fuochi on Oggi: on with the crest, then back to the effect of before ----------
const BEFORE = () => `us:feste:prima:v1:${me()}`;
const DONE = () => `us:feste:fuochi:v1:${me()}`;
async function followFuochi() {
  const look = w.USOggiLook, progression = w.USProgression;
  if (!look || !progression?.setLook || !me()) return;
  const current = look.current?.().effect || 'none';
  if (effectOn('fuochi')) {
    const crest = data.crests.filter((c) => c.feast === 'capodanno').map((c) => c.id).sort().pop() || '';
    if (!crest || store.get(DONE()) === crest) return;
    if (current !== 'fireworks') store.set(BEFORE(), current);
    if (await progression.setLook('effect', 'fireworks')) store.set(DONE(), crest);
    return;
  }
  if (current !== 'fireworks') return;
  const before = store.get(BEFORE());
  const back = before && before !== 'fireworks' && look.usable?.('effect', before) ? before : 'none';
  if (await progression.setLook('effect', back)) store.del(BEFORE());
}

// ---------- the moment a crest arrives (once per person) ----------
let shown = null;
function busy() {
  return Boolean(w.UsIntro?.active?.() || d.querySelector('#usProgressionUnlock.open, .us-level-moment, .us-feste-unlock.open'));
}
function overlay() {
  let root = $('usFesteUnlock');
  if (root) return root;
  d.body.insertAdjacentHTML('beforeend', `<div class="us-progression-unlock us-feste-unlock" id="usFesteUnlock" aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="usFesteUnlockTitle">
    <article class="us-progression-unlock-card">
      <div class="us-progression-unlock-stage" aria-hidden="true"><span class="us-progression-unlock-burst"></span><span class="us-progression-unlock-sparks"></span><div class="us-feste-unlock-crest" id="usFesteUnlockCrest"></div></div>
      <div class="us-feste-unlock-duo" id="usFesteUnlockDuo" aria-hidden="true"></div>
      <span class="us-progression-unlock-kicker">Lo stemma con l’anno</span>
      <h2 id="usFesteUnlockTitle"></h2>
      <p id="usFesteUnlockText"></p>
      <p class="us-progression-unlock-place">Il vostro angolo · I vostri stemmi</p>
      <div class="us-progression-unlock-extra" id="usFesteUnlockExtra" hidden></div>
      <div class="us-progression-unlock-actions"><button type="button" class="primary" id="usFesteUnlockOk">Lo teniamo</button></div>
    </article>
  </div>`);
  root = $('usFesteUnlock');
  $('usFesteUnlockOk').addEventListener('click', closeMoment);
  root.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMoment(); });
  return root;
}
function openMoment(crest, { fresh = true } = {}) {
  const root = overlay();
  shown = { crest, fresh };
  root.dataset.feast = crest.feast;
  $('usFesteUnlockCrest').innerHTML = crestSvg(crest, 118);
  const head = crest.feast === 'natale' ? 'natale' : 'capodanno';
  $('usFesteUnlockDuo').innerHTML = w.UsPersonaggi?.character ? roles().map((role) => w.UsPersonaggi.character(role, { size: 54, head, reaction: 'festa' })).join('') : '';
  $('usFesteUnlockTitle').textContent = crestName(crest);
  $('usFesteUnlockText').textContent = crest.feast === 'natale'
    ? 'Avete finito insieme una partita di Natale. Lo tenete per sempre nel vostro angolo.'
    : 'Avete risposto tutti e due alla domanda delle feste. Lo tenete per sempre nel vostro angolo.';
  const effect = crest.feast === 'natale' ? (effectOn('lucine') ? ['Le Lucine su voi due, in alto', 'Fino al 6 gennaio'] : null) : (effectOn('fuochi') ? ['I Fuochi su Oggi', 'Fino al 6 gennaio'] : null);
  const extra = $('usFesteUnlockExtra');
  extra.hidden = !(fresh && effect);
  extra.innerHTML = fresh && effect ? `<span class="us-progression-unlock-extra-copy"><small>IN PIÙ</small><b>${esc(effect[0])}</b><span>${esc(effect[1])}</span></span>` : '';
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');
  // The card keeps its scroll from the last time it was open: back to the top once it shows.
  const card = root.querySelector('.us-progression-unlock-card');
  if (card) card.scrollTop = 0;
  w.UsFeedback?.success?.();
  requestAnimationFrame(() => { $('usFesteUnlockOk')?.focus({ preventScroll: true }); if (card) card.scrollTop = 0; });
}
function closeMoment() {
  const root = $('usFesteUnlock');
  if (!root?.classList.contains('open')) return;
  root.classList.remove('open');
  root.setAttribute('aria-hidden', 'true');
  const crest = shown?.crest;
  const fresh = shown?.fresh;
  shown = null;
  if (crest && fresh && !crest.seen) {
    crest.seen = true;
    db()?.rpc('see_crest_v1', { p_crest: crest.id }).then(() => {}, () => {});
  }
  setTimeout(maybeMoment, 400);
}
function maybeMoment() {
  if (!data || busy()) return;
  const crest = data.crests.filter((c) => !c.seen).sort((a, b) => String(a.earned_at).localeCompare(String(b.earned_at)))[0];
  if (crest) openMoment(crest);
}

// ---------- wiring ----------
d.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-feste-crest]');
  if (!button || !data) return;
  const crest = data.crests.find((c) => c.id === button.dataset.festeCrest);
  if (crest) openMoment(crest, { fresh: false });
});
w.addEventListener('us-identity-change', () => {
  data = null; lastAt = 0; loading = null;
  if (!me() || !w.usProfile?.couple_id) {
    paintAngolo();
    paintLucine();
    syncLucineTimer();
    return;
  }
  load({ force: true });
});
// A round finished or a question answered moves the progression: a crest may have come.
w.addEventListener('us:progression-updated', () => load());
w.addEventListener('us:intro-done', () => maybeMoment());
d.addEventListener('visibilitychange', () => { syncLucineTimer(); if (!d.hidden) load({ force: Date.now() - lastAt > 300000 }); });
let tries = 0;
const boot = () => { if (w.usProfile?.couple_id) load({ force: true }); else if (tries++ < 40) setTimeout(boot, 500); };
if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();

w.UsFeste = Object.freeze({ load, ready, effectOn, crests: () => (data?.crests || []).slice(), seal, flutes, nextCrest, open: openMoment, close: closeMoment });
})();
