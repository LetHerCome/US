// US Store S3.1 — staged public account journey, no alternate identity authority.
// Production UI remains login-only until an explicitly approved release:
// PRODUCTION_SIGNUP_RELEASED below is the only switch, and the release
// checklist (docs/store/US_S3_1_PRODUCTION_AUTH_RELEASE.md) must be complete
// before it is flipped. Supabase `enable_signup` stays the server kill switch.
// This module never stores email, passwords or recovery tokens in web storage.
(function (root, factory) {
  const value = factory();
  if (typeof module === 'object' && module.exports) module.exports = value;
  if (root) root.UsPublicAuthS31 = value;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  // Empty in committed source, so the production web and Android bundles carry
  // no reference to US-STAGING (the Play gate rejects one). Only the staging
  // builder fills it in: scripts/build-s31-staging-preview.mjs.
  const STAGING_ORIGIN = '';
  const PRODUCTION_ORIGIN = 'https://iiakdfsxpywdkxravqjh.supabase.co';
  // Founder-approved release decision only. Flipping it also requires the
  // matching assertion in tests/s3-1-public-auth.test.js to change.
  // Released on 25/10/2026 for the Play closed test (founder): confirmation and
  // recovery emails go out from noreply@uscouple.app through Resend (30/10/2026).
  const PRODUCTION_SIGNUP_RELEASED = true;
  const PASSWORD_MIN = 10, PASSWORD_MAX = 72;
  // The published Terms and Privacy pages (https, termini.html / privacy.html;
  // each links its English version). A release needs both.
  const LEGAL_URLS = Object.freeze({
    terms: 'https://www.uscouple.app/termini',
    privacy: 'https://www.uscouple.app/privacy'
  });
  const legalUrl = value => {
    try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; } catch (_) { return ''; }
  };
  const LOCALES = ['it', 'en'];
  const TERMS_REQUIRED = 'Per creare l’account conferma di avere almeno 18 anni e accetta i Termini e la Privacy.';
  const emailValid = value => typeof value === 'string'
    && value.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
  const cleanEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
  const passwordValid = value => typeof value === 'string'
    && value.length >= PASSWORD_MIN && value.length <= PASSWORD_MAX && !/^\s|\s$/.test(value);
  const GENERIC_MAIL = 'Se l’indirizzo ha un account, troverai le istruzioni nella tua email.';
  const TRY_AGAIN = 'Operazione non disponibile adesso. Attendi qualche minuto e riprova.';
  // Bug hunting 18/12/2026: Supabase refuses these for good, waiting changes nothing.
  const SAME_PASSWORD = 'La nuova password deve essere diversa da quella di prima.';
  const WEAK_PASSWORD = 'Questa password è troppo facile da indovinare. Scegline un’altra.';
  const PASSWORD_UPDATED = 'Password aggiornata. Ora accedi con la nuova password.';
  const passwordRefusal = error => {
    const code = String(error?.code || '');
    return code === 'same_password' ? SAME_PASSWORD : code === 'weak_password' ? WEAK_PASSWORD : TRY_AGAIN;
  };
  // Patch 1.7.2 (17/12/2026): what the email link brought, read from the address alone,
  // before supabase-js consumes it. Both the hash (implicit flow) and the query count.
  function linkParams(loc) {
    const out = new Map();
    try {
      for (const part of [String(loc?.search || '').replace(/^\?/, ''), String(loc?.hash || '').replace(/^#/, '')]) {
        for (const [key, value] of new URLSearchParams(part)) if (!out.has(key)) out.set(key, value);
      }
    } catch (_) {}
    return out;
  }
  const isRecoveryRedirect = loc => linkParams(loc).get('type') === 'recovery';
  // Supabase sends an expired or already used link back with error and error_description
  // (or error_code): never open the account in silence then.
  function authLinkError(loc) {
    const params = linkParams(loc);
    const code = params.get('error_code') || (params.has('error_description') ? params.get('error') : '');
    return code ? String(code).slice(0, 64) : '';
  }
  const LINK_EXPIRED = 'Questo link non è più valido: ogni link vale una volta sola e per poco tempo. Scrivi la tua email e te ne mandiamo uno nuovo.';
  function isStagingEndpoint(url) {
    if (!STAGING_ORIGIN) return false;
    try { return new URL(url).origin === STAGING_ORIGIN; } catch (_) { return false; }
  }
  function isProductionEndpoint(url) {
    try { return new URL(url).origin === PRODUCTION_ORIGIN; } catch (_) { return false; }
  }
  // Signup/recovery UI: always on US-STAGING; on production only once released.
  function publicAuthEnabled(url, released = PRODUCTION_SIGNUP_RELEASED) {
    return isStagingEndpoint(url) || (released === true && isProductionEndpoint(url));
  }
  function createController({ auth, onChange = () => {} }) {
    if (!auth || !['signUp','resend','resetPasswordForEmail','updateUser','signOut']
      .every(method => typeof auth[method] === 'function')) throw Error('auth_contract_missing');
    let epoch = 0, pending = false, mode = 'login', message = '', kind = 'neutral';
    let verificationEmail = ''; // volatile; never persisted, printed or placed into URLs
    // Beta fix (28/10/2026): the password just chosen, in memory only while the
    // verify step is open, so that step signs in by itself once the link is opened.
    let verificationPassword = '', checking = false;
    // Supabase allows about 30 sign-ins per 5 minutes per IP: one try per 15 s
    // at most, 12 in all (3 minutes and more); then «Torna all’accesso».
    const VERIFY_GAP_MS = 15000, VERIFY_TRIES = 12;
    let verifyTries = 0, lastVerifyTry = -Infinity;
    let recoveryActive = false;
    // A line for the sign-in that the SIGNED_OUT reset must not erase (takeNotice).
    let notice = null;
    const state = () => Object.freeze({ mode, message, kind, pending, recoveryActive });
    const notify = () => { onChange(state()); return state(); };
    const publish = (text, status = 'neutral') => { message = text; kind = status; return notify(); };
    function navigate(next) {
      if (!['login','signup','verify','forgot','new-password'].includes(next)) return state();
      if (pending || (recoveryActive && next !== 'new-password')) return state();
      epoch++;
      mode = next;
      verificationPassword = '';
      if (next === 'login') verificationEmail = '';
      return publish('');
    }
    async function run(work) {
      if (pending) return { ok: false, kind: 'busy' };
      const ticket = ++epoch;
      pending = true;
      publish('');
      try { return await work(ticket); }
      finally { pending = false; if (ticket === epoch) notify(); }
    }
    const alive = ticket => ticket === epoch;
    async function register({ email, password, confirm, terms, locale }) {
      if (mode !== 'signup') return { ok: false, kind: 'mode' };
      const e = cleanEmail(email);
      if (!emailValid(e)) { publish('Inserisci un indirizzo email valido.', 'error'); return { ok: false }; }
      if (!passwordValid(password)) { publish('Usa una password di almeno 10 caratteri (massimo 72).', 'error'); return { ok: false }; }
      if (password !== confirm) { publish('Le password non coincidono.', 'error'); return { ok: false }; }
      // 18+ and the Terms: the ticked box, recorded with the account.
      if (terms !== true) { publish(TERMS_REQUIRED, 'error'); return { ok: false, kind: 'terms' }; }
      const accepted = { terms_accepted_at: new Date().toISOString(), locale: LOCALES.includes(locale) ? locale : 'it' };
      return run(async ticket => {
        try {
          const { data, error } = await auth.signUp({ email: e, password, options: { data: accepted } });
          if (!alive(ticket)) return { ok: false, kind: 'stale' };
          if (data?.session) {
            // A signup that immediately produces a session means email confirmation
            // is OFF server-side. Never treat that as a verified S3.1 signup.
            await auth.signOut({ scope: 'local' });
            if (alive(ticket)) publish('Registrazione non disponibile adesso. Riprova più tardi.', 'error');
            return { ok: false, kind: 'confirmation_required' };
          }
          if (error && !/user[_-]?already[_-]?(?:exists|registered)|email[_-]?exists|already[_-]?registered/i.test(String(error.code || ''))) {
            publish(passwordRefusal(error), 'error');
            return { ok: false, kind: 'provider' };
          }
          verificationEmail = e;
          verificationPassword = password;
          verifyTries = 0; lastVerifyTry = -Infinity;
          mode = 'verify';
          publish(GENERIC_MAIL, 'success');
          return { ok: true };
        } catch (_) {
          if (alive(ticket)) publish(TRY_AGAIN, 'error');
          return { ok: false, kind: 'transport' };
        }
      });
    }
    // Back from the email link (another tab, the browser): try the account the
    // verify step is waiting for. Not verified yet: nothing changes on screen.
    async function enterIfVerified(now = Date.now()) {
      if (mode !== 'verify' || !verificationEmail || !verificationPassword || pending || checking
        || typeof auth.signInWithPassword !== 'function') return { ok: false, kind: 'mode' };
      if (verifyTries >= VERIFY_TRIES || now - lastVerifyTry < VERIFY_GAP_MS) return { ok: false, kind: 'wait' };
      verifyTries++; lastVerifyTry = now;
      const ticket = epoch;
      checking = true;
      try {
        const { data, error } = await auth.signInWithPassword({ email: verificationEmail, password: verificationPassword });
        const session = !error && data?.session;
        if (!alive(ticket)) {
          if (session) await auth.signOut({ scope: 'local' });
          return { ok: false, kind: 'stale' };
        }
        if (!session) return { ok: false, kind: 'not_yet' };
        verificationEmail = ''; verificationPassword = '';
        return { ok: true, kind: 'signed_in', userId: data.user?.id || session.user?.id || '' };
      } catch (_) {
        return { ok: false, kind: 'transport' };
      } finally { checking = false; }
    }
    async function resend() {
      if (mode !== 'verify' || !verificationEmail) return { ok: false, kind: 'mode' };
      return run(async ticket => {
        try {
          const { error } = await auth.resend({ type: 'signup', email: verificationEmail });
          if (!alive(ticket)) return { ok: false, kind: 'stale' };
          publish(error ? TRY_AGAIN : GENERIC_MAIL, error ? 'error' : 'success');
          return { ok: !error };
        } catch (_) {
          if (alive(ticket)) publish(TRY_AGAIN, 'error');
          return { ok: false, kind: 'transport' };
        }
      });
    }
    async function forgot(email) {
      if (mode !== 'forgot') return { ok: false, kind: 'mode' };
      const e = cleanEmail(email);
      if (!emailValid(e)) { publish('Inserisci un indirizzo email valido.', 'error'); return { ok: false }; }
      return run(async ticket => {
        try {
          // Uses the Supabase project's configured Site URL. The deployment
          // checklist MUST validate this before any live email QA.
          const { error } = await auth.resetPasswordForEmail(e);
          if (!alive(ticket)) return { ok: false, kind: 'stale' };
          const unseen = /user[_-]?not[_-]?found|email[_-]?not[_-]?found/i.test(String(error?.code || ''));
          const accepted = !error || unseen;
          publish(accepted ? GENERIC_MAIL : TRY_AGAIN, accepted ? 'success' : 'error');
          return { ok: accepted };
        } catch (_) {
          if (alive(ticket)) publish(TRY_AGAIN, 'error');
          return { ok: false, kind: 'transport' };
        }
      });
    }
    function onRecoverySession() {
      epoch++;
      pending = false;
      verificationEmail = ''; verificationPassword = '';
      recoveryActive = true;
      mode = 'new-password';
      return publish('');
    }
    // The email link no longer works: «Password dimenticata» says so and asks for a new one.
    function linkExpired() {
      if (recoveryActive) return state();
      epoch++;
      pending = false;
      verificationEmail = ''; verificationPassword = '';
      mode = 'forgot';
      return publish(LINK_EXPIRED, 'error');
    }
    async function completeRecovery({ password, confirm }) {
      if (!recoveryActive || mode !== 'new-password') return { ok: false, kind: 'recovery_not_authorized' };
      if (!passwordValid(password)) { publish('Usa una password di almeno 10 caratteri (massimo 72).', 'error'); return { ok: false }; }
      if (password !== confirm) { publish('Le password non coincidono.', 'error'); return { ok: false }; }
      return run(async ticket => {
        try {
          const { error } = await auth.updateUser({ password });
          if (!alive(ticket)) return { ok: false, kind: 'stale' };
          if (error) { publish(passwordRefusal(error), 'error'); return { ok: false, kind: 'provider' }; }
          // The password is changed: whatever happens next, the sign-in says so.
          // supabase-js announces SIGNED_OUT before signOut resolves and the app
          // resets this controller then: the line waits in notice for the sign-in.
          // recoveryActive stays until the session is gone: a boot started meanwhile
          // (USER_UPDATED) must not open the couple with the recovery session.
          notice = { text: PASSWORD_UPDATED, kind: 'success' };
          // Recovered session must not automatically open couple-private data.
          try { await auth.signOut({ scope: 'local' }); } catch (_) { /* the boot finds what is left */ }
          recoveryActive = false;
          mode = 'login';
          publish(PASSWORD_UPDATED, 'success');
          return { ok: true };
        } catch (_) {
          if (alive(ticket)) publish(TRY_AGAIN, 'error');
          return { ok: false, kind: 'transport' };
        }
      });
    }
    // «Annulla» on the new password: the recovery session goes, the password stays the old one.
    async function cancelRecovery() {
      if (!recoveryActive || pending) return { ok: false, kind: 'busy' };
      epoch++;
      pending = true;
      // As above: recoveryActive goes only with the session.
      try { await auth.signOut({ scope: 'local' }); } catch (_) { /* the boot finds what is left */ }
      finally { pending = false; recoveryActive = false; mode = 'login'; publish(''); }
      return { ok: true };
    }
    function takeNotice() { const out = notice; notice = null; return out; }
    function reset() {
      epoch++; pending = false; mode = 'login';
      verificationEmail = ''; verificationPassword = ''; recoveryActive = false;
      return publish('');
    }
    return Object.freeze({ get state() { return state(); }, navigate, register, resend, enterIfVerified, forgot,
      onRecoverySession, linkExpired, completeRecovery, cancelRecovery, takeNotice, reset });
  }
  // A Google account (google-auth.js needsTerms) ticks the same 18+ and Terms
  // box once; it is recorded on the account exactly as the sign-up records it.
  async function acceptTerms(auth, { terms, locale } = {}) {
    if (terms !== true) return { ok: false, kind: 'terms', message: TERMS_REQUIRED };
    if (typeof auth?.updateUser !== 'function') return { ok: false, kind: 'unavailable', message: TRY_AGAIN };
    try {
      const { error } = await auth.updateUser({ data: { terms_accepted_at: new Date().toISOString(), locale: LOCALES.includes(locale) ? locale : 'it' } });
      return error ? { ok: false, kind: 'provider', message: TRY_AGAIN } : { ok: true };
    } catch (_) {
      return { ok: false, kind: 'transport', message: TRY_AGAIN };
    }
  }
  function mount({ auth, endpoint, openStep, onSignedIn, document: doc = globalThis.document }) {
    if (!publicAuthEnabled(endpoint) || !doc || typeof openStep !== 'function') return null;
    const node = id => doc.getElementById(id);
    const actions = node('usPublicAuthActions');
    if (!actions || !node('usSignup') || !node('usRecovery')) return null;
    actions.hidden = false;
    const ids = { signup: 'usSignup', verify: 'usVerifyEmail', forgot: 'usForgotPassword', 'new-password': 'usRecovery' };
    const statuses = { login: 'loginStatus', signup: 'usSignupStatus', verify: 'usVerifyStatus',
      forgot: 'usForgotStatus', 'new-password': 'usRecoveryStatus' };
    // "Crea account" waits for the 18+ and Terms box.
    const terms = node('usSignupTerms');
    const accepted = () => terms?.checked === true;
    const legalSuffix = globalThis.UsI18n?.locale === 'en' ? '-en' : '';
    for (const link of doc.querySelectorAll?.('[data-us-legal]') || []) {
      const base = LEGAL_URLS[link.dataset.usLegal];
      const url = legalUrl(base && legalSuffix ? `${base}${legalSuffix}` : base);
      if (url) { link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    }
    // While it works the button says what is happening (the design's busy()):
    // its own words come back after.
    const BUSY = { usSignupSubmit: 'Registrazione…', usVerifyResend: 'Invio…', usForgotSubmit: 'Invio…', usRecoverySubmit: 'Aggiorno…' };
    const SUBMIT = { signup: 'usSignupSubmit', verify: 'usVerifyResend', forgot: 'usForgotSubmit', 'new-password': 'usRecoverySubmit' };
    const labels = {};
    for (const id of Object.keys(BUSY)) labels[id] = node(id)?.textContent || '';
    let busyId = '', saying = false;
    const ctrl = createController({ auth, onChange(s) {
      // The button of the step where the work started says it while on screen;
      // when the work opens another step it has its words back first (busy()
      // ends before show() in the design), so the step leaves as it was.
      busyId = s.pending ? busyId || SUBMIT[s.mode] || '' : '';
      const here = busyId && SUBMIT[s.mode] === busyId ? busyId : '';
      for (const id of Object.keys(BUSY)) {
        const button = node(id);
        if (!button) continue;
        button.disabled = (s.pending && !(busyId === id && here !== id)) || (id === 'usSignupSubmit' && !accepted());
        const label = here === id ? BUSY[id] : labels[id];
        if (label && button.textContent !== label) button.textContent = label;
      }
      const say = here === 'usSignupSubmit' && !s.message;
      if (s.mode !== 'login') openStep(ids[s.mode]);
      // Signing up says it on the status line as well (design), until the next step.
      const signupStatus = node(statuses.signup);
      if (signupStatus && saying && !say && s.mode !== 'signup') signupStatus.textContent = '';
      saying = say;
      const status = node(statuses[s.mode]);
      if (status) {
        const text = s.message || (say ? 'Registrazione…' : '');
        const again = status.textContent !== text || status.dataset.kind !== s.kind;
        status.textContent = text;
        status.dataset.kind = s.kind;
        // A wrong answer shakes the line, as in the design (260 ms).
        if (again && s.message && s.kind === 'error') globalThis.UsOnboarding?.shake?.(status);
      }
    } });
    const syncSignup = () => { if (node('usSignupSubmit')) node('usSignupSubmit').disabled = ctrl.state.pending || !accepted(); };
    terms?.addEventListener('change', syncSignup);
    syncSignup();
    function go(mode) {
      ctrl.navigate(mode);
      openStep(mode === 'login' ? 'authLogin' : ids[mode]);
      for (const id of Object.values(statuses)) { if (node(id)) node(id).textContent = ''; }
    }
    for (const [button, mode] of [
      ['usShowSignup','signup'], ['usShowForgot','forgot'],
      ['usSignupBack','login'], ['usVerifyBack','login'],
      ['usForgotBack','login'], ['usRecoveryBack','new-password']]) {
      node(button)?.addEventListener('click', () => go(mode));
    }
    node('usSignup')?.addEventListener('submit', async ev => {
      ev.preventDefault();
      const email = node('usSignupEmail').value;
      const password = node('usSignupPassword').value;
      const confirm = node('usSignupConfirm').value;
      node('usSignupPassword').value = '';
      node('usSignupConfirm').value = '';
      const result = await ctrl.register({ email, password, confirm, terms: accepted(),
        locale: globalThis.UsI18n?.locale });
      // A new account asks again.
      if (result?.ok && terms) { terms.checked = false; syncSignup(); }
    });
    node('usVerifyResend')?.addEventListener('click', () => ctrl.resend());
    // Beta fix (28/10/2026): the link in the email opens the browser, not US.
    // Coming back (or every few seconds while the step is on screen), the
    // verify step tries to sign in and, once verified, goes on by itself.
    const tryEnter = async () => {
      if (ctrl.state.mode !== 'verify' || doc.visibilityState === 'hidden') return;
      const result = await ctrl.enterIfVerified();
      if (!result.ok) return;
      ctrl.reset();
      if (typeof onSignedIn === 'function') await onSignedIn(result.userId);
    };
    doc.addEventListener?.('visibilitychange', tryEnter);
    globalThis.addEventListener?.('focus', tryEnter);
    if (typeof globalThis.setInterval === 'function') globalThis.setInterval(tryEnter, 15000);
    node('usForgotPassword')?.addEventListener('submit', ev => {
      ev.preventDefault();
      const email = node('usForgotEmail').value;
      node('usForgotEmail').value = '';
      return ctrl.forgot(email);
    });
    node('usRecovery')?.addEventListener('submit', ev => {
      ev.preventDefault();
      const password = node('usRecoveryPassword').value;
      const confirm = node('usRecoveryConfirm').value;
      node('usRecoveryPassword').value = '';
      node('usRecoveryConfirm').value = '';
      return ctrl.completeRecovery({ password, confirm });
    });
    node('usRecoveryCancel')?.addEventListener('click', () => ctrl.cancelRecovery());
    return Object.freeze({
      get recoveryActive() { return ctrl.state.recoveryActive; },
      takeNotice() { return ctrl.takeNotice(); },
      onRecoverySession() {
        ctrl.onRecoverySession();
        openStep('usRecovery');
        node('usRecoveryPassword')?.focus();
        return true;
      },
      onLinkError() {
        ctrl.linkExpired();
        return ctrl.state.mode === 'forgot';
      },
      reset() { ctrl.reset(); },
      go
    });
  }
  return Object.freeze({ isStagingEndpoint, isProductionEndpoint, publicAuthEnabled, isRecoveryRedirect, authLinkError,
    PRODUCTION_SIGNUP_RELEASED, PASSWORD_MIN, PASSWORD_MAX, LEGAL_URLS, legalUrl,
    cleanEmail, emailValid, passwordValid, createController, acceptTerms, mount });
});
