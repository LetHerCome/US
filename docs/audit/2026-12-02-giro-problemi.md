# Giro dei problemi di US, 02/12/2026

**Base:** staging `742eb9a4` (PR fino alla #336), ramo `claude/giro-problemi-36b3e9`.
**Chi:** sessione «Giro dei problemi dell'app», su richiesta di Francesco prima della «grande uscita».
**Cosa ho toccato:** niente codice. Solo letture della produzione (Supabase CLI, `db query` e `db advisors`, con il ruolo di accesso temporaneo che la CLI crea da sola). Niente push, PR, migrazioni o deploy.

Le cose già sistemate su staging e non ancora in un APK o TestFlight (tastiera col plugin, isola centrata, livello coi personaggi, intro e busta su Android) **non** sono segnalate qui.

## Come ho girato

- **Nel browser:** l'app vera di staging in Chromium (Playwright di `F:/AI/WARDROBE`) col finto Supabase dei test (`tests/helpers/countdown-browser.js`). Ho provato telefono piccolo 360×640 e normale 390×844, Giorno e Notte, italiano e inglese. Ho girato Oggi, Noi, Ricordi, Gioca e Profilo, in cima e in fondo, cioè 8 combinazioni per 10 schermate.
  - Poi i flussi: primo accesso fino alla registrazione, persona da sola in attesa del partner, intro, Gioca con la scheda Play Us, Ricordi (Bacheca, Mappa, Cerca), Lasciato per te, Ti penso, Novità, senza rete, movimento ridotto, e 6 giri completi per cercare accumuli.
  - Script e tutte le schermate sono nello scratchpad della sessione. Qui ci sono solo le 7 utili, in `docs/audit/2026-12-02/`.
- **Nel codice:** due revisioni in parallelo, una sulla sicurezza (34 migrazioni dal 15/11 e 7 Edge Function cambiate) e una sul client (inglese, errori, accumuli, accessibilità, peso, senza rete). Ho ricontrollato io i punti principali.
- **Test:**
  - `npm test`: 3149 test, 2974 passati, **5 falliti**, 170 saltati.
  - `npm run build:cloudflare-pages`: ok, 270 file, minificati da 3427 a 2412 KB.
  - I 25 test browser lanciati a parte con Playwright: **96 su 96 passati**, compreso `navigation-soak`, che il 03/11 falliva.
- **Produzione (solo lettura):** errori dell'app degli ultimi 30 giorni in `private.client_errors` e advisors.

Gravità: **blocca** = qualcuno non riesce a usare una funzione; **brutto** = si vede e fa una cattiva impressione, oppure è un rischio vero; **ritocco** = piccolo.
«Sito» = basta pubblicare il web (l'app nativa lo carica da sé); «app» = serve un AAB o un TestFlight nuovi.

---

## Blocca

### 1. Android con WebView vecchia: niente countdown, niente foto, niente bacheca (visto in produzione)
- **Dove:** `countdown.js:240` (`w.crypto.randomUUID()`); `app.js:1837, 1883, 3807, 3809` (caricamento di foto e avatar); `games.js:49`; `left-for-you.js:1963`; `moments-albums.js:258`; `bacheca.js:266, 317, 330` e `ricordi-cerca.js:29` (`Array.prototype.at`).
- **Prova:** in `private.client_errors` di produzione una persona su Android ha 7 errori dal 13/11 al 28/11, anche con la 1.6.0 (build `us-rilascio-20261128-110`):
  - `TypeError: crypto.randomUUID is not a function` in countdown.js (5 volte);
  - `c.at is not a function` in ricordi-cerca.js;
  - `v.at is not a function` in bacheca.js.

  Sono gli unici errori in 30 giorni.
- **Cosa vede:** sul suo telefono non si apre il foglio per creare un countdown, la bacheca e la ricerca di Ricordi non partono, e con buona probabilità non può caricare foto né avviare partite: ci sono le stesse chiamate senza riserva, ma lì non ho un errore registrato. Tutte e due le funzioni ci sono solo da Chrome/WebView 92. Con `minSdkVersion = 26` (Android 8) l'app si installa anche su telefoni con la WebView di sistema mai aggiornata.
- **Tocca:** il sito (la correzione è solo web, vale anche per le app già installate).
- **Proposta:** un piccolo polyfill caricato per primo (`crypto.randomUUID` con `getRandomValues`, `Array.prototype.at`), come fanno già `couple-notes.js:91`, `notifications.js:119` e `lavagna.js:266`. In più, una riga in `client-errors.js` che manda la versione della WebView, così sappiamo quanti sono.

---

## Brutto

### 2. In Notte, chi aspetta il partner vede un fumetto vuoto
- **Dove:** schermata «Il tuo spazio è pronto» (persona da sola, invito in attesa). Il fumetto è `#mc3WaitSay`, `index.html:619`.
- **Come riprodurlo:** account senza partner, telefono in tema scuro (Aspetto Automatico o Notte).
- **Cosa si vede:** il fumetto color crema sotto i due personaggi è vuoto. Il testo «Manda il codice: quando arriva l'altra persona, vi faccio fare il giro tutti e due» c'è, ma color crema su crema: `rgba(247,239,233,.72)` su `rgb(251,244,238)`, misurati nella pagina. Di Giorno si legge. Schermata: `2026-12-02/01-attesa-partner-notte-fumetto-vuoto.png`.
- **Causa:** `.auth-card p{color:var(--muted)}` (`styles.css:73`) è più specifica di `.us-ob-wait-say{color:#241a20}` (`dc-primo.css:1125`) e vince. Di notte `--muted` è chiaro.
- **Perché conta:** è la prima schermata di ogni coppia nuova, e la vede solo chi deve ancora invitare.
- **Tocca:** sito.
- **Proposta:** `.auth-card .us-ob-wait-say{color:#241a20}` (o `p.us-ob-wait-say`), più un test di contrasto in Notte.

### 3. In inglese restano frasi in italiano, soprattutto in Play Us
- **Play Us** (`play-us.js`): 32 testi senza inglese. La causa è che `play-us.js` manca dall'elenco `FILES` di `tests/i18n-coverage.test.js:12`, quindi nessun test se n'è accorto. I più visibili:
  - `Tappa N di 8` (riga 176), in ogni tappa;
  - il titolo `Quanto mi conosci` senza «?» (righe 12 e 176): il dizionario ha solo la versione con «?»;
  - `{nome} non è nell'app ora` (110), sulla scheda in Gioca;
  - l'invito col conto alla rovescia (105, 258);
  - il pegno (511–513);
  - `+N punti per il vostro livello · salvato in Ricordi` (517);
  - il gesto `Bacio` (14).
- **Disegnati sulla foto:** la scritta già pronta `ti amo` (354) e `Disegna qualcosa per {nome} ♡` (359) finiscono sul canvas, dove la traduzione automatica non arriva: il partner inglese riceve la foto con «ti amo» scritto sopra.
- **Fuori da Play Us**, visti nel giro:
  - il pulsante del fumetto di US resta **«Va bene ›»** in inglese, in ogni schermata Oggi in inglese, perché `personaggi.js:684` attacca « ›» al testo e il dizionario ha solo `Va bene` (schermata `02-oggi-inglese-va-bene.png`);
  - la riga in cima a Lasciato per te resta **«Per Beatrice»**, perché `left-for-you.js:762` compone `Per ${nome}` e nel dizionario c'è solo `Per voi due`.
- **Tocca:** sito.
- **Proposta:** le ~32 voci di Play Us più `Per {name}` in `i18n-en.js`; `usT()` per il canvas (354, 359) e per la CTA del fumetto (tradurre `cta` prima di aggiungere « ›»); `play-us.js` (e anche `cosa-di-oggi.js`, `lavagna.js`, `think-reward.js`, oggi a posto) in `FILES` del test.

### 4. Play Us: si può barare vedendo le mosse del partner
- **Dove:** `supabase/migrations/20261128090123_play_us_v1.sql`:
  - righe 55 e 62–64: `grant select` e policy `play_us_moves_select_same_couple`;
  - righe 97–112: `private.play_us_state` restituisce tutte le mosse;
  - righe 498–503: la tabella è in Realtime;
  - il ramo `score` di `play_us_move` (ultima versione in `20261128125827_ritocchi_testi.sql`) fa un upsert.
- **Cosa succede:**
  - Nella tappa «Quanto mi conosci» la mossa di A contiene la sua risposta. B la riceve subito (Realtime, ogni risposta delle RPC, oppure una `select` diretta) e indovina sempre. Nella tappa 1 B può copiare le risposte di A e far salire l'intesa.
  - Il punteggio del labirinto lo calcola il telefono. Il server accetta fino a 5000 e lo lascia riscrivere dopo aver visto quello del partner. Chi vince sceglie il pegno.
  - Nessun dato esce dalla coppia e i punti di livello sono fissi: è un problema di gioco, non di privacy. Va però sistemato prima di fare pubblicità a Play Us.
- **Tocca:** server (migrazione) e sito.
- **Proposta:**
  - nascondere in `play_us_state` le mosse del partner della tappa in corso finché la tappa non avanza;
  - togliere il `select` diretto e la tabella da Realtime, oppure filtrarli;
  - `score` scrivibile una volta sola, con un tetto plausibile.

### 5. Il controllo Deno `no-destructive-account-lifecycle` è rosso per errori di tipo veri, non più per il pacchetto troppo nuovo
- **Dove:** workflow `.github/workflows/s3-2-lifecycle-design.yml`, passo «Check Supabase Edge draft in Deno». Ultima run 46648680283 (01/12), rossa anche su `release/1.6.0`.
- **Cosa dice:** 2 errori TypeScript, non la regola delle 24 ore:
  - `TS2353 'config' does not exist` in `supabase/functions/_shared/native-push-env.ts:17`;
  - `TS2322` sul tipo di `notifyPartnerLeft` in `supabase/functions/delete-account/index.ts:61`.

  Il core `.mjs` (`native-push-transport`) dichiara per Deno un tipo diverso da quello che gli passiamo. Il codice gira, perché il deploy non fa il controllo dei tipi.
- **Perché conta:** un controllo sempre rosso non avvisa più quando si rompe davvero l'eliminazione dell'account.
- **Tocca:** solo CI.
- **Proposta:** correggere i due tipi (JSDoc del core o un cast mirato), poi rilanciare il workflow.

### 6. Sito: supabase-js arriva da jsDelivr e il service worker non lo tiene (sospetto)
- **Dove:** `index.html:228` (CDN con SRI); `service-worker.js:580` lascia le risorse di altri domini alla cache normale del browser.
- **Cosa succederebbe:** con la cache del browser svuotata (iOS lo fa spesso con le PWA) e senza rete, oppure con jsDelivr giù o bloccato, `window.supabase` non c'è. `app.js:111` lancia un errore e dopo 6 s compare un login che non funziona. Non l'ho riprodotto: dipende dalla cache del browser.
- **Tocca:** solo sito/PWA. L'app nativa usa già `vendor/supabase.js`.
- **Proposta:** servire `vendor/supabase.js` anche nel build Cloudflare (come `scripts/build-capacitor-web.mjs:150-197`) e metterlo nell'APP_SHELL.

---

## Ritocchi

### Visti nel giro
| # | Dove | Cosa si vede | Tocca | Proposta |
|---|---|---|---|---|
| 7 | Attesa del partner, titolo `#mc3Title` | All'arrivo il titolo «Il tuo spazio è pronto» ha un **rettangolo bianco** attorno (il focus messo dal codice si vede, `onboarding.css:13` `:focus-visible`). In Giorno e in Notte, schermata 01 | sito | `#mc3Title:focus:not(:focus-visible)` senza contorno, oppure niente contorno su `tabindex=-1` |
| 8 | Oggi, primo fumetto di «US vi ricorda» | Il fumetto copre il countdown («12 giorni · Il nostro viaggio»): a 360 il numero sparisce del tutto, a 390 se ne vede metà (schermata 04) | sito | spostare il fumetto sotto l'isola senza coprire l'eroe, o abbassare il countdown mentre il fumetto è aperto |
| 9 | Oggi senza rete | Il banner «Sei offline…» si sovrappone al fumetto (schermata 05). Per il resto senza rete va bene: banner chiaro, niente errori, Play Us resta tappabile | sito | mettere in coda il fumetto finché c'è il banner |
| 10 | Noi in inglese a 360 | Il titolo «The board» va a capo su due righe, schiacciato dai pulsanti, e nel calendario «54 months» è tagliato in «54 month» (schermata 03) | sito | titolo su una riga col pulsante sotto a <380 px; nel calendario «54 mo.» o testo più piccolo |
| 11 | Primo accesso | Col telefono in tema chiaro il giro iniziale e la registrazione restano scuri (schermata 06). Forse è voluto, ma Giorno parte solo dopo l'accesso | sito | da decidere: seguire Aspetto già prima dell'accesso |
| 12 | Registrazione | La casella «Ho almeno 18 anni» è 22×22 px e i link Termini e Privacy sono alti 17 px | sito | area di tocco di 44 px (padding sull'etichetta) |
| 13 | Profilo › Archivio Stories | La riga dice «Solo nella versione web» e si vede anche nell'app (`index.html:1333`; schermata 07). Le Stories non ci sono più | sito | toglierla dall'app nativa o cambiare il testo |
| 14 | Crea il tuo account, 390 px | Il titolo va a capo («Crea il / tuo account»), a 360 no | sito | `text-wrap: balance` o `clamp` più piccolo |

### Dal codice (ricontrollati)
| # | Dove | Cosa | Tocca | Proposta |
|---|---|---|---|---|
| 15 | `games.js:1728` | Gioca chiama `get_game_v2_home` ogni 45 s da qualsiasi schermata: ~80 RPC all'ora per ogni telefono aperto | sito | solo con Gioca aperto, altrimenti ogni 3–5 min |
| 16 | `fix4.js:347` | Se l'app parte senza rete, al ritorno della rete non ricontrolla da sola: `hydrateCloud` parte solo con `usProfile`, che all'avvio offline manca. Serve toccare Riprova | sito | su `online`, senza profilo, rilanciare la verifica |
| 17 | `play-us.js:529, 556` | Se l'invio fallisce, la risposta lampo e «Pronti» restano grigi fino alla fine del tempo | sito | riabilitare il pulsante se `send()` fallisce |
| 18 | `lavagna.js:272, 330` | Sospetto: la catena dei salvataggi non ha `.catch`, quindi un'eccezione imprevista ferma tutti i tratti seguenti fino al riavvio | sito | `.catch` sulla catena |
| 19 | `play-us.js:353` | Tutti gli adesivi hanno lo stesso nome per il lettore di schermo, «Adesivo» | sito | un nome per adesivo |
| 20 | `lavagna.css:70`, `couple-notes.css:122` | Strumenti della lavagna a 34 px e scelta della carta del post-it a 36 px sugli schermi stretti | sito | minimo 40–44 px |
| 21 | `20261128104932_bilanciamento_v1.sql:347-367` | `apri_pacchetto_v1` dà +20 anche ai pacchetti vuoti, chiamandola a mano: fino a ~480 punti una volta sola | server | punti solo se ci sono carte |
| 22 | `play_us_invite` / `play_us_abandon` | Invito e annullo si possono ripetere senza limite, e ogni volta arriva una notifica al partner | server | limite di inviti per coppia all'ora |
| 23 | `20261127093503_push_ricorda_personaggio.sql:28-103` | `get/set_notification_preference(s)` hanno `search_path = 'public'` invece di `''` (non sfruttabile dall'app) | server | `set search_path = ''` |
| 24 | `us-ricorda-push-worker/index.ts:24`, `invite-reminder-job/index.ts:68` | La chiave del cron si confronta con `!==` invece che a tempo costante (rischio teorico) | server | confronto a tempo costante |
| 25 | `s32_export_user_data` | «Scarica i miei dati» non comprende i post-it della bacheca, voce e foto di Play Us, i silenziamenti di «US vi ricorda» e la preferenza `ricorda` | server | aggiungerli all'export (GDPR) |
| 26 | Realtime, canale `us-couple:<id>` | Sospetto: se nelle impostazioni Realtime di staging e produzione «Allow public access» è acceso, le regole del canale privato non valgono. Non verificato | dashboard | controllare che sia spento |
| 27 | Peso | All'avvio 52 JS (1,97 MB) e 43 CSS (1,10 MB) non compressi; `app.js` 335 KB, `i18n-en.js` 255 KB (solo inglese). `assets/derived/brand/us-symbol-ui-crisp-v1.png` (556 KB) viene spedita ma nessun file del client la usa. Il budget della shell offline ora è **4 MB** (alzato dal founder il 27/11) e il test passa; il 3.2 MB della memoria è vecchio | sito+app | escludere l'immagine non usata; il resto va bene così |

---

## Test e build

- **`npm test`**: 5 falliti, tutti in `tests/native-web-staging.test.js` con `Supabase UMD bundle not found in node_modules` (`scripts/build-capacitor-web.mjs:161`). Dipende da questo worktree, che non ha un suo `node_modules` (lo eredita da `F:/AI/US`): lo script cerca supabase-js solo nella cartella del repo. **Non è un difetto dell'app.** Con `npm ci` nel worktree, o in CI, passano.
- **170 saltati:** sono i test browser senza Playwright. Lanciati a parte con `PLAYWRIGHT_NODE_MODULES=F:/AI/WARDROBE/node_modules`, 96 su 96 passano.
- **Build Cloudflare:** ok.
- **Controllo Deno:** vedi il punto 5.

## Produzione (solo lettura, 02/12)

- **Errori dell'app (30 giorni):** solo i 7 del punto 1, tutti della stessa persona su Android. Nient'altro dalla 1.6.0.
- **Advisors (190 voci):**
  - 0 funzioni SECURITY DEFINER eseguibili da `anon`;
  - 84 eseguibili da `authenticated`: sono le RPC dell'app, e tutte quelle nuove ricavano la coppia da `auth.uid()`;
  - `auth_leaked_password_protection` spento: decisione già aperta dal 05/11;
  - 5 tabelle con più regole permissive per la stessa azione (calendario, ricordi);
  - 60 indici mai usati (info);
  - 39 tabelle private con RLS senza regole (voluto: nessun accesso dal client).

## Correzioni del 02/12 (stesso ramo)

Su richiesta di Francesco («fixa tutto») ci sono due commit locali: `ad288742` per il server e il successivo per il sito. Niente push, niente migrazioni applicate.

| # | Esito | Come |
|---|---|---|
| 1 | sistemato | polyfill inline in `index.html`, subito dopo lo script di Aspetto: `crypto.randomUUID`, `Array/String.prototype.at`, `Object.hasOwn` |
| 2 | sistemato | `dc-primo.css`: `.auth-card p.us-ob-wait-say`. Rimisurato in Notte: testo `rgb(36,26,32)` su `rgb(251,244,238)` |
| 3 | sistemato | ~45 voci in `i18n-en.js`; `usT()` per il canvas di Play Us e per la CTA del fumetto; «For {nome}» in `left-for-you.js`; i 4 file in `FILES` del test. Nel giro in inglese restano in italiano solo i titoli dei countdown di prova («Il nostro viaggio»), che sono dati dell'utente |
| 4 | sistemato (server) | migrazione `20261202114552_giro_problemi_server.sql`: mosse del partner nascoste nella tappa in corso, `select` solo delle proprie mosse, punteggio scritto una volta sola fino a 3000. Il client rilegge lo stato quando scade il tempo della domanda lampo |
| 5 | sistemato, non provato | JSDoc in `native-push-transport.mjs` e cast in `delete-account`; qui Deno non c'è, il controllo va rilanciato in CI |
| 6 | sistemato in un altro modo | il service worker tiene supabase-js da jsDelivr in `us-vendor-v1` (cache-first, una sola versione, solo risposte CORS ok). Provato: dopo una visita, con la cache HTTP svuotata e senza rete, `window.supabase` c'è |
| 7 | sistemato | `#mc3Title:focus{outline:none}` (il titolo prende il focus solo per il lettore di schermo) |
| 8 | sistemato dopo (02/12, ramo `fix/fumetto-countdown`) | finché il fumetto è aperto il countdown scende sotto di esso se c'è spazio sopra la colonna in basso, altrimenti (320 px) si fa da parte sfumando; `tests/fumetto-countdown-browser.test.js` |
| 9 | sistemato | col banner offline visibile il fumetto è nascosto (`struttura.css`) |
| 10 | sistemato | «The board» su una riga, i pulsanti vanno sotto se serve; nel calendario «54 mo.» |
| 11 | sistemato dopo (02/12, ramo `fix/primo-accesso-giorno`) | il founder ha scelto che il primo accesso segua il tema del telefono: via l'eccezione «i primi passi restano notte» in `giorno.css`; `tests/primo-accesso-giorno-browser.test.js` |
| 12 | sistemato in parte | link Termini e Privacy con area di 44 px; la casella era già dentro un'etichetta toccabile |
| 13 | falso allarme | il build nativo toglie già la riga (`build-capacitor-web.mjs`, test `native-web-staging`) |
| 14 | sistemato dopo (02/12, ramo `fix/titolo-crea-account`) | il titolo si rimpicciolisce quel tanto che basta per stare su una riga, 44 px da 412 in su; test in `dc-primo-first-run-browser` |
| 15 | sistemato | polling ogni 45 s solo con Gioca aperto, altrove al massimo ogni 4 minuti |
| 16 | sistemato | `onboarding.js`: all'evento `online`, se la schermata è in errore, riprova da sola |
| 17 | sistemato | `play-us.js`: il pulsante torna attivo se l'invio fallisce |
| 18 | sistemato | `.catch` sulle due catene di salvataggio |
| 19 | sistemato | un nome per adesivo |
| 20 | sistemato in parte | carta del post-it a 40 px; gli strumenti della lavagna restano larghi 34 px sotto i 360 px (alti già 44, non c'è spazio) |
| 21–25 | sistemati (server) | nella stessa migrazione e in `_shared/same-secret.mjs`; limite di 6 inviti all'ora con messaggio nel client |
| 26 | da controllare a mano | dashboard Realtime di staging e produzione |
| 27 | sistemato | l'immagine da 556 KB è in `UNSHIPPED_ASSETS` |

**Da fare con il via di Francesco:** applicare la migrazione su staging, ridistribuire `us-ricorda-push-worker` e `invite-reminder-job`, unire il ramo in staging, rilanciare il controllo Deno, giocare una partita di Play Us a due.

## Cosa non ho potuto provare

- La tastiera vera e le aree sicure: servono un telefono o l'emulatore. Il comportamento nel browser (barra che sparisce, campo sopra) è coperto da `livello-tastiera-browser`, verde.
- Le notifiche push e i widget.
- Una partita intera di Play Us a due: ho visto solo la scheda e il codice.
- Login con Google e Apple.
- La mappa: MapLibre arriva da CDN, che nei test è bloccata. Senza rete la mappa non si apre e l'app lo segnala senza errori.
