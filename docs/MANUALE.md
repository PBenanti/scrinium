# Guida di Scrinium

<!-- gruppo: Primi passi -->

Scrinium custodisce in un archivio tuo, il repository privato `scrinium-vault`, ciò che produci con Claude nell'account d'ateneo: skill, artifact, memoria, progetti e conversazioni. Poi ti aiuta a ricrearlo nell'account personale e a tenerlo allineato. Il vault è fatto di file semplici, Markdown e JSON, leggibili anche con Obsidian.

![L'app aperta sul Quadro. A sinistra le sezioni, raggruppate per frequenza d'uso; in alto a destra di ogni vista, «Guida» apre la parte di questa guida che la riguarda. Tutte le schermate usano dati inventati.](img/insieme.webp)

La barra laterale ha quattro gruppi. **Ogni settimana** raccoglie ciò che fai di solito: guardare il Quadro, la raccolta dall'account d'ateneo, il ripristino nell'account personale, l'importazione dei file. **Archivio** serve a consultare ciò che è nel vault. **Laboratorio** è per lavorare sulle skill e sui prompt. **Sistema** contiene il piano di uscita, le regole, le impostazioni e questa guida. Il numero accanto a Ripristino dice quanti elementi aspettano di essere portati nell'account personale; la casella in alto cerca in tutto il vault.

## Per cominciare
<!-- vista: inizio -->

La prima volta servono una ventina di minuti. I passi vanno fatti in quest'ordine.

1. Apri Scrinium in Edge o Chrome e installalo come app dal menu del browser («Installa Scrinium», oppure «App › Installa questo sito come app»).
2. In **Impostazioni** collega il vault: il repository GitHub con un token (consigliato, vedi qui sotto) oppure una cartella con il clone del repository.
3. In **Raccolta** scarica la skill `scrinium-raccolta` e caricala nell'account d'ateneo; poi, in una conversazione di quell'account, incolla il messaggio **Prima raccolta**.
4. Sempre nell'account d'ateneo incolla il messaggio **Pianificazione settimanale**: da allora la raccolta parte da sola ogni domenica sera.
5. In **Ripristino** scarica la skill `scrinium-ripristino` e caricala nell'account personale; poi incolla lì il messaggio **Ripristino**.
6. Una volta al mese chiedi l'esportazione dei dati dell'account d'ateneo e importala: porta le conversazioni complete.

### Il token di GitHub

Su GitHub apri Settings › Developer settings › Personal access tokens › **Fine-grained tokens** › «Generate new token». Alla voce **Repository access** scegli «Only select repositories» e seleziona `scrinium-vault`. Alla voce **Repository permissions** imposta **Contents** su «Read and write». Copia il token e incollalo in Impostazioni con proprietario `PBenanti`, repository `scrinium-vault` e ramo `main`, poi premi **Verifica e collega**.

> **Nota.** Scrinium controlla in tre passi che il repository esista, che sia privato e che il token possa scrivere. Ogni importazione diventa un solo commit.

Con la **cartella sul computer** invece clona `scrinium-vault` con GitHub Desktop (per esempio in Documenti) e scegli quella cartella: Scrinium scrive i file, il commit e il push li fai tu con GitHub Desktop.

## Il ritmo di ogni settimana
<!-- vista: ritmo -->

| Quando | Che cosa succede | Che cosa fai tu |
| --- | --- | --- |
| Domenica sera | La raccolta pianificata copia nel vault ciò che è cambiato nell'account d'ateneo e ti manda il resoconto | Niente |
| Lunedì | Il Quadro mostra che cosa è entrato e che cosa resta da portare | Leggi «Da fare» |
| Quando serve | Il ripristino porta nell'account personale skill, pagine, documenti e memoria | Incolli il messaggio **Ripristino** nell'account personale |
| Una volta al mese | L'esportazione porta le conversazioni complete | Chiedi l'esportazione e trascini i file in Importa |
| Dopo un aggiornamento dell'app | Il Quadro ti dice se una delle due skill è da ricaricare | Riscarichi la skill e la sostituisci nell'account |

## Gli stati
<!-- vista: stati -->

