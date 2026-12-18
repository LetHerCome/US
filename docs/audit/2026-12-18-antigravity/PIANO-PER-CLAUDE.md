# Piano operativo per Claude — Revisione & Miglioramenti US (approvato da Francesco)

- **Data:** 2026-12-18
- **Autore:** Antigravity (su incarico di Francesco)
- **Stato approvazione:** **APPROVATO DA FRANCESCO** (*«ora io la penso come te quindi quelli che devi cambiare cambiali se hai abbastanza usage altrimenti passa a claude un file dettagliatissimo con tutti i cambiamenti da fare e digli che sono approvati da me»*).
  - Restano comunque validi i soliti gate di governance: **tavola approvata prima di cambi visivi di layout**, **via esplicito prima di push/merge/SQL/Edge/deploy/store**.
- **Ramo / worktree di lavoro di Antigravity:** `antigravity/revisione` in `F:\AI\US-agy-revisione`, partito da `origin/mission/us-store-s3-1-public-auth-staging-20261011` (`152d51c3`). Nessun push effettuato.
- **Documento di audit completo:** `REVISIONE-ANTIGRAVITY.md` (commit `0f08b685`).

---

## 1. Cosa è GIÀ stato implementato e testato su `antigravity/revisione`

Prima di rifare lavoro già fatto, verifica e integra questi 3 commit locali (tutti testati, zero modifiche a `assets/` o Supabase):

### Commit `3cb93b7a` — I 6 bug bloccanti
1. **`play-us.js`:**
   - **Bloccante #1 (`partnerLeftAt`):** traccia `partnerLeftAt` al passaggio `partnerOnline: true → false` invece di riusare il vecchio `partnerSeenAt`, così aprire la fotocamera in Tappa 2 non abbandona più la partita dopo ~250 ms ma rispetta i 60 s reali.
   - **Bloccante #2 (Tappa 5 vocale):** traccia `heldDown`/`pendingMic` durante `await getUserMedia`, scarta e ferma le tracce se il dito si è alzato o la vista è cambiata, e ferma `MediaRecorder`/stream/timer su `close()` e cambio tappa via `stopRec`.
   - Fix correlati inclusi: `close()` non imposta `minimized` su `status === 'invited'` (chi invita entra appena il partner accetta); `mountEdit()` disegna la foto con `destination-over` senza cancellare tratti già messi; `saveEdit()` resetta `body.dataset.saving = '0'` se `send()` torna `false` e controlla `if (!blob)`; `mountSend()` passa la tupla intera `g` a `gestureArt` (ripristina faccia `bacio`); `play-us.js:610` protetto da null + doppio tap; autosave Tappa 3 spostato in `tick()` (via il `setInterval` eterno); reset completo su `us-identity-change` senza loop paralleli `boot()`; `nextLine()` su toast Plus; data locale `UsI18n.tag`.
2. **`app-lock.js` + `app.js`:**
   - **Bloccante #3:** aggiunto `pendingSessionCheck`: dopo `'unknown'` in `unlock()`, «Riprova» (`retryBoot` → `evaluate`) riesegue `checkSession()` invece di aprire l’app solo perché il nativo è `locked: false`.
   - **Bloccante #4:** `usVerifySessionForAppLock()` ritorna `'unknown'` (non `'invalid'`) quando si è offline con sessione locale salvata o JWT scaduto da >1 h, evitando il logout forzato irreversibile.
3. **`plus.js` + `plus-purchase.js`:**
   - **Bloccante #5:** selezionare il piano Mensile aggiorna dinamicamente CTA (`Attiva a {price}/mese`) e testo legale (`{price} al mese. Disdici quando vuoi da {store}.`) sia nel foglio sia nella schermata intera. Link Termini/Privacy ora usano `-en` in inglese; `state = null; loading = null` su `us-identity-change`; `plus-purchase.js` chiama `paintSettingsRow()` anche su `us-auth-resolved`.
4. **`phone-calendar.js`:**
   - **Bloccante #6:** aggiunto `state.settingsOpen` (nessun sync automatico mentre il foglio impostazioni/privacy è aperto), `state.resyncPending` (un `sync({ force: true })` arrivato durante `inFlight` viene rieseguito subito nel `finally` con le nuove preferenze «Solo Impegno») e `state.clearEpoch` (una `phone_calendar_replace` in volo non può più ripopolare dopo `clearServer()`).

