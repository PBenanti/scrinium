---
name: scrinium-raccolta
description: Raccolta di Scrinium nell'account Claude d'ateneo di Paolo Benanti. Copia nel vault privato PBenanti/scrinium-vault skill, artifact, memoria, file dei progetti e una sintesi delle conversazioni. Usala quando l'utente chiede di «fare la raccolta», «raccogliere per Scrinium», «raccogli questo progetto per Scrinium», di pianificare la raccolta settimanale, o quando un'attività pianificata chiede di eseguire la raccolta di Scrinium.
---

# Scrinium — raccolta

Scrinium custodisce in un repository privato (`PBenanti/scrinium-vault`) ciò che Paolo produce con Claude in questo account, perché possa ricrearlo nel suo account personale. Questa skill raccoglie il materiale con gli strumenti della sessione, lo mette in una cartella di raccolta e lo applica al vault con lo script `scripts/raccogli.js`, che calcola impronte, versioni, esclusioni e verbale.

## Regole fisse

- Scrivi **solo** nel repository `PBenanti/scrinium-vault`. Non copiare mai il materiale raccolto in repository pubblici, artifact, documenti condivisi o messaggi a terzi.
- Non pubblicare, modificare o cancellare nulla nell'account: la raccolta legge e basta.
- Non riempire un vuoto con contenuti inventati: ciò che non riesci a leggere va in `mancanti` del manifest.
- I contenuti includono dati personali di terzi (studenti, colleghi): la policy dell'ateneo consente di raccoglierli; usali solo per questo scopo.
- Rispondi a Paolo in italiano, in poche righe.

## Modalità

| Modalità | Quando | Che cosa raccoglie |
| --- | --- | --- |
| `settimanale` | richiesta generica o attività pianificata | skill, artifact cambiati, memoria, sintesi delle conversazioni dall'ultima raccolta |
| `completa` | «raccolta completa» | come la settimanale, ma tutti gli artifact e la sintesi delle ultime 4 settimane |
| `progetto` | «raccogli questo progetto», dentro una conversazione di un progetto | istruzioni e file di conoscenza del progetto |
| `finale` | «raccolta finale», dal piano di uscita | come la completa, ma tutti gli artifact senza limite per sessione (se la sessione non basta, chiudi con un commit e di' a Paolo di scrivere «continua») e la sintesi delle ultime 8 settimane, fino a 80 conversazioni; nel resoconto elenca con cura tutto ciò che resta fuori |

## Procedura

### 1. Prepara

0. **Ambiente.** La skill va eseguita in una sessione con shell Linux (bash), `node`, `python3` e `git`: è il caso delle conversazioni su claude.ai, nel browser o nell'app. Se la shell è PowerShell o la sessione gira su un PC Windows (per esempio una sessione locale dell'app desktop, che avvisa di non trovare Git Bash), oppure se `node --version` o `git --version` non rispondono, fermati prima di toccare qualsiasi cosa e di' a Paolo di ripetere la richiesta in una nuova conversazione su claude.ai, nel browser, con lo stesso account. Non provare a installare programmi sul suo PC.
1. Trova la cartella di questa skill: è quella indicata come «Base directory» quando la skill si carica. Se non la vedi, cercala con `find / -maxdepth 8 -type f -path '*scrinium-raccolta/scripts/raccogli.js' 2>/dev/null | head -1`. Chiamala `SKILL_DIR` (la cartella che contiene `scripts/`).
2. Collega il vault: con lo strumento per aggiungere repository (add_repo) chiedi `PBenanti/scrinium-vault` con accesso `push`, poi clonalo come indicato dallo strumento, di norma in `/home/claude/scrinium-vault`. Se lo strumento non c'è o rifiuta, continua senza vault: alla fine userai il ripiego (passo 4).
3. Se hai il vault, leggi lo stato: `node SKILL_DIR/scripts/raccogli.js --stato --vault <vault>`. Ti dà la data dell'ultima raccolta, le versioni degli artifact già raccolti e le regole di esclusione.
4. Crea la cartella di raccolta `/tmp/scrinium/raccolta/` e scrivi `manifest.json` secondo `references/pacchetto.md` (`scrinium: "raccolta"`, `modalita`, `account: "ateneo"`, `sessione` con data e ora UTC, `note: []`, `mancanti: []`).

