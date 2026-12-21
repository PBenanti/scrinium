<p align="center"><img src="icons/icon-192.png" width="96" height="96" alt="Icona di Scrinium"></p>

# Scrinium

Archivio e ponte tra l'account Claude d'ateneo e quello personale. Custodisce in un repository privato conversazioni, progetti, skill, memoria e artifact, e aiuta a ricrearli nell'altro account.

Lo *scrinium* era la cassetta cilindrica in cui si custodivano i rotoli; per estensione, l'ufficio della cancelleria che conservava gli atti.

**App:** https://pbenanti.github.io/scrinium/ 

![Scrinium aperto sul Quadro, con dati dimostrativi](docs/img/insieme.webp)

## Che cosa fa

| Sezione | Che cosa fa |
| --- | --- |
| **Quadro** | Contenuto del vault per tipo e stato, ultime importazioni e raccolte, promemoria |
| **Raccolta** | La skill `scrinium-raccolta` da installare nell'account d'ateneo, i messaggi per avviarla e pianificarla, i verbali con i mancanti, le sintesi settimanali delle conversazioni |
| **Ripristino** | La skill `scrinium-ripristino` da installare nell'account personale, i messaggi per avviarla, l'elenco di ciò che resta da portare, la marcatura a mano |
| **Importa** | Esportazione ufficiale di claude.ai (anche in più ZIP), pacchetti di raccolta, skill scaricate (.zip, .skill), cartelle di skill; anteprima prima di scrivere |
| **Conversazioni** | Archivio cercabile per parole e frasi esatte, filtro per progetto, lettura e download in Markdown |
| **Progetti** | Istruzioni, conoscenza, conversazioni e memoria di ogni progetto; funzione **Ricrea** con pacchetto, dossier di continuità e procedura guidata |
| **Skill** | Registro con versioni e impronte; ZIP pronto da caricare nell'account personale |
| **Artifact** | Elenco completo, anteprima isolata delle pagine, documenti in Word, caricamento a mano di ciò che la raccolta non può copiare |
| **Memoria** | File di memoria raccolti e memoria dell'esportazione, pronti da copiare |
| **Banco di prova** | Casi di prova per ogni skill, eseguiti con LM Studio sul PC o con l'API di Anthropic; esiti con versione, Marker Score e confronto affiancato |
| **Libreria** | Prompt e istruzioni di progetto, con ricerca, etichette e importazione dalle istruzioni dei progetti |
| **Ponte Obsidian** | Sintesi, verbali, istruzioni, libreria e conversazioni nella cartella `Scrinium/` del vault di Obsidian, dove li trova anche Socius |
| **Cerca** | Una sola ricerca in conversazioni, sintesi, progetti, memoria, skill, libreria, documenti Word e pagine, con i risultati per tipo |
| **Cronologia** | Decisioni, testi prodotti e questioni aperte di ogni progetto, dalle sintesi settimanali; anche nella scheda del progetto |
| **Officina** | Modifica di una skill, prova sul banco, nuova versione per entrambi gli account, confronto riga per riga con le versioni precedenti e con quella dell'account personale |
| **Piano di uscita** | Procedura per portare via tutto se l'account d'ateneo finisce, con il resoconto di ciò che manca |
| **Esclusioni** | Regole per nome, link o etichetta, con l'elenco di ciò che colpiscono |

Ogni skill si scarica anche come preset per LM Studio; dalle Impostazioni il vault intero si scarica in ZIP come copia di sicurezza. Il progetto completo è in [SPEC.md](SPEC.md).

## Per cominciare

Servono un PC con Windows e il browser Edge o Chrome.

1. Apri l'app e installala dal menu del browser.
2. In **Impostazioni** collega il vault `PBenanti/scrinium-vault` (privato): con un token GitHub limitato a quel repository, oppure con la cartella in cui l'hai clonato.
3. In **Importa** trascina l'esportazione scaricata dall'account d'ateneo.

Il resto è nella [guida](docs/MANUALE.md), con le schermate di ogni sezione, disponibile anche dentro l'app alla voce **Guida** e dal collegamento in alto a destra di ogni vista. La struttura del codice è in [docs/ARCHITETTURA.md](docs/ARCHITETTURA.md).

## Riservatezza

- I dati stanno solo nel vault privato. Questo repository è pubblico e non contiene mai dati: un controllo automatico (`scripts/guardia.js`) lo verifica a ogni push.
- L'app non ha un server e non raccoglie statistiche: i file passano solo tra il browser e il vault.

## Licenza

PolyForm Noncommercial 1.0.0: ogni uso commerciale è vietato. Vedi [LICENSE.md](LICENSE.md) e [NOTICE.md](NOTICE.md). Per richieste: info@paolobenanti.com

«Claude» è un marchio di Anthropic; Scrinium è uno strumento personale indipendente.