### Commit `3e7a0c99` — Fix importanti su Accesso, Offline, SW, Oggi Giorno, Notifiche, Widget, Capsula, Trovami, Feste, Avatar
- **`index.html` + `app.js`:** `<h2>Sei offline</h2>` (si traduce correttamente in `"You’re offline"` in inglese, verificato su Chromium); `#usGoogleTermsLede` dinamico tra Apple e Google; offline con JWT ancora valido (<1 h) instradato su `#usAuthOffline` invece dell’errore onboarding con «Esci»; `us:resume:v1` rimosso al logout; `usRealtimeMissedWhileHidden` recupera al rientro rapido (<30 s) gli eventi Realtime scartati in background; `Escape` globale controlla `#today.open`; `UsPlus.refresh()` chiamato dopo `commitMomentDeletion`.
- **`public-auth.js`:** conferma `"Password aggiornata. Ora accedi con la nuova password."` preservata su `#loginStatus` tramite `window.__usAuthNextStatus` e `statuses.login`; link legali con suffisso `-en` in inglese.
- **`onboarding.js`:** su `visibilitychange` hidden non cancella form/step su `me`/`create`/`join` (solo `MEMBER_WAITING_PARTNER` sospende/pulisce il codice), così copiare il codice da WhatsApp non rimanda più su «Crea»; `render()` rispetta `.is-taken` e blocca `textarea` in stato `busy`.
- **`giorno.css`:** contrasto corretto su `:root[data-us-luce="giorno"] #home #homeHero.is-empty .home-empty-state` (testo `#231b1d` e bottone scuro su carta `#f3ece1`, verificato visivamente su Chromium).
- **`service-worker.js`:** controllo `response.ok` su `/version.json` e fallback same-origin; fallback `{ ignoreSearch: true }` per risolvere i mismatch `?v=` offline (`us-launch-letters-v3.png`, `us-symbol-256-v1.png`, `icon-192.png`); `Response.error()` al posto di `undefined`.
- **`app-links.mjs` + `widgets.js`:** deep-link Android e widget ora attendono `UsAppLock.whenOpen()` prima di navigare o chiamare `play_us_answer`/`UsToccatevi.open`; `avatarImagesSignature` resettata in `clear()` e cambio account; `memories.label` e mesi delle Polaroid localizzati in inglese.
- **`UsGuardedMessagingService.java` + `UsPushSupportPlugin.swift`:** rimosso `.setOnlyAlertOnce(true)` dalle notifiche standard Android; controllo `channelBlocked` saltato per `touch` così silenziare `us_partner` non blocca `us_trovami`; localizzata `"Ricambia"` → `"Send back"` su iOS.
- **`left-for-you.js`:** rimosso `${body}` duplicato su `music` + controllo `^https://` sul fallback `href`; fix `capsuleCountdown` (usa `totalMins = Math.max(1, Math.ceil(left / 6e4))`, zero `"1 ora e 60 minuti"` o `"2 ore e 1 minuto"`); guard dopo `await mediaUrl(item)` in `renderCurrent()`; cleanup completo su logout (capsule, timer, `realtimeChannel`); fix `switcher.disabled` su single-camera.
- **`toccatevi.js`:** `staleTimer` pulisce il punto del partner anche se `!mine`; `visibilitychange` cancella `ackTimer`/`quietTimer`/`ring`; tracciamento `minePointerId` su multi-touch.
- **`us-ricorda.js`, `think-reward.js`, `feste.js`, `avatar-vivo.js`, `personaggi.js`, `avatar-editor.js`, `oggi-fx.js`, `oggi-look.js`:** nascosto «Non dirmelo più» su `scopri`/`guardaroba` + cleanup logout; data reale oggi/ieri e `played.add` posticipato nella Lettera di Ti penso; cleanup completo di Lucine/timer/stemmi in `feste.js`; rimozione nodi disconnessi dal `Set` `live` e `io.unobserve` in `avatar-vivo.js`; memoizzazione normalizzata `/uav\d+/g` in `paintWardrobe` + reset `lookUnlocks` in `personaggi.js`; `clearTimeout(warmIdle)` Safari + chiusura al logout in `avatar-editor.js`; mesi EN in `oggi-fx.js`; data locale in `oggi-look.js`.

