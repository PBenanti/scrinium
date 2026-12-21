#!/usr/bin/env node
/* Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Scrinium — applica un pacchetto di raccolta al vault.
   Uso:
     node raccogli.js --vault <cartella del vault> --staging <cartella che contiene manifest.json> [--prova]
     node raccogli.js --settimana            stampa la settimana ISO di oggi (per il nome della sintesi)
     node raccogli.js --versione             stampa la versione di questa skill
     node raccogli.js --stato --vault <dir>  stampa ultima raccolta e versioni note degli artifact (JSON)
     node raccogli.js --copia-skill --staging <dir> [--da <cartella synced>]
                                             copia nella raccolta le skill proprie dell'account (isOwn nel manifest delle skill sincronizzate)
   Con --prova mostra il verbale senza scrivere nulla. */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process');
var C = require('./core.js');

function arg(name) { var i = process.argv.indexOf(name); return i === -1 ? null : (process.argv[i + 1] || ''); }
function has(name) { return process.argv.indexOf(name) !== -1; }
function die(msg) { console.error('Scrinium: ' + msg); process.exit(1); }

function readTree(root) {
  var out = [];
  (function walk(dir, rel) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
      if (e.name === '.git' || e.name === '.DS_Store' || e.name === '__MACOSX') return;
      var p = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(p, r);
      else if (e.isFile()) out.push({ path: r, data: new Uint8Array(fs.readFileSync(p)) });
    });
  })(root, '');
  return out;
}
function readOpt(file) { try { return fs.readFileSync(file, 'utf8'); } catch (e) { return null; } }

function checkVault(vault) {
  if (!fs.existsSync(path.join(vault, 'ledger.json'))) die('«' + vault + '» non sembra il vault di Scrinium: manca ledger.json.');
  var url = '';
  try { url = cp.execSync('git -C ' + JSON.stringify(vault) + ' remote get-url origin', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { /* non è un clone git */ }
  if (url && !/scrinium-vault(\.git)?\/?$/i.test(url)) die('il vault punta a ' + url + ', non a scrinium-vault: mi fermo per non scrivere dati altrove.');
}

/* Skill sincronizzate nella sessione: ~/.claude/skills/synced/<account>/<skill>/ con un manifest.json. */
function copySkills(staging, from) {
  var roots = [];
  if (from) roots.push(from);
  else {
    var base = path.join(require('os').homedir(), '.claude/skills/synced');
    try { fs.readdirSync(base, { withFileTypes: true }).forEach(function (e) { if (e.isDirectory()) roots.push(path.join(base, e.name)); }); } catch (e) { /* nessuna */ }
  }
  if (!roots.length) die('non trovo le skill sincronizzate (~/.claude/skills/synced): copiale a mano o annotalo nei mancanti.');
  var copied = [], others = [], builtin = [];
  roots.forEach(function (root) {
    var man = null;
    try { man = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')); } catch (e) { /* senza manifest */ }
    var entries = man && Array.isArray(man.skills) ? man.skills : fs.readdirSync(root, { withFileTypes: true }).filter(function (e) { return e.isDirectory(); }).map(function (e) { return { name: e.name, source: '?' }; });
    entries.forEach(function (sk) {
      var name = sk.name, dir = path.join(root, name);
      if (!fs.existsSync(path.join(dir, 'SKILL.md'))) return;
      if (/^scrinium-/.test(name)) return;
      var own = man ? sk.isOwn === true : !(fs.existsSync('/mnt/skills/public/' + name) || fs.existsSync('/mnt/skills/examples/' + name));
      if (!own) { (/^anthropic/.test(sk.source || '') ? builtin : others).push(name); return; }
      fs.cpSync(dir, path.join(staging, 'skills', name), { recursive: true });
      copied.push(name);
    });
  });
  console.log(JSON.stringify({ copiate: copied, nonProprie: others, integrate: builtin }, null, 1));
}

(async function () {
  if (has('--settimana')) { console.log(C.isoWeek(new Date().toISOString())); return; }
  if (has('--versione')) { console.log(C.VERSION); return; }
  if (has('--copia-skill')) { var stg = arg('--staging'); if (!stg) die('manca --staging'); copySkills(stg, arg('--da')); return; }
  var vault = arg('--vault');
  if (has('--stato')) {
    if (!vault) die('manca --vault');
    checkVault(vault);
    var L = C.parseLedger(readOpt(path.join(vault, 'ledger.json')));
    var arts = {};
    Object.keys(L.items).forEach(function (k) { var it = L.items[k]; if (it.tipo === 'artifact') arts[k.slice(9)] = { versione: it.versione || '', soloLink: !!it.soloLink, escluso: !!it.escluso, link: it.link || '' }; });
    console.log(JSON.stringify({ ultimaRaccolta: L.ultimaRaccolta || '', artifact: arts, regole: C.parseExclusions(readOpt(path.join(vault, 'exclusions.yaml')) || '') }, null, 1));
    return;
  }
  var staging = arg('--staging');
  if (!vault || !staging) die('uso: node raccogli.js --vault <dir> --staging <dir> [--prova]');
  checkVault(vault);
  if (!fs.existsSync(path.join(staging, 'manifest.json'))) die('nella cartella di raccolta manca manifest.json');
  var ledger = C.parseLedger(readOpt(path.join(vault, 'ledger.json')));
  var rules = C.parseExclusions(readOpt(path.join(vault, 'exclusions.yaml')) || '');
  var projectIndex = JSON.parse(readOpt(path.join(vault, 'projects/index.json')) || '[]');
  var plan = await C.planHarvest(readTree(staging), ledger, { exclusions: rules, projectIndex: projectIndex, routineVersion: C.VERSION });
  if (has('--prova')) { console.log(plan.report); console.log('(prova: nulla è stato scritto)'); return; }
  var written = 0, removed = 0;
  plan.writes.forEach(function (w) {
    var p = path.join(vault, w.path);
    if (path.relative(vault, p).split(path.sep)[0] === '..') die('percorso fuori dal vault: ' + w.path);
    if (w.remove) { if (fs.existsSync(p)) { fs.rmSync(p, { force: true }); removed++; } return; }
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, typeof w.data === 'string' ? w.data : Buffer.from(w.data));
    written++;
  });
  console.log(plan.report);
  console.log('SCRINIUM ' + JSON.stringify({ scritti: written, rimossi: removed, verbale: plan.verbale }));
})().catch(function (e) { die(e.message); });
