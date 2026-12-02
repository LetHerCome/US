// Le feste (founder, 02/12/2026; tavola «Buon anno nuovo», sezione «Le feste»,
// approvata con le scelte finali): every feast brings a hat (personaggi.js), a
// crest with the year and an effect. The crests are earned on the server
// (migration 20261202170607_feste_stemmi): Natale with a round of la scheda
// «Natale», Capodanno with both answers to the question of a day between 31/12
// and 6/01. Natale is the stamp with the tree behind the two of you, Capodanno
// the medal with the star. They stay for ever in the angolo, «I vostri stemmi»;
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
const ell = (x, y, rx, ry) => `M${x - rx} ${y} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;
const r1 = (n) => Math.round(n * 10) / 10;
const star4 = (x, y, r) => `<path d="M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r} Z" fill="#fff"/>`;
const star5 = (x, y, R, r) => Array.from({ length: 10 }, (_, i) => { const an = (-90 + i * 36) * Math.PI / 180, rr = i % 2 ? r : R; return `${i ? 'L' : 'M'}${r1(x + Math.cos(an) * rr)} ${r1(y + Math.sin(an) * rr)}`; }).join(' ') + ' Z';
const NAMES = { natale: 'Natale', capodanno: 'Capodanno' };
let uid = 0;

function roles() {
  const mine = w.UsPersonaggi?.myRole?.() || (w.usProfile?.role === 'beatrice' ? 'beatrice' : 'francesco');
  return [mine, mine === 'beatrice' ? 'francesco' : 'beatrice'];
}

// Capodanno: a gold medal on a ribbon in your two colours, night-blue enamel,
// the star, the year and CAPODANNO along the bottom.
function medal(year, size = 120) {
  const id = `usf${uid += 1}`, cx = 60, cy = 98;
  const defs = `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF0B8"/><stop offset=".45" stop-color="#F1C760"/><stop offset="1" stop-color="#B9852A"/></linearGradient>`
    + `<radialGradient id="${id}e" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#3B3592"/><stop offset="1" stop-color="#1A1648"/></radialGradient>`
    + `<path id="${id}t" d="M${cx - 21} ${cy + 4} A21 21 0 0 0 ${cx + 21} ${cy + 4}"/></defs>`;
  const ribbon = `<path d="M22 6 L52 6 L${cx + 1} 70 L${cx - 13} 70 Z" style="fill:var(--us-tu,#FF9F6B)"/><path d="M68 6 L98 6 L${cx + 13} 70 L${cx - 1} 70 Z" style="fill:var(--us-partner,#7FB8FF)"/>`
    + `<path d="M37 6 L${cx - 6} 70 M83 6 L${cx + 6} 70" stroke="#F3D27A" stroke-width="2.4"/>`
    + `<path d="M22 6 L52 6 L${cx + 1} 70 L${cx - 13} 70 Z M68 6 L98 6 L${cx + 13} 70 L${cx - 1} 70 Z" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`
    + `<path d="M${cx - 13} 70 L${cx} 52 L${cx + 13} 70" fill="rgba(0,0,0,.18)"/>`;
  const ring = `<rect x="${cx - 7}" y="58" width="14" height="10" rx="4" fill="url(#${id}g)" stroke="${INK}" stroke-width="2.2"/>`;
  const rim = `<path d="${ell(cx, cy, 38, 38)}" fill="url(#${id}g)" stroke="${INK}" stroke-width="2.6"/>`
    + `<circle cx="${cx}" cy="${cy}" r="35" fill="none" stroke="#B9852A" stroke-width="2" stroke-dasharray="1.6 2.4" opacity=".8"/>`
    + `<path d="${ell(cx, cy, 30, 30)}" fill="url(#${id}e)" stroke="${INK}" stroke-width="2"/>`
    + `<circle cx="${cx}" cy="${cy}" r="27" fill="none" stroke="#F3D27A" stroke-width=".9" opacity=".7"/>`;
  const emblem = `<path d="${star5(cx, cy - 16, 6.2, 2.6)}" fill="#FFE07A" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`;
  const text = `<text x="${cx}" y="${cy + 6}" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-weight="600" font-size="17" fill="#FFE7A3" letter-spacing=".3">${esc(year)}</text>`
    + `<text font-family="Figtree,sans-serif" font-weight="800" font-size="5.8" letter-spacing="1.6" fill="#F3D27A"><textPath href="#${id}t" startOffset="50%" text-anchor="middle">CAPODANNO</textPath></text>`;
  const gloss = `<path d="M${cx - 31} ${cy - 12} A33 33 0 0 1 ${cx - 8} ${cy - 33}" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="2.6" stroke-linecap="round"/>`;
  const glint = `<g class="us-stemma-glint">${star4(cx + 30, cy - 28, 6)}${star4(cx - 33, cy + 22, 3.6)}</g>`;
  return `<svg class="us-stemma is-medaglia" viewBox="0 0 120 142" width="${size}" height="${Math.round(size * 142 / 120)}" aria-hidden="true" focusable="false">${defs}${ribbon}${ring}${rim}${emblem}${text}${gloss}${glint}</svg>`;
}

