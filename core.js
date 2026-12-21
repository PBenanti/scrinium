/* Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Scrinium — nucleo.
   Lettura dell'esportazione di Claude, scrittura dei file del vault, ledger, skill, pacchetti dei progetti, ricerca.
   Non dipende dal browser: lo stesso file gira in Node per le prove. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ScriniumCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '0.1.0';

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
  function classifyExportFile(path) {
    var base = String(path).split('/').pop().toLowerCase();
    if (!/\.json$/.test(base)) return 'other';
    if (/^conversations?(\b|[-_.\d])/.test(base)) return 'conversations';
    if (/^projects?(\b|[-_.\d])/.test(base)) return 'projects';
    if (/^memor(y|ies)(\b|[-_.\d])/.test(base)) return 'memories';
    if (/^users?(\b|[-_.\d])/.test(base)) return 'users';
    if (/artifact/.test(base)) return 'artifacts';
    return 'json';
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
    if (it.manuale && !it.hashRestore) return 'manuale';
    if (!it.hashRestore) return 'nuovo';
    if (it.hashRestore === it.hashHarvest) return 'allineato';
    if (it.hashPersonal && it.hashPersonal !== it.hashRestore) return 'divergente';
    return 'da-aggiornare';
  }

  function upsert(ledger, id, patch, when) {
    var it = ledger.items[id] || { id: id };
    var changed = !ledger.items[id] || (patch.hashHarvest && patch.hashHarvest !== it.hashHarvest);
    Object.keys(patch).forEach(function (k) { it[k] = patch[k]; });
    if (changed) it.raccolto = when || new Date().toISOString();
    it.stato = stateOf(it);
    ledger.items[id] = it;
    return changed;
  }

  function markRestored(ledger, id, extra, when) {
    var it = ledger.items[id];
    if (!it) return null;
    it.hashRestore = it.hashHarvest;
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
    var summary = { conversazioni: { nuove: 0, aggiornate: 0, invariate: 0 }, progetti: { nuovi: 0, aggiornati: 0, invariati: 0 }, memoria: 0, artifact: 0, nonRiconosciuti: [], errori: [], raw: [] };
    var writes = [];
    var convs = [], projects = [], memories = { account: '', projects: {} }, artifacts = [];

    input.files.forEach(function (f) {
      var role = classifyExportFile(f.path);
      if (role === 'other') { summary.nonRiconosciuti.push(f.path); return; }
      var json;
      try { json = JSON.parse(f.text); } catch (e) { summary.errori.push(f.path + ': JSON non valido'); return; }
      summary.raw.push(f.path);
      if (opts.keepRaw !== false) writes.push({ path: 'chats/exports/' + stamp + '/' + f.path.replace(/^\/+/, ''), data: f.text, raw: true });
      if (role === 'conversations') convs = convs.concat(parseConversations(json));
      else if (role === 'projects') projects = projects.concat(parseProjects(json));
      else if (role === 'memories') { var m = parseMemories(json); if (m.account) memories.account += (memories.account ? '\n\n' : '') + m.account; Object.keys(m.projects).forEach(function (k) { memories.projects[k] = m.projects[k]; }); }
      else if (role === 'artifacts') artifacts = artifacts.concat(parseArtifacts(json));
      else if (role === 'json') { var a = parseArtifacts(json); if (a.length && /artifact|profile|link/i.test(f.path)) artifacts = artifacts.concat(a); else if (role !== 'users') summary.nonRiconosciuti.push(f.path); }
    });

    var projName = {};
    projects.forEach(function (p) { projName[p.uuid] = p.name; });

    // conversazioni
    var index = [];
    for (var i = 0; i < convs.length; i++) {
      var c = convs[i];
      var id = 'chat:' + c.uuid;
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
      upsert(ledger, id, { tipo: 'chat', titolo: c.title, path: path, hashHarvest: h, aggiornata: c.updated, progetto: c.projectUuid || '', archivio: true }, when);
      index.push({ uuid: c.uuid, title: c.title, created: c.created, updated: c.updated, project: c.projectUuid || '', path: path, first: firstHumanLine(c, 160), n: c.messages.length });
    }

    // progetti
    for (var j = 0; j < projects.length; j++) {
      var p = projects[j];
      var pid = 'project:' + p.uuid;
      var prevP = ledger.items[pid];
      var dir = prevP && prevP.dir ? prevP.dir : 'projects/' + slug(p.name, 50) + '-' + p.uuid.slice(0, 8);
      var pfiles = projectFiles(p, memories.projects[p.uuid] || '');
      var ph = await hashFiles(pfiles.filter(function (f) { return f.path !== 'progetto.md'; }).map(function (f) { return { path: f.path, data: f.data }; }));
      if (prevP && prevP.hashHarvest === ph) summary.progetti.invariati++;
      else {
        pfiles.forEach(function (f) { writes.push({ path: dir + '/' + f.path, data: f.data }); });
        if (prevP) summary.progetti.aggiornati++; else summary.progetti.nuovi++;
      }
      upsert(ledger, pid, { tipo: 'project', titolo: p.name, dir: dir, hashHarvest: ph, manuale: true, documenti: p.docs.length, documentiVuoti: p.docs.filter(function (d) { return !d.content; }).length }, when);
    }

    // memoria
    if (memories.account) {
      var mm = frontmatter({ scrinium: 'memoria', origine: 'esportazione ufficiale', data: stamp }) + '\n# Memoria dell\'account d\'ateneo\n\n' + memories.account.trim() + '\n';
      var mh = await sha256(memories.account.trim());
      if (!ledger.items['memory:account'] || ledger.items['memory:account'].hashHarvest !== mh) { writes.push({ path: 'memory/export/account.md', data: mm }); summary.memoria++; }
      upsert(ledger, 'memory:account', { tipo: 'memory', titolo: 'Memoria dell\'account', path: 'memory/export/account.md', hashHarvest: mh }, when);
    }

    // artifact: dall'esportazione arrivano solo titolo e link
    for (var k = 0; k < artifacts.length; k++) {
      var a = artifacts[k];
      var aid = 'artifact:' + (a.id || a.url);
      var meta = { titolo: a.title, link: a.url, creato: a.created, aggiornato: a.updated, tipo: a.type };
      var ah = await sha256(JSON.stringify(meta));
      var prevA = ledger.items[aid];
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
    projects.forEach(function (p) { projIndex.push({ uuid: p.uuid, name: p.name, description: p.description, updated: p.updated, dir: ledger.items['project:' + p.uuid].dir }); });
    projIndex.sort(function (a, b) { return String(b.updated).localeCompare(String(a.updated)); });
    writes.push({ path: 'projects/index.json', data: JSON.stringify(projIndex, null, 1) });

    ledger.aggiornato = when;
    ledger.importazioni.push({ data: when, tipo: 'esportazione', file: summary.raw.slice(), conversazioni: summary.conversazioni, progetti: summary.progetti, artifact: artifacts.length });
    writes.push({ path: 'ledger.json', data: JSON.stringify(ledger, null, 1) });
    summary.totali = { conversazioni: convs.length, progetti: projects.length, artifact: artifacts.length, memoriaProgetti: Object.keys(memories.projects).length };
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

  async function planSkillImport(skills, ledger, opts) {
    opts = opts || {};
    var when = opts.when || new Date().toISOString();
    var source = opts.source || 'importazione manuale';
    var writes = [], summary = { nuove: [], aggiornate: [], invariate: [] };
    for (var i = 0; i < skills.length; i++) {
      var s = skills[i];
      var id = 'skill:' + s.folder;
      var h = await hashFiles(s.files);
      var prev = ledger.items[id];
      if (prev && prev.hashHarvest === h) { summary.invariate.push(s.name); continue; }
      var dir = 'skills/' + s.folder;
      // al cambio di versione si riscrive la cartella intera: i file spariti vanno tolti
      if (prev && prev.files) prev.files.forEach(function (p) { if (!s.files.some(function (f) { return f.path === p; })) writes.push({ path: dir + '/' + p, remove: true }); });
      s.files.forEach(function (f) { writes.push({ path: dir + '/' + f.path, data: f.data }); });
      var versions = (prev && prev.versioni) ? prev.versioni.slice() : [];
      versions.push({ hash: h, data: when, origine: s.source || source });
      var meta = { scrinium: 1, nome: s.name, descrizione: s.description, hash: h, raccolta: when, origine: s.source || source, versioni: versions };
      writes.push({ path: dir + '/.scrinium.json', data: JSON.stringify(meta, null, 1) });
      upsert(ledger, id, { tipo: 'skill', titolo: s.name, descrizione: s.description, dir: dir, hashHarvest: h, versioni: versions, files: s.files.map(function (f) { return f.path; }) }, when);
      (prev ? summary.aggiornate : summary.nuove).push(s.name);
    }
    if (summary.nuove.length || summary.aggiornate.length) {
      ledger.aggiornato = when;
      ledger.importazioni.push({ data: when, tipo: 'skill', origine: source, nuove: summary.nuove.length, aggiornate: summary.aggiornate.length });
      writes.push({ path: 'ledger.json', data: JSON.stringify(ledger, null, 1) });
    }
    return { writes: writes, summary: summary, ledger: ledger };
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
    return files.some(function (f) { var r = classifyExportFile(f.path); return r === 'conversations' || r === 'projects' || r === 'users' || r === 'memories'; });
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
      var para = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,4}\s|`{3,}|\||>|\s*([-*]|\d+\.)\s+|\s*<\/?details>)/.test(lines[i])) para.push(lines[i++]);
      if (!para.length) { para.push(lines[i++]); }
      out.push('<p>' + inline(para.join(' ')) + '</p>');
    }
    return out.join('\n');
  }

  return {
    VERSION: VERSION,
    normalize: normalize, parseQuery: parseQuery, search: search, snippet: snippet,
    slug: slug, fileName: fileName, day: day, fmtDate: fmtDate,
    frontmatter: frontmatter, parseFrontmatter: parseFrontmatter,
    sha256: sha256, hashFiles: hashFiles,
    classifyExportFile: classifyExportFile, parseConversations: parseConversations, parseProjects: parseProjects,
    parseMemories: parseMemories, parseArtifacts: parseArtifacts,
    renderConversationMd: renderConversationMd, conversationPlain: conversationPlain, conversationPath: conversationPath, firstHumanLine: firstHumanLine,
    newLedger: newLedger, parseLedger: parseLedger, stateOf: stateOf, upsert: upsert, markRestored: markRestored, counts: counts,
    planExportImport: planExportImport, projectFiles: projectFiles, projectDossier: projectDossier, resumeMessage: resumeMessage, recreateSteps: recreateSteps,
    findSkills: findSkills, skillZipEntries: skillZipEntries, planSkillImport: planSkillImport,
    readZip: readZip, isExportZip: isExportZip, decode: decode,
    esc: esc, mdToHtml: mdToHtml
  };
});
