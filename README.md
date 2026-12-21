<p align="center"><img src="icons/icon-192.png" width="96" height="96" alt="Icona di Scrinium"></p>

# Scrinium

Archivio e ponte tra l'account Claude d'ateneo e quello personale. Custodisce in un repository privato conversazioni, progetti, skill, memoria e artifact, e aiuta a ricrearli nell'altro account.

Lo *scrinium* era la cassetta cilindrica in cui si custodivano i rotoli; per estensione, l'ufficio della cancelleria che conservava gli atti.

**App:** https://pbenanti.github.io/scrinium/ (dopo l'attivazione di GitHub Pages)

## Che cosa fa (fasi 1, 2 e 3)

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
| **Esclusioni** | Regole per nome, link o etichetta, con l'elenco di ciò che colpiscono |

Il resto del progetto (banco di prova delle skill, LM Studio, ponte con Obsidian e Socius) è in [SPEC.md](SPEC.md).

## Per cominciare

Servono un PC con Windows e il browser Edge o Chrome.

1. Apri l'app e installala dal menu del browser.
2. In **Impostazioni** collega il vault `PBenanti/scrinium-vault` (privato): con un token GitHub limitato a quel repository, oppure con la cartella in cui l'hai clonato.
3. In **Importa** trascina l'esportazione scaricata dall'account d'ateneo.

Il resto è nel [manuale](docs/MANUALE.md), disponibile anche dentro l'app alla sezione **Guida**. La struttura del codice è in [docs/ARCHITETTURA.md](docs/ARCHITETTURA.md).

## Riservatezza

- I dati stanno solo nel vault privato. Questo repository è pubblico e non contiene mai dati: un controllo automatico (`scripts/guardia.js`) lo verifica a ogni push.
- L'app non ha un server e non raccoglie statistiche: i file passano solo tra il browser e il vault.

## Licenza

PolyForm Noncommercial 1.0.0: ogni uso commerciale è vietato. Vedi [LICENSE.md](LICENSE.md) e [NOTICE.md](NOTICE.md). Per richieste: info@paolobenanti.com

«Claude» è un marchio di Anthropic; Scrinium è uno strumento personale indipendente.
