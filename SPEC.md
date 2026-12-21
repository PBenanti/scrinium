# Scrinium — documento di progetto

*Archivio e ponte tra l'account Claude d'ateneo e l'account Claude personale. Versione 0.7, 21 dicembre 2026. Da collocare come `SPEC.md` nel repository `PBenanti/scrinium` e da consegnare a Claude Code (modello Claude Fable 5.2) per lo sviluppo.*

Il nome viene dallo *scrinium*, la cassetta cilindrica in cui si custodivano i rotoli e, per estensione, l'ufficio della cancelleria imperiale che conservava gli atti. Alternativa possibile: *Traditio*.

---

## 1. Scopo

Lavori soprattutto sull'account d'ateneo, che ha più crediti, ma vuoi che nulla di ciò che produci lì vada perduto e che tutto possa essere ricreato, a intervalli regolari, sull'account personale. Scrinium serve a questo e, più in generale, fa da console personale per il patrimonio che costruisci con Claude: skill, artifact, progetti, memoria, conversazioni.

Il progetto parte da un fatto: **tra due account Claude non esiste alcuna sincronizzazione**. Ogni account è un contenitore separato; l'unico trasferimento ufficiale previsto va nella direzione opposta (da un account personale verso un'organizzazione), è una tantum e chiude l'account personale. Ne segue la scelta architetturale da cui dipende tutto il resto.

## 2. Principio architetturale: la fonte di verità sta fuori da entrambi gli account

Invece di «copiare dall'ateneo al personale», Scrinium tratta i due account come due *client* di un archivio che è tuo: un **vault** privato su GitHub, in Markdown e file semplici, leggibile anche da Obsidian e, in prospettiva, da Socius. L'account d'ateneo *versa* nel vault, l'account personale *attinge* dal vault. Ne derivano tre vantaggi:

1. se perdi l'accesso all'account d'ateneo (fine incarico, cambio di licenza, decisione dell'amministratore) il lavoro resta;
2. le skill acquistano versioni, cronologia e differenze leggibili, cosa che nessuno dei due account offre;
3. lo stesso archivio può alimentare altri strumenti: LM Studio, Obsidian, Socius.

## 3. Che cosa si può portare fuori, e come

Questa tabella è il cuore del progetto: per ogni tipo di contenuto indica il canale *ufficiale* di uscita dall'account d'ateneo e quello di ingresso nell'account personale. Nessun canale prevede scraping o estensioni del browser.

| Contenuto | Uscita dall'account d'ateneo | Ingresso nell'account personale | Automatizzabile |
|---|---|---|---|
| **Skill** | Copia sincronizzata delle skill presente in ogni sessione Claude dell'account (cartelle complete con SKILL.md e risorse); in alternativa «…» › Download su ciascuna skill | Caricamento ZIP da Plugins/Skills, oppure scheda di proposta generata da Claude in una sessione dell'account personale | Uscita sì; ingresso con un clic di conferma |
| **Artifact HTML** | Lettura del documento dell'artifact da parte di Claude (strumenti Artifact) | Ripubblicazione come nuovo artifact privato, con nuovo link | Sì, tranne la conferma finale |
| **Artifact tipizzati** (Docs, Slides, Sheets, Design) | Esportazione nel formato del tipo (Word/Markdown, PPTX/PDF, XLSX) | Ricostruzione dal file in una sessione dell'account personale | Parziale: commenti e cronologia si perdono |
| **Memoria** | Lettura dei file di memoria da parte di Claude; oppure Settings › Your Claude › «Manage» accanto alla memoria | Scrittura dei file di memoria da parte di Claude, con unione; oppure il flusso «Avvia importazione» | Sì, con revisione |
| **Progetti** | Esportazione ufficiale (nome, descrizione, istruzioni, documenti di conoscenza testuali quando presenti, memoria del progetto); dalla fase 2 anche la raccolta dall'interno di ciascun progetto | Funzione «Ricrea»: pacchetto pronto (istruzioni, file di conoscenza, dossier di continuità) e procedura guidata passo per passo | Quasi del tutto: resta a te creare il progetto e trascinarvi i file |
| **Conversazioni** | Esportazione ufficiale (ZIP con JSON), se l'amministratore l'ha abilitata; in più, sintesi periodiche prodotte da Claude con gli strumenti di ricerca nelle chat passate | Non importabili in claude.ai: restano consultabili nel vault, interrogabili da Claude quando servono | Esportazione: richiesta manuale, link valido 24 ore |
| **File creati da Claude** (DOCX, PPTX, PDF) | Non inclusi nell'esportazione: vanno salvati al momento | — (sono già tuoi file) | Abitudine: salvarli su OneDrive |

