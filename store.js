/* Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Scrinium — accesso al vault.
   Due modi, con la stessa interfaccia: una cartella del disco (clone di scrinium-vault) oppure il repository GitHub tramite API.
   Interfaccia: label, kind, list(prefix) → [{ path, sig }], readText(path), readBytes(path), commit(writes, messaggio). */
(function () {
  'use strict';

  /* ---------- archivio del browser (IndexedDB): impostazioni, maniglia della cartella, copia del testo letto */
  var DB = null;
  function db() {
    if (DB) return DB;
    DB = new Promise(function (res, rej) {
      var r = indexedDB.open('scrinium', 1);
      r.onupgradeneeded = function () { var d = r.result; d.createObjectStore('kv'); d.createObjectStore('cache'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return DB;
  }
  function tx(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode), s = t.objectStore(store), out;
        out = fn(s);
        t.oncomplete = function () { res(out && 'result' in out ? out.result : undefined); };
        t.onerror = function () { rej(t.error); };
      });
    });
  }
  var kv = {
    get: function (k) { return tx('kv', 'readonly', function (s) { return s.get(k); }); },
    set: function (k, v) { return tx('kv', 'readwrite', function (s) { s.put(v, k); }); },
    del: function (k) { return tx('kv', 'readwrite', function (s) { s.delete(k); }); }
  };
  var cache = {
    get: function (k) { return tx('cache', 'readonly', function (s) { return s.get(k); }); },
    set: function (k, v) { return tx('cache', 'readwrite', function (s) { s.put(v, k); }); },
    clear: function () { return tx('cache', 'readwrite', function (s) { s.clear(); }); }
  };

  /* ---------- cartella del disco */
  function LocalVault(handle) {
    this.kind = 'cartella';
    this.handle = handle;
    this.label = 'Cartella «' + handle.name + '»';
  }
  LocalVault.prototype.permission = async function (ask) {
    var opt = { mode: 'readwrite' };
    var p = await this.handle.queryPermission(opt);
    if (p !== 'granted' && ask) p = await this.handle.requestPermission(opt);
    return p;
  };
  LocalVault.prototype._dir = async function (parts, create) {
    var d = this.handle;
    for (var i = 0; i < parts.length; i++) d = await d.getDirectoryHandle(parts[i], { create: !!create });
    return d;
  };
  LocalVault.prototype._file = async function (path, create) {
    var parts = path.split('/');
    var dir = await this._dir(parts.slice(0, -1), create);
    return dir.getFileHandle(parts[parts.length - 1], { create: !!create });
  };
  LocalVault.prototype.list = async function (prefix) {
    var out = [];
    var start;
    try { start = prefix ? await this._dir(prefix.replace(/\/$/, '').split('/'), false) : this.handle; }
    catch (e) { return out; }
    async function walk(d, base) {
      for await (var entry of d.values()) {
        if (entry.name === '.git') continue;
        var p = base ? base + '/' + entry.name : entry.name;
        if (entry.kind === 'directory') await walk(entry, p);
        else { try { var f = await entry.getFile(); out.push({ path: p, sig: f.lastModified + ':' + f.size }); } catch (e) { /* illeggibile */ } }
      }
    }
    await walk(start, prefix ? prefix.replace(/\/$/, '') : '');
    return out;
  };
  LocalVault.prototype.readText = async function (path) {
    try { return await (await (await this._file(path, false)).getFile()).text(); } catch (e) { return null; }
  };
  LocalVault.prototype.readBytes = async function (path) {
    try { return new Uint8Array(await (await (await this._file(path, false)).getFile()).arrayBuffer()); } catch (e) { return null; }
  };
  LocalVault.prototype.commit = async function (writes, message, progress) {
    for (var i = 0; i < writes.length; i++) {
      var w = writes[i];
      if (w.remove) {
        var parts = w.path.split('/');
        try { var dir = await this._dir(parts.slice(0, -1), false); await dir.removeEntry(parts[parts.length - 1]); } catch (e) { /* già assente */ }
      } else {
        var fh = await this._file(w.path, true);
        var wr = await fh.createWritable();
        await wr.write(w.data);
        await wr.close();
      }
      if (progress && (i % 20 === 0 || i === writes.length - 1)) progress(i + 1, writes.length);
    }
    return { scritti: writes.length, nota: 'Nella cartella. Per salvarli anche su GitHub, fai commit e push con GitHub Desktop.' };
  };

  /* ---------- repository GitHub */
  function GitHubVault(cfg) {
    this.kind = 'github';
    this.owner = cfg.owner; this.repo = cfg.repo; this.branch = cfg.branch || 'main'; this.token = cfg.token;
    this.label = 'GitHub ' + cfg.owner + '/' + cfg.repo;
    this.tree = null;
  }
  GitHubVault.prototype.headers = function () {
    return { 'Authorization': 'Bearer ' + this.token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' };
  };
  GitHubVault.prototype.api = async function (path, opts) {
    opts = opts || {};
    var r = await fetch('https://api.github.com/repos/' + this.owner + '/' + this.repo + path, {
      method: opts.method || 'GET',
      headers: this.headers(),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    });
    if (r.status === 404 && opts.allow404) return null;
    if (!r.ok) {
      var t = ''; try { t = (await r.json()).message || ''; } catch (e) { /* niente */ }
      throw new Error(explain(r.status, t, this.owner + '/' + this.repo));
    }
    return r.status === 204 ? null : r.json();
  };
  /* Messaggi comprensibili per gli errori più comuni del token. */
  function explain(status, msg, full) {
    if (status === 401) return 'GitHub non accetta il token: è sbagliato, incompleto o scaduto. Creane uno nuovo e incollalo per intero.';
    if (status === 403 && /personal access token|not accessible/i.test(msg)) return 'Il token vede ' + full + ' ma non ha il permesso sui contenuti: nelle impostazioni del token, alla voce «Repository permissions», imposta «Contents» su «Read and write» e premi «Update» in fondo alla pagina.';
    if (status === 404) return 'Il token non vede ' + full + '. Nelle impostazioni del token, alla voce «Repository access», scegli «Only select repositories» e aggiungi ' + full.split('/')[1] + '; controlla anche proprietario e nome del repository.';
    return 'GitHub ' + status + (msg ? ': ' + msg : '');
  }
  /* Verifica in tre passi: il token è valido, vede il repository, può scriverci. */
  GitHubVault.prototype.check = async function () {
    var full = this.owner + '/' + this.repo;
    var me = await fetch('https://api.github.com/user', { headers: this.headers(), cache: 'no-store' });
    if (me.status === 401) throw new Error(explain(401, '', full));
    var info = await this.api('', { allow404: true });
    if (!info) {
      var login = '';
      try { login = (await me.json()).login || ''; } catch (e) { /* niente */ }
      throw new Error((login ? 'Il token è valido (utente ' + login + '), ma non vede ' + full + '. ' : '') + explain(404, '', full).replace(/^Il token non vede [^.]+\. /, ''));
    }
    if (!info.private) throw new Error('Il repository ' + full + ' è pubblico: il vault deve essere privato.');
    // prova di scrittura: un oggetto vuoto, non collegato a nessun commit, che GitHub poi elimina da sé
    await this.api('/git/blobs', { method: 'POST', body: { content: '', encoding: 'utf-8' } });
    return info;
  };
  GitHubVault.prototype.head = async function () {
    var ref = await this.api('/git/ref/heads/' + encodeURIComponent(this.branch), { allow404: true });
    return ref ? ref.object.sha : null;
  };
  GitHubVault.prototype.loadTree = async function () {
    var sha = await this.head();
    if (!sha) { this.tree = {}; this.headSha = null; return this.tree; }
    var t = await this.api('/git/trees/' + sha + '?recursive=1');
    var map = {};
    t.tree.forEach(function (e) { if (e.type === 'blob') map[e.path] = e.sha; });
    this.tree = map; this.headSha = sha;
    return map;
  };
  GitHubVault.prototype.list = async function (prefix) {
    var tree = await this.loadTree();
    return Object.keys(tree).filter(function (p) { return !prefix || p.indexOf(prefix) === 0; }).map(function (p) { return { path: p, sig: tree[p] }; });
  };
  GitHubVault.prototype.readBytes = async function (path) {
    if (!this.tree) await this.loadTree();
    var sha = this.tree[path];
    if (!sha) return null;
    var b = await this.api('/git/blobs/' + sha);
    var bin = atob(b.content.replace(/\n/g, ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  GitHubVault.prototype.readText = async function (path) {
    var b = await this.readBytes(path);
    return b === null ? null : new TextDecoder('utf-8').decode(b);
  };
  /* Cronologia di un percorso: gli ultimi commit che l'hanno toccato. */
  GitHubVault.prototype.history = async function (path, n) {
    var list = await this.api('/commits?path=' + encodeURIComponent(path) + '&sha=' + encodeURIComponent(this.branch) + '&per_page=' + (n || 20));
    return list.map(function (c) { return { sha: c.sha, data: c.commit.author ? c.commit.author.date : '', messaggio: (c.commit.message || '').split('\n')[0] }; });
  };
  /* File sotto un prefisso com'erano in un commit: [{ path, sha }]. */
  GitHubVault.prototype.filesAt = async function (commitSha, prefix) {
    var commit = await this.api('/git/commits/' + commitSha);
    var t = await this.api('/git/trees/' + commit.tree.sha + '?recursive=1');
    return t.tree.filter(function (e) { return e.type === 'blob' && e.path.indexOf(prefix) === 0; }).map(function (e) { return { path: e.path, sha: e.sha }; });
  };
  GitHubVault.prototype.readBlob = async function (sha) {
    var b = await this.api('/git/blobs/' + sha);
    var bin = atob(b.content.replace(/\n/g, ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };

  function b64(bytes) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(s);
  }
  /* Tutte le scritture in un solo commit: alberi a blocchi, poi commit e spostamento del ramo. */
  GitHubVault.prototype.commit = async function (writes, message, progress) {
    var head = await this.head();
    var base = null;
    if (head) base = (await this.api('/git/commits/' + head)).tree.sha;
    var skipped = [];
    var entries = [];
    var tree = this.tree || {};
    for (var i = 0; i < writes.length; i++) {
      var w = writes[i];
      if (w.remove) { if (tree[w.path] || !this.tree) entries.push({ path: w.path, mode: '100644', type: 'blob', sha: null }); continue; }
      var isText = typeof w.data === 'string';
      var size = isText ? w.data.length * 2 : w.data.length;
      if (size > 45 * 1024 * 1024) { skipped.push(w.path); continue; }
      if (isText) entries.push({ path: w.path, mode: '100644', type: 'blob', content: w.data });
      else {
        var blob = await this.api('/git/blobs', { method: 'POST', body: { content: b64(w.data), encoding: 'base64' } });
        entries.push({ path: w.path, mode: '100644', type: 'blob', sha: blob.sha });
      }
    }
    // blocchi di circa 2 MB o 300 voci, ciascuno costruito sul precedente
    var treeSha = base, chunk = [], weight = 0;
    var done = 0, self = this;
    async function flush() {
      if (!chunk.length) return;
      var body = { tree: chunk };
      if (treeSha) body.base_tree = treeSha;
      treeSha = (await self.api('/git/trees', { method: 'POST', body: body })).sha;
      done += chunk.length;
      if (progress) progress(done, entries.length);
      chunk = []; weight = 0;
    }
    for (var j = 0; j < entries.length; j++) {
      chunk.push(entries[j]);
      weight += entries[j].content ? entries[j].content.length : 100;
      if (chunk.length >= 300 || weight > 2 * 1024 * 1024) await flush();
    }
    await flush();
    if (!entries.length) return { scritti: 0, saltati: skipped };
    var commit = await this.api('/git/commits', { method: 'POST', body: { message: message, tree: treeSha, parents: head ? [head] : [] } });
    if (head) await this.api('/git/refs/heads/' + encodeURIComponent(this.branch), { method: 'PATCH', body: { sha: commit.sha, force: false } });
    else await this.api('/git/refs', { method: 'POST', body: { ref: 'refs/heads/' + this.branch, sha: commit.sha } });
    await this.loadTree();
    return { scritti: entries.length, saltati: skipped, commit: commit.sha, nota: 'Commit su GitHub: ' + commit.sha.slice(0, 7) };
  };

  /* ---------- apertura del vault configurato */
  async function openConfigured(ask) {
    var mode = await kv.get('modo');
    if (mode === 'cartella') {
      var h = await kv.get('cartella');
      if (!h) return { vault: null, motivo: 'nessuna cartella' };
      var v = new LocalVault(h);
      var p = await v.permission(!!ask);
      if (p !== 'granted') return { vault: null, motivo: 'permesso', handle: h };
      return { vault: v };
    }
    if (mode === 'github') {
      var cfg = await kv.get('github');
      if (!cfg || !cfg.token) return { vault: null, motivo: 'nessun token' };
      return { vault: new GitHubVault(cfg) };
    }
    return { vault: null, motivo: 'non configurato' };
  }

  async function chooseFolder() {
    var h = await window.showDirectoryPicker({ mode: 'readwrite', id: 'scrinium-vault' });
    var looks = false;
    try { await h.getFileHandle('ledger.json'); looks = true; } catch (e) { /* no */ }
    if (!looks) { try { await h.getFileHandle('README.md'); await h.getDirectoryHandle('skills'); looks = true; } catch (e) { /* no */ } }
    return { handle: h, looksLikeVault: looks };
  }

  window.ScriniumStore = { kv: kv, cache: cache, LocalVault: LocalVault, GitHubVault: GitHubVault, openConfigured: openConfigured, chooseFolder: chooseFolder };
})();
