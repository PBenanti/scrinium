var C = require('../core.js');
var F = require('./fixture.js');
var assert = require('assert');
var enc = new TextEncoder();
function f(path, data) { return { path: path, data: typeof data === 'string' ? enc.encode(data) : data }; }
function pkg(prefix, extra, manifest) {
  return [f(prefix + 'manifest.json', JSON.stringify(Object.assign({ scrinium: 'raccolta', modalita: 'settimanale', account: 'ateneo', memoriaCompleta: true, note: ['GitHub disponibile'] }, manifest || {})))].concat(extra.map(function (x) { return f(prefix + x[0], x[1]); }));
}

(async function () {
  // esclusioni
  var r = C.parseExclusions('# commento\nper_nome:\n  - "Diario personale"\n  - Altro\nper_link: []\nper_etichetta: ["#escludi", \'privato\']\n');
  assert.deepStrictEqual(r, { per_nome: ['Diario personale', 'Altro'], per_link: [], per_etichetta: ['#escludi', 'privato'] });
  assert.deepStrictEqual(C.parseExclusions(C.serializeExclusions(r)), r);
  assert.strictEqual(C.isExcluded(r, { titolo: 'diario PERSONALE' }), 'per nome');
  assert.strictEqual(C.isExcluded(r, { titolo: 'Note #escludi' }), 'per etichetta «#escludi»');
  assert.strictEqual(C.isExcluded({ per_nome: [], per_link: ['https://claude.ai/chat/x/'], per_etichetta: [] }, { titolo: 'a', link: 'https://claude.ai/chat/x' }), 'per link');
  assert.strictEqual(C.isExcluded(r, { titolo: 'Corso' }), '');
  // il file iniziale del vault
  var initial = '# Scrinium\n# per_nome:\n#   - "x"\nper_nome: []\nper_link: []\nper_etichetta: ["#escludi"]\n';
  assert.deepStrictEqual(C.parseExclusions(initial), { per_nome: [], per_link: [], per_etichetta: ['#escludi'] });
  assert.strictEqual(C.isoWeek('2026-12-21'), '2026-W52');
  assert.strictEqual(C.isoWeek('2027-01-01'), '2026-W53');

  // esportazione con un'esclusione
  var ledger = C.newLedger();
  var input = { files: [{ path: 'conversations.json', text: JSON.stringify(F.conversations) }, { path: 'projects.json', text: JSON.stringify(F.projects) }, { path: 'artifacts.json', text: JSON.stringify([{ uuid: 'u1', title: 'Quiz Builder', url: 'https://claude.ai/artifact/u1' }]) }] };
  var plan = await C.planExportImport(input, ledger, { when: '2026-12-21T10:00:00.000Z', exclusions: { per_nome: [], per_link: [], per_etichetta: ['governance'] } });
  assert.strictEqual(plan.summary.esclusi.length, 1);
  assert.strictEqual(ledger.items['chat:aaaaaaaa-1111-4111-8111-000000000001'].stato, 'escluso');
  assert.ok(!plan.writes.some(function (w) { return /algoretica-e-governance/.test(w.path); }));
  var pid = 'project:pppppppp-2222-4222-8222-000000000001';
  var exportHash = ledger.items[pid].hashExport;
  assert.strictEqual(ledger.items[pid].hashHarvest, exportHash);
  C.markRestored(ledger, pid, { linkPersonale: 'https://claude.ai/project/n' });
  var projectIndex = JSON.parse(plan.writes.filter(function (w) { return w.path === 'projects/index.json'; })[0].data);

  // raccolta
  var files = pkg('raccolta/', [
    ['skills/humaniser-universal-it/SKILL.md', '---\nname: humaniser-universal-it\ndescription: Revisione\n---\n# H'],
    ['skills/humaniser-universal-it/references/lessico.md', 'lessico'],
    ['skills/diario/SKILL.md', '---\nname: Diario personale\n---\n'],
    ['artifacts/u1/meta.json', JSON.stringify({ id: 'u1', titolo: 'Quiz Builder', link: 'https://claude.ai/artifact/u1', tipo: 'html', versione: 'v3' })],
    ['artifacts/u1/index.html', '<!DOCTYPE html><title>Quiz</title>'],
    ['artifacts/d9/meta.json', JSON.stringify({ id: 'd9', titolo: 'Dispense settimana 1', link: 'https://claude.ai/artifact/d9', tipo: 'Docs' })],
    ['memory/profile.md', '---\nname: profile\n---\n- [stated] name: Paolo'],
    ['memory/areas/corso.md', 'corso'],
    ['projects/emh6/meta.json', JSON.stringify({ nome: 'Corso EMH6: Etica degli affari', mancanti: ['Slide lezione 3.pptx: non leggibile'] })],
    ['projects/emh6/istruzioni.md', 'Rispondi in italiano, registro accademico.\n'],
    ['projects/emh6/conoscenza/Crane-Matten.pdf', new Uint8Array([37, 80, 68, 70])],
    ['projects/nuovo/meta.json', JSON.stringify({ nome: 'Progetto solo raccolto', descrizione: 'Nato dopo l\'esportazione' })],
    ['projects/nuovo/istruzioni.md', 'Istruzioni nuove'],
    ['digests/2026-W52.md', '# Settimana 52\n- Conversazione A: deciso X']
  ]);
  assert.ok(C.isHarvestPackage(files));
  var rules = C.parseExclusions(initial); rules.per_nome.push('Diario personale');
  var h = await C.planHarvest(files, ledger, { when: '2026-12-21T21:43:00.000Z', exclusions: rules, projectIndex: projectIndex });
  var paths = h.writes.map(function (w) { return w.path; });
  assert.deepStrictEqual(h.summary.skill.nuove, ['humaniser-universal-it']);
  assert.strictEqual(h.summary.esclusi.length, 1);
  assert.ok(paths.indexOf('skills/humaniser-universal-it/references/lessico.md') !== -1);
  assert.ok(!paths.some(function (p) { return /diario/.test(p); }));
  // l'artifact dell'esportazione viene completato, non duplicato
  assert.strictEqual(Object.keys(ledger.items).filter(function (k) { return k.indexOf('artifact:') === 0; }).length, 2);
  assert.strictEqual(ledger.items['artifact:u1'].stato, 'nuovo');
  assert.ok(paths.indexOf('artifacts/quiz-builder-u1/index.html') !== -1);
  assert.strictEqual(ledger.items['artifact:d9'].stato, 'manuale');
  assert.deepStrictEqual(h.summary.artifact.soloMeta, ['Dispense settimana 1 (Docs)']);
  assert.ok(paths.indexOf('memory/account/areas/corso.md') !== -1);
  // progetto: abbinato per nome, conoscenza unita, torna da aggiornare
  var it = ledger.items[pid];
  assert.ok(it.hashRaccolta && it.hashExport === exportHash);
  assert.notStrictEqual(it.hashHarvest, exportHash);
  assert.strictEqual(it.stato, 'da-aggiornare');
  var kmd = h.writes.filter(function (w) { return w.path === it.dir + '/conoscenza.md'; })[0].data;
  assert.ok(/- Sillabo\.md\n- Crane-Matten\.pdf\n/.test(kmd));
  assert.ok(!/non presente/.test(kmd));
  assert.ok(ledger.items['project:nome-progetto-solo-raccolto']);
  var pi = JSON.parse(h.writes.filter(function (w) { return w.path === 'projects/index.json'; })[0].data);
  assert.strictEqual(pi.length, 2);
  assert.ok(/Slide lezione 3\.pptx/.test(h.report));
  assert.ok(/\| Skill \| 1 nuovi, 0 aggiornati, 0 invariati \|/.test(h.report));
  assert.ok(paths.indexOf('chats/digests/2026-W52.md') !== -1);
  assert.strictEqual(h.verbale, 'harvests/2026-12-21-2143.md');

  // la stessa esportazione reimportata non fa oscillare il progetto
  var hh = it.hashHarvest;
  var plan2 = await C.planExportImport(input, ledger, { when: '2026-12-28T10:00:00.000Z', exclusions: rules, keepRaw: false });
  assert.strictEqual(plan2.summary.progetti.invariati, 1);
  assert.strictEqual(ledger.items[pid].hashHarvest, hh);

  // seconda raccolta identica, senza un file di memoria: tutto invariato, il file sparito si toglie
  var files2 = files.filter(function (x) { return x.path !== 'raccolta/memory/areas/corso.md'; });
  var h2 = await C.planHarvest(files2, ledger, { when: '2026-12-28T21:43:00.000Z', exclusions: rules, projectIndex: pi });
  assert.strictEqual(h2.summary.skill.invariate.length, 1);
  assert.strictEqual(h2.summary.artifact.invariati.length, 2);
  assert.strictEqual(h2.summary.progetti.invariati.length, 2, JSON.stringify(h2.summary.progetti));
  assert.deepStrictEqual(h2.summary.memoria.rimossi, ['areas/corso.md']);
  assert.ok(h2.writes.some(function (w) { return w.remove && w.path === 'memory/account/areas/corso.md'; }));
  assert.strictEqual(ledger.items['memory:areas/corso.md'].stato, 'rimosso');
  var real = h2.writes.filter(function (w) { return !w.remove && !/^harvests\/|^ledger\.json$/.test(w.path); });
  assert.deepStrictEqual(real, []);

  // con l'elenco completo bastano i file cambiati: gli altri restano, quelli fuori elenco si tolgono
  var files3 = pkg('', [['memory/nuovo.md', 'nuovo']], { memoriaCompleta: false, memoriaElenco: ['/profile.md', '/nuovo.md'] });
  var h3 = await C.planHarvest(files3, ledger, { when: '2026-12-29T09:00:00.000Z', exclusions: rules, projectIndex: pi });
  assert.deepStrictEqual(h3.summary.memoria.nuovi, ['nuovo.md']);
  assert.deepStrictEqual(h3.summary.memoria.rimossi, []);
  assert.strictEqual(ledger.items['memory:profile.md'].stato, 'nuovo');
  var h4 = await C.planHarvest(pkg('', [], { memoriaCompleta: false, memoriaElenco: ['/nuovo.md'] }), ledger, { when: '2026-12-29T09:30:00.000Z', exclusions: rules, projectIndex: pi });
  assert.deepStrictEqual(h4.summary.memoria.rimossi, ['profile.md']);

  // file caricato a mano per l'artifact di cui c'era solo il titolo
  var att = await C.planAttachArtifact(ledger, 'artifact:d9', [f('Dispense.docx', new Uint8Array([80, 75, 3, 4]))], { when: '2026-12-29T10:00:00.000Z' });
  assert.ok(att.writes.some(function (w) { return /^artifacts\/dispense-settimana-1-d9\/Dispense\.docx$/.test(w.path); }));
  assert.strictEqual(ledger.items['artifact:d9'].stato, 'nuovo');
  await assert.rejects(C.planAttachArtifact(ledger, 'artifact:zzz', []), /sconosciuto/);

  // pacchetto non valido
  await assert.rejects(C.planHarvest([f('x.md', 'x')], ledger, {}), /manifest/);
  console.log('raccolta: tutte le prove superate');
})().catch(function (e) { console.error(e); process.exit(1); });
