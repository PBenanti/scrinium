# Manuale di Scrinium

Scrinium custodisce in un archivio tuo, il vault privato `scrinium-vault`, ciò che produci con Claude nell'account d'ateneo, e ti aiuta a ricrearlo nell'account personale. Il vault è fatto di file semplici: Markdown, JSON e le cartelle delle skill, leggibili anche con Obsidian.

Questa è la versione della **fase 4**: archivio, **raccolta** dall'account d'ateneo, **ripristino** nell'account personale e, in più, il **banco di prova** delle skill, i preset per **LM Studio**, la **libreria** di prompt e istruzioni e il **ponte con Obsidian** (e quindi con Socius).

## Per cominciare

1. Apri Scrinium in Edge o Chrome e installalo come app dal menu del browser («Installa Scrinium» o «App › Installa questo sito come app»).
2. Vai in **Impostazioni** e collega il vault in uno dei due modi descritti qui sotto.
3. Il **Quadro** mostra che cosa c'è nel vault e che cosa resta da portare nell'account personale.

**Repository GitHub** (consigliato, nulla da installare). Su GitHub crea un token *fine-grained* limitato al solo repository `scrinium-vault`, con il permesso «Contents: Read and write», e incollalo in Impostazioni. Scrinium controlla che il repository sia privato e che il token possa scrivere. Ogni importazione diventa un solo commit.

Come creare il token: su GitHub apri Settings › Developer settings › Personal access tokens › **Fine-grained tokens** › «Generate new token». Alla voce **Repository access** scegli «Only select repositories» e seleziona `scrinium-vault`; alla voce **Repository permissions** imposta **Contents** su «Read and write». Se Scrinium risponde che il token non vede il repository, quasi sempre manca il primo passaggio: il token è rimasto sulle sole repository pubbliche.

**Cartella sul computer**. Clona `scrinium-vault` con GitHub Desktop (per esempio in Documenti) e scegli quella cartella. Scrinium scrive i file; il commit e il push li fai tu con GitHub Desktop.

## La raccolta dall'account d'ateneo

La raccolta è una skill, `scrinium-raccolta`, che si installa nell'account d'ateneo. Con gli strumenti di Claude legge le tue skill, i tuoi artifact, la memoria e le conversazioni recenti e li scrive nel vault con un commit. Non tocca nulla nell'account.