Due condizioni vanno verificate prima di scrivere una riga di codice (fase 0): che l'organizzazione d'ateneo abbia attivato «Allow members to export their own data», senza il quale l'esportazione individuale non esiste; e che nell'account d'ateneo siano disponibili il collegamento a GitHub e le attività pianificate, da cui dipende l'automazione della raccolta.

## 4. Le tre parti del sistema

### 4.1 Il vault (repository privato `PBenanti/scrinium-vault`)

Archivio in file semplici, versionato con Git. Nessun database come fonte primaria: l'indice di ricerca si ricostruisce dai file.

```
scrinium-vault/
├── ledger.json                 # stato di sincronizzazione di ogni elemento
├── exclusions.yaml             # regole di esclusione (vedi §6)
├── skills/
│   └── humaniser-universal-it/ # cartella completa, identica all'originale
│       ├── SKILL.md
│       ├── references/ …
│       └── .scrinium.json      # hash, data di raccolta, versione, note
├── artifacts/
│   └── <slug-leggibile>/
│       ├── index.html          # o i file del tipo esportati
│       └── .scrinium.json      # titolo, link d'ateneo, link personale, versione, tipo
├── projects/
│   └── <nome-progetto>/
│       ├── instructions.md
│       ├── knowledge.md        # elenco dei file di conoscenza e loro posizione su OneDrive
│       └── .scrinium.json
├── memory/                     # specchio dei file di memoria (profile, areas, people, topics…)
├── chats/
│   ├── exports/AAAA-MM-GG/     # esportazioni ufficiali decompresse, intatte
│   ├── normalized/             # una conversazione per file, JSONL + Markdown
│   └── digests/AAAA-SS.md      # sintesi settimanali per progetto: decisioni, testi prodotti
└── harvests/AAAA-MM-GG.md      # verbale di ogni raccolta: cosa è entrato, cosa è stato escluso
```

### 4.2 La console (repository pubblico `PBenanti/scrinium`, PWA su GitHub Pages)

Stesso impianto di Socius e del teleprompter: web app installabile su Windows, nessuna installazione tecnica, codice pubblico con licenza non commerciale, **dati mai nel repository pubblico**. La console legge il vault in uno di due modi, a scelta nelle impostazioni:

- **cartella locale** (clone del vault su OneDrive o in Documenti), tramite File System Access API di Edge/Chrome: nessun token, nessun server;
- **GitHub API** con token a grana fine limitato al solo repository del vault, conservato cifrato nel browser.

Ricerca a testo pieno nel browser, con lo stesso metodo di Socius: testo normalizzato (minuscole, senza accenti, apostrofi tipografici unificati), parole tutte richieste e frasi esatte tra virgolette o caporali. Per decine di migliaia di messaggi basta e non richiede librerie pesanti; se un giorno non bastasse, si passerà a SQLite WASM con FTS5. Il testo letto dal vault resta in una copia locale nel browser, così all'apertura si rilegge solo ciò che è cambiato.

In modalità GitHub il token resta nell'archivio del browser del PC su cui lo inserisci: deve essere a grana fine, limitato al solo `scrinium-vault`, con il solo permesso «Contents: read and write».

### 4.3 Le due routine Claude

