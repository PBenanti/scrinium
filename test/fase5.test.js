/* Prove della fase 5: ricerca unica, cronologia, confronto, piano di uscita, raccolta che non torna indietro. */
var C = require('../core.js');
var JSZip = require('../vendor/jszip.min.js');
var assert = require('assert');
var enc = new TextEncoder();
function f(p, d) { return { path: p, data: typeof d === 'string' ? enc.encode(d) : d }; }

(async function () {
  // tipi dei file del vault
  assert.strictEqual(C.vaultKind('chats/normalized/2026/x.md').tipo, 'conversazione');
  assert.strictEqual(C.vaultKind('projects/corso-ab12cd34/conoscenza/Sillabo.docx').tipo, 'progetto');
  assert.strictEqual(C.vaultKind('projects/corso-ab12cd34/conoscenza.md'), null);
  assert.strictEqual(C.vaultKind('skills/h/references/a.md').tipo, 'skill');
  assert.strictEqual(C.vaultKind('skills/h/scripts/a.py'), null);
  assert.strictEqual(C.vaultKind('artifacts/x-1/Documento.docx').tipo, 'artifact');
  assert.strictEqual(C.vaultKind('ledger.json'), null);
  assert.strictEqual(C.htmlText('<style>x{}</style><h1>Titolo</h1><p>Uno &amp; due</p><script>z()</script>'), 'Titolo\n Uno & due');
  var z = new JSZip();
  z.file('word/document.xml', '<w:document><w:body><w:p><w:r><w:t>La tecnica</w:t></w:r><w:r><w:tab/><w:t>non è neutrale &amp; altro</w:t></w:r></w:p><w:p><w:r><w:t>Secondo</w:t></w:r></w:p></w:body></w:document>');
  var txt = await C.docxText(JSZip, await z.generateAsync({ type: 'uint8array' }));
  assert.strictEqual(txt, 'La tecnica\tnon è neutrale & altro\nSecondo');
  assert.strictEqual(C.vaultTitle('skills/humaniser/references/a.md', 'x'), 'humaniser · references/a.md');
  assert.strictEqual(C.vaultTitle('chats/normalized/2026/a.md', C.frontmatter({ titolo: 'Algoretica' })), 'Algoretica');
  var g = C.groupResults([{ doc: { kind: 'skill' } }, { doc: { kind: 'conversazione' } }, { doc: { kind: 'skill' } }]);
  assert.deepStrictEqual(g.map(function (x) { return x.tipo + x.risultati.length; }), ['conversazione1', 'skill2']);

  // cronologia
  var digest = '# Sintesi delle conversazioni — settimana 2026-W52\n\nIntro.\n\n## Capitolo 3 del Miraggio\n*21 dicembre 2026 · progetto «Il miraggio della macchina universale» · https://claude.ai/chat/aaaaaaaa-0000-4000-8000-000000000001*\n\n- **Decisioni:** tenere la struttura in tre parti.\n- **Testi prodotti:** bozza del §2.\n- **Questioni aperte:** verificare la citazione di Anders.\n\n## Op-ed GLP-1\n*19 dicembre 2026 · https://claude.ai/chat/bbbbbbbb-0000-4000-8000-000000000002*\n\n- **Decisioni:** taglio economico.\n- **Testi prodotti:** op-ed.\n- **Questioni aperte:** nessuna.\n';
  var es = C.parseDigest(digest, '2026-W52.md');
  assert.strictEqual(es.length, 2);
  assert.deepStrictEqual([es[0].data, es[0].progetto, es[0].settimana], ['2026-12-21', 'Il miraggio della macchina universale', '2026-W52']);
  assert.strictEqual(es[0].aperte, 'verificare la citazione di Anders.');
  assert.strictEqual(es[1].progetto, '');
  var proj = { uuid: 'p-econ', name: 'Corso EMH6' };
  var tl = C.projectTimeline(es, { uuid: 'p-mir', name: 'il miraggio della macchina UNIVERSALE' }, []);
  assert.deepStrictEqual(tl.map(function (e) { return e.titolo; }), ['Capitolo 3 del Miraggio']);
  var tl2 = C.projectTimeline(es, proj, [{ uuid: 'bbbbbbbb-0000-4000-8000-000000000002', project: 'p-econ' }]);
  assert.deepStrictEqual(tl2.map(function (e) { return e.titolo; }), ['Op-ed GLP-1']);
  var md = C.timelineMd('Miraggio', tl);
  assert.ok(/\*\*Ultime questioni aperte\*\* \(21 dicembre 2026\): verificare/.test(md) && /## 21 dicembre 2026 — Capitolo 3/.test(md));
  assert.strictEqual(C.parseItDate('3 marzo 2027'), '2027-03-03');

  // confronto riga per riga
  var A = 'uno\ndue\ntre\nquattro\ncinque', B = 'uno\ndue modificato\ntre\ncinque\nsei';
  var rows = C.diffLines(A, B);
  assert.deepStrictEqual(rows.filter(function (r) { return r.op !== '+'; }).map(function (r) { return r.testo; }).join('\n'), A);
  assert.deepStrictEqual(rows.filter(function (r) { return r.op !== '-'; }).map(function (r) { return r.testo; }).join('\n'), B);
  var h = C.diffHunks(rows, 1);
  assert.strictEqual(h.aggiunte, 2); assert.strictEqual(h.tolte, 2);
  assert.deepStrictEqual(C.diffLines('a\nb', 'a\nb').map(function (r) { return r.op; }), [' ', ' ']);
  assert.strictEqual(C.diffLines('', 'x').filter(function (r) { return r.op === '+'; }).length, 1);
  var big = []; for (var i = 0; i < 3000; i++) big.push('riga ' + i);
  var big2 = big.slice(); big2[1500] = 'cambiata'; big2.splice(10, 1);
  var t0 = Date.now(); var hb = C.diffHunks(C.diffLines(big.join('\n'), big2.join('\n')));
  assert.ok(Date.now() - t0 < 2000); assert.strictEqual(hb.tolte, 2); assert.strictEqual(hb.aggiunte, 1);
  var fs = C.diffFileSets([{ path: 'SKILL.md', text: 'a' }, { path: 'r/x.md', text: 'x' }], [{ path: 'SKILL.md', text: 'b' }, { path: 'r/y.md', text: 'y' }]);
  assert.deepStrictEqual(fs.map(function (x) { return x.path + ':' + x.stato; }), ['SKILL.md:cambiato', 'r/x.md:tolto', 'r/y.md:aggiunto']);

  // la raccolta non torna a una versione superata
  var L = C.newLedger();
  var v1 = [f('manifest.json', JSON.stringify({ scrinium: 'raccolta' })), f('skills/h/SKILL.md', '---\nname: h\n---\nv1')];
  await C.planHarvest(v1, L, { when: '2026-12-20T10:00:00Z' });
  var sk = C.findSkills([f('h/SKILL.md', '---\nname: h\n---\nv2 dall\'officina')]);
  var off = await C.planSkillImport(sk, L, { source: 'officina', when: '2026-12-21T10:00:00Z' });
  assert.deepStrictEqual(off.summary.aggiornate, ['h']);
  assert.ok(L.items['skill:h'].ateneoIndietro);
  var back = await C.planHarvest(v1, L, { when: '2026-12-22T10:00:00Z' });
  assert.deepStrictEqual(back.summary.skill.indietro, ['h']);
  assert.ok(!back.writes.some(function (w) { return /^skills\/h\/SKILL\.md$/.test(w.path); }));
  assert.ok(/versione superata nell'account d'ateneo/.test(back.report));
  var v2 = [f('manifest.json', JSON.stringify({ scrinium: 'raccolta' })), f('skills/h/SKILL.md', '---\nname: h\n---\nv2 dall\'officina')];
  var now = await C.planHarvest(v2, L, { when: '2026-12-23T10:00:00Z' });
  assert.deepStrictEqual(now.summary.skill.invariate, ['h']);
  assert.ok(!L.items['skill:h'].ateneoIndietro);

  // piano di uscita
  var R = C.exitReport(L, [], { now: Date.parse('2026-12-23T12:00:00Z') });
  var byT = {}; R.voci.forEach(function (v) { byT[v.titolo] = v; });
  assert.ok(byT['Raccolta recente'].ok);
  assert.ok(!byT['Esportazione recente con le conversazioni'].ok);
  assert.ok(!byT['Skill portate nell\'account personale'].ok);
  assert.ok(!R.pronto);
  assert.ok(/✗ Esportazione recente/.test(C.exitReportMd(R, '2026-12-23T12:00:00Z')));
  console.log('fase 5: tutte le prove superate');
})().catch(function (e) { console.error(e); process.exit(1); });

/* fase 6: figure nella guida */
(function () {
  var C6 = require('../core.js'), a6 = require('assert');
  var h = C6.mdToHtml('Testo prima.\n![Il Quadro con lo *scaffale*](img/quadro.webp)\nTesto dopo.');
  a6.ok(/<p>Testo prima.<\/p>\n<figure><img src="img\/quadro.webp" alt="Il Quadro con lo \*scaffale\*" loading="lazy"><figcaption>Il Quadro con lo <em>scaffale<\/em><\/figcaption><\/figure>\n<p>Testo dopo.<\/p>/.test(h), h);
  a6.ok(!/<img/.test(C6.mdToHtml('![x](javascript:alert(1))')));
  console.log('figure della guida: prove superate');
})();

/* fase 6: un aggiornamento della sola interfaccia non chiede di ricaricare le skill */
(function () {
  var C7 = require('../core.js'), a7 = require('assert');
  var L = C7.newLedger(); L.importazioni = [{ tipo: 'raccolta' }];
  C7.stampRoutine(L, 'raccolta', '0.5.0', '2026-12-21T10:00:00Z');
  a7.deepStrictEqual(C7.routineWarnings(L, C7.ROUTINE_MIN), []);
  a7.ok(C7.compareVersions(C7.VERSION, C7.ROUTINE_MIN) >= 0);
  C7.stampRoutine(L, 'raccolta', '0.4.0', '2026-12-21T10:00:00Z');
  a7.strictEqual(C7.routineWarnings(L, C7.ROUTINE_MIN)[0].app, C7.ROUTINE_MIN);
  console.log('versione minima delle skill: prove superate');
})();
