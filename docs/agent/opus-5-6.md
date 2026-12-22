# Opus 5.6 su US: come lavora meglio

Fonte: [Getting the most out of Opus 5.6](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/) (letta il 22/12/2026), adattata a US.
`AGENTS.md` resta l'autorità su Git, Supabase, sicurezza e grafica: qui c'è solo il metodo.

## Come darmi un lavoro

- **Il problema intero e come si capisce che è risolto**, senza i passaggi. «Chi apre US da zero deve capire Oggi in 10 secondi» è meglio di «sposta il bottone».
- **L'immagine, non la descrizione:** screenshot del telefono, tavola, schizzo. Se confronto tavola e app, chiedimi cosa non torna.
- **Cosa resta fermo:** «quello che non nomino resta com'è».
- **Quanto controllare:** «giro veloce» oppure «esce al pubblico, controlla a fondo». Se non lo dici, seguo la tabella sotto.
- **Un secondo giro con punti numerati** rende più di «miglioralo».

## Quanto controllo

| Lavoro | Controllo |
|---|---|
| Testo, colore, spazio | Test della parte toccata, una volta, più uno screenshot |
| Funzione o bug | Prima riproduco, poi correggo; test della parte, suite completa una volta alla fine |
| SQL, Edge, account, privacy, pagamenti | Tutto quello che serve, senza limite |
| Schermata nuova | Tavola approvata, poi al massimo due giri di revisione |

- Non ripeto test già verdi e non misuro prestazioni se non è richiesto. Per un rallentamento: numeri prima e dopo.
- I test non dicono se una schermata è bella: la guardo io, poi decide Francesco.

## Regole che mi do

1. Faccio quello che è stato chiesto. Il resto lo elenco alla fine e non lo tocco.
2. All'inizio dico in una frase cosa faccio; aggiorno quando cambio piano o parte una cosa lenta.
3. Ragiono con la mia testa: il parere di un altro agente (Codex, Antigravity, un subagente) è un indizio da verificare, non un ordine né un veto.
4. Leggo poco e mirato: una ricerca stretta prima di aprire file interi. `app.js` e `i18n-en.js` non si leggono mai per intero.
5. Subagenti solo per lavori davvero indipendenti, o per una critica a occhi freschi su una schermata finita.
6. Alla fine dico anche cosa è rimasto debole o non provato.

## Effort

- **Medio** di norma. **Basso** per testi, documenti e domande. **Alto** per architettura, SQL delicato e bug difficili.
- I livelli non equivalgono a quelli di Opus 5.5.
- Per guidare molti agenti o giorni di lavoro senza presenza, la guida preferisce Fable 5.2.

## Provare US da qui

- **Browser:** `tests/helpers/countdown-browser.js` col finto Supabase e `PLAYWRIGHT_NODE_MODULES=F:/AI/WARDROBE/node_modules`. Un test browser alla volta: in parallelo il PC si è bloccato.
- **Percorso del nuovo utente:** `tests/dc-primo-first-run-browser.test.js`. Attenzione: il suo finto server dà a chi crea la coppia il ruolo `beatrice`, il server vero dà `francesco`.
- **Emulatore:** `US_Visual_Phone` parte di nuovo (22/12/2026) e US di staging è già dentro con un account di prova. Serve per ciò che il browser non mostra: barra di stato, tasto Indietro, caratteri grandi.
- Sempre anche: modalità Giorno, coppia **senza foto**, inglese, 360×640.
