/* Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Vault dimostrativo: dati del tutto inventati, per le schermate della guida e le prove dell'interfaccia.
   Non legge nulla del vault reale. Scrive un JSON { percorso: base64 } nel file indicato, fuori dal repository.
   Uso: node scripts/vault-dimostrativo.js /tmp/vault-dimostrativo.json */
var C = require('../core.js');
var fs = require('fs');
var enc = new TextEncoder();
var out = process.argv[2];
if (!out) { console.error('Indica il file di uscita, per esempio /tmp/vault-dimostrativo.json'); process.exit(1); }

function f(path, data) { return { path: path, data: typeof data === 'string' ? enc.encode(data) : data }; }
var files = {};
function apply(writes) { writes.forEach(function (w) { if (w.remove) delete files[w.path]; else files[w.path] = typeof w.data === 'string' ? enc.encode(w.data) : w.data; }); }

var P1 = 'd1000000-0000-4000-8000-000000000001', P2 = 'd1000000-0000-4000-8000-000000000002', P3 = 'd1000000-0000-4000-8000-000000000003';
var TITOLI = [
  ['Lezione 4: responsabilità e progettazione', P1], ['Domande d\'esame, prima parte', P1], ['Slide sul caso dei veicoli autonomi', P1], ['Calendario del corso', P1],
  ['Capitolo 2: la città e le macchine', P2], ['Schedario: fonti sul lavoro', P2], ['Capitolo 3, seconda stesura', P2], ['Indice ragionato', P2],
  ['Puntata sul diritto all\'oblio', P3], ['Scaletta della puntata 12', P3], ['Note per l\'intervista', P3],
  ['Op-ed sui dati sanitari', ''], ['Prefazione a un volume collettaneo', ''], ['Lettera al comitato scientifico', ''], ['Abstract per il convegno di primavera', ''],
  ['Revisione di un articolo per una rivista', ''], ['Traduzione di una nota tecnica', ''], ['Appunti sulla governance dei modelli', '']
];
var convs = TITOLI.map(function (t, i) {
  var day = '2026-' + String(9 + (i % 4)).padStart(2, '0') + '-' + String(2 + (i * 3) % 26).padStart(2, '0');
  return {
    uuid: 'c1000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'), name: t[0], project_uuid: t[1] || undefined,
    created_at: day + 'T09:00:00Z', updated_at: day + 'T10:30:00Z',
    chat_messages: [
      { uuid: 'h' + i, sender: 'human', created_at: day + 'T09:00:00Z', content: [{ type: 'text', text: 'Riprendiamo «' + t[0] + '». Vorrei un testo in italiano, con un periodo ampio e un registro filosofico, che tenga insieme la tradizione e le domande della tecnica di oggi.' }] },
      { uuid: 'a' + i, sender: 'assistant', created_at: day + 'T09:02:00Z', content: [{ type: 'text', text: 'Ecco una prima stesura. La tecnica non è uno strumento neutrale che si aggiunge a una vita già data: ne riordina le possibilità, e per questo chiede istituzioni capaci di governarla. Propongo tre passaggi, dalla definizione del problema alla responsabilità di chi progetta.' }] }
    ]
  };
});
var projects = [
  { uuid: P1, name: 'Corso di etica della tecnologia', description: 'Corso magistrale, dodici settimane', prompt_template: 'Rispondi in italiano, registro accademico. Le dispense seguono il manuale adottato; cita sempre il capitolo.', created_at: '2026-09-01T00:00:00Z', updated_at: '2026-12-15T00:00:00Z', docs: [{ filename: 'Programma del corso.md', content: '# Programma\n\nDodici settimane, una lezione e un seminario a settimana.' }, { filename: 'Criteri di valutazione.md', content: '# Criteri\n\nEsame orale e una relazione scritta.' }] },
  { uuid: P2, name: 'Saggio sulla città e le macchine', description: 'Saggio per un editore di cultura', prompt_template: 'Scrivi in italiano con periodo ipotattico. Niente elenchi puntati nel corpo del testo.', created_at: '2026-09-10T00:00:00Z', updated_at: '2026-12-18T00:00:00Z', docs: [{ filename: 'Schedario bibliografico.md', content: '# Schedario\n\nFonti classiche e contemporanee sulla città e il lavoro.' }] },
  { uuid: P3, name: 'Podcast settimanale', description: 'Script delle puntate', prompt_template: 'Testo da leggere ad alta voce, frasi brevi.', created_at: '2026-10-01T00:00:00Z', updated_at: '2026-12-19T00:00:00Z', docs: [] }
];
var memories = [{ conversations_memory: 'Docente di filosofia morale. Scrive saggi, op-ed e narrativa in italiano.', project_memories: {} }];
var artifacts = [
  { uuid: 'demo-quiz', title: 'Costruttore di quiz', url: 'https://claude.ai/artifact/demo-quiz', created_at: '2026-11-20T00:00:00Z', updated_at: '2026-11-23T00:00:00Z' },
  { uuid: 'demo-gobbo', title: 'Teleprompter', url: 'https://claude.ai/artifact/demo-gobbo', created_at: '2026-12-18T00:00:00Z' }
];