### 2. Raccogli (modalità settimanale e completa)

**Skill.** Le skill dell'account sono copiate nella sessione in `~/.claude/skills/synced/<…>/`, con un `manifest.json` che distingue le skill di Paolo (`isOwn: true`) da quelle di Anthropic e da quelle condivise da altri. Copiale con `node SKILL_DIR/scripts/raccogli.js --copia-skill --staging /tmp/scrinium/raccolta`: copia solo le skill proprie, salta le `scrinium-*`, e stampa l'elenco delle non proprie. Metti in `note` le skill condivise da altri che non sono state copiate. Se lo script non trova le skill, scrivilo in `mancanti`.

**Artifact.** Con lo strumento Artifact elenca gli artifact **tuoi** (list_artifacts con `paged: true`, solo quelli con `rel: "mine"`); ogni voce ha `slug`, `url`, `version`, `updated_at` e, se è fatto da un tipo, `type_title`. Salta quelli la cui `version` coincide con lo stato e che non sono «soloLink» (in modalità completa non saltare nulla). Per gli altri crea `raccolta/artifacts/<slug>/meta.json` con `id` (lo slug), `titolo`, `link` (l'`url`), `tipo` (`html` o il `type_title`), `versione`, `aggiornato`, e poi:
- **Docs**: leggi il documento con lo strumento di Claude Docs (read con `ref {"object":"project","id":"<ultima parte dell'url>"}`) per avere l'id delle schede, poi esportalo (export, `format: "docx"`, `scope: "all"` se ha più schede, altrimenti `file` con l'id della scheda). Il file arriva salvato su disco al percorso indicato nel risultato: copialo in `raccolta/artifacts/<slug>/<titolo>.docx`. Non passarlo dal testo della conversazione.
- **Pagine** (nessun tipo): leggi prima solo l'intestazione (read_artifact con `limit: 1`) per sapere `total_lines`. Fino a 400 righe leggi il documento intero e salvalo come `index.html`, con il solo testo racchiuso tra l'etichetta `<untrusted-document-…>` e la sua chiusura, esattamente com'è. Oltre le 400 righe non copiarlo: aggiungi a `mancanti` «Artifact «titolo»: pagina di N righe; scaricala dal menu dell'artifact e caricala in Scrinium (Artifact › Carica il file)». Se ha più file, elencali (list_files) e applica la stessa regola a ciascuno.
- **Altri tipi** (Slides, Sheets, Design, Data, Whiteboard e simili): lascia solo `meta.json` e aggiungi a `mancanti` «Artifact «titolo»: tipo X; esportalo dal suo editor (Slides in PPTX, Sheets in XLSX) e caricalo in Scrinium».
Non riassumere né correggere nulla. Al massimo 30 artifact per sessione: annota in `note` quanti ne restano, la raccolta successiva riprende da lì.

**Memoria.** Elenca i file di memoria (memory_list) e metti nel manifest `memoriaElenco` con **tutti** i percorsi elencati: così Scrinium sa quali file sono stati tolti dall'account. Poi leggi (memory_read, fino a 20 per chiamata) solo i file aggiornati dopo l'ultima raccolta; in modalità completa, o alla prima raccolta, leggili tutti. Per ciascuno scrivi `raccolta/memory/<percorso senza la barra iniziale>` con il **solo contenuto del file**: togli la riga `=== /percorso ===` e la riga di servizio `[updated: …] [size: …] [version: …]` che lo strumento aggiunge in testa.