Sono due skill, con il codice nel repository pubblico `scrinium` (`routines/`, nessun dato) e scaricabili dalla console, installate ciascuna nell'account in cui serve. Fanno il lavoro che una web app non può fare da sola, perché solo Claude, dentro un account, vede gli artifact, la memoria e le skill di quell'account attraverso strumenti ufficiali.

**Raccolta** (skill `scrinium-raccolta`, installata nell'account d'ateneo). Si esegue come attività pianificata settimanale (per esempio domenica sera) o su richiesta. Passi:

1. apre il vault e legge `ledger.json` ed `exclusions.yaml`;
2. **skill**: copia dalla copia sincronizzata dell'account le sole skill proprie (`isOwn` nel manifest delle skill sincronizzate), lasciando fuori quelle di Anthropic e quelle condivise da altri; il vault registra una versione nuova quando l'impronta cambia;
3. **artifact**: elenca gli artifact propri cambiati dopo l'ultima raccolta; i documenti (Docs) li esporta in Word direttamente su disco; le pagine HTML le copia intere fino a 400 righe (oltre, il testo dovrebbe passare per la conversazione: si scaricano a mano e si caricano nella console); per gli altri tipi registra titolo e link e li segnala come «da esportare a mano»;
4. **memoria**: registra l'elenco completo dei file di memoria e copia quelli cambiati in `memory/account/`; i file tolti dall'account si tolgono dal vault;
5. **conversazioni**: con gli strumenti di ricerca nelle chat passate produce la sintesi della settimana per progetto (decisioni prese, testi consegnati, questioni aperte), senza trascrizioni integrali;
6. applica le esclusioni, aggiorna il ledger, scrive il verbale in `harvests/`, fa un unico commit;
7. se GitHub non è disponibile nell'account d'ateneo, produce invece un **pacchetto di raccolta** ZIP con la stessa struttura e te lo consegna in chat; lo trascini nella console.

**Ripristino** (skill `scrinium-ripristino`, installata nell'account personale). Si avvia su richiesta («ripristina da Scrinium»). Passi:

1. riconosce le skill già installate nell'account personale confrontandone le impronte con il vault, poi mostra il piano e chiede una conferma;
2. **skill**: consegna i pacchetti `.skill`, che Paolo salva; alla volta successiva le trova installate e le segna da sé; quelle cambiate nell'account personale (divergenti) non le sovrascrive senza chiedere;
3. **artifact HTML**: li ripubblica come nuovi artifact privati e registra nel ledger la corrispondenza tra link d'ateneo e link personale;
4. **documenti Docs**: li importa dal `.docx` come documenti Docs, senza riscriverne il testo; gli altri tipi restano manuali;
5. **memoria**: unisce i file del vault con quelli dell'account personale senza sovrascrivere ciò che esiste solo lì, nel rispetto delle regole di riservatezza della memoria;
6. **progetti**: genera per ciascuno una scheda-guida (nome, istruzioni pronte da incollare, file di conoscenza da caricare con il loro percorso su OneDrive);
7. aggiorna il ledger e fa commit.

Ogni passaggio che pubblica o modifica qualcosa nell'account personale chiede conferma.

### 4.4 La ricreazione dei progetti

Né claude.ai né gli strumenti di Claude offrono oggi un modo per creare un progetto dall'esterno: il progetto va creato con «New project» nell'account personale. Tutto il resto lo prepara Scrinium, nella vista **Progetti**, con il pulsante **Ricrea nell'account personale**:

1. **Pacchetto del progetto** (un solo ZIP da scaricare): `istruzioni.md` con le istruzioni del progetto, la cartella `conoscenza/` con i documenti di conoscenza disponibili, e il **dossier di continuità** `Dossier - <progetto>.md`, che raccoglie la memoria del progetto e l'indice cronologico delle sue conversazioni con le prime righe di ciascuna, così il Claude dell'account personale riparte sapendo che cosa è stato fatto.
2. **Procedura guidata** in sei passi, ciascuno con il suo pulsante di copia: nome, descrizione, istruzioni da incollare nelle impostazioni del progetto, file da trascinare nella conoscenza, dossier da aggiungere come file, primo messaggio suggerito per riprendere il lavoro.
3. **Chiusura**: incolli il link del nuovo progetto e premi «Segna come ricreato». Il ledger registra il passaggio; se più avanti il progetto cambia nell'account d'ateneo, torna nello stato `da-aggiornare` e Scrinium mostra che cosa è cambiato (istruzioni, file aggiunti o modificati) per aggiornarlo senza rifarlo da capo.

Quando nell'esportazione mancano i file di conoscenza (perché caricati come PDF o Word, che l'esportazione individuale non contiene), la procedura lo dice e li elenca per nome; dalla fase 2 la routine di raccolta, eseguita dentro il progetto, li copia nel vault.