var SKILLS = {
  'revisione-stilistica': ['Revisione stilistica di testi in italiano: individua le espressioni sintetiche e riporta il testo alla voce dell\'autore.', 'Revisione stilistica'],
  'editoriale-settimanale': ['Editoriale per la rubrica settimanale: struttura, registro e file Word.', 'Editoriale'],
  'post-newsletter': ['Post per la newsletter e teaser per i social.', 'Newsletter'],
  'scrivi-capitolo': ['Un capitolo di narrativa di circa 3.000 parole da outline e bibbia del mondo.', 'Capitolo'],
  'script-podcast': ['Script della puntata del podcast, pronto per la sintesi vocale.', 'Podcast'],
  'dispense-corso': ['Dispense settimanali del corso a partire dal manuale adottato.', 'Dispense']
};
function skillMd(name, d, extra) { return '---\nname: ' + name + '\ndescription: ' + d[0] + '\n---\n# ' + d[1] + '\n\n## Procedura\n\n1. Leggi il testo e individua il profilo di destinazione.\n2. Applica le regole del profilo, una famiglia alla volta.\n3. Riporta le modifiche e i vuoti informativi da colmare.\n\n## Regole\n\nNon aggiungere informazioni assenti dal materiale. Mantieni il periodo lungo quando regge.\n' + (extra || ''); }

