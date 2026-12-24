# Revisione US — Antigravity

- **Data:** 2026-12-18
- **Base analizzata:** `origin/mission/us-store-s3-1-public-auth-staging-20261011` (`152d51c3`, dopo PR #380 «patch 1.7.2 day one»)
- **Ramo / worktree:** `antigravity/revisione` in `F:\AI\US-agy-revisione` (nessun file di codice modificato)
- **Test eseguiti:** 120 test unitari (`node --test` su 11 file di test tra Play Us, Mese, Plus, Calendario telefono, Capsula, Locale, Auth, Onboarding, Trovami, Push Android, Widget: 120 passati, 0 falliti) + 3 test browser Playwright uno alla volta (`offline-accesso-browser.test.js` 1/1, `plus-acquisti-browser.test.js` 7/7, `il-vostro-mese-browser.test.js` 3/3) + probe Node/Chromium mirati su `i18n.js`/`i18n-en.js`, `capsuleCountdown`, `nextRelationshipLabel` e schermate live di Oggi/Noi/Ricordi/Gioca.

---

## Bloccanti

### 1. Play Us: partita live abbandonata all’istante (~250 ms) quando il partner apre la fotocamera in Tappa 2 o esce un attimo dall’app
- **File e righe:** `play-us.js:57, 97-103, 114-118, 276, 302-309`
- **Cosa succede:** `partnerSeenAt` viene aggiornato solo nell’evento Presence `sync` quando `online === true` (`riga 100`). L’evento `sync` non scatta periodicamente, ma solo a ingressi/uscite. Quando entrambi sono nell’app da più di 60 s (condizione normale già a Tappa 2: 4 s lobby + 38 s Tappa 1 + tempo su Gioca), appena uno apre la fotocamera di sistema (`<input capture="environment">`, `riga 376`) o passa un secondo a un’altra app, `visibilitychange` esegue `couple.untrack()` (`riga 117`). Sull’altro telefono `online` passa a `false` senza aggiornare `partnerSeenAt`, che resta al timestamp di minuti prima. Al `tick()` successivo (entro 250 ms), `Date.now() - partnerSeenAt` supera già `60000` ms, `paintMissing()` calcola `left === 0` (`riga 305`) e chiama subito `rpc('play_us_abandon', { p_session: session.id })` (`riga 308`), chiudendo la partita live (e bruciando la quota giornaliera da Tappa 4 in poi).
- **Come verificato:** lettura diretta di `play-us.js` (e conferma che `tests/play-us-client.test.js` non testa la transizione `online: true -> false`).
- **Sicurezza:** Alta.

### 2. Play Us Tappa 5 (vocale): race su `getUserMedia` registra e invia 5 s di audio ambientale senza dito premuto + microfono lasciato attivo al cambio tappa/chiusura
- **File e righe:** `play-us.js:213-220, 248-256, 469, 476-510`
- **Cosa succede:**
  1. In `pointerdown` (`righe 493-507`), `await navigator.mediaDevices.getUserMedia({ audio: true })` sospende prima di valorizzare `rec` (`riga 502`). Se `pointerup` / `pointerleave` / `pointercancel` arriva durante il prompt del permesso o per un tap breve, `release()` (`riga 508`) esce subito (`if (!rec) return;`). Quando `getUserMedia` risolve, `recorder.start()` parte comunque a dito alzato e dopo 5 s `timer` (`riga 505`) esegue `finish(true)`, caricando su Storage e inviando al partner 5 secondi di audio ambientale involontario.
  2. Né `close()` (`righe 213-220`) né il cambio vista in `render()` (`righe 248-256`) fermano `rec`, le tracce `stream`, `anim` o `timer`: se la Tappa 5 scade mentre si registra, il microfono resta aperto in Tappa 6 e dopo 5 s carica comunque un file orfano in `us-media`.
- **Come verificato:** lettura diretta di `play-us.js`.
- **Sicurezza:** Alta.

### 3. App Lock: bypass della verifica sessione premendo «Riprova» dopo esito `'unknown'` (Sicurezza)
- **File e righe:** `app-lock.js:372-382, 425, 436-443, 460-475`
- **Cosa succede:** `unlock()` (`riga 372`) sblocca il plugin nativo (`await plugin.unlock(...)`, portando lo stato nativo a `locked: false`) **prima** di attendere `verdict = await (sessionCheck || checkSession())`. Se la verifica lato server fallisce per timeout o rete lenta (`verdict === 'unknown'`, es. timeout 2,5 s di `sb.auth.getUser()` in `app.js:999`), viene mostrata la schermata errore (`showLock('error')`, `riga 380`). Premendo il pulsante primario («Riprova»), `onPrimary()` (`riga 425`) chiama `retryBoot()` (`righe 436-443`), che rilegge `plugin.getStatus()` (ora `locked: false`) e chiama `evaluate(gateArgs)`: a `riga 475` `if (!status.locked) { openApp(); return; }` apre l’app senza mai rieseguire `verifySession()`.
- **Come verificato:** lettura diretta di `app-lock.js` e `app.js:985-1006`.
- **Sicurezza:** Alta.

### 4. App Lock + Offline dopo >1 ora: logout forzato irreversibile al rientro dal background
- **File e righe:** `app.js:985-997, 1008-1019`; `app-lock.js:330-338, 398-419, 516-518`
- **Cosa succede:** Con App Lock attivo, rientrando dal background offline dopo >1 ora dall’ultimo refresh del token JWT Supabase, `lockForResume()` avvia `startSessionCheck()` → `usVerifySessionForAppLock()` (`app.js:985`). `sb.auth.getSession()` non riesce a rinnovare offline e restituisce `session: null` oppure una sessione con `expires_at <= Date.now()`. `usVerifySessionForAppLock()` non controlla `!navigator.onLine` né errori di rete prima delle righe 991/996 e ritorna `'invalid'`. `app-lock.js:335-336` chiama automaticamente `accountLogin(COPY.expired)` senza nemmeno un tap dell’utente, distruggendo sessione locale, cache media, widget e configurazione App Lock (`resetNative()`), contraddicendo il comportamento offline della 1.7.1.
- **Come verificato:** lettura diretta di `app.js` e `app-lock.js`.
- **Sicurezza:** Alta.

### 5. US Plus: selezionando il piano Mensile il checkout mostra ancora «Prova 7 giorni gratis» e «Poi 24,99 € l’anno»
- **File e righe:** `plus.js:218-236, 253, 365-369, 485`
- **Cosa succede:** Per decisione (`docs/DECISIONS.md`, 02/12/2026) solo l’annuale (24,99 €) ha 7 giorni di prova; il mensile (4,99 €) addebita subito senza prova. Sia nel foglio (`riga 253`) sia nella schermata intera (`riga 485`) il pulsante principale è statico (`Prova 7 giorni gratis`) e `legalHtml()` (`riga 234`) dice staticamente `Poi ${priceOf('annual')} l’anno`. In `onSheetClick()` (`righe 365-369`) selezionare `data-us-plus-plan="monthly"` aggiorna solo `.is-on` e `aria-checked`, ma non aggiorna né il testo del pulsante d’acquisto né il testo legale. Appena la vendita viene accesa, è un’informativa di addebito errata con alto rischio di rigetto Apple App Review 3.1.2 / Google Play Subscriptions.
- **Come verificato:** lettura diretta di `plus.js` + esecuzione di `tests/plus-acquisti-browser.test.js` (7/7 passati, ma nessuno dei 7 test clicca il radio button mensile).
- **Sicurezza:** Alta.

### 6. Calendario del telefono: leak privacy su «Solo «Impegno»» e race su spegnimento/scollegamento
- **File e righe:** `phone-calendar.js:51-55, 204-223, 293-312, 356-386`
- **Cosa succede:**
  1. `connect()` (`righe 293-312`) salva subito `enabled: true`, `calendars: chosen`, `titles: 'full'` (default) e `lastSyncAt: 0` prima che l’utente scelga i calendari o «Solo «Impegno»» in `#usPhoneCalSheet`. Se l’app va in background e torna in primo piano mentre il foglio è ancora aperto, `onForeground() → sync()` carica subito sul server tutti gli eventi con i titoli reali in chiaro.
  2. `shouldSync()` (`righe 51-54`) ritorna `false` quando `inFlight === true` **anche se `force: true`**. Se un sync con `titles: 'full'` è già in corso mentre l’utente passa a «Solo «Impegno»» e chiude il foglio, `closeSettings()` (`righe 356-359`) azzera `state.dirty = false` e chiama `sync({ force: true })` che viene scartato silenziosamente; il vecchio sync completa coi titoli reali e imposta `lastSyncAt = Date.now()`, lasciando i titoli esposti per almeno 15 minuti. Analogamente, spegnendo l’import o scollegando (`clearServer()`, `righe 370/379/395`), una `phone_calendar_replace` già partita a `riga 215` può completare dopo `phone_calendar_clear` e ripopolare gli eventi cancellati.
- **Come verificato:** lettura diretta di `phone-calendar.js` + `tests/calendario-telefono-client.test.js` (14/14 passati, ma non coprono `inFlight` né il background durante setup).
- **Sicurezza:** Alta.

---

## Importanti

### 7. Bypass di `UsAppLock` da deep-link di notifiche Android e tap sui widget — con mutazione server (`play_us_answer`) senza sblocco
- **File e righe:** `app-links.mjs:68-82`; `widgets.js:1094-1116`; `play-us.js:669-681`; `android/app/src/main/java/com/usapp/us/UsGuardedMessagingService.java:170` (confronto corretto: `app-lock.js:535-552`, `notifications.js:384`)
- **Cosa succede:** `app-links.mjs:74` e `widgets.js:1103-1115` verificano solo `target.usProfile` e non attendono `UsAppLock.whenOpen()`. Toccando l’azione «Accetta» sulla notifica Android di Play Us (`com.usapp.us://open/playus-accetta`) o Trovami (`com.usapp.us://open/trovami`) mentre l’app è bloccata o sta per ribloccarsi dopo 60 s in background, `UsPlayUs.fromNotice({ accept: true })` chiama subito `play_us_answer(p_accept: true)` mutando lo stato sul server dietro al blocco biometrico (e i widget aprono pagine/fogli senza attendere lo sblocco).
- **Come verificato:** lettura diretta dei 4 file.
- **Sicurezza:** Alta.

### 8. Sign in with Apple mostra «Hai scelto il tuo account Google» nella schermata 18+ e Termini
- **File e righe:** `index.html:849`; `i18n-en.js:569`; `google-auth.js:61`; `app.js:1302-1307`
- **Cosa succede:** `UsGoogleAuth.needsTerms(user)` scatta sia per Google sia per Apple, ma `#usGoogleTerms` ha testo fisso su Google (`"Hai scelto il tuo account Google..."` / `"You chose your Google account..."`). Su iOS chi entra con Apple vede il riferimento a Google (alto rischio di osservazione/rigetto in App Store Review).
- **Come verificato:** lettura diretta dei file indicati.
- **Sicurezza:** Alta.

### 9. Android: tutte le notifiche successive alla prima vengono consegnate silenziose (`setOnlyAlertOnce(true)` su ID fisso `1701`)
- **File e righe:** `android/app/src/main/java/com/usapp/us/UsGuardedMessagingService.java:41-42, 146-149`
- **Cosa succede:** Tutte le notifiche standard (escluse solo `play_invite` e `touch`) riusano `NOTICE_TAG = "us-private-notice"` / `NOTICE_ID = 1701` con `.setOnlyAlertOnce(true)` (`riga 146`). Se nella tendina è rimasta una notifica precedente (es. Domanda del giorno del mattino), ogni notifica successiva del partner (Ti penso, Lasciato per te, Calendario, Post-it, Gioca) aggiorna silenziosamente ID `1701` senza suono, vibrazione né heads-up.
- **Come verificato:** lettura diretta di `UsGuardedMessagingService.java`.
- **Sicurezza:** Alta.

### 10. Android: canale `us_reminders` mai usato e disattivare `us_partner` blocca anche Trovami (`us_trovami`)
- **File e righe:** `android/app/src/main/java/com/usapp/us/UsGuardedMessagingService.java:38, 110-111, 127, 138`; `native-plugins/us-push-support/android/src/main/java/com/usapp/pushsupport/UsPushSupportPlugin.java:59-64, 95`
- **Cosa succede:** `UsPushSupportPlugin` registra il canale `us_reminders`, ma `UsGuardedMessagingService` invia tutti i promemoria/ricorrenze sul canale `us_partner` (`CHANNEL`). Inoltre a `riga 110-111` controlla se `us_partner` è bloccato **prima** del ramo `touch` (`riga 127`), che usa invece il canale dedicato `us_trovami`: silenziare `us_partner` silenzia involontariamente anche Trovami.
- **Come verificato:** lettura diretta dei due file Java.
- **Sicurezza:** Alta.

### 11. Oggi in modalità Giorno senza foto: «Il primo ricordo inizia da qui» quasi invisibile (contrasto ~1:1)
- **File e righe:** `giorno.css:104`; `styles.css:235-239`; `index.html:1035-1038`
- **Cosa succede:** `giorno.css:104` imposta `--us-color-text: #f7efe9` (bianco caldo) su tutto `#home #homeHero` assumendo la presenza di una foto scura sotto. Quando una coppia nuova non ha ancora caricato foto (`#homeEmptyState` visibile sul fondo carta `#f3ece1`), il titolo `<b>Il primo ricordo inizia da qui</b>` eredita `#f7efe9` su `#f3ece1` diventando praticamente illeggibile.
- **Come verificato:** riprodotto dal vivo in Chromium a 390×844 (`live-oggi.png`) + verifica diretta di `giorno.css:104` e `styles.css:235`.
- **Sicurezza:** Alta.

### 12. Recupero password: il messaggio di successo non viene mai visualizzato
- **File e righe:** `public-auth.js:226-232, 266-267, 296, 301`; `app.js:1284-1291, 6286`
- **Cosa succede:** In `completeRecovery()`, dopo `updateUser` + `signOut({ scope: 'local' })`, il controller imposta `mode = 'login'` e chiama `publish('Password aggiornata. Ora accedi con la nuova password.', 'success')`. Ma `statuses` (`righe 266-267`) non ha la chiave `'login'`, quindi `node(statuses[s.mode])` (`riga 301`) è `null` e il messaggio va perso; il ritorno a `authLogin` avviene tramite `SIGNED_OUT` → `initCloud()`, che sovrascrive `#loginStatus` con `"Accedi per entrare in US."`.
- **Come verificato:** lettura diretta di `public-auth.js` e `app.js`.
- **Sicurezza:** Alta.

### 13. Cold start offline con token JWT ancora valido (<1 h) mostra l’errore di onboarding con «Esci» invece di `#usAuthOffline`
- **File e righe:** `app.js:1264, 1314-1332`; `onboarding.js:1520`
- **Cosa succede:** `#usAuthOffline` (`app.js:1264`) scatta solo quando `!session`. Se una coppia apre US offline entro ~1 ora dall’ultimo refresh, `sb.auth.getSession()` restituisce la sessione cached; si passa a `usOnboarding.load(session)` (`riga 1314`) che fallisce offline e mostra la schermata errore di `#usOnboarding` con badge `● da collegare` e pulsante **`Esci`** esposto invece di `#usAuthOffline`.
- **Come verificato:** lettura diretta di `app.js` e `onboarding.js` (e `tests/offline-accesso-browser.test.js` testa solo `getSession` con `session: null`).
- **Sicurezza:** Alta.

### 14. Onboarding: passare a WhatsApp per copiare il codice d’invito svuota i campi e rimanda da «Ho un codice» a «Crea il nostro spazio»
- **File e righe:** `onboarding.js:75, 1443-1448, 1497-1500, 1752-1755`
- **Cosa succede:** Su `visibilitychange` (`document.hidden === true`), `onboarding.js:1753` chiama `controller.suspend(); clearForms();` mettendo `state.kind = ERROR` (`riga 75`). Al ritorno in US (dopo aver copiato il codice d’invito), `changed` è `true` (`riga 1443`) e `riga 1447` reimposta `mode = me.name ? pickFirst() : 'me'`, riportando l’utente da `join` a `create` (e cancellando anche la data o il nome in corso).
- **Come verificato:** lettura diretta di `onboarding.js`.
- **Sicurezza:** Alta.

### 15. Inglese: titolo `<h2>Sei <em>offline</em></h2>` resta letteralmente «Sei offline» sui telefoni inglesi
- **File e righe:** `index.html:806`; `i18n.js:119-125`; `i18n-en.js:35`
- **Cosa succede:** Il tag `<em>` spezza il titolo in due text node (`"Sei "` e `"offline"`), ma `i18n-en.js` contiene solo la chiave intera `'Sei offline': 'You’re offline'`. Su un telefono in inglese il testo sotto si traduce (`"You are still signed in..."`), mentre il titolo resta `"Sei offline"`.
- **Come verificato:** eseguito `UsI18n.lookup` via Node (`"Sei" => null`, `"offline" => null`) **e** riprodotto dal vivo in Chromium con `?us-lang=en` (`#usAuthOffline h2` = `"Sei offline"`).
- **Sicurezza:** Alta.

### 16. Inglese: chiave duplicata `'Impegno'` in `i18n-en.js` sovrascrive `'Plan'` con `'Busy'` nel dettaglio calendario
- **File e righe:** `i18n-en.js:1571, 4317`; `index.html:2055`
- **Cosa succede:** Nel dizionario `EN` esistono 18 chiavi duplicate; 17 hanno lo stesso valore, ma `'Impegno'` è definito come `'Plan'` (`riga 1571`) e poi sovrascritto da `'Busy'` (`riga 4317`). In inglese il kicker `<small>Impegno</small>` del dettaglio impegni condivisi (`index.html:2055`) diventa `"Busy"` invece di `"Plan"`.
- **Come verificato:** analisi programmatica via Node di tutte le chiavi di `i18n-en.js` + `UsI18n.lookup(compiled, 'Impegno') => "Busy"`.
- **Sicurezza:** Alta.

### 17. Inglese: 15 stati su 18 di «Come stai» non tradotti nel Profilo per mismatch maiuscola/minuscola
- **File e righe:** `personaggi.js:460`; `i18n.js:70`; `i18n-en.js:3510-3514`
- **Cosa succede:** `personaggi.js:460` capitalizza la prima lettera (`"Felice"`, `"Stanco"`, `"Innamorato"`, `"Non sto bene"`, `"Al lavoro"`, `"Sui libri"`, `"In palestra"`, ecc.), ma `i18n.js:70` fa lookup case-sensitive e `i18n-en.js:3510-3514` ha solo le forme minuscole. Solo `"A tavola"`, `"Giù"` e `"In viaggio"` trovano corrispondenza; gli altri 15 restano in italiano nel Profilo.
- **Come verificato:** eseguito `UsI18n.lookup` via Node sui termini capitalizzati (`"Felice" => null`, `"Stanco" => null`, ecc.).
- **Sicurezza:** Alta.

### 18. Inglese: `calendar-reminders-worker` invia promemoria calendario solo in italiano (Web Push e iOS)
- **File e righe:** `supabase/functions/calendar-reminders-worker/index.ts:151, 187, 191-205`; `supabase/functions/_shared/calendar-reminder-copy.mjs:8-45`
- **Cosa succede:** Il worker non legge `profiles.locale`, usa `"La tua persona"` fisso, chiama `buildNotification("calendar_reminder", ...)` senza `locale` (titolo sempre `"US. · Calendario"`) e `calendar-reminder-copy.mjs` genera solo frasi italiane (`"Domani"`, `"Tra un’ora"`, `"ti ricorda"`). Gli utenti iOS/Web in inglese ricevono notifiche calendario sempre in italiano.
- **Come verificato:** lettura diretta dei due file server.
- **Sicurezza:** Alta.

### 19. Inglese: Carte del mese (`qa`, `scelta`) sempre in italiano lato SQL + testi non tradotti/misti in Play Us + mesi IT su canvas/widget
- **File e righe:**
  - `supabase/migrations/20261127230104_mese_posti_coordinate.sql:36, 56-57` (`private.us_mese_card` legge `daily_questions.question` e `game_session_items.question_text`/`options` senza variante EN)
  - `play-us.js:188, 239, 251, 386, 393, 473, 593-594` (`toLocaleDateString('it-IT', ...)` fisso; `Tieni<br>premuto` spezzato in 2 nodi non tradotti; `Mandata a {name} ✓`, `Fatto! Aspettiamo {name}…`, `Invito a Play Us`, `Riduci Play Us` assenti in `i18n-en.js`; `${r.intesa} su 3 uguali · sfida ${mine}–${hers}` produce una traduzione ibrida `"2 of 3 uguali · sfida 12–9"`)
  - `oggi-fx.js:385-386` (`MONTHS` italiani disegnati su `<canvas>` in «Ricordi in volo»)
  - `widgets.js:588, 614-617, 639-646` (pillole `memories.label` e mesi `MONTHS` sulle Polaroid PNG sempre italiani, mostrati verbatim dai widget Android/iOS in inglese)
- **Come verificato:** lettura codice + esecuzione di `UsI18n.lookup` via Node (confermato `"2 su 3 uguali · sfida 12–9" => "2 of 3 uguali · sfida 12–9"`, `"Tieni" => null`, `"premuto" => null`, ecc.).
- **Sicurezza:** Alta.

### 20. Inglese: blocchi UI italiani schermati da `translate="no"` o formattati con `'it-IT'` fisso in Noi, Ricordi, Post-it, Eventi, Calendario e Ritmo
- **File e righe:** `moments-albums.js:49, 894` (`Aggiungi il posto` dentro `translate="no"`); `couple-notes.js:54, 232, 289, 296, 310, 424` (`Ora manca ...`, `Ieri`, `Tutti`/`Tuoi`, `tu · adesso`, `'it-IT'` fisso); `bacheca.js:355, 361, 453` (`Arriva un avviso a ...` e `why` dentro `translate="no"`); `noi-v2.js:234, 274` (`Impegno` in `translate="no"` su chip/griglia); `events.js:26, 122` (`'it-IT'` fisso); `calendar.js:8-10, 261-264, 1039-1042, 1454-1463` (`MONTHS_IT`/`WEEKDAYS_IT` fissi); `progression.js:809` (`'DLMMGVS'` fisso).
- **Come verificato:** lettura diretta dei file + verifica di `i18n.js:116, 152` (tutto ciò che sta dentro `translate="no"` viene saltato).
- **Sicurezza:** Alta.

### 21. Inglese: `games.js` non attende `window.usContentLocaleReady()` prima di avviare o aprire una partita
- **File e righe:** `app.js:704-711` vs `games.js:970, 1096, 1131, 1180`
- **Cosa succede:** Su un dispositivo nuovo in inglese, `start_game_round`, `start_swipe_round` e `get_game_session` possono partire prima che `set_my_locale('en')` abbia aggiornato `profiles.locale`, restituendo domande e opzioni in italiano.
- **Come verificato:** lettura diretta di `app.js` e `games.js`.
- **Sicurezza:** Alta.

### 22. Pagine pubbliche `/invito` e `/elimina-account` solo in italiano, con istruzioni obsolete pre-1.6 e riferimenti a «Stories» ritirate
- **File e righe:** `elimina-account.html:1, 59, 90`; `elimina-account.js:23-105`; `invito.html:1, 83`; `invito.js:23-39`; `settings.js:817, 947`; `i18n-en.js:3150, 3186`
- **Cosa succede:** Nessuna delle due pagine carica `i18n.js` o ha variante `-en`. `elimina-account.html:59` indica ancora «Noi › icona Impostazioni in alto a destra» (ora è nel Profilo), `elimina-account.html:90` e `settings.js:817, 947` citano ancora «Stories» (ritirate), e `invito.html:83` dice che il codice «scade dopo poco» (oggi dura 14 giorni).
- **Come verificato:** lettura diretta dei file.
- **Sicurezza:** Alta.

### 23. Service Worker: `supabase-js` non precachato in `install`, caching di risposte HTTP non-OK (404/500) e mismatch `?v=BUILD_ID` nel precache
- **File e righe:** `service-worker.js:129, 243, 245, 330-331, 605-626, 636-644, 729-735`; `index.html:15, 409`; `app.js:140`
- **Cosa succede:**
  1. `supabase.js` (jsDelivr) viene salvato in `us-vendor-v1` solo pigramente in `fetch`, mai in `install`: dopo una prima visita seguita da eviction della cache HTTP (tipica su PWA iOS), un avvio offline fallisce su `window.supabase.createClient` (`app.js:140`).
  2. `/version.json` (`riga 636`) e il fallback same-origin (`riga 732`) non controllano `response.ok`, potendo mettere in cache errori 404/500/502.
  3. Mismatch `?v=BUILD_ID` su `us-launch-letters-v3.png` (precachato con `?v`, richiesto senza in `index.html:409` → miss offline allo splash), `us-symbol-256-v1.png` (precachato senza `?v`, richiesto con `?v` in `index.html:15`) e `icon-192.png` (precachato con `?v`, usato senza nelle push).
- **Come verificato:** lettura diretta di `service-worker.js`, `index.html` e `app.js`.
- **Sicurezza:** Alta.

### 24. `fastboot2.js` è codice morto (non dipinge mai la foto di Oggi al boot)
- **File e righe:** `fastboot2.js:6, 24, 68`; `app.js:2037, 1338`; `index.html:384, 2112`
- **Cosa succede:** `fastboot2.js:6` legge `'us:home-photo:boot:v1'` mentre `app.js:2037` scrive `'us:boot:home-photo:v1'`. Inoltre gira subito dal `<head>` quando `window.usProfile` è ancora `undefined`, quindi `applyHome()` (`riga 24`) esce sempre.
- **Come verificato:** lettura diretta di `fastboot2.js`, `app.js` e `index.html`.
- **Sicurezza:** Alta.

### 25. Lasciato per te (`kind === 'music'`): didascalia stampata due volte
- **File e righe:** `left-for-you.js:324-330`
- **Cosa succede:** Le righe 327 e 328 includono già `${body}`, ma la riga 330 aggiunge di nuovo `if (kind === 'music') content += body;`: ogni brano Spotify con nota mostra il testo duplicato.
- **Come verificato:** lettura diretta di `left-for-you.js:324-330`.
- **Sicurezza:** Alta.

### 26. Capsula del tempo: countdown sbagliato ai confini d’ora («manca 1 ora e 60 minuti», «mancano 2 ore e 1 minuto»)
- **File e righe:** `left-for-you.js:2209-2214`
- **Cosa succede:** `h = Math.floor(left / 36e5)` e `m = Math.max(1, Math.ceil((left % 36e5) / 6e4))` produce `"mancano 2 ore e 1 minuto"` a 2h 00m 00s, `"manca 1 ora e 60 minuti"` a 1h 59m 59s e `"mancano 60 minuti"` a 59m 59s.
- **Come verificato:** eseguita la funzione estratta da `left-for-you.js` via Node con i 5 casi limite esatti.
- **Sicurezza:** Alta.

### 27. Lasciato per te: race condition in `renderCurrent()` dopo `await mediaUrl(item)`
- **File e righe:** `left-for-you.js:583-607`
- **Cosa succede:** Dopo `await mediaUrl(item)` (`riga 590`) non si controlla se il viewer è ancora aperto né se `items[currentIndex]` è ancora lo stesso elemento: una chiusura o un «Apri il prossimo» rapido può sovrascrivere il DOM e marcare come visto (`markSeenWhenShown`) un messaggio mai mostrato.
- **Come verificato:** lettura diretta di `left-for-you.js`.
- **Sicurezza:** Alta.

### 28. Ricordi: eliminare un Ricordo o una foto dell’album non chiama `UsPlus.refresh()` (quota 40/40 resta bloccata) + `deleteAlbumPhoto` fragile
- **File e righe:** `app.js:4078, 4135, 4856-4870`; `moments-albums.js:287, 293, 671-688`
- **Cosa succede:** Con `plus_quotas_on` attivo, dopo l’eliminazione di un Ricordo o di una foto in album `UsPlus.refresh()` non viene mai chiamato: la cache client resta a `40/40` e continua a bloccare nuovi upload finché non passano >60 s in background. Inoltre `deleteAlbumPhoto` non usa `.select('id')` sul `DELETE` e a `riga 686` legge `currentAlbum.id` dopo gli `await` senza controllare che l’album non sia stato chiuso (`TypeError`).
- **Come verificato:** lettura diretta di `app.js` e `moments-albums.js`.
- **Sicurezza:** Alta.

### 29. Impostazioni: `nextRelationshipLabel()` sempre avanti di +1 giorno («mesiversario domani» il giorno stesso) + overflow sui giorni 29/30/31
- **File e righe:** `settings.js:62-70`
- **Cosa succede:** `target` alle 12:00 meno mezzanotte con `Math.ceil` rende `delta === 0` irraggiungibile: il giorno esatto del mesiversario mostra `"mesiversario domani"`. Nei mesi corti `new Date(y, m, 31, 12)` trabocca nel mese dopo (a differenza di `noi-v2.js:81` ed `events.js:21`).
- **Come verificato:** eseguita `nextRelationshipLabel('2025-12-18')` il `2026-12-18` via Node → risultato `"mesiversario domani"`.
- **Sicurezza:** Alta.

### 30. Calendario: modificare un impegno lascia aperto sotto il dettaglio coi dati vecchi + orario invalido salvato in silenzio come «Tutto il giorno»
- **File e righe:** `calendar.js:1118-1124, 1231-1236, 1296-1300, 1341`
- **Cosa succede:**
  1. `#usCalendarDetailEdit` (`riga 1341`) apre il form senza chiudere `#usCalendarDetailSheet`, e `saveEntry()` (`riga 1296`) chiude solo il form: sotto resta il dettaglio con i dati pre-modifica.
  2. Un’ora scritta male (es. `25:00`, `14:99`) restituisce `''` da `normalizeTimeField()` senza errore e a `riga 1233` salva l’impegno in silenzio come «Tutto il giorno» (o senza ora di fine).
- **Come verificato:** lettura diretta di `calendar.js`.
- **Sicurezza:** Alta.

### 31. Noi / La nostra settimana: «Sera libera» ignora il calendario del telefono e conta 1 minuto gli impegni senza fine
- **File e righe:** `noi-v2.js:311-318`; `calendar.js:28-31, 212-214`
- **Cosa succede:** `freeEvenings` riceve solo `snapshot.appointments` (non `snapshot.phone`) e `partitionDayBusy` usa `ends_at` grezzo invece di `entryBusyEndMs(e)`: una serata occupata sul calendario del telefono o una cena alle 19:30 senza ora di fine viene comunque etichettata «Sera libera».
- **Come verificato:** lettura diretta di `noi-v2.js` e `calendar.js`.
- **Sicurezza:** Alta.

### 32. Noi / Calendario: mismatch di fuso orario tra `Europe/Rome` (`noi-v2.js`) e fuso locale (`calendar.js`, `phone-calendar.js`) fuori dall’Italia
- **File e righe:** `noi-v2.js:25, 277, 291-293, 644-646`; `calendar.js:36, 103`; `phone-calendar.js:58-63, 95`
- **Cosa succede:** Per una coppia in fuso negativo (es. America, 20:00 locali = 02:00 di domani a Roma), Noi evidenzia domani come oggi, oscura la giornata locale come passata e in «Prossimi» (`day >= from`) nasconde gli impegni ancora da svolgere quella sera.
- **Come verificato:** lettura diretta dei 3 file.
- **Sicurezza:** Alta.

### 33. Play Us: ridurre l’invito blocca l’ingresso a partita accettata; errore `send()` in Tappa 3 blocca «Fatto»/autosalvataggio; gesto «Bacio» senza espressione
- **File e righe:** `play-us.js:15, 50, 215, 226, 284-296, 423-428, 444-453, 474, 652`
- **Cosa succede:**
  1. `close()` imposta `minimized = session.id` anche su `status === 'invited'` (`riga 215`): quando il partner accetta, `syncScreens()` (`riga 226`) non porta chi ha invitato in partita.
  2. `saveEdit()` imposta `body.dataset.saving = '1'` (`riga 447`) e lo resetta solo nel `catch`, ma `send()` (`righe 284-296`) cattura gli errori RPC e ritorna `false`: un errore temporaneo blocca per sempre «Fatto» e l’autosalvataggio. Inoltre `im.onload` (`riga 426`) può sovrascrivere tratti/adesivi messi prima che finisca il download della foto.
  3. In `mountSend()` (`riga 474`), `.map(([k, e, n]) => ...)` scarta `g[3]` (`'bacio'` / `'felice'`), quindi il tasto «Bacio» mostra l’avatar neutro.
- **Come verificato:** lettura diretta di `play-us.js`.
- **Sicurezza:** Alta.

### 34. Gioca: costo gettone `♡1` visibile anche a US Plus e su modalità giocate a 0 gettoni; `openPerVoi` salta `UsPlus.offer`; `+15` XP fisso; `autoNext` non cancellato su Indietro
- **File e righe:** `games.js:322-327, 434-439, 614-623, 641-642, 930-933, 1055-1064, 1149-1195, 1660-1675, 1814-1864`; `supabase/migrations/20261128104932_bilanciamento_v1.sql:209`
- **Cosa succede:**
  1. `cardAction()` non verifica `allowance()?.plus` (gli utenti Plus vedono `♡1` su ogni gioco e categoria Plus) né `freeLeft()` sul ramo `played` (a 0 gettoni la scheda dice `Gioca ancora ♡1` ma al tap apre silenziosamente il vecchio reveal).
  2. `openPerVoi()` (`righe 1187-1195`) non controlla `!freeLeft()` / `UsPlus.offer('gioca')`, lanciando una RPC destinata a fallire quando i 3 gettoni sono finiti.
  3. Il reveal stampa sempre `+15 per il vostro livello` (`GAME_XP = 15`), mentre il server assegna `15 / 8 / 8 / 0` XP.
  4. `autoNext` (340 ms) non è cancellato su Indietro/invio manuale/chiusura foglio (`righe 1055, 1489, 1814`), potendo inviare o ri-avanzare sulla domanda adiacente.
- **Come verificato:** lettura diretta di `games.js` e della migrazione SQL.
- **Sicurezza:** Alta.

### 35. Carte del mese (`mese.js`): chiudere durante l’animazione del pacchetto o dopo l’ultima carta lancia `TypeError`
- **File e righe:** `mese.js:340-346, 453-459, 553, 572-576`
- **Cosa succede:** Premere `×` svuota `l.innerHTML = ''` (`riga 344`). Se avviene durante i 520 ms del coperchio (`riga 453`) o durante i 380 ms prima di `finale(l)` (`riga 553`), la ripresa accede a `.body` / `[data-um-part="pile"]` / `[data-um="pile"]` su `null` generando eccezioni non gestite.
- **Come verificato:** lettura diretta di `mese.js`.
- **Sicurezza:** Alta.

### 36. Trovami: punto del partner congelato se cade la rete prima del proprio tocco + notifica chiamata (`touch`) inviata in background se si esce entro 1,5 s
- **File e righe:** `toccatevi.js:147, 202, 244-275, 488-493`
- **Cosa succede:**
  1. `pulse()` esce subito se `!mine` (`riga 202`): se chi apre Trovami non ha ancora toccato e il partner cade senza `'up'`/`'bye'`, `paint()` non viene più richiamato e il punto del partner resta congelato oltre `STALE_MS`.
  2. Su `visibilitychange` (`d.hidden && isOpen()`, `riga 489`), `ackTimer` e `quietTimer` non vengono cancellati: uscendo entro 1,5 s parte comunque `sendWebPushEvent('touch')` facendo vibrare il partner per 30 s.
- **Come verificato:** lettura diretta di `toccatevi.js`.
- **Sicurezza:** Alta.

### 37. Eventi Realtime scartati in background non recuperati al rientro rapido (<30 s) + `US vi ricorda` «Non dirmelo più» inerte su `scopri`/`guardaroba` + premio Lettera sempre `"oggi alle HH:MM"`
- **File e righe:** `app.js:5966, 6279`; `us-ricorda.js:296, 355`; `think-reward.js:114` (`app.js:5937`)
- **Cosa succede:**
  1. Con `document.hidden === true`, `scheduleUsRealtimeRefresh` scarta gli eventi (`app.js:5966`), e rientrando entro 30 s `usShortAway()` salta il refresh (`app.js:6279`): risposte/Ti penso/calendario arrivati in quella finestra restano fermi fino al polling a 60 s.
  2. `us-ricorda.js:296` mostra «Non dirmelo più» anche per `scopri` e `guardaroba`, ma `askMute()` (`riga 355`) fa `return` silenzioso senza feedback.
  3. `think-reward.js:114` scrive sempre `oggi alle HH:MM` anche per un Ti penso ricevuto la sera precedente (apribile entro 24 h).
- **Come verificato:** lettura diretta dei 3 file.
- **Sicurezza:** Alta.

### 38. Pulizia incompleta al logout/cambio account e doppia istanza WebGL MapLibre
- **File e righe:**
  - `widgets.js:458, 489, 995-1014, 1037-1051`: `avatarImagesSignature` non azzerata in `clear()` né al cambio coppia → dopo logout+login nella stessa sessione i widget nativi non rigenerano i 20 PNG avatar (restano sui fallback).
  - `ricordi-place.js:404-435, 522-539`: due `drawMap()` concorrenti durante `await loadMapLibre()` creano due canvas/istanze WebGL MapLibre sovrapposte; inoltre manca `us-identity-change` (punti/marker stantii).
  - `play-us.js:655-661`: su `us-identity-change` non chiude il foglio né pulisce stato/banner e accumula loop `setTimeout(boot, 1200)` paralleli.
  - `games.js:877-887, 1875-1882`: cache 10 min `plusPreview` e `meseEv` non azzerati al cambio account.
  - `feste.js:109, 116, 288`: logout non smonta Lucine, `lucineTimer` (520 ms) né `#usAngoloStemmi`; race su `get_feste_v1`.
  - `left-for-you.js:2482-2488`: logout non pulisce `capsules`, `capsuleTimer`, `unseenCount` né rimuove `realtimeChannel`.
  - `events.js:173-177`, `bacheca.js:163-176`, `plus.js:150-171`, `personaggi.js:523, 1067`: cache/stato in memoria non azzerati o senza check identità dopo `await`.
- **Come verificato:** lettura diretta di tutti i moduli elencati.
- **Sicurezza:** Alta.

### 39. Navigazione Back: layer multi-step (`ricordi-cerca`, `notes`, `mese`) chiudono due livelli insieme + race su toggle push in Impostazioni
- **File e righe:** `navigation.js:474-486, 533-539`; `settings.js:677`
- **Cosa succede:** Quando un layer multi-step torna indietro internamente, `closeLayersAbove` esegue `layerEntries.delete(layer.id)` (`riga 483`) anche se il layer resta aperto; al Back successivo da un secondo foglio aperto sopra (es. `#usBachecaSheet` sopra `#usRicordiCerca`), `at` è `undefined` e chiude entrambi in un colpo. In `settings.js:677`, `closeModal(); setTimeout(..., 250)` gareggia con il `history.back()` a fine `exitSurface` (~220–260 ms) e può richiudere subito il foglio Notifiche.
- **Come verificato:** lettura diretta di `navigation.js` e `settings.js`.
- **Sicurezza:** Alta.

### 40. Widget Lavagna: autore errato (`by: 'me'`) sul widget del partner dopo undo + pubblicazione superflua a lavagna vuota
- **File e righe:** `lavagna.js:849-861, 902-905`; `supabase/functions/_shared/widget-board-core.mjs:86-97`
- **Cosa succede:** Dopo un undo proprio, se il tratto rimasto in cima è del partner, `publishBoard` manda `by: last ? 'me' : ''` (`riga 860`) invece di verificare `last.author_id === me()`: sul widget del partner il suo stesso tratto appare firmato dall’altro. Inoltre a lavagna vuota ogni apertura scatta `publishBoard('lavagna', { state: 'empty' })` + silent push.
- **Come verificato:** lettura diretta di `lavagna.js` e `widget-board-core.mjs`.
- **Sicurezza:** Alta.

### 41. Avatar live (`<bot-avatar.us-live>`): memory leak dei nodi rimossi dal DOM
- **File e righe:** `avatar-vivo.js:870, 893, 901-909`
- **Cosa succede:** Il `MutationObserver` non rimuove mai i nodi disconnessi dal `Set` `live` né chiama `io.unobserve(el)`; `cleanup()` gira solo dentro `emote()` (`riga 893`), accumulando nodi in memoria a ogni re-render o apertura/chiusura dell’editor.
- **Come verificato:** lettura diretta di `avatar-vivo.js`.
- **Sicurezza:** Alta.

---

## Minori

1. **Testi EN/copy minori in nativo e app:**
   - `think-reward.js:104`: `"Tocca il sigillo"` assente in `i18n-en.js`.
   - `native-plugins/us-push-support/ios/Sources/UsPushSupportPlugin/UsPushSupportPlugin.swift:34-36`: azione rapida iOS `US_THINK` hardcoded `"Ricambia"` anche in inglese.
   - `native-plugins/us-push-support/android/src/main/java/com/usapp/pushsupport/UsPushNotices.java:17, 251` e `UsGuardedMessagingService.java:40`: fallback `"Apri US per vedere le novità."` solo IT.
   - `native-plugins/us-push-support/android/src/main/java/com/usapp/pushsupport/UsPushChannels.java:37-38`: canali Android solo IT e citano ancora `"quest"` (ritirato).
   - `games.js:642, 931`: `aria-label` composti delle card senza pattern in `i18n-en.js`.
   - `settings.js:799, 1100`: logout cita solo email/Google (omette Apple); reauth Google su web cita solo Android (omette iPhone).
   - `plus.js:235` e `public-auth.js:26-29, 271-274`: link Termini/Privacy senza suffisso `-en` in inglese (diverso da `settings.js:735-736`).
   - `noi-v2.js:670`: timer «Vi rivedete tra» usa `'ORE'` anche per `01`; in `live-noi.png` il sottotitolo del post-it «Le vostre idee» (`Le cose da fare i`) viene tagliato sul bordo senza ellipsis.
   - *(Verificato: lettura codice + `UsI18n.lookup` + `live-noi.png`; Sicurezza: Alta)*
2. **Worker push e sicurezza minore:**
   - `supabase/functions/us-ricorda-push-worker/index.ts:38-40`, `invite-reminder-job/index.ts:26-28`, `monthiversary-job/index.ts:18, 21, 33`: falliscono su VAPID mancante prima di consegnare FCM/APNs; `monthiversary-job` usa `!==` invece di `sameSecret` e non passa `dedupeKey`.
   - `supabase/functions/us-widget-state/index.ts:78, 97-99` (legacy congelata): token in query string e controllo `couple_id` mancante (non deployare senza fix).
   - `widgets.js:1055-1058`: logout offline non accoda la revoca di `widget_action_tokens` per retry.
   - `app.js:952-966, 1016`: `us:resume:v1` non rimosso al logout; fallback hardcoded del project ref di produzione in `usAppLockAccountLogin`.
   - *(Verificato: lettura codice; Sicurezza: Alta)*
3. **Prestazioni, risorse e edge case UI:**
   - `personaggi.js:629` (`350`): memoizzazione morta in `paintWardrobe()` perché gli ID `uav${++avSeq}` cambiano a ogni chiamata (ricostruisce ~18 SVG a ogni `paintAll()`).
   - `avatar-editor.js:286, 439, 466`: `clearTimeout` mancante sul fallback Safari di `requestIdleCallback`; mancata chiusura su logout.
   - `weekly-challenge.js:383-388` (`index.html:2130`): script ancora caricato e chiama `get_weekly_challenge` a ogni rientro su Gioca nonostante la sfida settimanale sia spenta.
   - `play-us.js:314, 610, 631, 641, 652`: `TypeError` su `[data-play-guess]` se Tappa 4 scade durante `send()` + doppio tap non bloccato; `setInterval(..., 500)` sempre attivo anche a Play Us chiuso; messaggio free «Domani un’altra partita» mostrato anche a utenti Plus in 3 punti.
   - `play-us-maze.js:102-107`: swipe touch senza `setPointerCapture` né flag attivo.
   - `mese.js:704, 712, 749-755, 767-780, 839-840, 870-935, 970`: copertina scrive `· 1 rara` anche se la rara è eliminata (`gone`) o a 0 carte; su canvas il sigillo oro copre parte del testo su `posti`/`scelta`/`lettera`; `ImageBitmap` non chiusi con `.close()`; `imgCache` memorizza per sempre anche i fallimenti `null`.
   - `moments-albums.js:346, 584`: una singola foto secondaria non firmabile nasconde per sempre Elimina.
   - `app.js:4078, 4124-4138` / `moments-albums.js:276-279`: upload multi-foto che sfora quota 40 a metà mostra errore generico invece del messaggio Plus.
   - `couple-notes.js:524-532`: spunte rapide su checklist senza coda per nota (race su `UPDATE` dell’intero array).
   - `left-for-you.js:1289, 1311, 1352-1353`: pulsante cambia fotocamera ri-mostrato su dispositivi single-camera da `updateCameraUi()`.
   - `think-reward.js:145-157`: `played.add(key)` prima del ritardo 900 ms brucia il premio se si chiude subito.
   - `toccatevi.js:159-186`: sollevare un secondo dito in multi-touch azzera il tocco.
   - `onboarding.js:1559`: `render()` riabilita anche gli swatch colore già presi e non disabilita `textarea` in stato `busy`.
   - `plus-purchase.js:112, 114`: `us-auth-resolved` non chiama `paintSettingsRow()`.
   - `app.js:6349` (`3188-3198`): listener globale `Escape` chiama `closeToday()` anche a `#today` chiuso, potendo resettare `body.style.overflow` di altri modali.
   - `ricordi-place.js:204-254` e `year-recap.js:160-164`: manca la chiusura con `Escape`.
   - `oggi-look.js:413`: dedupe di `specialDayBurst()` su data UTC invece che locale/Europe/Rome.
   - `progression.js:1578`: `data-us-think-fx` non rimosso al logout; `ricordi-inline-carousel.js:9`: `urlCache` non svuotata su cambio identità; `settings.js:270-285, 709-728`: race tra modali asincroni (`showStoryArchive`, `syncStatusModal`); `us-ricorda.js:435` e `app.js:276-294, 5818`: residui stato in memoria al logout.
   - *(Verificato: lettura codice; Sicurezza: Alta)*

---

## Sospetti non verificati

1. **`left-for-you.js:328` (possibile XSS al click su `music` fallback):** se `extractSpotifyTrackId(item?.media_path)` non trova un track ID, `item.media_path` va in `<a href="${escapeHtml(...)}">` senza controllare che lo schema sia `https:`. Dipende dai vincoli lato DB/RPC su `left_for_you.media_path` (non verificati su SQL).
2. **`member-status.js:472` (possibile persistenza del vecchio `reply_gesture`):** `write()` fa merge su `state.mine`; se l’RPC `set_member_status` non ritorna `reply_gesture: null` esplicito, la pillola `#usOggiGot` dello stato precedente può restare visibile fino al refresh successivo.
3. **`play-us.js:449-450` (`canvas.toBlob(..., 'image/webp')` su iOS WebKit):** su Safari/iOS WebKit `toBlob('image/webp')` ricade su PNG o `null` e `upload()` etichetta comunque `image/webp` senza controllare `if (!blob)`. Da verificare su iPhone reale.
4. **`supabase/migrations/20261202114552_giro_problemi_server.sql:25-33`:** `play_us_state` non scherma nel JSON i payload delle Tappe 3–5 prima di Tappa 7 (nessuno spoiler in UI, ma presenti in rete).
5. **`play-us.js:542-546` e `622, 630`:** margine di soli 2 s tra fine labirinto (45 s) e scadenza tappa (47 s) con rischio `time is up` su rete lenta; possibile race tra «Annulla invito» e «Accetta» nello stesso istante.
6. **`supabase/migrations/20261127184444_gioca_intesa_v1.sql`:** possibile spoiler indiretto sul contatore «uguali» sull’hub prima che l’utente abbia aperto il reveal di una partita appena completata.
7. **`public-auth.js:227-228`:** possibile race se `supabase-js` emette `SIGNED_OUT` sincronamente prima che `signOut({ scope: 'local' })` risolva, facendo tornare `{ ok: false, kind: 'stale' }` a `completeRecovery()`.
8. **`bacheca.js:402` / `ricordi-cerca.js:152, 229`:** aprire un ricordo da Preferiti/Ricerca quando `#momentsGrid` non è ancora stato idratato (es. arrivo diretto da push) potrebbe non trovare `.moment-card[data-moment-id]`; in `ricordi-cerca.js:164` il dettaglio usa l’indice numerico `detail` e può slittare se togliere un post-it rimuove la riga dai risultati.
9. **`navigation.js:574-580`:** durante i 200–480 ms di `exitSurface`, riaprire subito lo stesso overlay potrebbe non far vedere la transizione chiuso→aperto a `scanLayers`.
10. **`service-worker.js:742`:** `refresh.catch(() => caches.match(request))` può risolvere `undefined` invece di `Response.error()` su miss offline (possibile warning su WebKit).
11. **Widget avatar del partner a US chiusa & pulizia SQL al logout/uscita:** il segnale silenzioso `partner_look` aggiorna i tratti vettoriali ma non i 20 PNG rasterizzati in WebView; non ho ispezionato il corpo SQL di `s32_leave_couple` / `s32_delete_account_data` per verificare la revoca di `widget_action_tokens`, `widget_board_state` e `device_push_tokens`.

---

## Nota per Claude

- **Cosa ho guardato:** l’intero frontend web/PWA di staging (`152d51c3`: auth/onboarding/app-lock/SW/i18n, Oggi/avatar/gesti/Capsula/Trovami/Feste, Noi/calendari/lavagna/post-it, Ricordi/Preferiti/Mappa/ricerca, Gioca/Play Us/Carte del mese, Plus/Impostazioni/navigazione), i plugin nativi Android/iOS (push e widget) e le Edge Function di push/widget, con 120 unit test, 3 suite browser Playwright e verifiche live in Chromium.
- **Cosa non ho guardato:** build native Gradle/Xcode su device fisici Android/iOS, test completi di tutte le ~180 migrazioni SQL (ho verificato solo quelle di Gioca/Play Us/Mese/Feste), i file del sito vetrina `sito/`, i workflow GitHub Actions e la suite completa dei test browser (ho eseguito 3 suite chiave una alla volta).
- **Da dove ripartire:** mettere subito in sicurezza i 6 bloccanti prima della 1.7.2/vendita Plus — in ordine: (1) `play-us.js` presence `partnerSeenAt` + `getUserMedia` Tappa 5, (2) `app-lock.js` + `app.js` bypass «Riprova» e logout forzato offline >1 h, (3) `plus.js` CTA/testo legale del piano Mensile, (4) `phone-calendar.js` leak privacy su «Solo Impegno», poi i fix ad alto impatto store/UX (`index.html:849` Apple/Google, `index.html:806` «Sei offline», `giorno.css:104` contrasto Oggi vuoto, `UsGuardedMessagingService.java:146` `setOnlyAlertOnce`, `app-links.mjs`/`widgets.js` gate `UsAppLock`).