## 5. Stato di sincronizzazione

Ogni elemento del ledger ha un identificativo stabile, un hash del contenuto raccolto, l'hash del contenuto ripristinato e uno stato:

| Stato | Significato |
|---|---|
| `nuovo` | raccolto, mai ripristinato |
| `allineato` | hash raccolto = hash ripristinato |
| `da-aggiornare` | modificato nell'account d'ateneo dopo l'ultimo ripristino |
| `divergente` | modificato anche nell'account personale: serve una scelta |
| `escluso` | colpito da una regola di esclusione; non lascia mai l'account d'ateneo |
| `manuale` | richiede un tuo passaggio (artifact tipizzato, file di progetto) |

## 6. Esclusioni e riservatezza

La policy dell'ateneo consente di includere anche i materiali con dati degli studenti (tesi, prove, banche domande): le regole predefinite sono quindi **vuote** e tutto entra nel vault. Il meccanismo resta disponibile per esclusioni puntuali, per nome, per link o per etichetta (`#escludi` nel titolo), e si applica *durante la raccolta*, prima che qualcosa entri nel vault.

Poiché il vault contiene anche dati personali di terzi, valgono tre accorgimenti fissi: il repository del vault resta privato; il token GitHub è limitato a quel solo repository; nel repository pubblico della console non entra mai alcun dato (controllo automatico in CI).

## 7. La console: viste

1. **Quadro**: ultima raccolta, ultimo ripristino, contatori per stato, prossima attività pianificata, promemoria per l'esportazione ufficiale mensile (con l'avvertenza che il link scade dopo 24 ore).
2. **Importa**: trascinamento dell'esportazione ufficiale ZIP, di un pacchetto di raccolta o di skill scaricate; anteprima di ciò che entra; nessuna scrittura senza conferma. Il parser dell'esportazione si costruisce su un'esportazione reale (vedi §12).
3. **Skill**: registro con versioni, differenze tra versioni affiancate, stato nei due account, generazione dello ZIP con la struttura corretta (cartella della skill come radice).
4. **Artifact**: catalogo con anteprima in iframe isolato, tabella delle corrispondenze tra vecchi e nuovi link, filtri per tipo e stato.
5. **Progetti**: elenco dei progetti con stato, dettaglio (istruzioni, conoscenza, conversazioni, memoria) e funzione «Ricrea nell'account personale» descritta al §4.4.
6. **Memoria**: specchio dei file, differenze tra raccolte successive.
7. **Archivio conversazioni**: ricerca a testo pieno, lettura per conversazione, sintesi settimanali, esportazione di una conversazione in Markdown verso Obsidian.
8. **Esclusioni**: regole, elementi esclusi, prova di una regola su dati esistenti.
9. **Impostazioni e guida**: modalità di accesso al vault, crediti, licenza, manuale in app.

## 8. Le «altre cose»

Una volta che il vault esiste, la stessa console regge funzioni che oggi non hai altrove.

