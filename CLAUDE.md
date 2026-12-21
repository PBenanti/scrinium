# Scrinium — istruzioni per Claude

- Il progetto è descritto in `SPEC.md`; la struttura del codice in `docs/ARCHITETTURA.md`. Leggili prima di cambiare qualcosa.
- Lingua: interfaccia, commenti, messaggi di commit e documentazione in italiano.
- Nessuna fase di build: file statici, script classici del browser, `core.js` deve restare eseguibile in Node (niente DOM).
- Questo repository è pubblico: non aggiungere mai dati del vault, esportazioni, ZIP o file con contenuti reali. `node scripts/guardia.js` deve passare.
- Prove: `for f in test/*.test.js; do node "$f"; done`. Ogni cambiamento del nucleo va accompagnato da una prova.
- Dopo ogni modifica di `core.js`: `for d in routines/*/scripts; do cp core.js $d/core.js; done` (le prove controllano che le copie siano identiche).
- Ogni modifica che tocca i file dell'app aggiorna `CACHE` in `sw.js` (scrinium-vN) e, se cambia il comportamento, `docs/MANUALE.md`.
- Ogni azione che pubblica, sovrascrive o cancella qualcosa in un account Claude o nel vault richiede la conferma dell'utente nell'interfaccia.
- Sviluppo per fasi, una pull request per fase, unione solo dopo l'approvazione dell'autore.
- Licenza PolyForm Noncommercial 1.0.0: intestazione di copyright in ogni file sorgente, come negli esistenti.
