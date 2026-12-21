# Manuale di Scrinium

Scrinium custodisce in un archivio tuo, il vault privato `scrinium-vault`, ciò che produci con Claude nell'account d'ateneo, e ti aiuta a ricrearlo nell'account personale. Il vault è fatto di file semplici: Markdown, JSON e le cartelle delle skill, leggibili anche con Obsidian.

Questa è la versione della **fase 1**: importazione manuale, archivio, ricerca, skill e ricreazione dei progetti. La raccolta automatica dall'interno dell'account d'ateneo arriva con la fase 2.

## Per cominciare

1. Apri Scrinium in Edge o Chrome e installalo come app dal menu del browser («Installa Scrinium» o «App › Installa questo sito come app»).
2. Vai in **Impostazioni** e collega il vault in uno dei due modi descritti qui sotto.
3. Il **Quadro** mostra che cosa c'è nel vault e che cosa resta da portare nell'account personale.

**Repository GitHub** (consigliato, nulla da installare). Su GitHub crea un token *fine-grained* limitato al solo repository `scrinium-vault`, con il permesso «Contents: Read and write», e incollalo in Impostazioni. Scrinium controlla che il repository sia privato e che il token possa scrivere. Ogni importazione diventa un solo commit.

**Cartella sul computer**. Clona `scrinium-vault` con GitHub Desktop (per esempio in Documenti) e scegli quella cartella. Scrinium scrive i file; il commit e il push li fai tu con GitHub Desktop.

## Importare l'esportazione dell'account d'ateneo

1. Nell'account d'ateneo, su claude.ai dal computer, apri **Settings › Privacy › Export data** e conferma. Se la voce manca, l'organizzazione non ha attivato «Allow members to export their own data»: va chiesto a chi amministra l'account d'ateneo.
2. Arriva un'email con il link. Il link scade dopo 24 ore e a volte funziona una sola volta: scarica subito lo ZIP. Un'esportazione grande può arrivare in più ZIP.
3. In **Importa** trascina lo ZIP, o tutti gli ZIP insieme. Scrinium mostra che cosa entrerebbe nel vault: conversazioni nuove, aggiornate e invariate, progetti, memoria, artifact. Nulla viene scritto finché non premi **Scrivi nel vault**.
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

Dall'esportazione arrivano solo titolo e link degli artifact: il loro contenuto entrerà nel vault con la raccolta della fase 2. La sezione **Memoria** mostra la memoria dell'account d'ateneo; il pulsante **Copia il testo** la prepara per il flusso d'importazione della memoria dell'account personale.

## Gli stati

| Stato | Significato |
| --- | --- |
| nuovo | nel vault, mai portato nell'account personale |
| da fare a mano | richiede un tuo passaggio (progetti, artifact) |
| allineato | l'account personale ha la stessa versione del vault |
| da aggiornare | è cambiato nell'account d'ateneo dopo l'ultimo passaggio |

## Riservatezza

- Il vault è un repository **privato**. Scrinium si rifiuta di collegarsi a un vault pubblico.
- Il token GitHub resta nell'archivio del browser del PC in cui lo inserisci; limitalo al solo `scrinium-vault`.
- Scrinium non ha un server: i file passano solo tra il tuo browser e il tuo repository o la tua cartella.
- Il repository dell'app, `scrinium`, è pubblico e non contiene mai dati: un controllo automatico blocca ogni file che somigli a un'esportazione.

## Prossime fasi

- **Fase 2, raccolta**: una skill nell'account d'ateneo che ogni settimana copia nel vault skill, artifact, memoria, file dei progetti e una sintesi delle conversazioni.
- **Fase 3, ripristino**: una skill nell'account personale che ripubblica gli artifact, propone le skill e aggiorna la memoria.
- **Fase 4**: banco di prova delle skill, preset per LM Studio, ponte con Obsidian e Socius.
