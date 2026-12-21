/* Prove del ripristino: piano, verifica delle skill installate, script. */
var C = require('../core.js');
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
var assert = require('assert');
var enc = new TextEncoder();
function f(p, d) { return { path: p, data: typeof d === 'string' ? enc.encode(d) : d }; }

(async function () {
  var ROOT = path.resolve(__dirname, '..'), SK = path.join(ROOT, 'routines/scrinium-ripristino');
  assert.strictEqual(fs.readFileSync(path.join(SK, 'scripts/core.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'core.js'), 'utf8'), 'routines/scrinium-ripristino/scripts/core.js va ricopiato da core.js');
  assert.ok(/^---\nname: scrinium-ripristino\ndescription: .+\n---\n/.test(fs.readFileSync(path.join(SK, 'SKILL.md'), 'utf8')));

  // un vault dopo una raccolta
  var ledger = C.newLedger();
  var pkg = [
    f('manifest.json', JSON.stringify({ scrinium: 'raccolta', modalita: 'completa', memoriaElenco: ['/profile.md'] })),
    f('skills/humaniser/SKILL.md', '---\nname: humaniser\n---\n# H'), f('skills/humaniser/references/a.md', 'a'),
    f('skills/etica/SKILL.md', '---\nname: etica\n---\n# E'),
    f('skills/altra/SKILL.md', '---\nname: altra\n---\n# A'),
    f('artifacts/p1/meta.json', JSON.stringify({ id: 'p1', titolo: 'Pagina', link: 'https://claude.ai/artifact/p1', tipo: 'html' })), f('artifacts/p1/index.html', '<p>x</p>'),
    f('artifacts/d1/meta.json', JSON.stringify({ id: 'd1', titolo: 'Documento', link: 'https://claude.ai/artifact/d1', tipo: 'Docs' })), f('artifacts/d1/Documento.docx', new Uint8Array([80, 75])),
    f('artifacts/g1/meta.json', JSON.stringify({ id: 'g1', titolo: 'Copertina', tipo: 'Design' })),
    f('memory/profile.md', '---\nname: profile\n---\n- [stated] name: Paolo'),
    f('projects/c/meta.json', JSON.stringify({ nome: 'Corso' })), f('projects/c/istruzioni.md', 'x')
  ];
  var h = await C.planHarvest(pkg, ledger, { when: '2026-12-21T16:00:00.000Z' });
  var P = C.restorePlan(ledger);
  assert.deepStrictEqual(P.skill.map(function (x) { return x.titolo; }), ['altra', 'etica', 'humaniser']);
  assert.deepStrictEqual(P.artifact.map(function (x) { return x.modo; }).sort(), ['docx', 'pagina']);
  assert.deepStrictEqual(P.artifactManuali.map(function (x) { return x.titolo; }), ['Copertina']);
  assert.deepStrictEqual(P.memoria.map(function (x) { return x.destinazione; }), ['/profile.md']);
  assert.strictEqual(P.progetti.length, 1);

  // skill installate nell'account personale: una identica, una cambiata, una assente
  var installed = [
    { name: 'humaniser', files: [f('SKILL.md', '---\nname: humaniser\n---\n# H'), f('references/a.md', 'a')] },
    { name: 'etica', files: [f('SKILL.md', '---\nname: etica\n---\n# E modificata qui')] }
  ];
  var R = await C.verifySkills(ledger, installed, { when: '2026-12-21T17:00:00.000Z' });
  assert.deepStrictEqual(R.allineate, ['humaniser']);
  assert.deepStrictEqual(R.divergenti, ['etica']);
  assert.deepStrictEqual(R.mancanti, ['altra']);
  assert.strictEqual(ledger.items['skill:humaniser'].stato, 'allineato');
  assert.strictEqual(ledger.items['skill:etica'].stato, 'divergente');
  var P2 = C.restorePlan(ledger);
  assert.deepStrictEqual(P2.divergenti.map(function (x) { return x.titolo; }), ['etica']);
  assert.ok(!P2.skill.some(function (x) { return x.titolo === 'humaniser'; }));
  // seconda verifica: niente cambia
  var R2 = await C.verifySkills(ledger, installed);
  assert.deepStrictEqual(R2.giaAllineate, ['humaniser']);
  // nuova versione raccolta: nell'account c'è la precedente → da aggiornare, non divergente
  await C.planHarvest([f('manifest.json', JSON.stringify({ scrinium: 'raccolta' })), f('skills/humaniser/SKILL.md', '---\nname: humaniser\n---\n# H2'), f('skills/humaniser/references/a.md', 'a')], ledger, { when: '2026-12-28T16:00:00.000Z' });
  assert.strictEqual(ledger.items['skill:humaniser'].stato, 'da-aggiornare');
  var R3 = await C.verifySkills(ledger, installed);
  assert.deepStrictEqual(R3.daAggiornare, ['humaniser']);
  assert.strictEqual(ledger.items['skill:humaniser'].stato, 'da-aggiornare');
  // la scelta della versione del vault riallinea
  C.markRestored(ledger, 'skill:etica');
  assert.strictEqual(ledger.items['skill:etica'].stato, 'allineato');
  assert.ok(!ledger.items['skill:etica'].hashPersonal);

  // lo script su un vault temporaneo
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scrinium-r-'));
  var vault = path.join(tmp, 'vault');
  h.writes.forEach(function (w) { if (w.remove) return; var p = path.join(vault, w.path); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof w.data === 'string' ? w.data : Buffer.from(w.data)); });
  function run(a) { return cp.execFileSync(process.execPath, [path.join(SK, 'scripts/ripristina.js')].concat(a), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  var plan = JSON.parse(run(['--piano', '--vault', vault]));
  assert.strictEqual(plan.skill.length, 3);
  assert.ok(fs.existsSync(path.join(plan.artifact.filter(function (x) { return x.modo === 'pagina'; })[0].percorso, 'index.html')));
  var syn = path.join(tmp, 'synced');
  fs.mkdirSync(path.join(syn, 'humaniser/references'), { recursive: true });
  fs.writeFileSync(path.join(syn, 'manifest.json'), JSON.stringify({ skills: [{ name: 'humaniser', isOwn: true }, { name: 'docx', source: 'anthropic' }] }));
  fs.writeFileSync(path.join(syn, 'humaniser/SKILL.md'), '---\nname: humaniser\n---\n# H');
  fs.writeFileSync(path.join(syn, 'humaniser/references/a.md'), 'a');
  var ver = JSON.parse(run(['--verifica-skill', '--vault', vault, '--da', syn]));
  assert.deepStrictEqual(ver.esito.allineate, ['humaniser']);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(vault, 'ledger.json'))).items['skill:humaniser'].stato, 'allineato');
  var pk = JSON.parse(run(['--pacchetto-skill', '--vault', vault, '--id', 'skill:etica', '--out', path.join(tmp, 'out')]));
  var names = cp.execFileSync('python3', ['-c', 'import zipfile,sys; print("\\n".join(zipfile.ZipFile(sys.argv[1]).namelist()))', pk.pacchetto], { encoding: 'utf8' }).trim().split('\n');
  assert.deepStrictEqual(names, ['etica/SKILL.md']);
  var seg = JSON.parse(run(['--segna', '--vault', vault, '--id', 'artifact:p1', '--link', 'https://claude.ai/artifact/nuovo']));
  assert.strictEqual(seg.stato, 'allineato');
  assert.throws(function () { run(['--segna', '--vault', vault, '--id', 'artifact:p1', '--link', 'http://altro']); }, /claude\.ai/);
  assert.throws(function () { run(['--segna', '--vault', vault, '--id', 'nessuno']); }, /sconosciuto/);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('ripristino: tutte le prove superate');
})().catch(function (e) { console.error(e); process.exit(1); });
