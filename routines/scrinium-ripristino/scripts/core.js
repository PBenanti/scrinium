/* Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Scrinium — nucleo.
   Lettura dell'esportazione di Claude, scrittura dei file del vault, ledger, skill, pacchetti dei progetti, ricerca.
   Non dipende dal browser: lo stesso file gira in Node per le prove. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ScriniumCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '0.6.0';
  /* La versione minima delle due skill negli account: si alza solo quando cambia qualcosa che le riguarda,
     così un aggiornamento della sola interfaccia non chiede di ricaricarle. */
  var ROUTINE_MIN = '0.5.0';

  /* ---------- testo */

  var MAP = { '\u2019': "'", '\u2018': "'", '\u02BC': "'", '\u00A0': ' ', '\u202F': ' ', '\u2009': ' ', '\u00AD': ' ' };

  /* Minuscole e senza accenti, con la stessa lunghezza dell'originale: le posizioni coincidono. */
  function normalize(s) {
    s = String(s || '');
    var out = new Array(s.length);
    for (var i = 0; i < s.length; i++) {
      var c = s[i], code = s.charCodeAt(i);
      if (code < 128) { out[i] = (code >= 65 && code <= 90) ? String.fromCharCode(code + 32) : c; continue; }
      if (MAP[c]) { out[i] = MAP[c]; continue; }
      if (code >= 0xD800 && code <= 0xDFFF) { out[i] = c; continue; }
      var n = c.normalize('NFD')[0].toLowerCase();
      out[i] = (n.length === 1) ? n : c;
    }
    return out.join('');
  }

  /* Parole (tutte richieste) e frasi esatte tra "…", «…» o “…”. */
  function parseQuery(q) {
    var terms = [], re = /"([^"]+)"|«([^»]+)»|\u201C([^\u201D]+)\u201D|(\S+)/g, m;
    while ((m = re.exec(String(q || ''))) !== null) {
      var t = normalize(m[1] || m[2] || m[3] || m[4] || '').replace(/\s+/g, ' ').trim();
      if (m[4]) t = t.replace(/^[.,;:!?()«»"]+|[.,;:!?()«»"]+$/g, '');
      if (t.length >= 2 && terms.indexOf(t) === -1) terms.push(t);
    }
    return terms;
  }

  function snippet(text, pos, len, radius) {
    radius = radius || 90;
    var start = Math.max(0, pos - radius), end = Math.min(text.length, pos + len + radius);
    while (start > 0 && !/\s/.test(text[start - 1]) && pos - start < radius + 20) start--;
    while (end < text.length && !/\s/.test(text[end]) && end - (pos + len) < radius + 20) end++;
    var clean = function (s) { return s.replace(/\s+/g, ' '); };
    return {
      before: (start > 0 ? '…' : '') + clean(text.slice(start, pos)).replace(/^\s+/, ''),
      match: text.slice(pos, pos + len),
      after: clean(text.slice(pos + len, end)).replace(/\s+$/, '') + (end < text.length ? '…' : '')
    };
  }

  /* docs: [{ key, title, text, norm?, date }]. Restituisce i documenti che contengono tutti i termini. */
  function search(docs, q, opts) {
    opts = opts || {};
    var terms = parseQuery(q);
    if (!terms.length) return { terms: terms, results: [] };
    var results = [];
    for (var i = 0; i < docs.length; i++) {
      var d = docs[i];
      var norm = d.norm || (d.norm = normalize(d.text));
      var normTitle = normalize(d.title || '');
      var count = 0, first = null, ok = true;
      for (var t = 0; t < terms.length; t++) {
        var p = norm.indexOf(terms[t]);
        var inTitle = normTitle.indexOf(terms[t]) !== -1;
        if (p === -1 && !inTitle) { ok = false; break; }
        if (p !== -1) {
          if (first === null || p < first.pos) first = { pos: p, len: terms[t].length };
          var from = p, c = 0;
          while (from !== -1 && c < 500) { c++; from = norm.indexOf(terms[t], from + terms[t].length); }
          count += c;
        }
        if (inTitle) count += 25;
      }
      if (!ok) continue;
      results.push({ doc: d, count: count, snip: first ? snippet(d.text, first.pos, first.len) : null });
    }
    if (opts.sort === 'date') results.sort(function (a, b) { return String(b.doc.date || '').localeCompare(String(a.doc.date || '')); });
    else results.sort(function (a, b) { return b.count - a.count || String(b.doc.date || '').localeCompare(String(a.doc.date || '')); });
    return { terms: terms, results: results };
  }

  function slug(s, max) {
    var out = normalize(String(s || '')).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    out = out.slice(0, max || 60).replace(/-+$/g, '');
    return out || 'senza-titolo';
  }

  /* Nome di file leggibile, per i file che l'utente scarica o trascina. */
  function fileName(s) {
    return String(s || '').replace(/[\\\/:*?"<>|#^\[\]&']/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 80) || 'Senza titolo';
  }

  function day(iso) { var m = /^(\d{4}-\d{2}-\d{2})/.exec(String(iso || '')); return m ? m[1] : ''; }

  function fmtDate(iso) {
    var d = day(iso); if (!d) return '';
    var p = d.split('-'); var mesi = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
    return parseInt(p[2], 10) + ' ' + mesi[parseInt(p[1], 10) - 1] + ' ' + p[0];
  }

  /* ---------- intestazioni YAML minime (chiave: valore su una riga) */

  function yq(v) {
    v = String(v == null ? '' : v);
    if (v === '' || /^[\s]|[\s]$|[:#\[\]{}|>&*!%@`"',]|^[-?]/.test(v) || /\n/.test(v)) return JSON.stringify(v);
    return v;
  }
  function frontmatter(obj) {
    var lines = ['---'];
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (v === undefined || v === null || v === '') return;
      if (Array.isArray(v)) lines.push(k + ': [' + v.map(yq).join(', ') + ']');
      else lines.push(k + ': ' + (typeof v === 'number' || typeof v === 'boolean' ? String(v) : yq(v)));
    });
    lines.push('---');
    return lines.join('\n') + '\n';
  }
  function parseFrontmatter(text) {
    text = String(text || '');
    var m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
    var fields = {};
    if (!m) return { fields: fields, body: text };
    var lines = m[1].split(/\r?\n/), key = null;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var k = /^([A-Za-z0-9_\-]+):\s*(.*)$/.exec(line);
      if (k) {
        key = k[1];
        var v = k[2].trim();
        if (v === '>' || v === '|' || v === '>-' || v === '|-') { fields[key] = ''; continue; }
        if (/^".*"$/.test(v)) { try { v = JSON.parse(v); } catch (e) { v = v.slice(1, -1); } }
        else if (/^'.*'$/.test(v)) v = v.slice(1, -1).replace(/''/g, "'");
        fields[key] = v;
      } else if (key && /^\s+\S/.test(line)) {
        fields[key] = (fields[key] ? fields[key] + ' ' : '') + line.trim();
      }
    }
    return { fields: fields, body: text.slice(m[0].length) };
  }

  /* ---------- hash */

  function subtle() {
    var c = (typeof globalThis !== 'undefined' && globalThis.crypto) ? globalThis.crypto : null;
    if (!c || !c.subtle) throw new Error('WebCrypto non disponibile');
    return c.subtle;
  }
  function toBytes(x) {
    if (x instanceof Uint8Array) return x;
    if (x instanceof ArrayBuffer) return new Uint8Array(x);
    return new TextEncoder().encode(String(x == null ? '' : x));
  }
  function hex(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }
  function sha256(x) { return subtle().digest('SHA-256', toBytes(x)).then(hex); }

  /* Hash di un insieme di file, indipendente dall'ordine: [{ path, data }]. */
  async function hashFiles(files) {
    var sorted = files.slice().sort(function (a, b) { return a.path < b.path ? -1 : a.path > b.path ? 1 : 0; });
    var parts = [];
    for (var i = 0; i < sorted.length; i++) parts.push(sorted[i].path + '\u0000' + (await sha256(sorted[i].data)));
    return sha256(parts.join('\n'));
  }

  /* ---------- esportazione ufficiale di Claude */

  /* Ruolo del file dentro lo ZIP dell'esportazione, dal nome. */
  function classifyExportFile(path, text) {
    var base = String(path).split('/').pop().toLowerCase();
    if (!/\.jsonl?$/.test(base)) return 'other';
    var byName = classifyByName(base, path);
    if (byName !== 'json' || text === undefined) return byName;
    return sniffExport(text) || 'json';
  }
  /* Ruolo dal contenuto: le esportazioni recenti usano nomi di file e cartelle diversi. */
  function sniffExport(text) {
    var h = String(text || '').slice(0, 6000);
    if (/"data_files"\s*:/.test(h) && /"export_url"\s*:/.test(h)) return 'manifest';
    if (/"chat_messages"\s*:/.test(h)) return 'conversations';
    if (/"conversations_memory"\s*:|"project_memories"\s*:/.test(h)) return 'memories';
    if (/"prompt_template"\s*:/.test(h)) return 'projects';
    if (/"email_address"\s*:/.test(h)) return 'users';
    return '';
  }
  function classifyByName(base, path) {
    var dirs = String(path).toLowerCase().split('/').slice(0, -1).join('/');
    if (/^conversations?(\b|[-_.\d])/.test(base)) return 'conversations';
    if (/^projects?(\b|[-_.\d])/.test(base)) return 'projects';
    if (/^memor(y|ies)(\b|[-_.\d])/.test(base)) return 'memories';
    if (/^users?(\b|[-_.\d])/.test(base)) return 'users';
    if (/artifact/.test(base)) return 'artifacts';
    if (/(^|\/)conversations?[-_\d/]/.test(dirs + '/')) return 'conversations';
    if (/(^|\/)projects?[-_\d/]/.test(dirs + '/')) return 'projects';
    return 'json';
  }

  /* JSON, oppure JSON Lines (un oggetto per riga). */
  function parseJsonLoose(text) {
    try { return JSON.parse(text); } catch (e) {
      var lines = String(text).split(/\r?\n/).filter(function (l) { return l.trim(); });
      if (lines.length < 2) throw e;
      return lines.map(function (l) { return JSON.parse(l); });
    }
  }

  /* Indice dell'esportazione: un JSON con i link ai file da scaricare, non i dati. */
  function exportManifest(text) {
    try {
      var j = JSON.parse(text);
      if (j && Array.isArray(j.data_files) && j.data_files.some(function (d) { return d && d.export_url; })) return j;
    } catch (e) { /* non è un indice */ }
    return null;
  }

  function arr(x) { return Array.isArray(x) ? x : (x && typeof x === 'object' ? [x] : []); }
  function first() { for (var i = 0; i < arguments.length; i++) if (arguments[i] !== undefined && arguments[i] !== null && arguments[i] !== '') return arguments[i]; return undefined; }

  /* Testo di un messaggio: dai blocchi di contenuto se ci sono, altrimenti dal campo text. */
  function messageParts(m) {
    var parts = [];
    var content = Array.isArray(m.content) ? m.content : null;
    if (content && content.length) {
      content.forEach(function (c) {
        if (!c || typeof c !== 'object') return;
        var type = c.type || 'text';
        if (type === 'text' && c.text) parts.push({ type: 'text', text: String(c.text) });
        else if (type === 'thinking' && (c.thinking || c.text)) parts.push({ type: 'thinking', text: String(c.thinking || c.text) });
        else if (type === 'tool_use') parts.push({ type: 'tool', name: c.name || 'strumento', input: c.input });
        else if (type === 'tool_result') parts.push({ type: 'result', name: c.name || '', text: resultText(c.content) });
        else if (c.text) parts.push({ type: 'text', text: String(c.text) });
      });
    }
    if (!parts.length && m.text) parts.push({ type: 'text', text: String(m.text) });
    return parts;
  }
  function resultText(content) {
    if (typeof content === 'string') return content;
    return arr(content).map(function (c) { return c && (c.text || (c.type === 'text' && c.text)) || ''; }).filter(Boolean).join('\n');
  }

  function parseConversations(json) {
    var list = Array.isArray(json) ? json : (json && Array.isArray(json.conversations) ? json.conversations : arr(json));
    var out = [];
    list.forEach(function (c) {
      if (!c || typeof c !== 'object') return;
      var uuid = first(c.uuid, c.id);
      if (!uuid) return;
      var msgs = arr(first(c.chat_messages, c.messages));
      var messages = msgs.map(function (m) {
        var sender = String(first(m.sender, m.role, '')).toLowerCase();
        var role = (sender === 'human' || sender === 'user') ? 'human' : (sender === 'assistant' ? 'assistant' : sender || 'altro');
        var att = arr(m.attachments).map(function (a) {
          return { name: first(a.file_name, a.name, 'allegato'), type: a.file_type || '', size: a.file_size || 0, text: a.extracted_content || '' };
        });
        var files = arr(m.files).map(function (f) { return first(f.file_name, f.name, ''); }).filter(Boolean);
        return { uuid: m.uuid || '', role: role, created: first(m.created_at, m.create_time, ''), parts: messageParts(m), attachments: att, files: files };
      }).filter(function (m) { return m.parts.length || m.attachments.length || m.files.length; });
      var project = c.project && typeof c.project === 'object' ? c.project : null;
      out.push({
        uuid: String(uuid),
        title: String(first(c.name, c.title, '') || '').trim() || 'Conversazione senza titolo',
        summary: c.summary || '',
        created: first(c.created_at, c.create_time, ''),
        updated: first(c.updated_at, c.update_time, c.created_at, ''),
        projectUuid: first(c.project_uuid, project && project.uuid, ''),
        model: c.model || '',
        messages: messages
      });
    });
    return out;
  }

  function parseProjects(json) {
    var list = Array.isArray(json) ? json : (json && Array.isArray(json.projects) ? json.projects : arr(json));
    var out = [];
    list.forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      var uuid = first(p.uuid, p.id);
      if (!uuid) return;
      var docs = arr(first(p.docs, p.documents, p.knowledge, p.files)).map(function (d) {
        return { name: String(first(d.filename, d.file_name, d.name, 'documento') || 'documento'), content: typeof d.content === 'string' ? d.content : (typeof d.text === 'string' ? d.text : ''), created: d.created_at || '' };
      });
      out.push({
        uuid: String(uuid),
        name: String(first(p.name, p.title, 'Progetto senza nome')),
        description: String(first(p.description, '') || ''),
        instructions: String(first(p.prompt_template, p.instructions, p.custom_instructions, p.system_prompt, '') || ''),
        created: first(p.created_at, ''),
        updated: first(p.updated_at, p.created_at, ''),
        isPrivate: p.is_private !== false,
        isStarter: !!p.is_starter_project,
        docs: docs
      });
    });
    return out;
  }

  /* memories.json: [{ conversations_memory, project_memories: { uuid: testo } }] e varianti. */
  function parseMemories(json) {
    var res = { account: '', projects: {} };
    arr(json).forEach(function (m) {
      if (!m || typeof m !== 'object') return;
      var acc = first(m.conversations_memory, m.memory, m.account_memory, m.content);
      if (typeof acc === 'string' && acc.trim()) res.account += (res.account ? '\n\n' : '') + acc.trim();
      var pm = m.project_memories || m.projects || {};
      if (Array.isArray(pm)) pm.forEach(function (x) { if (x && (x.project_uuid || x.uuid) && (x.memory || x.content)) res.projects[x.project_uuid || x.uuid] = String(x.memory || x.content); });
      else if (pm && typeof pm === 'object') Object.keys(pm).forEach(function (k) { if (typeof pm[k] === 'string' && pm[k].trim()) res.projects[k] = pm[k].trim(); });
    });
    return res;
  }

  /* Elenco degli artifact: oggetti con un link o un identificativo e un titolo, ovunque nel file. */
  function parseArtifacts(json) {
    var out = [], seen = {};
    (function walk(x, depth) {
      if (!x || depth > 4) return;
      if (Array.isArray(x)) { x.forEach(function (y) { walk(y, depth + 1); }); return; }
      if (typeof x !== 'object') return;
      var url = first(x.url, x.link, x.share_url, x.artifact_url);
      var id = first(x.uuid, x.id, x.slug);
      var title = first(x.title, x.name);
      if ((url || id) && title && typeof title === 'string') {
        var key = String(url || id);
        if (!seen[key]) { seen[key] = 1; out.push({ id: String(id || url), url: url ? String(url) : '', title: title, created: first(x.created_at, ''), updated: first(x.updated_at, x.created_at, ''), type: first(x.type, x.kind, '') }); }
        return;
      }
      Object.keys(x).forEach(function (k) { walk(x[k], depth + 1); });
    })(json, 0);
    return out;
  }

  /* ---------- Markdown di una conversazione */

  function fence(text) {
    var n = 3, m = String(text).match(/`{3,}/g);
    if (m) m.forEach(function (s) { if (s.length >= n) n = s.length + 1; });
    return new Array(n + 1).join('`');
  }

  function renderConversationMd(conv, projectName) {
    var fm = frontmatter({
      scrinium: 'conversazione',
      uuid: conv.uuid,
      titolo: conv.title,
      creata: conv.created,
      aggiornata: conv.updated,
      progetto: projectName || '',
      progetto_uuid: conv.projectUuid || '',
      modello: conv.model || '',
      messaggi: conv.messages.length,
      link: 'https://claude.ai/chat/' + conv.uuid
    });
    var out = [fm, '# ' + conv.title, ''];
    if (conv.summary) out.push('> ' + String(conv.summary).replace(/\n+/g, ' '), '');
    conv.messages.forEach(function (m) {
      var who = m.role === 'human' ? 'Tu' : (m.role === 'assistant' ? 'Claude' : m.role);
      out.push('## ' + who + (m.created ? ' · ' + String(m.created).replace('T', ' ').slice(0, 16) : ''), '');
      m.parts.forEach(function (p) {
        if (p.type === 'text') out.push(p.text.trim(), '');
        else if (p.type === 'thinking') out.push('<details><summary>Ragionamento</summary>', '', p.text.trim(), '', '</details>', '');
        else if (p.type === 'tool') {
          var inp = p.input == null ? '' : (typeof p.input === 'string' ? p.input : JSON.stringify(p.input, null, 2));
          if (inp.length > 4000) inp = inp.slice(0, 4000) + '\n…';
          var f = fence(inp);
          out.push('*Strumento: ' + p.name + '*', '', f, inp, f, '');
        } else if (p.type === 'result' && p.text) {
          var t = p.text.length > 4000 ? p.text.slice(0, 4000) + '\n…' : p.text;
          var f2 = fence(t);
          out.push('<details><summary>Risultato' + (p.name ? ' di ' + p.name : '') + '</summary>', '', f2, t, f2, '', '</details>', '');
        }
      });
      m.attachments.forEach(function (a) {
        out.push('*Allegato: ' + a.name + (a.type ? ' (' + a.type + ')' : '') + '*', '');
        if (a.text) { var f3 = fence(a.text); out.push('<details><summary>Testo dell\'allegato</summary>', '', f3, a.text, f3, '', '</details>', ''); }
      });
      if (m.files.length) out.push('*File: ' + m.files.join(', ') + '*', '');
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  /* Testo semplice di una conversazione per l'indice di ricerca. */
  function conversationPlain(conv) {
    var out = [conv.title];
    conv.messages.forEach(function (m) {
      m.parts.forEach(function (p) { if (p.type === 'text') out.push(p.text); });
      m.attachments.forEach(function (a) { out.push(a.name); });
    });
    return out.join('\n');
  }

  function firstHumanLine(conv, max) {
    for (var i = 0; i < conv.messages.length; i++) {
      var m = conv.messages[i];
      if (m.role !== 'human') continue;
      for (var j = 0; j < m.parts.length; j++) if (m.parts[j].type === 'text' && m.parts[j].text.trim()) {
        var t = m.parts[j].text.replace(/\s+/g, ' ').trim();
        return t.length > (max || 200) ? t.slice(0, max || 200).replace(/\s+\S*$/, '') + '…' : t;
      }
    }
    return '';
  }

  function conversationPath(conv) {
    var d = day(conv.created) || day(conv.updated) || '0000-00-00';
    return 'chats/normalized/' + d.slice(0, 4) + '/' + d + '-' + slug(conv.title, 50) + '-' + conv.uuid.slice(0, 8) + '.md';
  }

  /* ---------- ledger */

  function newLedger() { return { scrinium: 1, aggiornato: '', importazioni: [], items: {} }; }

  function parseLedger(text) {
    if (!text) return newLedger();
    try {
      var l = JSON.parse(text);
      if (!l || typeof l !== 'object' || !l.items) return newLedger();
      if (!Array.isArray(l.importazioni)) l.importazioni = [];
      return l;
    } catch (e) { return newLedger(); }
  }

  /* Stato di un elemento, dalle sue impronte. */
  function stateOf(it) {
    if (it.escluso) return 'escluso';
    if (it.rimosso) return 'rimosso';
    if (it.manuale && !it.hashRestore) return 'manuale';
    if (!it.hashRestore) return 'nuovo';
    if (it.hashRestore === it.hashHarvest) return 'allineato';
    if (it.hashPersonal && it.hashPersonal !== it.hashRestore) return 'divergente';
    return 'da-aggiornare';
  }

  function upsert(ledger, id, patch, when) {
    var it = ledger.items[id] || { id: id };
    var changed = !ledger.items[id] || (patch.hashHarvest && patch.hashHarvest !== it.hashHarvest);
    Object.keys(patch).forEach(function (k) { if (patch[k] === undefined) delete it[k]; else it[k] = patch[k]; });
    if (changed) it.raccolto = when || new Date().toISOString();
    it.stato = stateOf(it);
    ledger.items[id] = it;
    return changed;
  }

  function markRestored(ledger, id, extra, when) {
    var it = ledger.items[id];
    if (!it) return null;
    it.hashRestore = it.hashHarvest;
    delete it.hashPersonal;
    it.ripristinato = when || new Date().toISOString();
    if (extra) Object.keys(extra).forEach(function (k) { it[k] = extra[k]; });
    it.stato = stateOf(it);
    return it;
  }

  function counts(ledger) {
    var c = {};
    Object.keys(ledger.items).forEach(function (id) {
      var it = ledger.items[id];
      var t = it.tipo || id.split(':')[0];
      c[t] = c[t] || { totale: 0 };
      c[t].totale++;
      c[t][it.stato] = (c[t][it.stato] || 0) + 1;
    });
    return c;
  }

  /* ---------- piano d'importazione dell'esportazione
     input: { files: [{ path, text }] } con i JSON già letti dallo ZIP; ledger; data dell'importazione.
     output: { writes: [{ path, data }], summary, ledger } senza toccare nulla. */
  async function planExportImport(input, ledger, opts) {
    opts = opts || {};
    var when = opts.when || new Date().toISOString();
    var stamp = day(when);
    var summary = { conversazioni: { nuove: 0, aggiornate: 0, invariate: 0 }, progetti: { nuovi: 0, aggiornati: 0, invariati: 0 }, memoria: 0, artifact: 0, esclusi: [], nonRiconosciuti: [], errori: [], raw: [] };
    var rules = opts.exclusions || emptyRules();
    var writes = [];
    var convs = [], projects = [], memories = { account: '', projects: {} }, artifacts = [];

    var memFiles = [];
    input.files.forEach(function (f) {
      var role = classifyExportFile(f.path, f.text);
      if (role === 'other') {
        // file di memoria in Markdown dentro l'archivio della memoria
        var mm = /(^|\/)memor(?:y|ies)[^\/]*\/(.+\.md)$/i.exec(f.path);
        if (mm) { memFiles.push({ path: mm[2], text: f.text }); return; }
        summary.nonRiconosciuti.push(f.path); return;
      }
      if (role === 'manifest') { summary.indice = true; return; }
      var json;
      try { json = parseJsonLoose(f.text); } catch (e) { summary.errori.push(f.path + ': JSON non valido'); return; }
      summary.raw.push(f.path);
      if (opts.keepRaw !== false) writes.push({ path: 'chats/exports/' + stamp + '/' + f.path.replace(/^\/+/, ''), data: f.text, raw: true });
      if (role === 'conversations') convs = convs.concat(parseConversations(json));
      else if (role === 'projects') projects = projects.concat(parseProjects(json));
      else if (role === 'memories') { var m = parseMemories(json); if (m.account) memories.account += (memories.account ? '\n\n' : '') + m.account; Object.keys(m.projects).forEach(function (k) { memories.projects[k] = m.projects[k]; }); }
      else if (role === 'artifacts') artifacts = artifacts.concat(parseArtifacts(json));
      else if (role === 'json') { var a = parseArtifacts(json); if (a.length && /artifact|profile|link|frame/i.test(f.path)) artifacts = artifacts.concat(a); else summary.nonRiconosciuti.push(f.path); }
    });

    var projName = {};
    projects.forEach(function (p) { projName[p.uuid] = p.name; });

    // conversazioni
    var index = [];
    for (var i = 0; i < convs.length; i++) {
      var c = convs[i];
      var id = 'chat:' + c.uuid;
      var exC = isExcluded(rules, { titolo: c.title, link: 'https://claude.ai/chat/' + c.uuid });
      if (exC) {
        summary.esclusi.push('Conversazione «' + c.title + '»: ' + exC);
        upsert(ledger, id, { tipo: 'chat', titolo: c.title, escluso: exC, archivio: true }, when);
        continue;
      }
      var md = renderConversationMd(c, projName[c.projectUuid] || '');
      var h = await sha256(md);
      var prev = ledger.items[id];
      var path = prev && prev.path ? prev.path : conversationPath(c);
      if (prev && prev.hashHarvest === h) { summary.conversazioni.invariate++; }
      else {
        writes.push({ path: path, data: md });
        if (prev) summary.conversazioni.aggiornate++; else summary.conversazioni.nuove++;
      }
      // le conversazioni non si importano in claude.ai: restano consultabili nel vault
      upsert(ledger, id, { tipo: 'chat', titolo: c.title, path: path, hashHarvest: h, aggiornata: c.updated, progetto: c.projectUuid || '', archivio: true, escluso: undefined }, when);
      index.push({ uuid: c.uuid, title: c.title, created: c.created, updated: c.updated, project: c.projectUuid || '', path: path, first: firstHumanLine(c, 160), n: c.messages.length });
    }

    // progetti
    for (var j = 0; j < projects.length; j++) {
      var p = projects[j];
      var pid = 'project:' + p.uuid;
      var prevP = ledger.items[pid];
      var dir = prevP && prevP.dir ? prevP.dir : 'projects/' + slug(p.name, 50) + '-' + p.uuid.slice(0, 8);
      var exP = isExcluded(rules, { titolo: p.name });
      if (exP) {
        summary.esclusi.push('Progetto «' + p.name + '»: ' + exP);
        upsert(ledger, pid, { tipo: 'project', titolo: p.name, escluso: exP }, when);
        continue;
      }
      var pfiles = projectFiles(p, memories.projects[p.uuid] || '');
      // impronta della sola esportazione; la raccolta dall'interno del progetto ha la sua (hashRaccolta)
      var ph = await hashFiles(pfiles.filter(function (f) { return f.path !== 'progetto.md'; }).map(function (f) { return { path: f.path, data: f.data }; }));
      var prevExport = prevP ? (prevP.hashExport || (prevP.hashRaccolta ? '' : prevP.hashHarvest)) : null;
      var docsExport = p.docs.map(function (d) { return { nome: d.name, presente: !!d.content }; });
      if (prevP && prevExport === ph) summary.progetti.invariati++;
      else {
        pfiles.forEach(function (f) {
          var data = f.path === 'conoscenza.md' ? knowledgeMd(docsExport, prevP && prevP.docsRaccolta) : f.data;
          writes.push({ path: dir + '/' + f.path, data: data });
        });
        if (prevP) summary.progetti.aggiornati++; else summary.progetti.nuovi++;
      }
      upsert(ledger, pid, { tipo: 'project', titolo: p.name, uuid: p.uuid, dir: dir, hashExport: ph, hashHarvest: await combineHash(ph, prevP && prevP.hashRaccolta), docsExport: docsExport, manuale: true, documenti: p.docs.length, documentiVuoti: p.docs.filter(function (d) { return !d.content; }).length, escluso: undefined }, when);
    }

    // memoria
    if (memories.account) {
      var mm = frontmatter({ scrinium: 'memoria', origine: 'esportazione ufficiale', data: stamp }) + '\n# Memoria dell\'account d\'ateneo\n\n' + memories.account.trim() + '\n';
      var mh = await sha256(memories.account.trim());
      if (!ledger.items['memory:account'] || ledger.items['memory:account'].hashHarvest !== mh) { writes.push({ path: 'memory/export/account.md', data: mm }); summary.memoria++; }
      upsert(ledger, 'memory:account', { tipo: 'memory', titolo: 'Memoria dell\'account', path: 'memory/export/account.md', hashHarvest: mh }, when);
    }

    // file di memoria (archivio della memoria): come quelli della raccolta
    for (var mf = 0; mf < memFiles.length; mf++) {
      var mkey = 'memory:' + memFiles[mf].path;
      var mh2 = await sha256(memFiles[mf].text);
      var prevMem = ledger.items[mkey];
      if (!prevMem || prevMem.hashHarvest !== mh2) { writes.push({ path: 'memory/account/' + memFiles[mf].path, data: memFiles[mf].text }); summary.memoria++; }
      upsert(ledger, mkey, { tipo: 'memory', titolo: memFiles[mf].path, path: 'memory/account/' + memFiles[mf].path, hashHarvest: mh2, rimosso: undefined }, when);
    }

    // artifact: dall'esportazione arrivano solo titolo e link
    for (var k = 0; k < artifacts.length; k++) {
      var a = artifacts[k];
      var aid = 'artifact:' + (a.id || a.url);
      var meta = { titolo: a.title, link: a.url, creato: a.created, aggiornato: a.updated, tipo: a.type };
      var ah = await sha256(JSON.stringify(meta));
      var prevA = ledger.items[aid];
      // un artifact già raccolto con il suo contenuto non torna a «solo link»
      if (prevA && prevA.dir && !prevA.soloLink) { upsert(ledger, aid, { titolo: a.title, link: a.url || prevA.link }, when); continue; }
      if (!prevA || prevA.hashHarvest !== ah) summary.artifact++;
      upsert(ledger, aid, { tipo: 'artifact', titolo: a.title, link: a.url, aggiornato: a.updated, hashHarvest: ah, manuale: true, soloLink: true }, when);
    }

    // indice delle conversazioni: unione con quello esistente
    var oldIndex = opts.chatIndex || [];
    var byId = {};
    oldIndex.forEach(function (x) { byId[x.uuid] = x; });
    index.forEach(function (x) { byId[x.uuid] = x; });
    var merged = Object.keys(byId).map(function (k) { return byId[k]; }).sort(function (a, b) { return String(b.updated).localeCompare(String(a.updated)); });
    writes.push({ path: 'chats/index.json', data: JSON.stringify(merged, null, 1) });

    var projIndex = (opts.projectIndex || []).filter(function (x) { return !projects.some(function (p) { return p.uuid === x.uuid; }); });
    projects.forEach(function (p) { var it = ledger.items['project:' + p.uuid]; if (it && !it.escluso) projIndex.push({ uuid: p.uuid, name: p.name, description: p.description, updated: p.updated, dir: it.dir }); });
    projIndex.sort(function (a, b) { return String(b.updated).localeCompare(String(a.updated)); });
    writes.push({ path: 'projects/index.json', data: JSON.stringify(projIndex, null, 1) });

    summary.vuota = !convs.length && !projects.length && !artifacts.length && !memories.account && !Object.keys(memories.projects).length && !memFiles.length;
    if (summary.vuota) return { writes: [], summary: summary, ledger: ledger, conversations: [], projects: [] };
    ledger.aggiornato = when;
    ledger.importazioni.push({ data: when, tipo: 'esportazione', file: summary.raw.slice(), conversazioni: summary.conversazioni, progetti: summary.progetti, artifact: artifacts.length });
    writes.push({ path: 'ledger.json', data: JSON.stringify(ledger, null, 1) });
    summary.totali = { conversazioni: convs.length, progetti: projects.length, artifact: artifacts.length, memoriaProgetti: Object.keys(memories.projects).length, fileMemoria: memFiles.length };
    return { writes: writes, summary: summary, ledger: ledger, conversations: convs, projects: projects };
  }

  /* File di un progetto nel vault. */
  function projectFiles(p, memory) {
    var files = [];
    files.push({ path: 'progetto.md', data: frontmatter({ scrinium: 'progetto', uuid: p.uuid, nome: p.name, creato: p.created, aggiornato: p.updated, documenti: p.docs.length }) + '\n# ' + p.name + '\n\n' + (p.description ? p.description.trim() + '\n' : '') });
    files.push({ path: 'istruzioni.md', data: p.instructions ? p.instructions.trim() + '\n' : '' });
    var used = {};
    p.docs.forEach(function (d) {
      var name = fileName(d.name);
      if (!/\.[a-z0-9]{1,5}$/i.test(name)) name += '.md';
      var base = name, n = 2;
      while (used[name.toLowerCase()]) { name = base.replace(/(\.[^.]+)$/, ' (' + n + ')$1'); n++; }
      used[name.toLowerCase()] = 1;
      if (d.content) files.push({ path: 'conoscenza/' + name, data: d.content });
    });
    var missing = p.docs.filter(function (d) { return !d.content; }).map(function (d) { return d.name; });
    files.push({ path: 'conoscenza.md', data: '# Conoscenza del progetto\n\n' + (p.docs.length ? p.docs.map(function (d) { return '- ' + d.name + (d.content ? '' : ' — *contenuto non presente nell\'esportazione*'); }).join('\n') : '*Nessun documento.*') + '\n' + (missing.length ? '\nI documenti segnati vanno recuperati dalle tue cartelle o, dalla fase 2, con la raccolta dall\'interno del progetto.\n' : '') });
    if (memory) files.push({ path: 'memoria.md', data: '# Memoria del progetto\n\n' + memory.trim() + '\n' });
    return files;
  }

  /* ---------- ricreazione di un progetto */

  /* Dossier di continuità: memoria del progetto e indice delle conversazioni. */
  function projectDossier(p, convIndex, memory, when) {
    var convs = (convIndex || []).filter(function (c) { return c.project === p.uuid; }).sort(function (a, b) { return String(a.created).localeCompare(String(b.created)); });
    var out = ['# Dossier di continuità — ' + p.name, ''];
    out.push('Questo file riassume il lavoro svolto nel progetto «' + p.name + '» in un altro account. Serve a riprendere il lavoro sapendo che cosa è già stato fatto. Generato da Scrinium il ' + fmtDate(when || new Date().toISOString()) + '.', '');
    if (p.description) out.push('## Descrizione', '', p.description.trim(), '');
    out.push('## Memoria del progetto', '', memory ? memory.trim() : '*Nessuna memoria di progetto nell\'esportazione.*', '');
    out.push('## Conversazioni (' + convs.length + ')', '');
    if (!convs.length) out.push('*L\'esportazione non indica quali conversazioni appartenessero a questo progetto.*', '');
    convs.forEach(function (c) {
      out.push('- **' + c.title + '** (' + fmtDate(c.created) + (c.n ? ', ' + c.n + ' messaggi' : '') + ')' + (c.first ? ': ' + c.first : ''));
    });
    if (p.docs && p.docs.length) {
      out.push('', '## Documenti di conoscenza', '');
      p.docs.forEach(function (d) { out.push('- ' + d.name); });
    }
    return out.join('\n').trim() + '\n';
  }

  function resumeMessage(p) {
    return 'Questo progetto continua il lavoro del progetto «' + p.name + '» svolto in un altro account. Leggi il file «Dossier - ' + fileName(p.name) + '.md» tra i file del progetto: contiene la memoria del progetto e l\'elenco delle conversazioni precedenti. Poi dimmi in poche righe a che punto eravamo e che cosa resta aperto.';
  }

  /* Passi della procedura guidata. */
  function recreateSteps(p, hasKnowledge, missing) {
    var steps = [
      { id: 'crea', titolo: 'Crea il progetto', testo: 'Nell\'account personale apri claude.ai, scegli «Projects» e poi «New project». Come nome usa:', copia: p.name },
      { id: 'descrizione', titolo: 'Descrizione', testo: p.description ? 'Incolla la descrizione:' : 'Il progetto originale non ha descrizione: puoi saltare questo passo.', copia: p.description || '' },
      { id: 'istruzioni', titolo: 'Istruzioni', testo: p.instructions ? 'Apri le istruzioni del progetto («Instructions» o «Set project instructions») e incolla:' : 'Il progetto originale non ha istruzioni: puoi saltare questo passo.', copia: p.instructions || '' },
      { id: 'conoscenza', titolo: 'File di conoscenza', testo: hasKnowledge ? 'Scarica il pacchetto, decomprimilo e trascina nella conoscenza del progetto i file della cartella «conoscenza».' + (missing ? (missing === 1 ? ' Manca un documento che l\'esportazione non contiene: è elencato' : ' Mancano ' + missing + ' documenti che l\'esportazione non contiene: sono elencati') + ' in «conoscenza.md».' : '') : (missing ? (missing === 1 ? 'L\'esportazione non contiene il testo dell\'unico documento: è elencato' : 'L\'esportazione non contiene il testo dei ' + missing + ' documenti: sono elencati') + ' in «conoscenza.md», da recuperare dalle tue cartelle.' : 'Il progetto originale non ha documenti di conoscenza.'), copia: '' },
      { id: 'dossier', titolo: 'Dossier di continuità', testo: 'Aggiungi alla conoscenza anche il file «Dossier - ' + fileName(p.name) + '.md» contenuto nel pacchetto.', copia: '' },
      { id: 'riprendi', titolo: 'Riprendi il lavoro', testo: 'Apri una nuova conversazione nel progetto e invia questo primo messaggio:', copia: resumeMessage(p) }
    ];
    return steps;
  }

  /* ---------- skill */

  /* files: [{ path, data }] da uno ZIP o da una cartella. Restituisce le skill trovate. */
  function findSkills(files) {
    var roots = [];
    files.forEach(function (f) {
      var parts = f.path.replace(/\\/g, '/').replace(/^\/+/, '').split('/');
      if (parts[parts.length - 1].toLowerCase() !== 'skill.md') return;
      if (parts.some(function (x) { return x === '__MACOSX'; })) return;
      roots.push(parts.slice(0, -1).join('/'));
    });
    // una SKILL.md dentro un'altra skill appartiene alla prima
    roots.sort(function (a, b) { return a.length - b.length; });
    var kept = [];
    roots.forEach(function (r) { if (!kept.some(function (k) { return k === '' ? r !== '' : (r.indexOf(k + '/') === 0); })) kept.push(r); });
    return kept.map(function (r) {
      var prefix = r ? r + '/' : '';
      var own = files.filter(function (f) {
        var p = f.path.replace(/\\/g, '/').replace(/^\/+/, '');
        return p.indexOf(prefix) === 0 && !/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/.test(p);
      }).map(function (f) { return { path: f.path.replace(/\\/g, '/').replace(/^\/+/, '').slice(prefix.length), data: f.data }; });
      var skillMd = own.filter(function (f) { return f.path.toLowerCase() === 'skill.md'; })[0];
      var text = typeof skillMd.data === 'string' ? skillMd.data : new TextDecoder().decode(skillMd.data);
      var fm = parseFrontmatter(text).fields;
      var folder = r ? r.split('/').pop() : '';
      var name = String(fm.name || folder || 'skill').trim();
      return { name: name, folder: slug(name, 64), description: String(fm.description || '').trim(), files: own, rootInSource: r };
    });
  }

  /* Percorsi per lo ZIP da caricare in claude.ai: la cartella della skill come radice. */
  function skillZipEntries(skill) {
    return skill.files.map(function (f) { return { path: skill.folder + '/' + f.path, data: f.data }; });
  }

  /* Scritture e voci del ledger per un insieme di skill, senza scrivere il ledger. */
  async function skillWrites(skills, ledger, when, source, rules, noRegress) {
    var writes = [], summary = { nuove: [], aggiornate: [], invariate: [], escluse: [], indietro: [] };
    for (var i = 0; i < skills.length; i++) {
      var s = skills[i];
      var id = 'skill:' + s.folder;
      var ex = isExcluded(rules || emptyRules(), { titolo: s.name });
      if (ex) { summary.escluse.push(s.name + ': ' + ex); upsert(ledger, id, { tipo: 'skill', titolo: s.name, escluso: ex }, when); continue; }
      var h = await hashFiles(s.files);
      var prev = ledger.items[id];
      if (prev && prev.hashHarvest === h) { if (noRegress && prev.ateneoIndietro) delete prev.ateneoIndietro; summary.invariate.push(s.name); continue; }
      // la raccolta trova una versione già superata (per esempio modificata nell'Officina): non si torna indietro
      if (noRegress && prev && (prev.versioni || []).some(function (v) { return v.hash === h; })) { summary.indietro.push(s.name); prev.ateneoIndietro = true; continue; }
      var dir = 'skills/' + s.folder;
      // al cambio di versione si riscrive la cartella intera: i file spariti vanno tolti
      if (prev && prev.files) prev.files.forEach(function (p) { if (!s.files.some(function (f) { return f.path === p; })) writes.push({ path: dir + '/' + p, remove: true }); });
      s.files.forEach(function (f) { writes.push({ path: dir + '/' + f.path, data: f.data }); });
      var versions = (prev && prev.versioni) ? prev.versioni.slice() : [];
      versions.push({ hash: h, data: when, origine: s.source || source });
      var meta = { scrinium: 1, nome: s.name, descrizione: s.description, hash: h, raccolta: when, origine: s.source || source, versioni: versions };
      writes.push({ path: dir + '/.scrinium.json', data: JSON.stringify(meta, null, 1) });
      upsert(ledger, id, { tipo: 'skill', titolo: s.name, descrizione: s.description, dir: dir, hashHarvest: h, versioni: versions, files: s.files.map(function (f) { return f.path; }), escluso: undefined, ateneoIndietro: source.indexOf('raccolta') === 0 ? undefined : (prev ? true : undefined) }, when);
      (prev && !prev.escluso ? summary.aggiornate : summary.nuove).push(s.name);
    }
    return { writes: writes, summary: summary };
  }

  async function planSkillImport(skills, ledger, opts) {
    opts = opts || {};
    var when = opts.when || new Date().toISOString();
    var source = opts.source || 'importazione manuale';
    var r = await skillWrites(skills, ledger, when, source, opts.exclusions);
    var writes = r.writes, summary = r.summary;
    if (summary.nuove.length || summary.aggiornate.length) {
      ledger.aggiornato = when;
      ledger.importazioni.push({ data: when, tipo: 'skill', origine: source, nuove: summary.nuove.length, aggiornate: summary.aggiornate.length });
      writes.push({ path: 'ledger.json', data: JSON.stringify(ledger, null, 1) });
    }
    return { writes: writes, summary: summary, ledger: ledger };
  }


  /* ---------- esclusioni (exclusions.yaml, sottoinsieme: tre elenchi di stringhe) */

  function emptyRules() { return { per_nome: [], per_link: [], per_etichetta: [] }; }

  function parseExclusions(text) {
    var rules = emptyRules(), key = null;
    function val(v) {
      v = v.trim();
      if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch (e) { return v.slice(1, -1); } }
      if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
      return v;
    }
    String(text || '').split(/\r?\n/).forEach(function (line) {
      if (/^\s*#/.test(line) || !line.trim()) return;
      var k = /^([a-z_]+):\s*(.*)$/.exec(line);
      if (k) {
        key = rules.hasOwnProperty(k[1]) ? k[1] : null;
        if (key && /^\[.*\]$/.test(k[2].trim())) {
          var inner = k[2].trim().slice(1, -1);
          var re = /\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^,]+))\s*(?:,|$)/g, m;
          while ((m = re.exec(inner)) !== null) {
            var v = m[1] !== undefined ? JSON.parse('"' + m[1] + '"') : m[2] !== undefined ? m[2].replace(/''/g, "'") : m[3].trim();
            if (v) rules[key].push(v);
          }
        }
        return;
      }
      var it = /^\s*-\s+(.*)$/.exec(line);
      if (it && key) { var v2 = val(it[1]); if (v2) rules[key].push(v2); }
    });
    return rules;
  }

  function serializeExclusions(rules) {
    var head = ['# Scrinium — regole di esclusione.',
      '# Ciò che corrisponde a una regola non entra nel vault (raccolta e importazione).',
      '# per_nome: titolo esatto (maiuscole e accenti non contano)',
      '# per_link: link di claude.ai',
      '# per_etichetta: testo che, se compare nel titolo, esclude l\'elemento'];
    var out = head.slice();
    ['per_nome', 'per_link', 'per_etichetta'].forEach(function (k) {
      var list = rules[k] || [];
      if (!list.length) { out.push(k + ': []'); return; }
      out.push(k + ':');
      list.forEach(function (v) { out.push('  - ' + JSON.stringify(v)); });
    });
    return out.join('\n') + '\n';
  }

  /* Motivo dell'esclusione, oppure stringa vuota. */
  function isExcluded(rules, item) {
    if (!rules) return '';
    var t = normalize(item.titolo || '').trim();
    var i;
    for (i = 0; i < (rules.per_nome || []).length; i++) if (t && normalize(rules.per_nome[i]).trim() === t) return 'per nome';
    for (i = 0; i < (rules.per_link || []).length; i++) if (item.link && String(item.link).replace(/\/+$/, '') === String(rules.per_link[i]).replace(/\/+$/, '')) return 'per link';
    for (i = 0; i < (rules.per_etichetta || []).length; i++) { var e = normalize(rules.per_etichetta[i]).trim(); if (e && t.indexOf(e) !== -1) return 'per etichetta «' + rules.per_etichetta[i] + '»'; }
    return '';
  }

  /* ---------- raccolta dall'interno dell'account (fase 2) */

  async function combineHash(a, b) {
    if (!a) return b || '';
    if (!b) return a;
    return sha256(a + '|' + b);
  }

  /* Indice della conoscenza di un progetto, unendo esportazione e raccolta. */
  function knowledgeMd(docsExport, docsRaccolta) {
    var byName = {}, order = [];
    (docsExport || []).forEach(function (d) { var k = d.nome.toLowerCase(); if (!byName[k]) { byName[k] = { nome: d.nome, presente: !!d.presente }; order.push(k); } else if (d.presente) byName[k].presente = true; });
    (docsRaccolta || []).forEach(function (n) { var k = n.toLowerCase(); if (!byName[k]) { byName[k] = { nome: n, presente: true }; order.push(k); } else byName[k].presente = true; });
    var missing = order.filter(function (k) { return !byName[k].presente; }).length;
    return '# Conoscenza del progetto\n\n' + (order.length ? order.map(function (k) { return '- ' + byName[k].nome + (byName[k].presente ? '' : ' — *contenuto non presente nell\'esportazione*'); }).join('\n') : '*Nessun documento.*') + '\n' + (missing ? '\nI documenti segnati vanno recuperati dalle tue cartelle o con la raccolta dall\'interno del progetto.\n' : '');
  }

  function isHarvestPackage(files) {
    return files.some(function (f) {
      if (!/(^|\/)manifest\.json$/.test(f.path) || f.path.split('/').length > 2) return false;
      try { return JSON.parse(decode(f.data)).scrinium === 'raccolta'; } catch (e) { return false; }
    });
  }

  function isoWeek(iso) {
    var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
    var day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    var y = d.getUTCFullYear();
    var w = Math.ceil(((d - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
    return y + '-W' + (w < 10 ? '0' : '') + w;
  }

  /* Piano di una raccolta.
     files: il pacchetto di raccolta ([{ path, data }]), con manifest.json in radice (o dentro una sola cartella).
     opts: { when, exclusions, projectIndex }.
     Restituisce { writes, summary, ledger, report }. */
  async function planHarvest(files, ledger, opts) {
    opts = opts || {};
    var when = opts.when || new Date().toISOString();
    var stamp = day(when);
    var rules = opts.exclusions || emptyRules();
    // radice del pacchetto
    var mf = files.filter(function (f) { return /(^|\/)manifest\.json$/.test(f.path) && f.path.split('/').length <= 2; })[0];
    if (!mf) throw new Error('Pacchetto di raccolta senza manifest.json');
    var manifest = JSON.parse(decode(mf.data));
    if (manifest.scrinium !== 'raccolta') throw new Error('manifest.json non è di una raccolta di Scrinium');
    var prefix = mf.path.indexOf('/') !== -1 ? mf.path.split('/')[0] + '/' : '';
    var all = files.filter(function (f) { return f.path.indexOf(prefix) === 0 && f.path !== mf.path; }).map(function (f) { return { path: f.path.slice(prefix.length), data: f.data }; });
    function under(dir) { return all.filter(function (f) { return f.path.indexOf(dir + '/') === 0; }).map(function (f) { return { path: f.path.slice(dir.length + 1), data: f.data }; }); }
    function groups(dir) {
      var g = {};
      under(dir).forEach(function (f) { var i = f.path.indexOf('/'); if (i === -1) return; var k = f.path.slice(0, i); (g[k] = g[k] || []).push({ path: f.path.slice(i + 1), data: f.data }); });
      return g;
    }
    var writes = [];
    var S = { skill: null, artifact: { nuovi: [], aggiornati: [], invariati: [], soloMeta: [] }, memoria: { nuovi: [], aggiornati: [], invariati: [], rimossi: [] }, progetti: { nuovi: [], aggiornati: [], invariati: [] }, sintesi: [], esclusi: [], note: [].concat(manifest.note || []), mancanti: [].concat(manifest.mancanti || []) };

    // skill
    var skills = findSkills(under('skills'));
    skills.forEach(function (sk) { sk.source = 'raccolta del ' + fmtDate(when); });
    var sr = await skillWrites(skills, ledger, when, 'raccolta del ' + fmtDate(when), rules, true);
    writes = writes.concat(sr.writes);
    S.skill = sr.summary;
    S.esclusi = S.esclusi.concat(sr.summary.escluse.map(function (x) { return 'Skill ' + x; }));

    // artifact
    var ag = groups('artifacts');
    var akeys = Object.keys(ag);
    for (var a = 0; a < akeys.length; a++) {
      var grp = ag[akeys[a]];
      var metaF = grp.filter(function (f) { return f.path === 'meta.json'; })[0];
      var meta = {};
      try { meta = metaF ? JSON.parse(decode(metaF.data)) : {}; } catch (e) { S.note.push('artifact ' + akeys[a] + ': meta.json non valido'); }
      var content = grp.filter(function (f) { return f.path !== 'meta.json'; });
      var aid0 = String(meta.id || akeys[a]);
      var titolo = String(meta.titolo || meta.title || aid0);
      var link = String(meta.link || meta.url || '');
      // stessa voce dell'esportazione, se il link coincide
      var key = 'artifact:' + aid0;
      if (!ledger.items[key] && link) Object.keys(ledger.items).forEach(function (k) { if (k.indexOf('artifact:') === 0 && ledger.items[k].link && ledger.items[k].link.replace(/\/+$/, '') === link.replace(/\/+$/, '')) key = k; });
      var exA = isExcluded(rules, { titolo: titolo, link: link });
      if (exA) { S.esclusi.push('Artifact «' + titolo + '»: ' + exA); upsert(ledger, key, { tipo: 'artifact', titolo: titolo, link: link, escluso: exA }, when); continue; }
      var prevA = ledger.items[key];
      var adir = prevA && prevA.dir ? prevA.dir : 'artifacts/' + slug(titolo, 50) + '-' + slug(aid0, 8);
      var ah = await hashFiles(content.length ? content : [{ path: 'meta', data: JSON.stringify({ titolo: titolo, link: link, versione: meta.versione || '' }) }]);
      var info = { scrinium: 1, id: aid0, titolo: titolo, link: link, tipo: meta.tipo || '', versione: meta.versione || '', aggiornato: meta.aggiornato || '', raccolto: when, file: content.map(function (f) { return f.path; }), nota: meta.nota || '' };
      if (prevA && prevA.hashHarvest === ah && !prevA.soloLink) { S.artifact.invariati.push(titolo); }
      else {
        if (prevA && prevA.files) prevA.files.forEach(function (p) { if (!content.some(function (f) { return f.path === p; })) writes.push({ path: adir + '/' + p, remove: true }); });
        content.forEach(function (f) { writes.push({ path: adir + '/' + f.path, data: f.data }); });
        writes.push({ path: adir + '/.scrinium.json', data: JSON.stringify(info, null, 1) });
        (prevA && !prevA.soloLink && !prevA.escluso ? S.artifact.aggiornati : S.artifact.nuovi).push(titolo);
        if (!content.length) S.artifact.soloMeta.push(titolo + (meta.tipo ? ' (' + meta.tipo + ')' : ''));
      }
      upsert(ledger, key, { tipo: 'artifact', titolo: titolo, link: link, dir: adir, files: content.map(function (f) { return f.path; }), formato: meta.tipo || '', aggiornato: meta.aggiornato || (prevA && prevA.aggiornato) || '', versione: meta.versione || '', hashHarvest: ah, manuale: !content.length, soloLink: undefined, escluso: undefined }, when);
    }

    // memoria: copia dei file di memoria dell'account
    var mem = under('memory');
    var seen = {};
    for (var m = 0; m < mem.length; m++) {
      var mf2 = mem[m];
      var mkey = 'memory:' + mf2.path;
      seen[mkey] = 1;
      var mh = await sha256(mf2.data);
      var prevM = ledger.items[mkey];
      if (prevM && prevM.hashHarvest === mh) { S.memoria.invariati.push(mf2.path); }
      else { writes.push({ path: 'memory/account/' + mf2.path, data: mf2.data }); (prevM ? S.memoria.aggiornati : S.memoria.nuovi).push(mf2.path); }
      upsert(ledger, mkey, { tipo: 'memory', titolo: mf2.path, path: 'memory/account/' + mf2.path, hashHarvest: mh, rimosso: undefined }, when);
    }
    // elenco completo dei file di memoria dell'account: ciò che non c'è più è stato rimosso
    var elenco = Array.isArray(manifest.memoriaElenco) ? manifest.memoriaElenco.map(function (x) { return 'memory:' + String(x).replace(/^\/+/, ''); }) : null;
    if (elenco) elenco.forEach(function (k) { seen[k] = 1; });
    if ((elenco && elenco.length) || (manifest.memoriaCompleta && mem.length)) {
      Object.keys(ledger.items).forEach(function (k) {
        var it = ledger.items[k];
        if (k.indexOf('memory:') === 0 && k !== 'memory:account' && !seen[k] && !it.rimosso && it.path) {
          writes.push({ path: it.path, remove: true });
          S.memoria.rimossi.push(it.titolo);
          upsert(ledger, k, { rimosso: when }, when);
        }
      });
    }

    // progetti, raccolti dall'interno di ciascun progetto
    var pg = groups('projects');
    var pkeys = Object.keys(pg);
    var projIndex = (opts.projectIndex || []).slice();
    var projIndexChanged = false;
    for (var q = 0; q < pkeys.length; q++) {
      var pf = pg[pkeys[q]];
      var pmF = pf.filter(function (f) { return f.path === 'meta.json'; })[0];
      var pmeta = {};
      try { pmeta = pmF ? JSON.parse(decode(pmF.data)) : {}; } catch (e) { S.note.push('progetto ' + pkeys[q] + ': meta.json non valido'); }
      var nome = String(pmeta.nome || pmeta.name || pkeys[q]);
      var exP = isExcluded(rules, { titolo: nome, link: pmeta.link || '' });
      if (exP) { S.esclusi.push('Progetto «' + nome + '»: ' + exP); continue; }
      var pkey = pmeta.uuid ? 'project:' + pmeta.uuid : null;
      if (!pkey || !ledger.items[pkey]) {
        var nn = normalize(nome).trim();
        Object.keys(ledger.items).forEach(function (k) { if (k.indexOf('project:') === 0 && normalize(ledger.items[k].titolo || '').trim() === nn) pkey = k; });
      }
      if (!pkey) pkey = 'project:nome-' + slug(nome, 60);
      var prevP = ledger.items[pkey];
      var pdir = prevP && prevP.dir ? prevP.dir : 'projects/' + slug(nome, 50) + '-' + (pmeta.uuid ? String(pmeta.uuid).slice(0, 8) : 'raccolto');
      var instr = pf.filter(function (f) { return f.path === 'istruzioni.md'; })[0];
      var know = pf.filter(function (f) { return f.path.indexOf('conoscenza/') === 0 && f.path.split('/').length === 2; });
      var hashParts = (instr ? [{ path: 'istruzioni.md', data: instr.data }] : []).concat(know);
      var hr = await hashFiles(hashParts);
      var docsR = know.map(function (f) { return f.path.slice('conoscenza/'.length); });
      if (prevP && prevP.hashRaccolta === hr) { S.progetti.invariati.push(nome); }
      else {
        if (instr) writes.push({ path: pdir + '/istruzioni.md', data: instr.data });
        know.forEach(function (f) { writes.push({ path: pdir + '/' + f.path, data: f.data }); });
        writes.push({ path: pdir + '/conoscenza.md', data: knowledgeMd(prevP && prevP.docsExport, docsR) });
        if (!prevP) writes.push({ path: pdir + '/progetto.md', data: frontmatter({ scrinium: 'progetto', uuid: pmeta.uuid || '', nome: nome, origine: 'raccolta' }) + '\n# ' + nome + '\n\n' + (pmeta.descrizione ? String(pmeta.descrizione).trim() + '\n' : '') });
        (prevP ? S.progetti.aggiornati : S.progetti.nuovi).push(nome);
      }
      var exportHash = prevP ? (prevP.hashExport || (prevP.hashRaccolta ? '' : prevP.hashHarvest)) : '';
      upsert(ledger, pkey, { tipo: 'project', titolo: nome, uuid: pmeta.uuid || (prevP && prevP.uuid) || '', dir: pdir, hashExport: exportHash || undefined, hashRaccolta: hr, hashHarvest: await combineHash(exportHash, hr), docsRaccolta: docsR, istruzioniRaccolte: !!instr, manuale: true }, when);
      var puuid = pmeta.uuid || (prevP && prevP.uuid) || pkey.replace(/^project:/, '');
      if (!projIndex.some(function (x) { return x.uuid === puuid; })) { projIndex.push({ uuid: puuid, name: nome, description: pmeta.descrizione || '', updated: when, dir: pdir }); projIndexChanged = true; }
      (pmeta.mancanti || []).forEach(function (x) { S.mancanti.push('Progetto «' + nome + '»: ' + x); });
    }
    if (projIndexChanged) writes.push({ path: 'projects/index.json', data: JSON.stringify(projIndex, null, 1) });

    // sintesi delle conversazioni
    var dg = under('digests');
    for (var d = 0; d < dg.length; d++) {
      var dname = dg[d].path.replace(/\//g, '-');
      var dh = await sha256(dg[d].data);
      var dkey = 'digest:' + dname;
      if (!ledger.items[dkey] || ledger.items[dkey].hashHarvest !== dh) { writes.push({ path: 'chats/digests/' + dname, data: dg[d].data }); S.sintesi.push(dname); }
      upsert(ledger, dkey, { tipo: 'digest', titolo: dname.replace(/\.md$/, ''), path: 'chats/digests/' + dname, hashHarvest: dh, archivio: true }, when);
    }

    // versione della skill di raccolta che ha lavorato
    var rv = manifest.versioneRoutine || opts.routineVersion || '';
    if (rv) stampRoutine(ledger, 'raccolta', rv, when);

    // verbale
    var report = harvestReport(manifest, S, when);
    var rname = 'harvests/' + stamp + '-' + when.slice(11, 16).replace(':', '') + '.md';
    writes.push({ path: rname, data: report });
    ledger.aggiornato = when;
    ledger.ultimaRaccolta = when;
    ledger.importazioni.push({ data: when, tipo: 'raccolta', modalita: manifest.modalita || '', verbale: rname, versioneRoutine: rv || undefined,
      skill: S.skill.nuove.length + S.skill.aggiornate.length, artifact: S.artifact.nuovi.length + S.artifact.aggiornati.length,
      memoria: S.memoria.nuovi.length + S.memoria.aggiornati.length, progetti: S.progetti.nuovi.length + S.progetti.aggiornati.length, sintesi: S.sintesi.length, esclusi: S.esclusi.length });
    writes.push({ path: 'ledger.json', data: JSON.stringify(ledger, null, 1) });
    return { writes: writes, summary: S, ledger: ledger, report: report, verbale: rname, manifest: manifest };
  }

  /* File caricati a mano per un artifact (per esempio la pagina scaricata dal suo menu). */
  async function planAttachArtifact(ledger, key, files, opts) {
    opts = opts || {};
    var when = opts.when || new Date().toISOString();
    var it = ledger.items[key];
    if (!it) throw new Error('artifact sconosciuto: ' + key);
    var dir = it.dir || 'artifacts/' + slug(it.titolo, 50) + '-' + slug(key.replace(/^artifact:/, ''), 8);
    var writes = [];
    (it.files || []).forEach(function (p) { if (!files.some(function (f) { return f.path === p; })) writes.push({ path: dir + '/' + p, remove: true }); });
    files.forEach(function (f) { writes.push({ path: dir + '/' + f.path, data: f.data }); });
    var h = await hashFiles(files);
    writes.push({ path: dir + '/.scrinium.json', data: JSON.stringify({ scrinium: 1, id: key.replace(/^artifact:/, ''), titolo: it.titolo, link: it.link || '', tipo: it.formato || '', raccolto: when, origine: 'caricato a mano', file: files.map(function (f) { return f.path; }) }, null, 1) });
    upsert(ledger, key, { dir: dir, files: files.map(function (f) { return f.path; }), hashHarvest: h, manuale: false, soloLink: undefined }, when);
    ledger.aggiornato = when;
    writes.push({ path: 'ledger.json', data: JSON.stringify(ledger, null, 1) });
    return { writes: writes, ledger: ledger };
  }

  function harvestReport(manifest, S, when) {
    function sec(title, list) { return list && list.length ? ['', '### ' + title, ''].concat(list.slice().sort(function (a, b) { return a.localeCompare(b, 'it'); }).map(function (x) { return '- ' + x; })) : []; }
    var out = [frontmatter({ scrinium: 'verbale', data: when, modalita: manifest.modalita || '', account: manifest.account || 'ateneo', sessione: manifest.sessione || '' }), '# Raccolta del ' + fmtDate(when), ''];
    var tot = function (o) { return (o.nuove || o.nuovi || []).length + ' nuovi, ' + (o.aggiornate || o.aggiornati || []).length + ' aggiornati, ' + (o.invariate || o.invariati || []).length + ' invariati'; };
    out.push('| Tipo | Esito |', '| --- | --- |',
      '| Skill | ' + tot(S.skill) + ' |',
      '| Artifact | ' + tot(S.artifact) + (S.artifact.soloMeta.length ? '; ' + S.artifact.soloMeta.length + ' solo con titolo e link' : '') + ' |',
      '| Memoria | ' + tot(S.memoria) + (S.memoria.rimossi.length ? '; ' + S.memoria.rimossi.length + ' rimossi' : '') + ' |',
      '| Progetti | ' + tot(S.progetti) + ' |',
      '| Sintesi delle conversazioni | ' + S.sintesi.length + ' |',
      '| Esclusi | ' + S.esclusi.length + ' |');
    out = out.concat(
      sec('Skill nuove', S.skill.nuove), sec('Skill aggiornate', S.skill.aggiornate),
      sec('Skill con una versione superata nell\'account d\'ateneo (caricaci la nuova)', S.skill.indietro),
      sec('Artifact nuovi', S.artifact.nuovi), sec('Artifact aggiornati', S.artifact.aggiornati),
      sec('Artifact di cui si è potuto registrare solo titolo e link', S.artifact.soloMeta),
      sec('Memoria: file nuovi', S.memoria.nuovi), sec('Memoria: file aggiornati', S.memoria.aggiornati), sec('Memoria: file rimossi nell\'account', S.memoria.rimossi),
      sec('Progetti nuovi', S.progetti.nuovi), sec('Progetti aggiornati', S.progetti.aggiornati),
      sec('Sintesi delle conversazioni', S.sintesi),
      sec('Esclusi', S.esclusi),
      sec('Non raccolti (vuoti da colmare)', S.mancanti),
      sec('Note della sessione', S.note));
    return out.join('\n') + '\n';
  }


  /* ---------- ripristino nell'account personale (fase 3) */

  var DA_PORTARE = { 'nuovo': 1, 'da-aggiornare': 1, 'manuale': 1, 'divergente': 1 };

  /* Che cosa resta da portare nell'account personale, per tipo. */
  function restorePlan(ledger) {
    var P = { skill: [], artifact: [], artifactManuali: [], memoria: [], progetti: [], divergenti: [] };
    var hasMemFiles = Object.keys(ledger.items).some(function (k) { return k.indexOf('memory:') === 0 && k !== 'memory:account' && !ledger.items[k].rimosso; });
    Object.keys(ledger.items).sort().forEach(function (k) {
      var it = ledger.items[k];
      if (!DA_PORTARE[it.stato]) return;
      if (it.stato === 'divergente') P.divergenti.push(it);
      if (it.tipo === 'skill') P.skill.push({ id: k, titolo: it.titolo, dir: it.dir, files: it.files || [], stato: it.stato });
      else if (it.tipo === 'artifact') {
        var has = it.files && it.files.length && !it.soloLink;
        var kind = !has ? 'manuale' : (it.files.some(function (f) { return /\.docx$/i.test(f); }) ? 'docx' : (it.files.some(function (f) { return /\.html?$/i.test(f); }) ? 'pagina' : 'file'));
        (has ? P.artifact : P.artifactManuali).push({ id: k, titolo: it.titolo, dir: it.dir || '', files: it.files || [], formato: it.formato || '', modo: kind, link: it.link || '', linkPersonale: it.linkPersonale || '', stato: it.stato });
      } else if (it.tipo === 'memory') {
        if (k === 'memory:account' && hasMemFiles) return; // i file raccolti sostituiscono la memoria in blocco dell'esportazione
        P.memoria.push({ id: k, titolo: it.titolo, path: it.path, destinazione: k === 'memory:account' ? '' : '/' + it.titolo.replace(/^\/+/, ''), stato: it.stato });
      } else if (it.tipo === 'project') P.progetti.push({ id: k, titolo: it.titolo, dir: it.dir, stato: it.stato });
    });
    return P;
  }

  /* Confronta le skill installate nell'account personale (copia sincronizzata) con il vault.
     installed: [{ name, files: [{ path, data }] }]. Aggiorna il ledger; restituisce il resoconto. */
  async function verifySkills(ledger, installed, opts) {
    opts = opts || {};
    var when = opts.when || new Date().toISOString();
    var byFolder = {};
    installed.forEach(function (s) { byFolder[slug(s.name, 64)] = s; });
    var R = { allineate: [], divergenti: [], daAggiornare: [], mancanti: [], giaAllineate: [] };
    var keys = Object.keys(ledger.items).filter(function (k) { return k.indexOf('skill:') === 0 && !ledger.items[k].escluso; });
    for (var i = 0; i < keys.length; i++) {
      var it = ledger.items[keys[i]];
      var inst = byFolder[keys[i].slice(6)];
      if (!inst) { R.mancanti.push(it.titolo); continue; }
      var h = await hashFiles(inst.files);
      if (h === it.hashHarvest) {
        if (it.hashRestore === h && !it.hashPersonal) R.giaAllineate.push(it.titolo);
        else { markRestored(ledger, keys[i], null, when); R.allineate.push(it.titolo); }
      } else if (it.hashRestore && h === it.hashRestore) {
        R.daAggiornare.push(it.titolo); // nell'account personale c'è la versione precedente
      } else {
        // diversa sia dal vault sia dall'ultima versione portata: cambiata nell'account personale
        if (!it.hashRestore) it.hashRestore = 'personale';
        it.hashPersonal = h; it.stato = stateOf(it); R.divergenti.push(it.titolo);
      }
    }
    return R;
  }


  /* ---------- versioni delle skill di Scrinium installate negli account */

  function compareVersions(a, b) {
    var x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number);
    for (var i = 0; i < 3; i++) { var d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; }
    return 0;
  }

  /* Registra nel ledger quale versione della skill ha lavorato (campo in testa al file). */
  function stampRoutine(ledger, nome, versione, when) {
    ledger.routine = ledger.routine || {};
    ledger.routine[nome] = { versione: versione, data: when || new Date().toISOString() };
    return ledger.routine[nome];
  }

  /* Avvisi per il Quadro: skill più vecchie dell'app o senza versione. */
  function routineWarnings(ledger, appVersion) {
    var out = [], R = ledger.routine || {};
    var usedHarvest = (ledger.importazioni || []).some(function (i) { return i.tipo === 'raccolta'; });
    // la verifica delle skill installate la fa solo la skill di ripristino
    var usedRestore = Object.keys(ledger.items || {}).some(function (k) { var it = ledger.items[k]; return it.hashPersonal || it.hashRestore === 'personale'; });
    [['raccolta', 'scrinium-raccolta', 'account d\'ateneo'], ['ripristino', 'scrinium-ripristino', 'account personale']].forEach(function (r) {
      var st = R[r[0]];
      if (st && compareVersions(st.versione, appVersion) < 0) out.push({ routine: r[0], skill: r[1], account: r[2], versione: st.versione, app: appVersion });
      else if (!st && ((r[0] === 'raccolta' && usedHarvest) || (r[0] === 'ripristino' && usedRestore))) out.push({ routine: r[0], skill: r[1], account: r[2], versione: '', app: appVersion });
    });
    return out;
  }

  /* ---------- banco di prova delle skill e preset per LM Studio */

  /* Prompt di sistema da una skill: SKILL.md e i riferimenti testuali, entro un limite di caratteri.
     files: [{ path, text }]. Gli script non servono a un modello senza strumenti e restano fuori. */
  function skillSystemPrompt(name, files, opts) {
    opts = opts || {};
    var max = opts.maxChars || 60000;
    var main = files.filter(function (f) { return f.path.toLowerCase() === 'skill.md'; })[0];
    var fm = parseFrontmatter(main ? main.text : '');
    var head = 'Segui le istruzioni della skill «' + (fm.fields.name || name) + '»' + (fm.fields.description ? ' (' + fm.fields.description + ')' : '') + '.\n'
      + 'Lavori senza strumenti: niente file, niente codice da eseguire. Dove la skill chiede di produrre un file, restituisci il contenuto nel testo della risposta.\n\n';
    var parts = [head + '=== SKILL.md ===\n' + fm.body.trim()];
    var used = parts[0].length, inclusi = ['SKILL.md'], esclusi = [], troncati = [];
    files.filter(function (f) { return f !== main; }).sort(function (a, b) { return a.path.localeCompare(b.path); }).forEach(function (f) {
      if (!/\.(md|txt|json|ya?ml|csv)$/i.test(f.path) || /(^|\/)scripts?\//i.test(f.path)) { esclusi.push(f.path); return; }
      var block = '\n\n=== ' + f.path + ' ===\n' + String(f.text).trim();
      if (used + block.length > max) {
        var room = max - used - 200;
        if (room > 2000) { parts.push(block.slice(0, room) + '\n[…]'); used += room; troncati.push(f.path); }
        else esclusi.push(f.path);
        return;
      }
      parts.push(block); used += block.length; inclusi.push(f.path);
    });
    return { prompt: parts.join(''), inclusi: inclusi, esclusi: esclusi, troncati: troncati, caratteri: used };
  }

  /* Preset di LM Studio (file .preset.json, da importare dal menu dei preset). */
  function lmStudioPreset(name, prompt, opts) {
    opts = opts || {};
    return {
      identifier: 'scrinium-' + slug(name, 40),
      name: 'Scrinium · ' + name,
      changed: true,
      description: opts.description || ('Skill «' + name + '» da Scrinium'),
      operation: { fields: [{ key: 'llm.prediction.systemPrompt', value: prompt }] },
      load: { fields: [] }
    };
  }

  function caseMd(c) {
    return frontmatter({ scrinium: 'caso', titolo: c.titolo, skill: c.skill, attese: c.attese || '', creato: c.creato || new Date().toISOString() }) + '\n' + String(c.testo || '').trim() + '\n';
  }
  function parseCase(text, path) {
    var p = parseFrontmatter(text || '');
    return { path: path || '', titolo: p.fields.titolo || (path || '').split('/').pop().replace(/\.md$/, ''), skill: p.fields.skill || '', attese: p.fields.attese || '', creato: p.fields.creato || '', testo: p.body.trim() };
  }

  /* Indicatori ricavati dal testo di un esito: parole, e il Marker Score se la skill lo riporta. */
  function indicators(text) {
    var t = String(text || '');
    var out = { parole: (t.match(/[\p{L}\p{N}’']+/gu) || []).length };
    var m = /marker\s*score[^\n\d]{0,40}(\d+(?:[.,]\d+)?)(?:[^\n\d]{0,40}(\d+(?:[.,]\d+)?))?/i.exec(t);
    if (m) { out.markerPre = parseFloat(m[1].replace(',', '.')); if (m[2]) out.markerPost = parseFloat(m[2].replace(',', '.')); }
    return out;
  }

  function resultPath(skillFolder, caso, when, versione) {
    return 'banco/' + skillFolder + '/esiti/' + when.slice(0, 19).replace(/[:T]/g, '-') + '-' + slug(caso, 40) + '-' + String(versione || '').slice(0, 8) + '.md';
  }
  function resultMd(r) {
    var ind = indicators(r.testo);
    return frontmatter({ scrinium: 'esito', caso: r.caso, skill: r.skill, versione: String(r.versione || '').slice(0, 12), motore: r.motore, modello: r.modello, data: r.data, secondi: r.secondi, parole: ind.parole, marker_pre: ind.markerPre, marker_post: ind.markerPost }) + '\n' + String(r.testo || '').trim() + '\n';
  }
  function parseResult(text, path) {
    var p = parseFrontmatter(text || '');
    var f = p.fields;
    return { path: path || '', caso: f.caso || '', skill: f.skill || '', versione: f.versione || '', motore: f.motore || '', modello: f.modello || '', data: f.data || '', secondi: f.secondi ? +f.secondi : null, parole: f.parole ? +f.parole : null, markerPre: f.marker_pre ? +f.marker_pre : null, markerPost: f.marker_post ? +f.marker_post : null, testo: p.body.trim() };
  }

  /* ---------- libreria di prompt e di istruzioni */

  function libraryMd(e) {
    return frontmatter({ scrinium: 'libreria', titolo: e.titolo, tipo: e.tipo || 'prompt', etichette: (e.etichette || []).filter(Boolean), origine: e.origine || '', aggiornato: e.aggiornato || new Date().toISOString() }) + '\n' + String(e.testo || '').trim() + '\n';
  }
  function parseLibrary(text, path) {
    var p = parseFrontmatter(text || ''), f = p.fields;
    var tags = String(f.etichette || '').replace(/^\[|\]$/g, '').split(',').map(function (x) { return x.trim().replace(/^"|"$/g, ''); }).filter(Boolean);
    return { path: path || '', titolo: f.titolo || (path || '').split('/').pop().replace(/\.md$/, ''), tipo: f.tipo || 'prompt', etichette: tags, origine: f.origine || '', aggiornato: f.aggiornato || '', testo: p.body.trim() };
  }
  function libraryPath(e) { return 'libreria/' + slug(e.titolo, 60) + '.md'; }

  /* ---------- ponte con Obsidian (e quindi con Socius) */

  /* Note da scrivere nella cartella Scrinium/ del vault di Obsidian: [{ path, text }]. */
  function obsidianNote(kind, item) {
    var tag = ['scrinium', kind];
    if (kind === 'sintesi') {
      return { path: 'Sintesi/' + fileName(item.nome.replace(/\.md$/, '')) + '.md', text: frontmatter({ fonte: 'Scrinium', tipo: 'sintesi delle conversazioni', settimana: item.nome.replace(/\.md$/, ''), tags: tag }) + '\n' + parseFrontmatter(item.text).body.trim() + '\n' };
    }
    if (kind === 'verbale') {
      return { path: 'Verbali/' + fileName(item.nome.replace(/\.md$/, '')) + '.md', text: frontmatter({ fonte: 'Scrinium', tipo: 'verbale di raccolta', tags: tag }) + '\n' + parseFrontmatter(item.text).body.trim() + '\n' };
    }
    if (kind === 'progetto') {
      return { path: 'Progetti/' + fileName(item.nome) + '.md', text: frontmatter({ fonte: 'Scrinium', tipo: 'istruzioni di progetto', progetto: item.nome, tags: tag }) + '\n# ' + item.nome + '\n\n' + (item.descrizione ? item.descrizione.trim() + '\n\n' : '') + '## Istruzioni\n\n' + (item.istruzioni ? item.istruzioni.trim() : '*Nessuna istruzione.*') + '\n' + (item.memoria ? '\n## Memoria del progetto\n\n' + item.memoria.trim() + '\n' : '') };
    }
    if (kind === 'conversazione') {
      var p = parseFrontmatter(item.text);
      var title = p.fields.titolo || item.nome;
      return { path: 'Conversazioni/' + day(p.fields.creata || '') + ' ' + fileName(title) + '.md', text: frontmatter({ fonte: 'Scrinium', tipo: 'conversazione', titolo: title, creata: p.fields.creata, progetto: p.fields.progetto, link: p.fields.link, tags: tag }) + '\n' + p.body.trim() + '\n' };
    }
    if (kind === 'libreria') {
      return { path: 'Libreria/' + fileName(item.titolo) + '.md', text: frontmatter({ fonte: 'Scrinium', tipo: item.tipo, tags: tag.concat(item.etichette || []) }) + '\n# ' + item.titolo + '\n\n' + item.testo.trim() + '\n' };
    }
    throw new Error('tipo di nota sconosciuto: ' + kind);
  }


  /* ---------- ricerca unica nel vault */

  var KINDS = [
    { tipo: 'conversazione', etichetta: 'Conversazioni', re: /^chats\/normalized\/.+\.md$/ },
    { tipo: 'sintesi', etichetta: 'Sintesi settimanali', re: /^chats\/digests\/.+\.md$/ },
    { tipo: 'progetto', etichetta: 'Progetti', re: /^projects\/[^\/]+\/(istruzioni\.md|memoria\.md|progetto\.md|conoscenza\/.+\.(md|txt|docx))$/ },
    { tipo: 'memoria', etichetta: 'Memoria', re: /^memory\/.+\.md$/ },
    { tipo: 'skill', etichetta: 'Skill', re: /^skills\/[^\/]+\/.+\.(md|txt)$/ },
    { tipo: 'libreria', etichetta: 'Libreria', re: /^libreria\/.+\.md$/ },
    { tipo: 'artifact', etichetta: 'Artifact', re: /^artifacts\/[^\/]+\/.+\.(docx|html?|md|txt)$/ },
    { tipo: 'verbale', etichetta: 'Verbali', re: /^harvests\/.+\.md$/ }
  ];
  function vaultKind(path) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].re.test(path)) return KINDS[i];
    return null;
  }
  function decodeEntities(s) {
    return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); }).replace(/&amp;/g, '&');
  }
  function htmlText(html) {
    return decodeEntities(String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|h\d|li|tr)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
  }
  /* Testo di un .docx: paragrafi di word/document.xml. */
  async function docxText(JSZip, bytes) {
    var zip = await JSZip.loadAsync(bytes);
    var f = zip.file('word/document.xml');
    if (!f) return '';
    var xml = await f.async('string');
    return decodeEntities(xml.replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')).replace(/\n{3,}/g, '\n\n').trim();
  }
  /* Titolo leggibile di un file del vault. */
  function vaultTitle(path, text) {
    var fm = parseFrontmatter(text || '').fields;
    if (fm.titolo) return fm.titolo;
    if (fm.nome) return fm.nome;
    var parts = path.split('/');
    if (/^skills\//.test(path)) return parts[1] + ' · ' + parts.slice(2).join('/');
    if (/^projects\//.test(path)) return parts[1].replace(/-[0-9a-f]{8}$|-raccolto$/, '').replace(/-/g, ' ') + ' · ' + parts.slice(2).join('/');
    if (/^artifacts\//.test(path)) return parts[parts.length - 1].replace(/\.[^.]+$/, '');
    return parts[parts.length - 1].replace(/\.md$/, '');
  }
  /* Raggruppa i risultati di search() per tipo, nell'ordine di KINDS. */
  function groupResults(results) {
    var groups = {};
    results.forEach(function (r) { var k = r.doc.kind || 'altro'; (groups[k] = groups[k] || []).push(r); });
    return KINDS.filter(function (k) { return groups[k.tipo]; }).map(function (k) { return { tipo: k.tipo, etichetta: k.etichetta, risultati: groups[k.tipo] }; });
  }

  /* ---------- cronologia dalle sintesi settimanali */

  var MESI = { gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12 };
  function parseItDate(s) {
    var m = /(\d{1,2})\s+([a-zà]+)\s+(\d{4})/i.exec(String(s || ''));
    if (m && MESI[m[2].toLowerCase()]) return m[3] + '-' + ('0' + MESI[m[2].toLowerCase()]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    var iso = /(\d{4}-\d{2}-\d{2})/.exec(String(s || ''));
    return iso ? iso[1] : '';
  }
  /* Voci di una sintesi: [{ titolo, data, progetto, link, decisioni, testi, aperte, settimana }]. */
  function parseDigest(text, name) {
    var body = parseFrontmatter(text || '').body;
    var week = String(name || '').replace(/\.md$/, '');
    return body.split(/^## /m).slice(1).map(function (block) {
      var lines = block.split('\n');
      var e = { titolo: lines[0].trim(), data: '', progetto: '', link: '', decisioni: '', testi: '', aperte: '', settimana: week };
      var meta = /^\*(.+)\*\s*$/m.exec(block);
      if (meta) {
        meta[1].split(' · ').forEach(function (p) {
          p = p.trim();
          if (/^https?:\/\//.test(p)) e.link = p;
          else if (/progetto/i.test(p)) { var q = /«([^»]+)»/.exec(p); e.progetto = q ? q[1] : p.replace(/^progetto\s*/i, ''); }
          else if (!e.data && parseItDate(p)) e.data = parseItDate(p);
        });
      }
      var f = function (label) { var m = new RegExp('\\*\\*' + label + ':\\*\\*\\s*([\\s\\S]*?)(?=\\n- \\*\\*|\\n\\n|$)').exec(block); return m ? m[1].replace(/\s+/g, ' ').trim() : ''; };
      e.decisioni = f('Decisioni'); e.testi = f('Testi prodotti'); e.aperte = f('Questioni aperte');
      return e;
    }).filter(function (e) { return e.titolo; });
  }
  /* Voci di un progetto: per nome nella sintesi, oppure per conversazione appartenente al progetto. */
  function projectTimeline(entries, project, chatIndex) {
    var name = normalize(project.name || '').trim();
    var chats = {};
    (chatIndex || []).forEach(function (c) { if (c.project === project.uuid) chats[c.uuid] = 1; });
    return entries.filter(function (e) {
      if (e.progetto && normalize(e.progetto).trim() === name) return true;
      var m = /\/chat\/([0-9a-f-]{36})/.exec(e.link || '');
      return !!(m && chats[m[1]]);
    }).sort(function (a, b) { return String(a.data).localeCompare(String(b.data)); });
  }
  function timelineMd(title, entries) {
    var out = ['# Cronologia — ' + title, ''];
    var open = entries.filter(function (e) { return e.aperte; }).slice(-1)[0];
    if (open) out.push('**Ultime questioni aperte** (' + fmtDate(open.data) + '): ' + open.aperte, '');
    entries.forEach(function (e) {
      out.push('## ' + (e.data ? fmtDate(e.data) + ' — ' : '') + e.titolo, '');
      if (e.decisioni) out.push('- **Decisioni:** ' + e.decisioni);
      if (e.testi) out.push('- **Testi prodotti:** ' + e.testi);
      if (e.aperte) out.push('- **Questioni aperte:** ' + e.aperte);
      if (e.link) out.push('- ' + e.link);
      out.push('');
    });
    return out.join('\n').trim() + '\n';
  }

  /* ---------- confronto riga per riga (Myers) */

  function diffLines(a, b) {
    var A = String(a || '').split('\n'), B = String(b || '').split('\n');
    var N = A.length, M = B.length, max = N + M, V = { 1: 0 }, trace = [];
    for (var d = 0; d <= max; d++) {
      trace.push(Object.assign({}, V));
      for (var k = -d; k <= d; k += 2) {
        var x = (k === -d || (k !== d && V[k - 1] < V[k + 1])) ? V[k + 1] : V[k - 1] + 1;
        var y = x - k;
        while (x < N && y < M && A[x] === B[y]) { x++; y++; }
        V[k] = x;
        if (x >= N && y >= M) return backtrack(trace, A, B, d);
      }
    }
    return [];
  }
  function backtrack(trace, A, B, D) {
    var x = A.length, y = B.length, out = [];
    for (var d = D; d > 0; d--) {
      var V = trace[d], k = x - y;
      var prevK = (k === -d || (k !== d && V[k - 1] < V[k + 1])) ? k + 1 : k - 1;
      var px = V[prevK], py = px - prevK;
      while (x > px && y > py) { out.push({ op: ' ', a: A[x - 1], i: x, j: y }); x--; y--; }
      if (x === px) out.push({ op: '+', a: B[y - 1], j: y }); else out.push({ op: '-', a: A[x - 1], i: x });
      x = px; y = py;
    }
    while (x > 0 && y > 0) { out.push({ op: ' ', a: A[x - 1], i: x, j: y }); x--; y--; }
    return out.reverse().map(function (r) { return { op: r.op, testo: r.a, a: r.i || null, b: r.j || null }; });
  }
  /* Blocchi da mostrare: le righe cambiate con `ctx` righe di contesto. */
  function diffHunks(rows, ctx) {
    ctx = ctx == null ? 3 : ctx;
    var keep = rows.map(function () { return false; });
    rows.forEach(function (r, i) { if (r.op !== ' ') for (var j = Math.max(0, i - ctx); j <= Math.min(rows.length - 1, i + ctx); j++) keep[j] = true; });
    var hunks = [], cur = null;
    rows.forEach(function (r, i) { if (keep[i]) { if (!cur) { cur = []; hunks.push(cur); } cur.push(r); } else cur = null; });
    return { hunks: hunks, aggiunte: rows.filter(function (r) { return r.op === '+'; }).length, tolte: rows.filter(function (r) { return r.op === '-'; }).length };
  }
  /* Confronto di due insiemi di file di una skill: [{ path, stato: uguale|cambiato|aggiunto|tolto }]. */
  function diffFileSets(a, b) {
    var A = {}, B = {}, names = {};
    a.forEach(function (f) { A[f.path] = f.text; names[f.path] = 1; });
    b.forEach(function (f) { B[f.path] = f.text; names[f.path] = 1; });
    return Object.keys(names).sort().map(function (p) {
      var st = !(p in A) ? 'aggiunto' : !(p in B) ? 'tolto' : A[p] === B[p] ? 'uguale' : 'cambiato';
      return { path: p, stato: st, a: A[p], b: B[p] };
    });
  }

  /* ---------- piano di uscita: che cosa manca perché nulla resti nell'account d'ateneo */

  function exitReport(ledger, projIndex, opts) {
    opts = opts || {};
    var now = opts.now || Date.now();
    var items = Object.keys(ledger.items).map(function (k) { return ledger.items[k]; });
    var V = [];
    function voce(titolo, ok, dettagli, consiglio) { V.push({ titolo: titolo, ok: ok, dettagli: dettagli || [], consiglio: consiglio || '' }); }
    var lastHarvest = ledger.ultimaRaccolta || '';
    var lastExport = (ledger.importazioni || []).filter(function (i) { return i.tipo === 'esportazione' && i.conversazioni && (i.conversazioni.nuove + i.conversazioni.aggiornate + i.conversazioni.invariate) > 0; }).map(function (i) { return i.data; }).sort().pop() || '';
    var days = function (d) { return d ? Math.floor((now - Date.parse(d)) / 86400000) : null; };
    voce('Raccolta recente', lastHarvest && days(lastHarvest) <= 2, lastHarvest ? ['ultima raccolta: ' + fmtDate(lastHarvest)] : ['nessuna raccolta'], 'Esegui la raccolta finale nell\'account d\'ateneo.');
    voce('Esportazione recente con le conversazioni', lastExport && days(lastExport) <= 2, lastExport ? ['ultima esportazione: ' + fmtDate(lastExport)] : ['nessuna esportazione con conversazioni'], 'Chiedi l\'esportazione e importa tutti i file.');
    var artMan = items.filter(function (it) { return it.tipo === 'artifact' && !it.escluso && (it.soloLink || !(it.files && it.files.length)); });
    voce('Artifact con il contenuto nel vault', !artMan.length, artMan.map(function (it) { return it.titolo + (it.formato ? ' (' + it.formato + ')' : '') + (it.link ? ' — ' + it.link : ''); }), 'Scaricali o esportali dall\'account d\'ateneo e caricali in Artifact › Carica il file.');
    var projs = (projIndex || []).map(function (p) { return { p: p, it: ledger.items['project:' + p.uuid] || {} }; });
    var noInstr = projs.filter(function (x) { return !x.it.istruzioniRaccolte && !(x.it.hashExport); });
    voce('Progetti con le istruzioni', !noInstr.length, noInstr.map(function (x) { return x.p.name; }), 'Esegui la raccolta di progetto dentro ciascuno.');
    var noKnow = projs.filter(function (x) { return x.it.documentiVuoti && !(x.it.docsRaccolta && x.it.docsRaccolta.length >= x.it.documentiVuoti); });
    voce('Progetti con tutti i file di conoscenza', !noKnow.length, noKnow.map(function (x) { return x.p.name + ': ' + x.it.documentiVuoti + ' documenti senza contenuto'; }), 'Raccolta di progetto, oppure recupera i file dalle tue cartelle.');
    var skillsBad = items.filter(function (it) { return it.tipo === 'skill' && !it.escluso && it.stato !== 'allineato'; });
    voce('Skill portate nell\'account personale', !skillsBad.length, skillsBad.map(function (it) { return it.titolo + ' (' + it.stato + ')'; }), 'Esegui il ripristino; per le divergenti scegli la versione nell\'Officina.');
    var memBad = items.filter(function (it) { return it.tipo === 'memory' && !it.rimosso && it.stato !== 'allineato' && !(it.titolo === 'Memoria dell\'account' && items.some(function (x) { return x.tipo === 'memory' && x.path && /^memory\/account\//.test(x.path); })); });
    voce('Memoria portata nell\'account personale', !memBad.length, memBad.map(function (it) { return it.titolo; }), 'Esegui il ripristino.');
    var artBad = items.filter(function (it) { return it.tipo === 'artifact' && !it.escluso && it.files && it.files.length && !it.soloLink && it.stato !== 'allineato'; });
    voce('Artifact portati nell\'account personale', !artBad.length, artBad.map(function (it) { return it.titolo; }), 'Esegui il ripristino.');
    var projBad = projs.filter(function (x) { return x.it.stato !== 'allineato'; });
    voce('Progetti ricreati nell\'account personale', !projBad.length, projBad.map(function (x) { return x.p.name; }), 'Progetti › Ricrea.');
    return { pronto: V.every(function (v) { return v.ok; }), voci: V };
  }
  function exitReportMd(rep, when) {
    var out = ['# Piano di uscita — resoconto del ' + fmtDate(when || new Date().toISOString()), '', rep.pronto ? 'Tutto risulta nel vault e nell\'account personale.' : 'Restano ' + rep.voci.filter(function (v) { return !v.ok; }).length + ' punti da completare.', ''];
    rep.voci.forEach(function (v) {
      out.push('## ' + (v.ok ? '✓ ' : '✗ ') + v.titolo, '');
      v.dettagli.forEach(function (d) { out.push('- ' + d); });
      if (!v.ok && v.consiglio) out.push('', '*' + v.consiglio + '*');
      out.push('');
    });
    return out.join('\n').trim() + '\n';
  }

  /* ---------- lettura di uno ZIP (JSZip passato dall'esterno) */

  async function readZip(JSZip, bytes) {
    var zip = await JSZip.loadAsync(bytes);
    var out = [];
    var names = Object.keys(zip.files);
    for (var i = 0; i < names.length; i++) {
      var e = zip.files[names[i]];
      if (e.dir) continue;
      out.push({ path: names[i], data: await e.async('uint8array') });
    }
    return out;
  }

  function isExportZip(files) {
    return files.some(function (f) {
      var name = f.path.split('/').pop().toLowerCase();
      if (!/\.jsonl?$/.test(name)) return false;
      var head = typeof f.data === 'string' ? f.data.slice(0, 6000) : new TextDecoder('utf-8').decode(f.data.subarray(0, 6000));
      var r = classifyExportFile(f.path, head);
      return r === 'conversations' || r === 'projects' || r === 'users' || r === 'memories';
    });
  }

  function decode(data) { return typeof data === 'string' ? data : new TextDecoder('utf-8').decode(data); }

  /* ---------- Markdown → HTML per la guida e per le anteprime (sottoinsieme sicuro) */

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function inline(s) {
    var codes = [];
    s = esc(s).replace(/`([^`]+)`/g, function (_, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|[A-Za-z0-9_.\/#-]+)\)/g, function (_, t, u) { return '<a href="' + u + '"' + (/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : '') + '>' + t + '</a>'; });
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return '<code>' + codes[+i] + '</code>'; });
  }
  function mdToHtml(md) {
    var lines = String(md || '').replace(/\r/g, '').split('\n'), out = [], i = 0;
    var body = parseFrontmatter(md).body;
    if (body !== md) lines = body.replace(/\r/g, '').split('\n');
    while (i < lines.length) {
      var l = lines[i];
      var fm = /^(`{3,})/.exec(l);
      if (fm) { var buf = []; i++; while (i < lines.length && lines[i].indexOf(fm[1]) !== 0) buf.push(lines[i++]); i++; out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue; }
      var h = /^(#{1,4})\s+(.*)$/.exec(l);
      if (h) { out.push('<h' + h[1].length + '>' + inline(h[2]) + '</h' + h[1].length + '>'); i++; continue; }
      if (/^\s*$/.test(l)) { i++; continue; }
      if (/^\s*(<details>|<\/details>|<summary>)/.test(l)) {
        var sm = /<summary>(.*?)<\/summary>/.exec(l);
        if (/<details>/.test(l)) out.push('<details>' + (sm ? '<summary>' + esc(sm[1]) + '</summary>' : ''));
        else if (/<\/details>/.test(l)) out.push('</details>');
        i++; continue;
      }
      if (/^\|/.test(l)) {
        var rows = [];
        while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
        var cells = function (r) { return r.replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); };
        var html = '<table><thead><tr>' + cells(rows[0]).map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
        rows.slice(/^\|[\s:-]+\|/.test(rows[1] || '') ? 2 : 1).forEach(function (r) { html += '<tr>' + cells(r).map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; });
        out.push(html + '</tbody></table>'); continue;
      }
      if (/^>\s?/.test(l)) { var q = []; while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, '')); out.push('<blockquote>' + inline(q.join(' ')) + '</blockquote>'); continue; }
      var lm = /^(\s*)([-*]|\d+\.)\s+/.exec(l);
      if (lm) {
        var ordered = /\d/.test(lm[2]), items = [];
        while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''));
        out.push((ordered ? '<ol>' : '<ul>') + items.map(function (t) { return '<li>' + inline(t) + '</li>'; }).join('') + (ordered ? '</ol>' : '</ul>'));
        continue;
      }
      if (/^---+\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      var im = /^!\[([^\]]*)\]\(([A-Za-z0-9_.\/%-]+|https:\/\/[^)\s]+)\)\s*$/.exec(l);
      if (im) { out.push('<figure><img src="' + esc(im[2]) + '" alt="' + esc(im[1]) + '" loading="lazy">' + (im[1] ? '<figcaption>' + inline(im[1]) + '</figcaption>' : '') + '</figure>'); i++; continue; }
      var para = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,4}\s|`{3,}|\||>|!\[|\s*([-*]|\d+\.)\s+|\s*<\/?details>)/.test(lines[i])) para.push(lines[i++]);
      if (!para.length) { para.push(lines[i++]); }
      out.push('<p>' + inline(para.join(' ')) + '</p>');
    }
    return out.join('\n');
  }

  return {
    VERSION: VERSION, ROUTINE_MIN: ROUTINE_MIN,
    normalize: normalize, parseQuery: parseQuery, search: search, snippet: snippet,
    slug: slug, fileName: fileName, day: day, fmtDate: fmtDate,
    frontmatter: frontmatter, parseFrontmatter: parseFrontmatter,
    sha256: sha256, hashFiles: hashFiles,
    classifyExportFile: classifyExportFile, sniffExport: sniffExport, parseJsonLoose: parseJsonLoose, exportManifest: exportManifest, parseConversations: parseConversations, parseProjects: parseProjects,
    parseMemories: parseMemories, parseArtifacts: parseArtifacts,
    renderConversationMd: renderConversationMd, conversationPlain: conversationPlain, conversationPath: conversationPath, firstHumanLine: firstHumanLine,
    newLedger: newLedger, parseLedger: parseLedger, stateOf: stateOf, upsert: upsert, markRestored: markRestored, counts: counts,
    planExportImport: planExportImport, projectFiles: projectFiles, projectDossier: projectDossier, resumeMessage: resumeMessage, recreateSteps: recreateSteps,
    findSkills: findSkills, skillZipEntries: skillZipEntries, planSkillImport: planSkillImport,
    emptyRules: emptyRules, parseExclusions: parseExclusions, serializeExclusions: serializeExclusions, isExcluded: isExcluded,
    knowledgeMd: knowledgeMd, combineHash: combineHash, isHarvestPackage: isHarvestPackage, isoWeek: isoWeek, planHarvest: planHarvest, harvestReport: harvestReport, planAttachArtifact: planAttachArtifact, restorePlan: restorePlan, verifySkills: verifySkills,
    compareVersions: compareVersions, stampRoutine: stampRoutine, routineWarnings: routineWarnings,
    skillSystemPrompt: skillSystemPrompt, lmStudioPreset: lmStudioPreset, caseMd: caseMd, parseCase: parseCase, indicators: indicators, resultPath: resultPath, resultMd: resultMd, parseResult: parseResult,
    libraryMd: libraryMd, parseLibrary: parseLibrary, libraryPath: libraryPath, obsidianNote: obsidianNote,
    KINDS: KINDS, vaultKind: vaultKind, htmlText: htmlText, docxText: docxText, vaultTitle: vaultTitle, groupResults: groupResults,
    parseItDate: parseItDate, parseDigest: parseDigest, projectTimeline: projectTimeline, timelineMd: timelineMd,
    diffLines: diffLines, diffHunks: diffHunks, diffFileSets: diffFileSets, exitReport: exitReport, exitReportMd: exitReportMd,
    readZip: readZip, isExportZip: isExportZip, decode: decode,
    esc: esc, mdToHtml: mdToHtml
  };
});
