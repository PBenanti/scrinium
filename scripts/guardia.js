/* Guardia: questo repository è pubblico e non deve mai contenere dati del vault.
   Fallisce se trova file con l'aspetto di un'esportazione di claude.ai o di cartelle del vault. */
var fs = require('fs'), path = require('path');
var ROOT = path.resolve(__dirname, '..');
var bad = [];
var VIETATE = /^(chats|memory|projects|skills|artifacts|harvests)$/;
var NOMI = /^(conversations|projects|memories|users)[-_\d]*\.json$|^ledger\.json$/i;
function walk(dir, rel) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
    if (e.name === '.git' || e.name === 'node_modules') return;
    var r = rel ? rel + '/' + e.name : e.name, p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!rel && VIETATE.test(e.name)) bad.push(r + '/ (cartella del vault)'); walk(p, r); return; }
    if (NOMI.test(e.name)) bad.push(r);
    if (/\.json$/i.test(e.name) && rel.indexOf('test') !== 0) {
      var head = fs.readFileSync(p, 'utf8').slice(0, 4000);
      if (/"chat_messages"\s*:|"prompt_template"\s*:|"conversations_memory"\s*:/.test(head)) bad.push(r + ' (contenuto di un\'esportazione)');
    }
    if (/\.zip$/i.test(e.name)) bad.push(r + ' (archivio ZIP)');
  });
}
walk(ROOT, '');
if (bad.length) { console.error('Guardia: dati che non devono stare in un repository pubblico:\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('Guardia: nessun dato del vault nel repository.');
