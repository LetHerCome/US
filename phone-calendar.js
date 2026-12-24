// Noi: gli impegni dal calendario del telefono (founder, tavola approvata il
// 07/12/2026, opzione A; SQL calendario_telefono). The commitments of the
// phone's calendar (where Google Calendar already is) appear in the Noi
// calendar, for both partners. US only reads: nothing is ever written in
// the phone's calendars.
// - The native plugin UsPhoneCalendar (Android CalendarContract, iOS
//   EventKit) exists only in the app: in the browser the button in Noi and
//   the first sheet stay hidden, but the partner's commitments are still read
//   and shown (readCouple).
// - The first time Noi opens in the app, a sheet offers «Collega il
//   calendario» (permission, then the calendars) or «Non ora» (it never comes
//   back by itself). The button in Noi, top right, opens the settings: import
//   on/off, which calendars, what the partner sees, «Scollega il calendario».
// - Sync: at launch and on return to the foreground (app.js), at most every 15
//   minutes, while the import is on: the next 60 days of the chosen calendars,
//   only id, title, start, end, all day and calendar id, replace all of this
//   person's rows (phone_calendar_replace). With «Solo «Impegno»» the title
//   is null before it leaves the phone.
// - The choices are per phone and per person (localStorage): the calendars
//   are this phone's.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.UsPhoneCalendar = api;
})(typeof window !== 'undefined' ? window : null, function (w) {
  'use strict';

  const SYNC_GAP_MS = 15 * 60 * 1000;
  const DAYS_AHEAD = 60;
  const MAX_EVENTS = 500;
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const PREF_PREFIX = 'us:phone-calendar:v1:';
  // The table or the functions are not there yet (web before SQL): stop asking.
  const MISSING = new Set(['42P01', '42883', 'PGRST202', 'PGRST205']);
  const DEFAULTS = Object.freeze({ asked: false, enabled: false, calendars: [], titles: 'full', lastSyncAt: 0 });

  // Pure: the stored choices, whatever is in storage.
  function normalizePrefs(raw) {
    const p = raw && typeof raw === 'object' ? raw : {};
    return {
      asked: p.asked === true,
      enabled: p.enabled === true,
      calendars: Array.isArray(p.calendars) ? [...new Set(p.calendars.map(String).filter((id) => id && id.length <= 200))].slice(0, 100) : [],
      titles: p.titles === 'busy' ? 'busy' : 'full',
      lastSyncAt: Number.isFinite(p.lastSyncAt) && p.lastSyncAt > 0 ? p.lastSyncAt : 0
    };
  }

  // Pure: read the phone now? Only with the import on, never twice in 15 minutes
  // unless forced (a change in the settings), never hidden or while one runs.
  function shouldSync({ now = Date.now(), prefs = DEFAULTS, inFlight = false, hidden = false, force = false } = {}) {
    if (!prefs.enabled || !prefs.calendars.length || inFlight || hidden) return false;
    if (force) return true;
    return !(prefs.lastSyncAt && now - prefs.lastSyncAt < SYNC_GAP_MS);
  }

  // Pure: the span read from the phone, from this local midnight, 60 days.
  function window60(now = Date.now()) {
    const d = new Date(now);
    const from = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + DAYS_AHEAD).getTime();
    return { from, to };
  }

  // Pure: what goes to the server. Only the chosen calendars, at most 500;
  // with «Solo Impegno» (titles 'busy') the title is null, never sent.
  function buildPayload(events, prefs) {
    const p = normalizePrefs(prefs);
    const chosen = new Set(p.calendars);
    const busy = p.titles === 'busy';
    const out = [];
    for (const e of Array.isArray(events) ? events : []) {
      if (out.length >= MAX_EVENTS) break;
      if (!e || typeof e !== 'object' || !chosen.has(String(e.calendarId ?? ''))) continue;
      const key = String(e.id ?? '').trim().slice(0, 200);
      if (!key) continue;
      const title = busy ? null : (String(e.title ?? '').trim().slice(0, 200) || null);
      const item = { key, calendar: String(e.calendarId).slice(0, 200), title, all_day: e.allDay === true };
      if (item.all_day) {
        if (!DAY.test(String(e.startDate || '')) || !DAY.test(String(e.endDate || ''))) continue;
        item.start = e.startDate;
        item.end = e.endDate < e.startDate ? e.startDate : e.endDate;
      } else {
        const start = Number(e.start), end = Number(e.end);
        if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
        item.start = new Date(start).toISOString();
        item.end = new Date(Math.max(start, end)).toISOString();
      }
      out.push(item);
    }
    return out;
  }

  const pad = (n) => String(n).padStart(2, '0');
  const localDay = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const dateOf = (value) => { const [y, m, d] = String(value).split('-').map(Number); return new Date(y, m - 1, d, 12); };

  // Pure: the local days a commitment touches (a whole day: start to end,
  // both included; a timed one: from its start to just before its end).
  function datesOf(row) {
    const out = [];
    if (row?.is_all_day) {
      if (!DAY.test(String(row.start_date || '')) || !DAY.test(String(row.end_date || ''))) return out;
      const end = dateOf(row.end_date);
      for (let d = dateOf(row.start_date); d <= end && out.length < 63; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)) out.push(localDay(d));
      return out;
    }
    const start = new Date(row?.starts_at || ''), end = new Date(row?.ends_at || '');
    if (!Number.isFinite(start.getTime())) return out;
    const last = Number.isFinite(end.getTime()) && end > start ? new Date(end.getTime() - 1) : start;
    const lastDay = localDay(last);
    for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12); out.length < 63; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)) {
      out.push(localDay(d));
      if (localDay(d) >= lastDay) break;
    }
    return out;
  }

  // Pure: the couple's rows as Noi reads them.
  function toEntries(rows) {
    return (Array.isArray(rows) ? rows : []).filter((r) => r && r.event_key && r.user_id).map((r) => ({
      id: String(r.event_key),
      owner_id: r.user_id,
      title: r.title == null ? null : String(r.title),
      is_all_day: r.is_all_day === true,
      starts_at: r.starts_at || null,
      ends_at: r.ends_at || null,
      start_date: r.start_date || null,
      end_date: r.end_date || null,
      dates: datesOf(r)
    }));
  }

  // Pure: the account under a calendar's name («Google», the phone, …).
  function accountLabel(calendar) {
    const type = String(calendar?.accountType || '').toLowerCase();
    if (type === 'com.google' || /google/.test(type)) return 'Google';
    if (type === 'local' || type === 'local_account' || type === 'com.android.local') return 'Sul telefono';
    if (/exchange|eas/.test(type)) return 'Exchange';
    if (type === 'birthdays') return 'Compleanni';
    return String(calendar?.accountName || '').trim() || 'Sul telefono';
  }

  const pure = { normalizePrefs, shouldSync, window60, buildPayload, datesOf, toEntries, accountLabel, SYNC_GAP_MS, DAYS_AHEAD, MAX_EVENTS };
  if (!w || !w.document) return pure;

  const doc = w.document;
  const $ = (id) => doc.getElementById(id);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const state = { inFlight: false, resyncPending: false, clearEpoch: 0, settingsOpen: false, missingWrite: false, missingRead: false, calendars: null, access: '', promptTried: false, dirty: false };

  function client() {
    try { return sb; } catch (_) { return w.sb || null; }
  }
  function plugin() {
    const platform = w.UsPlatform;
    return platform?.isNative && platform.isPluginAvailable?.('UsPhoneCalendar') ? platform.getNativePlugin?.('UsPhoneCalendar') || null : null;
  }
  const available = () => Boolean(plugin());
  const userId = () => w.usProfile?.id || '';
  const partnerName = () => { const n = String(w.UsIdentity?.current?.()?.partnerName || '').trim(); return n && n !== 'La tua persona' ? n : 'la tua persona'; };

  function readPrefs() {
    const id = userId();
    if (!id) return normalizePrefs(null);
    try { return normalizePrefs(JSON.parse(w.localStorage?.getItem(PREF_PREFIX + id) || 'null')); } catch (_) { return normalizePrefs(null); }
  }
  function savePrefs(next) {
    const id = userId();
    const prefs = normalizePrefs(next);
    if (id) { try { w.localStorage?.setItem(PREF_PREFIX + id, JSON.stringify(prefs)); } catch (_) { /* this visit only */ } }
    return prefs;
  }

  function notifyNoi() {
    try { w.dispatchEvent(new w.CustomEvent('us:phone-calendar-changed')); } catch (_) { /* old webview */ }
    if ($('bond')?.classList.contains('active')) w.USNoiV2?.refresh?.();
  }

  // The partner's and my commitments in a span (start included, end
  // excluded), for the Noi calendar. Everywhere, also in the browser.
  async function readCouple(start, end) {
    if (state.missingRead || !DAY.test(String(start || '')) || !DAY.test(String(end || '')) || end <= start) return [];
    const db = client();
    if (!db?.rpc || !w.usProfile?.couple_id) return [];
    const viewer = w.usProfile;
    const { data, error } = await db.rpc('phone_calendar_between', { p_from: start, p_to: end });
    if (w.usProfile !== viewer) return [];
    if (error) {
      if (MISSING.has(error.code)) state.missingRead = true;
      else console.warn('[US Calendario del telefono] read', error);
      return [];
    }
    return toEntries(data);
  }

  // Read the phone and replace my rows on the server.
  async function sync({ force = false } = {}) {
    const native = plugin();
    const db = client();
    const viewerKey = `${userId()}:${w.usProfile?.couple_id || ''}`;
    let prefs = readPrefs();
    if (!native || !db?.rpc || !userId() || state.missingWrite) return false;
    // Never upload while the settings sheet is open (user may still be picking «Solo Impegno»).
    if (state.settingsOpen && !force) return false;
    if (state.inFlight) {
      if (force) state.resyncPending = true;
      return false;
    }
    if (!shouldSync({ prefs, inFlight: state.inFlight, hidden: doc.hidden, force })) return false;
    const epoch = state.clearEpoch;
    state.inFlight = true;
    try {
      const status = await native.status();
      if (status?.access !== 'granted') return false;
      const { from, to } = window60();
      const result = await native.events({ from, to, calendarIds: prefs.calendars });
      // The person or the choices changed while the phone was read: nothing is sent.
      if (`${userId()}:${w.usProfile?.couple_id || ''}` !== viewerKey) return false;
      if (epoch !== state.clearEpoch) return false;
      prefs = readPrefs();
      if (!prefs.enabled || (state.settingsOpen && !force)) return false;
      const { error } = await db.rpc('phone_calendar_replace', { p_events: buildPayload(result?.events, prefs) });
      if (error) {
        if (MISSING.has(error.code)) state.missingWrite = true;
        else console.warn('[US Calendario del telefono] sync', error);
        return false;
      }
      if (epoch !== state.clearEpoch) { clearServer(); return false; }
      savePrefs({ ...readPrefs(), lastSyncAt: Date.now() });
      notifyNoi();
      return true;
    } catch (error) {
      console.warn('[US Calendario del telefono] sync', error);
      return false;
    } finally {
      state.inFlight = false;
      if (state.resyncPending && !state.settingsOpen && !doc.hidden && readPrefs().enabled) {
        state.resyncPending = false;
        sync({ force: true });
      }
    }
  }

  // «Scollega» or import off: the rows already sent go too.
  async function clearServer() {
    state.clearEpoch += 1;
    state.resyncPending = false;
    const db = client();
    if (!db?.rpc || state.missingWrite) return false;
    const { error } = await db.rpc('phone_calendar_clear');
    if (error) {
      if (MISSING.has(error.code)) state.missingWrite = true;
      else console.warn('[US Calendario del telefono] clear', error);
      return false;
    }
    notifyNoi();
    return true;
  }

  // ---- Surfaces: the first sheet and the settings, both docked at the bottom.
  function openSurface(sheet) {
    if (!sheet) return;
    if (sheet.id === 'usPhoneCalSheet') state.settingsOpen = true;
    w.UsUiFoundation?.cancelSurfaceExit?.(sheet);
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
  }
  function closeSurface(sheet) {
    if (sheet?.id === 'usPhoneCalSheet') state.settingsOpen = false;
    if (!sheet?.classList.contains('open')) return;
    const finish = () => { sheet.classList.remove('open'); sheet.setAttribute('aria-hidden', 'true'); };
    sheet.classList.remove('open');
    if (!w.UsUiFoundation?.exitSurface?.(sheet, finish)) finish();
  }

  function paintIntro() {
    const text = $('usPhoneCalIntroText');
    if (text) text.textContent = `Così ${partnerName()} vede quando sei al lavoro o in palestra, senza chiedertelo. Scegli tu quali calendari, e se mostrare il titolo o solo «Impegno».`;
  }

  // The first time Noi opens in the app (not again after «Non ora»).
  function maybeOffer() {
    if (!available() || !userId() || state.promptTried) return;
    if (!$('bond')?.classList.contains('active')) return;
    if (readPrefs().asked) return;
    // iPhone (App Review 5.1.1(iv)): no offer with «Non ora» before the system's question;
    // the button in Noi opens the settings, whose switch asks directly.
    if (w.UsPlatform?.asksPlainly) return;
    // Another surface owns the screen (the intro, an update note): next time.
    if (doc.body?.getAttribute?.('data-us-surface') === 'open') return;
    state.promptTried = true;
    // It appears once: closed in any way (Non ora, back, outside), it does not come back by itself.
    savePrefs({ ...readPrefs(), asked: true });
    paintIntro();
    openSurface($('usPhoneCalIntro'));
  }

  async function loadCalendars() {
    const native = plugin();
    if (!native) return [];
    try {
      const result = await native.listCalendars();
      state.calendars = Array.isArray(result?.calendars) ? result.calendars.filter((c) => c && c.id) : [];
    } catch (error) {
      console.warn('[US Calendario del telefono] calendars', error);
      state.calendars = [];
    }
    return state.calendars;
  }

  // Permission first; on «sì» the calendars, the primary ones already ticked.
  async function connect() {
    const native = plugin();
    if (!native) return false;
    let access = '';
    try { access = (await native.requestAccess())?.access || ''; } catch (_) { access = ''; }
    state.access = access;
    savePrefs({ ...readPrefs(), asked: true });
    if (access !== 'granted') {
      w.toast?.('Senza il permesso US non vede il calendario. Puoi darlo dalle impostazioni del telefono.');
      return false;
    }
    const calendars = await loadCalendars();
    const prefs = readPrefs();
    const known = new Set(calendars.map((c) => String(c.id)));
    let chosen = prefs.calendars.filter((id) => known.has(id));
    if (!chosen.length) chosen = calendars.filter((c) => c.primary).map((c) => String(c.id));
    savePrefs({ ...prefs, enabled: true, calendars: chosen, lastSyncAt: 0 });
    state.dirty = true;
    return true;
  }

  function calendarRow(calendar, checked) {
    const id = String(calendar.id);
    const color = /^#[0-9a-f]{6}$/i.test(String(calendar.color || '')) ? calendar.color : '';
    return `<label class="us-phone-cal-row"><span class="us-phone-cal-dot" aria-hidden="true"${color ? ` style="--us-phone-cal-dot:${esc(color)}"` : ''}></span><span class="us-phone-cal-row-copy"><b translate="no">${esc(calendar.name || 'Calendario')}</b><small translate="no">${esc(accountLabel(calendar))}</small></span><input type="checkbox" data-phone-cal-calendar value="${esc(id)}"${checked ? ' checked' : ''}></label>`;
  }

  function paintSettings() {
    const body = $('usPhoneCalBody');
    if (!body) return;
    const prefs = readPrefs();
    const name = partnerName();
    const on = prefs.enabled;
    const granted = state.access === 'granted';
    let list = '';
    if (on && granted) {
      const calendars = state.calendars || [];
      const chosen = new Set(prefs.calendars);
      list = calendars.length
        ? `<fieldset class="us-phone-cal-group"><legend>Quali calendari</legend><div class="us-phone-cal-list">${calendars.map((c) => calendarRow(c, chosen.has(String(c.id)))).join('')}</div></fieldset>`
        : '<p class="us-phone-cal-empty">Sul telefono non c’è nessun calendario da mostrare.</p>';
      list += `<fieldset class="us-phone-cal-group"><legend>Cosa vede ${esc(name)}</legend><div class="us-phone-cal-choices" role="radiogroup" aria-label="Cosa vede ${esc(name)}">`
        + `<label class="us-phone-cal-choice"><input type="radio" name="usPhoneCalTitles" value="full"${prefs.titles === 'full' ? ' checked' : ''}><span>Titolo e orario</span></label>`
        + `<label class="us-phone-cal-choice"><input type="radio" name="usPhoneCalTitles" value="busy"${prefs.titles === 'busy' ? ' checked' : ''}><span>Solo «Impegno»</span></label>`
        + '</div></fieldset>';
    } else if (on && state.access && !granted) {
      list = '<p class="us-phone-cal-empty">Senza il permesso US non vede il calendario. Puoi darlo dalle impostazioni del telefono.</p>';
    }
    body.innerHTML = `<label class="us-cal-switch us-phone-cal-switch"><span class="us-cal-switch-copy"><b>Porta i miei impegni in Noi</b><small>Solo i prossimi 60 giorni</small></span><input type="checkbox" role="switch" data-phone-cal-import aria-label="Porta i miei impegni in Noi"${on ? ' checked' : ''}></label>`
      + list
      + '<p class="us-phone-cal-note"><span class="us-icon" data-us-icon="arrows-clockwise" aria-hidden="true"></span><span>Aggiornato ogni volta che apri US. Spostato o cancellato nel calendario, cambia anche qui.</span></p>'
      + (on || prefs.calendars.length ? '<button type="button" class="us-phone-cal-unlink" data-phone-cal-unlink>Scollega il calendario</button>' : '');
  }

  async function openSettings() {
    const native = plugin();
    if (!native) return;
    try { state.access = (await native.status())?.access || ''; } catch (_) { state.access = ''; }
    if (state.access === 'granted' && readPrefs().enabled && !state.calendars) await loadCalendars();
    paintSettings();
    openSurface($('usPhoneCalSheet'));
  }

  function closeSettings() {
    closeSurface($('usPhoneCalSheet'));
    if (state.dirty) { state.dirty = false; sync({ force: true }); }
  }

  async function onSettingsChange(event) {
    const target = event.target;
    if (target.matches?.('[data-phone-cal-import]')) {
      if (target.checked) {
        const ok = await connect();
        if (!ok) { savePrefs({ ...readPrefs(), enabled: false }); }
      } else {
        savePrefs({ ...readPrefs(), enabled: false, lastSyncAt: 0 });
        state.dirty = false;
        clearServer();
      }
      paintSettings();
      return;
    }
    if (target.matches?.('[data-phone-cal-calendar]')) {
      const ids = [...($('usPhoneCalBody')?.querySelectorAll('[data-phone-cal-calendar]:checked') || [])].map((input) => input.value);
      savePrefs({ ...readPrefs(), calendars: ids, lastSyncAt: 0 });
      // No calendar left: what was sent goes, as with the switch off.
      if (!ids.length) { state.dirty = false; clearServer(); } else state.dirty = true;
      return;
    }
    if (target.matches?.('input[name="usPhoneCalTitles"]')) {
      savePrefs({ ...readPrefs(), titles: target.value === 'busy' ? 'busy' : 'full', lastSyncAt: 0 });
      state.dirty = true;
    }
  }

  async function unlink() {
    // It does not come back: the drop is dragged to the end (09/12/2026).
    const ok = await (w.UsUiFoundation?.confirm?.({ kicker: 'CALENDARIO', title: 'Scollegare il calendario?', body: 'I tuoi impegni spariscono da Noi, anche per la tua persona.', confirmLabel: 'Scollega', tone: 'danger', slide: true, slideLabel: 'Scorri per scollegare' }) ?? Promise.resolve(true));
    if (!ok) return;
    savePrefs({ ...readPrefs(), enabled: false, calendars: [], lastSyncAt: 0, asked: true });
    state.dirty = false;
    state.calendars = null;
    await clearServer();
    paintSettings();
    w.toast?.('Calendario scollegato: i tuoi impegni non sono più in Noi.');
  }

  // Only where the plugin is: the app, never the browser.
  function paintButton() {
    const button = $('usNoiV2PhoneCal');
    if (button) button.hidden = !available();
  }

  function bind() {
    paintButton();
    $('usNoiV2PhoneCal')?.addEventListener('click', openSettings);
    const intro = $('usPhoneCalIntro');
    intro?.addEventListener('click', async (event) => {
      const action = event.target.closest?.('[data-phone-cal-intro]')?.getAttribute('data-phone-cal-intro');
      if (!action) return;
      if (action === 'later') { closeSurface(intro); savePrefs({ ...readPrefs(), asked: true }); return; }
      // The intro stays while the phone asks, then hands over to the sheet in
      // the same moment: navigation.js reuses its history entry (gesti 1.7.0,
      // an intro closed before the permission came back closed the sheet with it).
      const ok = await connect();
      closeSurface(intro);
      if (ok) {
        paintSettings();
        openSurface($('usPhoneCalSheet'));
      }
    });
    intro?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && intro.classList.contains('open')) { event.preventDefault(); closeSurface(intro); savePrefs({ ...readPrefs(), asked: true }); }
    });
    const sheet = $('usPhoneCalSheet');
    sheet?.addEventListener('click', (event) => {
      if (event.target.closest?.('[data-phone-cal-close]')) { closeSettings(); return; }
      if (event.target.closest?.('[data-phone-cal-unlink]')) unlink();
    });
    sheet?.addEventListener('change', onSettingsChange);
    sheet?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && sheet.classList.contains('open')) { event.preventDefault(); closeSettings(); }
    });
    // Noi opening is where the first sheet may appear (after the colour between tabs).
    const bond = $('bond');
    if (bond && w.MutationObserver) {
      new w.MutationObserver(() => { if (bond.classList.contains('active')) { paintButton(); w.setTimeout(maybeOffer, 900); } }).observe(bond, { attributes: true, attributeFilter: ['class'] });
    }
    if (bond?.classList.contains('active')) w.setTimeout(maybeOffer, 900);
  }

  // Launch and return to the foreground (app.js). Nothing else reads the phone.
  async function onForeground() {
    try { await sync(); } catch (error) { console.warn('[US Calendario del telefono]', error); }
  }

  // Signed out or another couple: the next person starts from their own choices.
  w.addEventListener('us-identity-change', () => {
    state.calendars = null;
    state.promptTried = false;
    state.missingRead = false;
    closeSurface($('usPhoneCalIntro'));
    closeSurface($('usPhoneCalSheet'));
  });

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();

  return { ...pure, available, readCouple, sync, onForeground, openSettings, clearServer, readPrefs, openEvent: (id) => plugin()?.openEvent?.({ id }) };
});