1. **Registro delle skill come officina editoriale.** La suite (humaniser-universal-it/en, etica-di-frontiera, substack-benanti, linkedin-benanti, scrivi-capitolo, outline-narrativa, podcast-script e le altre) acquista cronologia, changelog e un banco di prova: testi campione salvati con l'esito atteso (per l'humaniser, il Marker Score pre e post), così una modifica che peggiora la resa si vede prima di installarla.
2. **Esportazione verso LM Studio.** Ogni skill testuale si converte in un preset di prompt di sistema per il modello locale sul Lenovo, con le risorse incorporate o riassunte quando superano il contesto. È il modo più semplice per usare le skill fatte con Claude anche offline.
3. **Ponte con Obsidian e Socius.** Il vault è già Markdown: può stare dentro (o accanto) al vault di Obsidian, e Socius può leggerne le sintesi settimanali come parte della «memoria dell'opera».
4. **Libreria di prompt e di istruzioni di progetto**, con le varianti che funzionano meglio, riutilizzabili in entrambi gli account.
5. **Catalogo unico degli artifact** dei due account, con i link aggiornati: utile quando un artifact condiviso con colleghi va sostituito dalla sua copia personale.

## 9. Stack e repository

- `PBenanti/scrinium` (da rendere pubblico per GitHub Pages): JavaScript senza fase di build, come Socius (file statici, script del browser, nucleo `core.js` che gira anche in Node per le prove), PWA con service worker «prima la rete» e aggiornamento automatico, JSZip per pacchetti e importazioni, nessun backend. Pubblicazione su GitHub Pages. Licenza che vieta l'uso commerciale, come per Socius e il teleprompter; finestra «Informazioni» con crediti e info@paolobenanti.com.
- `PBenanti/scrinium-vault` (privato): solo dati, nessun codice tranne le due skill in `routines/`.
- Le due skill vivono in `scrinium-vault/routines/` e si installano dalla console (pulsante «scarica come skill»).

## 10. Piano in fasi

Ogni fase termina con una verifica tua prima di passare alla successiva.