### Commit `7a7b0492` — Fix importanti su Noi, Calendario, Ricordi, Gioca, Mese, Back, Pagine pubbliche e Inglese
- **`settings.js`:** `nextRelationshipLabel()` corretto con giorni civili UTC + clamp 29/30/31 (verificato: il giorno stesso stampa `"mesiversario oggi"`); aggiunti Apple al testo logout e telefono generico al reauth Google.
- **`calendar.js`:** `partitionDayBusy` usa `entryBusyEndMs(e)`; rifiuta orari scritti male invece di salvare in silenzio come «Tutto il giorno»; chiude `#usCalendarDetailSheet` al salvataggio dopo modifica.
- **`noi-v2.js`:** `freeEvenings` include `snapshot.phone`; singolare `ORA` per `01`; `'Busy'` in inglese per eventi del calendario telefono in modalità `item.busy`.
- **`moments-albums.js`:** `deleteAlbumPhoto` usa `.select('id')`, chiama `UsPlus.refresh()` e controlla `currentAlbum?.id`; rimosso `translate="no"` dal placeholder `'Aggiungi il posto'`.
- **`lavagna.js`:** `by` corretto (`me`/`partner`) verso il widget del partner dopo undo; evita `publishBoard('empty')` superfluo a lavagna già vuota all’avvio.
- **`ricordi-place.js`:** flag `mapLoading` blocca doppia istanza WebGL MapLibre + pulizia su `us-identity-change`.
- **`navigation.js`:** non cancella `layerEntries` quando un layer multi-step (`ricordi-cerca`, `notes`, `mese`) resta aperto dopo un passo indietro interno.
- **`games.js`:** `cardAction` non mostra `♡1` a utenti US Plus e mostra `Rivedi` senza costo su modalità giocate a 0 gettoni; `openPerVoi` controlla `!freeLeft()` / `UsPlus.offer('gioca')`; `clearTimeout(autoNext)` su `showHub`/`submitAnswer`/`prev`; `await window.usContentLocaleReady?.()` prima di `start_game_round`, `start_swipe_round` e `get_game_session`; reset `plusPreview`/`meseEv`/`perVoiPartnerQuestion.clear()` su `us-identity-change`.
- **`mese.js` + `play-us-maze.js`:** guard `isConnected` su `openNow()` e `finale()` (niente `TypeError` chiudendo durante le animazioni); `· 1 rara` solo se la carta rara è presente; Y corretta sotto il sigillo oro per `posti`/`scelta`/`lettera`; `img.close?.()` sugli `ImageBitmap` + non mette in cache i fallimenti `null`; bottone rinominato **«Condividi le carte»** (al posto di «Condividi su TikTok»); `setPointerCapture` + `dragging` nel labirinto.
- **`i18n-en.js` + `elimina-account.html` + `invito.html`:** rimossa collisione `'Impegno': 'Busy'` (ripristinato `'Impegno': 'Plan'`); aggiunte ~35 traduzioni EN mancanti (Apple terms, Plus mensile, Capsula ore esatte, Play Us, 15 stati Come stai maiuscoli del Profilo, `Tocca il sigillo`, `Condividi le carte`, `ieri alle {time}`, `ORA`, errori orario calendario); aggiornate istruzioni Profilo › Impostazioni e rimossa "Stories" in `elimina-account.html`, aggiornato "14 giorni" in `invito.html`.

**Verifiche eseguite dopo i commit:**
- 256+ test unitari su tutte le aree toccate: **tutti verdi**.
- Test browser Playwright (uno alla volta): `offline-accesso-browser.test.js` (1/1 verde, 0 pageerror), `plus-acquisti-browser.test.js` (7/7 verdi), `il-vostro-mese-browser.test.js` (3/3 verdi), probe Chromium live su `?us-lang=en` (`"You’re offline"`) e `live-oggi-fixed.png` (contrasto Giorno verificato).

---

## 2. Modifiche approvate da Francesco da completare a cura di Claude

### Blocco A — Server Supabase (SQL + Edge Functions)
*(Antigravity non tocca Supabase per regola del plugin `francesco-us`.)*

1. **Carte del mese in inglese (nuova migrazione SQL su `private.us_mese_card`):**
   - **Riferimento:** `supabase/migrations/20261127230104_mese_posti_coordinate.sql:36, 56-57`.
   - **Cosa fare:** quando `private.us_caller_locale() = 'en'`, per `kind = 'qa'` leggere la domanda localizzata (join su `daily_question_templates.question_en` con fallback a `q.question`) e per `kind = 'scelta'` leggere testo/opzioni tramite `private.game_v2_item_en` (come già fa `20261216090000_inglese_play_us_archivio_gioca`).