1. In **Raccolta** premi **Scarica la skill scrinium-raccolta** e caricala nell'account d'ateneo: Plugins (o Customize › Skills) › Add › Upload.
2. In una conversazione dell'account d'ateneo incolla il messaggio **Prima raccolta** (c'è il pulsante Copia). La prima volta Claude chiede di collegare il repository `scrinium-vault`.
3. Poi incolla il messaggio **Pianificazione settimanale**: da lì in avanti la raccolta parte da sola ogni domenica sera e ti manda un resoconto.
4. Per un progetto, apri una conversazione **dentro** quel progetto e incolla il messaggio **Raccolta di un progetto**: Claude copia le istruzioni e i file di conoscenza che vede.

Che cosa entra nel vault a ogni raccolta:

| Contenuto | Come |
| --- | --- |
| Skill | Solo le tue (non quelle di Anthropic né quelle condivise da altri), con una versione nuova quando cambiano |
| Documenti (Docs) | Esportati in Word, senza passare dal testo della conversazione |
| Pagine (artifact HTML) | Intere fino a 400 righe; le più lunghe le scarichi tu dal menu dell'artifact e le carichi in **Artifact › Carica il file** |
| Altri artifact (Slides, Sheets, Design…) | Titolo e link; il file lo esporti dal suo editor e lo carichi allo stesso modo |
| Memoria | I file cambiati; quelli tolti dall'account si tolgono anche dal vault |
| Conversazioni | Una sintesi settimanale: decisioni, testi prodotti, questioni aperte. Le conversazioni complete arrivano con l'esportazione |
| Progetti | Istruzioni e file di conoscenza, con la raccolta di un progetto |

Ogni raccolta lascia un **verbale** nella sezione **Raccolta**, con i **mancanti**: ciò che non è stato possibile copiare e va completato a mano. Se GitHub non è disponibile, Claude consegna un **pacchetto di raccolta** ZIP: trascinalo in **Importa**.

## Il ripristino nell'account personale

Il ripristino è la skill `scrinium-ripristino`, da installare nell'account **personale**. Porta lì ciò che la raccolta ha messo nel vault e registra nel vault che cosa è stato portato.

1. In **Ripristino** premi **Scarica la skill scrinium-ripristino** e caricala nell'account personale: Plugins (o Customize › Skills) › Add › Upload.
2. In una conversazione dell'account personale incolla il messaggio **Ripristino**. La prima volta Claude chiede di collegare `scrinium-vault`.
3. Claude ti mostra il piano e chiede una conferma, poi porta ogni elemento come descritto qui sotto.
4. Alla fine aggiorna il vault e ti dà il resoconto con i link nuovi.

| Contenuto | Che cosa fa il ripristino |
| --- | --- |
| Skill | Ti consegna i file `.skill`, da salvare dalla scheda del file o da caricare in Plugins; alla volta successiva le riconosce installate e le segna da sé |
| Pagine | Le ripubblica come artifact privati dell'account personale |
| Documenti | Li importa come documenti Docs, con titoli, elenchi e tabelle |
| Memoria | Scrive i file che mancano e unisce quelli che esistono già, senza togliere nulla |
| Progetti | Te li elenca e ti rimanda a **Progetti › Ricrea** |

La sezione **Ripristino** della console mostra in ogni momento che cosa resta da portare. Per gli artifact che hai rifatto a mano c'è **Segna come portato**, con il link nuovo. Una skill che nell'account personale è stata cambiata risulta **divergente**: la skill di ripristino ti chiede quale versione tenere invece di sovrascriverla.

Il messaggio **Solo verifica** fa il controllo senza portare nulla.

Le due skill vanno usate in una conversazione su **claude.ai**, nel browser o nell'app: lì Claude lavora in un ambiente Linux con gli strumenti che servono (Git, Node, Python). In una sessione locale dell'app desktop su Windows mancano, e l'app avvisa di non trovare Git Bash: in quel caso la skill si ferma e chiede di ripetere la richiesta su claude.ai.

## Aggiornamenti e versioni

L'app si aggiorna da sola: controlla all'apertura, quando torni sulla sua finestra e ogni mezz'ora; se c'è una versione nuova compare in basso a sinistra **Versione nuova: ricarica**. Nella finestra delle informazioni (il numero di versione in basso a sinistra) c'è **Controlla aggiornamenti**.

Le due skill installate negli account non si aggiornano da sole. Ogni volta che lavorano scrivono nel vault la propria versione: se è più vecchia di quella dell'app, il **Quadro** te lo dice e ti porta alla sezione da cui riscaricarla. Nell'account, in Plugins, sostituisci la skill con il nuovo ZIP.

## Banco di prova

Serve a vedere se una modifica a una skill migliora o peggiora la resa, prima di affidarle testi veri.

1. Scegli il **motore**: **LM Studio** sul PC (nulla esce dal computer; in LM Studio, sezione Developer, avvia il server locale e attiva «Enable CORS»), oppure l'**API di Anthropic** con una tua chiave (il testo va ad Anthropic). Le impostazioni restano nel browser.
2. Scegli la skill e crea uno o più **casi**: un titolo, il testo da dare alla skill (con le indicazioni che daresti a Claude, per esempio il profilo dell'humaniser) e che cosa ti aspetti.
3. **Esegui** un caso o tutti. Ogni esito resta nel vault con la versione della skill (l'impronta), il motore, il numero di parole e, se la skill lo riporta, il **Marker Score** prima e dopo.
4. Quando la skill cambia, riesegui gli stessi casi e **confronta** due esiti affiancati.

Il modello riceve come istruzioni il `SKILL.md` e i riferimenti testuali della skill; gli script restano fuori, perché qui il modello non esegue codice. Una skill che produce file (per esempio un `.docx`) qui risponde con il solo testo.

## Preset per LM Studio

Nella scheda di ogni skill, **Preset per LM Studio** scarica un file `.preset.json` con le istruzioni della skill come prompt di sistema. In LM Studio: menu dei preset › **Import** › dal file. Così usi le tue skill anche con il modello locale, senza rete. Se la skill è molto lunga, i riferimenti più grandi vengono accorciati e Scrinium te lo dice.

## Libreria

Prompt e istruzioni di progetto che funzionano, in un posto solo, da copiare nell'uno o nell'altro account. **Nuova voce** crea una voce con titolo, tipo ed etichette; la ricerca guarda titoli, etichette e testo. **Importa le istruzioni dei progetti** aggiunge le istruzioni di tutti i progetti del vault che non sono ancora in libreria.

## Ponte con Obsidian e Socius

**Ponte Obsidian** copia nel tuo vault di Obsidian, dentro la cartella `Scrinium/`, le sintesi settimanali, i verbali delle raccolte, istruzioni e memoria dei progetti, la libreria e, se lo scegli, le conversazioni complete. Ogni nota ha le etichette `scrinium` e il tipo; a ogni esportazione si aggiornano solo le note cambiate, e fuori da `Scrinium/` non si tocca nulla. In **Socius › Fonti** aggiungi la cartella `Scrinium` del vault di Obsidian: sintesi e istruzioni entrano nella memoria dell'opera e nella ricerca di Socius.

## Cerca

Una sola casella cerca in tutto il vault: conversazioni, sintesi settimanali, istruzioni e file dei progetti, memoria, skill, libreria, documenti Word e pagine degli artifact, verbali. Le parole si cercano tutte, una «frase tra virgolette» si cerca esatta. I risultati sono raggruppati per tipo; dal risultato di una skill si passa all'Officina. La prima ricerca prepara l'indice e richiede qualche secondo; il testo resta poi nel browser e si rilegge solo ciò che cambia.

## Cronologia

Per ogni progetto, la linea del tempo delle conversazioni con decisioni, testi prodotti e questioni aperte, ricavata dalle sintesi settimanali della raccolta. In alto, le ultime questioni aperte: il punto da cui riprendere. Una conversazione entra nel progetto quando la sintesi ne riporta il nome o quando l'esportazione la collega al progetto. La stessa cronologia è nella scheda di ogni progetto e si scarica in Markdown.

## Officina delle skill

Scegli una skill: a sinistra i suoi file, a destra l'editor. Le modifiche restano come bozza nel browser finché non le salvi o le scarti. «Prova la bozza sul banco» esegue i casi del banco di prova con la bozza al posto della skill; gli esiti compaiono nel Banco di prova con la versione «bozza…», accanto a quelli della versione del vault.

«Salva come nuova versione» scrive la bozza nel vault. Poi scarica lo ZIP e caricalo nell'account d'ateneo; nell'account personale la porta il ripristino, oppure carichi lo stesso ZIP. Finché l'account d'ateneo ha la versione vecchia, la raccolta non la riporta nel vault e la scheda lo ricorda.

«Confronta due versioni» mette a fronte, riga per riga, due qualunque tra la versione del vault, la bozza, una versione caricata da file e, con il vault su GitHub, le versioni precedenti registrate nella cronologia del vault. Le righe aggiunte sono in verde, quelle tolte in rosso.

Per una skill divergente: scarica la sua versione dall'account personale, caricala con «Carica una versione» e confrontala. Se vuoi tenere quella dell'account personale, «Tieni la versione caricata» la salva come versione corrente; se vuoi tenere quella del vault, non serve fare nulla: il ripristino la riporterà nell'account personale.

## Piano di uscita

Se l'account d'ateneo sta per finire. In alto il resoconto: raccolta recente, esportazione con le conversazioni, artifact con il contenuto, progetti con istruzioni e file, skill e memoria nell'account personale. Ogni voce rossa dice che cosa manca e come rimediare; il resoconto si scarica in Markdown.

Sotto, la procedura in sei passi, da spuntare: skill aggiornate, raccolta finale (modalità `finale`: tutti gli artifact senza limite per sessione; se la sessione non basta, scrivi «continua»), raccolta di ogni progetto, esportazione finale da importare per intero, ripristino finale, copia di sicurezza.

## Copia di sicurezza

In Impostazioni, «Scarica il vault in ZIP» scarica tutti i file del vault, ledger compreso, in un unico archivio da tenere su OneDrive. Contiene dati personali, anche di terzi: conservalo dove conservi gli altri documenti riservati.

## Esclusioni

In **Esclusioni** stabilisci che cosa non deve entrare nel vault: per nome (titolo esatto), per link o per etichetta (un testo nel titolo, per esempio `#escludi`). Le regole valgono per la raccolta e per l'esportazione; la pagina mostra subito che cosa colpiscono. I file già entrati prima della regola restano nel vault.

## Importare l'esportazione dell'account d'ateneo

1. Nell'account d'ateneo, su claude.ai dal computer, apri **Settings › Privacy › Export data** e conferma. Se la voce manca, l'organizzazione non ha attivato «Allow members to export their own data»: va chiesto a chi amministra l'account d'ateneo.
2. Arriva un'email con il link. Ciò che scarichi può essere l'**indice** dell'esportazione (un file `.json` che elenca altri file, per esempio `conversations-000.zip`, `memories-000.zip`, `light_metadata-000.zip`, `frames-000.zip`). Trascinalo in **Importa**: Scrinium te lo riconosce e ti mostra i link ai file veri. I link scadono dopo 24 ore e a volte funzionano una sola volta: scaricali subito, tutti.
3. Trascina in **Importa** tutti i file scaricati insieme. Scrinium li riconosce dal contenuto e mostra che cosa entrerebbe nel vault: conversazioni nuove, aggiornate e invariate, progetti, memoria, artifact. Nulla viene scritto finché non premi **Scrivi nel vault**. Se non riconosce nulla, lo dice e ti elenca i file letti.
4. Le importazioni successive scrivono solo ciò che è cambiato: puoi importare ogni mese l'esportazione completa senza creare doppioni.

Che cosa contiene l'esportazione individuale: le conversazioni, i progetti (nome, descrizione, istruzioni e, quando ci sono, i testi dei documenti di conoscenza), la memoria, l'elenco degli artifact con titolo e link. Non contiene i file caricati come PDF o Word, il testo degli artifact e i file creati da Claude.

## Importare le skill

- **Da claude.ai**: nell'account d'ateneo apri l'elenco delle skill, apri una skill, premi «…» accanto all'interruttore e scegli «Download». Trascina in **Importa** gli ZIP scaricati, anche molti insieme.
- **Da una cartella**: con «Importa una cartella di skill» scegli una cartella che contiene una o più skill (ogni skill è una cartella con il suo `SKILL.md`).

Ogni skill entra in `skills/<nome>/` con un'impronta (hash). Se importi di nuovo la stessa versione, non cambia nulla; se è cambiata, Scrinium registra una versione nuova.

## Conversazioni

Le conversazioni non si possono importare in claude.ai: restano nel vault, una per file, leggibili e cercabili. Nella ricerca le parole sono tutte richieste; le frasi esatte vanno tra virgolette o tra caporali: `algoretica «governo della tecnica»`. Maiuscole e accenti non contano. Il primo cerca prepara l'indice leggendo i file; poi una copia resta nel browser e si rilegge solo ciò che è cambiato.

## Progetti: la funzione «Ricrea»

claude.ai non permette di creare un progetto dall'esterno: il progetto lo crei tu, con «New project», nell'account personale. Scrinium prepara tutto il resto.

1. Apri **Progetti** e scegli il progetto.
2. Premi **Scarica il pacchetto del progetto**: contiene `istruzioni.md`, la cartella `conoscenza` con i documenti disponibili, `conoscenza.md` con l'elenco completo, il **dossier di continuità** (memoria del progetto e indice delle sue conversazioni) e il primo messaggio da inviare.
3. Segui i sei passi: nome, descrizione, istruzioni (ciascuno con il pulsante **Copia**), file di conoscenza, dossier, primo messaggio. Le spunte «fatto» restano salvate in questo browser.
4. Alla fine incolla il link del nuovo progetto e premi **Segna come ricreato**.

Se più tardi il progetto cambia nell'account d'ateneo, alla successiva importazione torna nello stato **da aggiornare**.

## Skill nell'account personale

Apri la skill in **Skill** e premi **Scarica lo ZIP per claude.ai**: lo ZIP ha già la struttura giusta, con la cartella della skill come radice. Nell'account personale apri **Plugins** (o Customize › Skills), scegli «Add» e poi «Upload», e seleziona lo ZIP. Poi torna in Scrinium e premi **Segna come caricata nell'account personale**.

## Artifact e memoria

La sezione **Artifact** elenca tutti gli artifact: dall'esportazione arrivano titolo e link, dalla raccolta il contenuto. Le pagine si aprono in **Anteprima**, isolate dal resto dell'app; **Scarica** dà lo ZIP dei file; **Carica il file** completa a mano un artifact di cui c'è solo il titolo. La sezione **Memoria** mostra i file di memoria raccolti e la memoria dell'esportazione; **Copia il testo** la prepara per il flusso d'importazione dell'account personale.

## Gli stati

| Stato | Significato |
| --- | --- |
| nuovo | nel vault, mai portato nell'account personale |
| da fare a mano | richiede un tuo passaggio (progetti, artifact) |
| allineato | l'account personale ha la stessa versione del vault |
| da aggiornare | è cambiato nell'account d'ateneo dopo l'ultimo passaggio |
| escluso | colpito da una regola di esclusione: non entra nel vault |
| rimosso | tolto dall'account d'ateneo (file di memoria) |
| divergente | cambiato nell'account personale dopo l'ultimo passaggio: va scelto quale versione tenere |

## Riservatezza

- Il vault è un repository **privato**. Scrinium si rifiuta di collegarsi a un vault pubblico.
- Il token GitHub resta nell'archivio del browser del PC in cui lo inserisci; limitalo al solo `scrinium-vault`.
- Scrinium non ha un server: i file passano solo tra il tuo browser e il tuo repository o la tua cartella.
- Il repository dell'app, `scrinium`, è pubblico e non contiene mai dati: un controllo automatico blocca ogni file che somigli a un'esportazione.

