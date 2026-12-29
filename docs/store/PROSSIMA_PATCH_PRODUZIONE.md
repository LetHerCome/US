# Prossima patch in produzione

## Uscita 1.7.2 «day one» (via di Francesco il 23/12/2026)

**Stato: IN PRODUZIONE dal 24/12/2026** (via di Francesco in chat, nona migrazione compresa). Il contenuto è nelle voci di «Dopo la 1.7.1» qui sotto.

- **Web:** PR #395, merge `009e9da9`, build `us-rilascio-20261224-115` su `app.uscouple.app`, aperto in italiano e in inglese senza errori.
- **Migrazioni in produzione, in ordine:** `20261220190000` (run 51530524358), `20261220193000` (51530590123), `20261222190000` (51530658999), `20261218090000` (51530731265), `20261218134452` (51530844682), `20261218134455` (51530892075), `20261218135111` (51530957561), `20261219183554` (51531024336), `20261224010000` (51531090000).
- **8 funzioni Edge in produzione:** run 51531188054.
- **Controlli in sola lettura:** 0 pacchetti «anno», `get_game_discovery_v1` solo per chi ha fatto l'accesso, `couple_sync` accetta `daily`, 13 testi inglesi nuovi, 12 cron senza errori prima e dopo; struttura uguale a US-STAGING, tranne le vecchie prove che vivono solo lì.
- **Android:** AAB 1.7.2 (514499) nel test interno di Play (run 51531518433).
- **iPhone:** TestFlight 1.7.2 dal workflow «iOS TestFlight» (run 51531393407).
- **Staging = `main`** (`009e9da9`), stesse migrazioni; `game-v2-push` e `game-v2-push-worker` ridistribuite anche lì (run 51531599283).
- **Restano:** prova dai due store di test, invio ad Apple (Francesco), Play per tutti col suo via, `STORES_LIVE`.

### Novità per Play e App Store (1.7.2)

**Italiano (it-IT):**

US si apre in un attimo e scorre più fluida.

• La risposta dell'altra persona compare subito, quando siete tutti e due nell'app
• Un inizio più semplice: invito con un solo tasto, e puoi preparare US con una foto o un post-it mentre aspetti
• Un personaggio da sbloccare creando il tuo avatar
• Notifiche, date e molti testi sistemati anche in inglese
• Tante correzioni in Play Us, Calendario, Ricordi e Trovami

**English (en-US):**

US opens in a moment and moves more smoothly.

• Your partner's answer shows up right away when you're both in the app
• An easier start: invite with one button, and get US ready with a photo or a sticky note while you wait
• A character to unlock by creating your avatar
• Notifications, dates and many texts fixed in English too
• Plenty of fixes in Play Us, Calendar, Memories and Find me

Play: il workflow scrive solo le note in italiano; quelle inglesi si incollano nella Play Console. App Store: «Novità di questa versione» si incolla a mano. Se la 1.7.2 fosse la prima versione pubblica, Apple non chiede quel campo.

### Novità in app (id `1.7.2`)

- US si apre in un attimo e scorre più fluida, da Oggi a Gioca.
- Quando siete tutti e due nell’app, la risposta dell’altra persona alla domanda di oggi compare subito.
- Se non hai ancora un avatar, trovi un personaggio col «?»: lo sblocchi creando il tuo.
- In Ricordi l’album delle carte parte dal vostro primo mese su US.

In inglese da `i18n-en.js`. Compare una volta sola a chi usa già US; chi si iscrive adesso non la vede.

### Prima dell'uscita

- **Scadenza 31/12:** `20261220190000_pacchetto_anno_chiuso` deve essere in produzione prima del 31/12. Controllo del 22/12 in sola lettura: non c'è ancora, 0 pacchetti «anno». Se la 1.7.2 slitta, si porta su `main` da sola con il suo test.
- **Prova sui telefoni:** account nuovo da zero, invito vero, «Prepara US», ingresso della seconda persona; con due telefoni Ti penso, Trovami, Play Us, notifiche; password dimenticata; blocco dell'app; inglese.
- **iOS:** `simulator-build` verde il 23/12 sul codice della PR #394 (run 51299300386). Resta la prova vera di Bea da TestFlight: posizione e notifiche con il solo «Continua».
- **Android:** APK di staging (run 51157853255) provato da Francesco il 23/12: va bene. La PR #394, venuta dopo, cambia solo l'iPhone.

### Ordine in produzione

1. **Build id:** `us-rilascio-20261224-115` in `index.html`, `manifest.webmanifest`, `service-worker.js`, `version.json`.
2. **Merge su `main`** (PR da staging, CI verde). Cloudflare `us` pubblica da solo. Non serve la pausa: senza `get_game_discovery_v1` le schede di Gioca dicono quello che dicevano prima, e le altre migrazioni non cambiano nessuna firma.
3. **9 migrazioni**, workflow «Supabase SQL (manual)», production, ref `main`, conferma PRODUZIONE, una alla volta e in quest'ordine:
   1. `20261220190000_pacchetto_anno_chiuso` (per prima, per la scadenza)
   2. `20261220193000_carte_dal_primo_mese` (dopo la 1: ridefinisce la stessa `get_carte_v1`)
   3. `20261222190000_pacchetto_almeno_cinque_carte` (dopo la 2: ridefinisce ancora `get_carte_v1`)
   4. `20261218090000_gioca_scoperte_v1`
   5. `20261218134452_play_us_abbandono_salvato`
   6. `20261218134455_evento_29_febbraio`
   7. `20261218135111_risposta_partner_tempo_reale`
   8. `20261219183554_controlli_server_1_7_2`
   9. `20261224010000_inglese_contenuti` (solo testi inglesi di domande e carte)
4. **8 funzioni Edge**, workflow «Supabase Edge deploy», production, ref `main`: `calendar-reminders-worker invite-reminder-job monthiversary-job us-ricorda-push-worker game-v2-push game-v2-push-worker daily-question-push-worker left-for-you-push-worker`. Le ultime due per le notifiche con tante coppie; `game-v2-push` e `game-v2-push-worker` anche per il nome «Un po’ di tutto» in `_shared/game-v2-push-core.mjs`.
5. **Controlli in sola lettura:** `private.us_mese_ensure` contiene `recap_anno`; 0 pacchetti «anno»; `get_game_discovery_v1` esiste; `couple_sync` accetta `daily`; le 8 funzioni hanno la data di oggi.
6. **Web:** `app.uscouple.app` serve il build id nuovo, nessun errore in console.
7. **AAB 1.7.2** (workflow «Android Play bundle», upload, internal, note in italiano) e **TestFlight 1.7.2**, tutti e due dallo stesso commit di `main`.
8. **Prova dai due store di test:** Francesco dal test interno di Play, Bea da TestFlight.
9. **Play in produzione:** promozione dal test interno, solo col via di Francesco. Paesi, scheda e stato di operatore commerciale controllati prima.
10. **App Store:** la 1.7.1 (502604) è stata respinta il 23/12 per le schermate prima dei permessi; Francesco ha scelto «1.7.2 ovunque», quindi non si rimanda. Dopo TestFlight si scrive `docs/store/app-store-review-1-7-2.json` (copia della 1.7.1 con versione, numero di build vero e nota sui permessi qui sotto), arriva su `main`, e il workflow «iOS App Store review prep» cambia la versione respinta in 1.7.2: prima in prova, poi per davvero. Risposta ad Apple e invio li fa Francesco, dopo la prova di Bea.
    - Nota sui permessi per la revisione, al posto di «Permissions are asked only when a feature is used», che col primo accesso nuovo non è più vera: "Notifications and location are offered during the first setup, after a short explanation with a single Continue button; the system request always follows and the app works whatever the user chooses. Location is used to show the distance between the two partners; only the distance is shown to the partner. Camera, microphone, calendar and Face ID are requested only when the user starts the related feature."
11. **Sito www:** `STORES_LIVE = true` in `scripts/build-sito.mjs` quando le app si scaricano davvero, col link App Store.
12. **Staging uguale a `main`.**

**Se qualcosa va storto:** il web torna indietro col merge inverso su `main`; un AAB già pubblicato non si ritira, si ferma il rilascio e si carica una 1.7.3. Le migrazioni ridefiniscono funzioni esistenti e aggiungono solo `get_game_discovery_v1` e due trigger su `daily_answers`: per tornare indietro si riapplica la definizione precedente e si tolgono i due trigger.

### Invio agli store (24/12/2026, Francesco: «prepara tutti i documenti e mandiamole», obiettivo entro il 31/12)

- **Apple:** workflow «iOS App Store review prep» con `docs/store/app-store-review-1-7-2.json` e il numero della build di TestFlight (versione, build, descrizione, note sulla correzione 5.1.1(iv)), poi «iOS App Store submit» (`scripts/ios-app-store-submit.mjs`): controlla versione, build, telefono e account demo, segna risolto il problema della 1.7.1 e invia. Prima sempre in prova. Il rilascio resta **manuale**: approvata non vuol dire pubblicata.
- **Google:** workflow «Android Play production» con `docs/store/play-release-1-7-2.json` (`scripts/play-production.mjs`): porta in produzione la 514499 già nel test interno, con note in italiano e inglese e la descrizione aggiornata, in una modifica sola. In prova Google la controlla e non si salva niente.
- **Schede:** nella descrizione «una bacheca da sistemare insieme» è diventata «i Preferiti che scegliete insieme», come nell'app (`app-store-1-7-2.json`, `play-listing-1-7-2.json`). Schermate invariate.
- **Pagina privacy su www:** il link dato ad Apple e Google è `www.uscouple.app/privacy`, progetto `us-sito` pubblicato a mano: va ripubblicata con la versione del 24/12 (Accedi con Apple).
- Test: `tests/invio-store.test.js`.

## Dopo la 1.7.2 (in raccolta)

### Due ritocchi all'inglese (ramo `claude/correzioni-inglese-1-7-3`, 29/12/2026, Francesco: «correggili e facciamoli rimanere nel prossimo aggiornamento»)

**Stato: solo sul ramo, non in staging e non in produzione.** Solo web: nessuna migrazione, nessuna funzione Edge.

- **Lasciato per te:** nella lettera la data restava in italiano («FROM GIULIA · OGGI ALLE 5:40 PM»). Ora «TODAY AT 5:40 PM», e lo stesso per ieri e per i giorni prima.
- **Il vostro mese, carta dei numeri:** «Thinking of you» finiva sopra «12 games». Ora va su due righe, nella carta e nell'immagine da condividere. In italiano non cambia niente.
- Test: `tests/inglese-date-numeri-browser.test.js`.

## Dopo la 1.7.1 (in raccolta)

Ogni cambio provato su staging si scrive qui, con le migrazioni e le funzioni Edge che porta.

### Controllo di tutti i testi e del backend (24/12/2026, chiesto da Francesco prima dell'uscita)

- **Nomi in inglese:** con l'app in inglese un nome uguale a una parola del dizionario veniva tradotto («Rosa ti pensa» → «Pink is thinking of you»). Ora i due nomi della coppia non si traducono mai (`UsI18n.keepNames`), e nemmeno i titoli degli eventi scritti dalla coppia.
- **Italiano:** «l’8» e «l’11» al posto di «il 8» (`usIl`), «1 foto non è entrata», «1 partita», pulsante «Stacca», «Avvisatemi», «I temi sono di US Plus», «Qui trovate i Ricordi…», US al femminile, la data della relazione indicata in Impostazioni.
- **Inglese:** testi che mancavano (Elimina account con Google, voci spente, due etichette) e circa 60 frasi sbagliate o innaturali. Virgolette “ ” e date «December 31» ovunque.
- **Contenuti:** 1 domanda del giorno, 9 carte e 3 «Questo o quello» con l'inglese corretto: migrazione `20261224010000_inglese_contenuti`.
- **Notifiche:** «Get to know each other» come nell'app (`_shared/game-v2-push-core.mjs`, già tra le Edge di questa uscita).
- **Privacy (it/en):** aggiunto Accedi con Apple; tolto «(in Italian)» dalla pagina per eliminare l'account, che ora c'è anche in inglese.
- **iPhone:** testo inglese del permesso calendario («the Us calendar»). Serve la build nuova, già prevista.
- **Backend, sola lettura:** struttura di produzione e staging uguale, a parte le migrazioni di questa uscita e il vecchio check-in settimanale rimasto solo su staging; tutte le RPC usate dall'app esistono; 12 cron senza errori in 48 ore; funzioni Edge raggiungibili da sito, Android e iPhone.
- **Da fare fuori dal codice:** le email di conferma e nuova password sono solo in italiano (modelli nel pannello Supabase, testi in `docs/store/ACCESSO_V1_SETUP_FOUNDER.md`); nelle schede degli store «bacheca» va cambiata in «preferiti».
- Test: `tests/testi-nomi-articoli.test.js`, `tests/inglese-contenuti-db.test.js`.

### Permessi su iPhone (App Review 5.1.1(iv), 23/12/2026)

- **Cosa ha detto Apple:** la 1.7.1 (502604) è stata respinta il 23/12/2026 per un solo motivo. Prima della richiesta di posizione c'era una nostra schermata con «Attiva la posizione» e «Non ora». Apple vuole «Continua» e basta, e poi sempre la domanda del telefono.
- **Ora, solo su iPhone** (`UsPlatform.asksPlainly`): i passi Notifiche e Posizione del primo accesso hanno solo «Continua», e il giro va avanti qualunque sia la risposta. Lo stesso per le notifiche nell'intro. Da Oggi la distanza chiede subito al telefono («Vedi la distanza»). Il foglio del calendario non si apre più da solo: si collega dal pulsante in Noi. Android resta com'era.
- Solo web dentro l'app: nessuna migrazione, nessuna Edge. Serve una build iPhone nuova.
- **Risposta per App Store Connect** (da mandare insieme alla build nuova):

> Hello, thank you for the clear explanation. We fixed this in version 1.7.2. The screens shown before the location and notification requests now have a single "Continue" button, with no "Not Now" option, and they always lead to the system permission request. When the user taps the distance on the Today screen, the system request appears directly. The calendar sheet that could be postponed with "Not Now" no longer appears. The app keeps working whatever the user chooses. Thank you.

- Test: `tests/m12a-location.test.js`, `tests/dc-primo-first-run-browser.test.js`, `tests/intro-personaggio.test.js`, `tests/calendario-telefono-browser.test.js`.

### Notifiche con tante coppie (ramo `claude/uscita-1-7-2`, 22/12/2026, controllo del backend chiesto da Francesco)

- **Il problema:** il lavoro della domanda del giorno metteva tutte le persone nell'indirizzo di una sola richiesta. Con 22 persone funziona; con qualche centinaio la richiesta è troppo lunga, la lettura fallisce e la notifica non parte per nessuno. Oltre 1000 persone, chi viene dopo la millesima non era letto. Mandava anche una notifica alla volta: in produzione il giro dura già 3–5 secondi e 6 chiamate del cron su 456 (circa 6 ore) hanno superato il limite di 5 secondi.
- **Ora:** elenchi a gruppi di 50, persone e risposte lette a pagine, 8 invii insieme (`_shared/many-rows.mjs`). Stesse chiavi, stessi testi, nessun doppione. Elenchi a gruppi anche per Gioca, US vi ricorda e Lasciato per te.
- **Edge:** `daily-question-push-worker` `game-v2-push-worker` `us-ricorda-push-worker` `left-for-you-push-worker`. **Distribuite su US-STAGING il 22/12/2026** (run 51157838084; lì i cron sono spenti). Nessuna migrazione.
- Test: `tests/push-tante-persone.test.js` (1300 persone la mattina, 2400 la sera).

### Ritocchi a carte e sfondo (ramo `claude/uscita-1-7-2`, 22/12/2026, Francesco: «Sì, tutti e due»)

- **Pacchetto del mese da almeno 5 carte (server + web):** in produzione i pacchetti avevano da 0 a 8 carte, e una coppia arrivata a fine mese ne avrebbe trovato uno quasi vuoto. Con meno di 5 carte il pacchetto non si offre e l'album dice «servono almeno 5 carte». Le app già uscite dicono «nessuna carta». Chi quel pacchetto l'ha già aperto continua a vederlo.
  - Migrazione: `20261222190000_pacchetto_almeno_cinque_carte` (ridefinisce solo `public.get_carte_v1`, dopo `20261220193000_carte_dal_primo_mese`). **Applicata su US-STAGING il 22/12/2026** (run 51157809949). Nessuna Edge.
- **Un tocco per carta:** dopo la prima, ogni carta si gira da sola (12 tocchi per 10 carte invece di 20). La rara aspetta il suo tocco. Un doppio tocco non butta via la carta che si sta ancora girando.
- **Due carte sistemate:** in «Una prima volta» l'avatar non copre più la scritta; in «L'intesa del mese» il numero non esce più dal bordo, nell'app e nell'immagine da condividere.
- **Via la scritta «us» dietro alle pagine** (filigrana del 13/12) con la sua stellina. Il simbolo vero di US resta solo in Ricordi con al massimo 4 ricordi, nel vuoto sotto le foto.
- Test: `tests/pacchetto-cinque-carte-db.test.js`, `tests/il-vostro-mese-db.test.js`, `tests/il-vostro-mese-browser.test.js`.

### Pacchetto d'oro 2026 chiuso fino al recap (ramo `claude/pacchetto-anno-chiuso`, 20/12/2026, grill del recap D11 e D4)

- **Da mettere in produzione PRIMA del 31/12, anche da sola, senza aspettare la 1.7.2.** Dal 31/12 `private.us_mese_ensure` creava il pacchetto d'oro «anno» e l'app di oggi l'avrebbe aperto con le sole 10 carte, bruciando la sorpresa del recap stile Wrapped che esce a gennaio. Ora il pacchetto «anno» non si crea e `get_carte_v1` non lo offre (posto d'oro «arriva il 31 dicembre», niente busta in attesa) finché in `private.feature_launches` non c'è `recap_anno`. Quella riga la mette la versione col recap; le carte si scelgono allora sull'anno intero. Regola D4: una coppia su US da meno di 30 giorni al 31/12 (iscritta dopo il 1° dicembre) non ha il pacchetto di quell'anno, il suo primo recap è gennaio. I pacchetti dei mesi non cambiano.
  - Migrazione: `20261220190000_pacchetto_anno_chiuso` (ridefinisce solo `private.us_mese_ensure` e `public.get_carte_v1`). **Applicata su US-STAGING il 20/12/2026** (run 50631013007); in produzione col via di Francesco. Nessuna funzione Edge, nessun cambio nell'app.
  - Controllo dopo: `select count(*) from public.us_mese_pacchi where kind = 'anno'` resta 0 anche dopo il 31/12; `select * from private.feature_launches where feature = 'recap_anno'` vuoto.
  - Test: `tests/pacchetto-anno-chiuso-db.test.js`.

### Le vostre carte dal primo mese su US (ramo `claude/carte-dal-primo-mese`, sopra `claude/pacchetto-anno-chiuso`, 20/12/2026, grill del recap D5)

- **Album delle carte senza «prima di voi» (server + web):** in Ricordi → Carte l'anno in cui la coppia è arrivata su US aveva le caselle «prima di voi» per i mesi precedenti, e in alto «2 mesi insieme» anche per chi sta insieme dal 2015. Ora l'album parte dal primo mese su US e in alto dice «Insieme da 11 anni · su US da 2 mesi»: gli anni da `couples.started_on` (come Oggi), i mesi su US da `couples.created_at` (meno di un mese: «su US da N giorni»). L'app nuova nasconde i mesi «prima di voi» anche con un server senza la migrazione; l'app vecchia con la migrazione vede solo i mesi da quello d'arrivo.
  - Migrazione: `20261220193000_carte_dal_primo_mese` (ridefinisce solo `public.get_carte_v1`, con dentro il pacchetto d'oro chiuso della migrazione prima). **Applicata su US-STAGING il 20/12/2026** (run 50631065586), dopo `20261220190000_pacchetto_anno_chiuso`.
  - Test: `tests/carte-dal-primo-mese-db.test.js`, `tests/il-vostro-mese-browser.test.js`.

### Patch 1.7.2 «day one» (PR #380 unita in staging il 18/12; poi ramo `claude/apertura-avatar-interi`)

- **Password dimenticata (17/12/2026):** il link dell'email di recupero chiede sempre la nuova password prima di aprire US: l'app riconosce `type=recovery` dall'indirizzo prima che supabase-js lo legga (supabase-js annuncia `PASSWORD_RECOVERY` solo dopo aver ripristinato la sessione). Un link scaduto o già usato (`#error=…&error_code=otp_expired`) non apre più in silenzio l'account già salvato nel browser: apre «Password dimenticata» con «Questo link non è più valido…» per chiederne uno nuovo; «Indietro» riprende l'avvio normale. Riprodotto in Chromium con supabase-js 2.112.4 vero (`tests/recupero-password-browser.test.js`). Solo web (`public-auth.js`, `app.js`, `i18n-en.js`): niente migrazioni né Edge.
- **Distanza che non si aggiornava da sola (17/12/2026):** nelle app il WebView non ricorda il permesso della posizione (Android lo concede richiesta per richiesta, `UsWebChromeClient` con `retain=false`), quindi con ogni probabilità risponde «prompt» alla Permissions API (dedotto dal codice, da confermare sul telefono), e US leggeva «prompt» come «non chiedere»: dopo il consenso la distanza non si aggiornava mai. Ora nell'app decide il permesso del telefono; un rifiuto vero ferma i tentativi fino alla prossima apertura, e il sito resta com'era. Inoltre, chi condivideva già da un altro telefono o dalla vecchia web app (la riga sul server c'è) ma su questo telefono non ha mai accettato la spiegazione, toccando la distanza trova la spiegazione con «Attiva» invece del foglio di sola lettura: prima non c'era modo di riattivarla. Spiega le letture ferme dei fondatori (16/10, passaggio all'app di Play; 17/11). Solo web (`app.js`). Dopo l'uscita: ciascuno tocca una volta la distanza e preme «Attiva».
- **Editor dell'avatar più leggero nei cambi (17/12/2026):** ogni tocco ricostruiva tutto l'editor (palco, schede e ogni casella, ciascuna un avatar intero). Ora una scelta che non cambia il disegno delle caselle (un'altra faccia, un altro taglio) sposta solo la selezione; colori e oggetti ridisegnano le caselle, mai palco e schede. La memoria dei disegni (`personaggi.js`) toglie il più vecchio invece di svuotarsi tutta a 80. Misura nel browser con CPU rallentata 4×: tocco su faccia o taglio da ~170 a ~70 ms; colori e schede invariati. Nessun cambio visivo. Solo web (`avatar-editor.js`, `personaggi.js`).
- **Caselle dell'editor come immagini ferme (18/12/2026, punto 4 della tavola approvato):** ogni casella dell'editor era un avatar disegnato dentro la pagina (circa 1.800 elementi nella sola scheda Oggetti), da ridisporre e ridipingere a ogni cambio: era lo scatto di circa un secondo aprendo Oggetti sul telefono. Ora ogni casella è un'immagine dello stesso disegno, dipinta una volta e tenuta in memoria; mentre sei ferma su una scheda, le immagini delle altre due si preparano nei momenti liberi. Il disegno che si muove resta solo l'avatar grande in alto. Confronto pixel per pixel delle 39 caselle (Faccia, Capelli, Oggetti) prima e dopo: stesse misure, 18 identiche, nelle altre solo sfumature di bordo (65 pixel su 290.000 sopra la soglia di 48/255). Misura nel browser con CPU rallentata 4×, mediana di 7 prove con una pausa fra i tocchi: aprire Oggetti da ~230 a ~80–115 ms, Capelli da ~115 a ~60–75, un oggetto da ~245 a ~120–155, un colore dei capelli da ~175 a ~105–115. Il primo tocco su un oggetto mai visto resta lento, un po' più di prima (~350 ms prima, ~380–470 ora): le sue immagini vanno dipinte la prima volta. Solo web (`avatar-editor.js`, `avatar-editor.css`).
- **Avatar: tre misure e punte dei capelli arrotondate (18/12/2026, punto 7 della tavola approvato):** gli avatar piccoli hanno tre misure fisse, mai sotto i 32 px (`UsPersonaggi.AV_SIZE`): 32 nelle pillole (chip di Come stai, i due della domanda di oggi, la finestra de «Il vostro angolo»), 44 in alto (il tondo del Profilo), 64 nelle schede (la lavagna vuota di Noi, con lo spazio per i capelli lunghi sopra la scritta). Nei tondi il disegno riempie il cerchio: la faccia sta intera, mento compreso, escono solo le punte dei capelli. Nella finestra dell'angolo il mento non è più tagliato e la finestra è 8 px più larga, così la pillola resta centrata e i capelli lunghi non toccano la scritta (spostati di conseguenza il «×N» dei cuori, la coda del fumetto e il punto dove arrivano i cuori). Nei tagli Corti (di lei e di lui), Ciuffo e Spettinati le punte delle ciocche sono arrotondate nel disegno (`avatar.js`, calcolato una volta per taglio dal tracciato di `avatar-capelli.js`, che resta com'è): si smussano solo le punte, non gli incavi, e niente si ingrossa. Le teste vive passano alla versione v6 (`avatar-vivo.js`) e si ridisegnano una volta con le punte nuove. Gli avatar nei momenti a tutto schermo (Play Us, Ti penso, Toccatevi, feste) restano alle loro misure. Solo web (`personaggi.js`, `avatar.js`, `avatar-vivo.js`, `app.js`, `member-status.js`, `lavagna.js`, `struttura.css`, `member-status.css`, `lavagna.css`, `avatar-editor.css`).
- **Apertura: avatar interi (18/12/2026):** nell'apertura i due avatar sono immagini, e un'immagine finisce al suo riquadro: i capelli lunghi (e il mento) erano tagliati dritti sotto. Ora l'avatar salvato per l'apertura (`personaggi.js`, `whole()`) ha il riquadro allungato per i capelli e il mento, e l'apertura (`index.html`) li fa pendere sotto la testa, che resta dov'era. Le immagini salvate si rifanno da sole al primo avvio dopo l'aggiornamento (dal secondo avvio sono intere). Solo web.
- **SUPERATA il 22/12/2026 dall'apertura in un movimento solo.** Apertura più corta e morbida (18/12/2026, scelta di Francesco «più corta e morbida»): un solo movimento di circa 1,8 s invece di 3 (minimo 1,4 s, volo 0,5 s): il colore si apre subito dal logo, i due entrano dai lati con un rimbalzo morbido mentre il colore si allarga, si guardano, il cuore, il saluto, e scivolano nella lunetta. Se l'app non è pronta restano a respirare come prima (massimo 3,2 s). Con Riduci movimento non cambia nulla. Solo web (`index.html`).
- **Gioca: domande scoperte (18/12/2026, scelta di Francesco «quante ne avete viste»):** la prima domanda di ogni partita dice «5 domande nuove · ne avete già scoperte 12 di 84», così nessuno pensa di rigiocare sempre la stessa partita; quando le avete viste tutte: «Le avete scoperte tutte e 84: ora tornano». Le schede del carosello dicono «5 nuove ogni partita · 3 min» (Questo o quello: «8 nuove ogni partita · 2 min»). All'inizio il conteggio era una barretta sotto ogni scheda di «Tutti i giochi»: è uscito da lì con «Gioca a schede piccole» (sotto). I numeri vengono da una funzione nuova di sola lettura, `get_game_discovery_v1()` (migrazione `20261218090000_gioca_scoperte_v1`: solo conteggi, le domande di US Plus contano solo con Plus, quelle di stagione solo in stagione). Senza la funzione la partita non dice nulla in più. Migrazione applicata su US-STAGING il 18/12 (run 50310250550); in produzione va col rilascio. Web: `games.js`, `dc-gioca.css`, `i18n-en.js`.
- **Gioca: «Cosa avete scoperto» di nuovo in colonna (18/12/2026, visto sul telefono di Francesco):** la barretta delle scoperte usava la stessa classe della sezione «Cosa avete scoperto», che andava in riga con le risposte una lettera per riga. Corretto insieme a «Gioca a schede piccole». Solo web (`games.js`, `dc-gioca.css`).
- **ANNULLATA il 22/12/2026, Gioca torna come nella 1.7.1.** Gioca a schede piccole (18/12/2026, tavola «Gioca a schede piccole», scelta di Francesco «per me righe»):** la pagina passa da circa 2.440 a 1.430–1.650 px con US Plus, a seconda che Play Us sia ancora in cima. «Come giocare» diventa una scheda unica a righe: scena, nome e una riga per gioco; la riga intera è il pulsante, senza durata, barretta o «Gioca» ripetuto. Il gioco di oggi sta solo nel carosello e non si ripete nella lista. Play Us resta dov'era: la scheda grande in cima finché oggi non avete giocato, poi la prima riga di «Come giocare» («Domani di nuovo», con Plus «Ancora 2 oggi»), ora con la sua scena. I temi di «Di cosa parlare» stanno tutti in una fila che scorre col dito (scena e nome; «Rispondi», «Giocato» o «Con Plus» quando serve), senza «Altri N temi». Il carosello «Oggi per voi» è un po' più basso. Solo web (`games.js`, `play-us.js`, `dc-gioca.css`, `i18n-en.js`): niente migrazioni.
- **Gioca, «Voi due» non dice più «Giocate qualche partita» a chi ha giocato (19/12/2026, visto da Francesco):** l'intesa conta solo le domande a scelta a cui avete risposto tutti e due (le risposte libere e gli «indovina l'altro» non si confrontano) e si mostra da 5 in su. Una partita di Per voi ne porta di solito una sola: su US-STAGING la coppia di prova aveva una partita finita e una sola domanda confrontabile, quindi restava la frase per chi non ha mai giocato. Ora, dopo almeno una partita finita, la riga dice «Ancora qualche partita e qui vedrete la vostra intesa» (frase scelta da Francesco, senza numero); chi non ha mai giocato legge la frase di prima. Il conto resta quello del server (`get_game_intesa_v1`, invariata). Solo web (`gioca-insieme.js`, `i18n-en.js`): niente migrazioni.
- **Ricordi: le foto di Play Us non sono più tagliate (18/12/2026, segnalato in produzione):** Play Us salva i due ritocchi in un solo ricordo, che nella griglia diventa un piccolo carosello. La sua cornice era rimasta 3:4 quando con il ricamo la foto singola è diventata quadrata: la foto era ingrandita, perdeva i lati e usciva sotto la didascalia. Ora il carosello ha la forma della foto singola (quadrata, 4:3 nelle schede larghe). Vale per ogni ricordo con più foto. Solo web (`dc-ricordi.css`).
- **«Chi sei in US?» più chiaro (17/12/2026, tavola approvata):** sopra i pallini «Il tuo colore» dice a cosa serve («Lo vedrete accanto al tuo nome, nei Ti penso e sui post-it»); il colore già preso dalla tua persona porta il suo mini avatar; sotto, una riga mostra come ti vedrà (il tuo nome, un Ti penso, un post-it nel tuo colore). Sotto ogni avatar c'è il nome, al posto della legenda coi puntini, e ognuno ha un alone del suo colore. Vale per chi crea lo spazio e per chi entra con l'invito. Solo web (`onboarding.js`, `onboarding.css`, `i18n-en.js`).
- **Primo accesso in quattro passaggi (17/12/2026, tavola approvata, versione leggera):** Tu, Il vostro US, Chi sei, Invita (chi entra col codice ne ha tre). «Tu» chiede solo il nome: il compleanno non si chiede più qui (si aggiunge nel calendario di Noi). «Il vostro US» è una schermata sola: le due scelte sono schede, quella scelta si apre sotto di sé («Insieme dal» per creare, il codice per entrare) e si passa dall'una all'altra senza perdere quello che si è scritto; se l'app è stata aperta da un link d'invito parte già su «Ho un codice». Il nome dello spazio esce: resta «US.» come prima quando era vuoto. Il contatore e la barra dicono il passaggio giusto («Il vostro US · 2 di 4», «Chi sei · 3 di 3»). «Insieme dal» resta in tre tendine (giorno, mese, anno) come dalla correzione della beta del 28/10, invece della data unica della tavola: col calendario del telefono arrivare al 1980 era scomodo. Solo web (`index.html`, `onboarding.js`, `dc-primo.css`, `i18n-en.js`): niente migrazioni.
- **L'invito si crea da solo (17/12/2026, tavola approvata):** arrivati a «Invita» il codice c'è già, senza toccare «Crea invito» (una volta per apertura, solo se non c'è un invito; un codice revocato resta revocato finché non chiedi «Genera nuovo codice»). Titolo «Manca solo la tua persona» al posto di «Il tuo spazio è pronto»; il pulsante dice «Condividi l'invito». L'attesa resta com'era (domanda di oggi, «Avvisami quando entra», «Verifica accesso»). Solo web (`onboarding.js`, `index.html`, `i18n-en.js`).
- **Dopo il primo accesso: subito dentro, notifiche e posizione nell'intro (17/12/2026, tavola approvata):** finito il primo accesso c'è una schermata sola («Ora siete in due» per chi ha creato, «Chi sei in US?» per chi è entrato col codice) con «Entra in US»; via «Notifiche», «Posizione» e «Il vostro US è pronto», e via l'animazione dei due cerchi. L'intro col tuo avatar, la prima volta, ha due tappe in più dopo il Ti penso: «Attiva le notifiche» (solo se si possono attivare e sono spente) e «Attiva la posizione» (solo se la distanza non è già condivisa), ognuna con «Non ora» che salta solo quella tappa. La tappa della posizione dice le stesse cose della spiegazione di prima (posizione approssimativa, solo ad app aperta, l'altra persona vede solo la distanza, si smette quando si vuole). Un telefono nuovo di chi è già dentro (accesso con password) tiene la configurazione com'era, con «Tutto pronto» e il widget. Solo web (`onboarding.js`, `intro.js`, `index.html`, `dc-primo.css`, `i18n-en.js`).

- **Privacy iPhone, errori dell'app (17/12/2026):** il manifesto `ios/App/App/PrivacyInfo.xcprivacy` dichiara anche «Altri dati diagnostici» (gli errori che l'app manda a `private.client_errors` dalla 1.4.2), come le etichette di App Store Connect in `docs/store/ios/PRIVACY_LABELS.md`. Solo nativo: entra con la prossima build iOS, nessun effetto sul web.

### Revisione di Antigravity (ramo `claude/antigravity-integrazione`, 18/12/2026)

Revisione completa di US fatta da Antigravity, in sola lettura, poi corretta da lui sul ramo `antigravity/revisione`. Claude l'ha unita sopra lo staging e l'ha controllata. Il resoconto e il piano dei lavori rimasti sono in `docs/audit/2026-12-18-antigravity/`. Solo web e app nativa: nessuna migrazione, nessuna Edge.

- **Play Us:**
  - aprire la fotocamera nella tappa 2 non fa più abbandonare la partita, perché si contano i 60 secondi veri da quando l'altra persona esce;
  - nella tappa 5 il microfono si chiude quando alzi il dito o cambi tappa;
  - il ritocco non cancella i tratti già disegnati;
  - il salvataggio si può riprovare;
  - chi invita entra appena l'altra persona accetta;
  - il messaggio «Avete già giocato oggi» ora è tradotto in inglese.
- **Blocco dell'app:**
  - «Riprova» controlla davvero la sessione, invece di aprire l'app solo perché il telefono dice «sbloccato»;
  - offline, con l'accesso scaduto da più di un'ora, l'app resta chiusa ma non butta più fuori dall'account.
- **US Plus:** scegliendo il piano mensile, il bottone e le righe legali dicono il prezzo mensile, non più «7 giorni gratis» e il prezzo annuale. In inglese i link portano a Termini e Privacy in inglese.
- **Calendario del telefono:**
  - nessuna lettura in automatico mentre sono aperte le impostazioni;
  - passando a «Solo Impegno» durante una lettura, si rilegge subito;
  - una pulizia vecchia non cancella quella nuova.
- **Accesso e offline:**
  - «Sei offline» ora si traduce;
  - il testo dei Termini nomina Apple o Google a seconda di come entri;
  - offline con l'accesso ancora valido compare la schermata offline, non un errore;
  - l'invito non si azzera quando vai su WhatsApp a copiare il codice.
- **Avviso all'uscita:** la frase dice «la tua email, Google o Apple». All'uscita si dimentica anche la ripresa dell'apertura (`us:resume:v1`).
- **Service worker:**
  - la versione si salva solo dalle risposte riuscite;
  - offline, se manca il file esatto, usa lo stesso file con un altro `?v=` invece di fallire.
- **Rientro veloce:** se mentre eri fuori è arrivato un cambiamento in tempo reale, tornando subito la schermata si ricarica.
- **Widget e link Android:** aspettano che il blocco dell'app sia aperto prima di aprire qualcosa. Polaroid e pillole del widget sono in inglese.
- **Notifiche:**
  - su Android le notifiche normali suonano di nuovo a ogni arrivo;
  - silenziare «la tua persona» non spegne più Trovami.
- **Lasciato per te:**
  - un brano con un link non sicuro non diventa un link;
  - la didascalia non compare due volte;
  - un contenuto arrivato dopo la chiusura non si mostra;
  - all'uscita si azzera tutto.
- **Trovami:** il punto dell'altra persona sparisce anche se tu non tocchi; in background i timer si fermano; il multi-touch non confonde il dito.
- **Oggi e personaggi:**
  - in modalità Giorno, su Oggi senza foto, la scritta «Il primo ricordo inizia da qui» si legge;
  - «Non dirmelo più» non compare su Scopri e Guardaroba;
  - la Lettera del Ti penso ha la data vera;
  - all'uscita si azzerano feste, ricordi e personaggi;
  - corretta una perdita di memoria degli avatar vivi.
- **Noi e Calendario:**
  - un orario scritto male non si salva più in silenzio come «Tutto il giorno»;
  - dopo una modifica il dettaglio si chiude;
  - «1 ORA» al singolare nel conto alla rovescia;
  - in inglese «Busy» per gli impegni del telefono segnati solo come occupati;
  - dopo un annulla, la lavagna manda al widget il nome giusto.
- **Ricordi:**
  - cancellare una foto di un album aggiorna i conteggi di Plus;
  - la mappa non apre due volte la stessa vista.
- **Indietro:** non chiude tutto un foglio a più passaggi (cerca, post-it, carte).
- **Gioca:**
  - niente «♡1» per chi ha Plus;
  - «Rivedi» senza costo;
  - «Per voi» controlla i gettoni;
  - il passaggio automatico si ferma tornando al menu;
  - il gioco aspetta la lingua prima di partire.
- **Carte del mese:**
  - niente errori chiudendo durante l'animazione;
  - «· 1 rara» solo se c'è davvero;
  - scritte non più sotto il sigillo d'oro;
  - bottone «Condividi le carte».
- **Inglese:** circa 35 testi in più; «Impegno» torna «Plan»; aggiornate le pagine `/elimina-account` e `/invito`.

Corretto da Claude prima di unirlo:

- **Service worker:** il file con un altro `?v=` si usa solo offline. Online una build nuova riceveva il file vecchio.
- **«Liberi insieme» senza il calendario del telefono:** Antigravity ce li aveva messi, ma era una decisione rimandata.
- **Bug corretti due volte:** dove Antigravity rifaceva una correzione già in staging dal bug hunting (password, Capsula, mesiversario, notifica iPhone), resta quella del bug hunting.
- **Test:** 7 test aggiornati ai comportamenti nuovi:
  - Lasciato per te provato con il foglio aperto;
  - etichetta «Busy»;
  - frase con Apple;
  - rientro veloce, in due test;
  - ripresa dell'apertura dimenticata all'uscita;
  - file di un'altra build solo offline.

### Il primo giorno, correzioni sicure (ramo `claude/opus-app-review-b4f5f8`, 22/12/2026, censimento `docs/audit/2026-12-22-opus/BUG.md`)

Solo app: nessuna migrazione, nessuna Edge. Da provare su Android e iPhone veri la barra di stato.

- **Ora e batteria leggibili in Giorno (1):** l'app dice al telefono se sotto la barra c'è carta (icone scure) o una foto o un foglio scuro (icone chiare), con `SystemBars.setStyle` (`aspetto.js`). Su iPhone si tocca solo la barra di stato: lì il plugin ignora quale barra gli si chiede.
- **Oggi senza foto (2):** via il velo scuro finché non c'è davvero una foto, anche mentre carica; le parole diventano d'inchiostro (`giorno.css`, classe `has-home-photo` da `app.js`).
- **US Plus (4, 7, 9, 10, 16):** «Quello che usate oggi resta gratis» diventa «Ti penso, la domanda di oggi, i widget e il calendario restano gratis, per sempre.», detta una volta sola; pulsante leggibile; capelli non più sul titolo; l'etichetta PLUS sulle domande passate compare solo quando si può comprare.
- **Ricordi (5):** «Nessun ricordo» solo a lettura finita.
- **Inglese (6):** «Mesiversario ♡» e «Anniversario ♡» tradotti nella riga di Oggi.
- **Piccoli (8, 11, 13, 14, 15):** niente avviso «Distanza attiva» sopra l'intro; una data impossibile dice che è la data; stella decorativa lontana da ricerca e frecce; tessere del guardaroba senza vuoto; Esc chiude Come stai.

### Il primo giorno, le schermate (stesso ramo, 22/12/2026, tavola «US · Il primo giorno (1.7.2)» approvata da Francesco)

Solo app: nessuna migrazione, nessuna Edge. `app.js` legge `character_avatar` anche nel primo profilo (colonna già in produzione dalla 1.7.0).

- **Personaggio da sbloccare (3):** senza avatar non si è più «Lui» o «Lei» a seconda di chi ha creato la coppia, ma un personaggio neutro col «?», nel proprio colore (`personaggi.js` `mistero`, `locked`). Vale in tutta l'app e nelle teste dei widget. Vale anche per chi usa già US e non ha mai fatto l'avatar. Quando l'avatar arriva, sul telefono di entrambi il «?» gira e compare il viso (una volta sola; con Riduci movimento cambia e basta).
- **Come sei?:** Lui, Lei o Da zero. «Più tardi» non salva niente.
- **Chi aspetta da solo:** l'avatar fatto prima che entri l'altra persona si vede subito in «Chi sei» e nell'invito (prima restava il viso di partenza).
- **Oggi senza foto:** i due avatar al posto della foto, con «Aggiungi la prima foto» o «Crea il tuo avatar». Si stringono con lo spazio; sotto i 670 px d'altezza circa resta solo il pulsante. Su carta i tondi in alto sono chiari.
- **Intro in 4 tappe (12):** domanda, Ti penso, notifiche (solo al primo accesso e se spente), saluto. Avatar e colore si chiedono una volta sola. Il resto lo dice US vi ricorda, una cosa al giorno. La posizione si accende da «Attiva posizione» su Oggi. Chi ha già visto l'intro non la rivede.
- **Invito:** un solo pulsante, «Manda l'invito»; codice, copia, codice nuovo e annulla sotto «Altre opzioni». Se US è stata chiusa e il codice non si conosce più, il pulsante dice «Manda un nuovo invito» e avvisa che il vecchio smette di funzionare.
- **Trovati provando:** l'intro saluta subito anche se la domanda di oggi non è ancora arrivata; la goccia di colore di «Chi sei» non resta più sopra l'invito se si tocca subito «Invita la tua persona».
- **Da provare su telefoni veri:** l'animazione di sblocco sui due telefoni, la condivisione dell'invito, i widget con il «?».

### Nomi più chiari (stesso ramo, 22/12/2026, Francesco: «si falli… metterei tutto nella 1.7.2»)

- **«Per voi» diventa «Un po’ di tutto»** («A bit of everything»), in Gioca, in «tocca a te» e nelle notifiche. **Edge:** `_shared/game-v2-push-core.mjs` cambia il nome nel testo della notifica: va ridistribuita la funzione che lo usa.
- **Via la parola «Sintonia»:** resta «Il vostro angolo» per il posto e «livello» per il numero, in italiano e in inglese (niente più «Sync»). Aggiornate anche privacy ed eliminazione dell'account, solo nel nome.
- Nome negli store proposto per la scheda della 1.7.2: «US Couple: il posto per due».

### Lunetta e Gioca come in produzione, app più fluida (ramo `claude/lunetta-gioca-produzione`, 22/12/2026)

Solo app: nessuna migrazione, nessuna Edge. Annulla la lunetta e la Gioca della PR #391 e le «righe» del 18/12 (Francesco, 22/12/2026: «rivoglio quella che al momento è in produzione», «dobbiamo fare in modo di rendere tutto più fluido possibile»).

- **La lunetta è quella della 1.7.1:** il simbolo US nella pillola scura; al tocco si allarga con le due testoline e «Il vostro angolo · Livello N · tocca qui». Due segnali in più: il simbolo risponde al dito, e finché uno non è mai entrato nel vostro angolo la lunetta si apre da sola una volta al giorno, dal giorno dopo e per tre volte al massimo.
- **Gioca è quella della 1.7.1:** Play Us, Vi aspetta, la giostra «Oggi per voi», La vostra domanda, Tutti i giochi a tessere, Di cosa parlare. Restano la nota «5 domande nuove · ne avete già scoperte 12 di 84» nella prima domanda, «Cominciate da qui» per le coppie nuove e il nome «Un po’ di tutto» (in produzione è ancora «Per voi»).
- **Apertura, un movimento solo:** le lettere bianche della schermata d'avvio restano ferme mentre l'app carica; quando Oggi è pronta volano nella lunetta in 0,54 secondi e diventano il simbolo. Via il cerchio di colore, gli avatar grandi e il saluto. Minimo 0,3 s, massimo 3,2 s; dopo 2,1 s «Un attimo, vi preparo la giornata». All'accesso, col blocco e con Riduci movimento sfuma e basta.
- **App più fluida.** Causa principale: 44 regole CSS chiedevano alla radice della pagina quale scheda fosse aperta (`:root:has(#home.page.active)` e simili), e il telefono rifaceva il conto a ogni fotogramma di ogni animazione. Ora `app.js` (`usPaintState`) lo scrive su `<html>` e `<body>` quando cambia; `tests/stato-pagina.test.js` impedisce che tornino. Poi: il caricamento di Lasciato per te girava anche a foglio chiuso, l'alone sfocato attorno alla domanda e quello del «+» facevano ridisegnare di continuo (il movimento resta), e il primo cambio di scheda calcolava la pagina due volte.
- **Misure** (Chromium sul PC, processore rallentato 6 volte, confronto con la 1.7.1; una prova per versione): Oggi ferma, lavoro in 2,5 secondi da 2382 a 16 ms; apertura della lunetta, fotogrammi in ritardo da 14 a 3 e il peggiore da 238 a 78 ms; primo ingresso in Gioca, blocco più lungo da 813 a 392 ms; ritorno su Oggi, fotogrammi in ritardo da 10 a 2. Scorrimento e giostra restano come prima. **Da misurare su un telefono vero.**

### La svolta (ramo `claude/opus-app-review-b4f5f8`, 22/12/2026, tavola «US · La svolta (1.7.2)», https://claude.ai/artifact/WwEN8uS5E3j5t9ESEhfYos)

Solo app: nessuna migrazione, nessuna Edge nuova. L'icona resta quella attuale (scelta di Francesco).

- **«Prepara US»:** chi aspetta trova la data già spuntata (è obbligatoria per creare la coppia), la prima foto (va nei Ricordi e su Oggi) e un post-it (va sulla lavagna di Noi). Il server lo permetteva già. Se la lettura non riesce, la schermata resta «Manca solo la tua persona».
- **Invito:** con foto o post-it il messaggio dice «Ti ho lasciato una cosa su US ♡ / Entra e la trovi.»; altrimenti resta quello di prima.
- **«… ti ha preparato US»:** chi entra, dopo «Chi sei», vede post-it, giorni insieme e prima foto. Compare solo se c'è una foto o un post-it, e non aspetta la rete più di 4 secondi.
- **Da provare su telefoni veri:** scelta della foto dall'invito, condivisione del messaggio, lunetta sotto la fotocamera.
- **«Una cosa al giorno» su Oggi:** solo per le coppie nuove, nei primi sette giorni da quando entra la seconda persona. Il primo giorno l'etichetta «Cominciate da qui» sta sulla domanda; poi una riga sopra la domanda con la cosa del giorno e sette puntini: prima foto, una partita, un post-it, un Ti penso, i compleanni, la prima settimana. Quello già fatto si salta, quello lasciato indietro torna, all'ottavo giorno sparisce. La finestra la dà il server (`cosa_di_oggi`, `week.started_on`, in produzione dal 14/11); cosa è già fatto si legge dalle righe della coppia, uguale sui due telefoni. Se una lettura non riesce non si mostra niente. I personaggi di «US vi ricorda» non ripetono gli stessi primi passi.
- **Noi e Gioca restano tutte aperte:** «Cominciate da qui» sulla lavagna fino al primo post-it e su «Un po’ di tutto» fino alla prima partita (in quei giorni è la prima carta della giostra, anche prima di Natale).

### Passaggio a Profilo e fluidità (ramo `claude/profilo-scorrimento`, 20/12/2026)

- **Profilo col colore dall'avatar (20/12/2026, Francesco: lo scorrimento era «tagliato e bruttissimo», poi «non mi piace che quando passo al profilo parta lo slide», «colore dell'avatar che parte proprio dal cerchietto del profilo come gli altri cambi di pagina»):** tolto lo scorrimento da destra (`due-colori.js`, `due-colori.css`). Toccando il tuo avatar, il tuo colore (`--us-tu`) si allarga dal cerchietto toccato come nei cambi di scheda e Profilo si apre da lì coi blocchi che salgono. Tornando a una pagina (Indietro, la freccia o una scheda) il colore di quella pagina parte dallo stesso punto, dove c'è il suo avatar. Spariscono anche il velo, la barra di Oggi fissata durante lo scorrimento e la testa che spariva. Solo web, niente migrazioni né Edge. Test nel browser in `tests/struttura-browser.test.js`.

- **Apertura più fluida (20/12/2026, Francesco: «l'apertura continua a non essere fluida»):** misurata sullo Xiaomi 17 (blocchi da 100–190 ms durante l'animazione) e sull'emulatore con le tracce di Chrome. All'avvio il segnale «coppia aggiornata» (`us-identity-change`) partiva 3–4 volte e a ogni volta tutta l'app si ridisegnava, due volte per una coppia ancora vuota. Ora (`app.js`) la svuotatura annuncia solo se c'era qualcosa o se la persona è cambiata, e la prima lettura annuncia una volta sola all'arrivo della coppia. Il guardaroba dell'angolo si disegna solo ad angolo aperto (`personaggi.js`) e l'hub di Gioca solo con Gioca a schermo (`games.js`, lo ridisegna `hydrateActivePage` all'apertura di Gioca; un account uscito lo svuota subito). Emulatore a processore rallentato 4 volte: tempo bloccato da ~1,7 s a ~1,1 s, blocco più lungo da ~660 a ~315 ms. Test nel browser in `tests/struttura-browser.test.js`.

- **Rallentamenti trovati girando l'app sull'emulatore (20/12/2026):** (1) `personaggi.js` riscriveva gli avatar in alto, nel duo e nell'isola anche quando erano identici, e la testa viva ripartiva da capo: ora lo stesso disegno resta dov'è (come già il guardaroba e Come stai). (2) `go()` in `app.js` chiamava `scrollTo` anche con la pagina già in cima, e il telefono ricalcolava subito tutta la pagina nuova: ora solo se la pagina era scorsa. (3) La pillola di Come stai (`member-status.js`) si rimisurava 8 volte a ogni cambio di scheda: ora solo se cambiano parole o spazio, o arrivano nuovi caratteri. Emulatore col processore rallentato 4 volte, somma dei blocchi lunghi: verso Oggi da ~530 a ~365 ms, ritorno da Profilo da ~590 a ~390 ms, isola dal secondo tocco da ~300 a ~135 ms. L'apertura di Profilo resta sui ~0,7 s: è il costo di disegnare la pagina. Test nel browser in `tests/struttura-browser.test.js`.

### Server dalla revisione di Antigravity, Blocco A2–A4 (ramo `claude/fix-1-7-2-server`, 19/12/2026)

Le Carte del mese in inglese (A1) restano fuori: si rivedono con Francesco.

- **Promemoria del calendario in inglese (A2):** chi ha l'app in inglese riceve «In one hour: …», «Tomorrow at 20:30: …», «<nome> reminds you: Dinner, tomorrow at 20:30 ♡» (senza nome «Your person»), titolo «US. · Calendar». La lingua è quella del destinatario (`profiles.locale`); l'italiano non cambia. Edge: `calendar-reminders-worker` (con `_shared/calendar-reminder-copy.mjs`).
- **Worker delle notifiche più resistenti (A3):** `us-ricorda-push-worker` e `invite-reminder-job` leggono la chiave VAPID solo quando parte davvero un Web Push: un problema del Web Push non blocca più le notifiche ad Android e iPhone (FCM/APNs). `monthiversary-job` confronta la chiave del cron a tempo costante (`sameSecret`) e dà a ogni notifica una chiave stabile (`relationship:<coppia>:<giorno>:<persona>`), così se il cron riparte nessuno la riceve due volte; la chiave VAPID resta letta prima dei premi (regola F2C). Edge: `us-ricorda-push-worker`, `invite-reminder-job`, `monthiversary-job`. Test: `tests/vapid-pigro-1-7-2.test.js`, `tests/m6d-reminders.test.js`.
- **Controlli SQL (A4):** migrazione `20261219183554_controlli_server_1_7_2`, **applicata su US-STAGING il 20/12/2026** (run 50554601823). (1) `set_member_status` restituisce anche `reply_gesture` e `reply_at`: il gesto dell'altra persona sparisce subito quando cambi stato (il server lo toglieva già, il telefono lo teneva fino al ricaricamento). (2) Chi lascia la coppia o cancella l'account si porta via anche la copia della lavagna e dei post-it per i widget (`widget_board_state` della coppia). Già a posto, senza modifiche: il link musicale di Lasciato per te accetta solo `https://` anche nel database (vincolo `left_for_you_music_contract_check`); telefoni (`device_push_tokens`) e credenziali dei widget (`widget_action_tokens`) di chi esce spariscono col suo profilo. `us-widget-state` (vecchia) non è pubblicata da nessun workflow automatico, ma il workflow manuale `supabase-edge-deploy.yml` la accetterebbe se qualcuno ne scrivesse il nome: non va pubblicata. Test: `tests/controlli-server-1-7-2-db.test.js` (rosso senza la migrazione per i punti 1 e 2).

### App dalla revisione di Antigravity: pulizia, inglese, bug residui e test (ramo `claude/fix-1-7-2-finali`, 19/12/2026)

Il resto del piano approvato da Francesco (`docs/audit/2026-12-18-antigravity/PIANO-PER-CLAUDE.md`), tranne il Blocco C (strutturale, con tavole) e le Carte del mese. Solo web e app nativa: le parti server sono nella voce qui sopra.

- **Pulizia (B1–B3):** via `fastboot2.js` (leggeva una chiave che nessuno scrive più) e `sky.js` (Il vostro cielo, non caricato da niente). `weekly-challenge.js` resta perché mette ancora il segno «Sfida» sulle foto delle sfide passate in Ricordi, ma Gioca non chiama più `get_weekly_challenge` a ogni ritorno. Impostazioni legge US Plus solo da `plus.js` (`get_plus_v2`): via `plusSoonModal`, `get_couple_plus` e il vecchio foglio dei colori; la riga bloccata «Il tuo colore» apre il foglio di US Plus. Via «le Stories» dai testi di Elimina account ed Esci dalla coppia, via «quest» dalla descrizione del canale Android «Dalla tua persona». `showStoryArchive` resta: sul web c'è ancora «Archivio Stories».
- **Inglese (B4–B5):** tolte 19 chiavi doppie di `i18n-en.js` (stessa traduzione) e 8 non più usate; il test `tests/i18n-en-guard.test.js` blocca i doppioni e i pezzi senza inglese nei titoli e pulsanti di `index.html` (trovati e tradotti: le forme di «Come stai», Giorno/Notte, «Rivedi l'intro»). Le date del calendario seguono la lingua dell'app (Intl, stesso italiano di prima). Le etichette per i lettori di schermo dei giorni di Noi, delle schede e dei temi di Gioca si traducono pezzo per pezzo. «Ora manca {name}» nella lingua dell'app. `/invito` ed `/elimina-account` caricano `i18n.js`: su un telefono non italiano escono in inglese, anche sul sito (`build-sito.mjs` copia `i18n.js` e `i18n-en.js`); via «(in Italian)» da `privacy-en`. Il test di copertura dell'inglese legge anche calendario, note, eventi, progressi, Gioca, invito ed eliminazione.
- **Bug residui (B6):** Noi usa il giorno del telefono, non più sempre quello di Roma (coppie fuori dall'Italia); il reveal di Gioca mostra i punti veri (15/8/8, dal server o dalle partite del giorno) e niente quando non si sanno o sono 0; il service worker salva anche supabase-js all'installazione (best effort, al massimo 5 s), così una PWA appena installata regge offline; su Android promemoria, ricorrenze, richiami, sfide e invito vanno sul canale «Promemoria»; eventi e bacheca scartano le risposte arrivate dopo un cambio di account; Notifiche in Impostazioni si aggiorna sul posto invece di chiudersi e riaprirsi; Elimina di un album non si blocca se una foto non si firma; con più foto, al limite delle 40 foto si ferma e mostra il messaggio di US Plus; le spunte rapide di un post-it si salvano una dopo l'altra; il sottotitolo «Le vostre idee» non è più tagliato (`couple-notes.css`); al logout via l'effetto del Ti penso e i link firmati del carosello; Escape chiude «Dove» e «Il vostro anno». Non fatto, di proposito: la revoca ritentata dei widget al logout offline (il token si cancella già dal telefono, il server non accetterebbe la revoca senza sessione e il primo accesso dopo revoca già i vecchi; ritentarla annullerebbe il token nuovo).
- **Test di guardia (D):** Play Us (l'altra persona che esce dopo 2 minuti non chiude la partita al primo controllo; il microfono non parte se il dito si è alzato), blocco dell'app («Riprova» dopo un verdetto incerto ricontrolla la sessione e resta bloccata), US Plus mensile (pulsante e riga legale a 4,99 €/mese, senza prova gratis), calendario del telefono («Solo Impegno» durante un invio, scollegamento durante un invio), Capsula a 1 h 59 min 59 s. Tutti falliscono col codice di prima delle correzioni. Nuovo banco `tests/helpers/mini-dom.js`.
- **Da vedere sul telefono, non provabile qui:** l'ellissi del post-it, il canale Android dei promemoria (serve una build), il service worker su iPhone, le pagine `/invito` e `/elimina-account` con un telefono in inglese.

### Bug hunting prima dell'uscita pubblica (ramo `claude/bug-hunting-1-7-2`, 18/12/2026)

Elenco completo dei bug trovati (confermati, dei revisori, sospetti) nelle note della sessione; qui solo le correzioni approvate da Francesco, una per commit.

- **La posizione non passa più all'account dopo (privacy):** il consenso alla distanza (`us:location:consent`) restava sul telefono dopo «Scollega questo telefono», «Esci dalla coppia» o l'eliminazione dell'account: chi entrava dopo sullo stesso telefono o browser condivideva la posizione all'apertura senza aver mai detto sì, e l'intro saltava «Attiva la posizione». Ora si toglie con il resto dello stato privato del telefono. Chi rientra col proprio account tocca una volta «Attiva». Solo web (`app.js`).
- **Nuova password, i messaggi giusti:** dopo il cambio riuscito la schermata d'accesso dice «Password aggiornata. Ora accedi con la nuova password.» (prima non lo diceva mai: supabase-js annuncia l'uscita prima di finire e l'app azzerava il messaggio). Se la nuova password è uguale a quella di prima o troppo facile, US lo dice invece di «Attendi qualche minuto e riprova» (vale anche alla registrazione per la password troppo facile). Sotto c'è «Annulla», che chiude il recupero senza cambiare la password: prima non c'era modo di uscire. Provato in Chromium col supabase-js vero (`tests/recupero-password-browser.test.js`). Solo web (`public-auth.js`, `app.js`, `index.html`, `i18n-en.js`).
- **In inglese, i suggerimenti nei campi di testo lunghi:** il traduttore saltava i `textarea` interi, scritta grigia compresa, quindi in inglese restavano «Scrivi…» sotto la domanda del giorno, «26 caratteri» nel codice d'invito, «Che cosa volete ricordare?» nella didascalia, «Nota», «Biglietti nella mail», «Scrivi qualcosa per {name}…». Ora si traduce la scritta grigia e mai quello che c'è scritto dentro. Visto nell'app in inglese col finto Supabase. Solo web (`i18n.js`).
- **In inglese, date e righe di Noi › Eventi:** le date di Eventi, la fine di Play Us («Play Us · 18 dicembre»), i post-it e «L'avete fatto?» erano scritte sempre in italiano; le iniziali del Ritmo erano sempre «D L M M G V S». Ora seguono la lingua dell'app. Le righe composte come «tra 18 giorni · 20:00 · ogni anno» o «3 mesi insieme · tra 12 giorni» restavano mezze italiane: il traduttore ora traduce anche le parti che sono a loro volta frasi con un numero. Visto nell'app in inglese. Restano in italiano alcune etichette per i lettori di schermo (giorni del calendario di Noi, schede di Gioca). Solo web (`i18n.js`, `events.js`, `couple-notes.js`, `play-us.js`, `progression.js`).
- **Notifiche nella lingua dell'app (nativo):** l'app è in italiano solo sui telefoni in italiano e in inglese su tutti gli altri, ma le notifiche Android erano in inglese solo sui telefoni in inglese: su un telefono in tedesco, francese o spagnolo arrivavano in italiano (Ti penso, Trovami, l'invito di Play Us con «Accetta / Non ora»). Ora seguono la stessa regola dell'app e dei widget. Anche i nomi dei canali Android («Dalla tua persona», «Promemoria») hanno l'inglese, e su iPhone «Ricambia» e «Accetta» seguono la stessa regola («Send one back», «Accept»). Test Java del plugin verdi (`UsPushNoticesTest`, nuovo caso col tedesco) e app Android compilata. **Solo nativo: entra con il prossimo AAB e la prossima build TestFlight**, nessun effetto sul web (`UsPushNotices.java`, `UsPushChannels.java`, `UsPushSupportPlugin.java`, `UsGuardedMessagingService.java`, `UsPushSupportPlugin.swift`). Restano in italiano i promemoria del calendario su iPhone e Web Push (li scrive il server senza lingua).
- **Play Us: una partita già contata non si perde più (server):** se dopo la tappa 4 (la partita è già quella del giorno) nessuno dei due tornava nell'app per qualche minuto, la pulizia automatica la chiudeva come «abbandonata» senza salvarla: niente ricordo, niente punti, la partita del giorno usata, e la schermata diceva «Quello che avete fatto è salvato». Ora la pulizia la chiude come già faceva «Esci» dalla partita: ricordo con le foto ritoccate e punti. Le partite perse così prima della migrazione restano come sono. Provato su PGlite con tutta la catena delle migrazioni (`tests/play-us-abbandono-db.test.js`, rosso senza la migrazione).
  - Migrazione: `20261218134452_play_us_abbandono_salvato` (solo `private.play_us_tidy`). **Applicata su US-STAGING il 18/12/2026** (run 50312336796); niente Edge, niente web.
- **Evento «ogni anno» del 29 febbraio (server):** negli anni senza 29 febbraio l'app lo mostra il 28 con «Segna come vissuto», ma il server voleva lo stesso giorno e mese e rispondeva «Non riesco a completarlo»: un compleanno del 29 febbraio non si poteva mai segnare (né dava punti) tre anni su quattro. Ora il 28 conta per lui quando febbraio non ha il 29; negli anni bisestili resta il 29. Provato su PGlite (`tests/evento-29-febbraio-db.test.js`, rosso senza la migrazione).
  - Migrazione: `20261218134455_evento_29_febbraio` (solo `public.complete_shared_event`, il resto identico a `20261214090000_punti_data_vera`). **Applicata su US-STAGING il 18/12/2026** (run 50312445222); niente Edge, niente web.
- **Profilo, il mesiversario al giorno giusto:** la riga «Insieme da … · mesiversario tra N giorni» era indietro di un giorno ogni giorno (il giorno del mesiversario diceva «mesiversario domani», mai «oggi»); per chi ha iniziato il 29, 30 o 31 nei mesi corti puntava al 1° del mese dopo, mentre il server festeggia l'ultimo giorno del mese. Ora conta i giorni di calendario con la stessa regola del server. Solo web (`settings.js`), `tests/profilo-mesiversario.test.js`.
- **Capsula del tempo, i minuti giusti:** nelle ultime ore il conto diceva «mancano 2 ore e 1 minuto» a 2 ore esatte e «manca 1 ora e 60 minuti» a un'ora e 59 minuti e mezzo. Ora conta i minuti interi e poi le ore («mancano 2 ore», «manca 1 ora e 1 minuto»). Solo web (`left-for-you.js`, `i18n-en.js`).
- **Lasciato per te, niente file abbandonati nello storage:** foto, vocali e video si caricano prima della riga; se poi la riga falliva (rete, regole, giorno della capsula non valido) il file restava nello storage senza niente che lo usasse, e ogni «Riprova» ne caricava un altro (fino a 25 MB l'uno) che nessuna pulizia trova. Ora, se il server ha risposto con un errore, il file si toglie; se la risposta non è arrivata (la riga potrebbe esserci), il file resta e «Riprova» manda lo stesso invece di caricarne un altro. Solo web (`left-for-you.js`).
- **Ti penso dopo una rete persa:** se la risposta di un Ti penso si perdeva (rete caduta subito dopo l'invio) ma il server l'aveva già salvato, il Ti penso dopo, anche ore più tardi, veniva preso per lo stesso: «Già inviato» e all'altra persona non arrivava niente. Ora l'invio rimasto in sospeso vale solo per un nuovo tentativo entro due minuti (che resta senza doppioni); dopo, un Ti penso è un Ti penso nuovo. Solo web (`app.js`), `tests/ti-penso-ripresa.test.js`.
- **La risposta dell'altra persona arriva subito (server + web):** con tutti e due nell'app, chi aveva già risposto alla domanda del giorno vedeva la risposta dell'altra persona solo dopo fino a un minuto (il controllo periodico di Oggi) o tornando nell'app: l'app ascoltava le risposte, ma le regole fanno leggere a ognuno solo la propria riga, quindi il tempo reale non portava mai quella dell'altro. Ora ogni risposta nuova o cambiata muove `couple_sync` «daily» (solo un numero, nessuna risposta dentro), che tutti e due leggono, e l'app rilegge Oggi con le sue regole di sempre. `tests/risposta-partner-tempo-reale-db.test.js` (rosso senza la migrazione), `tests/couple-sync-client.test.js`.
  - Migrazione: `20261218135111_risposta_partner_tempo_reale` (tipo `daily` in `couple_sync` e due trigger su `daily_answers`). **Applicata su US-STAGING il 18/12/2026** (run 50312549590). L'ordine con il web non conta: un'app vecchia ignora il tipo nuovo, l'app nuova senza la migrazione non sente niente come oggi.

## Uscita del 17/12/2026: Accedi con Apple e pagina App Store

- **Accedi con Apple, revoca all'eliminazione dell'account (17/12/2026, per la revisione di Apple, regola 5.1.1(v)):** subito dopo «Continua con Apple» l'app manda il codice monouso di Apple alla nuova Edge `apple-sign-in-token`, che lo cambia col refresh token di Apple e lo tiene in `public.apple_sign_in_tokens` (solo service role). Quando l'account si elimina, `delete-account` (e `account-deletion-worker` nei tentativi successivi) revoca il token presso Apple prima di cancellare l'utente. Tutto senza bloccare niente: senza chiave, con Apple irraggiungibile o senza token, l'accesso e l'eliminazione vanno avanti come prima. Funziona solo con i segreti Edge `APPLE_SIGN_IN_KEY_ID` e `APPLE_SIGN_IN_PRIVATE_KEY` (chiave «Sign in with Apple» da creare nel portale Apple, a mano dal founder). Gli account Apple creati prima non hanno token: per loro vale il messaggio già presente (togliere US da Impostazioni › ID Apple).
  - Migrazione: `20261217100000_apple_sign_in_tokens`.
  - Edge: `apple-sign-in-token` (nuova), `delete-account`, `account-deletion-worker`.
  - Web: `google-auth.js`, `app.js`.
- **Strumento per la pagina App Store (17/12/2026):** workflow «iOS App Store review prep» (`scripts/ios-app-store-review.mjs`, scelte in `docs/store/app-store-review-1-7-1.json`): versione 1.7.1, build 502604, link, categoria, età, contatto e note per la revisione. Non invia mai in revisione; telefono, account demo e Privacy dell'app restano a mano. Nessun effetto sull'app.

Web e server, sulla 1.7.1 già negli store: le app prendono il web alla riapertura, senza AAB né TestFlight nuovi (il codice nativo non cambia: il plugin dava già il codice di Apple).

### Ordine in produzione

1. **Build id:** `us-rilascio-20261217-114`.
2. **Staging:** PR #375, migrazione su US-STAGING ed Edge su staging.
3. **Merge su `main`** (PR, CI verde). Cloudflare `us` pubblica da solo: finché la tabella e la Edge non ci sono, l'app non manda niente di utile e non si blocca.
4. **Migrazione** `20261217100000_apple_sign_in_tokens` in produzione (Supabase SQL, PRODUZIONE).
5. **Edge in produzione:** `apple-sign-in-token`, `delete-account`, `account-deletion-worker` (da main).
6. **Web:** `app.uscouple.app` serve `us-rilascio-20261217-114`.
7. **Staging uguale a main.**
8. **A mano, Francesco:** chiave «Sign in with Apple» e segreti `APPLE_SIGN_IN_KEY_ID`, `APPLE_SIGN_IN_PRIVATE_KEY`. **Fatto in produzione il 17/12** (segreti controllati per nome). Su staging non sono stati messi, per scelta: non c'è un dispositivo Apple per provarli.

## Correzione web del 16/12/2026: notifiche Android

- **Notifiche Android, «Attiva» bloccato per sempre (`T-previous_transport_clean`):** se una disattivazione o un'uscita non riusciva a cancellare il vecchio token di Google (succede in rete mobile), «Attiva» restava rifiutato a ogni tocco. Ora il blocco resta solo se sul telefono c'è ancora la riga di un altro account; il token rimasto dello stesso account viene sostituito. Se la cancellazione è ancora in corso, US aspetta e completa da solo appena la rete risponde. Solo `notifications.js` (web): niente migrazioni, niente Edge, niente build nuova.

Solo web, sulla 1.7.1 già negli store: le app la prendono alla riapertura, senza AAB né TestFlight nuovi (il codice nativo non cambia).

### Ordine in produzione

1. **Build id:** `us-rilascio-20261216-113`.
2. **Staging:** PR #373.
3. **Merge su `main`** (PR, CI verde). Cloudflare `us` pubblica da solo.
4. **Nessuna migrazione, nessuna funzione Edge.**
5. **Web:** `app.uscouple.app` serve `us-rilascio-20261216-113`.
6. **Staging uguale a main.**

## Patch 1.7.1: Trovami su iPhone, inglese, offline, nero all'avvio e foto di Oggi (16/12/2026)

**In produzione il 16/12/2026 notte:**
- **Staging:** PR #370 unita (`14f0a2a1`), poi il ramo di staging è un merge di `main` (`aefc3d27`, stessi file).
- **Merge su `main`:** PR #371, merge `d3e76d0a`, CI verde (prima rossa per un test che contava i giorni in UTC dopo mezzanotte e per un 429 di Maven, corretti o rilanciati).
- **SQL:** la migrazione in produzione (run 49686161589); controllo: le tre funzioni hanno la stessa firma, `play_us_answer` dà `q_en`, l'archivio legge la lingua di chi chiama.
- **Web:** `app.uscouple.app` serve `us-rilascio-20261216-112`.
- **Store:** AAB 1.7.1 versionCode **502604** nel test interno di Play (run 49686246567); TestFlight 1.7.1 build **502604** (run 49686251767).
- **Resta al founder:** promuovere la 1.7.1 nel test chiuso di Play e ai tester esterni di TestFlight.

Via del founder il 16/12 notte: «Vai su staging e poi diretto su prod». Le correzioni non sono state provate su un telefono prima dell'uscita (scelta del founder): solo test automatici e CI.

**Staging prima:** PR #370 verso `mission/us-store-s3-1-public-auth-staging-20261011`; migrazione `20261216090000_inglese_play_us_archivio_gioca` applicata su US-STAGING (run 49675836066).

### Novità per Play (1.7.1)

**Italiano (it-IT):**
Trovami vibra davvero anche su iPhone. Domande, quiz e Play Us arrivano in inglese se il telefono è in inglese. Senza connessione US non chiede più di accedere: dice che sei offline e si riapre da solo quando torna la rete. Su Android niente più schermo nero all'avvio. In Oggi le foto con le bande nere si vedono intere, su uno sfondo sfocato.

**English (en-US):**
Find me really vibrates on iPhone too. Questions, quizzes and Play Us come in English when your phone is in English. Without a connection US no longer asks you to sign in: it tells you you're offline and opens again by itself when the network is back. No more black screen at launch on Android. In Today, photos with black bands show whole, on a blurred background.

Niente Novità in app: è una patch di correzioni.

### Ordine in produzione

1. **Build id:** `us-rilascio-20261216-112`.
2. **Merge su `main`** di `release/1.7.1` (PR, CI verde). Cloudflare `us` pubblica da solo: non serve la pausa, perché l'app nuova funziona anche col server di prima (senza `q_en` Play Us resta in italiano, `set_my_locale` c'è già) e la migrazione non serve alle app vecchie.
3. **1 migrazione**, workflow «Supabase SQL (manual)», target production, ref `main`, conferma PRODUZIONE: `20261216090000_inglese_play_us_archivio_gioca`. Sostituisce tre funzioni con la stessa firma: `public.play_us_answer(uuid, boolean)`, `public.get_question_archive_v1(date, integer)`, `private.game_v2_item_en(game_session_items, uuid)` (firme lette in produzione il 16/12, sola lettura).
4. **Nessuna funzione Edge.**
5. **Web:** `app.uscouple.app` serve `us-rilascio-20261216-112`, nessun errore in console.
6. **AAB 1.7.1** nel test interno di Play e **TestFlight 1.7.1**, da `main`.
7. **Staging uguale a main.**

### Da sistemare per la 1.7.1 (segnalati dal founder sul telefono, dalla 1.7.0 in produzione)

1. **Senza connessione si finisce sul login** (15/12). Aprendo l'app offline compare «Eccoti di nuovo» con «Accesso…» fermo, invece di Oggi coi dati in cache. Pista: `app.js`, ramo `if(!session)` del ripristino (circa riga 1187). Se il token di accesso è scaduto e offline non si può rinnovare, la sessione risulta assente e si apre il login. Offline si dovrebbe entrare comunque con i dati salvati e l'avviso «Sei offline», e rinnovare la sessione al ritorno della rete. Il login solo se la sessione è davvero revocata.
2. **Foto di sfondo di Oggi tagliata male** (15/12). Nella fascia sotto «Insieme da» la foto è ritagliata al centro: i volti finiscono sotto il nome della coppia o fuori, e la foto sembra sgranata. Proposta:
   - **Sposta per sistemare:** quando si sceglie la foto, la si trascina per decidere la parte che si vede. Il punto di fuoco (x, y) si salva col ricordo e diventa `object-position`.
   - **In automatico:** se il punto non è stato scelto, lo si mette sui volti trovati sul telefono, oppure in alto invece che al centro.
   - **Nitidezza:** per la fascia si carica la foto grande, non la miniatura.
   - **Causa della foto sgranata, verificata in produzione il 15/12 (solo lettura):** il ricordo «gita in 🏔️» è stato caricato il 20/08 da una delle prime versioni. Ha una miniatura di **4 KB**, mentre l'originale è di 428 KB e una miniatura di oggi pesa circa 35 KB. La fascia usa la miniatura (`ricordiPreviewPath`), e il recupero delle miniature (`usMissingRicordiThumbnailCount`) rifà solo quelle che mancano, non quelle troppo piccole. Correzione: rifare le miniature sotto una certa misura, oppure usare l'originale nella fascia di Oggi.
   - La funzione per scegliere il ritaglio non c'è ancora: per ora ogni foto si taglia al centro.
3. **Avvio a freddo su Android: 1,6 s di nero** (15/12, video del founder, misurato fotogramma per fotogramma).
   - Tocco sull'icona, poi lo splash di sistema (simbolo US sul fondo scuro) fino a circa 2,0 s.
   - Poi **schermo nero da 2,1 a 3,65 s**, poi l'apertura (fondo a colori e «Buongiorno, …») fino a 5,4 s, infine Oggi.
   - Nel nero lo splash si è già chiuso ma il WebView non ha ancora disegnato niente.
   - Pista 1: tenere lo splash (`AppTheme.NoActionBarLaunch`, `UsSplashThemePlugin` in `UsActivity`) con `setKeepOnScreenCondition` finché il web non segnala il primo disegno dell'apertura.
   - Pista 2: dare al WebView e alla finestra lo stesso fondo dell'apertura, così il passaggio non si vede.
   - Da misurare prima e dopo con `misura-avvio.mjs`.
   - Nel primo fotogramma dell'apertura gli avatar mancano e compaiono un attimo dopo: da caricare prima.

#### Stato delle correzioni (ramo `claude/patch-1-7-1`, 15–16/12)

- **Trovami su iPhone** (`c0246788`): al posto dei tic leggeri vibrazioni vere (`UsFeedback.buzz` → `Haptics.vibrate`), 60 ms al tocco, due colpi quando le dita si incontrano. Non era il database: le push partono e il token di Bea è valido. A app chiusa iOS concede un suono e una vibrazione, non la chiamata lunga di Android.
- **Inglese** (`f1b49469`): la lingua si manda al server prima della domanda del giorno; Play Us, l'archivio delle domande e Gioca dopo un cambio di versione prendono il testo inglese. Porta la migrazione `20261216090000_inglese_play_us_archivio_gioca` (da applicare su US-STAGING).
- **Offline** (punto 1, `a72319b2`): con l'accesso salvato compare «Sei offline» e US si riapre da solo quando torna la rete, o con «Riprova». Il login resta per chi non ha una sessione salvata.
- **Nero all'avvio su Android** (punto 3, `d63bdcbe`): lo splash resta finché la pagina ha disegnato (al massimo 2,5 s) e la finestra dietro ha il fondo scuro dello splash. Da misurare sul telefono con `misura-avvio.mjs`.
- **Foto di Oggi** (punto 2, scelta del founder «Striscia con fondo sfocato»): una foto con bande nere sue (una storia salvata, uno screenshot) si vede intera come striscia sotto i nomi, con la stessa foto sfocata dietro al posto del nero. Le bande si cercano una volta per foto su una copia di 96 px fatta sul telefono, e il risultato resta sul telefono (`us:home-photo-bands:v1`, cancellato all'uscita). Le foto senza bande restano come prima. La causa vera: la foto grande di Oggi usa già l'originale, la miniatura da 4 KB si vede solo nei Ricordi.

## Patch 1.7.0: gli avatar, Trovami, la Capsula del tempo e il logo nuovo (15/12/2026)

**In produzione il 15/12/2026 notte**, col via del founder («sì, okay per tutti e sei»):
- **Merge su `main`:** PR #364, merge `1e1b11b7`, controlli tutti verdi al primo giro su `3e481e6f`. Prima la CI era rossa: corrette le Novità che coprivano «Entra in US» e l'editor dell'avatar (`15d95d1e`), resi stabili due test (`ac3af13d`, `3e481e6f`; vedi «Da sapere prima del via»).
- **SQL:** le 24 migrazioni, una per run, tutte HTTP 201 (run da 49453255277 a 49454355559). Controllo dopo (query 3 di `US_CONTROLLI_1_7_0.sql`): tabelle e colonne nuove presenti, cron `us-character-season-tidy` attivo, Plus spento (`plus_on_sale_android`, `plus_on_sale_ios`, `plus_quotas_on` false), `richiami` acceso, `frame_chrome` col testo nuovo, esportazione col calendario e non eseguibile dagli utenti.
- **Edge:** le 16 funzioni in due run (49454461652, 49454571941), tutte attive e aggiornate. `plus-webhook` non pubblicata.
- **Web:** Cloudflare Pages del progetto `us` in pausa durante SQL ed Edge. Riattivata la spunta, la pubblicazione saltata di `1e1b11b7` non riparte da sola: rilanciata con l'API di Cloudflare (retry del deployment `8015d6af` → `bbc3e2cd`). `app.uscouple.app` serve `us-rilascio-20261215-111`, nessun errore in console.
- **Store:** AAB 1.7.0 versionCode **501324** nel test interno di Play (run 49454690779); TestFlight 1.7.0 build **501329** (run 49454695113: il Mac è partito 5 minuti dopo, quindi i numeri di build sono diversi; la versione è la stessa).
- **Staging:** il ramo `mission/us-store-s3-1-public-auth-staging-20261011` portato a `1e1b11b7` (avanzamento semplice): staging = main.
- **Resta al founder:** promuovere la 1.7.0 nel test chiuso di Play e ai tester esterni di TestFlight; la capacità Time Sensitive per Trovami su iPhone.

**Come è stata preparata:** ramo `release/1.7.0` da `claude/mappa-ricordi` (`16f87b48`), che contiene `main` (`5c927d8e`, la 1.6.0), tutto il ramo di staging (`mission/us-store-s3-1-public-auth-staging-20261011`, `5b8596e7`, PR fino alla #363) e i rami della 1.7.0 provati con gli APK di staging (`claude/costellazione`, `claude/richiami-us` e i successivi). Nessun conflitto: `main` è un antenato. Il 15/12 il founder ha detto «perfetto! siamo pronti per produzione» dopo l'APK 1797290467. Niente ancora in produzione: SQL, funzioni, sito, AAB e TestFlight aspettano il suo via, un passo alla volta.

**Staging prima:** l'ultima migrazione, `20261214150000_controllo_1_7_0`, applicata su US-STAGING il 15/12 (run 49420895438, HTTP 201) e controllata in sola lettura: testo nuovo di `frame_chrome`, esportazione con `phone_calendar_events` e `plus_entitlements`, `s32_export_user_data` non eseguibile da `authenticated`. Le altre 23 erano già su US-STAGING.

### Novità per Play (1.7.0)

**Italiano (it-IT):**
I personaggi diventano avatar: tocca il tuo in alto per cambiare faccia, capelli e colori. Trovami: tieni premuto il cuore e il telefono della tua persona vibra finché le vostre dita non si trovano. In Lasciato per te arriva la Capsula del tempo, che si apre il giorno che scegliete. Scorri tra Oggi, Noi, Ricordi e Gioca. In Noi c'è anche il calendario del telefono. E poi Preferiti, widget nuovi, logo e apertura nuovi.

**English (en-US):**
Characters become avatars: tap yours at the top to change face, hair and colours. Find me: hold the heart and your person's phone vibrates until your fingers meet. Left for you gets the Time capsule, which opens on the day you pick. Swipe between Today, Us, Memories and Play. Us now shows your phone's calendar too. Plus Favourites, new widgets, a new logo and a new opening.

### Novità in app (id `1.7.0`)

Titolo «US si è aggiornata». Escono dopo l'apertura e solo quando davanti non c'è altro: accesso, primo avvio del telefono, giro, intro, editor dell'avatar o un altro foglio. Correzione del 15/12 notte: la CI aveva trovato le Novità sopra «Entra in US» su un telefono nuovo, e chi rientra con la 1.7.0 vede prima l'editor dell'avatar. Voci già in `app.js` (`US_WHATS_NEW`), inglese in `i18n-en.js`:
- I personaggi sono diventati avatar: tocca il tuo in alto per cambiare faccia, capelli e colori.
- Trovami: tieni premuto il cuore e il telefono della tua persona vibra finché le vostre dita non si trovano.
- In Lasciato per te c'è «Da aprire il…»: una capsula che si apre alle 9 del giorno che scegli.
- Scorri di lato tra Oggi, Noi, Ricordi e Gioca; in Ricordi pizzica le foto per vederle mese per mese.

### Ordine in produzione

Vincolo: i workflow «Supabase SQL (manual)» ed «Supabase Edge deploy (manual)» in production accettano solo `ref` = `main`, avviati da `main`. Quindi il codice va su `main` **prima** di SQL ed Edge, e l'app web non deve uscire prima del server.

0. **Controlli in sola lettura (fatti il 15/12, vedi sotto)** e via del founder a ogni passo.
1. **Cloudflare Pages, progetto `us`** (la web app su `app.uscouple.app`): il founder sospende le pubblicazioni automatiche della produzione (Impostazioni › Build › Production deployments). Il sito vetrina su `www.uscouple.app` è il progetto `us-sito`, pubblicato a mano: non cambia.
2. **Build id:** `us-rilascio-20261215-111` (15/12).
3. **Merge su `main`** di `release/1.7.0` (PR, CI verde).
4. **24 migrazioni, una per run**, in quest'ordine, workflow «Supabase SQL (manual)», target production, ref `main`, conferma PRODUZIONE:
   1. `20261202114552_giro_problemi_server`
   2. `20261202120823_plus_limiti_v1` (crea gli interruttori `plus_on_sale_android`, `plus_on_sale_ios`, `plus_quotas_on`, tutti spenti, e toglie il vecchio `plus_on_sale`, oggi spento: **US Plus resta fuori vendita**, le quote non partono)
   3. `20261202124251_plus_quote_nuove`
   4. `20261202130503_plus_archivio_domande`
   5. `20261202140725_plus_acquisti`
   6. `20261202153759_natale_stagioni` (si ferma da sola se sei funzioni non sono le versioni controllate: in produzione lo sono tutte e sei, md5 letti il 15/12)
   7. `20261202153802_contenuti_natale`
   8. `20261202153806_guardaroba_natale` (cron `us-character-season-tidy`; controllo md5 su `character_unlocks` e `set_my_character_look`: giusti)
   9. `20261202165602_pacchetto_del_mese` (controllo md5 su `get_plus_preview_v1`: giusto; le altre tre arrivano dalla 6)
   10. `20261202165606_contenuti_buon_anno_nuovo`
   11. `20261202170607_feste_stemmi`
   12. `20261203020000_correzioni_domande`
   13. `20261203025438_widget_tempo_reale` (crea `widget_board_state`; non rilanciabile, ma in produzione la tabella non c'è)
   14. `20261203033331_lavagna_penne`
   15. `20261206120000_gioca_categorie_plus`
   16. `20261207120000_ricordi_preferiti`
   17. `20261207164740_calendario_telefono`
   18. `20261211183252_avatar_profilo`
   19. `20261213180000_capsula_del_tempo`
   20. `20261213200000_trovami_muto`
   21. `20261213220000_testi_premi_rifatti`
   22. `20261214090000_punti_data_vera`
   23. `20261214110000_richiami_us` (accende `app_flags.richiami`: US vi ricorda all'ora di ciascuno, una notifica al giorno al massimo; si spegne con `update public.app_flags set enabled = false where key = 'richiami'`)
   24. `20261214150000_controllo_1_7_0`
   Nessuna cancella funzioni o fa partire cron che chiamano le Edge, quindi le Edge vanno tutte dopo.
5. **16 funzioni Edge, in due run** (il workflow ne accetta al massimo 10), workflow «Supabase Edge deploy (manual)», ref `main`, PRODUZIONE. Sono tutte quelle il cui codice, o un file di `_shared` che importano anche di seconda mano, è cambiato dalla 1.6.0:
   - run A: `send-web-push` `left-for-you-push-worker` `us-ricorda-push-worker` `invite-reminder-job` `widget-think-send` `widget-board-publish` `widget-board-read` `delete-account` `leave-couple` `account-deletion-worker`
   - run B: `export-my-data` `calendar-reminders-worker` `daily-question-push-worker` `game-v2-push` `game-v2-push-worker` `monthiversary-job`
   - `widget-board-publish` e `widget-board-read` sono nuove e usano solo `SUPABASE_URL`.
   - **Fuori:** `s3-staging-send-web-push` (solo staging), `weekly-challenge-job` (cancellata con la 1.6.0), `plus-webhook` (gli acquisti di US Plus partono a gennaio con la 1.7.1: proposta di non pubblicarla ora, da confermare col founder).
6. **Cloudflare:** il founder riattiva le pubblicazioni del progetto `us`; si controlla che `app.uscouple.app` serva `us-rilascio-20261215-111`, con le Novità 1.7.0 e nessun errore in console.
7. **AAB 1.7.0** nel test interno di Play e **TestFlight 1.7.0**, stessa versione e stesso numero di build, da `main`.
8. **Staging uguale a main:** il ramo di staging riparte da `main`.

### Controlli in sola lettura sulla produzione (15/12)

Le query sono in `docs/store/US_CONTROLLI_1_7_0.sql`.
- Nessuna delle 24 migrazioni è già in produzione: `widget_board_state`, `phone_calendar_events`, `private.content_packs`, `profiles.character_avatar`, `plus_entitlements.sandbox`, `private.plus_sale()`, `private.season_open()` e il cron `us-character-season-tidy` non ci sono.
- Interruttori di Plus: solo `plus_on_sale`, spento.
- Le nove funzioni controllate con md5 dalle migrazioni 6, 8 e 9 sono le versioni attese.
- 11 coppie in produzione.

### Da sapere prima del via

- **iPhone, Trovami:** la capacità «Time Sensitive Notifications» sull'App ID `app.uscouple` non è ancora accesa e l'entitlement non c'è. TestFlight parte lo stesso; l'avviso di Trovami arriva come una notifica normale e non passa attraverso la modalità Full immersion. Per accenderla serve il founder sul portale Apple, poi un ritocco del progetto.
- **Web app:** chi aveva le notifiche web su `www` deve riattivarle su `app.uscouple.app` (cambio di dominio del 02/12).
- **Test resi stabili il 15/12 notte:** `avatar-vivi-riposo-browser` cadeva sulla CI due volte su tre. Non era una gara dell'app: a mezzogiorno US vi ricorda parla dall'isola appena dopo l'avvio e la tiene aperta ~9 s, e su una macchina lenta le due teste diventano vive lì dentro, come devono, prima che il test chiuda la lunetta. Riprodotto con la CPU rallentata 4×; il test ora tiene zitto US vi ricorda (`ricordaHour: 23`). `intro-personaggio` (giro di Gioca) e `us-v6-daily-reveal` (tastiera iOS) sono caduti una volta sola ciascuno: tempi della CI, verdi in locale. `apertura-accoglie` (Riduci movimento) ha il tetto allargato da 1,2 a 1,6 s: il minimo di 0,9 s resta, la CI lenta aveva dato 1279 ms.
- **Dopo l'uscita:** `docs/CURRENT_STATE.md` e questa nota da chiudere; staging da riportare uguale a main.

## Le voci della 1.7.0 (raccolte su staging dal 29/11 al 15/12)

### Il logo nuovo come icona di US (1.7.0, 14/12 sera)

- L'icona di sempre diventa il logo nuovo del founder: U e S bianche con la stellina su una sfumatura rosa-viola. Cambia su Android (launcher, anche tondo, e le icone dei telefoni vecchi), iPhone (AppIcon), splash di Android e schermata d'avvio dell'iPhone, animazione d'apertura dell'app, icone web (icon-512, icon-192, apple-touch-icon, favicon), logo del sito e casella «US» nella collezione delle icone.
- Restano come prima: le icone sbloccabili (Notte, Oro, Neon), la lunetta, l'icona delle notifiche e i loghi dentro l'app.
- Da dove viene: due strati approvati, `us-launcher-background-v3.png` e `us-launcher-symbol-v3.png` (in `assets/source/brand/app-icon/`), e lo script `scripts/build-app-icon-v3.py` che scrive tutti i file e il loro manifest. L'iPhone usa gli stessi strati (`scripts/build-ios-brand-assets.py`). Su Android le lettere sono al 92% perché i launcher tondi non taglino la stellina.
- Per la produzione: niente migrazioni né Edge. Basta l'APK/AAB e la build iOS. Sul sito il logo cambia al prossimo deploy del sito.

### L'apertura col colore del logo (1.7.0, 14/12 sera)

**Fonte:** founder, 14/12/2026 («una diffusione di colore oltre il tutto», «non deve entrare proprio l'icona», «un cerchio che cresce nel centro … un po' più dissolvenza», «Lascio le stelline, ma piano»). Prototipo approvato: «L'apertura di US col logo nuovo» (v4). Ramo `claude/widget-preview-functionality-c89010`. Nessun SQL, nessuna Edge Function.

- **Schermata d'avvio (Android e iPhone):** solo le lettere bianche U S con la stellina sul fondo scuro, senza il quadrato colorato. L'animazione parte da lì, stesse lettere nello stesso punto.
- **L'animazione** (solo all'avvio a freddo dell'app installata, come prima): le lettere fanno un piccolo rimbalzo; il colore del logo (rosa-corallo in basso a sinistra, viola in alto a destra) cresce dal centro come un cerchio dal bordo sfumato fino a riempire lo schermo; dieci stelline escono piano dal centro e svaniscono; scendono i due avatar col cuore bianco e il saluto col nome; quando l'app è pronta gli avatar volano nell'isola e il colore si richiude verso il centro, sfumato anche lui, scoprendo Oggi.
- **Tempi:** almeno 2,3 s (prima 1,4 s) perché colore, avatar e saluto si vedano interi; al massimo 3,2 s come prima. «Un attimo, vi preparo la giornata» arriva a 2,7 s. Con «Riduci movimento»: come prima, solo il saluto e una dissolvenza.
- **Leggera sul telefono** (founder, 14/12, dopo l'APK 1797282461: «alcune volte si apre, altre volte non lo fa, altre volte lagga»). La prima versione ridisegnava a ogni fotogramma una maschera grande quanto lo schermo e faceva partire il colore con un timer: con l'app che carica, il telefono scattava e a volte il colore non arrivava. Ora il cerchio sfumato si disegna una volta sola e poi cambia solo scala e trasparenza, e parte dall'animazione stessa, senza timer. Le stelline passano da 10 a 6. Nel browser con la CPU rallentata 6 volte l'apertura gira tutta.
- **Semplificata** (founder, 14/12, sull'APK 1797285229: «possibile che è rimasta UGUALE?»). Il cerchio da solo non bastava: durante l'apertura l'app carica i suoi file e tiene il telefono occupato a blocchi fino a mezzo secondo. Ora gli avatar sono immagini disegnate una volta (prima erano disegni pesanti ridisegnati mentre cambiavano grandezza). Volano sempre nella lunetta chiusa: l'isola non si apre più per loro, basta una misura. Tolti lo zoom dell'app da dietro e il battito di ciglia. Col telefono lento simulato (CPU ×6) il telefono disegna 39 fotogrammi invece di 25.
- **Ritocchi del 14/12 sera** (founder, sull'APK 1797286539: «non è ancora fluidissima proprio nell'inizio», «se gli avatar vanno nella lunetta, il cerchio si deve chiudere nella lunetta»):
  - il cerchio di colore è un'immagine di 256 px disegnata una volta e ingrandita: niente più cerchio grande quanto lo schermo da dipingere;
  - gli avatar dell'apertura sono PNG che l'app prepara quando è ferma (`us:launch-duo-png:v1`, cancellata all'uscita dall'account e quando cambia la coppia); senza PNG si usano i disegni;
  - le lettere misurano 120 px, come nella schermata d'avvio di Android, per non fare un piccolo salto;
  - alla fine il colore si stringe e scivola verso la lunetta, insieme ai due.
- **La lunetta toccata a mano:**
  - **avatar stabili:** prima, a ogni apertura e chiusura, la testa viva veniva ricostruita da capo quando cambiava espressione (si vedeva il disegno, poi la testa nuova). Ora resta la stessa testa e cambia solo la faccia (`avatar-vivo.js`);
  - **tocco altrove:** con la lunetta aperta, un tocco in qualsiasi altro punto la richiude («qualsiasi altra parte dove tocco si chiude»). Toccare la lunetta aperta porta ancora nel vostro angolo.
- **Quando si vede:** solo quando l'app parte da chiusa. Se Android l'ha tenuta in memoria, US riapre dove eri, senza animazione: è voluto.
- **Chiusa o ancora in background** (15/12, founder sull'APK 1797288347: «a volte si vede, altre volte non si vede l'apertura»; la regola: «se l'applicazione è ancora in background si riapre e basta, se l'applicazione viene chiusa invece si deve rifare lo splash screen»):
  - **la causa:** dal 13/12 un caricamento entro 30 minuti dall'ultima uscita valeva come rientro. Quindi chiudere US dalle app recenti e riaprirla subito non faceva mai l'apertura;
  - **ora su Android** lo dice il telefono, prima che la pagina parta. Se Android le ridà lo stato salvato (app ancora nelle recenti, chiusa dal telefono mentre eri altrove), è un rientro senza apertura, a qualsiasi ora. Se parte da zero (tolta dalle recenti, chiusa con Indietro), è un'apertura e si parte da Oggi. Il pezzo nativo: `UsActivity` → `UsSplashThemePlugin.noteLaunch`, che scrive `window.UsLaunchKind` con `addDocumentStartJavaScript`;
  - **senza quella parola** (iPhone, browser, ricarica dentro l'app) resta la regola dei 30 minuti.
- **Il volo sempre uguale:** se l'app ci metteva più di 3,2 s, la lunetta non era ancora comparsa e gli omini sparivano con una dissolvenza invece di volare. Ora volano al suo posto, il centro della barra in alto.
- **Uscita più fluida:**
  - gli omini partono in un momento calmo, cioè dopo tre fotogrammi puntuali di fila, al massimo 600 ms dopo che l'app è pronta. Intanto continuano a respirare: prima il respiro si fermava di colpo con un piccolo salto;
  - Play Us e le foto PNG dell'apertura partono solo dopo l'apertura (`UsAppReady.whenShown`).
- **Tempi d'apertura** (Profilo, 7 tocchi sulla versione): per ogni avvio dice anche «chiusa e riaperta» o «ripresa dalle recenti», se l'apertura ha fatto il volo, e lo scatto più lungo durante il volo.
- **I due finiscono sempre nella lunetta** (founder, 14/12: «devono andare dentro la lunetta»). Prima, se l'isola non si poteva aprire (un foglio sopra, come le Novità dopo l'aggiornamento, o la coppia ancora da caricare), il volo saltava e sparivano col colore. Ora in quel caso volano nella lunetta chiusa, rimpiccioliscono e ci entrano, e lei fa un piccolo sobbalzo. Solo se la lunetta non c'è proprio resta la dissolvenza.
- **File:** `index.html` (`#usLaunchIntro`), `scripts/build-app-icon-v3.py` (splash a sole lettere e `assets/derived/brand/us-launch-letters-v3.png`, 57 KB, tenuta nella cache dell'app in `service-worker.js`), immagini della splash Android e iPhone.
- **Prove:** `tests/apertura-accoglie.test.js` 6/6 nel browser vero, test delle icone e della splash; foto dei momenti dell'animazione.

### Controllo dell'Indietro e della creazione dell'account (14/12 sera)

**Fonte:** founder, 14/12/2026 («controlla bene tutti quanti gli swipe e … i torni indietro», «vedere anche tutta la creazione … con tutti gli avatar nuovi», «Crescete insieme … 2 foto dietro alla coppia che non hanno senso»). Ramo `claude/widget-preview-functionality-c89010`. Nessun SQL, nessuna Edge Function.

**Come si è controllato:** un giro automatico nel browser col finto Supabase tocca ogni pulsante delle cinque pagine (e dentro ogni foglio che si apre) e preme Indietro, la stessa chiamata del tasto Indietro di Android e dello swipe dal bordo di iPhone (`UsNavigation.handleNativeBack`); poi la creazione dell'account in due telefoni, passo per passo, con le foto.

**Indietro (Android) e swipe dal bordo (iPhone):**
- La Conferma (es. «Attivare la posizione?», «Eliminare?»): Indietro è «Annulla». Prima chiudeva il foglio sotto lasciando la Conferma a galla, o cambiava pagina / usciva da US.
- Play Us: Indietro lo chiude come la sua X (la partita resta da riprendere con «Rientra»). Prima portava alla pagina prima o fuori da US con Play Us ancora sopra.
- L'intro: Indietro la chiude come Esc, invece di uscire da US; l'editor dell'avatar aperto dall'intro si chiude per primo.
- La lavagna: Indietro chiude prima la scelta del colore, poi la lavagna (prima chiudeva tutto).
- La creazione dell'account: Indietro è il pulsante «Indietro» del passo (registrazione, verifica email, password dimenticata, condizioni di Google, Voi, Crea, Entra col codice); dal primo passo esce da US come prima.

**Creazione dell'account:**
- Un account appena creato o appena entrato col codice, che non aveva ancora composto l'avatar, vedeva «Il tuo personaggio è diventato un avatar» (il foglio per chi aveva già i personaggi), aperto sopra «Chi sei in US?» della preparazione, che restava bloccata. Ora quel foglio non esiste per gli account nuovi e non si apre mai sopra la creazione o la preparazione.
- L'intro, passo dei gesti: tolto il fumetto dell'altra persona («Così ritrovi tutto.») che copriva «Scorri tra le schede».
- Giro iniziale, «Crescete insieme»: al posto delle due foto (mare al tramonto e fiori) due premi veri di Oggi da sbloccare, col lucchetto: il tema Stagioni (il ramo di ciliegio in fiore, livello 18) e l'effetto Foglie (livello 16). Prima prova con «Chiaro di luna» e «Aurora» scartata dal founder: non ci sono più in US.
- Tutto il resto visto con le foto: giro, accesso, registrazione, Tu (nome lungo), Voi, Crea, Entra, Chi sei in US con l'editor dell'avatar (Lui/Lei), codice, preparazione dei due telefoni, intro: solo avatar, nessun personaggio vecchio.

**Sito www.uscouple.app con gli avatar** (founder: «non ci sono più i personaggini»): la scia col mouse (o col tocco) usa gli avatar nuovi, non i personaggi vecchi; nei tasti degli store i loghi ufficiali (la mela di Apple, il triangolo a quattro colori di Google Play) al posto delle icone disegnate a mano. Una prima versione senza scia era un malinteso (founder: «non funzionano le immagini… quelle del mouse»), tolta. **Online** dal 14/12 sera sul progetto Pages `us-sito`.

**Widget iPhone:** nel Ti penso 4x2 «oggi 12 tra voi» va su una riga sua (unito a «Innamorata · da 1 ora» veniva tagliato coi puntini).

### Ripassata dei widget, Android e iPhone (14/12)

**Fonte:** founder, 14/12/2026 («le anteprime dei personaggini dobbiamo toglierle, ormai solamente avatar», «mi dice tocca ancora, ma non cambia niente»). Tavola approvata: https://claude.ai/artifact/L2zSBMXUVhYHJ6FEbdPQTh (Ti penso «B, il suo avatar», ritocco degli altri otto, regola dei nomi, blocca schermo di iPhone). **Stato:** ramo `claude/widget-preview-functionality-c89010`, spinto su `claude/mappa-ricordi`; APK di staging 1797269278 (run 49347912624); lo Swift compila nella CI di iOS (run 49347904561: 198 controlli, galleria iPhone di 94 immagini). Manca la build TestFlight. Nessun SQL, nessuna Edge Function, nessun dato nuovo.

**Ti penso (Android e iPhone):**
- Corretto il conto dei tocchi su Android: prima ogni tocco era una trasmissione tenuta aperta fino all'invio, Android le consegna una alla volta e i tocchi non si sommavano mai (partiva una fila di «×1», o niente). Ora ogni tocco è contato subito e parte un solo Ti penso con tutti i tocchi 2 secondi dopo l'ultimo.
- Disegno nuovo: il widget è l'avatar della persona a cui pensi, con la faccia del momento e come sta sotto il nome («Pensa a» / «Bea» / «Felice · da 1 ora»). Il cuore dai due colori sta nell'angolo e conta: «×7» dentro mentre tocchi («Tocca ancora», «parte quando ti fermi»), poi la spunta e «Inviato ×7». Quando ti pensa lei: il suo avatar innamorato, «5 min fa», il nome, «ti ha pensato 5 volte». Il 4x2 aggiunge «oggi 12 tra voi».
- Se l'invio non parte lo dice («Non è partito, riprova», «tocca per riprovare»).

**Gli altri otto widget (ritocco, stessa struttura):**
- Avatar veri ovunque, mai più i vecchi personaggi. Finché l'app non ha disegnato l'avatar della persona, quello di partenza di US con la stessa faccia.
- Un filo dei due colori sulla carta al posto del nero piatto (il colore di ciascuno dal suo lato).
- Si vede sempre chi dei due: avatar di chi ha scritto sul post-it, di chi ha disegnato sulla lavagna, di chi ha lasciato la busta; voi due anche sul 2x2 di Foto e noi e di Ricordi.
- Distanza e batteria: la batteria è un'etichetta nell'angolo, il nome ha tutta la riga; nel 4x2 un cuoricino sul filo tra voi.
- Il tasto dei widget è a tinta unita (il tuo colore di notte): la sfumatura rosa-lilla resta solo sul cuore del Ti penso.

**Regola dei nomi (Alessandra, Giampiero, Massimiliano):** il nome non viene mai accorciato a un soprannome. Sta su una riga sua e il resto della frase va sopra o sotto («Bea» / «ti ha lasciato una foto»; «Bea ha risposto.» / «Tocca a te»); se è lungo si rimpicciolisce un poco e solo il nome può finire con «…».

**Anteprime nell'elenco dei widget:**
- Android: le diciotto immagini (chiaro e scuro) sono ridisegnate dai widget veri con gli avatar di partenza. Da Android 15 l'elenco mostra i widget della coppia coi suoi avatar (ridisegnati al più ogni sei ore, tolti all'uscita dall'account).
- iPhone: la coppia di esempio usa gli avatar di partenza, non più palla e quadrato.
- Impostazioni › Widget: la miniatura del Ti penso col disegno nuovo.

**iPhone, blocca schermo e Controllo:** sulla Home gli stessi widget di Android. Sul blocca schermo, a un colore solo: tondi (cuore, «×7» mentre tocchi, il suo avatar quando ti pensa, Come sta, busta, «195 giorni»), rettangolari (Distanza e batteria e Come stai col suo avatar in grigio, La domanda di oggi su tre righe, Lasciato per te col nome su una riga sua), in linea sopra l'ora («Bea ti pensa · 5 min fa», «Bea ti ha lasciato una foto», «195 giorni insieme»). Il Controllo «Ti penso» di iOS 18 resta.

**Nell'app:** gli avatar passati ai widget sono più nitidi (288 px invece di 192).

**Controlli:** galleria Android disegnata sul PC dai widget veri (90 immagini: stati del cuore, giorno e notte, nomi lunghi, anteprime); test del plugin e `npm test` verdi. Lo Swift non si compila qui: lo compila la CI di iOS al push, che disegna anche la galleria iPhone.

**Da provare sui telefoni:**
- Android: toccare il cuore 5–10 volte di fila e vedere che all'altro arriva un solo Ti penso «×N»; i nove widget in chiaro e scuro; l'elenco dei widget (anteprime senza personaggi vecchi).
- iPhone (Bea): gli stessi widget sulla Home; il blocca schermo; il Ti penso toccato più volte di fila. Dubbio aperto: su iPhone ogni tocco è un'azione che aspetta 2 secondi; se iOS le esegue una alla volta arriverebbe una fila di «×1» come succedeva su Android. Va visto dal vero.

### Controllo finale della 1.7.0 (14/12)

**Stato:** ramo `claude/costellazione`, commit locali. Controllo con cinque revisori (testi IT, testi EN, bug dell'app, server, nativo) prima dell'APK finale.

**App:**
- Il tasto Indietro di Android chiude Trovami, l'editor dell'avatar, lo stemma delle feste e l'Anno di Noi invece di uscire da US.
- «Scorri tra le schede» non parte sotto Trovami, l'editor, l'intro e Play Us; la direzione del gesto si decide dopo 10 px (prima bastava 1 px e lo scorrimento in giù spostava la pagina, soprattutto su iPhone).
- Trovami: chi chiude non riceve più il banner dal dito dell'altro; tornando in US lo dice di nuovo; banner e pagina toccabili anche sopra un modale.
- La capsula lasciata a metà non sigilla il messaggio dopo.
- Testi: «della tua persona»/«alla tua persona» quando manca il nome (app, notifiche server e Android), «al lavoro», «Impegno», «creami», «SUL VISO E AL COLLO», Sotto le stelle oltre 30 giorni, Trovami tra le cose gratis; traduzioni inglesi mancanti e ritocchi.

**Server:** migrazione `20261214150000_controllo_1_7_0.sql` (da applicare su US-STAGING e poi in produzione dopo le altre 23): testo del premio del livello 24 rifatto; l'export dei dati (`s32_export_user_data`) porta anche il calendario del telefono, lo stato US Plus e l'aspetto dell'avatar. L'export dell'utente (`export-my-data`) porta anche l'interruttore «Consigli di US»: ripubblicare `export-my-data`.

**Ordine in produzione:** prima tutte le migrazioni (24), poi le Edge (send-web-push, left-for-you-push-worker, us-ricorda-push-worker, invite-reminder-job, widget-think-send, widget-board-publish, widget-board-read, delete-account, leave-couple, account-deletion-worker, export-my-data; consigliate le altre che usano il trasporto push). `plus-webhook` resta fuori finché Plus è spento. Prima del push leggere in produzione l'md5 delle funzioni che cinque migrazioni controllano (natale_stagioni, guardaroba_natale, pacchetto_del_mese, feste_stemmi, gioca_categorie_plus).

**Store:** dichiarare in Play il calendario (eventi del calendario, condivisi col partner, facoltativo) e scriverlo chiaro nelle etichette Apple; note «Novità» 1.7.0 IT/EN ancora da scrivere.

### Sotto le stelle diventa la vostra costellazione (1.7.0, 14/12)

**Stato:** ramo `claude/costellazione`, commit locale. Solo app: niente SQL, niente Edge. Tavola «Sotto le stelle, premium» (artifact da4d423c), scelta la B il 14/12.

**Cosa cambia:** il premio del livello 24 non è più una card col cielo, la luna e la collina: il conto sta direttamente sulla foto di Oggi. Sopra il numero c'è la costellazione della coppia: una stella per ogni anno insieme (dall'anno d'inizio a quest'anno) o, nel conto alla rovescia, una per ogni giorno che manca (fino a 30). La forma nasce dalle date della coppia e resta sempre la stessa. Il filo d'oro si disegna e il numero d'oro brilla una volta sola quando si apre Oggi, poi tutto sta fermo (niente animazioni continue). Nuova descrizione del tema in IT/EN.

### I richiami di US: US vi ricorda all'ora di ciascuno (1.7.0, 14/12)

**Stato:** ramo `claude/richiami-us` (commit `a960ce72`, anche su `claude/mappa-ricordi`); migrazione `20261214110000_richiami_us` applicata su US-STAGING il 14/12 con la run 49174508651 e controllata con una lettura (tabelle, funzioni, flag acceso, colonna `consigli`, export; `us_richiami_due_v1(21)` gira senza errori); Edge `us-ricorda-push-worker` pubblicata su staging con la run 49174511771; APK di staging 1797202072 (run 49174514904). In produzione ancora niente. Grill D1–D12 e tavola dei testi approvati il 14/12.

**Cosa cambia:**
- **L'app segna quando la apri** (`note_app_open_v1`, a ogni ritorno in primo piano, al massimo una ogni 20 minuti): solo giorno e ora, tenuti 60 giorni, nell'export dei dati, cancellati con l'account. Privacy IT/EN, etichette Apple e dichiarazioni Play aggiornate (14 dicembre 2026).
- **L'ora solita:** l'ora di Roma in cui apri più spesso negli ultimi 14 giorni, tra le 9 e le 21; con meno di 5 aperture le 18.
- **Ogni ora dalle 9 alle 21** il lavoro di US vi ricorda (`us_richiami_due_v1`) scrive a chi è arrivato alla sua ora e oggi non ha ancora avuto il suo avviso: prima una data vera (compleanno, anniversario, un anno fa), poi, solo se oggi non ha aperto US, un richiamo: «non apri da un po'» (2 giorni: la risposta della tua persona, una sua foto, un suo post-it, la domanda di oggi), «ricordi fermi» (10 giorni senza un ricordo, al massimo ogni 10 giorni), «mai provato» (dopo 7 giorni: Trovami, Capsula, Play Us, Lasciato per te, ognuno una volta sola). Sempre uno al giorno in tutto, la stessa chiave `us-ricorda:<persona>:<giorno>`. Chi è al lavoro o sui libri riceve all'ora dopo.
- **Rallenta se li ignori:** dopo 3 richiami senza aprire, uno ogni 3 giorni; dopo 7, uno a settimana; un'apertura azzera.
- **Interruttore «Consigli di US»** in Impostazioni › Notifiche (acceso), solo per i richiami. Lato server il flag `app_flags.richiami` li spegne tutti senza deploy.
- **Le app 1.6** non mandano aperture: per loro resta tutto com'è (10 e 18).
- I testi usano il nome della persona dal profilo, mai nomi scritti a mano; in inglese per chi ha l'app in inglese.
- **Android** riceve solo il tipo e il numero di giorni (FCM v2, niente testi privati): il telefono scrive le frasi della tavola che reggono col nome e i giorni (nove tipi `richiamo_*` in `UsPushNotices.java`). Data, posto e domanda di oggi li vedono solo iPhone e web. Serve un APK nuovo; le app vecchie mostrerebbero la frase generica, ma non mandano aperture e quindi non ricevono richiami.

**Per provarlo su staging a mano:** `{"force":"richiami","hour":21}` al worker con la chiave del cron.

### Ricognizione prima dell'uscita: punti, testi, avatar (14/12)

- **Punti col giorno vero** (migrazione `20261214090000_punti_data_vera`, applicata su US-STAGING il 14/12 con la run 49170090859 dal commit `5acadbfd` e controllata con una lettura; in produzione ancora no): chi è collegato poteva scrivere `created_at` di Ti penso e Ricordi, e ogni data inventata era un giorno nuovo con punti (40 Ti penso retrodatati = +120, 20 ricordi = +200, Ritmo falso). Ora per chi è collegato `created_at` è sempre l'ora del server (trigger `created_at_now` su `shared_messages` e `moments`); il giorno del ricordo (`moment_date`) resta libero. Nella stessa migrazione: i 60 punti di un evento annuale solo se pianificato da almeno 7 giorni (prima: creato ieri per domani = 60 ogni giorno).
- **Il momento del nuovo livello** diceva «Il prossimo arriva a 2.400 punti» al livello 23 (i punti del solo livello): ora dice il totale dove comincia il livello dopo.
- **Guardaroba**: salendo di livello con l'angolo aperto gli oggetti nuovi restavano chiusi fino alla riapertura; ora l'app richiede gli sblocchi al server quando cambia il livello.
- **Occhiali sulle teste vive**: più attaccati al viso (si piegavano e scivolavano girando la testa); le teste salvate si ricostruiscono da sole (pacchetti v5).

### Correzioni della prova 1.7.0 (13/12 sera)

**Stato:** ramo `claude/prova-1-7-0-unione`, commit locali da `99c4798a` a `2a5a1554`; non sono nell'APK 1797182153. Solo app: niente SQL, niente Edge.

**Cosa cambia:**
- **Il tuo avatar aperto dall'angolo:** prima non rispondeva a nessun tocco, perché la finestra dell'angolo rendeva inerte tutto il resto. Ora l'editor è una finestra sua, in cima alle altre.
- **La testa viva nell'editor:** mentre scegli resta il disegno leggero, che segue il dito e annuisce. Quando ti fermi per 2 secondi diventa la testa viva (animata), e torna disegno alla scelta successiva. Con «riduci movimento» resta il disegno.
- **L'intro in Gioca scorre:** a ogni tappa la pagina porta la cosa illuminata al centro dello schermo (le cose alte in cima), il buco e il fumetto la seguono, e alla fine torna dov'eri.
- **Il momento «Livello N»:** i due avatar sono più in alto e i capelli lunghi non coprono più la scritta.
- **Il conto dei giorni e i countdown, rifatti** (tavola https://claude.ai/artifact/3LVx2E7gnNMxPK9kHQNYPF approvata il 13/12): i sei stili ridisegnati, ognuno largo uguale, col nome intero e la data, in quattro momenti: «Insieme da» coi vostri due nomi, i giorni, l'ultimo giorno con l'ora (orologio), il giorno stesso «Ci siamo». Editoriale, Partenze (tabellone con le palette), Vetro (lastra larga), Post-it (livello 5, voi due nell'angolo), Biglietto (livello 15, voi due sul tagliando, timbro «Oggi»). **Il Filo rosso esce:** al livello 24 c'è «Sotto le stelle» (cielo notturno, numero d'oro, voi due sulla collina, stella cadente, bacio il giorno stesso). L'id resta `chrome`: chi l'aveva scelto lo vede cambiare da solo, nessun SQL. La scrittura a mano del Post-it usa il Fraunces corsivo (niente caratteri nuovi da scaricare).
- **Stagioni e Ricordi in volo, rifatti** (tavola https://claude.ai/artifact/T7yRGNkDztW23o8411iu8N approvata il 13/12): Stagioni è lo stesso ramo di ciliegio tutto l'anno, dal bordo destro: in fiore, con le ciliegie, con le foglie rosse e oro, nudo con la neve. Intorno ci sono pochi petali, lucciole, foglie o fiocchi fermi nell'aria, due o tre posati sul bordo della domanda di oggi, e la luce della stagione dai bordi. La foto non ha più il filtro seppia; via sole, mare, castagne e la fascia in basso. Ricordi in volo: due polaroid da 64 px, con la data scritta a mano e il nastro di chi le ha aggiunte, salgono piano ai lati del conto e a ogni giro arriva il ricordo dopo; una sola sui telefoni modesti.
- **Testi dei premi** (migrazione `20261213220000_testi_premi_rifatti`, solo titoli e descrizioni): «Countdown Sotto le stelle» al posto di «Countdown Filo rosso», e le descrizioni nuove di Stagioni e Ricordi in volo. Applicata su US-STAGING il 13/12 (run 49163138967, dal commit `c47fc895`, controllata con una lettura); in produzione ancora no.
- **La filigrana «us» dietro le pagine** (tavola https://claude.ai/artifact/WKLmzmmyqLHEHiH4XZaGqr, variante C scelta il 13/12): su Noi, Ricordi, Gioca e Profilo il monogramma «us» enorme, solo contorno, tagliato dal bordo destro, e la stellina di US nel colore di chi guarda. Non c'è su Oggi. La lucina in alto resta. Di giorno il body è trasparente, così la filigrana si vede.
- **Editor del countdown**: cambiando stile l'anteprima si ridisegna; prima cambiava solo l'attributo e mostrava il disegno dello stile di prima.

**Da provare sui telefoni:** l'editor aperto dall'angolo; la testa viva quando ti fermi, anche su un telefono lento; il giro di Gioca su un telefono piccolo; il «Livello N» (il founder ci aveva visto ancora i personaggi vecchi, sul browser ci sono gli avatar: da riguardare nell'APK nuovo).

**Server staging (13/12):** la migrazione `20261213200000_trovami_muto.sql` (run 49141623404) e la Edge `send-web-push` di Trovami (run 49141648038) sono applicate su US-STAGING, dal commit `b91c5bd3`. Produzione: ancora niente.

**Controlli:** `tests/avatar-editor-dall-angolo.test.js`, `tests/avatar-editor-leggero.test.js`, `tests/intro-personaggio.test.js`.

### Trovami al posto di Toccatevi (13/12)

**Stato:** ramo `claude/trovami-855471` (sopra `claude/toccatevi`), commit locali; tavola approvata il 13/12 (https://claude.ai/artifact/U4939LiV2YvR7dyqkyjoPV). Niente push, APK o deploy senza il via.

**Server:** **una migrazione** (`20261213200000_trovami_muto.sql`): il controllo di `us_battute_mute` accetta `trovami`, per «Non dirmelo più» sul promemoria. **Edge da pubblicare:** `send-web-push` (testo «Trovami», al massimo uno squillo al minuto e 5 ogni 10 minuti per persona, l'ora d'invio `t` nei dati FCM, iPhone Time Sensitive col battito nostro `trovami.caf`).

**Cosa cambia:**
- **Si apre dal cuore di Ti penso:** tienilo premuto. Dopo 150 ms un anello si riempie attorno al cuore con «Trovami» sopra; a 0,65 s si apre. Il tocco veloce resta un Ti penso e i tocchi di fila si sommano come prima: un tocco lungo non manda mai un Ti penso, una raffica non apre mai Trovami (e un tocco tenuto a metà raffica non conta). Il dito che scivola oltre 12 px annulla. TalkBack e VoiceOver hanno un tasto «Trovami» subito dopo il cuore. Il tocco lungo sulla lunetta resta.
- **La chiamata:** «Sto chiamando Bea…». Se la sua app è aperta risponde «ci sono» sul canale della coppia e le compare in alto «Francesco ti cerca · Metti il dito qui ♡ · Eccomi» (25 s, vibra a battito). Se in 1,5 s non risponde nessuno parte la notifica, anche se la presenza diceva «in US». Poi «Bea ha aperto US: mettete il dito», «Bea ha il dito sullo schermo: cercatevi», «Vi siete trovati ♡». Dopo 30 s senza risposta «Bea ora non risponde» e «Richiama» (uno al minuto, 5 ogni 10 minuti; oltre, la pagina dice di aspettare).
- **Android:** canale nuovo «Trovami» che vibra come una chiamata per 30 s (insistente, categoria chiamata, si toglie da sola a 30 s); il vecchio canale `us_touch` viene cancellato. Solo vibrazione, nessun suono. Una chiamata arrivata con più di un minuto di ritardo non squilla. In logcat `UsTouch latency=<ms> fcm=<ms>` misura il ritardo.
- **iPhone:** suono nostro (battito di 28 s) e livello Time Sensitive, che conta solo dopo aver acceso la capacità sull'App ID (vedi sotto).
- **L'incontro:** lo schermo si scalda di rosa, il cuore batte, i telefoni battono insieme e i due avatar si baciano in basso.
- **Il promemoria:** il tuo avatar sopra il cuore dice «Tieni premuto il cuore: Bea sente il tuo dito e vi cercate.» con «Prova» (l'anello si riempie una volta, non chiama nessuno); tenendo premuto il fumetto, «Non dirmelo più». Il giorno dopo l'aggiornamento, poi al massimo ogni 7 giorni finché non lo usi, poi una volta al mese; resta una battuta al giorno tra le 9 e le 21.

**Da fare a mano (founder):** capacità «Time Sensitive Notifications» sull'App ID `app.uscouple`, poi l'entitlement entra nel progetto; sullo Xiaomi Avvio automatico e batteria senza restrizioni per US.

**Da provare sui telefoni:** Trovami con uno dei due telefoni in tasca a schermo spento (Android e iPhone), il ritardo in logcat, il tocco lungo sul cuore contro i tocchi di fila, il promemoria.

**Non c'è ancora:** la cartolina «Vi siete trovati» da salvare e condividere (aspetta la risposta del founder).

**Controlli:** `tests/trovami.test.js`, `UsTrovamiTest.java`, `UsPushNoticesTest.java`.

### L'intro rifatta con gli avatar (13/12)

**Stato:** ramo `claude/intro-avatar` (da `claude/toccatevi`), solo commit locali; tavola «L'intro di US con gli avatar» approvata dal founder il 13/12. Solo app: niente SQL, niente Edge.

**Cosa cambia:**
- **L'intro, da capo:** un giro guidato sull'app vera, circa un minuto. Il tuo avatar illumina la cosa vera e la guarda; quello dell'altra persona risponde con una battuta vera (ha già risposto alla domanda o no, il suo Come stai). Tappe: ciao, domanda di oggi, Ti penso, Trovami (cuore tenuto premuto, con l'anello che si riempie), Lasciato per te (la busta, anche da aprire in un giorno preciso), scorri e pizzica, Come stai e l'angolo, i widget sul telefono (solo nell'app), il tuo avatar in alto e il bacio dei due; poi «Entra in US».
- **Giro breve di Gioca** (chiesto dal founder il 13/12): la prima volta che apri Gioca dopo l'intro, tre tappe: i giochi a turni, i gettoni, Play Us («Ti batto io, vedrai»), poi «Giochiamo». Una volta sola.
- **La vedono tutti una volta** con la 1.7.0 (anche voi due e i tester). «Salta» sempre, «Rivedi l'intro» nel Profilo.
- **Trovami e i gesti** compaiono solo se la build li ha: Trovami (o Toccatevi) c'è; «scorri» se le schede scorrono (`data-us-tab-swipe="on"` sulla pagina), «pizzica» se c'è il pizzico (`window.UsPinch`).
- **Il resto lo racconta US vi ricorda:** dal giorno dopo l'intro, una frase al giorno quando non c'è niente di più importante (Noi, la busta del mese), due in tutto. Non ha un interruttore suo: finisce da sola; chi spegne tutte le voci in Profilo › Notifiche non le sente.

**Da provare sui telefoni:** l'intro all'aggiornamento (una volta), su un telefono piccolo e su iPhone; le facce che guardano la luce; il finale coi due avatar; il giro di Gioca con la scheda di Play Us vera e i gettoni; la tappa dei widget nell'app; la frase di Noi il giorno dopo.

**Controlli:** `tests/intro-personaggio.test.js`, `tests/controllo-oggi-personaggi.test.js`, `tests/us-ricorda-client.test.js`, `tests/i18n-coverage.test.js`.

### Scorri tra le schede (1.7.0, 13/12)

**Stato:** ramo `claude/gesti-schede` (sopra `claude/pizzico-noi` @ b0cf7c45), solo commit locali. Dal piano dei gesti fluidi approvato il 13/12; nessuna tavola a parte (la pagina accanto è la pagina vera, l'interruttore è una riga come «Proteggi US»). Entra nella 1.7.0 solo se passa il controllo del 17/12 dopo la prova sui telefoni; è il pezzo più a rischio dei gesti, se dà problemi si spegne di partenza o va alla 1.7.1.

**Cosa cambia:**
- **Col dito di lato si passa tra Oggi, Noi, Ricordi e Gioca** (il Profilo no). La pagina accanto si vede mentre il dito va; oltre il 30% della larghezza, o con un colpo veloce, scatta con la molla; sotto torna al suo posto. Prima e dopo l'ultima scheda la pagina fa solo un po' di resistenza.
- **Perché era stato tolto il 10/10** (commit 0d587d84): litigava con l'Indietro dal bordo di Android e con gli swipe dentro le pagine. Ora non parte **entro 24 px dai bordi** (l'Indietro del telefono resta suo), da ciò che **scorre di lato** o ha **un suo swipe** (la domanda del giorno da togliere, i caroselli dei Ricordi, i post-it, la lavagna, la mappa, la foto di Oggi a tutto schermo), da campi di testo, **con due dita** (il pizzico), **con un foglio aperto**, né se **i primi 10 px vanno in verticale** (lo scorrere della pagina vince).
- **Sul Mese di Noi** lo swipe di lato **cambia mese** invece della scheda.
- **Impostazioni › Aspetto › «Scorri tra le schede»**, acceso di partenza, su quel telefono.
- Con «Riduci movimento» la pagina non segue il dito: oltre la soglia cambia scheda e basta.

**Da provare sui telefoni:** Android con navigazione a gesti (l'Indietro dal bordo deve restare l'Indietro), iPhone (il gesto dal bordo sinistro), lo scorrere in su e in giù di ogni scheda (non deve mai scattare di lato per sbaglio), i caroselli di Gioca e dei Ricordi, la domanda del giorno da togliere, la lavagna, il Mese di Noi; un telefono lento (la pagina accanto ancora vuota la prima volta).

**Controlli:** `tests/gesti-schede-browser.test.js` (un dito vero via CDP: segue e torna, oltre il 30%, colpo veloce, bordi, verticale, due dita, Gioca ultima, Mese di Noi, foglio aperto, interruttore); i test che fissavano la vecchia rimozione (`premium-motion-v1`, `vnext-foundation-01`, `ios-native-baseline`) aggiornati.

### Il pizzico nel calendario di Noi: l'Anno (1.7.0, 13/12)

**Stato:** ramo `claude/pizzico-noi` (sopra `claude/pizzico-ricordi` @ ad0bfabb), solo commit locali. Tavola «Il calendario di Noi» approvata il 13/12 (artefatto 3kGWj1mkGVp9LCfQ8YQ6fZ). Entra nella 1.7.0 solo se passa il controllo del 17/12 dopo la prova sui telefoni. Solo sito: niente SQL, niente Edge, niente codice nativo.

**Cosa cambia:**
- **Due dita che si chiudono sul Mese** aprono **l'Anno**: dodici mesi piccoli, tre per riga. I giorni con un Ricordo sono pieni del colore di Ricordi, quelli con un impegno (o un evento, o il calendario del telefono) hanno il puntino, oggi ha il cerchio, il mese corrente ha il nome in rosa. In alto solo l'anno; le frecce cambiano anno e «Torna a oggi» riporta all'anno di oggi. I mesiversari non mettono il puntino (tornerebbero ogni mese).
- **Un tocco su un mese** (o le dita che si aprono su un mese) apre quel Mese.
- **Due dita che si aprono su un giorno del Mese** aprono **la sua settimana**, la lavagna che c'è già (Indietro la chiude come prima).
- Uscendo da Noi o toccando la scheda Noi si torna al Mese.
- Senza touch: **Ctrl −** apre l'Anno, **Ctrl +** torna al Mese; un tasto «Vedi l'anno / Torna al mese» si vede solo col fuoco della tastiera o col lettore di schermo. Ogni mese piccolo dice quanti giorni hanno un Ricordo o impegni.
- La lettura dell'Anno prende solo le date dei Ricordi dell'anno (niente foto, niente link firmati) e gli impegni dei dodici mesi con la stessa lettura del Mese (`USNoiCalendarRead.readYear`).

**Non c'è ancora:** lo swipe di lato sul Mese per cambiare mese (arriva con lo swipe tra le schede, ramo `claude/gesti-schede`).

**Da provare sui telefoni:** il pizzico sul Mese su Android e iPhone (la pagina non deve ingrandirsi da sola: `touch-action: pan-y` sul calendario), lo scorrere della pagina Noi col dito sul calendario, una coppia con tanti impegni (la lettura di un anno), tema chiaro e scuro.

**Controlli:** `tests/pizzico-noi-browser.test.js` (due dita vere via CDP: pizzico piccolo, Anno coi Ricordi/puntini/oggi, frecce e «Torna a oggi», tocco sul mese, settimana sotto le dita e Indietro, Ctrl −/+, tasto nascosto, uscita da Noi); traduzioni inglesi in `i18n-en.js`.

### Il pizzico in Ricordi e lo zoom sulla foto (1.7.0, 13/12)

**Stato:** ramo `claude/pizzico-ricordi` (sopra `claude/gesti-fogli-f1cbec` @ 07988327), solo commit locali. Tavola «Ricordi col pizzico» approvata il 13/12 con tutte le consigliate (artefatto 3kGWj1mkGVp9LCfQ8YQ6fZ); si parte dalle polaroid di oggi. Entra nella 1.7.0 solo se passa il controllo del 17/12 dopo la prova sui telefoni. Solo sito: niente SQL, niente Edge, niente codice nativo.

**Cosa cambia:**
- **Ricordi col pizzico:** nella Raccolta, due dita che si chiudono fanno le foto più piccole: dalle polaroid ricamate di oggi (2 per riga, identiche per chi non pizzica) a **3 per riga**, poi **5 per riga** col mese corto e i due posti più presenti («dic 2026 · Pescara e Padova»), poi **9 per riga** con solo l'anno («2026»). Le dita che si aprono tornano indietro. La griglia segue le dita e poi scatta al livello vicino, tenendo ferma la foto che stavi guardando; un avviso breve dice il livello («Mese · 3 per riga»).
- Il livello resta **su quel telefono** (ognuno il suo). Un tocco su una foto apre l'album come oggi, a ogni livello; il pizzico non apre mai la foto su cui finisce.
- Ai livelli piccoli solo le miniature e niente scritte sulle foto; le foto fuori schermo non si disegnano finché non ci arrivi (`content-visibility`).
- Una volta sola, su un telefono con almeno 30 foto: «Pizzica le foto per vederne di più».
- Senza touch: **Ctrl +** e **Ctrl −** (anche Ctrl + rotella), e due tasti «Più piccole / Più grandi» che si vedono solo col fuoco della tastiera o col lettore di schermo.
- **La foto aperta** (l'album di un Ricordo e la foto a tutto schermo): **doppio tocco** = 2,5× proprio dove tocchi, altro doppio tocco torna intera; **due dita** = zoom libero fino a 4×, sotto 1× torna intera con la molla; ingrandita, **un dito la sposta**. Finché è ingrandita lo scorrere alla foto dopo, le frecce, la didascalia e il «tira giù per chiudere» aspettano. Nessun numero sullo schermo. Con il mouse: doppio clic.

**Non c'è ancora:** lo zoom sulla foto di **Lasciato per te** e della **polaroid** (nella tavola): la foto lì sta dentro la lettera senza una cornice che la ritagli; serve cambiare il suo markup in `left-for-you.js` e due regole CSS. Da decidere se farlo prima del 17/12 o alla 1.7.1.

**Da provare sui telefoni:** il pizzico su Android e su iPhone (su iPhone il WebView non deve fare lo zoom suo: c'è `touch-action: pan-y` sulla pagina di Ricordi), lo scorrere della Raccolta a ogni livello, lo scorrere delle foto nell'album dopo uno zoom, il tira giù per chiudere a foto intera, tema chiaro e scuro, un album con tante foto.

**Controlli:** `tests/pizzico-primitiva.test.js` (soglie, passo, livelli, zoom sul punto, bordi, posti del mese, CSS dei livelli), `tests/pizzico-ricordi-browser.test.js` (due dita vere via CDP: livelli avanti e indietro, pizzico piccolo, livello ricordato, Ctrl +/−, tasti nascosti, avviso; doppio tocco, spostamento, tira giù che aspetta, 4×, ritorno sotto 1×).

### Gesti fluidi: fogli e finestre che si chiudono col dito (1.7.0, 13/12)

**Stato:** ramo `claude/gesti-fogli-f1cbec` (da `claude/toccatevi` @ 0e9ff3e0), solo commit locali. Entra nella 1.7.0 solo se passa il controllo del 17/12 dopo la prova sui telefoni; se no, alla 1.7.1. Piano: `docs/missions/piano-trovami-gesti-avvio.md` sul ramo `claude/piano-gesti-fluidi-641afc`, sezione C1. Solo sito: niente SQL, niente Edge, niente codice nativo.

**Cosa cambia:**
- **Tutti i fogli dal basso** (Come stai, il vostro angolo, la distanza, gli eventi, Impostazioni, i widget, Conserva, il capitolo dell'anno, la lavagna della settimana, la battuta, la ricerca nei ricordi, US vi ricorda, il giorno di Noi, il calendario del telefono, gli impegni, il nuovo ricordo, il posto) e **le finestre a tutto schermo** (l'album di un Ricordo, la foto aperta, il vecchio visore delle foto, Lasciato per te) **seguono il dito verso il basso**: lo sfondo si schiarisce mentre scendono.
- Lasciati oltre il 30% dell'altezza, o con un colpo veloce in giù, si chiudono **come col tasto Indietro** (stessa storia, stessi livelli: `UsNavigation.closeSurface`, solo se sono in cima). Sotto la soglia, o ributtati in su, tornano al loro posto con una molla.
- Il gesto parte solo col contenuto già in cima: altrimenti il dito scorre il foglio come prima. Mai da campi di testo, lavagna, mappa, slider, «scorri per confermare», video, e mai con due dita.
- L'album tirato giù riporta la foto alla sua miniatura da dove l'hai lasciata. Le due chiusure di prima a dito alzato (album e foto aperta) sono sostituite.
- Con «Riduci movimento» il foglio segue il dito ma non c'è molla: torna o si chiude e basta.
- **Correzione:** il capitolo dell'anno di Ricordi, il posto di un Ricordo e i due fogli del calendario del telefono non avevano un livello di navigazione: l'Indietro di Android o il gesto di iPhone uscivano dalla pagina invece di chiudere il foglio. Ora li chiude. Il primo foglio del calendario del telefono ora resta aperto mentre il telefono chiede il permesso e passa la mano al foglio dei calendari nello stesso istante (prima, col nuovo livello, l'Indietro in ritardo chiudeva anche il secondo).

**Da provare sui telefoni:** tutti i fogli di Noi, Ricordi, Oggi, Impostazioni; un foglio lungo scrollato a metà (deve scorrere, non chiudersi); la tastiera aperta in un foglio; l'album e la foto aperta (le frecce di lato devono ancora cambiare foto); tema chiaro e scuro; Xiaomi e iPhone (su iPhone il gesto Indietro dal bordo resta quello di sistema).

**Non c'è:** la maniglia visibile in cima ai fogli (proposta nel piano, è un cambio di disegno: serve la tavola).

**Controlli:** `tests/gesti-primitiva.test.js` (soglia, velocità, direzione, esclusioni, `closeSurface`), `tests/gesti-fogli-browser.test.js` (tocchi veri via CDP: torna su, si chiude, colpo veloce, contenuto scrollato, campo di testo, due dita, movimento ridotto, album).

### La 1.7.0: rientro, Capsula del tempo, invito sul blocco schermo, Toccatevi (13/12)

**Stato:** rami in fila sopra gli avatar vivi (`claude/apertura-rientro` → `claude/capsula-del-tempo` → `claude/invito-blocco-schermo` → `claude/toccatevi`), PR verso staging. Scelte del founder del 13/12 («Il mio consiglio»): Capsula dentro Lasciato per te, busta chiusa col conto alla rovescia, apertura alle 9 di Roma, Toccatevi dalla lunetta. Rotazione di Play Us, corona e Live Activity iPhone vanno alla 1.7.1 di gennaio.

**Server:** **una migrazione** (`20261213180000_capsula_del_tempo.sql`, «STAGING ONLY» finché non esce): colonna `left_for_you.opens_at`, il giorno portato alle 9 di Roma (da domani a un anno), la busta che non si segna come vista e non va in Conserva prima del giorno, chi la riceve non legge testo né foto fino alle 9 (anche lo storage: i file `capsule-…` solo a chi l'ha mandata, o a chi la riceve dopo l'apertura), RPC `left_for_you_capsules()` che dà solo giorno e mittente. **Edge da pubblicare:** `send-web-push` (capsula chiusa, invito con «Accetta» e Time Sensitive, Toccatevi) e `left-for-you-push-worker` (l'avviso «Oggi puoi aprire la capsula» alle 9).

**Cosa cambia:**
- **Rientro:** se il telefono chiude US in background e lo riapri entro 30 minuti, niente animazione d'apertura e torni nella scheda e al punto dove eri. L'animazione resta per l'apertura vera.
- **Capsula del tempo:** in Lasciato per te, «Da aprire il…» con il giorno (il 25 dicembre già proposto a dicembre). Chi la riceve vede la busta col lucchetto e i giorni che mancano («si apre il 25 dicembre alle 9 · mancano 12 giorni»), mai il contenuto prima. Due notifiche: quando arriva («Francesco ti ha lasciato una capsula del tempo: si apre il 25 dicembre ♡») e il giorno alle 9 («Oggi puoi aprire la capsula di Francesco ♡»). Foto, video e audio valgono come in Lasciato per te.
- **Invito di Play Us sul blocco schermo:** Android ha una notifica sua con «Accetta» e «Non ora» e i 3 minuti che scorrono; sparisce quando l'invito scade. Su iPhone «Accetta» tenendo premuta la notifica. «Accetta» apre US e la partita parte; se l'invito è scaduto, «L'invito di X è scaduto: rilancia tu la sfida ♡». Corretto il tocco sull'invito da iPhone che apriva Gioca con «Non riesco ad aprire la partita».
- **Toccatevi** (diventa Trovami, vedi sopra): tieni premuta la lunetta di Oggi (i due avatar in alto). Si apre una pagina scura: metti il dito sullo schermo. Se l'altra persona è in US le arriva in alto «Francesco ti sta toccando · Metti il dito qui ♡»; se non c'è, una notifica (al massimo una ogni 10 minuti; su Android il telefono batte come un cuore). Con le dita di tutti e due sullo schermo i telefoni battono più veloci man mano che i punti si avvicinano; quando si trovano, battito insieme, cuore e avatar con gli occhi a cuore. Niente viene salvato. La notifica si spegne con l'interruttore di Ti penso; la vibrazione segue quello dell'app.

**Da fare a mano (founder):** per il Time Sensitive su iPhone va accesa la capacità «Time Sensitive Notifications» sull'App ID `app.uscouple`; poi si aggiunge l'entitlement nel progetto. Senza, l'invito arriva come notifica normale.

**Da provare sui telefoni:** capsula chiusa e aperta il giorno dopo alle 9 (le due notifiche, la busta col conto, il contenuto che compare); invito Play Us col telefono bloccato (Accetta, Non ora, scadenza dei 3 minuti) su Android e iPhone; Toccatevi coi due telefoni, uno con US aperta e uno in tasca; il rientro dopo aver aperto un'altra app pesante.

**Non c'è ancora:** il giorno dell'apertura la capsula si vede come un normale Lasciato per te (senza la scritta «capsula»); sul sito (non l'app) il tocco su Toccatevi e su «Accetta» apre solo Oggi e Gioca.

**Controlli:** `tests/apertura-rientro*.test.js`, `tests/capsula-del-tempo-*.test.js`, `tests/invito-blocco-schermo.test.js`, `tests/trovami.test.js`.

### Avatar vivi e Play Us con gli avatar (12–13/12)

**Stato:** nella stessa fila di rami (commit da `8aba31be` a `1cccff61`), l'ultimo APK di staging (1797098668) è ancora da provare. Solo app: niente SQL, niente Edge.

- **Teste vive** (3D) solo nella lunetta e nell'editor, ferme quando non si vedono; altrove le facce disegnate. Niente costruzione all'avvio: l'app resta fluida.
- **Facce col carattere** (senza sopracciglia), alloro e antenne a cuore, niente grigio sotto il mento; l'editor non si blocca più.
- **Come stai, Gioca e l'apertura** con l'avatar e la faccia di ogni stato; ogni gioco e tema ha la sua scena.
- **Play Us** con gli avatar al posto dei personaggi: una faccia per ogni momento della partita.

### Gli avatar al posto dei personaggi (11/12)

**Stato:** ramo `claude/avatar-ovunque`, PR verso staging. Sito, widget nativi (Android e iPhone) e **una migrazione** (`20261211183252_avatar_profilo.sql`: colonna `profiles.character_avatar` con il controllo dei pezzi, RPC `set_my_avatar`, il trigger dei look che avvisa il partner). La migrazione va su US-STAGING solo col via del founder; in produzione mai senza un sì a parte. Le app 1.6 continuano a vedere le forme (`character_shape` resta).

**Cosa cambia:**
- **Ovunque:** le palline e i quadratini blu e rosa diventano gli avatar della tavola «Avatar di US» (teste chibi): Oggi, l'angolo di noi, Noi, Ricordi, Gioca, Play Us, Profilo, Ti penso, il mese, l'apertura, le feste, il sito vetrina (12 avatar diversi). Niente disco colorato dietro («senza colore»); due avatar vicini non si toccano mai, e chi ha i capelli lunghi lascia il posto al nome sotto.
- **L'editor:** faccia (5 Lui, 5 Lei, mescolabili), carnagione, 16 pettinature, 8 colori, orecchini; gli oggetti in testa e sul viso restano quelli del guardaroba, coi lucchetti di sempre. L'avatar grande ti segue col dito e annuisce.
- **Primo accesso:** «Chi sei in US?» e l'intro aprono l'editor (Lui o Lei da dove partire, «Più tardi» ne salva uno a caso). **Chi ha già l'app** trova una volta «Il tuo personaggio è diventato un avatar» (Sistemalo / Va bene così).
- **Widget:** l'app disegna l'avatar di ognuno come immagine (una per faccia: normale, felice, dorme, innamorato, giù, malato, stanco, teso, festa, occhiolino) e i widget Android e iPhone la mostrano; senza immagine, la forma di prima.
- Testi: «personaggio» e «forma» diventano «avatar», inglese compreso.

**Da provare:** primo accesso con un account nuovo (Lui e Lei, Più tardi), un account vecchio (il foglio che si apre una volta), l'editor da Profilo › Cambia avatar e dal guardaroba, Come stai e le reazioni sulle facce, l'apertura dell'app installata, i widget dopo aver cambiato avatar (Android e iPhone), il sito vetrina.

**Peso:** la cache del sito arriva a circa 4,86 MB; il founder ha alzato il limite da 4 a 5 MB (11/12). Le app native non lo pagano.

### Il vetro su barra e toast, scorri per confermare (09/12)

**Stato:** ramo `claude/vetro-barra-toast`, PR verso staging. Solo sito (`vetro.css` nuovo, `dc-popup.css`, `ui-foundation.js`, `phone-calendar.js`, `moments-albums.js`, `i18n-en.js`, elenco dei file in `index.html`, `service-worker.js` e negli script di build): niente SQL, niente Edge. Tavola «US · Il vetro» (https://claude.ai/artifact/B2b9133z7pTJ1zet4wZmNr) approvata dal founder il 09/12: «approvo mettimelo in staging».

- **Barra in basso e toast:** vetro scuro di notte, vetro latte di giorno: la pagina si intravede sfocata e scurita, la voce scelta della barra è una lente nel suo colore. Il toast si legge anche sopra una scheda chiara.
- **Scorri per confermare:** su «Scollega il calendario» (prima non chiedeva conferma) e su «Eliminare questo ricordo» il pulsante rosso diventa una goccia color carta da trascinare fino in fondo; lasciata a metà torna indietro. Un tocco non conferma; con la tastiera o il lettore dello schermo è un pulsante normale. Si accende con `confirm({tone:'danger', slide:true})`.
- **Interruttori:** invariati, avevano già la molla e il pallino che si allunga.
- **Telefoni vecchi:** senza sfocatura, con le animazioni ridotte o con la trasparenza ridotta, barra e toast restano come prima.
- **Controlli:** test `tests/vetro-scorri-browser.test.js`.

### Gioca: giochi e temi in una selezione, con le icone nuove (08/12)

**Stato:** in staging (#361, merge `ff11e6f2`, 08/12; APK di staging 1796741694). Solo sito (`games.js`, `dc-gioca.css`, `play-us.js`, `i18n-en.js`): niente SQL, niente Edge. Tavole approvate dal founder l'08/12: «approvo selezione icone vai con A» (tavola «Gioca: giochi e temi in una selezione», opzione A; tavola «Le icone dell'app»).

**Cosa cambia:**
- **Tutti i giochi** ha due capitoli: «Come giocare» (i 5 giochi, e Play Us primo dopo la partita del giorno) e «Di cosa parlare» (i temi di US Plus). Al posto delle righe strette, ogni gioco e ogni tema ha la sua scheda: icona e nome, una riga, «5 domande · 3 min» e il tasto Gioca col gettone.
- **Con US Plus** i temi si giocano dalla scheda: prima quelli che giocate di più, poi Piccante e Desideri, poi gli altri. Se ne vedono 6, «Altri N temi» apre il resto. Il pacchetto del mese resta nella sua carta in Oggi per voi.
- **Senza US Plus** (la 1.7.0) i temi si vedono col lucchetto e il bordo tratteggiato, «5 domande · con Plus»; un tocco apre US Plus. Il pacchetto del mese è il primo, «Nuovo». Sparisce il riquadro «Sbloccabili con US Plus»: chiude il capitolo la riga «US Plus arriva presto · I temi e 3 partite di Play Us al giorno» con «Avvisatemi».
- **Icone nuove:** Scopritevi diventa la carta girata (una carta col punto di domanda, l'altra col cuore); Questo o quello due carte coi personaggi e le frecce sotto; ogni tema ha la sua icona nello stesso stile (Piccante il peperoncino che fa l'occhiolino, Desideri la luna che dorme, Viaggi la valigia, Casa, Infanzia l'aquilone, A tavola, Musica e film le cuffie, Il vostro futuro il sole che sorge, Amici e famiglia, Tenerezza l'orsetto, Buon anno nuovo).
- Inglese per tutti i testi nuovi e per le righe dei temi.

**Da provare:** Gioca con e senza US Plus, di giorno e di notte: le schede di Come giocare e Di cosa parlare, «Altri N temi», un tocco su un tema col lucchetto (si apre US Plus), un tema con Plus che parte; Play Us dopo la partita del giorno come prima scheda.

### Le X al centro (08/12)

**Stato:** in staging (#360, merge 02170d6e, 08/12). Solo sito.

**Perché:** il founder: «alcune X sono centrate male». Misurati con Playwright tutti i pulsanti con la sola icona (quelli delle pagine e dei fogli che si aprono): tre X erano storte. Il Look e la X delle voci dei Post-it non azzeravano il margine che `styles.css` dà a ogni pulsante (13×16 px), così l’icona usciva di 3,5–4 px a destra; Il vostro mese chiudeva con la lettera «×», non con l’icona.

**Cosa cambia:** le X di Look, Post-it e Il vostro mese stanno al centro del cerchio; Il vostro mese usa la X di Phosphor come il resto dell’app.

**Da provare:** Oggi › Look, un Post-it con una lista (la X di una voce), Il vostro mese (la X in alto).

### Preferiti mostra solo i preferiti (08/12)

**Stato:** in staging (#359, 08/12). Solo sito (`dc-ricordi.css`).

**Perché:** il founder, dall’APK 1796693172: «preferiti deve mostrare solo i preferiti non anche le altre foto». Sotto Preferiti (e sotto la Mappa) restava la Raccolta mese per mese: una regola di `dc-ricordi.css` più forte vinceva su quella che la nasconde.

**Cosa cambia:** Preferiti, Mappa e Carte mostrano solo se stessi; i mesi restano in Raccolta.

**Da provare:** Ricordi › Preferiti, poi Mappa, poi di nuovo Raccolta.

### Noi: gli impegni dal calendario del telefono (07/12)

**Stato:** in staging (#358, merge f77c5369, 08/12). Tavola approvata il 07/12, opzione A. Serve la migrazione nuova `20261207164740_calendario_telefono.sql` (applicata su US-STAGING l’08/12, run 47961794475) e l'AAB + TestFlight della 1.7.0: il plugin nativo `us-phone-calendar` non c'è nelle build già installate, dove tasto e foglio restano nascosti. Swift non compilato su Windows: lo controlla la CI (simulator-build).

**Cosa cambia:**
- **Noi legge il calendario del telefono** (dove c'è già Google Calendar) e mostra gli impegni a tutti e due, nel giorno, nella griglia e nella lavagna della settimana: più chiari di quelli di Noi, con un telefonino e la riga «dal calendario di Bea · 09:00–18:00» («dal tuo calendario» per i propri). Non si modificano in US; i propri, toccati, si aprono nell'app Calendario del telefono.
- **US legge e basta:** Android `READ_CALENDAR` (mai `WRITE_CALENDAR`), iPhone EventKit con accesso completo (iOS 17+, la richiesta vecchia prima). Testo del permesso iPhone: «US legge i tuoi impegni per mostrarli nel calendario di Noi. Non cambia niente.»
- **Il foglio la prima volta:** aprendo Noi nell'app (non nel browser) «Porta i tuoi impegni in Noi» con «Collega il calendario» (permesso, poi i calendari, già spuntato il principale) o «Non ora», che non lo fa più riapparire da solo. La scelta è per telefono e per persona (localStorage).
- **Noi, in alto a destra:** il tasto «Calendario del telefono» apre le impostazioni: interruttore, i calendari del telefono (colore, nome, account), «Cosa vede {nome}»: «Titolo e orario» o «Solo «Impegnato»», «Scollega il calendario» (cancella anche gli impegni già inviati).
- **Sincronizzazione:** all'apertura e al ritorno in primo piano, al massimo ogni 15 minuti, i prossimi 60 giorni dei calendari scelti (solo id, titolo, inizio, fine, tutto il giorno, id del calendario; mai luogo, invitati, note) sostituiscono tutti i propri sul server. Con «Solo «Impegnato»» il titolo non parte proprio.
- **Server:** tabella `phone_calendar_events` chiusa (RLS senza policy, niente grant all'app) e tre RPC security definer: `phone_calendar_replace(jsonb)` (al massimo 500, solo da ieri a 62 giorni), `phone_calendar_between(date, date)` (la coppia, solo finché tutti e due ci sono), `phone_calendar_clear()`. Si cancellano eliminando l'account (cascade da profiles), uscendo dalla coppia o cambiandola.
- **Privacy** (italiano e inglese) aggiornata, data 7 dicembre 2026.
- **Non c'è:** «Liberi insieme» con gli impegni del telefono (rimandato).

**Da provare:** Android e iPhone con la build nuova: aprire Noi, il foglio; «Collega il calendario», permesso, scelta calendari, chiudere: gli impegni compaiono anche sul telefono dell'altra persona (anche dal browser); «Solo «Impegnato»»: l'altra persona vede «Impegnato»; spostare o cancellare un impegno nel calendario e riaprire US dopo 15 minuti; «Non ora» e riaprire Noi: niente foglio; «Scollega il calendario»: spariscono per tutti e due; modalità chiara e scura.

### Ricordi: Preferiti al posto della Bacheca (07/12)

**Stato:** in staging (#357, merge 526fb929, 08/12). Sito, SQL, dati del widget, Edge function delle notifiche e testo della notifica Android (va nella build della 1.7.0). Il codice nativo dei widget non cambia. Migrazione applicata su US-STAGING l’08/12 (run 47961732351), `send-web-push` ripubblicata su staging (run 47961948106).

**Migrazione:** `20261207120000_ricordi_preferiti.sql`. US non appende più niente da solo (`private.us_bacheca_plan` e `private.us_bacheca_add` non fanno più nulla). Nuova `public.bacheca_preferito_v1(ref, on)` per mettere e togliere un preferito, con le stesse regole di permessi della bacheca. Il limite resta `private.us_bacheca_limit` (12 gratis, senza limite pratico con Plus).

**Cosa cambia:**
- In Ricordi le schede diventano **Raccolta · Preferiti · Mappa**. «I vostri preferiti», con sotto «7 su 12 · scelti da voi due» (con Plus «7 · scelti da voi due»).
- La vista è una griglia di polaroid a due colonne, col cuore pieno. Sotto ogni foto c'è la sua riga e «agosto · scelto da Beatrice» (o «scelto da te»). L'ultima casella tratteggiata, «Scegli dai ricordi», riporta alla Raccolta.
- **I preferiti li sceglie la coppia.** Si mettono col cuore «Preferito» nel ricordo aperto, con una pressione lunga nella Raccolta o dal risultato della lente. Mettono e tolgono tutti e due.
  - Il toast dice «Tra i vostri preferiti · 8 su 12».
  - Al tredicesimo dice «Ne avete già 12: togline uno o passa a Plus», con la riga di US Plus.
- **Niente si perde:** ciò che era appeso resta tra i preferiti, e i post-it diventano la riga sotto la foto, da scrivere nel foglio del preferito.
- **Condividi** crea l'immagine «I nostri preferiti»: le ultime 6 foto in una griglia 3×2, con US e l'anno, senza luoghi né nomi. L'immagine va al foglio di condivisione del telefono.
- Il widget «Ricordi a pila» prende un preferito al giorno. Senza preferiti fa come prima.
- La notifica del post-it ora dice «US. · Preferiti» e «Bea ha scritto su un vostro preferito» (in inglese «US. · Favourites», «wrote on one of your favourites»). Il testo del post-it non va mai nella notifica.
- Spariscono il sughero, il «fai spazio» e la push serale «Vi ho appeso…».

**Da provare:**
1. Su un ricordo aperto, Preferito: il cuore si riempie, poi lo trovate in Preferiti con «scelto da te».
2. Dal telefono di lei lo vedete con «scelto da Beatrice», e lo può togliere.
3. Pressione lunga su una foto della Raccolta.
4. Il tredicesimo preferito senza Plus.
5. Condividi, e controllate l'immagine nel foglio di condivisione.
6. Giorno e Notte.
7. La lente di Ricordi col cuore nei risultati.
8. Il widget Ricordi a pila con e senza preferiti (serve una build per i telefoni).

### Gioca con una gerarchia (07/12)

**Stato:** in staging (#356, merge 29248110, 08/12). Solo sito (`games.js`, `play-us.js`, `dc-gioca.css`, `play-us.css`, `i18n-en.js`): niente SQL, niente Edge. Tavola approvata dal founder il 07/12 («Gioca okay»).

**Cosa cambia:**
- I gettoni diventano un saldo piccolo in alto a destra, accanto al personaggio (tre cuori e «2/3»); un tocco apre la spiegazione, i giorni della settimana e la riga di Plus.
- Play Us è in testa, chiaro e col suo nome, finché oggi non avete giocato (o c'è un invito o una partita aperta). Dopo la partita di oggi diventa la prima casella di «Tutti i giochi» con «Domani di nuovo»; con Plus «Ancora 2 oggi» e un tocco invita.
- Oggi per voi ha carte più basse; La vostra domanda è una riga sopra i giochi col tasto «Scrivila»; Tutti i giochi sono righe compatte col solo nome (e il pallino quando tocca a te); Voi due è una riga sottile in fondo.
- Tutto col tema chiaro e quello scuro.

**Da provare:** Gioca prima e dopo una partita di Play Us, di giorno e di notte; tocco sul saldo dei gettoni.

### Ricordi: il «+» apre la galleria (07/12)

**Stato:** in staging (#355, 07/12). Codice nativo Android (`UsPhotoPlacePlugin.java`) e `ricordi-place.js`: arriva con l'AAB della 1.7.0. Niente SQL, niente Edge.

**Perché:** il founder, 07/12: «quando vado ad aggiungere un ricordo da Ricordi + non apre la galleria, dovrebbe aprire la galleria». Su Android il «+» apriva il selettore di documenti (Recenti, Download…), scelto il 29/10 perché la galleria toglieva la posizione delle foto.

**Cosa cambia:** su Android 13 e oltre il «+» apre la galleria di sistema (fino a 10 foto). La posizione per la mappa la chiede la galleria stessa, e solo se nella spiegazione di US avete detto Continua; se nella galleria dite no, il ricordo resta senza posto e si può aggiungere a mano da «Dove». Su Android 13+ non serve più il permesso «Posizione delle foto». Sotto Android 13 resta il selettore di prima. iPhone non cambia. Un'app vecchia col sito nuovo continua come prima.

**Da provare:** Android 13+, Ricordi › «+»: si apre la galleria, scelta di più foto, foto con GPS finiscono sulla mappa; dicendo no alla posizione il ricordo si salva lo stesso.

### I widget nella lingua del telefono (07/12)

**Stato:** in staging (#354, merge e5f63ef6). Solo codice nativo dei widget: arriva con l'AAB e il TestFlight della 1.7.0. Swift non compilato su Windows: lo controlla la CI (simulator-build).

**Cosa cambia:** i widget Android e iPhone parlano italiano sui telefoni in italiano e inglese su tutti gli altri, come l'app. Android: `values/strings.xml` in inglese e `values-it/strings.xml` in italiano, i testi dei modelli da `UsWidgetText`; iPhone: `UsWidgetText` sceglie da `Locale.preferredLanguages`, anche nome e descrizione nella galleria dei widget. L'esempio della galleria iPhone dice «Al bar sotto casa» invece di «Al bar di Pescara».

**Limiti:** le anteprime PNG dei widget Android hanno ancora il testo italiano dentro; i testi che arrivano già scritti dall'app (la domanda di oggi, «Un anno fa») restano nella lingua dell'app; i widget seguono la lingua del telefono, non quella scelta dentro US.

**Da provare:** telefono in inglese, aggiungere i widget: nomi nella galleria e testi in inglese; telefono in italiano: tutto come prima.

### Rifiniture per l'uscita pubblica (07/12)

**Stato:** in staging (#353, merge 2b6870e1). Solo sito e testi: niente SQL, niente Edge. Nasce dalla ricognizione su staging del 07/12 prima della 1.7.0, la prima versione pubblica (founder: «fai prima un giro di ricognizione su staging e dimmi se vedi qualche cosa che non va per il grande pubblico»).

**Cosa cambia:**
- **Privacy** (italiano e inglese): tra i fornitori c'è Apple Push Notification service (notifiche e widget sull'iPhone), e Apple tra chi può trattare dati fuori dallo SEE.
- **Impostazioni › US Plus:** dopo «Avvisatemi» compare «Non avvisarmi più», come promette la privacy (la vecchia finestra con quel tasto non si apriva più).
- **US Plus senza date e numeri scritti a mano:** «In arrivo · avvisatemi» e «Arriva presto» al posto di «a gennaio»; «Più di 100 domande» e «tanti altri temi» al posto di «122 domande» e «altri 6 temi» (con Buon anno nuovo sono di più). Nel foglio d'acquisto (da gennaio) via la promessa «Ti avvisiamo 2 giorni prima della fine della prova», che nessun codice mantiene, e Termini e Privacy puntano a www.uscouple.app (nell'app i link relativi aprivano una pagina vuota).
- **Contatori di Plus** («10 su 10», «40 su 40 foto») solo quando le quote sono accese: prima sembravano un errore.
- **Intro:** «{nome} vede quanti cuori sono partiti» al posto di «legge quante volte l'hai pensata» (era al femminile anche con un ragazzo).
- **Prima scheda dell'accesso:** «…il calendario e qualche gioco. Nessun altro li vede.», così non finisce come la seconda («E un Ti penso…»).
- **Inglese:** date dell'archivio delle domande e di US Plus nella lingua dell'app; «New» sul pacchetto del mese; «CHRISTMAS» sul sigillo di Natale.

**Da provare:** Impostazioni › US Plus › Avvisatemi, poi Non avvisarmi più; app in inglese: archivio delle domande.

### Play Us più ordinato (06/12)

**Stato:** in staging (#351, merge 893675d2). Solo sito.

**Cosa cambia:**
- Il labirinto ha muri uniti e non più piastrelle staccate. La scritta «TI PENSO», illeggibile, è sostituita da una legenda sotto.
- I gesti usano i personaggi e il cuore di US invece delle emoji del telefono.
- In «Quanto mi conosci» le risposte corte stanno su due colonne, e quelle su di lei restano spente finché non rispondi per te.
- Nel ricordo finale il pegno e i punti non si sovrappongono più.
- Più piccoli: lo sfondo prende il bagliore della carta, la foto da scattare è centrata, i puntini del vocale si vedono solo mentre registri, e il banner dell'invito è più ordinato.

**Da provare:** una partita intera a due telefoni.

### Gioca: le categorie di US Plus (06/12)

**Stato:** in staging (#352, merge `01d9ef1e`, via del founder il 07/12: «Sì, unisci»). Migrazione **applicata su US-STAGING il 07/12** (run 47835015420, funzioni e vincolo verificati). Una migrazione (`20261206120000_gioca_categorie_plus`) e il sito (`games.js`, `dc-gioca.css`). La migrazione viene dopo quella del pacchetto del mese, quindi in produzione arriva con la grande uscita.

**Perché:** il 06/12 il founder ha avuto Plus in produzione, ma le domande Plus (Piccante, Desideri e le altre) finivano solo mescolate nei giochi e non si potevano scegliere.

**Cosa cambia:** con Plus, in Gioca sotto «Tutti i giochi» c'è «Le vostre categorie»: una scheda per tema con almeno 5 domande (Piccante e Desideri per prime, in rosa). La scheda apre una partita di 5 domande solo di quel tema, mescolando i giochi come Per voi, e usa un gettone come le altre. Se la partita è aperta, la scheda dice Rispondi o Continua. Senza Plus non cambia niente: resta la vetrina col lucchetto. Il pacchetto del mese ha la sua carta e non è anche una categoria. Le carte Plus di Questo o quello restano lì.

**Da provare:** con Plus, Gioca › Le vostre categorie › Piccante: 5 domande piccanti; l'altro telefono trova la partita sulla stessa scheda.

### Stagioni: il terreno resta in basso (05/12)

**Stato:** in staging (#350). Solo sito.

**Cosa cambia:** nel tema Stagioni di Oggi, la parte di sotto (neve d'inverno, petali in primavera, mare d'estate, foglie d'autunno) occupava il 36% dello schermo. Stava dietro la domanda di oggi e la rendeva slavata: d'inverno era una fascia bianca. Ora occupa il 14%, sta intorno alla barra in basso e sfuma nella foto. In alto non cambia niente: brina, ciliegi, sole, chiome.

**Da provare:** Oggi col tema Stagioni, anche nell'anteprima della galleria dei temi.

### Le foto di Ricordi nel ricamo (04/12)

**Stato:** in staging (#349). Solo sito: niente SQL, niente Edge. Arriva con l'app nuova o, sulle app già installate, col sito.

**Cosa cambia:** in Ricordi › Raccolta le polaroid col nastro diventano cornici di feltro ricamate. Il feltro prende una tinta leggera e la cucitura il colore scuro di chi ha messo la foto. Accanto alla data c'è la forma del suo personaggio cucita (tondo, quadrato, triangolo, goccia o nuvola). Le foto larghe (la prima del mese, «L'avete fatto») usano la cornice 4:3. I pezzi sono stati disegnati con ChatGPT dalle misure della tavola «US · Ricamo e pagine» e approvati dal founder il 04/12. Sono in `assets/ricordi/` (9 WebP, circa 63 KB), registrati come APPROVED in `ASSET_MANIFEST.json`.

**Da provare:** Ricordi di Notte e di Giorno, una foto tua e una dell'altra persona, una foto larga.

### I rifiuti di Apple e Google finiscono nei log (04/12)

**Stato:** in staging (#348, merge `f8fb51d9`, 04/12). Tocca solo il codice condiviso delle Edge (`_shared/native-push-transport.mjs`, `_shared/native-push-env.ts`). Niente SQL, niente build delle app. Diventa attivo solo quando si ripubblicano le Edge che mandano notifiche: in produzione con l'uscita.

**Perché:** il 04/12 le notifiche non arrivavano sull'iPhone di Bea. In produzione `APNS_KEY_ID` era sbagliato e `APNS_PRIVATE_KEY` era la chiave dell'API di App Store Connect (`JS8GNYGY56`), non quella delle notifiche (`JK874L5L2C`). Apple rispondeva 403 `InvalidProviderToken` a ogni invio, ma il trasporto lo trattava come «config» senza scriverlo da nessuna parte. In più la vecchia iscrizione web di Bea faceva risultare l'invio riuscito. I due segreti sono stati corretti in produzione il 04/12, col via del founder, e il Ti penso è arrivato.

**Cosa cambia:** quando Apple o Google rifiutano le credenziali o il messaggio (`config` o `rejected`), nei log della function compare una riga come `[native-push] apns config 403 InvalidProviderToken`. La riga contiene solo il servizio, l'esito, lo stato HTTP e il motivo dato dal servizio: mai il token del telefono né i segreti. I token scaduti e gli errori di rete restano gestiti come prima, senza righe nuove.

**Da provare:** dopo la ripubblicazione su staging, nei log di `send-web-push` non deve comparire nessuna riga `[native-push]` con le chiavi giuste.

### Correzioni delle domande (03/12)

**Stato:** in staging con la PR #345 (merge `38b23fce`, via del founder il 03/12: «Sì, unisci #345»). Migrazione `20261203020000_correzioni_domande.sql` **applicata su US-STAGING il 03/12** (run 47086967027, 21 righe verificate); in produzione da applicare con l’uscita, da main. Niente Edge, niente build delle app.

**Cosa è stato controllato:** il 03/12, su richiesta del founder, sono stati riletti tutti i testi attivi di US-STAGING per grammatica, senso logico, genere e risposte multiple:
- 364 domande del giorno;
- 564 voci del catalogo di Gioca (domande, previsioni, opzioni);
- 151 carte Swipe;
- 13 recipe;
- 59 sfide.

**Cosa cambia (21 righe: 18 correzioni e 3 riallineamenti):**
- **Domande del giorno:**
  - profonda-01: «anche solo tra te» diventa «tra te e te»;
  - gioco-06: «Se vincessimo… dove vorresti che ci mandassero?».
  - Restano come sono le frasi con «questa settimana», «dal weekend» e «la settimana che ti aspetta»: ogni famiglia esce in un giorno fisso (noi_adesso il lunedì, vicinanza il venerdì, profonda la domenica) e in quel giorno vanno bene.
- **Gioca:**
  - grammatica: confrontatevi-051, e_se-002, ridete-093, rivivete-034;
  - plurale maschile sulla coppia: rivivete-087;
  - convivenza data per scontata: ridete-108;
  - opzioni che non rispondono alla domanda: confrontatevi-014, quanto_mi_conosci-103, ridete-075, ridete-076, scopritevi-048;
  - opzioni nella persona sbagliata: in confrontatevi-086 («Quando mi trovi più attraente?») le risposte parlavano di sé e non del partner;
  - virgola mancante in «Mamma, ho perso l’aereo».
  - Stesso id, versione + 1. Ordine e numero delle opzioni restano uguali (le risposte sono salvate come indice). L'inglese cambia solo dove cambia il senso.
- **Swipe:**
  - swipe-099: «sdraiati» era un plurale maschile;
  - swipe-140: «casa nostra» dava per scontata la convivenza;
  - swipe-149: «A letto presto» contraddiceva «a letto dopo mezzanotte».
- **Staging non allineato:** su US-STAGING la migrazione `20261019120000_us_1_0_content_time_neutral` risulta non applicata. Per questo profonda-03, ricordi-26 e gioco-21 hanno ancora «nell’ultimo anno» e «in casa nostra», mentre la produzione ha i testi corretti. La nuova migrazione rimette su staging gli stessi testi della produzione; in produzione questa parte non cambia niente. Anche scopritevi-003 ha una versione in meno su staging, ma il testo italiano è uguale.

**Produzione (letta il 03/12, solo letture):**
- i testi corretti qui sono ancora quelli vecchi;
- il catalogo ha 494 voci attive e le Swipe sono 137, perché i contenuti nuovi di staging non sono ancora usciti.

**Test:** `tests/correzioni-domande-db.test.js`: testi nuovi presenti, vecchi assenti, stesso numero di opzioni, versione + 1 una volta sola, giorni già usciti intatti, riapplicarla non cambia niente.

### Widget in tempo reale, Ti penso ripetuto dal widget e la lavagna con le penne (03/12)

**Stato:** in staging con la PR #344 (merge `9b9055d5`, via del founder il 03/12: «Sì unisci lavagna nuova»). Su US-STAGING il 03/12 applicate le migrazioni `20261203025438_widget_tempo_reale.sql` e `20261203033331_lavagna_penne.sql` e pubblicate le Edge `widget-board-publish`, `widget-board-read`, `send-web-push` e `widget-think-send` (workflow manuali). Servono le build nuove delle app per provarli sui telefoni. Il founder il 03/12 (screenshot di Bloom): «i widget dovrebbero essere a tempo reale», «soprattutto la lavagna», il Ti penso sul widget «non mi fa cliccare più volte», la lavagna «con le penne e i colori sotto ... più personalizzabile». Tavola «US · Lavagna nuova (penne e ruota dei colori)» (https://claude.ai/artifact/DucSaCednMbBGWBii2RqCY), fatta prima del codice; il founder ha chiesto di non aspettare l'approvazione.

**Ti penso dal widget, tocchi ripetuti (Android, iPhone, Centro di Controllo):**
- Prima i tocchi durante un invio e nei 1,8 secondi dopo venivano scartati, e il server ne accetta uno ogni 2,5 secondi: dal widget usciva quasi sempre un solo Ti penso. Ora nessun tocco si perde: si contano per 2 secondi, poi parte «Ti ho pensato ×N»; i tocchi fatti mentre parte formano il giro dopo, che aspetta il tempo del server e parte da solo. Se il server risponde «troppo presto», riprova una volta.
- Il cuore che compare toccando resta 1,6 secondi (prima 0,7).

**Widget in tempo reale (Android e iPhone):**
- **Ti penso:** quando l'altra persona ti pensa, il widget lo sa subito anche con US chiusa (un segnale silenzioso con solo l'ora e quante volte).
- **Lavagna e post-it:** chi disegna o scrive un post-it lascia sul server il disegno (le stesse due piccole immagini del widget, carta chiara e scura) o i due post-it più nuovi; un segnale silenzioso avvisa il telefono dell'altra persona, e il suo widget li scarica con la credenziale che ha già per Ti penso e si ridisegna, senza aprire US. Vale anche se chi disegna non ha il widget. Se l'altra persona non ha widget, il server non tiene niente.
- Nel segnale non c'è niente di privato: il contenuto si scarica in HTTPS con la credenziale del widget.
- **Server:** migrazione `20261203025438_widget_tempo_reale.sql` (tabella `widget_board_state`, solo service role; funzione `widget_board_read_internal`); Edge nuove `widget-board-publish` (con la sessione) e `widget-board-read` (con la credenziale del widget, `verify_jwt = false`); cambiano `send-web-push` e `widget-think-send` (mandano il segnale del Ti penso) e i moduli condivisi `native-push-transport.mjs` e `widget-signal-core.mjs`.
- **App:** cambiano `widgets.js`, `lavagna.js`, il plugin `us-widget-bridge` (Android e iOS), `UsGuardedMessagingService.java` e `AppDelegate.swift`: serve la build nuova delle due app.

**La lavagna con le penne:**
- Sotto la lavagna: cestino (pulisce per tutti e due, con la conferma di prima), annulla, **ripeti** (rimette il tuo ultimo tratto annullato; un tratto nuovo lo svuota) e tre spessori: sottile, medio, spesso.
- In basso il portapenne: **matita** (sottile e granulosa), **pennarello** (quello di prima), **stilografica** (pennino inclinato: sottile salendo, pieno scendendo), **pennello** (largo, morbido ai bordi, un po' trasparente), **gesso** (ruvido) e **gomma**. La penna scelta si alza e prende il colore sulla punta.
- **Ruota dei colori:** si tocca l'anello per la tinta, il cursore per la luce; sotto i vostri colori (tu, l'altra persona, Noi, bianco: seguono i colori della coppia) e gli ultimi 5 usati.
- I tratti di prima restano pennarello; un'app vecchia disegna i tratti nuovi come pennarello (i colori della ruota come bianco). Il widget e la miniatura in Noi disegnano tutte le penne; sul widget chiaro anche i colori della ruota si scuriscono.
- **Server:** migrazione `20261203033331_lavagna_penne.sql` (solo i vincoli di `lavagna_strokes`: strumenti, colore `#rrggbb`, spessore 1–3).
- Testi nuovi anche in inglese (`i18n-en.js`).

**Test:** `tests/widget-tempo-reale.test.mjs` (segnali, pubblicazione e lettura, credenziale, nessun contenuto nel segnale), `tests/widget-ti-penso-ripetuto.test.js` e i test JVM del plugin (63, tutti verdi, `:app` compila), `tests/lavagna-v1-db.test.js` (penne, colori della ruota, tre spessori), `tests/s32-fk-resolution.test.js` e `tests/rls-initplan-fk-indexes-db.test.js` per la tabella nuova; suite completa verde. La lavagna provata nel browser a 375 px con un Supabase finto (le cinque penne, gomma, ruota, annulla e ripeti, miniatura del widget). **Non provato:** il codice Swift si compila solo nella CI iOS (qui non c'è Xcode); nessun telefono collegato, quindi segnali silenziosi e widget non provati su un dispositivo vero.

### La web app su app.uscouple.app (02/12)

**Stato:** in staging con la PR #343 (merge `e52ec278`, via del founder il 03/12: «Sì, unisci #343»). Edge `delete-account`, `leave-couple` e `account-deletion-worker` pubblicate su US-STAGING il 03/12 (run 47196871519). Il 02/12 sera, col via del founder, www.uscouple.app è diventato il sito vetrina (ramo `sito/vetrina`, progetto Pages `us-sito`) e la web app è passata su `https://app.uscouple.app` (progetto `us`), con Site URL, Redirect URLs e il segreto `US_ALLOWED_ORIGINS` di Supabase produzione già cambiati. Questa patch adatta il codice dell'app al nuovo indirizzo.

**Cosa cambia:**
- **Inviti dalla web app:** `onboarding.js` conta `https://app.uscouple.app` fra gli indirizzi di produzione, quindi chi invita dal browser manda di nuovo il link `www.uscouple.app/invito#…`, quello che apre le app (oggi, senza patch, il link è `app.uscouple.app/invito#…`: funziona ma apre la pagina web). Anche i link già mandati con app.uscouple.app vengono riconosciuti.
- **Eliminare l'account e lasciare la coppia:** `https://app.uscouple.app` fra le origini ammesse in `s32-account-deletion-core.mjs` (oggi lo fa già il segreto; serve la pubblicazione delle Edge `delete-account` e `leave-couple`).
- **Ricerche:** la web app ha `robots noindex`; il `canonical` resta www, dove c'è il sito.

Niente SQL. Edge da pubblicare in produzione con l’uscita, da main: `delete-account`, `leave-couple` e `account-deletion-worker`, che usano lo stesso elenco di origini. Le app native non cambiano.

**Test:** `tests/domain-uscouple.test.js` (inviti da app.uscouple.app verso www, link riconosciuti, origini del server) e `tests/link-preview-meta.test.js` (noindex).

### Il sito vetrina su www.uscouple.app (02/12)

**Stato:** in staging con la PR #342 (merge `2c83b7cb`), ramo `sito/vetrina`. Tavola «US · Il sito» (https://claude.ai/artifact/6mCctpSPjZysxpovFUxCNV), approvata dal founder il 02/12: «Approvo». **Online per la prova dal 02/12** (via del founder «Sì, mettilo online»): progetto Pages `us-sito`, https://us-sito.pages.dev, caricato a mano con `cd dist/sito && npx wrangler@4 pages deploy public --project-name us-sito --branch main`. Provato online: dall'Italia esce in italiano, col selettore EN resta in inglese.

**Cosa c'è:** una cartella a parte, `sito/`, che non tocca l'app né la sua build. `npm run build:sito` prepara `dist/sito/public` (il sito) e `dist/sito/functions` (la scelta della lingua).
- **La pagina:** simbolo US in alto, «A place just for the two of you.», i due tasti App Store e Google Play col riflesso al passaggio del mouse. I tasti dicono «Coming soon on / Presto su» e non sono link: si accendono quando escono tutte e due le app (`STORES_LIVE` e il link App Store in `scripts/build-sito.mjs`).
- **La scia:** muovendo il mouse (sul telefono toccando) compaiono i nostri personaggi, disegnati da `personaggi.js` com'è oggi nell'app (12 combinazioni di forme, colori, accessori e reazioni), mai dietro o vicino a logo, titolo e tasti. L'ultimo è nitido e sopra, i più vecchi si sfocano e spariscono.
- **Notte e Giorno:** segue il tema del telefono o del computer; di giorno i personaggi prendono i colori di giorno.
- **Lingua:** inglese per tutti, italiano per chi apre da un indirizzo italiano (paese di Cloudflare). Il selettore EN/IT in fondo ricorda la scelta per un anno con un cookie tecnico (`us_lingua`). La versione italiana ha anche il suo indirizzo, `/it`.
- **In fondo:** barra bassa con contatti (moonee.team@gmail.com), Privacy, Termini ed Elimina l'account (le pagine di oggi su www.uscouple.app). TikTok e Instagram compaiono quando ci sono gli account (`SOCIAL`).

**Cambio di dominio, fatto il 02/12 sera** (via del founder: «fallo ora»), dal pannello di Cloudflare e Supabase nel Chrome del founder:
- **Web app su `https://app.uscouple.app`:** dominio aggiunto al progetto Pages `us` (record CNAME `app` → `us-a33.pages.dev`), stessa versione di prima (`us-rilascio-20261128-110`).
- **Supabase produzione:** Site URL da `https://www.uscouple.app` a `https://app.uscouple.app` (le mail di reset e conferma aprono la web app); `https://app.uscouple.app/**` aggiunto ai Redirect URLs (restano www, l'apex e us-a33); segreto Edge `US_ALLOWED_ORIGINS=https://app.uscouple.app` (prima non c'era), per eliminare l'account e lasciare la coppia dalla web app.
- **www.uscouple.app e uscouple.app** tolti dal progetto `us` e messi su `us-sito` (CNAME verso `us-sito.pages.dev`). Il sito su www porta con sé `/invito`, `/privacy`, `/termini`, `/elimina-account`, le versioni -en e i due file `/.well-known` (uguali a quelli di prima); «Usa US dal browser» nell'invito porta a app.uscouple.app; un service worker spegne la vecchia web app salvata nei browser.
- **Per tornare indietro:** rimettere www e uscouple.app sul progetto `us` (e toglierli da `us-sito`), Site URL di nuovo `https://www.uscouple.app`.

**Resta da fare nel codice dell'app (prossima patch):** in `onboarding.js` aggiungere `https://app.uscouple.app` a `PRODUCTION_SITES`, così gli inviti creati dalla web app usano `www.uscouple.app/invito` (che apre le app) e non `app.uscouple.app/invito`; `canonical` e `og:url` di `index.html` su app.uscouple.app; `https://app.uscouple.app` tra le origini di `s32-account-deletion-core.mjs` (oggi basta il segreto). Chi aveva notifiche web su www deve riattivarle su app.uscouple.app.

Niente SQL, niente Edge, niente build delle app.

**Test:** `tests/sito-vetrina.test.js` (lingua da paese e cookie, selettore EN/IT, gli altri indirizzi passano, build con due pagine, 12 personaggi, tasti «Presto», nessun pezzo dell'app). Provato nel browser a 1280 e 390 px, di notte e di giorno, in inglese e in italiano.

### Il primo accesso col redesign, di notte e di giorno (02/12)

**Stato:** in staging con la PR #340 (merge `d94d7d89`), insieme a `fix/titolo-crea-account`. Tavola «US · Primo accesso col redesign» (https://claude.ai/artifact/Cvd9eZjadoNAetStiYvcwV), approvata dal founder il 02/12: «Approvo».

**Cosa cambia nel sito:**
- **Via i due cerchi:** in alto, nell'accesso e nella preparazione del telefono, c'è il simbolo US approvato (`us-symbol-256-v1.png`, nessun disegno nuovo). Anche la scheda «Crea il nostro spazio» non ha più i due cerchi.
- **I personaggi a ogni passo:** nel giro il tuo saluta e quello dell'altra persona ha il cuore negli occhi, più grandi e su un pavimento; in «Eccoti di nuovo» ci siete voi due in alto a destra, in «Crea il tuo account» il tuo che saluta (al posto della scritta piccola); in Tu il tuo personaggio col nome che scrivi; in «Il vostro US» le due schede mostrano te accanto al posto vuoto e la chiave con chi ti ha invitato, con una freccia.
- **Di notte:** il tasto principale prende la sfumatura dei vostri due colori (prima di sceglierli rosa e lilla), come nel resto del redesign; dietro, una luce tenue dei due colori. La barra dei passi è in quattro pezzi, dal tuo colore verso quello dell'altra persona.
- **Di giorno:** tasti e barra in ceralacca, campi sul foglio, il posto vuoto dell'altra persona disegnato in inchiostro (prima quasi non si vedeva), i colori di «Chi sei in US?» nei loro toni di giorno, i menu del compleanno chiari.
- **Testi:** titoli a 38 px (36 nei passi, 34 «Crea il tuo account»), le parole in corsivo dello stesso colore del titolo; le etichette dei campi in parole normali, non più in maiuscolo; la casella dei 18 anni in un riquadro.

Restano come prima: l'ordine dei passi e i numeri «1 di 4», «2 di 4» del codice, i link «Indietro» ed «Esci» in basso, la preparazione del telefono e l'intro dopo «Entra in US».

Niente SQL, niente Edge, niente build delle app.

**Test:** `tests/primo-accesso-redesign.test.js` (simbolo al posto dei due cerchi, personaggi alla porta, tasto con la sfumatura di notte e ceralacca di giorno); in `tests/dc-primo-first-run-browser.test.js` il titolo dell'account ora è 34 px da 375 px in su.

### «Crea il tuo account» su una riga, e i campi del primo accesso chiari di giorno (02/12)

**Stato:** in staging con la PR #340, sopra `fix/primo-accesso-giorno` (#339). Punto 14 del giro dei problemi; il founder il 02/12: «sistemiamo il titolo e crea il tuo account».

**Cosa cambia nel sito:**
- **Titolo:** sui telefoni da 375–390 px (e a 320) «Crea il tuo account» non ci stava su una riga per pochi pixel e andava a capo a metà («Crea il / tuo account»). Ora solo questo titolo si rimpicciolisce quel tanto che basta per restare su una riga (42,7 px a 390); da 412 px in su resta a 44 px, e i limiti per gli schermi piccoli e bassi valgono ancora.
- **Campi in Giorno:** col primo accesso di giorno (#339) i campi, i menu a tendina (compleanno, «Insieme dal») e la casella «Ho almeno 18 anni» erano ancora disegnati scuri dal telefono, perché `dc-primo.css` gli scriveva `color-scheme:dark`. In Giorno ora sono chiari e la casella si spunta in ceralacca. Di notte non cambia niente.

Niente SQL, niente Edge, niente build delle app.

**Test:** in `tests/dc-primo-first-run-browser.test.js` il titolo su una riga a 320, 375, 390 e 412 px, a 44 px dove ci sta (col codice di prima fallisce); `tests/primo-accesso-giorno-browser.test.js` controlla che in Giorno campi e casella siano chiari e di notte scuri.

### Il primo accesso segue il tema del telefono (02/12)

**Stato:** in staging con la PR #339 (ramo `fix/primo-accesso-giorno` da `cef129d4`). Punto 11 del giro dei problemi; il founder il 02/12: «sistemiamo il primo accesso scuro».

**Cosa cambia nel sito:** col telefono in tema chiaro (Aspetto «Automatico», quello di partenza) i primi passi restavano scuri, perché `giorno.css` gli imponeva i colori della notte «finché non avranno un loro disegno di giorno». Ora seguono Giorno come il resto dell'app: il giro iniziale coi personaggi, l'accesso, Tu, Voi, Chi sei in US?, l'attesa del partner col codice, la preparazione del telefono e il blocco col dito sono su carta, con l'inchiostro e i bottoni in ceralacca. Col telefono scuro non cambia niente. Le foto a schermo intero e la fotocamera restano scure, come la galleria del telefono. Niente SQL, niente Edge, niente build delle app.

**Provato:** un giro automatico delle 16 schermate del primo accesso in Giorno (giro, accesso, Tu con errore, Voi, crea, unisciti, Chi sei, attesa con e senza codice, preparazione colore/distanza/pronto, «Ora siete in due»), con le schermate e il contrasto di ogni testo misurato: nessun testo sotto la soglia. Il blocco col dito non l'ho visto dal vivo.

**Test:** `tests/primo-accesso-giorno-browser.test.js` (nuovo: col telefono chiaro il giro è su carta col titolo in inchiostro, col telefono scuro resta notte; col codice di prima fallisce); `tests/aspetto-giorno-notte.test.js` aggiornato.

### Il fumetto di US non copre più il countdown (02/12)

**Stato:** in staging con la PR #338 (ramo `fix/fumetto-countdown` da `3d6dd121`). Punto 8 del giro dei problemi, scelto dal founder il 02/12 («Fumetto sul countdown»).

**Cosa cambia nel sito:** in Oggi il fumetto di «US vi ricorda» esce dall'isola proprio dove sta il countdown, e lo copriva tutto a 360 px e per metà a 390 px. Ora, finché il fumetto è aperto, il countdown scende sotto il fumetto se c'è spazio prima della colonna in basso (didascalia, Come stai, domanda di oggi); sui telefoni più piccoli (320 px) non c'è spazio e il countdown si fa da parte sfumando. Quando il fumetto si chiude torna al suo posto. Col movimento ridotto si sposta senza animazione. Niente SQL, niente Edge, niente build delle app.

**Test:** `tests/fumetto-countdown-browser.test.js` (nuovo: 360×640 e 390×844 il countdown sotto il fumetto e sopra la colonna, 320×568 sfumato, poi di nuovo al suo posto; col codice di prima fallisce).

### Giro dei problemi del 02/12: correzioni

**Stato:** ramo `claude/giro-problemi-36b3e9` da staging (`742eb9a4`). Elenco e prove in `docs/audit/2026-12-02-giro-problemi.md`. Ci sono due commit: `ad288742` per il server e il successivo per il sito. **Su staging dal 02/12** (via del founder): PR #337 unita (`3d6dd121`), migrazione `20261202114552_giro_problemi_server` applicata (run 46887696150), Edge `us-ricorda-push-worker` e `invite-reminder-job` pubblicate (run 46890962634).

**Cosa cambia nel sito:**
- **Android con WebView vecchia** (visto in produzione: 7 errori di una persona): piccoli rimedi caricati per primi (`crypto.randomUUID`, `Array/String.prototype.at`, `Object.hasOwn`). Sui telefoni con Android 8–11 mai aggiornati tornano countdown, bacheca, ricerca di Ricordi e foto.
- **Attesa del partner in Notte:** il fumetto sotto i personaggi aveva il testo crema su crema, sembrava vuoto. Ora si legge. All'arrivo il titolo non ha più il rettangolo bianco del focus.
- **Inglese:** Play Us è tutta tradotta, compresa la scritta «love you» disegnata sulla foto. Tradotti anche «Va bene ›» del fumetto, «For Bea» in Lasciato per te e i nomi degli adesivi per il lettore di schermo. Il test della traduzione ora controlla anche play-us, cosa-di-oggi, lavagna e think-reward.
- **Oggi senza rete:** con il banner «Sei offline» il fumetto di US non gli finisce sopra.
- **Noi in inglese su schermo stretto:** «The board» resta su una riga e nel calendario c'è «54 mo.» invece di «54 month» tagliato.
- **Aree di tocco:** i link Termini e Privacy sono più alti, la scelta della carta del post-it è a 40 px.
- **Senza rete all'avvio:** quando la rete torna, la schermata d'errore riprova da sola, senza bisogno di toccare Riprova.
- **Gioca:** la home dei giochi si ricarica ogni 45 s solo con Gioca aperto. Altrove al massimo ogni 4 minuti (prima erano ~80 chiamate all'ora per telefono).
- **Play Us:** se l'invio fallisce, la risposta lampo e «Pronti» tornano toccabili. Si vede un messaggio se si mandano troppi inviti.
- **Lavagna:** un errore imprevisto in un salvataggio non blocca più quelli dopo.
- **Sito/PWA:** il service worker tiene una copia di supabase-js da jsDelivr, così l'app parte anche senza rete con la cache del browser svuotata.
- Non si spedisce più un'immagine sorgente da 556 KB che il client non usa.

**Cosa cambia nel server (migrazione `20261202114552_giro_problemi_server.sql` + 2 Edge):**
- Play Us: durante la tappa non si vedono più le mosse del partner, quindi non si può copiare. Le risposte lampo si vedono solo dopo aver risposto o a tempo scaduto. Il punteggio del labirinto si scrive una volta sola, al massimo 3000. Al massimo 6 inviti all'ora per coppia.
- `apri_pacchetto_v1` dà punti solo se il pacchetto ha almeno una carta.
- «Scarica i miei dati» comprende anche i post-it della bacheca, le mosse di Play Us e i silenziamenti di «US vi ricorda».
- `search_path = ''` sulle due funzioni delle preferenze delle notifiche.
- `us-ricorda-push-worker` e `invite-reminder-job` confrontano la chiave del cron a tempo costante.
- Tipi corretti per il controllo Deno di `delete-account` e `native-push-env` (non provato in locale: qui Deno non c'è).

**Ordine:** prima la migrazione, poi il sito, poi le due Edge. Il sito nuovo funziona anche col server vecchio. Con il sito vecchio e il server nuovo Play Us regge lo stesso, perché ogni mossa tocca la sessione e l'altro telefono si aggiorna, ma la risposta lampo del partner compare solo alla mossa successiva.

**Non cambiato di proposito:** gli strumenti della lavagna restano a 34 px di larghezza sotto i 360 px (l'altezza è già 44); «Allow public access» di Realtime va controllato a mano nel dashboard.

**Test:** `tests/giro-problemi-server-db.test.js` e `tests/same-secret.test.mjs` sono nuovi. Aggiornati export, bilanciamento, catalogo e `i18n-coverage`.

**Da provare sui telefoni:** una partita di Play Us a due su staging; il fumetto d'attesa in Notte; un Android vecchio (WebView sotto la 92) per countdown e bacheca.

### Intro e busta del mese su Android (01/12)

**Stato:** in staging (#336, merge `742eb9a4`, 01/12). Richiesta del founder il 01/12, guardando l'app su Android: nell'intro il tasto della bolla «esce fuori e non è ben centrato»; la busta delle carte «non si taglia bene».

**Cosa cambia nel sito:**
- **Intro:** con tutte le tappe i puntini da soli erano larghi circa 180 px, e su un telefono da 360 px il tasto (Andiamo, Avanti, Fine) usciva dalla bolla fino a 35 px. Ora i puntini stanno su una riga loro, centrati, e sotto ci sono «Salta» a sinistra e il tasto a destra, dentro la bolla su qualunque telefono.
- **Busta del mese:** il taglio era una riga dritta e la striscia si alzava tutta insieme, ruotando sull'angolo destro, compresa la parte non ancora strappata (a destra restava un buco). Ora il bordo è strappato a dentini, a riposo la busta è intera senza fili, e la striscia si piega solo fin dove è arrivato il dito, mentre il resto rimane attaccato. A strappo finito vola via intera, come prima.

Solo sito: niente SQL, niente Edge, niente app nuove.

**Test:** `tests/intro-busta-android-browser.test.js` (nuovo, a 360 px: tasti dentro la bolla e puntini centrati; busta coi dentini, piega solo della parte strappata). Tutti e due falliscono col codice di prima.

**Da provare sui telefoni:** l'intro (Profilo › Rivedi l'intro) e lo strappo di una busta su un Android stretto.

### Nuovo livello coi personaggi e tastiera più pulita (30/11)

**Stato:** in staging (#335, merge `d252b9f9`, 01/12). Richiesta del founder il 30/11: l'aumento di livello era ancora col disegno vecchio («ci devi mettere gli omini, i personaggi, no i cerchi»), controllare il resto, migliorare l'apertura della tastiera su Android e soprattutto su iPhone.

**Cosa cambia nel sito:**
- **Nuovo livello:** via i due cerchi che giravano e si fondevano in «Noi». Ora i vostri due personaggi entrano dai lati, saltano insieme con la festa, partono i coriandoli nei vostri due colori e il numero del livello gira sopra di loro. Sopra il titolo «Il vostro angolo», non più «Nuovo livello di Sintonia»; lo sfondo prende i vostri due colori. Di giorno e di notte; col movimento ridotto si vede subito la festa.
- **Gioca, «Aspettiamo…»:** al posto dei due cerchi i due personaggi.
- **Profilo:** la notifica che si chiamava ancora «La sfida della settimana» ora è «Idee di Noi» (è quella che arriva quando l'altra persona segna un'idea fatta insieme); «Vi vedete spesso?» dice che serve per il prossimo incontro in Noi, non più per la sfida.
- **L'isola in alto (01/12, founder: «non è centrata» su iPhone):** quando si apre, i due personaggi e la scritta sono un blocco centrato, con lo stesso spazio ai due lati qualunque cosa ci sia scritto («Il vostro angolo», «Eccoti, Bea», in inglese). Prima stavano a 18 px dal bordo sinistro e il vuoto finiva tutto a destra. Il «×N» dei cuoricini, la punta del fumetto e il punto dove arrivano i cuoricini seguono il blocco.
- **Tastiera, tutti e due i telefoni:** l'app capiva che la tastiera era aperta confrontando con l'altezza della pagina, ma nelle app Android e iPhone anche quella si restringe con la tastiera, quindi non se ne accorgeva mai: la barra col cuore restava sopra la tastiera. Ora confronta con la pagina intera vista prima, e coi segnali del plugin la barra se ne va mentre la tastiera sale.

**Cosa cambia nelle app (serve un AAB e una build TestFlight nuovi, 1.6.1):** il plugin ufficiale `@capacitor/keyboard` 8.0.6.
- **iPhone:** la pagina si accorcia insieme alla tastiera invece di essere spinta in su (finiscono la pagina che scivolava sotto i fogli e i salti); dietro i tasti il colore della pagina invece del bianco; tastiera chiara di Giorno e scura di Notte; via la barra «‹ › Fine» sopra i tasti, e un tocco fuori dai campi chiude la tastiera.
- **Android:** gli avvisi «la tastiera sta per aprirsi/chiudersi» prima che si muova. La WebView la ridimensionava già Capacitor 8.
- Il sito nuovo funziona anche con le app vecchie, senza il plugin: lì vale solo il confronto con la pagina intera.

Niente SQL, niente Edge.

**Test:** `tests/livello-tastiera-browser.test.js` (nuovo: il livello coi personaggi; la tastiera vista quando tutta la pagina si restringe, che col codice di prima fallisce, e gli eventi del plugin; l'isola aperta centrata, anche con «Eccoti», coi cuoricini e la punta del fumetto al loro posto: anche questo fallisce col codice di prima); `ios-native-baseline` (configurazione e file nativi del plugin), `weekly-challenge-client` e `us-human-ui-02` aggiornati.

**Da provare sui telefoni:** tastiera in un foglio (domanda di oggi, Lasciato per te, post-it) su Android e su iPhone (Bea, TestFlight): la barra sparisce, il campo resta sopra i tasti, il tocco fuori chiude.

### Icona nuova anche su iPhone (28/11)

**Stato:** in staging (#333, merge `09d401df`, 29/11). Richiesta del founder il 28/11: «la devi mettere anche nell'apk e nel file ios».

**Cosa cambia:** l'iPhone mostra la stessa icona di Android 1.6.0, cioè il simbolo con la cornice su bianco, con la cornice sul bordo dell'icona (scelta del 25/11). Prima aveva ancora il logo senza cornice del 04/11. `scripts/build-ios-brand-assets.py` ricava `AppIcon-1024.png` da `us_adaptive_foreground_v3` (il derivato Android del simbolo approvato `us-symbol-master-v1`). Le icone a scelta Notte, Oro e Neon e la splash non cambiano. Su Android l'icona è già nell'AAB 1.6.0.

**Serve una build TestFlight nuova** (1.6.1): l'icona di iOS sta nel pacchetto dell'app, il sito non basta. Niente SQL, niente Edge.

**Test:** `tests/ios-native-baseline.test.js` e `tests/ios-store-v1.test.js` ora seguono la catena simbolo approvato → derivato Android v3 → icona iOS.

### Tre ritocchi visti nelle schermate per Play (28/11)

**Stato:** in staging (#332, merge `c1e23d1d`, 28/11). Difetti trovati dalla chat Produzione facendo le schermate per Play (app vera nel browser, 360×640 @3x); il founder: «Sì, passali». Solo stile e un calcolo di altezza, niente server.

**Cosa cambia:**
- **Oggi:** il titolo del countdown («giorni · Il nostro viaggio…») e la didascalia della foto non hanno più il rettangolo scuro dietro le parole. Tagliavano la loro ombra sfocata insieme al testo troppo lungo; ora l'ombra ha spazio dentro il riquadro, i «…» restano e niente si sposta. In Notte e in Giorno.
- **Ricordi › Bacheca:** su schermi bassi (360×640) «Adesso», «Tutta la storia» e la mappa piccola finivano sotto la barra in basso. Ora la bacheca finisce sempre sopra la barra e il cuore, dovunque cominci nella pagina, anche ruotando il telefono.
- **Play Us:** la «×» per chiudere è al centro del suo cerchio (ora è l'icona a un tono, non una lettera). Nel riepilogo, a 640 px di altezza «Avanti» resta visibile in fondo invece di essere tagliato finché non si scorre.

## Patch 1.6.0: il redesign, i personaggi e Play Us (28/11/2026)

**Stato:** ramo `release/1.6.0` da `main` (`ad778f78`) con dentro tutto staging (`1e5eb72a`, PR fino alla #330), su GitHub con la PR #331 verso `main`, non unita. «Sì, prepariamo» del founder il 28/11. Niente ancora in produzione: SQL, funzioni, sito, AAB e TestFlight aspettano ciascuno il suo via in chat.

**Riallineamento:** i 15 conflitti del merge si risolvono tutti con la versione di staging. Il 23/11 staging è ripartito dai file di main `ad778f78` (commit `9cdae71a`) e main da allora non è cambiato, quindi i fix iOS di main (widget W0+W1, firma e invio TestFlight, fogli con la tastiera) sono già dentro. Dopo il merge l'albero è uguale a staging, più questa nota e le Novità. Dopo l'uscita, main va riunito in staging lo stesso giorno, così i due rami tornano uno.

### Novità per Play (1.6.0)

**Italiano (it-IT):**
US ha un aspetto nuovo. Ognuno di voi ha il suo personaggio, coi vostri colori, e di giorno e di notte. Arriva Play Us: giocate insieme dal vivo, ognuno dal suo telefono. In Gioca ogni giorno tre gettoni e tante domande a scelta. Ricordi diventa a polaroid con la vostra bacheca, Noi ha la lavagna coi post-it e US vi ricorda i vostri momenti.

**English (en-US):**
US has a new look. Each of you has your own character, in your colours, by day and by night. Meet Play Us: play together live, each on your own phone. In Play, three tokens every day and plenty of multiple-choice questions. Memories turns into polaroids with your own board, Us gets a whiteboard with sticky notes, and US reminds you of your moments.

### Novità in app (id `1.6.0`)

Titolo «US si è aggiornata». Voci (in `app.js` `US_WHATS_NEW`, inglese in `i18n-en.js`):
- US ha un aspetto nuovo: ognuno di voi ha il suo personaggio, coi vostri colori. In Profilo › Aspetto scegliete Giorno o Notte.
- Play Us: giocate insieme dal vivo, ognuno dal suo telefono. In Gioca ogni giorno tre gettoni e domande a scelta.
- In Ricordi le vostre foto diventano istantanee con la vostra bacheca, e Noi ha la lavagna coi post-it. (Niente «polaroid» nel codice: lo vieta `m12a-game-ricordi-motion`.)
- US vi ricorda i vostri momenti, e i widget mostrano i vostri personaggi.

### Ordine in produzione

Vincolo: dal 27/11 (in staging, entra in main con questa patch) i workflow «Supabase SQL (manual)» ed «Supabase Edge deploy (manual)» in production accettano solo `ref` = `main`, avviati da `main`. Quindi il codice deve essere su `main` **prima** di SQL ed Edge, ma il sito nuovo non deve uscire prima del server. Soluzione proposta: fermare per un'ora la pubblicazione automatica di Cloudflare Pages su `main`.

0. **Controlli in sola lettura (fatti il 28/11, vedi sotto)** e via del founder.
1. **Cloudflare Pages, progetto `us`:** sospendere le pubblicazioni automatiche della produzione (Impostazioni › Build › Production deployments). Lo fa il founder dal pannello.
2. **Build id:** `us-rilascio-20261128-110` (28/11).
3. **Merge su `main`** di `release/1.6.0` (PR, CI verde). Col punto 1 il sito di `www.uscouple.app` resta la 1.5.1.
4. **34 migrazioni, una per run**, workflow «Supabase SQL (manual)», target production, ref `main`, conferma PRODUZIONE. Le funzioni Edge segnate vanno pubblicate nel punto indicato:
   1. `20261115183900_personaggi_forma_e_colori` (5 profili su 20 cambiano colore: 3 rubino → prugna, 2 cielo → blu; il sito vecchio non salva più oro, cielo e rubino)
   2. `20261120232852_personaggi_guardaroba`
   3. `20261123231417_personaggi_scala_premi`
   4. `20261124233000_calendario_ci_vediamo`
   5. `20261125120000_couple_notes_posto`
   6. `20261125200000_us_vi_ricorda_v1`
   7. `20261125230000_us_bacheca_v1`
   8. `20261126000000_premi_oggi_effetti`
   9. `20261126010000_premi_simbolo`
   10. `20261126020000_premi_temi_countdown`
   11. `20261127092454_invito_14_giorni`
       → **Edge `invite-reminder-job`** (legge la chiave del cron creata qui; va pubblicata prima del cron)
   12. `20261127092908_invito_promemoria_cron` (crea nel Vault `us_invite_reminder_cron_key`; `us_project_url` di produzione già giusto)
   13. `20261127093503_push_ricorda_personaggio`
       → **Edge `us-ricorda-push-worker`**
   14. `20261127093507_ricorda_push_cron` (crea `us_ricorda_push_cron_key`)
   15. `20261127093508_prima_settimana`
   16. `20261127120000_us_battute_mute_bacheca`
   17. `20261127122511_bacheca_postit_ricerca`
   18. `20261127130000_premi_apostrofi`
   19. `20261127141307_cuori_ti_penso`
   20. `20261127152323_widget_ti_penso_ripetuto`
   21. `20261127184444_gioca_intesa_v1`
   22. `20261127184637_come_stai_risposta`
   23. `20261127184701_come_stai_muto`
   24. `20261127202326_il_vostro_mese`
   25. `20261127230104_mese_posti_coordinate`
   26. `20261128090123_play_us_v1` (regole su `realtime.messages`: oggi in produzione non ce n'è nessuna, RLS attivo)
   27. `20261128101816_play_us_punti`
   28. `20261128104908_contenuti_1_2` (si ferma da sola se le tre funzioni non sono quelle controllate: in produzione le due che esistono hanno l'md5 atteso, `play_us_answer` arriva dalla 26)
   29. `20261128104932_bilanciamento_v1`
   30. `20261128113629_contenuti_plus_vetrina`
   31. `20261128115152_contenuti_hot`
   32. `20261128122730_domande_a_scelta` (141 domande: 76 già in produzione col testo atteso, le altre 65 arrivano dalla 28 e dalla 31)
   33. `20261128125827_ritocchi_testi`
   34. `20261128141224_sfida_settimana_spenta` (toglie il cron `us-weekly-challenge-hourly`; applicata su US-STAGING il 28/11, run 46154312574, dove il cron non c'era e non è cambiato niente)
       → **cancellare la funzione `weekly-challenge-job`** dal progetto di produzione (`supabase functions delete weekly-challenge-job --project-ref iiakdfsxpywdkxravqjh`): non va più pubblicata. Il codice resta nel repo per ora.
5. **Le altre 14 funzioni Edge**, workflow «Supabase Edge deploy (manual)», ref `main`, PRODUZIONE, mai `s3-staging-send-web-push`. Sono tutte quelle il cui codice (o un file di `_shared` che importano) è cambiato dalla 1.5.1:
   `send-web-push` (tipi `play_invite`, `postit`, `bacheca_postit`, Come stai, segnali dei widget), `widget-think-send` (Ti penso ×N), `widget-device-token`, `delete-account`, `leave-couple`, `account-deletion-worker`, `export-my-data`, `calendar-reminders-worker`, `daily-question-push-worker`, `game-v2-push`, `game-v2-push-worker`, `left-for-you-push-worker`, `monthiversary-job`, `us-widget-state` (curva nuova dei livelli; spegne il widget Scriptable di Bea, deciso dal founder il 28/11).
6. **Sito:** riattivare le pubblicazioni di Cloudflare e pubblicare il commit di `main`; controllare che `www.uscouple.app` serva il build id nuovo e che le Novità dicano `1.6.0`.
7. **AAB 1.6.0** (workflow «Android Play bundle», versionName 1.6.0) e **TestFlight 1.6.0** (`ios-testflight.yml`) dallo stesso commit di `main`. Servono tutte e due: barra di stato, widget col redesign, testo grande, Ti penso ×N, widget aggiornati ad app chiusa.
8. **Dopo:** prova di Bea su TestFlight; main riunito in staging; nota svuotata; `docs/CURRENT_STATE.md` aggiornato (fermo al 09/11); memoria.

### Controlli in sola lettura sulla produzione (28/11, Supabase CLI, solo SELECT)

- **md5 delle funzioni di `contenuti_1_2`:** `private.game_v2_candidates` = `585d2aa6…` e `public.start_swipe_round` = `e408d3e8…`, uguali ai valori controllati; `public.play_us_answer` non c'è ancora (la crea `play_us_v1`). Nessuna migrazione prima della 28 ridefinisce le prime due.
- **Le 141 domande di `domande_a_scelta`:** 76 sono in produzione con versione, italiano e inglese uguali a quelli che la migrazione si aspetta; le 65 che mancano sono tutte inserite da `contenuti_1_2` (57) e `contenuti_hot` (8). Nessuna diversa.
- **`realtime.messages`:** RLS attivo, nessuna regola oggi: dopo `play_us_v1` ci saranno solo `us_couple_channel_listen` e `us_couple_channel_send`.
- **Vault:** `us_project_url` = `https://iiakdfsxpywdkxravqjh.supabase.co` (quello che i due cron richiedono); le chiavi `us_invite_reminder_cron_key` e `us_ricorda_push_cron_key` non ci sono ancora (le creano le migrazioni 12 e 14).
- **Funzioni che le migrazioni richiedono:** `private.current_couple_id()` e `private.couple_has_plus(uuid,timestamptz)` ci sono.
- **Colori:** 20 profili; 11 senza colore, 3 rubino, 2 cielo, 2 salvia, 1 lilla, 1 pesca.
- **Cron attivi (10):** fra questi `us-weekly-challenge-hourly` e `us-widget-scriptable-state-expiry`.
- Query in `docs/store/US_CONTROLLI_1_6_0.sql`; da rifare subito prima del punto 4 se passa del tempo.

### Rischi e decisioni prima del via

- **Play Us (founder, 28/11: «la proviamo diretto su produzione e TestFlight»):** esce con la 1.6.0 senza una prova a due telefoni su staging. Va provato subito dopo il rilascio, Francesco su Android e Bea su TestFlight; se non va, si nasconde con una patch.
- **`us-widget-state` (founder, 28/11: «scriptable si spegne, Bea ha i widget di iOS ormai»):** si pubblica, e il widget Scriptable di Bea smette di funzionare. Restano in produzione `widget-scriptable-setup` e il cron `us-widget-scriptable-state-expiry`, che non fanno danni: si possono togliere dopo.
- **Sfida della settimana (founder, 28/11: «spegnila e la puoi anche eliminare»):** la migrazione 34 toglie il cron e la funzione `weekly-challenge-job` si cancella dal progetto. Tabelle, foto collegate e punti già presi restano. Togliere del tutto la sfida (tabelle, funzioni SQL, `weekly-challenge.js` e il codice della funzione) cancella dati delle coppie: è un lavoro a parte, prima su staging.
- **Colori:** 5 persone vedranno il loro colore cambiare (rubino → prugna, cielo → blu).
- **Durata:** 34 migrazioni, 16 funzioni e una cancellazione sono una cinquantina di passi, un'ora circa. Nel frattempo è online il sito vecchio con il server nuovo: quasi tutte le migrazioni aggiungono, ma alcune cambiano dati che il sito vecchio legge (colori, accessori fuori dalla scala nuova, curva dei livelli di `bilanciamento_v1`). Conviene farle di sera, quando l'app si usa poco.
- **Test:** `npm test` sul ramo in locale, con le Novità 1.6.0: 3139 test, 3090 passati, 0 falliti, 49 saltati; `npm run build:cloudflare-pages` passa; `git diff --check` pulito. Nella prima prova era fallito `dc-primo-first-run-browser` (un foglio di conferma copriva «Entra in US» con la macchina carica): rilanciato da solo passa, ed è da tenere d'occhio. In CI la suite completa gira sulla PR verso `main`.

## Le voci della 1.6.0 (raccolte su staging dal 15 al 28/11)

### Contenuti 1.4: domande a scelta in Gioca (28/11)

- **141 domande aperte diventano a scelta**, con 3 o 4 risposte brevi in italiano e inglese: 44 Ridete, 54 Scopritevi, 14 Confrontatevi, 29 Rivivete. Dove serviva la domanda è stata riformulata un poco, nel suo tema; Plus, tema e profondità restano com’erano. **Restano aperte** solo le 25 longitudinali (quelle riproposte mesi dopo con «cosa avevate risposto») e 22 di Rivivete che chiedono un dettaglio di un vostro ricordo preciso (Rivivete ne tiene 25); la domanda di oggi, le domande scritte dalla coppia ed «E se…» non cambiano. Stesso id con versione + 1: le partite già giocate tengono la loro copia (domanda aperta e risposta scritta) e restano leggibili; per chi legge in inglese quelle partite vecchie restano in italiano, come dopo ogni correzione di testo. Play Us pesca da molte più carte. Migrazione `20261128122730_domande_a_scelta` (solo aggiornamenti), dopo `20261128115152_contenuti_hot`; si ferma da sola se una domanda non è più quella attesa. Ramo `claude/domande-a-scelta`, solo locale.

### Contenuti 1.3: domande «hot» per US Plus (28/11)

- **50 domande nuove, tutte US Plus, italiano e inglese**, su due temi più maliziosi per coppie adulte: **Piccante** (flirt, attrazione, baci, seduzione, appuntamenti audaci) e **Desideri** (vicinanza, fantasie romantiche, coccole, sorprese a letto), 25 per tema: 12 Quanto mi conosci?, 8 Ridete, 8 Scopritevi, 8 Confrontatevi, 6 Rivivete, 8 Questo o quello. Suggeriscono, non descrivono: niente volgarità né parole esplicite (il test ha una lista di parole vietate). Quasi tutte brevi e a scelta, quindi arrivano anche in Play Us; nella vetrina Plus di Gioca compaiono come «Piccante» e «Desideri». Migrazione `20261128115152_contenuti_hot` (solo inserimenti), dopo `20261128113629_contenuti_plus_vetrina`; ramo `claude/contenuti-hot`, solo locale.

### US Plus in vetrina in Gioca (28/11)

- Le 72 domande Plus del contenuto 1.2 si giocano solo con US Plus, ma si vedono: in Gioca, sotto «Tutti i giochi», il riquadro «Sbloccabili con US Plus · 72 domande in più · 8 temi» con tre domande d’assaggio; toccandolo si leggono tutte, col lucchetto, divise per tema, con «Avvisatemi quando arriva». Con US Plus il riquadro sparisce. Migrazione `20261128113629_contenuti_plus_vetrina` (`get_plus_preview_v1`: solo il testo delle domande, nella lingua di chi legge).

### Il grande bilanciamento dei punti e dei premi (28/11)

**Stato:** ramo `claude/bilanciamento-v1`, da staging dopo la #325, solo commit locali, niente push. Una migrazione, `20261128104932_bilanciamento_v1` (ridefinisce le funzioni dei punti e del livello, il catalogo dei premi e il guardaroba; nessuna tabella nuova, nessun permesso nuovo), da applicare su staging insieme al web. Edge `us-widget-state` con la curva nuova. Il pacchetto web dentro le app cambia: serve un AAB nuovo e una build TestFlight con la stessa versione. Deciso sulla tavola approvata dal founder il 28/11.

**Cosa cambia:**
- **I punti:** la domanda di oggi vale 15 (prima 10); le partite a turni 15 la prima del giorno, 8 la seconda e la terza, 0 le altre; Play Us 25 la prima del giorno (prima 30), 0 le altre, e il suo ricordo non dà più i +10 della foto; Ti penso 3 a testa al giorno (prima 2); la busta del mese +20 la prima volta che la coppia la apre. Foto, impegni e traguardi restano uguali.
- **Livelli più vicini all’inizio:** il livello 2 arriva a 150 punti, poi 300, 475, 675… fino al 26 a 20075; dopo il 26 un livello ogni 5000 punti. Un premio per livello.
- **Una scala sola:** 2 Occhiali, 3 Battito, 4 Cappello, 5 Countdown Post-it, 6 Soffioni, 7 Fiocco, 8 Ti penso Cuori, 9 Sciarpina, 10 Ora d’oro, 11 Neve, 12 Occhiali da sole, 13 Due colori, 14 Gala, 15 Countdown Biglietto, 16 Foglie, 17 Cuffie, 18 Stagioni, 19 Stelle cadenti, 20 Coroncina, 21 Ti penso Lettera, 22 Lanterne, 23 Costellazione, 24 Countdown Filo rosso, 25 Corona, 26 Ricordi in volo. Il guardaroba ora si sblocca a livelli («Livello 9» invece di «1000 punti»); macchinetta, cento e festa restano legati ai loro momenti.
- **US Plus dà più gioco, non più punti:** le icone Neon, Notte e Oro sono solo per US Plus («Con US Plus»), fuori dalla scala.
- **Per chi c’è già:** quello che una coppia sblocca di colpo con la curva nuova risulta già visto (niente raffica di annunci); un accessorio indossato che con la scala nuova non è ancora sbloccato si toglie.

### Contenuti 1.2: più domande in Gioca, di più con US Plus (28/11)

**Stato:** ramo `claude/contenuti-1-2`, solo locale (niente push, niente staging). Migrazione `20261128104908_contenuti_1_2` da applicare prima su staging, poi in produzione a mano come le altre; si ferma da sola se una delle tre funzioni che riscrive (`private.game_v2_candidates`, `public.start_swipe_round`, `public.play_us_answer`) non è quella attesa. Va dopo Play Us (`20261128090123_play_us_v1`). Nessun cambio al client, nessuna build.

**Cosa cambia:**
- **188 carte nuove, italiano e inglese:** 32 per Quanto mi conosci?, 31 per Ridete, 32 per Scopritevi, 31 per Confrontatevi, 30 per Rivivete e 32 per Questo o quello, su otto temi: viaggi, casa, infanzia, cibo, musica e film, futuro, amici e famiglia, tenerezza. Ridete ha anche i «Se fossimo…». Molte sono brevi e a scelta, quindi arrivano anche in Play Us.
- **US Plus:** 72 delle nuove (38%, in ogni gioco e in ogni tema) le riceve solo una coppia con Plus attivo (`private.couple_has_plus`), nelle partite, in Per voi, in Questo o quello e in Play Us. Nessuna carta che c’era già è diventata Plus. L’interruttore `plus_on_sale` qui non conta: chi ha un Plus «beta» le vede già.
- **Play Us** non sceglie più le carte «Chi di noi due…» con i nomi nelle risposte: Play Us mostra il testo così com’è e si sarebbe letto `{francesco}`.

### Intro e collezione (28/11)

- **L’intro spiega tutto:** Noi (calendario, «Ci vediamo», lavagna, post-it), Ricordi (album, bacheca, mappa, lente), Gioca a turni con i tre gettoni, una tappa nuova per Play Us («Ti batto io, vedrai»), una per la busta del mese («Io faccio collezione di quelle rare») e US Plus più preciso: più partite e Play Us, più vestiti, una bacheca più grande, e chi non lo prende non perde niente. Anche in inglese.
- **«Carte» in Ricordi compare solo dopo la prima busta:** prima del primo mese la collezione non ha senso, quindi Ricordi ha tre schede.

### Il vostro mese come evento (28/11)

**Stato:** ramo `claude/bustine-evento`, da staging dopo la #324. Nessuna migrazione.

- **Niente più riga «Il vostro mese» in Gioca.** Quando finisce il mese (o l’anno) e la busta vi aspetta, compare da sola su Oggi, a ogni apertura di US, finché non la strappate; mai sopra l’apertura, l’intro, il blocco dell’app o Play Us. Strappata, le carte restano in Ricordi, «Le vostre carte»: lì un mese aperto mostra le sue carte e non si strappa di nuovo; una busta mai aperta resta lì ad aspettarvi.

### Play Us: giocare insieme, dal vivo (28/11)

**Stato:** ramo `claude/play-us-piano`, in staging. Migrazione `20261128090123_play_us_v1` (due tabelle, le funzioni `play_us_*`, le tabelle nella pubblicazione Realtime, regole sul canale privato `us-couple:<coppia>`), applicata su staging il 28/11. Edge `send-web-push` con il tipo `play_invite`, pubblicata su staging. **In produzione:** la migrazione a mano come le altre, `send-web-push`, un **AAB** (frase Android di `play_invite`: un’app vecchia mostra «Apri US per vedere le novità») e una build **TestFlight** con la stessa versione.

**Cosa cambia:**
- **Play Us in cima a Gioca:** la carta con i due personaggi, «1 partita oggi» e il pallino verde quando l’altra persona ha US aperta (solo quando la presenza funziona). «Sfida Bea» manda l’invito: notifica «Francesco ti sfida a Play Us ♡» e avviso dentro l’app, vale 3 minuti. Se accetta entrate in lobby (3, 2, 1).
- **Le 8 tappe, decise dal server:** 3 domande lampo da 10 s con il misuratore di intesa e la risposta dell’altra persona che si vede subito; una foto dalla fotocamera (o «Salta»: l’altra persona ritocca una vostra foto dai Ricordi); il ritocco della foto dell’altra persona con adesivi dei personaggi, pennarello e una scritta, che si scopre solo alla fine; «Quanto mi conosci» (rispondi per te e indovina lei); un vocale di 5 s o un gesto; il labirinto di 45 s (cuori, due nuvolette lente, quattro Ti penso dorati) con il punteggio dell’altra persona dal vivo; la rivelazione insieme delle due foto ritoccate, delle risposte, del vocale e della sfida; il ricordo.
- **Il ricordo:** la partita diventa un ricordo in Ricordi («Play Us · 28 novembre», con le due foto ritoccate), +30 al livello di coppia una volta sola, e chi vince sceglie un pegno dolce che finisce come post-it rosa sulla lavagna di Noi.
- **Una partita al giorno per coppia,** spesa dalla tappa 4 (un invito rifiutato o una partita lasciata prima non conta). Dopo: «Domani un’altra partita · Con US Plus potrete giocarne di più».
- **Se uno sparisce:** l’altra persona vede «… si è persa un attimo» e aspetta 60 s, poi la partita si chiude e salva quanto fatto. Una partita ridotta con × resta chiusa finché non tocchi «Rientra».

### Quiz più vivi (28/11)

**Stato:** ramo `claude/quiz-vivi`, da staging `a366dd37` (dopo la #322). Nessuna migrazione. Primo passo deciso col grill del 28/11 (D1–D2), prima di Play Us.

**Cosa cambia:**
- **Un tocco basta:** nei quiz a turni (Ridete, Quanto mi conosci, Scopritevi…) toccando una risposta si passa da soli alla domanda dopo; l’ultima chiede ancora «Conferma le risposte». Con la tastiera le frecce scelgono soltanto. Questo o quello resta com’è.
- **Il sentiero:** sopra la domanda il tuo personaggio cammina sulla barra del progresso, domanda dopo domanda, con un saltello a ogni risposta; in fondo l’altra persona ti aspetta, assonnata.
- **La rivelazione:** le due risposte arrivano da lati opposti e si incontrano; quelle uguali si accendono d’oro (e restano col bordo dorato), quelle diverse si toccano e si fermano vicine. In cima i due personaggi, con gli occhi a cuore se avete risposto uguale almeno alla metà. Con Riduci movimento niente animazioni.

### Ritocchi dall'APK del founder: Come stai, isola, cartina dei posti (28/11)

**Stato:** ramo `claude/ritocchi-28-11`, da staging `9636d6b1` (dopo l'integrazione #320), solo commit locali, niente push. Una migrazione, `20261127230104_mese_posti_coordinate` (ridefinisce soltanto `private.us_mese_card`: aggiunge coordinate e giorno ai posti della carta, nessuna tabella, nessun permesso nuovo), da applicare su staging insieme al web; senza la migrazione la carta dei posti mostra i nomi senza puntini, come prima. Il pacchetto web dentro le app cambia: serve un AAB nuovo e una build TestFlight con la stessa versione.

**Cosa cambia:**
- **Come stai in Oggi è una pillola sola,** con lo stesso vetro scuro della distanza (di giorno la stessa carta), stessa altezza e testo chiaro. A sinistra la faccina dell'altra persona e la sua parola («Bea · giù», oppure «Bea · ?» se non ha detto niente); il tocco apre il suo foglio. A destra, dopo una riga sottile, il tuo stato: senza stato «＋ Tu» col più rosa che batte piano (fermo con Riduci movimento), il tocco apre i 12 stati; con lo stato la tua emoji. Il gesto («🤗 Abbraccio») sta nella metà sinistra e quando manca spazio resta solo l'emoji. Sotto la sua larghezza leggibile (112–158 px secondo cosa mostra; quando serve il nome sparisce e resta la faccina) la pillola va nella riga dopo, come il «Come stai?» di prima. Oggi non si sposta e non scorre: confrontato con staging prima della #320 a 320, 360, 390 e 430 px, con e senza foto e impegno, cambia solo a 320 px senza stati (lì accanto a una distanza lunga non c'è posto).
- **Corretto un tocco rubato:** l'anello di tocco della pillola della distanza copriva tutta la riga, quindi toccando Come stai si poteva aprire la distanza.
- **Isola:** i due personaggi stanno al centro della loro finestra, con aria dal bordo sinistro; l'isola aperta è un po' più larga (232 px, meno sui telefoni stretti). I cuoricini del Ti penso, la coda del fumetto e il «×N» seguono le nuove posizioni.
- **Isola e Come stai, personaggi al centro (dallo screenshot del telefono):** nella barra «Il vostro angolo» i due personaggi non poggiano più sul fondo (uscivano di 4 px): stanno a metà altezza, un filo più in alto, e un po’ più piccoli (38 px) per avere aria. Nella pillola di Come stai la faccina sta al centro del suo cerchio, non più appoggiata sul fondo.
- **Calendario, «Fine · se vuoi»:** accanto a «Inizio · se c’è» c’è di nuovo l’ora di fine, facoltativa. Senza fine l’impegno non prende più un’ora inventata: si legge solo l’inizio («Sabato 28 novembre · 10:30», «Dentista 10:00» in Oggi). Nel database resta lungo un minuto (la tabella vuole una fine dopo l’inizio): nessuna migrazione. Per «cosa c’è adesso» in Oggi conta ancora un’ora; un «Ci vediamo» senza fine dura fino a fine giornata. Fine prima dell’inizio: «La fine deve venire dopo l’inizio.» «Quando» ora sta su una riga intera, Inizio e Fine sotto. Le app di prima, sul telefono dell’altra persona, mostrano «10:00–10:01» finché non si aggiornano.
- **Foto aperta di Ricordi, la foto prima di tutto:** il riquadro «Sulla bacheca» sotto la foto non c’è più. In alto a sinistra resta un post-it piccolo (quello di US o il primo, «+N» per gli altri; senza post-it uno tratteggiato «＋ Un post-it»): toccandolo si leggono tutti e si scrive il proprio. Sotto, «In bacheca ›» o «Appendi ›». Accanto a Salva c’è un occhio, «Solo la foto»: restano la foto, la X e l’occhio; di nuovo l’occhio, o un tocco sulla foto, e torna tutto.
- **Gioca, il gettone che spariva:** toccando un gioco il gettone volava via subito, ma la partita arrivava dal server dopo, senza segni d’attesa; se intanto si usciva da Gioca la partita si apriva in una pagina nascosta (e Oggi non scorreva più) e tornando restava solo «Ancora 2 su 3». Ora la carta toccata dice «Apro…» finché il server risponde; se Gioca non è più a schermo la partita resta nell’elenco come «Da giocare» e riprenderla non costa; dopo qualsiasi errore Gioca si rilegge, così i gettoni sono quelli veri.
- **Suoni pronti dall’apertura:** l’audio si prepara, muto, appena l’app è caricata; prima si preparava solo dopo il primo tocco e un momento libero (fino a 4 s), e i primi tocchi erano muti.
- **Intro più fluida:** nella tappa «Il vostro angolo» la barra si apre dopo mezzo secondo (prima 1,1 s di pausa) e la luce cresce insieme a lei invece di arrivare dopo; nella tappa «US» la barra resta aperta e la luce non gira più intorno a un posto vuoto; sotto l’intro la pagina mette in pausa le sue animazioni infinite (meno lavoro a ogni frame sul telefono); l’intro non parte più sopra l’apertura, così i due personaggi volano nell’isola prima. I cuoricini del Ti penso puntano al personaggio vero nell’isola.
- **La carta «Dove siete stati» del Vostro mese è una vera cartina:** paesi di Natural Earth 1:110m (pubblico dominio) in un file locale di 56 KB (18 KB compresso), caricato solo con il mese e mai nel precache, nessun servizio esterno. Si centra sui posti del mese: dall'Abruzzo intero per Chieti e Pescara fino al mondo per Pescara e Tokyo. Puntini veri, linea tratteggiata in ordine di data, nomi in corsivo, il timbro «N posti nuovi», i personaggi come puntine sul primo e sull'ultimo posto. Un posto senza coordinate resta scritto sotto («Anche: …»). Uguale nel visore e nelle immagini 9:16 da condividere.

### L'apertura che vi accoglie (27/11)

**Stato:** ramo `claude/apertura-accoglie`, da `claude/avvio-veloce` (serve il suo momento «app pronta»), non ancora spinto. Solo app (web): niente migrazioni, niente funzioni. Il pacchetto web dentro le app cambia, quindi serve un AAB nuovo e una build TestFlight con la stessa versione. Da provare sui telefoni veri: apertura da app chiusa (rete buona e rete lenta), «Riduci movimento» acceso, ritorno dopo più di un'ora.

**Cosa cambia:**
- **L'apertura di quando apri US da chiusa è nuova** (sostituisce l'«Apertura A» del 25/11). Parte uguale alla schermata di avvio, poi i vostri due personaggi escono da dietro il logo, si girano uno verso l'altro e tra loro nasce un cuore. Sul telefono c'è una vibrazione leggera quando nasce il cuore (se le vibrazioni sono accese nelle Impostazioni).
- **Vi saluta per nome:** «Buongiorno», «Buon pomeriggio», «Buonasera» o «Notte fonda», col tuo nome, e sotto «tu e <nome> · N giorni insieme». Nomi e data «Insieme dal» sono quelli salvati sul telefono l'ultima volta: il saluto non aspetta la rete. Senza nomi salvati (primo avvio, dopo l'uscita dall'account) resta solo il logo.
- **Non dura più un tempo fisso.** Prima erano sempre 1,9 s, anche se sotto la pagina era ancora vuota. Ora aspetta che la prima pagina sia pronta: almeno 1,4 s, al massimo 3,2 s. Se c'è da aspettare, i personaggi respirano e il cuore batte; dopo 2,1 s compare «Un attimo, vi preparo la giornata».
- **Alla fine i personaggi volano nell'isola in alto,** dove abitano, e l'app si apre da dietro con un leggero avvicinamento. L'isola resta aperta un paio di secondi e si richiude. Se l'isola non c'è o è coperta (l'accesso, il blocco con l'impronta, la coppia non completa) l'apertura sfuma come prima.
- **Con «Riduci movimento»** prima l'apertura non c'era; ora restano logo e saluto, poi una dissolvenza quando l'app è pronta (almeno 0,9 s).
- **Quando torni in US dopo più di un'ora** (non da chiusa) i personaggi saltellano nell'isola e la scritta diventa «Eccoti, <nome>» per circa 2,6 s, poi torna com'era. Non succede se l'isola è coperta o sta già facendo altro, né se torni prima dell'ora.
- All'uscita dall'account il telefono dimentica anche i nomi salvati per il saluto.

### Avvio più veloce (27/11)

**Stato:** ramo `claude/avvio-veloce`, dalla punta di staging `fac396a9`, non ancora spinto. Web e app: niente migrazioni, niente funzioni. Serve un AAB nuovo e una build TestFlight con la stessa versione (il pacchetto web dentro le app cambia, e su Android cambia il colore della WebView in `capacitor.config.json`). Da provare sui telefoni: avvio da app chiusa e ritorno dall'app di WhatsApp o dalla galleria, su Android e iPhone.

**Cosa cambia:**
- **L'app apre prima da chiusa.** Il codice e gli stili dentro l'app Android e iPhone ora sono compressi come sul sito: a ogni avvio il telefono legge circa 2,2 MB invece di 3,1 MB. Chi usa US in italiano non carica più il dizionario inglese (circa 230 KB), che prima bloccava la pagina prima del primo disegno. Nella prova sul PC (telefono simulato 4 volte più lento, rete finta con 150 ms per lettura, 7 avvii a testa, valore di mezzo) la domanda di oggi compare dopo 2,2 s invece di 3,5 s, l'app si sblocca dall'accesso dopo 1,7 s invece di 2,9 s, il primo colore della pagina arriva dopo 0,35 s invece di 0,53 s e i blocchi lunghi del telefono durante l'avvio scendono da 2,0 s a 0,9 s. Il PC era carico: nel caso migliore la differenza è più piccola (1,8 s invece di 1,9 s per la domanda). Sul telefono vero va riprovato.
- **Su Android niente lampo bianco** tra la schermata di avvio e la prima pagina: la WebView parte nel colore della splash (#26142E), come su iPhone già succedeva.
- **Tornare in US dopo pochi secondi non ricarica tutto.** Se US è rimasta in secondo piano meno di 30 secondi (una foto scelta dalla galleria, un messaggio su WhatsApp) non rilegge la domanda, la foto, il countdown, i widget e il resto: prima erano 16 letture al server a ogni ritorno, ora nessuna. Dopo 30 secondi o più si rilegge tutto come prima; il blocco con l'impronta, le notifiche toccate e i tratti della lavagna in attesa restano come prima, e ogni minuto la pagina in vista si aggiorna comunque.
- All'avvio «La cosa di oggi» si legge una volta sola invece di due.
- Per l'animazione d'entrata che verrà: un solo momento «la prima pagina è pronta» (Oggi con domanda e foto, oppure l'accesso o il blocco), al massimo 2,5 s dopo che Oggi si apre (8 s se qualcosa si blocca). Nessun cambio visivo per ora.
### L'intro racconta di più (27/11)

**Stato:** ramo `claude/intro-nuove-tappe`, verso staging. Tappe approvate dal founder il 27/11 («Approvo, vai»).

- **Tappe nuove:** distanza e batteria («così sai se un silenzio è solo un telefono scarico»), Come stai, e il Ti penso spiegato coi tocchi ripetuti («più tocchi, più cuori… e Bea legge quante volte l'hai pensata»).
- **US, l'app che si ricorda:** si ricorda le vostre date e i ricordi di un anno fa, e tiene la bacheca, mai più di una volta al giorno.
- **Finale con battuta su US Plus:** «più vestiti per me, più giochi, più cose vostre… è una sorpresa».
- Una tappa che non ha niente da mostrare viene saltata, per esempio la distanza se non la condividete. Chi ha già fatto l'intro la rivede dal Profilo.
### Gioca più piena: voi due, cosa avete scoperto, i giorni insieme (27/11)

**Stato:** ramo `claude/gioca-piena`, verso staging (dal tip fac396a9). Migrazione `20261127184444_gioca_intesa_v1` (una sola funzione in sola lettura, `get_game_intesa_v1`: niente tabelle, niente righe) da applicare su staging insieme al web; senza la migrazione Gioca funziona lo stesso (riquadro «Voi due» con la frase di attesa e i giorni presi dalle ultime partite). Solo web: nessun AAB o TestFlight necessario oltre al solito aggiornamento. Decisioni del grill del 27/11 (D1–D6, D15, D18).

- **In alto i gettoni e la settimana:** sotto i tre gettoni sette pallini, da lunedì a domenica; si accende il giorno in cui avete finito una partita tutti e due («3 giorni insieme questa settimana»). Un giorno vuoto non toglie niente: nessuna serie da perdere.
- **«Voi due»:** i vostri due personaggi, vicini e girati l'uno verso l'altro, e la vostra intesa: «Su 20 domande avete risposto uguale 14 volte», sulle ultime 20 risposte che si possono confrontare (le scelte fatte da tutti e due; le previsioni di «Quanto mi conosci?» e le risposte libere restano fuori). Mai chi ha vinto. Prima di cinque risposte: «Giocate qualche partita e qui vedrete la vostra intesa». I personaggi hanno la faccia di Come stai, sono contenti quando ci sono risposte pronte e dormono quando i gettoni sono finiti.
- **Ordine nuovo della pagina:** gettoni e settimana, Voi due, Vi aspetta (con tutti e due i personaggi), Oggi per voi, Cosa avete scoperto, Tutti i giochi, La vostra domanda e in fondo «Il diario delle partite» (prima «Partite completate»). Su un telefono piccolo (360×640) il tasto «Gioca» della prima carta si vede sopra la barra: la carta è più bassa e la descrizione resta all'etichetta.
- **«Cosa avete scoperto»:** due o tre risposte brevi delle ultime partite che hai già aperto («Tu Sushi · Bea Pizza», «Tutti e due Mare»), prima i giochi leggeri, una scelta nuova ogni giorno. Mai le previsioni, le domande profonde, quelle scritte da voi o le risposte lunghe. Un tocco riapre le risposte di quella partita.
- **Gettoni finiti:** al posto della pagina grigia, «Intanto rileggete…» con l'ultima risposta in cui avete scelto diverso, «Ne parlate stasera?», Lascia qualcosa e Ti penso, e «Rivedi la partita». Il riquadro dei gettoni dice ancora quando tornano; la riga di US Plus resta piccola.
- **Oggi per voi secondo come state:** se tutti e due siete felici o innamorati la prima carta è Ridete («Per ridere»); se uno dei due è giù, stanco o non sta bene è Rivivete («Con dolcezza»). Altrimenti l'ordine di oggi. Le altre carte restano nel loro ordine; con i gettoni finiti nessun cambio.
- **Tutti i giochi:** ogni gioco ha la sua scheda, con l'ultima volta («Giocato ieri») e, quando ci sono abbastanza risposte, «70% risposte uguali». Rivivete sta nella stessa griglia; «✓ Giocato» è nell'angolo della scheda.
- **Fine di una partita:** sotto le risposte «+15 per il vostro livello», i punti che il server dava già.
- La sfida fotografica della settimana resta nascosta.
### Come stai che conta (27/11)

**Stato:** ramo `claude/come-stai-vivo` (da staging fac396a9), commit locali, non pushato. Grill del founder del 27/11 (D7–D14, D16, D17, D19), voce in `docs/DECISIONS.md`.

**Da applicare, in ordine (su staging, ognuno col suo sì):**
1. migrazione `20261127184637_come_stai_risposta` (colonne della risposta su `member_status`, trigger, RPC `respond_member_status`);
2. migrazione `20261127184701_come_stai_muto` (il «Non dirmelo più» accetta `come_sta`, tiene tutti i tipi di prima);
3. funzioni: `send-web-push` (tipi `status_response` e `partner_status`), `game-v2-push` e `game-v2-push-worker`, `daily-question-push-worker`, `us-ricorda-push-worker` (le push che aspettano lavoro e studio). Usano i file condivisi `_shared/come-stai-push-core.mjs`, `notification-core.mjs`, `native-push-transport.mjs`, `widget-signal-core.mjs`, `game-v2-push-core.mjs`, `daily-question-push-core.mjs`, `us-ricorda-push-core.mjs`.
4. web (Cloudflare Pages). L’app nuova regge anche prima della migrazione: legge le colonne di prima e non offre il gesto finché le colonne nuove non ci sono.

Servono un **AAB** nuovo (frasi Android della risposta `status_*`, oggetti sui personaggi dei widget, segnale «status» ad app chiusa) e una build **TestFlight** con la stessa versione (oggetti e segnale «status» sui widget dell'iPhone). Senza, le app di prima mostrano l'avviso generico «Apri US per vedere le novità» per la risposta e scartano il segnale «status» (v3 sconosciuto: niente di visibile). Da provare sui telefoni: la notifica della risposta (Android e iPhone), il widget dell'altra persona che cambia col Come stai ad app chiusa, gli oggetti sui widget, la pausa delle notifiche di Gioca mentre si è «al lavoro».

**Cosa cambia** (versione più chiara approvata dal founder il 27/11, tavola «Come stai di US»; Oggi non si sposta: stessi posti di staging per i giorni, le righe e la domanda, controllati a 320, 360 e 390 px):
- **La seconda riga di Oggi è Come stai, tutta su una riga.** Prima la pillola dell'altra persona: la faccina vera del suo personaggio in un cerchio (con l'oggetto del suo stato), poi «**Beatrice** · giù ›»; senza stato «**Beatrice** · Come sta?». Accanto il bottone rosso del gesto con emoji e parola corta (Abbraccio, Riposati, Respira, Cuore, Festa, Forza!, Spacca tutto!, Buon viaggio, Buon appetito); il lettore di schermo legge la frase intera («Manda un abbraccio», «Manda «Riposati»»…). Dopo l'invio diventa «✓ Mandato», rosa chiaro, e non si tocca più. Poi la tua pillola: senza stato «Come stai?» con un puntino rosa che pulsa (fermo con Riduci movimento), con lo stato «😔 Tu · giù · Cambia». Per 3 ore dopo un gesto ricevuto, accanto, la pillolina rosa «🤗 da Francesco» (la frase intera nel titolo: «Francesco ti manda un abbraccio»; toccandola si sceglie il proprio stato). Mai a capo: se manca posto se ne vanno prima le tue parole («· Cambia», poi il resto), poi si accorcia con i puntini il nome dell'altra persona; sui telefoni più stretti, quando la riga è già occupata dalla distanza, restano la faccina e il puntino. La riga occupa le stesse righe di prima: non spinge mai su il resto di Oggi.
- **Il foglio dell'altra persona:** toccando la sua pillola si apre il suo personaggio grande con l'oggetto, «Beatrice è stanca» e sotto «😴 da 2 ore · fino alle 01:40» (la fine delle 12 ore), poi tre bottoni: il gesto con la frase intera («🌙 Manda «Riposati»», o «✓ Mandato» spento), Ti penso, Lascia un vocale (apre il vocale di Lasciato per te).
- **Il foglio dei 12 stati:** sotto il titolo «Beatrice lo vede subito, anche nel widget. Dura 12 ore.», e gli stati in due gruppi, «Come ti senti» (innamorato, felice, stanco, giù, nervoso, malato) e «Cosa stai facendo» (festa, lavoro, studio, palestra, viaggio, tavola).
- **Il gesto, uno per stato.** Giù o non sta bene → abbraccio, stanco → «Riposati», nervoso → «Respira, ci sono io», felice o innamorato → un cuore, in festa → 🎉, al lavoro o sui libri → «Forza!», in palestra → «Spacca tutto!», in viaggio → «Buon viaggio», a tavola → «Buon appetito». Chi lo riceve ha una notifica come un Ti penso («Bea: Ti mando un abbraccio», anche in inglese), un avviso dentro l'app, la pillolina accanto alla sua e per tre ore un cuoricino accanto al suo personaggio (occhi a cuore per il cuore, coriandoli per la festa). È l'unica notifica di Come stai: i cambi di stato restano senza notifica.
- **Le pillole di Oggi si leggono in tutti e due i temi:** di giorno il prossimo impegno e la distanza erano scritti scuri su vetro scuro; ora sono etichette di carta come la riga di Come stai.
- **I personaggi portano gli oggetti del momento,** nell'app e nei widget: al lavoro la valigetta, sui libri il libro, in palestra la fascia in testa, in viaggio la valigia, a tavola la forchetta, se non stai bene il termometro. In festa resta la faccia di festa. Di notte chi non sta bene non si addormenta: tiene la sua faccia e il termometro. Le facce cambiano subito quando cambia il Come stai (prima aspettavano fino a un minuto).
- **US se ne accorge:** quando l'altra persona è giù, non sta bene o nervosa da almeno 2 ore, US lo dice una volta sola, nel fumetto dell'isola: «Bea è giù da 3 ore. Un pensiero?». Toccandolo si sceglie Ti penso o il gesto del suo stato. Mai di notte, dentro la battuta al giorno di US vi ricorda, e si spegne con «Non dirmelo più» come le altre (in Profilo › Notifiche: «Quando la tua persona non sta bene»). Se le hai già mandato il gesto, non lo dice.
- **Oggi si adatta, poco:** al posto del prossimo impegno (mai di uno di oggi, e mai una riga in più: senza impegno non compare) può esserci un suggerimento leggero, uno solo: se l'altra persona è stanca o giù «🎙 Un vocale a Bea?» (apre Lasciato per te sul vocale); se siete tutti e due felici o innamorati «🎲 Una partita?» (apre Gioca). Se è in viaggio, la pillola della distanza dice «🚗 in viaggio».
- **Lavoro e studio rispettati:** mentre sei «al lavoro» o «sui libri» le notifiche che possono aspettare aspettano: le partite di Gioca, il promemoria serale della domanda di oggi e quelle di US vi ricorda. Arrivano quando lo stato finisce o scade (al massimo 12 ore), negli orari di sempre (Gioca 9–22, la sera della domanda fino alle 22, US vi ricorda fino alle 21). Ti penso, Lasciato per te, post-it e risposte al Come stai arrivano sempre.
- **Il widget dell'altra persona si aggiorna subito,** anche con l'app chiusa, quando cambi il tuo Come stai (avviso silenzioso, come per il cambio di look; su iPhone quando iOS lo consegna).
- **«In viaggio» e il calendario di Noi:** scegliendo «in viaggio» la scheda chiede «Lo segno nel calendario di Noi?»; «Sì, segnalo» apre l'impegno già scritto («In viaggio», oggi, tutto il giorno) e lo salvi tu, «No, grazie» chiude.
- Niente storico del Come stai: la risposta sta sulla riga dello stato e se ne va con lui.
### Il vostro mese: il pacchetto di carte del mese (27/11)

**Stato:** ramo `claude/il-vostro-mese`, verso staging, dalla tavola «Il vostro mese» approvata il 27/11. Ordine: 1) migrazione `20261127202326_il_vostro_mese` (nessuna funzione Edge, nessun cron); 2) il web. Servono un AAB nuovo e una build TestFlight con la stessa versione per condividere le immagini dall'app: arrivano due plugin ufficiali di Capacitor 8, `@capacitor/share` 8.0.3 e `@capacitor/filesystem` 8.1.6. Senza, l'app vecchia apre e guarda le carte come la nuova, ma per condividere dice che serve la nuova versione (su iPhone la condivisione del sistema può funzionare già ora). Da provare sui telefoni: strappo, vibrazione, condivisione su TikTok.

- **Il primo di ogni mese arriva un pacchetto** con le carte del mese appena finito; il 31 dicembre quello d'oro con le carte più belle dell'anno. Ognuno lo apre quando vuole: si strappa trascinando il dito lungo la linea in alto (o «Apri senza strappare»), si gira una carta alla volta e si lancia via; l'ultima è la rara, che trema, si gira d'oro e brilla seguendo il dito. Alla fine le carte si aprono a ventaglio.
- **Le carte** sono al massimo 10 e sempre vere: foto (al massimo 3), domande a cui avete risposto e che avete letto tutti e due (al massimo 2), una lettera tenuta, una prima volta segnata in Noi, una scelta uguale a Questo o quello, i vostri numeri, dove siete stati, l'intesa in Gioca. Vincono le cose fissate in bacheca, quelle tenute, le prime volte, le risposte lunghe, i posti nuovi e i cuori. Un mese con poche cose ha meno carte, mai inventate. La carta «Il vostro Come stai» non c'è: Come stai non tiene uno storico.
- **Le stesse carte per tutti e due,** scelte una volta sola. Si vede se l'altra persona non l'ha ancora aperto. Un pacchetto non aperto resta per sempre.
- **Le vostre carte** in Ricordi (scheda «Carte»): un album per anno, 12 posti e il posto d'oro; i mesi prima di voi restano chiari. Si arriva anche da Gioca («Il vostro mese», che dice «È arrivato il vostro novembre» quando c'è un pacchetto da aprire) e dalla fine dell'apertura.
- **Una carta alla volta:** toccando una carta del ventaglio (alla fine o nel mese della collezione) si apre grande; si scorre a destra e sinistra con «3 / 10»; su ogni carta «Metti in bacheca» (quando è un ricordo, una lettera o una risposta tenuta) e «Salva come immagine».
- **Condividi il mese:** un carosello 9:16 (1080×1920), la copertina più una immagine per carta, con «US · uscouple.app» in basso. Foto e risposte sono nascoste finché non accendi i due interruttori.
- Se un ricordo viene cancellato, la sua carta si spegne con «Questo ricordo non c'è più»: le carte tengono solo il riferimento, mai una copia di foto o testi. Chi esce dalla coppia o elimina l'account perde solo il segno di cosa ha aperto; i pacchetti restano alla coppia.
- Gratis. Vibrazione sì, suoni no. Con «Riduci movimento» niente tremolio, scintille e voli.

### I cuoricini volano nell'isola (27/11)

**Stato:** ramo `claude/cuori-verso-isola`, verso staging, dopo «I cuori» (#317) e i widget (#318). Solo app (web): niente migrazioni, niente funzioni, nessun AAB o TestFlight necessario oltre al solito aggiornamento del web. Da provare sui telefoni (US LIVE su Android, TestFlight su iPhone) che il volo resti fluido.

**Cosa cambia:**
- **Quando mandi un Ti penso ×N i cuoricini vanno nell'isola in alto,** dove vivono i vostri personaggi. Mentre tocchi il cuore della barra tutto resta come prima (cuoricini intorno al cuore e «×N»). Quando ti fermi, l'isola si apre, i cuoricini salgono in curve morbide dal cuore della barra e si rimpiccioliscono dentro il personaggio dell'altra persona: ha gli occhi a cuore, fa un saltello a ogni ondata che arriva e accanto ha «×5». Il tuo personaggio resta com'è. Circa due secondi dopo l'ultimo cuoricino l'isola si richiude nel simbolo US.
- Succede su Oggi, Noi, Ricordi e Gioca, dove l'isola si vede. Se l'isola non c'è o è coperta (Impostazioni, un foglio aperto, la coppia non ancora completa, Oggi a schermo intero), se sta già facendo altro (la prima occhiata, un livello nuovo, US vi ricorda che parla) o durante l'introduzione, i cuoricini volano come prima e l'isola resta com'è. Un livello nuovo che arriva in quel momento aspetta che l'isola si richiuda.
- Se il Ti penso non parte (niente rete), l'isola si richiude subito: non fa finta che l'altra persona l'abbia ricevuto.
- Con «Riduci movimento» niente volo: l'isola si apre per un attimo con gli occhi a cuore e «×N». Il messaggio «Ti penso ×5 inviato a <Nome>» resta quello di sempre; non si aggiunge niente da toccare.
### Widget Ti penso: i tocchi veloci contano anche su Samsung (27/11)

**Stato:** ramo `claude/widget-tocchi-samsung`, verso staging. Trovato dal founder sull'APK 1795795958: il widget contava un tocco solo.

- Mentre il cuore grande è aperto sopra la Home, ogni tocco vicino al widget conta come un altro tocco. Prima contava solo un tocco esattamente nel rettangolo del widget, e su Samsung le coordinate potevano essere un po' spostate: il tocco cadeva «fuori» e il cuore si chiudeva senza contare. Serve l'AAB nuovo.

### Ti penso ×N anche dai widget e nell'avviso Android (27/11)

**Stato:** ramo `claude/widget-ti-penso-ripetuto`, verso staging, dopo «I cuori» (#317). Ordine: 1) migrazione `20261127152323_widget_ti_penso_ripetuto` (dopo `20261127141307_cuori_ti_penso`, che aggiunge `think_taps`); 2) funzioni `widget-think-send` (accetta i tocchi) e `send-web-push` (il catalogo condiviso ora mette il numero nel pacchetto Android). La funzione nuova funziona anche prima della migrazione (manda 1 tocco) e quella vecchia anche dopo (la firma vecchia è coperta dal valore predefinito). Servono un AAB nuovo (widget Android e frase dell'avviso) e una build TestFlight (widget iPhone e Controllo) con la stessa versione; senza, i widget di prima mandano 1 come oggi. Da provare sui telefoni: Android (anche con l'app chiusa da tempo) e iPhone via TestFlight.

**Cosa cambia:**
- **Il cuore del widget si può toccare tante volte di fila,** su Android, su iPhone e dal Controllo «Ti penso» dell'iPhone (blocca schermo, Centro di Controllo, tasto Azione). A ogni tocco il widget mostra subito «×2», «×3»… e quando ti fermi per un secondo e mezzo parte un solo Ti penso con quante volte hai premuto; poi il widget dice «Inviato ×5» (o «Ricambiato ×5»). Su Android anche i tocchi sul cuore che si apre sopra la Home contano. Al 99° tocco parte subito.
- **Il widget di chi lo riceve dice quante volte:** «Bea ti ha pensato 5 volte»; sul blocca schermo dell'iPhone il cerchio mostra il cuore con «×5» e la riga sopra l'orologio «Bea ti pensa ×5». Con un tocco solo resta come prima.
- **L'avviso Android dice il numero:** «Bea ti ha pensato 5 volte ♡» (in inglese «Bea thought of you 5 times ♡») al posto di «tante volte». Il telefono riceve solo quel numero, e solo per questo avviso: mai nomi, testi o altro.

### I cuori: Ti penso ×N e il cuore che resta (27/11)

**Stato:** ramo `claude/cuori-ti-penso`, verso staging; migrazione `20261127141307_cuori_ti_penso` da applicare su staging prima delle funzioni; funzioni da deployare dopo: `send-web-push` e `widget-think-send` (tutte e due usano `_shared/think-web-push.ts`, che ora conta i tocchi, e il catalogo condiviso col tipo Android «tante volte»). Per avere la frase «tante volte» su Android serve un AAB nuovo (`UsPushNotices.java`); senza, Android dice ancora «ti sta pensando». Prototipo approvato: https://claude.ai/artifact/2NXZSrS4EypVcsAVBNDRVy.

**Cosa cambia:**
- **Ti penso ×N.** Il cuore in mezzo alla barra si può toccare tante volte di fila: a ogni tocco si schiaccia e rimbalza, escono cuoricini nei vostri due colori e sopra compare «×2», «×3»… A 3, 6 e 10 tocchi la scossa è più forte (più cuoricini, più luce, una vibrazione più piena; dorati da 10). Quando ti fermi per poco più di un secondo parte un solo Ti penso con quante volte hai premuto, i cuoricini volano verso l'altra persona e il messaggio dice «Ti penso ×5 inviato a <Nome>». Il cuore non si blocca più tra un tocco e l'altro.
- **Chi lo riceve legge quante volte:** la notifica dice «<Nome> ti ha pensato 5 volte ♡» (in inglese «thought of you 5 times»), l'avviso dentro l'app lo stesso, e il foglio del Ti penso ricevuto dice «ti pensa ×5». Su Android, con la voce «Ti penso ×N anche dai widget» qui sopra, l'avviso dice anche il numero. Gioca e «La cosa di oggi» mandano un Ti penso da 1; i widget sommano i tocchi (voce qui sopra); il conteggio di oggi conta i Ti penso, non i tocchi.
- **Il cuore che resta.** Nella risposta al Ti penso e sotto la risposta della domanda di oggi il primo tocco mette il cuore come prima; i tocchi dopo lo tengono e aggiungono cuoricini e «×N» sul bottone, senza mandare altro (niente notifiche in più). Il cuore della domanda di oggi si toglie solo tenendolo premuto (un bordo si riempie in mezzo secondo e poi si svuota) o con Canc dalla tastiera; un tocco non lo toglie più. La reazione al Ti penso resta una sola, come prima: dopo il cuore nel foglio resta solo il cuore, pieno, da ritoccare, e il foglio si chiude da solo poco dopo l'ultimo tocco.
- **L'abbraccio coi vostri personaggi.** Il bottone «Un abbraccio» non è più il disegnino: mostra i vostri due personaggi veri, con le vostre forme, colori e vestiti, guancia a guancia con gli occhi chiusi e felici e un cuoricino nei vostri due colori sopra. Se cambiate forma, cambia anche lui.
- Con «Riduci movimento» acceso restano il rimbalzo leggero e il numero, senza cuoricini. Lettori di schermo: «Cuore mandato», «3 cuori», «Cuore tolto».

### Sicurezza: le funzioni vanno in produzione solo da main (27/11)

**Stato:** ramo `claude/sicurezza-deploy`, verso staging. Dal controllo generale.

**Cosa cambia:**
- Il bottone che pubblica le funzioni del server in produzione accetta solo il codice di `main`, avviato da `main`, come già quello delle migrazioni. Un ramo non ancora unito può arrivare solo su staging. Per chi usa l'app non cambia niente.
### Piccolezze prima del rilascio (27/11)

**Stato:** ramo `claude/piccolezze-pre-rilascio`, verso staging; migrazione `20261127130000_premi_apostrofi` da applicare su staging.

- I widget dell'iPhone non portano più dentro le vecchie illustrazioni e la grana che non usano: l'app è un po' più leggera, i widget restano uguali.
- I testi dei premi aggiunti il 26/11 hanno l'apostrofo tipografico come tutti gli altri: «Ora d’oro», «Oggi cambia con l’anno…», «Foglie d’acero e d’autunno…», «…dell’altra persona».
- Su un telefono lento la prima apertura dell'isola su Oggi non si perde più: aspetta che coppia e livello arrivino, anche dopo molti secondi. Mai durante l'intro, mai due volte.
- Tolto un pezzo di codice morto che cercava un contatore dei giorni che non esiste più. Nessun cambio visibile.
### Lasciato per te: video di 30 secondi pieni (27/11)

**Stato:** ramo `claude/lasciato-video-30s`, verso staging. Trovato dal founder: con la fotocamera del telefono ad alta qualità i 20 MB finivano dopo ~10 secondi e il video si fermava prima. Nessuna migrazione: stessi limiti (30 secondi, 20 MB, MP4) e stesso caricamento di un video dalla galleria. Serve un AAB nuovo (cambia anche `UsWebChromeClient.java`) e una build TestFlight nuova per averlo sull'iPhone.

- **«Fai un video» registra dentro US**, con la stessa schermata della foto: fotocamera dietro, pulsante per girarla, audio acceso. In alto il tempo che corre fino a 0:30; a 30 secondi il video si ferma da solo. Poi lo rivedi e scegli «Rifai» o «Usa video».
- **La qualità la decide US:** circa 720p, 3 Mbit/s di video più 128 kbit/s di audio. 30 secondi pesano circa 11 MB, ben sotto i 20 MB. Se un telefono registrasse più pesante del previsto, US ferma il video a 18,5 MB e lo tiene buono (dice a che secondo si è fermato).
- **Il file è un MP4 (H.264 + AAC)** e passa dagli stessi controlli di un video della galleria (durata, peso, tipo), con gli stessi messaggi.
- **Dove il telefono non sa registrare MP4 dentro un'app** (WebView vecchi, iPhone prima di iOS 14.3) resta la fotocamera del telefono come prima. Anche se US non trova la fotocamera, apre quella del telefono.
- **Permessi:** se fotocamera o microfono sono negati, US dice dove riattivarli e, nelle app, mostra «Apri le impostazioni» (la pagina di US nelle Impostazioni del telefono). Se le Impostazioni non si aprono, il pulsante sparisce e resta la frase.
- **Android, «Scatta una foto» e la vecchia «Fai un video»:** con la fotocamera negata (anche per sempre) prima non succedeva niente; ora compare lo stesso messaggio con «Apri le impostazioni».
- Da provare su telefono vero: un video di 30 secondi su Android e su iPhone (peso finale, audio, che si veda sull'altro telefono), il permesso negato per sempre su Android.
### La bacheca: i vostri post-it e la ricerca in Ricordi (27/11)

**Stato:** ramo `claude/bacheca-fasi-2-3`, verso staging; migrazioni da applicare su staging: `20261127122511_bacheca_postit_ricerca.sql` (dopo `20261125230000_us_bacheca_v1.sql` e `20261127120000_us_battute_mute_bacheca.sql`); funzioni da deployare: `send-web-push` (nuovo avviso `bacheca_postit`). Android: serve un AAB nuovo perché il telefono scriva la frase dell'avviso (le app vecchie mostrano la frase generica). Fonte: grill del 27/11 (D1–D16) e tavola approvata.

- **I vostri post-it sulla bacheca:** su ogni cosa appesa (una foto, una lettera tenuta, una risposta tenuta, un traguardo) ognuno di voi può attaccare un suo post-it, al massimo 80 caratteri, nel suo colore, accanto a quello giallo di US. Uno a testa per cosa: ognuno cambia o toglie solo il suo, l'altra persona scrive il suo. Non occupano posto tra i 12.
- **Scrivere un post-it fa la cosa «vostra»:** US non la stacca più da sola.
- **I post-it restano con il ricordo:** se staccate la cosa dalla bacheca i post-it restano e tornano quando la riappendete. Se cancellate il ricordo, se ne vanno con lui.
- **«Sulla bacheca» nel ricordo:** aprendo un ricordo, sotto la foto, ci sono il post-it di US e i vostri, anche quando non è appeso, con «Scrivi il tuo» e «Riappendi in bacheca» (oppure «Vedilo in bacheca» se è appeso).
- **L'avviso:** «Francesco ha scritto su un ricordo in bacheca», mai il testo del post-it, al massimo uno ogni 2 ore, sotto l'interruttore «Lavagna» (che ora dice «Quando la tua persona disegna, ti lascia un post-it o scrive sulla bacheca»). Su web e iPhone apre la bacheca centrata su quella cosa; su Android apre Ricordi.
- **La lente in Ricordi:** un tasto con la lente accanto a Raccolta · Bacheca · Mappa. Cerca nelle didascalie, nei posti, nei post-it (di US e vostri), nel mese e nell'anno, nel nome di chi l'ha messo, nelle lettere e nelle risposte che avete tenuto. Mai in quello che non avete tenuto. Filtri: Tutti / Le mie / Di Bea, anno, posto. A campo vuoto: «Un anno fa», i vostri anni, i 3 posti con più ricordi, «Le mie», «Di Bea». I risultati arrivano per mese: foto come polaroid, lettere come buste, risposte come foglietti; quelli già in bacheca hanno la puntina.
- **Appendi in bacheca** da un risultato (foto, lettere e risposte tenute): «Appesa in bacheca ♡ · 9 di 12». Se è già appesa: «Vedilo in bacheca».
- **Bacheca piena (12, gratis):** la bacheca chiede cosa staccare. Le cose fissate non si possono scegliere; tocchi una delle altre e «Stacca e appendi» le scambia in un colpo solo. Con US Plus il limite resta 500.
- Ricerca e post-it sono gratis per tutti. La ricerca gira sul server, solo sui vostri ricordi, al massimo 60 risultati, e quello che scrivete non viene salvato.

### Widget dell'iPhone aggiornati anche ad app chiusa (27/11)

**Stato:** ramo `claude/controllo-integrazione`, verso staging. Chiesto dal founder il 27/11 («fai fix per ios»). Arriva con una build TestFlight nuova. Servono anche le funzioni `send-web-push`, `leave-couple` e `delete-account` aggiornate su staging.

**Cosa cambia:**
- Quando l'altra persona cambia forma, colore o accessori, o lascia la coppia, anche i widget dell'iPhone si aggiornano con US chiusa, come su Android: arriva un avviso silenzioso, senza banner, che contiene solo il personaggio.
- iOS consegna questi avvisi quando decide lui (di solito entro pochi minuti) e mai a un'app chiusa a mano dal multitasking: lì il personaggio si aggiorna alla prossima apertura.

### Oggi senza la striscia bianca in alto (27/11)

**Stato:** ramo `claude/controllo-integrazione`, verso staging. Segnalata dal founder con uno screenshot dell'APK di staging.

**Cosa cambia:**
- Col tema chiaro in cima a Oggi c'era una riga bianca di un pixel: la foto ora arriva fino al bordo, anche ai lati. Era il bordo rimasto dalla vecchia scheda della foto.

### Avvisi di US vi ricorda e personaggi sempre aggiornati (27/11)

**Stato:** ramo `claude/push-ricorda-personaggio`, verso staging; migrazioni e funzioni da applicare su staging.

**Cosa cambia:**
- **US vi ricorda arriva anche sul telefono:** le battute più importanti diventano una notifica. Il compleanno dell'altra persona una settimana prima e il giorno stesso, l'anniversario una settimana prima, «un anno fa, oggi», un ricordo che US ha appeso in bacheca. Al massimo una al giorno, solo alle 10 o alle 18, mai una battuta già vista nell'app.
- **Nuovo interruttore** in Profilo › Notifiche: «US vi ricorda», acceso di serie. Valgono anche «Non dirmelo più» e «Le voci dei personaggi».
- **Il personaggio dell'altra persona dal vivo:** se Bea cambia forma, colore o accessori mentre hai US aperta, lo vedi cambiare in pochi secondi.
- **Widget Android anche ad app chiusa:** il nuovo personaggio arriva ai widget con un avviso silenzioso, senza notifica. Se l'altra persona esce dalla coppia o cancella l'account, i widget si svuotano (nome, foto, Come stai). Serve un AAB nuovo.
- **iPhone:** per ora il personaggio arriva con l'app aperta o quando la riapri; l'avviso silenzioso ai widget iPhone resta da decidere.

### Widget coi vostri personaggi davvero, e il personaggio dell'altra persona aggiornato (27/11)

**Stato:** ramo `claude/widget-personaggi-filtro`, verso staging. Trovato nel controllo generale del 27/11. Nessuna migrazione.

**Cosa cambia:**
- **Widget:** il ponte tra l'app e il telefono (`platform.js`) buttava via i personaggi e il secondo Post-it. Per questo i widget nuovi disegnavano sempre il personaggio di base del ruolo (tondo rosa o quadrato lilla) e il Post-it largo aveva una nota sola. Ora passano, controllati come fa il codice nativo.
- **Il personaggio dell'altra persona:** se Bea cambia forma, colore o accessori, sul tuo telefono arriva quando riapri US. Prima arrivava solo dopo aver chiuso del tutto l'app. Si rilegge solo quello, e il resto si aggiorna solo se qualcosa è cambiato. Così si aggiornano anche Oggi, l'angolo e i widget.
- **Colore:** cambiato nel Profilo o alla prima apertura, arriva subito anche alla scheda del Profilo, ai personaggi e ai widget. Prima il Profilo diceva ancora «Rosa». «Torna al colore di sempre» non compare più quando quel colore è dell'altra persona: prima vi ritrovavate tutti e due dello stesso colore.
### Oggi, personaggi e US vi ricorda: correzioni dal controllo (27/11)

**Stato:** ramo `claude/controllo-oggi-personaggi` (sopra `claude/intro-crea-personaggio`), verso staging. Nessuna migrazione: si riusano `set_my_battute_mute_v1` e la lettura di `us_battute_mute` che ci sono già.

- **«Non dirmelo più» si può davvero riaccendere.** In Profilo › Notifiche, sotto «Le voci dei personaggi», compare «Le voci che hai spento»: ogni tipo spento (compleanni, anniversari, un anno fa, quando tocca a te…) ha il suo interruttore per riaccenderlo. Se il salvataggio di «Non dirmelo più» non riesce, US lo dice e non fa finta di averlo spento.
- **L'interruttore «Le voci dei personaggi» mostra lo stato vero**, letto dal server prima di aprire la scheda, non quello che Oggi aveva caricato.
- **Dopo l'intro** tornano le cose che aveva trattenuto: il nuovo livello sull'isola e la frase dei personaggi.
- **Intro più solida:** se la domanda di oggi o l'isola non sono ancora sullo schermo quando parte, l'intro le aspetta un attimo; se non arrivano salta quella tappa, e l'ultima tappa mostrata dice sempre «Fine». Il colore dell'altra persona risulta già preso anche quando il suo profilo non è ancora arrivato.
- **Più facile da toccare:** i colori dell'intro sono alti 44 px e, sui telefoni stretti, vanno su due righe da quattro; l'isola chiusa, le schede del vostro angolo e «Non dirmelo più» arrivano a 44 px. La domanda di oggi già svelata ha un pulsante «Togli» visibile, oltre allo scorrere di lato. Nella prima apertura un colore preso dice di chi è.
- **Parole neutre:** via «Pronto?», «Siete arrivati», «vi siete visti», «tutti e due» (frasi dei personaggi, intro, colori e US Plus). Il nome all'inizio di una frase ha la maiuscola anche quando è «La tua persona».
- **Widget:** l'app passa sempre ai widget forma e colori di ciascun personaggio secondo il ruolo, come li disegna l'app (chi ha creato la coppia il tondo rosa, chi è entrato il quadrato lilla); il nastro delle polaroid, senza colore, usa quello del ruolo di chi ha messo la foto.
- **Guardaroba:** il ridisegno di ogni minuto non tocca più il vostro angolo aperto, e chi usa la tastiera non perde il punto in cui era.
- **Pulizia:** tolto codice che cercava pezzi di pagina spariti da tempo (ricordo in home, barra del legame, contatori, vecchi badge e pulsanti) e le regole CSS morte del vecchio Ti penso in alto e del vecchio calendario a tutto schermo. Una lettura in meno al server per i Ti penso del mese (non serviva più).
### Inglese completo (27/11)

**Stato:** ramo `claude/inglese-mancanti` (sopra `claude/intro-crea-personaggio`), verso staging.

- Con il telefono in inglese non restano più frasi in italiano nell'intro col personaggio (anche la nuova parte «crea»: forme, colori, «Gli accessori arrivano dopo…», «Eccomi!…»), nelle battute di US vi ricorda e nella loro scheda, nella bacheca tenuta da US, nei temi ed effetti di Oggi (nomi, descrizioni, cosa fa il dito), nei countdown, nel guardaroba e nell'angolo, nel widget Post-it e in Noi («Vi rivedete tra», «Oggi vi vedete», il giorno speciale). Circa 270 voci nuove nel dizionario inglese.
- In inglese le date delle battute escono in inglese («December 2»), e il testo già pronto di Lasciato per te e il titolo «Compleanno di…» arrivano tradotti.
- In italiano non cambia nulla: le frasi sono le stesse, solo scritte intere (con e senza nome, «un anno» e «N anni») perché il dizionario le trovi.
- Un test nuovo (`tests/i18n-coverage.test.js`) fallisce se in quei file compare una frase italiana senza la sua voce inglese. Lo script `scripts/i18n-extract.mjs` ora gira anche su Windows e vede anche le frasi con una parte che cambia.
- Il dizionario cresce di ~24 KB: il budget della precache (3,45 MB) si supera di ~21 KB finché non entra il ramo che toglie i file delle Stories.

### Intro: prima crei il tuo personaggio (27/11)

**Stato:** ramo `claude/intro-crea-personaggio`, verso staging. Chiesto dal founder dopo la prova dell'APK di staging: «aggiungi nell'intro una parte che … ti fa scegliere il personaggio prima del tutorial … senza il guardaroba che si sblocca dopo». Nessuna migrazione: usa `set_my_character_shape` e `set_my_color` che ci sono già.

- **Chi non ha mai fatto il suo personaggio** (chi ha già l'app e riceve l'aggiornamento, o chi nella prima apertura ha lasciato tutto com'era) prima del giro dell'intro lo crea: il personaggio spiega che è il suo e che lo segue in tutta l'app, anche nei widget. Si scelgono le cinque forme, ognuna col tuo personaggio dentro, e gli otto colori. Quello dell'altra persona è barrato. Il personaggio cambia subito mentre scegli.
- Niente guardaroba lì: una riga dice che gli accessori arrivano dopo e si sbloccano insieme nel vostro angolo.
- Poi «Eccomi!» e il giro di sempre (otto tappe). Chi ha già scelto forma o colore parte direttamente dal giro. «Rivedi l'intro» nel Profilo mostra anche la scelta, con quello che hai adesso.
- Se il salvataggio non riesce, torna la scelta di prima con un avviso. Il colore dell'altra persona non si può prendere, e quando US Plus sarà in vendita il colore chiederà Plus come nelle Impostazioni.
### Noi, Ricordi e Gioca: correzioni dal controllo (27/11)

**Stato:** ramo `claude/controllo-noi-ricordi-gioca`, verso staging. Una migrazione nuova, `20261127120000_us_battute_mute_bacheca.sql`, scritta ma non applicata (serve il sì, prima su staging).

- **Lavagna senza rete**: un tratto non sparisce più. Resta sulla lavagna, più chiaro, e parte da solo appena torna la connessione (o al tratto dopo, o quando riaprite US), in ordine. Mai doppio.
- **Bacheca**: se non si riesce a leggerla dice «La bacheca non risponde» con «Riprova», invece di sembrare vuota. Le risposte tenute mostrano la domanda e le risposte di tutti e due, ognuna col segno nel colore di chi l'ha scritta. Le cose appese si aprono anche con la tastiera e col lettore di schermo.
- **«L'avete fatto?»**: dopo il primo «Sì» la carta dice «Ora manca Bea» e non propone più la foto; la foto arriva solo quando l'idea è fatta davvero, coi sì di tutti e due. Anche la frase sotto lo spiega.
- **Post-it**: se la rete cade proprio mentre se ne salva uno nuovo, non nasce più una copia.
- **Tocchi più comodi** (44 punti): la casella piccola delle liste nei post-it, le frecce del mese nel calendario, la X delle idee e delle voci dei post-it, le schede Raccolta/Bacheca/Mappa.
- **Gioca**: con la tastiera o il lettore di schermo la carta di lato parte subito; col dito prima viene al centro, come prima. Testi: «Le cose che ancora non sapete di voi due», e senza il nome dell'altra persona «Aspetti la tua persona» (non più «Aspetti La tua persona»).
- **Date**: le partite finite dopo mezzanotte mostrano il giorno giusto (quello italiano). Il calendario di Noi e «oggi» per le foto contano il giorno come il resto di US (ora italiana), anche se il telefono ha un altro fuso.
- **Ricordi, la prima volta**: sotto «La vostra storia parte da qui» c'è «Aggiungi la prima foto», che apre la galleria come il +. Il riquadro vuoto non luccica più come se stesse caricando.
- **US vi ricorda**: anche il fumetto della Bacheca si può zittire tenendolo premuto («Non dirmelo più»); la migrazione fa ricordare la scelta al server.
- La foto di un Ricordo nuovo viene letta una volta sola per fare l'immagine e la miniatura (meno lavoro per il telefono). Tolti pezzi di codice e di stile rimasti dal redesign, senza cambiare nulla di visibile.
### Lasciato per te: fotocamera e video (27/11)

**Stato:** ramo `claude/lasciato-fotocamera-video`, verso staging. Nessuna migrazione. Nelle app arriva solo con un AAB nuovo (cambiano anche manifest e codice Android) e una build TestFlight nuova (il web sta dentro l'app). Nel sito basta il rilascio web: lì c'è solo «Fai un video».

- **Scatta una foto:** nelle app apre la fotocamera del telefono, quella di sempre, al posto del mirino dentro US. Nel browser resta il mirino di US.
- **Fai un video:** nuovo, sopra «Scegli un video». Apre la fotocamera del telefono in modalità video, con l'audio. Valgono gli stessi limiti dei video della galleria (30 secondi e 20 MB) e lo stesso messaggio se il video è troppo lungo o troppo grande. Sul computer, dove la fotocamera non si apre, mostra la scelta dei file.
- **Android, il pezzo che mancava:** da Android 11 un'app «vede» la fotocamera del telefono solo se lo dichiara nel manifest; senza, il bottone avrebbe aperto la galleria. Ora è dichiarato, per le foto e per i video.
- **Android, video:** la fotocamera riceve i limiti di US (30 secondi, poco meno di 20 MB) e si ferma da sola, se l'app della fotocamera li rispetta. Con la qualità alta del telefono 20 MB possono bastare per soli 10 secondi circa.
- **iPhone:** le frasi per fotocamera e microfono c'erano già. iOS non riceve limiti: con un video più lungo di 30 secondi o più grande di 20 MB compare il messaggio e il video non parte.
### L'invito che si rinnova (27/11)

**Stato:** ramo `claude/invito-rinnovo`, verso staging. Dal controllo generale del 27/11 («per il resto va bene tutto»). **Da applicare su staging:** le migrazioni `20261127092454_invito_14_giorni` e `20261127092908_invito_promemoria_cron`, e la funzione `invite-reminder-job`. Su staging i lavori a orario restano spenti di proposito: lì il promemoria si prova a mano.

- **Il codice d'invito vale 14 giorni** invece di 48 ore: le coppie aspettano l'altra persona anche una o due settimane, e chi apriva un link vecchio trovava «Codice non valido».
- **Se il codice è scaduto, US ne fa uno nuovo da solo** quando apri la schermata d'attesa, e te lo dice.
- **«Avvisami quando entra»** nella schermata d'attesa: accende le notifiche (prima si chiedevano solo dopo essere in due). Così arriva l'avviso quando l'altra persona entra.
- **Promemoria per chi aspetta:** il giorno dopo e tre giorni dopo, alle 18, «Il vostro spazio vi aspetta: manda il codice alla tua persona ♡». Solo a chi ha acceso le notifiche, una volta sola. Su Android serve l'APK nuovo per leggere la frase giusta: prima mostra quella generica.
### La prima settimana guidata, solo per le coppie nuove (27/11)

**Stato:** ramo `claude/prima-settimana`, verso staging. **Da applicare su staging:** la migrazione `20261127093508_prima_settimana`. Chiesto dal founder il 27/11: «solamente per gli account appena creati, quindi per i Beta tester no».

- Per i primi sette giorni dopo che l'altra persona entra, i personaggi di «US vi ricorda» suggeriscono un piccolo passo al giorno:
  1. la domanda di oggi
  2. la prima foto
  3. una partita
  4. un post-it
  5. il Ti penso
  6. i compleanni nel calendario
  7. «una settimana insieme in US!»
- Ogni frase ha il suo tasto, che porta dritto al posto giusto.
- **Solo le coppie nate dopo la migrazione:** chi usa già US (i beta tester) non lo vede mai.
- Un passo già fatto si salta: se la foto c'è già, o il tuo compleanno è già nel calendario. Compleanni e anniversario vincono comunque la giornata. Come ogni frase, si può spegnere per sempre con «Non dirmelo più».
### Build più leggera, cache sicura e test verdi (27/11)

**Stato:** ramo `claude/controllo-build-ci`, verso staging.

- **Telefoni sempre coi file nuovi:** la build del sito di produzione mette da sola nel numero di versione un'impronta dei file (`<rilascio>-<impronta>`). Prima, se un rilascio cambiava il codice senza `npm run build:id` fatto a mano, i telefoni con l'app installata tenevano i file vecchi dalla cache (dall'ultimo id `us-rilascio-20261114-109` sono cambiati 23 file JS/CSS). Se cambiano solo documenti o test l'impronta resta uguale e non compare il banner di aggiornamento. Chi usa l'app non vede altro.
- **App più leggera:** le immagini originali dei disegni (`assets/source`, 34 MB) non finiscono più nell'APK né sul sito, e nemmeno i compagni ritirati, le icone di Impostazioni e Stories che non si vedono più e il catalogo delle stelle che non si carica più (restano nel repository, sono APPROVED). La parte web dell'APK passa da 40,6 MB a 5,1 MB; il sito da 39,5 a 4,1 MB.
- **Widget Android:** tolti 94 disegni dei widget vecchi (Pastello, vetro, grana, wordmark e icona Ti penso copiati dai master), 1,8 MB, che nessun widget usa più. I widget già sul telefono non cambiano: resta tutto quello che usano, Giorni insieme compreso. Arriva con un AAB nuovo.
- **Stories via davvero:** `stories.js` e `stories.css` (57 KB) si scaricavano e si tenevano offline senza fare niente; ora non ci sono più. L'archivio delle Stories in Impostazioni resta. La cache offline scende da 3.606.631 a 3.529.396 byte (margine sul limite da 11 a 88 KB).
- **Solo per chi sviluppa:** `npm test` completo (anche database e browser) su ogni PR verso staging e `main`; i workflow non aspettano più rami che non esistono; il SQL di produzione dal workflow parte solo da `main`; i test rimasti indietro col redesign sono allineati all'app.

**Test:** `tests/build-leggera.test.mjs`, `tests/widget-drawables-referenced.test.js`, `tests/ci-workflows.test.js`, `tests/cloudflare-pages-migration.test.js`, `tests/supabase-sql-workflow.test.js`.

**Novità per Play:** nessuna voce a sé («Piccole correzioni»).

### Widget iPhone col redesign e blocca schermo (26/11)

**Stato:** in staging (#314, sopra Android #313). Stessa tavola approvata. Arriva solo con una build TestFlight nuova.

**Cosa cambia:**
- Su iPhone gli stessi nove widget di Android (prima c'erano solo Foto e Ti penso, nello stile vecchio), col foglio di giorno e il nero caldo di notte e i personaggi veri disegnati dall'estensione.
- **Blocca schermo:** Ti penso e Giorni in un cerchio, Come sta l'altra persona, la Distanza con l'anello della batteria, la busta; rettangoli per Voi due, La domanda, Lasciato per te e Distanza; una riga sopra l'ora (giorni insieme, «Bea ti pensa», «Bea ti ha lasciato una foto»). In una tinta sola, con le sagome dei personaggi.
- **Il Controllo «Ti penso»** (iOS 18): sul blocca schermo al posto della torcia, nel Centro di Controllo o sul tasto Azione, manda il cuore senza aprire US.

### Widget Android col redesign (26/11)

**Stato:** in staging (#313), provato sull'APK di staging 1795730573 (27/11: «va tutto quanto bene»). Tavola «US · Widget del redesign» (https://claude.ai/artifact/Hkj3ojVe3bwEHfg9XeJf6A) approvata: «Android ok», poi «tutte okay». Nessuna migrazione. Arriva solo con un AAB nuovo (codice nativo): il web da solo non basta.

**Cosa cambia:**
- I nove widget Android parlano come l'app: di giorno il foglio del Quaderno, di notte il nero caldo, col tema del telefono. Via le sfumature pastello, le illustrazioni e i cerchi con le emoji.
- **I personaggi veri** al posto delle foto tonde e delle emoji: la forma, il colore e gli accessori di ognuno, con la faccia del Come stai e addormentati dalle 22 alle 6. Se uno di voi cambia forma, colore o accessori, cambiano anche nei widget appena l'app si apre.
- **Ti penso**: il cuore dal tuo colore al suo (l'unico posto con i due colori insieme); quando arriva il suo pensiero, il suo personaggio innamorato e «Bea ti pensa». Nel medio voi due col cuore in mezzo.
- **Foto di Oggi** col velo come in Oggi e, dal medio, voi due piccoli nell'angolo. **La domanda di oggi** col tasto nei vostri due colori (ceralacca di giorno) e il suo personaggio che saluta quando ha risposto. **Come stai** diventa «Voi due». **Distanza**: «Tra voi», niente arco, nel medio un filo dritto fra i due personaggi.
- **Lasciato per te** è una busta di carta con la ceralacca, bordata nel colore di chi scrive. **Ricordi** sono polaroid col nastro di chi ha caricato la foto. **Post-it** di carta girati appena sulla carta del widget; **Lavagna** con la matita. Lavagna e Post-it arrivano anche in 4x2 (il Post-it medio mostra gli ultimi due, uno a testa).
- Anteprime nuove nella lista dei widget del telefono e tessere nuove in Impostazioni › Widget.
- iPhone e blocca schermo: stessa tavola approvata, ancora da fare (i dati dei personaggi arrivano già anche all'estensione iOS).
### Intro col personaggio e correzioni (26/11)

**Stato:** ramo `claude/premi-fase5-countdown-temi`, verso staging. Tavola «L'intro col tuo personaggio» (https://claude.ai/artifact/5bU5oAjgf9osRX8aumr1z4) approvata: «Sì, vai al codice». Nessuna migrazione.

**Cosa cambia:**
- **Intro**: subito dopo il primo «Entra in US», su Oggi, il tuo personaggio ti porta in giro in otto tappe (benvenuto, domanda di oggi, Ti penso, Noi, Ricordi, Gioca, Profilo e Impostazioni, il logo che si apre nella barra dei personaggi e nel vostro angolo). Illumina la cosa vera, una frase, Avanti; «Salta» sempre. Il personaggio dell'altra persona dice due battute. Una volta per persona su ogni telefono, non per chi rientra su un telefono nuovo. **Chi ha già l'app (i beta tester)** la vede una volta da sola col primo avvio dopo l'aggiornamento, su Oggi, quando siete in due e non c'è niente aperto (founder, 26/11). «Rivedi l'intro» nel Profilo. Mentre c'è, il fumetto di «US vi ricorda» aspetta.
- Chi crea la coppia e aspetta l'altra persona vede una riga del suo personaggio nella schermata del codice.
- **Premi**: le miniature dei temi di Oggi sono le anteprime vere (prima erano sfumature uguali).
- **Fluidità**: Pellicola e Ora d'oro senza fusione di colore sugli strati che si muovono (Pellicola con un effetto da ~48 a ~58 fps su un telefono modesto); gli alberi di Stagioni diventano un'immagine una volta sola.
- **Eventi di Noi**: l'ora si scrive come nel calendario (i due punti da soli, «2130» = 21:30); un'ora sbagliata viene detta.
- **Oggi senza foto sui telefoni bassi**: resta solo «Aggiungi un ricordo», non copre più countdown e domanda.
- «Torna a Oggi» di Foto a fuoco era invisibile ma raggiungibile da tastiera e lettore di schermo: ora è nascosto davvero.

### Premi, fase 5: temi di Oggi e countdown (26/11)

**Stato:** ramo `claude/premi-fase5-countdown-temi` (sopra le fasi 1–4). Tavola «Temi e countdown di Oggi» (https://claude.ai/artifact/Gh85EKBZ7bsKTJ72qNnZUY) approvata: «Sì, vai al codice». Migrazione `20261126020000_premi_temi_countdown.sql` solo su staging col sì; in produzione solo con un sì separato.

**Cosa cambia:**
- **Temi di Oggi**: Originale e **Pellicola** gratis (grana, una luce che entra di lato, la data di oggi stampata in arancione), **Ora d'oro** al livello 6 (luce calda e un riflesso di sole che si muove piano), **Stagioni** al 12 disegnata di nuovo: in primavera i ciliegi giapponesi in fiore dagli angoli in alto e i petali dietro la domanda di oggi, in estate il sole in alto a destra e il mare dietro la domanda, in autunno gli alberi rossi e oro, le castagne sui bordi e un letto di foglie, in inverno il vetro ghiacciato agli angoli e la neve. Non cade niente: quello lo fanno gli effetti.
- Escono **Romantico** e **Chiaro di luna**: chi li aveva torna su Originale.
- **Countdown**: Editoriale, Partenze e Vetro restano gratis. Escono Aurora, Orbita e Cromo; sugli stessi premi arrivano **Post-it** (livello 3: il tuo post-it attaccato con lo scotch, sotto quello dell'altra persona col cuoricino), **Biglietto** (9: un biglietto del treno, andata per due) e **Filo rosso** (18: i vostri due personaggi ai capi di un filo che si accorcia man mano che il giorno arriva). Tutti piccoli. Chi usava Aurora, Orbita o Cromo trova il nuovo disegno sullo stesso premio.
- Nei Premi l'anteprima dei tre countdown è quella vera.
- I widget del telefono (Android e iPhone) disegnano ancora gli stili vecchi per Post-it, Biglietto e Filo rosso: da rifare a parte.

### Premi, fase 3a e 4: Simbolo US e guardaroba (26/11)

**Stato:** rami `claude/premi-fase3-countdown-simbolo` e `claude/premi-fase4-guardaroba` (sopra le fasi 1–2). Migrazione `20261126010000_premi_simbolo.sql` solo su staging col sì.

**Cosa cambia:**
- **Simbolo US**: «Battito» (livello 2) batte due volte come un cuore con un alone nel tuo colore; «Due colori» (livello 8, nuovo) fa girare i vostri due colori dentro le lettere; «Costellazione» resta e passa al livello 17; «Riflesso» esce (il suo lampo usciva dal simbolo).
- **Guardaroba**: Gala diventa colletto e papillon vero con un luccichio, dalle Cuffie esce una nota, la Coroncina ha fiori più grandi che ondeggiano, la Corona ha le gemme che brillano; ritoccati Occhiali (montatura vera) e Sciarpina (nodo e code). Le animazioni solo dove il personaggio è grande.
- La sciarpina non esce più dal corpo quando un altro personaggio con la sciarpina è nascosto nella pagina.

### Premi, fase 2: Ti penso (26/11)

**Stato:** ramo `claude/premi-fase2-tipenso` (sopra la fase 1), verso il ramo fisso di staging. Solo app, niente SQL.

**Cosa cambia:**
- **Il premio del Ti penso si vede sempre**: parte quando apri il Ti penso, dopo la scena dei personaggi, anche se lo leggi più tardi (prima solo se arrivava con US aperta).
- **Cuori** (livello 5): escono dagli occhi a cuore di chi ti pensa, nei vostri due colori; toccandoli scoppiano.
- **Lettera** (livello 15): una busta vera nel colore di chi ti pensa, con l'interno a cuoricini e il sigillo di ceralacca col suo personaggio. Tocchi il sigillo: si spezza, il lembo si apre e il foglio viene avanti con «Ti penso» e il suo nome.

### Premi di Oggi, fase 1: effetti e temi (25/11)

**Stato:** ramo `claude/premi-fase1-effetti`, verso il ramo fisso di staging. Grill D1–D25 e tavola «Premi di Oggi» (https://claude.ai/artifact/M8dY8C3Rvu4Mwvb6Rnw362) approvata: «Approvo, vai». La migrazione `20261126000000_premi_oggi_effetti.sql` va applicata a US-STAGING col via del founder; in produzione solo con un sì separato.

**Cosa cambia:**
- **Effetti di Oggi nuovi, disegnati a mano nei vostri due colori**, di giorno e di notte. Subito e gratis: **Cuori** (coppie che si cercano salendo e si incontrano) e **Petali**. Poi **Soffioni** (livello 4), **Neve** (7), **Foglie** (10), **Stelle cadenti** (13), **Lanterne** (16) e in cima **Ricordi in volo** (20): piccole polaroid delle vostre foto vere che galleggiano su Oggi.
- **Gli effetti rispondono al dito** in Foto a fuoco: i cuori scoppiano, i petali e la neve volano via, le stelle e le lanterne partono dal dito, una polaroid apre il suo ricordo. Gli ultimi tre rispondono anche allo swipe. Con un effetto acceso si torna a Oggi con «Torna a Oggi».
- **L'effetto brilla di più** quando arriva un Ti penso, nei giorni speciali e quando salite di livello.
- **Escono** gli effetti Stelle luminose, Lucciole, Luci sfocate e Aurora, e i temi Cinema, Sogno pastello e Il vostro cielo: chi li aveva torna a «Nessuno» e «Originale».
- In Personalizza Oggi le etichette «In uso», «Incluso» e «Sbloccato» tornano piccole (erano diventate riquadri vuoti).

**In produzione:** migrazione del catalogo (col sì), sito e app (stessa versione su AAB e TestFlight).

### Gioca: gettoni e giostra dei giochi (25/11)

**Stato:** ramo `claude/gestioni-giochi-carosello-8d958b`, verso il ramo fisso di staging. Solo app (niente SQL).

**Cosa cambia:**
- **I gettoni scendono davvero:** quando parte una partita nuova il gettone vola e la scritta passa subito a «Ancora 2 su 3 oggi»; chiudendo la partita non torna più a 3. Riprendere una partita già aperta non costa niente e il gettone resta acceso.
- **Oggi per voi:** in cima ai giochi, tre carte grandi da scorrere col dito: Per voi, «Il gioco di oggi» (cambia ogni giorno) e Questo o quello. Ogni carta ha il disegno del gioco, due righe su cosa si fa, la durata e il tasto: «Gioca» col gettone che costa, «Continua», «Rispondi» o «Scopri» quando la partita è già aperta, «Domani» quando i gettoni sono finiti. La carta al centro è quella che parte.
- **Tutti i giochi:** sotto restano le schede di sempre, due per riga. Quando arriveranno altri giochi si divideranno da sole per genere (Per conoscervi, Per parlarvi, Per ridere, Per ricordare).
- **Di giorno** i gettoni spenti e il riquadro «Domani altre 3» ora si vedono.

**In produzione:** solo sito e app (stessa versione su AAB e TestFlight); nessuna migrazione.

### La vostra bacheca, tenuta da US (25/11) — fase 1

**Stato:** ramo `claude/bacheca-us`, verso il ramo fisso di staging. Grill-me D1–D27 e tavola «US · La vostra bacheca» (https://claude.ai/artifact/8LuLvzRzMcVTDmsHdKnUWG) approvata: «Approvo, vai». La migrazione `20261125230000_us_bacheca_v1.sql` va applicata a US-STAGING col via del founder. Fasi dopo: i vostri post-it, la ricerca in Ricordi (con «Appendi»), «Da appuntare» nella Mappa.

**Cosa cambia:**
- **La Bacheca in Ricordi** non è più la mappa dei posti disegnata a bacheca: è la vostra «anta del frigo», **tenuta da US**. Ci appende le vostre cose: ricordi, lettere tenute di Lasciato per te, risposte tenute della domanda di oggi, timbri dei traguardi.
- **La prima volta** la riempie con la vostra storia (fino a 8: il primo ricordo, le prime volte nei posti nuovi, un ricordo per alcuni mesi, il ricordo della settimana). Poi al massimo una cosa al giorno (un anno fa, l'anniversario, i ricordi tondi) e due il lunedì (il ricordo della settimana, una cosa tenuta). Mai una didascalia con parole delicate.
- **È uno spazio infinito**: un dito trascina, due dita (o la rotella) avvicinano, doppio tocco su una cosa la avvicina; «Adesso» porta alle cose più nuove, «Tutta la storia» allontana; la piccola mappa in basso dice dove sei. Il filo rosso è la strada della vostra storia, con gli anni scritti sul sughero.
- **Ogni cosa di US ha il suo post-it** che dice perché è lì («Un anno fa, a Padova», «Il ricordo della settimana»). Le puntine: gialle per US, nel tuo colore per le tue, nel colore dell'altra persona per le sue.
- **L'ultima parola è vostra**: toccando una cosa si apre il foglio con «Apri il ricordo», «Fissa» (US non la toglie più), «Stacca» (torna al suo posto, l'originale resta) e «Non appenderla più». Trascinandola la sposti, e diventa vostra.
- **12 cose gratis** (quelle di US e le vostre insieme); con US Plus senza limite. Quando la bacheca è piena, US fa posto solo togliendo una delle sue non fissate.
- **US lo dice col fumetto**: quando appende una cosa nuova, il fumetto dall'isola lo dice («Vi ho appeso una foto in bacheca: un anno fa eravate a Padova») e toccandolo si apre la bacheca. Conta come la battuta del giorno; le date importanti vengono prima.

**Server:** tabelle `us_bacheca_pins` (riferimento alla cosa, motivo, valori del post-it, fissata, posizione, chi l'ha spostata), `us_bacheca_bans`, `us_bacheca_planned`; regole in `private.us_bacheca_plan`; funzioni `get_bacheca_v1`, `bacheca_pin_action_v1`, `bacheca_pin_v1`. Il contenuto si legge sempre dal vivo: un ricordo cancellato esce dalla bacheca da solo. Nessuna AI.

### Lasciato per te nuovo (25/11)

**Stato:** ramo `claude/lasciato-nuovo`, verso il ramo fisso di staging. Tavola «US · Lasciato per te» (https://claude.ai/artifact/95kvj2AwMbwjXgRtiPbSmL) approvata: «perfetto puoi unire».

**Cosa cambia:**
- **Quando arriva qualcosa** si apre a schermo intero, come il Ti penso. In alto c'è il personaggio di chi l'ha lasciato e, sopra, «Lasciato per te · stamattina» (o oggi pomeriggio, stasera, ieri, una data).
- **La lettera** arriva in una busta del colore di chi la manda, chiusa da un sigillo con il suo personaggio. Si apre da sola dopo un attimo, o subito toccando il sigillo, e diventa un foglio di carta: «Da Beatrice · oggi alle 9:12», il testo scritto grande e la firma col suo personaggio.
- **La foto** diventa una polaroid con la didascalia scritta a mano; toccandola si vede grande come prima. **Il vocale** esce da un fumetto sopra il personaggio. **Video e musica** stanno in una cornice bianca, con le loro parole.
- **«Conserva» diventa «Tienila»** (per lettera e foto) o «Tienilo» (vocale, video, brano); poi «✓ Tenuta» e «Nei vostri Conservati.». Sotto: «Si apre una volta sola. Se vuoi, tienila.»
- **Per scrivere** c'è un foglio di carta che comincia col nome dell'altra persona e finisce con la tua firma. Sotto, «Aggiungi una cosa, se vuoi»: Foto, Vocale, Video, Musica, con le icone a un tono. Le parole scritte sul foglio viaggiano con la cosa aggiunta (al massimo 280 caratteri, 1000 per la lettera sola); toccando di nuovo la cosa scelta torna la lettera da sola.
- **Quando lasci qualcosa** il foglio si piega e il tuo personaggio porta la busta fino a quella in alto.
- Niente cambia sul server: stessi tipi, stessi limiti, stessa regola «si apre una volta».

### Icona dell'app e apertura nuove (25/11)

**Stato:** ramo `claude/icona-splash`, verso il ramo fisso di staging. Tavola «US · Icona e apertura» (https://claude.ai/artifact/JyMuw3y4fXnP3PCmQuxKbF): il founder ha scelto l'apertura «A».

**Cosa cambia:**
- **Icona Android:** torna quella della PWA di staging, il logo con la cornice su bianco, con la cornice sul bordo dell'icona (founder: «voglio il quadrato al confine dell'icona»). Sui telefoni con le icone tonde, che usano l'icona tonda dell'app, c'è il logo senza cornice («in quella tonda non si veda il quadrato esterno»). Le icone a scelta Notte, Oro e Neon non cambiano. Serve un APK nuovo; chi aggiorna vede l'icona nuova dopo l'aggiornamento.
- **Apertura (app installata, solo all'avvio):** parte dal colore e dal logo della splash di Android; da dietro il logo escono i vostri due personaggi, uno per lato, poi un cuoricino sopra e «il vostro spazio» sotto, e l'app si apre su Oggi. Circa due secondi (prima uno). I personaggi sono quelli dell'ultima volta, salvati sul telefono con forme e colori; alla primissima apertura, o dopo essere usciti dall'account, c'è solo il logo. Con «Riduci animazioni» non c'è.
- **Il primo istante** resta quello di Android (colore e logo con la cornice): Android non permette di disegnarci altro.

### Ti penso ricevuto coi personaggi (25/11)

**Stato:** ramo `claude/oggi-giu`, verso il ramo fisso di staging. Tavola «US · Ti penso ricevuto» (https://claude.ai/artifact/YQ12MPCHsZUiqiRd4ZXCUL) approvata dal founder il 25/11, icona dell'abbraccio «A».

**Cosa cambia:**
- **Quando arriva un Ti penso** e lo apri, il personaggio dell'altra persona scende dall'alto con gli occhi a cuore, ondeggia tra cuoricini che salgono e dice «Ti penso!» in un fumetto. Sotto: il nome e «ti pensa», e quando è arrivato.
- **Tre risposte** grandi, a un tono e col loro nome: «Un cuore», «Un abbraccio» (icona nuova: i vostri due personaggi guancia a guancia), «Anch'io» (la nuvola). Al posto di «Chiudi» c'è «Più tardi», e la X in alto.
- **Al tocco arriva il tuo personaggio** e risponde: col cuore gli manda un cuore che vola, con l'abbraccio vi stringete guancia a guancia con un cuore sopra (niente braccia, founder 25/11), con «Anch'io» sopra di voi sale una nuvoletta con un cuore. Poi la schermata si chiude da sola dopo circa due secondi.
- **Di giorno** usa la luce chiara come il resto dell'app. Con «Riduci animazioni» non c'è movimento.
- Le tre reazioni mandate al server sono le stesse di prima.

### Oggi più in basso, vicino alla barra (25/11)

**Stato:** ramo `claude/oggi-giu`, verso il ramo fisso di staging. Founder, 25/11, dall'APK: «la domanda del giorno e le altre barre sopra possono scendere un po' sotto vicino alla nav bar».

**Cosa cambia:**
- **Oggi:** la colonna in basso (la didascalia della foto, distanza e batteria, Come stai, la domanda di oggi) scende vicino alla barra, appena sopra il cuore. La striscia vuota che c'era sopra la barra era tenuta per Maudit, il gattino, che non c'è più dal redesign; la regola che doveva toglierla cercava un elemento sparito e non scattava mai. La foto resta più libera in alto.

### US vi ricorda: i personaggi parlano (25/11)

**Stato:** ramo `claude/us-ricorda`, verso il ramo fisso di staging; la migrazione va applicata a US-STAGING col via del founder. Su staging prova solo il founder; in produzione forse direttamente con la seconda versione (founder, 25/11). Progetto: `docs/product/2026-11-25-us-vi-ricorda.md`, tavola «US · US vi ricorda» (https://claude.ai/artifact/DTNvLPsQM8ZVATXuhxUUpv), approvata: «Approvo la tavola».

**Cosa cambia:**
- **US si ricorda le vostre cose e ogni tanto ve le dice**, al massimo una volta al giorno e solo quando c'è qualcosa di vero, dalle 9 alle 21 (i ricordi dalle 17):
  - il compleanno dell'altra persona, 7 giorni prima, il giorno prima e il giorno stesso, detto solo a te;
  - l'anniversario, una settimana prima a ognuno come sorpresa e il giorno stesso a tutti e due;
  - i mesiversari e i giorni tondi (100, 200…);
  - «un anno fa»: un ricordo (col luogo), un «Ci vediamo» o un'idea fatta, a uno dei due a turno;
  - le prime volte in un posto nuovo e i numeri tondi dei ricordi;
  - «ti aspetta», quando l'altro ha risposto o giocato e tu no;
  - una domanda per conoscervi quando manca qualcosa (il tuo compleanno, il primo ricordo), mai due giorni di fila.
- **Il fumetto:** quando c'è una battuta l'isola si apre da sola, i personaggi si affacciano e dal tuo esce un fumetto con la frase; per le cose di coppia parlano tutti e due. La prima volta si presentano. Il livello nuovo ora si dice anche lui col fumetto, coi personaggi in festa. Dopo 8 secondi si richiude.
- **La scheda:** toccando il fumetto si apre la scheda con la frase, la foto del ricordo se c'è, il tasto del gesto già pronto (Lasciato per te col testo o con la foto dentro, Ricordi, il calendario per il compleanno, la domanda, Gioca) e «Non ora». Si manda sempre da sé: US non manda niente per nessuno.
- **Dire di no:** tenendo premuto il fumetto, o dalla scheda, «Non dirmelo più» spegne quel tipo di battuta. In Profilo › Notifiche c'è «Le voci dei personaggi», acceso di base.
- **Nella scheda Voi** dell'angolo, «Oggi ti ho detto» tiene la battuta del giorno fino a sera.
- **Isola:** quando era aperta, un tocco sulla busta o sul profilo apriva l'angolo; ora lo apre solo il tocco sull'isola.
- **Le frasi** sono scritte a mano, 5 varianti per tipo, solo in italiano per ora.

**Server:** nuova migrazione `20261125200000_us_vi_ricorda_v1.sql`: le tabelle `us_battute` (la battuta del giorno di ognuno: tipo e pochi valori, mai il testo), `us_battute_planned` e `us_battute_mute`; le regole in `private.us_ricorda_plan_couple` (solo dati che entrambi vedono già, con una lista di parole delicate escluse); le funzioni `get_my_battuta_v1`, `mark_my_battuta_v1`, `set_my_battute_mute_v1`. La giornata della coppia si prepara alla prima apertura dell'app di quel giorno, senza lavori programmati. Nessuna AI: i dati non escono da US.

### Tocchi pronti dopo ogni foglio (25/11)

**Stato:** in staging il 25/11 (PR #303, merge 55c88bcf). Founder, 25/11: «i tap non sono reattivi sul calendario».

**Cosa cambia:**
- **La causa:** chiuso un foglio (il giorno di Noi, ma anche gli altri), l'app restava bloccata finché il foglio non finiva di sparire. Per il giorno di Noi, che non aveva una sua animazione d'uscita, il blocco durava un secondo intero: il tocco sul giorno dopo si perdeva.
- **Ora:** un foglio che sta uscendo conta già come chiuso, e la pagina sotto risponde subito, ovunque nell'app. Nel calendario ogni tocco apre il giorno in circa 25 millisecondi, anche subito dopo averne chiuso un altro.
- **Il giorno di Noi** sale e scende come gli altri fogli del calendario, con la maniglia in alto.

**Server:** niente.

### Icone a un tono e il giorno in un riquadro (25/11)

**Stato:** in staging il 25/11 (PR #302, merge afbe1ecc, sito …-safbe1ecc). Founder, 25/11: «togliamo ora il doppio colore dalle icone che non mi piace più», poi «premendo il giorno si apra una sorta di popup con scritto gli impegni di quel giorno, togliendo la barra di sotto inutile».

**Cosa cambia:**
- **Icone a un tono:** le icone tornano a un solo tratto nel loro colore. Esce il pieno nel colore dell'altra persona sotto il contorno (le «icone a due toni» del 24/11), anche nella barra in basso: la pagina aperta torna un'icona piena in un colore solo.
- **Il giorno in un riquadro:** in Noi la scheda del giorno scelto sotto il calendario esce. Toccando un giorno sale dal basso un riquadro con il giorno, i suoi ricordi, gli impegni, i giorni speciali coi personaggi e «Aggiungi a questo giorno». Si chiude con la X, toccando fuori o col tasto indietro. Quello che apri da lì (un impegno, un ricordo, il modulo per aggiungere) sale al posto del riquadro.
- **Noi** ora va dal prossimo incontro al calendario e poi alla lavagna.

**Server:** niente.

### L'isola e Il vostro angolo in tre parti (25/11)

**Stato:** in staging il 25/11 (PR #301, merge bc1a92cb, sito …-sbc1a92cb). Founder, 25/11, sulla tavola «US · Oggi e il vostro angolo» (https://claude.ai/artifact/QtAJmuJTt6cRvertx7ycJm): «Voi, guardaroba, premi mi piace perché divide il tutto», ma i personaggi grandi sulla foto «coprono la foto»; poi la sua idea dell'isola, provata sulla tavola: «Molto bello, proviamo come hai consigliato».

**Cosa cambia:**
- **L'isola:** il simbolo US in alto sta in una piccola capsula. Toccandolo, la capsula si allarga in «Il vostro angolo · Livello N · tocca qui» e i due personaggi si affacciano da dentro, uno dopo l'altro. Un secondo tocco apre l'angolo; se non la tocchi, dopo 6 secondi torna il simbolo. Il disegno del simbolo è lo stesso, e gli effetti del simbolo (premi della Sintonia) restano. Senza la coppia completa resta solo il simbolo.
- **Si apre da sola:** la prima volta in Oggi, coi personaggi che mandano un cuore, e ogni volta che arrivate a un livello nuovo, coi personaggi in festa. Ogni telefono se lo ricorda per conto suo.
- **Via i personaggi dalla foto:** il bottone dei personaggi sopra la data in Oggi esce, perché ora la strada è l'isola.
- **Il vostro angolo:** in cima i personaggi e il livello, poi tre schede.
  - **Voi:** «La vostra settimana», con un cuore per ogni giorno fatto insieme, l'iniziale del giorno e oggi cerchiato; senza giorni dice «Iniziate oggi: basta una risposta alla domanda». Poi «Per crescere insieme»: la domanda di oggi, Gioca, Ricordi e Ti penso, Le vostre idee, ognuna col tasto che porta lì. Poi gli ultimi progressi, aperti, e come cresce la Sintonia.
  - **Guardaroba:** forma, testa, viso, come prima. «Cambia look» dal Profilo apre direttamente questa scheda.
  - **Premi:** il prossimo sblocco e i vostri sblocchi.
- **Il ritmo** diventa «3 giorni di fila»; a zero giorni non mostra più «0 giorni».

**Server:** niente.

### Noi, Fase B.3: «Bea ti ha lasciato un post-it» (25/11)

**Stato:** in staging il 25/11 (PR #300, merge 6e0aa473); `send-web-push` pubblicata su staging (run 45569314713). Founder, 25/11: «Chiudiamo Noi come hai proposto». Decisione D15 del grill-me di Noi.

**Cosa cambia:**
- **L'avviso:** chi scrive un post-it nuovo, quando lo chiude con qualcosa scritto, fa arrivare alla sua persona «Bea ti ha lasciato un post-it». Toccato, apre la lavagna.
- **La stessa regola della lavagna:** stesso interruttore in Profilo › Notifiche, che ora dice «Quando la tua persona disegna o ti lascia un post-it». Al massimo un avviso ogni 2 ore, condiviso col disegno: se in un'ora disegni e lasci un post-it, arriva un avviso solo. Contano solo i post-it scritti da te negli ultimi 30 minuti.
- **Android:** il telefono scrive l'avviso da sé, dal tipo «postit». Le app installate prima di questa versione mostrano l'avviso generico di US finché non si aggiornano.

**Server:** la funzione `send-web-push` accetta il tipo `postit` (`dispatchPostitPush` in `_shared/lavagna-push-core.mjs`) e registra l'avviso come uno della lavagna. Nessuna migrazione.

### Noi, Fase B.2: le idee diventano impegni, «L'avete fatto?», le penne della coppia (25/11)

**Stato:** in staging il 25/11 (PR #299, merge fafe2b95, sito …-sfafe2b95). Founder, 25/11: «Push e unione poi andiamo avanti con il resto». Decisioni D12 e D13 del grill-me di Noi; tavola «US · Noi, il vostro tempo» (schermate Idee e Fatto).

**Cosa cambia:**
- **Le vostre idee:** in primo piano, ogni idea ha il pallino del colore di chi l'ha avuta. Accanto c'è «Scegli il giorno», che chiude il post-it e fa scegliere il giorno nel calendario di Noi (la stessa scelta del dettaglio dell'idea); poi l'idea diventa un impegno e mostra «Fissata» col suo giorno. Se la tua persona dice che l'avete fatta, c'è «Sì, fatto» per confermare. In fondo c'è il campo «Un'idea nuova» e quante ne avete già fatte. Esce la spunta «vissuta» sul post-it (D13).
- **«L'avete fatto?»:** il giorno dopo un impegno nato da un'idea (o dopo l'ultimo giorno, se durava di più), aprendo Noi sale un foglio coi due personaggi. «Sì, l'abbiamo fatto» segna l'idea come fatta, con la stessa regola in due di prima, e propone una foto in Ricordi. «Non ancora, scegliamo un altro giorno» apre l'impegno per spostarlo. Lo chiede una volta sola per idea e solo per la settimana dopo (D13).
- **Le penne della lavagna:** sono il tuo colore, quello della tua persona, quello di Noi e il bianco, nei colori scelti dalla coppia. L'ambra esce: i tratti già fatti in ambra prendono il colore di Noi, quelli in rosa e lilla il colore di Francesco e di Beatrice. Anche il widget della lavagna disegna coi colori della coppia (D12).

**Server:** niente. Le penne usano le stesse chiavi che il server già tiene (rosa, lilla, ambra, latte), con un significato nuovo.

### Noi, Fase B.1: La lavagna con i post-it sopra (25/11)

**Stato:** in staging il 25/11 (PR #298, merge a436904f, sito …-sa436904f); migrazione applicata a US-STAGING il 25/11 con «Supabase SQL (manual)» (run 45568004170), in produzione no. Founder, 25/11: «non abbiamo ancora inserito i post-it all'interno di lavagna», poi «si concordo» al piano (Fase B dopo gli interruttori). Decisioni D3–D5, D11, D12 del grill-me di Noi e tavola «US · Noi, il vostro tempo» (schermate Main e Lavagna).

**Cosa cambia:**
- **«La lavagna» al posto di «Bacheca»:** in Noi, sotto il giorno scelto, il disegno della lavagna più grande, con «+ Post-it» e «Apri». Sopra il disegno, i tre post-it più recenti e, nell'angolo in alto a destra, «Le vostre idee» con quante ne restano da vivere. Senza disegno e senza post-it, i due personaggi invitano a disegnare (D3, D5, D11).
- **La lavagna a schermo intero:** si chiama «La lavagna». Mostra i sei post-it più recenti sopra il disegno e il tasto «+ Post-it» sul tabellone. Ogni post-it si trascina con un dito e resta dove lo lasci, per tutti e due (D4). Quelli mai spostati prendono un posto libero, in due colonne.
- **Il post-it in primo piano:** toccato, un post-it viene davanti sopra un velo scuro, e lì si scrive, si spunta la lista e si stacca. Lo stesso vale per «Le vostre idee». Il tasto indietro e un tocco fuori lo chiudono salvando.
- **La carta di chi scrive:** il post-it ha il colore di chi l'ha scritto, tu o la tua persona. Esce la scelta della carta (giallo, rosa, azzurro, verde). In «Tutti i post-it» i filtri sono Tutti, Tuoi e quelli della tua persona (D12).
- **Non in questa fase:** «Scegli il giorno» per le idee, «L'avete fatto?», le penne tu/partner/Noi/bianco senza ambra e il widget (B.2); l'avviso «X ti ha lasciato un post-it» (B.3).

**Server:** nuova migrazione `20261125120000_couple_notes_posto.sql`, con le colonne `couple_notes.board_x` e `board_y` (da 0 a 1, vuote finché il post-it non si sposta) e un vincolo. Il controllo dei post-it (`private.couple_notes_guard`) fa crescere la revisione anche per uno spostamento, ma lascia com'erano chi l'ha cambiato e quando: il post-it continua a dire «Bea · ieri». Finché la migrazione non c'è, l'app legge i post-it senza posto e lo spostamento resta solo sul telefono. L'esportazione dei dati non cambia.

### Interruttori più chiari (25/11)

**Stato:** ramo `claude/interruttori`, verso il ramo fisso di staging. Founder, 25/11 (screenshot del nuovo impegno): «studia questi bottoni on/off, fai vedere meglio il bordo e quando sono accesi colorali».

**Cosa cambia:** gli interruttori hanno un bordo ben visibile da spenti e si colorano da accesi: di notte con la sfumatura dei vostri due colori, di giorno in ceralacca; il pallino è bianco con un'ombra. Vale per il nuovo impegno («Ci vediamo», «Ogni anno»), gli eventi, il Profilo e le sue finestre. Prima l'acceso restava scuro: una regola generale dei campi copriva il colore.

**Server:** niente.

### Oggi: il velo in fondo alla foto (25/11)

**Stato:** ramo `claude/oggi-velo`, verso il ramo fisso di staging. Founder, 25/11: «il velo è carino, lo farei un po' meno accentuato e lo metterei anche alla dark mode, ovviamente nera».

**Cosa cambia:** in Oggi la foto sfuma in fondo, sopra la barra, con la stessa forma di giorno e di notte: trasparente fino a metà, poi un velo che sale piano senza mai coprire del tutto. Di giorno è color carta e più leggero di prima; di notte è nero e sostituisce la fascia scura di prima, che diventava nero pieno. Anche nell'app nativa.

**Server:** niente.

### Transizioni: come in produzione, col colore sfumato (25/11)

**Stato:** ramo `claude/transizioni-ogni-tocco`, verso il ramo fisso di staging. Founder, 25/11: «se passo velocemente da una pagina all'altra non è reattivo, non rifà una nuova transizione», poi «vedi su produzione com'è reattivo, devi fare la stessa cosa qui in staging solo con il gradiente che abbiamo».

**Cosa cambia:**
- **La logica di produzione:** il colore copre in 260 ms; mentre sale, un tocco su un'altra scheda gli fa cambiare subito colore e pagina di arrivo (sulla scheda di partenza il colore torna indietro); a pagina cambiata, un tocco fa partire subito una transizione nuova. Prima ogni tocco a metà cambiava pagina di colpo.
- **Col colore sfumato:** il cerchio che copre ha il bordo morbido, e la pagina nuova si apre da un buco morbido che si allarga dal tasto (in produzione entrambi hanno il bordo netto). Sui telefoni che non sanno animare il buco, il colore si dissolve.
- **Giorno e Notte:** i colori delle schede si ricordano anche per tema; prima, dopo un cambio di Aspetto (o Automatico al tramonto), il colore tra le pagine restava quello del tema di prima.

**Server:** niente.

### Noi, Fase A: il vostro tempo insieme (24/11)

**Stato:** ramo `claude/revisione-temi-transizioni`, verso il ramo fisso di staging; la migrazione va applicata a US-STAGING col via del founder. Founder, 24/11: «noi è ancora uguale a prima»; decisioni del grill-me D1–D16 e tavola «US · Noi, il vostro tempo» (https://claude.ai/artifact/WZ1Q5PgRMq6VaJmuY9gpUh).

**Cosa cambia:**
- **Un calendario solo:** escono «Mese / Prossimi» e la vista «Prossimi». Il calendario del mese resta com'è (D1–D2).
- **«Vi rivedete tra»:** per le coppie a distanza (`couples.distance_mode = far`) una scheda in cima con i due personaggi ai lati e un timer in giorni, ore e minuti, verso il prossimo impegno con «Ci vediamo» acceso. Il giorno stesso dice «Oggi vi vedete» e i personaggi hanno il cuore (D6).
- **Un modulo solo:** «Che cosa», «Quando» (si può cambiare anche creando), «Ora · se c'è» (senza ora è tutto il giorno; con l'ora dura un'ora, o quanto durava se lo modifichi), «Solo mio / Nostro», gli interruttori «Ci vediamo» (lo rende Nostro) e «Ogni anno» (lo salva tra le date che tornano ogni anno, negli eventi). «Data speciale» non c'è più. Nel database impegni ed eventi restano separati (D7–D8).
- **Giorni speciali:** nel giorno scelto i due personaggi vestiti per l'occasione: compleanno (cappello da festa), mesiversario e cento giorni (festa), «Ci vediamo» (cuore). Il giorno dell'anno in US dice «il vostro anno è pronto da sfogliare» con «Apri Il vostro anno» (D10, D14).
- **Non in questa fase:** il promemoria nel modulo; la lavagna con post-it e idee, gli avvisi (Fase B); «Bacheca» di Noi resta col suo nome fino alla Fase B.

**Server:** nuova migrazione `20261124233000_calendario_ci_vediamo.sql`: colonna `calendar_entries.ci_vediamo boolean not null default false` e un indice parziale. Finché non c'è, l'app legge e scrive come prima (senza «Ci vediamo»).

### Revisione di transizioni e temi (24/11)

**Stato:** ramo `claude/revisione-temi-transizioni`, verso il ramo fisso di staging. Founder, 24/11: «le transizioni non vanno ancora bene e i temi light e dark hanno un po' di problemi».

**Cosa cambia:**
- **Transizioni:** il cerchio di colore è piccolo (480 px), disegnato una volta su un livello che resta sempre nella pagina, e la GPU lo ingrandisce: prima era un livello da circa 4000 px che il telefono ridisegnava a pezzi mentre cresceva. I colori delle schede si leggono in un momento quieto, così il primo tocco non paga un ricalcolo. I blocchi della pagina nuova entrano subito, 30 ms l'uno dall'altro.
- **Giorno:** scritte piccole e testo d'esempio nei campi più scuri; il titoletto sopra i fogli in ceralacca (prima era rosa pastello e non si leggeva); scritte nei colori della coppia più scure; verde più scuro. I visori delle foto e la fotocamera restano scuri, come la galleria del telefono.
- **Controllato:** contrasto di ogni scritta su 18 fogli, di giorno e di notte.

### Aspetto: Giorno e Notte (24/11)

**Stato:** in staging dal 24/11 (PR #293, merge `6e568df5`, sito `…-s6e568df5`). Founder, 24/11, dalla tavola «US · Quaderno, giorno e notte»: «Mi vanno bene i consigli sulle tre scelte, mi piace, applica il tema light e quello dark con la possibilità di scelta nelle impostazioni».

**Cosa cambia:**
- **Giorno, il Quaderno:** carta (`#f3ece1`) per le pagine, fogli (`#fbf7f0`) per le schede, inchiostro (`#231b1d`) per le parole, ceralacca (`#b8452f`) per i tasti, per la scheda aperta nella barra e per le scritte piccole sopra i titoli. I vostri colori sono gli stessi che avete scelto, più polverosi, perché sulla carta si leggano: personaggi, «chi l'ha messo», nastri.
- **Notte:** è la notte di adesso, identica.
- **Profilo › Aspetto:** Automatico (segue il tema chiaro o scuro del telefono), Giorno o Notte. Vale per quel telefono. Il tema si applica prima che la pagina si disegni, quindi niente lampo scuro.
- **Oggi:** la foto resta una foto. Scritte e icone sopra restano chiare, la foto sfuma nella carta, la scheda della domanda è di carta, «Come stai?» è un'etichetta di carta.
- **Polaroid e post-it:** restano di carta anche di notte, come prima.
- **Per ora sempre di notte:** accesso, primo avvio, il giro con i personaggi, l'attesa del partner e il blocco con l'impronta, che hanno un disegno notturno approvato.
- **Controllato:** il contrasto di ogni scritta visibile, di giorno e di notte, su Oggi, Noi, Ricordi, Gioca, Profilo e sui fogli (domanda, Come stai, countdown, angolo, nuovo impegno, Prossimi, nuovo ricordo, bacheca, Ti penso).
- **Da fare a parte:** su Android ora, batteria e notifiche in alto restano bianche anche di giorno (serve un plugin nativo e un APK nuovo); i widget e l'anteprima nel Profilo restano scuri; non ho ancora controllato tutti i fogli rari (giochi in corso, lettere, album, Il vostro anno).

**Server:** niente.

### Transizioni fluide (24/11)

**Stato:** in staging dal 24/11 (PR #291, merge `cb9d0c11`, sito `…-scb9d0c11`); la parte «reattiva» sul ramo `claude/transizioni-reattive`, verso il ramo fisso di staging. Founder, 24/11: le transizioni «al momento sono veloci ma se ci fai caso non fluide», poi, provate su staging: «se cambi velocemente le pagine non reagiscono, forse sono un po' lentine».

**Cosa cambia:**
- **Reattive:** un tocco sulla barra mentre il colore si muove cambia pagina subito (36–82 ms col telefono medio simulato) e il colore rimasto sfuma in 160 ms; prima ogni tocco aspettava la fine del cerchio e ne faceva partire un altro. Il cerchio è anche più corto: 460 ms, dissolvenza 300 (circa 0,8 secondi in tutto).
- **Cambio pagina dalla barra:** il colore che copre lo schermo ora è un disco che si allarga con una trasformazione, sulla GPU. Prima era un ritaglio (clip-path) ridisegnato a ogni frame dal processore, e si fermava quando il telefono era occupato. La pagina cambia appena il colore copre lo schermo, poi il colore si dissolve mentre salgono i blocchi della pagina nuova. Al posto del «buco» che si apriva dal tasto c'è la dissolvenza. **Niente bordo netto:** il cerchio è pieno fino a metà e poi sfuma, così nasce dal tasto come un bagliore e prende la pagina piano piano, poi si dissolve. Founder, 24/11: su una prima versione a 300 ms «non sono un po' troppo veloci?»; poi «volevo eliminare il bordo netto e fare sì che prendesse piano piano la pagina» (un'onda dal basso provata in mezzo è stata scartata).
- **Profilo:** stesso scorrimento di prima, con la curva più morbida.
- **Suoni:** la preparazione dell'audio (la prima volta costa un frame lungo) non cade più in mezzo a un cambio pagina.
- **Misurato:** il colore pieno resta 70–100 ms con la CPU normale e 115–150 ms con la CPU rallentata 4 volte (un telefono medio), il tempo di preparare la pagina sotto; la marea non si blocca più a metà.

**Server:** niente.

### Redesign: uno stile solo (24/11)

**Stato:** in staging dal 24/11 (PR #290, merge `449d3bda`). Founder, 24/11, dalla tavola «Una mano sola» (fogli «Gioca · com'è adesso», «Gioca · una mano sola», «Le regole di disegno»): «Concordo».

**Cosa cambia:**
- **Personaggi:** contorno sottile nel colore scuro della loro forma, mai nero, e niente più alone chiaro intorno (Oggi, angolo, Profilo, Gioca, intro). Le guance prendono lo stesso tono.
- **Icone dei giochi ridisegnate:** sono i due personaggi che giocano (Per voi, Scopritevi con la lente, Confrontatevi coi due fumetti, Ridete, Quanto mi conosci, Rivivete con la polaroid, Questo o quello con le due carte), solo nei vostri due colori più il chiaro della carta; esce l'ambra.
- **Via «Pronto»:** una casella pronta non ha etichetta; restano «Giocato» e «Domani».
- **Da decidere:** i temi e gli effetti di Oggi e i countdown oro e cromo hanno colori loro (ricolorarli coi vostri due, o tenerne pochi).

**Server:** niente.

### Redesign: icone a due toni e sfondo nero caldo (24/11)

**Stato:** icone in staging dal 24/11 (PR #288, merge `64660439`), nero caldo dal 24/11 (PR #289, merge `ed27d331`). Founder, 24/11, dalla tavola «US · icone e colori»: «Possiamo provare B e marea», poi, provati Marea, Due luci e Aurora: «Nero caldo».

**Cosa cambia:**
- **Icone a due toni:** sotto il contorno di ogni icona c'è la sua versione piena ufficiale di Phosphor nel colore dell'altra persona, a metà. Le icone senza versione piena (croce, più, frecce) restano a una linea; sui tasti colorati il riempimento non c'è. Anche la barra in basso: il riempimento dell'altra persona sotto ogni icona, più forte su quella aperta.
- **Sfondo nero caldo:** nessuno sfondo colorato e niente più luce colorata in alto: un nero appena caldo (`#120d11`) su tutte le pagine; il colore della coppia sta nelle cose (personaggi, icone, nastri, gettoni). Marea e le varianti per confrontarle (`?sfondo=…`) sono state tolte.
- 27 icone piene nuove in `assets/icons/phosphor/` (file ufficiali Phosphor, licenza MIT), in cache.

**Server:** niente.

### Redesign, fase 8: Ricordi a polaroid e la bacheca (24/11)

**Stato:** in staging dal 24/11 (PR #287, merge `19bddbbf`, sito `…-s19bddbbf`). Founder, 24/11: «Vai allora andiamo avanti». Missione: [redesign-definitivo.md](../missions/redesign-definitivo.md), D12; tavole «Ricordi», «Bacheca» e «Bacheca intera» approvate il 23/11.

**Cosa cambia:**
- **La Raccolta a polaroid:** due per riga, mese per mese, un po' storte, col nastro nel colore di chi ha messo la foto, la didascalia scritta sotto (in corsivo) e il giorno.
- **Raccolta · Bacheca · Mappa** in cima a Ricordi al posto del tasto «Mappa».
- **La bacheca da detective:** i posti sono cartellini appuntati, messi come su una cartina vera (nord in alto), con fino a tre polaroid intorno e «+N» se ce ne sono di più; un filo rosso unisce i posti nell'ordine in cui ci siete stati la prima volta. Il cartellino apre la mappa lì, la polaroid apre il Ricordo.
- **«Da appuntare»:** i Ricordi senza posto, con «Aggiungi il posto».
- Si dispone da sola con quello che la pagina ha già: nessun dato nuovo, nessuna lettura in più.

**Server:** niente. **Da sapere:** la didascalia è in Fraunces corsivo, perché l'app non ha un carattere scritto a mano (Caveat, nella tavola, andrebbe aggiunto). Il centraggio delle facce (#279) non c'è ancora: le polaroid tagliano la foto al centro.

### Redesign, fase 7: l'intro con i personaggi (24/11)

**Stato:** in staging dal 24/11 (PR #287, merge `19bddbbf`). Founder, 24/11: «Vai allora andiamo avanti». Missione: [redesign-definitivo.md](../missions/redesign-definitivo.md), D14; tavole dell'intro approvate il 23/11.

**Cosa cambia:**
- **Il giro prima dell'accesso** sono tre scene con i due personaggi (un tondo rosa e un quadrato lilla): uno accanto all'altro con «Un posto solo per voi due», un Ti penso che vola dall'uno all'altro (occhi a cuore), la festa dentro l'anello della Sintonia.
- **«Chi sei in US?»** al posto del passo coi cerchi: chi crea la coppia e chi entra scelgono la forma (Tondo, Quadrato, Triangolo, Goccia, Nuvola) e il colore, e vedono subito il loro personaggio. La forma si salva come nel guardaroba.
- **Nell'attesa** il tuo personaggio aspetta accanto al posto vuoto dell'altra persona, sopra il codice.
- **Quando l'altra persona entra**, chi aspettava vede «Ora siete in due» coi due personaggi che fanno festa.

**Server:** niente di nuovo (usa `set_my_character_shape`, già su US-STAGING con le migrazioni dei personaggi, non in produzione).

### Redesign, fase 6: Gioca con i gettoni (24/11)

**Stato:** in staging dal 24/11 (PR #287, merge `19bddbbf`). Founder, 24/11: «Vai allora andiamo avanti» (le fasi 6–8, poi un controllo insieme). Missione: [redesign-definitivo.md](../missions/redesign-definitivo.md), D10 e D11; tavole «Gioca» e «Gioca, gettoni finiti» approvate il 23/11.

**Cosa cambia:**
- **Tre gettoni grandi in cima a Gioca** al posto del contatore con i tre pallini: «Ancora 2 su 3 oggi · Ogni partita nuova usa un gettone». Il numero resta quello del server.
- **Il gettone vola nel gioco** quando parte una partita nuova, al posto della finestra «Userete 1 delle 3 partite di oggi» (anche quella per rigiocare un gioco della settimana). Con «Riduci movimento» il gettone si spegne e basta.
- **A zero gettoni:** «Domani altre 3» con l'ora del rinnovo («tra 6 ore e 12 minuti», mezzanotte di Roma) e, solo lì, la riga «Partite illimitate con US Plus · In arrivo» con «Avvisami».
- **«Vi aspetta» in alto:** le partite dove tocca a te o dove le risposte sono pronte, col personaggio dell'altra persona, il gioco, «Bea ha giocato, tocca a te» e un tasto («Gioca» o «Scopri»).
- **I vostri giochi:** Per voi è la prima casella (nel colore della pagina), poi i cinque giochi e Questo o quello in fondo. Ogni casella dice una cosa sola: **Pronto**, **Giocato** o **Domani**; sotto, il tipo di gioco o a che punto siete.
- **Esce la sfida della settimana** (D10): niente più scheda in Gioca né pallino su Gioca per la foto dell'altra persona. I dati restano, si nasconde soltanto.
- **Esce la striscia dei 7 giorni** in cima a Gioca: era legata alla domanda di oggi, che è già uscita da Gioca.
- Restano «La vostra domanda», «Da continuare» (solo per le partite che nessuna casella rappresenta) e «Partite completate».

**Server:** niente. **Da decidere:** le notifiche della sfida della settimana (lunedì e sabato) partono ancora dal server: vanno fermate prima della produzione, e su staging col via del founder.

### Redesign, fase 5: Oggi senza schede di suggerimento (24/11)

**Stato:** in staging dal 24/11 (PR #286, merge `48335bb5`, sito `…-s48335bb5`). Founder, 24/11: «Fase 5 vai». Missione: [redesign-definitivo.md](../missions/redesign-definitivo.md), D9.

**Cosa cambia:**
- **Via la zona delle schede su Oggi.** Sopra la barra restano la didascalia della foto, la riga (prossimo impegno, distanza, Come stai) e la domanda di oggi. Ogni avviso che passava di lì ha ora il suo posto.
- **Ti penso ricevuto:** un avviso breve in alto, «Bea ti pensa ♡» con «Apri» (le reazioni), una sola volta per ogni Ti penso su quel telefono: subito se US è aperta, altrimenti la prima volta che la apri entro un giorno. Restano gli occhi a cuore del tuo personaggio per 3 ore. Dalla notifica il foglio delle reazioni si apre da solo, senza avviso sopra.
- **Lasciato per te:** il pallino sulla busta, uno solo, nel colore di chi l'ha lasciato (prima erano due, rosa e lilla).
- **Tocca a te:** quando l'altra persona vi aspetta in una partita (o in «Per voi»), il pallino è su Gioca; quando ha già risposto alla domanda di oggi e tu no, resta su Oggi.
- **Risposte pronte:** lo dice la scheda della domanda («Risposte pronte · Scopri», i due personaggi vicini con il cuore) finché non le apri; prima era una scheda a parte, che si poteva nascondere scorrendo. La funzione del server che la nascondeva resta per le app già uscite.
- **Mesiversario, anniversario e ogni 100 giorni insieme:** la festa dei personaggi (per i 100 giorni è nuova; prima era una scheda).
- **Notifiche:** niente invito su Oggi. Le chiede l'iscrizione; dopo, Profilo › Notifiche mostra lo stato e le attiva. Sul telefono, se dopo «Attiva» la rete non risponde, lì si legge «In attivazione · Le attivo appena la rete risponde» con «Riprova» (prima lo diceva la scheda di Oggi).
- **«La cosa di oggi»:** via i passi della prima settimana (pallini, «Fatto ♡ · Domani: …», «Settimana finita»). Il server li conta ancora. Restano la serie, «Manda un Ti penso» e «Oggi c'eravate voi due ♡».
- **La domanda «Vi vedete spesso?»** non compare più su Oggi: si sceglie in Impostazioni › Voi.
- **La sfida della settimana** non è più su Oggi (D10). In Gioca resta fino alla fase 6, e la foto dell'altra persona accende ancora il pallino su Gioca.

**Server:** niente.

**Test:** `tests/oggi-pulita-fase5.test.js` e `tests/m12a-oggi-priority.test.js` (riscritto); aggiornati i test che descrivevano le schede.

### Redesign: il guardaroba sui livelli vuoti della Sintonia (24/11)

**Stato:** in staging dal 24/11 (PR #285, merge `58bac1b0`, sito `…-s58bac1b0`); migrazione applicata su US-STAGING il 24/11 (run 45288670020), non in produzione. Decisione del founder del 24/11 («proposta A», tenendo il Simbolo US).

**Cosa cambia:**
- Dopo l'uscita di Atmosfere, Colore di Noi, compagni e accessori, i livelli 8, 11, 14 e 19 non davano più niente. I primi cinque accessori del guardaroba restano dove sono (occhiali 150 punti, cappello 400, fiocco 700, sciarpina 1000, occhiali da sole 1350); gli ultimi quattro arrivano con quei livelli: gala al livello 8 (4550 punti), cuffie all'11 (8750), coroncina al 14 (14300), corona al 19 (26550). I momenti (macchinetta, fascia dei 100, cappello da festa) non cambiano.
- Il momento del nuovo livello nomina l'accessorio che arriva («Gala nel guardaroba») e, se non ci sono altri premi, il tasto «Prova il look» apre il guardaroba nell'angolo.
- Il Simbolo US resta tra i premi della Sintonia (livelli 6, 9 e 13), come prima.

**Server:** nuova migrazione `20261123231417_personaggi_scala_premi.sql` (dopo quella del guardaroba): cambia le soglie in `private.character_unlocks` e toglie a chi lo porta un accessorio che con la scala nuova non è più sbloccato. **Solo staging** finché il founder non dice altro; in produzione va con le altre due dei personaggi, prima del sito.

**Test:** `tests/personaggi-scala-premi-db.test.js` (database) e `tests/personaggi-scala-premi.test.js`.

### Redesign, fase 4: i personaggi al posto dei cerchi e il guardaroba (23/11)

**Stato:** in staging dal 23/11 (PR #284, merge `f0bc68fe`, sito `…-sf0bc68fe`). Missione: [redesign-definitivo.md](../missions/redesign-definitivo.md), D2 e D4.

**Cosa cambia:**
- **La domanda di oggi su Oggi:** al posto dei due cerchi, i due personaggi (il tuo a sinistra, il suo a destra). Il posto di chi non ha ancora risposto è tratteggiato; quando avete risposto tutti e due si avvicinano e tra loro sale un cuore. Se rispondi per secondo, li vedi avvicinarsi.
- **La Sintonia nell'angolo:** via i due cerchi; i due personaggi in cima all'angolo stanno più vicini quanto più siete vicini al livello successivo, e a un livello nuovo saltano insieme.
- **La scheda della coppia nel Profilo:** i due personaggi al posto dei cerchi con l'iniziale o la foto.
- **Le reazioni dei personaggi** (portate da staging): festa con i coriandoli nel giorno del mesiversario e dell'anniversario; occhi a cuore per 3 ore dopo un Ti penso ricevuto (il proprio personaggio); l'altro saluta con la mano quando ha già risposto alla domanda e tu no; assonnati dalle 22 alle 6. Senza animazioni con il movimento ridotto.
- **Il guardaroba nell'angolo** («Il tuo guardaroba»): la forma (tondo, quadrato, triangolo, goccia, nuvola), una cosa in testa e una sul viso o al collo, con le soglie già decise il 21/11 e controllate dal server (occhiali 150 punti, cappello 400, fiocco 700, sciarpina 1000, occhiali da sole 1350, gala 1700, cuffie 2100, coroncina 2550, corona 3000, poi spostate il 24/11, vedi sopra; macchinetta al primo Ricordo, fascia dei 100 a 100 giorni, cappello da festa al primo anno). Sotto, il prossimo da sbloccare con la barra. Nel Profilo, «Cambia look» porta lì.
- Il personaggio in alto a destra e quelli sulla foto mostrano subito il nuovo look.

**Server:** usa `set_my_character_look`, `set_my_character_shape` e `my_character_unlocks` delle migrazioni dei personaggi (già su US-STAGING; in produzione vanno prima del sito, vedi sotto).

**Non ancora:** la scala nuova dei premi della Sintonia (fatta il 24/11, vedi sopra). Il passo del colore all'iscrizione resta con i cerchi fino alla fase 7 (intro).

**Test:** `tests/personaggi-fase4.test.js` più i test aggiornati.

### Redesign: la domanda esce da Gioca, la Sintonia va in «Il vostro angolo» (23/11)

**Stato:** in staging dal 23/11 (PR #283, merge `cccc4c0d`, sito `…-scccc4c0d`). Founder, 23/11: «ricorda di togliere la domanda di oggi e di spostare sintonia come nel redesign». Missione: [redesign-definitivo.md](../missions/redesign-definitivo.md), D2, D3 e D11.

**Cosa cambia:**
- **Gioca senza la domanda di oggi:** la domanda resta solo su Oggi. In Gioca restano la settimana delle risposte e i giochi; gettoni, «Vi aspetta» e i tre stati arrivano con la fase 6.
- **Gioca senza le schede Giochi/Sintonia:** Gioca è solo i giochi.
- **I due personaggi sulla foto di Oggi** (sopra la riga della foto, a destra), nello stesso ordine sui due telefoni: chi ha creato la coppia, poi chi è entrato. Si vedono solo quando ci siete tutti e due.
- **«Il vostro angolo»:** toccando i personaggi si apre un foglio dal basso con i due personaggi e i loro nomi, poi la Sintonia di prima, uguale: livello, ritmo, prossimo sblocco, «I vostri sblocchi» (temi ed effetti di Oggi, stili del countdown, Ti penso, icona), ultimi progressi, «Come cresce la Sintonia». Si chiude con la X, toccando fuori, con Esc o con il tasto indietro di Android. Ha il colore di Noi, il punto di mezzo tra i vostri due.
- Si apre l'angolo anche dai collegamenti che portavano alla scheda Sintonia, e dopo una missione completata, sulla pagina dove sei.
- Restano per la fase 4: i cerchi del livello diventano i personaggi, il guardaroba, la scala nuova dei premi (numeri da mostrare prima).

**Test:** `tests/angolo.test.js`, un test nuovo in `tests/struttura-browser.test.js` (si apre dai personaggi, la Sintonia c'è e non esce dal foglio, Gioca senza domanda e senza schede).

### Redesign: via le mascotte (23/11)

**Stato:** in staging dal 23/11 (PR #283, merge `cccc4c0d`). Founder, 23/11: «ricorda di togliere le mascotte». Missione: [redesign-definitivo.md](../missions/redesign-definitivo.md), D5 (Compagni in pensione per tutti).

**Cosa cambia:**
- **Nessuno siede più sopra la barra:** Maudit, Milo, Bea e Firix non compaiono più, per nessuno. Tolti dall'app `pet.js`, `companions.js`, `pet.css`, `companions.css` (anche dai build e dalla cache offline).
- **Via** la riga «Compagni» dalle Impostazioni, l'avviso «È arrivato…» su Oggi, il gruppo «Compagni» e gli «Accessori» del compagno tra i premi della Sintonia (ritirati: le scelte salvate restano leggibili).
- **Restano:** la funzione del server `get_companions_v1` con i suoi dati, e le immagini approvate in `assets/derived/pet/` (1,1 MB, ancora copiate nel pacchetto: toglierle è un asset approvato, serve il sì del founder).
- Gli accessori già presi passeranno ai personaggi con il guardaroba (fase 4).

**Novità all'uscita (D5):** una riga del tipo «I compagni sono andati in pensione: al loro posto, accessori per i vostri personaggi». Va scritta solo quando il guardaroba dei personaggi è in staging.

**Test:** `tests/via-mascotte.test.js`; tolti i test che provavano solo le mascotte nel client (`pet-foundation`, `pet-foundation-browser`, `maudit-interaction`, `maudit-interaction-browser`, `companions-v1-client`, `pet-accessories`). Resta `companions-v1-db.test.js` per il server.

### Redesign, fase 3: i colori della coppia (23/11)

**Stato:** in staging dal 23/11 (PR #282, merge `7fa2ca82`, sito `…-s7fa2ca82`). Missione: [redesign-definitivo.md](../missions/redesign-definitivo.md), D7 e D8.

**Cosa cambia:**
- **Le quattro pagine sono quattro passi dal tuo colore a quello dell'altra persona:** Oggi è il tuo, Noi a un terzo, Ricordi a due terzi, Gioca il suo. Ogni telefono parte dal suo. I passi si mescolano in OKLCH (`person-colors.js`): anche tra due colori opposti, come blu e pesca, non passano dal grigio. Il colore di Noi (le cose di tutti e due) è il punto di mezzo.
- **Cosa prende il colore della pagina:** la barra (icona e sfondo della scheda aperta), il colore che riempie lo schermo cambiando pagina, il bagliore in cima alla notte, le scritte, le icone e i contorni dentro ogni pagina. Le regole di prima non sono state riscritte: corallo, orchidea, ambra e menta ora vogliono dire «il colore di questa pagina» (`colori.css`).
- **I tasti principali** sono la sfumatura dei due colori, invece del solo tuo.
- **Ciò che fa ognuno resta nel suo colore** (la tua risposta, la sua, il cuore del Ti penso).
- **Leggibilità:** ogni passo di ogni coppia della tavolozza ha almeno 7:1 di contrasto sulla notte e 6,8:1 sotto l'inchiostro scuro dei tasti. Per questo il colore stesso fa da colore delle scritte, senza una seconda versione.
- **Via le Atmosfere e il Colore di Noi:** non si vedono più tra i premi e non si dipingono. Le scelte salvate restano leggibili nel database. I livelli che davano un'Atmosfera o un Colore di Noi restano senza premio visibile finché non arriva la scala nuova (fase 4).
- Lo sfondo resta vino: cambia solo la luce in cima, nel colore della pagina.

**Prima della produzione:** niente di nuovo sul server. Con le migrazioni dei personaggi già annotate qui sotto, i colori scelti con US Plus si leggono nella tavolozza nuova.

**Test:** `tests/colori-coppia.test.js` (contrasto di tutte le coppie, niente grigio a metà, i passi sui due telefoni, Atmosfere e Colore di Noi ritirati) più i test aggiornati dei colori fissi e delle Atmosfere.

**Novità per Play:** da scrivere con l'uscita del redesign.

### Redesign, fase 2: la struttura (23/11)

**Stato:** in staging dal 23/11 (PR #281, merge `38ff0468`, sito `…-s38ff0468`). Tavola approvata dal founder il 23/11 («Concordo»). Missione: [redesign-definitivo.md](../missions/redesign-definitivo.md), D6.

**Cosa cambia:**
- **Ti penso al centro della barra:** un cuore rialzato con la sfumatura dal tuo colore a quello dell'altra persona. Un tocco lo fa scoppiare subito (disco nel tuo colore, anello nel suo, sette coppie di puntini) e manda il Ti penso. Con il movimento ridotto non c'è lo scoppio. Non c'è più in alto a sinistra su Oggi, e non sparisce più su Ricordi, Gioca e Impostazioni.
- **La busta di Lasciato per te** va in alto a sinistra, solo su Oggi.
- **Il tuo personaggio in alto a destra** su Oggi, Noi, Ricordi e Gioca (Gioca ha ora il titolo): apre il Profilo. Lo disegna il nuovo `personaggi.js` (forma, colore, accessori già indossati, faccia di Come stai), portato dai personaggi di staging senza reazioni né guardaroba (fase 4).
- **Le Impostazioni diventano il Profilo:** in cima la tua scheda (personaggio, nome, forma, colore, Come stai), poi le Impostazioni di prima. La scheda della coppia torna sotto «Voi due». La freccia torna alla pagina da cui l'hai aperto, e la barra la tiene segnata.
- **Via la rotella da Noi** (le due che c'erano).
- **Lettura dei personaggi:** `profiles` legge anche `character_shape`, `character_head`, `character_face`. Se il server non li ha (produzione senza le migrazioni dei personaggi), rilegge le colonne di prima: nessun errore, solo i personaggi predefiniti.

**Prima della produzione:** le migrazioni dei personaggi della sezione qui sotto. Senza, ognuno vede il tondo rosa o il quadrato lilla.

**Test:** `tests/struttura.test.js` più i test aggiornati della barra, della testata di Oggi e delle Impostazioni.

**Novità per Play:** da scrivere con l'uscita del redesign.

### Staging riparte da main (23/11)

**Stato:** ramo `claude/staging-da-main`, verso il ramo fisso di staging. Il diario pulito di staging (#255–#278) è archiviato nell'etichetta `archivio/staging-diario-pulito-20261123` (`6c7aa160`) e non andrà in produzione. Missione: [redesign-definitivo.md](../missions/redesign-definitivo.md).

**Cosa porta in produzione, quando uscirà il redesign:**
- **Migrazioni dei personaggi** `20261115183900_personaggi_forma_e_colori.sql`, `20261120232852_personaggi_guardaroba.sql` e `20261123231417_personaggi_scala_premi.sql`, in quest'ordine (su US-STAGING, non in produzione): vanno applicate **prima** del sito. La prima cambia la tavolozza delle persone (oro, cielo e rubino diventano pesca, blu e prugna): prima dell'uscita contare in sola lettura chi li ha scelti.
- **Tavolozza** in `person-colors.js`: rosa, lilla, blu, salvia, pesca, prugna, menta, perla; i nomi vecchi si leggono come il colore nuovo più vicino finché la migrazione non li sposta.
- **Testo grande del telefono:** Android `setTextZoom` in `UsWebView.java` (vale solo da un APK nuovo), iPhone `-webkit-text-size-adjust` in `platform.js` (da provare con TestFlight); `aria-description` tradotto.
- **Tastiera ed emoji:** i campi delle parole di conferma non vengono riscritti su Android; i titoli dei tipi del calendario si tagliano per carattere; il nome dello spazio accetta emoji e suggerimenti.
- **Solo staging:** la versione `<rilascio>-s<commit>` a ogni pubblicazione e la pagina segnaposto dei rami di prova (script di build, nessun effetto sulla produzione).

**Test:** `tests/staging-build-id.test.js`, `tests/s3-1-public-auth.test.js`, `tests/accessibilita.test.js`, `tests/keyboard-emoji.test.js`, `tests/person-colors-*.test.js`, `tests/content-1-0-catalog.test.js`.

**Novità per Play:** nessuna voce a sé finché non escono le fasi del redesign.

### Fogli con la tastiera su iPhone (17/11)

**Stato:** branch `claude/whatsapp-video-review-99dc83`, da `main`. Trovato da Bea su TestFlight (video del 17/11): rispondendo alla domanda del giorno, sotto «Invia la mia risposta» ricompariva la pagina Oggi con la card della domanda. Provato col test nel browser che simula la tastiera di iPhone; da riprovare su TestFlight. Non su staging né in produzione.

**Cosa cambia:** con la tastiera aperta iPhone sposta in giù la parte visibile; i fogli (domanda del giorno, conto alla rovescia, eventi, Lasciato per te…) ora partono da lì e la coprono tutta. Solo sito (`fix4.js`, `dc-popup.css`), niente SQL né parti native. Su staging c'è lo stesso difetto anche col diario pulito (`dc-popup.css`, `diario.css` `.dy-foglio`): va corretto anche lì.

**Test:** `tests/us-v6-daily-reveal-browser.test.js` («with the iOS keyboard…»).

**Novità per Play:** nessuna voce a sé («Piccole correzioni»).

## Patch 1.5.1: «La cosa di oggi» e la mascotte che non sparisce più (13/11/2026)

**In produzione il 14/11 col via del founder («puoi passarlo tutto su produzione»):** migrazioni `20261113202138_cosa_di_oggi_v1.sql` (run 43614053143) e `20261113232109_revisione_testi.sql` (run 43614166584), controllate in sola lettura (`cosa_di_oggi` solo per `authenticated`, `guided_week` dal 14/11 alle 16:11 UTC, le tre sfide da fare insieme in `near`); 10 funzioni delle notifiche (run 43614174829, senza `s3-staging-send-web-push`); sito con build `us-rilascio-20261114-109` e Novità id `1.5.1`; poi AAB 1.5.1. Su staging prima: migrazioni (run 43506086376, 43613038149) e 11 funzioni (run 43613057381, 43613066146), prova con US LIVE.

### La cosa di oggi: serie gentile, prima settimana, animazioni

**Stato:** branch `claude/cosa-di-oggi`. Migrazione applicata su US-STAGING il 13/11 (run 43506086376, approvata dal founder) e controllata in sola lettura: `cosa_di_oggi` solo per `authenticated`, `private.feature_launches` con RLS e chiusa. Provata nell'emulatore con US LIVE sull'account di prova: risposta dell'altro account → «tocca a te» in tempo reale → risposta dal telefono → «Manda un Ti penso a …» → tocco, Ti penso vero → «Oggi ci siete stati tutti e due ♡»; poi, con la data della coppia di prova spostata al 12/11 solo su staging (era il 22/10 alle 15:34:58 UTC), «La vostra prima settimana · Fatto ♡ · Domani: la prima partita» con 2 pallini su 7. In prova trovati e corretti due difetti del telefono: una lettura che non risponde all'avvio non blocca più le successive (tempo massimo), e il «rileggi subito» dopo un Ti penso non riceve più la risposta di prima. Sito di staging non aggiornato (prova fatta con US LIVE dal PC). Non in produzione. Decisione: [DECISIONS.md, 13/11, «La cosa di oggi»](../DECISIONS.md).

**Cosa cambia:** il riquadro della domanda su Oggi resta com'è fino alle risposte. Dopo, al posto di «Rivedi», propone «Manda un Ti penso a …» e poi «Oggi ci siete stati tutti e due ♡» con le due iniziali. La serie («♡ 12 giorni di fila») prende il posto di «Una domanda, due risposte». Per le coppie nuove, nei primi 21 giorni, dopo la domanda arriva il passo del giorno (primo Ti penso, prima partita, primo Ricordo, impegno nel calendario, Lasciato per te, widget sui telefoni Android), con 7 pallini e «Fatto ♡ · Domani: …». Alla fine «Settimana finita ♡» e 100 punti Sintonia, una volta sola. Animazioni: cuori e spunta, serie +1, le iniziali che si toccano, festa per settimana finita, nuovo record e traguardi (7, 14, 21, 30… giorni). Con «riduci animazioni» resta solo il riquadro della festa, senza movimento.

**Server:** migrazione `20261113202138_cosa_di_oggi_v1.sql`: `public.cosa_di_oggi(widget)` per chi chiama (solo `authenticated`), conta serie, record e passi dai dati che ci sono già (nessun dato nuovo, informativa invariata); `private.feature_launches` segna quando parte la settimana guidata (le coppie già formate non la vedono). I 100 punti passano da `private.progression_award` (traguardo `guided-week`, fuori dal Ritmo).

**Test:** `tests/cosa-di-oggi-db.test.js`, `tests/cosa-di-oggi-client.test.js`.

**Novità per Play (proposta):** IT «Su Oggi, dopo la domanda, US vi propone il gesto successivo e conta i giorni di fila insieme. Le coppie nuove hanno una prima settimana guidata.» EN «On Today, after the question, US suggests what to do next and counts your days in a row together. New couples get a guided first week.»

### Ritocchi visivi (revisione del 13/11)

**Stato:** branch `claude/ritocchi-visivi` (nato da `claude/cosa-di-oggi`, commit `6b6dec3c`), provati nell'emulatore con US LIVE e approvati dal founder («Sì, salvali»). Non in produzione.

**Cosa cambia:** Oggi leggibile anche su foto chiare (velo dietro i giorni insieme, ombra sui testi, pillole di vetro scuro; su Android la stessa ombreggiatura in basso del sito); la card della domanda in Gioca si chiama «La domanda di oggi»; calendario di Noi senza linee e con righe più basse, etichette dei giorni più grandi; etichetta delle schede di Oggi da 10 a 11 px. Solo CSS e due testi, niente SQL.

**Aperto:** su Android, scorrendo, il titolo della pagina traspare sotto l'orologio anche con la fascia quasi opaca (causa da capire).

### Revisione dei testi (14/11)

**Stato:** branch `claude/revisione-testi` (nato da `claude/ritocchi-visivi`). Rapporto approvato dal founder il 14/11 («Sì, come consigli»): [missione](../missions/revisione-testi.md). Test mirati verdi; non ancora su staging né in produzione.

**Cosa cambia:** circa 290 testi corretti in tutta l'app. Niente più genere indovinato («mandale», «vi siete messi insieme», «Siete vicini» → «Siete a meno di 3 km», «in amore» → «col cuore pieno»); un nome solo per la stessa cosa (punti e non XP, sfida e non missioni, «La domanda di oggi» anche nelle notifiche, «vissuto» per gli eventi); niente più «email e password» per chi entra con Google; «Avvisami» per US Plus; Impostazioni mostrano la versione vera dell'app («US 1.5.0») invece di «US 1.0»; i fogli Elimina account ed Esci dalla coppia hanno lo stesso elenco delle pagine legali. Pagine legali: elimina-account non dice più che non ci sono backup (la produzione ne fa uno al giorno), l'informativa dice che chi resta tiene lo spazio con i ricordi condivisi, i termini non parlano più di «versione 1.0»; date di aggiornamento al 14/11.

**Server:** migrazione `20261113232109_revisione_testi.sql`, solo `update`: 29 domande del giorno, 57 carte dei giochi (`version + 1`), 1 ricetta, 10 carte di Questo o quello, 17 sfide e missioni, 18 premi. Tre sfide da fare insieme (abbraccio, messaggio nascosto, giornata perfetta) passano da `any` a `near`: le coppie a distanza e quelle che non hanno risposto a «Vi vedete spesso?» non le ricevono più (le `any` scendono da 10 a 7). I giorni e le settimane già mostrati tengono il loro testo. Funzioni da ripubblicare per i testi delle notifiche (`notification-core.mjs` e promemoria del calendario): tutte quelle che importano `notification-core.mjs`, più `calendar-reminders-worker` e `us-widget-state`.

**Android (serve l'AAB):** titoli delle notifiche native (`UsPushNotices.java`), widget «Distanza e batteria» («< 3 km», descrizioni) e «Come stai» («col cuore pieno», «sui libri»).

**Test:** `tests/revisione-testi-db.test.js` più le asserzioni aggiornate nei test dei moduli toccati.

**Novità per Play:** nessuna voce a sé («Piccole correzioni»).

### Promemoria del calendario: ora di Roma e «domani» (14/11)

**Stato:** branch `claude/gallant-colden-6e4f75` (nato da `claude/revisione-testi`); test mirati verdi. Funzione non ancora pubblicata né su staging né in produzione.

**I due difetti (N4 e N5 della revisione dei testi):** le Edge Function girano in UTC e l'ora del promemoria si leggeva dall'orologio del server, quindi per una cena alle 20:30 la notifica diceva «alle 19:30» (d'estate «alle 18:30»). I promemoria «1 giorno prima» e quelli degli eventi di tutto il giorno arrivano la sera prima, ma il testo non diceva che l'evento è domani.

**Cosa cambia:** il testo si costruisce in `supabase/functions/_shared/calendar-reminder-copy.mjs`, con ora e giorno nel fuso di Roma. Per la tua persona: «Bea ti ricorda: Cena alle 20:30 ♡», e «Bea ti ricorda: Cena, domani alle 20:30 ♡» (o «…: Compleanno, domani ♡» per tutto il giorno) quando l'evento cade il giorno dopo. Per chi ha chiesto il promemoria: «Tra un’ora: Cena», «Domani alle 20:30: Cena», «Domani: Compleanno». Tolta `reminderCopy` da `calendar.js`, che serviva solo al vecchio test.

**Da pubblicare:** solo la funzione `calendar-reminders-worker` (porta con sé il modulo condiviso); niente SQL, niente AAB. Va insieme alla ripubblicazione della revisione dei testi.

**Test:** `tests/m6d-reminders.test.js` (girano in UTC come il server), `tests/f2c-edge-cron-source-truth.test.js` (il worker vero controlla l'ora di Roma).

### Livelli giusti per Orbita e Cromo (14/11)

**Stato:** branch `claude/livelli-countdown` (nato da `claude/revisione-testi`). Trovato dalla revisione dei testi. Test verdi; non ancora su staging né in produzione.

**Il bug:** il server sblocca gli stili del countdown Orbita al livello 8 e Cromo al 10 (`20261029031726_sintonia_rewards_v2_phase1.sql`), ma l'app li dichiarava al 9 e al 12. La tessera bloccata (nello stile del countdown e nella Collezione di Sintonia) diceva «Livello 9» o «Livello 12» mentre «Prossimo sblocco» diceva 8 o 10.

**Cosa cambia:** `countdown.js` ora dice 8 e 10, come il server; la Collezione legge da lì. Gli altri temi ed effetti di Oggi (`oggi-look.js`) erano già giusti. Solo il codice dell'app, niente SQL: va col sito e con l'AAB.

**Test:** `tests/livelli-premi-client-db.test.js` confronta il livello di ogni stile, tema ed effetto con premio con `progression_reward_catalog` costruito da tutte le migrazioni: se un giorno si separano, il test fallisce. In `tests/rewards-countdown-visual-pass.test.js` Cromo bloccato ora dice «Livello 10».

**Novità per Play:** nessuna voce a sé («Piccole correzioni»).

### La mascotte non sparisce più

**Stato:** commit della mascotte dentro lo stesso branch `claude/cosa-di-oggi` (nato da `claude/mascotte-visibile`), provata nell'emulatore di staging (US LIVE) il 13/11; non in produzione.

**Il bug (segnalato dal founder in produzione, 13/11):** in Ricordi e in Gioca la mascotte spariva. Dal 06/11, quando sotto di lei c'era un comando, si «faceva da parte» diventando invisibile; in quelle pagine c'è quasi sempre una tessera sotto, quindi restava sparita.

**Cosa cambia:** con un comando sotto, la mascotte resta al suo posto, normale (il founder non la vuole trasparente), e i tocchi le passano attraverso fino al comando (`pet.css`). Il problema del 06/11 (si prendeva il tocco dell'interruttore dell'impronta) resta risolto. Test: `tests/emulator-polish-20261106.test.js`. Nell'emulatore: Gioca scorsa su una tessera → `data-pet-aside`, visibile, tocco disattivato sulla mascotte (provata trasparente; poi tolta la trasparenza, cambia solo l'opacità).

**Novità per Play:** nessuna voce a sé; va con il prossimo AAB («Piccole correzioni»).

**Ordine in produzione (tutta la 1.5.1):** 1. database: `20261113202138_cosa_di_oggi_v1.sql`, poi `20261113232109_revisione_testi.sql` (workflow «Supabase SQL», target production, conferma PRODUZIONE); l'app già installata non chiama la prima e con la seconda vede solo testi nuovi. 2. Funzioni Supabase dei testi delle notifiche (revisione dei testi, sopra). 3. Sito: merge su `main` con build id di produzione e Novità id `1.5.1`. 4. Android: AAB nuovo (il web dell'app è dentro il pacchetto).

## Patch 1.5: versione pubblica, tre partite al giorno e «US Plus, in arrivo» (13/11/2026)

**Stato:** provata il 13/11 nell'emulatore di staging (build `us-staging-20261113-107`, migrazioni su US-STAGING run 43456669485 e 43456698374: contatore «3 su 3», «Avvisatemi» salvato davvero). Uscita in produzione col via del founder («Sì, vai in prod», 13/11): build `us-rilascio-20261113-108`, Novità id `1.5`. Decisione: [DECISIONS.md, 13/11](../DECISIONS.md).

**Novità per Play**
- IT: «Ora le partite di Gioca sono 3 al giorno, e un contatore vi dice quante ne restano. Mentre aspetti la tua persona puoi già rispondere alla domanda di oggi. In arrivo: US Plus.»
- EN: «You now get 3 games a day in Play, and a counter shows how many are left. While you wait for your person you can already answer today's question. Coming soon: US Plus.»

**Cosa cambia**
- **Gioca, tre partite al giorno:** migrazione `20261113153748_gioca_tre_al_giorno_v1.sql`, che ridefinisce solo `private.game_v2_week_limits` (`day` da 1 a 3). Stesse chiavi e stessi messaggi d'errore: l'app già installata continua a funzionare e dice già «2 partite da giocare oggi». Nell'app nuova il contatore con i pallini sotto «I vostri giochi» e, a partite finite, la riga «Partite illimitate con US Plus · In arrivo» (`games.js`, `dc-gioca.css`).
- **US Plus, in arrivo:** gruppo «US Plus» in Impostazioni e schermata con cosa sblocca e «Avvisatemi quando arriva» / «Non avvisarmi più» (`index.html`, `settings.js`, `dc-settings.css`, `i18n-en.js`). Server: migrazione `20261113153750_plus_waitlist_v1.sql`, tabella `private.plus_waitlist` (solo account e data, RLS senza regole, via con l'account) e `public.plus_waitlist(join)` solo per chi chiama. Conteggio: `select count(*) from private.plus_waitlist;`.
- **Informativa IT/EN (13/11):** la riga di «Avvisatemi» (consenso, revocabile dall'app). Lavagna e foto della sfida c'erano già dal 09/11.
- **Test:** `tests/gioca-daily-limit-v1-db.test.js` (ora tre al giorno), `tests/plus-waitlist-db.test.js`, `tests/gioca-tiles.test.js`.

**Ordine in produzione** (insieme alla 1.4.2 qui sotto, che non è ancora uscita)
1. **Database**, una migrazione per volta (workflow «Supabase SQL», target production, conferma PRODUZIONE): `20261109183329_client_errors_v1.sql`, `20261113153748_gioca_tre_al_giorno_v1.sql`, `20261113153750_plus_waitlist_v1.sql`. Dalla seconda in poi anche l'app vecchia permette 3 partite.
2. **Play Console, Sicurezza dei dati, prima dell'AAB:** i log degli arresti anomali e la diagnostica della 1.4.2; per «Avvisatemi» niente di nuovo da dichiarare oltre all'«ID utente» già dichiarato [da verificare nella Console].
3. **Sito:** merge su `main` con build id di produzione.
4. **Android:** AAB 1.5.0 con la nota qui sopra.

**Restano al founder:** protezione dalle password già rubate in Supabase; richiesta dell'accesso alla produzione su Play; pulizia degli 8 account anonimi (dati di produzione, passo a parte).

## Patch 1.4.2: errori dell'app e domanda di oggi mentre si aspetta il partner (09/11/2026)

**Stato:** su staging dal 09/11 (commit `3b5667f0` nel branch di staging, build `us-staging-20261109-106`), non in produzione. Migrazione `client_errors_v1` applicata su US-STAGING col workflow «Supabase SQL», approvata dal founder (run 42679596506), e controllata in sola lettura: tabella con RLS, `report_client_errors` per `authenticated` e non per `anon`, nessuna lettura dall'app, pulizia notturna. Sul sito di staging: il modulo degli errori è il primo script differito, la chiamata senza account è rifiutata (401, 42501) e senza sessione l'app non manda niente; nessun errore all'avvio. Il salvataggio con un account e la schermata d'attesa sono provati nei test e nel browser locale col finto Supabase, non ancora con un account vero su staging. Nasce dall'ispezione del 09/11 verso l'uscita pubblica: l'uso dei tester cala (Ti penso da 32 a 16 a settimana; 5 persone su 14 ancora attive dopo 7 giorni di coppia), nessuno vede gli errori sui telefoni, e chi aspetta il partner trova solo il codice.

**Novità per Play** (se esce con un AAB)
- IT: «Mentre aspetti la tua persona puoi già rispondere alla domanda di oggi: l'invito le dice che ti aspetta la tua risposta.»
- EN: «While you wait for your person you can already answer today's question: the invite tells them your answer is waiting.»

**Cosa cambia**
- **Errori dell'app:** gli errori JavaScript che nessuno intercetta e le promesse rifiutate arrivano su Supabase, nel nostro database, senza servizi esterni (`client-errors.js`, primo script differito di `index.html`). Solo dati tecnici: messaggio ripulito (senza indirizzi web, email, numeri lunghi, token e testi tra virgolette), file e riga, build, piattaforma. Al massimo 20 per apertura, lo stesso errore una volta con il conto; solo con un account (prima aspettano in memoria); se la chiamata fallisce si buttano. Server: migrazione `20261109183329_client_errors_v1.sql`: tabella `private.client_errors` (nessuno la legge dall'API), `public.report_client_errors()` solo per chi ha un account, 20 righe per chiamata e 50 al giorno per account, via con l'account, cancellate dopo 30 giorni dalla pulizia notturna già attiva in produzione (`us-operational-retention-daily`). Si leggono con `docs/store/US_ERRORI_APP.sql`.
- **Chi aspetta il partner:** sotto l'invito la scheda «Intanto, la domanda di oggi» con la domanda, il campo e «Rispondi». Stessa RPC (`get_or_create_daily_question`) e stessa riga di `daily_answers` di Oggi: quando la tua persona entra e risponde, vede la tua risposta come sempre. Se hai risposto, «Condividi» aggiunge «Ho già risposto alla domanda di oggi: rispondi anche tu per vedere la mia.». Se qualcosa non va la scheda non compare: l'invito resta com'era (`index.html`, `onboarding.js`, `app.js`, `dc-primo.css`, `i18n-en.js`).
- **Numeri della settimana:** `docs/store/US_NUMERI_DELLA_SETTIMANA.sql`, solo lettura e solo conteggi, dai dati che l'app salva già: percorso di chi si iscrive (profilo, coppia, coppia completa, prima risposta, ancora attivi dopo 7 giorni), coppie in attesa, coppie e persone attive, gesti per tipo, questa settimana contro la precedente.
- **Informativa IT/EN (09/11):** gli errori tecnici (cosa, perché, 30 giorni, via con l'account) e, dal punto 17 dell'audit, i disegni della lavagna e le foto della sfida. Le bozze `docs/store/play/PRIVACY_POLICY_DRAFT*.md` erano già indietro (senza batteria e «Come stai»): le pagine pubblicate restano il riferimento.
- **Test:** `tests/client-errors-v1-db.test.js`, `tests/client-errors-client.test.js`, `tests/waiting-today-question.test.js`.

**Non in questa patch:** il promemoria a chi aspetta da 1 e 3 giorni. Chi aspetta di solito non ha ancora le notifiche (si attivano dopo, nell'app), quindi servirebbe una mail: è un passo a parte, da decidere.

**Ordine in produzione (dopo la prova su staging)**
1. **Database prima del sito:** `20261109183329_client_errors_v1.sql` (workflow «Supabase SQL», target production, conferma PRODUZIONE). Senza la tabella l'app funziona lo stesso: gli errori si buttano.
2. **Play Console, Sicurezza dei dati, prima dell'AAB:** aggiungere «Informazioni e prestazioni dell'app › Log degli arresti anomali» e «Diagnostica»: raccolti, non condivisi, obbligatori, scopo funzionalità dell'app (`docs/store/play/PLAY_DECLARATIONS_DRAFT.md`).
3. **Sito:** merge su `main` con build id di produzione; esce anche l'informativa nuova.
4. **Android:** AAB nuovo (la schermata d'attesa e gli errori sono nel pacchetto dell'app).

## Patch 1.4.1: correzioni dell'audit della produzione (preparata il 05/11/2026)

**Uscita in produzione (06/11, col via del founder):** migrazioni applicate in produzione col workflow «Supabase SQL» dal commit di staging `0aa0fe96` (`couple_sync_v1` run 42295652661, controllata in sola lettura: tabella, 8 trigger, Realtime, RLS; `calendar_reminders_insert_rule` run 42296054838, regola riletta; `rls_initplan_fk_indexes` run 42296229168, 50 indici presenti e l'advisor non segnala più `auth_rls_initplan` né `unindexed_foreign_keys`); sito dal branch `claude/rilascio-1-4-1` con la build `us-rilascio-20261106-105` (test 2567 passati, 0 falliti; build di produzione minificata). Novità alla prima apertura: resta l'id `1.4`, è una patch di correzioni.

**Stato precedente:** su staging dal 05/11, non in produzione. Unita nel branch di staging (merge `ff5e3159`, build `us-staging-20261105-102`); le tre migrazioni applicate su US-STAGING col workflow «Supabase SQL», approvate dal founder (run 42023293693, 42023355477, 42023675730). Sito di staging controllato: build nuova, minificato, integrità di supabase-js, nessun errore all'avvio. In produzione solo col via del founder. Rapporto: [`docs/audit/2026-11-05-audit-produzione.md`](../audit/2026-11-05-audit-produzione.md).

**Controllo del 05/11:** `npm test` 2687 test, 0 falliti; `npm run build:cloudflare-pages` con la minificazione ok. Test nel browser, sul codice e sul sito minificato: gli stessi fallimenti che ha già `main` (test rimasti indietro), più due che cedono solo sotto carico (attese di 30 s) e passano se lanciati da soli. Integrità di supabase-js e MapLibre provata dal vivo sul CDN.

**Novità per Play**
- IT: «Piccole correzioni: se l'altra persona elimina un ricordo, un post-it o un impegno, lo vedi sparire subito; il calendario si aggiorna da solo; «Scollega questo telefono» scollega solo questo telefono.»
- EN: «Small fixes: when your person deletes a memory, a sticky note or a plan, it disappears for you right away; the calendar updates by itself; “Disconnect this phone” only disconnects this phone.»

**Cosa cambia**
- **Uscita:** «Scollega questo telefono» chiudeva le sessioni dell'account su tutti i dispositivi (`signOut()` di supabase-js è globale). Ora solo questo telefono, anche nell'uscita dall'onboarding; il testo non parla più del «codice privato» (`settings.js`, `app.js`, `i18n-en.js`).
- **Cancellazioni e calendario in tempo reale:** tabella `public.couple_sync` e trigger sulle cancellazioni di Ricordi, foto, post-it, eventi e storie, e su ogni cambio del calendario; l'app la ascolta su un canale Realtime suo, così se la migrazione mancasse fallirebbe solo quel canale e non Ti penso e il resto (`app.js`, `couple-notes.js`, `stories.js`). Se l'altra persona stacca il post-it aperto, compare di nuovo l'avviso.
- **Codice esterno con controllo di integrità:** supabase-js (sito) e MapLibre (sito e app) da jsDelivr con `integrity`; la build Android sostituisce il tag intero con la copia locale (`index.html`, `ricordi-place.js`, `scripts/build-capacitor-web.mjs`).
- **Anteprime dei link:** Open Graph e descrizione su `index.html` e `invito.html`, indirizzo canonico `www`, font della prima schermata precaricati.
- **Sito minificato:** ultimo passo delle build web (`scripts/minify-web.mjs`, `package.json`): JS e CSS da 2,7 MB a 1,9 MB (compressi da 639 a 465 KB). Lo staging minifica dopo le sue sostituzioni. L'app Android resta com'è.
- **Database:** regola di inserimento dei promemoria riscritta (non era sfruttabile); 81 regole RLS calcolano `auth.uid()` e la coppia una volta per richiesta; 50 indici sulle chiavi esterne.
- **Pulizia (05/11, nessun cambio visibile):** tolti circa 400 righe di CSS mai usato (soprattutto la vecchia Quest e Noi hub), 7 funzioni JS senza chiamate, 18 icone e il wordmark non usati, 3 workflow morti; il service worker non mette più in cache le due icone del profilo tolte. Elenco e motivi: [`docs/milestones/pulizia-20261105.md`](../milestones/pulizia-20261105.md). Niente SQL né Edge. Su staging con la build `us-staging-20261105-103`.
- **Ritocchi dalla prova nell'emulatore (06/11):** scorrendo, una fascia del colore del tema sotto la barra di stato tiene leggibile l'orologio (`styles.css`, `ui-foundation.js`); il gattino si fa da parte quando sotto c'è un comando, per esempio l'interruttore dell'impronta in Impostazioni, che prima copriva e gli rubava il tocco (`pet.js`, `pet.css`); in inglese «Voi» delle Impostazioni diventa «You two» (in italiano «Voi due») e la lavagna «Blackboard», non più «Board» come la bacheca (`index.html`, `i18n-en.js`). Test: `tests/emulator-polish-20261106.test.js`. Su staging con la build `us-staging-20261106-104`.
- **Test:** `tests/sri-third-party.test.js`, `tests/link-preview-meta.test.js`, `tests/couple-sync-v1-db.test.js`, `tests/couple-sync-client.test.js`, `tests/calendar-reminders-insert-rule-db.test.js`, `tests/rls-initplan-fk-indexes-db.test.js`; i test nel browser servono la pagina senza il pin di integrità (il finto supabase-js non può avere quell'impronta) e con `US_TEST_WEB_ROOT=dist/cloudflare-pages` girano anche sul sito minificato.

**Ordine in produzione (dopo la prova su staging)**
1. **Database prima del sito**, una migrazione per volta (workflow «Supabase SQL», target production, conferma PRODUZIONE): `20261105110941_couple_sync_v1.sql`, `20261105111516_calendar_reminders_insert_rule.sql`, `20261105112050_rls_initplan_fk_indexes.sql`.
2. **Sito:** merge su `main`; Cloudflare pubblica con `npm run build:cloudflare-pages`, che ora minifica. Prima del merge, build id nuovo.
3. **Android:** AAB nuovo (MapLibre con integrità, uscita solo da questo telefono, segnale delle cancellazioni). Nessun dato nuovo per la Sicurezza dei dati.

**Non in questa patch, da decidere o da fare a mano** (dettagli nel rapporto):
- protezione dalle password già rubate (Authentication, impostazione del founder);
- reindirizzamento 301 da `uscouple.app` e `us-a33.pages.dev` verso `www` (Cloudflare);
- widget Scriptable di Bea: ancora servito dalla produzione con codice che non è più nel repo, da tenere fino all'app iPhone o da spegnere;
- registro delle migrazioni di produzione (9 su 41) da riallineare con `supabase migration repair`;
- `supabase/config.toml` con il Site URL vecchio;
- account anonimi rimasti, schermi da 320 px, test nel browser vecchi.

## 1.4: l'uscita in produzione del 04/11/2026 (fatta)

Controllo prima dell'uscita (04/11): revisione del codice main…staging (3 correzioni fatte, nessun errore aperto); suite completa 2537 passati e 0 falliti; test nel browser vero con gli stessi 15 fallimenti che ha già main (test vecchi, non errori nuovi); APK firmato costruito e widget provati sull'emulatore.

1. **Database di produzione**, una migrazione per volta, in quest'ordine (workflow «Supabase SQL», target production, conferma PRODUZIONE):
   1. `20261031120000_ortografia_domande.sql`
   2. `20261031132258_couple_notes_v1.sql`
   3. `20261031134410_couple_battery_v1.sql`
   4. `20261102170000_member_status_v1.sql`
   5. `20261103010817_s32_export_notes_battery_status.sql`
   6. `20261103204751_couple_notes_color.sql`
   7. `20261103205050_lavagna_v1.sql`
   8. `20261103205157_weekly_challenge_v1.sql`
2. **Funzioni del server in produzione:** `send-web-push` (lavagna, foto della sfida) e `weekly-challenge-job` (nuova). La funzione della sfida va **prima** della sua pianificazione.
3. **Database, ultime due:** `20261103205200_weekly_challenge_job_cron.sql` (in produzione il cron parte davvero: primo invio il lunedì alle 9) e `20261104140000_atmosfere_gradienti.sql`.
4. **Sito:** PR da staging a main e merge; Cloudflare pubblica la produzione da main. Prima del merge: build id di produzione al posto di quello di staging.
5. **Android:** AAB nuovo su Play (test interno, poi chiuso), con versione più alta; poi Sicurezza dei dati su Play Console (il widget Post-it mostra il testo dei post-it sulla Home; nessun tipo di dato nuovo).
6. **Dopo l'uscita:** staging riparte da main (nuovo branch di staging) e il branch lungo `mission/us-store-s3-1-public-auth-staging-20261011` si archivia.

Note: `export-my-data` resta spenta (D-7), quindi le modifiche a `s3-2-export-core.mjs` non si distribuiscono. `notification-core.mjs` cambia solo con voci nuove: `calendar-reminders-worker` e `monthiversary-job` non vanno ridistribuite.

## iOS Store V1: l'app per iPhone (05/11/2026)

**Stato:** solo sul branch `claude/ios-store-v1-127e94`, non su staging (non esiste un'app iOS di staging) e non in produzione. Missione: `docs/missions/ios-store-v1.md`; lista per l'acquisto dell'account Apple: `docs/store/ios/GIORNO_ACQUISTO.md`.

Quasi tutto sta in `ios/` e `native-plugins/us-app-icon/ios`, che Android e il sito non usano. Con il merge cambiano anche, per tutti:
- **`app-update.js`:** se lo Store non risponde, la versione installata si legge dall'app (`App.getInfo`), così la versione minima vale lo stesso; «Aggiorna» passa l'ID dell'App Store, che Android ignora. Su Android cambia solo un caso: un'app non installata da Play e sotto la versione minima ora vede «Aggiorna US» (oggi le build fuori da Play hanno codici più alti del minimo, quindi niente di visibile).
- **`cloudflare/_headers`:** una regola per `/.well-known/apple-app-site-association` (tipo JSON). Il file si pubblica solo quando c'è il Team ID.
- **`capacitor.config.json`:** solo la voce `ios` (colore prima del primo disegno `#26142E`).
- **Accedi con Apple (scelta del founder del 05/11):** i pulsanti «Continua con Apple» sono nella pagina ma restano nascosti su Android e sul sito (compaiono solo dove c'è il plugin, cioè sull'iPhone); `elimina-account.html` dice «con Google o con Apple»; per gli account Apple, Impostazioni chiede la conferma con Apple. Prima della produzione: provider Apple e client iOS di Google su Supabase (staging, poi produzione) e la revoca del token Apple (vedi la missione, §3.1).

Ordine: merge su `main` con il via del founder, poi il primo TestFlight dal workflow `ios-testflight.yml` (ambiente `ios-deploy`, approvazione del founder). Nessun SQL e nessuna Edge Function; i secret APNs in produzione sono un passo a parte, col suo via.

## Lavagna in Noi e widget «Lavagna» (03/11/2026, fase 2 della Noi nuova)

**Stato:** su staging dal 03/11 (SQL e `send-web-push` applicati con il via del founder), non in produzione. Va in produzione insieme a tutta la Noi nuova, solo con il via del founder. Missione: `docs/missions/lavagna-v1.md`.

- **Lavagna:** in cima alla bacheca di Noi una tessera con l'ultimo disegno («Lavagna · Bea, 5 min fa», «Disegna»); toccandola si apre la lavagna a tutto schermo. Si disegna col dito in due: quattro colori, due spessori, gomma, «Annulla» dell'ultimo tratto proprio, «Pulisci» con conferma per tutti e due. Ogni tratto si salva quando si alza il dito; l'altra persona lo vede in un paio di secondi.
- **Notifica:** «Bea ha disegnato sulla lavagna», al massimo una volta ogni 2 ore per chi la riceve; si spegne in Impostazioni › Notifiche › Lavagna.
- **Widget Android «Lavagna» 2×2:** l'ultimo disegno, Pastello con il tema chiaro e Midnight con quello scuro; toccandolo apre US sulla lavagna. Si aggiorna quando US è aperta (come «Ricordi a pila»).
- **Database:** migrazione `20261103205050_lavagna_v1.sql` (tabelle `lavagna_strokes` e `lavagna_boards`, RLS di coppia, tempo reale, export dei dati, autori staccati quando qualcuno lascia la coppia o elimina l'account, preferenza `lavagna`). Ordine: SQL, poi Edge `send-web-push` ed `export-my-data`, poi web, poi APK/AAB.
- **Privacy:** i disegni sono contenuto della coppia come le note; entrano nell'export dei dati. Nessun nuovo tipo di dato per Google Play.

## Note condivise in Noi (31/10/2026)

**Stato:** su staging, non in produzione. **Branch:** `claude/note-condivise`. **Build:** `us-note-condivise-20261031-76`. Missione: `docs/missions/note-condivise-v1.md`.

- In Noi, sotto il calendario, un quarto collegamento **Note** apre un Foglio con le note della coppia come **quadratini**: si leggono senza aprirle, le voci si spuntano sul quadratino e toccandolo ci si scrive sopra (si allarga sul posto). Titolo, testo e lista a spunta, di tutti e due. Si salvano da sole; se l'altra persona salva la nota aperta compare un avviso.
- **Database:** migrazione `20261031132258_couple_notes_v1.sql` (tabella `couple_notes`, RLS di coppia, tempo reale, export dei dati, autori staccati quando qualcuno lascia la coppia o elimina l'account). Su staging e poi in produzione solo con il workflow «Supabase SQL (manual)» e il via del founder.
- **Privacy:** le note sono contenuto della coppia come le Idee; entrano nell'export dei dati. Nessun nuovo tipo di dato per Google Play.

## Dopo la 1.3.0 (fix dalle prove in produzione, 30/10/2026)

**Stato:** su staging, non ancora in produzione. **Branch:** `claude/fix-prod-1-3-1`. **Build:** `us-fix-20261030-75`.

- **Mappa dei Ricordi:** «Aggiungi il posto» ora sta nella foto a schermo intero, sotto la nota. Prima, sui ricordi caricati prima della 1.3, finiva sotto lo schermo e non si poteva toccare (`dc-ricordi.css`, test in `tests/ricordi-place-client.test.js`).
- **Mappa dei Ricordi, salvataggio del posto:** scegliere il posto di un ricordo già caricato non salvava niente: `ricordi-place.js` cercava il client in `window.sb`, che non esiste (in `app.js` `sb` è una costante). Ora usa `sb` come gli altri moduli. Trovato dalla sessione dei widget il 31/10; test in `tests/ricordi-place-client.test.js`.
- **Controllo ortografico di tutte le domande (31/10):** migrazione `20261031120000_ortografia_domande.sql` (solo testi, test in `tests/ortografia-domande-db.test.js`). Su staging serve il run del workflow «Supabase SQL (manual)» con l'approvazione del founder; in produzione lo stesso file, con il suo via.
- **Oggi, riga di distanza (e su staging batteria e «Come stai»):** con la scheda «Tocca a te» o l'avviso delle notifiche la riga spariva del tutto, per la regola del mockup di ottobre in `dc-oggi.css`. Ora resta sempre (founder, 03/11, dalla revisione di staging; test in `tests/oggi-riga-sempre-visibile.test.js`).
- **Oggi, domanda del giorno sui telefoni bassi:** sotto i 700 px d'altezza restava una riga sola («Quale canzone ti mette di…»), sotto i 600 px spariva. Ora due righe in tutti e due i casi.
- **Revisione di staging, problemi minori (03/11):**
  - **Mappa dei Ricordi:** i nomi dei posti arrivano sempre in italiano, anche con il telefono in inglese (prima «Lake Garda»); con un posto solo la mappa apre su città e dintorni (zoom 9), non su una strada al buio; se la mappa si apre prima dei ricordi, poi si sposta su di loro (prima restava sull'Italia); le scritte della mappa in italiano («Monaco di Baviera», non «MUNICH»); niente più avvisi per le icone che mancano allo stile scuro (`ricordi-place.js`, test in `tests/ricordi-place-client.test.js`).
  - **Gattino:** mentre una pagina scorre si fa quasi trasparente e lascia leggere il testo, poi torna (`pet.js`, `pet.css`).
  - **Avvio:** la barra in alto (cuore, logo, busta) non compare più da sola prima della presentazione (`top-chrome.css`); «Notifiche disattivate» non lampeggia più in Oggi, perché aspetta il primo caricamento delle schede in attesa (`app.js`).
  - **Impostazioni:** sotto «US 1.0» si vede la build, per sapere quale versione c'è sul telefono.
- **Emoji di Gboard nella risposta alla domanda del giorno:** ancora aperto. Il campo non ha `autocomplete="off"` (la causa trovata il 29/10 per gli altri campi), quindi la causa è un'altra. Il 31/10, nell'emulatore con Gboard e un APK di debug, il campo passa a Gboard testo normale a più righe (`inputType=0x2c001`): tastiera completa, tasto emoji e pannello emoji funzionanti. Serve una registrazione dal telefono del founder per vedere quando cambia la tastiera.

## Patch 1.3.0 (in produzione dal 30/10/2026)

Quello che segue è la storia della patch 1.3.0, già in produzione.

**Stato:** in prova su staging (https://us-staging-s31.pages.dev). Niente è in produzione. Ogni passo qui sotto ha il via separato del founder (regola «prove solo su staging», `docs/DECISIONS.md`, 28/10/2026).
**Build:** `us-fix-apk-20261029-66`.
**Build della Mappa dei Ricordi:** `us-mappa-ricordi-20261030-73` (con il dominio www.uscouple.app da `claude/sintonia-premi-v2`; branch `claude/mappa-ricordi`, PR #242).
**Branch:** `claude/gioca-una-al-giorno` (PR #232), sopra `claude/fix-amici-beta` (PR #233) poi `claude/traguardi-giorni` (PR #234) poi `claude/invito-app-links` (PR #235) poi `claude/aggiornamento-app` (PR #236) poi `claude/colori-plus` (PR #237) poi `claude/emoji-tastiera` (PR #238) poi `claude/app-ariosa` (PR #239) poi `claude/icona-senza-cornice` (PR #240) e infine `claude/fix-prova-apk`.
**Patch unica (founder, 29/10):** tutte queste PR più i fix dei tester che arrivano nel frattempo, in produzione insieme e solo con il via del founder.

## Testo «Novità» per Google Play

Italiano (massimo 500 caratteri):

> Gioca: una partita al giorno, con il conto di quelle rimaste.
> Invito: un link che apre US con il codice pronto.
> Registrazione: password visibile, Google anche in «Crea un account», accesso automatico dopo la verifica.
> «Insieme dal» con giorno, mese e anno.
> Google: niente più schermate sovrapposte.
> Traguardi ogni 100 giorni insieme.
> US si aggiorna da sola.
> Emoji in ogni campo dove scrivete.
> App più ariosa, il tuo colore già all'inizio.
> Rivivi nel giorno esatto di un ricordo.

English (500 characters max):

> Play: one game a day, with a count of what is left.
> Invites: a link that opens US with the code ready.
> Sign-up: show your password, Google in “Create an account” too, automatic sign-in after verification.
> “Together since” with day, month and year.
> Google: no more overlapping screens.
> Milestones every 100 days together: 1000 is worth the most.
> US now updates itself.
> Emoji in every field where you write.
> Airier screens, your colour from the start.
> Relive on the exact day of a memory.

## Cosa cambia

### Gioca: una partita al giorno (D4, PR #232)

- **Server:** la migrazione `20261028201759_gioca_daily_limit_v1.sql` concede una nuova partita per giorno di Roma, di qualsiasi tipo; prima erano 1 «Per voi» più 2 libere a settimana. Le partite aperte si riprendono senza consumare; al massimo 3 restano aperte.
- **App:** «Da domani», «Nuovi giochi domani», «Per oggi avete giocato».
- **Contatore:** sotto «I vostri giochi» si legge «1 partita da giocare oggi» oppure «Domani un'altra partita».

### Fix dal test chiuso (amici del founder, 28/10)

- **Password:** un pulsante con l'occhio la mostra o la nasconde, in accesso, registrazione e nuova password. Torna nascosta quando cambia schermata. Icone Phosphor 2.1.1 `Eye` ed `EyeSlash`.
- **Google anche nella registrazione:** «Continua con Google» c'è anche in «Crea il tuo account». Il passaggio dei Termini resta quello di prima.
- **Google, schermate sovrapposte:** dopo «Prima di entrare» (i Termini di Google), «Iniziamo da te» si apriva sotto i Termini, che restavano a schermo. Ora la configurazione prende il posto di ogni schermata d'accesso.
- **Invito con un link:**
  - «Condividi» manda «Ti aspetto su US ♡ / Apri il mio invito: / https://us-a33.pages.dev/invito#CODICE», senza la scadenza: la scadenza la dice chi invita, che la vede in US.
  - La pagina `/invito` mostra il codice da solo, con «Copia codice», «Usa US dal browser» e «Scarica US da Google Play».
  - Il codice sta dopo `#`, quindi non arriva nei log del server.
- **Codice incollato:** nel campo del codice si può incollare tutto il messaggio di WhatsApp, anche quello vecchio, oppure il link. US trova da solo il codice.
- **Il link apre l'app Android (App Links, 29/10):**
  - con US installata, `https://us-a33.pages.dev/invito#CODICE` apre l'app e non il browser;
  - il codice resta pronto per «Ho un codice d'invito»: se sei su «Voi», US ci va da sola;
  - il sito lo dimostra ad Android con `/.well-known/assetlinks.json` (pacchetto `com.usapp.us` e impronta SHA-256 della chiave di firma di Play);
  - nel manifest c'è un intent-filter `autoVerify` su `/invito`; l'app di staging usa `us-staging-s31.pages.dev`.
- **App web aperta dal link:** se l'invito apre US dal browser, il codice è già compilato in «Ho un codice d'invito».
- **«Insieme dal»:** tre tendine, giorno, mese e anno (dal più recente al 1900), al posto del calendario.
- **Dopo la mail di verifica:**
  - tornando in US, la schermata «Verifica la tua email» prova da sola ad accedere, al massimo una volta ogni 15 secondi e 12 volte in tutto, per restare lontani dal limite di Supabase (circa 30 accessi ogni 5 minuti);
  - la password resta solo in memoria, mai salvata, e si dimentica appena si lascia quella schermata;
  - il testo ora dice «Poi torna qui: l'accesso è automatico.».

### Traguardi dei giorni insieme (founder, 29/10)

- **Quando:** ogni 100 giorni da «Insieme dal», contati in giorni di calendario come il contatore di Oggi. Il giorno di «Insieme dal» non conta.
- **Punti Sintonia:** 80 per ogni centinaio; 300 per 1000, 2000, … (più dei 200 dell'anniversario).
- **Server:**
  - la migrazione `20261028232743_days_together_milestones_v1.sql` aggiunge il tipo `days` e la colonna `days_together` a `relationship_milestones`;
  - `award_relationship_days_milestone` è solo per service_role e ricontrolla che i giorni corrispondano a «Insieme dal».
- **Funzione oraria** `monthiversary-job`, alle 9 di Roma:
  - assegna il traguardo dei giorni accanto al mesiversario, e se cadono lo stesso giorno contano tutti e due;
  - manda una sola notifica a testa, sul traguardo dei giorni: «US. · 100 giorni ♡ / Oggi sono 100 giorni insieme»; per i 1000, «US. · Mille giorni ♡».
- **App:**
  - in Oggi, il giorno stesso, «Oggi sono mille giorni ♡ · Un traguardo tutto vostro» (per gli altri centinaia, «Oggi sono 300 giorni ♡ · Un traguardo insieme»), al posto del mesiversario;
  - in Eventi e nel calendario di Noi, il prossimo traguardo con il conto alla rovescia;
  - in Rivivi, il traguardo festeggiato.
- **Nessun arretrato:** chi ha già passato un traguardo vede il prossimo.

### Aggiornamento dell'app (founder, 29/10)

- **Dentro l'app (Google Play In-app updates):** plugin `@capawesome/capacitor-app-update` 8.1.0 (MIT), nuovo modulo `app-update.js`. All'avvio e a ogni ritorno nell'app, al massimo ogni 6 ore, US chiede a Play se c'è una versione nuova:
  - **normale** (priorità 0–3): Play la scarica in sottofondo, poi compare «Aggiornamento pronto · Riavvia». La richiesta di Play di scaricarla compare al massimo una volta al giorno per versione;
  - **urgente** (priorità 4–5): la schermata di aggiornamento di Play a tutto schermo, che si può rimandare.
- **Versione minima dal server:**
  - la migrazione `20261029012149_app_min_version_v1.sql` crea la tabella `app_min_version` (android e ios, partono da 0) e la funzione `get_app_min_version`, leggibile solo dopo l'accesso (regola F1B: nessuna funzione per `anon`); se non si legge, l'app riprova al ritorno successivo;
  - sotto la versione minima, US mostra «Aggiorna US» e non si apre finché non è aggiornata: con l'aggiornamento di Play se Play ha la versione nuova, altrimenti apre la pagina dello Store.
- **Workflow «Android Play bundle»:** nuova scelta `update_priority` (0–5) quando carica l'AAB.
- **Come si usa:**
  - di norma non si fa niente: con priorità 0 l'aggiornamento arriva da solo;
  - per un rilascio che rompe le versioni vecchie, **dopo** che il nuovo AAB è su Play, una SQL approvata: `update public.app_min_version set min_version_code = <versionCode>, updated_at = now() where platform = 'android';`
- **Attenzione:** funziona dalla versione che contiene il plugin. Chi ha la 1.2.4 deve aggiornare a mano un'ultima volta.

### Colori a scelta con US Plus (founder, 29/10)

- **Decisione:** `docs/DECISIONS.md` del 29/10. Modifica «Due colori, un Noi» del 14/10.
- **Cosa:** ognuno sceglie il proprio colore tra 8 (Rosa, Lilla, Cielo, Salvia, Oro, Pesca, Rubino, Perla) in Impostazioni › Profilo › «Il tuo colore». Lo vedete tutti e due, e i due colori della coppia sono sempre diversi. «Torna al colore di sempre» rimette rosa (chi ha creato lo spazio) o lilla (chi è entrato). Il colore di Noi non cambia.
- **Solo con US Plus:** il colore si cambia solo se almeno uno dei due ha Plus, e quello scelto resta anche dopo la fine di Plus.
- **Senza Plus la voce si vede, bloccata:** lucchetto e «US Plus»; toccandola si vedono gli 8 colori, più chiari e senza cerchietti di scelta, e «Si sblocca con US Plus». Toccare un colore mostra l'avviso «Si sblocca con US Plus». Nessun acquisto, prezzo o abbonamento finché Plus non è in vendita.
- **Server:** migrazione `20261029014653_person_colors_plus_v1.sql`:
  - `plus_entitlements`: la base dell'accesso Plus (missione `plus-v1-staging.md` §2, sola lettura). Una riga per persona e fonte (play, beta, manuale); la scrive solo il server; ognuno legge la propria;
  - `get_couple_plus()`: «la coppia ha Plus?» e grazie a chi;
  - colonna `profiles.person_color` e `set_my_color()`, che ricontrolla Plus, gli 8 colori e il colore del partner.
- **App:** nuovo `person-colors.js`. I colori arrivano dal profilo all'avvio e al ritorno nell'app; tutta l'interfaccia legge `--us-rosa` e `--us-lilla`, quindi cambia insieme.
- **Restano uguali:** logo, icona, splash, animazione d'apertura e, per ora, **i widget Android** (oggi «io» è sempre lilla e il partner rosa). Collegarli ai colori scelti è un passo a parte, nativo.
- **In beta i colori sono gratis per tutti** (fix dalla prova dell'APK, sotto): la voce bloccata si vedrà solo il giorno in cui Plus va in vendita.

### Emoji sulla tastiera (founder, 29/10)

- **Problema:** nell'APK la tastiera a volte offriva le emoji e a volte no.
- **Causa:** alcuni campi avevano `autocomplete="off"`. Il WebView di Android lo passa alla tastiera come «niente suggerimenti», e lì Gboard toglie le emoji. Il founder ha confermato sul telefono: le emoji mancavano proprio in quei campi.
- **Correzione:** il segno è tolto dai campi dove si scrive:
  - titolo del calendario («Che cosa fai?»);
  - nome del conto alla rovescia («Il nostro viaggio»);
  - didascalie di foto e vocali in Lasciato per te.
- **Resta** dove le emoji non servono: codice d'invito, parole di conferma («ELIMINA», uscita dalla coppia), orari del calendario, ricerca del brano e nomi dell'iscrizione.
- **Test:** `tests/keyboard-emoji.test.js` tiene l'elenco dei soli campi che possono avere il segno.
- **Da provare sull'APK:** serve un APK nuovo, perché le schermate sono dentro l'app.

### App più ariosa (founder, 29/10)

- **Perché:** confrontata con Couple Joy, US sembrava «tutto più grande». Il testo normale era già uguale; erano i titoli e le parti in evidenza a riempire lo schermo. Misure prese dagli screenshot del founder (Couple Joy: titoli di pagina 19–21, di scheda circa 17).
- **Cosa cambia** (nei file di design `dc-*.css`, `countdown.css`, `due-colori.css`; niente regole aggiunte sopra):
  - titoli di pagina («Noi», «Ricordi», «Impostazioni»): da 40–46 a 26–28;
  - titoli di sezione (mesi, «I vostri giochi», «I vostri sblocchi», «Tu», il giorno in Noi): circa 20;
  - titoli delle schede: giochi 17, Sfida di oggi 20, didascalie dei Ricordi 15–18, nomi della coppia 18;
  - Oggi: numero dei giorni da 92 a 64, titolo del ricordo da 30 a 22, domanda di oggi 18 / 16 / 15 secondo la lunghezza, pulsanti in alto da 46 a 40;
  - Noi: righe del calendario da 46 a 40, pulsanti del mese un po' più piccoli;
  - barra in basso da 70 a 58, icone 21, etichette 11.
- **La mascotte** segue l'altezza della barra (`--us-nav-height`), quindi resta appoggiata sul bordo.
- **Restano uguali:** testo normale, bersagli da toccare (almeno 40), illustrazioni approvate.
- **Test:** due test aggiornati alle misure nuove. I test nel browser che di solito vengono saltati (Playwright) danno gli stessi 16 errori di prima, con gli stessi messaggi: non dipendono da questo cambio.

### Icona dell'app: resta quella di sempre (founder, 30/10)

- **Decisione:** l'icona senza cornice (PR #240) **non** entra nella patch: in produzione resta l'icona di sempre, con la cornice. Chi vuole un'altra icona la sblocca in Sintonia (US, Notte, Oro, Neon).
- **Codice:** `ic_launcher*.xml`, `mipmap-*/ic_launcher*.png`, `scripts/build-android-brand-assets.ps1`, `android/brand-assets-manifest.json` e il loro test tornano come in produzione (byte per byte); via `us_adaptive_foreground_v2`. Il logo senza cornice (`us-launcher-symbol-v2`) resta solo come base delle icone premio.

### Fix dalla prova dell'APK (founder, 29/10)

- **«Compagni»:** in Impostazioni la voce «Maudit» diventa «Compagni» (acceso o spento), con «Il vostro Compagno sopra la barra».
- **Tema ed Effetto solo in Sintonia:** via da Impostazioni il blocco «Personalizza Oggi». In Sintonia i gruppi Tema ed Effetto hanno «Apri la galleria con le anteprime»; il cielo della vostra prima sera apre la sua pagina.
- **Il tuo colore alla prima apertura:**
  - chi crea la coppia lo sceglie nel passo del colore, chi entra con il codice nel passo «Scegli il tuo colore» della configurazione;
  - 8 cerchi, quello del partner (scelto o di sempre) non si può prendere; la scelta colora subito i cerchi.
- **Colori gratis in beta:** finché US Plus non è in vendita il colore si sceglie e si cambia senza Plus, anche in Impostazioni.
  - Server: migrazione `20261029203000_colors_free_in_beta.sql`. Nuova tabella `app_flags` (solo il server la legge), con `plus_on_sale` spento; `set_my_color()` chiede Plus solo quando è acceso; `get_couple_plus()` dice all'app `colors_free`.
  - Il giorno in cui Plus va in vendita, il founder la accende nell'SQL Editor: `update public.app_flags set enabled = true, updated_at = now() where key = 'plus_on_sale';`. Da lì cambiare colore richiede Plus; il colore già scelto resta.
- **Rivivi solo nel giorno giusto:** in Ricordi «Rivivi» compare solo se oggi è lo stesso giorno di un ricordo passato: «Un anno fa, oggi» (o «N anni fa») nello stesso giorno e mese, altrimenti «N mesi fa, oggi» nello stesso giorno del mese. Gli anni vincono sui mesi. Negli altri giorni non c'è.
- **«Il vostro anno su US»:** in Noi la riga compare solo quando la coppia compie un anno su US (dal giorno in cui l'ha creata nell'app, ora di Roma), per 30 giorni, ogni anno. Negli altri giorni non c'è. La scheda di Oggi per l'anniversario della relazione apre Eventi, come i mesiversari. Il contenuto del recap resta quello di oggi: il mega recap e i recap dei mesiversari sono un passo a parte.
- **Il cuore nuovo:** il cuore sulla risposta del partner in Oggi, quello per rispondere a un Ti penso e il Ti penso in alto a sinistra (al posto delle due scintille) hanno un'animazione sola, veloce e senza coriandoli: al tocco il cuore si schiaccia e scatta oltre la sua misura, mentre un'onda dal rosa al lilla (i vostri colori, anche quelli scelti) si apre attorno e sfuma (circa 0,4 s). **Ogni 3 cuori** che una persona mette, quello grande: scatto più alto, vibrazione più forte e una seconda onda più ampia. Il conto è di ciascuno, sul suo telefono. Togliere il cuore non anima; con «riduci movimento» resta solo la vibrazione. Codice nostro (`ui-foundation.js` `heart()`).

### Novità alla prima apertura (founder, 30/10)

- Dopo l'aggiornamento, alla prima apertura, chi usava già US su quel telefono vede una volta il foglio «Novità · US si è aggiornata» con 8 righe su cosa è cambiato, e «Ho capito». Chi installa per la prima volta non lo vede.
- Codice: `US_WHATS_NEW` e `usShowWhatsNew()` in `app.js` (id `1.3`: per il prossimo rilascio basta cambiare id e righe); `releaseNotesDue()` e l'elenco nel foglio informativo in `ui-foundation.js`.

## Ordine in produzione (ognuno con il suo via)

0. **Mail di conferma** (founder, in Supabase produzione: Authentication › Emails › Templates › Confirm signup): la riga «Poi torna in US e accedi con email e password.» diventa «Poi torna in US: l'accesso è automatico.».
1. **SQL** con il workflow «Supabase SQL (manual)», target `production` e conferma `PRODUZIONE`, nell'ordine: Gioca (`20261028201759_gioca_daily_limit_v1.sql`), traguardi (`20261028232743_days_together_milestones_v1.sql`), versione minima (`20261029012149_app_min_version_v1.sql`), colori e Plus (`20261029014653_person_colors_plus_v1.sql`), colori gratis in beta (`20261029203000_colors_free_in_beta.sql`). Prima serve un token Supabase che includa il progetto di produzione: quello attuale vale solo per staging.
1b. **Edge Function** `monthiversary-job` con il workflow «Supabase Edge deploy», target `production`, dopo l'SQL dei traguardi: usa la nuova funzione del database. Con lo stesso workflow `delete-account`, `leave-couple` e `account-deletion-worker`, perché accettino anche `www.uscouple.app`.
2. **Sito web** (Cloudflare Pages `us-a33`): porta `/invito`, `/.well-known/assetlinks.json` e l'app web nuova. Va pubblicato prima dell'AAB: il link condiviso dall'app punta a `us-a33.pages.dev/invito`, e Android verifica il file quando installa l'app.
3. **AAB** sul test chiuso «Alpha» di Play, con il testo «Novità» qui sopra.

Tra il passo 1 e il passo 3 l'app vecchia dice ancora «lunedì» per una partita che torna domani: sono sbagliate solo le scritte, i limiti funzionano.

## Da sapere

- **App Links e build installate a mano:** il file dichiara solo la chiave di firma di Play. Un APK installato a mano (staging o interno) apre il link nel browser.
- **Google Play dalla pagina d'invito:** durante il test chiuso la scheda dello store si apre solo per i tester.
- **Staging:** i cron sono spenti, quindi i traguardi non arrivano da soli alle 9. Plus si dà a tutti gli account con `docs/store/US_STAGING_PLUS_PER_TUTTI.sql`, e tutta la Sintonia si sblocca con `docs/store/US_STAGING_SINTONIA_TUTTA.sql`. Sono dati di prova: **non fanno parte della patch** e non vanno mai eseguiti in produzione.
- **Dominio e mail (già fatti dal founder in produzione, 29–30/10):**
  - dominio `uscouple.app` (Cloudflare): `uscouple.app` e `www.uscouple.app` servono già il sito di produzione (progetto Pages `us`, alias `us-a33.pages.dev`). Indirizzo principale scelto: **www.uscouple.app**;
  - Resend: dominio `uscouple.app` verificato (DKIM, SPF) e DMARC `v=DMARC1; p=none;`;
  - Supabase produzione: SMTP personalizzato attivo con Resend, mittente «US <noreply@uscouple.app>», provato dal founder (mail arrivata). Per tornare indietro: spegnere «Enable custom SMTP». Limite iniziale circa 30 mail/ora (Authentication › Rate Limits). Staging resta con la mail di Supabase (scelta del founder);
  - nella patch (codice, 30/10): l'indirizzo principale è `www.uscouple.app`:
    - il link d'invito è `https://www.uscouple.app/invito#CODICE`, anche dall'app e dal vecchio indirizzo; i link vecchi `us-a33.pages.dev/invito` funzionano ancora;
    - App Links: l'app Android si apre da `www.uscouple.app/invito` e da `us-a33.pages.dev/invito` (due host nello stesso intent-filter; lo stesso `assetlinks.json` vale per tutti gli indirizzi del progetto Pages);
    - privacy, termini (nel box di registrazione e in Impostazioni) e il link a «elimina account» nelle pagine privacy puntano a `www.uscouple.app`;
    - la pagina «elimina account» funziona anche su `uscouple.app` e `www`; le Edge Function `delete-account`, `leave-couple` e `account-deletion-worker` accettano anche le origini `https://www.uscouple.app` e `https://uscouple.app`;
  - ancora da fare a mano: Redirect URLs di produzione con `https://uscouple.app/**` e `https://www.uscouple.app/**` (prima della patch); dopo la patch Site URL di Supabase `https://www.uscouple.app` e URL privacy in Play Console `https://www.uscouple.app/privacy`.
- **App di staging:** dall'APK di staging il link d'invito punta comunque al sito di produzione. Sul web di staging punta a staging.

## Dopo la patch unica: Premi Sintonia V2 (non incluso)

Decisa il 29/10 (`docs/DECISIONS.md`, «Nuova scala dei premi Sintonia»; missione `docs/missions/sintonia-premi-v2.md`). Va in una patch successiva, in due fasi, ognuna con il via del founder.

- **Fase 1, server** (branch `claude/sintonia-premi-v2`):
  - la migrazione `20261029031726_sintonia_rewards_v2_phase1.sql` sposta i 21 premi di oggi ai livelli 2–12, segna i premi principali e aggiunge Ti penso animato (5), Tema delle stagioni (10, l'ex «Autunno»), Il vostro cielo (20) e Aurora (4, extra Plus);
  - i premi Plus si sbloccano con il livello e Plus, e restano;
  - `get_progression_v1` dà anche il prossimo premio principale con i punti che mancano e i punti delle ultime 2 settimane;
  - chi è già a un livello riceve i premi nuovi, già segnati come visti.
- **Fase 1, app:**
  - in Noi, «Prossimo sblocco» mostra il prossimo premio principale (o il Compagno se arriva prima), con «mancano X XP · circa N giorni» sul ritmo delle ultime 2 settimane;
  - gli extra Plus bloccati dicono «Livello N · US Plus», nella collezione e nella galleria di Oggi;
  - **Aurora** (extra Plus, livello 4): bande di luce verdi, azzurre e viola che si muovono sopra la foto di Oggi;
  - **Stagioni** (livello 10, ex «Autunno»): Oggi cambia da solo con la stagione di Roma, con fiori in primavera, sole d'estate, foglie d'autunno e neve d'inverno;
  - i livelli di riserva di temi ed effetti nell'app seguono la scala nuova;
  - **Ti penso animato** (livello 5):
    - nella collezione della Sintonia c'è il gruppo «Ti penso», con «Classico» gratis e «Cuori»;
    - chi ha scelto «Cuori» sul suo telefono, quando riceve un Ti penso, vede salire una pioggia di cuori nei colori della coppia;
    - niente animazione con «riduci animazioni».
  - **«Il vostro cielo»** (livello 20, un tema di Oggi):
    - le stelle vere di «Insieme dal», sopra la città della coppia, scelta da una lista di 45 città italiane («Dove eravate quella sera?»), all'ora che dicono loro («A che ora vi siete messi insieme?», le 22 se non la cambiano). L'ora conta più della città: il cielo gira di circa 15° ogni ora, mentre tra due città italiane cambia di una decina di gradi;
    - su Oggi le stelle stanno **sopra la foto**, che resta visibile e solo più scura in alto (founder, 29/10: niente disco che la copre); il disco con N, E, S, O resta solo nell'immagine da salvare;
    - le stelle più luminose hanno un alone;
    - dopo il livello 20, una stella d'oro in più a ogni livello;
    - «Salva l'immagine» crea un PNG con titolo, data, città e ora.
    - **Dati:** le 904 stelle fino alla magnitudine 4,5 del catalogo Yale Bright Star (NASA ADC / CDS V/50), in `assets/data/stars-bsc5-v1.json`, 24 KB, caricate solo quando il cielo si vede.
    - **Server:** colonne `couples.sky_city` e `couples.sky_minutes` (minuti dopo mezzanotte, vuoto = 22:00) e `set_sky(città, minuti)` nella stessa migrazione della Fase 1, che si può rieseguire. La prima versione `set_sky_city()`, solo su staging, viene tolta.
  - **Peso dell'app:** il limite sale da 2,85 a 2,9 MB.
  - **Galleria di Oggi, anteprima nel dettaglio:** era vuota per tutti i temi e gli effetti (altezza in percentuale risolta a 0, dal 9/10); ora ha un'altezza esplicita.
  - **Da provare sul telefono:**
    - «Salva l'immagine» nell'app Android installata: il WebView potrebbe non scaricare il file;
    - i cuori quando arriva un Ti penso vero.
- **Fase 2, server:** la migrazione `20261029161354_sintonia_rewards_v2_phase2.sql` aggiunge i premi con le immagini approvate dal founder il 29/10:
  - accessori dei Compagni: sciarpina (9), «Gala» (Plus, 10), coroncina di fiori (12), corona (19);
  - Ti penso «lettera» (15);
  - icone dell'app «Notte» (13), d'oro (18), «Neon» (Plus, 7);
  - chi ha già passato quei livelli li riceve già visti;
  - la Fase 1 accetta anche le due categorie nuove, così le due migrazioni si possono rieseguire in qualsiasi ordine.
- **Fase 2, app:**
  - **Accessori** (nuovo gruppo nella collezione, scelto su questo telefono, «Niente» di partenza): ogni accessorio è **disegnato addosso** a ognuno dei quattro Compagni, nelle tre pose, dai fogli che il founder ha generato con ChatGPT (gli adesivi sopra il disegno erano «messi malissimo», 29/10). Le parti che si muovono (orecchie, ali, coda) restano quelle di sempre, così il Compagno continua a muoverle e il drago a volare.
    - Maudit e il drago sono maschi: sciarpina blu notte, coroncina d'alloro, colletto con papillon; la capra e il gufo: sciarpina rosa, coroncina di fiori, collana di perle.
    - Corona da re per Maudit e il drago, da regina per la capra e il gufo.
    - Le immagini indossate sono 24 px più alte del riquadro (una corona sta sopra la testa): l'app le alza della stessa misura, così le parti che si muovono restano allineate.
    - 64 immagini, scaricate solo quando un Compagno le indossa.
  - **Ti penso «lettera»:** chi l'ha scelta, quando riceve un Ti penso, vede una busta che sale al centro e si apre sul sigillo a cuore. Niente animazione con «riduci animazioni».
  - Le immagini (`assets/derived/rewards`, 17–27 KB l'una) si scaricano solo quando servono: non pesano sull'avvio.
  - **Icone dell'app** (nuovo gruppo «Icona dell'app», scelto su questo telefono): US, Notte, Oro, Neon.
    - Android: ogni icona è un ingresso del launcher (`activity-alias`), uno solo acceso; il plugin `native-plugins/us-app-icon` accende il nuovo prima di spegnere gli altri. L'app cambia icona solo quando cambia davvero.
    - La schermata vera si chiama ora `UsActivity`; l'ingresso di sempre tiene il nome `.MainActivity`, così l'icona già sulla schermata home resta dopo l'aggiornamento.
    - Quando si cambia icona, molti telefoni tolgono quella vecchia dalla schermata home e mettono la nuova nell'elenco delle app: va detto nell'app.
    - Il controllo del bundle per Play accetta solo la schermata di US e i quattro ingressi delle icone.
  - **Prova tecnica della Mappa dei Ricordi:** sostituita dalla Mappa dei Ricordi vera (sezione qui sotto); il toast di staging non c'è più.
  - **Da provare sul telefono:** gli accessori sul Compagno sopra la barra e la lettera quando arriva un Ti penso vero.

## 2026-10-29 — Mappa dei Ricordi

**Fonte:** founder, 29/10/2026: grill «Mappa dei Ricordi» (D1–D7) e risposte del giro successivo («concordo con tutto»).

**Su staging (30/10/2026, con il via del founder):** SQL `20261029222210_ricordi_place_v1.sql` applicato con il workflow «Supabase SQL (manual)» (run 40968815705, HTTP 201); web `us-mappa-ricordi-20261029-71` su us-staging-s31; APK di staging dal run 40968819284 (plugin `us-photo-place` compilato). Non ancora provato sul telefono. Decisione in `docs/DECISIONS.md`. **Branch:** `claude/mappa-ricordi`, sopra `claude/sintonia-premi-v2`.

- **Server:** la migrazione `20261029222210_ricordi_place_v1.sql` aggiunge ai Ricordi `place_lat`, `place_lon` (tre decimali, circa 100 m, li arrotonda la colonna stessa), `place_label` (nome breve, 1–120 caratteri) e `place_source` (`photo` o `search`), più `set_moment_place()` per tutti e due i membri della coppia. Il posto lo legge solo la coppia (RLS dei Ricordi) ed entra nell'export dei dati.
  - **Ordine:** prima l'SQL, poi il web. Senza le colonne Ricordi si legge come prima, ma **salvare un Ricordo con un posto fallisce**.
- **App:**
  - **«Dove · facoltativo»** nel composer, sotto la data: il posto della foto compare da solo con la ✕ per toglierlo, oppure «Aggiungi il posto» apre la ricerca. Il nome è il posto o la via senza numero civico, poi la città.
  - **Nell'album del Ricordo** la riga «Dove» aggiunge, cambia o toglie il posto, anche sui Ricordi vecchi e su quelli caricati dall'altra persona.
  - **Mappa:** in Ricordi l'interruttore «Mappa» accanto a «Mese per mese». Ogni Ricordo è la sua foto in un piccolo riquadro; avvicinando la mappa compare sotto, in piccolo, la nota del Ricordo (o il posto se non c'è nota). I vicini si raggruppano con una foto e il numero; un tocco apre il Ricordo.
  - **Consenso:** la prima volta US spiega a cosa serve il posto delle foto («Continua» / «Non ora»), poi Android chiede il permesso.
- **Android, posizione dalla foto:** nuovo plugin `native-plugins/us-photo-place`. «Aggiungi un ricordo» apre il **selettore documenti di sistema** (`ACTION_OPEN_DOCUMENT`) al posto della galleria; con `ACCESS_MEDIA_LOCATION` legge il GPS dell'originale (`MediaStore.getMediaUri` + `setRequireOriginal`) e lo arrotonda prima di passarlo all'app. Niente `READ_MEDIA_IMAGES`. Se qualcosa non va, il posto resta vuoto e la foto entra lo stesso.
- **Servizi esterni nuovi (senza chiave né account):**
  - **Photon** (komoot, Germania) per la ricerca e per il nome del posto delle foto: riceve il testo cercato e le coordinate già arrotondate. Fair use, nessuna garanzia di servizio.
  - **OpenFreeMap** per le tile della mappa (stile «dark»): riceve la zona guardata.
  - **MapLibre GL JS 5.24.0** da jsdelivr, caricata solo quando si apre la mappa.
- **Peso dell'app:** il limite sale da 2,9 a 2,95 MB (`ricordi-place.js` e `.css`, circa 28 KB).
- **Export dei dati:** il posto entra nell'export (`s3-2-export-core.mjs`). La Edge function dell'export va pubblicata **dopo** l'SQL, altrimenti chiede colonne che non esistono.
- **Prima della produzione:**
  - aggiornare l'informativa privacy (Photon e OpenFreeMap come destinatari; posizione delle foto);
  - Sicurezza dei dati su Play: «Posizione approssimativa» anche per le foto (`ACCESS_MEDIA_LOCATION`), condivisa con nessuno, facoltativa;
  - Play Console: controllare che `ACCESS_MEDIA_LOCATION` non chieda una dichiarazione (dalle pagine di Play non risulta tra i permessi limitati);
  - testo «Novità»: aggiungere la Mappa dei Ricordi (va accorciato il resto per stare nei 500 caratteri).
- **Da provare sul telefono (APK di staging):**
  - il selettore documenti mostra le foto della fotocamera e ne fa scegliere più di una;
  - la spiegazione di US e poi la richiesta di Android;
  - una foto nuova con «Salva posizione» attivo nella fotocamera dello Xiaomi: «Dove» si riempie da solo;
  - una foto senza posizione: «Dove» resta vuoto e si cerca a mano;
  - la mappa: segnaposti, gruppi, tocco che apre il Ricordo, ritorno a «Mese per mese».

## 2026-10-31 — Batteria del partner

**Fonte:** founder, grill del 31/10/2026 (dopo lo studio di Love8: posizione rispettosa, niente tracciamento continuo). **Branch:** `claude/gallant-ardinghelli-bb2acf`. **Stato:** solo nel branch; niente su staging né in produzione.

- **Cosa fa:** quando US è aperta (all'avvio e al ritorno in primo piano) il telefono manda il proprio livello di batteria e se è in carica, al massimo ogni 15 minuti. Niente lavori in background, nessuna notifica. L'altra persona vede l'ultimo livello e da quanto tempo; dopo un giorno non si vede più. Senza dato non compare niente.
- **Oggi (scelta del founder del 31/10, in `DECISIONS.md`):** nella pillola della distanza, dopo i chilometri, l'icona Phosphor della batteria (bassa, media, alta, in carica) e la percentuale: «12 km · 🔋 18%». Sotto il 20% e non in carica l'icona è corallo. Si vede solo accanto a una distanza (anche l'ultima nota): con «Attiva posizione» o «In attesa» non compare. Si aggiorna col tempo reale, dal canale unico dell'app (`startUsRealtime`), come le Note: niente canali paralleli. Per questo l'SQL va su prima del web.
- **Scheda «Distanza»** (tocco sulla pillola): sotto la distanza la riga «Bea · 18% · 2 ore fa» (con «in carica» se serve). Per questa riga la scheda di conferma (`UsUiFoundation.notice`) ha una nuova opzione `note`.
- **Noi:** invariato, nessuna riga della batteria.
- **Widget Android «Noi»:** accanto a «NOI», in alto a destra, l'icona e la percentuale. Dopo un'ora più tenue, dopo un giorno sparisce (il widget si ridisegna da solo a quelle ore). La riga in corsivo sotto la distanza resta libera per «a casa / fuori» (lavoro successivo, con i recinti).
- **Database:** migrazione `20261031134410_couple_battery_v1.sql`: tabella `couple_batteries` (una riga per persona, FK verso `profiles` con cascade), RLS «stessa coppia» finché il proprietario ne fa parte, scrittura solo con `report_battery(p_level, p_charging)` (orario del server; lo stesso invio entro un minuto non scrive niente), pubblicazione `supabase_realtime`. Test: `tests/couple-battery-v1-db.test.js`.
  - **Ordine:** prima l'SQL, poi il web. La tabella è nel canale Realtime unico dell'app, quindi un web arrivato prima dell'SQL potrebbe fermare il tempo reale di tutta l'app finché la tabella non c'è (vale anche per le Note). Le letture della batteria invece, senza tabella, smettono di chiedere da sole.
  - **Export dei dati:** la batteria entra nell'export (`s3-2-export-core.mjs`); la Edge `export-my-data` va pubblicata **dopo** l'SQL.
- **Android:** nuovo metodo `getBatteryStatus` nel plugin `us-widget-bridge` (`BatteryManager`, nessun permesso). Serve un APK nuovo; l'APK vecchio usa la Battery API del WebView, se c'è. Sul web vale la Battery API del browser (Chrome sì; Safari e Firefox no: lì non si manda niente). Un computer senza batteria non manda niente.
- **Icone:** Phosphor `battery-low`, `battery-medium`, `battery-high`, `battery-charging` (regular, `@phosphor-icons/core` 2.1.1), registrate in `assets/ICON_REGISTRY.json`; nel widget gli stessi tracciati come vector drawable.
- **Privacy:** `privacy.html` e `privacy-en.html` aggiornate al 31/10 (tabella dei dati, «Batteria», chi vede, conservazione, eliminazione).
- **Prima della produzione:**
  - Sicurezza dei dati su Play: decidere se dichiarare il livello della batteria (la voce più vicina è «Informazioni e prestazioni dell'app › Diagnostica», che cita la durata della batteria), raccolto per «Funzionalità dell'app»;
  - non c'è un interruttore per non condividere la batteria: da decidere se serve prima della produzione;
  - testo «Novità»: «Oggi: la batteria di chi ami accanto alla distanza, anche nel widget.» / «Today: your partner's battery beside the distance, in the widget too.»;
  - senza posizione condivisa la batteria si vede solo nel widget: da decidere se serve anche su Oggi senza distanza.
- **Da provare dall'APK di staging (dopo SQL e web su staging):**
  - sui due telefoni, con la posizione condivisa: aprire US, poi su Oggi la pillola dice «12 km · 🔋 18%» con la batteria dell'altro; il tocco apre la scheda «Distanza» con «Bea · 18% · proprio ora»;
  - un telefono senza posizione condivisa: la pillola dice «Attiva posizione» senza batteria;
  - mettere in carica un telefono, chiudere e riaprire US dopo 15 minuti: sull'altro compare l'icona col fulmine senza ricaricare la pagina (tempo reale);
  - riaprire US entro 15 minuti: non manda niente di nuovo (l'orario non cambia);
  - widget «Noi» sulla schermata Home: icona e percentuale accanto a «NOI»; dopo un'ora più tenue; il tocco apre Noi;
  - un telefono sotto il 20%: icona corallo nella pillola e nel widget;
  - Noi: nessuna riga della batteria.

## 2026-10-31 — Widget «Noi» stile mappa (solo Android)

**Fonte:** founder, 31/10/2026 (tre modelli da un'app di riferimento più il widget delle note; questo è il primo). **Branch:** `claude/gallant-ardinghelli-bb2acf`. **Stato:** solo nel branch; serve un APK nuovo.

- **Cosa cambia:** da 4×2 in su il widget «Noi» mostra:
  - le due foto rotonde ai lati, io a sinistra e il partner a destra, con gli anelli rosa e lilla di sempre;
  - in mezzo la distanza su una linea tratteggiata, con «tra voi» o «ultima nota»;
  - sopra ogni foto una nuvoletta con l'ultimo Ti penso di quella persona: «ti ha pensato · 10 min fa» sopra il partner, «hai pensato a Bea · 2 ore fa» sopra di me. Nella prima ora va a passi di 5 minuti, poi a ore e a giorni; dopo una settimana la nuvoletta sparisce;
  - sotto la foto del partner, piccola, la sua batteria.
  Più avanti nella nuvoletta andrà lo stato con emoji.
- **Il 2×1 già messo** resta la scheda di prima (foto in coppia, distanza, batteria accanto a «NOI»). Android 12+ sceglie da solo la vista in base alla misura; sui telefoni più vecchi decide la misura che il launcher comunica. Un widget nuovo parte da 4×2.
- **Sfondo (founder: «Vera, ma solo sfondo»):** un pezzo fisso di mappa scura, Torino col Po, sempre lo stesso.
  - Disegnata una volta con lo stile scuro di OpenFreeMap della Mappa dei Ricordi, senza scritte, e inclusa nell'app (`drawable-nodpi/us_widget_noi_map_v1.webp`, 1600×800, 85 KB). Il widget non si collega a nessun servizio di mappe e non mostra mai dove siete.
  - È **candidata**: `DRAFT` in `assets/ASSET_MANIFEST.json`, la approva il founder dall'APK di staging.
  - Attribuzione «© OpenStreetMap contributors» (ODbL) e OpenFreeMap / OpenMapTiles nella privacy, italiano e inglese.
  - Da Android 12 la mappa resta dentro gli angoli arrotondati della scheda. Su Android 11 e precedenti gli angoli della mappa restano squadrati, quasi invisibili sul nero.
- **Dati:** nessun dato nuovo. Le nuvolette usano gli orari di Ti penso che il widget già riceveva; le foto rotonde le prepara l'app quando è aperta (come la foto in coppia), con gli stessi anelli. Il widget non va in rete.
- **Anteprima nel selettore dei widget** (Android 12+): la vista a mappa, generica, senza volti né nomi. L'immagine PNG per Android 11 e precedenti è ancora quella del 2×1.
- **Da provare dall'APK di staging:**
  - mettere il widget «Noi»: deve partire grande (4×2) con la mappa scura dietro, le due foto, la distanza sulla linea tratteggiata e la batteria del partner;
  - dire se la mappa va bene (è candidata);
  - mandarsi un Ti penso: dopo aver aperto US, la nuvoletta sopra il partner dice «ti ha pensato · proprio ora», poi «5 min fa», «10 min fa»;
  - mandare un Ti penso dal widget Ti penso: la nuvoletta sopra di me cambia subito;
  - rimpicciolire il widget a 2×1: torna la scheda di prima;
  - il tocco apre Noi.

## 2026-10-31 — Widget «Messaggio» (solo Android)

**Fonte:** founder, 31/10/2026 (secondo dei widget scelti). **Branch:** `claude/gallant-ardinghelli-bb2acf`. **Stato:** solo nel branch; serve un APK nuovo.

- **Cosa fa:** widget 2×2.
  - In alto la foto rotonda del partner.
  - Sotto, in una nuvoletta chiara con un piccolo cuore rosa, il messaggio più recente tra il suo ultimo Ti penso («Ti ha pensato · 10 min fa») e il suo Lasciato per te ancora chiuso («Ti ha lasciato una foto · 5 min fa»; anche messaggio, vocale, video, canzone).
  - Senza niente di recente: «Il suo prossimo pensiero arriverà qui», con il cuore vuoto. Un Ti penso più vecchio di una settimana non è più una novità; una busta chiusa resta finché non si apre.
- **Il tocco** apre quel messaggio nell'app, per la stessa strada delle notifiche: Ti penso apre il foglio per ricambiare, la busta apre Lasciato per te. Sul freddo aspetta l'accesso.
- **Privacy (founder: «Solo tipo e ora»):** del Lasciato per te il widget conosce solo il tipo e l'ora, mai le parole, la foto o il link. Così la sorpresa resta nell'app, sulla schermata Home non compare il contenuto, e niente sopravvive alla pulizia dei Lasciato per te.
- **Corretto per strada (stesso contratto dei widget):** l'app non passava mai al widget «La domanda di oggi» la domanda (`platform.js` scartava il blocco `daily`), e quel widget non si poteva aggiungere dalla galleria di Impostazioni (mancava nell'elenco dei tipi). Ora passano tutti e due.
- **Galleria in Impostazioni:** nuova voce «Messaggio» (inglese «Message»), con la sua anteprima.
- **Da provare dall'APK di staging:**
  - aggiungere «Messaggio» da Impostazioni › Widget;
  - farsi mandare un Ti penso e aprire US: «Ti ha pensato · proprio ora»; il tocco apre il foglio per ricambiare;
  - farsi lasciare una foto in Lasciato per te: «Ti ha lasciato una foto»; il tocco apre la busta; aperta la busta, torna il Ti penso;
  - «La domanda di oggi»: ora mostra la domanda del giorno e si aggiunge da Impostazioni.

## 2026-10-31 — Widget «Giorni insieme» (solo Android)

**Fonte:** founder, 31/10/2026 (terzo dei widget scelti). **Branch:** `claude/gallant-ardinghelli-bb2acf`. **Stato:** solo nel branch; serve un APK nuovo.

- **Cosa fa:** widget 2×2 con le due foto rotonde vicine e un cuore rosa in mezzo. Sotto, grande in serif, il numero dei giorni insieme, con «giorni insieme» («193 giorni insieme»). Cambia a mezzanotte di Roma. Il tocco apre Noi.
- **Dati:** nessuno nuovo. La data d'inizio della coppia arrivava già ai widget per «Foto & Noi» e per il Countdown «Insieme da». I giorni si contano come nell'app (`countdown.js`: il primo giorno è 0). Le foto rotonde sono le stesse del widget «Noi» stile mappa.
- **Verifica chiesta dal founder:** il Countdown «Insieme da» e «Foto & Noi» mostravano già i giorni, ma senza le due foto e il cuore. Questo widget li mette insieme e non tocca gli altri.
- **Senza data:** «I vostri giorni insieme», senza numero.
- **Galleria in Impostazioni:** nuova voce «Giorni insieme».
- **Da provare dall'APK di staging:**
  - aggiungere «Giorni insieme» da Impostazioni › Widget;
  - il numero è lo stesso dell'app su Oggi («Insieme da»);
  - il giorno dopo, a mezzanotte, cresce di uno senza aprire US;
  - il tocco apre Noi.

## 2026-10-31 — Ti penso dal widget: al server giusto anche da staging (solo Android)

**Fonte:** trovato durante il widget «Nota»; il founder: «correggilo come la Nota». **Branch:** `claude/gallant-ardinghelli-bb2acf`. **Stato:** solo nel branch; serve un APK nuovo.

- **Prima:** il widget Ti penso mandava sempre all'Edge di produzione (indirizzo fisso in `UsWidgetActionClient.java`). Nell'APK di staging il cuore del widget non partiva: la produzione rifiutava il token di staging, e il widget chiedeva di aprire US.
- **Ora:**
  - insieme al token l'app passa al telefono l'indirizzo delle sue Edge (`SB_URL` + `/functions/v1`, quindi staging nell'APK di staging);
  - il codice nativo accetta solo i due progetti US in https (`UsWidgetEndpoints`), così il token non può andare su un altro server;
  - niente redirect.
- **Chi ha già il widget in produzione:** la credenziale salvata prima non ha l'indirizzo, quindi va alla produzione come oggi. Non serve fare niente.
- **Test:** `UsWidgetEndpointsTest` (JVM), `tests/w1-3-silent-send.test.js`, `tests/widget-system.test.js`.
- **Da provare dall'APK di staging:** il cuore del widget Ti penso manda davvero il pensiero; l'altro telefono lo riceve.

## 2026-11-02 — Widget «Pastello» (solo Android)

**Fonte:** founder, 02/11/2026, tavola approvata (`docs/DECISIONS.md`, «Widget: la famiglia Pastello»). **Branch:** `claude/gallant-ardinghelli-bb2acf`. **Stato:** solo nel branch; serve un APK nuovo. Il widget «Nota» è tolto (revert di `1e0d8e9a`): niente migrazione `widget_note_v1` né Edge `widget-note`.

- **2 · Ti penso:**
  - nuova carta chiara, Fraunces e Figtree, avatar con la foto o l'iniziale e il colore della persona;
  - «Bea ti ha pensato · 2 min fa» e «Ricambia»;
  - al tocco il widget passa subito a «Ricambiato · adesso» (o «Inviato» se non era una risposta) e invia in sottofondo; «Ancora» manda di nuovo. Se non parte: «Non è partito · Riprova»;
  - il cuore fa la stessa animazione dell'app (1→0,72→1,3→0,96→1 in 440 ms, onda da rosa a lilla), in una finestrella trasparente di un attimo sopra la Home (`UsThinkHeartActivity`, non esportata); con le animazioni spente invia e basta;
  - nel medio (4×2): «12 volte che vi siete pensati oggi», i Ti penso di tutti e due di oggi (giorno di Roma), contati dall'app più quelli mandati dal widget dopo.
  - **Font:** Fraunces e Figtree dell'app, decompressi da WOFF2 a TTF (`res/font`, circa 290 KB).
  - **Da provare:** il cuore sul widget, che diventa subito rosa con «Ricambiato · adesso» e fa l'animazione dell'app; il medio con il contatore; la foto dell'altro nell'avatar, o la sua iniziale sul suo colore.
- **1 · Foto & giorni** (rifà «Foto & Noi»; «Giorni insieme» confluisce qui):
  - **Giorni insieme** non c'è più: chi l'aveva sulla Home vede Foto & Noi (stessa classe, nascosta dalla lista dei widget, col nome Foto & Noi).
  - **Dopo la prova dell'APK (founder, 02/11):** torna lo **stile di prima** e il nome «Foto & Noi» (foto a tutto riquadro, velo scuro in basso, giorni in serif, un solo layout per ogni misura). Resta la foto che cambia ogni ora; via trattini, foto rotonde e riga del posto del Pastello.
  - la foto di Oggi di quest'ora e quelle delle due ore successive, scelte con lo stesso calcolo di Oggi (`homeRotationPick`). Il widget le cambia da solo ogni ora anche a US chiusa, e i tre trattini in alto dicono quale delle tre è; dopo la terza resta sull'ultima finché US non si riapre;
  - sotto, i giorni insieme in Fraunces («195 giorni insieme»); nel 4×2 anche le vostre due foto e «dal 21 aprile · Lisbona, 12 ottobre» (da quando, e il posto o la didascalia e la data della foto);
  - sul telefono restano al massimo tre foto, solo quelle che il widget nomina; le altre si cancellano;
  - i widget «Giorni insieme» già messi mostrano Foto & giorni, che in Impostazioni non c'è più come voce a sé.
  - **Da provare:** mettere Foto & giorni, chiudere US e tornare dopo un'ora: la foto è cambiata ed è la stessa di Oggi; il 4×2 con le due foto e la riga del posto.
- **3 · La domanda di oggi:** carta lilla-pesca; l'etichetta bianca «Oggi» (nel 4×2 «La domanda di oggi»); la domanda in Figtree extra grassetto; chi ha risposto, con il pallino del suo colore. Nel 4×2 anche le vostre due foto con un cuore e una barretta a testa, che si colora quando quella persona ha risposto, e «Bea ha risposto · **tocca a te**». Mai le risposte.
  - **Colori:** ora il widget conosce il colore che ognuno mostra nell'app (rosa, lilla o quello scelto), per pallini, barrette e avatar senza foto.
  - **Da provare:** rispondere da un telefono: sull'altro, aperta US, il widget dice «Bea ha risposto · tocca a te» e colora la barretta di Bea.
- **4 · Distanza e batteria** (sostituisce «Noi» e la sua mappa): carta pesca-rosa-lilla; le vostre due foto; la distanza in Fraunces («12 km», «vicini» o «Distanza non nota») e la batteria di chi ami. Nel 4×2 «Tu» a sinistra e il partner a destra con la sua batteria, un arco a puntini con il cuore in mezzo, e sotto la distanza «aggiornato 10 min fa» (dopo una settimana sparisce). Il «Noi» già messo come 2×1 diventa una riga sola con le stesse cose.
  - **Niente mappa:** tolti lo sfondo `us_widget_noi_map_v1.webp` (era `DRAFT`, non più nel manifest), le nuvolette dei Ti penso e la doppia foto del vecchio 2×1. Nella privacy resta l'attribuzione di OpenStreetMap per la Mappa dei Ricordi; via la frase sullo sfondo del widget, e il widget si chiama «Distanza e batteria» (italiano e inglese).
  - **Dati:** nessuno nuovo. Al widget arrivano anche «vicini» (prima si perdeva) e l'ora della lettura più vecchia delle due, già calcolate dall'app; mai le coordinate.
  - **Da provare:** mettere il widget nel 2×2 e nel 4×2; con la posizione condivisa la distanza e «aggiornato …», vicini sotto i 3 km; la batteria del partner; il tocco apre Noi.
- **9 · Countdown** (sostituisce l'attuale): lo stesso Countdown scelto su Oggi.
  - 2×2: carta azzurro-lilla-rosa, l'etichetta bianca «Mancano» («Ci siamo» il giorno stesso, «Insieme da» per i giorni insieme), il numero in Fraunces prugna, «giorni · Lisbona» in corsivo e la barra rosa-lilla;
  - 4×2: un cielo con la sera a sinistra, «Lisbona · 14 novembre», il numero con «giorni» e le ore («4 ore»), 14 tacche;
  - barra e tacche sono le ultime due settimane: a 12 giorni se ne accendono 2, il giorno stesso tutte. Per «Insieme da» l'anno verso il prossimo anniversario;
  - l'ultimo giorno di un Countdown con l'ora il numero diventa il conto alla rovescia che va da solo, come prima;
  - **differenze dalla tavola:** le ore senza i minuti («4 ore», non «4 ore · 21 minuti»), così il widget si ridisegna una volta all'ora e non ogni minuto; la riga «giorni a Lisbona» diventa «giorni · Lisbona» perché il titolo è libero («giorni a Il nostro momento» non va). Gli stili premio del Countdown (Aurora, Chrome, Orbit…) restano nell'app ma non cambiano più l'aspetto del widget.
  - **Da provare:** un Countdown a una data e uno con l'ora, nel 2×2 e nel 4×2; l'ultimo giorno il conto alla rovescia; «Insieme da».
- **7 · Lasciato per te** (sostituisce «Messaggio», che in Impostazioni ora si chiama così): carta lilla-rosa, la foto di chi ami (o la sua iniziale sul suo colore), una nuvoletta bianca «Ti ha lasciato una foto», sotto «10 min fa» e la busta rosa. Nel 4×2 anche «la scopri solo dentro US», «Bea · 10 min fa» e la pillola rosa «Apri». Il tocco apre il Lasciato per te.
  - **Solo tipo e ora** (founder, 31/10): mai le parole, la foto o il link.
  - **Cambia:** mostra solo il Lasciato per te ancora chiuso, non più l'ultimo Ti penso (per quello c'è il widget Ti penso). Senza niente da aprire: «Il prossimo Lasciato per te arriverà qui».
  - **Da provare:** lasciare una foto da un telefono: sull'altro, aperta US, il widget dice «Ti ha lasciato una foto · ora»; aprirla: il widget torna vuoto; il 4×2 con «Apri».
- **6 · Ricordi a pila** (widget nuovo): carta crema-lilla con una pila di tre foto, quelle dietro girate, quella sopra col bordo bianco. Sotto il posto in Fraunces e il giorno («Lisbona · 12 ott»); nel 4×2 a destra «Un anno fa», il posto, «12 ottobre · 8 foto» e un trattino per ogni foto della pila.
  - **Quali foto:** le foto di questo giorno in un anno passato («Un anno fa», «2 anni fa»: vince l'anno più lontano, come Rivivi); altrimenti le tre più recenti, con «I più recenti». «Un anno fa» vale solo quel giorno: a mezzanotte l'etichetta sparisce, la pila resta finché US non si riapre.
  - **Come:** la pila la disegna US mentre è aperta (all'avvio, ogni 6 ore, quando cambia Ricordi), dalle anteprime che Ricordi già usa, e passa al widget due immagini (2×2 e 4×2). Nella fotografia del widget c'è solo quale ricordo è, mai un percorso o un link. Le immagini stanno nella memoria privata del widget e si cancellano con l'account.
  - **Dati:** nessuno nuovo; legge i Ricordi come la pagina Ricordi. Il tocco apre Ricordi.
  - **Da provare:** mettere il widget; con una foto di oggi un anno fa compare «Un anno fa»; senza, le tre più recenti; aggiungere una foto in Ricordi: la pila cambia.
- **Anteprime Pastello:** nella lista dei widget del telefono ogni widget ha la sua carta Pastello, sia come layout (Android 12+) sia come immagine PNG, che molti launcher (Xiaomi compreso) mostrano al posto del layout. In Impostazioni › Widget ogni tessera è la carta del suo widget. «Giorni insieme» non compare più nella lista (è dentro Foto & giorni); quelli già sulla Home continuano a funzionare.
  - **Dopo un aggiornamento** i widget già sulla Home si ridisegnano da soli col layout nuovo (`MY_PACKAGE_REPLACED`, c'era già dalla V1; ora ha un test). Su Xiaomi, se l'avvio automatico di US è spento, il sistema può bloccare questo segnale: allora si ridisegnano alla prima apertura di US o al giro dell'ora.
  - **Da provare:** aprire la lista dei widget del telefono: tutte carte chiare, nessuna scura; Impostazioni › Widget in US.
- **Correzioni dopo la prova dell'APK (founder, 02/11):**
  - **Ti penso e la Domanda «non si vedevano»:** il launcher scriveva «Impossibile caricare il widget» per un elemento (`Space`) che i widget Android non accettano. Tolto ovunque; un test ora accetta solo gli elementi ammessi. Visti sull'emulatore uno per uno, in chiaro e in scuro.
  - **Ti penso:** il cuore usciva dal bordo, ora sta dentro. **Distanza e batteria:** senza distanza «Distanza non nota» copriva le foto, ora è piccola.
  - **Tema del telefono:** chiaro = Pastello, scuro = «Midnight» (i colori notte di US); cambia da solo appena cambia il tema, anteprime comprese. Su Android 11 e precedenti i colori del cuore e della batteria si aggiornano al giro successivo.
  - **Da provare:** cambiare il tema del telefono con i widget sulla Home.
  - **Limite noto:** i launcher non applicano i caratteri Fraunces e Figtree nei widget: si vede il carattere del sistema.
- **5 · Come stai** (funzione nuova, app e widget; `docs/missions/widget-come-stai-v1.md`):
  - **In Oggi** una pillola accanto alla distanza: l'emoji di chi ami e la tua, o «Come stai?». Il tocco apre i 12 stati (🥰 😊 😴 😔 😤 🤒 🥳 💼 📚 🏋️ 🚗 🍝); un tocco salva, «Togli» lo toglie. Dura 12 ore. Niente notifica.
  - **In Impostazioni › Tu › «Come stai»** ognuno sceglie le sue parole al maschile o al femminile; senza scelta, parole che non cambiano («in amore», «senza energie»).
  - **Widget** (Android): 2×2 con lo stato di chi ami («innamorata · da 1 ora»); 4×2 con te su metà rosa e chi ami su metà lilla, il cuore nel mezzo. Il tocco apre i 12 stati in Oggi; il widget non scrive mai.
  - **SQL:** `20261102170000_member_status_v1.sql` (tabella `member_status`, RLS di coppia, ore del server, Realtime). Va su staging **prima** del web, col workflow «Supabase SQL (manual)» approvato dal founder; senza tabella l'app non mostra la pillola.
  - **Privacy:** aggiunte la riga dei dati e una frase («Come stai»), italiano e inglese.
  - **Da provare:** scegliere uno stato su un telefono: sull'altro compare subito in Oggi e nel widget; cambiare la forma in Impostazioni; dopo 12 ore sparisce.

## 2026-11-02 — Widget «Foto protagonista» (solo Android)

**Fonte:** founder, 02/11/2026 (`docs/DECISIONS.md`, «Widget: "Foto protagonista"»). **Branch:** `claude/gallant-ardinghelli-bb2acf`. **Stato:** solo nel branch; serve un APK nuovo. Nessun SQL, nessun dato nuovo.

- **Base comune:** 17 illustrazioni morbide (chiaro e scuro, WebP, circa 180 KB in tutto) e una grana leggera; i titoli e i numeri in Fraunces disegnati dal widget, perché il launcher non usa i caratteri dell'app; le iniziali su un fondo sfumato al posto dei dischi di colore.
- **Ti penso:** illustrazione col cuore disegnato, la foto di chi ami piccola e tonda (o l'iniziale), «Bea ti ha pensato» in Fraunces, solo il cuore di vetro: niente «Ricambia», anche nel 4×2. Nel 4×2 «12 volte oggi» in rosa accanto al cuore. Non collegato: «Apri US» e sotto «per riattivare l'invio» (prima «Apri US per riattivare…» tagliato).
  - **Da provare:** il cuore diventa rosa al tocco; «Apri US» non si taglia; tema chiaro e scuro.
- **La domanda di oggi:** illustrazione con due nuvolette, l'etichetta di vetro «Domanda di oggi», la domanda in Fraunces; sotto la piccola foto di chi ha risposto e «ha risposto · tocca a te». Nel 4×2 le vostre due foto (quella di chi non ha ancora risposto più tenue) e «Bea ha risposto · **tocca a te**». Il vuoto sotto la domanda non c'è più. Via pallini e barrette colorate.
  - **Da provare:** rispondere da un telefono: sull'altro, aperta US, compare la foto di chi ha risposto; tema chiaro e scuro.
- **Distanza e batteria:** illustrazione col sentiero a puntini e il cuore, la distanza in Fraunces e «aggiornato 10 min fa»; le vostre foto piccole e tonde (nel 2×2 in basso accanto a «Tu» e a «Bea 78%», nel 4×2 negli angoli in alto); il 2×1 già messo con la stessa illustrazione.
  - **Da provare:** 2×1, 2×2 e 4×2; senza distanza «Distanza non ancora nota» piccola; tema chiaro e scuro.
- **Countdown:** sempre illustrato (il sole sull'orizzonte), l'etichetta di vetro «Mancano», il numero in Fraunces con «giorni / Lisbona» in corsivo, 14 tacche (rosa i giorni passati) anche nel 2×2 al posto della barra; nel 4×2 «Lisbona · 14 novembre · 4 ore» sotto le tacche. L'ultimo giorno resta il conto alla rovescia.
  - **Da provare:** un Countdown a una data e uno con l'ora, 2×2 e 4×2, tema chiaro e scuro.
- **Lasciato per te:** busta disegnata, la foto piccola di chi te l'ha lasciato, un bigliettino inclinato col sigillo rosa: «Ti ha lasciato una foto» in Fraunces e «da Bea · 10 min fa»; nel 4×2 sotto «la scopri solo dentro US». La sorpresa resta chiusa. Via la pillola «Apri» (apre il tocco su tutto il widget).
  - **Da provare:** lasciare una foto da un telefono e guardare l'altro; senza account «Apri US per collegarlo» non si taglia; tema chiaro e scuro.
- **Come stai:** fondo sfumato, la foto tonda di chi ami (o l'iniziale) con l'emoji come adesivo, il nome in Fraunces e «innamorata · da 1 ora»; nel 4×2 due metà sfumate, tu a sinistra e chi ami a destra, il cuore in mezzo. Via le metà di colore piatto.
  - **Da provare:** scegliere uno stato: compare sulla foto; senza foto l'iniziale; tema chiaro e scuro.
- **Foto & Noi** (foto a tutto widget, segue il tema): la foto di Oggi con la grana leggera che in basso sfuma nella carta del tema (crema col tema chiaro, notte col tema scuro, come prima), «195» in Fraunces e «giorni insieme» in corsivo. Senza foto: illustrazione col sole e la luna e «La foto di Oggi apparirà qui». Resta la foto che cambia ogni ora.
  - **Da provare:** con la foto, tema chiaro e scuro; senza foto.
- **Ricordi a pila** (foto a tutto widget): nel 2×2 il ricordo più recente riempie il widget e gli altri due spuntano dal bordo in alto; la data va su una riga sua («2 nov · un anno fa») e il titolo in Fraunces sotto, così «Weekend a Firenze» non si taglia più. Nel 4×2 un ventaglio di tre foto su un fondo sfumato, «Un anno fa», il titolo e «2 novembre · 8 foto». Senza ricordi: polaroid vuote disegnate. Le immagini le disegna US (`widgets.js`), quindi serve anche il web nuovo.
  - **Da provare:** con un ricordo di oggi un anno fa e senza; un titolo lungo.
- **Anteprime:** nella lista dei widget del telefono ogni widget ha la sua immagine Foto protagonista, generica (nessun nome, viso o foto vera), chiara col tema chiaro e scura col tema scuro, anche Foto & Noi; da Android 12 il layout d'anteprima mostra la stessa immagine. In Impostazioni › Widget le tessere hanno fondi sfumati al posto dei colori pieni.
  - **Da provare:** la lista dei widget del telefono in chiaro e in scuro; Impostazioni › Widget.

## 2026-11-03 — Copia dei dati: note, batteria e Come stai

- **Database:** migrazione `20261103010817_s32_export_notes_battery_status.sql`. Ridefinisce `s32_export_user_data`, la funzione che legge l'Edge `export-user-data` (la copia preparata dal supporto su richiesta, D-7). Aggiunge:
  - le note condivise scritte o modificate per ultima da quella persona;
  - la sua lettura della batteria;
  - il suo «Come stai».

  Gli id del partner restano esclusi, anche `updated_by`. Resta riservata a service_role. Test: `tests/s32-export-notes-battery-status-db.test.js`.
  - **Ordine:** dopo le migrazioni delle Note (`20261031132258`), della Batteria (`20261031134410`) e di Come stai (`20261102170000`), perché legge le loro tabelle. Su staging e poi in produzione solo con il workflow «Supabase SQL (manual)» e il via del founder.
- **Uscita dalla coppia:** batteria e Come stai di chi esce spariscono già. `s32_close_membership` cancella il suo profilo e le due tabelle vanno in cascata. Nessuna migrazione: lo copre `tests/leave-couple-personal-rows-db.test.js`.

## 2026-11-03 — La sfida della settimana al posto delle missioni (fase 3 della Noi nuova)

**Stato:** su staging dal 03/11 (due migrazioni e due Edge applicate con il via del founder), non in produzione. Missione: `docs/missions/sfida-settimana-v1.md`.

- **Una sfida a settimana per coppia**, scelta dal server secondo «Come vi vedete», con un solo cambio; in Gioca › Giochi sotto la domanda del giorno, su Oggi da venerdì se non è fatta.
- **Si chiude con una foto**, che diventa un Ricordo segnato «Sfida». Coppie a distanza: due foto affiancate, e con una sola a fine settimana valgono 30 punti invece di 60. Serie di settimane di fila: 100 punti in più ogni 4.
- **Notifiche:** lunedì alle 9 la sfida nuova, sabato alle 10 il promemoria se non è fatta, e «manca solo la tua foto» per chi è a distanza. Interruttore in Impostazioni › Notifiche › La sfida della settimana (colonna `bond` già esistente).
- **Missioni vecchie:** tabelle e storico restano; non si creano più bacheche settimanali.
- **Database:** `20261103205157_weekly_challenge_v1.sql` (catalogo, `couple_weekly_challenges`, `couple_weekly_challenge_photos`, RPC, export con anche i tratti della lavagna) e `20261103205200_weekly_challenge_job_cron.sql` (cron orario solo dove c'è `us_project_url`: su staging non pianifica nulla). Edge nuova `weekly-challenge-job`; `send-web-push` con `challenge_photo`.
- **Android:** tre tipi di notifica nuovi in `UsPushNotices.java`: serve l'APK nuovo.
- **Ordine in produzione:** le quattro migrazioni della Noi nuova in ordine di nome (`…204751_couple_notes_color`, `…205050_lavagna_v1`, `…205157_weekly_challenge_v1`, `…205200_weekly_challenge_job_cron`), poi le Edge `send-web-push` e `weekly-challenge-job`, poi web e AAB. Su produzione il cron parte davvero: controllare il primo lunedì.

## 2026-11-03 — Noi nuova, fase 1: calendario protagonista e bacheca

**Stato:** su staging dal 03/11 (migrazione applicata con il via del founder), non in produzione. Decisione in `docs/DECISIONS.md` («Noi nuova, lavagna e sfida della settimana»); tavole `Main.dc.html` e `Bacheca.dc.html` del canvas «Noi · rework». In produzione solo insieme alle fasi 2 e 3, con il via del founder.

- **Calendario:** caselle grandi, niente cerchi, pallini né legenda. Ogni impegno è un'etichetta col suo nome nel colore di chi l'ha messo (due al massimo, poi «+n»); un giorno con un Ricordo mostra la sua foto. Oggi in grassetto, il giorno scelto con una cornice. Sotto, l'agenda del giorno: il Ricordo (si apre nel suo album), gli impegni con orario e di chi, «Aggiungi a questo giorno» (l'editor che c'era). Viste «Mese» e «Prossimi»: da oggi a un anno, con compleanni, mesiversari, anniversario e traguardi dei giorni (al massimo 30 voci).
- **Via da Noi:** le tessere Lavagna, Missioni, Eventi e Note e il pulsante «Il nostro giorno» (la data resta in Impostazioni). Eventi e anniversari si aprono dalle loro date nel calendario. Il codice delle missioni resta: lo sostituisce la fase 3.
- **Bacheca:** sotto il calendario i post-it, scritti e spuntati sulla pagina, carta gialla, rosa, azzurra o verde, autore in basso. Su Noi al massimo 6; «Tutti i post-it (n)» apre la bacheca intera con i filtri per colore. In cima il post-it fisso «Da vivere» con le idee di prima: spuntarne una vuol dire «vissuta» (la prima persona propone, l'altra conferma, come prima). Sopra i post-it c'è il posto vuoto per la Lavagna (fase 2).
- **Database:** migrazione `20261103204751_couple_notes_color.sql`: colonna `color` in `couple_notes` (yellow, pink, blue, green; giallo di default; nessun dato cancellato). Stessa RLS e stessa guardia. L'export SQL la include già; l'Edge `export-user-data` la elenca (`s3-2-export-core.mjs`), quindi va ridistribuita **dopo** la migrazione. Ordine: SQL, poi Edge, poi sito/APK. Test: `tests/couple-notes-color-db.test.js`.
- **Privacy:** nessun dato nuovo oltre al colore del post-it.

## 2026-11-04 — Bacheca: un post-it non sparisce più da solo

**Stato:** su staging dal 04/11 (build 95), non in produzione. Va in produzione con la Noi nuova.

- **Post-it sicuri:** chiudere un post-it vuoto lo cancellava senza chiedere. Ora se ne va da solo solo un post-it nuovo mai riempito (non è mai arrivato al server); uno che è sulla bacheca, svuotato a mano, chiede sempre (anche se scritto un attimo prima) «Staccare il post-it?» («Stacca» o «Tienilo»: in quel caso resta com'era). Un evento Realtime che arriva senza il testo del post-it (Supabase toglie i valori oltre 64 byte quando una modifica è troppo grande) non lo svuota più: la bacheca si rilegge. Test: `tests/couple-notes-close.test.js` e `tests/couple-notes-close-browser.test.js` (tutti i modi di chiudere un post-it, nel browser).
- **Calendario:** nelle caselle le date di coppia dicono quanto, anche su due righe («34 mesi», «3 anni», «4100 giorni») invece di «Mesi…». In «Prossimi» e nell'agenda il traguardo dei cento giorni non ripete più il numero sotto il titolo.
- **Post-it storti:** inclinati tra 1° e 2°, a destra o a sinistra, come nella tavola (prima molti erano a 0° o mezzo grado e sembravano dritti).
- **Database:** niente.

## 2026-11-04 — Widget nuovi, sei Atmosfere, Ricordi come album, Prossimi senza trattini

**Stato:** su staging dal 04/11, non in produzione. Va in produzione con la Noi nuova, solo con il via del founder. Tavole nel canvas «Widget, sfondi e Ricordi» (https://claude.ai/artifact/PiHBn6bmN7G5JCYiTsQURg).

- **Widget Android:**
  - **Ti penso:** solo un cuore vuoto. Toccandolo si riempie con un pop sopra la Home e parte il Ti penso.
  - **Distanza e batteria:** solo l'altra persona (foto, nome, distanza, batteria). La tua foto e «Tu» non ci sono più.
  - **Come stai:** solo le due foto, ognuna con la sua faccina; niente nomi, righe e cuore in mezzo.
  - **La domanda di oggi:** la domanda in grande su uno sfondo calmo, il tasto «Rispondi» («Leggi» quando avete risposto tutti e due) che apre la domanda in US.
  - **Lasciato per te:** sfondo nuovo, una busta color crema con il sigillo; sopra «Ti ha lasciato una foto · da Bea · 10 min fa».
  - **Countdown tolto.** Al suo posto il widget **Post-it**: l'ultimo post-it della bacheca sulla sua carta, chi l'ha scritto e «+2» se ce ne sono altri. Toccandolo apre Noi. Si aggiorna quando US è aperta.
  - Anteprime nuove nel selettore dei widget. Serve l'APK nuovo.
- **Sfondi (Atmosfere):** US parte su **Vino**, un gradiente vino scuro che resta fermo mentre la pagina scorre (prima: nero pieno). Le Atmosfere di Sintonia diventano gradienti: **Prugna** (livello 3, era Rosé), **Notte blu** (5, era Mezzanotte), Pellicola (7), Ora blu (9), **Grafite** (12, grafite e argento con un riflesso). Chi le aveva già sbloccate le ritrova: stessi id e livelli.
- **Ricordi:** solo l'album. Le foto mese per mese, tre per riga, quadrate, senza scritte. Escono Conservati, i «Vissuto insieme» senza foto, le domande conservate, le idee e i capitoli per anno: i dati restano salvati, non si vedono più in Ricordi. Attenzione: Conservati (le cose tenute di Lasciato per te) ora non ha più un ingresso nell'app.
- **Noi, Prossimi e agenda:** niente più «—» al posto dell'ora. Un mesiversario o un traguardo ha un cuore dorato, un impegno senza ora il calendario; i riquadri non hanno più il bordo.
- **Database:** migrazione `20261104140000_atmosfere_gradienti.sql`, solo titoli e descrizioni di cinque premi (nessun dato cancellato). Ordine: SQL, poi web, poi APK/AAB.
- **Privacy:** il widget Post-it mostra sulla Home le parole dell'ultimo post-it della coppia (come la domanda del giorno). Nessun nuovo tipo di dato per Google Play.
- **Conservati in Lasciato per te** (founder, 04/11): la voce «Conservati» (con quante cose avete tenuto) è in fondo a Lasciato per te, sia quando lasci qualcosa sia quando apri; compare solo se avete conservato qualcosa e apre Conservati sopra. Il titolino in Conservati ora dice «LASCIATO PER TE».
- **Nuovo impegno** (founder, 04/11): accanto a Lavoro, Università e Uscita c'è un «+» per aggiungere un titolo rapido proprio (es. «Palestra»): resta tra i titoli, su questo telefono, per chi l'ha aggiunto (al massimo 8); una pressione lunga lo toglie, dopo aver chiesto. Inizio e Fine partono vuoti con «00:00» come suggerimento (prima 09:00 → 10:00) e i due punti compaiono da soli mentre scrivi («9» diventa «09:», «2.00» diventa «02:00»); la fine non si riempie più da sola un'ora dopo l'inizio.
- **Lavagna nera** (founder, 04/11): la lavagna nell'app e il widget «Lavagna» con il tema scuro sono neri, come una lavagna vera (prima prugna).
- **Icona dell'app senza riquadro** (founder, 04/11): l'icona sul telefono è «US» con la stellina, senza la cornice attorno (il logo approvato il 29/10). Sostituisce la scelta del 30/10 di tenere l'icona di sempre. Splash e notifiche non cambiano. Si vede solo con l'APK/AAB nuovo.
