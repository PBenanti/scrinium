/* Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Solo per le schermate e le prove dell'interfaccia: sostituisce il vault con uno in memoria, letto da /__vault.json
   (lo serve scripts/schermate.py a partire dal vault dimostrativo). Non fa parte dell'app pubblicata. */
;(function () {
  var files = {}, enc = new TextEncoder(), ready = null;
  function load() {
    if (!ready) ready = fetch('/__vault.json').then(function (r) { return r.json(); }).then(function (j) {
      Object.keys(j).forEach(function (p) { files[p] = Uint8Array.from(atob(j[p]), function (c) { return c.charCodeAt(0); }); });
    });
    return ready;
  }
  function MemVault() { this.kind = 'memoria'; this.label = 'PBenanti/scrinium-vault'; }
  MemVault.prototype.list = async function (prefix) { await load(); return Object.keys(files).filter(function (p) { return !prefix || p.indexOf(prefix) === 0; }).map(function (p) { return { path: p, sig: files[p].length + p }; }); };
  MemVault.prototype.readBytes = async function (p) { await load(); return files[p] || null; };
  MemVault.prototype.readText = async function (p) { await load(); return files[p] ? new TextDecoder().decode(files[p]) : null; };
  MemVault.prototype.commit = async function (writes, msg, prog) { writes.forEach(function (w) { if (w.remove) delete files[w.path]; else files[w.path] = typeof w.data === 'string' ? enc.encode(w.data) : w.data; }); if (prog) prog(writes.length, writes.length); return { scritti: writes.length }; };
  window.__files = files;
  window.ScriniumStore.openConfigured = async function () { await load(); return { vault: new MemVault() }; };
})();
