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
    rules: null,         // regole di esclusione del vault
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
  var HELP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.4c-.8.4-1.2 1-1.2 1.8"/><path d="M12 17h.01"/></svg>';
  function head(title, sub) {
    var view = S.view;
    var help = view !== 'guida' ? el('button', { class: 'help', title: 'Apri la guida a questa sezione', onclick: function () { S.guidaAncora = view; show('guida'); } }) : null;
    if (help) { help.innerHTML = HELP_ICON; help.appendChild(document.createTextNode('Guida')); }
    return el('header', { class: 'vhead' }, [el('div', null, [el('h1', { text: title }), sub ? el('p', { class: 'sub', text: sub }) : null]), help]);
  }
  var STATI = {
    'nuovo': 'nuovo', 'allineato': 'allineato', 'da-aggiornare': 'da aggiornare', 'divergente': 'divergente',
    'escluso': 'escluso', 'manuale': 'da fare a mano', 'rimosso': 'rimosso'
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
      S.ledger = C.newLedger(); S.chatIndex = []; S.projIndex = []; S.rules = null;
      st.textContent = r.motivo === 'permesso' ? 'Vault: accesso da riconfermare' : 'Vault non collegato';
      st.className = 'status off';
      return r;
    }
    try {
      if (S.vault.kind === 'github') await S.vault.loadTree();
      S.ledger = C.parseLedger(await S.vault.readText('ledger.json'));
      S.chatIndex = JSON.parse((await S.vault.readText('chats/index.json')) || '[]');
      S.projIndex = JSON.parse((await S.vault.readText('projects/index.json')) || '[]');
      S.rules = C.parseExclusions((await S.vault.readText('exclusions.yaml')) || '');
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
    navCounts();
    $('#main').scrollTop = 0;
    Promise.resolve(RENDER[view](box)).catch(function (e) { box.appendChild(el('div', { class: 'card bad' }, el('p', { text: 'Errore: ' + e.message }))); console.error(e); });
  }

  /* Numero di elementi da portare nell'account personale, accanto a Ripristino. */
  function navCounts() {
    var t = document.querySelector('.tab[data-view="ripristino"]'); if (!t) return;
    var old = t.querySelector('.count'); if (old) old.remove();
    if (!S.vault) return;
    var RP = C.restorePlan(S.ledger), n = RP.skill.length + RP.artifact.length + RP.artifactManuali.length + RP.memoria.length + RP.progetti.length;
    if (n) t.appendChild(el('span', { class: 'count', title: n + ' elementi da portare nell\'account personale', text: String(n) }));
  }

  /* ---------- Quadro */
  var TIPI = [['chat', 'Conversazioni', 'conversazioni'], ['project', 'Progetti', 'progetti'], ['skill', 'Skill', 'skill'], ['artifact', 'Artifact', 'artifact'], ['memory', 'Memoria', 'memoria']];
  var ORDINE = ['allineato', 'nuovo', 'da-aggiornare', 'divergente', 'manuale', 'escluso', 'rimosso'];
  RENDER.quadro = async function (box) {
    box.appendChild(head('Quadro', 'Che cosa c\'è nel vault e che cosa resta da portare nell\'account personale.'));
    if (needVault(box)) { box.appendChild(fase0Card(false)); return; }
    var c = C.counts(S.ledger);

    // che cosa fare adesso
    var todo = [];
    C.routineWarnings(S.ledger, C.ROUTINE_MIN).forEach(function (w) {
      todo.push(['warn', 'Ricarica la skill ' + w.skill, 'Nell\'' + w.account + ' la skill ' + (w.versione ? 'è alla versione ' + w.versione : 'è di una versione precedente alla 0.4.0') + '; questa versione dell\'app ha bisogno almeno della ' + w.app + '. Scaricala di nuovo e sostituiscila in quell\'account.', w.routine === 'raccolta' ? 'raccolta' : 'ripristino', w.routine === 'raccolta' ? 'Apri Raccolta' : 'Apri Ripristino']);
    });
    var RP = C.restorePlan(S.ledger);
    var pend = RP.skill.length + RP.artifact.length + RP.artifactManuali.length + RP.memoria.length + RP.progetti.length;
    if (pend) {
      var parts = [[RP.skill.length, 'skill'], [RP.artifact.length + RP.artifactManuali.length, 'artifact'], [RP.memoria.length, 'file di memoria'], [RP.progetti.length, RP.progetti.length === 1 ? 'progetto' : 'progetti']].filter(function (x) { return x[0]; }).map(function (x) { return x[0] + ' ' + x[1]; });
      todo.push([RP.divergenti.length ? 'bad' : '', 'Porta ' + pend + ' elementi nell\'account personale', parts.join(', ') + '.' + (RP.divergenti.length ? ' ' + RP.divergenti.length + (RP.divergenti.length === 1 ? ' skill è cambiata' : ' skill sono cambiate') + ' anche nell\'account personale: scegli quale versione tenere nell\'Officina.' : ''), 'ripristino', 'Apri Ripristino']);
    }
    var lr = S.ledger.ultimaRaccolta;
    var lrDays = lr ? Math.floor((Date.now() - Date.parse(lr)) / 86400000) : null;
    if (!lr || lrDays > 8) todo.push(['warn', lr ? 'L\'ultima raccolta è di ' + lrDays + ' giorni fa' : 'Fai la prima raccolta', lr ? 'La raccolta settimanale non è arrivata: controlla l\'attività pianificata nell\'account d\'ateneo.' : 'Installa la skill di raccolta nell\'account d\'ateneo: porta nel vault skill, artifact, memoria e progetti senza passaggi a mano.', 'raccolta', 'Apri Raccolta']);
    var last = S.ledger.importazioni.filter(function (i) { return i.tipo === 'esportazione' && i.conversazioni && (i.conversazioni.nuove + i.conversazioni.aggiornate + i.conversazioni.invariate) > 0; }).slice(-1)[0];
    var giorni = last ? Math.floor((Date.now() - Date.parse(last.data)) / 86400000) : null;
    if (!last || giorni >= 30) todo.push(['', last ? 'Rinnova l\'esportazione: l\'ultima è di ' + giorni + ' giorni fa' : 'Importa un\'esportazione dell\'account d\'ateneo', 'Settings › Privacy › «Export data». Trascina in Importa l\'indice che arriva per email, scarica i file indicati entro 24 ore e trascinali tutti insieme.', 'importa', 'Apri Importa']);
    box.appendChild(el('h2', { text: 'Da fare' }));
    var td = el('div', { class: 'todo' });
    if (!todo.length) td.appendChild(el('p', { class: 'todo-empty', text: 'Niente da fare: il vault è aggiornato e l\'account personale è allineato.' }));
    todo.forEach(function (t) {
      td.appendChild(el('div', { class: 'todo-row ' + t[0] }, [el('div', null, [el('h3', { text: t[1] }), el('p', { text: t[2] })]), el('button', { onclick: function () { show(t[3]); }, text: t[4] })]));
    });
    box.appendChild(td);

    // lo scaffale: per ogni tipo, quanti elementi e in quale stato
    box.appendChild(el('h2', { text: 'Nel vault' }));
    var shelf = el('div', { class: 'shelf' });
    TIPI.forEach(function (t) {
      var x = c[t[0]] || { totale: 0 };
      var bar = el('div', { class: 'bar', role: 'img' }), legend = el('div', { class: 'shelf-legend' }), desc = [];
      if (t[0] === 'chat') {
        if (x.totale) bar.appendChild(el('span', { class: 'b-archivio', style: 'width:100%' }));
        legend.appendChild(el('span', { text: x.totale ? 'archivio da consultare: non si ripristinano' : 'arrivano con l\'esportazione' }));
        desc.push(x.totale + ' conversazioni in archivio');
      } else ORDINE.forEach(function (st) {
        if (!x[st]) return;
        bar.appendChild(el('span', { class: 'b-' + st, style: 'width:' + (100 * x[st] / x.totale).toFixed(2) + '%' }));
        legend.appendChild(el('span', null, [badge(st), ' ' + x[st]]));
        desc.push(x[st] + ' ' + (STATI[st] || st));
      });
      if (!x.totale && t[0] !== 'chat') legend.appendChild(el('span', { text: 'ancora nessuno' }));
      bar.setAttribute('aria-label', t[1] + ': ' + (desc.join(', ') || 'nessuno'));
      shelf.appendChild(el('button', { class: 'shelf-row', onclick: function () { show(t[2]); } }, [el('span', { class: 'shelf-name', text: t[1] }), el('span', { class: 'shelf-num', text: String(x.totale) }), bar, legend]));
    });
    box.appendChild(shelf);

    var imp = S.ledger.importazioni.slice(-8).reverse();
    box.appendChild(el('h2', { text: 'Ultime importazioni' }));
    var list = el('div', { class: 'card' });
    if (!imp.length) list.appendChild(el('p', { class: 'muted', text: 'Nessuna ancora: comincia da Raccolta o da Importa.' }));
    else list.appendChild(el('table', { class: 'tbl' }, [el('thead', null, el('tr', null, [el('th', { text: 'Data' }), el('th', { text: 'Che cosa è entrato nel vault' })])), el('tbody', null, imp.map(function (i) {
      var what = i.tipo === 'esportazione'
        ? 'Esportazione: ' + (i.conversazioni.nuove + i.conversazioni.aggiornate) + ' conversazioni nuove o aggiornate, ' + (i.progetti.nuovi + i.progetti.aggiornati) + ' progetti'
        : i.tipo === 'raccolta'
          ? 'Raccolta ' + (i.modalita || '') + ': ' + i.skill + ' skill, ' + i.artifact + ' artifact, ' + i.memoria + ' file di memoria, ' + i.progetti + ' progetti, ' + i.sintesi + ' sintesi' + (i.esclusi ? ', ' + i.esclusi + ' esclusi' : '')
          : 'Skill: ' + i.nuove + ' nuove, ' + i.aggiornate + ' aggiornate (' + i.origine + ')';
      return el('tr', null, [el('td', { class: 'nowrap', text: C.fmtDate(i.data) }), el('td', { text: what })]);
    }))]));
    box.appendChild(list);
    box.appendChild(fase0Card(true));
  };

  function fase0Card(fold) {
    var items = [
      ['export', 'Nell\'account d\'ateneo esiste Settings › Privacy › «Export data»'],
      ['github', 'Nell\'account d\'ateneo si può collegare GitHub'],
      ['pianificate', 'Nell\'account d\'ateneo sono disponibili le attività pianificate'],
      ['skill', 'La skill scrinium-raccolta è installata nell\'account d\'ateneo'],
      ['policy', 'Policy d\'ateneo: consente di copiare anche i materiali con dati degli studenti'],
      ['email', 'L\'account personale è su un indirizzo email personale']
    ];
    var card = el('details', { class: 'fold' }, [el('summary', { text: 'Verifiche iniziali' })]);
    ST.kv.get('fase0').then(function (st) {
      st = st || { policy: true, email: true };
      var done = items.filter(function (it) { return st[it[0]]; }).length;
      card.firstChild.textContent = 'Verifiche iniziali (' + done + ' di ' + items.length + ')';
      if (!fold || done < items.length) card.open = true;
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
    var exportZips = [], harvests = [], manifests = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      try {
        if (/\.jsonl?$/i.test(f.name)) {
          var jt = await f.text();
          var man = C.exportManifest(jt);
          if (man) { manifests.push({ name: f.name, man: man }); continue; }
          exportFiles.push({ path: f.name, text: jt }); continue;
        }
        if (/\.(zip|skill)$/i.test(f.name)) {
          var entries = await C.readZip(window.JSZip, new Uint8Array(await f.arrayBuffer()));
          if (C.isHarvestPackage(entries)) { harvests.push({ name: f.name, entries: entries }); continue; }
          if (C.isExportZip(entries) || /^(conversations|memories|light_metadata|frames|projects)[-_]\d+\.zip$/i.test(f.name)) { exportZips.push({ name: f.name, entries: entries }); zipCount++; continue; }
          var found = C.findSkills(entries);
          if (found.length) { found.forEach(function (sk) { sk.source = f.name; }); skills = skills.concat(found); skillSources.push(f.name); continue; }
          notes.push(f.name + ': non contiene né un\'esportazione né una skill (SKILL.md).');
          continue;
        }
        notes.push(f.name + ': tipo di file non gestito.');
      } catch (e) { notes.push(f.name + ': ' + e.message); }
    }
    // più ZIP dell'esportazione: ciascuno nella sua cartella, perché i nomi si ripetono
    exportZips.forEach(function (z) {
      var base = z.name.replace(/\.zip$/i, '');
      z.entries.forEach(function (e) {
        if (!/\.(jsonl?|md|txt)$/i.test(e.path)) return;
        exportFiles.push({ path: base + '/' + e.path, text: C.decode(e.data) });
      });
    });
    clear(out);
    notes.forEach(function (n) { out.appendChild(el('div', { class: 'card warn' }, el('p', { text: n }))); });
    manifests.forEach(function (m) { out.appendChild(manifestCard(m)); });
    for (var hz = 0; hz < harvests.length; hz++) await previewHarvest(harvests[hz], out);
    if (exportFiles.length) await previewExport(exportFiles, out, zipCount);
    if (skills.length) previewSkills(skills, out, skillSources.join(', ').slice(0, 140));
    if (!exportFiles.length && !skills.length && !notes.length && !harvests.length && !manifests.length) out.appendChild(el('p', { class: 'muted', text: 'Nessun file.' }));
  }

  /* L'esportazione arriva come indice con i link ai file veri: va scaricato ogni file. */
  function manifestCard(m) {
    var made = Date.parse(m.man.created_at || '');
    var left = made ? Math.round((made + 24 * 3600 * 1000 - Date.now()) / 3600000) : null;
    var card = el('div', { class: 'card warn' }, [
      el('h3', { text: 'Questo è l\'indice dell\'esportazione, non i dati' }),
      el('p', { text: 'L\'esportazione è divisa in ' + m.man.data_files.length + ' file. Scaricali tutti dai link qui sotto (devi essere collegato a claude.ai con l\'account d\'ateneo), poi trascinali qui insieme.' + (left !== null ? (left > 0 ? ' I link scadono tra circa ' + left + ' ore e a volte valgono una sola volta.' : ' I link risultano scaduti: chiedi una nuova esportazione.') : '') })
    ]);
    card.appendChild(el('ul', { class: 'plain' }, m.man.data_files.map(function (d) {
      return el('li', null, [el('a', { href: d.export_url, target: '_blank', rel: 'noopener', text: d.filename || d.category }), el('span', { class: 'muted', text: ' — ' + (d.category || '') })]);
    })));
    return card;
  }

  async function previewExport(files, out, zipCount) {
    var L = clone(S.ledger);
    var plan = await C.planExportImport({ files: files }, L, { chatIndex: S.chatIndex, projectIndex: S.projIndex, exclusions: S.rules });
    var s = plan.summary;
    if (s.vuota) {
      out.appendChild(el('div', { class: 'card warn' }, [
        el('h3', { text: 'Nessun contenuto riconosciuto' }),
        el('p', { text: s.indice ? 'Hai trascinato solo l\'indice dell\'esportazione: servono i file a cui rimanda.' : 'In questi file non ho trovato conversazioni, progetti, memoria o artifact. Se sono davvero un\'esportazione di claude.ai, il formato è cambiato: segnalalo, con i nomi dei file qui sotto.' }),
        s.nonRiconosciuti.length ? el('p', { class: 'muted', text: 'File letti: ' + s.nonRiconosciuti.join(', ') }) : null
      ]));
      return;
    }
    var raw = plan.writes.filter(function (w) { return w.raw; });
    var rawSize = raw.reduce(function (a, w) { return a + w.data.length; }, 0);
    var keep = el('input', { type: 'checkbox' }); keep.checked = rawSize < 40 * 1024 * 1024;
    var card = el('div', { class: 'card' }, [
      el('h3', { text: 'Esportazione di claude.ai' + (zipCount > 1 ? ' (' + zipCount + ' ZIP)' : '') }),
      el('table', { class: 'tbl' }, el('tbody', null, [
        row('Conversazioni', s.totali.conversazioni + ' in tutto: ' + s.conversazioni.nuove + ' nuove, ' + s.conversazioni.aggiornate + ' aggiornate, ' + s.conversazioni.invariate + ' invariate'),
        row('Progetti', s.totali.progetti + ' in tutto: ' + s.progetti.nuovi + ' nuovi, ' + s.progetti.aggiornati + ' aggiornati, ' + s.progetti.invariati + ' invariati'),
        row('Memoria', (s.memoria ? s.memoria + ' elementi nuovi o aggiornati' : 'nessuna novità') + (s.totali.fileMemoria ? ' (' + s.totali.fileMemoria + ' file)' : '') + (s.totali.memoriaProgetti ? '; memoria di ' + s.totali.memoriaProgetti + ' progetti' : '')),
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
        plan = await C.planExportImport({ files: files }, clone(S.ledger), { chatIndex: S.chatIndex, projectIndex: S.projIndex, exclusions: S.rules });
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

  async function previewHarvest(h, out) {
    var plan;
    try { plan = await C.planHarvest(h.entries, clone(S.ledger), { exclusions: S.rules, projectIndex: S.projIndex }); }
    catch (e) { out.appendChild(el('div', { class: 'card bad' }, el('p', { text: h.name + ': ' + e.message }))); return; }
    var card = el('div', { class: 'card' }, [
      el('h3', { text: 'Pacchetto di raccolta: ' + h.name }),
      el('div', { class: 'md', html: C.mdToHtml(plan.report.replace(/^# [^\n]*\n/m, '')) })
    ]);
    var btn = el('button', { class: 'primary', text: 'Scrivi nel vault' });
    btn.onclick = async function () {
      busy(btn, true, 'Scrittura…');
      try {
        plan = await C.planHarvest(h.entries, clone(S.ledger), { exclusions: S.rules, projectIndex: S.projIndex });
        var res = await write(plan.writes, 'Scrinium: raccolta ' + (plan.manifest.modalita || '') + ' dal pacchetto ' + h.name);
        S.ledger = plan.ledger;
        var pi = plan.writes.filter(function (w) { return w.path === 'projects/index.json'; })[0];
        if (pi) S.projIndex = JSON.parse(pi.data);
        clear(card).appendChild(el('h3', { text: 'Raccolta importata' }));
        card.appendChild(el('p', { text: res.scritti + ' file scritti. ' + (res.nota || '') }));
        card.appendChild(el('button', { onclick: function () { show('raccolta'); }, text: 'Apri i verbali' }));
      } catch (e) { busy(btn, false); toast('Scrittura non riuscita: ' + e.message, true); await connect(false); }
    };
    card.appendChild(btn);
    out.appendChild(card);
  }

  async function previewSkills(skills, out, origin) {
    var L = clone(S.ledger);
    var plan = await C.planSkillImport(skills, L, { source: origin, exclusions: S.rules });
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
          plan = await C.planSkillImport(skills, clone(S.ledger), { source: origin, exclusions: S.rules });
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
      'Memoria': function () { pane.appendChild(d.memory ? el('div', { class: 'md', html: C.mdToHtml(d.memory) }) : el('p', { class: 'muted', text: 'Nessuna memoria di progetto.' })); },
      'Cronologia': function () { if (window.Scrinium.timelineInto) window.Scrinium.timelineInto(pane, { uuid: p.uuid, name: pr.name }); }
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

  /* Testi dei file di una skill nel vault (per i prompt e il banco di prova). */
  async function skillTexts(it) {
    var out = [];
    for (var i = 0; i < (it.files || []).length; i++) {
      var f = it.files[i];
      if (!/\.(md|txt|json|ya?ml|csv|py|js|sh)$/i.test(f)) { out.push({ path: f, text: '' }); continue; }
      out.push({ path: f, text: (await S.vault.readText(it.dir + '/' + f)) || '' });
    }
    return out;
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
    var lm = el('button', { class: 'ghost', text: 'Preset per LM Studio' });
    lm.onclick = async function () {
      try {
        var sp = C.skillSystemPrompt(it.titolo, await skillTexts(it));
        download('Scrinium ' + C.fileName(it.titolo) + '.preset.json', new Blob([JSON.stringify(C.lmStudioPreset(it.titolo, sp.prompt), null, 2)], { type: 'application/json' }));
        toast('Preset pronto' + (sp.troncati.length || sp.esclusi.length ? ': ' + (sp.troncati.length ? sp.troncati.length + ' file accorciati, ' : '') + sp.esclusi.length + ' file esclusi (script e immagini)' : '') + '. In LM Studio: menu dei preset › Import.');
      } catch (e) { toast(e.message, true); }
    };
    box.appendChild(el('div', { class: 'row' }, [badge(it.stato), dl, lm, it.stato !== 'allineato' ? mk : null]));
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
    box.appendChild(head('Artifact', 'Gli artifact dell\'account d\'ateneo: titolo e link dall\'esportazione, contenuto dalla raccolta.'));
    if (needVault(box)) return;
    var items = Object.keys(S.ledger.items).filter(function (k) { return k.indexOf('artifact:') === 0; }).map(function (k) { return S.ledger.items[k]; });
    if (!items.length) { box.appendChild(el('p', { class: 'muted', text: 'Nessun artifact: importa un\'esportazione o esegui una raccolta.' })); return; }
    items.sort(function (a, b) { return String(b.aggiornato || b.raccolto || '').localeCompare(String(a.aggiornato || a.raccolto || '')); });
    var withContent = items.filter(function (it) { return it.files && it.files.length; }).length;
    box.appendChild(el('p', { class: 'muted', text: items.length + ' artifact, ' + withContent + ' con il contenuto nel vault.' }));
    box.appendChild(el('table', { class: 'tbl wide' }, [
      el('thead', null, el('tr', null, ['Titolo', 'Tipo', 'Aggiornato', 'Stato', ''].map(function (h) { return el('th', { text: h }); }))),
      el('tbody', null, items.map(function (it) {
        var has = it.files && it.files.length;
        var page = has && it.files.filter(function (f) { return /\.html?$/i.test(f); })[0];
        return el('tr', null, [
          el('td', null, [el('strong', { text: it.titolo }), it.soloLink ? el('div', { class: 'muted small-t', text: 'solo titolo e link' }) : null]),
          el('td', { text: it.formato || (it.soloLink ? '—' : '') }),
          el('td', { class: 'nowrap', text: C.fmtDate(it.aggiornato || it.raccolto) }),
          el('td', null, badge(it.stato)),
          el('td', { class: 'nowrap' }, [
            page ? el('button', { class: 'small', onclick: function () { previewArtifact(it, page); }, text: 'Anteprima' }) : null,
            has ? el('button', { class: 'small ghost', onclick: function () { zipFiles(it.dir, it.files, C.slug(it.titolo, 40)).then(function (b) { download(C.fileName(it.titolo) + '.zip', b); }); }, text: 'Scarica' }) : null,
            el('button', { class: 'small ghost', title: 'Carica la pagina o il file scaricato dal menu dell\'artifact', onclick: function () { attachArtifact(it, box); }, text: has ? 'Sostituisci' : 'Carica il file' }),
            it.link ? el('a', { href: it.link, target: '_blank', rel: 'noopener', class: 'small-a', text: 'claude.ai' }) : null
          ])
        ]);
      }))
    ]));
  };

  function attachArtifact(it, box) {
    var inp = el('input', { type: 'file', accept: '.html,.htm,.zip,.docx,.pptx,.xlsx,.pdf,.md,.txt,.svg,.json,.csv' });
    inp.onchange = async function () {
      var f = inp.files[0];
      if (!f) return;
      try {
        var files;
        if (/\.zip$/i.test(f.name)) {
          files = await C.readZip(window.JSZip, new Uint8Array(await f.arrayBuffer()));
          var tops = {}; files.forEach(function (x) { tops[x.path.split('/')[0]] = 1; });
          var keys = Object.keys(tops);
          if (keys.length === 1 && files.every(function (x) { return x.path.indexOf('/') !== -1; })) files = files.map(function (x) { return { path: x.path.slice(keys[0].length + 1), data: x.data }; });
          files = files.filter(function (x) { return !/(^|\/)(__MACOSX|\.DS_Store)/.test(x.path); });
        } else files = [{ path: /\.html?$/i.test(f.name) ? 'index.html' : f.name, data: new Uint8Array(await f.arrayBuffer()) }];
        if (!confirm('Scrivere nel vault ' + files.length + ' file per «' + it.titolo + '»?')) return;
        var plan = await C.planAttachArtifact(clone(S.ledger), it.id, files);
        await write(plan.writes, 'Scrinium: file caricato per l\'artifact «' + it.titolo + '»');
        S.ledger = plan.ledger;
        toast('Contenuto dell\'artifact salvato nel vault.');
        show('artifact');
      } catch (e) { toast(e.message, true); }
    };
    inp.click();
  }

  async function zipFiles(dir, files, folder) {
    var zip = new window.JSZip();
    for (var i = 0; i < files.length; i++) zip.file(folder + '/' + files[i], await S.vault.readBytes(dir + '/' + files[i]));
    return zip.generateAsync({ type: 'blob' });
  }

  async function previewArtifact(it, page) {
    var html = await S.vault.readText(it.dir + '/' + page);
    var b = clear($('#dlg-body'));
    b.appendChild(el('h3', { text: it.titolo }));
    b.appendChild(el('p', { class: 'muted small-t', text: 'Anteprima isolata: i salvataggi e le funzioni di claude.ai della pagina qui non sono attivi.' }));
    // isolata: script sì, ma nessun accesso a questa pagina né all'archivio del browser
    b.appendChild(el('iframe', { class: 'preview', sandbox: 'allow-scripts', srcdoc: html || '' }));
    $('#dlg').classList.add('wide');
    $('#dlg').showModal();
    $('#dlg').addEventListener('close', function () { $('#dlg').classList.remove('wide'); }, { once: true });
  }

  /* ---------- Memoria */
  RENDER.memoria = async function (box) {
    box.appendChild(head('Memoria', 'I file di memoria dell\'account d\'ateneo (dalla raccolta) e la memoria dell\'ultima esportazione.'));
    if (needVault(box)) return;
    var files = Object.keys(S.ledger.items).filter(function (k) { return k.indexOf('memory:') === 0 && k !== 'memory:account'; }).map(function (k) { return S.ledger.items[k]; }).filter(function (it) { return !it.rimosso; });
    files.sort(function (a, b) { return a.titolo.localeCompare(b.titolo); });
    var viewer = el('div', { class: 'reader' }, el('p', { class: 'muted', text: 'Scegli un file.' }));
    var list = el('div', { class: 'list' });
    function open(path, title, btn) {
      list.querySelectorAll('.item.sel').forEach(function (x) { x.classList.remove('sel'); });
      if (btn) btn.classList.add('sel');
      S.vault.readText(path).then(function (t) {
        clear(viewer);
        var body = C.parseFrontmatter(t || '').body;
        viewer.appendChild(el('div', { class: 'row end' }, el('button', { class: 'ghost small', onclick: function () { copy(body); }, text: 'Copia il testo' })));
        viewer.appendChild(el('h3', { text: title }));
        viewer.appendChild(el('div', { class: 'md', html: C.mdToHtml(t || '') }));
      });
    }
    var exp = S.ledger.items['memory:account'];
    if (exp) { var eb = el('button', { class: 'item' }, [el('span', { class: 'it-title', text: 'Memoria dall\'esportazione' }), el('span', { class: 'it-meta', text: C.fmtDate(exp.raccolto) })]); eb.onclick = function () { open('memory/export/account.md', 'Memoria dall\'esportazione', eb); }; list.appendChild(eb); }
    files.forEach(function (it) {
      var b = el('button', { class: 'item' }, [el('span', { class: 'it-title', text: it.titolo }), el('span', { class: 'it-meta', text: 'raccolto il ' + C.fmtDate(it.raccolto) })]);
      b.onclick = function () { open(it.path, it.titolo, b); };
      list.appendChild(b);
    });
    if (!exp && !files.length) { box.appendChild(el('p', { class: 'muted', text: 'Nessuna memoria nel vault: importa un\'esportazione o esegui una raccolta.' })); return; }
    box.appendChild(el('p', { class: 'muted', text: 'Per portarla nell\'account personale: Settings › Your Claude, «Start import» accanto alla memoria, e incolla il testo. Dalla fase 3 lo farà la routine di ripristino.' }));
    box.appendChild(el('div', { class: 'split' }, [list, viewer]));
  };

  /* ---------- Raccolta: verbali, sintesi, routine */
  var ROUTINES = {
    'scrinium-raccolta': ['SKILL.md', 'scripts/raccogli.js', 'scripts/core.js', 'references/pacchetto.md'],
    'scrinium-ripristino': ['SKILL.md', 'scripts/ripristina.js', 'scripts/core.js']
  };
  function routineButton(name) {
    var dl = el('button', { class: 'primary', text: 'Scarica la skill ' + name });
    dl.onclick = async function () {
      busy(dl, true, 'Preparazione…');
      try {
        var zip = new window.JSZip();
        for (var i = 0; i < ROUTINES[name].length; i++) {
          var r = await fetch('routines/' + name + '/' + ROUTINES[name][i], { cache: 'no-cache' });
          if (!r.ok) throw new Error('file mancante: ' + ROUTINES[name][i]);
          zip.file(name + '/' + ROUTINES[name][i], await r.arrayBuffer());
        }
        download(name + '.zip', await zip.generateAsync({ type: 'blob' }));
      } catch (e) { toast(e.message, true); }
      busy(dl, false);
    };
    return dl;
  }
  function promptBox(p) {
    return el('div', { class: 'prompt' }, [el('strong', { text: p[0] }), el('div', { class: 'copybox' }, [el('pre', { class: 'pre', text: p[1] }), el('button', { class: 'small', onclick: function () { copy(p[1]); }, text: 'Copia' })])]);
  }
  var PROMPTS = [
    ['Prima raccolta', 'Esegui la raccolta di Scrinium con la skill scrinium-raccolta, in modalità completa, e mandami il resoconto con i mancanti.'],
    ['Pianificazione settimanale', 'Pianifica la raccolta settimanale di Scrinium: ogni domenica sera, ora di Roma, esegui la skill scrinium-raccolta in modalità settimanale e mandami il resoconto.'],
    ['Raccolta di un progetto (da una conversazione dentro il progetto)', 'Raccogli questo progetto per Scrinium con la skill scrinium-raccolta, in modalità progetto: istruzioni e file di conoscenza.']
  ];
  RENDER.raccolta = async function (box) {
    box.appendChild(head('Raccolta', 'La raccolta automatica dall\'interno dell\'account d\'ateneo: la skill, i verbali, le sintesi delle conversazioni.'));
    var last = S.ledger.ultimaRaccolta;
    var routine = el('div', { class: 'card' }, [
      el('h3', { text: 'La skill di raccolta' }),
      el('p', { text: 'Si installa nell\'account d\'ateneo. Legge skill, artifact, memoria e conversazioni con gli strumenti di Claude e li scrive nel vault con un commit; se GitHub non è disponibile, ti consegna un pacchetto ZIP da trascinare in Importa.' })
    ]);
    routine.appendChild(el('div', { class: 'row' }, [routineButton('scrinium-raccolta'), el('span', { class: 'muted', text: 'Nell\'account d\'ateneo: Plugins (o Customize › Skills) › Add › Upload.' })]));
    routine.appendChild(el('p', { text: 'Poi, in una conversazione dell\'account d\'ateneo, scrivi:' }));
    PROMPTS.forEach(function (p) { routine.appendChild(promptBox(p)); });
    box.appendChild(routine);
    if (needVault(box)) return;

    var verb = (await S.vault.list('harvests/')).filter(function (f) { return /\.md$/.test(f.path); }).map(function (f) { return f.path; }).sort().reverse();
    var digests = (await S.vault.list('chats/digests/')).filter(function (f) { return /\.md$/.test(f.path); }).map(function (f) { return f.path; }).sort().reverse();
    var list = el('div', { class: 'list' });
    var viewer = el('div', { class: 'reader' }, el('p', { class: 'muted', text: verb.length ? 'Scegli un verbale o una sintesi.' : 'Nessuna raccolta ancora.' }));
    function item(path, title, sub) {
      var b = el('button', { class: 'item' }, [el('span', { class: 'it-title', text: title }), sub ? el('span', { class: 'it-meta', text: sub }) : null]);
      b.onclick = async function () {
        list.querySelectorAll('.item.sel').forEach(function (x) { x.classList.remove('sel'); }); b.classList.add('sel');
        clear(viewer).appendChild(el('div', { class: 'md', html: C.mdToHtml((await S.vault.readText(path)) || '') }));
      };
      return b;
    }
    if (verb.length) list.appendChild(el('h3', { text: 'Verbali' }));
    verb.forEach(function (p) { var n = p.split('/').pop().replace(/\.md$/, ''); list.appendChild(item(p, 'Raccolta del ' + C.fmtDate(n), n.slice(11, 13) + ':' + n.slice(13, 15))); });
    if (digests.length) list.appendChild(el('h3', { text: 'Sintesi delle conversazioni' }));
    digests.forEach(function (p) { list.appendChild(item(p, p.split('/').pop().replace(/\.md$/, ''), '')); });
    box.appendChild(el('p', { class: 'muted', text: last ? 'Ultima raccolta: ' + C.fmtDate(last) + '.' : 'Nessuna raccolta ancora.' }));
    box.appendChild(el('div', { class: 'split' }, [list, viewer]));
    if (verb.length) list.querySelectorAll('.item')[0].click();
  };

  /* ---------- Ripristino: che cosa resta da portare nell'account personale */
  var PROMPTS_R = [
    ['Ripristino', 'Ripristina da Scrinium con la skill scrinium-ripristino: mostrami prima il piano, poi procedi.'],
    ['Solo verifica', 'Con la skill scrinium-ripristino controlla che cosa manca in questo account rispetto al vault di Scrinium, senza portare nulla.']
  ];
  RENDER.ripristino = function (box) {
    box.appendChild(head('Ripristino', 'Che cosa resta da portare nell\'account personale, e la skill che lo fa.'));
    var routine = el('div', { class: 'card' }, [
      el('h3', { text: 'La skill di ripristino' }),
      el('p', { text: 'Si installa nell\'account personale. Riconosce le skill già installate, consegna le altre pronte da salvare, ripubblica le pagine, importa i documenti come Docs, unisce la memoria e registra tutto nel vault. Prima di pubblicare o scrivere ti mostra il piano.' }),
      el('div', { class: 'row' }, [routineButton('scrinium-ripristino'), el('span', { class: 'muted', text: 'Nell\'account personale: Plugins (o Customize › Skills) › Add › Upload.' })]),
      el('p', { text: 'Poi, in una conversazione dell\'account personale, scrivi:' })
    ]);
    PROMPTS_R.forEach(function (p) { routine.appendChild(promptBox(p)); });
    box.appendChild(routine);
    if (needVault(box)) return;
    var P = C.restorePlan(S.ledger);
    var tot = P.skill.length + P.artifact.length + P.artifactManuali.length + P.memoria.length + P.progetti.length;
    box.appendChild(el('p', { class: 'muted', text: tot ? tot + ' elementi da portare.' : 'Tutto ciò che è nel vault risulta già nell\'account personale.' }));
    if (P.divergenti.length) box.appendChild(el('div', { class: 'card warn' }, [el('h3', { text: 'Cambiati nell\'account personale' }), el('p', { text: 'Queste skill sono diverse sia dal vault sia dall\'ultima versione portata: la skill di ripristino ti chiederà quale tenere. ' + P.divergenti.map(function (x) { return x.titolo; }).join(', ') })]));
    function section(title, list, extra) {
      if (!list.length) return;
      var c = el('div', { class: 'card' }, [el('h3', { text: title + ' (' + list.length + ')' })]);
      c.appendChild(el('table', { class: 'tbl' }, el('tbody', null, list.map(function (x) { return el('tr', null, [el('td', null, el('strong', { text: x.titolo })), el('td', null, badge(x.stato)), el('td', null, extra ? extra(x) : null)]); }))));
      box.appendChild(c);
    }
    var MODO = { pagina: 'si ripubblica come artifact', docx: 'si importa come documento Docs', file: 'file da sistemare a mano' };
    section('Skill', P.skill, function (x) { return el('button', { class: 'small ghost', onclick: function () { skillZip(S.ledger.items[x.id]).then(function (b) { download(x.dir.split('/').pop() + '.zip', b); }); }, text: 'Scarica ZIP' }); });
    section('Artifact', P.artifact, function (x) { return el('span', { class: 'muted small-t', text: MODO[x.modo] || '' }); });
    section('Artifact da completare a mano', P.artifactManuali, function (x) { return markWithLink(x); });
    section('Memoria', P.memoria, function (x) { return el('span', { class: 'muted small-t', text: x.destinazione ? 'nella memoria: ' + x.destinazione : 'memoria in blocco: Settings › Your Claude › Start import' }); });
    section('Progetti', P.progetti, function (x) { return el('button', { class: 'small ghost', onclick: function () { show('progetti'); }, text: 'Ricrea' }); });
  };

  /* Segna a mano un elemento come portato, con il link nell'account personale. */
  function markWithLink(x) {
    var inp = el('input', { type: 'url', placeholder: 'link nell\'account personale (facoltativo)', class: 'small-in' });
    var b = el('button', { class: 'small', text: 'Segna come portato' });
    b.onclick = async function () {
      if (inp.value && !/^https:\/\/claude\.ai\//.test(inp.value)) { toast('Il link deve cominciare con https://claude.ai/', true); return; }
      busy(b, true);
      var L = clone(S.ledger);
      C.markRestored(L, x.id, inp.value ? { linkPersonale: inp.value } : null);
      try { await write([{ path: 'ledger.json', data: JSON.stringify(L, null, 1) }], 'Scrinium: «' + x.titolo + '» portato nell\'account personale'); S.ledger = L; toast('Registrato.'); show('ripristino'); }
      catch (e) { busy(b, false); toast(e.message, true); }
    };
    return el('span', { class: 'row inline' }, [inp, b]);
  }

  /* ---------- Esclusioni */
  RENDER.esclusioni = function (box) {
    box.appendChild(head('Esclusioni', 'Ciò che corrisponde a una regola non entra nel vault, né dalla raccolta né dall\'esportazione.'));
    if (needVault(box)) return;
    var rules = clone(S.rules || C.emptyRules());
    var LAB = { per_nome: ['Per nome', 'titolo esatto di una conversazione, un progetto, una skill o un artifact'], per_link: ['Per link', 'indirizzo claude.ai'], per_etichetta: ['Per etichetta', 'testo che, se compare nel titolo, esclude (per esempio #escludi)'] };
    var form = el('div', { class: 'cards three' });
    var dirty = false;
    var save = el('button', { class: 'primary', text: 'Salva le regole', disabled: true });
    function render() {
      clear(form);
      Object.keys(LAB).forEach(function (k) {
        var inp = el('input', { placeholder: LAB[k][1] });
        var add = function () { var v = inp.value.trim(); if (!v || rules[k].indexOf(v) !== -1) return; rules[k].push(v); dirty = true; save.disabled = false; render(); };
        inp.onkeydown = function (e) { if (e.key === 'Enter') add(); };
        form.appendChild(el('div', { class: 'card' }, [
          el('h3', { text: LAB[k][0] }),
          rules[k].length ? el('ul', { class: 'chips' }, rules[k].map(function (v, i) {
            return el('li', null, [el('span', { text: v }), el('button', { class: 'x', title: 'Togli', onclick: function () { rules[k].splice(i, 1); dirty = true; save.disabled = false; render(); }, text: '×' })]);
          })) : el('p', { class: 'muted', text: 'Nessuna regola.' }),
          el('div', { class: 'row' }, [inp, el('button', { class: 'small', onclick: add, text: 'Aggiungi' })])
        ]));
      });
      renderHits();
    }
    var hits = el('div', { class: 'card' });
    function renderHits() {
      clear(hits).appendChild(el('h3', { text: 'Che cosa colpiscono' }));
      var found = Object.keys(S.ledger.items).map(function (k) { return S.ledger.items[k]; }).filter(function (it) { return it.escluso || C.isExcluded(rules, { titolo: it.titolo, link: it.link }); });
      if (!found.length) { hits.appendChild(el('p', { class: 'muted', text: 'Nessun elemento del vault corrisponde alle regole.' })); return; }
      hits.appendChild(el('table', { class: 'tbl' }, el('tbody', null, found.map(function (it) {
        var now = C.isExcluded(rules, { titolo: it.titolo, link: it.link });
        return el('tr', null, [el('td', { text: it.titolo }), el('td', { text: it.tipo }), el('td', { text: now ? (it.escluso ? 'escluso: ' + it.escluso : 'sarà escluso dalla prossima importazione (' + now + '); i file già nel vault restano') : 'non più escluso: entrerà alla prossima importazione' })]);
      }))));
    }
    save.onclick = async function () {
      busy(save, true, 'Salvataggio…');
      try {
        await write([{ path: 'exclusions.yaml', data: C.serializeExclusions(rules) }], 'Scrinium: regole di esclusione aggiornate');
        S.rules = clone(rules); dirty = false; toast('Regole salvate.');
      } catch (e) { toast(e.message, true); }
      busy(save, false); save.disabled = !dirty;
    };
    box.appendChild(form);
    box.appendChild(el('div', { class: 'row' }, [save, el('span', { class: 'muted', text: 'Maiuscole e accenti non contano.' })]));
    box.appendChild(hits);
    render();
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
    var bk = el('button', { class: 'primary', text: 'Scarica il vault in ZIP', disabled: !S.vault });
    var bkInfo = el('span', { class: 'muted' });
    bk.onclick = async function () {
      busy(bk, true, 'Preparazione…');
      try {
        var files = await S.vault.list(''), zip = new window.JSZip(), done = 0, queue = files.slice();
        var root = 'scrinium-vault ' + new Date().toISOString().slice(0, 10);
        async function worker() { while (queue.length) { var f = queue.shift(); zip.file(root + '/' + f.path, await S.vault.readBytes(f.path)); done++; if (done % 10 === 0) bkInfo.textContent = done + ' / ' + files.length + ' file'; } }
        await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
        bkInfo.textContent = 'Compressione…';
        download(root + '.zip', await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }));
        bkInfo.textContent = files.length + ' file. Salva lo ZIP su OneDrive: contiene dati personali, non condividerlo.';
        await ST.kv.set('ultimaCopia', new Date().toISOString());
      } catch (e) { toast('Copia non riuscita: ' + e.message, true); bkInfo.textContent = ''; }
      busy(bk, false);
    };
    var lastCopy = await ST.kv.get('ultimaCopia');
    box.appendChild(el('div', { class: 'card' }, [
      el('h3', { text: 'Copia di sicurezza' }),
      el('p', { text: 'Scarica tutto il vault in un solo ZIP, da tenere su OneDrive o su un disco. La cronologia delle versioni resta su GitHub.' + (lastCopy ? ' Ultima copia da questo browser: ' + C.fmtDate(lastCopy) + '.' : '') }),
      el('div', { class: 'row' }, [bk, bkInfo])
    ]));
    box.appendChild(el('div', { class: 'card' }, [
      el('h3', { text: 'Copia locale' }),
      el('p', { text: 'Per aprire più in fretta le conversazioni, Scrinium tiene nel browser una copia del testo già letto. Si può svuotare senza perdere nulla.' }),
      el('button', { class: 'ghost', onclick: async function () { await ST.cache.clear(); S.docs = null; toast('Copia locale svuotata.'); }, text: 'Svuota la copia locale' }),
      mode ? el('button', { class: 'ghost', onclick: async function () { if (!confirm('Scollegare il vault da questo browser? I file non vengono toccati.')) return; await ST.kv.del('modo'); await ST.kv.del('github'); await ST.kv.del('cartella'); await connect(false); show('impostazioni'); }, text: 'Scollega il vault' }) : null
    ]));
  };

  /* ---------- Guida */
  /* La guida è docs/MANUALE.md: ogni «## » è una sezione. Un commento <!-- vista: x --> la collega alla vista x
     (ancora e pulsante «Apri»), <!-- gruppo: Nome --> apre un gruppo nell'indice. Le figure stanno in docs/img/. */
  function parseGuide(md) {
    var parts = md.replace(/\r/g, '').split(/^## /m), intro = parts.shift(), out = [], gruppo = '';
    var gi = /<!--\s*gruppo:\s*(.*?)\s*-->/.exec(intro); if (gi) gruppo = gi[1];
    parts.forEach(function (p) {
      var nl = p.indexOf('\n'), title = p.slice(0, nl).trim(), body = p.slice(nl + 1);
      var v = /<!--\s*vista:\s*([a-z]+)\s*-->/.exec(body), g = /<!--\s*gruppo:\s*(.*?)\s*-->/.exec(body);
      if (g) gruppo = g[1];
      out.push({ titolo: title, id: v ? v[1] : C.slug(title, 40), vista: v ? v[1] : '', gruppo: gruppo, corpo: body.replace(/^.*<!--.*-->.*$\n?/gm, '') });
    });
    return { intro: intro.replace(/^#\s.*$/m, '').replace(/^.*<!--.*-->.*$\n?/gm, '').trim(), sezioni: out };
  }
  RENDER.guida = async function (box) {
    var r = await fetch('docs/MANUALE.md', { cache: 'no-cache' });
    var G = parseGuide(await r.text());
    var dims = {};
    try { (await (await fetch('docs/img/dimensioni.txt', { cache: 'no-cache' })).text()).split('\n').forEach(function (l) { var m = l.split(' '); if (m.length === 3) dims[m[0]] = m; }); } catch (e) { /* niente: le figure si caricano comunque */ }
    box.appendChild(head('Guida', 'Come si usa Scrinium, sezione per sezione. Ogni vista ha in alto il collegamento alla sua parte della guida.'));
    var q = el('input', { type: 'search', placeholder: 'Cerca nella guida', 'aria-label': 'Cerca nella guida' });
    var ol = el('ol'), toc = el('nav', { class: 'toc', 'aria-label': 'Indice della guida' }, [q, ol]);
    var guide = el('div', { class: 'guide md' });
    if (G.intro) guide.appendChild(el('section', { id: 'g-intro', html: C.mdToHtml(G.intro).replace(/src="img\//g, 'src="docs/img/') }));
    var links = {}, secs = [], lastGroup = null;
    G.sezioni.forEach(function (x) {
      if (x.gruppo !== lastGroup) { ol.appendChild(el('li', { class: 'toc-group', text: x.gruppo })); lastGroup = x.gruppo; }
      var a = el('a', { href: '#guida', text: x.titolo });
      a.onclick = function (e) { e.preventDefault(); sec.scrollIntoView({ block: 'start' }); };
      ol.appendChild(el('li', null, a)); links[x.id] = a;
      var html = C.mdToHtml(x.corpo).replace(/src="img\//g, 'src="docs/img/');
      var sec = el('section', { id: 'g-' + x.id }, [el('h2', { text: x.titolo })]);
      if (x.vista && RENDER[x.vista] && x.vista !== 'guida') sec.appendChild(el('p', { class: 'gopen' }, el('button', { class: 'small', onclick: function () { show(x.vista); }, text: 'Apri ' + x.titolo })));
      var div = el('div', { html: html });
      div.querySelectorAll('blockquote').forEach(function (b) { var n = el('div', { class: 'note' + (/^\s*<strong>Attenzione/.test(b.innerHTML) ? ' attenzione' : ''), html: b.innerHTML }); b.replaceWith(n); });
      while (div.firstChild) sec.appendChild(div.firstChild);
      guide.appendChild(sec); secs.push({ x: x, sec: sec, text: C.normalize(x.titolo + ' ' + x.corpo) });
    });
    guide.querySelectorAll('figure img').forEach(function (img) {
      var dm = dims[img.getAttribute('src').split('/').pop()];
      if (dm) { img.setAttribute('width', dm[1]); img.setAttribute('height', dm[2]); }
      img.title = 'Ingrandisci';
      img.onclick = function () { var d = clear($('#dlg-body')); $('#dlg').classList.add('zoom'); d.appendChild(el('img', { src: img.src, alt: img.alt })); $('#dlg').showModal(); };
    });
    var empty = el('p', { class: 'guide-empty', hidden: true, text: 'Nessuna sezione contiene queste parole.' });
    guide.appendChild(empty);
    q.oninput = function () {
      var words = C.normalize(q.value).split(/\s+/).filter(Boolean), n = 0;
      secs.forEach(function (s) { var hit = words.every(function (w) { return s.text.indexOf(w) >= 0; }); s.sec.hidden = !hit; links[s.x.id].parentNode.hidden = !hit; if (hit) n++; });
      empty.hidden = n > 0;
      ol.querySelectorAll('.toc-group').forEach(function (g) { var nx = g.nextElementSibling, any = false; while (nx && !nx.classList.contains('toc-group')) { if (!nx.hidden) any = true; nx = nx.nextElementSibling; } g.hidden = !any; });
    };
    box.appendChild(el('div', { class: 'guide-wrap' }, [toc, guide]));
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (ents) {
        ents.forEach(function (e) { if (e.isIntersecting) { Object.keys(links).forEach(function (k) { links[k].classList.toggle('on', 'g-' + k === e.target.id); }); } });
      }, { root: $('#main'), rootMargin: '0px 0px -75% 0px' });
      secs.forEach(function (s) { io.observe(s.sec); });
    }
    var anchor = S.guidaAncora; S.guidaAncora = null;
    if (anchor && $('#g-' + anchor)) setTimeout(function () { $('#g-' + anchor).scrollIntoView({ block: 'start' }); }, 30);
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
      el('p', null, el('a', { href: 'https://github.com/PBenanti/scrinium', target: '_blank', rel: 'noopener', text: 'github.com/PBenanti/scrinium' })),
      (function () {
        var b = el('button', { text: 'Controlla aggiornamenti' });
        b.onclick = function () {
          if (!REG) { toast('Il controllo funziona solo nell\'app pubblicata (https).', true); return; }
          busy(b, true, 'Controllo…');
          checkUpdate(true).then(function (nuova) {
            busy(b, false);
            if (nuova) { $('#aggiorna').hidden = false; toast('C\'è una versione nuova: premi «Versione nuova: ricarica».'); }
            else toast('Hai già l\'ultima versione (' + C.VERSION + ').');
          });
        };
        return b;
      })()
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
  $('#dlg').addEventListener('close', function () { $('#dlg').classList.remove('zoom'); });
  $('#cerca-rapida').onsubmit = function (e) { e.preventDefault(); var i = $('#cerca-rapida input'); S.cercaQuery = i.value; i.value = ''; show('cerca'); };
  $('#info').textContent = 'Scrinium ' + C.VERSION;
  $('#info').onclick = about;
  document.querySelectorAll('[data-view]').forEach(function (b) { b.onclick = function () { show(b.dataset.view); }; });
  document.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { show(b.dataset.go); }; });
  $('#stato-vault').onclick = function () { if (!S.vault) connect(true).then(function () { show(S.view); }); };

  /* Aggiornamenti: all'apertura, quando si torna sulla finestra (al più ogni 10 minuti), ogni mezz'ora e a richiesta. */
  var REG = null, lastCheck = 0;
  function checkUpdate(force) {
    if (!REG || (!force && Date.now() - lastCheck < 10 * 60 * 1000)) return Promise.resolve(false);
    lastCheck = Date.now();
    return REG.update().then(function () { return !!(REG.installing || REG.waiting); }, function () { return false; });
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      REG = reg;
      if (reg.waiting && navigator.serviceWorker.controller) $('#aggiorna').hidden = false;
      reg.addEventListener('updatefound', function () {
        var w = reg.installing;
        w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) $('#aggiorna').hidden = false; });
      });
      checkUpdate(true);
      setInterval(function () { checkUpdate(true); }, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') checkUpdate(false); });
    }).catch(function () { /* niente */ });
  }

  window.Scrinium = { S: S, show: show, connect: connect, RENDER: RENDER,
    ui: { el: el, clear: clear, toast: toast, copy: copy, download: download, head: head, badge: badge, needVault: needVault, busy: busy, clone: clone, write: write, skillTexts: skillTexts, skillZip: skillZip, routineButton: routineButton, promptBox: promptBox } };
  var start = (location.hash || '').slice(1);
  connect(false).then(function () { show(RENDER[start] ? start : 'quadro'); });
})();
