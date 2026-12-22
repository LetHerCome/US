# Censimento bug, 22/12/2026 (Opus 5.6)

**Base:** staging `ffb8f12a` (1.7.2, PR fino alla #389). **Nessun codice toccato.**
**Totale: 16** — 4 gravi, 4 medi, 8 piccoli. Tutti visti a schermo; la causa è indicata dove l'ho trovata nel codice.

**Stato al 22/12/2026, sera:** corretti sul ramo `claude/opus-app-review-b4f5f8` tutti e 16; il 3 e il 12 con la tavola «US · Il primo giorno (1.7.2)», approvata da Francesco. L'1 è provato con un finto telefono Android e iPhone, non ancora su quelli veri. Trovato dopo: «Più tardi» crea un avatar a caso, anche nel genere (`avatar-editor.js`): corretto col 3.

## Gravi: da chiudere prima dell'uscita pubblica

| # | Cosa succede | Dove |
|---|---|---|
| 1 | **Ora, segnale e batteria invisibili in modalità Giorno.** Icone bianche su crema in Noi, Ricordi, Gioca e Profilo; scorrendo, l'ora si mescola ai titoli. Visto su Android. iPhone ha la stessa impostazione, non provato. | `capacitor.config.json:16` (`SystemBars.style: "DARK"` fisso, nessun codice lo cambia); `ios/App/App/Info.plist:119` |
| 2 | **Oggi senza foto, in Giorno, ha una macchia grigia su crema.** È la prima schermata di ogni coppia nuova. Si vede anche per qualche secondo a ogni apertura, finché la foto non arriva. | `dc-oggi.css:28` e `:35`: le ombre pensate per la foto restano anche con `#homeHero.is-empty` |
| 3 | **L'avatar di partenza dipende da chi crea la coppia, non da chi è.** Chi crea ha il viso da ragazzo, chi entra col codice i capelli lunghi. Se lei installa per prima e non tocca l'editor, «Ora siete in due» mostra lei da ragazzo e lui da ragazza. Sbagliato anche per le coppie dello stesso sesso. | `personaggi.js:259` (`AVATAR_START` per ruolo); ruolo fisso in `20261007201842_mc2_couple_invites.sql:119` |
| 4 | **Promessa che i piani di Plus smentiscono.** Il foglio dice «Quello che usate oggi resta gratis, per sempre»; con la vendita arrivano 40 foto per coppia e 10 invii al mese con foto, voce, video o musica, oggi senza limite, e il colore passa a Plus. Non è un errore di codice: va deciso prima che la frase arrivi al pubblico. | `plus.js:112`, `:264`, `:498`; `plus_quote_nuove` riga 23; `DECISIONS.md:337`, `:491`, `:758-759` |

## Medi

| # | Cosa succede | Dove |
|---|---|---|
| 5 | Ricordi dice **«Nessun ricordo» mentre sta caricando**, sopra i riquadri vuoti. Poi diventa «3 ricordi». Per un attimo sembra di aver perso tutto. | `moments-albums.js:1235` conta le schede già disegnate |
| 6 | In inglese, Oggi scrive **«Tomorrow · Mesiversario ♡»**. La traduzione esiste, ma il titolo è bloccato. | `index.html:1014` (`translate="no"`), `app.js:2485` |
| 7 | **«Avvisatemi quando arriva» si legge male:** bianco su lilla, contrasto 2,26 (il minimo è 4,5; 3 per i testi grandi). | foglio US Plus, modalità Giorno |
| 8 | Nell'intro, dopo «Attiva la posizione», il messaggio **«Distanza attiva ♡» copre «Scorri tra le schede»**. | `intro.js:403` |

## Piccoli

| # | Cosa succede | Dove |
|---|---|---|
| 9 | Nel foglio US Plus i capelli dell'avatar coprono «US PLUS · IN ARRIVO». | `plus.css:19-21` |
| 10 | Lo stesso foglio ripete due volte la frase del punto 4. | `plus.js:112` e `:264` |
| 11 | Con una data impossibile (31 febbraio) l'errore parla del **nome**, che in quella schermata non c'è. | `onboarding.js:165` |
| 12 | «Chi sei in US?» e l'intro chiedono due volte avatar e colore, e gli stessi colori hanno tinte diverse. | `onboarding.js:781`, `intro.js` (passo `crea`) |
| 13 | La stella decorativa finisce sotto la ricerca di Ricordi e sulle frecce del calendario: sembra un errore. | `due-colori.css:49` |
| 14 | Guardaroba: le schede «Niente», «Cappello», «Fiocco» sono vuote per metà. | `struttura.css:160`, causa da cercare |
| 15 | Dal computer, Esc non chiude «Come stai». Il tasto Indietro di Android funziona. | foglio `usStatusSheet` |
| 16 | A chi ha già Plus, «Le domande dei giorni passati» mostra ancora «con US Plus» e l'etichetta PLUS. | foglio della domanda di oggi |

## Come ho provato

- App in Chromium col finto Supabase: 390×844 e 360×640, Giorno, inglese, coppia nuova coi ruoli veri del server, persona in attesa del partner. Notte: solo Il vostro angolo.
- Emulatore Android con l'APK di staging del 20/12 (`profilo4`), account di prova, caratteri al 130%. Quell'APK è poco più vecchio di `ffb8f12a`; la causa del punto 1 c'è ancora nel codice di oggi.
- Riletto il codice cambiato dopo la #385: nessun bug nuovo trovato lì. La CI di staging risulta verde; la suite non l'ho rilanciata.

**Non provato:** iPhone, registrazione vera con email, Google o Apple, notifiche, Play Us e Trovami con due telefoni, acquisti, widget, una partita di Gioca fino alla fine.

## Immagini

- [Oggi senza foto](oggi-senza-foto.png) (2)
- [Mira e Luca con gli avatar scambiati](avatar-scambiati.png) (3)
- [Barra di stato invisibile](barra-di-stato.png) (1)
