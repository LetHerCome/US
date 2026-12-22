// US Game V2 — Gioca: Per voi, six modes, Swipe, the weekly couple question,
// sealed couple rounds, prediction and reveal. Server RPCs are the only
// authority: couple, role, week, content and reveal are never decided here.
// Partner answers are rendered only from a reveal-ready server state and are
// never written to local storage.
(() => {
'use strict';
if (window.USGameV2) return;

// V3 — each family says in a few words what kind of moment it is.
const FAMILIES = [
  { id: 'scopritevi', name: 'Scopritevi', icon: 'binoculars', kind: 'Quanto vi conoscete', genre: 'conoscervi' },
  { id: 'confrontatevi', name: 'Confrontatevi', icon: 'arrows-left-right', kind: 'Due punti di vista', genre: 'parlarvi' },
  { id: 'ridete', name: 'Ridete', icon: 'smiley', kind: 'Leggero e un po’ assurdo', genre: 'ridere' },
  { id: 'quanto_mi_conosci', name: 'Quanto mi conosci?', icon: 'question', kind: 'Chi conosce meglio chi', genre: 'conoscervi' },
  { id: 'rivivete', name: 'Rivivete', icon: 'images', kind: 'I vostri momenti', genre: 'ricordare' },
  // 1.0: E se…? is no longer offered (its questions live in Confrontatevi);
  // the entry stays so old rounds still open with their name and icon.
  { id: 'e_se', name: 'E se…?', icon: 'signpost', kind: 'Scenari, futuri, possibilità', retired: true },
  // Natale (founder, 02/12/2026; tavola «Natale in US» approvata): a card of
  // its own in the giostra from 1 December to 6 January (Europe/Rome), never a
  // tile of «Tutti i giochi». Its round mixes the families like Per voi with
  // the Natale questions only (start_game_round('natale'), migration
  // 20261202153759_natale_stagioni), free for everyone, one game of the day.
  { id: 'natale', name: 'Natale', icon: 'sparkle', kind: 'Le domande delle feste', seasonal: ['12-01', '01-06'] },
  // Il pacchetto del mese (tavola «Buon anno nuovo» approvata, 02/12/2026): the
  // US Plus pack in the spotlight (get_plus_preview_v1 says which and until
  // when) has a card of its own first in the giostra for a couple with Plus,
  // never a tile. Its round mixes the families with that pack's questions only
  // (start_game_round('pacchetto'), migration 20261202165602_pacchetto_del_mese).
  { id: 'pacchetto', name: 'Il pacchetto del mese', icon: 'star-four', kind: 'Le domande nuove di US Plus', pack: true },
];
const FAMILY = Object.fromEntries(FAMILIES.map((f) => [f.id, f]));
const OFFERED = FAMILIES.filter((f) => !f.retired && !f.seasonal && !f.pack);
const PER_VOI = { id: 'per_voi', name: 'Un po’ di tutto', icon: 'sparkle' };
const SWIPE = { id: 'swipe', name: 'Questo o quello', icon: 'cards-three' };
const byId = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// A label built from pieces is translated piece by piece: the whole sentence
// is never a key of the English dictionary (fix 1.7.2, 19/12/2026).
const tr = (text) => (globalThis.usT ? globalThis.usT(String(text ?? '')) : String(text ?? ''));
const label = (role) => window.UsIdentity?.current().nameForRole(role) || 'La tua persona';
// What the couple wrote (their own questions and options, free answers) is kept as written.
const asWritten = (yes) => (yes ? ' translate="no"' : '');
const coupleWritten = (item) => item?.source_type === 'couple_custom';
const myRole = () => window.usProfile?.role || null;
const partnerName = () => window.UsIdentity?.current().partnerName || 'La tua persona';
const familyName = (id) => (id === 'per_voi' ? PER_VOI.name : id === 'swipe' ? SWIPE.name : FAMILY[id]?.name || themeOf(id)?.name || 'Gioca');
const icon = (name) => `<span class="us-gv2-icon" data-gv2-icon="${esc(name)}" aria-hidden="true"></span>`;
// Stile unico (founder, 24/11/2026, tavola «Una mano sola»): each game's mark
// is the two of you playing it, drawn with the characters' hand (thin outline
// in the dark of each colour, the same eyes) and only your two colours plus the
// paper: f-tu/s-tu yours, f-pa/s-pa the other one's (dc-gioca.css).
const GAME_ART = Object.freeze({
  per_voi: '<path class="f-tu s-tu" d="M24 4.5c1.6-2.4 5.4-1.2 5.4 1.7 0 2.6-3.4 4.6-5.4 5.8-2-1.2-5.4-3.2-5.4-5.8 0-2.9 3.8-4.1 5.4-1.7Z" stroke-width="1.6" stroke-linejoin="round"/><circle class="f-tu s-tu" cx="15" cy="30" r="12" stroke-width="2.2"/><rect class="f-pa s-pa" x="24" y="18" width="21" height="24" rx="8" stroke-width="2.2"/><circle class="f-ink" cx="11.5" cy="30" r="1.8"/><circle class="f-ink" cx="18" cy="30" r="1.8"/><circle class="f-ink" cx="31" cy="30" r="1.8"/><circle class="f-ink" cx="38" cy="30" r="1.8"/>',
  // Le carte che si scelgono (tavola «Le icone dell'app», 08/12/2026): your
  // card and theirs, and under them where to drag.
  swipe: '<g transform="rotate(-14 14 18)"><rect class="f-tu s-tu" x="5" y="5" width="18" height="26" rx="5.5" stroke-width="2.2"/><circle class="f-ink" cx="11" cy="16" r="1.6"/><circle class="f-ink" cx="16.5" cy="16" r="1.6"/><path class="s-tu" d="M11.5 20.5q2.2 1.8 4.4 0" fill="none" stroke-width="1.6" stroke-linecap="round"/></g><g transform="rotate(14 34 18)"><rect class="f-pa s-pa" x="25" y="5" width="18" height="26" rx="5.5" stroke-width="2.2"/><circle class="f-ink" cx="31.5" cy="16" r="1.6"/><circle class="f-ink" cx="37" cy="16" r="1.6"/><path class="s-pa" d="M32 20.5q2.2 1.8 4.4 0" fill="none" stroke-width="1.6" stroke-linecap="round"/></g><path class="s-tu" d="M21 41H6m4.5-4.5L6 41l4.5 4.5" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path class="s-pa" d="M27 41h15m-4.5-4.5L42 41l-4.5 4.5" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  // La carta girata (08/12/2026, «mi piace la b»): a card with a ? and the
  // other one turned, a heart inside: what you still do not know of each other.
  scopritevi: '<g transform="rotate(-10 17 25)"><rect class="f-pa s-pa" x="5" y="10" width="22" height="30" rx="6" stroke-width="2.2"/><path class="s-chiaro" d="M12.6 21.5a3.6 3.6 0 1 1 5.2 3.2c-1 .5-1.6 1.2-1.6 2.3" fill="none" stroke-width="2.4" stroke-linecap="round"/><circle class="f-carta" cx="16.2" cy="31.5" r="1.5"/></g><g transform="rotate(9 32 25)"><rect class="f-tu s-tu" x="21" y="9" width="22" height="30" rx="6" stroke-width="2.2"/><path class="f-carta s-tu" d="M32 30.5s-5.6-3.4-5.6-7c0-2 1.5-3.3 3.1-3.3 1.1 0 1.9.6 2.5 1.5.6-.9 1.4-1.5 2.5-1.5 1.6 0 3.1 1.3 3.1 3.3 0 3.6-5.6 7-5.6 7Z" stroke-width="1.6" stroke-linejoin="round"/><circle class="f-ink" cx="28.5" cy="15.5" r="1.5"/><circle class="f-ink" cx="35.5" cy="15.5" r="1.5"/></g>',
  confrontatevi: '<path class="f-tu s-tu" d="M12 5h16a7 7 0 0 1 7 7v6a7 7 0 0 1-7 7h-9l-6 5v-5.3A7 7 0 0 1 5 18v-6a7 7 0 0 1 7-7Z" stroke-width="2.2" stroke-linejoin="round"/><path class="f-pa s-pa" d="M36 21h-14a7 7 0 0 0-7 7v5a7 7 0 0 0 7 7h8l6 5v-5.3A7 7 0 0 0 43 33v-5a7 7 0 0 0-7-7Z" stroke-width="2.2" stroke-linejoin="round"/><circle class="f-ink" cx="25" cy="30.5" r="1.7"/><circle class="f-ink" cx="33" cy="30.5" r="1.7"/>',
  ridete: '<circle class="f-tu s-tu" cx="24" cy="25" r="17" stroke-width="2.2"/><path class="s-ink" d="M14 21q3.5-4 7 0M27 21q3.5-4 7 0" fill="none" stroke-width="2.2" stroke-linecap="round"/><path class="f-bocca s-ink" d="M16 27h16a8 8 0 0 1-16 0Z" stroke-width="2" stroke-linejoin="round"/>',
  quanto_mi_conosci: '<rect class="f-pa s-pa" x="5" y="14" width="30" height="30" rx="10" stroke-width="2.2"/><circle class="f-ink" cx="15" cy="29" r="2"/><circle class="f-ink" cx="25" cy="29" r="2"/><circle class="f-tu s-tu" cx="37" cy="12" r="9.5" stroke-width="2.2"/><path class="s-ink" d="M34.3 10.3a2.8 2.8 0 1 1 3.9 2.6c-.7.3-1.1.8-1.1 1.6" fill="none" stroke-width="2" stroke-linecap="round"/><circle class="f-ink" cx="37.1" cy="17.2" r="1.2"/>',
  // A wrapped present with a bow and a little star: the pack of the month.
  pacchetto: '<rect class="f-pa s-pa" x="9" y="20" width="30" height="20" rx="3" stroke-width="2.2"/><rect class="f-tu s-tu" x="7" y="14" width="34" height="8" rx="2.5" stroke-width="2.2"/><path class="f-carta s-pa" d="M21 14 h6 v26 h-6 Z" stroke-width="1.8"/><path class="f-tu s-tu" d="M24 14 C18 5 10 9 15 13.5 Z M24 14 C30 5 38 9 33 13.5 Z" stroke-width="1.8" stroke-linejoin="round"/><path class="f-tu s-tu" d="M40 3l1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4Z" stroke-width="1" stroke-linejoin="round"/>',
  natale: '<path class="f-pa s-pa" d="M24 7 L36 22 H30 L39 34 H9 L18 22 H12 Z" stroke-width="2.2" stroke-linejoin="round"/><rect class="f-carta s-pa" x="21" y="34" width="6" height="7" rx="1.5" stroke-width="2"/><circle class="f-tu s-tu" cx="20" cy="28" r="2.6" stroke-width="1.4"/><circle class="f-tu s-tu" cx="28.5" cy="20" r="2.2" stroke-width="1.4"/><circle class="f-tu s-tu" cx="31" cy="30" r="2.4" stroke-width="1.4"/><path class="f-tu s-tu" d="M24 1.5l1.6 3.1 3.4.5-2.5 2.4.6 3.4-3.1-1.6-3.1 1.6.6-3.4-2.5-2.4 3.4-.5Z" stroke-width="1.2" stroke-linejoin="round"/>',
  rivivete: '<g transform="rotate(-6 24 26)"><rect class="f-carta s-carta" x="8" y="7" width="32" height="37" rx="3" stroke-width="2"/><rect class="f-pa" x="12" y="11" width="24" height="22" rx="1.5"/><circle class="f-tu s-tu" cx="19" cy="27" r="6" stroke-width="1.6"/><circle class="f-ink" cx="17.2" cy="27" r="1.1"/><circle class="f-ink" cx="20.8" cy="27" r="1.1"/></g><rect class="f-tu" x="17" y="2.5" width="14" height="6" opacity=".85" transform="rotate(-9 24 5)"/>',
  // The themes of US Plus (selezione A, 08/12/2026): a thing of the theme, in
  // the same hand, with your two colours and the characters' eyes.
  tema_piccante: '<path class="s-tu" d="M30 12.5l2-4M34 16l3.8-2.2M35.5 21l4.2-.4" fill="none" stroke-width="2.2" stroke-linecap="round"/><path class="f-tu s-tu" d="M9 18C7 31 20 42 43 41c-3-2-11-5-14.5-11-3-5-4-10-5-14.5C21 11 12 11 9 18Z" stroke-width="2.2" stroke-linejoin="round"/><path class="f-pa s-pa" d="M7.5 18c1-4.5 9-7 15.5-3.5 1.4.8 1 2.6-.6 2.8-4.5.5-9 .6-13.3 1.6-1.2.3-1.9-.1-1.6-.9Z" stroke-width="1.7" stroke-linejoin="round"/><path class="s-pa" d="M15.5 12.5c-.5-3.5 1.5-7 5.5-8.5" fill="none" stroke-width="2.6" stroke-linecap="round"/><circle class="f-ink" cx="13.5" cy="24.5" r="1.8"/><path class="s-ink" d="M17.6 23.6q1.8 1.8 3.6 0" fill="none" stroke-width="1.8" stroke-linecap="round"/><path class="s-ink" d="M13.5 29.5q3.2 2.6 6.6.4" fill="none" stroke-width="1.8" stroke-linecap="round"/>',
  tema_desideri: '<path class="f-pa s-pa" d="M22.07 10A16 16 0 1 0 37.16 31.12A13 13 0 1 1 22.07 10Z" stroke-width="2.2" stroke-linejoin="round"/><path class="s-ink" d="M8.6 27.2q2 2 4.2.6M14.2 32.6q2.2 1.8 4.4-.2" fill="none" stroke-width="1.9" stroke-linecap="round"/><ellipse class="f-tu" cx="12" cy="35.5" rx="2.4" ry="1.5" opacity=".85"/><path class="f-tu s-tu" d="M38 4l1.5 4.2 4.3 1.5-4.3 1.5L38 15.4l-1.5-4.2-4.3-1.5 4.3-1.5Z" stroke-width="1.4" stroke-linejoin="round"/><path class="f-tu" d="M44 20l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9Z"/><path class="f-pa" d="M30 3l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7Z"/>',
  tema_viaggi: '<path class="s-pa" d="M18 16v-4a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v4" fill="none" stroke-width="2.4"/><rect class="f-pa s-pa" x="7" y="16" width="34" height="25" rx="7" stroke-width="2.2"/><circle class="f-ink" cx="17" cy="29" r="1.9"/><circle class="f-ink" cx="24.5" cy="29" r="1.9"/><path class="f-tu s-tu" d="M34 27.5s-4-2.4-4-5c0-1.4 1-2.4 2.2-2.4.8 0 1.4.4 1.8 1.1.4-.7 1-1.1 1.8-1.1 1.2 0 2.2 1 2.2 2.4 0 2.6-4 5-4 5Z" stroke-width="1.3" stroke-linejoin="round"/>',
  tema_casa: '<path class="f-pa s-pa" d="M7 22 24 8l17 14v19H7Z" stroke-width="2.2" stroke-linejoin="round"/><rect class="f-tu s-tu" x="20" y="29" width="9" height="12" rx="3" stroke-width="2"/><circle class="f-ink" cx="16" cy="24" r="1.9"/><circle class="f-ink" cx="32" cy="24" r="1.9"/>',
  tema_infanzia: '<path class="s-pa" d="M24 31c-3 3 3 5 0 8s3 5 0 8" fill="none" stroke-width="2.2" stroke-linecap="round"/><path class="f-tu s-tu" d="M24 3 37 17 24 31 11 17Z" stroke-width="2.2" stroke-linejoin="round"/><path class="s-tu" d="M24 3v28M11 17h26" fill="none" stroke-width="1.4"/><circle class="f-ink" cx="20.5" cy="14" r="1.7"/><circle class="f-ink" cx="27.5" cy="14" r="1.7"/>',
  tema_cibo: '<path class="s-tu" d="M18 6c-2 3 2 5 0 8M24 4c-2 3 2 5 0 8M30 6c-2 3 2 5 0 8" fill="none" stroke-width="2.2" stroke-linecap="round"/><path class="f-pa s-pa" d="M6 22h36a18 16 0 0 1-36 0Z" stroke-width="2.2" stroke-linejoin="round"/><circle class="f-ink" cx="19" cy="30" r="1.9"/><circle class="f-ink" cx="29" cy="30" r="1.9"/>',
  tema_musica: '<path class="s-ink" d="M10 29v-5a14 14 0 0 1 28 0v5" fill="none" stroke-width="2.6" stroke-linecap="round"/><rect class="f-tu s-tu" x="4" y="25" width="12" height="17" rx="6" stroke-width="2.2"/><circle class="f-ink" cx="8" cy="33" r="1.5"/><circle class="f-ink" cx="12" cy="33" r="1.5"/><rect class="f-pa s-pa" x="32" y="25" width="12" height="17" rx="6" stroke-width="2.2"/><circle class="f-ink" cx="36" cy="33" r="1.5"/><circle class="f-ink" cx="40" cy="33" r="1.5"/><path class="f-ink s-ink" d="M21 27.5 29.5 33 21 38.5Z" stroke-width="1.6" stroke-linejoin="round"/>',
  tema_futuro: '<circle class="f-tu s-tu" cx="24" cy="22" r="9" stroke-width="2.2"/><path class="s-tu" d="M24 7v3M12.5 11.5l2 2M35.5 11.5l-2 2" fill="none" stroke-width="2.2" stroke-linecap="round"/><path class="f-pa s-pa" d="M3 32c8-7 34-7 42 0v11H3Z" stroke-width="2.2" stroke-linejoin="round"/><path class="f-carta s-carta" d="M21 43c-1-4 4-6 2-10h2.5c3 4-2 6 0 10Z" stroke-width="1.2" stroke-linejoin="round"/>',
  tema_amici: '<circle class="f-carta s-carta" cx="24" cy="15" r="8" stroke-width="2"/><circle class="f-ink" cx="21.5" cy="15" r="1.4"/><circle class="f-ink" cx="26.5" cy="15" r="1.4"/><circle class="f-tu s-tu" cx="14" cy="32" r="10" stroke-width="2.2"/><circle class="f-ink" cx="11" cy="32" r="1.8"/><circle class="f-ink" cx="17" cy="32" r="1.8"/><rect class="f-pa s-pa" x="25" y="22" width="19" height="20" rx="7" stroke-width="2.2"/><circle class="f-ink" cx="31" cy="32" r="1.8"/><circle class="f-ink" cx="38" cy="32" r="1.8"/>',
  tema_tenerezza: '<circle class="f-tu s-tu" cx="12" cy="12" r="6" stroke-width="2.2"/><circle class="f-tu s-tu" cx="36" cy="12" r="6" stroke-width="2.2"/><circle class="f-carta" cx="12" cy="12" r="2.6"/><circle class="f-carta" cx="36" cy="12" r="2.6"/><circle class="f-tu s-tu" cx="24" cy="26" r="15" stroke-width="2.2"/><circle class="f-ink" cx="18" cy="23" r="1.8"/><circle class="f-ink" cx="30" cy="23" r="1.8"/><ellipse class="f-carta s-carta" cx="24" cy="31" rx="7" ry="5.5" stroke-width="1.8"/><path class="f-ink" d="M21.6 28.8h4.8c0 1.9-1.3 2.9-2.4 2.9s-2.4-1-2.4-2.9Z"/><path class="s-ink" d="M24 31.6v1.4M21.6 33.6q2.4 1.6 4.8 0" fill="none" stroke-width="1.5" stroke-linecap="round"/><path class="f-pa s-pa" d="M38 46s-6.4-3.8-6.4-7.8c0-2.1 1.6-3.6 3.4-3.6 1.3 0 2.3.7 3 1.7.7-1 1.7-1.7 3-1.7 1.8 0 3.4 1.5 3.4 3.6 0 4-6.4 7.8-6.4 7.8Z" stroke-width="1.7" stroke-linejoin="round"/>',
  tema_annonuovo: '<path class="s-tu" d="M24 4v8M24 36v8M4 24h8M36 24h8M10 10l5.5 5.5M32.5 32.5 38 38M38 10l-5.5 5.5M15.5 32.5 10 38" fill="none" stroke-width="2.4" stroke-linecap="round"/><circle class="f-pa s-pa" cx="24" cy="24" r="9" stroke-width="2.2"/><circle class="f-ink" cx="21" cy="24" r="1.6"/><circle class="f-ink" cx="27" cy="24" r="1.6"/>',
});
// A seasonal card lives only inside its window (month-day of the Rome day, the
// server's day when known; the window may cross the new year).
function inSeason(f, day) {
  const md = String(day || '').slice(5);
  const [from, to] = f?.seasonal || [];
  if (!from || !md) return false;
  return from <= to ? md >= from && md <= to : md >= from || md <= to;
}
const gameArt = (id) => `<svg class="us-gv2-art" viewBox="0 0 48 48" focusable="false">${GAME_ART[id] || ''}</svg>`;
const uuid = () => window.crypto.randomUUID();
const romeDayOf = (at) => { try { const t = new Date(at); return Number.isFinite(t.getTime()) ? t.toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' }) : ''; } catch (_) { return ''; } };
const romeDate = (iso, opts) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString((globalThis.UsI18n?.tag||'it-IT'), { timeZone: 'UTC', ...opts }) : '');
const mondayLabel = (iso) => romeDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

let home = null;
let current = null;      // server state of the open round
let view = 'hub';        // hub | play | waiting | reveal | weekly
let index = 0;           // item being answered
const drafts = new Map(); // item id -> unsaved local draft (memory only)
let busy = false;
let loadSeq = 0;
let identityEpoch = 0;
function gameIdentityGuard(){
  const profile=window.usProfile,coupleId=profile?.couple_id,epoch=identityEpoch;
  return ()=>epoch===identityEpoch&&window.usProfile===profile&&window.usProfile?.couple_id===coupleId;
}
let weeklyRequestId = null;
const startRequestIds = new Map();

// ---------------------------------------------------------------- insieme
// Gioca più piena (grill del 27/11/2026, D1–D5, D15, D18; gioca-insieme.js
// holds the choices): the couple's intesa and this week's days come from one
// read-only RPC (get_game_intesa_v1, counts and dates only); the discoveries
// from rounds you have already opened (get_game_session). Both are read again
// only when the finished rounds change, and stay in memory only.
const insieme = () => window.UsGiocaInsieme || null;
const revealedRounds = new Map(); // session id -> revealed server state (memory only)
let intesaData = null;
let insiemeKey = '';
let insiemeBusy = false;
let intesaOff = false;
const missingRpc = (error) => /PGRST202|42883|Could not find the function|does not exist/i.test(`${error?.code || ''} ${error?.message || ''}`);
async function loadInsieme() {
  const G = insieme();
  if (!G || !home || insiemeBusy) return;
  const sameIdentity = gameIdentityGuard();
  const recent = Array.isArray(home.recent) ? home.recent : [];
  const key = recent.map((r) => `${r.id}:${r.completed_at || ''}:${r.my_reveal_seen_at ? 1 : 0}`).join('|') || 'none';
  if (key === insiemeKey) return;
  insiemeBusy = true;
  let changed = false, settled = true;
  try {
    if (!intesaOff) {
      const { data, error } = await sb.rpc('get_game_intesa_v1');
      if (!sameIdentity()) return;
      if (error) { if (missingRpc(error)) intesaOff = true; else settled = false; }
      else if (data && typeof data === 'object' && typeof data.compared === 'number') { intesaData = data; changed = true; }
    }
    for (const id of G.discoverySessions(recent, 3)) {
      if (revealedRounds.has(id)) continue;
      const { data, error } = await sb.rpc('get_game_session', { target_session_id: id });
      if (!sameIdentity()) return;
      if (error) { settled = false; continue; }
      if (data?.id === id && data.reveal_ready && Array.isArray(data.items)) { revealedRounds.set(id, data); changed = true; }
    }
    if (settled) insiemeKey = key;
  } catch (error) { console.warn('[US Gioca] insieme', error); }
  finally { insiemeBusy = false; }
  if (changed && view === 'hub' && sameIdentity()) renderHub();
}
// The revealed rounds this phone has read, newest first, only those the hub
// still lists.
function knownRounds() {
  return (home?.recent || []).map((r) => revealedRounds.get(r.id)).filter(Boolean);
}
const partnerRoleOf = () => home?.partner_role || (myRole() === 'beatrice' ? 'francesco' : 'beatrice');
function characterOf(role, options) {
  try { return window.UsPersonaggi?.character?.(role, options) || ''; } catch (_) { return ''; }
}
// You and the other one, side by side and leaning in. reaction: undefined for
// the face of Come stai, 'cuore' when answers are ready, 'sera' when the day's
// rounds are spent (personaggi.js).
function duo(size, reaction) {
  const me = myRole();
  if (!me) return '';
  const o = reaction === undefined ? { size } : { size, reaction };
  const mine = characterOf(me, o), theirs = characterOf(partnerRoleOf(), o);
  if (!mine || !theirs) return '';
  return `<span class="us-gv2-duo" aria-hidden="true"><span class="is-tu">${mine}</span><span class="is-pa">${theirs}</span></span>`;
}
// The scene of a game or a theme (gioca-scene.js, 12/12/2026: «ogni cosa abbia la
// sua immagine»): the two of you doing something, as a still image. '' when the
// scenes or one of the two looks are not there: the icon (or the two faces) stay.
function scena(id, width) {
  try {
    const S = window.UsGiocaScene, P = window.UsPersonaggi, me = myRole();
    if (!S?.has?.(id) || !P?.liveConfig || !me) return '';
    const tu = P.liveConfig(me), pa = P.liveConfig(partnerRoleOf());
    return tu && pa ? S.image(id, [tu, pa], width) : '';
  } catch (_) { return ''; }
}
function moods() {
  let st = null;
  try { st = window.UsMemberStatus?.widgetState?.() || null; } catch (_) { st = null; }
  return { mine: st?.me?.status || '', theirs: st?.partner?.status || '' };
}

// ---------------------------------------------------------------- status copy

// A round's state in as few words as the tile can carry.
function roundStatus(row) {
  if (!row) return null;
  if (row.reveal_ready) return row.my_reveal_seen_at ? { text: 'Rivedi', tone: 'seen' } : { text: 'Risposte pronte', tone: 'ready' };
  if (row.my_complete) return { text: `Aspetti ${waitingName()}`, tone: 'waiting' };
  if (row.partner_complete) return { text: 'Tocca a te', tone: 'turn' };
  if (row.my_answered_count > 0) return { text: `${row.my_answered_count} di ${row.item_count}`, tone: 'progress' };
  if (row.started_by_role && row.started_by_role !== myRole()) return { text: 'Tocca a te', tone: 'turn' };
  return { text: 'Da giocare', tone: 'progress' };
}

// The partner's real name when US has it ('' while it is unknown), so a
// sentence can fall back to "la tua persona" instead of a capitalised label.
const knownPartner = () => { const name = partnerName(); return name === 'La tua persona' ? '' : name; };
// Inside a sentence the fallback is lowercase: «Aspetti la tua persona».
const midName = (name) => (name === 'La tua persona' ? 'la tua persona' : name);

// 1.0 — Per voi says when the partner's sealed question is inside. Before the
// round exists that is the server's own rule (an unplayed weekly question
// ranks first in Per voi), so it is said only while no round has started
// since the question was written; once the round exists, only its items decide.
const perVoiPartnerQuestion = new Map(); // session id -> partner question inside
const perVoiChecks = new Set();
const partnerAuthored = (item) => coupleWritten(item) && Boolean(item?.context?.author_role) && item.context.author_role !== myRole();
function rememberPerVoi(state) {
  if (state?.game_family === 'per_voi' && state.id && Array.isArray(state.items)) perVoiPartnerQuestion.set(state.id, state.items.some(partnerAuthored));
}
function perVoiHasPartnerQuestion() {
  const w = home?.weekly;
  if (!w?.partner_left_question) return false;
  const sid = home?.per_voi?.session_id;
  if (sid) return perVoiPartnerQuestion.get(sid) === true;
  const since = Date.parse(w.created_at || '');
  const rounds = (home?.open_rounds || []).concat(home?.recent || []);
  return Number.isFinite(since) && !rounds.some((r) => Date.parse(r.started_at || '') >= since);
}
// One read of a Per voi round this phone has not opened yet, only when the
// partner left a question this week; the answer is kept for the session.
async function checkPerVoiQuestion() {
  const sameIdentity = gameIdentityGuard();
  const sid = home?.per_voi?.session_id;
  const state = home?.per_voi?.state;
  if (!sid || !home?.weekly?.partner_left_question || !['pending', 'in_progress'].includes(state)) return;
  if (perVoiPartnerQuestion.has(sid) || perVoiChecks.has(sid)) return;
  perVoiChecks.add(sid);
  try {
    const { data, error } = await sb.rpc('get_game_session', { target_session_id: sid });
    if (!sameIdentity() || error) return;
    rememberPerVoi(data);
    if (view === 'hub' && perVoiPartnerQuestion.get(sid)) renderHub();
  } catch (error) { console.warn('[US Gioca] per voi', error); }
}

function perVoiCopy() {
  const state = home?.per_voi?.state || 'idle';
  const row = (home?.open_rounds || []).concat(home?.recent || []).find((r) => r.id === home?.per_voi?.session_id);
  const note = ['idle', 'pending', 'in_progress'].includes(state) && perVoiHasPartnerQuestion() ? (knownPartner() ? `Dentro c’è la domanda di ${knownPartner()}` : 'Dentro c’è la domanda della tua persona') : '';
  switch (state) {
    case 'reveal_ready': return { line: 'Risposte pronte ♡', cta: 'Scopri' };
    case 'waiting': return { line: `Aspetti ${waitingName()}`, cta: 'Apri' };
    case 'pending': return { line: row?.partner_complete ? `${partnerName()} ha già risposto` : `${partnerName()} ha iniziato`, cta: 'Rispondi', note };
    case 'in_progress': return { line: 'A metà', cta: 'Continua', note };
    // The day's games are spent (Per voi or any other mode).
    case 'played': return { line: 'Per oggi avete giocato', cta: home?.per_voi?.session_id ? 'Rivedi' : 'Domani' };
    default: return { line: '5 domande scelte per voi', cta: 'Inizia', note };
  }
}

// ---------------------------------------------------------------- daily rhythm

// The server counts the new rounds of each Europe/Rome day (any mode; three
// since 1.5, the allowance's free_limit) and refuses one more; the client only
// reads that state and never decides it. 'families' still names what was
// played this week.
const allowance = () => home?.allowance || null;
// US Plus (02/12/2026): with Plus the server keeps the legacy keys at 3 for the
// installed 1.6 and says plus:true; free_available alone tells if one more
// round opens (an invisible cap of 30 a day).
const freeLeft = () => {
  const a = allowance();
  if (!a) return 1;
  if (a.plus) return a.free_available === false ? 0 : 1;
  return Math.max(0, a.free_limit - a.free_used);
};
const playedThisWeek = (family) => allowance()?.families?.[family] || null;
const EXHAUSTED = 'Nuove partite domani.';
// Redesign definitivo, fase 6 (D11, founder 23/11/2026): the day's rounds are
// three big tokens at the top of Gioca, lit while they are still there. At
// zero the card says when they come back (00:00 Europe/Rome on the server's
// resets_on) and only there the US Plus row («In arrivo», «Avvisami»: nothing
// to buy yet). The server still decides; the tokens only read its allowance.
const DAY_ZONE = 'Europe/Rome';
let zoneParts = null;
// The epoch of 00:00 in Europe/Rome on an ISO date (two passes cover the
// summer-time change).
function romeMidnight(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return NaN;
  const want = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  try {
    zoneParts ||= new Intl.DateTimeFormat('en-GB', { timeZone: DAY_ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    let at = want;
    for (let i = 0; i < 2; i += 1) {
      const p = Object.fromEntries(zoneParts.formatToParts(at).map((x) => [x.type, x.value]));
      at += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
    }
    return at;
  } catch (_) { return want; }
}
// «tra 6 ore e 12 minuti», «tra 1 ora», «tra 40 minuti».
function resetLine(iso, now = Date.now()) {
  const at = romeMidnight(iso);
  if (!Number.isFinite(at)) return '';
  const minutes = Math.ceil((at - now) / 60000);
  if (minutes <= 1) return 'tra poco';
  const h = Math.floor(minutes / 60), m = minutes % 60;
  const hours = h === 1 ? '1 ora' : `${h} ore`, mins = m === 1 ? '1 minuto' : `${m} minuti`;
  return `tra ${h && m ? `${hours} e ${mins}` : h ? hours : mins}`;
}
const TOKEN_HEART = icon('heart-straight-fill');
// Gioca con una gerarchia (founder, 07/12/2026: «i gettoni possono essere messi
// più piccoli in alto a destra»; tavola approvata): the tokens are a small
// balance beside your character in the page's head (mountTokens), three
// hearts and «2/3»; a tap opens the rest (what a token is, the week, Plus).
function tokensCard() {
  const a = allowance();
  if (!a) return '';
  const pill = (face, label, panel, attrs) => `<section class="us-gv2-tokens" id="usGv2Tokens"${attrs} data-s aria-label="Le partite di oggi">
    <details class="us-gv2-tokens-pop"><summary class="us-gv2-tokens-pill" aria-label="${esc(label)}">${face}</summary>
    <div class="us-gv2-tokens-panel">${panel}</div></details>
  </section>`;
  if (a.plus) {
    // Plus: no tokens and no row, the games do not end (tavola, «Righe»).
    const open = a.free_available !== false;
    const title = open ? 'Giocate quanto volete' : 'Per oggi basta così';
    return pill(`<span class="us-gv2-tokens-count">${esc(open ? 'Illimitate' : 'Domani')}</span>`, title,
      `<div class="us-gv2-tokens-row"><span class="us-gv2-tokens-copy" role="status"><b>${title}</b><small>${esc(open ? 'con US Plus' : resetLine(a.resets_on))}</small></span></div>${weekRow()}`,
      ` data-gv2-plus="true" data-gv2-left="${open ? 1 : 0}"`);
  }
  const limit = Math.max(1, Number(a.free_limit) || 1);
  const left = Math.min(limit, freeLeft());
  const tokens = Array.from({ length: limit }, (_, i) => (i < left ? `<span class="us-gv2-token is-on" data-gv2-token>${TOKEN_HEART}</span>` : `<span class="us-gv2-token">${TOKEN_HEART}</span>`)).join('');
  const aria = left ? `${left} ${left === 1 ? 'gettone' : 'gettoni'} su ${limit}` : 'Nessun gettone rimasto';
  const title = left ? `Ancora ${left} su ${limit} oggi` : (limit === 1 ? 'Domani un’altra partita' : `Domani altre ${limit}`);
  const line = left ? 'Ogni partita nuova usa un gettone' : resetLine(a.resets_on);
  const plus = !left ? (window.UsPlus?.row?.('Con US Plus giocate quanto volete', 'gioca') || '') : '';
  return pill(`<span class="us-gv2-token-row" role="img" aria-label="${esc(aria)}">${tokens}</span><span class="us-gv2-tokens-count" aria-hidden="true">${left}/${limit}</span>`, aria,
    `<div class="us-gv2-tokens-row"><span class="us-gv2-tokens-copy" role="status"><b>${esc(title)}</b>${line ? `<small>${esc(line)}</small>` : ''}</span></div>${weekRow()}${plus}`,
    ` data-gv2-left="${left}"`);
}
// The balance lives in the head of Gioca, between the title and your
// character; the hub paints it, then it is moved there (one at a time).
function mountTokens(root) {
  const head = document.querySelector?.('#quiz .us-page-head');
  const pill = root?.querySelector?.('#usGv2Tokens');
  if (!head?.insertBefore) return;
  head.querySelectorAll?.('.us-gv2-tokens').forEach((n) => { if (n !== pill) n.remove(); });
  if (pill) head.insertBefore(pill, head.querySelector('.us-me'));
}
// A tap anywhere else closes the balance again.
document.addEventListener?.('click', (e) => {
  const open = document.querySelector?.('#usGv2Tokens details[open]');
  if (open && !open.contains(e.target)) open.open = false;
});
// D4: the days of this week a round was finished by both, beside the tokens.
// A dot lights up; an empty day takes nothing away.
function weekRow() {
  const G = insieme();
  const a = allowance();
  if (!G || !a) return '';
  const start = intesaData?.week_start || a.week_start;
  const days = Array.isArray(intesaData?.days) ? intesaData.days : G.daysFromRecent(home?.recent, start);
  const dots = G.weekDots(start, days, a.day || undefined);
  if (dots.length !== 7) return '';
  const on = dots.filter((d) => d.on);
  const line = G.weekLine(on.length);
  const label = on.length ? `Questa settimana avete giocato insieme: ${on.map((d) => d.name).join(', ')}` : line;
  return `<div class="us-gv2-giorni"><span class="us-gv2-giorni-dots" role="img" aria-label="${esc(label)}">${dots.map((d) => `<i data-on="${d.on}"${d.today ? ' data-today="true"' : ''}>${esc(d.letter)}</i>`).join('')}</span><small>${esc(line)}</small></div>`;
}
// A new round: the last lit token flies into the game (D11), in place of the
// old confirm window before each new round. Motion only: the server spends it,
// and the next read of the hub paints the real number again.
function flyToken(target) {
  const tokens = document.querySelectorAll?.('#usGv2Tokens [data-gv2-token]');
  const token = tokens && tokens[tokens.length - 1];
  if (!token) return;
  token.classList.remove('is-on');
  token.removeAttribute('data-gv2-token');
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (reduce || typeof token.animate !== 'function' || !target?.getBoundingClientRect) return;
  const from = token.getBoundingClientRect(), to = target.getBoundingClientRect();
  const ghost = document.createElement('span');
  ghost.className = 'us-gv2-token is-on is-flying';
  ghost.innerHTML = TOKEN_HEART;
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.appendChild(ghost);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const run = ghost.animate([
    { transform: 'translate(0,0) scale(1)', opacity: 1 },
    { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 56}px) scale(1.15)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${dx}px,${dy}px) scale(.4)`, opacity: 0 },
  ], { duration: 640, easing: 'cubic-bezier(.3,.7,.2,1)' });
  run.onfinish = run.oncancel = () => ghost.remove();
}
// The token row painted again from the allowance this phone knows: after a
// spent token, or to light again one that flew for a round the server resumed
// or refused.
function paintTokens() {
  const card = byId('usGv2Tokens');
  if (!card || typeof card.outerHTML !== 'string') return;
  const html = tokensCard();
  if (html) card.outerHTML = html;
}
// The server answered a start (25/11/2026: the token flew but the count stayed
// at 3 until the next read of the hub, and came back lit on closing the round).
// Only a round the server really opened (resumed === false) spends one: the
// count drops now, the hub is read again behind the sheet, and the next read
// is still the authority.
function settleToken(state) {
  const a = allowance();
  if (a && state?.resumed === false && a.plus) {
    // Plus: nothing to count here; the next read of the hub says if the cap is near.
    a.open_count = (Number(a.open_count) || 0) + 1;
    if (state.game_family) a.families = { ...(a.families || {}), [state.game_family]: { session_id: state.id, completed: false } };
  } else if (a && state?.resumed === false) {
    const used = (Number(a.free_used) || 0) + 1;
    const limit = Number(a.free_limit) || 1;
    Object.assign(a, { free_used: used, used, per_voi_used: used, free_available: used < limit, per_voi_available: used < limit, open_count: (Number(a.open_count) || 0) + 1 });
    if (state.game_family) a.families = { ...(a.families || {}), [state.game_family]: { session_id: state.id, completed: false } };
  }
  paintTokens();
}
// A token flies at the tap only when the server can open a round: one left
// and room for another open round.
const canSpend = () => { const a = allowance(); return !a || (freeLeft() > 0 && (Number(a.open_count) || 0) < (Number(a.open_limit) || 3)); };

// The round a tile stands for: the family's open round, or its finished
// round whose answers you have not opened yet.
function tileRound(family) {
  return (home?.open_rounds || []).find((r) => r.game_family === family)
    || (home?.recent || []).find((r) => r.game_family === family && r.reveal_ready && !r.my_reveal_seen_at)
    || null;
}
function modeStatus(f, open) {
  if (open) return { ...roundStatus(open), state: 'open', session: open.id };
  if (playedThisWeek(f.id)) return { text: 'Giocato', tone: 'seen', state: 'played' };
  if (allowance() && !freeLeft()) return { text: 'Domani', tone: 'locked', state: 'locked' };
  return null;
}

// ---------------------------------------------------------------- hub

const glyph = (name) => `<span class="us-gv2-glyph" aria-hidden="true">${icon(name)}</span>`;

// M12A — the hub card that follows a just-saved weekly question settles in
// once. The flag is 'pending' through the immediate hub render and becomes
// true for the render that follows the fresh server state, which consumes it.
let weeklyJustCreated = false;
function weeklyCard(w) {
  if (!w) return '';
  const unlock = mondayLabel(w.next_unlock);
  // The mockup's card: eyebrow, title, one line, then the action.
  const head = (name, title, line) => `<div class="us-gv2-weekly-head" data-gv2-weekly-icon="${esc(name)}"><div><span class="us-gv2-kicker">La vostra domanda</span><b>${esc(title)}</b>${line ? `<small>${esc(line)}</small>` : ''}</div></div>`;
  if (w.created_by_me) {
    const q = w.my_question;
    const settle = weeklyJustCreated === true ? ' is-just-created' : '';
    if (weeklyJustCreated === true) weeklyJustCreated = false;
    return `<section class="us-gv2-weekly is-locked${settle}" data-s aria-label="La domanda della settimana">
      ${head('lock-simple', 'Domanda creata', `Poi tocca a ${waitingName()}, ${unlock}.`)}
      ${q ? `<blockquote translate="no">${esc(q.question_text)}</blockquote><small class="us-gv2-note">${esc(partnerName())} la scoprirà giocando.</small>` : ''}
    </section>`;
  }
  if (w.partner_left_question) {
    return `<section class="us-gv2-weekly is-sealed" data-s aria-label="La domanda della settimana">
      ${head('feather', `${partnerName()} ha lasciato una domanda`, 'La troverai giocando.')}
    </section>`;
  }
  if (w.my_turn) {
    return `<section class="us-gv2-weekly is-open" data-s aria-label="La domanda della settimana">
      ${head('feather', 'Tocca a te', 'Scrivi tu la domanda di questa settimana.')}
      <button type="button" class="primary us-gv2-weekly-cta" data-us-feedback="tap" data-gv2-action="weekly-create">Scrivila</button>
    </section>`;
  }
  return `<section class="us-gv2-weekly is-locked" data-s aria-label="La domanda della settimana">
    ${head('lock-simple', `Questa settimana tocca a ${midName(label(w.assigned_role))}`, w.next_role === myRole() ? `Tocca a te da ${unlock}` : `Si cambia ${unlock}`)}
  </section>`;
}

// Rounds that need you. D11: the ones where the other one is waiting (it is
// your turn, or your answers are ready) are «Vi aspetta», at the top; every
// round still shows on its game's tile; only a round no tile stands for and
// that is not waiting for you (a retired family, a second round) keeps a row
// in «Da continuare». Completed rounds stay one tap away at the end. Every
// row is a plain reading of the server's open_rounds / recent.
const continueRounds = (h) => (h?.open_rounds || []).concat((h?.recent || []).filter((r) => r.reveal_ready && !r.my_reveal_seen_at));
const doneRounds = (h) => (h?.recent || []).filter((r) => r.reveal_ready && r.my_reveal_seen_at);
const ROUND_ICON = (family) => (family === 'per_voi' ? PER_VOI.icon : family === 'swipe' ? SWIPE.icon : FAMILY[family]?.icon || 'sparkle');
const TONE_ORDER = { ready: 0, turn: 1, progress: 2, waiting: 3, seen: 4 };
const byTone = (a, b) => (TONE_ORDER[roundStatus(a)?.tone] ?? 9) - (TONE_ORDER[roundStatus(b)?.tone] ?? 9);
const waitsForMe = (r) => ['turn', 'ready'].includes(roundStatus(r)?.tone);

function roundRow(r) {
  const status = roundStatus(r);
  // The day it ended in Rome, not in UTC (a round finished at 00:30 is that day).
  const when = r.completed_at ? romeDate(romeDayOf(r.completed_at), { day: 'numeric', month: 'long' }) : '';
  return `<button type="button" class="us-gv2-row" data-gv2-session="${esc(r.id)}" data-tone="${esc(status?.tone || '')}">${glyph(ROUND_ICON(r.game_family))}<span class="us-gv2-row-copy"><b>${esc(familyName(r.game_family))}</b>${when ? `<small>${esc(when)}</small>` : ''}</span>${status ? `<small class="us-gv2-row-state" data-tone="${esc(status.tone)}">${esc(status.text)}</small>` : ''}</button>`;
}
// «Vi aspetta»: the scene of the game that waits (the two of you, happy when the
// answers are ready, when the game has no scene), the game, what happened, one action.
function waitingRow(r) {
  const ready = roundStatus(r)?.tone === 'ready';
  const who = knownPartner() || 'L’altra persona';
  const line = ready ? 'Le vostre risposte sono pronte' : r.partner_complete ? `${who} ha giocato, tocca a te` : `${who} ha iniziato, tocca a te`;
  const art = scena(r.game_family, 96);
  const face = art || duo(34, ready ? 'cuore' : undefined);
  return `<button type="button" class="us-gv2-aspetta${art ? ' has-scena' : ''}" data-us-feedback="tap" data-gv2-session="${esc(r.id)}" data-tone="${ready ? 'ready' : 'turn'}">
      <span class="us-gv2-aspetta-face" aria-hidden="true">${face || glyph(ROUND_ICON(r.game_family))}</span>
      <span class="us-gv2-aspetta-copy"><b>${esc(familyName(r.game_family))}</b><small>${esc(line)}</small></span>
      <span class="us-gv2-aspetta-cta" aria-hidden="true">${ready ? 'Scopri' : 'Gioca'}</span>
    </button>`;
}
function waitingSection(h) {
  const rounds = continueRounds(h).filter(waitsForMe).sort(byTone);
  if (!rounds.length) return '';
  return `<section class="us-gv2-vi-aspetta" data-s aria-labelledby="usGv2WaitingTitle">
    <h3 class="us-gv2-section-title" id="usGv2WaitingTitle">Vi aspetta</h3>
    <div class="us-gv2-vi-aspetta-rows">${rounds.map(waitingRow).join('')}</div>
  </section>`;
}
function continueSection(h, onTiles) {
  const rounds = continueRounds(h)
    .filter((r) => r.game_family !== 'per_voi' || r.id !== h?.per_voi?.session_id)
    .filter((r) => !onTiles.has(r.id) && !waitsForMe(r))
    .sort(byTone);
  if (!rounds.length) return '';
  return `<section class="us-gv2-continue" aria-labelledby="usGv2ContinueTitle">
    <h3 class="us-gv2-section-title" id="usGv2ContinueTitle">Da continuare</h3>
    <div class="us-gv2-rows">${rounds.map(roundRow).join('')}</div>
  </section>`;
}
function doneSection(h) {
  const rounds = doneRounds(h);
  if (!rounds.length) return '';
  return `<details class="us-gv2-done"><summary><span>Il diario delle partite</span><b>${rounds.length}</b></summary><div class="us-gv2-rows">${rounds.map(roundRow).join('')}</div></details>`;
}

// D1, D3, D18: «Voi due», the two of you facing each other and your intesa
// over the last 20 comparable answers; never who won. Before enough answers,
// a gentle line. Sleepy when the day's rounds are spent, happy when answers
// are ready, otherwise the faces of Come stai.
function voiDueCard(h) {
  const G = insieme();
  if (!G) return '';
  const waiting = continueRounds(h).filter(waitsForMe);
  const ready = waiting.some((r) => roundStatus(r)?.tone === 'ready');
  const spent = Boolean(allowance() && !freeLeft());
  const pair = duo(52, ready ? 'cuore' : spent && !waiting.length ? 'sera' : undefined);
  const i = G.intesa(intesaData);
  const meter = i.ready ? `<span class="us-gv2-intesa" aria-hidden="true">${Array.from({ length: i.compared }, (_, k) => `<i${k < i.same ? ' data-on="true"' : ''}></i>`).join('')}</span>` : '';
  return `<section class="us-gv2-voi" data-s data-gv2-intesa="${i.ready ? 'ready' : 'empty'}" aria-labelledby="usGv2VoiTitle">
    ${pair}<div class="us-gv2-voi-copy"><h3 class="us-gv2-kicker" id="usGv2VoiTitle">Voi due</h3><p class="us-gv2-voi-line">${esc(i.line)}</p>${meter}</div>
  </section>`;
}

// One answer as two short pills: yours, then the other one's (what you wrote
// stays as written).
function answerPair(mine, theirs, same) {
  if (same) return `<span class="us-gv2-scoperta-pair" data-same="true"><span class="is-noi"><i>Tutti e due</i> <b translate="no">${esc(mine)}</b></span></span>`;
  return `<span class="us-gv2-scoperta-pair"><span class="is-tu"><i>Tu</i> <b translate="no">${esc(mine)}</b></span><span class="is-pa"><i translate="no">${esc(partnerName())}</i> <b translate="no">${esc(theirs)}</b></span></span>`;
}
// D2: «Cosa avete scoperto», two or three short answers from the rounds you
// have opened, light games first, a new choice every day; a tap opens that
// round's reveal again.
function discoveriesSection() {
  const G = insieme();
  if (!G) return '';
  const day = allowance()?.day || undefined;
  const list = G.pickDiscoveries(knownRounds(), { day, max: 3 });
  if (!list.length) return '';
  return `<section class="us-gv2-scoperte" aria-labelledby="usGv2ScoperteTitle">
    <div class="us-gv2-section-head" data-s><h3 class="us-gv2-section-title" id="usGv2ScoperteTitle">Cosa avete scoperto</h3><small>dalle ultime partite</small></div>
    <div class="us-gv2-scoperte-rows" data-s>${list.map((d) => `<button type="button" class="us-gv2-scoperta" data-us-feedback="tap" data-gv2-session="${esc(d.sessionId)}" data-gv2-family-of="${esc(d.family)}">
      <span class="us-gv2-scoperta-q"><small>${esc(familyName(d.family))}</small><b>${esc(d.question)}</b></span>${answerPair(d.mine, d.theirs, d.same)}
    </button>`).join('')}</div>
  </section>`;
}
// D5: with the day's rounds spent, Gioca is not a grey page: the newest answer
// where you differed, and the move a result already offers.
function rileggeteSection() {
  const G = insieme();
  if (!G || !allowance() || freeLeft()) return '';
  const found = G.latestDifferent(knownRounds());
  if (!found) return '';
  return revealMove({ different: [{ item: found.item }] }, { titleId: 'usGv2RileggeteTitle', lead: 'Intanto rileggete…', session: found.session.id, extraClass: ' us-gv2-rileggete' });
}

// D11: every tile says one of three things on its chip — Pronto, Giocato,
// Domani — and its line says the rest (the kind of moment, how far you are,
// whom you are waiting for). The full state stays in the label.
const CHIP_CHECK = icon('check-bold');
function cardState(status) {
  if (!status) return { state: 'ready', chip: 'ready', text: 'Disponibile' };
  if (status.state === 'open') return { state: 'open', chip: status.tone === 'waiting' || status.tone === 'seen' ? 'played' : 'ready', text: status.text, tone: status.tone, session: status.session };
  if (status.state === 'played') return { state: 'played', chip: 'played', text: status.label || 'Giocato questa settimana' };
  return { state: 'locked', chip: 'tomorrow', text: 'Da domani' };
}
const CHIP_TEXT = { ready: 'Pronto', played: 'Giocato', tomorrow: 'Domani' };
// La giostra (25/11/2026, founder: «un carosello o un card swapper per
// rendere la schermata più interattiva»): every game is a big card that says
// what you do in it, how long it is and what its button costs — a new round
// shows the token it spends, a round already open spends nothing.
const GAME_DESC = Object.freeze({
  per_voi: 'Un po’ di tutti i giochi, scelto da US per voi due. Dentro può esserci la domanda della settimana.',
  scopritevi: 'Le cose che ancora non sapete di voi due, una domanda alla volta.',
  confrontatevi: 'La stessa situazione, due risposte: scoprite dove la pensate uguale.',
  ridete: 'Domande leggere e un po’ assurde, per ridere insieme.',
  quanto_mi_conosci: 'Uno risponde su di sé, l’altro prova a indovinare. Poi si scambia.',
  rivivete: 'Domande sui vostri momenti, per ricordarli in due.',
  swipe: 'Una carta, due scelte: trascinala da una parte. Alla fine vedete dove coincidete.',
  natale: 'Un po’ di tutti i giochi, solo con le domande delle feste: ricordi, risate e quello che vi augurate.',
  pacchetto: 'Un po’ di tutti i giochi, solo con le domande nuove del mese di US Plus. Poi restano nei vostri giochi.',
});
const GAME_META = Object.freeze({ swipe: '8 carte · 2 min' });
const TOKEN_MINI = `<span class="us-gv2-costo" aria-hidden="true"><i>${icon('heart-straight-fill')}</i>1</span>`;
function cardAction(card, id) {
  if (card.state === 'locked') return { text: 'Domani', cost: false };
  if (card.state === 'open') {
    const t = card.tone;
    return { text: t === 'ready' ? 'Scopri' : t === 'turn' ? 'Rispondi' : t === 'waiting' || t === 'seen' ? 'Apri' : 'Continua', cost: false };
  }
  const hasPlus = Boolean(allowance()?.plus);
  if (card.state === 'played') {
    if (id === 'per_voi' && home?.per_voi?.session_id) return { text: 'Rivedi', cost: false };
    if (allowance() && !freeLeft()) return { text: 'Rivedi', cost: false };
    return { text: 'Gioca ancora', cost: !hasPlus };
  }
  return { text: 'Gioca', cost: !hasPlus };
}
// big: a card of the giostra (description, length, the button and its cost);
// otherwise the small tile of «Tutti i giochi», as before.
// scheda: a row of «Tutti i giochi» (tavola «Gioca a schede piccole», founder
// 18/12/2026: «per me righe»): the scene, the name and one line; the whole row
// is the button, so no length, no bar and no button of its own.
function gameCard({ id, name, kind, action, extraClass = '', status, line: own = '', attrs = '', big = false, scheda = false, badge = '', meta = [] }) {
  const card = cardState(status);
  const locked = card.state === 'locked';
  const data = action === 'swipe' ? 'data-gv2-action="swipe"' : action === 'per-voi' ? 'data-gv2-action="per-voi"' : `data-gv2-family="${id}"`;
  const round = card.session ? ` data-gv2-session="${esc(card.session)}" data-tone="${esc(card.tone || '')}"` : '';
  const line = own || (card.state === 'ready' ? kind : card.state === 'played' ? 'questa settimana' : locked ? 'torna domani' : card.text);
  const act = cardAction(card, id);
  const first = card.tone === 'ready' || card.tone === 'turn' ? ' data-gv2-first' : '';
  const slide = big ? ` data-gv2-slide="${esc(id)}"${first}` : '';
  const chip = card.chip === 'ready' ? '' : `<span class="us-gv2-stato" aria-hidden="true">${card.chip === 'played' ? CHIP_CHECK : ''}${CHIP_TEXT[card.chip]}</span>`;
  const art = big || scheda ? scena(id, big ? 140 : 76) : '';
  const found = big || scheda ? discoveryOf(id) : null;
  const metaText = found ? (id === 'swipe' ? '8 nuove ogni partita · 2 min' : '5 nuove ogni partita · 3 min') : (GAME_META[id] || '5 domande · 3 min');
  const extra = big ? `
      <span class="us-gv2-carta-desc" aria-hidden="true">${esc(GAME_DESC[id] || '')}</span>
      <span class="us-gv2-carta-foot" aria-hidden="true"><span class="us-gv2-carta-meta">${esc(metaText)}</span><span class="us-gv2-carta-cta" data-cost="${act.cost}">${esc(act.text)}${act.cost ? TOKEN_MINI : ''}</span></span>` : '';
  return `<button type="button" data-us-tile data-us-feedback="tap" class="us-gv2-game${scheda ? ' is-scheda' : ''}${art ? ' has-scena' : ''}${extraClass}" ${data} data-gv2-mode-state="${esc(card.state)}" data-gv2-chip="${card.chip}"${round}${attrs}${locked ? ' aria-disabled="true"' : ''} aria-label="${esc(tr(name))}: ${esc(tr(kind))}. ${esc(tr(card.text))}${found ? `. ${esc(tr(`${found.seen} di ${found.total} domande scoperte`))}` : ''}"${act.cost ? ' aria-description="Usa un gettone"' : ''}${slide}>
      <span class="us-gv2-game-top">${badge ? `<span class="us-gv2-carta-badge" aria-hidden="true">${esc(badge)}</span>` : ''}<span class="us-gv2-glyph${art ? ' is-scena' : ''}" aria-hidden="true">${art || gameArt(id)}</span>${chip}</span>
      <span class="us-gv2-game-copy"><b>${esc(name)}</b><small>${esc(line)}</small>${meta.length ? `<span class="us-gv2-game-meta">${meta.map((m) => `<i>${esc(m)}</i>`).join('')}</span>` : ''}</span>${extra}
    </button>`;
}

// «Il gioco di oggi» (25/11/2026, founder: «alcuni a carosello e gli altri
// come prima»): one of the question games in the giostra, the same for both
// phones all day (the Rome day of the server's allowance), the next one tomorrow.
function dailyPick() {
  const day = allowance()?.day || new Date().toLocaleDateString('en-CA', { timeZone: DAY_ZONE });
  const n = Math.floor(Date.parse(`${day}T12:00:00Z`) / 86400000);
  return OFFERED[((Number.isFinite(n) ? n : 0) % OFFERED.length + OFFERED.length) % OFFERED.length];
}
// So more games never turn «Tutti i giochi» into a heap: past six question
// games, the list splits by kind of moment, each with its own small title.
const GENRES = Object.freeze([
  { id: 'conoscervi', name: 'Per conoscervi' },
  { id: 'parlarvi', name: 'Per parlarvi' },
  { id: 'ridere', name: 'Per ridere' },
  { id: 'ricordare', name: 'Per ricordare' },
]);
const GENRE_SPLIT_AT = 6;
// Play Us comes back here, first, once today's game is played (play-us.js
// paints #usPlayUsTile; display:contents, so an empty slot takes no cell).
const PLAY_US_TILE = '<div id="usPlayUsTile" class="us-play-tile-slot"></div>';
// Selezione A (founder, 08/12/2026: «vai con A»): the games are the first
// chapter, «Come giocare»; the themes follow in «Di cosa parlare».
const CHAPTER_GAMES = '<div class="us-gv2-chapter-head"><h4 class="us-gv2-chapter">Come giocare</h4></div>';
function allGames(tiles) {
  const grid = (list, lead = '') => `<div class="us-gv2-game-grid us-gv2-righe" data-s>${lead}${list.map((t) => t.html).join('')}</div>`;
  if (tiles.length <= GENRE_SPLIT_AT) return CHAPTER_GAMES + grid(tiles, PLAY_US_TILE);
  return CHAPTER_GAMES + grid([], PLAY_US_TILE) + GENRES.map((g) => {
    const list = tiles.filter((t) => t.genre === g.id);
    return list.length ? `<div class="us-gv2-genre"><h4 class="us-gv2-genre-title">${esc(g.name)}</h4>${grid(list)}</div>` : '';
  }).join('');
}

// The cards ride a horizontal track that snaps each one to the middle; the
// scroll paints how far every card is from the middle (--d, --ad) so the ones
// at the sides shrink and lean, and the dots follow. The card in the middle is
// the one a tap plays; a tap on a side card brings it to the middle first.
let activeSlide = null;
let lastHubHtml = '';
let giostraFrame = 0;
let giostraSizer = null;
const giostraTrack = () => byId('quizHub')?.querySelector?.('.us-gv2-giostra-track') || null;
function paintGiostra() {
  giostraFrame = 0;
  const track = giostraTrack();
  if (!track?.getBoundingClientRect) return;
  const box = track.getBoundingClientRect();
  if (!box.width) return;
  const mid = box.left + box.width / 2;
  const cards = Array.from(track.children);
  let best = null, bestD = Infinity;
  for (const c of cards) {
    const r = c.getBoundingClientRect();
    const d = (r.left + r.width / 2 - mid) / (r.width || 1);
    const k = Math.max(-1.5, Math.min(1.5, d));
    c.style.setProperty('--d', k.toFixed(3));
    c.style.setProperty('--ad', Math.abs(k).toFixed(3));
    if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = c; }
  }
  cards.forEach((c) => { c.dataset.gv2Active = c === best ? 'true' : 'false'; });
  if (best) activeSlide = best.dataset.gv2Slide || activeSlide;
  const at = cards.indexOf(best);
  track.parentElement?.querySelectorAll?.('.us-gv2-giostra-dots i').forEach((dot, i) => { dot.dataset.on = String(i === at); });
}
function centerSlide(card, smooth = true) {
  const track = card?.parentElement;
  if (!track?.scrollTo) return;
  const left = card.offsetLeft - (track.clientWidth - card.offsetWidth) / 2;
  track.scrollTo({ left, behavior: smooth && !reduced() ? 'smooth' : 'auto' });
}
// After each paint of the hub (every 45 s too) the card you were on stays in
// the middle; the first time, the card waiting for you, or Per voi.
function settleGiostra() {
  const track = giostraTrack();
  if (!track?.querySelector) return;
  const keep = activeSlide && track.querySelector(`[data-gv2-slide="${activeSlide}"]`);
  const want = keep || track.querySelector('[data-gv2-first]') || track.firstElementChild;
  if (want) centerSlide(want, false);
  paintGiostra();
  // Painted while Gioca was hidden (no width yet): settle again once it shows.
  if (typeof ResizeObserver === 'function') {
    giostraSizer?.disconnect();
    let seen = track.clientWidth;
    giostraSizer = new ResizeObserver(() => {
      if (track.clientWidth === seen) return;
      seen = track.clientWidth;
      const card = (activeSlide && track.querySelector(`[data-gv2-slide="${activeSlide}"]`)) || want;
      if (card) centerSlide(card, false);
      paintGiostra();
    });
    giostraSizer.observe(track);
  }
}
function onGiostraScroll(event) {
  if (!event.target?.classList?.contains('us-gv2-giostra-track')) return;
  if (!giostraFrame) giostraFrame = (window.requestAnimationFrame || setTimeout)(paintGiostra);
}
function giostra(cards) {
  return `<div class="us-gv2-giostra" data-s>
    <div class="us-gv2-giostra-track" role="group" aria-roledescription="carosello" aria-label="I vostri giochi: scorri per sceglierne uno">${cards.join('')}</div>
    <div class="us-gv2-giostra-dots" aria-hidden="true">${cards.map(() => '<i></i>').join('')}</div>
  </div>`;
}
// Per voi is the first tile, in the page's colour: its state is the server's
// per_voi (one line, and the note when the other one's question is inside).
function perVoiStatus(state) {
  const sid = home?.per_voi?.session_id;
  if (state === 'idle') return allowance() && !freeLeft() ? { state: 'locked' } : null;
  if (state === 'played') return { state: 'played', label: 'Per oggi avete giocato' };
  const tone = { pending: 'turn', reveal_ready: 'ready', waiting: 'waiting', in_progress: 'progress' }[state] || 'progress';
  return { state: 'open', text: perVoiCopy().line, tone, session: sid };
}

// Redesign definitivo, fase 6 (D10, D11; the approved tavola «Gioca» and
// «Gioca, gettoni finiti»): the tokens, «Vi aspetta», then I vostri giochi
// (Per voi and the five families, Questo o quello under them), then La vostra
// domanda. No weekly challenge (it is hidden, its data stays), no week strip
// and no Domanda di oggi (Oggi has it).
// The hub waits for Gioca to be on screen (20/12/2026, the opening on the Xiaomi 17: the
// couple's arrival rebuilt it, about a fifth of the longest freeze, with Oggi in front).
let hubStale=false;
function paintIfStale() {
  if (hubStale && view === 'hub') renderHub();
}
function renderHub() {
 const root=byId('quizHub');if(!root)return;
 hubStale=false;
 const pv=perVoiCopy(),pvState=home?.per_voi?.state||'idle';
 const onTiles=new Set();
 const tileStatus=(f)=>{const r=tileRound(f.id);if(r)onTiles.add(r.id);return modeStatus(f,r);};
 const spent=Boolean(allowance()&&!freeLeft());
 // The giostra holds the few games in the spotlight: Per voi, the game of the
 // day and Questo o quello; every question game stays a tile below, as before.
 const perVoi=gameCard({id:'per_voi',name:PER_VOI.name,kind:'Una partita preparata apposta',action:'per-voi',extraClass:' is-pervoi',status:perVoiStatus(pvState),line:pvState==='idle'&&spent?'':(pv.note||pv.line),attrs:` data-gv2-state="${esc(pvState)}"`,big:true,badge:window.UsCosaDiOggi?.inizio?.('partita')?'Cominciate da qui':''});
 const swipe=gameCard({id:'swipe',name:SWIPE.name,kind:'8 carte · veloce e privato',action:'swipe',extraClass:' is-swipe',status:tileStatus(SWIPE),big:true});
 const pick=dailyPick();
 const today=gameCard({id:pick.id,name:pick.name,kind:pick.kind,status:tileStatus(pick),big:true,badge:'Il gioco di oggi',extraClass:' is-oggi'});
 // D15: your two moods may bring one game first (a game to laugh when you are
 // both happy, a tender one when one of you is down); the rest stays as today.
 // With the day's rounds spent nothing can start: today's order stays.
 const G=insieme(),mood=moods(),lead=G&&!spent?G.moodLead(mood.mine,mood.theirs):'';
 const cards={per_voi:perVoi,[pick.id]:today,swipe};
 // Natale: first in the giostra in its season (the tavola of 02/12/2026).
 const xmas=FAMILY.natale,xmasOn=inSeason(xmas,allowance()?.day||romeDayOf(new Date()));
 if(xmasOn)cards.natale=gameCard({id:'natale',name:xmas.name,kind:xmas.kind,status:tileStatus(xmas),big:true,badge:'Fino al 6 gennaio',extraClass:' is-natale'});
 // The pack of the month, first for a couple with Plus while it is in the spotlight.
 const pack=plusPreview.data?.has_plus?plusPreview.data.pack:null;
 if(pack?.key)cards.pacchetto=gameCard({id:'pacchetto',name:pack.title||FAMILY.pacchetto.name,kind:pack.count?`Il pacchetto del mese · ${pack.count} domande`:FAMILY.pacchetto.kind,status:tileStatus(FAMILY.pacchetto),big:true,badge:'Nuovo',extraClass:' is-pacchetto'});
 const moodId=G?.MOOD_GAME?.[lead];
 if(moodId&&!cards[moodId]){const f=FAMILY[moodId];cards[moodId]=gameCard({id:f.id,name:f.name,kind:f.kind,status:tileStatus(f),big:true,badge:G.MOOD_BADGE[lead],extraClass:' is-umore'});}
 const full=(cards.pacchetto?['pacchetto']:[]).concat(xmasOn?['natale']:[]).concat(G?G.giostraOrder(['per_voi',pick.id,'swipe'],lead):['per_voi',pick.id,'swipe']);
 // A new couple starts from «Un po’ di tutto», «Cominciate da qui» (22/12/2026): first until the first round.
 const order=window.UsCosaDiOggi?.inizio?.('partita')?['per_voi',...full.filter(id=>id!=='per_voi')]:full;
 // Tutti i giochi: each game on its own card, with its last time and how often
 // you answered the same, once the server knows.
 const fam=(id)=>intesaData?.families?.[id]||null;
 const metaOf=(id)=>{const f=fam(id);if(!f||!G)return[];return[G.lastPlayedLine(f.last_at,new Date()),G.sameShare(f)].filter(Boolean);};
 // The game of the day is already in the giostra: the list holds the others (18/12/2026).
 const tiles=OFFERED.filter(f=>f.id!==pick.id).map(f=>({genre:f.genre,html:gameCard({id:f.id,name:f.name,kind:f.kind,status:tileStatus(f),meta:metaOf(f.id),scheda:true})}));
 // Gioca con una gerarchia (founder, 07/12/2026: «il resto può avere
 // dimensioni differenti in base all'importanza»; tavola approvata): the
 // tokens go up in the head; Play Us first (one a day), what waits for you,
 // Oggi per voi in smaller cards, La vostra domanda as a row, Tutti i giochi
 // compact, then the rest; Voi due a thin row near the bottom.
 const html=`
  <h2 class="us-gv2-sr">Gioca</h2>
  ${tokensCard()}
  <div id="usPlayUsCard" class="us-play-slot"></div>
  ${rileggeteSection()}
  ${waitingSection(home)}
  <section class="us-gv2-choose" aria-labelledby="usGv2ChooseTitle">
   <div class="us-gv2-section-head" data-s><h3 class="us-gv2-section-title" id="usGv2ChooseTitle">Oggi per voi</h3><small>${spent?'tornano domani':'scorri e scegli'}</small></div>
   ${giostra(order.map((id)=>cards[id]).filter(Boolean))}
  </section>
  ${weeklyCard(home?.weekly)}
  <section class="us-gv2-all" aria-labelledby="usGv2AllTitle">
   <div class="us-gv2-section-head" data-s><h3 class="us-gv2-section-title" id="usGv2AllTitle">Tutti i giochi</h3><small>${spent?'tornano domani':'bastano pochi minuti'}</small></div>
   ${allGames(tiles)}
   ${temiSection(tileStatus,fam)}
  </section>
  ${discoveriesSection()}
  ${voiDueCard(home)}
  ${continueSection(home,onTiles)}
  ${doneSection(home)}`;
 // The 45 s refresh paints the same hub again: keep the cards where they are.
 if(html===lastHubHtml&&root.querySelector?.('.us-gv2-giostra'))return void window.UsDailyQuestionHub?.paintCard?.();
 lastHubHtml=html;
 root.innerHTML=html;
 mountTokens(root);
 settleGiostra();
 window.UsDailyQuestionHub?.paintCard?.();
 // Play Us (28/11/2026): its card on top of Gioca, painted by play-us.js.
 window.UsPlayUs?.paintCard?.();
}

// Il vostro mese come evento (founder, 28/11/2026): no row in Gioca any more.
// When a month (or the year) ends and its pack waits, the pack appears by
// itself on Oggi, once each time US opens, until it is torn; the cards then
// stay in Ricordi («Le vostre carte»), where an opened pack is never torn again.
const meseEv = { shown: new Set(), timer: 0, tries: 0, checked: false };
function meseBlocked() {
  const root = document.documentElement;
  if (document.hidden || !window.usProfile?.couple_id || typeof sb === 'undefined' || typeof document.querySelectorAll !== 'function') return true;
  if (!byId('home')?.classList.contains('active')) return true;
  if (['us-launch-play', 'us-intro-open', 'us-app-locked', 'us-play-open'].some((c) => root.classList.contains(c))) return true;
  // An automated browser (the test suite) is not surprised by it, unless a test asks.
  if (window.navigator?.webdriver && !window.__usMeseAuto) return true;
  return [...document.querySelectorAll('[aria-modal="true"]')].some((el) => !el.closest('[hidden],[aria-hidden="true"]') && el.getBoundingClientRect().height > 0);
}
const meseLater = (fn, ms) => (typeof setTimeout === 'function' ? setTimeout(fn, ms) : 0);
async function meseEvento() {
  if (typeof clearTimeout === 'function') clearTimeout(meseEv.timer);
  if (meseBlocked()) { if (++meseEv.tries < 40) meseEv.timer = meseLater(meseEvento, 3000); return; }
  meseEv.tries = 0;
  try {
    const { data, error } = await sb.rpc('get_carte_v1', { p_year: null });
    if (!error) meseEv.checked = true;
    const next = !error && data?.waiting?.[0];
    if (!next?.pack || meseEv.shown.has(next.pack) || meseBlocked()) return;
    meseEv.shown.add(next.pack);
    window.usOpenCarte?.({ pack: next.pack });
  } catch (_) { /* it tries again the next time US opens */ }
}
// A short trip away (UsForeground.shortAway, «Avvio più veloce») rereads nothing.
document.addEventListener?.('visibilitychange', () => { if (!document.hidden && !window.UsForeground?.shortAway?.()) { meseEv.shown.clear(); meseEv.checked = false; meseEv.timer = meseLater(meseEvento, 2500); } });

// US Plus in vetrina (founder, 28/11/2026): the Plus questions are played only
// with Plus, but they are seen here, by theme: since selezione A (08/12/2026)
// as the locked cards of «Di cosa parlare» (temiSection).
const PLUS_THEMES = Object.freeze({ annonuovo: 'Buon anno nuovo', piccante: 'Piccante', desideri: 'Desideri', viaggi: 'Viaggi e sogni', casa: 'Casa e abitudini', infanzia: 'Infanzia', cibo: 'A tavola', musica: 'Musica e film', futuro: 'Il vostro futuro', amici: 'Amici e famiglia', tenerezza: 'Tenerezza' });
// Le categorie di US Plus (founder, 06/12/2026: «io ho bisogno di sceglierle,
// ci devono stare le categorie separate»): with Plus each theme is a game of
// its own, start_game_round('tema_<theme>') (migration
// 20261206120000_gioca_categorie_plus), 5 questions of that theme only.
const THEME_LINE = Object.freeze({ annonuovo: 'Le domande dell’anno nuovo', piccante: 'Flirt, baci e un po’ di audacia', desideri: 'Vicinanza, coccole e fantasie', viaggi: 'I posti e i sogni da fare in due', casa: 'Le vostre abitudini di tutti i giorni', infanzia: 'Com’eravate da piccoli', cibo: 'Gusti, cene e cucina', musica: 'Le canzoni e i film di voi due', futuro: 'Dove state andando insieme', amici: 'Le persone intorno a voi', tenerezza: 'Le cose più dolci' });
const HOT_THEMES = new Set(['piccante', 'desideri']);
function themeOf(id) {
  const key = /^tema_([a-z]+)$/.exec(String(id || ''))?.[1];
  return key ? { key, name: PLUS_THEMES[key] || key.charAt(0).toUpperCase() + key.slice(1), line: THEME_LINE[key] || '' } : null;
}
const plusPreview = { data: null, at: 0 };
// «Ne avete scoperte 12 su 84» (founder, 18/12/2026: «ogni volta che rigioco le domande sono
// sempre differenti, però dobbiamo specificarlo»): per game, how many of its questions your
// rounds have drawn (get_game_discovery_v1, counts only). Without it the cards say what they
// said before.
let discovery = null, discoveryOff = false, discoveryAt = 0;
async function loadDiscovery() {
  if (discoveryOff || Date.now() - discoveryAt < 30000 || typeof sb === 'undefined') return;
  const sameIdentity = gameIdentityGuard();
  try {
    const { data, error } = await sb.rpc('get_game_discovery_v1');
    if (!sameIdentity()) return;
    if (error) { if (missingRpc(error)) discoveryOff = true; return; }
    if (!data || typeof data !== 'object') return;
    discoveryAt = Date.now();
    const changed = JSON.stringify(data) !== JSON.stringify(discovery);
    discovery = data;
    if (changed && view === 'hub') renderHub();
  } catch (_) { /* the cards keep their old line */ }
}
function discoveryOf(id) {
  const g = id === 'swipe' ? discovery?.swipe : discovery?.families?.[id];
  const seen = Number(g?.seen), total = Number(g?.total);
  return Number.isFinite(seen) && Number.isFinite(total) && total > 0 ? { seen: Math.min(seen, total), total } : null;
}
async function loadPlusPreview() {
  if (Date.now() - plusPreview.at < 600000 || typeof sb === 'undefined') return;
  try {
    const { data, error } = await sb.rpc('get_plus_preview_v1');
    if (error || !data) return;
    plusPreview.at = Date.now();
    plusPreview.data = data;
    if (view === 'hub') renderHub();
  } catch (_) { /* no tile until it answers */ }
}
// Only how many and of which themes (founder, 28/11/2026: nobody cares to read
// them): the hot ones first, then the rest by size.
// The pack of the month goes first, «nuovo», while it is in the spotlight.
function plusThemes(items, packKey = '') {
  const count = new Map();
  for (const i of items) count.set(i.theme, (count.get(i.theme) || 0) + 1);
  const rank = (t) => (t === packKey ? -1 : t === 'piccante' ? 0 : t === 'desideri' ? 1 : 2);
  return [...count.entries()].sort((a, b) => (rank(a[0]) - rank(b[0])) || b[1] - a[1]);
}
// «Di cosa parlare» (selezione A, founder 08/12/2026: «approvo selezione
// icone vai con A»; tavola «Gioca: giochi e temi in una selezione»): the
// second chapter of Tutti i giochi. A theme is what you talk about, a game how
// you play; each theme on the same card as the games. With Plus they play
// (start_game_round('tema_<theme>')): first those you play most, then Piccante
// and Desideri, then the rest; six in sight, «Altri N temi» opens the others.
// Without Plus they are seen with the lock and a dashed edge, and a tap opens
// US Plus; the old box of the locked questions is gone, a row closes the
// chapter instead. The pack of the month has its own card with Plus.
// Since «Gioca a schede piccole» (18/12/2026, scelta B) every theme sits in one
// row you slide: the scene and the name, a word when it waits for you.
function themeList(fam) {
  const d = plusPreview.data;
  if (!d || !Array.isArray(d.items) || !d.items.length) return [];
  const packKey = d.pack?.key || '';
  const all = plusThemes(d.items.filter((i) => i.family !== 'swipe'), packKey).filter(([t, n]) => n >= 5);
  if (!d.has_plus) return all;
  const played = (t) => Number(fam?.(`tema_${t}`)?.compared) || 0;
  return all.filter(([t]) => t !== packKey).map((row, i) => [row, i]).sort((a, b) => (played(b[0][0]) - played(a[0][0])) || (a[1] - b[1])).map(([row]) => row);
}
function themeCard([key, n], tileStatus, open) {
  const d = plusPreview.data;
  const t = themeOf(`tema_${key}`);
  const name = key === d?.pack?.key && d.pack?.title ? d.pack.title : t.name;
  const hot = HOT_THEMES.has(key) ? ' is-hot' : '';
  const pic = scena(`tema_${key}`, 100);
  const art = `<span class="us-gv2-glyph${pic ? ' is-scena' : ''}" aria-hidden="true">${pic || gameArt(`tema_${key}`)}</span>`;
  if (!open) {
    return `<button type="button" data-us-feedback="tap" class="us-gv2-tema is-locked${hot}" data-gv2-action="plus-join" data-gv2-theme="${esc(key)}" aria-label="${esc(tr(name))}: ${esc(tr(t.line))}. ${esc(tr('Con US Plus'))}">
      <span class="us-gv2-tema-head${pic ? ' has-scena' : ''}">${art}<b>${esc(name)}</b></span>
      <span class="us-gv2-tema-stato is-lock" aria-hidden="true">${icon('lock-simple')}${key === d?.pack?.key ? 'Nuovo · con Plus' : 'Con Plus'}</span>
    </button>`;
  }
  const card = cardState(tileStatus({ id: `tema_${key}` }));
  const act = cardAction(card, `tema_${key}`);
  const word = card.state === 'open' ? act.text : card.chip !== 'ready' ? CHIP_TEXT[card.chip] : '';
  return `<button type="button" data-us-tile data-us-feedback="tap" class="us-gv2-tema${hot}" data-gv2-family="tema_${esc(key)}" data-gv2-mode-state="${esc(card.state)}"${card.session ? ` data-gv2-session="${esc(card.session)}" data-tone="${esc(card.tone || '')}"` : ''}${card.state === 'locked' ? ' aria-disabled="true"' : ''} aria-label="${esc(tr(name))}: ${esc(tr(t.line))}. ${esc(tr(`${n} domande`))}. ${esc(tr(card.text))}"${act.cost ? ' aria-description="Usa un gettone"' : ''}>
      <span class="us-gv2-tema-head${pic ? ' has-scena' : ''}">${art}<b>${esc(name)}</b></span>${word ? `
      <span class="us-gv2-tema-stato" aria-hidden="true">${esc(word)}</span>` : ''}
    </button>`;
}
function temiSection(tileStatus, fam) {
  const d = plusPreview.data;
  const list = themeList(fam);
  if (!list.length) return '';
  const open = Boolean(d.has_plus);
  const spent = Boolean(allowance() && !freeLeft());
  const cards = (rows) => rows.map((row) => themeCard(row, tileStatus, open)).join('');
  const sale = window.UsPlus?.mode?.() === 'sale';
  const plusRow = open ? '' : `<div class="us-gv2-temi-plus"><span><b>${sale ? 'I temi sono di US Plus' : 'US Plus arriva presto'}</b><small>I temi e 3 partite di Play Us al giorno</small></span><button type="button" class="us-gv2-plus-go" data-gv2-action="plus-join">${sale ? 'Scopri US Plus' : 'Avvisatemi'}</button></div>`;
  const note = open ? (spent ? 'tornano domani' : '5 domande a tema') : 'con US Plus';
  return `<div class="us-gv2-temi" data-gv2-temi="${open ? 'plus' : 'locked'}">
    <div class="us-gv2-chapter-head"><h4 class="us-gv2-chapter">Di cosa parlare</h4><small>${note}</small></div>
    <div class="us-gv2-temi-fila" data-s role="group" aria-label="I temi: scorri per vederli tutti">${cards(list)}</div>
    ${plusRow}
   </div>`;
}
async function joinPlusWaitlist(button) {
  if (button) button.disabled = true;
  try { const { error } = await sb.rpc('plus_waitlist', { join: true }); if (error) throw error; toast('Ti avvisiamo appena arriva US Plus ♡'); }
  catch (error) { console.warn('[US Gioca] plus waitlist', error); toast('Non riesco adesso. Riprova.'); if (button) button.disabled = false; }
}

function renderHubError() {
  const root = byId('quizHub');
  if (root) root.innerHTML = '<div class="us-gv2-empty">Gioca non risponde. <button type="button" data-gv2-action="retry">Riprova</button></div>';
}

async function load() {
  const sameIdentity=gameIdentityGuard();
  if (!window.usProfile) return null;
  const seq = ++loadSeq;
  try {
    const { data, error } = await sb.rpc('get_game_v2_home');
    if(!sameIdentity())return false;
    if (error) throw error;
    if (seq !== loadSeq) return home;
    home = data || null;
    if (weeklyJustCreated === 'pending') weeklyJustCreated = true;
    if (view === 'hub') renderHub();
    else if (view === 'reveal') paintRoundXp();
    checkPerVoiQuestion();
    loadInsieme();
    // Once per opening (and after a real absence), never with every 45 s refresh of the hub.
    if (!meseEv.checked) meseEvento();
    loadPlusPreview();
    loadDiscovery();
    return home;
  } catch (error) {
    console.warn('[US Gioca] home', error);
    if(!sameIdentity())return false;
    weeklyJustCreated = false;
    if (view === 'hub' && !home) renderHubError();
    return null;
  }
}

// ---------------------------------------------------------------- panel shell

function panel() { return byId('usGameV2Panel'); }
// Parity with the approved mockup: a round is a Foglio over Gioca. The hub
// stays where it is under a scrim; the sheet rises (520 ms, soft spring),
// each step slides its content in from the side (340 ms) while the head
// keeps its place, and closing drops the sheet (280 ms). Reduced motion: no
// movement. Without a real DOM (tests) the panel is rebuilt as one string.
const EASE = Object.freeze({ out: 'cubic-bezier(.2,.8,.2,1)', soft: 'cubic-bezier(.22,1.15,.36,1)', in: 'cubic-bezier(.4,0,1,1)', spring: 'cubic-bezier(.34,1.56,.64,1)' });
const reduced = () => window.UsUiFoundation?.isReducedMotion?.() !== false;
const canAnimate = (el) => Boolean(el && typeof el.animate === 'function' && !reduced());
let closing = null;
const headMarkup = ({ kicker = '', count = '', title = '' } = {}) => `<div class="us-gv2-play-top us-gv2-sh-head"><div class="us-gv2-sh-copy"><span class="us-gv2-kicker">${esc(kicker)}${count ? `<span class="us-gv2-count"> · ${esc(count)}</span>` : ''}</span><h3 class="us-gv2-sh-title"${title ? '' : ' hidden'}>${title}</h3></div>${backButton()}</div>`;
function showPanel(html, head = {}, { dir = 1 } = {}) {
  const root = panel();
  if (!root) return null;
  const tone = head.tone || 'menta';
  const sheet = root.querySelector?.('.us-gv2-sheet');
  const flow = sheet?.querySelector?.('.us-gv2-flow');
  const open = !root.classList.contains('hidden') && flow && !closing;
  if (open) {
    const top = sheet.querySelector('.us-gv2-sh-head');
    if (top) top.outerHTML = headMarkup(head);
    sheet.dataset.gv2Tone = tone;
    sheet.setAttribute('aria-label', head.label || head.kicker || 'Gioca');
    flow.innerHTML = html;
    sheet.scrollTop = 0;
    if (canAnimate(flow)) flow.animate([{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'none' }], { duration: 340, easing: EASE.out });
    return root;
  }
  if (closing) { closing.cancel?.(); closing = null; }
  root.classList.remove('hidden');
  root.innerHTML = `<div class="us-gv2-scrim" data-gv2-scrim aria-hidden="true"></div><section class="us-gv2-sheet" role="dialog" aria-modal="true" tabindex="-1" aria-label="${esc(head.label || head.kicker || 'Gioca')}" data-gv2-tone="${esc(tone)}"><span class="us-gv2-handle" aria-hidden="true"></span>${headMarkup(head)}<div class="us-gv2-flow">${html}</div></section>`;
  document.body?.classList?.add('us-gv2-sheet-open');
  const opened = root.querySelector?.('.us-gv2-sheet');
  if (canAnimate(opened)) {
    root.querySelector('.us-gv2-scrim')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
    opened.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 520, easing: EASE.soft });
    // As the mockup's flow: the first step slides in too, while the sheet rises.
    opened.querySelector('.us-gv2-flow')?.animate([{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'none' }], { duration: 340, easing: EASE.out });
  }
  setTimeout(() => {
    const target = root.querySelector?.('.us-gv2-flow textarea, .us-gv2-flow input:not([type="radio"])') || root.querySelector?.('.us-gv2-sheet');
    try { target?.focus?.({ preventScroll: true }); } catch (_) {}
  }, reduced() ? 0 : 300);
  return root;
}
function clearPanel() {
  const root = panel();
  root?.classList.add('hidden');
  if (root) root.innerHTML = '';
  document.body?.classList?.remove('us-gv2-sheet-open');
}
function closePanel() {
  const root = panel();
  const sheet = root?.querySelector?.('.us-gv2-sheet');
  if (!root || root.classList.contains('hidden')) return clearPanel();
  if (!canAnimate(sheet) || closing) { if (!closing) clearPanel(); return; }
  root.querySelector('.us-gv2-scrim')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'forwards' });
  const run = sheet.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 280, easing: EASE.in, fill: 'forwards' });
  closing = run;
  run.finished.then(() => { if (closing === run) { closing = null; clearPanel(); } }, () => {});
}
function showHub() {
  if (typeof clearTimeout === 'function') clearTimeout(autoNext);
  view = 'hub';
  current = null;
  index = 0;
  drafts.clear();
  closePanel();
  byId('quizHub')?.classList.remove('hidden');
  if (home) renderHub();
  load();
}
// Due colori: every round reads as a sheet — its eyebrow on the left, the
// close on the right (still the same "back to the hub" action).
const backButton = () => `<button type="button" class="us-gv2-back" data-gv2-action="back" aria-label="Torna a Gioca">${icon('x')}<span>Gioca</span></button>`;
// The two of you and what you share: rosa, lilla and the Noi lens between.
const VENN = '<span class="us-gv2-venn" aria-hidden="true"><i class="is-a"></i><i class="is-b"></i><i class="is-noi"></i></span>';

// ---------------------------------------------------------------- rounds

// Opening a round (founder, 28/11/2026: «inizio un gioco, non viene, se ne va il
// gettone»): the tapped card says «Apro…» while the server works; once it has
// answered, a round is opened only if Gioca is still on screen (else it waits in
// the hub as «Da giocare», free to resume, never a sheet in a page you cannot
// see); and the hub is read again after any failure, so the tokens are the real ones.
const inGioca = () => document.querySelector('.page.active')?.id === 'quiz';
function opening(from, on) {
  if (!from?.setAttribute) return;
  if (on) from.setAttribute('aria-busy', 'true'); else from.removeAttribute('aria-busy');
}
async function openStarted(data) {
  settleToken(data);
  if (inGioca()) await present(data);
  load();
}
async function startRound(family, from) {
  const sameIdentity=gameIdentityGuard();
  if (busy) return;
  busy = true;
  opening(from, true);
  try {
    await window.usContentLocaleReady?.();
    if(!sameIdentity())return false;
    const requestId = startRequestIds.get(family) || uuid();
    startRequestIds.set(family, requestId);
    const { data, error } = await sb.rpc('start_game_round', { target_family: family, request_id: requestId });
    if(!sameIdentity())return false;
    if (error) throw error;
    startRequestIds.delete(family);
    await openStarted(data);
  } catch (error) {
    console.warn('[US Gioca] start', error);
    paintTokens();
    const msg = error?.message || '';
    if (/weekly per voi played|weekly allowance exhausted|too many open rounds|out of season|no pack|plus required/.test(msg)) startRequestIds.delete(family);
    // The server keeps the old "weekly" error names for installed clients;
    // the budget they speak of is the day's games.
    toast(/not enough content/.test(msg) ? 'Non ci sono ancora abbastanza domande per questo gioco.'
      : /weekly per voi played/.test(msg) ? 'Per oggi avete giocato. Domani un’altra partita.'
      : /weekly allowance exhausted/.test(msg) ? EXHAUSTED
      : /too many open rounds/.test(msg) ? 'Prima finite uno dei giochi in corso.'
      : /out of season/.test(msg) ? 'Le domande di Natale tornano il 1° dicembre.'
      : /no pack/.test(msg) ? 'Il mese del pacchetto è finito: le sue domande restano nei vostri giochi.'
      : /plus required/.test(msg) ? (themeOf(family) ? 'Le categorie sono di US Plus.' : 'Questo pacchetto è di US Plus.')
      : 'Non riesco ad aprire la partita. Riprova.');
    load();
  } finally { busy = false; opening(from, false); }
}

// A mode tile: resume its open round; a mode already played this week asks
// once before spending today's game on it; nothing starts once the day's
// game is spent (history stays one tap away).
async function startSwipe(from) {
  const sameIdentity=gameIdentityGuard();
  if (busy) return;
  busy = true;
  opening(from, true);
  try {
    await window.usContentLocaleReady?.();
    if(!sameIdentity())return false;
    const requestId = startRequestIds.get('swipe') || uuid();
    startRequestIds.set('swipe', requestId);
    const { data, error } = await sb.rpc('start_swipe_round', { request_id: requestId });
    if(!sameIdentity())return false;
    if (error) throw error;
    startRequestIds.delete('swipe');
    await openStarted(data);
  } catch (error) {
    console.warn('[US Gioca] swipe start', error);
    paintTokens();
    const msg = error?.message || '';
    if (/weekly allowance exhausted|too many open rounds|not enough swipe content/.test(msg)) startRequestIds.delete('swipe');
    toast(/weekly allowance exhausted/.test(msg) ? EXHAUSTED
      : /too many open rounds/.test(msg) ? 'Prima finite uno dei giochi in corso.'
      : /not enough swipe content/.test(msg) ? 'Le nuove carte di Questo o quello non sono ancora pronte.'
      : 'Non riesco ad aprire Questo o quello. Riprova.');
    load();
  } finally { busy = false; opening(from, false); }
}

async function chooseSwipe(from) {
  if (busy) return;
  const open = tileRound('swipe');
  if (open) return openSession(open.id);
  const played = playedThisWeek('swipe');
  if (allowance() && !freeLeft()) {
    if (played?.completed) return openSession(played.session_id);
    if (window.UsPlus?.offer?.('gioca')) return undefined;
    return toast(EXHAUSTED);
  }
  if (canSpend()) flyToken(from);
  return startSwipe(from);
}

async function chooseMode(family, from) {
  if (busy) return;
  const open = tileRound(family);
  if (open) return openSession(open.id);
  const played = playedThisWeek(family);
  if (allowance() && !freeLeft()) {
    if (played?.completed) return openSession(played.session_id);
    if (window.UsPlus?.offer?.('gioca')) return undefined;
    return toast(EXHAUSTED);
  }
  if (canSpend()) flyToken(from);
  return startRound(family, from);
}

async function openSession(id) {
  const sameIdentity=gameIdentityGuard();
  try {
    await window.usContentLocaleReady?.();
    if(!sameIdentity())return false;
    const { data, error } = await sb.rpc('get_game_session', { target_session_id: id });
    if(!sameIdentity())return false;
    if (error) throw error;
    await present(data);
  } catch (error) { console.warn('[US Gioca] session', error); toast('Non riesco ad aprire la partita.'); }
}

async function openPerVoi(from) {
  if (document.querySelector('.page.active')?.id !== 'quiz') window.go?.('quiz', { nav: true });
  if (!home) await load();
  const sid = home?.per_voi?.session_id;
  if (sid) return openSession(sid);
  if (busy) return;
  if (allowance() && !freeLeft()) {
    if (window.UsPlus?.offer?.('gioca')) return undefined;
    return toast(EXHAUSTED);
  }
  if (canSpend()) flyToken(from);
  return startRound('per_voi', from);
}

async function present(state) {
  const sameIdentity=gameIdentityGuard();
  if (!state?.id || !Array.isArray(state.items)) throw new Error('invalid game session');
  current = state;
  drafts.clear();
  rememberPerVoi(state);
  if (state.reveal_ready) {
    view = 'reveal';
    // M12A — only the FIRST reveal is staged; a revisit shows everything at once.
    // The decoration is CSS-only and never gates the data (all rows are in the DOM).
    const first = !state.my_reveal_seen_at;
    renderReveal({ first });
    if (first) window.UsFeedback?.reveal?.();
    if (!state.my_reveal_seen_at) {
      try {
        const res = await sb.rpc('mark_game_session_reveal_seen', { target_session_id: state.id });
        if(!sameIdentity())return false;
        if (res.error) throw res.error;
        if (res.data?.id === state.id) current = res.data;
      } catch (error) { console.warn('[US Gioca] reveal receipt', error); }
      load();
    }
    return;
  }
  if (state.my_complete) { view = 'waiting'; renderWaiting(); return; }
  view = 'play';
  const firstOpen = state.items.findIndex((i) => i.my_answer_text == null && i.my_answer_index == null);
  index = firstOpen >= 0 ? firstOpen : state.items.length - 1;
  renderPlay();
}

function itemHint(item) {
  if (item.my_item_role === 'predictor') return `Secondo te cosa ha scelto ${label(item.subject_role)}?`;
  if (item.my_item_role === 'subject') return `Su di te · ${partnerName()} proverà a indovinare`;
  return '';
}

function contextChip(item) {
  const c = item.context || {};
  if (!c.kind_label) return '';
  return `<span class="us-gv2-context">${esc(c.kind_label)}</span>`;
}

// 1.0 — a question one of you wrote is signed where it appears. The server
// keeps its author in the round (context.author_role); nothing is guessed.
function authorChip(item) {
  const role = coupleWritten(item) ? item?.context?.author_role : null;
  if (!role) return '';
  const name = label(role);
  const text = role === myRole() ? 'La tua domanda' : name === 'La tua persona' ? 'La domanda della tua persona' : `La domanda di ${name}`;
  return `<span class="us-gv2-context us-gv2-author">${icon('feather')}${esc(text)}</span>`;
}

function answerValue(item) {
  if (drafts.has(item.id)) return drafts.get(item.id);
  return item.answer_kind === 'choice' ? item.my_answer_index : item.my_answer_text;
}

function renderSwipePlay({ dir = 1 } = {}) {
  const item = current?.items?.[index];
  if (!item || item.answer_kind !== 'choice' || (item.options || []).length !== 2) return;
  const total = current.items.length;
  const left = item.options[0];
  const right = item.options[1];
  const root = showPanel(`<article class="us-gv2-swipe-play">
    <div class="us-gv2-swipe-progress" role="progressbar" aria-valuemin="1" aria-valuemax="${total}" aria-valuenow="${index + 1}" aria-label="Carta ${index + 1} di ${total}">
      ${Array.from({ length: total }, (_, i) => `<i data-state="${i < index ? 'done' : i === index ? 'now' : 'next'}"></i>`).join('')}
    </div>
    <section class="us-gv2-swipe-stage" aria-label="Carta di ${esc(SWIPE.name)}">
      ${index < total - 1 ? `<div class="us-gv2-swipe-card is-back" aria-hidden="true"><h2>${esc(current.items[index + 1]?.question_text || '')}</h2></div>` : ''}
      <article class="us-gv2-swipe-card" id="usGv2SwipeCard" tabindex="0" aria-label="${esc(item.question_text)}. Freccia sinistra: ${esc(left)}. Freccia destra: ${esc(right)}.">
        <h2>${esc(item.question_text)}</h2>
        <span class="us-gv2-swipe-stamp is-left" aria-hidden="true">${esc(left)}</span>
        <span class="us-gv2-swipe-stamp is-right" aria-hidden="true">${esc(right)}</span>
      </article>
    </section>
    <div class="us-gv2-swipe-actions" role="group" aria-label="Scegli una risposta">
      <button type="button" class="ghost" data-gv2-swipe-choice="0" aria-label="${esc(left)}">${icon('caret-left')}<b>${esc(left)}</b></button>
      <button type="button" class="primary" data-gv2-swipe-choice="1" aria-label="${esc(right)}"><b>${esc(right)}</b>${icon('caret-right')}</button>
    </div>
    <p id="usGv2Error" class="us-gv2-error" role="alert" hidden></p>
    <p class="us-gv2-swipe-note">Trascina la carta o tocca una scelta</p>
  </article>`, { kicker: `${SWIPE.name} · scelta ${index + 1} di ${total}`, tone: 'ambra', label: SWIPE.name }, { dir });
  bindSwipeGesture(root);
}

// The mockup's card: it follows the finger and tilts (1° every 14 px), a
// stamp shows the side from 40 px, past 90 px it is a choice, otherwise it
// springs back.
function bindSwipeGesture(root) {
  const card = root?.querySelector('#usGv2SwipeCard');
  if (!card) return;
  let pointerId = null;
  let startX = 0;
  let deltaX = 0;

  const paint = (value) => {
    deltaX = value;
    card.dataset.swipeSide = deltaX < -40 ? 'left' : deltaX > 40 ? 'right' : 'none';
    card.style.transform = `translateX(${deltaX}px) rotate(${reduced() ? 0 : deltaX / 14}deg)`;
  };
  const reset = () => {
    deltaX = 0;
    card.dataset.swipeSide = 'none';
    card.style.transition = 'transform .4s var(--us-ease-spring, cubic-bezier(.34,1.56,.64,1))';
    card.style.transform = '';
  };
  const finish = () => {
    if (Math.abs(deltaX) > 90) {
      const choice = deltaX < 0 ? 0 : 1;
      commitSwipeChoice(choice, 'drag');
    } else {
      reset();
    }
    pointerId = null;
  };

  card.addEventListener('pointerdown', (event) => {
    if (busy || event.button !== 0) return;
    pointerId = event.pointerId;
    startX = event.clientX;
    deltaX = 0;
    card.setPointerCapture?.(pointerId);
    card.style.transition = 'none';
    card.classList.add('is-dragging');
  });
  card.addEventListener('pointermove', (event) => {
    if (pointerId !== event.pointerId) return;
    paint(event.clientX - startX);
  });
  card.addEventListener('pointerup', (event) => {
    if (pointerId !== event.pointerId) return;
    card.classList.remove('is-dragging');
    finish();
  });
  card.addEventListener('pointercancel', () => {
    card.classList.remove('is-dragging');
    pointerId = null;
    reset();
  });
  card.addEventListener('keydown', (event) => {
    if (busy || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    commitSwipeChoice(event.key === 'ArrowLeft' ? 0 : 1, event.key === 'ArrowLeft' ? 'left' : 'right');
  });
}

async function commitSwipeChoice(choice, direction = 'tap') {
  const sameIdentity=gameIdentityGuard();
  if (busy || !current || current.game_family !== 'swipe') return;
  const item = current.items[index];
  if (!item || !Number.isInteger(choice) || choice < 0 || choice > 1) return;
  busy = true;
  const root = panel();
  const card = root?.querySelector('#usGv2SwipeCard');
  root?.querySelectorAll('[data-gv2-swipe-choice]').forEach((button) => { button.disabled = true; });
  try {
    // As in the mockup the buttons keep their look while the card flies, and
    // only a dragged card shows its stamp.
    root?.querySelector('.us-gv2-swipe-play')?.classList.add('is-committing');
    if (card) {
      if (direction === 'drag') card.dataset.swipeSide = choice === 0 ? 'left' : 'right';
      card.classList.add('is-committing');
      if (canAnimate(card)) {
        const dx = choice === 0 ? -1 : 1;
        const from = card.style.transform || 'none';
        card.style.transition = 'none';
        await card.animate([{ transform: from }, { transform: `translateX(${dx * 140}%) rotate(${dx * 18}deg)`, opacity: 0 }], { duration: 300, easing: EASE.in, fill: 'forwards' }).finished.catch(() => {});
      }
    }
    if(!sameIdentity())return false;
    const { data, error } = await sb.rpc('save_game_session_answer', {
      target_session_id: current.id,
      target_item_id: item.id,
      target_answer_text: null,
      target_answer_index: choice
    });
    if(!sameIdentity())return false;
    if (error) throw error;
    current = data;
    window.UsFeedback?.tap?.();

    if (index < current.items.length - 1) {
      index += 1;
      renderSwipePlay({ dir: 0 });
      return;
    }

    const { data: done, error: completeError } = await sb.rpc('complete_game_session_side', { target_session_id: current.id });
    if(!sameIdentity())return false;
    if (completeError) throw completeError;
    window.sendWebPushEvent?.('game_session', done.id).catch?.(() => {});
    await present(done);
    load();
  } catch (error) {
    if(!sameIdentity())return false;
    console.warn('[US Gioca] swipe answer', error, direction);
    renderSwipePlay({ dir: 0 });
    showError('Non riesco a salvare questa scelta. Riprova.');
  } finally {
    busy = false;
    panel()?.querySelectorAll('[data-gv2-swipe-choice]').forEach((button) => { button.disabled = false; });
  }
}

// Quiz vivi (founder, 28/11/2026): the progress is a path. Your character walks
// along it question by question, the other one waits at the end; a tap on a
// choice is enough to go on (the last one still asks for the confirmation).
let pathFrom = null, pathRound = null, pointerAt = 0, autoNext = 0;
const pathAt = (i, total) => (total > 1 ? i / (total - 1) : 1);
function pathMarkup(total) {
  const me = myRole();
  const mine = me ? characterOf(me, { size: 30, react: true }) : '';
  const theirs = me ? characterOf(partnerRoleOf(), { size: 28, reaction: 'sera' }) : '';
  return `<div class="us-gv2-progress us-gv2-path" role="progressbar" aria-valuemin="1" aria-valuemax="${total}" aria-valuenow="${index + 1}" aria-label="Domanda ${index + 1} di ${total}">${Array.from({ length: total }, (_, i) => `<i data-on="${i <= index ? 'true' : 'false'}"></i>`).join('')}`
    + (mine ? `<span class="us-gv2-path-me" style="--at:${pathAt(index, total)}" aria-hidden="true">${mine}</span>` : '')
    + (theirs ? `<span class="us-gv2-path-pa" aria-hidden="true">${theirs}</span>` : '') + '</div>';
}
// After a render: the character walks from where it was (WAAPI on left), with a hop.
function walkPath(root, total) {
  const el = root?.querySelector?.('.us-gv2-path-me');
  const to = pathAt(index, total), from = pathRound === current?.id ? pathFrom : null;
  pathFrom = to; pathRound = current?.id || null;
  if (!el || from === null || from === to || !canAnimate(el)) return;
  const at = (v) => `calc(${v} * (100% - 30px))`;
  el.animate([{ left: at(from) }, { left: at(to) }], { duration: 420, easing: EASE.out });
  el.firstElementChild?.animate?.([{ transform: 'none' }, { transform: 'translateY(-9px)' }, { transform: 'none' }], { duration: 420, easing: EASE.out });
}
function hopMe() {
  const el = panel()?.querySelector?.('.us-gv2-path-me > *');
  if (canAnimate(el)) el.animate([{ transform: 'none' }, { transform: 'translateY(-8px) scale(1.06,.94)' }, { transform: 'none' }], { duration: 300, easing: EASE.spring });
}

function renderPlay({ dir = 1 } = {}) {
  if (current?.game_family === 'swipe') return renderSwipePlay({ dir });
  const item = current?.items?.[index];
  if (!item) return;
  const total = current.items.length;
  const value = answerValue(item);
  const kicker = familyName(current.game_family);
  const key = (i) => 'ABCDEFGH'[i] || String(i + 1);
  const hint = itemHint(item);
  const chosen = item.answer_kind !== 'open' && value !== null && value !== undefined && value !== '' && Number.isInteger(Number(value));
  const input = item.answer_kind === 'open'
    ? `<label class="us-gv2-sr" for="usGv2Answer">La tua risposta</label><textarea id="usGv2Answer" maxlength="1000" rows="3" placeholder="Scrivi…">${esc(value ?? '')}</textarea>`
    : `<fieldset class="us-gv2-choices"><legend class="us-gv2-sr">${item.my_item_role === 'predictor' ? 'La tua previsione' : 'La tua scelta'}</legend>${(item.options || []).map((o, i) => `<label class="us-gv2-choice"><input type="radio" name="gv2choice" value="${i}" ${Number(value) === i && value !== null && value !== undefined ? 'checked' : ''}><i class="us-gv2-choice-key" aria-hidden="true">${key(i)}</i><span${asWritten(coupleWritten(item))}>${esc(o)}</span></label>`).join('')}</fieldset>`;
  const last = index === total - 1;
  // «Ne avete scoperte 12 su 84» (18/12/2026): no longer on the cards of Gioca,
  // a quiet line on the first question, the count from before this round.
  const found = index === 0 ? discoveryOf(current.game_family) : null;
  const scoperte = found ? `<p class="us-gv2-scoperte-nota">${found.seen >= found.total ? `Le avete scoperte tutte e ${found.total}: ora tornano` : `${total} domande nuove · ne avete già scoperte ${found.seen} di ${found.total}`}</p>` : '';
  const root = showPanel(`<article class="us-gv2-play" data-gv2-family="${esc(item.family || current.game_family)}">
    ${pathMarkup(total)}${scoperte}
    ${contextChip(item)}${authorChip(item)}
    ${hint ? `<p class="us-gv2-hint">${esc(hint)}</p>` : ''}
    <h2 class="us-gv2-question"${asWritten(coupleWritten(item))}>${esc(item.my_prompt || item.question_text)}</h2>
    <form id="usGv2AnswerForm" novalidate>${input}
      <p id="usGv2Error" class="us-gv2-error" role="alert" hidden></p>
      ${last ? '<p class="us-gv2-note">Dopo la conferma le risposte non si cambiano più.</p>' : ''}
      <div class="us-gv2-actions"><button type="button" class="ghost" data-gv2-action="prev"${index > 0 ? '' : ' disabled'}>Indietro</button><button type="submit" class="primary"${item.answer_kind === 'open' || chosen ? '' : ' disabled'}>${last ? 'Conferma le risposte' : 'Avanti'}</button></div>
    </form>
  </article>`, { kicker, count: `${index + 1} di ${total}`, label: familyName(current.game_family) }, { dir });
  walkPath(root, total);
}

function readInput(item) {
  if (item.answer_kind === 'open') return String(byId('usGv2Answer')?.value ?? '');
  const checked = panel()?.querySelector('input[name="gv2choice"]:checked');
  return checked ? Number(checked.value) : null;
}

function showError(message) {
  const el = byId('usGv2Error');
  if (el) { el.textContent = message; el.hidden = false; }
}

async function saveCurrent() {
  const sameIdentity=gameIdentityGuard();
  const item = current.items[index];
  const raw = readInput(item);
  drafts.set(item.id, raw);
  const text = item.answer_kind === 'open' ? raw.trim() : null;
  const choice = item.answer_kind === 'choice' ? raw : null;
  if (item.answer_kind === 'open' ? !text || text.length > 1000 : !Number.isInteger(choice)) {
    showError(item.answer_kind === 'open' ? 'Scrivi una risposta, anche breve.' : 'Scegli una risposta.');
    return false;
  }
  if (text === item.my_answer_text && choice === (item.my_answer_index ?? null) && (item.my_answer_text != null || item.my_answer_index != null)) return true;
  const { data, error } = await sb.rpc('save_game_session_answer', { target_session_id: current.id, target_item_id: item.id, target_answer_text: text, target_answer_index: choice });
  if(!sameIdentity())return false;
  if (error) throw error;
  current = data;
  drafts.delete(item.id);
  return true;
}

async function submitAnswer() {
  if (typeof clearTimeout === 'function') clearTimeout(autoNext);
  const sameIdentity=gameIdentityGuard();
  if (busy || !current) return;
  busy = true;
  const button = panel()?.querySelector('button[type="submit"]');
  if (button) button.disabled = true;
  try {
    if (!(await saveCurrent())) return;
    if (index < current.items.length - 1) { index += 1; renderPlay(); return; }
    const missing = current.items.findIndex((i) => i.my_answer_text == null && i.my_answer_index == null);
    if (missing >= 0) { index = missing; renderPlay(); showError('Manca ancora questa risposta.'); return; }
    const { data, error } = await sb.rpc('complete_game_session_side', { target_session_id: current.id });
    if(!sameIdentity())return false;
    if (error) throw error;
    window.sendWebPushEvent?.('game_session', data.id).catch?.(() => {});
    await present(data);
    load();
  } catch (error) {
    console.warn('[US Gioca] answer', error);
    showError('Non riesco a salvare la risposta. Riprova.');
  } finally {
    busy = false;
    const again = panel()?.querySelector('button[type="submit"]');
    if (again) again.disabled = false;
  }
}

function myAnswerText(item) {
  return item.answer_kind === 'choice' ? (item.options || [])[Number(item.my_answer_index)] ?? '—' : item.my_answer_text ?? '—';
}
function partnerAnswerText(item) {
  return item.answer_kind === 'choice' ? (item.options || [])[Number(item.partner_answer_index)] ?? '—' : item.partner_answer_text ?? '—';
}

// The mockup's waiting step: the two of you (the characters, not the circles
// of Due colori: founder, 30/11/2026), who we wait for, then the two buttons.
// Your own sealed answers stay readable below them.
const waitingName = () => knownPartner() || 'la tua persona';
function waitArt(line) {
  return `<div class="us-gv2-wait">${duo(64) || VENN}<b>Aspettiamo ${esc(waitingName())}…</b><small>${esc(line)}</small></div>`;
}
const waitActions = () => `<div class="us-gv2-actions"><button type="button" class="ghost" data-gv2-action="back">Torna a Gioca</button><button type="button" class="primary" data-gv2-action="refresh">${icon('arrows-clockwise')}<span>Aggiorna</span></button></div>`;
// Your own sealed answers stay one tap away, folded under the mockup's buttons.
const mineFold = (list) => `<details class="us-gv2-mine-fold"><summary><span>Le tue risposte</span><b>${current.items.length}</b></summary>${list}</details>`;
function renderSwipeWaiting({ dir = 1 } = {}) {
  showPanel(`<article class="us-gv2-waiting us-gv2-swipe-waiting">
    ${waitArt('Vedrete insieme dove la pensate allo stesso modo.')}
    ${waitActions()}
    ${mineFold(`<ol class="us-gv2-swipe-mine">${current.items.map((item, i) => `<li><span>${i + 1}</span><small>${esc(item.question_text)}</small><b>${esc(myAnswerText(item))}</b></li>`).join('')}</ol>`)}
  </article>`, { kicker: SWIPE.name, title: 'Le tue 8 scelte sono salvate.', tone: 'ambra', label: SWIPE.name }, { dir });
}

function renderWaiting({ dir = 1 } = {}) {
  if (current?.game_family === 'swipe') return renderSwipeWaiting({ dir });
  showPanel(`<article class="us-gv2-waiting">
    ${waitArt('Le risposte si svelano quando avete risposto voi due.')}
    ${waitActions()}
    ${mineFold(`<ol class="us-gv2-mine">${current.items.map((i) => `<li><small${asWritten(coupleWritten(i))}>${esc(i.my_prompt || i.question_text)}</small><b${asWritten(i.answer_kind === 'open' || coupleWritten(i))}>${esc(myAnswerText(i))}</b></li>`).join('')}</ol>`)}
  </article>`, { kicker: familyName(current.game_family), title: 'Hai risposto.', label: familyName(current.game_family) }, { dir });
}

// Prediction copy works independently of names and legacy slots.
function outcome(item) {
  if (item.mechanic === 'prediction') {
    const matched = item.prediction_matched === true;
    if (item.my_item_role === 'predictor') return matched ? 'Hai indovinato al volo ♡' : 'Una sorpresa per te';
    return matched ? 'Ha indovinato al volo ♡' : 'Una sorpresa per la tua persona';
  }
  if (item.answer_kind === 'choice') return item.my_answer_index === item.partner_answer_index ? 'Uguale ♡' : 'Una sorpresa';
  return '';
}

function revealRows(item) {
  const partner = partnerName();
  if (item.mechanic === 'prediction') {
    if (item.my_item_role === 'predictor') return [['Tu pensavi', myAnswerText(item)], [`${partner} ha scelto`, partnerAnswerText(item)]];
    return [['Hai scelto', myAnswerText(item)], [`${partner} pensava`, partnerAnswerText(item)]];
  }
  return [['Tu', myAnswerText(item)], [partner, partnerAnswerText(item)]];
}

// Longitudinal resurfacing: the earlier answers come from the server only
// once this round is revealed.
function previousAnswers(item) {
  const then = item.previous;
  if (!then) return '';
  const written = asWritten(item.answer_kind === 'open' || coupleWritten(item));
  return `<div class="us-gv2-then"><span class="us-gv2-kicker">COSA AVEVATE RISPOSTO</span>
    <dl><div><dt>Tu</dt><dd${written}>${esc(then.my_answer_text ?? '—')}</dd></div><div><dt translate="no">${esc(partnerName())}</dt><dd${written}>${esc(then.partner_answer_text ?? '—')}</dd></div></dl></div>`;
}

// Reveal V5: a short, deliberate comparison instead of one tall card per
// answer. The server remains the only reveal authority. Only exact, revealed
// choice values and explicit prediction_matched are classed as equal/different.
// Open-text answers cannot be judged equal by a string comparison.
function revealKind(item){
  if(item.mechanic==='prediction')return item.prediction_matched===true?'same':item.prediction_matched===false?'different':'open';
  if(item.answer_kind==='choice'&&item.my_answer_index!=null&&item.partner_answer_index!=null)
    return item.my_answer_index===item.partner_answer_index?'same':'different';
  return 'open';
}
function revealAnswerRows(item){
  const [mine,theirs]=revealRows(item);
  const written=asWritten(item.answer_kind==='open'||coupleWritten(item));
  // Outside "Quanto mi conosci?" the second label is the partner's bare name.
  return [mine,theirs].map(([label,value],i)=>`<div><dt${asWritten(i===1&&item.mechanic!=='prediction')}>${esc(label)}</dt><dd${written}>${esc(value)}</dd></div>`).join('');
}
// 1.0 — every answer is visible as soon as the result opens: no group or
// question to unfold first. Parity: the mockup's list, in question order,
// each question tagged Uguali / Diverse / Da leggere.
const REVEAL_TAG = Object.freeze({ same: 'Uguali', different: 'Diverse', open: 'Da leggere' });
function revealCompactItem(item,number,kind){
  const heading=esc(item.my_prompt||item.question_text||'Una domanda');
  const detailLabel=kind==='same'?'Scelte uguali':kind==='different'?'Scelte diverse':'Le risposte';
  return `<li class="us-gv5-reveal-item" data-gv5-kind="${kind}" data-gv5-group="${kind}" style="--j:${number - 1}">
    <span class="us-gv5-reveal-tag" data-gv5-tag="${kind}">${REVEAL_TAG[kind]}</span>
    <p class="us-gv5-reveal-title"${asWritten(coupleWritten(item))}><span class="us-gv2-sr">${number}. </span>${heading}</p>
    <div class="us-gv5-reveal-answers" aria-label="${detailLabel}" data-gv2-mechanic="${esc(item.mechanic||'')}">${contextChip(item)}${authorChip(item)}<dl>${revealAnswerRows(item)}</dl>
      ${item.mechanic==='prediction'?'<small class="us-gv5-outcome">'+esc(outcome(item))+'</small>':''}
      ${previousAnswers(item)}
    </div>
  </li>`;
}
// Questo o quello: eight short rows, "Tutti e due" when you chose the same.
function revealSwipeItem(item,number,kind){
  const mine=myAnswerText(item),theirs=partnerAnswerText(item);
  const line=kind==='same'?`Tutti e due: ${esc(mine)}`:`Tu: ${esc(mine)} · <span translate="no">${esc(partnerName())}</span>: ${esc(theirs)}`;
  return `<li class="us-gv5-reveal-item us-gv5-swipe-row" data-gv5-kind="${kind}" data-gv5-group="${kind}"><span class="us-gv5-reveal-title"><span class="us-gv2-sr">${number}. </span>${esc(item.question_text||'Una carta')}</span><small>${line}</small></li>`;
}
// 1.0 — the result is where the conversation starts: one of the different
// answers (when there is one) with "Ne parlate stasera?", then two gestures
// that already exist: Lasciato per te and Ti penso.
// Gioca più piena (D5): the same move on the hub when the day's rounds are
// spent, led by «Intanto rileggete…», with the way back to that round.
function revealMove(groups,{titleId='usGv5MoveTitle',lead='',session='',extraClass=''}={}){
  const pick=groups.different[0]?.item||null;
  const partner=knownPartner();
  const feature=pick?`<div class="us-gv5-move-pick">
      <p class="us-gv5-move-q"${asWritten(coupleWritten(pick))}>${esc(pick.my_prompt||pick.question_text||'Una domanda')}</p>
      <dl>${revealAnswerRows(pick)}</dl>
    </div>`:'';
  const head=`<h3 id="${titleId}">Ne parlate stasera?</h3>`;
  const top=lead?`<span class="us-gv2-kicker">${esc(lead)}</span>${feature}${head}`:`${head}
    ${feature}`;
  const back=session?`<button type="button" class="us-gv2-rileggi" data-gv2-session="${esc(session)}">Rivedi la partita</button>`:'';
  return `<section class="us-gv5-move${extraClass}"${lead?' data-s':''} aria-labelledby="${titleId}">
    ${top}
    <div class="us-gv5-move-actions">
      <button type="button" class="primary" data-gv2-action="leave-something">${icon('envelope-simple')}<span>${esc(partner?`Lascia qualcosa a ${partner}`:'Lascia qualcosa alla tua persona')}</span></button>
      <button type="button" class="ghost" data-gv2-action="think">${icon('heart-straight')}<span>Ti penso</span></button>
    </div>${back}
  </section>`;
}
// 1.0 — "Quanto mi conosci?": how well you were read, from the server's own
// prediction_matched; your reading of them only when you were never the subject.
function readingLine(items){
  const scored=(role)=>items.filter((i)=>i.mechanic==='prediction'&&i.my_item_role===role&&typeof i.prediction_matched==='boolean');
  const times=(n)=>(n===1?'1 volta':`${n} volte`);
  const partner=knownPartner();
  const read=scored('subject'),mine=scored('predictor');
  const hits=(list)=>list.filter((i)=>i.prediction_matched).length;
  if(read.length)return `${partner||'La tua persona'} ha indovinato ${times(hits(read))} su ${read.length}`;
  if(mine.length)return `Con ${partner||'la tua persona'} hai indovinato ${times(hits(mine))} su ${mine.length}`;
  return '';
}
function revealHead(groups){
  const compared=groups.same.length+groups.different.length;
  return compared?`${groups.same.length} su ${compared} <em>uguali</em>`:'Da leggere insieme';
}
// D4: a finished round gives the couple's level the points the server
// already awarded (progression_award 'game', 15, once per round).
const GAME_XP=15;
// 1.7.2 (B6): the server gives 15, 8, 8 then 0 to the rounds of one Europe/Rome
// day (bilanciamento_v1). Its number when the session carries one; else worked
// out from the hub's last rounds, only when they hold the whole day; else null.
function roundXp(state){
  const given=state?.xp_awarded??state?.xp;
  if(given!=null&&Number.isFinite(Number(given)))return Number(given);
  const recent=Array.isArray(home?.recent)?home.recent:[];
  const at=Date.parse(state?.completed_at||''),day=romeDayOf(state?.completed_at);
  if(!Number.isFinite(at)||!day||!recent.some(r=>r?.id===state.id))return null;
  const before=recent.filter(r=>r?.id!==state.id&&Date.parse(r?.completed_at||'')<at);
  const oldest=before.reduce((min,r)=>Math.min(min,Date.parse(r.completed_at)),Infinity);
  if(recent.length>=6&&!(romeDayOf(oldest)&&romeDayOf(oldest)<day))return null;
  const earlier=before.filter(r=>romeDayOf(r.completed_at)===day).length;
  return earlier===0?GAME_XP:earlier<=2?8:0;
}
const xpLine=xp=>xp>0?`<p class="us-gv5-livello"><span aria-hidden="true">${icon('heart-straight-fill')}</span><span>+${xp} per il vostro livello</span></p>`:'';
// The reveal right after the last answer comes before the hub lists the round:
// when load() brings it, the line joins in place (no second staging of the answers).
function paintRoundXp(){
  const root=panel()?.querySelector?.('[data-gv5-reveal]');
  if(!root||root.querySelector('.us-gv5-livello'))return;
  const line=xpLine(roundXp(current));
  if(line)root.querySelector('.us-gv2-actions')?.insertAdjacentHTML?.('beforebegin',line);
}
function renderCompactReveal({first=false,swipe=false}={}){
  const groups={same:[],different:[],open:[]};
  const ordered=[];
  for(const [i,item] of current.items.entries()){const kind=revealKind(item);groups[kind].push({item,number:i+1});ordered.push({item,number:i+1,kind});}
  const reading=readingLine(current.items);
  const row=swipe?revealSwipeItem:revealCompactItem;
  const xp=roundXp(current);
  const root=showPanel(`<article class="us-gv2-reveal us-gv5-reveal${swipe?' is-swipe':''}${first?' is-first-reveal':''}" data-gv5-reveal>
    ${swipe?'':`<div class="us-gv5-reveal-duo">${duo(44,groups.same.length*2>=Math.max(1,groups.same.length+groups.different.length)?'cuore':undefined)}</div>`}
    <div class="us-gv5-reveal-groups">
      ${swipe?'':'<p class="us-gv5-reveal-label">Cosa avevate risposto</p>'}
      <ol class="us-gv5-reveal-list">${ordered.map(({item,number,kind})=>row(item,number,kind)).join('')}</ol>
    </div>
    ${reading?`<p class="us-gv5-reading">${esc(reading)}</p>`:''}
    ${revealMove(groups)}
    ${xpLine(xp)}
    <div class="us-gv2-actions is-single"><button type="button" class="primary" data-gv2-action="back">Torna a Gioca</button></div>
  </article>`,{kicker:'LE VOSTRE SCELTE',title:revealHead(groups),label:familyName(current.game_family),tone:swipe?'ambra':'menta'});
  // The mockup's reveal: each answer rises in turn (first reveal only).
  if(first&&root)Array.from(root.querySelectorAll?.('.us-gv5-reveal-item')||[]).forEach((el,j)=>{
    if(canAnimate(el))el.animate([{opacity:0,transform:`translateY(${swipe?12:16}px)`},{opacity:1,transform:'none'}],swipe?{duration:360,delay:j*60,easing:EASE.out,fill:'backwards'}:{duration:420,delay:120+j*90,easing:EASE.out,fill:'backwards'});
  });
}
function renderSwipeReveal({first=false}={}){return renderCompactReveal({first,swipe:true});}
function renderReveal({first=false}={}){return current?.game_family==='swipe'?renderSwipeReveal({first}):renderCompactReveal({first});}

const WEEKLY_MORPH_MS = 480;
const WEEKLY_FAMILIES = Object.freeze(['scopritevi']);

// ---------------------------------------------------------------- weekly form

function renderWeeklyForm(error = '') {
  const w = home?.weekly;
  view = 'weekly';
  const root = showPanel(`<article class="us-gv2-weekly-form">
    <p class="us-gv2-lead">${esc(knownPartner() || 'La tua persona')} la troverà in Gioca: risponderete tutti e due.</p>
    <form id="usGv2WeeklyForm" novalidate>
      <label class="us-gv2-sr" for="usGv2WeeklyText">La domanda</label>
      <textarea id="usGv2WeeklyText" name="question_text" maxlength="300" rows="3" required placeholder="Che cosa vuoi chiedere?"></textarea>
      <fieldset class="us-gv2-segment"><legend>Come si risponde?</legend>
        <label><input type="radio" name="answer_kind" value="open" checked><span>Risposta libera</span></label>
        <label><input type="radio" name="answer_kind" value="choice"><span>Scelta</span></label>
      </fieldset>
      <div id="usGv2WeeklyOptions" class="us-gv2-options" hidden>
        ${[0, 1, 2, 3].map((i) => `<label class="us-gv2-sr" for="usGv2Option${i}">Scelta ${i + 1}</label><input id="usGv2Option${i}" name="option_${i}" maxlength="120" placeholder="Scelta ${i + 1}${i > 1 ? ' · facoltativa' : ''}">`).join('')}
      </div>
      <p id="usGv2Error" class="us-gv2-error" role="alert" ${error ? '' : 'hidden'}>${esc(error)}</p>
      <button type="submit" class="primary us-gv2-submit">Salva la domanda</button>
    </form>
  </article>`, { kicker: 'LA VOSTRA DOMANDA', title: 'Crea la domanda', label: 'Crea la domanda' });
  if (!root || !w) return;
  const form = root.querySelector('#usGv2WeeklyForm');
  form.addEventListener('input', () => { weeklyRequestId = null; });
  form.addEventListener('change', (event) => {
    if (event.target.name !== 'answer_kind') return;
    root.querySelector('#usGv2WeeklyOptions').hidden = event.target.value !== 'choice';
  });
}

// M12A — server-confirmed only: the button turns into the saved check, then
// the hub shows the locked card. Without the shared motion system (or under
// reduced motion) the change is immediate.
async function morphWeeklySaved(button) {
  if (window.UsUiFoundation?.isReducedMotion?.() !== false) return;
  button.classList.add('is-saved');
  button.innerHTML = `${icon('check')}<span>Domanda salvata</span>`;
  await new Promise((resolve) => setTimeout(resolve, WEEKLY_MORPH_MS));
}

async function submitWeekly(form) {
  const sameIdentity=gameIdentityGuard();
  if (busy) return;
  const data = new FormData(form);
  const text = String(data.get('question_text') || '').trim();
  const kind = data.get('answer_kind') === 'choice' ? 'choice' : 'open';
  const raw = [0, 1, 2, 3].map((i) => String(data.get(`option_${i}`) || '').trim());
  const options = kind === 'choice' ? raw.filter(Boolean) : [];
  // 1.0 — no technical "Nei giochi" choice: the question goes where it always
  // went by default (Scopritevi, and so Per voi), and the partner finds it playing.
  const families = WEEKLY_FAMILIES.slice();
  const problem = !text || text.length > 300 ? 'Scrivi una domanda di massimo 300 caratteri.'
    : kind === 'choice' && (!raw[0] || !raw[1] || new Set(options).size !== options.length) ? 'Scrivi almeno due opzioni diverse.' : '';
  if (problem) return showError(problem);
  busy = true;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    weeklyRequestId ||= uuid();
    const { data: state, error } = await sb.rpc('create_weekly_question', { request_id: weeklyRequestId, question_text: text, answer_kind: kind, options, families });
    if(!sameIdentity())return false;
    if (error) throw error;
    weeklyRequestId = null;
    if (home) home.weekly = state;
    if (!state?.replayed) window.sendWebPushEvent?.('game_weekly', state?.question_id || null).catch?.(() => {});
    toast('Domanda salvata ♡');
    window.UsFeedback?.success?.();
    await morphWeeklySaved(button);
    if(!sameIdentity())return false;
    weeklyJustCreated = 'pending';
    showHub();
  } catch (error) {
    console.warn('[US Gioca] weekly', error);
    const msg = error?.message || '';
    showError(/not your turn/.test(msg) ? 'Questa settimana non tocca a te.' : /already created/.test(msg) ? 'La domanda di questa settimana c’è già.' : 'Non riesco a salvare la domanda. Riprova.');
  } finally { busy = false; button.disabled = false; }
}

// ---------------------------------------------------------------- wiring

async function refresh() {
  const sameIdentity=gameIdentityGuard();
  if (view === 'hub') return load();
  if ((view === 'waiting' || view === 'play') && current?.id) {
    const { data, error } = await sb.rpc('get_game_session', { target_session_id: current.id });
    if(!sameIdentity())return false;
    if (!error && data && (data.reveal_ready !== current.reveal_ready || data.partner_complete !== current.partner_complete)) {
      if (view === 'waiting' || data.reveal_ready) await present(data);
      else current = { ...current, partner_complete: data.partner_complete };
    }
  }
  return load();
}

// Ti penso from a result: the same signal as the top control (app.js).
async function sendThink(button) {
  if (button.disabled || typeof window.sendThinkSignal !== 'function') return;
  button.disabled = true;
  let sent = false;
  try { sent = Boolean(await window.sendThinkSignal()); } catch (error) { console.warn('[US Gioca] think', error); }
  if (!button.isConnected) return;
  if (!sent) { button.disabled = false; return; }
  button.dataset.gv2Sent = 'true';
  const text = button.querySelector('span:last-child');
  if (text) text.textContent = 'Inviato';
}

function onClick(event) {
  // A tap on the scrim closes the round, as the mockup's sheet.
  if (event.target?.hasAttribute?.('data-gv2-scrim')) { showHub(); return; }
  const button = event.target.closest('button');
  if (!button) return;
  // La giostra: a finger on a side card brings it to the middle; only the
  // middle one plays. Enter, Space or a screen reader (a click without a
  // pointer, detail 0) play the card they name, wherever it is.
  if (button.dataset.gv2Slide && button.dataset.gv2Active === 'false' && event.detail !== 0) { centerSlide(button); return; }
  const action = button.dataset.gv2Action;
  if (action === 'per-voi') openPerVoi(button);
  else if (action === 'plus-join') (window.UsPlus?.openSheet ? window.UsPlus.openSheet('vetrina') : joinPlusWaitlist(button));
  else if (action === 'swipe') chooseSwipe(button);
  else if (button.dataset.gv2SwipeChoice != null) commitSwipeChoice(Number(button.dataset.gv2SwipeChoice), 'tap');
  else if (action === 'weekly-create') renderWeeklyForm();
  else if (action === 'leave-something') window.UsLeftForYou?.openComposer?.();
  else if (action === 'think') sendThink(button);
  else if (action === 'back') showHub();
  else if (action === 'prev') { if (typeof clearTimeout === 'function') clearTimeout(autoNext); const item = current.items[index]; drafts.set(item.id, readInput(item)); index = Math.max(0, index - 1); renderPlay({ dir: -1 }); }
  else if (action === 'refresh') {
    // The mockup's button says it is working while the round is read again.
    const text = button.querySelector?.('span:last-child');
    const before = text?.textContent;
    button.disabled = true;
    if (text) text.textContent = 'Aggiorno…';
    Promise.resolve(refresh()).catch(() => {}).finally(() => { if (button.isConnected) { button.disabled = false; if (text) text.textContent = before; } });
  }
  else if (action === 'retry') load();
  else if (action === 'plus-soon') (window.UsPlus?.openSheet ? window.UsPlus.openSheet('gioca') : window.UsPlusSoon?.open?.({ from: 'gioca' }));
  else if (button.dataset.gv2Family) chooseMode(button.dataset.gv2Family, button);
  else if (button.dataset.gv2Session) openSession(button.dataset.gv2Session);
}

function onSubmit(event) {
  if (event.target.id === 'usGv2AnswerForm') { event.preventDefault(); submitAnswer(); }
  else if (event.target.id === 'usGv2WeeklyForm') { event.preventDefault(); submitWeekly(event.target); }
}

function boot() {
  const hub = byId('quizHub');
  const root = panel();
  if (!hub || !root) return;
  if (!hub.dataset.gv2Bound) {
    hub.dataset.gv2Bound = '1';
    hub.addEventListener('click', onClick);
    // Scroll does not bubble: the track's scroll is caught on the way down.
    hub.addEventListener('scroll', onGiostraScroll, { capture: true, passive: true });
    // A card reached with the keyboard comes to the middle, so Enter plays it.
    hub.addEventListener('focusin', (event) => {
      const card = event.target?.closest?.('[data-gv2-slide]');
      if (card && card.dataset.gv2Active === 'false' && card.matches?.(':focus-visible')) centerSlide(card);
    });
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    // A choice enables "Avanti", as in the mockup.
    root.addEventListener('pointerdown', () => { pointerAt = Date.now(); }, { capture: true, passive: true });
    root.addEventListener('change', (event) => {
      if (event.target?.name !== 'gv2choice') return;
      const submit = root.querySelector('#usGv2AnswerForm button[type="submit"]');
      if (submit && !busy) submit.disabled = false;
      window.UsFeedback?.selection?.();
      // Quiz vivi: tapped, the card goes on by itself; the keyboard's arrows only choose.
      event.target.closest?.('.us-gv2-choice')?.classList?.add('is-picked');
      hopMe();
      const tapped = Date.now() - pointerAt < 900;
      if (tapped && view === 'play' && current && current.game_family !== 'swipe' && index < current.items.length - 1) {
        clearTimeout(autoNext);
        autoNext = setTimeout(() => { if (view === 'play' && !busy) submitAnswer(); }, 340);
      }
    });
  }
  if (window.usProfile) load(); else setTimeout(boot, 250);
}

window.USGameV2 = {
  load, refresh, showHub, openPerVoi, startRound, startSwipe, openSession, chooseMode, chooseSwipe, paintIfStale,
  isOpen: () => view !== 'hub',
  close: showHub,
};
window.addEventListener('us-identity-change', (event) => {
  if (!event.detail?.identityKey) {
    identityEpoch++;loadSeq++;current=null;home=null;drafts.clear();view='hub';
    revealedRounds.clear();intesaData=null;insiemeKey='';intesaOff=false;
    plusPreview.data=null;plusPreview.at=0;
    if (typeof clearTimeout === 'function') clearTimeout(meseEv.timer);
    meseEv.shown=false;meseEv.checked=false;meseEv.timer=0;meseEv.tries=0;
    perVoiPartnerQuestion.clear();
    startRequestIds.clear();weeklyRequestId=null;
    clearPanel();
    byId('quizHub')?.classList.remove('hidden');
  }
  // Off Gioca a new couple waits for the page (app.js paints it as Gioca opens); a
  // signed-out one is emptied at once.
  if(view==='hub'){
    if(!event.detail?.identityKey||byId('quiz')?.classList.contains('active'))renderHub();
    else hubStale=true;
  }
  else if(view==='waiting')renderWaiting();
  else if(view==='reveal')renderReveal();
  else if(view==='play'){
    const item=current?.items?.[index];
    if(item)drafts.set(item.id,readInput(item));
    renderPlay();
  }
  else if(view==='weekly'){
    const label=panel()?.querySelector('.us-gv2-lead');
    if(label)label.textContent=`${knownPartner() || 'La tua persona'} la troverà in Gioca: risponderete tutti e due.`;
  }
});
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
// On Gioca, app.js refreshes the visible page itself on return; elsewhere the
// Gioca badge can wait until the page on screen has refreshed.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !window.usProfile || byId('quiz')?.classList.contains('active')) return;
  // Back after a few seconds away (index.html, UsForeground): the badge is still right.
  if (window.UsForeground?.shortAway?.()) return;
  (window.usAfterForeground || ((task) => task()))(() => refresh(), 1400);
});
// Giro 02/12: every 45 s only with Gioca on screen; elsewhere the badge waits
// up to 4 minutes (about 15 calls an hour instead of 80 per open phone).
let lastPoll = Date.now();
setInterval(() => {
  if (document.hidden || !window.usProfile) return;
  const onGioca = byId('quiz')?.classList.contains('active');
  if (!onGioca && Date.now() - lastPoll < 240000) return;
  lastPoll = Date.now();
  refresh();
}, 45000);
})();