Ogni elemento del vault ha uno stato, con lo stesso colore in tutta l'app: nelle segnature accanto ai nomi e nelle barre del Quadro.

| Stato | Significato | Che cosa fare |
| --- | --- | --- |
| allineato | l'account personale ha la stessa versione del vault | niente |
| nuovo | nel vault, mai portato nell'account personale | ripristino |
| da aggiornare | cambiato nell'account d'ateneo dopo l'ultimo passaggio | ripristino |
| da fare a mano | richiede un tuo passaggio: progetti, artifact che la raccolta non può copiare | la sezione dell'elemento lo spiega |
| divergente | cambiato anche nell'account personale: le due versioni non coincidono | scegli quale tenere nell'Officina |
| escluso | colpito da una regola di esclusione, non entra nel vault | niente, oppure togli la regola |
| rimosso | tolto dall'account d'ateneo (file di memoria) | niente |

## Quadro
<!-- vista: quadro -->
<!-- gruppo: Ogni settimana -->

Il punto da cui partire. **Da fare** elenca solo ciò che chiede un tuo intervento, con il pulsante che porta dove farlo: una skill da ricaricare, gli elementi da portare nell'account personale, una raccolta che non è arrivata, un'esportazione vecchia. Quando tutto è in ordine la lista lo dice.

![Il Quadro: in alto le cose da fare, sotto lo scaffale con una riga per tipo di contenuto. La barra divide gli elementi per stato, nei colori della tabella degli stati.](img/quadro.webp)

**Nel vault** mostra per ogni tipo quanti elementi ci sono e in quale stato: più verde c'è nella barra, più l'account personale è allineato. Le conversazioni hanno una barra sola perché non si ripristinano, si consultano. Un clic su una riga apre la sezione. Sotto ci sono le ultime importazioni e le verifiche iniziali, che si chiudono da sole quando sono tutte spuntate.

## Raccolta
<!-- vista: raccolta -->

La raccolta è una skill, `scrinium-raccolta`, installata nell'account d'ateneo. Con gli strumenti di Claude legge le tue skill, i tuoi artifact, la memoria e le conversazioni recenti e li scrive nel vault con un commit. Nell'account non tocca nulla.

![La sezione Raccolta: il pulsante per scaricare la skill, i messaggi da incollare con il loro pulsante Copia, i verbali delle raccolte e le sintesi settimanali.](img/raccolta.webp)

1. Premi **Scarica la skill scrinium-raccolta** e caricala nell'account d'ateneo: Plugins (o Customize › Skills) › Add › Upload.
2. In una conversazione dell'account d'ateneo incolla **Prima raccolta**. La prima volta Claude chiede di collegare il repository `scrinium-vault`.
3. Incolla **Pianificazione settimanale**: la raccolta partirà da sola ogni domenica sera.
4. Per un progetto apri una conversazione **dentro** il progetto e incolla **Raccolta di un progetto**: Claude copia istruzioni e file di conoscenza.

| Contenuto | Come entra nel vault |
| --- | --- |
| Skill | Solo le tue, non quelle di Anthropic né quelle condivise; una versione nuova a ogni cambiamento |
| Documenti (Docs) | Esportati in Word |
| Pagine (artifact HTML) | Intere fino a 400 righe; le più lunghe le scarichi tu e le carichi in Artifact |
| Altri artifact (Slides, Sheets, Design) | Titolo e link; il file lo esporti dal suo editor e lo carichi in Artifact |
| Memoria | I file cambiati; quelli tolti dall'account si tolgono anche dal vault |
| Conversazioni | Una sintesi settimanale con decisioni, testi prodotti e questioni aperte |
| Progetti | Istruzioni e file di conoscenza, con la raccolta di un progetto |

Ogni raccolta lascia un **verbale** con i **mancanti**, ciò che non è stato possibile copiare. Se GitHub non è raggiungibile, Claude consegna un pacchetto ZIP: trascinalo in Importa.

> **Attenzione.** Le skill vanno usate in una conversazione su claude.ai, nel browser o nell'app, dove Claude ha Linux, Git e Node. In una sessione locale dell'app desktop su Windows la skill si ferma e chiede di ripetere la richiesta su claude.ai.

