/* Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Scrinium — interfaccia. */
(function () {
  'use strict';
  var C = window.ScriniumCore, ST = window.ScriniumStore;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var S = {
    vault: null,
    ledger: C.newLedger(),
    chatIndex: [],
    projIndex: [],
    docs: null,          // testi delle conversazioni per la ricerca
    view: 'quadro'
  };

  /* ---------- piccoli strumenti */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    (Array.isArray(kids) ? kids : kids === undefined ? [] : [kids]).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function toast(msg, bad) {
    var t = $('#toast');
    t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, bad ? 7000 : 3500);
  }
  function copy(text) {
    return navigator.clipboard.writeText(text).then(function () { toast('Copiato negli appunti.'); }, function () { toast('Copia non riuscita: seleziona il testo a mano.', true); });
  }
  function download(name, blob) {
    var a = el('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  function head(title, sub) {
    return el('header', { class: 'vhead' }, [el('h1', { text: title }), sub ? el('p', { class: 'sub', text: sub }) : null]);
  }
  var STATI = {
    'nuovo': 'nuovo', 'allineato': 'allineato', 'da-aggiornare': 'da aggiornare', 'divergente': 'divergente',
    'escluso': 'escluso', 'manuale': 'da fare a mano'
  };
  function badge(stato) { return el('span', { class: 'badge st-' + stato, text: STATI[stato] || stato }); }
  function needVault(box) {
    if (S.vault) return false;
    box.appendChild(el('div', { class: 'card warn' }, [
      el('p', { text: 'Il vault non è collegato. Collegalo in Impostazioni: una cartella con il clone di scrinium-vault, oppure il repository su GitHub.' }),
      el('button', { onclick: function () { show('impostazioni'); }, text: 'Apri Impostazioni' })
    ]));
    return true;
  }
  function busy(btn, on, label) {
    if (on) { btn.dataset.l = btn.textContent; btn.textContent = label || 'Attendi…'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.l || btn.textContent; btn.disabled = false; }
  }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  /* ---------- vault */
  async function connect(ask) {
    var r = await ST.openConfigured(ask);
    S.vault = r.vault;
    S.docs = null;
    var st = $('#stato-vault');
    if (!S.vault) {
      S.ledger = C.newLedger(); S.chatIndex = []; S.projIndex = [];
      st.textContent = r.motivo === 'permesso' ? 'Vault: accesso da riconfermare' : 'Vault non collegato';
      st.className = 'status off';
      return r;
    }
    try {
      if (S.vault.kind === 'github') await S.vault.loadTree();
      S.ledger = C.parseLedger(await S.vault.readText('ledger.json'));
      S.chatIndex = JSON.parse((await S.vault.readText('chats/index.json')) || '[]');
      S.projIndex = JSON.parse((await S.vault.readText('projects/index.json')) || '[]');
      st.textContent = S.vault.label;
      st.className = 'status on';
    } catch (e) {
      st.textContent = 'Vault: errore di lettura';
      st.className = 'status off';
      toast('Lettura del vault non riuscita: ' + e.message, true);
      S.vault = null;
    }
    return r;
  }

  async function write(writes, message, prog) {
    var res = await S.vault.commit(writes, message, prog);
    S.docs = null;
    return res;
  }

  /* ---------- navigazione */
  var RENDER = {};
  function show(view) {
    S.view = view;
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t.dataset.view === view); });
    document.querySelectorAll('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + view; });
    var box = $('#view-' + view);
    clear(box);
    try { history.replaceState(null, '', '#' + view); } catch (e) { /* niente */ }
    Promise.resolve(RENDER[view](box)).catch(function (e) { box.appendChild(el('div', { class: 'card bad' }, el('p', { text: 'Errore: ' + e.message }))); console.error(e); });
  }

  /* ---------- Quadro */
  RENDER.quadro = async function (box) {
    box.appendChild(head('Quadro', 'Che cosa c\'è nel vault e che cosa resta da portare nell\'account personale.'));
    if (needVault(box)) { box.appendChild(fase0Card()); return; }
    var c = C.counts(S.ledger);
    var tipi = [['chat', 'Conversazioni', 'conversazioni'], ['project', 'Progetti', 'progetti'], ['skill', 'Skill', 'skill'], ['artifact', 'Artifact', 'artifact'], ['memory', 'Memoria', 'memoria']];
    var grid = el('div', { class: 'stats' });
    tipi.forEach(function (t) {
      var x = c[t[0]] || { totale: 0 };
      var parts = Object.keys(STATI).filter(function (s) { return x[s]; }).map(function (s) { return el('span', { class: 'mini' }, [badge(s), ' ' + x[s]]); });
      if (t[0] === 'chat' && x.totale) parts = [el('span', { class: 'mini muted', text: 'archivio consultabile' })];
      grid.appendChild(el('button', { class: 'stat', onclick: function () { show(t[2]); } }, [el('span', { class: 'num', text: String(x.totale) }), el('span', { class: 'lab', text: t[1] }), el('span', { class: 'states' }, parts)]));
    });
    box.appendChild(grid);

    var last = S.ledger.importazioni.filter(function (i) { return i.tipo === 'esportazione'; }).slice(-1)[0];
    var giorni = last ? Math.floor((Date.now() - Date.parse(last.data)) / 86400000) : null;
    if (!last || giorni >= 30) {
      box.appendChild(el('div', { class: 'card warn' }, [
        el('h3', { text: last ? 'Ultima esportazione ' + giorni + ' giorni fa' : 'Nessuna esportazione importata' }),
        el('p', { text: 'Nell\'account d\'ateneo apri Settings › Privacy › «Export data». Arriva un\'email con il link: scarica lo ZIP entro 24 ore e trascinalo in Importa.' }),
        el('button', { onclick: function () { show('importa'); }, text: 'Vai a Importa' })
      ]));
    }
    var imp = S.ledger.importazioni.slice(-8).reverse();
    var list = el('div', { class: 'card' }, [el('h3', { text: 'Ultime importazioni' })]);
    if (!imp.length) list.appendChild(el('p', { class: 'muted', text: 'Nessuna ancora.' }));
    else list.appendChild(el('table', { class: 'tbl' }, [el('tbody', null, imp.map(function (i) {
      var what = i.tipo === 'esportazione'
        ? 'Esportazione: ' + (i.conversazioni.nuove + i.conversazioni.aggiornate) + ' conversazioni nuove o aggiornate, ' + (i.progetti.nuovi + i.progetti.aggiornati) + ' progetti'
        : 'Skill: ' + i.nuove + ' nuove, ' + i.aggiornate + ' aggiornate (' + i.origine + ')';
      return el('tr', null, [el('td', { class: 'nowrap', text: C.fmtDate(i.data) }), el('td', { text: what })]);
    }))]));
    box.appendChild(list);
    box.appendChild(fase0Card());
  };

  function fase0Card() {
    var items = [
      ['export', 'Nell\'account d\'ateneo esiste Settings › Privacy › «Export data»'],
      ['github', 'Nell\'account d\'ateneo si può collegare GitHub'],
      ['pianificate', 'Nell\'account d\'ateneo sono disponibili le attività pianificate'],
      ['policy', 'Policy d\'ateneo: consente di copiare anche i materiali con dati degli studenti'],
      ['email', 'L\'account personale è su un indirizzo email personale']
    ];
    var card = el('div', { class: 'card' }, [el('h3', { text: 'Fase 0 — verifiche' })]);
    ST.kv.get('fase0').then(function (st) {
      st = st || { policy: true, email: true };
      items.forEach(function (it) {
        var cb = el('input', { type: 'checkbox' });
        cb.checked = !!st[it[0]];
        cb.onchange = function () { st[it[0]] = cb.checked; ST.kv.set('fase0', st); };
        card.appendChild(el('label', { class: 'check' }, [cb, ' ' + it[1]]));
      });
    });
    return card;
  }

  /* ---------- Importa */
  RENDER.importa = function (box) {
    box.appendChild(head('Importa', 'Esportazione ufficiale di claude.ai (anche in più ZIP), skill scaricate (.zip o .skill), cartelle di skill.'));
    if (needVault(box)) return;
    var input = el('input', { type: 'file', multiple: true, accept: '.zip,.skill,.json', hidden: true });
    var drop = el('div', { class: 'drop', tabindex: '0' }, [
      el('p', { class: 'big', text: 'Trascina qui i file' }),
      el('p', { class: 'muted', text: 'oppure' }),
      el('div', { class: 'row' }, [
        el('button', { onclick: function () { input.click(); }, text: 'Scegli i file' }),
        window.showDirectoryPicker ? el('button', { class: 'ghost', onclick: pickSkillFolder, text: 'Importa una cartella di skill' }) : null
      ])
    ]);
    var out = el('div', { id: 'import-out' });
    input.onchange = function () { analyze(Array.prototype.slice.call(input.files), out); input.value = ''; };
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('over'); analyze(Array.prototype.slice.call(e.dataTransfer.files), out); });
    box.appendChild(input); box.appendChild(drop); box.appendChild(out);

    async function pickSkillFolder() {
      var h;
      try { h = await window.showDirectoryPicker({ id: 'scrinium-skill' }); } catch (e) { return; }
      clear(out).appendChild(el('p', { class: 'muted', text: 'Lettura della cartella «' + h.name + '»…' }));
      var files = [];
      async function walk(d, base, depth) {
        if (depth > 6) return;
        for await (var e of d.values()) {
          if (e.name === '.git' || e.name === 'node_modules') continue;
          var p = base + e.name;
          if (e.kind === 'directory') await walk(e, p + '/', depth + 1);
          else if (files.length < 5000) { var f = await e.getFile(); if (f.size < 20 * 1024 * 1024) files.push({ path: h.name + '/' + p, data: new Uint8Array(await f.arrayBuffer()) }); }
        }
      }
      await walk(h, '', 0);
      var skills = C.findSkills(files);
      skills.forEach(function (sk) { sk.source = 'cartella «' + h.name + '»'; });
      previewSkills(skills, out, 'cartella «' + h.name + '»');
    }
  };

  async function analyze(files, out) {
    clear(out).appendChild(el('p', { class: 'muted', text: 'Lettura dei file…' }));
    var exportFiles = [], skills = [], notes = [], zipCount = 0, skillSources = [];
    var exportZips = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      try {
        if (/\.json$/i.test(f.name)) { exportFiles.push({ path: f.name, text: await f.text() }); continue; }
        if (/\.(zip|skill)$/i.test(f.name)) {
          var entries = await C.readZip(window.JSZip, new Uint8Array(await f.arrayBuffer()));
          if (C.isExportZip(entries)) { exportZips.push({ name: f.name, entries: entries }); zipCount++; continue; }
          var found = C.findSkills(entries);
          if (found.length) { found.forEach(function (sk) { sk.source = f.name; }); skills = skills.concat(found); skillSources.push(f.name); continue; }
          notes.push(f.name + ': non contiene né un\'esportazione né una skill (SKILL.md).');
          continue;
        }
        notes.push(f.name + ': tipo di file non gestito.');
      } catch (e) { notes.push(f.name + ': ' + e.message); }
    }
    // più ZIP dell'esportazione: ciascuno nella sua cartella, perché i nomi si ripetono
    exportZips.forEach(function (z, n) {
      z.entries.forEach(function (e) {
        if (!/\.json$/i.test(e.path)) return;
        exportFiles.push({ path: (exportZips.length > 1 ? 'parte-' + (n + 1) + '/' : '') + e.path, text: C.decode(e.data) });
      });
    });
    clear(out);
    notes.forEach(function (n) { out.appendChild(el('div', { class: 'card warn' }, el('p', { text: n }))); });
    if (exportFiles.length) await previewExport(exportFiles, out, zipCount);
    if (skills.length) previewSkills(skills, out, skillSources.join(', ').slice(0, 140));
    if (!exportFiles.length && !skills.length && !notes.length) out.appendChild(el('p', { class: 'muted', text: 'Nessun file.' }));
  }

  async function previewExport(files, out, zipCount) {
    var L = clone(S.ledger);
    var plan = await C.planExportImport({ files: files }, L, { chatIndex: S.chatIndex, projectIndex: S.projIndex });
    var s = plan.summary;
    var raw = plan.writes.filter(function (w) { return w.raw; });
    var rawSize = raw.reduce(function (a, w) { return a + w.data.length; }, 0);
    var keep = el('input', { type: 'checkbox' }); keep.checked = rawSize < 40 * 1024 * 1024;
    var card = el('div', { class: 'card' }, [
      el('h3', { text: 'Esportazione di claude.ai' + (zipCount > 1 ? ' (' + zipCount + ' ZIP)' : '') }),
      el('table', { class: 'tbl' }, el('tbody', null, [
        row('Conversazioni', s.totali.conversazioni + ' in tutto: ' + s.conversazioni.nuove + ' nuove, ' + s.conversazioni.aggiornate + ' aggiornate, ' + s.conversazioni.invariate + ' invariate'),
        row('Progetti', s.totali.progetti + ' in tutto: ' + s.progetti.nuovi + ' nuovi, ' + s.progetti.aggiornati + ' aggiornati, ' + s.progetti.invariati + ' invariati'),
        row('Memoria', (s.memoria ? 'memoria dell\'account aggiornata' : 'nessuna novità') + (s.totali.memoriaProgetti ? '; memoria di ' + s.totali.memoriaProgetti + ' progetti' : '')),
        row('Artifact', s.totali.artifact ? s.totali.artifact + ' (solo titolo e link: il testo non è nell\'esportazione)' : 'nessun elenco nell\'esportazione'),
        row('File letti', s.raw.join(', ') || '—'),
        s.nonRiconosciuti.length ? row('Non riconosciuti', s.nonRiconosciuti.join(', ')) : null,
        s.errori.length ? row('Errori', s.errori.join('; ')) : null
      ])),
      el('label', { class: 'check' }, [keep, ' Conserva anche i file JSON originali (' + Math.round(rawSize / 1024 / 1024 * 10) / 10 + ' MB) in chats/exports/']),
    ]);
    var btn = el('button', { class: 'primary', text: 'Scrivi nel vault' });
    var prog = el('span', { class: 'muted' });
    btn.onclick = async function () {
      busy(btn, true, 'Scrittura…');
      try {
        // il piano si ricalcola sul ledger corrente: nel frattempo può esserci stata un'altra importazione
        plan = await C.planExportImport({ files: files }, clone(S.ledger), { chatIndex: S.chatIndex, projectIndex: S.projIndex });
        var writes = keep.checked ? plan.writes : plan.writes.filter(function (w) { return !w.raw; });
        var res = await write(writes, 'Scrinium: importazione dell\'esportazione del ' + C.fmtDate(new Date().toISOString()), function (a, b) { prog.textContent = ' ' + a + ' / ' + b; });
        S.ledger = plan.ledger;
        S.chatIndex = JSON.parse(plan.writes.filter(function (w) { return w.path === 'chats/index.json'; })[0].data);
        S.projIndex = JSON.parse(plan.writes.filter(function (w) { return w.path === 'projects/index.json'; })[0].data);
        clear(card).appendChild(el('h3', { text: 'Esportazione importata' }));
        card.appendChild(el('p', { text: res.scritti + ' file scritti. ' + (res.nota || '') }));
        if (res.saltati && res.saltati.length) card.appendChild(el('p', { class: 'warn-t', text: 'Troppo grandi per GitHub, non scritti: ' + res.saltati.join(', ') }));
        card.appendChild(el('div', { class: 'row' }, [el('button', { onclick: function () { show('conversazioni'); }, text: 'Apri le conversazioni' }), el('button', { class: 'ghost', onclick: function () { show('progetti'); }, text: 'Apri i progetti' })]));
      } catch (e) { busy(btn, false); toast('Scrittura non riuscita: ' + e.message, true); await connect(false); }
    };
    card.appendChild(el('div', { class: 'row' }, [btn, prog]));
    out.appendChild(card);
  }
  function row(k, v) { return el('tr', null, [el('th', { text: k }), el('td', { text: v })]); }

  async function previewSkills(skills, out, origin) {
    var L = clone(S.ledger);
    var plan = await C.planSkillImport(skills, L, { source: origin });
    var s = plan.summary;
    var card = el('div', { class: 'card' }, [
      el('h3', { text: skills.length === 1 ? 'Skill: ' + skills[0].name : skills.length + ' skill' }),
      el('table', { class: 'tbl' }, el('tbody', null, [
        row('Nuove', s.nuove.join(', ') || '—'),
        row('Versione nuova', s.aggiornate.join(', ') || '—'),
        row('Invariate', s.invariate.join(', ') || '—')
      ]))
    ]);
    if (s.nuove.length || s.aggiornate.length) {
      var btn = el('button', { class: 'primary', text: 'Scrivi nel vault' });
      btn.onclick = async function () {
        busy(btn, true, 'Scrittura…');
        try {
          plan = await C.planSkillImport(skills, clone(S.ledger), { source: origin });
          if (!plan.writes.length) { clear(card).appendChild(el('p', { class: 'muted', text: 'Nulla da scrivere: il vault ha già queste versioni.' })); return; }
          var res = await write(plan.writes, 'Scrinium: skill da ' + origin);
          S.ledger = plan.ledger;
          clear(card).appendChild(el('h3', { text: 'Skill importate' }));
          card.appendChild(el('p', { text: res.scritti + ' file scritti. ' + (res.nota || '') }));
          card.appendChild(el('button', { onclick: function () { show('skill'); }, text: 'Apri le skill' }));
        } catch (e) { busy(btn, false); toast('Scrittura non riuscita: ' + e.message, true); await connect(false); }
      };
      card.appendChild(btn);
    } else card.appendChild(el('p', { class: 'muted', text: 'Nulla da scrivere: il vault ha già queste versioni.' }));
    out.appendChild(card);
  }

  /* ---------- Conversazioni */
  async function loadDocs(progress) {
    if (S.docs) return S.docs;
    var files = (await S.vault.list('chats/normalized/')).filter(function (f) { return /\.md$/.test(f.path); });
    var byPath = {};
    S.chatIndex.forEach(function (c) { byPath[c.path] = c; });
    var docs = [], queue = files.slice(), done = 0;
    async function worker() {
      while (queue.length) {
        var f = queue.shift();
        var key = S.vault.label + '|' + f.path;
        var hit = await ST.cache.get(key);
        var text;
        if (hit && hit.sig === f.sig) text = hit.text;
        else { text = (await S.vault.readText(f.path)) || ''; await ST.cache.set(key, { sig: f.sig, text: text }); }
        var meta = byPath[f.path] || {};
        var fm = C.parseFrontmatter(text);
        docs.push({ key: f.path, title: meta.title || fm.fields.titolo || f.path, text: searchable(fm.body), date: meta.updated || fm.fields.aggiornata || '', project: meta.project || fm.fields.progetto_uuid || '', meta: meta });
        done++;
        if (progress && done % 25 === 0) progress(done, files.length);
      }
    }
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    S.docs = docs;
    return docs;
  }

  /* Testo su cui cercare: senza titoli di sezione e marcatori, così gli estratti si leggono bene. */
  function searchable(md) {
    return md.replace(/^#{1,3} .*$/gm, '').replace(/<\/?details>|<summary>.*?<\/summary>/g, '').replace(/^`{3,}.*$/gm, '').replace(/\n{2,}/g, '\n');
  }

  RENDER.conversazioni = function (box) {
    box.appendChild(head('Conversazioni', 'Archivio delle conversazioni dell\'account d\'ateneo. Non si possono importare in claude.ai: restano qui, cercabili.'));
    if (needVault(box)) return;
    if (!S.chatIndex.length) { box.appendChild(el('p', { class: 'muted', text: 'Nessuna conversazione: importa un\'esportazione.' })); return; }
    var projName = {}; S.projIndex.forEach(function (p) { projName[p.uuid] = p.name; });
    var q = el('input', { type: 'search', class: 'search', placeholder: 'Cerca: parole, oppure «frase esatta»', autofocus: true });
    var sel = el('select', null, [el('option', { value: '', text: 'Tutti i progetti' })].concat(S.projIndex.map(function (p) { return el('option', { value: p.uuid, text: p.name }); })));
    var sort = el('select', null, [el('option', { value: 'rel', text: 'Per pertinenza' }), el('option', { value: 'date', text: 'Per data' })]);
    var info = el('p', { class: 'muted' });
    var list = el('div', { class: 'list' });
    var reader = el('article', { class: 'reader', hidden: true });
    box.appendChild(el('div', { class: 'toolbar' }, [q, sel, sort]));
    box.appendChild(info);
    box.appendChild(el('div', { class: 'split' }, [list, reader]));

    function item(meta, snip) {
      var b = el('button', { class: 'item' }, [
        el('span', { class: 'it-title', text: meta.title }),
        el('span', { class: 'it-meta', text: C.fmtDate(meta.updated || meta.created) + (meta.project && projName[meta.project] ? ' · ' + projName[meta.project] : '') + (meta.n ? ' · ' + meta.n + ' messaggi' : '') }),
        snip ? el('span', { class: 'it-snip' }, [snip.before, el('mark', { text: snip.match }), snip.after]) : (meta.first ? el('span', { class: 'it-snip', text: meta.first }) : null)
      ]);
      b.onclick = function () { open(meta.path, b); };
      return b;
    }
    async function open(path, b) {
      list.querySelectorAll('.item.sel').forEach(function (x) { x.classList.remove('sel'); });
      if (b) b.classList.add('sel');
      reader.hidden = false;
      clear(reader).appendChild(el('p', { class: 'muted', text: 'Apertura…' }));
      var text = await S.vault.readText(path);
      clear(reader);
      var fm = C.parseFrontmatter(text || '').fields;
      reader.appendChild(el('div', { class: 'row end' }, [
        fm.link ? el('a', { href: fm.link, target: '_blank', rel: 'noopener', text: 'Apri in claude.ai (account d\'ateneo)' }) : null,
        el('button', { class: 'ghost small', onclick: function () { download(C.fileName(fm.titolo || 'conversazione') + '.md', new Blob([text], { type: 'text/markdown' })); }, text: 'Scarica in Markdown' }),
        el('button', { class: 'ghost small', onclick: function () { reader.hidden = true; }, text: 'Chiudi' })
      ]));
      reader.appendChild(el('div', { class: 'md', html: C.mdToHtml(text || '') }));
    }
    function browse() {
      clear(list);
      var items = S.chatIndex.filter(function (c) { return !sel.value || c.project === sel.value; });
      info.textContent = items.length + ' conversazioni' + (items.length > 300 ? ' (mostrate le 300 più recenti)' : '');
      items.slice(0, 300).forEach(function (c) { list.appendChild(item(c)); });
    }
    var timer;
    async function run() {
      var text = q.value.trim();
      if (!text) { browse(); return; }
      if (!S.docs) info.textContent = 'Preparazione dell\'indice…';
      var docs = await loadDocs(function (a, b) { info.textContent = 'Preparazione dell\'indice: ' + a + ' / ' + b; });
      var pool = sel.value ? docs.filter(function (d) { return d.project === sel.value; }) : docs;
      var r = C.search(pool, text, { sort: sort.value === 'date' ? 'date' : 'rel' });
      clear(list);
      info.textContent = r.results.length + ' risultati' + (r.results.length > 200 ? ' (mostrati i primi 200)' : '');
      r.results.slice(0, 200).forEach(function (x) {
        var meta = x.doc.meta && x.doc.meta.path ? x.doc.meta : { path: x.doc.key, title: x.doc.title, updated: x.doc.date };
        list.appendChild(item(meta, x.snip));
      });
    }
    q.oninput = function () { clearTimeout(timer); timer = setTimeout(run, 220); };
    sel.onchange = run; sort.onchange = run;
    browse();
  };

  /* ---------- Progetti */
  RENDER.progetti = function (box) {
    box.appendChild(head('Progetti', 'Ogni progetto dell\'account d\'ateneo, con la funzione per ricrearlo nell\'account personale.'));
    if (needVault(box)) return;
    var items = S.projIndex.map(function (p) { return { p: p, it: S.ledger.items['project:' + p.uuid] || {} }; });
    if (!items.length) { box.appendChild(el('p', { class: 'muted', text: 'Nessun progetto: importa un\'esportazione.' })); return; }
    var counts = {}; S.chatIndex.forEach(function (c) { if (c.project) counts[c.project] = (counts[c.project] || 0) + 1; });
    var grid = el('div', { class: 'cards' });
    items.forEach(function (x) {
      grid.appendChild(el('button', { class: 'pcard', onclick: function () { projectDetail(box, x.p); } }, [
        el('span', { class: 'row between' }, [el('strong', { text: x.p.name }), badge(x.it.stato || 'manuale')]),
        x.p.description ? el('span', { class: 'muted', text: x.p.description }) : null,
        el('span', { class: 'it-meta', text: (counts[x.p.uuid] || 0) + ' conversazioni · ' + (x.it.documenti || 0) + ' documenti · aggiornato il ' + C.fmtDate(x.p.updated) })
      ]));
    });
    box.appendChild(grid);
  };

  async function readProject(p) {
    var it = S.ledger.items['project:' + p.uuid] || {};
    var dir = it.dir || p.dir;
    var files = await S.vault.list(dir + '/');
    var get = function (n) { return S.vault.readText(dir + '/' + n); };
    var pm = C.parseFrontmatter((await get('progetto.md')) || '');
    var descr = pm.body.trim().replace(/^#[^\n]*\n*/, '').trim();
    var knowledge = files.filter(function (f) { return f.path.indexOf(dir + '/conoscenza/') === 0; });
    var conoscenza = (await get('conoscenza.md')) || '';
    var missing = (conoscenza.match(/contenuto non presente/g) || []).length;
    return {
      it: it, dir: dir, knowledge: knowledge, conoscenzaMd: conoscenza, missing: missing,
      memory: (((await get('memoria.md')) || '').replace(/^# Memoria del progetto\s*/, '')).trim(),
      project: { uuid: p.uuid, name: pm.fields.nome || p.name, description: descr || p.description || '', instructions: ((await get('istruzioni.md')) || '').trim(), docs: [] }
    };
  }

  async function projectDetail(box, p) {
    clear(box);
    box.appendChild(el('button', { class: 'ghost small back', onclick: function () { show('progetti'); }, text: '← Tutti i progetti' }));
    var d = await readProject(p);
    d.project.docs = d.knowledge.map(function (f) { return { name: f.path.split('/').pop() }; });
    var pr = d.project;
    box.appendChild(head(pr.name, pr.description));
    box.appendChild(el('div', { class: 'row' }, [badge(d.it.stato || 'manuale'), d.it.linkPersonale ? el('a', { href: d.it.linkPersonale, target: '_blank', rel: 'noopener', text: 'Progetto nell\'account personale' }) : null]));
    if (d.it.stato === 'da-aggiornare') box.appendChild(el('div', { class: 'card warn' }, el('p', { text: 'Il progetto è cambiato nell\'account d\'ateneo dopo che l\'hai ricreato. Ripeti i passi delle istruzioni e dei file di conoscenza, poi segnalo di nuovo come ricreato.' })));

    var tabs = el('div', { class: 'tabs' });
    var pane = el('div', { class: 'pane' });
    var T = {
      'Ricrea nell\'account personale': function () { recreate(pane, d); },
      'Istruzioni': function () { pane.appendChild(pr.instructions ? el('div', null, [el('button', { class: 'ghost small', onclick: function () { copy(pr.instructions); }, text: 'Copia' }), el('pre', { class: 'pre', text: pr.instructions })]) : el('p', { class: 'muted', text: 'Nessuna istruzione.' })); },
      'Conoscenza': function () { pane.appendChild(el('div', { class: 'md', html: C.mdToHtml(d.conoscenzaMd || '*Nessun documento.*') })); },
      'Conversazioni': function () {
        var cs = S.chatIndex.filter(function (c) { return c.project === p.uuid; });
        if (!cs.length) { pane.appendChild(el('p', { class: 'muted', text: 'L\'esportazione non indica conversazioni per questo progetto.' })); return; }
        pane.appendChild(el('ul', { class: 'plain' }, cs.map(function (c) { return el('li', null, [el('strong', { text: c.title }), ' — ' + C.fmtDate(c.created) + (c.first ? ': ' + c.first : '')]); })));
      },
      'Memoria': function () { pane.appendChild(d.memory ? el('div', { class: 'md', html: C.mdToHtml(d.memory) }) : el('p', { class: 'muted', text: 'Nessuna memoria di progetto.' })); }
    };
    Object.keys(T).forEach(function (k, i) {
      var b = el('button', { class: 'tabbtn' + (i === 0 ? ' on' : ''), text: k });
      b.onclick = function () { tabs.querySelectorAll('.tabbtn').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); clear(pane); T[k](); };
      tabs.appendChild(b);
    });
    box.appendChild(tabs); box.appendChild(pane);
    T['Ricrea nell\'account personale']();
  }

  async function buildPack(d) {
    var zip = new window.JSZip();
    var root = zip.folder(C.fileName(d.project.name));
    root.file('istruzioni.md', d.project.instructions || '');
    root.file('conoscenza.md', d.conoscenzaMd || '');
    for (var i = 0; i < d.knowledge.length; i++) {
      var f = d.knowledge[i];
      root.file('conoscenza/' + f.path.split('/').pop(), await S.vault.readBytes(f.path));
    }
    root.file('Dossier - ' + C.fileName(d.project.name) + '.md', C.projectDossier(d.project, S.chatIndex, d.memory));
    root.file('primo messaggio.txt', C.resumeMessage(d.project));
    return zip.generateAsync({ type: 'blob' });
  }

  async function recreate(pane, d) {
    var pr = d.project;
    var key = 'ricrea:' + pr.uuid;
    var done = (await ST.kv.get(key)) || {};
    pane.appendChild(el('p', { text: 'Il progetto va creato da te nell\'account personale: claude.ai non permette di crearlo dall\'esterno. Qui trovi tutto il resto, passo per passo.' }));
    var packBtn = el('button', { class: 'primary', text: 'Scarica il pacchetto del progetto' });
    packBtn.onclick = async function () {
      busy(packBtn, true, 'Preparazione…');
      try { download(C.fileName(pr.name) + ' - pacchetto Scrinium.zip', await buildPack(d)); }
      catch (e) { toast('Pacchetto non riuscito: ' + e.message, true); }
      busy(packBtn, false);
    };
    pane.appendChild(el('div', { class: 'row' }, [packBtn, el('span', { class: 'muted', text: 'istruzioni, ' + d.knowledge.length + ' file di conoscenza, dossier di continuità, primo messaggio' })]));
    var ol = el('ol', { class: 'steps' });
    C.recreateSteps(pr, d.knowledge.length > 0, d.missing).forEach(function (s) {
      var cb = el('input', { type: 'checkbox', title: 'Fatto' });
      cb.checked = !!done[s.id];
      cb.onchange = function () { done[s.id] = cb.checked; ST.kv.set(key, done); li.classList.toggle('done', cb.checked); };
      var li = el('li', { class: done[s.id] ? 'done' : '' }, [
        el('div', { class: 'row between' }, [el('strong', { text: s.titolo }), el('label', { class: 'check small' }, [cb, ' fatto'])]),
        el('p', { text: s.testo }),
        s.copia ? el('div', { class: 'copybox' }, [el('pre', { class: 'pre', text: s.copia }), el('button', { class: 'small', onclick: function () { copy(s.copia); }, text: 'Copia' })]) : null
      ]);
      ol.appendChild(li);
    });
    pane.appendChild(ol);
    var link = el('input', { type: 'url', placeholder: 'https://claude.ai/project/…', value: d.it.linkPersonale || '' });
    var mark = el('button', { class: 'primary', text: 'Segna come ricreato' });
    mark.onclick = async function () {
      if (link.value && !/^https:\/\/claude\.ai\//.test(link.value)) { toast('Il link deve cominciare con https://claude.ai/', true); return; }
      busy(mark, true, 'Registrazione…');
      var L = clone(S.ledger);
      C.markRestored(L, 'project:' + pr.uuid, { linkPersonale: link.value || '' });
      try {
        await write([{ path: 'ledger.json', data: JSON.stringify(L, null, 1) }], 'Scrinium: progetto «' + pr.name + '» ricreato nell\'account personale');
        S.ledger = L; d.it = L.items['project:' + pr.uuid];
        toast('Registrato: il progetto risulta allineato.');
      } catch (e) { toast('Registrazione non riuscita: ' + e.message, true); }
      busy(mark, false);
    };
    pane.appendChild(el('div', { class: 'card' }, [el('h3', { text: 'Chiusura' }), el('p', { text: 'Incolla il link del nuovo progetto (facoltativo) e registra il passaggio.' }), el('div', { class: 'row' }, [link, mark])]));
  }

  /* ---------- Skill */
  RENDER.skill = function (box) {
    box.appendChild(head('Skill', 'Ogni skill con le sue versioni. Da qui scarichi lo ZIP pronto da caricare nell\'account personale.'));
    if (needVault(box)) return;
    var items = Object.keys(S.ledger.items).filter(function (k) { return k.indexOf('skill:') === 0; }).map(function (k) { return S.ledger.items[k]; }).sort(function (a, b) { return a.titolo.localeCompare(b.titolo); });
    if (!items.length) { box.appendChild(el('p', { class: 'muted', text: 'Nessuna skill: importa gli ZIP scaricati da claude.ai o una cartella di skill.' })); return; }
    var tbl = el('table', { class: 'tbl wide' }, [el('thead', null, el('tr', null, ['Skill', 'Stato', 'Versioni', 'Ultima raccolta', ''].map(function (h) { return el('th', { text: h }); })))]);
    var tb = el('tbody');
    items.forEach(function (it) {
      tb.appendChild(el('tr', null, [
        el('td', null, [el('strong', { text: it.titolo }), it.descrizione ? el('div', { class: 'muted clamp', text: it.descrizione }) : null]),
        el('td', null, badge(it.stato)),
        el('td', { text: String((it.versioni || []).length) }),
        el('td', { class: 'nowrap', text: C.fmtDate(it.raccolto) }),
        el('td', null, el('button', { class: 'small', onclick: function () { skillDetail(box, it); }, text: 'Apri' }))
      ]));
    });
    tbl.appendChild(tb); box.appendChild(tbl);
  };

  async function skillZip(it) {
    var zip = new window.JSZip();
    var folder = it.dir.split('/').pop();
    for (var i = 0; i < it.files.length; i++) zip.file(folder + '/' + it.files[i], await S.vault.readBytes(it.dir + '/' + it.files[i]));
    return zip.generateAsync({ type: 'blob' });
  }

  async function skillDetail(box, it) {
    clear(box);
    box.appendChild(el('button', { class: 'ghost small back', onclick: function () { show('skill'); }, text: '← Tutte le skill' }));
    box.appendChild(head(it.titolo, it.descrizione));
    var dl = el('button', { class: 'primary', text: 'Scarica lo ZIP per claude.ai' });
    dl.onclick = async function () { busy(dl, true, 'Preparazione…'); try { download(it.dir.split('/').pop() + '.zip', await skillZip(it)); } catch (e) { toast(e.message, true); } busy(dl, false); };
    var mk = el('button', { class: 'ghost', text: 'Segna come caricata nell\'account personale' });
    mk.onclick = async function () {
      busy(mk, true);
      var L = clone(S.ledger); C.markRestored(L, it.id);
      try { await write([{ path: 'ledger.json', data: JSON.stringify(L, null, 1) }], 'Scrinium: skill ' + it.titolo + ' caricata nell\'account personale'); S.ledger = L; skillDetail(box, L.items[it.id]); toast('Registrato.'); }
      catch (e) { busy(mk, false); toast(e.message, true); }
    };
    box.appendChild(el('div', { class: 'row' }, [badge(it.stato), dl, it.stato !== 'allineato' ? mk : null]));
    box.appendChild(el('p', { class: 'muted', text: 'Per caricarla: nell\'account personale apri Plugins (o Customize › Skills), scegli «Add» e poi «Upload», e seleziona lo ZIP.' }));
    box.appendChild(el('h3', { text: 'Versioni' }));
    box.appendChild(el('ul', { class: 'plain' }, (it.versioni || []).slice().reverse().map(function (v, i) { return el('li', null, [el('code', { text: v.hash.slice(0, 10) }), ' — ' + C.fmtDate(v.data) + ' — ' + v.origine + (i === 0 ? ' (attuale)' : '')]); })));
    box.appendChild(el('h3', { text: 'File' }));
    box.appendChild(el('ul', { class: 'plain' }, (it.files || []).map(function (f) { return el('li', null, el('code', { text: f })); })));
    var md = await S.vault.readText(it.dir + '/' + ((it.files || []).filter(function (f) { return f.toLowerCase() === 'skill.md'; })[0] || 'SKILL.md'));
    if (md) { box.appendChild(el('h3', { text: 'SKILL.md' })); box.appendChild(el('pre', { class: 'pre tall', text: md })); }
  }

  /* ---------- Artifact */
  RENDER.artifact = function (box) {
    box.appendChild(head('Artifact', 'Dall\'esportazione arrivano titolo e link. Il contenuto entrerà nel vault con la raccolta della fase 2.'));
    if (needVault(box)) return;
    var items = Object.keys(S.ledger.items).filter(function (k) { return k.indexOf('artifact:') === 0; }).map(function (k) { return S.ledger.items[k]; });
    if (!items.length) { box.appendChild(el('p', { class: 'muted', text: 'Nessun artifact nell\'esportazione importata.' })); return; }
    items.sort(function (a, b) { return String(b.aggiornato || '').localeCompare(String(a.aggiornato || '')); });
    box.appendChild(el('table', { class: 'tbl wide' }, [
      el('thead', null, el('tr', null, ['Titolo', 'Aggiornato', 'Stato', 'Link'].map(function (h) { return el('th', { text: h }); }))),
      el('tbody', null, items.map(function (it) {
        return el('tr', null, [el('td', { text: it.titolo }), el('td', { class: 'nowrap', text: C.fmtDate(it.aggiornato) }), el('td', null, badge(it.stato)), el('td', null, it.link ? el('a', { href: it.link, target: '_blank', rel: 'noopener', text: 'apri' }) : '—')]);
      }))
    ]));
  };

  /* ---------- Memoria */
  RENDER.memoria = async function (box) {
    box.appendChild(head('Memoria', 'La memoria dell\'account d\'ateneo, com\'era nell\'ultima esportazione.'));
    if (needVault(box)) return;
    var t = await S.vault.readText('memory/export/account.md');
    if (!t) { box.appendChild(el('p', { class: 'muted', text: 'Nessuna memoria nell\'esportazione importata. Dalla fase 2 la raccolta copierà anche i file di memoria.' })); return; }
    var body = C.parseFrontmatter(t).body;
    box.appendChild(el('div', { class: 'row' }, [
      el('button', { class: 'small', onclick: function () { copy(body.replace(/^# [^\n]*\n+/, '')); }, text: 'Copia il testo' }),
      el('span', { class: 'muted', text: 'Nell\'account personale: Settings › Your Claude, «Start import» accanto alla memoria, e incolla.' })
    ]));
    box.appendChild(el('div', { class: 'md card', html: C.mdToHtml(body) }));
  };

  /* ---------- Impostazioni */
  RENDER.impostazioni = async function (box) {
    box.appendChild(head('Impostazioni', 'Dove sta il vault.'));
    var mode = await ST.kv.get('modo');
    var gh = (await ST.kv.get('github')) || { owner: 'PBenanti', repo: 'scrinium-vault', branch: 'main', token: '' };

    var a = el('div', { class: 'card' + (mode === 'cartella' ? ' sel' : '') }, [
      el('h3', { text: 'Cartella sul computer' }),
      el('p', { text: 'La cartella con il clone di scrinium-vault (per esempio con GitHub Desktop, in Documenti). Scrinium scrive i file; il commit e il push li fai con GitHub Desktop. Funziona in Edge e Chrome.' })
    ]);
    if (window.showDirectoryPicker) {
      var pick = el('button', { text: mode === 'cartella' ? 'Scegli un\'altra cartella' : 'Scegli la cartella' });
      pick.onclick = async function () {
        try {
          var r = await ST.chooseFolder();
          if (!r.looksLikeVault && !confirm('«' + r.handle.name + '» non sembra il vault di Scrinium (manca ledger.json). Usarla comunque?')) return;
          await ST.kv.set('cartella', r.handle); await ST.kv.set('modo', 'cartella');
          await connect(true); toast('Vault collegato.'); show('quadro');
        } catch (e) { if (e.name !== 'AbortError') toast(e.message, true); }
      };
      a.appendChild(pick);
      if (mode === 'cartella' && !S.vault) a.appendChild(el('button', { class: 'ghost', onclick: async function () { await connect(true); show('impostazioni'); }, text: 'Riconferma l\'accesso' }));
    } else a.appendChild(el('p', { class: 'warn-t', text: 'Questo browser non può scrivere nelle cartelle: usa Edge o Chrome, oppure la modalità GitHub.' }));

    var fOwner = el('input', { value: gh.owner }), fRepo = el('input', { value: gh.repo }), fBranch = el('input', { value: gh.branch }), fTok = el('input', { type: 'password', value: gh.token, placeholder: 'github_pat_…', autocomplete: 'off' });
    var save = el('button', { text: 'Verifica e collega' });
    save.onclick = async function () {
      var cfg = { owner: fOwner.value.trim(), repo: fRepo.value.trim(), branch: fBranch.value.trim() || 'main', token: fTok.value.trim() };
      busy(save, true, 'Verifica…');
      try {
        await new ST.GitHubVault(cfg).check();
        await ST.kv.set('github', cfg); await ST.kv.set('modo', 'github');
        await connect(false); toast('Vault su GitHub collegato.'); show('quadro');
      } catch (e) { toast(e.message, true); }
      busy(save, false);
    };
    var b = el('div', { class: 'card' + (mode === 'github' ? ' sel' : '') }, [
      el('h3', { text: 'Repository GitHub' }),
      el('p', { text: 'Nessun programma da installare: Scrinium legge e scrive il repository privato con un token. Crea un token «fine-grained» limitato al solo scrinium-vault, con il permesso «Contents: Read and write». Il token resta nell\'archivio di questo browser.' }),
      el('div', { class: 'form' }, [el('label', null, ['Proprietario', fOwner]), el('label', null, ['Repository', fRepo]), el('label', null, ['Ramo', fBranch]), el('label', null, ['Token', fTok])]),
      el('div', { class: 'row' }, [save, el('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener', text: 'Crea il token su GitHub' })])
    ]);
    box.appendChild(el('div', { class: 'cards two' }, [a, b]));
    box.appendChild(el('div', { class: 'card' }, [
      el('h3', { text: 'Copia locale' }),
      el('p', { text: 'Per aprire più in fretta le conversazioni, Scrinium tiene nel browser una copia del testo già letto. Si può svuotare senza perdere nulla.' }),
      el('button', { class: 'ghost', onclick: async function () { await ST.cache.clear(); S.docs = null; toast('Copia locale svuotata.'); }, text: 'Svuota la copia locale' }),
      mode ? el('button', { class: 'ghost', onclick: async function () { if (!confirm('Scollegare il vault da questo browser? I file non vengono toccati.')) return; await ST.kv.del('modo'); await ST.kv.del('github'); await ST.kv.del('cartella'); await connect(false); show('impostazioni'); }, text: 'Scollega il vault' }) : null
    ]));
  };

  /* ---------- Guida */
  RENDER.guida = async function (box) {
    var r = await fetch('docs/MANUALE.md', { cache: 'no-cache' });
    box.appendChild(el('div', { class: 'md guide', html: C.mdToHtml(await r.text()) }));
  };

  /* ---------- Informazioni */
  function about() {
    var b = clear($('#dlg-body'));
    b.appendChild(el('div', { class: 'about' }, [
      el('img', { src: 'icons/icon.svg', width: '72', height: '72', alt: '' }),
      el('h2', { text: 'Scrinium' }),
      el('p', { class: 'muted', text: 'Versione ' + C.VERSION }),
      el('p', { text: 'Archivio e ponte tra l\'account Claude d\'ateneo e quello personale.' }),
      el('p', null, ['Ideazione e direzione: Paolo Benanti. Codice scritto con Claude.']),
      el('p', null, ['Licenza PolyForm Noncommercial 1.0.0: ogni uso commerciale è vietato. ', el('a', { href: 'LICENSE.md', target: '_blank', text: 'Testo della licenza' }), ' · ', el('a', { href: 'NOTICE.md', target: '_blank', text: 'Avviso' })]),
      el('p', null, ['Per le licenze: ', el('a', { href: 'mailto:info@paolobenanti.com', text: 'info@paolobenanti.com' })]),
      el('p', null, el('a', { href: 'https://github.com/PBenanti/scrinium', target: '_blank', rel: 'noopener', text: 'github.com/PBenanti/scrinium' }))
    ]));
    $('#dlg').showModal();
  }

  /* ---------- avvio */
  function setTheme(t) {
    if (t) document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
    try { if (t) localStorage.setItem('scrinium.tema', t); else localStorage.removeItem('scrinium.tema'); } catch (e) { /* niente */ }
  }
  $('#tema').onclick = function () {
    var cur = document.documentElement.getAttribute('data-theme');
    var dark = cur ? cur === 'scuro' : matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(dark ? 'chiaro' : 'scuro');
  };
  $('#info').textContent = 'Scrinium ' + C.VERSION;
  $('#info').onclick = about;
  document.querySelectorAll('[data-view]').forEach(function (b) { b.onclick = function () { show(b.dataset.view); }; });
  document.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { show(b.dataset.go); }; });
  $('#stato-vault').onclick = function () { if (!S.vault) connect(true).then(function () { show(S.view); }); };

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      reg.addEventListener('updatefound', function () {
        var w = reg.installing;
        w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) $('#aggiorna').hidden = false; });
      });
      setInterval(function () { reg.update(); }, 30 * 60 * 1000);
    }).catch(function () { /* niente */ });
  }

  window.Scrinium = { S: S, show: show, connect: connect };
  var start = (location.hash || '').slice(1);
  connect(false).then(function () { show(RENDER[start] ? start : 'quadro'); });
})();