2. **Notifiche calendario in inglese (`calendar-reminders-worker`):**
   - **File:** `supabase/functions/calendar-reminders-worker/index.ts:151, 187, 191-205` e `supabase/functions/_shared/calendar-reminder-copy.mjs:8-45`.
   - **Cosa fare:** leggere le lingue dei destinatari con `recipientLocales(admin, recipientIds)` (come gli altri worker), passare `locale` sia a `reminderBody(...)` (aggiungendo le varianti EN: `"Tomorrow"`, `"In one hour"`, `"at ..."`, `"reminds you"`, fallback `"Your person"`) sia a `buildNotification("calendar_reminder", { ..., locale })` (che supporta già `en: "US. · Calendar"` in `notification-core.mjs:227`).
3. **Worker push resilienti a VAPID assente + hardening `monthiversary-job`:**
   - **File:** `supabase/functions/us-ricorda-push-worker/index.ts:38-40`, `supabase/functions/invite-reminder-job/index.ts:26-28`, `supabase/functions/monthiversary-job/index.ts:18, 21, 33`.
   - **Cosa fare:** sostituire il caricamento eager di VAPID con callback lazy `ensureVapid` (come `calendar-reminders-worker:171-178`), così un problema VAPID Web Push non blocca FCM/APNs. In `monthiversary-job` usare `sameSecret` (timing-safe) al posto di `!==` e passare `dedupeKey` stabile a `deliverNotification`.
4. **Verifiche e hardening SQL (dai sospetti dell’audit):**
   - Controllare che `left_for_you.media_path` per `kind = 'music'` accetti solo `https://` lato server (il client ora è protetto, ma conviene blindarlo anche lato DB).
   - Verificare che `set_member_status` restituisca esplicitamente `reply_gesture: null, reply_at: null` al cambio stato (o azzerarli nel client in `member-status.js:472`).
   - Verificare che `s32_leave_couple` e `s32_delete_account_data` revochino/eliminino `widget_action_tokens`, `widget_board_state` e `device_push_tokens` di chi esce.
   - **Non deployare** la legacy `supabase/functions/us-widget-state` senza aver prima rimosso `?token=` dalla query string e aggiunto il check `me.couple_id === tokenRow.couple_id`.

---

### Blocco B — Pulizia codice morto, bug residui e test di guardia (approvati da Francesco)

1. **Rimuovere `fastboot2.js` (codice morto):**
   - Toglierlo da `index.html:384`, `service-worker.js:54`, `scripts/build-capacitor-web.mjs`, `scripts/build-cloudflare-pages.mjs`, cancellare `fastboot2.js` e aggiornare i test che lo citano (`service-worker-static-runtime.test.js`, `us-perf-1-0*.test.js`, ecc.).
2. **Rimuovere `weekly-challenge.js` (sfida settimanale spenta):**
   - Toglierlo da `index.html:2130`, `service-worker.js:63`, `scripts/build-*.mjs`, evitando l’RPC `get_weekly_challenge` a vuoto su ogni ritorno in Gioca. Aggiornare/archiviare `weekly-challenge-client.test.js`.
3. **Pulire residui «Stories», «quest», `sky.js` e doppio binario Plus legacy:**
   - Rimuovere `"le Stories"` da `settings.js:817, 947` e `i18n-en.js:3150, 3186`, e rimuovere la funzione morta `showStoryArchive` da `settings.js`.
   - Aggiornare `native-plugins/us-push-support/android/src/main/java/com/usapp/pushsupport/UsPushChannels.java:37-38` togliendo `"quest"` (e valutare localizzazione stringhe canali Android via `strings.xml` + `values-en`).
   - Verificare e rimuovere `sky.js` se non referenziato da nessuna feature attiva.
   - In `settings.js`, rimuovere il residuo legacy `plusSoonModal()` / `get_couple_plus` e convogliare anche la riga bloccata «Il tuo colore» su `UsPlus.openSheet(...)` (unica autorità Plus).
4. **Pulizia `i18n-en.js` + test automatico anti-duplicati e anti-tag spezzati:**
   - Rimuovere le 17 chiavi duplicate rimaste in `i18n-en.js` (`Fatto`, `Salva`, `Eccomi`, `Riprova`, `Apri`, `Cerco…`, `Anno`, `Tu`, `Prugna`, `Scorri tra le schede`, `Tutti`, `Tienilo`, `Tutti e due`, `{n} giorni di fila`, `Compagni`, `Chiudi le vostre idee`, `Va bene`).
   - Aggiungere un test unitario (`tests/i18n-en-guard.test.js`) che fallisce se `i18n-en.js` ha chiavi duplicate o se in `index.html` compaiono `<h2>`/`<h3>`/`<button>` spezzati da `<em>`/`<br>` senza copertura nel dizionario EN.