## Ripristino
<!-- vista: ripristino -->

Il ripristino è la skill `scrinium-ripristino`, installata nell'account **personale**. Porta lì ciò che la raccolta ha messo nel vault e registra nel vault che cosa ha portato.

![La sezione Ripristino: la skill da scaricare, i messaggi da incollare e l'elenco di ciò che resta da portare, diviso per tipo. In evidenza le skill cambiate nell'account personale.](img/ripristino.webp)

1. Premi **Scarica la skill scrinium-ripristino** e caricala nell'account personale.
2. In una conversazione dell'account personale incolla **Ripristino**. Claude ti mostra il piano e chiede conferma.
3. Porta ogni elemento come nella tabella e alla fine aggiorna il vault, con il resoconto e i link nuovi.

| Contenuto | Che cosa fa il ripristino |
| --- | --- |
| Skill | Ti consegna i file `.skill` da salvare; alla volta successiva le riconosce installate |
| Pagine | Le ripubblica come artifact privati dell'account personale |
| Documenti | Li importa come documenti Docs |
| Memoria | Scrive i file che mancano e unisce quelli che esistono, senza togliere nulla |
| Progetti | Te li elenca e ti rimanda a Progetti › Ricrea |

Il messaggio **Solo verifica** fa il controllo senza portare nulla. Per un artifact rifatto a mano c'è **Segna come portato**, con il link nuovo. Una skill cambiata nell'account personale risulta **divergente**: il ripristino non la sovrascrive e ti chiede quale versione tenere.

## Importa
<!-- vista: importa -->

Qui entrano i file che arrivano da fuori: l'esportazione ufficiale di claude.ai, le skill scaricate e i pacchetti di raccolta. Nulla viene scritto nel vault finché non premi **Scrivi nel vault** sotto l'anteprima.

![La sezione Importa: si trascinano i file nel riquadro o si scelgono dal computer.](img/importa.webp)

### L'esportazione dell'account d'ateneo

1. Su claude.ai dal computer apri **Settings › Privacy › Export data** e conferma.
2. L'email porta spesso solo l'**indice** dell'esportazione, un file `.json`. Trascinalo qui: Scrinium mostra i link ai file veri (`conversations-000.zip`, `memories-000.zip` e altri). Scaricali subito, tutti: i link scadono dopo 24 ore.
3. Trascina qui tutti i file scaricati insieme e controlla l'anteprima: conversazioni nuove, aggiornate e invariate, progetti, memoria, artifact.
4. Premi **Scrivi nel vault**. Le importazioni successive scrivono solo ciò che è cambiato.

> **Nota.** L'esportazione contiene conversazioni, progetti (con istruzioni e testi dei documenti, quando ci sono), memoria ed elenco degli artifact. Non contiene i file caricati come PDF o Word né il contenuto degli artifact: per quelli c'è la raccolta.

### Le skill

Da claude.ai: apri una skill, premi «…» accanto all'interruttore e scegli «Download»; trascina qui gli ZIP, anche molti insieme. Da una cartella: **Importa una cartella di skill**. Se la versione è già nel vault non cambia nulla; se è cambiata, Scrinium registra una versione nuova.

## Cerca
<!-- vista: cerca -->
<!-- gruppo: Archivio -->

Una sola ricerca in tutto il vault: conversazioni, sintesi settimanali, istruzioni e file dei progetti, memoria, skill, libreria, documenti Word, pagine e verbali. Si arriva qui anche scrivendo nella casella in alto nella barra laterale e premendo Invio.

