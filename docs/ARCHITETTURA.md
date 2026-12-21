# Architettura di Scrinium

Il progetto completo è descritto in [SPEC.md](../SPEC.md). Qui la struttura del codice della fase 1.

## File

| File | Ruolo |
| --- | --- |
| `core.js` | Nucleo senza dipendenze dal browser: lettura dell'esportazione di claude.ai, Markdown delle conversazioni, ledger, piano delle scritture, skill, pacchetto e dossier dei progetti, ricerca, Markdown → HTML. Gira anche in Node per le prove |
| `store.js` | Accesso al vault: cartella locale (File System Access API) o repository GitHub (API REST, un commit per importazione); archivio del browser (IndexedDB) per impostazioni e copia locale del testo |
| `app.js` | Interfaccia: Quadro, Importa, Conversazioni, Progetti con «Ricrea», Skill, Artifact, Memoria, Impostazioni, Guida |
| `sw.js` | Service worker «prima la rete»: l'app installata si aggiorna da sola e funziona senza rete |
| `scripts/guardia.js` | Controllo in CI: nessun dato del vault nel repository pubblico |
| `test/` | Prove del nucleo su un'esportazione sintetica |

Nessuna fase di build, nessun pacchetto npm in esecuzione: file statici serviti da GitHub Pages, come Socius.

## Flusso di un'importazione

1. I file trascinati vengono letti nel browser; gli ZIP con JSZip.
2. `core.planExportImport` o `core.planSkillImport` calcolano, su una copia del ledger, l'elenco delle scritture e un riepilogo. Nulla è ancora scritto.
3. Alla conferma, `store.commit` esegue le scritture: nella cartella, file per file; su GitHub, alberi a blocchi e un solo commit.
4. Il ledger aggiornato diventa quello corrente solo se la scrittura riesce.

## Il vault

```
ledger.json            stato di ogni elemento (hash raccolto, hash ripristinato, stato)
chats/index.json       indice delle conversazioni
chats/normalized/AAAA/ una conversazione per file, Markdown con intestazione
chats/exports/DATA/    file JSON originali dell'esportazione (facoltativi)
projects/index.json    indice dei progetti
projects/<nome>/       progetto.md, istruzioni.md, conoscenza.md, conoscenza/, memoria.md
skills/<nome>/         cartella completa della skill e .scrinium.json con le versioni
memory/export/         memoria dell'account dall'esportazione
```

## Identificativi nel ledger

`chat:<uuid>`, `project:<uuid>`, `skill:<cartella>`, `artifact:<uuid o link>`, `memory:account`.

Lo stato si calcola dalle impronte: `nuovo` (mai ripristinato), `manuale` (richiede un passaggio a mano), `allineato` (hash ripristinato = hash raccolto), `da-aggiornare`, `divergente` (fase 3), `escluso` (fase 2).

## Prove

```
node scripts/guardia.js
for f in test/*.test.js; do node "$f"; done
```

Il formato dell'esportazione è ricostruito da fonti pubbliche e il parser è tollerante alle varianti. Va confermato su un'esportazione reale: le prove usano `test/fixture.js`, da aggiornare con la forma vera (anonimizzata) appena disponibile.
