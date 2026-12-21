# Manuale di Scrinium

Scrinium custodisce in un archivio tuo, il vault privato `scrinium-vault`, ciò che produci con Claude nell'account d'ateneo, e ti aiuta a ricrearlo nell'account personale. Il vault è fatto di file semplici: Markdown, JSON e le cartelle delle skill, leggibili anche con Obsidian.

Questa è la versione della **fase 3**: oltre all'importazione, all'archivio e alla **raccolta** automatica dall'account d'ateneo, c'è il **ripristino** nell'account personale.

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

## Prossime fasi

- **Fase 4**: banco di prova delle skill, preset per LM Studio, ponte con Obsidian e Socius.