5. **Inglese residuo su moduli secondari e pagine pubbliche:**
   - Rimuovere `translate="no"` dalle parole UI (tenendolo solo sui nomi/testi scritti dagli utenti) e sostituire `'it-IT'` fisso con `window.UsI18n?.tag || 'it-IT'` in:
     - `couple-notes.js:54, 232, 289, 296, 310, 424`
     - `bacheca.js:355, 361, 453`
     - `events.js:26, 122`
     - `calendar.js:8-10, 261-264, 1039-1042, 1454-1463` (usare `Intl.DateTimeFormat(tag)` al posto di `MONTHS_IT`/`WEEKDAYS_IT` fissi)
     - `progression.js:809` (`'DLMMGVS'` → localizzato con `Intl` o `SMTWTFS` in EN)
     - `games.js:642, 931` (`aria-label` composti tradotti con `usT`).
   - Aggiungere supporto inglese alle due pagine pubbliche `/invito` e `/elimina-account` (caricando `i18n.js` o creando varianti `-en` come `/privacy-en` e `/termini-en`).
6. **Bug residui importanti/minori da chiudere:**
   - **Fuso orario Noi (`noi-v2.js:25`):** allineare `today()` di Noi al fuso locale del telefono (come fanno già `calendar.js` e `phone-calendar.js`) invece di `Europe/Rome` fisso, per non nascondere impegni serali alle coppie fuori dall’Italia.
   - **Gioca reveal XP (`games.js:1660, 1675`):** leggere gli XP reali dal server (o nascondere il testo `+15` quando il bilanciamento giornaliero `15/8/8/0` assegna `8` o `0`, o solo su `first === true`).
   - **Service Worker precache `supabase-js` (`service-worker.js:270-285`):** aggiungere un precache best-effort (non bloccante per `install`) dell’URL pinned di `supabase-js` dentro `us-vendor-v1`, così anche una PWA iOS appena installata sopravvive subito offline dopo eviction HTTP.
   - **Android canale `us_reminders` (`UsGuardedMessagingService.java`):** instradare i tipi promemoria/ricorrenze/richiami sul canale `UsPushChannels.REMINDERS` (aggiornando coerentemente `tests/s3-fcm-android-contract.test.js`).
   - **Widget logout offline (`widgets.js:1055-1058`):** accodare in `localStorage` i `deviceIdHash` la cui revoca fallisce offline per ritentarla al prossimo boot online (come fa già `notifications.js` con `STORE.retired`).
   - **Race & edge case vari:**
     - `events.js:173-177, 200-210`, `bacheca.js:163-176, 627`: aggiungere reset su `us-identity-change` e guard post-`await`.
     - `settings.js:270-285, 677, 709-728`: eliminare il `setTimeout(..., 250)` dopo `closeModal()` in `notificationsModal` (riaprire solo nel callback di chiusura o aggiornare in place il body) e aggiungere guard contro modali concorrenti in `syncStatusModal`.
     - `moments-albums.js:346, 584`: non bloccare il tasto Elimina se una singola foto secondaria fallisce la firma.
     - `couple-notes.js:524-532`: serializzare i `tick()` per nota in una coda promise così due spunte rapide non si sovrascrivono.
     - `app.js:4078, 4124-4138` / `moments-albums.js:276-279`: distinguere l’errore quota Plus 40 foto durante l’upload multi-foto e aprire `UsPlus.handleError`.
     - `noi-v2.css` / `lavagna.css`: aggiungere `overflow: hidden; text-overflow: ellipsis` sul sottotitolo del post-it «Le vostre idee» (`"Le cose da fare insieme"` risultava tagliato a `"Le cose da fare i"` in `live-noi.png`).
     - `progression.js:1578`: rimuovere `data-us-think-fx` al logout; `ricordi-inline-carousel.js:9`: svuotare `urlCache` su `us-identity-change`; `ricordi-place.js:204` e `year-recap.js:160`: chiusura con tasto `Escape`.

---

### Blocco C — Interventi strutturali e di prodotto (approvati da Francesco — preparare tavola dove serve)