![La ricerca: risultati raggruppati per tipo a sinistra, il testo completo a destra, con la parola cercata evidenziata nell'estratto.](img/cerca.webp)

Le parole si cercano tutte; una frase tra virgolette o tra caporali si cerca esatta: `algoretica «governo della tecnica»`. Maiuscole e accenti non contano. La prima ricerca prepara l'indice e richiede qualche secondo; poi il testo resta nel browser e si rilegge solo ciò che cambia. Da un risultato di tipo skill si passa all'Officina.

## Conversazioni
<!-- vista: conversazioni -->

Le conversazioni non si possono importare in claude.ai: restano nel vault, una per file, leggibili e cercabili. Arrivano con l'esportazione.

![L'archivio delle conversazioni: ricerca, filtro per progetto, ordinamento, elenco e lettura.](img/conversazioni.webp)

Il filtro limita l'elenco a un progetto; l'ordinamento può essere per pertinenza o per data. Ogni conversazione si scarica in Markdown.

## Cronologia
<!-- vista: cronologia -->

La linea del tempo delle conversazioni, ricavata dalle sintesi settimanali della raccolta: per ogni voce le decisioni, i testi prodotti e le questioni aperte. Serve a riprendere un libro o un corso dopo settimane.

![La cronologia di un progetto: in alto le ultime questioni aperte, sotto le voci dalla più recente.](img/cronologia.webp)

Scegli un progetto, oppure «Senza progetto», e filtra per parola. Una conversazione entra in un progetto quando la sintesi ne riporta il nome o quando l'esportazione la collega a quel progetto. La stessa cronologia è nella scheda di ogni progetto e si scarica in Markdown.

## Progetti
<!-- vista: progetti -->

claude.ai non permette di creare un progetto dall'esterno: lo crei tu, nell'account personale. Scrinium prepara tutto il resto e ti guida passo per passo.

![I progetti del vault, ciascuno con il suo stato e il numero di conversazioni e documenti.](img/progetti.webp)

1. Scegli il progetto e resta sulla scheda **Ricrea nell'account personale**.
2. Premi **Scarica il pacchetto del progetto**: istruzioni, file di conoscenza, il **dossier di continuità** (memoria e indice delle conversazioni) e il primo messaggio.
3. Segui i passi numerati, ciascuno con il suo pulsante Copia. Le spunte «fatto» restano salvate nel browser.
4. Alla fine incolla il link del nuovo progetto e premi **Segna come ricreato**.

![La procedura per ricreare un progetto: un passo per riquadro, con il testo da copiare e la spunta.](img/progetto-ricrea.webp)

Le altre schede mostrano istruzioni, conoscenza, conversazioni, memoria e cronologia del progetto. Se il progetto cambia nell'account d'ateneo, alla successiva importazione torna **da aggiornare**.

## Skill
<!-- vista: skill -->

Ogni skill con il suo stato, le sue versioni e i suoi file. Dalla scheda di una skill scarichi lo ZIP pronto per claude.ai e il preset per LM Studio.

![La scheda di una skill: stato, versioni registrate, file e pulsanti per lo ZIP e il preset.](img/skill.webp)

Per caricarla a mano nell'account personale: **Scarica lo ZIP per claude.ai**, poi nell'account Plugins (o Customize › Skills) › Add › Upload, infine **Segna come caricata nell'account personale**. Di solito lo fa il ripristino.

**Preset per LM Studio** scarica un file `.preset.json` con le istruzioni della skill come prompt di sistema; in LM Studio lo importi dal menu dei preset. Se la skill è molto lunga, i riferimenti più grandi vengono accorciati e Scrinium lo dice.

## Artifact
<!-- vista: artifact -->

Tutti gli artifact dell'account d'ateneo: dall'esportazione arrivano titolo e link, dalla raccolta il contenuto.

![L'elenco degli artifact con tipo, data, stato e azioni.](img/artifact.webp)

Le pagine si aprono in **Anteprima**, isolate dal resto dell'app; **Scarica** dà lo ZIP dei file. Per un artifact «da fare a mano» (Design, Slides, pagine lunghe) esportalo dal suo editor nell'account d'ateneo e caricalo con **Carica il file**.

## Memoria
<!-- vista: memoria -->

I file di memoria raccolti dall'account d'ateneo e la memoria dell'ultima esportazione. Di solito li porta il ripristino; a mano, **Copia il testo** li prepara per Settings › Your Claude › «Start import» nell'account personale.

![I file di memoria e, a destra, il contenuto di quello scelto.](img/memoria.webp)

## Officina delle skill
<!-- vista: officina -->
<!-- gruppo: Laboratorio -->

Per modificare una skill, provarla e confrontarne le versioni riga per riga. È anche il posto dove si sceglie tra le due versioni di una skill divergente.

![L'Officina: i file della skill a sinistra, l'editor a destra, sotto il confronto tra la versione del vault e la bozza, con le righe tolte in rosso e quelle aggiunte in verde.](img/officina.webp)

1. Scegli la skill e modifica i file. Le modifiche restano come bozza nel browser finché non le salvi o le scarti.
2. **Prova la bozza sul banco** esegue i casi del banco di prova con la bozza; gli esiti compaiono nel Banco di prova con la versione «bozza…».
3. **Salva come nuova versione** la scrive nel vault. Poi scarica lo ZIP e caricalo nell'account d'ateneo; nell'account personale la porta il ripristino.

**Confronta due versioni** mette a fronte due qualunque tra la versione del vault, la bozza, una versione caricata da file e, con il vault su GitHub, le versioni precedenti registrate nella cronologia.

### Una skill divergente

Scarica la sua versione dall'account personale (la skill › «…» › Download), caricala con **Carica una versione** e confrontala con quella del vault. Per tenere quella dell'account personale premi **Tieni la versione caricata**; per tenere quella del vault non serve fare nulla, il ripristino la riporterà nell'account personale.

> **Nota.** Finché l'account d'ateneo ha la versione vecchia, la raccolta non la riporta nel vault e la scheda della skill ricorda di caricarla anche lì.

## Banco di prova
<!-- vista: banco -->

Per vedere se una modifica a una skill migliora o peggiora la resa, prima di affidarle testi veri.

![Il banco di prova: il motore, i casi della skill scelta e gli esiti con versione, parole e Marker Score.](img/banco.webp)

1. Scegli il **motore**: LM Studio sul PC (nulla esce dal computer) oppure l'API di Anthropic con una tua chiave.
2. Scegli la skill e crea uno o più **casi**: un titolo, il testo da dare alla skill e che cosa ti aspetti.
3. **Esegui** un caso o tutti. Ogni esito resta nel vault con la versione della skill, il motore, le parole e, se la skill lo riporta, il Marker Score prima e dopo.
4. Dopo una modifica riesegui gli stessi casi, seleziona due esiti dello stesso caso e premi **Confronta i due selezionati**.

> **Nota.** Per LM Studio avvia il server locale nella sezione Developer e attiva «Enable CORS». Il modello riceve `SKILL.md` e i riferimenti testuali; gli script restano fuori, quindi una skill che produce file qui risponde con il solo testo.

## Libreria
<!-- vista: libreria -->

Prompt e istruzioni di progetto che funzionano, in un posto solo, da copiare nell'uno o nell'altro account.

![La libreria: ricerca, filtro per tipo, elenco delle voci e testo della voce scelta.](img/libreria.webp)

**Nuova voce** crea una voce con titolo, tipo ed etichette; la ricerca guarda titoli, etichette e testo. **Importa le istruzioni dei progetti** aggiunge le istruzioni dei progetti del vault che non sono ancora in libreria.

## Ponte con Obsidian
<!-- vista: ponte -->

Copia nel tuo vault di Obsidian, dentro la cartella `Scrinium/`, le sintesi settimanali, i verbali, istruzioni e memoria dei progetti, la libreria e, se lo scegli, le conversazioni complete.

![Il ponte con Obsidian: la cartella di destinazione e che cosa copiare.](img/ponte.webp)

A ogni esportazione si aggiornano solo le note cambiate, e fuori da `Scrinium/` non si tocca nulla. In Socius › Fonti aggiungi la cartella `Scrinium` del vault di Obsidian: sintesi e istruzioni entrano nella memoria dell'opera e nella ricerca di Socius.

## Piano di uscita
<!-- vista: uscita -->
<!-- gruppo: Sistema -->

Se l'account d'ateneo sta per finire: un resoconto di ciò che manca e una procedura per portare via tutto.

![Il piano di uscita: in alto quante voci mancano, sotto il resoconto voce per voce con il rimedio, in fondo la procedura da spuntare.](img/uscita.webp)

Il resoconto controlla la raccolta recente, l'esportazione con le conversazioni, gli artifact con il contenuto, i progetti con istruzioni e file, le skill e la memoria nell'account personale. Ogni voce rossa dice che cosa manca e come rimediare; il resoconto si scarica in Markdown.

1. Ricarica le due skill, se il Quadro lo chiede.
2. Esegui la **raccolta finale** nell'account d'ateneo: tutti gli artifact, senza limite per sessione. Se la sessione non basta, scrivi «continua».
3. Esegui la raccolta di ogni progetto, da una conversazione dentro ciascuno.
4. Chiedi l'**esportazione finale** e importala per intero.
5. Esegui il **ripristino finale** nell'account personale.
6. Scarica la **copia di sicurezza** del vault.

## Esclusioni
<!-- vista: esclusioni -->

Che cosa non deve entrare nel vault: per nome (titolo esatto), per link o per etichetta (un testo nel titolo, per esempio `#escludi`). Le regole valgono per la raccolta e per l'esportazione.

![Le regole di esclusione nelle tre colonne e, sotto, gli elementi del vault che colpiscono.](img/esclusioni.webp)

Dopo aver aggiunto o tolto una regola premi **Salva le regole**. I file entrati nel vault prima della regola restano dove sono.

## Impostazioni
<!-- vista: impostazioni -->

Dove sta il vault, la copia di sicurezza e la copia locale del testo.

![Le impostazioni: il vault in una cartella o su GitHub, la copia di sicurezza, la copia locale.](img/impostazioni.webp)

**Copia di sicurezza.** **Scarica il vault in ZIP** scarica tutti i file del vault in un unico archivio, da tenere su OneDrive o su un disco. Contiene dati personali, anche di terzi: conservalo con gli altri documenti riservati.

**Copia locale.** Per aprire in fretta conversazioni e ricerca, Scrinium tiene nel browser una copia del testo già letto. Si può svuotare senza perdere nulla.

### Aggiornamenti e versioni

L'app si aggiorna da sola: controlla all'apertura, quando torni sulla sua finestra e ogni mezz'ora. Se c'è una versione nuova compare in basso a sinistra **Versione nuova: ricarica**; il numero di versione, in basso a sinistra, apre la finestra con **Controlla aggiornamenti**. Le due skill installate negli account invece non si aggiornano da sole: quando sono più vecchie dell'app, il Quadro lo dice.

## Quando qualcosa non va
<!-- vista: problemi -->

| Che cosa vedi | Perché | Che cosa fare |
| --- | --- | --- |
| «Il token non vede il repository» (GitHub 404) | Il token è rimasto sui soli repository pubblici | Nel token, Repository access › Only select repositories › `scrinium-vault` |
| «Risorse non leggibili» | Al token manca il permesso sui contenuti | Repository permissions › Contents › Read and write |
| Una sezione nuova non compare | Il browser usa ancora la versione precedente | Premi «Versione nuova: ricarica», oppure chiudi e riapri l'app |
| La skill avvisa che non trova Git Bash | Sei in una sessione locale dell'app desktop | Ripeti la richiesta in una conversazione su claude.ai |
| Importa riconosce solo un indice | L'email porta l'indice, non i dati | Scarica entro 24 ore i file elencati e trascinali tutti insieme |
| Il Quadro chiede di ricaricare una skill | L'app è più nuova della skill installata | Riscaricala da Raccolta o Ripristino e sostituiscila nell'account |
| Una skill è divergente | È cambiata anche nell'account personale | Confrontala e scegli nell'Officina |
| Il banco non raggiunge LM Studio | Server spento o CORS non attivo | In LM Studio, Developer: avvia il server e attiva «Enable CORS» |

## Riservatezza
<!-- vista: riservatezza -->

Il vault è un repository **privato** e Scrinium si rifiuta di collegarsi a un vault pubblico. Il token GitHub resta nell'archivio del browser del PC in cui lo inserisci: limitalo al solo `scrinium-vault`. Scrinium non ha un server: i file passano solo tra il tuo browser e il tuo repository o la tua cartella. Il repository dell'app, `scrinium`, è pubblico e non contiene mai dati: un controllo automatico blocca ogni file che somigli a un'esportazione, e le schermate di questa guida usano un vault dimostrativo con dati inventati.