| Fase | Contenuto | Criterio di accettazione |
|---|---|---|
| **0. Verifiche** (tu, 15 minuti) | Nell'account d'ateneo: esiste Settings › Privacy › «Export data»? GitHub è collegabile? Le attività pianificate sono disponibili? Già verificati: policy d'ateneo (consente anche i dati degli studenti) ed email personale dell'account personale | Le risposte annotate nel README del vault |
| **1. Vault, importazione e ricreazione dei progetti** | Struttura del vault, console con importazione dell'esportazione ZIP e delle skill, ricerca, viste Quadro, Importa, Conversazioni, Progetti (con la funzione «Ricrea»), Skill, Artifact, Memoria, Guida | Un'esportazione reale importata e cercabile; un progetto ricreato con il pacchetto e la procedura guidata; le skill presenti con hash |
| **2. Raccolta** | Skill `scrinium-raccolta` con `raccogli.js`, ledger, esclusioni (anche per l'esportazione), verbale con i mancanti, pacchetto ZIP di ripiego; nella console Raccolta, Esclusioni, anteprima e caricamento degli artifact | Una raccolta completa senza intervento, con verbale leggibile ed esclusioni rispettate |
| **3. Ripristino** | Skill `scrinium-ripristino` con `ripristina.js` (piano, verifica delle skill installate, pacchetti `.skill`, marcature), vista Ripristino nella console, stato `divergente` | Tre skill, cinque artifact HTML e un progetto ricreati nell'account personale; ledger `allineato` |
| **4. Altre cose** | Banco di prova delle skill (LM Studio o API di Anthropic, esiti con versione e Marker Score, confronto), preset LM Studio dalla scheda di ogni skill, ponte Obsidian/Socius (cartella `Scrinium/`), libreria di prompt e istruzioni; in più, controllo delle versioni delle skill installate e degli aggiornamenti dell'app | Un preset LM Studio funzionante per humaniser-universal-it |
| **5. Strumenti** | Ricerca unica (conversazioni, sintesi, memoria, skill, libreria, documenti Word e pagine, risultati per tipo); cronologia per progetto dalle sintesi settimanali; copia di sicurezza del vault in ZIP; officina delle skill (bozza, prova sul banco, nuova versione per entrambi gli account, confronto riga per riga anche con le versioni precedenti dalla cronologia di GitHub, scelta tra le versioni divergenti); piano di uscita (raccolta `finale`, esportazione finale, resoconto di ciò che manca) | Una skill divergente risolta dall'officina; il resoconto di uscita senza voci rosse |
| **6. Interfaccia e guida** | Sistema visivo in blu e grigio (palette, scala tipografica, segnature degli stati uguali ovunque, tema scuro), barra laterale per gruppi d'uso con ricerca rapida e conteggio del ripristino, Quadro con «Da fare» e scaffale degli stati; guida riscritta con indice, ricerca, figure ingrandibili e collegamenti dalle viste; schermate generate da un vault dimostrativo con dati inventati | Ogni vista leggibile in chiaro, in scuro e su schermo stretto; la guida si apre alla sezione della vista da cui la si chiama |

## 11. Rischi e avvertenze

- **Policy d'ateneo e dati personali.** Verificato: la policy consente di copiare anche i materiali con dati degli studenti. Restano gli accorgimenti del §6 (vault privato, token limitato, nessun dato nel repository pubblico).
- **Indirizzo dell'account personale.** Verificato: l'account personale è su un indirizzo email personale, quindi nessun amministratore d'ateneo può rivendicarlo.
- **Esportazione non abilitata.** Se l'organizzazione non consente l'esportazione ai membri, le conversazioni integrali restano fuori portata; restano le sintesi settimanali della routine di raccolta, che sono il canale principale comunque.
- **Link che cambiano.** Ogni artifact ripubblicato ha un nuovo indirizzo: chi aveva il vecchio link continua a vedere la versione d'ateneo. La tabella delle corrispondenze serve a questo.
- **Artifact tipizzati.** Commenti e cronologia delle versioni non si trasferiscono.
- **Fragilità dei dettagli tecnici.** La posizione della copia sincronizzata delle skill e il formato dell'esportazione possono cambiare: la routine li cerca, non li presume, e segnala nel verbale ciò che non trova.
- **Strumenti di terze parti.** Le estensioni del browser che esportano chat e artifact usando la sessione aperta esistono e funzionano, ma su un account istituzionale sono con buona probabilità contrarie alla policy IT e si rompono a ogni cambio dell'interfaccia: Scrinium non le usa.

## 12. Correzioni rispetto alla bozza precedente

- «Claude con Fable» indica il modello **Claude Fable 5.2** che scrive il codice, non il compilatore F# Fable: lo stack .NET/F# proposto nella bozza cade, a favore di una PWA in JavaScript coerente con Socius e il teleprompter.
- Il backend con database SQLite diventa un indice locale ricostruibile dai file: la fonte di verità è il vault Git.
- La bozza considerava solo file forniti a mano; qui la raccolta avviene dall'interno dell'account con gli strumenti ufficiali di Claude, ed è quindi in gran parte automatica.
- Resta valida l'indicazione di costruire il parser su un'esportazione reale.

## 13. Istruzioni operative per Claude Code

1. Leggi questo documento per intero prima di iniziare; non cominciare dalla fase 1 finché la fase 0 non è annotata nel README del vault.
2. Prima di scrivere il parser dell'esportazione, chiedi un'esportazione reale; lavora su una copia e non includerla mai nel repository pubblico.
3. Nel repository pubblico non deve finire alcun dato: aggiungi un controllo in CI che fallisca se compaiono file JSON di esportazione, cartelle `memory/` o `chats/`.
4. Sviluppa per fasi, con una pull request per fase e una nota di rilascio in italiano; chiedi conferma prima di unire.
5. Scrivi le due skill secondo le convenzioni delle skill (SKILL.md con descrizione chiara, risorse in sottocartelle, ZIP con la cartella come radice) e mantienile brevi: la logica sta nelle istruzioni, non in script fragili.
6. Documentazione completa: README, manuale nel repository e guida dentro l'app; icona dedicata; licenza non commerciale; aggiornamento automatico della PWA installata.
7. Ogni azione che pubblica, sovrascrive o cancella qualcosa in un account Claude richiede conferma esplicita.
