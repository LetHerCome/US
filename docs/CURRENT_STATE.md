# US — Current State

**Status:** OPERATIONAL STATUS AUTHORITY
**Verified snapshot:** 2026-12-24 (la sezione del 24/12; le sezioni più vecchie restano alle loro date)
**Verified main SHA:** 009e9da9 (PR #395, rilascio 1.7.2); web di produzione `us-rilascio-20261224-115` su `app.uscouple.app`
**Staging SHA:** 009e9da9 sul ramo `mission/us-store-s3-1-public-auth-staging-20261011` (uguale a `main`)

Stati: PROGETTATO / IN BRANCH / MERGED / SQL o Edge APPLICATO (staging? produzione?) / TESTATO SU DEVICE. Non confonderli. Ogni merge su `main` pubblica il web di produzione (Cloudflare Pages), ma non applica SQL né Edge. Merge, SQL di produzione, deploy Edge e pubblicazione Store richiedono ciascuno un'autorizzazione separata del founder.

## Aggiornamento 24/12 — 1.7.2 in produzione

- **1.7.2** (PR #395, merge `009e9da9`): primo accesso più semplice, personaggio da sbloccare, app più fluida, risposta del partner in tempo reale, carte e pacchetti del mese, solo «Continua» prima dei permessi su iPhone, controllo di tutti i testi in italiano e inglese. 9 migrazioni e 8 Edge in produzione, controllate; web `us-rilascio-20261224-115`; AAB 514499 nel test interno di Play. Run e ordine nella [nota della patch](store/PROSSIMA_PATCH_PRODUZIONE.md).
- **Apple:** la 1.7.1 è stata respinta il 23/12 (5.1.1(iv)); si rimanda la 1.7.2 dopo la prova su TestFlight. L'invio lo fa Francesco.
- **Play:** accesso alla produzione concesso il 18/12; la 1.7.2 per tutti solo col via di Francesco.
- **Pacchetto d'oro dell'anno:** chiuso finché `private.feature_launches` non ha `recap_anno` (recap di gennaio).

## Aggiornamento 16/12 — 1.7.1 in produzione

- **1.7.1** (16/12 notte, PR #370 in staging e #371 in main, merge `d3e76d0a`): Trovami su iPhone con vibrazioni vere, domande/quiz/Play Us/archivio in inglese, «Sei offline» invece del login, niente nero tra lo splash e l'apertura su Android, foto di Oggi con bande nere come striscia sul fondo sfocato. 1 migrazione (`20261216090000_inglese_play_us_archivio_gioca`) su US-STAGING (run 49675836066) e in produzione (run 49686161589), controllata; nessuna Edge; web `us-rilascio-20261216-112`; AAB 1.7.1 (502604) nel test interno di Play; TestFlight 1.7.1 (502604). Uscita senza prova sul telefono, per scelta del founder.
- **US Plus:** la vendita di gennaio non è più «la 1.7.1» (il numero è andato a questa patch): uscirà con la versione dopo.
- **Da fare a mano:** promuovere la 1.7.1 nel test chiuso di Play e ai tester esterni di TestFlight.

## Aggiornamento 15/12 — 1.7.0 in produzione, staging = main

- **In produzione** (dettagli, ordine e run nella [nota della patch](store/PROSSIMA_PATCH_PRODUZIONE.md)):
  - **1.6.0** (28/11, PR #331, merge `5c927d8e`): il redesign, i personaggi, Play Us, Noi col tempo insieme, US vi ricorda, la bacheca, i premi di Oggi, i widget nuovi. 34 migrazioni e 16 Edge; AAB e TestFlight 1.6.0 (477535); `weekly-challenge-job` cancellata.
  - **1.7.0** (15/12, PR #364, merge `1e1b11b7`): gli avatar al posto dei personaggi, Trovami, la Capsula del tempo in Lasciato per te, i gesti tra le schede e il pizzico in Ricordi, il calendario del telefono in Noi, Preferiti, Gioca per categorie, i widget in tempo reale e la lavagna con le penne, i richiami di US all'ora di ciascuno, Natale e Capodanno (stagioni, contenuti, stemmi), il logo nuovo e l'apertura col colore. 24 migrazioni e 16 Edge applicate e controllate; web `us-rilascio-20261215-111` su `app.uscouple.app`; AAB 1.7.0 (501324) nel test interno di Play; TestFlight 1.7.0 (501329).
- **Domini:** la web app è su `app.uscouple.app` (Cloudflare Pages, progetto `us`); `www.uscouple.app` è il sito vetrina (progetto `us-sito`, pubblicato a mano). Chi aveva le notifiche web su `www` deve riattivarle sulla web app.
- **US Plus:** nel codice e nel database, ma spento: `plus_on_sale_android`, `plus_on_sale_ios` e `plus_quotas_on` sono false; `plus-webhook` non è pubblicata in produzione. Vendita prevista a gennaio con la 1.7.1 e le chiavi di RevenueCat. Francesco e Beatrice hanno Plus manuale.
- **Staging:** il ramo di staging è uguale a `main` (`1e1b11b7`); US-STAGING ha le stesse 24 migrazioni.
- **Da fare a mano:** promuovere la 1.7.0 nel test chiuso di Play e ai tester esterni di TestFlight; capacità «Time Sensitive Notifications» sull'App ID `app.uscouple` (senza, l'avviso di Trovami su iPhone non passa la modalità Full immersion).
- **Rilasci:** Cloudflare Pages del progetto `us` va messo in pausa prima del merge su `main` e riattivato dopo SQL ed Edge; una pubblicazione saltata durante la pausa non riparte da sola (si rilancia con «Retry deployment»). I test nel browser girano in locale solo con `PLAYWRIGHT_NODE_MODULES` impostato; senza, `npm test` li salta.

## Aggiornamento 27/11 — 1.5.1 in produzione, redesign su staging

- **In produzione** (dettagli e ordine nella [nota della patch](store/PROSSIMA_PATCH_PRODUZIONE.md)):
  - **1.4.2** (errori dell'app su Supabase con `client_errors_v1`, la domanda di oggi mentre si aspetta il partner) e **1.5** (versione pubblica, tre partite al giorno, «US Plus, in arrivo» con Avvisatemi): uscite insieme il 13/11, PR #248, build `us-rilascio-20261113-108`, AAB 1.5.0 (456011) nel test interno.
  - **1.5.1** (La cosa di oggi, revisione dei testi, promemoria del calendario, livelli di Orbita e Cromo): 14/11, PR #251, build `us-rilascio-20261114-109`, AAB 1.5.1 (457473) nel test interno. È ancora il sito di produzione.
- **iPhone:** Apple Developer attivo dal 13/11 (bundle `app.uscouple`); prima build TestFlight il 14/11 (1.5.0, build 457477), poi 457497 col client Google iOS. Su `main` dopo il 14/11 solo lavoro iOS e TestFlight (#249–#265: firma, distribuzione ai tester, lettura dello stato); nessun cambio al sito. L'app iOS parla solo con la produzione.
- **Su staging, non in produzione** (branch fisso ripartito da `main` il 23/11, #280; il diario pulito #255–#278 è archiviato in `archivio/staging-diario-pulito-20261123`):
  - redesign definitivo (#280–#290): struttura, colori della coppia, via le mascotte, personaggi e guardaroba, scala dei premi, Oggi senza schede, Gioca coi gettoni, Ricordi a polaroid, intro coi personaggi, stile unico, Giorno e Notte, transizioni (#291–#297);
  - Noi, il vostro tempo insieme: Fase A, lavagna coi post-it, idee, «L'avete fatto?», avviso del post-it (#298–#300);
  - l'isola e Il vostro angolo (#301), US vi ricorda (#304), la bacheca tenuta da US (#308), Lasciato per te nuovo (#307), Gioca con la giostra (#309), Premi di Oggi fasi 1–5 (#311, #312), intro col personaggio;
  - widget del redesign Android (#313) e iPhone con blocca schermo (#314): arrivano solo con un AAB e una build TestFlight nuovi.
  Le migrazioni dei personaggi, di Noi, di US vi ricorda, della bacheca e dei premi sono applicate su US-STAGING, non in produzione.
- **In branch `claude/controllo-build-ci` (27/11):** build id automatico in produzione, `assets/source` e asset ritirati fuori da APK e sito, Stories tolte, 94 drawable dei widget tolti, `npm test` completo in CI. Vedi la nota della patch.
- **Ancora nell'app:** niente pagamenti (RevenueCat), niente richiesta di recensione, nessuna misura d'uso oltre ai conteggi del database.

## Aggiornamento 09/11 — 1.4.1 in produzione; errori dell'app e domanda in attesa verso staging

- **In produzione dal 06/11 (col via del founder):** la patch 1.4.1 (audit, pulizia, ritocchi). Le tre migrazioni sono applicate e verificate in sola lettura; `www.uscouple.app` serve `us-rilascio-20261106-105` (PR #247); l'AAB 1.4.1 (446281) è nel test interno. Dettagli nella [nota della patch](store/PROSSIMA_PATCH_PRODUZIONE.md).
- **Uso al 09/11 (solo conteggi):** 8 coppie complete, 2 in attesa del partner (da 14 e 4 giorni); coppie attive 6 (la settimana prima 7); Ti penso 16 (32); risposte alla domanda del giorno 26 (29); 5 persone su 14 ancora attive dopo 7 giorni di coppia. Si rifà con `docs/store/US_NUMERI_DELLA_SETTIMANA.sql`.
- **Patch 1.4.2** (allora in branch `claude/misure-e-attesa`, poi su staging dal 09/11): errori JavaScript dell'app salvati su Supabase senza servizi esterni (migrazione `client_errors_v1`), la domanda di oggi nella schermata d'attesa del partner con il gancio nell'invito, informativa IT/EN aggiornata. **In produzione dal 13/11, con la 1.5** (PR #248).

## Controllo del 05/11 — audit della produzione (sola lettura)

- **Verificato in produzione:** `www.uscouple.app` serve `us-rilascio-20261104-101` (`main` `dd70e38a`, rilascio 1.4); 20 Edge Function pubblicate, tra cui `send-web-push` v20 e `weekly-challenge-job` v1 del 04/11; 10 cron attivi, tutte le esecuzioni degli ultimi 3 giorni riuscite; un backup al giorno (piano Pro), senza PITR. Le righe più sotto che dicono «nessun backup di produzione» sono superate.
- **Uso (solo conteggi):** 28 account, 9 coppie (8 complete), 6 coppie attive negli ultimi 7 giorni; dal 25/10 15 iscrizioni, 12 finite in una coppia completa.
- **Esito:** nessun problema grave; 18 punti da sistemare, i primi sono l'uscita «Scollega questo telefono» che scollega tutti i dispositivi, le cancellazioni che non arrivano in tempo reale, il primo caricamento lento del sito e il codice preso da jsDelivr senza controllo di integrità. Dettagli: [audit](audit/2026-11-05-audit-produzione.md). Confronto con i concorrenti e piano economico: [proposta](product/2026-11-05-concorrenti-e-piano-economico.md).
- **Registro delle migrazioni di produzione:** 9 versioni su 41 del repo. Non usare `supabase db push` né `supabase migration list` sulla produzione finché non è riallineato.
- **Widget Scriptable:** gli script Scriptable sono tolti dal repo dal 06/10, ma la function `supabase/functions/us-widget-state` è ancora nel repo e il ritiro non è mai stato pubblicato: in produzione `us-widget-state` v9 e `widget-scriptable-setup` v6 servono ancora il widget sull'iPhone di Bea (token usato il 5/11). Non pubblicare `us-widget-state` dal repo senza una decisione del founder.
- **Patch 1.4.1 (su staging dal 05/11; in produzione dal 06/11, vedi la sezione del 09/11):** le correzioni dell'audit unite nel branch di staging (`mission/us-store-s3-1-public-auth-staging-20261011`, build `us-staging-20261105-102`); le tre migrazioni (`couple_sync_v1`, `calendar_reminders_insert_rule`, `rls_initplan_fk_indexes`) applicate su US-STAGING col workflow. Su staging restano non avvolte una regola e una chiave del «Punto della settimana», che esiste solo lì. Nota: [prossima patch](store/PROSSIMA_PATCH_PRODUZIONE.md).
- **App iPhone:** dal 05/11 una sessione a parte («App iOS al livello di Android», con il suo branch) la porta al livello dell'Android di produzione, in attesa dell'account Apple Developer.

## Aggiornamento 30/10 — rilascio 1.3.0 (patch unica)

- **Su `main`:** #243 (`3f36c58`), la patch unica provata su staging dal 28 al 30/10: fix dei beta tester, Gioca una partita al giorno, traguardi ogni 100 giorni, inviti con App Links, aggiornamenti in-app e versione minima, colori a scelta (gratis in beta), emoji, app più ariosa, cuore nuovo, Rivivi nel giorno esatto, «Il vostro anno su US», premi Sintonia V2, Mappa dei Ricordi, dominio `www.uscouple.app`, schermata «Novità». Dettagli nella [nota della patch](store/PROSSIMA_PATCH_PRODUZIONE.md).
- **Produzione Supabase (30/10, con il via del founder):**
  - 8 migrazioni SQL applicate, da `20261028201759_gioca_daily_limit_v1` a `20261029222210_ricordi_place_v1`, tutte HTTP 201;
  - 7 Edge Function pubblicate: `monthiversary-job`, `account-deletion-worker`, `calendar-reminders-worker`, `delete-account`, `export-my-data`, `leave-couple`, `send-web-push`;
  - Site URL `https://www.uscouple.app`; mail dell'account da Resend (`noreply@uscouple.app`).
- **Web di produzione:** `www.uscouple.app` (e `us-a33.pages.dev`) con la build `us-rilascio-20261030-74`; `/invito`, `/.well-known/assetlinks.json` e privacy del 30/10 verificati.
- **Google Play:** 1.3.0 (434957) nel test interno (run 40984943639); promossa dal founder al test chiuso «Alpha», in revisione da Google insieme alla Sicurezza dei dati (posizione esatta per la mappa).
- **Token:** `SUPABASE_ACCESS_TOKEN` (environment `supabase-deploy`) rifatto il 30/10 per produzione e staging; scade dopo 90 giorni, circa il 28/01/2027.
- **Pulizia del 30/10:**
  - chiuse le PR #233–#242, già in `main` con #243;
  - archiviate 7 sessioni finite;
  - tolti 4 worktree puliti e 53 branch `claude/` già uniti (26 contenuti in `main`, 27 con la PR unita in squash e senza commit in più);
  - restano i worktree con modifiche non salvate e 8 branch `claude/` con PR aperta o lavoro non unito.

## Aggiornamento 28/10 — test chiuso su Google Play attivo

- **Su `main`:** #229 Accesso V1 (`1d52d47`, 26/10): registrazione con email e accesso con Google ([spec](missions/accesso-v1.md)).
- **Google Play:** 1.2.4 (429593), AAB dal run 40288520676 del 26/10.
  - test interno: disponibile dal 26/10, 08:57;
  - **test chiuso «Alpha»: disponibile per i tester dal 26/10, 13:51**, implementazione completa, 1 paese su 178. Release creata a mano dal founder nella Console.
- **Prossimo passo Store:** almeno 12 tester iscritti al test chiuso per 14 giorni di fila; solo dopo si può chiedere l'accesso alla produzione. Se i 12 tester ci sono dal 26/10, la richiesta è possibile dal 9/11 circa. Il numero dei tester iscritti non è verificato da qui.
- **Non verificato da qui:** il provider Google e la registrazione aperta nel progetto Supabase di produzione.
- **Pulizia del 28/10:** tolti 13 worktree già uniti a `main` e 91 branch locali uniti (il punto di arrivo di ognuno è in `main` o nella sua PR chiusa con merge). Restano i worktree con modifiche non salvate e i branch con lavoro non unito, tra cui `claude/payred-app-comparison-b2594e` («Il punto della settimana», congelato).

## Aggiornamento 26/10 — 1.2.x, Supabase Pro, verso il test chiuso

- **Su `main`:**
  - #224 Fluidità 2;
  - #225 accoglienza, widget «La domanda di oggi» e styles.css snellito;
  - #226–#228 notifiche: lettura fallita, avvio a freddo, codice di Google e «Attiva» in 5G completato da solo.
- **Google Play, test interno:** 1.2.0 (428759), 1.2.1 (428838), 1.2.2 (428862), 1.2.3 (428905).
- **Supabase:**
  - produzione nell'organizzazione Pro, con compute Micro e backup giornalieri;
  - staging spostato in un'organizzazione gratuita («US Staging»).
- **In branch:** Accesso V1, cioè registrazione con email aperta in produzione e accesso con Google ([spec](missions/accesso-v1.md)). Serve al test chiuso su Play, per cui la Console è in preparazione.
- **Notifiche in 5G:** sul telefono del founder il token di Google arriva con il Wi-Fi e non in 5G. Con la 1.2.3 il messaggio mostra il codice vero e US completa l'attivazione da solo appena la rete risponde. La causa del rifiuto in 5G non è ancora nota.

## Aggiornamento 25/10 — rilascio 1.1.0

- **Su `main`:** #223 (`d3e5c8f`): Contenuti 1.1, Fluidità 1, Il vostro anno, Compagni. Web di produzione pubblicato con la build `us-anno-compagni-20261025-28`.
- **Produzione Supabase, SQL applicato il 25/10** (Claude, con l'OK del founder): `20261022160549_content_1_1`, `20261022170733_year_recap_v1`, `20261022213000_companions_v1`. Controllo in sola lettura dopo: domande del giorno 182 → 364; Maudit tenuto per 2 coppie su 2; `get_companions_v1` e `get_couple_year_recap` solo per `authenticated`; `couple_companion_unlocks` chiusa con RLS; nessuna tabella del check-in.
- **Google Play:** 1.1.0 (428615) nel test interno, run 40207625190, caricata dal workflow dopo l'approvazione del founder sull'ambiente `play-deploy`.
- **Il punto della settimana:** congelato, solo su staging, sul branch `claude/payred-app-comparison-b2594e` (allineato a `main` il 25/10, build `us-staging-checkin-20261025-29`).
- **Prossima missione:** Fluidità 2 ([spec](missions/fluidita-2.md)).

## Aggiornamento 22/10 (le sezioni più sotto sono rimaste al 17/10)

- **Su `main` dal 17/10:** #190 eliminazione account, #196 Esci dalla coppia / Segnala / export, #194, #214–#222. Le righe più sotto che le danno come DRAFT sono superate.
- **Produzione:** il confronto in sola lettura del 22/10 mostra che lo schema S3.2 e le Edge `delete-account`, `account-deletion-worker`, `leave-couple`, `export-user-data` e `delete-moment` sono già in produzione, con `us-account-deletion-worker` attivo.
- **Staging (US-STAGING):** riportato al livello della produzione il 22/10, con le differenze documentate ([stato staging](store/US_STAGING_STATUS.md)). È l'ambiente di prova per le nuove funzioni.
- **Missione in corso:** check-in settimanale «Il punto della settimana» ([spec](missions/weekly-checkin-v1.md)), con l'eccezione D5 del 22/10.
- **Ruoli:** dal 22/10 Claude fa architettura, review e implementazione; Codex per ora non si usa.

## Governance (invariata)

- D1/D2/D3/D5 approvati; D4 (monetizzazione) da rivedere: niente prezzi, paywall o billing.
- Prodotto V1: Oggi, Noi, Ricordi, Gioca. Sintonia dentro Gioca, calendario unico in Noi, top bar completa solo su Oggi. Freeze D5 attivo.
- N3.7 global sizing resta congelato.

## Google Play — test interno (dal 16/10)

- Account sviluppatore «Moonee Lab» (personale); app `com.usapp.us` sul canale **test interno**. Firma app generata da Google + chiave di upload dedicata (secret `ANDROID_PLAY_UPLOAD_BUNDLE_B64`).
- Release: 1.0.0 (415497), 1.0.1 (415614), 1.0.2 (415655). Il `versionCode` Play è in minuti dal 2026-01-01 UTC (#209); gli APK interni installati a mano restano in secondi epoch.
- Il founder e Bea installano da Play. Il founder conferma che le notifiche reali funzionano sulla build Play.
- Nessuna release di produzione su Play. Test chiuso «Alpha» attivo dal 26/10 (vedi l'aggiornamento del 28/10).

## Produzione Supabase — applicato il 16/10

- **SQL** (founder, SQL Editor): `20261014180000_location_approximate_v1`, `20261014220000_content_1_0`, `20261014230000_us_1_0_locale_content_en`, `20261015000000_us_1_0_server_fixes`. `20261009100419_us_v3_oggi_looks_rewards` e `20261014210000_sintonia_event_xp_guard` erano già presenti. Controllo in sola lettura: tutte e sei `true`.
- **Edge** da `main` 21a7992 con il workflow manuale (#198): `send-web-push`, `game-v2-push`, `game-v2-push-worker`, `daily-question-push-worker`, `monthiversary-job`, `left-for-you-push-worker`, `widget-think-send`, `calendar-reminders-worker`, `delete-moment`.
- Piano **Free**, egress oltre quota (115% il 16/10); **nessun backup di produzione**. Misura dell'egress prevista 19–21/10.

## Merged su main dal 15/10 (web di produzione già pubblicato)

| PR | Cosa | Stato server / device |
|---|---|---|
| #203 | Docs al 15/10 | — |
| #204 | Suite completa su Windows: 0 fallimenti su 1998 | — |
| #198 | Deploy manuale delle Edge function da GitHub Actions | Usato il 16/10 per la produzione. |
| #205 | Egress: un URL firmato per foto, valido 24 h, riusato tra i riavvii | Solo client. Effetto sull'egress da misurare. |
| #206 | Widget Android nello stile «Due colori», anteprime senza nomi | Nelle build Play. |
| #207 → #208 | #207 (foto intera su sfondo sfocato) revertita; #208: foto di nuovo a schermo pieno, domanda lunga più piccola | Solo client. |
| #209 | `versionCode` Play in minuti dal 2026 | Usato per le release Play. |
| #210 | Oggi: la colonna in basso non esce più dallo schermo; il widget mostra «Inviato» | Solo client. |
| #211 | Notifiche Android che dicono cosa è successo: tipo `k` in allow-list nel pacchetto FCM, testo scritto dal telefono ([decisione 16/10](DECISIONS.md)) | Edge pubblicate il 16/10; notifiche reali confermate dal founder sulla build Play. iOS/APNs non provato. |

Fino al 15/10: #187 FCM con owner gate, #189 registrazione solo STAGING, #195 posizione approssimata, #197 guardia XP Sintonia, #199 contenuti 1.0 e lingua, #200–#202 redesign. Il loro SQL/Edge è ora in produzione (sopra).

## Staging (US-STAGING)

- #190 + #196: migrazioni e function applicate su staging. Testati: eliminazione account (il partner conserva i contenuti senza autore); il partner può eliminare ricordi/foto senza autore (fix sul branch di #190); layout di Segnala (fix su #196). Non ancora confermati: limite di frequenza delle segnalazioni, export dati. Da fare: test 5 (si elimina l'ultimo membro), 9 (pagina pubblica di eliminazione), 6 (esci dalla coppia).
- Il branch QA temporaneo `claude/qa-store-lifecycle` costruisce l'anteprima `us-staging-s31`: **mai fare merge**.
- Dettagli: [stato staging](store/US_STAGING_STATUS.md). Mai `db push` verso staging.

## PR e issue aperte

(Elenco del 17/10, non riverificato su GitHub il 27/11.)

- #190 eliminazione account, #196 Esci dalla coppia / Segnala / export e #194 bozze Play: **su `main` dal 17/10**, schema ed Edge in produzione (sezione del 22/10).
- [#180](https://github.com/LetHerCome/US/pull/180) DRAFT — S2 settimana condivisa in Gioca; SQL solo su STAGING.
- [#144](https://github.com/LetHerCome/US/pull/144) e [#67](https://github.com/LetHerCome/US/pull/67) ferme — da chiudere o riprendere.
- Issue [#181](https://github.com/LetHerCome/US/issues/181) (notifiche) e [#183](https://github.com/LetHerCome/US/issues/183) (eliminazione account).

## Gate Store ancora aperti ([Quality Gates](store/US_STORE_1_0_QUALITY_GATES.md))

Aggiornati il 27/11 (il resto della sezione è del 17/10):

- Registrazione pubblica **aperta** dal 26/10 con Accesso V1, #229 (`PRODUCTION_SIGNUP_RELEASED = true` in `public-auth.js:22`); mail dell'account da Resend (`noreply@uscouple.app`) dal 30/10.
- Dominio `www.uscouple.app` (principale) e `uscouple.app` dal 30/10, `us-a33.pages.dev` resta come alias. Privacy e Termini su `www.uscouple.app/privacy` e `/termini` (IT ed EN), da far rivedere a un consulente (D-10).
- #190/#196: su `main` e in produzione dal 17/10 (vedi sopra).
- Supabase di produzione su piano Pro con un backup al giorno, senza PITR (dal 26/10).
- Play: test chiuso «Alpha» dal 26/10, Sicurezza dei dati da tenere allineata a ogni AAB. iOS: TestFlight dal 14/11; APNs configurato in produzione il 14/11; accesso e notifiche su iPhone da provare con Bea (non verificato da qui).

**Working plan:** [Carta Store](store/US_STORE_1_0_CHARTER.md) · [Baseline](store/US_STORE_1_0_BASELINE.md) · [Execution](store/US_STORE_1_0_EXECUTION.md) · [Quality Gates](store/US_STORE_1_0_QUALITY_GATES.md).

## Historical snapshot (2026-10-15, superseded)

- Main `ac553ad` (#202). Migrazioni di V3, #195, #197, #199 non confermate in produzione; `send-web-push` di produzione v14; nessun AAB su Play; `npm test` su Windows si bloccava (risolto da #204).

## Historical snapshot (2026-10-10, superseded)

- Main `0682a9b` con Store S1-A (#179: widget V2 + Premium Motion). #167–#170 chiuse come superate.
- #187 era DRAFT; S2 #180 DRAFT con SQL solo su STAGING; in produzione nessuna RPC S2.
- US-STAGING raggiunge la parità di schema e passa lo smoke sintetico multi-coppia ([evidenza](store/US_STAGING_STATUS.md)).
- Suite completa: circa 40 fallimenti di base da classificare.

## Historical operating snapshot (2026-10-04, superseded for current status)

**Snapshot:** 2026-10-04  
**Production main at snapshot:** `33aef370837f152ba9d338745fdd4ec1fe5b0c58`

The Gioca plan below (Arcade, 5 sessions/week) is suspended by the D5 freeze of 2026-10-10.

### Foundation

**US 2.0 backend foundation: COMPLETE.**

Closed and merged:
- F2A.1 production capture;
- F2A.2 migration baseline;
- F2C Edge/Cron source of truth;
- Security/RLS hardening;
- F2A.3 retention/operations.

Operational retention and Left-for-You cleanup are active. Product work is the priority.

### Live product

Primary navigation:
- Oggi
- Noi
- Ricordi
- Gioca

Important live capabilities:
- email + password login;
- Oggi hero, Daily Question, calendar insight, Ti penso and Lasciato per te;
- Noi with Sintonia, Ritmo, rewards/unlocks, Quest, Calendar and Events;
- Ricordi with Moments/albums, Conservati, chapters and contextual Rivivi;
- Gioca Game V2 with Per voi, Swipe, six game families, sealed rounds/reveal and weekly custom question;
- calendar month/week, start/end time and quick presets;
- Stories and archive;
- Web Push (Native Notifications V1 — FCM/APNs through the same dispatcher — is a review candidate, not live: needs Firebase/APNs configuration and the rollout in `docs/native/NATIVE_NOTIFICATIONS_V1_ROLLOUT.md`);
- PWA + existing Capacitor/native support.

### Product focus at that time: Gioca

Decided next work:
1. Live Game Foundation + Pulse V1.
2. Then Stack Together.
3. Then Relay.
4. Then Duo Maze once the live layer is proven.
5. Separately: move questionnaire/game weekly allowance from 3 to 5.
6. Weekly content refresh and larger Gioca catalog.
7. Redesign “Crea domanda” to be obvious: write → seal → partner discovers it while playing.

Arcade does not consume the questionnaire Game V2 weekly allowance in the first live-games mission.

### Secondary follow-ups

- password recovery/change-password UX;
- Rivivi resurfacing beyond anniversary-only cases;
- simplify Noi/Sintonia presentation;
- absorb or retire the hidden Da vivere surface;
- frontend/CSS consolidation without redesign;
- future productization: remove hardcoded couple-specific assumptions and add onboarding.
