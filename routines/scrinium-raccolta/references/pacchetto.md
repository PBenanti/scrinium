# Il pacchetto di raccolta

Cartella `raccolta/` (o ZIP con questa cartella alla radice). Solo `manifest.json` è obbligatorio.

```
raccolta/
├── manifest.json
├── skills/<cartella>/SKILL.md, …        copia integrale di ogni skill
├── artifacts/<id>/meta.json             { id, titolo, link, tipo, versione, aggiornato, nota }
├── artifacts/<id>/index.html, …         i file dell'artifact, se leggibili
├── memory/<percorso>.md                 un file per file di memoria, contenuto identico
├── projects/<cartella>/meta.json        { nome, uuid?, link?, descrizione?, mancanti: [] }
├── projects/<cartella>/istruzioni.md    istruzioni del progetto, alla lettera
├── projects/<cartella>/conoscenza/…     file di conoscenza del progetto
└── digests/<AAAA-Www>.md                sintesi delle conversazioni della settimana
```

## manifest.json

```json
{
  "scrinium": "raccolta",
  "modalita": "settimanale",
  "account": "ateneo",
  "sessione": "2026-12-21T21:43:00Z",
  "memoriaElenco": ["/profile.md", "/areas/corso.md"],
  "note": ["Raccolti 40 artifact su 120: gli altri alla prossima raccolta."],
  "mancanti": ["Artifact «Dispense»: tipo Docs, contenuto non leggibile"]
}
```

- `memoriaElenco` è l'elenco **completo** dei file di memoria dell'account (da memory_list), anche di quelli non copiati perché invariati: i file del vault che non vi compaiono risultano rimossi dall'account e si tolgono. In alternativa, `memoriaCompleta: true` dice che in `memory/` ci sono tutti i file.
- `note` finisce nel verbale; `mancanti` è l'elenco dei vuoti da colmare.

## Sintesi delle conversazioni

Una voce per conversazione, senza trascrizioni:

```markdown
# Sintesi delle conversazioni — settimana 2026-W52

## Titolo della conversazione
*21 dicembre 2026 · progetto «Nome» · https://claude.ai/chat/…*

- **Decisioni:** …
- **Testi prodotti:** …
- **Questioni aperte:** …
```
