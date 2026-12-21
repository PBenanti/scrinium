/* Prove della skill di raccolta: la copia del nucleo e lo script su un vault temporaneo. */
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
var assert = require('assert');
var ROOT = path.resolve(__dirname, '..');
var SKILL = path.join(ROOT, 'routines/scrinium-raccolta');

// la skill porta con sé una copia identica del nucleo
assert.strictEqual(fs.readFileSync(path.join(SKILL, 'scripts/core.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'core.js'), 'utf8'), 'routines/scrinium-raccolta/scripts/core.js va ricopiato da core.js');
var md = fs.readFileSync(path.join(SKILL, 'SKILL.md'), 'utf8');
assert.ok(/^---\nname: scrinium-raccolta\ndescription: .+\n---\n/.test(md));

var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scrinium-'));
var vault = path.join(tmp, 'vault'), st = path.join(tmp, 'raccolta');
function w(p, d) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, d); }
w(path.join(vault, 'ledger.json'), '{"scrinium":1,"aggiornato":"","importazioni":[],"items":{}}');
w(path.join(vault, 'exclusions.yaml'), 'per_nome: ["Segreta"]\nper_link: []\nper_etichetta: ["#escludi"]\n');
w(path.join(vault, 'projects/index.json'), '[]');
w(path.join(st, 'manifest.json'), JSON.stringify({ scrinium: 'raccolta', modalita: 'settimanale', memoriaCompleta: true, mancanti: ['Artifact «X»: tipo Docs'] }));
w(path.join(st, 'skills/prova/SKILL.md'), '---\nname: prova\ndescription: Skill di prova\n---\n');
w(path.join(st, 'skills/segreta/SKILL.md'), '---\nname: Segreta\n---\n');
w(path.join(st, 'artifacts/a1/meta.json'), JSON.stringify({ id: 'a1', titolo: 'Pagina', link: 'https://claude.ai/artifact/a1', tipo: 'html' }));
w(path.join(st, 'artifacts/a1/index.html'), '<!DOCTYPE html><p>ciao</p>');
w(path.join(st, 'memory/profile.md'), 'profilo');
w(path.join(st, 'digests/2026-W52.md'), '# Sintesi');

function run(args) { return cp.execFileSync(process.execPath, [path.join(SKILL, 'scripts/raccogli.js')].concat(args), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
var out = run(['--vault', vault, '--staging', st, '--prova']);
assert.ok(/prova: nulla è stato scritto/.test(out));
assert.ok(!fs.existsSync(path.join(vault, 'skills')));
out = run(['--vault', vault, '--staging', st]);
var res = JSON.parse(/SCRINIUM (.*)/.exec(out)[1]);
assert.ok(res.scritti >= 7);
assert.ok(fs.existsSync(path.join(vault, 'skills/prova/SKILL.md')));
assert.ok(!fs.existsSync(path.join(vault, 'skills/segreta')));
assert.ok(fs.existsSync(path.join(vault, 'artifacts/pagina-a1/index.html')));
assert.strictEqual(fs.readFileSync(path.join(vault, 'memory/account/profile.md'), 'utf8'), 'profilo');
assert.ok(fs.existsSync(path.join(vault, res.verbale)));
var L = JSON.parse(fs.readFileSync(path.join(vault, 'ledger.json'), 'utf8'));
assert.strictEqual(L.items['skill:segreta'].stato, 'escluso');
assert.ok(L.ultimaRaccolta);
var stato = JSON.parse(run(['--stato', '--vault', vault]));
assert.strictEqual(stato.artifact.a1.soloLink, false);
assert.deepStrictEqual(stato.regole.per_nome, ['Segreta']);
assert.ok(/^\d{4}-W\d{2}$/.test(run(['--settimana']).trim()));
// copia delle sole skill proprie dal manifest delle skill sincronizzate
var syn = path.join(tmp, 'synced');
w(path.join(syn, 'manifest.json'), JSON.stringify({ skills: [{ name: 'mia', source: 'plugin', isOwn: true }, { name: 'altrui', source: 'plugin', othersKind: 'shared' }, { name: 'docx', source: 'anthropic' }, { name: 'scrinium-raccolta', source: 'plugin', isOwn: true }] }));
w(path.join(syn, 'mia/SKILL.md'), '---\nname: mia\n---\n'); w(path.join(syn, 'mia/references/a.md'), 'a');
w(path.join(syn, 'altrui/SKILL.md'), '---\nname: altrui\n---\n');
w(path.join(syn, 'docx/SKILL.md'), '---\nname: docx\n---\n');
w(path.join(syn, 'scrinium-raccolta/SKILL.md'), '---\nname: scrinium-raccolta\n---\n');
var st2 = path.join(tmp, 'raccolta2');
var cs = JSON.parse(run(['--copia-skill', '--staging', st2, '--da', syn]));
assert.deepStrictEqual(cs, { copiate: ['mia'], nonProprie: ['altrui'], integrate: ['docx'] });
assert.ok(fs.existsSync(path.join(st2, 'skills/mia/references/a.md')));
assert.ok(!fs.existsSync(path.join(st2, 'skills/docx')));
// un vault che punta a un altro repository viene rifiutato
cp.execSync('git init -q ' + JSON.stringify(vault) + ' && git -C ' + JSON.stringify(vault) + ' remote add origin https://github.com/PBenanti/scrinium');
assert.throws(function () { run(['--vault', vault, '--staging', st]); }, /non a scrinium-vault/);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('routine: tutte le prove superate');