// Natale: a perforated stamp, a snowy night with the tree behind the two of
// you in the Natale hat, NATALE above the year. Each couple's is their own.
function stamp(year, size = 110) {
  const id = `usf${uid += 1}`, W = 110, H = 136, ix = 10, iy = 10, iw = W - 20, ih = 86;
  const holes = [];
  for (let x = 7; x <= W - 7; x += 8) holes.push(ell(x, 0, 3, 3), ell(x, H, 3, 3));
  for (let y = 8; y <= H - 8; y += 8) holes.push(ell(0, y, 3, 3), ell(W, y, 3, 3));
  const defs = `<defs><mask id="${id}k"><rect x="-2" y="-2" width="${W + 4}" height="${H + 4}" fill="#fff"/><path d="${holes.join(' ')}" fill="#000"/></mask>`
    + `<linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0F2C22"/><stop offset="1" stop-color="#1B4D3A"/></linearGradient></defs>`;
  const paper = `<g mask="url(#${id}k)"><rect x="0" y="0" width="${W}" height="${H}" fill="#FFFBF2"/></g>`;
  const scene = `<path d="M${ix} ${iy + ih - 14} Q${ix + 30} ${iy + ih - 22} ${ix + iw} ${iy + ih - 12} V${iy + ih} H${ix} Z" fill="#EAF2F5"/>`
    + Array.from({ length: 16 }, (_, i) => `<circle cx="${ix + 6 + (i * 37) % (iw - 10)}" cy="${iy + 6 + (i * 23) % (ih - 30)}" r="${i % 3 ? 1 : 1.5}" fill="#fff" opacity=".85"/>`).join('')
    + `<path d="M${ix + iw / 2} ${iy + 14} l12 18 h-6 l10 14 h-7 l9 13 h-36 l9 -13 h-7 l10 -14 h-6 Z" fill="#3E8C5E" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`
    + `<path d="${star5(ix + iw / 2, iy + 12, 4.4, 1.8)}" fill="#FFE07A" stroke="${INK}" stroke-width=".8"/>`;
  const P = w.UsPersonaggi;
  const ch = (role, x) => {
    if (!P?.character) return '';
    const svg = P.character(role, { size: 100, head: 'natale', face: null, mood: '', reaction: '', thing: '' });
    return svg.replace(/^<svg[^>]*>/, `<svg x="${x}" y="${iy + ih - 50}" width="44" height="41" viewBox="-4 6 108 100" overflow="visible">`);
  };
  const [a, b] = roles();
  const win = `<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" rx="3" fill="url(#${id}s)"/>${scene}${ch(a, ix + 4)}${ch(b, ix + iw - 50)}<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" rx="3" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
  const text = `<text x="${ix}" y="${H - 29}" font-family="Figtree,sans-serif" font-weight="800" font-size="6.6" letter-spacing="1.4" fill="#B23A3C">NATALE</text>`
    + `<text x="${ix - 1}" y="${H - 11}" font-family="Fraunces,Georgia,serif" font-weight="600" font-size="19" fill="${INK}">${esc(year)}</text>`
    + `<text x="${ix + iw}" y="${H - 12}" text-anchor="end" font-family="Figtree,sans-serif" font-weight="800" font-size="6" letter-spacing="1" fill="#8A8172">US</text>`;
  return `<svg class="us-stemma is-francobollo" viewBox="-3 -3 ${W + 6} ${H + 6}" width="${size}" height="${Math.round(size * (H + 6) / (W + 6))}" aria-hidden="true" focusable="false">${defs}<g class="us-stemma-paper">${paper}</g>${win}${text}</svg>`;
}
const crestSvg = (crest, size) => (crest.feast === 'natale' ? stamp(crest.year, size) : medal(crest.year, size * 1.06));
const crestName = (crest) => `${NAMES[crest.feast] || ''} ${crest.year}`;

// ---------- the server's answer ----------
let data = null, loading = null, lastAt = 0;
const ready = () => Boolean(data);
const effectOn = (name) => Boolean(data?.effects?.[name]);

async function load({ force = false } = {}) {
  const client = db();
  if (!client || !me() || !w.usProfile?.couple_id) return data;
  if (!force && data && Date.now() - lastAt < 15000) return data;
  if (loading) return loading;
  loading = (async () => {
    try {
      const { data: answer, error } = await client.rpc('get_feste_v1');
      if (error) throw error;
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

// ---------- the Lucine on the US symbol ----------
const q = (p0, p1, p2, t) => [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
const SEGS = [[[52, 120], [40, 86], [58, 56]], [[58, 56], [93, 74], [128, 50]], [[128, 50], [163, 74], [198, 56]], [[198, 56], [216, 86], [204, 120]]];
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
      brand.insertAdjacentHTML('beforeend', `<svg class="us-lucine" viewBox="0 0 256 256" aria-hidden="true" focusable="false">${GARLAND}</svg>`);
      brand.classList.add('has-lucine');
      // A touch lights them all together for a moment.
      if (!brand.dataset.festeTap) { brand.dataset.festeTap = '1'; brand.addEventListener('pointerdown', () => { if (effectOn('lucine')) { allOn = 4; light(); } }); }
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
  const card = root.querySelector('.us-progression-unlock-card');
  if (card) card.scrollTop = 0;
  $('usFesteUnlockCrest').innerHTML = crestSvg(crest, 118);
  const head = crest.feast === 'natale' ? 'natale' : 'capodanno';
  $('usFesteUnlockDuo').innerHTML = w.UsPersonaggi?.character ? roles().map((role) => w.UsPersonaggi.character(role, { size: 54, head, reaction: 'festa' })).join('') : '';
  $('usFesteUnlockTitle').textContent = crestName(crest);
  $('usFesteUnlockText').textContent = crest.feast === 'natale'
    ? 'Avete finito insieme una partita di Natale. Lo tenete per sempre nel vostro angolo.'
    : 'Avete risposto tutti e due alla domanda delle feste. Lo tenete per sempre nel vostro angolo.';
  const effect = crest.feast === 'natale' ? (effectOn('lucine') ? ['Le Lucine sul simbolo US', 'Fino al 6 gennaio'] : null) : (effectOn('fuochi') ? ['I Fuochi su Oggi', 'Fino al 6 gennaio'] : null);
  const extra = $('usFesteUnlockExtra');
  extra.hidden = !(fresh && effect);
  extra.innerHTML = fresh && effect ? `<span class="us-progression-unlock-extra-copy"><small>IN PIÙ</small><b>${esc(effect[0])}</b><span>${esc(effect[1])}</span></span>` : '';
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');
  w.UsFeedback?.success?.();
  requestAnimationFrame(() => $('usFesteUnlockOk')?.focus({ preventScroll: true }));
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
w.addEventListener('us-identity-change', () => { data = null; load({ force: true }); });
// A round finished or a question answered moves the progression: a crest may have come.
w.addEventListener('us:progression-updated', () => load());
w.addEventListener('us:intro-done', () => maybeMoment());
d.addEventListener('visibilitychange', () => { syncLucineTimer(); if (!d.hidden) load({ force: Date.now() - lastAt > 300000 }); });
let tries = 0;
const boot = () => { if (w.usProfile?.couple_id) load({ force: true }); else if (tries++ < 40) setTimeout(boot, 500); };
if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();

w.UsFeste = Object.freeze({ load, ready, effectOn, crests: () => (data?.crests || []).slice(), medal, stamp, nextCrest, open: openMoment, close: closeMoment });
})();
