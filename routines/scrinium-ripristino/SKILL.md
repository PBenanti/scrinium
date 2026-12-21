---
name: scrinium-ripristino
description: Ripristino di Scrinium nell'account Claude personale di Paolo Benanti. Porta dal vault privato PBenanti/scrinium-vault skill, artifact (pagine e documenti) e memoria raccolti nell'account d'ateneo, e segnala i progetti da ricreare. Usala quando l'utente chiede di «ripristinare da Scrinium», «portare qui le cose dell'account d'ateneo», «allineare l'account personale» o di verificare che cosa manca rispetto al vault.
---

# Scrinium — ripristino

Il vault `PBenanti/scrinium-vault` contiene ciò che Paolo ha prodotto con Claude nell'account d'ateneo. Questa skill, usata nell'account **personale**, porta qui quel materiale e registra nel ledger del vault che cosa è stato portato. Gli strumenti deterministici stanno in `scripts/ripristina.js`.

## Regole fisse

- Lavori nell'account personale. Non toccare l'account d'ateneo.
- Nel vault cambi **solo** `ledger.json`, e solo con lo script. Non copiare il contenuto del vault altrove che nell'account personale di Paolo: niente repository pubblici, artifact condivisi, messaggi a terzi.
- Gli artifact che pubblichi restano privati: non condividerli.
- Prima di pubblicare artifact o scrivere nella memoria mostra a Paolo il piano e chiedi **una** conferma per tutto il blocco. Se Paolo ha già detto di procedere senza chiedere, procedi.
- Una skill che nell'account personale è diversa dal vault (**divergente**) non va sostituita senza chiedere quale versione tenere.
- Rispondi in italiano, in poche righe.

## Procedura

### 1. Prepara

0. **Ambiente.** La skill va eseguita in una sessione con shell Linux (bash), `node`, `python3` e `git`: è il caso delle conversazioni su claude.ai, nel browser o nell'app. Se la shell è PowerShell o la sessione gira su un PC Windows (per esempio una sessione locale dell'app desktop, che avvisa di non trovare Git Bash), oppure se `node --version` o `git --version` non rispondono, fermati prima di toccare qualsiasi cosa e di' a Paolo di ripetere la richiesta in una nuova conversazione su claude.ai, nel browser, con lo stesso account. Non provare a installare programmi sul suo PC.
1. Trova la cartella di questa skill: è quella indicata come «Base directory» quando la skill si carica. Se non la vedi, cercala con `find / -maxdepth 8 -type f -path '*scrinium-ripristino/scripts/ripristina.js' 2>/dev/null | head -1`. Chiamala `SKILL_DIR`.
2. Collega il vault: con lo strumento per aggiungere repository (add_repo) chiedi `PBenanti/scrinium-vault` con accesso `push` e clonalo come indicato, di norma in `/home/claude/scrinium-vault`. Senza vault il ripristino non si può fare: dillo a Paolo e fermati.
3. Registra le skill già installate: `node SKILL_DIR/scripts/ripristina.js --verifica-skill --vault <vault>`. Confronta le skill proprie di questo account con il vault e segna come allineate quelle identiche, come divergenti quelle cambiate qui.
4. Leggi il piano: `node SKILL_DIR/scripts/ripristina.js --piano --vault <vault>`. Elenca skill, artifact con contenuto, artifact solo con titolo e link, file di memoria e progetti ancora da portare, con i percorsi.
5. Mostra a Paolo il piano in breve (quanti elementi per tipo, i titoli se sono pochi) e chiedi la conferma.

### 2. Skill

Per ogni skill del piano crea il pacchetto: `node SKILL_DIR/scripts/ripristina.js --pacchetto-skill --vault <vault> --id <id> --out /tmp/scrinium-ripristino`. Consegna tutti i file `.skill` insieme con lo strumento per inviare file e scrivi a Paolo che può salvarli come skill dalla scheda del file, se la sua app lo consente, oppure scaricarli e caricarli da Plugins (o Customize › Skills) › Add › Upload. Non dire che sono già salvate: non lo sai. Non segnarle nel ledger: alla prossima esecuzione il passo 1.3 le troverà installate e le segnerà da sé.