(async function () {
  var ledger = C.newLedger();
  var exp = await C.planExportImport({ files: [
    { path: 'conversations.json', text: JSON.stringify(convs) }, { path: 'projects.json', text: JSON.stringify(projects) },
    { path: 'memories.json', text: JSON.stringify(memories) }, { path: 'artifacts.json', text: JSON.stringify(artifacts) }
  ] }, ledger, { when: '2026-12-14T18:00:00.000Z' });
  apply(exp.writes);
  var projectIndex = JSON.parse(enc.encode ? new TextDecoder().decode(files['projects/index.json']) : '[]');

  var pk = [f('raccolta/manifest.json', JSON.stringify({ scrinium: 'raccolta', modalita: 'completa', account: 'ateneo', sessione: '2026-12-21T08:40:00Z', memoriaCompleta: true, versioneRoutine: C.VERSION, note: ['Raccolta completa della settimana 52.'], mancanti: ['Artifact «Copertina della puntata»: tipo Design, da scaricare a mano'] }))];
  Object.keys(SKILLS).forEach(function (k) {
    pk.push(f('raccolta/skills/' + k + '/SKILL.md', skillMd(k, SKILLS[k])));
    pk.push(f('raccolta/skills/' + k + '/references/esempi.md', '# Esempi\n\nDue brevi esempi prima e dopo la revisione.\n'));
  });
  pk.push(f('raccolta/artifacts/demo-quiz/meta.json', JSON.stringify({ id: 'demo-quiz', titolo: 'Costruttore di quiz', link: 'https://claude.ai/artifact/demo-quiz', tipo: 'html', versione: 'v4', aggiornato: '2026-11-23T00:00:00Z' })));
  pk.push(f('raccolta/artifacts/demo-quiz/index.html', '<!DOCTYPE html><html lang="it"><meta charset="utf-8"><title>Costruttore di quiz</title><body style="font:16px system-ui;padding:24px"><h1>Costruttore di quiz</h1><p>Banca di domande per le prove del corso.</p></body></html>'));
  pk.push(f('raccolta/artifacts/demo-gobbo/meta.json', JSON.stringify({ id: 'demo-gobbo', titolo: 'Teleprompter', link: 'https://claude.ai/artifact/demo-gobbo', tipo: 'html', versione: 'v2', aggiornato: '2026-12-18T00:00:00Z' })));
  pk.push(f('raccolta/artifacts/demo-gobbo/index.html', '<!DOCTYPE html><html lang="it"><meta charset="utf-8"><title>Teleprompter</title><body style="font:28px system-ui;background:#111;color:#eee;padding:40px"><p>Testo della puntata che scorre.</p></body></html>'));
  pk.push(f('raccolta/artifacts/demo-cop/meta.json', JSON.stringify({ id: 'demo-cop', titolo: 'Copertina della puntata', link: 'https://claude.ai/artifact/demo-cop', tipo: 'Design', versione: 'v1', nota: 'Design: da scaricare a mano' })));
  pk.push(f('raccolta/artifacts/demo-disp/meta.json', JSON.stringify({ id: 'demo-disp', titolo: 'Dispense della settimana 6', link: 'https://claude.ai/artifact/demo-disp', tipo: 'Docs', versione: 'v3' })));
  var mem = {
    'profile.md': '---\nname: profile\ndescription: Chi è\n---\n- [stated] docente di filosofia morale\n- [stated] scrive saggi, op-ed e narrativa',
    'preferences.md': '---\nname: preferences\ndescription: Come rispondere\n---\n- [stated] prosa ipotattica, niente elenchi nel corpo del testo',
    'areas/corso-etica.md': '---\nname: corso-etica\ndescription: Corso di etica della tecnologia\n---\n- [stated] dodici settimane, esame orale',
    'areas/saggio-citta.md': '---\nname: saggio-citta\ndescription: Saggio sulla città e le macchine\n---\n- [stated] capitoli 1–3 in stesura',
    'areas/podcast.md': '---\nname: podcast\ndescription: Podcast settimanale\n---\n- [stated] una puntata a settimana',
    'topics/scrittura.md': '---\nname: scrittura\ndescription: Convenzioni di scrittura\n---\n- [stated] virgolette a caporale nei dialoghi'
  };
  Object.keys(mem).forEach(function (k) { pk.push(f('raccolta/memory/' + k, mem[k])); });
  pk.push(f('raccolta/projects/corso/meta.json', JSON.stringify({ nome: 'Corso di etica della tecnologia', uuid: P1, link: 'https://claude.ai/project/' + P1, mancanti: [] })));
  pk.push(f('raccolta/projects/corso/istruzioni.md', projects[0].prompt_template + '\n'));
  pk.push(f('raccolta/projects/corso/conoscenza/Programma del corso.md', projects[0].docs[0].content));
  pk.push(f('raccolta/projects/corso/conoscenza/Criteri di valutazione.md', projects[0].docs[1].content));
  pk.push(f('raccolta/projects/saggio/meta.json', JSON.stringify({ nome: 'Saggio sulla città e le macchine', uuid: P2, link: 'https://claude.ai/project/' + P2, mancanti: ['Mappa della città.pdf: file non leggibile dalla sessione'] })));
  pk.push(f('raccolta/projects/saggio/istruzioni.md', projects[1].prompt_template + '\n'));
  pk.push(f('raccolta/projects/saggio/conoscenza/Schedario bibliografico.md', projects[1].docs[0].content));
  var weeks = [['2026-W50', '8 dicembre 2026'], ['2026-W51', '15 dicembre 2026'], ['2026-W52', '21 dicembre 2026']];
  var dig = [
    [['Lezione 4: responsabilità e progettazione', 'Corso di etica della tecnologia', 'struttura della lezione in tre parti, con il caso dei veicoli autonomi al centro', 'scaletta e dispense della lezione 4', 'quale lettura assegnare per il seminario'],
     ['Capitolo 2: la città e le macchine', 'Saggio sulla città e le macchine', 'il capitolo apre con la fabbrica e chiude con la piattaforma', 'prima stesura, circa 6.000 parole', 'verificare due citazioni dello schedario']],
    [['Domande d\'esame, prima parte', 'Corso di etica della tecnologia', 'trenta domande, dieci per modulo', 'banca di domande nel costruttore di quiz', 'tarare la difficoltà del secondo modulo'],
     ['Puntata sul diritto all\'oblio', 'Podcast settimanale', 'tono più narrativo, due esempi concreti', 'script della puntata 11', ''],
     ['Op-ed sui dati sanitari', '', 'tesi centrale sul consenso informato come pratica e non come modulo', 'op-ed di 5.000 battute e teaser', 'scegliere il titolo con la redazione']],
    [['Capitolo 3, seconda stesura', 'Saggio sulla città e le macchine', 'spostare la sezione sul lavoro di cura alla fine del capitolo', 'seconda stesura del capitolo 3', 'manca la nota sul dibattito degli anni Settanta'],
     ['Scaletta della puntata 12', 'Podcast settimanale', 'la puntata esce lunedì', 'scaletta e domande per l\'ospite', 'confermare la registrazione di giovedì'],
     ['Lezione 6: algoritmi e decisione pubblica', 'Corso di etica della tecnologia', 'seminario con lavoro a gruppi', 'dispense della settimana 6', 'preparare la griglia di valutazione dei gruppi']]
  ];
  weeks.forEach(function (w, i) {
    var md = '# Sintesi delle conversazioni — settimana ' + w[0] + '\n';
    dig[i].forEach(function (e, j) {
      md += '\n## ' + e[0] + '\n*' + w[1] + (e[1] ? ' · progetto «' + e[1] + '»' : '') + ' · https://claude.ai/chat/demo-' + i + '-' + j + '*\n\n- **Decisioni:** ' + e[2] + '\n- **Testi prodotti:** ' + e[3] + '\n' + (e[4] ? '- **Questioni aperte:** ' + e[4] + '\n' : '');
    });
    pk.push(f('raccolta/digests/' + w[0] + '.md', md));
  });
  var h = await C.planHarvest(pk, ledger, { when: '2026-12-21T08:42:00.000Z', exclusions: C.emptyRules(), projectIndex: projectIndex, routineVersion: C.VERSION });
  apply(h.writes);
  ledger = h.ledger || ledger;

  // ripristino parziale nell'account personale
  Object.keys(ledger.items).forEach(function (id) {
    var it = ledger.items[id];
    if (/^memory:/.test(id) || id === 'skill:revisione-stilistica' || id === 'skill:dispense-corso' || id === 'skill:post-newsletter' || id === 'artifact:demo-quiz') C.markRestored(ledger, id, /^artifact/.test(id) ? { linkPersonale: 'https://claude.ai/artifact/demo-personale' } : {}, '2026-12-21T09:30:00.000Z');
  });
  if (ledger.items['skill:editoriale-settimanale']) { ledger.items['skill:editoriale-settimanale'].stato = 'divergente'; ledger.items['skill:editoriale-settimanale'].hashPersonal = 'personale-diverso'; }
  if (ledger.items['skill:scrivi-capitolo']) { ledger.items['skill:scrivi-capitolo'].stato = 'divergente'; ledger.items['skill:scrivi-capitolo'].hashPersonal = 'personale-diverso'; }
  C.stampRoutine(ledger, 'ripristino', C.VERSION, '2026-12-21T09:30:00.000Z');

  // banco di prova e libreria
  files['banco/revisione-stilistica/casi/paragrafo-di-op-ed.md'] = enc.encode(C.caseMd({ titolo: 'Paragrafo di op-ed', skill: 'revisione-stilistica', attese: 'Marker Score sotto 2, nessuna informazione nuova', testo: 'In un mondo sempre più interconnesso, la tecnologia rappresenta non solo una sfida ma anche un\'opportunità straordinaria.', creato: '2026-12-19T10:00:00.000Z' }));
  files['banco/revisione-stilistica/casi/nota-istituzionale.md'] = enc.encode(C.caseMd({ titolo: 'Nota istituzionale', skill: 'revisione-stilistica', attese: 'Registro sobrio, periodo ampio', testo: 'Il presente documento intende delineare un quadro complessivo e articolato delle iniziative in corso.', creato: '2026-12-19T10:05:00.000Z' }));
  var hs = ledger.items['skill:revisione-stilistica'].hashHarvest;
  [['Paragrafo di op-ed', '2026-12-19T10:20:00.000Z', 'Marker Score pre 6,5 post 1,5\n\nLa tecnologia ci mette davanti a una sfida, ed è anche l\'occasione di ripensare le istituzioni che dovrebbero governarla.', 41],
   ['Nota istituzionale', '2026-12-19T10:22:00.000Z', 'Marker Score pre 4 post 1\n\nIl documento descrive le iniziative in corso e le loro ragioni.', 28]].forEach(function (r) {
    files[C.resultPath('revisione-stilistica', r[0], r[1], hs)] = enc.encode(C.resultMd({ caso: r[0], skill: 'revisione-stilistica', versione: hs, motore: 'LM Studio', modello: 'modello locale', data: r[1], secondi: r[3], testo: r[2] }));
  });
  [['Riassunto per il comitato', 'prompt', ['istituzionale'], 'Riassumi il documento in una pagina per un comitato scientifico: tesi, dati, decisioni richieste.'],
   ['Istruzioni del corso', 'istruzioni', ['corso'], projects[0].prompt_template],
   ['Revisione di una tesi', 'prompt', ['tesi', 'revisione'], 'Leggi il capitolo e segnala, senza riscriverlo, i punti in cui l\'argomento perde il filo.']].forEach(function (e) {
    var x = { titolo: e[0], tipo: e[1], etichette: e[2], testo: e[3], aggiornato: '2026-12-20T10:00:00.000Z' };
    files[C.libraryPath(x)] = enc.encode(C.libraryMd(x));
  });
  ledger.aggiornato = '2026-12-21T09:30:00.000Z';
  files['ledger.json'] = enc.encode(JSON.stringify(ledger, null, 2));
  files['exclusions.yaml'] = enc.encode(C.serializeExclusions({ per_nome: ['Diario personale'], per_link: [], per_etichetta: ['#escludi'] }));
  var json = {};
  Object.keys(files).forEach(function (p) { json[p] = Buffer.from(files[p]).toString('base64'); });
  fs.writeFileSync(out, JSON.stringify(json));
  console.log('Vault dimostrativo: ' + Object.keys(files).length + ' file in ' + out);
})().catch(function (e) { console.error(e); process.exit(1); });
