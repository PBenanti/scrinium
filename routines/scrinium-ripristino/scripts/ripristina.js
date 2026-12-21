#!/usr/bin/env node
/* Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Scrinium — strumenti del ripristino nell'account personale.
   node ripristina.js --piano --vault <dir>
       che cosa resta da portare (JSON, con i percorsi completi dei file)
   node ripristina.js --verifica-skill --vault <dir> [--da <cartella synced>]
       confronta le skill installate nell'account con il vault e aggiorna ledger.json
   node ripristina.js --pacchetto-skill --vault <dir> --id skill:<nome> --out <dir>
       crea <dir>/<nome>.skill, pronto da salvare come skill
   node ripristina.js --segna --vault <dir> --id <id> [--link <url>]
       registra nel ledger che l'elemento è stato portato nell'account personale */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
var C = require('./core.js');

function arg(n) { var i = process.argv.indexOf(n); return i === -1 ? null : (process.argv[i + 1] || ''); }
function has(n) { return process.argv.indexOf(n) !== -1; }
function die(m) { console.error('Scrinium: ' + m); process.exit(1); }
function readTree(root) {
  var out = [];
  (function walk(dir, rel) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
      if (e.name === '.git' || e.name === '.DS_Store' || e.name === '__MACOSX') return;
      var p = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(p, r); else if (e.isFile()) out.push({ path: r, data: new Uint8Array(fs.readFileSync(p)) });
    });
  })(root, '');
  return out;
}
function vaultDir() {
  var v = arg('--vault');
  if (!v) die('manca --vault');
  if (!fs.existsSync(path.join(v, 'ledger.json'))) die('«' + v + '» non sembra il vault di Scrinium: manca ledger.json.');
  var url = '';
  try { url = cp.execSync('git -C ' + JSON.stringify(v) + ' remote get-url origin', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { /* non è un clone */ }
  if (url && !/scrinium-vault(\.git)?\/?$/i.test(url)) die('il vault punta a ' + url + ', non a scrinium-vault.');
  return v;
}
function loadLedger(v) { return C.parseLedger(fs.readFileSync(path.join(v, 'ledger.json'), 'utf8')); }
function saveLedger(v, L) { fs.writeFileSync(path.join(v, 'ledger.json'), JSON.stringify(L, null, 1)); }

/* Skill proprie installate in questo account, dalla copia sincronizzata. */
function installedSkills(from) {
  var roots = [];
  if (from) roots.push(from);
  else {
    var base = path.join(os.homedir(), '.claude/skills/synced');
    try { fs.readdirSync(base, { withFileTypes: true }).forEach(function (e) { if (e.isDirectory()) roots.push(path.join(base, e.name)); }); } catch (e) { /* nessuna */ }
  }
  var out = [];
  roots.forEach(function (root) {
    var man = null;
    try { man = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')); } catch (e) { /* senza manifest */ }
    var list = man && Array.isArray(man.skills) ? man.skills.filter(function (s) { return s.isOwn === true; }).map(function (s) { return s.name; })
      : fs.readdirSync(root, { withFileTypes: true }).filter(function (e) { return e.isDirectory(); }).map(function (e) { return e.name; });
    list.forEach(function (name) {
      var dir = path.join(root, name);
      if (fs.existsSync(path.join(dir, 'SKILL.md'))) out.push({ name: name, files: readTree(dir) });
    });
  });
  return out;
}

(async function () {
  if (has('--versione')) { console.log(C.VERSION); return; }
  if (has('--piano')) {
    var v = vaultDir(), P = C.restorePlan(loadLedger(v));
    var abs = function (x) { if (x.dir) x.percorso = path.resolve(v, x.dir); if (x.path) x.percorso = path.resolve(v, x.path); return x; };
    ['skill', 'artifact', 'artifactManuali', 'memoria', 'progetti'].forEach(function (k) { P[k] = P[k].map(abs); });
    P.divergenti = P.divergenti.map(function (it) { return it.titolo; });
    console.log(JSON.stringify(P, null, 1));
    return;
  }
  if (has('--verifica-skill')) {
    var v2 = vaultDir(), L = loadLedger(v2);
    var inst = installedSkills(arg('--da'));
    var R = await C.verifySkills(L, inst);
    C.stampRoutine(L, 'ripristino', C.VERSION);
    saveLedger(v2, L);
    console.log(JSON.stringify({ installateNellAccount: inst.map(function (s) { return s.name; }), esito: R }, null, 1));
    return;
  }
  if (has('--pacchetto-skill')) {
    var v3 = vaultDir(), L3 = loadLedger(v3), id = arg('--id'), out = arg('--out');
    var it = L3.items[id];
    if (!it || it.tipo !== 'skill') die('skill sconosciuta: ' + id);
    if (!out) die('manca --out');
    fs.mkdirSync(out, { recursive: true });
    var folder = it.dir.split('/').pop();
    var dest = path.resolve(out, folder + '.skill');
    var py = 'import sys, zipfile, os\nsrc, folder, dest = sys.argv[1], sys.argv[2], sys.argv[3]\nfiles = sys.argv[4:]\nwith zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as z:\n    for f in files:\n        z.write(os.path.join(src, f), folder + "/" + f)\n';
    cp.execFileSync('python3', ['-c', py, path.resolve(v3, it.dir), folder, dest].concat(it.files), { stdio: 'inherit' });
    console.log(JSON.stringify({ pacchetto: dest, skill: it.titolo, file: it.files.length }));
    return;
  }
  if (has('--segna')) {
    var v4 = vaultDir(), L4 = loadLedger(v4), id4 = arg('--id'), link = arg('--link');
    if (!L4.items[id4]) die('elemento sconosciuto: ' + id4);
    if (link && !/^https:\/\/claude\.ai\//.test(link)) die('il link deve cominciare con https://claude.ai/');
    var r = C.markRestored(L4, id4, link ? { linkPersonale: link } : null);
    C.stampRoutine(L4, 'ripristino', C.VERSION);
    saveLedger(v4, L4);
    console.log(JSON.stringify({ id: id4, stato: r.stato, linkPersonale: r.linkPersonale || '' }));
    return;
  }
  die('uso: --piano | --verifica-skill | --pacchetto-skill | --segna (vedi l\'intestazione dello script)');
})().catch(function (e) { die(e.message); });
