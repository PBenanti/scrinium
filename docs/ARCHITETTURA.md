# Architettura di Scrinium

Il progetto completo è descritto in [SPEC.md](../SPEC.md). Qui la struttura del codice (fasi 1–4).

## File

| File | Ruolo |
| --- | --- |
| `core.js` | Nucleo senza dipendenze dal browser: lettura dell'esportazione di claude.ai, Markdown delle conversazioni, ledger, piano delle scritture, skill, pacchetto e dossier dei progetti, ricerca, cronologia, confronto riga per riga, resoconto di uscita, Markdown → HTML. Gira anche in Node per le prove |
| `store.js` | Accesso al vault: cartella locale (File System Access API) o repository GitHub (API REST, un commit per importazione); archivio del browser (IndexedDB) per impostazioni e copia locale del testo |
| `app.js` | Interfaccia: Quadro, Raccolta, Importa, Conversazioni, Progetti con «Ricrea», Skill, Artifact, Memoria, Esclusioni, Impostazioni, Guida |
| `routines/scrinium-ripristino/` | La skill di ripristino per l'account personale: `SKILL.md` e `scripts/ripristina.js` (`--piano`, `--verifica-skill`, `--pacchetto-skill`, `--segna`), con la sua copia di `core.js` |
| `routines/scrinium-raccolta/` | La skill di raccolta: `SKILL.md` (procedura per Claude), `scripts/raccogli.js` (applica un pacchetto di raccolta a un clone del vault), `scripts/core.js` (copia identica del nucleo, controllata dalle prove), `references/pacchetto.md` (formato del pacchetto) |
| `laboratorio.js` | Fase 4: banco di prova (motori LM Studio e API di Anthropic), libreria, ponte con Obsidian; usa gli strumenti che `app.js` espone in `window.Scrinium.ui` |
| `strumenti.js` | Fase 5: ricerca unica, cronologia dalle sintesi, officina delle skill con confronto riga per riga (algoritmo di Myers nel nucleo), piano di uscita |
| `style.css` | Sistema visivo: variabili di colore per il tema chiaro e scuro, scala tipografica, componenti; gli stati hanno una classe `st-<stato>` (segnatura) e `b-<stato>` (barra del Quadro) |
| `docs/MANUALE.md`, `docs/img/` | La guida, letta anche dall'app: ogni «## » è una sezione; `<!-- vista: x -->` la collega alla vista x (ancora e pulsante «Apri»), `<!-- gruppo: Nome -->` apre un gruppo dell'indice. Le figure sono `![didascalia](img/nome.webp)`; `img/dimensioni.txt` ne dà le misure, perché la pagina riservi lo spazio prima che si carichino |
| `scripts/vault-dimostrativo.js`, `scripts/vault-in-memoria.js`, `scripts/schermate.py` | Le schermate della guida: un vault con dati inventati, un vault in memoria che lo serve all'app, lo script Playwright che apre ogni vista e salva le figure. `python3 scripts/schermate.py` le rigenera tutte |
| `sw.js` | Service worker «prima la rete»: l'app installata si aggiorna da sola e funziona senza rete |
| `scripts/guardia.js` | Controllo in CI: nessun dato del vault nel repository pubblico |
| `test/` | Prove del nucleo su un'esportazione sintetica |

Nessuna fase di build, nessun pacchetto npm in esecuzione: file statici serviti da GitHub Pages, come Socius.

## Flusso di un'importazione

1. I file trascinati vengono letti nel browser; gli ZIP con JSZip.
2. `core.planExportImport` o `core.planSkillImport` calcolano, su una copia del ledger, l'elenco delle scritture e un riepilogo. Nulla è ancora scritto.
3. Alla conferma, `store.commit` esegue le scritture: nella cartella, file per file; su GitHub, alberi a blocchi e un solo commit.
4. Il ledger aggiornato diventa quello corrente solo se la scrittura riesce.

## Flusso di una raccolta

1. Nell'account d'ateneo Claude, seguendo `SKILL.md`, mette il materiale in una cartella di raccolta (`manifest.json`, `skills/`, `artifacts/`, `memory/`, `projects/`, `digests/`). Le skill le copia `raccogli.js --copia-skill`, che legge il manifest delle skill sincronizzate e prende solo quelle con `isOwn`.
2. `raccogli.js` legge ledger, esclusioni e indice dei progetti dal clone del vault e chiama `core.planHarvest`, la stessa funzione che la console usa per i pacchetti ZIP.
3. Le scritture vanno nel clone; Claude fa commit e push. Senza GitHub, la cartella diventa uno ZIP da importare nella console.