Per le skill **divergenti** chiedi quale versione tenere. Se Paolo sceglie quella del vault, consegna il pacchetto come sopra; se sceglie quella dell'account personale, lasciala com'è e diglielo: dovrà caricarla nell'Officina di Scrinium («Carica una versione», poi «Tieni la versione caricata»), altrimenti resterà divergente. Se non sa quale scegliere, suggerisci il confronto riga per riga nell'Officina.

### 3. Artifact

Per ciascun artifact con contenuto, secondo il `modo` del piano:

- **pagina**: pubblicalo con lo strumento Artifact a partire dai file del vault (publish_files, con `path` uguale al percorso completo di ciascun file e `as` uguale al suo nome nella cartella; `index.html` è obbligatorio), con lo stesso titolo. Se il piano indica un `linkPersonale`, è un aggiornamento: pubblica una nuova versione di quell'artifact invece di crearne un altro. Poi segna: `node SKILL_DIR/scripts/ripristina.js --segna --vault <vault> --id <id> --link <url del nuovo artifact>`.
- **docx** (documenti nati in Docs): crea un documento con lo stesso titolo e **importa** il file `.docx` del vault seguendo la procedura di importazione di Claude Docs (la sua guida, alla voce sulle importazioni; il file va copiato prima in `/mnt/user-data/outputs/`). Non riscriverne il testo. Poi segna con il link del documento. Se c'era già un `linkPersonale`, crea un documento nuovo e di' a Paolo che il precedente si può cancellare.
- **file** (altri formati): consegna i file a Paolo con lo strumento per inviare file e segnali solo quando ti conferma di averli sistemati.

Gli **artifact manuali** (solo titolo e link: Design, Slides, Sheets, pagine troppo lunghe) non si possono portare da qui: elencali a Paolo con il link dell'account d'ateneo e ricordagli che, caricando il file in Scrinium (Artifact › Carica il file), alla prossima esecuzione potrai portarli.

### 4. Memoria

Per ogni file di memoria del piano:

1. Leggi il file del vault (`percorso`): è un file di memoria completo, con la sua intestazione.
2. Leggi con gli strumenti di memoria il file di `destinazione` nell'account personale (anche più file per chiamata).
3. Se non esiste, scrivilo con il contenuto del vault (`if_version: "new"`). Se esiste, unisci: tieni l'intestazione esistente, aggiungi soltanto le righe del vault che mancano (stesso testo), non togliere nulla. Se la descrizione esistente non copre più il contenuto, aggiornala.
4. Segui le regole della memoria di questo account: le informazioni delicate vanno in scritture separate, e una scrittura rifiutata si riporta a Paolo con la frase prevista da quelle regole, senza riprovare da te.
5. Segna il file: `--segna --vault <vault> --id <id>`.

La voce `memory:account` compare solo quando nel vault non ci sono file di memoria raccolti: è la memoria in blocco dell'esportazione. Non scriverla da te: mostra a Paolo dove copiarla (Settings › Your Claude, «Start import» accanto alla memoria).

### 5. Progetti

I progetti non si possono creare dall'esterno. Elencali a Paolo e rimandalo alla console di Scrinium, sezione **Progetti**, funzione «Ricrea nell'account personale»: https://pbenanti.github.io/scrinium/#progetti

### 6. Salva il ledger

Nel vault: `git add ledger.json`, commit con «Scrinium: ripristino del <data>», push su `main` con `-c push.negotiate=true`. Se il push è rifiutato perché nel frattempo è arrivata una raccolta: `git fetch --depth=5 origin main`, `git reset --hard origin/main`, ripeti il passo 1.3 e tutti i comandi `--segna` già eseguiti, poi commit e push una volta sola.

### 7. Resoconto

Riporta in poche righe: skill consegnate (e da salvare), artifact pubblicati con i loro link, file di memoria scritti o uniti (e quelli rifiutati), elementi manuali, progetti da ricreare, divergenze in sospeso.
