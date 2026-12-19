// I vostri preferiti (founder, 07/12/2026, tavola approvata «preferiti
// approvati»). In Ricordi the Bacheca kept by US becomes «Preferiti»: the
// couple chooses them, US no longer pins anything by itself
// (20261207120000_ricordi_preferiti.sql). The same rows as the board
// (get_bacheca_v1), so nothing is lost: what hung stays a favourite, the
// post-its become the line under the photo.
// * The view: «I vostri preferiti», «7 su 12 · scelti da voi due» (with US
//   Plus «7 · scelti da voi due»), polaroids two by two with a full heart,
//   under each one its line and «agosto · scelto da Beatrice»; the last tile
//   «Scegli dai ricordi» goes back to the Raccolta. «Condividi» draws «I nostri
//   preferiti»: the newest six photos, US and the year, never places or names.
// * The heart (bacheca_preferito_v1): «Preferito» in the open memory
//   (favButton), a long press on a memory of the Raccolta, a search result
//   (memoryRow). Either partner puts and takes away. 12 for free: at the
//   thirteenth «Ne avete già 12: togline uno o passa a Plus».
// * Tapping a favourite opens its sheet: open the memory, take it away, and
//   the lines of the two of you (bacheca_postit_v1, 80 characters each).
// * The lens of Ricordi (ricordi-cerca.js) is still loaded from here.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) { root.UsBacheca = api; api.install(); }
})(typeof window !== 'undefined' ? window : null, function (w) {
  'use strict';

  const NOTE_MAX = 80;
  const SHARE_MAX = 6;
  const HOLD_MS = 550;
  const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function whenLabel(iso) {
    const m = /^(\d{4})-(\d{2})/.exec(String(iso || ''));
    return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
  }
  // «oggi», «ieri», or the day and the month: when a line was written.
  function whenShort(iso, now = Date.now()) {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const day = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' });
    if (day(t) === day(now)) return 'oggi';
    if (day(t) === day(now - 86400000)) return 'ieri';
    const d = new Date(t);
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }
  // The month of a favourite under its photo: «agosto», «agosto 2025» when it
  // is not this year (in the app's language).
  function monthLabel(iso, now = new Date(), tag = 'it-IT') {
    const m = /^(\d{4})-(\d{2})/.exec(String(iso || ''));
    if (!m) return '';
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 15));
    const same = Number(m[1]) === now.getFullYear();
    try { return d.toLocaleDateString(tag, same ? { month: 'long', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (_) { return same ? MONTHS[d.getUTCMonth()] : whenLabel(iso); }
  }

  // US's «why» of the things it pinned before the favourites (kept, never new).
  function postit(pin) {
    if (!pin.by_us) return '';
    const v = pin.vars || {};
    switch (pin.reason) {
      case 'primo': return 'Il vostro primo ricordo';
      case 'prima_volta': return v.place ? `La prima volta a ${v.place}` : 'Una prima volta';
      case 'storia': return 'Un pezzo della vostra storia';
      case 'un_anno_fa': return v.place ? `Un anno fa, a ${v.place}` : 'Un anno fa, oggi';
      case 'traguardo': return v.what === 'anni' ? (Number(v.count) === 1 ? `${v.count} anno insieme` : `${v.count} anni insieme`) : `${v.count} ricordi insieme`;
      case 'tenuta': return 'Tenuta da voi';
      case 'settimana': return 'Il ricordo della settimana';
      default: return '';
    }
  }
  function whyOf(pin) {
    const why = pin?.why;
    if (why && typeof why === 'object') return postit({ by_us: true, reason: why.reason, vars: why.vars });
    return pin?.why === undefined ? postit(pin || {}) : '';
  }
  // A line: 80 characters at most, spaces folded as the server folds them.
  function cleanNote(text) { return String(text ?? '').replace(/\s+/g, ' ').trim(); }
  function noteCount(text) { return `${Math.min(NOTE_MAX, String(text ?? '').length)}/${NOTE_MAX}`; }
  // The newest line of the other person, for a push without its id.
  function newestPartnerNote(pins) {
    let best = null;
    for (const p of pins || []) for (const n of p.notes || []) {
      if (n.mine) continue;
      if (!best || Date.parse(n.at) > Date.parse(best.note.at)) best = { pin: p, note: n };
    }
    return best;
  }
  // A short title for a thing (sheet, toasts).
  function titleOf(pin) {
    const c = pin?.content || {};
    if (pin?.source === 'moment') return String(c.caption || c.place || 'Un ricordo').slice(0, 60);
    if (pin?.source === 'traguardo') return whyOf(pin) || 'Un traguardo';
    if (pin?.source === 'keepsake') return String(c.question || 'Una risposta tenuta').slice(0, 60);
    return c.kind === 'photo' ? 'Una foto tenuta' : 'Una lettera tenuta';
  }
  // «Vi ho appeso…»: the newest thing US pinned that this person has not seen
  // yet. US pins nothing any more (07/12/2026): it stays for what was there.
  function newsOf(pins, seenAt) {
    const fresh = (pins || []).filter((p) => p.by_us && p.reason !== 'storia' && p.reason !== 'primo' && p.reason !== 'prima_volta' && Date.parse(p.created_at) > (seenAt || 0));
    fresh.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    const p = fresh[0];
    return p ? { kind: 'bacheca', ref_key: `bacheca:${p.id}`, speaker: 'me', slot: p.reason === 'un_anno_fa' ? 'sera' : 'mattina', vars: { reason: p.reason, ...(p.vars || {}) }, at: Date.parse(p.created_at) } : null;
  }
  // A kept answer of the day: the question and both answers, only the ones written.
  function noteAnswers(c, role) {
    const mine = role === 'francesco' || role === 'beatrice' ? role : '';
    return ['francesco', 'beatrice'].map((r) => ({ who: mine ? (r === mine ? 'me' : 'you') : '', text: String(c?.[r] || '').trim() })).filter((a) => a.text);
  }

  // ---- I vostri preferiti: pure helpers ---------------------------------
  // The newest chosen first.
  function order(pins) {
    return [...(pins || [])].sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0) || String(a.id).localeCompare(String(b.id)));
  }
  // «scelto da te», «scelto da Beatrice»; nothing for what US pinned before.
  function chosenBy(pin, partner) {
    if (!pin || pin.by_us) return '';
    return pin.mine ? 'scelto da te' : `scelto da ${partner || 'la tua persona'}`;
  }
  // The line under the photo: the newest of your lines (the old post-its),
  // else the memory's own words, else US's why.
  function captionOf(pin) {
    const notes = [...(pin?.notes || [])].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
    if (notes[0]?.body) return String(notes[0].body);
    const c = pin?.content || {};
    if (pin?.source === 'moment') return String(c.caption || c.place || whyOf(pin) || '');
    if (pin?.source === 'keepsake') return String(c.question || '');
    if (pin?.source === 'conserva') return String(c.body || whyOf(pin) || '');
    return whyOf(pin);
  }
  function countLine(n, limit, plus) {
    return plus ? `${n} · scelti da voi due` : `${n} su ${limit} · scelti da voi due`;
  }
  function addedToast(res) {
    return res?.plus ? 'Tra i vostri preferiti ♡' : `Tra i vostri preferiti · ${Number(res?.count) || 0} su ${Number(res?.limit) || 12}`;
  }
  function fullToast(limit) { return `Ne avete già ${Number(limit) || 12}: togline uno o passa a Plus`; }
  // A photo for the shared image: memories and kept photos with a picture.
  function photoPath(pin) {
    const c = pin?.content || {};
    if (pin?.source === 'moment') return c.path || '';
    if (pin?.source === 'conserva' && c.kind === 'photo') return c.path || '';
    return '';
  }
  // «I nostri preferiti»: the newest six with a photo; never a place or a name.
  function shareSet(pins) { return order(pins).filter((p) => photoPath(p)).slice(0, SHARE_MAX).map((p) => ({ id: p.id, path: photoPath(p) })); }

  function install() {
    const d = w.document, $ = (id) => d.getElementById(id);
    const db = () => (typeof sb !== 'undefined' ? sb : null); // eslint-disable-line no-undef
    const me = () => w.usProfile?.id || '';
    const SEEN = () => `us:bacheca:seen:v1:${me()}`;
    const myName = () => String(w.usProfile?.display_name || '').trim() || 'Tu';
    const partnerName = () => { try { const n = w.usIdentity?.()?.partnerName; return n && n !== 'La tua persona' ? n : 'La tua persona'; } catch (_) { return 'La tua persona'; } };
    const T = (text, vars) => (typeof w.usT === 'function' ? w.usT(text, vars) : String(text).replace(/\{(\w+)\}/g, (all, k) => (vars && k in vars ? vars[k] : all)));
    let data = null, loading = null, failed = false, loads = 0;
    // 1.7.2 (B6): a read that comes back after a change of account is dropped.
    let epoch = 0;
    let sel = null;
    // openOn(): the favourite to show at the next drawing.
    let focus = null;
    // The line editor: { ref, title, notes, why, pinned, onDone }.
    let noteCtx = null;
    const rows = new Map();

    async function load() {
      if (!me() || !db()) return null;
      if (loading) return loading;
      const mine = epoch;
      loading = (async () => {
        try {
          const { data: res, error } = await db().rpc('get_bacheca_v1');
          if (mine !== epoch) return null;
          if (error) throw error;
          data = res && typeof res === 'object' ? res : { pins: [], limit: 12, plus: false };
          failed = false; loads += 1;
          return data;
        } catch (error) { if (mine !== epoch) return null; console.warn('[US Preferiti]', error); failed = true; return null; } finally { if (mine === epoch) loading = null; }
      })();
      return loading;
    }
    function seenAt() { try { return Number(w.localStorage?.getItem(SEEN())) || 0; } catch (_) { return 0; } }
    function markSeen() { try { const t = Math.max(Date.now(), ...((data?.pins || []).map((p) => Date.parse(p.created_at) || 0))); w.localStorage?.setItem(SEEN(), String(t)); } catch (_) {} }
    function news() { return data ? newsOf(data.pins, seenAt()) : null; }
    const isFav = (ref) => Boolean((data?.pins || []).some((p) => p.ref_key === ref));

    const box = () => $('ricordiBacheca');
    const boardOpen = () => Boolean(box() && !box().hidden);
    function thumbFor(pin) {
      const c = pin.content || {};
      if (pin.source === 'moment') {
        const card = d.querySelector(`#momentsGrid .moment-card[data-moment-id="${String(pin.source_id).replace(/"/g, '')}"]`);
        const img = card?.querySelector?.('.ricordi-inline-current') || card?.querySelector?.('img[src]:not(.ricordi-inline-peek)');
        const src = img?.currentSrc || img?.getAttribute?.('src') || '';
        if (src) return { src };
      }
      return { path: photoPath(pin) || c.path || '' };
    }
    function faceMarkup(p) {
      const c = p.content || {};
      if (photoPath(p)) {
        const t = thumbFor(p);
        return `<span class="up-photo"${t.path ? ` data-ub-path="${esc(t.path)}"` : ''}>${t.src ? `<img src="${esc(t.src)}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}</span>`;
      }
      if (p.source === 'keepsake') {
        return `<span class="up-photo up-paper is-note" translate="no"><b>${esc(String(c.question || '').slice(0, 70))}</b>${noteAnswers(c, w.usProfile?.role).map((a) => `<span class="up-ans"${a.who ? ` data-who="${a.who}"` : ''}>${esc(a.text.slice(0, 50))}</span>`).join('')}</span>`;
      }
      if (p.source === 'conserva') return `<span class="up-photo up-paper is-letter" translate="no">«${esc(String(c.body || '').slice(0, 90))}»</span>`;
      return `<span class="up-photo up-paper is-stamp">${esc(whyOf(p) || titleOf(p))}</span>`;
    }
    function itemMarkup(p) {
      const caption = captionOf(p);
      const month = monthLabel(p.item_date, new Date(), w.UsI18n?.tag || 'it-IT');
      const by = chosenBy(p, partnerName());
      const label = [titleOf(p), month, by].filter(Boolean).join(', ');
      return `<li class="up-item" data-up-pin="${esc(p.id)}"><button type="button" class="up-card" data-up-open="${esc(p.id)}" aria-label="${esc(label)}">`
        + `<span class="up-pol">${faceMarkup(p)}<i class="up-heart" aria-hidden="true"><span class="us-icon" data-us-icon="heart-fill"></span></i>`
        + (caption ? `<span class="up-cap" translate="no">${esc(caption.slice(0, 80))}</span>` : '')
        + `<span class="up-meta" aria-hidden="true">${month ? `<span class="up-month">${esc(month)}</span>` : ''}${month && by ? '<span class="up-dot"> · </span>' : ''}${by ? `<span class="up-by">${esc(by)}</span>` : ''}</span>`
        + '</span></button></li>';
    }
    // US Plus (02/12/2026): the row where the free favourites end opens the sheet.
    const plusRow = () => w.UsPlus?.row?.('Con US Plus i preferiti non finiscono', 'bacheca') || '';
    function draw() {
      const el = box();
      if (!el) return;
      // Not read (no network, the server did not answer): say so, never an empty view.
      if (!data && failed) {
        el.innerHTML = '<div class="up-empty" role="alert"><p>I preferiti non rispondono.</p><button type="button" class="primary up-retry" data-ub-retry>Riprova</button></div>';
        return;
      }
      if (!data) { el.innerHTML = '<div class="up-empty" aria-busy="true"><p>Carico i vostri preferiti…</p></div>'; return; }
      const pins = order(data.pins);
      const limit = Number(data.limit) || 12;
      const plus = Boolean(data.plus);
      const full = !plus && pins.length >= limit;
      const canShare = shareSet(pins).length > 0;
      el.innerHTML = `<div class="up-head"><div class="up-titles"><h3 class="up-title">I vostri preferiti</h3><p class="up-sub">${esc(countLine(pins.length, limit, plus))}</p></div>`
        + `<button type="button" class="up-share" data-up-share${canShare ? '' : ' disabled'}>Condividi</button></div>`
        + (full ? `<div class="up-full" role="status"><p>${esc(fullToast(limit))}</p>${plusRow()}</div>` : '')
        + (pins.length ? '' : '<p class="up-hint">Tenete premuto un ricordo, o apritelo e toccate il cuore.</p>')
        + `<ul class="up-grid" role="list">${pins.map(itemMarkup).join('')}`
        + '<li class="up-item is-add"><button type="button" class="up-add" data-up-choose><span class="us-icon" data-us-icon="plus" aria-hidden="true"></span><span>Scegli dai ricordi</span></button></li></ul>';
      paintThumbs();
      if (focus) {
        // The drawing before a fresh read and the one after it both show it.
        const f = focus;
        if (loads > f.loads) focus = null;
        const pin = f.ref ? pins.find((p) => p.ref_key === f.ref)
          : f.noteId ? pins.find((p) => (p.notes || []).some((x) => x.id === f.noteId)) || newestPartnerNote(pins)?.pin
            : f.newest ? newestPartnerNote(pins)?.pin : null;
        const item = pin ? el.querySelector(`[data-up-pin="${String(pin.id).replace(/"/g, '')}"]`) : null;
        if (item) {
          item.classList.add('is-focus');
          item.scrollIntoView?.({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
          setTimeout(() => item.classList.remove('is-focus'), 2600);
        }
      }
      markSeen();
    }
    const reduced = () => { try { return Boolean(w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch (_) { return false; } };
    async function paintThumbs() {
      for (const ph of box()?.querySelectorAll?.('[data-ub-path]') || []) {
        const path = ph.dataset.ubPath;
        if (!path || typeof w.usGetSignedUrl !== 'function') continue;
        try {
          const url = await w.usGetSignedUrl(path);
          if (url && ph.isConnected && !ph.querySelector('img')) ph.innerHTML = `<img src="${esc(url)}" alt="" loading="lazy" decoding="async" draggable="false">`;
        } catch (_) {}
      }
    }

    // ---- The heart ----------------------------------------------------------
    // on: true puts it among the favourites, false takes it away. Returns the
    // server's status ('added', 'already', 'full', 'removed', 'none', 'no').
    async function toggleFav(ref, on) {
      ref = String(ref || '').toLowerCase();
      if (!db() || !ref) return 'no';
      let res = null;
      try {
        const { data: out, error } = await db().rpc('bacheca_preferito_v1', { p_ref: ref, p_on: Boolean(on) });
        if (error) throw error;
        res = out || null;
      } catch (error) { console.warn('[US Preferiti] cuore', error); }
      const status = res?.status || 'no';
      if (status === 'added') w.toast?.(addedToast(res));
      else if (status === 'already') w.toast?.('È già tra i vostri preferiti');
      else if (status === 'removed' || status === 'none') w.toast?.('Tolto dai preferiti');
      else if (status === 'full') {
        const offer = w.UsPlus && !w.UsPlus.active?.() ? { action: { label: 'US Plus', onClick: () => w.UsPlus?.openSheet?.('bacheca') } } : undefined;
        w.toast?.(fullToast(res?.limit), offer);
      } else w.toast?.('Non riesco a cambiare i preferiti. Riprova.');
      if (['added', 'removed', 'already', 'none'].includes(status)) {
        await load();
        if (boardOpen()) draw();
        paintFavButtons();
        try { w.dispatchEvent?.(new w.CustomEvent('us:preferiti-changed')); } catch (_) {}
      }
      return status;
    }
    // «Preferito» in the open memory: aria-pressed and a full heart when it is one.
    function paintFav(btn) {
      if (!btn?.dataset?.upFav) return;
      const on = isFav(btn.dataset.upFav);
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('is-on', on);
      const icon = btn.querySelector('.us-icon');
      if (icon) icon.dataset.usIcon = on ? 'heart-fill' : 'heart';
    }
    function paintFavButtons() { for (const b of d.querySelectorAll('[data-up-fav]')) paintFav(b); }
    async function favButton(btn, opts = {}) {
      if (!btn || !opts.ref) return;
      btn.dataset.upFav = String(opts.ref).toLowerCase();
      btn.hidden = false;
      paintFav(btn);
      if (!data) { await load(); paintFav(btn); }
    }

    // ---- The sheet of a favourite: open it, take it away, your lines ------
    const sheet = () => $('usBachecaSheet');
    function openSheet(pin) {
      const s = sheet(); if (!s || !pin) return;
      sel = pin;
      const title = titleOf(pin);
      $('usBachecaSheetTitle').textContent = String(title).slice(0, 80);
      const month = monthLabel(pin.item_date, new Date(), w.UsI18n?.tag || 'it-IT');
      // Each part its own text, so each one is translated on its own.
      $('usBachecaSheetWhy').innerHTML = [month, chosenBy(pin, partnerName())].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('<span aria-hidden="true"> · </span>');
      const open = s.querySelector('[data-ub-act="open"]');
      if (open) open.hidden = pin.source !== 'moment';
      const acts = s.querySelector('.ub-sheet-actions');
      if (acts) acts.hidden = false;
      noteCtx = { ref: pin.ref_key || `${pin.source}:${pin.source_id}`, title, notes: pin.notes || [], why: pin.why, pinned: true, onDone: null };
      renderNotes();
      showSheet(s);
    }
    function openNoteSheet(ctx) {
      const s = sheet(); if (!s || !ctx?.ref) return;
      sel = null;
      $('usBachecaSheetTitle').textContent = String(ctx.title || 'Un ricordo').slice(0, 80);
      $('usBachecaSheetWhy').textContent = ctx.pinned ? 'È tra i vostri preferiti.' : 'Non è tra i preferiti: la vostra riga resta col ricordo.';
      const acts = s.querySelector('.ub-sheet-actions');
      if (acts) acts.hidden = true;
      noteCtx = { ...ctx, notes: ctx.notes || [] };
      renderNotes();
      showSheet(s);
      setTimeout(() => $('usBachecaNoteInput')?.focus?.({ preventScroll: true }), 60);
    }
    function showSheet(s) {
      w.UsUiFoundation?.cancelSurfaceExit?.(s);
      s.classList.add('open'); s.setAttribute('aria-hidden', 'false');
    }
    const nameOf = (note) => (note.mine ? myName() : partnerName());
    function renderNotes() {
      const host = $('usBachecaNotes');
      if (!host || !noteCtx) return;
      const why = noteCtx.why && typeof noteCtx.why === 'object' ? postit({ by_us: true, reason: noteCtx.why.reason, vars: noteCtx.why.vars }) : '';
      const mine = (noteCtx.notes || []).find((n) => n.mine);
      const others = (noteCtx.notes || []).filter((n) => !n.mine);
      const list = (why ? `<div class="ub-pn is-us"><p translate="no">${esc(why)}</p><b>US</b></div>` : '')
        + others.map((n) => `<div class="ub-pn" data-who="you"><p translate="no">${esc(n.body)}</p><b translate="no">${esc([partnerName(), whenShort(n.at)].filter(Boolean).join(' · '))}</b></div>`).join('');
      host.innerHTML = '<h3 class="ub-notes-kicker">La riga sotto la foto</h3>'
        + (list ? `<div class="ub-notes-list">${list}</div>` : '<p class="ub-notes-none">Ancora nessuna riga: la prima è tua.</p>')
        + '<label class="ub-note-label" for="usBachecaNoteInput">La tua riga</label>'
        + `<div class="ub-note-edit" data-who="me"><textarea id="usBachecaNoteInput" rows="2" maxlength="${NOTE_MAX}" placeholder="Due parole su questo ricordo" aria-describedby="usBachecaNoteCount usBachecaNoteHint"></textarea><span class="ub-note-count" id="usBachecaNoteCount">0/${NOTE_MAX}</span></div>`
        + `<p class="ub-note-hint" id="usBachecaNoteHint" translate="no">${esc(partnerName() === 'La tua persona' ? 'Arriva un avviso alla tua persona. La tua riga la cambi o la togli quando vuoi, la sua no.' : `Arriva un avviso a ${partnerName()}. La tua riga la cambi o la togli quando vuoi, la sua no.`)}</p>`
        + `<div class="ub-note-actions"><button type="button" class="ub-note-remove" data-ub-note="remove"${mine ? '' : ' hidden'}>Togli la mia</button><button type="button" class="primary ub-note-save" data-ub-note="save">Scrivi</button></div>`;
      const input = $('usBachecaNoteInput');
      if (input) { input.value = mine?.body || ''; $('usBachecaNoteCount').textContent = noteCount(input.value); }
    }
    function closeSheet() {
      const s = sheet(); if (!s?.classList.contains('open')) return;
      const done = () => { s.classList.remove('open'); s.setAttribute('aria-hidden', 'true'); };
      s.classList.remove('open');
      if (w.UsUiFoundation?.exitSurface) w.UsUiFoundation.exitSurface(s, done); else done();
    }
    async function saveNote(remove) {
      const ctx = noteCtx; if (!ctx || !db()) return;
      const body = remove ? '' : cleanNote($('usBachecaNoteInput')?.value);
      const had = (ctx.notes || []).some((n) => n.mine);
      if (!body && !had) { $('usBachecaNoteInput')?.focus?.(); return; }
      const buttons = sheet()?.querySelectorAll?.('[data-ub-note]') || [];
      for (const b of buttons) b.disabled = true;
      let res = null;
      try {
        const { data: out, error } = await db().rpc('bacheca_postit_v1', { p_ref: ctx.ref, p_body: body });
        if (error) throw error;
        res = out || {};
      } catch (error) { console.warn('[US Preferiti] riga', error); }
      for (const b of buttons) b.disabled = false;
      if (!res || !['saved', 'deleted', 'none'].includes(res.status)) {
        w.toast?.(res?.status === 'too_long' ? 'Al massimo 80 caratteri' : 'Non riesco a scriverla. Riprova.');
        return;
      }
      // The partner hears of it: send-web-push decides (the Lavagna switch, 2 hours).
      if (res.status === 'saved' && res.created && res.id) { try { w.sendWebPushEvent?.('bacheca_postit', res.id)?.catch?.(() => {}); } catch (_) {} }
      w.toast?.(res.status === 'saved' ? 'Scritta ♡' : 'Tolta');
      closeSheet();
      noteCtx = null;
      await load();
      if (boardOpen()) draw();
      ctx.onDone?.();
    }
    async function act(kind) {
      const pin = sel; if (!pin) return;
      closeSheet();
      if (kind === 'open') { d.querySelector(`#momentsGrid .moment-card[data-moment-id="${String(pin.source_id).replace(/"/g, '')}"]`)?.click?.(); return; }
      if (kind === 'unfav') await toggleFav(pin.ref_key || `${pin.source}:${pin.source_id}`, false);
    }

    // ---- The lens of Ricordi: its code and styles the first time it is ------
    // tapped, with the same version as this file (the search needs the
    // network anyway, so it stays out of the offline shell).
    const LENS = 'ricordi-cerca';
    let cerca = null;
    function loadCerca() {
      if (w.UsRicordiCerca) return Promise.resolve();
      if (cerca) return cerca;
      const own = d.querySelector('script[src*="/bacheca.js"]')?.getAttribute('src') || '';
      const version = own.includes('?') ? own.slice(own.indexOf('?')) : '';
      cerca = new Promise((resolve, reject) => {
        const link = d.createElement('link');
        link.rel = 'stylesheet'; link.href = `/${LENS}.css${version}`;
        d.head.appendChild(link);
        const script = d.createElement('script');
        script.src = `/${LENS}.js${version}`;
        script.onload = () => resolve();
        script.onerror = () => { cerca = null; script.remove(); reject(new Error('ricordi-cerca')); };
        d.head.appendChild(script);
      });
      return cerca;
    }

    // «Metti tra i preferiti» from elsewhere (Il vostro mese): the old answers
    // of bacheca_pin_v1, so the callers keep working.
    async function pinThing(opts = {}) {
      if (!opts.source || !opts.id) return 'no';
      const status = await toggleFav(`${opts.source}:${opts.id}`, true);
      if (status === 'added') { opts.onDone?.(); return 'pinned'; }
      if (status === 'already') { opts.onDone?.(); return 'already'; }
      return status === 'full' ? 'full' : 'no';
    }

    // ---- A search result: the heart, your lines, «Vedilo nei preferiti» -----
    async function thing(ref) {
      if (!db() || !ref) return null;
      try {
        const { data: res, error } = await db().rpc('get_bacheca_thing_v1', { p_ref: ref });
        if (error) throw error;
        return res && typeof res === 'object' ? res : null;
      } catch (error) { console.warn('[US Preferiti] cosa', error); return null; }
    }
    function rowMarkup(t) {
      const why = t.why && typeof t.why === 'object' ? postit({ by_us: true, reason: t.why.reason, vars: t.why.vars }) : '';
      const notes = t.notes || [];
      const on = Boolean(t.pin);
      const mine = notes.some((n) => n.mine);
      const list = (why ? `<div class="ub-pn is-us"><p translate="no">${esc(why)}</p><b>US</b></div>` : '')
        + notes.map((n) => `<div class="ub-pn" data-who="${n.mine ? 'me' : 'you'}"><p translate="no">${esc(n.body)}</p><b translate="no">${esc(nameOf(n))}</b></div>`).join('');
      return `<div class="ub-row-head"><h3 class="ub-row-kicker">Preferiti</h3><button type="button" class="ub-fav${on ? ' is-on' : ''}" data-ub-row="fav" aria-pressed="${on}"><span class="us-icon" data-us-icon="${on ? 'heart-fill' : 'heart'}" aria-hidden="true"></span><span>Preferito</span></button></div>`
        + (list ? `<div class="ub-row-notes">${list}</div>` : '')
        + `<button type="button" class="ub-row-write" data-ub-row="write">${mine ? 'Cambia la tua riga' : 'Scrivi la tua riga'}</button>`
        + (on ? '<button type="button" class="ub-row-pin" data-ub-row="see">Vedilo nei preferiti</button>' : '');
    }
    async function memoryRow(host, opts = {}) {
      if (!host || !opts.ref) return null;
      const ref = String(opts.ref).toLowerCase();
      host.dataset.ubRef = ref;
      const t = await thing(ref);
      if (host.dataset.ubRef !== ref) return null;
      if (!t) { host.hidden = true; host.innerHTML = ''; rows.delete(host); return null; }
      rows.set(host, { t, opts: { ...opts, ref } });
      host.classList.add('ub-row');
      host.setAttribute('aria-label', 'Preferiti');
      host.innerHTML = rowMarkup(t);
      host.hidden = false;
      return t;
    }
    async function rowAction(host, kind) {
      const row = rows.get(host); if (!row) return;
      const { t, opts } = row;
      const again = () => { memoryRow(host, opts); opts.onChange?.(); };
      if (kind === 'write') { openNoteSheet({ ref: t.ref_key, title: opts.title, notes: t.notes, why: t.why, pinned: Boolean(t.pin), onDone: again }); return; }
      if (kind === 'see') { openOn({ ref: t.ref_key }); return; }
      if (kind === 'fav') { const status = await toggleFav(t.ref_key, !t.pin); if (status !== 'no') again(); }
    }

    // The favourites with one of them shown: a push (the line's id, or the
    // newest of the other person's), «Vedilo nei preferiti».
    function openOn({ ref = '', noteId = '' } = {}) {
      w.UsRicordiCerca?.close?.();
      w.closeMomentAlbum?.();
      closeSheet();
      focus = { ref: String(ref || '').toLowerCase(), noteId: String(noteId || '').toLowerCase(), newest: !ref && !noteId, loads };
      if (d.querySelector('.page.active')?.id !== 'moments') w.go?.('moments', { nav: true });
      w.UsRicordiPlace?.setView?.('board');
    }

    // ---- «Condividi»: «I nostri preferiti», 3 x 2, US and the year ----------
    async function photoImg(path) {
      try {
        const url = typeof w.usGetSignedUrl === 'function' ? await w.usGetSignedUrl(path) : null;
        if (!url) return null;
        const res = await fetch(url, { credentials: 'omit', mode: 'cors' });
        if (!res.ok) return null;
        const blob = await res.blob();
        if (typeof createImageBitmap === 'function') return await createImageBitmap(blob);
        return await new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = URL.createObjectURL(blob); });
      } catch (_) { return null; }
    }
    async function renderShare(list) {
      try { await Promise.all(['italic 400 96px Fraunces', '800 40px Figtree'].map((f) => d.fonts?.load?.(f))); } catch (_) {}
      const W = 1080, H = 1350;
      const canvas = d.createElement('canvas'); canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#3a1d40'); bg.addColorStop(1, '#1d1020');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#f6eee6'; ctx.font = 'italic 400 96px Fraunces, Georgia, serif';
      ctx.fillText(T('I nostri preferiti'), W / 2, 190);
      const imgs = await Promise.all(list.map((p) => photoImg(p.path)));
      const cw = 300, pad = 18, ph = cw - pad * 2, chH = ph + pad + 56, gx = 36, top = 270;
      const left = (W - (cw * 3 + gx * 2)) / 2;
      const turns = [-3, 2, -1.5, 2.5, -2, 1.5];
      imgs.forEach((img, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        const x = left + col * (cw + gx), y = top + row * (chH + 48);
        ctx.save();
        ctx.translate(x + cw / 2, y + chH / 2); ctx.rotate((turns[i] * Math.PI) / 180); ctx.translate(-cw / 2, -chH / 2);
        ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 14;
        ctx.fillStyle = '#fffdf8'; ctx.fillRect(0, 0, cw, chH);
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#e8d9c8'; ctx.fillRect(pad, pad, ph, ph);
        if (img) {
          const iw = img.width || ph, ih = img.height || ph, k = Math.max(ph / iw, ph / ih);
          const sw = ph / k, sh = ph / k;
          ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, pad, pad, ph, ph);
        }
        ctx.fillStyle = '#ff7c96'; ctx.font = '700 34px Figtree, system-ui, sans-serif'; ctx.textAlign = 'right';
        ctx.fillText('♥', cw - pad, chH - 18);
        ctx.restore();
        img?.close?.();
      });
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(246,238,230,.85)'; ctx.font = '800 44px Figtree, system-ui, sans-serif';
      ctx.fillText(`US · ${new Date().getFullYear()}`, W / 2, H - 90);
      const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92));
      return blob ? new File([blob], 'us-preferiti.jpg', { type: 'image/jpeg' }) : null;
    }
    // The phone's share sheet (Share + Filesystem plugins), the browser's, or a download.
    async function shareFile(file, title) {
      const P = w.UsPlatform;
      if (P?.isNative && typeof P.shareNativeFiles === 'function') {
        const out = await P.shareNativeFiles([file], title);
        if (out) return out;
      }
      if (w.navigator?.canShare?.({ files: [file] })) {
        try { await w.navigator.share({ files: [file], title }); } catch (e) { if (e?.name !== 'AbortError') throw e; }
        return 'shared';
      }
      if (P?.isNative) return 'unsupported';
      const href = URL.createObjectURL(file);
      const a = d.createElement('a'); a.href = href; a.download = file.name; a.rel = 'noopener';
      d.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 60000);
      return 'downloaded';
    }
    let sharing = false;
    async function share() {
      if (sharing) return;
      const list = shareSet(data?.pins);
      if (!list.length) { w.toast?.('Scegliete prima qualche foto'); return; }
      sharing = true;
      const btn = box()?.querySelector?.('[data-up-share]');
      if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
      try {
        const file = await renderShare(list);
        if (!file) throw new Error('preferiti_canvas');
        const out = await shareFile(file, T('I nostri preferiti'));
        if (out === 'unsupported') w.toast?.('Questo telefono non condivide immagini');
      } catch (error) { console.warn('[US Preferiti] condividi', error); w.toast?.('Non riesco a preparare l’immagine. Riprova.'); }
      finally { sharing = false; if (btn?.isConnected) { btn.disabled = false; btn.removeAttribute('aria-busy'); } }
    }

    // ---- A long press on a memory of the Raccolta: the heart, without opening it.
    let hold = null, swallowUntil = 0;
    function cancelHold() { if (hold) { clearTimeout(hold.timer); hold = null; } }
    d.addEventListener('pointerdown', (e) => {
      const card = e.target?.closest?.('#momentsGrid .moment-card[data-moment-id]');
      if (!card || e.button > 0 || e.target.closest('button')) return;
      cancelHold();
      const id = card.dataset.momentId;
      hold = { x: e.clientX, y: e.clientY, id: e.pointerId, timer: setTimeout(async () => {
        hold = null;
        swallowUntil = Date.now() + 900;
        try { w.UsPlatform?.haptic?.('light', 12); } catch (_) {}
        if (!data) await load();
        const ref = `moment:${String(id).toLowerCase()}`;
        toggleFav(ref, !isFav(ref));
      }, HOLD_MS) };
    }, { passive: true });
    d.addEventListener('pointermove', (e) => { if (hold && hold.id === e.pointerId && Math.abs(e.clientX - hold.x) + Math.abs(e.clientY - hold.y) > 10) cancelHold(); }, { passive: true });
    d.addEventListener('pointerup', cancelHold, { passive: true });
    d.addEventListener('pointercancel', cancelHold, { passive: true });
    // The tap that ends a long press never opens the memory; nor the phone's own menu.
    d.addEventListener('click', (e) => {
      if (Date.now() < swallowUntil && e.target?.closest?.('#momentsGrid .moment-card')) { swallowUntil = 0; e.stopPropagation(); e.preventDefault(); }
    }, true);
    d.addEventListener('contextmenu', (e) => { if (e.target?.closest?.('#momentsGrid .moment-card[data-moment-id]')) e.preventDefault(); });

    d.addEventListener('input', (e) => {
      if (e.target?.id === 'usBachecaNoteInput') { const c = $('usBachecaNoteCount'); if (c) c.textContent = noteCount(e.target.value); }
    });
    d.addEventListener('click', (e) => {
      const t = e.target; if (!t?.closest) return;
      if (t.closest('[data-ricordi-cerca]') && !w.UsRicordiCerca) { loadCerca().then(() => w.UsRicordiCerca?.open?.()).catch(() => w.toast?.('La ricerca non si apre: controlla la connessione.')); return; }
      if (t.closest('[data-ub-retry]')) { api.show(); return; }
      if (t.closest('[data-up-share]')) { share(); return; }
      if (t.closest('[data-up-choose]')) { w.UsRicordiPlace?.setView?.('story'); w.toast?.('Tenete premuto un ricordo, o apritelo e toccate il cuore.'); return; }
      const fav = t.closest('[data-up-fav]');
      if (fav) { toggleFav(fav.dataset.upFav, fav.getAttribute('aria-pressed') !== 'true'); return; }
      const card = t.closest('[data-up-open]');
      if (card) { const pin = (data?.pins || []).find((p) => p.id === card.dataset.upOpen); if (pin) openSheet(pin); return; }
      const noteBtn = t.closest('[data-ub-note]');
      if (noteBtn) { saveNote(noteBtn.dataset.ubNote === 'remove'); return; }
      const rowBtn = t.closest('[data-ub-row]');
      if (rowBtn) { const host = rowBtn.closest('.ub-row'); if (host) rowAction(host, rowBtn.dataset.ubRow); return; }
      const a = t.closest('[data-ub-act]');
      if (a) { if (a.dataset.ubAct === 'close') closeSheet(); else act(a.dataset.ubAct); }
    });
    // Ready for the open memory, and fresh when the couple changes.
    w.addEventListener?.('us-identity-change', () => { epoch += 1; data = null; loading = null; failed = false; if (me()) setTimeout(() => { load().then(paintFavButtons).catch(() => {}); }, 1200); });
    api.show = async () => { draw(); await load(); draw(); };
    api.refresh = async () => { await load(); if (boardOpen()) draw(); paintFavButtons(); };
    api.news = news;
    api.markSeen = markSeen;
    api.closeSheet = closeSheet;
    api.openOn = openOn;
    api.pinThing = pinThing;
    api.toggleFav = toggleFav;
    api.favButton = favButton;
    api.favorites = () => order(data?.pins);
    api.memoryRow = memoryRow;
    api.openNoteSheet = openNoteSheet;
    api.share = share;
  }

  const api = {
    postit, whyOf, cleanNote, noteCount, newestPartnerNote, titleOf, noteAnswers, newsOf, whenLabel, whenShort,
    monthLabel, order, chosenBy, captionOf, countLine, addedToast, fullToast, photoPath, shareSet, install,
    show: async () => {}, refresh: async () => {}, news: () => null, markSeen: () => {}, closeSheet: () => {},
    openOn: () => {}, pinThing: async () => 'no', toggleFav: async () => 'no', favButton: async () => {}, favorites: () => [],
    memoryRow: async () => null, openNoteSheet: () => {}, share: async () => {},
  };
  return api;
});
