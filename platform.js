(() => {
  'use strict';

  const runtime = window.UsCapacitorRuntime || window.Capacitor || null;
  const isNative = Boolean(runtime?.isNativePlatform?.());
  const platformName = isNative && typeof runtime?.getPlatform === 'function' ? String(runtime.getPlatform() || '') : 'web';
  if (isNative && typeof document !== 'undefined') {
    document.documentElement?.classList?.add('us-native');
    if (platformName === 'android' || platformName === 'ios') document.documentElement?.classList?.add(`us-native-${platformName}`);
  }
  // Accessibilità (20/11/2026): on iOS the WebView ignores the phone's text
  // size (Dynamic Type). Read it from the system body font (17 px at the
  // default size) and enlarge the text the way Android's text zoom does
  // (UsWebView.java), from 85% to 200%; read again when US comes back.
  function applyIosTextSize() {
    if (platformName !== 'ios' || typeof document === 'undefined' || !document.body) return;
    const probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;font:-apple-system-body';
    probe.textContent = 'x';
    document.body.appendChild(probe);
    const px = parseFloat(getComputedStyle(probe).fontSize) || 17;
    probe.remove();
    const pct = `${Math.max(85, Math.min(200, Math.round((px / 17) * 100)))}%`;
    for (const el of [document.documentElement, document.body]) el.style.setProperty('-webkit-text-size-adjust', pct);
  }
  if (platformName === 'ios' && typeof document !== 'undefined') {
    if (document.body) applyIosTextSize();
    else document.addEventListener('DOMContentLoaded', applyIosTextSize, { once: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) applyIosTextSize(); });
  }
  const plugins = new Map();
  let nativeBackListener = null;
  let nativeAppUrlListener = null;

  function isPluginAvailable(name) {
    if (!isNative || !name || typeof runtime?.isPluginAvailable !== 'function') return false;
    try { return Boolean(runtime.isPluginAvailable(name)); }
    catch (_) { return false; }
  }

  function getNativePlugin(name) {
    if (!isPluginAvailable(name) || typeof runtime?.registerPlugin !== 'function') return null;
    if (!plugins.has(name)) plugins.set(name, runtime.registerPlugin(name));
    return plugins.get(name) || null;
  }

  function getNativeApp() {
    if (!isNative) return null;
    if (runtime?.app && typeof runtime.app.addListener === 'function') return runtime.app;
    return getNativePlugin('App');
  }

  function vibrateFallback(pattern) {
    try {
      return typeof window.navigator?.vibrate === 'function'
        ? window.navigator.vibrate(pattern)
        : false;
    } catch (_) {
      return false;
    }
  }

  const NATIVE_HAPTIC_KINDS = Object.freeze({
    success: ['notification', 'SUCCESS'],
    warning: ['notification', 'WARNING'],
    error: ['notification', 'ERROR'],
    light: ['impact', 'LIGHT'],
    medium: ['impact', 'MEDIUM'],
    heavy: ['impact', 'HEAVY'],
    selection: ['selection', '']
  });

  function haptic(kind, fallbackPattern) {
    const haptics = isNative ? (runtime?.haptics || getNativePlugin('Haptics')) : null;
    const profile = NATIVE_HAPTIC_KINDS[kind];
    let call = null;
    if (profile?.[0] === 'notification' && typeof haptics?.notification === 'function') {
      call = () => haptics.notification({ type: profile[1] });
    } else if (platformName === 'android' && profile?.[0] === 'selection' && typeof haptics?.impact === 'function') {
      // Android's selectionChanged tick can be imperceptible on several
      // devices. Prefer a lightweight native impact; keep iOS selection ticks.
      call = () => haptics.impact({ style: 'LIGHT' });
    } else if (profile?.[0] === 'impact' && typeof haptics?.impact === 'function') {
      call = () => haptics.impact({ style: profile[1] });
    } else if (profile?.[0] === 'selection' && typeof haptics?.selectionChanged === 'function') {
      call = () => haptics.selectionChanged();
    }
    if (!call) return Promise.resolve(vibrateFallback(fallbackPattern));
    return Promise.resolve(call()).catch(() => vibrateFallback(fallbackPattern));
  }

  // Trovami (1.7.1): a real vibration of a chosen length. The impacts above are
  // ticks, too faint on iOS for a beat you should feel; Haptics.vibrate
  // plays a continuous Core Haptics event there (full intensity) and the
  // vibrator on Android. The web falls back to navigator.vibrate.
  function vibrateFor(ms) {
    const duration = Math.max(10, Math.min(1000, Math.round(Number(ms) || 0)));
    const haptics = isNative ? (runtime?.haptics || getNativePlugin('Haptics')) : null;
    if (typeof haptics?.vibrate !== 'function') return Promise.resolve(vibrateFallback(duration));
    return Promise.resolve(haptics.vibrate({ duration })).catch(() => vibrateFallback(duration));
  }

  // Il vostro mese (27/11/2026): images to the system share sheet through the
  // official Filesystem and Share plugins (written to the app's cache folder,
  // which the FileProvider already shares). null when this build has neither.
  async function shareNativeFiles(files, title) {
    const fsys = getNativePlugin('Filesystem'), share = getNativePlugin('Share');
    if (!fsys || !share || !files?.length) return null;
    const base64 = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] || ''); r.onerror = reject; r.readAsDataURL(blob); });
    const uris = [];
    for (const file of files) {
      const out = await fsys.writeFile({ path: `us-share/${file.name}`, data: await base64(file), directory: 'CACHE', recursive: true });
      uris.push(out.uri);
    }
    try { await share.share({ title, dialogTitle: title, files: uris }); }
    catch (error) { if (!/cancel/i.test(String(error?.message || error))) throw error; }
    return 'shared';
  }

  function listenForNativeBackButton(handler) {
    if (!isNative || typeof handler !== 'function') return Promise.resolve(null);
    if (nativeBackListener) return nativeBackListener;

    const app = getNativeApp();
    if (!app || typeof app.addListener !== 'function') return Promise.resolve(null);

    nativeBackListener = Promise.resolve(app.addListener('backButton', (event) => handler(event)))
      .catch(() => {
        nativeBackListener = null;
        return null;
      });
    return nativeBackListener;
  }

  async function exitNativeApp() {
    const app = getNativeApp();
    if (!app || typeof app.exitApp !== 'function') return false;
    await app.exitApp();
    return true;
  }

  function widgetBridge() {
    return getNativePlugin('UsWidgetBridge');
  }

  function hasWidgetBridge() {
    return isPluginAvailable('UsWidgetBridge');
  }

  function validOwnerHash(value) {
    return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : '';
  }

  function safeInstant(value) {
    return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value)) ? value : '';
  }

  function safeCivilDate(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
  }

  function safeText(value, max) {
    return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
  }

  // Widget snapshot contract v2 (mirrored natively by UsWidgetContract.java).
  // Allow-list only: whatever else a caller passes (tokens, URLs, ids) is dropped.
  function normalizeWidgetSnapshot(input = {}) {
    const think = input?.think || {};
    const couple = input?.couple || {};
    const countdown = input?.countdown || {};
    const photo = input?.photo || {};
    const kind = ['together', 'days', 'clock'].includes(countdown.kind) ? countdown.kind : '';
    const target = kind === 'clock' ? safeInstant(countdown.target) : kind ? safeCivilDate(countdown.target) : '';
    const active = countdown.active === true && Boolean(kind && target);
    const style = /^(editorial|signal|glass|aurora|orbit|chrome)$/.test(countdown.style || '') ? countdown.style : 'editorial';
    const photoKey = typeof photo.key === 'string' && /^[a-f0-9]{32}$/.test(photo.key) ? photo.key : '';
    const photoReady = photo.state === 'ready' && Boolean(photoKey);
    return {
      schemaVersion: 2,
      ownerHash: validOwnerHash(input.ownerHash),
      updatedAt: safeInstant(input.updatedAt),
      think: {
        partnerName: safeText(think.partnerName, 40),
        lastReceivedAt: safeInstant(think.lastReceivedAt),
        // Ti penso ×N (27/11/2026): the taps of their last Ti penso, 1..99 (UsWidgetContract.java).
        lastReceivedTaps: Number.isInteger(think.lastReceivedTaps) ? Math.max(1, Math.min(99, think.lastReceivedTaps)) : 1,
        lastSentAt: safeInstant(think.lastSentAt),
        lastAnsweredAt: safeInstant(think.lastAnsweredAt),
        // Ti penso of both that Rome day (UsWidgetContract.java).
        todayCount: Number.isInteger(think.todayCount) ? Math.max(0, Math.min(999, think.todayCount)) : 0,
        todayDate: safeCivilDate(think.todayDate)
      },
      couple: {
        names: (Array.isArray(couple.names) ? couple.names : []).map((name) => safeText(name, 40)).filter(Boolean).slice(0, 2),
        startedOn: safeCivilDate(couple.startedOn),
        frame: typeof couple.frame === 'string' && /^[a-z0-9_]{1,24}$/.test(couple.frame) ? couple.frame : '',
        distanceText: typeof couple.distanceText === 'string' && /^[0-9., ]{1,16} ?(km|m|mi|ft)$/.test(couple.distanceText) ? couple.distanceText : '',
        distanceState: couple.distanceState === 'stale' ? 'stale' : 'ready',
        // Distanza e batteria: "meno di 3 km", and when the distance was read.
        distanceNear: couple.distanceNear === true,
        distanceAt: safeInstant(couple.distanceAt),
        // Batteria del partner (UsWidgetContract.java): -1 when unknown.
        ...widgetBattery(couple),
        // Pastello: each person's colour, #rrggbb or nothing.
        colors: {
          me: /^#[0-9a-f]{6}$/i.test(couple.colors?.me || '') ? couple.colors.me.toLowerCase() : '',
          partner: /^#[0-9a-f]{6}$/i.test(couple.colors?.partner || '') ? couple.colors.partner.toLowerCase() : ''
        },
        // Widget del redesign: each person's character, as the app draws it.
        characters: { me: widgetCharacter(couple.characters?.me), partner: widgetCharacter(couple.characters?.partner) }
      },
      countdown: {
        active,
        kind: active ? kind : '',
        title: active ? safeText(countdown.title, 60) : '',
        target: active ? target : '',
        style
      },
      photo: {
        state: photoReady ? 'ready' : 'none',
        key: photoReady ? photoKey : '',
        takenOn: photoReady ? safeCivilDate(photo.takenOn) : '',
        // Foto & giorni (UsWidgetContract.java): place or caption, the hour,
        // and Oggi's photos of the next two hours.
        label: photoReady ? safeText(photo.label, 60) : '',
        hour: photoReady ? safeInstant(photo.hour) : '',
        next: photoReady ? (Array.isArray(photo.next) ? photo.next : [])
          .filter((item) => typeof item?.key === 'string' && /^[a-f0-9]{32}$/.test(item.key))
          .slice(0, 2)
          .map((item) => ({ key: item.key, takenOn: safeCivilDate(item.takenOn), label: safeText(item.label, 60) })) : []
      },
      daily: widgetDaily(input?.daily),
      left: widgetLeft(input?.left),
      memories: widgetMemories(input?.memories),
      lavagna: widgetLavagna(input?.lavagna),
      postit: widgetPostit(input?.postit),
      status: { me: widgetStatusPerson(input?.status?.me), partner: widgetStatusPerson(input?.status?.partner) }
    };
  }

  // La domanda di oggi (UsWidgetContract.java): the day, the shared question
  // and whose turn it is. Never an answer.
  function widgetDaily(daily = {}) {
    const date = safeCivilDate(daily?.date);
    const question = safeText(daily?.question, 240);
    const state = /^(todo|your_turn|waiting|ready)$/.test(daily?.state || '') ? daily.state : '';
    return date && question && state ? { date, question, state } : { date: '', question: '', state: 'none' };
  }

  // Messaggio: the newest Lasciato per te still closed, by kind and time only.
  function widgetLeft(left = {}) {
    const kind = /^(text|photo|audio|video|music)$/.test(left?.kind || '') ? left.kind : '';
    const at = kind ? safeInstant(left?.at) : '';
    return kind && at ? { kind, at } : { kind: '', at: '' };
  }

  // Ricordi a pila (UsWidgetContract.java): which memory the stack shows.
  // Never a path, a URL or a photo.
  // Lavagna: a drawing or not, who drew last (me or partner) and when. Never a stroke.
  function widgetLavagna(lavagna = {}) {
    const state = ['ready', 'empty'].includes(lavagna?.state) ? lavagna.state : 'none';
    return { state, by: state === 'ready' && ['me', 'partner'].includes(lavagna?.by) ? lavagna.by : '', at: state === 'ready' ? safeInstant(lavagna?.at) : '' };
  }

  // Post-it (04/11/2026): the newest post-it of the board, its paper, who
  // wrote it and how many others. The couple's own words, never an id or a URL.
  // The 4x2 shows the one before it too (widget del redesign, 26/11/2026).
  function widgetPostit(postit = {}) {
    const text = safeText(postit?.text, 120);
    const paper = (value) => (['yellow', 'pink', 'blue', 'green'].includes(value) ? value : 'yellow');
    const who = (value) => (['me', 'partner'].includes(value) ? value : '');
    if (postit?.state !== 'ready' || !text) return { state: 'none', text: '', color: '', by: '', more: 0, at: '', second: { text: '', color: '', by: '' } };
    const secondText = safeText(postit?.second?.text, 120);
    return {
      state: 'ready',
      text,
      color: paper(postit?.color),
      by: who(postit?.by),
      more: Math.max(0, Math.min(99, Math.trunc(Number(postit?.more) || 0))),
      at: safeInstant(postit?.at),
      second: secondText ? { text: secondText, color: paper(postit.second.color), by: who(postit.second.by) } : { text: '', color: '', by: '' }
    };
  }

  // I personaggi (UsWidgetContract.character, personaggi.js SHAPES, LOOK_HEAD,
  // LOOK_FACE): an unknown shape, piece or colour is left empty, and the
  // widget draws the role's.
  const CHARACTER_SHAPE = /^(palla|quadrato|triangolo|goccia|nuvola)$/;
  const CHARACTER_HEAD = /^(cappello|fiocco|cuffie|corona|coroncina|festa|cento|natale|capodanno)$/;
  const CHARACTER_FACE = /^(occhiali|sole|sciarpina|gala|macchinetta|sciarpa_natale)$/;
  function widgetCharacter(character = {}) {
    const pick = (value, pattern) => (typeof value === 'string' && pattern.test(value) ? value : '');
    const hex = (value) => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '');
    return {
      shape: pick(character?.shape, CHARACTER_SHAPE),
      head: pick(character?.head, CHARACTER_HEAD),
      face: pick(character?.face, CHARACTER_FACE),
      color: hex(character?.color),
      day: hex(character?.day)
    };
  }

  function widgetMemories(memories = {}) {
    const date = safeCivilDate(memories?.date);
    if (memories?.state !== 'ready' || !date) return { state: 'none', label: '', anniversary: false, day: '', date: '', title: '', count: 0, stack: 0 };
    return {
      state: 'ready',
      label: safeText(memories.label, 24),
      anniversary: memories.anniversary === true,
      day: safeCivilDate(memories.day),
      date,
      title: safeText(memories.title, 60),
      count: Number.isInteger(memories.count) ? Math.max(0, Math.min(9999, memories.count)) : 0,
      stack: Number.isInteger(memories.stack) ? Math.max(1, Math.min(3, memories.stack)) : 1
    };
  }

  // Come stai (UsWidgetContract.java): one of the twelve keys, the words' form
  // and the server's times. Never free text.
  const STATUS_KEYS = ['innamorato', 'felice', 'stanco', 'giu', 'nervoso', 'malato', 'festa', 'lavoro', 'studio', 'palestra', 'viaggio', 'tavola'];
  function widgetStatusPerson(person = {}) {
    const at = safeInstant(person?.at), until = safeInstant(person?.until);
    const shown = STATUS_KEYS.includes(person?.status) && Boolean(at && until);
    const form = person?.form === 'm' || person?.form === 'f' ? person.form : '';
    return { status: shown ? person.status : '', form, at: shown ? at : '', until: shown ? until : '' };
  }

  function widgetBattery(couple) {
    const level = Number.isInteger(couple.batteryLevel) && couple.batteryLevel >= 0 && couple.batteryLevel <= 100 ? couple.batteryLevel : -1;
    const at = level >= 0 ? safeInstant(couple.batteryAt) : '';
    return at
      ? { batteryLevel: level, batteryCharging: couple.batteryCharging === true, batteryAt: at }
      : { batteryLevel: -1, batteryCharging: false, batteryAt: '' };
  }

  // Batteria del partner: this phone's own battery, asked only while US is
  // open. null when the APK predates the method or the phone cannot tell.
  async function readNativeBattery() {
    const plugin = widgetBridge();
    if (!plugin || typeof plugin.getBatteryStatus !== 'function') return null;
    try {
      const result = await plugin.getBatteryStatus();
      const level = Number(result?.level);
      if (result?.supported !== true || !Number.isInteger(level) || level < 0 || level > 100) return null;
      return { level, charging: result.charging === true };
    } catch (_) {
      return null;
    }
  }

  async function activateWidgetAccount(ownerHash) {
    const plugin = widgetBridge();
    const safeHash = validOwnerHash(ownerHash);
    if (!plugin || !safeHash || typeof plugin.activateAccount !== 'function') return null;
    const result = await plugin.activateAccount({ ownerHash: safeHash });
    const credential = ['missing', 'ready', 'renew'].includes(result?.credential) ? result.credential : 'missing';
    return { credential };
  }

  async function writeWidgetSnapshot(snapshot) {
    const plugin = widgetBridge();
    if (!plugin || typeof plugin.writeSnapshot !== 'function') return false;
    const safeSnapshot = normalizeWidgetSnapshot(snapshot);
    if (!safeSnapshot.ownerHash) return false;
    await plugin.writeSnapshot({ snapshot: safeSnapshot });
    return true;
  }

  // The native copy of the last snapshot for the active account (seed for a fresh WebView).
  async function readWidgetSnapshot() {
    const plugin = widgetBridge();
    if (!plugin || typeof plugin.readSnapshot !== 'function') return null;
    const result = await plugin.readSnapshot();
    const snapshot = result?.snapshot ? normalizeWidgetSnapshot(result.snapshot) : null;
    const photoKey = typeof result?.photoKey === 'string' && /^[a-f0-9]{32}$/.test(result.photoKey) ? result.photoKey : '';
    return { snapshot: snapshot?.ownerHash ? snapshot : null, photoKey };
  }

  // A downscaled JPEG as base64, for the account in ownerHash. Never a URL.
  async function writeWidgetPhoto(ownerHash, key, base64) {
    const plugin = widgetBridge();
    const safeHash = validOwnerHash(ownerHash);
    const safeKey = typeof key === 'string' && /^[a-f0-9]{32}$/.test(key) ? key : '';
    const data = typeof base64 === 'string' && /^[A-Za-z0-9+/=]+$/.test(base64) && base64.length <= 2_800_000 ? base64 : '';
    if (!plugin || !safeHash || !safeKey || !data || typeof plugin.writePhoto !== 'function') return false;
    await plugin.writePhoto({ ownerHash: safeHash, key: safeKey, data });
    return true;
  }

  // A private JPEG composite of the two avatars, never remote URLs.
  // slot: "pair" (old Noi 2x1), "me" or "partner" (the round avatars),
  // "memories" and "memories_wide" (the stack of Ricordi a pila),
  // "lavagna" and "lavagna_night" (the drawing, Pastello and Midnight ink).
  async function writeWidgetNoiPortrait(ownerHash, base64, slot = 'pair') {
    const plugin = widgetBridge();
    const safeHash = validOwnerHash(ownerHash);
    const data = typeof base64 === 'string' && /^[A-Za-z0-9+/=]+$/.test(base64) && base64.length <= 2_800_000 ? base64 : '';
    // Gli avatar (11/12/2026): "avatar_me_<face>" / "avatar_partner_<face>", one picture per face.
    const avatarSlot = /^avatar_(me|partner)_(normale|felice|dorme|innamorato|giu|malato|stanco|teso|festa|occhiolino)$/.test(slot);
    if (!plugin || !safeHash || !data || !(avatarSlot || ['pair', 'me', 'partner', 'memories', 'memories_wide', 'lavagna', 'lavagna_night'].includes(slot)) || typeof plugin.writeNoiPortrait !== 'function') return false;
    await plugin.writeNoiPortrait({ ownerHash: safeHash, data, slot });
    return true;
  }

  // Logout: snapshot, action state, cached photo and send credential.
  async function clearWidgets() {
    const plugin = widgetBridge();
    if (!plugin) return false;
    if (typeof plugin.clearAll === 'function') await plugin.clearAll();
    else if (typeof plugin.clearSnapshot === 'function') await plugin.clearSnapshot();
    else return false;
    return true;
  }

  async function getWidgetDeviceIdentity() {
    const plugin = widgetBridge();
    if (!plugin || typeof plugin.getDeviceIdentity !== 'function') return null;
    const result = await plugin.getDeviceIdentity();
    const deviceId = typeof result?.deviceId === 'string' ? result.deviceId : '';
    return /^[0-9a-f-]{36}$/i.test(deviceId) ? { deviceId } : null;
  }

  // functionsUrl: the Edge address of this build (production or staging),
  // so the widget sends to the server that issued the token. Native accepts
  // only the two US projects (UsWidgetEndpoints).
  async function storeWidgetActionCredential(ownerHash, token, expiresAt = '', { functionsUrl = '' } = {}) {
    const plugin = widgetBridge();
    const safeHash = validOwnerHash(ownerHash);
    const safeToken = typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : '';
    const safeUrl = /^https:\/\/[a-z0-9]{20}\.supabase\.co\/functions\/v1$/.test(functionsUrl) ? functionsUrl : '';
    if (!plugin || !safeHash || !safeToken || typeof plugin.setActionCredential !== 'function') return false;
    await plugin.setActionCredential({ ownerHash: safeHash, token: safeToken, expiresAt: safeInstant(expiresAt), ...(safeUrl ? { functionsUrl: safeUrl } : {}) });
    return true;
  }

  async function clearWidgetActionCredential() {
    const plugin = widgetBridge();
    if (!plugin || typeof plugin.clearActionCredential !== 'function') return false;
    await plugin.clearActionCredential();
    return true;
  }

  // Countdown left the widgets on 04/11/2026; the Post-it took its place.
  const WIDGET_KINDS = ['think', 'postit', 'noi', 'photo', 'daily', 'message', 'memories', 'status', 'lavagna'];

  async function getInstalledWidgets() {
    const plugin = widgetBridge();
    if (!plugin || typeof plugin.getInstalledWidgets !== 'function') return { installed: {}, pinSupported: false, vendor: 'web' };
    const result = await plugin.getInstalledWidgets();
    const installed = {};
    for (const kind of WIDGET_KINDS) installed[kind] = Math.max(0, Number(result?.installed?.[kind]) || 0);
    return {
      installed,
      pinSupported: result?.pinSupported === true,
      vendor: ['xiaomi', 'samsung', 'android'].includes(result?.vendor) ? result.vendor : 'android'
    };
  }

  async function requestWidgetPin(kind) {
    const plugin = widgetBridge();
    if (!plugin || !WIDGET_KINDS.includes(kind) || typeof plugin.requestPin !== 'function') return { supported: false, requested: false };
    try {
      const result = await plugin.requestPin({ kind });
      // A phone that cannot place widgets by itself gives the steps instead (14/11/2026).
      const steps = typeof result?.steps === 'string' ? result.steps.trim().slice(0, 200) : '';
      return { supported: result?.supported === true, requested: result?.requested === true, steps };
    } catch (_) {
      return { supported: false, requested: false };
    }
  }

  async function openWidgetSettings() {
    const plugin = widgetBridge();
    if (!plugin || typeof plugin.openWidgetSettings !== 'function') return false;
    try { return (await plugin.openWidgetSettings())?.opened !== 'none'; }
    catch (_) { return false; }
  }

  function listenForWidgetPinned(handler) {
    const plugin = widgetBridge();
    if (!plugin || typeof plugin.addListener !== 'function' || typeof handler !== 'function') return Promise.resolve(null);
    return Promise.resolve(plugin.addListener('widgetPinned', handler)).catch(() => null);
  }

  async function getNativeLaunchUrl() {
    const app = getNativeApp();
    if (!app || typeof app.getLaunchUrl !== 'function') return null;
    try { return await app.getLaunchUrl(); }
    catch (_) { return null; }
  }

  // One native listener; every opened link goes to every handler (the widgets'
  // us://widget links, the invite's https://…/invito links since 29/10/2026).
  const appUrlHandlers = new Set();
  function listenForNativeAppUrl(handler) {
    if (!isNative || typeof handler !== 'function') return Promise.resolve(null);
    appUrlHandlers.add(handler);
    if (nativeAppUrlListener) return nativeAppUrlListener;
    const app = getNativeApp();
    if (!app || typeof app.addListener !== 'function') return Promise.resolve(null);
    const fanOut = (event) => { for (const each of appUrlHandlers) { try { each(event); } catch (_) {} } };
    nativeAppUrlListener = Promise.resolve(app.addListener('appUrlOpen', fanOut)).catch(() => {
      nativeAppUrlListener = null;
      return null;
    });
    return nativeAppUrlListener;
  }

  window.UsPlatform = Object.freeze({
    isNative,
    platformName,
    // App Review 5.1.1(iv), 23/12/2026: where Apple reviews, our words before a permission end only in
    // the system's own question. «Continua», never «Attiva» nor «Non ora».
    asksPlainly: platformName === 'ios',
    canUseServiceWorker: !isNative,
    canUseWebPush: !isNative,
    canUsePwaUpdates: !isNative,
    canUsePrivateWebMediaCache: !isNative,
    isPluginAvailable,
    getNativePlugin,
    haptic,
    vibrateFor,
    shareNativeFiles,
    listenForNativeBackButton,
    exitNativeApp,
    hasWidgetBridge,
    activateWidgetAccount,
    writeWidgetSnapshot,
    readWidgetSnapshot,
    writeWidgetPhoto,
    writeWidgetNoiPortrait,
    clearWidgets,
    getWidgetDeviceIdentity,
    storeWidgetActionCredential,
    clearWidgetActionCredential,
    getInstalledWidgets,
    requestWidgetPin,
    openWidgetSettings,
    listenForWidgetPinned,
    readNativeBattery,
    getNativeLaunchUrl,
    listenForNativeAppUrl
  });
})();
