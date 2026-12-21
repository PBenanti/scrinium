/* Prove sulle esportazioni recenti: indice con i link, nomi di file diversi, JSON Lines, memoria in Markdown. */
var C = require('../core.js');
var F = require('./fixture.js');
var JSZip = require('../vendor/jszip.min.js');
var assert = require('assert');

(async function () {
  // l'indice con i link ai file: non è un'esportazione da importare
  var manifest = JSON.stringify({ instructions: 'Download each file using the export_url.', total_files: 2, data_files: [
    { batch_index: 0, export_url: 'https://claude.ai/export/x/download/a', category: 'conversations', part: 0, filename: 'conversations-000.zip' },
    { batch_index: 1, export_url: 'https://claude.ai/export/x/download/b', category: 'memories', part: 0, filename: 'memories-000.zip' }] });
  assert.ok(C.exportManifest(manifest));
  assert.strictEqual(C.exportManifest('{"a":1}'), null);
  assert.strictEqual(C.classifyExportFile('member-manifest-123.json', manifest), 'manifest');
  var L = C.newLedger();
  var p0 = await C.planExportImport({ files: [{ path: 'member-manifest-123.json', text: manifest }] }, L, { when: '2026-12-21T16:00:00Z' });
  assert.ok(p0.summary.vuota && p0.summary.indice);
  assert.strictEqual(p0.writes.length, 0);
  assert.strictEqual(L.importazioni.length, 0);

  // archivi separati per categoria, con nomi qualsiasi: si riconoscono dal contenuto
  var conv = new JSZip();
  conv.file('data/000.json', JSON.stringify(F.conversations.slice(0, 1)));
  conv.file('data/001.jsonl', F.conversations.slice(1).map(function (c) { return JSON.stringify(c); }).concat([JSON.stringify(F.conversations[0])]).join('\n'));
  var entries = await C.readZip(JSZip, await conv.generateAsync({ type: 'uint8array' }));
  assert.ok(C.isExportZip(entries));
  assert.strictEqual(C.classifyExportFile('conversations-000/a/b.json', '[]'), 'conversations');
  var meta = new JSZip();
  meta.file('projects_data.json', JSON.stringify(F.projects));
  meta.file('account.json', JSON.stringify(F.users));
  var mentries = await C.readZip(JSZip, await meta.generateAsync({ type: 'uint8array' }));
  assert.ok(C.isExportZip(mentries));
  var files = entries.map(function (e) { return { path: 'conversations-000/' + e.path, text: C.decode(e.data) }; })
    .concat(mentries.map(function (e) { return { path: 'light_metadata-000/' + e.path, text: C.decode(e.data) }; }))
    .concat([{ path: 'memories-000/areas/corso.md', text: '---\nname: corso\n---\n- [stated] x' }, { path: 'memories-000/profile.md', text: 'p' }, { path: 'frames-000/leggimi.txt', text: 'x' }]);
  var p = await C.planExportImport({ files: files }, L, { when: '2026-12-21T17:00:00Z' });
  assert.strictEqual(p.summary.totali.conversazioni, 3);   // due dal JSON, una ripetuta nel JSONL
  assert.strictEqual(p.summary.conversazioni.nuove, 2);
  assert.strictEqual(p.summary.totali.progetti, 1);
  assert.strictEqual(p.summary.totali.fileMemoria, 2);
  assert.ok(p.writes.some(function (w) { return w.path === 'memory/account/areas/corso.md'; }));
  assert.strictEqual(L.items['memory:areas/corso.md'].tipo, 'memory');
  assert.deepStrictEqual(p.summary.nonRiconosciuti, ['frames-000/leggimi.txt']);
  assert.ok(!p.summary.vuota);
  console.log('esportazione: tutte le prove superate');
})().catch(function (e) { console.error(e); process.exit(1); });
