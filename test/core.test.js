var C = require('../core.js');
var JSZip = require('../vendor/jszip.min.js');
var F = require('./fixture.js');
var assert = require('assert');

(async function () {
  // testo e ricerca
  assert.strictEqual(C.normalize('L’Algorètica È'), "l'algoretica e");
  assert.deepStrictEqual(C.parseQuery('tecnica «condizione umana» a'), ['tecnica', 'condizione umana']);
  var docs = [{ key: 'a', title: 'Saggio', text: 'La tecnica non è neutrale. L’algoretica la governa.', date: '2026-01-01' }, { key: 'b', title: 'Algoretica', text: 'Nulla', date: '2026-02-01' }];
  var r = C.search(docs, 'algoretica');
  assert.strictEqual(r.results.length, 2);
  assert.strictEqual(r.results[0].doc.key, 'b'); // il titolo pesa di più
  assert.strictEqual(C.search(docs, 'algoretica neutrale').results.length, 1);
  assert.strictEqual(C.slug('Corso EMH6: Etica degli affari!'), 'corso-emh6-etica-degli-affari');
  assert.strictEqual(C.fmtDate('2026-12-21T10:00:00Z'), '21 dicembre 2026');

  // intestazioni
  var fm = C.frontmatter({ titolo: 'A: b', n: 3, vuoto: '' });
  var back = C.parseFrontmatter(fm + 'corpo');
  assert.strictEqual(back.fields.titolo, 'A: b'); assert.strictEqual(back.fields.n, '3'); assert.strictEqual(back.body, 'corpo');
  var sk = C.parseFrontmatter('---\nname: humaniser\ndescription: >\n  Revisione\n  forense\n---\n# x');
  assert.strictEqual(sk.fields.description, 'Revisione forense');

  // conversazioni
  var convs = C.parseConversations(F.conversations);
  assert.strictEqual(convs.length, 2);
  assert.strictEqual(convs[1].title, 'Conversazione senza titolo');
  assert.strictEqual(convs[0].messages[1].parts.length, 4);
  var md = C.renderConversationMd(convs[0], 'Corso');
  assert.ok(/## Tu · 2026-12-01 09:00/.test(md));
  assert.ok(/\*Strumento: web_search\*/.test(md));
  assert.ok(/Appunti di lezione/.test(md));
  var md2 = C.renderConversationMd(convs[1], '');
  assert.ok(md2.indexOf('foto.png') !== -1);
  assert.ok(/^chats\/normalized\/2026\/2026-12-01-algoretica-e-governance-aaaaaaaa\.md$/.test(C.conversationPath(convs[0])));
  assert.strictEqual(C.firstHumanLine(convs[0]), 'Scrivimi una scaletta sull’algoretica per il corso.');

  // ZIP dell'esportazione → piano
  var zip = new JSZip();
  zip.file('conversations.json', JSON.stringify(F.conversations));
  zip.file('projects.json', JSON.stringify(F.projects));
  zip.file('memories.json', JSON.stringify(F.memories));
  zip.file('users.json', JSON.stringify(F.users));
  zip.file('leggimi.txt', 'x');
  var bytes = await zip.generateAsync({ type: 'uint8array' });
  var files = await C.readZip(JSZip, bytes);
  assert.ok(C.isExportZip(files));
  var input = { files: files.filter(function (f) { return /\.json$/.test(f.path) || true; }).map(function (f) { return { path: f.path, text: C.decode(f.data) }; }) };
  var ledger = C.newLedger();
  var plan = await C.planExportImport(input, ledger, { when: '2026-12-21T10:00:00.000Z' });
  assert.strictEqual(plan.summary.conversazioni.nuove, 2);
  assert.strictEqual(plan.summary.progetti.nuovi, 1);
  assert.strictEqual(plan.summary.memoria, 1);
  assert.deepStrictEqual(plan.summary.nonRiconosciuti, ['leggimi.txt']);
  var paths = plan.writes.map(function (w) { return w.path; });
  assert.ok(paths.indexOf('chats/exports/2026-12-21/conversations.json') !== -1);
  assert.ok(paths.indexOf('projects/corso-emh6-etica-degli-affari-pppppppp/istruzioni.md') !== -1);
  assert.ok(paths.indexOf('projects/corso-emh6-etica-degli-affari-pppppppp/conoscenza/Sillabo.md') !== -1);
  assert.ok(paths.indexOf('projects/corso-emh6-etica-degli-affari-pppppppp/memoria.md') !== -1);
  assert.ok(paths.indexOf('memory/export/account.md') !== -1);
  assert.strictEqual(ledger.items['project:pppppppp-2222-4222-8222-000000000001'].stato, 'manuale');
  assert.strictEqual(ledger.items['chat:aaaaaaaa-1111-4111-8111-000000000001'].stato, 'nuovo');
  var chatIndex = JSON.parse(plan.writes.filter(function (w) { return w.path === 'chats/index.json'; })[0].data);
  assert.strictEqual(chatIndex.length, 2);
  assert.strictEqual(chatIndex[0].project, 'pppppppp-2222-4222-8222-000000000001');

  // seconda importazione identica: nulla da riscrivere
  var plan2 = await C.planExportImport(input, ledger, { when: '2026-12-28T10:00:00.000Z', chatIndex: chatIndex, keepRaw: false });
  assert.strictEqual(plan2.summary.conversazioni.invariate, 2);
  assert.strictEqual(plan2.summary.progetti.invariati, 1);
  assert.ok(!plan2.writes.some(function (w) { return /^chats\/normalized/.test(w.path); }));

  // progetto modificato e ricreazione
  var pid = 'project:pppppppp-2222-4222-8222-000000000001';
  C.markRestored(ledger, pid, { linkPersonale: 'https://claude.ai/project/x' });
  assert.strictEqual(ledger.items[pid].stato, 'allineato');
  var changed = JSON.parse(JSON.stringify(F.projects)); changed[0].prompt_template = 'Nuove istruzioni';
  input.files = input.files.map(function (f) { return f.path === 'projects.json' ? { path: f.path, text: JSON.stringify(changed) } : f; });
  var plan3 = await C.planExportImport(input, ledger, { when: '2027-01-04T10:00:00.000Z', chatIndex: chatIndex, keepRaw: false });
  assert.strictEqual(plan3.summary.progetti.aggiornati, 1);
  assert.strictEqual(ledger.items[pid].stato, 'da-aggiornare');

  var p = C.parseProjects(F.projects)[0];
  var dossier = C.projectDossier(p, chatIndex, 'Il corso dura 12 settimane.', '2026-12-21T00:00:00Z');
  assert.ok(dossier.indexOf('Algoretica e governance') !== -1);
  assert.ok(dossier.indexOf('Il corso dura 12 settimane.') !== -1);
  var steps = C.recreateSteps(p, true, 1);
  assert.strictEqual(steps.length, 6);
  assert.ok(/Manca un documento/.test(steps[3].testo));
  assert.ok(/Mancano 3 documenti/.test(C.recreateSteps(p, true, 3)[3].testo));
  assert.strictEqual(steps[2].copia, 'Rispondi in italiano, registro accademico.');

  // skill
  var enc = new TextEncoder();
  var skz = [
    { path: 'humaniser-universal-it/SKILL.md', data: enc.encode('---\nname: humaniser-universal-it\ndescription: Revisione stilistica\n---\n# H') },
    { path: 'humaniser-universal-it/references/lessico.md', data: enc.encode('lessico') },
    { path: '__MACOSX/humaniser-universal-it/._SKILL.md', data: enc.encode('x') },
    { path: 'altra/SKILL.md', data: enc.encode('---\nname: Altra Skill\n---\n') },
    { path: 'altra/sub/SKILL.md', data: enc.encode('---\nname: annidata\n---\n') }
  ];
  var found = C.findSkills(skz);
  assert.strictEqual(found.length, 2);
  var h = found.filter(function (s) { return s.name === 'humaniser-universal-it'; })[0];
  assert.strictEqual(h.files.length, 2);
  assert.strictEqual(h.description, 'Revisione stilistica');
  assert.strictEqual(found.filter(function (s) { return s.name === 'Altra Skill'; })[0].folder, 'altra-skill');
  assert.deepStrictEqual(C.skillZipEntries(h).map(function (e) { return e.path; }).sort(), ['humaniser-universal-it/SKILL.md', 'humaniser-universal-it/references/lessico.md']);
  var sp = await C.planSkillImport(found, ledger, { when: '2026-12-21T10:00:00Z' });
  assert.strictEqual(sp.summary.nuove.length, 2);
  var sp2 = await C.planSkillImport(found, ledger, { when: '2026-12-22T10:00:00Z' });
  assert.strictEqual(sp2.summary.invariate.length, 2);
  assert.strictEqual(sp2.writes.length, 0);
  // una versione nuova senza un file: il file sparito si toglie
  var h2 = { name: h.name, folder: h.folder, description: h.description, files: [{ path: 'SKILL.md', data: enc.encode('---\nname: humaniser-universal-it\n---\n# H2') }] };
  var sp3 = await C.planSkillImport([h2], ledger, { when: '2026-12-23T10:00:00Z' });
  assert.deepStrictEqual(sp3.summary.aggiornate, ['humaniser-universal-it']);
  assert.ok(sp3.writes.some(function (w) { return w.remove && w.path === 'skills/humaniser-universal-it/references/lessico.md'; }));
  assert.strictEqual(ledger.items['skill:humaniser-universal-it'].versioni.length, 2);
  // skill caricata nell'account personale
  C.markRestored(ledger, 'skill:humaniser-universal-it');
  assert.strictEqual(ledger.items['skill:humaniser-universal-it'].stato, 'allineato');

  // artifact da un elenco
  var arts = C.parseArtifacts({ artifacts: [{ uuid: 'u1', title: 'Quiz Builder', url: 'https://claude.ai/artifact/u1', created_at: '2026-11-01' }] });
  assert.strictEqual(arts.length, 1);

  // markdown
  var html = C.mdToHtml('# Titolo\n\nUn **grassetto** e `<b>`.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- uno\n- due\n\n```\n<script>\n```');
  assert.ok(html.indexOf('<h1>Titolo</h1>') !== -1);
  assert.ok(html.indexOf('<code>&lt;b&gt;</code>') !== -1);
  assert.ok(html.indexOf('<td>2</td>') !== -1);
  assert.ok(html.indexOf('&lt;script&gt;') !== -1 && html.indexOf('<script>') === -1);
  console.log('core: tutte le prove superate');
})().catch(function (e) { console.error(e); process.exit(1); });