I progetti hanno due impronte: `hashExport` (dall'esportazione) e `hashRaccolta` (dalla raccolta dentro il progetto). L'impronta complessiva le unisce, così una nuova esportazione non annulla ciò che la raccolta ha aggiunto e i due canali non si contraddicono.

## Flusso di un ripristino

1. `ripristina.js --verifica-skill` legge le skill proprie installate nell'account personale (copia sincronizzata, `isOwn`) e le confronta con il vault: identiche → `allineato`; uguali alla versione portata ma più vecchie del vault → restano `da-aggiornare`; diverse da entrambe → `divergente` (`hashPersonal`).
2. `core.restorePlan` divide ciò che resta: skill, artifact con contenuto (`pagina`, `docx`, `file`), artifact manuali, memoria, progetti.
3. Claude porta ogni elemento con gli strumenti dell'account e lo registra con `ripristina.js --segna` (che chiama `core.markRestored`), poi fa commit del solo `ledger.json`.

Raccolta e ripristino scrivono lo stesso `ledger.json` da due account: il ripristino non tocca i campi in testa al file (`aggiornato`, `importazioni`), così Git unisce di norma i due commit; se il push è rifiutato, la skill riparte dal ledger aggiornato e ripete le marcature.

## Il vault

```
ledger.json            stato di ogni elemento (hash raccolto, hash ripristinato, stato)
chats/index.json       indice delle conversazioni
chats/normalized/AAAA/ una conversazione per file, Markdown con intestazione
chats/exports/DATA/    file JSON originali dell'esportazione (facoltativi)
projects/index.json    indice dei progetti
projects/<nome>/       progetto.md, istruzioni.md, conoscenza.md, conoscenza/, memoria.md
skills/<nome>/         cartella completa della skill e .scrinium.json con le versioni
artifacts/<nome>/      file dell'artifact (index.html, .docx, …) e .scrinium.json
memory/export/         memoria dell'account dall'esportazione
memory/account/        file di memoria raccolti
chats/digests/         sintesi settimanali delle conversazioni
harvests/              verbali delle raccolte
banco/<skill>/casi/    casi di prova (Markdown con intestazione)
banco/<skill>/esiti/   esiti, con versione della skill, motore e indicatori
libreria/              prompt e istruzioni
exclusions.yaml        regole di esclusione
```

## Versioni delle skill negli account

`raccogli.js` e `ripristina.js` scrivono in `ledger.routine.raccolta` e `ledger.routine.ripristino` la versione del nucleo che portano con sé (`core.VERSION`) e la data. `core.routineWarnings` confronta queste versioni con quella dell'app: il Quadro avvisa quando una skill è più vecchia, o quando ha lavorato senza indicare la versione (skill precedenti alla 0.4.0).

## Identificativi nel ledger

`chat:<uuid>`, `project:<uuid>` (o `project:nome-<slug>` se raccolto senza uuid), `skill:<cartella>`, `artifact:<uuid>`, `memory:account` (esportazione), `memory:<percorso>` (raccolta), `digest:<file>`.

Lo stato si calcola dalle impronte: `nuovo` (mai ripristinato), `manuale` (richiede un passaggio a mano), `allineato` (hash ripristinato = hash raccolto), `da-aggiornare`, `divergente` (fase 3), `escluso`, `rimosso`.

## Versioni precedenti di una skill

Con il vault su GitHub l'officina legge la cronologia della cartella della skill (`GET /commits?path=`), l'albero di un commit e i blob: `history`, `filesAt` e `readBlob` in `store.js`. Con il vault in una cartella questi metodi non ci sono e il confronto si limita a vault, bozza e versione caricata. Una versione salvata dall'officina entra nel ledger con origine `officina` e la marca `ateneoIndietro`: la raccolta non la sovrascrive con la versione più vecchia ancora installata nell'account d'ateneo (`noRegress`), e la marca cade quando l'account d'ateneo ha la stessa versione.

## Prove

```
node scripts/guardia.js
for f in test/*.test.js; do node "$f"; done
```

Le copie `routines/*/scripts/core.js` devono restare identiche a `core.js`: dopo ogni modifica del nucleo, `for d in routines/*/scripts; do cp core.js $d/core.js; done` (le prove lo verificano). Le skill già installate negli account vanno ricaricate solo quando si alza `ROUTINE_MIN` nel nucleo: è la versione minima che l'app chiede alle skill, distinta da `VERSION`, così un aggiornamento della sola interfaccia non obbliga a ricaricarle.

Il formato dell'esportazione è ricostruito da fonti pubbliche e il parser è tollerante alle varianti. Va confermato su un'esportazione reale: le prove usano `test/fixture.js`, da aggiornare con la forma vera (anonimizzata) appena disponibile.
