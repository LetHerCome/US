// US — the intro with the avatars (tavola «L'intro di US con gli avatar», approved 13/12/2026).
// Patch 1.7.2 (tavola «Il primo giorno», approved 22/12/2026): four stops on the real Oggi, the
// question, the Ti penso, the notifications, where you are. The rest is told by US vi ricorda, one
// thing a day (us-ricorda.js, «scopri»); the avatar and the colour are asked once, in the setup.
// Your avatar lights the real thing, looks at it and says it; the other person's answers a line.
// Once per person on their own phone (everyone again with the 1.7.0); «Salta» always; «Rivedi
// l'intro» in the Profilo starts it again. It lights and explains, never acts for anyone:
// nothing is tapped or sent on your behalf. Gioca and Play Us get their own short tour the first
// time Gioca opens.
(() => {
'use strict';
if (window.UsIntro) return;
const d = document, w = window;
const $ = (id) => d.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// v3 (13/12/2026, 1.7.0): who has seen the longer one does not see the four stops again.
// Gioca has a short tour of its own (Play Us, the tokens), the first time you open it.
const SEEN = (tour = 'oggi') => (tour === 'gioca' ? `us:intro:gioca:v1:${w.usProfile?.id || ''}` : `us:intro:v3:${w.usProfile?.id || ''}`);
const reduced = () => d.documentElement?.dataset?.usMotion === 'reduced' || Boolean(w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
const store = { get: (k) => { try { return w.localStorage?.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { w.localStorage?.setItem(k, v); } catch (_) { /* private mode: it can show again */ } } };

const P = () => w.UsPersonaggi;
const me = () => P()?.myRole?.() || 'francesco';
const other = () => (me() === 'beatrice' ? 'francesco' : 'beatrice');
function nameOf(role, fallback) {
  // nameForRole answers «La tua persona» / «Tu» when there is no name: the caller's fallback reads better mid-sentence.
  try { const n = w.UsIdentity?.current?.()?.nameForRole?.(role); return n && n !== 'La tua persona' && n !== 'Tu' ? n : fallback; } catch (_) { return fallback; }
}
const visible = (el) => { if (!el || el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const firstVisible = (selector) => [...d.querySelectorAll(selector)].find(visible) || null;

const profiles = () => { try { return w.UsCoupleContext?.snapshot?.()?.profiles || []; } catch (_) { return []; } };
const paired = () => ['francesco', 'beatrice'].every((role) => profiles().some((x) => x?.role === role));
// What the other person's line can honestly say: the daily question as it stands, their Come stai.
const ritual = () => $('usDailyRitual')?.dataset?.state || '';
// The stops. target: what is lit (none for a stop without one); other: the other person's line;
// expr/otherExpr: the two faces.
// The notifications: only in the first intro after the first access, only while they are off. The
// position is asked by the distance itself, when you touch it.
let pushKind = '';
const pushWanted = () => pushKind === 'inactive';
function steps({ firstRun = false } = {}) {
  const name = nameOf(me(), ''), theirs = nameOf(other(), 'la tua persona'), some = theirs === 'la tua persona';
  const toMake = Boolean(P()?.locked?.(me()));
  // iPhone (App Review 5.1.1(iv)): «Continua» only, then the system's own question.
  const plain = w.UsPlatform?.asksPlainly === true;
  return [
    // Whole sentences, with and without the name, so the English dictionary finds each one.
    { id: 'domanda', target: () => firstVisible('#usDailyRitual'), optional: true, expr: 'felice',
      say: `${name ? `Ciao ${name}!` : 'Ciao!'} Ogni giorno qui c’è una domanda per voi due. Rispondi, poi leggi cosa ha scritto ${theirs}.`,
      other: () => (ritual() === 'invited' ? 'Io ho già risposto…' : ['waiting', 'ready', 'revealed'].includes(ritual()) ? 'Ora tocca a me.' : 'Comincia tu, dai.'), otherExpr: 'occhiolino' },
    { id: 'tipenso', target: () => firstVisible('#thinkButton'), round: true, expr: 'curioso',
      say: `Questo è il Ti penso: toccalo e ${theirs} lo riceve sul telefono. Tanti tocchi, tanti cuori.`,
      other: 'Arrivato ♡', otherExpr: 'innamorato' },
    ...(firstRun ? [{ id: 'notifiche', act: 'push', wanted: pushWanted, expr: 'curioso', ...(plain ? { cta: 'Continua', noSkip: true } : { later: 'Non ora', cta: 'Attiva le notifiche' }),
      say: plain ? (some ? 'US può dirti quando la tua persona ti pensa, anche da chiusa. Cosa ricevere lo scegli tu.' : `US può dirti quando ${theirs} ti pensa, anche da chiusa. Cosa ricevere lo scegli tu.`) : some ? 'Vuoi sapere quando la tua persona ti pensa, anche a US chiusa? Attiva le notifiche: cosa ricevere lo scegli tu.' : `Vuoi sapere quando ${theirs} ti pensa, anche a US chiusa? Attiva le notifiche: cosa ricevere lo scegli tu.` }] : []),
    { id: 'profilo', target: () => firstVisible('#home [data-us-self], .top [data-us-self]'), round: true, expr: 'bacio', otherExpr: 'bacio', duo: true,
      say: toMake ? 'Qui in alto ci sono io, ancora da sbloccare: toccami e creami quando vuoi. Il resto te lo racconto un po’ alla volta, una cosa al giorno.' : 'Qui in alto ci sono io: toccami per cambiarmi. Il resto te lo racconto un po’ alla volta, una cosa al giorno.', cta: 'Entra in US' }
  ];
}

// Gioca, the first time it opens (founder, 13/12/2026): the games in turns, the tokens, Play Us.
function giocaSteps() {
  const theirs = nameOf(other(), 'la tua persona');
  return [
    { id: 'giochi', target: () => firstVisible('#quiz .us-gv2-giostra, #quiz .us-gv2-game-grid'), expr: 'felice',
      say: 'Qui ci sono i giochi da fare in due, a turni: ognuno risponde quando può, poi scoprite insieme le risposte.',
      other: 'Io rispondo stasera.', otherExpr: 'occhiolino', cta: 'Avanti' },
    { id: 'gettoni', target: () => firstVisible('#usGv2Tokens'), pill: true, expr: 'curioso',
      say: 'Ogni partita nuova usa un gettone: li vedi qui, e il giorno dopo tornano.' },
    { id: 'playus', target: () => firstVisible('#usPlayUsCard > *, #usPlayUsTile > *'), expr: 'festa',
      say: `E questo è Play Us, l’unico da fare nello stesso momento: sfidi ${theirs} e, se accetta, giocate insieme otto tappe in sei minuti. Una partita al giorno.`,
      other: 'Ti batto io, vedrai.', otherExpr: 'occhiolino', cta: 'Giochiamo' }
  ];
}

let root = null, list = [], at = 0, tour = 'oggi', open = false, returnFocus = null, timers = [], closing = 0;
// A stop whose thing is not on screen yet is waited for a moment, then left out (27/11/2026).
const TARGET_WAIT = 1500;
let waitUntil = 0, waitTimer = 0, settleTimer = 0;
// optional: the stop is told anyway, without the light (the welcome).
const ready = (step) => !step?.target || step.optional || Boolean(step.target());
function settle() {
  if (Date.now() < waitUntil) return;
  list = list.filter((step, i) => i <= at || ready(step));
}
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
function clearTimers() { timers.forEach(clearTimeout); timers = []; }

function build() {
  if (root) return root;
  root = d.createElement('div');
  root.className = 'us-intro';
  root.id = 'usIntro';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'usIntroSay');
  root.hidden = true;
  root.innerHTML = `<div class="us-intro-hole is-none" data-intro-hole></div>
    <div class="us-intro-guide" data-intro-guide aria-hidden="true"></div>
    <div class="us-intro-other" data-intro-other aria-hidden="true"><p class="us-intro-other-say" data-intro-other-say></p><span data-intro-other-char></span></div>
    <div class="us-intro-bubble" data-intro-bubble>
      <p class="us-intro-say" id="usIntroSay" aria-live="polite"></p>
      <div class="us-intro-foot"><span class="us-intro-dots" data-intro-dots aria-hidden="true"></span><span class="us-intro-btns"><button type="button" class="us-intro-skip" data-intro-skip>Salta</button><button type="button" class="us-intro-next" data-intro-next>Avanti</button></span></div>
    </div>`;
  d.body.appendChild(root);
  root.addEventListener('click', (event) => {
    if (event.target.closest('[data-intro-next]')) { next(); return; }
    // «Non ora» on a stop that asks something: only that stop is left.
    if (event.target.closest('[data-intro-skip]')) { if (list[at]?.later) next({ act: false }); else finish(); return; }
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); finish(); }
    // The focus stays inside the intro's buttons (Salta, Avanti) while it is open.
    if (event.key === 'Tab') {
      const buttons = [...root.querySelectorAll('button')].filter((b) => !b.hidden && !b.disabled && !b.closest('[hidden]'));
      const i = buttons.indexOf(d.activeElement);
      if (event.shiftKey && i <= 0) { event.preventDefault(); buttons[buttons.length - 1]?.focus(); }
      else if (!event.shiftKey && i === buttons.length - 1) { event.preventDefault(); buttons[0]?.focus(); }
    }
  });
  w.addEventListener('resize', () => { if (open) place(list[at]); });
  w.addEventListener('scroll', () => { if (open) place(list[at]); }, { passive: true, capture: true });
  return root;
}

// o: { expr, look, size }: an avatar looks where it is told.
function character(role, o = {}) {
  try { return P()?.character?.(role, { size: o.size || 72, reaction: '', ...(o.expr ? { expr: o.expr } : {}), ...(o.look ? { look: o.look } : {}) }) || ''; } catch (_) { return ''; }
}

// Where things go: the light around the target; your avatar next to it, on the side with room,
// its head turned to it; the bubble beyond the avatar, its tail pointing at it; the other
// avatar on the far side. The last stop puts the two side by side.
const G = () => Math.round(Math.min(84, w.innerWidth * 0.2));
function spot(step) {
  const vw = w.innerWidth, vh = w.innerHeight, g = G();
  const target = step?.target?.() || null;
  if (!target) return { vw, vh, g, r: null, below: false, gx: 20, gy: vh * 0.56, look: [0.3, 0] };
  const r = target.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const big = r.height > vh * 0.5; // a whole page lit: the avatar stands inside it, low
  const below = !big && cy < vh / 2; // the target is high: avatar and bubble go under it
  let gx = Math.min(vw - g - 12, Math.max(12, step.round ? cx - g * 1.3 : r.left + 14));
  if (step.duo) gx = Math.max(12, vw / 2 - g - 6);
  const gy = big ? vh * 0.5 : below ? Math.min(r.bottom + 14, vh - g - 200) : r.top - g - 14;
  // The head turns to the light: sideways by where it is, up or down by which side the avatar stands.
  const dx = (cx - (gx + g / 2)) / Math.max(60, vw / 3);
  const look = step.duo ? [0.2, 0] : big ? [0.4, -0.3] : [Math.max(-0.6, Math.min(0.6, dx)), below ? -0.5 : 0.6];
  return { vw, vh, g, r, below, gx, gy, look };
}
function paintGuide(step, s) {
  const guide = root?.querySelector('[data-intro-guide]');
  if (!guide || !step) return;
  guide.innerHTML = character(me(), { expr: step.expr || 'normale', look: s.look, size: s.g });
}
function place(step) {
  if (!root || !step) return;
  const { vw, vh, g, r, below, gx, gy } = spot(step);
  const guide = root.querySelector('[data-intro-guide]'), hole = root.querySelector('[data-intro-hole]'), bubble = root.querySelector('[data-intro-bubble]');
  if (r) {
    const pad = step.round ? 6 : 8;
    hole.classList.remove('is-none');
    hole.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;border-radius:${step.round || step.pill ? '999px' : '26px'}`;
  } else {
    hole.classList.add('is-none');
    hole.style.cssText = '';
  }
  guide.style.width = `${g}px`;
  guide.style.transform = `translate(${Math.round(gx)}px,${Math.round(gy)}px)`;
  const tail = Math.min(vw - 64, Math.max(28, gx + g / 2 - 16));
  bubble.style.setProperty('--us-intro-tail', `${tail}px`);
  bubble.classList.toggle('is-up', below);
  const bh = bubble.offsetHeight || 140;
  const top = below ? gy + g + 12 : gy - bh - 12;
  const bubbleTop = Math.round(Math.max(12, Math.min(vh - bh - 12, top)));
  bubble.style.top = `${bubbleTop}px`;
  // The other person: beside you at the end, else on the side away from the bubble.
  const o = root.querySelector('[data-intro-other]');
  o.classList.toggle('is-duo', Boolean(step.duo));
  if (step.duo) { o.style.setProperty('--us-intro-duo', `${g}px`); o.style.top = `${Math.round(gy)}px`; o.style.left = `${Math.round(vw / 2 + 6)}px`; o.style.right = 'auto'; }
  else { o.style.left = ''; o.style.right = ''; o.style.top = below ? `${Math.round(Math.min(vh - 150, bubbleTop + bh + 24))}px` : `${Math.round(Math.max(90, bubbleTop - 150))}px`; }
}

// The thing of a stop in the middle of the screen (founder, 13/12/2026: on Gioca the Play Us card
// and the tokens were off screen, the light and the words with them): the page scrolls to it,
// back up for the next one if it is higher, and the light follows while it moves. Taller than
// most of the screen, its top goes under the head of the page instead.
let scrolledFrom = null, follow = 0;
function bringIntoView(step) {
  const target = step?.target?.() || null;
  if (!target?.getBoundingClientRect) return;
  const vh = w.innerHeight, r = target.getBoundingClientRect();
  const tall = r.height > vh * 0.6;
  const want = tall ? Math.min(96, vh * 0.12) : (vh - r.height) / 2;
  const dy = r.top - want;
  if (Math.abs(dy) < 24) return;
  if (scrolledFrom === null) scrolledFrom = { x: w.scrollX || 0, y: w.scrollY || 0 };
  try { target.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } catch (_) { target.scrollIntoView?.(); }
  // the light and the avatars follow the page until it stops (a smooth scroll takes ~0.4 s)
  const until = Date.now() + (reduced() ? 60 : 900);
  cancelAnimationFrame(follow);
  const tick = () => { if (!open) return; place(list[at]); if (Date.now() < until) follow = requestAnimationFrame(tick); else paintGuide(list[at], spot(list[at])); };
  follow = requestAnimationFrame(tick);
}

// The last stop says its own words: «Entra in US» the first time, «Fine» from the Profilo.
let forced = false;
function paintFoot() {
  const step = list[at];
  if (!root || !step) return;
  const nextBtn = root.querySelector('[data-intro-next]'), skip = root.querySelector('[data-intro-skip]');
  const last = at === list.length - 1;
  nextBtn.textContent = last ? (forced ? 'Fine' : step.cta || 'Fine') : step.cta || 'Avanti';
  skip.textContent = step.later || 'Salta';
  skip.hidden = last || Boolean(step.noSkip);
  root.querySelector('[data-intro-dots]').innerHTML = list.map((_, i) => `<i${i === at ? ' class="is-on"' : ''}></i>`).join('');
}

function paint() {
  clearTimeout(waitTimer); waitTimer = 0;
  const step = list[at];
  if (!step) return finish();
  // A question already answered (notifications on) is left out at once.
  if (step.wanted && !step.wanted()) { list.splice(at, 1); return paint(); }
  if (!ready(step)) {
    if (Date.now() < waitUntil) { waitTimer = setTimeout(paint, 120); return; }
    list.splice(at, 1);
    return paint();
  }
  settle();
  const guide = root.querySelector('[data-intro-guide]');
  paintGuide(step, spot(step));
  if (!reduced()) { guide.classList.remove('is-hop'); void guide.offsetWidth; guide.classList.add('is-hop'); }
  root.querySelector('#usIntroSay').textContent = step.say;
  paintFoot();
  root.dataset.step = step.id;
  clearTimers();
  try { w.UsAngolo?.isola?.(false); } catch (_) { /* no island yet */ }
  const o = root.querySelector('[data-intro-other]');
  o.classList.remove('is-on');
  const line = typeof step.other === 'function' ? step.other() : step.other;
  if ((line || step.duo) && paired() && P()?.character) {
    o.querySelector('[data-intro-other-char]').innerHTML = character(other(), { expr: step.otherExpr || '', look: step.duo ? [-0.2, 0] : [-0.3, 0], size: step.duo ? G() : 56 });
    const say = o.querySelector('[data-intro-other-say]');
    say.textContent = line || '';
    say.hidden = !line;
    later(() => o.classList.add('is-on'), reduced() ? 200 : step.duo ? 300 : 900);
  }
  place(step);
  requestAnimationFrame(() => place(step));
  bringIntoView(step);
  // The hello never waits: right after the first access the question may still be on its way. Its
  // light comes on when it does.
  if (step.optional && !step.target()) {
    const late = () => {
      if (!open || list[at] !== step) return;
      if (!step.target()) { later(late, 150); return; }
      paintGuide(step, spot(step)); place(step); bringIntoView(step);
    };
    later(late, 150);
  }
}

// What «Attiva» does: the phone asks; the tour goes on meanwhile and a toast says how it went.
function act(step) {
  if (step.act === 'push') {
    Promise.resolve(w.UsNotifications?.enable?.()).then((r) => {
      Promise.resolve().then(() => w.refreshWebPushUi?.()).catch(() => {});
      // No toast when it is on: it covered the two of the last stop, and the phone has just asked.
      if (r?.ok) pushKind = 'active';
      else if (r?.kind === 'denied') w.toast?.('Permesso negato: puoi consentirle dalle impostazioni del telefono');
    }).catch(() => {});
  }
}
function next({ act: doIt = true } = {}) {
  if (waitTimer) return; // the next stop is still being waited for
  if (doIt && list[at]?.act) act(list[at]);
  if (at >= list.length - 1) return finish();
  at += 1;
  paint();
  w.UsFeedback?.selection?.();
}

function finish() {
  if (!open) return;
  open = false;
  clearTimers();
  clearTimeout(waitTimer); waitTimer = 0;
  clearTimeout(settleTimer);
  store.set(SEEN(tour), '1');
  cancelAnimationFrame(follow);
  if (scrolledFrom) { try { w.scrollTo({ left: scrolledFrom.x, top: scrolledFrom.y, behavior: reduced() ? 'auto' : 'smooth' }); } catch (_) { w.scrollTo?.(scrolledFrom.x, scrolledFrom.y); } }
  scrolledFrom = null;
  root.classList.remove('is-open');
  const done = () => { root.hidden = true; d.documentElement.classList.remove('us-intro-open'); };
  if (reduced()) done(); else closing = setTimeout(done, 260);
  returnFocus?.focus?.({ preventScroll: true });
  returnFocus = null;
  w.dispatchEvent?.(new CustomEvent('us:intro-done'));
}

// force: «Rivedi l'intro» from the Profilo; otherwise only the first time, on this phone.
// tour: 'oggi' (the intro) or 'gioca' (its own short tour, on Gioca).
function start({ force = false, tour: which = 'oggi', firstRun = false } = {}) {
  if (open || !w.usProfile?.id) return false;
  if (!force && store.get(SEEN(which))) return false;
  build();
  clearTimeout(closing); // a closing fade still running must not hide the intro that starts again
  const page = which === 'gioca' ? 'quiz' : 'home';
  if (typeof w.go === 'function' && !$(page)?.classList.contains('active')) w.go(page, { nav: true });
  w.closeModal?.();
  forced = force; tour = which; scrolledFrom = null;
  // Every stop: its thing is looked for when it is reached.
  if (firstRun) {
    pushKind = '';
    const n = w.UsNotifications;
    if (n?.supported?.()) Promise.resolve(n.getState?.()).then((x) => { pushKind = x?.kind || ''; }).catch(() => {});
  }
  list = which === 'gioca' ? giocaSteps() : steps({ firstRun });
  if (!list.length) return false;
  at = 0;
  open = true;
  waitUntil = Date.now() + TARGET_WAIT;
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => { if (open) { settle(); paintFoot(); } }, TARGET_WAIT + 20);
  returnFocus = d.activeElement;
  d.documentElement.classList.add('us-intro-open');
  root.hidden = false;
  void root.offsetWidth;
  root.classList.add('is-open');
  paint();
  requestAnimationFrame(() => root.querySelector('[data-intro-next]')?.focus({ preventScroll: true }));
  return true;
}

// Who already has US (founder 26/11/2026): with the update the intro shows once to them too, on
// Oggi, when both of you are in and nothing else is open. Whoever is still in the first setup
// gets it from onboarding.js instead, right after «Entra in US».
const setupPending = () => Boolean(store.get(`us:setup:v1:pending:${w.usProfile?.id || ''}`));
const somethingOpen = () => {
  const shown = (el) => { if (!el || el.hidden || el.closest('[hidden]')) return false; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  // The sign-in and first-run screens (#authOverlay holds #usOnboarding) and the device setup.
  if (shown($('authOverlay')) || shown($('usDeviceSetup'))) return true;
  if (d.body?.getAttribute?.('data-us-surface') === 'open' || d.body?.classList?.contains('us-look-open')) return true;
  return [...d.querySelectorAll('[aria-modal="true"]')].some((el) => el.id !== 'usIntro' && !el.closest('[hidden],[aria-hidden="true"]') && el.getBoundingClientRect().height > 0);
};
let autoTries = 0;
// An automated browser (the test suite) is not surprised by it, unless a test asks (__usIntroAuto).
const automated = () => Boolean(w.navigator?.webdriver) && !w.__usIntroAuto;
function autoStart() {
  if (open || store.get(SEEN()) || autoTries > 60 || automated()) return;
  autoTries += 1;
  const ready = w.usProfile?.id && w.usProfile?.couple_id && paired() && !setupPending()
    && $('home')?.classList.contains('active') && !d.hidden
    && !d.documentElement.classList.contains('us-app-locked') && !somethingOpen()
    // Never over the opening (28/11/2026): the two fly into the island first.
    && !d.documentElement.classList.contains('us-launch-play');
  if (ready) { start(); return; }
  setTimeout(autoStart, 1500);
}
const boot = () => setTimeout(autoStart, 2500);
if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
// The Gioca tour: when Gioca becomes the page, after the intro, with nothing else open.
let giocaTimer = 0;
function giocaMaybe() {
  clearTimeout(giocaTimer);
  if (open || !$('quiz')?.classList.contains('active') || automated() || !w.usProfile?.id) return;
  if (!store.get(SEEN()) || store.get(SEEN('gioca')) || !paired()) return;
  // The hub paints Play Us a moment after the page opens.
  giocaTimer = setTimeout(() => {
    if (!open && $('quiz')?.classList.contains('active') && !d.hidden && !somethingOpen()) start({ tour: 'gioca' });
  }, 1200);
}
const watchGioca = () => { const q = $('quiz'); if (q && w.MutationObserver) new MutationObserver(giocaMaybe).observe(q, { attributes: true, attributeFilter: ['class'] }); };
if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', watchGioca, { once: true }); else watchGioca();
d.addEventListener('visibilitychange', () => { if (!d.hidden && !open && !store.get(SEEN())) { autoTries = 0; setTimeout(autoStart, 1500); } });

w.UsIntro = Object.freeze({ start, stop: finish, active: () => open, isOpen: () => open, seen: (which = 'oggi') => Boolean(store.get(SEEN(which))) });
})();