1. **Bundling build-time di CSS e JS (priorità alta per il «nero Android»):**
   - Oggi `index.html` carica **47 fogli CSS** e **65 `<script defer>`** (112 richieste, ~3 MB di JS sul main thread, inclusi 320 KB di `avatar-oggetti.js` + 258 KB di `avatar-capelli.js` anche quando l’editor non si apre).
   - **Cosa fare:** nei build script (`scripts/build-cloudflare-pages.mjs` e `scripts/build-capacitor-web.mjs`, senza framework né dipendenze nuove), concatenare/minificare in 1 CSS principale + 1 bundle JS core di avvio + caricamento on-demand di `avatar-oggetti.js` / `avatar-capelli.js` / `avatar-editor.js` / `bot-avatar*.js` al primo tap sull’editor o sul profilo. Rimisurare poi i tempi con `UsBoot` / `scripts/misura-avvio.mjs`.
2. **Alleggerire Oggi e Gioca (tavola prima del codice):**
   - **Oggi:** ridurre gli strati sovrapposti contemporaneamente sulla foto (priorità assoluta a foto + Domanda del giorno + Come stai), evitando che su 360×640 la foto sparisca sotto pillole e fumetti.
   - **Gioca:** eliminare i doppioni tra la giostra «Oggi per voi» e «Tutti i giochi» sotto, e compattare lo storico «Fatti» dietro un link/foglio unico in fondo.
3. **Unificare «Cambia avatar» e «Guardaroba» (tavola prima del codice):**
   - Integrare gli accessori sbloccati con la Sintonia e quelli stagionali come quarta scheda dentro `avatar-editor.js` (mantenendo la visualizzazione di coppia nell’Angolo), eliminando la divisione tra editor in Profilo e guardaroba nel logo US.
4. **Rendere scopribili Trovami e la «riga» dei Preferiti (tavola prima del codice):**
   - Dopo aver messo il cuore «Preferito» dentro un album aperto (`moments-albums.js`), offrire subito una micro-azione «Scrivi una riga» invece di costringere l’utente a uscire, aprire il tab Preferiti e riaprire il foglio.
   - Offrire un accesso discreto a **Trovami** anche dentro il foglio di Ti penso o nell’Angolo (oltre alla pressione lunga sul cuore).
5. **Calendario del telefono — conferma esplicita prima dell’attivazione:**
   - Nel primo collegamento (`phone-calendar.js`), lasciare `enabled: false` finché l’utente non conferma calendari e scelta «Titolo e orario / Solo Impegno» con un bottone esplicito «Collega» nel foglio (oggi il fix in `3cb93b7a` già blocca i sync mentre il foglio è aperto, ma il pulsante esplicito rende il consenso ancora più chiaro).
6. **Semplificare Noi e Impostazioni › Notifiche (tavola prima del codice):**
   - Rinominare la vista settimanale di Noi («La settimana» invece di «Lavagna», lasciando «Lavagna» solo alla lavagna da disegnare).
   - Raggruppare i 10 toggle di Notifiche in Impostazioni in **3 blocchi chiari**: *Dal tuo partner*, *Insieme e calendario*, *Ricordi e suggerimenti di US* (mantenendo i dettagli opzionali espandibili o le stesse colonne DB sotto).

---

### Blocco D — Test di regressione da aggiungere per i fix fatti

Aggiungere test automatici dedicati per evitare regressioni future sui 6 bloccanti già corretti:
1. `tests/play-us-client.test.js`: transizione Presence `online: true → false` dopo >60 s dall’avvio → `paintMissing` conta 60 s da `partnerLeftAt` e NON chiama `play_us_abandon` al primo tick; rilascio del dito durante `getUserMedia` non avvia `MediaRecorder` e ferma gli stream.
2. `tests/native-security-v1.test.js`: `verdict === 'unknown'` dopo `plugin.unlock()` → tap su «Riprova» (`retryBoot`) riesegue `verifySession()` e resta bloccato se ritorna `'unknown'` (non apre l’app).
3. `tests/plus-acquisti-browser.test.js`: click su `[data-us-plus-plan="monthly"]` aggiorna sia il bottone d’acquisto (`Attiva a 4,99 €/mese`) sia `.us-plus-fine` (`4,99 € al mese...`), senza mostrare «7 giorni gratis» né «24,99 €».
4. `tests/calendario-telefono-client.test.js`: cambio a `titles: 'busy'` mentre un sync `inFlight` è attivo accoda il resync forzato; `clearServer()` invalida una `phone_calendar_replace` in volo.
5. `tests/capsula-del-tempo-app.test.js`: aggiungere asserzioni su `2h 00m 00s` (`'mancano 2 ore'`), `1h 59m 59s` (`'mancano 2 ore'`), `1h 00m 00s` (`'manca 1 ora'`).
