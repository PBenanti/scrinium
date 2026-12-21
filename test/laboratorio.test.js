/* Prove della fase 4 e del controllo delle versioni. */
var C = require('../core.js');
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
var assert = require('assert');
var enc = new TextEncoder();

(async function () {
  // versioni
  assert.strictEqual(C.compareVersions('0.3.1', '0.4.0'), -1);
  assert.strictEqual(C.compareVersions('0.4.0', '0.4'), 0);
  assert.strictEqual(C.compareVersions('1.0.0', '0.9.9'), 1);
  var L = C.newLedger();
  assert.deepStrictEqual(C.routineWarnings(L, '0.4.0'), []);
  L.importazioni.push({ tipo: 'raccolta' });
  var w = C.routineWarnings(L, '0.4.0');
  assert.strictEqual(w.length, 1); assert.strictEqual(w[0].versione, '');
  L.items['skill:x'] = { tipo: 'skill', hashPersonal: 'h' };
  assert.strictEqual(C.routineWarnings(L, '0.4.0').length, 2);
  C.stampRoutine(L, 'raccolta', '0.4.0'); C.stampRoutine(L, 'ripristino', '0.3.1');
  w = C.routineWarnings(L, '0.4.0');
  assert.deepStrictEqual(w.map(function (x) { return x.skill + ' ' + x.versione; }), ['scrinium-ripristino 0.3.1']);
  var L2 = C.newLedger();
  await C.planHarvest([{ path: 'manifest.json', data: enc.encode(JSON.stringify({ scrinium: 'raccolta', versioneRoutine: '0.3.9' })) }], L2, { when: '2026-12-21T20:00:00Z' });
  assert.strictEqual(L2.routine.raccolta.versione, '0.3.9');
  await C.planHarvest([{ path: 'manifest.json', data: enc.encode(JSON.stringify({ scrinium: 'raccolta' })) }], L2, { routineVersion: C.VERSION });
  assert.strictEqual(L2.routine.raccolta.versione, C.VERSION);

  // gli script delle skill registrano la propria versione
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scrinium-v-'));
  var vault = path.join(tmp, 'vault'), st = path.join(tmp, 'raccolta');
  fs.mkdirSync(vault); fs.mkdirSync(st);
  fs.writeFileSync(path.join(vault, 'ledger.json'), JSON.stringify(C.newLedger()));
  fs.writeFileSync(path.join(st, 'manifest.json'), JSON.stringify({ scrinium: 'raccolta' }));
  var R = path.resolve(__dirname, '../routines');
  function node(script, args) { return cp.execFileSync(process.execPath, [path.join(R, script)].concat(args), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  assert.strictEqual(node('scrinium-raccolta/scripts/raccogli.js', ['--versione']).trim(), C.VERSION);
  node('scrinium-raccolta/scripts/raccogli.js', ['--vault', vault, '--staging', st]);
  var LV = JSON.parse(fs.readFileSync(path.join(vault, 'ledger.json')));
  assert.strictEqual(LV.routine.raccolta.versione, C.VERSION);
  node('scrinium-ripristino/scripts/ripristina.js', ['--verifica-skill', '--vault', vault, '--da', tmp]);
  LV = JSON.parse(fs.readFileSync(path.join(vault, 'ledger.json')));
  assert.strictEqual(LV.routine.ripristino.versione, C.VERSION);
  fs.rmSync(tmp, { recursive: true, force: true });

  // prompt di sistema da una skill
  var files = [
    { path: 'SKILL.md', text: '---\nname: humaniser-universal-it\ndescription: Revisione stilistica\n---\n# Humaniser\nIstruzioni principali.' },
    { path: 'references/lessico.md', text: 'Lessico sovrarappresentato: «cruciale», «fondamentale».' },
    { path: 'references/grande.md', text: new Array(5000).join('parola ') },
    { path: 'scripts/scan.py', text: 'print(1)' },
    { path: 'assets/logo.png', text: '' }
  ];
  var sp = C.skillSystemPrompt('humaniser-universal-it', files, { maxChars: 12000 });
  assert.ok(/Segui le istruzioni della skill «humaniser-universal-it» \(Revisione stilistica\)/.test(sp.prompt));
  assert.ok(sp.prompt.indexOf('=== references/lessico.md ===') !== -1);
  assert.ok(sp.prompt.indexOf('---\nname') === -1);
  assert.deepStrictEqual(sp.esclusi.sort(), ['assets/logo.png', 'scripts/scan.py']);
  assert.deepStrictEqual(sp.troncati, ['references/grande.md']);
  assert.ok(sp.prompt.length <= 12100);
  var pr = C.lmStudioPreset('humaniser-universal-it', sp.prompt);
  assert.strictEqual(pr.operation.fields[0].key, 'llm.prediction.systemPrompt');
  assert.strictEqual(pr.operation.fields[0].value, sp.prompt);
  assert.strictEqual(pr.identifier, 'scrinium-humaniser-universal-it');

  // casi ed esiti
  var c = C.parseCase(C.caseMd({ titolo: 'Op-ed GLP-1', skill: 'humaniser-universal-it', attese: 'Marker Score sotto 3', testo: 'Testo di prova: è cruciale.' }), 'banco/x/casi/op-ed.md');
  assert.strictEqual(c.titolo, 'Op-ed GLP-1'); assert.strictEqual(c.attese, 'Marker Score sotto 3'); assert.strictEqual(c.testo, 'Testo di prova: è cruciale.');
  var ind = C.indicators('Dashboard\nMarker Score: pre 7,4 → post 2.1\nTesto finale di cinque parole.');
  assert.strictEqual(ind.markerPre, 7.4); assert.strictEqual(ind.markerPost, 2.1);
  assert.ok(ind.parole >= 9);
  var when = '2026-12-21T20:15:00.000Z';
  var rp = C.resultPath('humaniser-universal-it', 'Op-ed GLP-1', when, 'abcdef1234567');
  assert.strictEqual(rp, 'banco/humaniser-universal-it/esiti/2026-12-21-20-15-00-op-ed-glp-1-abcdef12.md');
  var r = C.parseResult(C.resultMd({ caso: 'Op-ed GLP-1', skill: 'humaniser-universal-it', versione: 'abcdef1234567', motore: 'LM Studio', modello: 'qwen', data: when, secondi: 12, testo: 'Marker Score 6 → 2\nOk.' }));
  assert.strictEqual(r.markerPre, 6); assert.strictEqual(r.markerPost, 2); assert.strictEqual(r.versione, 'abcdef123456'); assert.strictEqual(r.secondi, 12);

  // libreria
  var e = C.parseLibrary(C.libraryMd({ titolo: 'Revisione op-ed', tipo: 'prompt', etichette: ['op-ed', 'Sole 24 Ore'], testo: 'Rivedi il testo.' }), 'libreria/revisione-op-ed.md');
  assert.deepStrictEqual(e.etichette, ['op-ed', 'Sole 24 Ore']);
  assert.strictEqual(e.tipo, 'prompt'); assert.strictEqual(e.testo, 'Rivedi il testo.');
  assert.strictEqual(C.libraryPath(e), 'libreria/revisione-op-ed.md');

  // note per Obsidian
  var n1 = C.obsidianNote('sintesi', { nome: '2026-W52.md', text: '# Sintesi\n- A' });
  assert.strictEqual(n1.path, 'Sintesi/2026-W52.md');
  assert.ok(/tags: \[scrinium, sintesi\]/.test(n1.text) && /# Sintesi/.test(n1.text));
  var n2 = C.obsidianNote('conversazione', { nome: 'x', text: C.frontmatter({ titolo: 'Algoretica: note', creata: '2026-12-01T10:00:00Z', link: 'https://claude.ai/chat/u' }) + '# Algoretica\n\n## Tu\n\nCiao' });
  assert.strictEqual(n2.path, 'Conversazioni/2026-12-01 Algoretica note.md');
  var n3 = C.obsidianNote('progetto', { nome: 'Corso EMH6', istruzioni: 'Rispondi in italiano.', memoria: 'Dodici settimane.' });
  assert.ok(/## Istruzioni\n\nRispondi in italiano\./.test(n3.text) && /## Memoria del progetto/.test(n3.text));
  assert.ok(/tags: \[scrinium, libreria, op-ed\]/.test(C.obsidianNote('libreria', { titolo: 'P', tipo: 'prompt', etichette: ['op-ed'], testo: 't' }).text));
  assert.throws(function () { C.obsidianNote('altro', {}); });
  console.log('laboratorio e versioni: tutte le prove superate');
})().catch(function (e) { console.error(e); process.exit(1); });