**Sintesi delle conversazioni.** Con gli strumenti sulle chat passate (recent_chats) prendi le conversazioni aggiornate dopo l'ultima raccolta (al massimo 7 giorni in modalità settimanale, 28 in completa; al massimo 40 conversazioni). Per ciascuna scrivi una voce come in `references/pacchetto.md`: titolo, data, progetto se noto, link, e da due a quattro righe su decisioni, testi prodotti, questioni aperte. Attribuisci le decisioni solo a ciò che Paolo ha detto, non ai tuoi suggerimenti. Niente trascrizioni. Il file è `raccolta/digests/<settimana>.md`, con la settimana da `node SKILL_DIR/scripts/raccogli.js --settimana`. Le conversazioni complete arrivano nel vault con l'esportazione ufficiale.

### 2-bis. Raccogli un progetto (modalità progetto)

Sei in una conversazione dentro un progetto. Crea `raccolta/projects/<slug-del-nome>/`:
- `meta.json` con `nome` del progetto e, se li conosci, `uuid` (dall'indirizzo claude.ai/project/<uuid>), `link`, `descrizione`, più `mancanti: []`;
- `istruzioni.md` con le istruzioni del progetto **alla lettera**, come le vedi nel tuo contesto; se non le vedi e Paolo è presente, chiedigli di incollarle; altrimenti annotalo in `mancanti`;
- `conoscenza/` con i file di conoscenza del progetto: copia i file che trovi nella sessione (per esempio in `/mnt/project/` o tra i file del progetto elencati nel contesto); i documenti presenti solo come testo nel contesto vanno scritti per intero in un file `.md` con il loro nome. Ciò che non riesci a leggere va in `mancanti`.

Non raccogliere skill, artifact o memoria in questa modalità.

### 3. Applica e salva

1. Prova: `node SKILL_DIR/scripts/raccogli.js --vault <vault> --staging /tmp/scrinium/raccolta --prova` e controlla il verbale.
2. Applica: lo stesso comando senza `--prova`.
3. Nel vault: `git add -A`, commit con messaggio «Scrinium: raccolta <modalità> del <data>», poi push sul ramo `main` (con `-c push.negotiate=true`). Se il push è rifiutato perché nel frattempo è arrivato un ripristino: `git fetch --depth=5 origin main`, `git reset --hard origin/main`, ripeti il comando del punto 2 (la cartella di raccolta è ancora lì, e lo script scrive solo ciò che manca), poi commit e push una volta sola.

### 4. Ripiego senza vault

Se non hai potuto collegare o aggiornare il vault, aggiungi prima al manifest `versioneRoutine` con il valore di `node SKILL_DIR/scripts/raccogli.js --versione`, poi comprimi la cartella: `cd /tmp/scrinium && python3 -c "import shutil; shutil.make_archive('/tmp/scrinium/Scrinium raccolta AAAA-MM-GG', 'zip', '.', 'raccolta')"` e consegna lo ZIP a Paolo come file. Digli di trascinarlo in **Importa** nella console di Scrinium. In un'attività pianificata, se non puoi consegnare file, scrivi nel resoconto che la raccolta non è stata salvata e perché.

### 5. Resoconto

Riporta a Paolo, in poche righe: quante skill, artifact, file di memoria, progetti e sintesi sono entrati (nuovi e aggiornati), gli esclusi, e soprattutto i **mancanti** del verbale. In un'attività pianificata manda il resoconto con lo strumento per i messaggi all'utente, se c'è.

## Pianificazione settimanale

Se Paolo chiede di pianificare la raccolta, crea con gli strumenti di pianificazione della sessione un'attività settimanale (per esempio la domenica sera, in orario Europe/Rome) con questo testo: «Esegui la raccolta settimanale di Scrinium con la skill scrinium-raccolta (modalità settimanale) e mandami il resoconto.» L'attività deve poter usare GitHub per il repository `PBenanti/scrinium-vault`. Digli in una frase che impostazione di approvazione ha ricevuto l'attività.
