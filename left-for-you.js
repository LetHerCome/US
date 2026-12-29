((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.UsLeftForYou = api;
})(typeof window !== 'undefined' ? window : globalThis, () => {
  'use strict';

  const kinds = new Set(['text', 'photo', 'audio', 'video', 'music']);
  // Bencho voice-note interaction, adapted to the real US recorder/player.
  // Tap once to start, tap the same control again to stop: no hold gesture.
  const VOICE_NOTE_BARS = 28;
  const VOICE_SAMPLE_MS = 70;
  const VOICE_MIN_MS = 500;
  const VOICE_MAX_MS = 30000;
  // Video in 1.0: up to 30 seconds and 20 MB, checked before anything is uploaded.
  const VIDEO_MAX_BYTES = 20 * 1024 * 1024;
  const VIDEO_MAX_SECONDS = 30;
  const VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
  // «Fai un video» inside US (27/11): the phone camera at full quality filled
  // 20 MB in ~10 s. Here the quality is ours: ~720p H.264 at 3 Mbit/s plus AAC
  // at 128 kbit/s = 3.128 Mbit/s, about 11.7 MB (11.2 MiB) for 30 s, so the
  // encoder may overshoot by ~75% before reaching 20 MB. If it does anyway,
  // the recording stops itself at 18.5 MB and the take stays usable.
  const VIDEO_RECORD_VIDEO_BPS = 3000000;
  const VIDEO_RECORD_AUDIO_BPS = 128000;
  const VIDEO_RECORD_GUARD_BYTES = Math.floor(18.5 * 1024 * 1024);
  const VIDEO_RECORD_SLICE_MS = 1000;
  // MP4 only (H.264 + AAC), so the file is the same as a gallery MP4 for the
  // checks, the bucket and the other phone. No MP4 recorder: the phone camera.
  const VIDEO_RECORD_TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.4D401F,mp4a.40.2'];
  const CAMERA_DENIED_EVENT = 'uscamerapermissiondenied';
  const RECEIVER_AUDIO_STEPS = 5;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  let activeAudioPlayer = null;
  let items = [];
  let currentIndex = 0;
  let activeItem = null;
  let busy = false;
  let profiles = new Map();

  // M5F — unified envelope state machine (ONE control, no parallel system).
  // State A closed: at least one unseen item. State B open: everything seen.
  // Until the first server answer resolves, the control stays neutral/loading
  // and is safely non-interactive (never exposes closed/open prematurely).
  let unseenCount = 0;
  let envelopeResolved = false;
  let lastRenderedItemId = null;
  let envelopeOpeningTimer = null;
  let realtimeChannel = null;

  // M5F sender composer state.
  const composer = {
    kind: 'text',
    sending: false,
    // Capsula del tempo (13/12/2026): «Da aprire il…» chosen in the composer.
    capsule: false,
    recordingState: 'idle',
    recording: null,
    mediaRecorder: null,
    mediaStream: null,
    recordingChunks: [],
    recordingDiscarded: false,
    recordingStartedAt: 0,
    recordingTimer: null,
    recordingVisualizer: null,
    recordingMaxTimer: null,
    recordingLevels: [],
    recordingAudioContext: null,
    recordingAnalyser: null,
    recordingAnalyserData: null,
    recordingSource: null,
    previewRaf: 0,
    previewScrubbing: false,
    cameraStream: null,
    cameraFacing: 'environment',
    cameraCapture: null,
    cameraOpen: false,
    cameraRequestId: 0,
    cameraMode: 'photo',
    videoRecorder: null,
    videoChunks: [],
    videoBytes: 0,
    videoStartedAt: 0,
    videoTicker: null,
    videoMaxTimer: null,
    videoStopReason: '',
    videoEndedAt: 0,
    videoCapture: null,
    videoTake: null,
    photoPreview: null,
  };
  // Captions are optional and only for a photo or a vocale (the server keeps
  // up to 280 characters for media kinds).
  const CAPTION_MAX = 280;
  const CAPTION_FIELDS = { photo: 'leftForYouComposerPhotoCaption', audio: 'leftForYouComposerAudioCaption' };

  function getClient() {
    try { return sb; } catch (_) { return window.sb || null; }
  }

  const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  // M5H — Spotify track link canonicalization, shared by the composer's manual
  // fallback and the receiver's embed. Track links only: playlists/albums/
  // artists/arbitrary hosts are rejected so the receiver never embeds them.
  const SPOTIFY_TRACK_ID_RE = /^[0-9A-Za-z]{22}$/;
  function extractSpotifyTrackId(raw) {
    const value = String(raw || '').trim();
    if (!value) return null;
    const uriMatch = value.match(/^spotify:track:([0-9A-Za-z]{22})$/);
    if (uriMatch) return uriMatch[1];
    let url;
    try { url = new URL(value); } catch (_) { return null; }
    if (url.protocol !== 'https:' || url.hostname !== 'open.spotify.com') return null;
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments.length === 2 && segments[0] === 'track') {
      return SPOTIFY_TRACK_ID_RE.test(segments[1]) ? segments[1] : null;
    }
    if (segments.length === 3 && /^intl-[a-z]{2,5}$/i.test(segments[0]) && segments[1] === 'track') {
      return SPOTIFY_TRACK_ID_RE.test(segments[2]) ? segments[2] : null;
    }
    return null;
  }
  function canonicalSpotifyTrackUrl(id) { return `https://open.spotify.com/track/${id}`; }
  function spotifyEmbedUrl(id) { return `https://open.spotify.com/embed/track/${id}`; }

  // ---- Bencho Step Player adapted to real received audio ----
  const AUDIO_PLAY_L = [6.5, 4, 13.25, 8, 13.25, 16, 6.5, 20];
  const AUDIO_PAUSE_L = [6, 4, 10, 4, 10, 20, 6, 20];
  const AUDIO_PLAY_R = [13.25, 8, 20, 12, 20, 12, 13.25, 16];
  const AUDIO_PAUSE_R = [14, 4, 18, 4, 18, 20, 14, 20];

  function audioQuad(a, b, t) {
    let d = '';
    for (let i = 0; i < 8; i += 2) {
      const x = a[i] + (b[i] - a[i]) * t;
      const y = a[i + 1] + (b[i + 1] - a[i + 1]) * t;
      d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
    }
    return `${d}Z`;
  }

  function reducedMotion() {
    return Boolean(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  }

  function renderAudioStepPlayerMarkup(mediaUrl) {
    const src = escapeHtml(mediaUrl || '');
    const steps = Array.from({ length: RECEIVER_AUDIO_STEPS }, (_, index) =>
      `<button type="button" class="left-for-you-spl-dot" data-left-audio-step="${index}" aria-label="Vai al tratto ${index + 1}"${index === 0 ? ' aria-current="step"' : ''}><i class="left-for-you-spl-ink"></i></button>`
    ).join('');
    const left = audioQuad(AUDIO_PLAY_L, AUDIO_PAUSE_L, 0);
    const right = audioQuad(AUDIO_PLAY_R, AUDIO_PAUSE_R, 0);
    return `<div class="left-for-you-step-player" data-left-audio-player data-playing="false">
      <audio data-left-audio-el preload="metadata" src="${src}" hidden></audio>
      <div class="left-for-you-spl-row">
        <div class="left-for-you-spl-slab"><div class="left-for-you-spl-track">${steps}</div></div>
        <div class="left-for-you-spl-slab left-for-you-spl-tool">
          <button type="button" class="left-for-you-spl-go" data-left-audio-toggle aria-label="Riproduci">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path data-left-audio-mark-l d="${left}"></path><path data-left-audio-mark-r d="${right}"></path></svg>
          </button>
        </div>
      </div>
      <span class="left-for-you-spl-time" data-left-audio-time>0:00</span>
    </div>`;
  }

  function morphAudioPlayerMark(player, playing) {
    if (!player) return;
    const left = player.querySelector('[data-left-audio-mark-l]');
    const right = player.querySelector('[data-left-audio-mark-r]');
    if (!left || !right) return;
    const target = playing ? 1 : 0;
    const from = Number(player.dataset.markT || 0);
    if (reducedMotion()) {
      player.dataset.markT = String(target);
      left.setAttribute('d', audioQuad(AUDIO_PLAY_L, AUDIO_PAUSE_L, target));
      right.setAttribute('d', audioQuad(AUDIO_PLAY_R, AUDIO_PAUSE_R, target));
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const u = Math.min(1, (now - start) / 260);
      const eased = 1 - Math.pow(1 - u, 4);
      const t = from + (target - from) * eased;
      player.dataset.markT = String(t);
      left.setAttribute('d', audioQuad(AUDIO_PLAY_L, AUDIO_PAUSE_L, t));
      right.setAttribute('d', audioQuad(AUDIO_PLAY_R, AUDIO_PAUSE_R, t));
      if (u < 1 && player.isConnected) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function wakeAudioSteps(player, from, to) {
    if (!player || reducedMotion() || from === to || from < 0) return;
    const dots = [...player.querySelectorAll('[data-left-audio-step]')];
    const direction = to > from ? 1 : -1;
    let order = 0;
    for (let i = from + direction; direction > 0 ? i <= to : i >= to; i += direction) {
      const dot = dots[i];
      if (!dot) continue;
      dot.classList.remove('is-wake');
      dot.style.setProperty('--wake-delay', `${order * 52}ms`);
      void dot.offsetWidth;
      dot.classList.add('is-wake');
      setTimeout(() => dot.classList.remove('is-wake'), 520 + order * 52);
      order += 1;
    }
  }

  function paintAudioStepPlayer(player) {
    if (!player?.isConnected) return;
    const audio = player.querySelector('[data-left-audio-el]');
    const dots = [...player.querySelectorAll('[data-left-audio-step]')];
    const time = player.querySelector('[data-left-audio-time]');
    if (!audio || !dots.length) return;
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const ratio = duration ? clamp(audio.currentTime / duration, 0, 1) : 0;
    const scaled = ratio * dots.length;
    const step = ratio >= 1 ? dots.length - 1 : Math.min(dots.length - 1, Math.floor(scaled));
    const local = ratio >= 1 ? 1 : clamp(scaled - step, 0, 1);
    const previous = Number(player.dataset.stepIndex ?? -1);
    if (previous !== step) {
      wakeAudioSteps(player, previous, step);
      player.dataset.stepIndex = String(step);
    }
    dots.forEach((dot, index) => {
      const current = index === step;
      const done = index < step || ratio >= 1;
      dot.setAttribute('aria-current', current ? 'step' : 'false');
      dot.dataset.state = done && !current ? 'done' : current ? 'current' : 'next';
      dot.style.setProperty('--fill', String(done && !current ? 1 : current ? local : 0));
    });
    if (time) {
      const current = formatRecordingDuration(audio.currentTime || 0);
      const total = duration ? formatRecordingDuration(duration) : '0:00';
      time.textContent = `${current} / ${total}`;
    }
  }

  function stopActiveAudioPlayer() {
    const player = activeAudioPlayer;
    if (!player) return;
    if (player._raf) cancelAnimationFrame(player._raf);
    player._raf = 0;
    const audio = player.querySelector?.('[data-left-audio-el]');
    if (audio && !audio.paused) audio.pause();
    activeAudioPlayer = null;
  }

  function runAudioPlayer(player) {
    if (!player) return;
    if (player._raf) cancelAnimationFrame(player._raf);
    const tick = () => {
      paintAudioStepPlayer(player);
      const audio = player.querySelector('[data-left-audio-el]');
      if (audio && !audio.paused && !audio.ended && player.isConnected) player._raf = requestAnimationFrame(tick);
      else player._raf = 0;
    };
    player._raf = requestAnimationFrame(tick);
  }

  function bindAudioStepPlayer(scope) {
    stopActiveAudioPlayer();
    const player = scope?.querySelector?.('[data-left-audio-player]');
    if (!player) return;
    const audio = player.querySelector('[data-left-audio-el]');
    const toggle = player.querySelector('[data-left-audio-toggle]');
    const dots = [...player.querySelectorAll('[data-left-audio-step]')];
    if (!audio || !toggle) return;
    activeAudioPlayer = player;
    player.dataset.stepIndex = '-1';
    player.dataset.markT = '0';

    const setPlaying = (playing) => {
      player.dataset.playing = playing ? 'true' : 'false';
      toggle.setAttribute('aria-label', playing ? 'Pausa' : 'Riproduci');
      morphAudioPlayerMark(player, playing);
      if (playing) runAudioPlayer(player);
      else paintAudioStepPlayer(player);
    };

    toggle.addEventListener('click', async () => {
      if (audio.paused || audio.ended) {
        if (audio.ended) audio.currentTime = 0;
        try { await audio.play(); } catch (error) { console.warn('[US Left for You] audio play', error); }
      } else audio.pause();
    });
    audio.addEventListener('loadedmetadata', () => paintAudioStepPlayer(player));
    audio.addEventListener('play', () => setPlaying(true));
    audio.addEventListener('pause', () => setPlaying(false));
    audio.addEventListener('ended', () => { setPlaying(false); paintAudioStepPlayer(player); });
    dots.forEach((dot, index) => dot.addEventListener('click', () => {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
      const from = Number(player.dataset.stepIndex ?? 0);
      audio.currentTime = (index / dots.length) * audio.duration;
      wakeAudioSteps(player, from, index);
      paintAudioStepPlayer(player);
    }));
    paintAudioStepPlayer(player);
  }

  const isUnseen = (item) => !item?.seen_at;
  const createdTime = (item) => { const time = Date.parse(item?.created_at || ''); return Number.isFinite(time) ? time : 0; };
  const oldestFirst = (list) => list.slice().sort((a, b) => createdTime(a) - createdTime(b));
  const partner = () => profiles.get(items[0]?.sender_id) || [...profiles.values()].find((p) => p.id !== window.usProfile?.id) || null;
  const labelForKind = (kind) => ({ text: 'Un pensiero', photo: 'Una foto', audio: 'Un vocale', video: 'Un video', music: 'Musica' }[kind] || 'Lasciato per te');

  function renderItemMarkup(item, mediaUrl = '') {
    const kind = kinds.has(item?.kind) ? item.kind : 'text';
    const body = item?.body ? `<p class="left-for-you-note" translate="no">${escapeHtml(item.body)}</p>` : '';
    let content = '';
    if (kind === 'text') content = renderLetterMarkup(item, `<div class="left-for-you-text"${item?.body ? ' translate="no"' : ''}>${escapeHtml(item?.body || 'Un pensiero per te.')}</div>`);
    if (kind === 'photo') {
      const media = `src="${escapeHtml(mediaUrl)}" data-us-media-path="${escapeHtml(item?.media_path||'')}" onerror="usRecoverPrivateImage(this)"`;
      // The letter carries the photo as a strip, as in the mockup; a tap on it shows the whole photo under the envelope.
      content = renderLetterMarkup(item, `<button type="button" class="left-for-you-env-photo" aria-expanded="false" aria-label="Apri la foto"><img ${media} alt="" loading="eager"></button>${body}`)
        + `<img class="left-for-you-photo" ${media} alt="Foto lasciata per te" loading="eager">`;
    }
    if (kind === 'audio') content = `<div class="left-for-you-fumetto">${renderAudioStepPlayerMarkup(mediaUrl)}</div>${body}`;
    if (kind === 'video') content = `<video class="left-for-you-video" controls preload="metadata" playsinline src="${escapeHtml(mediaUrl)}"></video>${body}`;
    if (kind === 'music') {
      const trackId = extractSpotifyTrackId(item?.media_path || '');
      const safeMusicHref = /^https:\/\//i.test(String(item?.media_path || '').trim()) ? item.media_path.trim() : '';
      content = trackId
        ? `<div class="left-for-you-music-embed"><iframe src="${escapeHtml(spotifyEmbedUrl(trackId))}" width="100%" height="152" frameborder="0" allow="encrypted-media" loading="lazy" title="Brano Spotify"></iframe><a class="left-for-you-music-fallback" href="${escapeHtml(canonicalSpotifyTrackUrl(trackId))}" target="_blank" rel="noreferrer noopener">Apri su Spotify ↗</a></div>${body}`
        : safeMusicHref
          ? `<a class="left-for-you-music" href="${escapeHtml(safeMusicHref)}" target="_blank" rel="noreferrer noopener"><span class="left-for-you-music-mark" aria-hidden="true">♪</span><span><b>Apri il brano</b><small>${escapeHtml(safeMusicHref)}</small></span><span aria-hidden="true">↗</span></a>${body}`
          : `<div class="left-for-you-music"><span class="left-for-you-music-mark" aria-hidden="true">♪</span><span><b>Brano</b><small>${escapeHtml(item?.media_path || '')}</small></span></div>${body}`;
    }
    const letter = kind === 'text' || kind === 'photo';
    return `<article class="left-for-you-item${letter ? ' is-letter' : ''}" data-left-kind="${kind}"><div class="left-for-you-kind">${labelForKind(kind)}</div>${content}</article>`;
  }

  // Lasciato per te nuovo (founder 25/11/2026, tavola «US · Lasciato per te»): the sender's
  // character brings an envelope in their colour, sealed with their own shape; it opens
  // by itself after a moment (or at a tap on the seal) and the letter becomes a sheet of
  // paper, a photo a polaroid. Signed with their name and their character.
  function senderOf(item) {
    const profile = profiles.get(item?.sender_id);
    const name = profile?.display_name || (typeof window === 'undefined' ? PARTNER_FALLBACK : partnerName());
    const role = profile?.role === 'beatrice' || profile?.role === 'francesco' ? profile.role : '';
    return { name, role };
  }
  function characterOf(role, size) {
    if (typeof window === 'undefined' || !role) return '';
    try { return window.UsPersonaggi?.character?.(role, { size, reaction: '', mood: '' }) || ''; } catch (_) { return ''; }
  }
  // "oggi alle 9:12", "ieri alle 21:40", "il 3 novembre".
  function leftWhen(value, now = new Date()) {
    const at = new Date(value || '');
    if (Number.isNaN(at.getTime())) return '';
    const time = at.toLocaleTimeString(localeTag(), { hour: 'numeric', minute: '2-digit' });
    const days = Math.round((dayStart(now) - dayStart(at)) / 86400000);
    if (days <= 0) return `oggi alle ${time}`;
    if (days === 1) return `ieri alle ${time}`;
    return ilGiorno(at.toLocaleDateString(localeTag(), { day: 'numeric', month: 'long' }));
  }
  // The words on top: "stamattina", "oggi pomeriggio", "stasera", "ieri", "il 3 novembre".
  function leftMoment(value, now = new Date()) {
    const at = new Date(value || '');
    if (Number.isNaN(at.getTime())) return '';
    const days = Math.round((dayStart(now) - dayStart(at)) / 86400000);
    if (days <= 0) return at.getHours() < 12 ? 'stamattina' : at.getHours() < 18 ? 'oggi pomeriggio' : 'stasera';
    if (days === 1) return 'ieri';
    return ilGiorno(at.toLocaleDateString(localeTag(), { day: 'numeric', month: 'long' }));
  }
  function renderLetterMarkup(item, inner) {
    const { name, role } = senderOf(item);
    const from = escapeHtml(name);
    const when = escapeHtml(leftWhen(item?.created_at));
    return `<div class="left-for-you-env-stage"><div class="left-for-you-env"><div class="left-for-you-env-back"></div>`
      + `<div class="left-for-you-env-letter"><small>Da <span translate="no">${from}</span>${when ? ` · <span>${when}</span>` : ''}</small>${inner}`
      + `<span class="left-for-you-sign"><span translate="no">${from}</span>${characterOf(role, 26)}</span></div>`
      + '<div class="left-for-you-env-front"></div><div class="left-for-you-env-flap"></div>'
      + `<button type="button" class="left-for-you-env-seal" aria-label="Apri la lettera di ${from}"><span class="left-for-you-env-wax">${characterOf(role, 30) || '<svg viewBox="0 0 30 20" aria-hidden="true"><circle cx="11" cy="10" r="9" fill="var(--us-rosa,#ff8fa3)"/><circle cx="19" cy="10" r="9" fill="var(--us-lilla,#b69cff)" style="mix-blend-mode:screen"/></svg>'}</span></button></div></div>`;
  }

  // The seal pops, the flap turns, then the envelope steps away and the paper unfolds (CSS).
  function openLetter(scope) {
    const env = scope?.querySelector?.('.left-for-you-env');
    if (!env || !env.classList?.contains('left-for-you-env') || env.dataset?.opening) return;
    if (env.dataset) env.dataset.opening = '1';
    const flap = env.querySelector('.left-for-you-env-flap');
    const seal = env.querySelector('.left-for-you-env-seal');
    if (reducedMotion() || typeof env.animate !== 'function' || !flap || !seal) { env.classList.add('is-open', 'is-still'); return; }
    seal.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.5 }], { duration: 240, fill: 'forwards' });
    flap.animate([{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(180deg)' }], { duration: 420, delay: 120, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' })
      .finished.then(() => {
        if (!env.isConnected) return;
        env.classList.add('is-open');
        env.getAnimations?.({ subtree: true }).forEach((animation) => animation.cancel());
      })
      .catch(() => {});
  }
  let letterTimer = null;
  function scheduleLetter(scope) {
    clearTimeout(letterTimer);
    letterTimer = setTimeout(() => openLetter(scope), 950);
  }

  function toggleLetterPhoto(button) {
    const item = button.closest('.left-for-you-item');
    if (!item) return;
    const open = item.classList.toggle('is-photo-open');
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Chiudi la foto' : 'Apri la foto');
  }

  function root() { return document.getElementById('leftForYouOverlay'); }
  function setStatus(message, kind = '') {
    const status = document.getElementById('leftForYouStatus');
    if (status) { status.textContent = message || ''; status.dataset.kind = kind; }
  }
  function setVisible(id, visible) { const el = document.getElementById(id); if (el) el.hidden = !visible; }
  const PARTNER_FALLBACK = 'La tua persona';
  function partnerName() { return window.UsIdentity?.current().partnerName || PARTNER_FALLBACK; }
  // The real name when the app has it, otherwise '' so sentences can say
  // "la tua persona" in lower case and with the right article.
  function knownPartnerName() {
    const name = partnerName();
    return name && name !== PARTNER_FALLBACK ? name : '';
  }

  function envelopeEl() { return document.getElementById('leftForYouPartnerEntry'); }

  function applyEnvelopeState({ transition = false } = {}) {
    const el = envelopeEl();
    if (!el) return;
    if (!envelopeResolved) {
      el.classList.add('is-loading');
      el.classList.remove('is-closed');
      el.classList.remove('is-open');
      el.setAttribute('aria-label', 'Lasciato per te');
      el.setAttribute('aria-busy', 'true');
      el.dataset.usAttention = 'off';
      return;
    }
    el.classList.remove('is-loading');
    el.removeAttribute('aria-busy');
    const closed = unseenCount > 0;
    const wasClosed = el.classList.contains('is-closed');
    el.classList.toggle('is-closed', closed);
    el.classList.toggle('is-open', !closed);
    // M10E.1 — personal attention: ON iff THIS recipient has unseen items
    // (unseenCount comes from left_for_you where recipient_id = me). The
    // partner's own unread state never reaches this control.
    el.dataset.usAttention = unseenCount > 0 ? 'on' : 'off';
    const personName = partnerName();
    el.setAttribute('aria-label', closed ? `${personName} ti ha lasciato qualcosa` : `Lascia qualcosa a ${personName}`);
    if (transition && !closed && wasClosed) {
      el.classList.add('is-opening');
      clearTimeout(envelopeOpeningTimer);
      envelopeOpeningTimer = setTimeout(() => el.classList.remove('is-opening'), 400);
    }
    paintCapsuleSeal();
  }

  function updateEntry(count = 0) {
    unseenCount = count;
    applyEnvelopeState({ transition: true });
  }

  // Pure state derivation: unseen >= 1 → closed (State A); zero → open (State B).
  function envelopeStateFor(count = 0) {
    return count > 0 ? 'closed' : 'open';
  }

  function envelopeIsResolved() {
    return envelopeResolved;
  }

  async function loadProfiles() {
    const client = getClient();
    const viewer=window.usProfile,coupleId=viewer?.couple_id;
    if (!viewer || !client) return;
    const { data, error } = await client.from('profiles').select('id,display_name,role,avatar_path,couple_id').eq('couple_id', coupleId);
    if(window.usProfile!==viewer||window.usProfile?.couple_id!==coupleId)return;
    if (error) throw error;
    profiles = new Map((data || []).filter(p=>p.couple_id===coupleId).map((profile) => [profile.id, profile]));
    const other = [...profiles.values()].find((profile) => profile.id !== window.usProfile.id);
    const name = document.getElementById('leftForYouPartnerName');
    const fromName = document.getElementById('leftForYouFromName');
    if (name) name.textContent = partnerName();
    if (fromName) fromName.textContent = partnerName();
    setPartnerAwareComposerLabels();
    applyEnvelopeState();
  }

  async function fetchItems({ preserveActive = false } = {}) {
    const client = getClient();
    if (!window.usProfile || !client) throw new Error('sync_unavailable');
    // Oldest first: things left one after the other are read in the order
    // they were left.
    const { data, error } = await client.from('left_for_you')
      .select('id,sender_id,recipient_id,kind,body,media_path,created_at,seen_at')
      .eq('recipient_id', window.usProfile.id)
      .is('seen_at', null)
      .order('created_at', { ascending: true });
    if (error) throw error;
    const pending = oldestFirst((data || []).filter((item) => kinds.has(item.kind)));
    if (preserveActive && activeItem) {
      // While the viewer is open its order and counter stay put: what is
      // already in this opening keeps its place, new arrivals join the end.
      const opened = items.some((item) => item.id === activeItem.id) ? items : [activeItem];
      const known = new Set(opened.map((item) => item.id));
      items = [...opened, ...pending.filter((item) => !known.has(item.id))];
      currentIndex = Math.max(0, items.findIndex((item) => item.id === activeItem.id));
      updateViewerControls();
    } else {
      items = pending;
      currentIndex = 0;
      activeItem = null;
    }
    envelopeResolved = true;
    updateEntry(pending.length);
    refreshCapsules().catch(() => {});
    return items;
  }

  async function markSeen(item) {
    const client = getClient();
    if (!item || item.seen_at || !client) return;
    const { data, error } = await client.rpc('mark_left_item_seen', { target_item_id: item.id });
    if (error) throw error;
    item.seen_at = data?.seen_at || new Date().toISOString();
    updateEntry(items.filter(isUnseen).length);
  }

  async function mediaUrl(item) {
    if (!item?.media_path || item.kind === 'music') return '';
    if (typeof window.usGetSignedUrl !== 'function') return '';
    return window.usGetSignedUrl(item.media_path);
  }

  // A photo, a vocale or a video counts as opened only once its media has
  // really loaded here. Text and music are on screen as soon as they are drawn.
  const SEEN_WHEN_LOADED = {
    photo: { selector: 'img', events: ['load'], ready: (media) => media.complete && media.naturalWidth > 0 },
    audio: { selector: 'audio', events: ['loadedmetadata', 'loadeddata', 'canplay', 'play'], ready: (media) => media.readyState >= 1 },
    video: { selector: 'video', events: ['loadeddata', 'canplay', 'play'], ready: (media) => media.readyState >= 2 },
  };

  function markSeenWhenShown(item, content) {
    const rule = SEEN_WHEN_LOADED[item?.kind];
    if (!rule) return markSeen(item);
    const media = content?.querySelector?.(rule.selector);
    if (!media || typeof media.addEventListener !== 'function') return undefined;
    let done = false;
    const onLoaded = () => {
      if (done) return;
      done = true;
      rule.events.forEach((name) => media.removeEventListener?.(name, onLoaded));
      // Skipped, replaced or closed before it loaded: it stays waiting.
      if (lastRenderedItemId !== item.id || media.isConnected === false || !root()?.classList.contains('open')) return;
      markSeen(item).catch((error) => console.warn('[US Left for You] seen', error));
    };
    rule.events.forEach((name) => media.addEventListener(name, onLoaded));
    if (rule.ready(media)) onLoaded();
    return undefined;
  }

  function updateViewerControls() {
    const item = items[currentIndex];
    const counter = document.getElementById('leftForYouCounter');
    const next = document.getElementById('leftForYouNext');
    const once = document.getElementById('leftForYouOnce');
    if (counter) counter.textContent = items.length > 1 ? `${currentIndex + 1} di ${items.length}` : '';
    if (next) next.hidden = currentIndex >= items.length - 1;
    if (once) once.hidden = !item || Boolean(item.conserved);
    if (once && item) once.textContent = `Si apre una volta sola. Se vuoi, ${keepWord(item.kind).toLowerCase()}.`;
  }
  // A letter, a photo: «Tienila»; a vocale, a video, a song: «Tienilo».
  function keepWord(kind) { return kind === 'text' || kind === 'photo' ? 'Tienila' : 'Tienilo'; }
  function keptWord(kind) { return kind === 'text' || kind === 'photo' ? '✓ Tenuta' : '✓ Tenuto'; }
  function paintCast(item) {
    const cast = document.getElementById('leftForYouCast');
    const card = document.getElementById('leftForYouCard');
    if (card?.dataset) card.dataset.leftKind = item?.kind || '';
    if (cast) cast.innerHTML = characterOf(senderOf(item).role, item?.kind === 'audio' ? 120 : 104);
  }

  async function renderCurrent() {
    const item = items[currentIndex];
    const content = document.getElementById('leftForYouContent');
    const conserve = document.getElementById('leftForYouConserve');
    if (!item || !content) return;
    activeItem = item;
    content.innerHTML = '<div class="left-for-you-loading-inline" aria-busy="true">Un attimo…</div>';
    const url = await mediaUrl(item);
    const overlay = document.getElementById('leftForYouOverlay');
    if (!overlay?.classList.contains('open') || items[currentIndex]?.id !== item.id) return;
    stopActiveAudioPlayer();
    content.innerHTML = renderItemMarkup(item, url);
    const kindLabel = document.getElementById('leftForYouKind');
    const when = leftMoment(item.created_at);
    if (kindLabel) kindLabel.textContent = when ? `Lasciato per te · ${when}` : `Lasciato per te · ${labelForKind(item.kind)}`;
    paintCast(item);
    if (item.kind === 'audio') bindAudioStepPlayer(content);
    scheduleLetter(content);
    lastRenderedItemId = item.id;
    updateViewerControls();
    if (conserve) {
      conserve.disabled = false;
      conserve.classList.toggle('is-conserved', Boolean(item.conserved));
      conserve.innerHTML = item.conserved ? keptWord(item.kind) : keepWord(item.kind);
    }
    await markSeenWhenShown(item, content);
  }

  function showState(state) {
    setVisible('leftForYouLoading', state === 'loading');
    setVisible('leftForYouEmpty', state === 'empty');
    setVisible('leftForYouError', state === 'error');
    setVisible('leftForYouCard', state === 'ready');
  }

  async function load() {
    showState('loading'); setStatus('');
    try {
      await loadProfiles();
      await fetchItems();
      if (!items.length) { showState('empty'); return; }
      const firstUnseen = items.findIndex(isUnseen);
      if (firstUnseen >= 0) currentIndex = firstUnseen;
      showState('ready');
      await renderCurrent();
    } catch (error) {
      console.warn('[US Left for You]', error);
      showState('error'); setStatus('Non riesco ad aprire questo messaggio.', 'error');
    }
  }

  // Conservati's door, at the bottom of both sheets (moments-albums.js), counts again.
  function announceOpened() {
    if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('us:left-for-you-opened'));
  }

  async function open() {
    const modal = root();
    if (!modal) return;
    modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false');
    announceOpened();
    await load();
    if (!items.length) {
      close();
      openComposer();
    }
  }

  function close() {
    const modal = root();
    if (!modal) return;
    clearTimeout(letterTimer);
    stopActiveAudioPlayer();
    modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true');
    activeItem = null;
    items = [];
    currentIndex = 0;
  }

  async function conserve() {
    const item = items[currentIndex];
    const client = getClient();
    if (!item || busy || item.conserved || !client) return;
    busy = true; const button = document.getElementById('leftForYouConserve');
    if (button) { button.disabled = true; button.textContent = 'Conservo…'; }
    try {
      const { data, error } = await client.rpc('conserve_left_for_you', { target_item_id: item.id });
      if (error) throw error;
      item.conserved = true;
      if (button) { button.classList.add('is-conserved'); button.textContent = keptWord(item.kind); }
      announceOpened();
      if (items[currentIndex] === item) updateViewerControls();
      setStatus(data?.status === 'existing' ? 'Era già nei vostri Conservati.' : 'Nei vostri Conservati.', 'success');
    } catch (error) {
      console.warn('[US Left for You] conserve', error);
      if (button) { button.disabled = false; button.textContent = keepWord(item.kind); }
      setStatus('Non riesco a conservarlo. Riprova.', 'error');
    } finally { busy = false; }
  }

  async function retry() { await load(); }

  // Rispondi: the viewer gives way to the composer, already addressed to the
  // partner who left this (the only person the composer ever writes to).
  function reply() {
    close();
    openComposer({ kind: 'text' });
  }

  // M5F — ONE tap dispatcher: loading → inert; closed → next unseen item; open → sender composer.
  function tap() {
    if (!envelopeResolved) return;
    if (unseenCount > 0) { open(); return; }
    openComposer();
  }

  function alignCurrentToRenderedItem() {
    if (!lastRenderedItemId) return;
    const index = items.findIndex((item) => item.id === lastRenderedItemId);
    if (index >= 0) currentIndex = index;
  }

  function handleIncoming() {
    const overlayOpen = Boolean(root()?.classList.contains('open'));
    return fetchItems({ preserveActive: overlayOpen }).catch(() => {});
  }

  function subscribeRealtime() {
    const client = getClient();
    const me = window.usProfile;
    if (!client || !me || typeof client.channel !== 'function') return;
    if (realtimeChannel) {
      try { client.removeChannel(realtimeChannel); } catch (_) { /* channel already gone */ }
      realtimeChannel = null;
    }
    const receiveChange = () => handleIncoming();
    realtimeChannel = client.channel(`us-left-for-you-${me.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'left_for_you',
        filter: `recipient_id=eq.${me.id}`,
      }, receiveChange)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'left_for_you',
        filter: `recipient_id=eq.${me.id}`,
      }, receiveChange)
      .on('postgres_changes', {
        event: 'DELETE',
        schema: 'public',
        table: 'left_for_you',
        filter: `recipient_id=eq.${me.id}`,
      }, receiveChange);
    realtimeChannel.subscribe();
  }

  // ---- M5F sender composer ----

  function setComposerStatus(message, kind = '', settings = false) {
    const status = document.getElementById('leftForYouComposerStatus');
    if (status) { status.textContent = message || ''; status.dataset.kind = kind; }
    // «Apri le impostazioni» only next to a refused permission, and only where it can open them.
    const open = document.getElementById('leftForYouComposerSettings');
    if (open) open.hidden = !(settings && canOpenAppSettings());
  }

  // "per Bea" / "per la tua persona".
  function composerPartnerName() {
    return knownPartnerName() || 'la tua persona';
  }

  // "a Bea" / "alla tua persona".
  function toPartner() {
    const name = knownPartnerName();
    return name ? `a ${name}` : 'alla tua persona';
  }

  function setPartnerAwareComposerLabels() {
    const title = document.getElementById('leftForYouComposerTitle');
    const send = document.getElementById('leftForYouComposerSend');
    const audioRecord = document.getElementById('leftForYouComposerAudioRecord');
    if (title) title.textContent = `Lascia qualcosa ${toPartner()}`;
    const kicker = document.getElementById('leftForYouComposerKicker');
    // A bare «Per {name}» pattern would catch every untranslated «Per …» text: the kicker picks its language here (02/12/2026).
    if (kicker) kicker.textContent = knownPartnerName() ? `${window.UsI18n?.locale === 'en' ? 'For' : 'Per'} ${knownPartnerName()}` : 'Per voi due';
    const label = document.querySelector('label[for="leftForYouComposerText"]');
    if (label) label.textContent = knownPartnerName() ? `${knownPartnerName()},` : 'Il tuo messaggio';
    const sign = document.getElementById('leftForYouComposerSign');
    if (sign) sign.textContent = typeof window !== 'undefined' ? (window.usProfile?.display_name || '') : '';
    if (send && !composer.sending) send.textContent = sendLabel();
    const text = document.getElementById('leftForYouComposerText');
    if (text) text.placeholder = `Scrivi qualcosa per ${composerPartnerName()}…`;
    if (audioRecord) audioRecord.setAttribute('aria-label', composer.recordingState === 'recording' ? 'Ferma la registrazione' : 'Registra un vocale');
    updateComposerValidity();
  }

  // ---- L3: what happened to the last thing I left ----
  // The sender may read their own rows (RLS) and the couple's Conserva rows.
  // Opened, not kept items are deleted 30 days after opening, so a row older
  // than 30 days may no longer be the last one: then the line stays hidden.
  const LAST_OUTCOME_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
  let lastOutcomeRequest = 0;

  function localeTag() {
    return globalThis.UsI18n?.tag || 'it-IT';
  }

  function dayStart(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  }

  // "oggi alle 21:40", "ieri alle 21:40", "lunedì alle 21:40", "il 3 ottobre alle 21:40".
  function openedWhen(value, now = new Date()) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    const tag = localeTag();
    const time = date.toLocaleTimeString(tag, { hour: 'numeric', minute: '2-digit' });
    const days = Math.round((dayStart(now) - dayStart(date)) / 86400000);
    if (days <= 0) return `oggi alle ${time}`;
    if (days === 1) return `ieri alle ${time}`;
    if (days < 7) return `${date.toLocaleDateString(tag, { weekday: 'long' })} alle ${time}`;
    return `${ilGiorno(date.toLocaleDateString(tag, { day: 'numeric', month: 'long' }))} alle ${time}`;
  }

  function lastOutcomeText(last, { conserved = false, now = new Date() } = {}) {
    if (!last?.created_at) return '';
    const created = Date.parse(last.created_at);
    if (!Number.isFinite(created) || now.getTime() - created > LAST_OUTCOME_MAX_AGE_MS) return '';
    let outcome = 'ancora da aprire';
    if (conserved) outcome = 'conservata';
    else if (last.seen_at) {
      const when = openedWhen(last.seen_at, now);
      outcome = when ? `aperta ${when}` : 'aperta';
    }
    return `L’ultima cosa che hai lasciato ${toPartner()}: ${outcome}.`;
  }

  async function refreshLastOutcome() {
    const line = document.getElementById('leftForYouComposerLast');
    if (!line) return;
    const client = getClient();
    const me = window.usProfile;
    const request = ++lastOutcomeRequest;
    const show = (text) => {
      if (request !== lastOutcomeRequest) return;
      line.textContent = text || '';
      line.hidden = !text;
    };
    if (!client || !me?.id || !me.couple_id) { show(''); return; }
    try {
      const { data, error } = await client.from('left_for_you')
        .select('id,created_at,seen_at')
        .eq('sender_id', me.id)
        .eq('couple_id', me.couple_id)
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) throw error;
      const rows = oldestFirst(Array.isArray(data) ? data : data ? [data] : []);
      const last = rows[rows.length - 1] || null;
      let conserved = false;
      if (last?.seen_at) {
        const { data: kept, error: keptError } = await client.from('conserva_contributions')
          .select('id')
          .eq('source_item_id', last.id)
          .limit(1);
        if (keptError) throw keptError;
        conserved = Array.isArray(kept) ? kept.length > 0 : Boolean(kept);
      }
      if (window.usProfile !== me) { show(''); return; }
      show(lastOutcomeText(last, { conserved }));
    } catch (_) {
      // Only a courtesy line: when it cannot be read it simply is not shown.
      show('');
    }
  }

  function setComposerKind(kind) {
    if (!kinds.has(kind)) return;
    composer.kind = kind;
    document.querySelectorAll('[data-us-composer-kind]').forEach((tab) => {
      const active = tab.dataset.usComposerKind === kind;
      tab.classList.toggle('is-active', kind === tab.dataset.usComposerKind);
      tab.setAttribute('aria-selected', kind === tab.dataset.usComposerKind ? 'true' : 'false');
    });
    document.querySelectorAll('[data-us-composer-panel]').forEach((panel) => {
      // The sheet of paper stays: what is written travels with the photo, the vocale, the video or the song.
      panel.hidden = panel.dataset.usComposerPanel !== kind && panel.dataset.usComposerPanel !== 'text';
    });
    const text = document.getElementById('leftForYouComposerText');
    if (text) text.maxLength = kind === 'text' ? 1000 : CAPTION_MAX;
    updateComposerValidity();
  }

  // Public: window.UsLeftForYou.openComposer(options).
  // options (optional): { kind?: 'text'|'photo'|'voice'|'video'|'music', text?: string }.
  // With text, the text composer opens with it already written (it replaces
  // what was in the box). With only kind, that tab opens. With no argument
  // the composer opens exactly as it was left.
  const COMPOSER_KIND_NAMES = { text: 'text', photo: 'photo', voice: 'audio', audio: 'audio', video: 'video', music: 'music' };
  function applyComposerOptions(options) {
    if (!options || typeof options !== 'object') return;
    if (typeof options.text === 'string') {
      setComposerKind('text');
      const text = document.getElementById('leftForYouComposerText');
      if (text) text.value = options.text.slice(0, 1000);
      return;
    }
    const kind = COMPOSER_KIND_NAMES[options.kind];
    if (kind) setComposerKind(kind);
  }

  // US Plus (02/12/2026): words stay free; 10 things a month with a photo, a
  // voice note, a video or music. The counter shows from 7 (tavola, «Righe»);
  // the server decides, and blocks only once Plus is on sale.
  const PLUS_MEDIA = new Set(['photo', 'audio', 'video', 'music']);
  function paintPlusCounter() {
    const el = document.getElementById('leftForYouPlusCounter');
    if (!el) return;
    const text = window.UsPlus?.counter?.('lasciato') || '';
    el.textContent = text;
    el.hidden = !text;
  }
  function plusStop(error) {
    setComposerStatus('Questo mese hai lasciato 10 cose con foto, voce, video o musica. Le parole restano libere.', 'error');
    if (error) window.UsPlus?.handleError?.(error, { reason: 'lasciato', quiet: true });
    else window.UsPlus?.offer?.('lasciato');
  }
  const plusHost = typeof window !== 'undefined' ? window : null;
  plusHost?.addEventListener?.('us:plus-changed', paintPlusCounter);
  plusHost?.addEventListener?.('us:plus-alt', (event) => {
    if (event?.detail?.reason !== 'lasciato') return;
    setComposerKind('text');
    setComposerStatus('');
    updateComposerValidity();
  });

  function openComposer(options) {
    const overlay = document.getElementById('leftForYouComposerOverlay');
    if (!overlay) return;
    applyComposerOptions(options);
    overlay.classList.add('open'); overlay.setAttribute('aria-hidden', 'false');
    announceOpened();
    refreshLastOutcome();
    setComposerStatus('');
    paintPlusCounter();
    window.UsPlus?.refresh?.();
    setPartnerAwareComposerLabels();
    updateComposerValidity();
    paintCapsuleStrip();
    stopCapsuleTick();
    if (typeof setInterval === 'function') capsuleTick = setInterval(paintCapsuleStrip, 30000);
    refreshCapsules().catch(() => {});
    // The composer must be ready to send: make sure the recipient profile is known.
    if (!partner()) loadProfiles().catch(() => {});
  }

  function closeComposer() {
    const overlay = document.getElementById('leftForYouComposerOverlay');
    if (!overlay) return;
    closeCamera();
    discardRecording();
    resetMusicSearchUi();
    stopCapsuleTick();
    // A capsule left half made does not seal the next message.
    setCapsule(false);
    overlay.classList.remove('open'); overlay.setAttribute('aria-hidden', 'true');
  }

  function selectedComposerFile(kind = composer.kind) {
    if (kind === 'photo' && composer.cameraCapture?.selected && composer.cameraCapture.file) return composer.cameraCapture.file;
    if (kind === 'video' && composer.videoTake?.file) return composer.videoTake.file;
    const id = { photo: 'leftForYouComposerPhotoFile', video: 'leftForYouComposerVideoFile' }[kind];
    return id ? document.getElementById(id)?.files?.[0] || null : null;
  }

  function composerCaption(kind = composer.kind) {
    const id = CAPTION_FIELDS[kind];
    const value = id ? String(document.getElementById(id)?.value || '').trim() : '';
    return value || paperText() || null;
  }
  function paperText() { return String(document.getElementById('leftForYouComposerText')?.value || '').trim(); }

  // ---- L6: the chosen photo is shown, not just its file name ----
  function releasePhotoPreview() {
    const preview = composer.photoPreview;
    composer.photoPreview = null;
    if (preview?.owned && preview.url && typeof window.URL?.revokeObjectURL === 'function') window.URL.revokeObjectURL(preview.url);
  }

  function updatePhotoPreview() {
    const file = selectedComposerFile('photo');
    if (composer.photoPreview?.file !== file) {
      releasePhotoPreview();
      if (file) {
        const fromCamera = Boolean(composer.cameraCapture?.selected && composer.cameraCapture.file === file);
        let url = fromCamera ? composer.cameraCapture.url || '' : '';
        let owned = false;
        if (!url && typeof Blob !== 'undefined' && file instanceof Blob && typeof window.URL?.createObjectURL === 'function') {
          try { url = window.URL.createObjectURL(file); owned = Boolean(url); } catch (_) { url = ''; }
        }
        composer.photoPreview = { file, url, owned };
      }
    }
    const url = composer.photoPreview?.url || '';
    const wrap = document.getElementById('leftForYouComposerPhotoPreview');
    const image = document.getElementById('leftForYouComposerPhotoPreviewImage');
    const actions = document.getElementById('leftForYouComposerPhotoActions');
    const name = document.getElementById('leftForYouComposerPhotoName');
    if (image) { if (url) { if (image.getAttribute?.('src') !== url) image.src = url; } else image.removeAttribute?.('src'); }
    if (wrap) wrap.hidden = !url;
    if (actions) actions.hidden = Boolean(url);
    // Without a preview (a browser that cannot show it) the name still says what was chosen.
    if (name) name.textContent = file && !url ? (file.name || '') : '';
  }

  function clearPhotoChoice() {
    const input = document.getElementById('leftForYouComposerPhotoFile');
    if (input) { try { input.value = ''; } catch (_) { /* read-only in some test shims */ } }
    discardCameraCapture();
    updateComposerValidity();
  }

  // ---- L8: a refused camera or microphone says where to turn it back on ----
  function isPermissionDenied(error) {
    return error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError';
  }

  // «il 3 ottobre», «l’8 dicembre».
  function ilGiorno(day) { return globalThis.usIl?.(day) ?? `il ${day}`; }

  function permissionPlace() {
    if (!window.UsPlatform?.isNative) return 'dalle impostazioni del browser per questo sito';
    if (document.documentElement?.classList?.contains('us-native-ios')) return 'da Impostazioni del telefono › US';
    return 'da Impostazioni del telefono › App › US › Autorizzazioni';
  }

  function permissionDeniedText(device) {
    if (device === 'video') return `Per i video servono la fotocamera e il microfono. Attivali ${permissionPlace()}.`;
    const what = device === 'camera' ? 'la fotocamera' : 'il microfono';
    return `Manca il permesso per ${what}. Attivalo ${permissionPlace()}.`;
  }

  // US's page in the phone's Settings (the widget bridge's helper: app details
  // on Android, Settings › US on iOS). Without it the sentence says the way.
  function canOpenAppSettings() {
    const platform = window.UsPlatform;
    return Boolean(platform?.isNative && typeof platform.openWidgetSettings === 'function' && platform.hasWidgetBridge?.() !== false);
  }

  function showPermissionProblem(device) {
    setComposerStatus(permissionDeniedText(device), 'error', true);
    // The line sits under «Lascia per…»: bring it on screen, it answers the tap just made.
    const shown = document.getElementById('leftForYouComposerSettings');
    const target = shown && !shown.hidden ? shown : document.getElementById('leftForYouComposerStatus');
    try { target?.scrollIntoView?.({ block: 'nearest' }); } catch (_) { /* older engines */ }
  }

  async function openAppSettings() {
    const open = document.getElementById('leftForYouComposerSettings');
    let opened = false;
    try { opened = canOpenAppSettings() && await window.UsPlatform.openWidgetSettings() === true; } catch (_) { opened = false; }
    // Never a dead button: if Settings did not open, the sentence alone stays.
    if (!opened && open) open.hidden = true;
  }

  // Reads only the video's metadata. Unknown (a format the browser cannot
  // read, or no answer in time) is not a refusal: the 20 MB limit still holds.
  function readVideoSeconds(file) {
    return new Promise((resolve) => {
      if (typeof Blob === 'undefined' || !(file instanceof Blob) || typeof URL?.createObjectURL !== 'function') { resolve(null); return; }
      let url = '';
      let probe = null;
      let done = false;
      let timer = null;
      const finish = (value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { probe?.removeAttribute('src'); probe?.load?.(); } catch (_) { /* nothing to release */ }
        if (url) URL.revokeObjectURL(url);
        resolve(Number.isFinite(value) && value > 0 ? value : null);
      };
      try {
        probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.muted = true;
        probe.addEventListener('loadedmetadata', () => finish(probe.duration), { once: true });
        probe.addEventListener('error', () => finish(null), { once: true });
        timer = setTimeout(() => finish(null), 8000);
        url = URL.createObjectURL(file);
        probe.src = url;
      } catch (_) {
        finish(null);
      }
    });
  }

  async function videoProblem(file) {
    if (!file) return '';
    if (file.type && !VIDEO_TYPES.has(file.type)) return 'Questo video non si può inviare. Scegli un video MP4 o MOV.';
    if (file.size > VIDEO_MAX_BYTES) return 'Il video è troppo grande (massimo 20 MB).';
    const seconds = await readVideoSeconds(file);
    if (seconds !== null && seconds > VIDEO_MAX_SECONDS + 0.5) return 'Il video è troppo lungo (massimo 30 secondi).';
    return '';
  }

  // Checked as soon as a video is chosen, so a long one is refused before Send.
  async function checkChosenVideo(input) {
    const file = input?.files?.[0];
    if (!file) return;
    const problem = await videoProblem(file);
    if (!problem || input.files?.[0] !== file) return;
    try { input.value = ''; } catch (_) { /* some test shims keep files read-only */ }
    const slot = document.getElementById('leftForYouComposerVideoName');
    if (slot) slot.textContent = '';
    setComposerStatus(problem, 'error');
    updateComposerValidity();
  }

  function validMusicLink() {
    const value = (document.getElementById('leftForYouComposerMusic')?.value || '').trim();
    return Boolean(extractSpotifyTrackId(value)) && value.length <= 512;
  }

  // ---- M5H Spotify search (composer "music" panel) ----

  const musicSearch = { requestId: 0, timer: null };

  function musicSearchStatusEl() { return document.getElementById('leftForYouMusicSearchStatus'); }
  function setMusicSearchStatus(message, kind = '') {
    const status = musicSearchStatusEl();
    if (status) { status.textContent = message || ''; status.dataset.kind = kind; }
  }

  function renderMusicResults(tracks) {
    const list = document.getElementById('leftForYouMusicResults');
    if (!list) return;
    if (!tracks || !tracks.length) { list.hidden = true; list.innerHTML = ''; return; }
    list.innerHTML = tracks.slice(0, 5).map((track) => {
      const secondary = [track.artist, track.album].filter(Boolean).join(' · ');
      const cover = track.imageUrl
        ? `<img src="${escapeHtml(track.imageUrl)}" alt="" loading="lazy">`
        : '<span class="left-for-you-music-result-fallback" aria-hidden="true">♪</span>';
      const title = escapeHtml(track.title || '');
      const url = escapeHtml(track.spotifyUrl || '');
      return `<li class="left-for-you-music-result"><button type="button" class="left-for-you-music-result-select" data-spotify-id="${escapeHtml(track.id || '')}" data-spotify-title="${title}" data-spotify-artist="${escapeHtml(track.artist || '')}" data-spotify-url="${url}">${cover}<span class="left-for-you-music-result-info" translate="no"><b>${title}</b><small>${escapeHtml(secondary)}</small></span></button><a class="left-for-you-music-result-link" href="${url}" target="_blank" rel="noreferrer noopener" aria-label="Apri ${title} su Spotify">↗</a></li>`;
    }).join('');
    list.hidden = false;
  }

  function setMusicSelection(url, label) {
    const musicInput = document.getElementById('leftForYouComposerMusic');
    if (musicInput) musicInput.value = url || '';
    const selected = document.getElementById('leftForYouMusicSelected');
    const selectedLabel = document.getElementById('leftForYouMusicSelectedLabel');
    if (selectedLabel) selectedLabel.textContent = label || '';
    if (selected) selected.hidden = !url;
    updateComposerValidity();
  }

  function selectMusicResult(el) {
    const url = el?.dataset?.spotifyUrl;
    if (!url) return;
    const title = el.dataset.spotifyTitle || '';
    const artist = el.dataset.spotifyArtist || '';
    setMusicSelection(url, artist ? `${title} — ${artist}` : title);
    const list = document.getElementById('leftForYouMusicResults');
    if (list) { list.hidden = true; list.innerHTML = ''; }
    const search = document.getElementById('leftForYouMusicSearch');
    if (search) search.value = '';
    setMusicSearchStatus('');
    setComposerStatus('');
  }

  function clearMusicSelection() {
    setMusicSelection('', '');
  }

  function resetMusicSearchUi() {
    musicSearch.requestId += 1;
    clearTimeout(musicSearch.timer);
    musicSearch.timer = null;
    renderMusicResults([]);
    setMusicSearchStatus('');
  }

  // M5H — bounded, privacy-safe status text. Reads only the small {error:"code"}
  // body the Edge Function returns (never raw diagnostics); any parsing failure
  // safely falls back to the ordinary rate-limit copy.
  async function musicSearchErrorMessage(error) {
    const status = error?.context?.status;
    if (status !== 429) return 'Ricerca non disponibile ora. Puoi incollare il link.';
    let code = null;
    if (typeof error?.context?.json === 'function') {
      try { code = (await error.context.json())?.error || null; } catch (_) { code = null; }
    }
    if (code === 'quota_exceeded') return 'Hai esaurito le ricerche Spotify per ora. Riprova più tardi.';
    return 'Troppe ricerche su Spotify, riprova tra poco.';
  }

  async function runMusicSearch(query) {
    const client = getClient();
    const requestId = ++musicSearch.requestId;
    setMusicSearchStatus('Cerco…', 'loading');
    if (!client?.functions?.invoke) { setMusicSearchStatus('Ricerca non disponibile ora. Puoi incollare il link.', 'error'); return; }
    try {
      const { data, error } = await client.functions.invoke('spotify-search', { body: { query } });
      if (requestId !== musicSearch.requestId) return; // a newer search superseded this one
      if (error) {
        setMusicSearchStatus(await musicSearchErrorMessage(error), 'error');
        renderMusicResults([]);
        return;
      }
      const tracks = Array.isArray(data?.tracks) ? data.tracks.slice(0, 5) : [];
      setMusicSearchStatus(tracks.length ? '' : 'Nessun brano trovato.');
      renderMusicResults(tracks);
    } catch (error) {
      if (requestId !== musicSearch.requestId) return;
      console.warn('[US Left for You] spotify search', error);
      setMusicSearchStatus('Ricerca non disponibile ora. Puoi incollare il link.', 'error');
      renderMusicResults([]);
    }
  }

  function scheduleMusicSearch(rawValue) {
    const trimmed = String(rawValue || '').trim();
    clearTimeout(musicSearch.timer);
    if (trimmed.length < 2) {
      musicSearch.requestId += 1;
      musicSearch.timer = null;
      renderMusicResults([]);
      setMusicSearchStatus('');
      return;
    }
    musicSearch.timer = setTimeout(() => runMusicSearch(trimmed), 350);
  }

  function composerCanSend() {
    if (composer.sending) return false;
    if (composer.kind === 'text') return Boolean((document.getElementById('leftForYouComposerText')?.value || '').trim());
    if (composer.kind === 'photo' || composer.kind === 'video') return Boolean(selectedComposerFile());
    if (composer.kind === 'audio') return Boolean(composer.recording?.ready && composer.recording.file);
    if (composer.kind === 'music') return validMusicLink();
    return false;
  }

  function updateComposerValidity() {
    const count = document.getElementById('leftForYouComposerCount');
    if (count) count.textContent = `${(document.getElementById('leftForYouComposerText')?.value || '').length} / ${composer.kind === 'text' ? 1000 : CAPTION_MAX}`;
    const button = document.getElementById('leftForYouComposerSend');
    if (button) button.disabled = !composerCanSend();
    updateRecorderUi();
    updatePhotoPreview();
    return composerCanSend();
  }

  function releaseCameraStream(stream = composer.cameraStream) {
    for (const track of stream?.getTracks?.() || stream?.tracks || []) {
      try { track.stop?.(); } catch (_) { /* already stopped */ }
    }
    if (!stream || stream === composer.cameraStream) composer.cameraStream = null;
    const preview = document.getElementById('leftForYouCameraPreview');
    if (preview && (!stream || preview.srcObject === stream)) preview.srcObject = null;
  }

  function setCameraStatus(message, kind = '') {
    const status = document.getElementById('leftForYouCameraStatus');
    if (status) { status.textContent = message || ''; status.dataset.kind = kind; }
  }

  function updateCameraUi() {
    const overlay = document.getElementById('leftForYouCameraOverlay');
    const preview = document.getElementById('leftForYouCameraPreview');
    const captured = document.getElementById('leftForYouCameraCaptured');
    const capture = document.getElementById('leftForYouCameraCapture');
    const use = document.getElementById('leftForYouCameraUse');
    const retake = document.getElementById('leftForYouCameraRetake');
    const switcher = document.getElementById('leftForYouCameraSwitch');
    const video = composer.cameraMode === 'video';
    const take = video ? composer.videoCapture : composer.cameraCapture;
    const hasCapture = Boolean(take);
    const recording = Boolean(composer.videoRecorder);
    if (overlay) {
      overlay.classList.toggle('open', composer.cameraOpen);
      overlay.setAttribute('aria-hidden', composer.cameraOpen ? 'false' : 'true');
      overlay.setAttribute('data-mode', video ? 'video' : 'photo');
    }
    // One viewfinder, two uses: the words say which.
    const kicker = document.getElementById('leftForYouCameraKicker');
    if (kicker) kicker.textContent = video ? 'VIDEO PRIVATO' : 'FOTO PRIVATA';
    const title = document.getElementById('leftForYouCameraTitle');
    if (title) title.textContent = video ? 'Fai un video' : 'Scatta una foto';
    if (preview) preview.hidden = hasCapture;
    if (captured) { captured.hidden = video || !hasCapture; if (!video && hasCapture && take.url) captured.src = take.url; }
    const recorded = document.getElementById('leftForYouCameraRecorded');
    if (recorded) {
      recorded.hidden = !video || !hasCapture;
      if (video && hasCapture && take.url) { if (recorded.getAttribute?.('src') !== take.url) recorded.src = take.url; } else if (recorded.getAttribute?.('src')) { recorded.pause?.(); recorded.removeAttribute('src'); }
    }
    if (capture) {
      capture.hidden = hasCapture;
      capture.classList?.toggle('is-video', video);
      capture.classList?.toggle('is-recording', recording);
      capture.setAttribute('aria-label', video ? (recording ? 'Ferma il video' : 'Inizia il video') : 'Scatta foto');
      capture.setAttribute('aria-pressed', video && recording ? 'true' : 'false');
    }
    if (use) { use.hidden = !hasCapture; use.textContent = video ? 'Usa video' : 'Usa foto'; }
    if (retake) retake.hidden = !hasCapture;
    // A recording keeps its camera: switching would end the stream it records.
    if (switcher) switcher.hidden = hasCapture || recording || switcher.disabled;
    updateVideoTimer();
  }

  function cameraConstraints(facing) {
    if (composer.cameraMode !== 'video') return { video: { facingMode: facing }, audio: false };
    // ~720p at 30 fps: enough for a phone screen, and what the bitrate above is for.
    return { video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, audio: true };
  }

  async function requestCameraStream(facing = composer.cameraFacing) {
    const mediaDevices = window.navigator?.mediaDevices;
    if (!mediaDevices?.getUserMedia) throw new Error('camera_unavailable');
    const requestId = ++composer.cameraRequestId;
    releaseCameraStream();
    try {
      const stream = await mediaDevices.getUserMedia(cameraConstraints(facing));
      if (!composer.cameraOpen || requestId !== composer.cameraRequestId) { releaseCameraStream(stream); return null; }
      composer.cameraStream = stream;
      composer.cameraFacing = facing;
      const preview = document.getElementById('leftForYouCameraPreview');
      if (preview) { preview.srcObject = stream; try { await preview.play?.(); } catch (_) { /* autoplay policy */ } }
      updateCameraUi();
      return stream;
    } catch (error) {
      if (facing === 'environment' && !['NotAllowedError', 'SecurityError'].includes(error?.name)) {
        try { return await requestCameraStream('user'); } catch (_) { /* report below */ }
      }
      throw error;
    }
  }

  // The phone's own camera (27/11): the same file input, opened with capture.
  // Android hands it to the camera app (BridgeWebChromeClient; <queries> in
  // the manifest), iOS to its camera; where capture is ignored (a computer)
  // it is the usual picker. Without a camera type the input is back to the gallery.
  function pickFile(input, cameraType = '') {
    if (!input) return;
    const gallery = input.dataset.accept || (input.dataset.accept = input.getAttribute('accept') || '');
    input.setAttribute('accept', cameraType || gallery);
    if (cameraType) input.setAttribute('capture', 'environment'); else input.removeAttribute('capture');
    input.click();
  }

  async function openCamera() {
    // In the apps «Scatta una foto» is the phone camera; the browser keeps the viewfinder below.
    if (window.UsPlatform?.isNative) { pickFile(document.getElementById('leftForYouComposerPhotoFile'), 'image/*'); return; }
    if (composer.cameraOpen) return;
    composer.cameraMode = 'photo';
    await openViewfinder('camera');
  }

  // Opens the in-app viewfinder for a photo or a video; a refusal says where
  // to turn the permission back on. Resolves false when it did not open.
  async function openViewfinder(device) {
    composer.cameraOpen = true;
    discardCameraCapture();
    composer.cameraFacing = 'environment';
    setCameraStatus('');
    updateCameraUi();
    try {
      const devices = await window.navigator?.mediaDevices?.enumerateDevices?.();
      const switcher = document.getElementById('leftForYouCameraSwitch');
      const hasMultipleCameras = (devices || []).filter((item) => item.kind === 'videoinput').length >= 2;
      if (switcher) { switcher.disabled = !hasMultipleCameras; switcher.hidden = !hasMultipleCameras; }
      await requestCameraStream('environment');
      return true;
    } catch (error) {
      composer.cameraOpen = false;
      releaseCameraStream();
      updateCameraUi();
      if (isPermissionDenied(error)) showPermissionProblem(device);
      else setComposerStatus('Non riesco ad aprire la fotocamera su questo dispositivo.', 'error');
      return isPermissionDenied(error) ? null : false;
    }
  }

  // «Fai un video» (27/11): recorded inside US where the WebView can make an
  // MP4 with a camera and a microphone; elsewhere the phone's own camera.
  function videoRecordingMimeType() {
    const MediaRecorderCtor = window.MediaRecorder;
    if (typeof MediaRecorderCtor?.isTypeSupported !== 'function') return '';
    const supported = (type) => { try { return MediaRecorderCtor.isTypeSupported(type) === true; } catch (_) { return false; } };
    const exact = VIDEO_RECORD_TYPES.find(supported);
    if (exact) return exact;
    // A bare video/mp4 is H.264 + AAC in WebKit; where VP9 fits in MP4 it could be VP9.
    return supported('video/mp4') && !supported('video/mp4;codecs=vp9') ? 'video/mp4' : '';
  }

  function canRecordVideoInApp() {
    return typeof window.navigator?.mediaDevices?.getUserMedia === 'function' && Boolean(videoRecordingMimeType());
  }

  async function openVideoCamera() {
    const input = document.getElementById('leftForYouComposerVideoFile');
    if (!canRecordVideoInApp()) { pickFile(input, 'video/*'); return; }
    if (composer.cameraOpen) return;
    composer.cameraMode = 'video';
    const opened = await openViewfinder('video');
    // No camera here after all (not a refusal): the phone's camera, as before.
    if (opened === false) pickFile(input, 'video/*');
  }

  function closeCamera() {
    cancelVideoRecording();
    composer.cameraOpen = false;
    ++composer.cameraRequestId;
    releaseCameraStream();
    if (composer.cameraCapture?.url && typeof window.URL?.revokeObjectURL === 'function') window.URL.revokeObjectURL(composer.cameraCapture.url);
    composer.cameraCapture = null;
    discardVideoCapture();
    updateCameraUi();
    updateComposerValidity();
  }

  async function switchCamera() {
    if (!composer.cameraOpen || composer.cameraCapture || composer.videoCapture || composer.videoRecorder) return;
    const next = composer.cameraFacing === 'environment' ? 'user' : 'environment';
    try { await requestCameraStream(next); } catch (_) { setCameraStatus('Questa fotocamera non è disponibile.', 'error'); }
  }

  function retakeCameraPhoto() {
    if (!composer.cameraOpen) return;
    if (composer.cameraCapture?.url && typeof window.URL?.revokeObjectURL === 'function') window.URL.revokeObjectURL(composer.cameraCapture.url);
    composer.cameraCapture = null;
    discardVideoCapture();
    setCameraStatus('');
    updateCameraUi();
    requestCameraStream(composer.cameraFacing).catch(() => setCameraStatus('Non riesco a riaprire la fotocamera.', 'error'));
  }

  function useCameraPhoto() {
    if (composer.cameraMode === 'video') { useCameraVideo(); return; }
    if (!composer.cameraCapture) return;
    composer.cameraCapture.selected = true;
    composer.cameraOpen = false;
    ++composer.cameraRequestId;
    releaseCameraStream();
    updateCameraUi();
    updateComposerValidity();
  }

  async function captureCameraPhoto() {
    // The same round button records in video mode: a tap starts, a tap stops.
    if (composer.cameraMode === 'video') { toggleVideoRecording(); return; }
    if (!composer.cameraOpen || !composer.cameraStream) return;
    const preview = document.getElementById('leftForYouCameraPreview');
    const width = preview.videoWidth || preview.clientWidth || 1280;
    const height = preview.videoHeight || preview.clientHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d')?.drawImage(preview, 0, 0, width, height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) { setCameraStatus('Non riesco a catturare la foto. Riprova.', 'error'); return; }
    const file = typeof File === 'function' ? new File([blob], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' }) : blob;
    const url = typeof window.URL?.createObjectURL === 'function' ? window.URL.createObjectURL(blob) : '';
    composer.cameraCapture = { file, url, selected: false };
    // Mockup 041: a white flash, 380ms.
    const flash = document.getElementById('leftForYouCameraFlash');
    if (flash && typeof flash.animate === 'function' && !reducedMotion()) flash.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.2 }, { opacity: 0 }], { duration: 380 });
    releaseCameraStream();
    updateCameraUi();
    updateComposerValidity();
  }

  function discardCameraCapture() {
    if (composer.cameraCapture?.url && typeof window.URL?.revokeObjectURL === 'function') window.URL.revokeObjectURL(composer.cameraCapture.url);
    composer.cameraCapture = null;
    updateComposerValidity();
  }

  // ---- «Fai un video» inside US: record, stop by itself at 30 s, review, use ----
  function revokeObjectUrl(url) {
    if (url && typeof window.URL?.revokeObjectURL === 'function') window.URL.revokeObjectURL(url);
  }

  function clearVideoTimers() {
    if (composer.videoTicker) clearInterval(composer.videoTicker);
    if (composer.videoMaxTimer) clearTimeout(composer.videoMaxTimer);
    composer.videoTicker = null;
    composer.videoMaxTimer = null;
  }

  function updateVideoTimer() {
    const timer = document.getElementById('leftForYouCameraTimer');
    if (!timer) return;
    const show = composer.cameraOpen && composer.cameraMode === 'video' && !composer.videoCapture;
    timer.hidden = !show;
    if (!show) return;
    const recording = Boolean(composer.videoRecorder && composer.videoStartedAt);
    const elapsed = recording ? Math.min(VIDEO_MAX_SECONDS, (Date.now() - composer.videoStartedAt) / 1000) : 0;
    timer.setAttribute('data-recording', recording ? 'true' : 'false');
    timer.textContent = `${formatRecordingDuration(elapsed)} / ${formatRecordingDuration(VIDEO_MAX_SECONDS)}`;
  }

  function toggleVideoRecording() {
    if (composer.videoRecorder) stopVideoRecording();
    else startVideoRecording();
  }

  function startVideoRecording() {
    const stream = composer.cameraStream;
    const MediaRecorderCtor = window.MediaRecorder;
    const mimeType = videoRecordingMimeType();
    if (!composer.cameraOpen || composer.cameraMode !== 'video' || !stream || composer.videoRecorder || composer.videoCapture || !MediaRecorderCtor || !mimeType) return;
    let recorder;
    try {
      recorder = new MediaRecorderCtor(stream, { mimeType, videoBitsPerSecond: VIDEO_RECORD_VIDEO_BPS, audioBitsPerSecond: VIDEO_RECORD_AUDIO_BPS });
    } catch (error) {
      console.warn('[US Left for You] video recorder', error);
      setCameraStatus('Non riesco a registrare il video. Riprova.', 'error');
      return;
    }
    composer.videoRecorder = recorder;
    composer.videoChunks = [];
    composer.videoBytes = 0;
    composer.videoStopReason = '';
    composer.videoEndedAt = 0;
    recorder.ondataavailable = (event) => {
      if (recorder !== composer.videoRecorder || !event.data?.size) return;
      composer.videoChunks.push(event.data);
      composer.videoBytes += event.data.size;
      // An encoder that ignores the bitrate still ends under 20 MB.
      if (composer.videoBytes >= VIDEO_RECORD_GUARD_BYTES && recorder.state === 'recording') stopVideoRecording('size');
    };
    recorder.onerror = (event) => {
      console.warn('[US Left for You] video recorder', event?.error || event);
      if (recorder !== composer.videoRecorder) return;
      composer.videoStopReason = 'error';
      stopVideoRecording('error');
    };
    recorder.onstop = () => finishVideoRecording(recorder);
    try {
      recorder.start(VIDEO_RECORD_SLICE_MS);
    } catch (error) {
      console.warn('[US Left for You] video recorder start', error);
      composer.videoRecorder = null;
      setCameraStatus('Non riesco a registrare il video. Riprova.', 'error');
      updateCameraUi();
      return;
    }
    composer.videoStartedAt = Date.now();
    composer.videoTicker = typeof setInterval === 'function' ? setInterval(updateVideoTimer, 250) : null;
    composer.videoMaxTimer = setTimeout(() => stopVideoRecording('time'), VIDEO_MAX_SECONDS * 1000);
    setCameraStatus('Registrazione in corso. Si ferma da sola a 30 secondi.');
    updateCameraUi();
  }

  function stopVideoRecording(reason = '') {
    const recorder = composer.videoRecorder;
    if (!recorder) return;
    if (!composer.videoStopReason) composer.videoStopReason = reason;
    if (!composer.videoEndedAt) composer.videoEndedAt = Date.now();
    clearVideoTimers();
    if (recorder.state === 'inactive') { finishVideoRecording(recorder); return; }
    try { recorder.stop(); } catch (_) { finishVideoRecording(recorder); }
  }

  function finishVideoRecording(recorder) {
    if (recorder !== composer.videoRecorder) return;
    clearVideoTimers();
    const chunks = composer.videoChunks;
    const reason = composer.videoStopReason;
    const seconds = Math.min(VIDEO_MAX_SECONDS, Math.max(0, ((composer.videoEndedAt || Date.now()) - composer.videoStartedAt) / 1000));
    composer.videoRecorder = null;
    composer.videoChunks = [];
    composer.videoBytes = 0;
    composer.videoStartedAt = 0;
    composer.videoEndedAt = 0;
    composer.videoStopReason = '';
    if (!composer.cameraOpen || composer.cameraMode !== 'video') { updateCameraUi(); return; }
    if (reason === 'error' || !chunks.length) {
      setCameraStatus('Non riesco a registrare il video. Riprova.', 'error');
      updateCameraUi();
      return;
    }
    if (seconds < 1) {
      setCameraStatus('Il video è troppo corto. Riprova.', 'error');
      updateCameraUi();
      return;
    }
    const BlobCtor = window.Blob || globalThis.Blob;
    // MP4 whatever codecs the recorder names: the same type as a gallery MP4 for the checks and the bucket.
    const blob = new BlobCtor(chunks, { type: 'video/mp4' });
    const name = `video-${Date.now()}.mp4`;
    const file = typeof File === 'function' ? new File([blob], name, { type: 'video/mp4' }) : Object.assign(blob, { name });
    const url = typeof window.URL?.createObjectURL === 'function' ? window.URL.createObjectURL(blob) : '';
    composer.videoCapture = { file, url, seconds };
    // Under review the camera is off: «Rifai» turns it back on.
    releaseCameraStream();
    setCameraStatus(reason === 'size' ? `Fermato a ${formatRecordingDuration(seconds)}: il video aveva raggiunto 20 MB.` : '');
    updateCameraUi();
  }

  // Closing the camera mid-recording throws the take away, nothing is kept.
  function cancelVideoRecording() {
    const recorder = composer.videoRecorder;
    if (!recorder) return;
    clearVideoTimers();
    recorder.ondataavailable = null;
    recorder.onstop = null;
    recorder.onerror = null;
    composer.videoRecorder = null;
    composer.videoChunks = [];
    composer.videoBytes = 0;
    composer.videoStartedAt = 0;
    composer.videoEndedAt = 0;
    composer.videoStopReason = '';
    try { if (recorder.state !== 'inactive') recorder.stop(); } catch (_) { /* already stopped */ }
  }

  function discardVideoCapture() {
    revokeObjectUrl(composer.videoCapture?.url);
    composer.videoCapture = null;
  }

  function discardVideoTake() {
    revokeObjectUrl(composer.videoTake?.url);
    composer.videoTake = null;
  }

  // «Usa video»: the same checks as a video from the gallery, then it is the composer's video.
  async function useCameraVideo() {
    const take = composer.videoCapture;
    if (!take) return;
    const problem = await videoProblem(take.file);
    if (take !== composer.videoCapture) return;
    if (problem) { setCameraStatus(problem, 'error'); return; }
    discardVideoTake();
    composer.videoTake = take;
    composer.videoCapture = null;
    const input = document.getElementById('leftForYouComposerVideoFile');
    if (input) { try { input.value = ''; } catch (_) { /* read-only in some test shims */ } }
    const slot = document.getElementById('leftForYouComposerVideoName');
    if (slot) slot.textContent = `Video registrato · ${formatRecordingDuration(take.seconds)}`;
    composer.cameraOpen = false;
    ++composer.cameraRequestId;
    releaseCameraStream();
    setCameraStatus('');
    setComposerStatus('');
    updateCameraUi();
    updateComposerValidity();
  }

  function recordingMimeType() {
    const MediaRecorderCtor = window.MediaRecorder;
    if (!MediaRecorderCtor) return '';
    const candidates = ['audio/webm', 'audio/mp4'];
    return candidates.find((type) => typeof MediaRecorderCtor.isTypeSupported !== 'function' || MediaRecorderCtor.isTypeSupported(type)) || '';
  }

  function releaseMediaStream() {
    for (const track of composer.mediaStream?.getTracks?.() || composer.mediaStream?.tracks || []) {
      try { track.stop(); } catch (_) { /* stream already released */ }
    }
    composer.mediaStream = null;
  }

  function clearRecordingTimer() {
    if (composer.recordingTimer) clearInterval(composer.recordingTimer);
    composer.recordingTimer = null;
    if (composer.recordingMaxTimer) clearTimeout(composer.recordingMaxTimer);
    composer.recordingMaxTimer = null;
  }

  function formatRecordingDuration(seconds) {
    const safe = Math.max(0, Math.floor(Number(seconds) || 0));
    return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
  }

  function voiceResample(source, count = VOICE_NOTE_BARS) {
    const src = Array.isArray(source) ? source : [];
    if (!src.length) return Array(count).fill(0.04);
    return Array.from({ length: count }, (_, index) => {
      const a = Math.floor((index * src.length) / count);
      const b = Math.max(a + 1, Math.floor(((index + 1) * src.length) / count));
      let peak = 0;
      for (let i = a; i < b && i < src.length; i += 1) peak = Math.max(peak, Number(src[i]) || 0);
      return clamp(peak, 0.04, 1);
    });
  }

  function paintVoiceWave(element, levels, progress = null) {
    if (!element) return;
    const sampled = voiceResample(levels, VOICE_NOTE_BARS);
    element.innerHTML = sampled.map((level, index) =>
      `<i class="left-for-you-vn-bar" style="--level:${clamp(level, 0.04, 1).toFixed(3)}" data-played="${progress != null && index / sampled.length <= progress ? 'true' : 'false'}"></i>`
    ).join('');
  }

  function voiceHintText(state) {
    if (state === 'starting') return 'Un attimo…';
    if (state === 'recording') return `Tocca per fermare · massimo ${formatRecordingDuration(VOICE_MAX_MS / 1000)}`;
    if (state === 'ready') return '';
    return 'Tocca per registrare';
  }

  function stopRecordingVisualizer() {
    if (composer.recordingVisualizer) clearInterval(composer.recordingVisualizer);
    composer.recordingVisualizer = null;
    try { composer.recordingSource?.disconnect?.(); } catch (_) { /* already disconnected */ }
    composer.recordingSource = null;
    composer.recordingAnalyser = null;
    composer.recordingAnalyserData = null;
    const ctx = composer.recordingAudioContext;
    composer.recordingAudioContext = null;
    if (ctx?.close) Promise.resolve(ctx.close()).catch(() => {});
  }

  function sampleRecordingLevel() {
    const analyser = composer.recordingAnalyser;
    const data = composer.recordingAnalyserData;
    if (!analyser || !data || composer.recordingState !== 'recording') return;
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i += 1) {
      const centered = (data[i] - 128) / 128;
      sum += centered * centered;
    }
    const rms = Math.sqrt(sum / Math.max(1, data.length));
    const level = clamp(0.04 + rms * 6.8, 0.04, 1);
    composer.recordingLevels.push(level);
    const recent = composer.recordingLevels.slice(-VOICE_NOTE_BARS);
    paintVoiceWave(document.getElementById('leftForYouComposerAudioWave'), recent);
  }

  function startRecordingVisualizer(stream) {
    stopRecordingVisualizer();
    composer.recordingLevels = [];
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioContextCtor) {
      try {
        const ctx = new AudioContextCtor();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.68;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);
        composer.recordingAudioContext = ctx;
        composer.recordingAnalyser = analyser;
        composer.recordingSource = source;
        composer.recordingAnalyserData = new Uint8Array(analyser.fftSize);
        Promise.resolve(ctx.resume?.()).catch(() => {});
      } catch (error) {
        console.warn('[US Left for You] voice analyser', error);
      }
    }
    paintVoiceWave(document.getElementById('leftForYouComposerAudioWave'), []);
    composer.recordingVisualizer = typeof setInterval === 'function' ? setInterval(() => {
      if (composer.recordingAnalyser) sampleRecordingLevel();
      else if (composer.recordingState === 'recording') {
        composer.recordingLevels.push(0.08);
        paintVoiceWave(document.getElementById('leftForYouComposerAudioWave'), composer.recordingLevels.slice(-VOICE_NOTE_BARS));
      }
    }, VOICE_SAMPLE_MS) : null;
  }

  function updateRecordingTimer() {
    const timer = document.getElementById('leftForYouComposerAudioTimer');
    if (!timer || composer.recordingState !== 'recording') return;
    timer.textContent = formatRecordingDuration((Date.now() - composer.recordingStartedAt) / 1000);
  }

  function stopComposerPreview() {
    if (composer.previewRaf) cancelAnimationFrame(composer.previewRaf);
    composer.previewRaf = 0;
    const preview = document.getElementById('leftForYouComposerAudioPreview');
    if (preview && !preview.paused && typeof preview.pause === 'function') preview.pause();
  }

  function paintComposerPreview() {
    const preview = document.getElementById('leftForYouComposerAudioPreview');
    const wave = document.getElementById('leftForYouComposerAudioClipWave');
    const time = document.getElementById('leftForYouComposerAudioPreviewTime');
    const toggle = document.getElementById('leftForYouComposerAudioPreviewToggle');
    if (!preview || !composer.recording) return;
    const duration = Number.isFinite(preview.duration) && preview.duration > 0 ? preview.duration : Number(composer.recording.duration) || 0;
    const progress = duration ? clamp(preview.currentTime / duration, 0, 1) : 0;
    paintVoiceWave(wave, composer.recording.levels || [], progress);
    if (time) time.textContent = formatRecordingDuration(preview.currentTime > 0 ? preview.currentTime : duration);
    if (toggle) {
      toggle.dataset.playing = preview.paused ? 'false' : 'true';
      toggle.setAttribute('aria-label', preview.paused ? 'Riproduci la registrazione' : 'Pausa');
    }
  }

  function runComposerPreview() {
    if (composer.previewRaf) cancelAnimationFrame(composer.previewRaf);
    const tick = () => {
      paintComposerPreview();
      const preview = document.getElementById('leftForYouComposerAudioPreview');
      if (preview && !preview.paused && !preview.ended) composer.previewRaf = requestAnimationFrame(tick);
      else composer.previewRaf = 0;
    };
    composer.previewRaf = requestAnimationFrame(tick);
  }

  async function toggleComposerPreview() {
    const preview = document.getElementById('leftForYouComposerAudioPreview');
    if (!preview || composer.recordingState !== 'ready') return;
    if (preview.paused || preview.ended) {
      if (preview.ended) preview.currentTime = 0;
      try { await preview.play(); } catch (error) { console.warn('[US Left for You] preview play', error); }
    } else preview.pause();
  }

  function seekComposerPreview(clientX) {
    const preview = document.getElementById('leftForYouComposerAudioPreview');
    const wave = document.getElementById('leftForYouComposerAudioClipWave');
    if (!preview || !wave || !Number.isFinite(preview.duration) || preview.duration <= 0) return;
    const box = wave.getBoundingClientRect();
    preview.currentTime = clamp((clientX - box.left) / Math.max(1, box.width), 0, 1) * preview.duration;
    paintComposerPreview();
  }

  function updateRecorderUi() {
    const record = document.getElementById('leftForYouComposerAudioRecord');
    const idle = document.getElementById('leftForYouComposerAudioIdle');
    const rec = document.getElementById('leftForYouComposerAudioRecording');
    const clip = document.getElementById('leftForYouComposerAudioClip');
    const remove = document.getElementById('leftForYouComposerAudioDelete');
    const hint = document.getElementById('leftForYouComposerAudioHint');
    const preview = document.getElementById('leftForYouComposerAudioPreview');
    if (!record) return;
    const state = composer.recordingState;
    record.hidden = false;
    const recording = state === 'recording' || state === 'starting';
    const ready = state === 'ready';
    record.dataset.phase = ready ? 'clip' : recording ? 'rec' : 'idle';
    record.setAttribute('aria-disabled', composer.sending || state === 'starting' ? 'true' : 'false');
    if (ready) {
      record.removeAttribute('role');
      record.tabIndex = -1;
      record.removeAttribute('aria-label');
    } else {
      record.setAttribute('role', 'button');
      record.tabIndex = 0;
      record.setAttribute('aria-label', recording ? 'Registrazione in corso. Tocca per fermare.' : 'Tocca per registrare un vocale');
    }
    record.setAttribute('aria-pressed', recording ? 'true' : 'false');
    if (idle) idle.hidden = state !== 'idle';
    if (rec) rec.hidden = !recording;
    if (clip) clip.hidden = !ready;
    if (remove) remove.hidden = !ready;
    if (hint) {
      const text = voiceHintText(state);
      hint.textContent = text;
      hint.dataset.phase = record.dataset.phase;
      hint.hidden = !text;
    }
    if (preview) {
      if (ready && composer.recording?.url && preview.src !== composer.recording.url) {
        preview.src = composer.recording.url;
        preview.currentTime = 0;
        preview.load?.();
      } else if (!ready) {
        preview.removeAttribute('src');
      }
    }
    if (ready) paintComposerPreview();
    if (state === 'idle') {
      const timer = document.getElementById('leftForYouComposerAudioTimer');
      if (timer) timer.textContent = '0:00';
    }
  }

  function makeRecordedFile(blob) {
    const extension = String(blob?.type || '').includes('mp4') ? 'm4a' : 'webm';
    try { Object.defineProperty(blob, 'name', { value: `voce-${Date.now()}.${extension}` }); } catch (_) { /* Blob remains uploadable */ }
    return blob;
  }

  function discardRecording() {
    composer.recordingDiscarded = true;
    clearRecordingTimer();
    stopComposerPreview();
    stopRecordingVisualizer();
    const recorder = composer.mediaRecorder;
    if (recorder && recorder.state === 'recording') {
      try { recorder.stop(); } catch (_) { /* recorder already stopped */ }
    }
    releaseMediaStream();
    composer.mediaRecorder = null;
    composer.recordingChunks = [];
    if (composer.recording?.url && typeof window.URL?.revokeObjectURL === 'function') window.URL.revokeObjectURL(composer.recording.url);
    composer.recording = null;
    composer.recordingState = 'idle';
    composer.recordingLevels = [];
    updateRecorderUi();
    updateComposerValidity();
  }

  async function startRecording() {
    if (composer.sending || composer.recordingState === 'recording' || composer.recordingState === 'starting') return;
    const mediaDevices = window.navigator?.mediaDevices;
    const MediaRecorderCtor = window.MediaRecorder;
    if (!mediaDevices?.getUserMedia || !MediaRecorderCtor) {
      setComposerStatus('I vocali non si possono registrare su questo dispositivo.', 'error');
      return;
    }
    discardRecording();
    composer.recordingDiscarded = false;
    composer.recordingState = 'starting';
    updateRecorderUi();
    try {
      const stream = await mediaDevices.getUserMedia({ audio: true });
      if (composer.recordingState !== 'starting') {
        for (const track of stream.getTracks?.() || stream.tracks || []) track.stop?.();
        composer.recordingState = 'idle';
        updateRecorderUi();
        return;
      }
      composer.mediaStream = stream;
      composer.recordingChunks = [];
      const mimeType = recordingMimeType();
      const recorder = mimeType ? new MediaRecorderCtor(stream, { mimeType }) : new MediaRecorderCtor(stream);
      composer.mediaRecorder = recorder;
      composer.recordingState = 'recording';
      composer.recordingStartedAt = Date.now();
      startRecordingVisualizer(stream);
      recorder.ondataavailable = (event) => { if (event.data?.size) composer.recordingChunks.push(event.data); };
      recorder.onerror = () => {
        setComposerStatus('Non riesco a registrare il vocale. Riprova.', 'error');
        discardRecording();
      };
      recorder.onstop = () => {
        const ignored = composer.recordingDiscarded;
        const chunks = composer.recordingChunks;
        const tookMs = Date.now() - composer.recordingStartedAt;
        const levels = composer.recordingLevels.slice();
        clearRecordingTimer();
        stopRecordingVisualizer();
        releaseMediaStream();
        composer.mediaRecorder = null;
        composer.recordingChunks = [];
        if (ignored || !chunks.length || tookMs < VOICE_MIN_MS) {
          composer.recordingState = 'idle';
          composer.recording = null;
          composer.recordingLevels = [];
          updateRecorderUi();
          updateComposerValidity();
          return;
        }
        const BlobCtor = window.Blob || globalThis.Blob;
        const blob = new BlobCtor(chunks, { type: recorder.mimeType || chunks[0]?.type || 'audio/webm' });
        const file = makeRecordedFile(blob);
        const url = typeof window.URL?.createObjectURL === 'function' ? window.URL.createObjectURL(blob) : '';
        composer.recording = { ready: true, file, url, duration: tookMs / 1000, levels };
        composer.recordingState = 'ready';
        composer.recordingLevels = levels;
        updateRecorderUi();
        updateComposerValidity();
      };
      recorder.start();
      composer.recordingTimer = typeof setInterval === 'function' ? setInterval(updateRecordingTimer, 200) : null;
      composer.recordingMaxTimer = setTimeout(() => {
        if (composer.recordingState === 'recording') stopRecording();
      }, VOICE_MAX_MS);
      updateRecordingTimer();
      updateRecorderUi();
    } catch (error) {
      console.warn('[US Left for You] recorder', error);
      stopRecordingVisualizer();
      releaseMediaStream();
      composer.mediaRecorder = null;
      composer.recordingState = 'idle';
      updateRecorderUi();
      if (isPermissionDenied(error)) showPermissionProblem('microphone');
      else setComposerStatus('Non riesco ad avviare la registrazione. Riprova.', 'error');
      updateComposerValidity();
    }
  }

  function stopRecording() {
    if (composer.recordingState !== 'recording') return;
    const recorder = composer.mediaRecorder;
    if (!recorder) return;
    clearRecordingTimer();
    stopRecordingVisualizer();
    try { recorder.stop(); } catch (error) {
      console.warn('[US Left for You] recorder stop', error);
      discardRecording();
    }
  }

  // One control, two taps: idle -> recording -> (tap) -> preview. While the
  // microphone permission is pending the control ignores taps; a tap while
  // recording always stops (never discards), so the take is kept for preview.
  function toggleVoiceRecording(event) {
    if (event?.target?.closest?.('#leftForYouComposerAudioClip')) return;
    if (composer.sending) return;
    if (composer.recordingState === 'idle') startRecording();
    else if (composer.recordingState === 'recording') stopRecording();
  }

  function fileExtension(file) {
    const fromName = String(file?.name || '').match(/\.([a-z0-9]{1,8})$/i);
    if (fromName) return fromName[1].toLowerCase();
    const fromType = String(file?.type || '').split('/')[1];
    return (fromType || 'bin').replace(/[^a-z0-9]/gi, '') || 'bin';
  }

  // Bug hunting 18/12/2026: the file goes up before the row. A server that answered
  // with an error code wrote no row, so the file can go; with no answer (network)
  // the row may be there, so the file stays and «Riprova» sends the same one
  // (composer.uploaded) instead of one more copy.
  function sendLeftNoRow(error) {
    return Boolean(error && typeof error.code === 'string' && error.code.trim());
  }
  async function uploadComposerMedia(file, kind, capsule = false) {
    const client = getClient();
    const me = window.usProfile;
    if (!client || !me) throw new Error('sync_unavailable');
    let payload = file;
    let ext = fileExtension(file);
    if (kind === 'photo' && typeof compressImageFile === 'function') {
      try {
        payload = await compressImageFile(file, { maxDimension: 1920, quality: 0.82 });
        ext = 'webp';
      } catch (_) { /* fall back to the original file */ }
    }
    // A capsule's file is a capsule- one: the server keeps it from the other until the day.
    const path = `${me.couple_id}/${me.id}/left/${capsule ? 'capsule-' : ''}${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const { error } = await client.storage.from('us-media').upload(path, payload, {
      contentType: ext === 'webp' ? 'image/webp' : (payload.type || 'application/octet-stream'),
      upsert: false,
      cacheControl: '3600',
    });
    if (error) throw error;
    return path;
  }

  function setComposerBusy(isBusy) {
    composer.sending = isBusy;
    const button = document.getElementById('leftForYouComposerSend');
    if (button) {
      button.disabled = isBusy;
      button.textContent = sendLabel(isBusy);
    }
    updateRecorderUi();
    if (!isBusy) updateComposerValidity();
  }

  function resetComposerInputs() {
    closeCamera();
    discardRecording();
    discardCameraCapture();
    discardVideoTake();
    const text = document.getElementById('leftForYouComposerText');
    if (text) text.value = '';
    document.querySelectorAll('[data-us-composer-panel] input[type="file"]').forEach((input) => { input.value = ''; });
    Object.values(CAPTION_FIELDS).forEach((id) => {
      const caption = document.getElementById(id);
      if (caption) caption.value = '';
    });
    const music = document.getElementById('leftForYouComposerMusic');
    if (music) music.value = '';
    const musicSearchInput = document.getElementById('leftForYouMusicSearch');
    if (musicSearchInput) musicSearchInput.value = '';
    resetMusicSearchUi();
    clearMusicSelection();
    ['Photo', 'Audio', 'Video'].forEach((kind) => {
      const slot = document.getElementById(`leftForYouComposer${kind}Name`);
      if (slot) slot.textContent = '';
    });
    releasePhotoPreview();
    setCapsule(false);
    updateComposerValidity();
  }

  async function send() {
    if (composer.sending) return;
    const client = getClient();
    const me = window.usProfile;
    const other = partner();
    const personName = composerPartnerName();
    if (!client || !me || !other || other.id === me.id) {
      setComposerStatus('La tua persona non è ancora collegata. Riprova tra poco.', 'error');
      return;
    }
    const kind = composer.kind;
    let body = null;
    let mediaPath = null;
    let file = null;
    if (kind === 'text') {
      body = (document.getElementById('leftForYouComposerText')?.value || '').trim();
      if (!body) { setComposerStatus(`Scrivi qualcosa per ${personName}.`, 'error'); return; }
      if (body.length > 1000) { setComposerStatus('Il pensiero è troppo lungo (massimo 1000 caratteri).', 'error'); return; }
    } else if (kind === 'music') {
      const rawMusic = (document.getElementById('leftForYouComposerMusic')?.value || '').trim();
      const trackId = extractSpotifyTrackId(rawMusic);
      if (!trackId) {
        setComposerStatus('Cerca un brano o incolla un link Spotify valido.', 'error');
        return;
      }
      mediaPath = canonicalSpotifyTrackUrl(trackId);
    } else if (kind === 'audio') {
      file = composer.recording?.file;
      if (!file) { setComposerStatus('Registra un vocale prima di lasciarlo.', 'error'); return; }
      if (file.size > 25 * 1024 * 1024) { setComposerStatus('Il vocale è troppo grande (massimo 25 MB).', 'error'); return; }
    } else {
      file = selectedComposerFile(kind);
      if (!file) { setComposerStatus('Scegli qualcosa da lasciare.', 'error'); return; }
      if (kind === 'video') {
        const problem = await videoProblem(file);
        if (problem) { setComposerStatus(problem, 'error'); return; }
      } else if (file.size > 25 * 1024 * 1024) { setComposerStatus('La foto è troppo grande (massimo 25 MB).', 'error'); return; }
    }
    if (kind === 'video' || kind === 'music') body = paperText() || null;
    if (body && kind !== 'text' && body.length > CAPTION_MAX) { setComposerStatus('Con una cosa aggiunta, le parole stanno in 280 caratteri.', 'error'); return; }
    if (CAPTION_FIELDS[kind]) {
      body = composerCaption(kind);
      if (body && body.length > CAPTION_MAX) { setComposerStatus('La didascalia è troppo lunga (massimo 280 caratteri).', 'error'); return; }
    }
    if (!composerCanSend()) {
      setComposerStatus('Completa il contenuto prima di lasciarlo.', 'error');
      return;
    }
    const capsuleDay = composer.capsule ? capsuleChoice() : '';
    if (composer.capsule && !capsuleDay) { setComposerStatus('Scegli un giorno, da domani a un anno da oggi.', 'error'); return; }
    // Over the month's quota: say it before uploading anything (the server checks again).
    if (PLUS_MEDIA.has(kind) && window.UsPlus?.atLimit?.('lasciato')) { plusStop(); return; }
    setComposerBusy(true);
    setComposerStatus('');
    let uploaded = '';
    try {
      if (kind === 'photo' || kind === 'audio' || kind === 'video') {
        const again = composer.uploaded;
        mediaPath = again && again.file === file && again.capsule === Boolean(capsuleDay)
          ? again.path
          : await uploadComposerMedia(file, kind, Boolean(capsuleDay));
        uploaded = mediaPath;
        composer.uploaded = { file, capsule: Boolean(capsuleDay), path: mediaPath };
      }
      const { data: inserted, error } = await client.from('left_for_you').insert({
        couple_id: me.couple_id,
        sender_id: me.id,
        recipient_id: other.id,
        kind,
        body,
        media_path: mediaPath,
        // Noon UTC is that same day in Rome: the server keeps it at 9:00.
        ...(capsuleDay ? { opens_at: `${capsuleDay}T12:00:00Z` } : {}),
      }).select('id').single();
      if (error) throw error;
      composer.uploaded = null;
      if (inserted?.id) window.sendWebPushEvent?.('left_for_you', inserted.id).catch?.(() => {});
      window.UsPlus?.noteGesture?.();
      if (PLUS_MEDIA.has(kind)) window.UsPlus?.refresh?.();
      setComposerStatus(capsuleDay ? `Capsula chiusa: ${personName} la apre ${capsuleDayLabel(Date.parse(`${capsuleDay}T12:00:00Z`))} alle 9 ♡` : `Lasciato per ${personName} ♡`, 'success');
      carryAway();
      resetComposerInputs();
      refreshLastOutcome();
      if (capsuleDay) refreshCapsules().catch(() => {});
      setTimeout(() => { if (!composer.sending) closeComposer(); }, 1100);
    } catch (error) {
      console.warn('[US Left for You] send', error);
      // Refused by the server (the quota too): the uploaded file goes, nothing stays half sent.
      if (uploaded && (sendLeftNoRow(error) || window.UsPlus?.quotaFromError?.(error))) {
        client.storage.from('us-media').remove([uploaded]).catch?.(() => {});
        composer.uploaded = null;
      }
      if (window.UsPlus?.quotaFromError?.(error)) {
        plusStop(error);
        return;
      }
      if (/capsule_day_invalid/.test(String(error?.message || ''))) { setComposerStatus('Scegli un giorno, da domani a un anno da oggi.', 'error'); return; }
      setComposerStatus(`Non riesco a lasciarlo ${toPartner()} ora. Riprova, è ancora qui.`, 'error');
    } finally {
      setComposerBusy(false);
    }
  }

  function carryAway() {
    try {
      const sheet = document.querySelector('#leftForYouComposerOverlay .left-for-you-composer-sheet');
      const target = envelopeEl()?.getBoundingClientRect?.();
      if (!sheet || !target || reducedMotion() || typeof document.createElement !== 'function') return;
      const me = window.UsPersonaggi?.myRole?.();
      const carrier = document.createElement('div');
      carrier.className = 'left-for-you-carrier';
      carrier.setAttribute('aria-hidden', 'true');
      carrier.innerHTML = `<span class="left-for-you-carrier-env"></span>${characterOf(me, 84)}`;
      document.body.appendChild(carrier);
      sheet.classList.add('is-folding');
      const from = carrier.getBoundingClientRect();
      const dx = target.left + target.width / 2 - (from.left + from.width / 2);
      const dy = target.top + target.height / 2 - (from.top + from.height / 2);
      const flight = carrier.animate([
        { transform: 'translateY(60px) scale(.6)', opacity: 0 },
        { transform: 'translateY(0) scale(1)', opacity: 1, offset: 0.35 },
        { transform: `translate(${dx}px, ${dy}px) scale(.2)`, opacity: 0.9, offset: 0.95 },
        { transform: `translate(${dx}px, ${dy}px) scale(.1)`, opacity: 0 }
      ], { duration: 1100, easing: 'cubic-bezier(.4,0,.2,1)' });
      const done = () => { carrier.remove(); sheet.classList.remove('is-folding'); };
      flight.finished.then(done, done);
    } catch (_) { /* the letter left anyway */ }
  }

  // ---- Capsula del tempo (founder, 13/12/2026) ----
  // «Da aprire il…»: a Lasciato per te with a day, opened at 9:00 in Rome. Until
  // then the server tells whoever receives it only when and from whom
  // (left_for_you_capsules): the envelope wears a seal with the days, the
  // composer shows the sealed ones on top with the countdown. On the day the
  // row shows up as a normal Lasciato per te (and a timer reads it at 9 if US is open).
  const ROME = 'Europe/Rome';
  let capsules = { waiting: [], mine: [] };
  let capsuleTimer = null;
  let capsuleTick = null;
  function stopCapsuleTick() {
    if (capsuleTick != null && typeof clearInterval === 'function') clearInterval(capsuleTick);
    capsuleTick = null;
  }
  function romeDay(ms) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: ROME, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  }
  function addDays(day, n) {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function daysBetween(a, b) { return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5); }
  // «il 25 dicembre», «il 1° gennaio», «l’8 dicembre»; in English «on December 25».
  function capsuleDayLabel(ms) {
    if (globalThis.UsI18n?.locale === 'en') return `on ${new Intl.DateTimeFormat('en-US', { timeZone: ROME, day: 'numeric', month: 'long' }).format(new Date(ms))}`;
    const parts = new Intl.DateTimeFormat('it-IT', { timeZone: ROME, day: 'numeric', month: 'long' }).formatToParts(new Date(ms));
    const n = Number(parts.find((p) => p.type === 'day')?.value);
    const month = parts.find((p) => p.type === 'month')?.value || '';
    return n === 1 ? `il 1° ${month}` : n === 8 || n === 11 ? `l’${n} ${month}` : `il ${n} ${month}`;
  }
  function capsuleCountdown(opensMs, nowMs = Date.now()) {
    const left = opensMs - nowMs;
    if (!(left > 0)) return 'si apre adesso';
    const days = daysBetween(romeDay(nowMs), romeDay(opensMs));
    if (days >= 2) return `mancano ${days} giorni`;
    if (days === 1) return 'si apre domani';
    // Whole minutes first, then hours (bug hunting 18/12/2026: 2 h exactly said
    // «2 ore e 1 minuto», 1 h 59 min 30 s «1 ora e 60 minuti»).
    const total = Math.max(1, Math.ceil(left / 6e4));
    const h = Math.floor(total / 60);
    const m = total % 60;
    const mins = `${m} ${m === 1 ? 'minuto' : 'minuti'}`;
    const hours = `${h} ${h === 1 ? 'ora' : 'ore'}`;
    // The verb follows the first number: «manca 1 ora e…», «mancano 20 minuti».
    if (h) return `${h === 1 ? 'manca' : 'mancano'} ${hours}${m ? ` e ${mins}` : ''}`;
    return `${m === 1 ? 'manca' : 'mancano'} ${mins}`;
  }
  // On the seal: «12g», «1g», «oggi».
  function capsuleSealText(opensMs, nowMs = Date.now()) {
    const days = daysBetween(romeDay(nowMs), romeDay(opensMs));
    return days >= 1 ? `${days}g` : 'oggi';
  }
  // Before Christmas the 25th, otherwise tomorrow.
  function defaultCapsuleDay(nowMs = Date.now()) {
    const today = romeDay(nowMs);
    const [y, m, d] = today.split('-').map(Number);
    return m === 12 && d < 24 ? `${y}-12-25` : addDays(today, 1);
  }
  function capsuleBounds(nowMs = Date.now()) {
    const today = romeDay(nowMs);
    return { min: addDays(today, 1), max: addDays(today, 366) };
  }
  function capsuleChoice(nowMs = Date.now()) {
    const value = String(document.getElementById('leftForYouCapsuleDay')?.value || '');
    const { min, max } = capsuleBounds(nowMs);
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= min && value <= max ? value : '';
  }
  function sendLabel(busy = false) {
    const who = composerPartnerName();
    if (composer.capsule) return busy ? 'Chiudo la capsula…' : `Chiudi la capsula per ${who}`;
    return busy ? `Lascio per ${who}…` : `Lascia per ${who}`;
  }
  function setCapsule(on) {
    composer.capsule = Boolean(on);
    const toggle = document.getElementById('leftForYouCapsuleToggle');
    const wrap = document.getElementById('leftForYouCapsuleDayWrap');
    const input = document.getElementById('leftForYouCapsuleDay');
    toggle?.setAttribute?.('aria-pressed', composer.capsule ? 'true' : 'false');
    toggle?.classList?.toggle?.('is-on', composer.capsule);
    if (wrap) wrap.hidden = !composer.capsule;
    if (composer.capsule && input) {
      const { min, max } = capsuleBounds();
      input.min = min;
      input.max = max;
      if (!input.value || input.value < min || input.value > max) input.value = defaultCapsuleDay();
    }
    const send = document.getElementById('leftForYouComposerSend');
    if (send && !composer.sending) send.textContent = sendLabel();
  }
  const capsuleTimes = (list) => (Array.isArray(list) ? list : [])
    .map((c) => ({ id: c?.id, at: Date.parse(c?.opens_at) }))
    .filter((c) => c.id && Number.isFinite(c.at));
  async function refreshCapsules() {
    const client = getClient();
    const me = window.usProfile;
    if (!client || !me) return capsules;
    const quiet = (promise) => Promise.resolve(promise).then((r) => (r?.error ? [] : (r?.data || [])), () => []);
    let waiting = [];
    let mine = [];
    try {
      [waiting, mine] = await Promise.all([
        quiet(client.rpc('left_for_you_capsules')),
        quiet(client.from('left_for_you').select('id,opens_at').eq('sender_id', me.id).is('seen_at', null)
          .gt('opens_at', new Date().toISOString()).order('opens_at', { ascending: true })),
      ]);
    } catch (_) { /* an older server: no capsules */ }
    capsules = { waiting: capsuleTimes(waiting), mine: capsuleTimes(mine) };
    paintCapsuleSeal();
    paintCapsuleStrip();
    scheduleCapsuleOpening();
    return capsules;
  }
  function nextWaiting(nowMs = Date.now()) {
    return capsules.waiting.map((c) => c.at).filter((at) => at > nowMs).sort((a, b) => a - b)[0];
  }
  function paintCapsuleSeal() {
    try { paintCapsuleSealNow(); } catch (_) { /* a page without the envelope's DOM */ }
  }
  function paintCapsuleSealNow() {
    const el = envelopeEl();
    if (!el) return;
    const next = nextWaiting();
    let seal = el.querySelector?.('.us-envelope-seal');
    if (!next) {
      el.dataset.usCapsule = 'off';
      if (seal) seal.hidden = true;
      return;
    }
    if (!seal) {
      seal = document.createElement('span');
      seal.className = 'us-envelope-seal';
      seal.setAttribute('aria-hidden', 'true');
      const icon = document.createElement('span');
      icon.className = 'us-icon';
      icon.dataset.usIcon = 'lock-simple';
      const days = document.createElement('b');
      seal.append(icon, days);
      el.appendChild(seal);
    }
    seal.hidden = false;
    seal.querySelector('b').textContent = capsuleSealText(next);
    el.dataset.usCapsule = 'on';
    if (!el.classList.contains('is-closed') && envelopeResolved) {
      el.setAttribute('aria-label', `${partnerName()} ti ha lasciato una capsula: si apre ${capsuleDayLabel(next)}`);
    }
  }
  function paintCapsuleStrip() {
    try { paintCapsuleStripNow(); } catch (_) { /* a page without the composer's DOM */ }
  }
  function paintCapsuleStripNow() {
    const box = document.getElementById('leftForYouCapsules');
    if (!box) return;
    const now = Date.now();
    const who = composerPartnerName();
    const rows = [
      ...capsules.waiting.map((c) => ({ ...c, mine: false })),
      ...capsules.mine.map((c) => ({ ...c, mine: true })),
    ].filter((c) => c.at > now).sort((a, b) => a.at - b.at).slice(0, 3);
    box.hidden = !rows.length;
    if (!rows.length && !box.firstChild) return;
    box.replaceChildren(...rows.map((c) => {
      const row = document.createElement('div');
      row.className = `left-for-you-capsule${c.mine ? ' is-mine' : ''}`;
      const seal = document.createElement('span');
      seal.className = 'left-for-you-capsule-seal';
      seal.setAttribute('aria-hidden', 'true');
      const icon = document.createElement('span');
      icon.className = 'us-icon';
      icon.dataset.usIcon = 'lock-simple';
      seal.appendChild(icon);
      const words = document.createElement('span');
      words.className = 'left-for-you-capsule-words';
      const title = document.createElement('b');
      title.textContent = c.mine ? `La tua capsula per ${who}` : (who === PARTNER_FALLBACK || /^la tua persona$/i.test(who) ? 'Una capsula della tua persona' : `Una capsula di ${who}`);
      const when = document.createElement('span');
      // The countdown is said first in the app's language: the dictionary does not nest patterns.
      const left = capsuleCountdown(c.at, now);
      when.textContent = `Si apre ${capsuleDayLabel(c.at)} alle 9 · ${typeof globalThis.usT === 'function' ? globalThis.usT(left) : left}`;
      words.append(title, when);
      row.append(seal, words);
      return row;
    }));
  }
  function scheduleCapsuleOpening() {
    clearTimeout(capsuleTimer);
    capsuleTimer = null;
    const next = nextWaiting();
    if (!next) return;
    const wait = next - Date.now() + 1500;
    if (wait > 0 && wait < 864e5) capsuleTimer = setTimeout(() => { fetchItems().catch(() => {}); }, wait);
  }

  function bindComposer() {
    document.getElementById('leftForYouCapsuleToggle')?.addEventListener('click', () => setCapsule(!composer.capsule));
    document.getElementById('leftForYouCapsuleDay')?.addEventListener('change', () => setCapsule(true));
    document.getElementById('leftForYouComposerClose')?.addEventListener('click', closeComposer);
    const composerBackdrop = document.getElementById('leftForYouComposerBackdrop');
    composerBackdrop?.addEventListener('click', (event) => {
      if (event.target !== composerBackdrop) return;
      if (composer.cameraOpen) return;
      closeComposer();
    });
    document.getElementById('leftForYouComposerSend')?.addEventListener('click', send);
    document.querySelectorAll('[data-us-composer-kind]').forEach((tab) => {
      // A second tap on what was added takes it away: back to the letter alone.
      tab.addEventListener('click', () => setComposerKind(composer.kind === tab.dataset.usComposerKind ? 'text' : tab.dataset.usComposerKind));
    });
    const pickBindings = [
      ['leftForYouComposerPhotoPick', 'leftForYouComposerPhotoFile', 'leftForYouComposerPhotoName'],
      ['leftForYouComposerVideoPick', 'leftForYouComposerVideoFile', 'leftForYouComposerVideoName'],
    ];
    for (const [pickId, fileId, nameId] of pickBindings) {
      const pick = document.getElementById(pickId);
      const file = document.getElementById(fileId);
      pick?.addEventListener('click', () => pickFile(file));
      file?.addEventListener('change', () => {
        if (fileId === 'leftForYouComposerPhotoFile' && file.files?.[0]) discardCameraCapture();
        // A video from the gallery (or the phone camera) replaces one recorded in US.
        if (fileId === 'leftForYouComposerVideoFile' && file.files?.[0]) discardVideoTake();
        // The photo shows itself (preview); the video keeps its file name.
        const slot = document.getElementById(nameId);
        if (slot && fileId !== 'leftForYouComposerPhotoFile') slot.textContent = file.files?.[0]?.name || '';
        if (fileId === 'leftForYouComposerVideoFile') setComposerStatus('');
        updateComposerValidity();
        if (fileId === 'leftForYouComposerVideoFile') checkChosenVideo(file);
      });
    }
    document.getElementById('leftForYouComposerPhotoChange')?.addEventListener('click', clearPhotoChoice);
    document.getElementById('leftForYouComposerText')?.addEventListener('input', updateComposerValidity);
    document.getElementById('leftForYouComposerText')?.addEventListener('change', updateComposerValidity);
    document.getElementById('leftForYouComposerMusic')?.addEventListener('input', updateComposerValidity);
    document.getElementById('leftForYouComposerMusic')?.addEventListener('change', (event) => {
      const trackId = extractSpotifyTrackId(event.target.value);
      if (trackId) setMusicSelection(canonicalSpotifyTrackUrl(trackId), 'Link Spotify pronto');
      updateComposerValidity();
    });
    document.getElementById('leftForYouMusicSearch')?.addEventListener('input', (event) => scheduleMusicSearch(event.target.value));
    document.getElementById('leftForYouMusicResults')?.addEventListener('click', (event) => {
      const item = event.target.closest('[data-spotify-id]');
      if (item) selectMusicResult(item);
    });
    document.getElementById('leftForYouMusicResults')?.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const item = event.target.closest('[data-spotify-id]');
      if (!item) return;
      event.preventDefault();
      selectMusicResult(item);
    });
    document.getElementById('leftForYouMusicClear')?.addEventListener('click', clearMusicSelection);
    document.getElementById('leftForYouComposerPhotoCamera')?.addEventListener('click', openCamera);
    document.getElementById('leftForYouComposerVideoCamera')?.addEventListener('click', openVideoCamera);
    document.getElementById('leftForYouComposerSettings')?.addEventListener('click', openAppSettings);
    // Android (UsWebChromeClient): the phone camera was refused, also for good.
    window.addEventListener?.(CAMERA_DENIED_EVENT, () => {
      if (!document.getElementById('leftForYouComposerOverlay')?.classList?.contains('open')) return;
      showPermissionProblem('camera');
    });
    const cameraOverlay = document.getElementById('leftForYouCameraOverlay');
    const cameraBackdrop = document.getElementById('leftForYouCameraBackdrop');
    cameraOverlay?.addEventListener('click', (event) => {
      if (event.target === cameraOverlay) closeCamera();
    });
    cameraBackdrop?.addEventListener('click', (event) => {
      if (event.target === cameraBackdrop) closeCamera();
    });
    document.getElementById('leftForYouCameraClose')?.addEventListener('click', closeCamera);
    document.getElementById('leftForYouCameraSwitch')?.addEventListener('click', switchCamera);
    document.getElementById('leftForYouCameraCapture')?.addEventListener('click', captureCameraPhoto);
    document.getElementById('leftForYouCameraUse')?.addEventListener('click', useCameraPhoto);
    document.getElementById('leftForYouCameraRetake')?.addEventListener('click', retakeCameraPhoto);
    const voiceRecord = document.getElementById('leftForYouComposerAudioRecord');
    voiceRecord?.addEventListener('click', toggleVoiceRecording);
    voiceRecord?.addEventListener('contextmenu', (event) => event.preventDefault());
    voiceRecord?.addEventListener('keydown', (event) => {
      if (event.target !== voiceRecord) return;
      if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
        event.preventDefault();
        toggleVoiceRecording(event);
      } else if (event.key === 'Escape' && composer.recordingState === 'recording') {
        event.preventDefault();
        discardRecording();
      }
    });
    document.getElementById('leftForYouComposerAudioDelete')?.addEventListener('click', (event) => {
      event.stopPropagation();
      discardRecording();
    });
    document.getElementById('leftForYouComposerAudioPreviewToggle')?.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleComposerPreview();
    });
    const previewAudio = document.getElementById('leftForYouComposerAudioPreview');
    previewAudio?.addEventListener('play', runComposerPreview);
    previewAudio?.addEventListener('pause', paintComposerPreview);
    previewAudio?.addEventListener('loadedmetadata', paintComposerPreview);
    previewAudio?.addEventListener('ended', paintComposerPreview);
    const previewWave = document.getElementById('leftForYouComposerAudioClipWave');
    previewWave?.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      composer.previewScrubbing = true;
      try { previewWave.setPointerCapture?.(event.pointerId); } catch (_) { /* scripted pointer */ }
      seekComposerPreview(event.clientX);
    });
    previewWave?.addEventListener('pointermove', (event) => { if (composer.previewScrubbing) seekComposerPreview(event.clientX); });
    previewWave?.addEventListener('pointerup', (event) => {
      composer.previewScrubbing = false;
      try { previewWave.releasePointerCapture?.(event.pointerId); } catch (_) { /* not captured */ }
    });
    previewWave?.addEventListener('pointercancel', () => { composer.previewScrubbing = false; });
    updateComposerValidity();
  }

  function boot() {
    window.addEventListener('us-identity-change', event=>{
      if(!event.detail?.identityKey){
        profiles.clear();items=[];activeItem=null;
        unseenCount=0;envelopeResolved=false;lastRenderedItemId='';
        capsules={waiting:[],mine:[]};
        clearTimeout(capsuleTimer);capsuleTimer=0;
        if(realtimeChannel){try{db()?.removeChannel?.(realtimeChannel);}catch(_){}realtimeChannel=null;}
        close();closeComposer();refreshLastOutcome();
      }
      for(const id of ['leftForYouPartnerName','leftForYouFromName']){
        const label=document.getElementById(id);if(label)label.textContent=partnerName();
      }
      setPartnerAwareComposerLabels();applyEnvelopeState();
    });
    document.getElementById('leftForYouClose')?.addEventListener('click', close);
    document.getElementById('leftForYouBackdrop')?.addEventListener('click', close);
    document.getElementById('leftForYouRetry')?.addEventListener('click', retry);
    document.getElementById('leftForYouConserve')?.addEventListener('click', conserve);
    document.getElementById('leftForYouReply')?.addEventListener('click', reply);
    document.getElementById('leftForYouContent')?.addEventListener('click', (event) => {
      const seal = event.target?.closest?.('.left-for-you-env-seal');
      if (seal) { clearTimeout(letterTimer); openLetter(document.getElementById('leftForYouContent')); return; }
      const strip = event.target?.closest?.('.left-for-you-env-photo');
      if (strip) toggleLetterPhoto(strip);
    });
    document.getElementById('leftForYouNext')?.addEventListener('click', async () => {
      if (currentIndex >= items.length - 1) return;
      currentIndex += 1; await renderCurrent();
    });
    bindComposer();
    window.addEventListener('us-auth-resolved', (event) => {
      if (event.detail?.paired) {
        fetchItems().catch(() => {});
        loadProfiles().catch(() => {});
        subscribeRealtime();
      }
    });
    window.addEventListener('left-for-you-refresh', () => { if (root()?.classList.contains('open')) load(); else fetchItems().catch(() => {}); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !window.usProfile || window.UsForeground?.shortAway?.()) return;
      refreshCapsules().catch(() => {});
    });
    if (window.usProfile) { fetchItems().catch(() => {}); loadProfiles().catch(() => {}); subscribeRealtime(); }
    applyEnvelopeState();
    window.usEnvelopeTap = tap;
  }

  const api = {
    isUnseen, renderItemMarkup, labelForKind, open, close, load, conserve, retry, reply, boot,
    refreshLastOutcome, lastOutcomeText, openedWhen,
    tap, applyEnvelopeState, updateEntry, envelopeStateFor, envelopeIsResolved, subscribeRealtime, handleIncoming, alignCurrentToRenderedItem,
    setComposerKind, openComposer, closeComposer, send, updateComposerValidity, composerCanSend,
    sendLeftNoRow, refreshCapsules, setCapsule, capsuleChoice, capsuleDayLabel, capsuleCountdown, capsuleSealText, defaultCapsuleDay, capsuleBounds,
    startRecording, stopRecording, discardRecording, toggleVoiceRecording,
    bindAudioStepPlayer, paintAudioStepPlayer, stopActiveAudioPlayer,
    openCamera, pickFile, closeCamera, switchCamera, captureCameraPhoto, useCameraPhoto, retakeCameraPhoto, discardCameraCapture, composer,
    openVideoCamera, canRecordVideoInApp, videoRecordingMimeType, toggleVideoRecording, startVideoRecording, stopVideoRecording, useCameraVideo, openAppSettings,
    extractSpotifyTrackId, canonicalSpotifyTrackUrl, spotifyEmbedUrl,
    renderMusicResults, selectMusicResult, clearMusicSelection, resetMusicSearchUi, runMusicSearch, scheduleMusicSearch, musicSearch, musicSearchErrorMessage,
  };
  const rendererOnly = typeof window !== 'undefined' && window.__US_LEFT_FOR_YOU_RENDERER_ONLY__ === true;
  if (typeof window !== 'undefined' && !rendererOnly) window.openLeftForYou = open;
  if (typeof document !== 'undefined' && !rendererOnly) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
  }
  return api;
});
