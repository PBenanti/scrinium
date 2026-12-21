/* Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Scrinium — fase 5: ricerca unica, cronologia dei progetti, officina delle skill, piano di uscita. */
(function () {
  'use strict';
  var C = window.ScriniumCore, ST = window.ScriniumStore, SC = window.Scrinium;
  if (!SC) return;
  var S = SC.S, U = SC.ui, el = U.el, clear = U.clear, toast = U.toast;

  /* ---------- Ricerca unica */
  var INDEX = null, INDEX_KEY = '';
  async function buildIndex(progress) {
    var all = (await S.vault.list('')).filter(function (f) { return C.vaultKind(f.path); });
    var key = S.vault.label + '|' + all.length + '|' + (S.ledger.aggiornato || '');
    if (INDEX && INDEX_KEY === key) return INDEX;
    var docs = [], queue = all.slice(), done = 0;
    async function worker() {
      while (queue.length) {
        var f = queue.shift(), ck = 'tutto|' + S.vault.label + '|' + f.path;
        var hit = await ST.cache.get(ck), text;
        if (hit && hit.sig === f.sig) text = hit.text;
        else {
          try {
            if (/\.docx$/i.test(f.path)) text = await C.docxText(window.JSZip, await S.vault.readBytes(f.path));
            else {
              text = (await S.vault.readText(f.path)) || '';
              if (/\.html?$/i.test(f.path)) text = C.htmlText(text);
            }
          } catch (e) { text = ''; }
          await ST.cache.set(ck, { sig: f.sig, text: text });
        }
        var kind = C.vaultKind(f.path);
        var fm = C.parseFrontmatter(text);
        docs.push({ key: f.path, kind: kind.tipo, title: C.vaultTitle(f.path, text), raw: fm.body, text: fm.body.replace(/^#{1,6}\s+/gm, '').replace(/\*\*|__/g, '').replace(/^\s*[-*]\s+/gm, ''), date: fm.fields.aggiornata || fm.fields.data || fm.fields.aggiornato || '' });
        done++;
        if (progress && done % 25 === 0) progress(done, all.length);
      }
    }
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    INDEX = docs; INDEX_KEY = key;
    return docs;
  }

  SC.RENDER.cerca = function (box) {
    box.appendChild(U.head('Cerca', 'Una sola ricerca in conversazioni, sintesi, progetti, memoria, skill, libreria, documenti e verbali.'));
    if (U.needVault(box)) return;
    var q = el('input', { type: 'search', class: 'search', placeholder: 'Parole, oppure «frase esatta»', autofocus: true });
    var info = el('p', { class: 'muted' });
    var res = el('div', { class: 'list' }), reader = el('article', { class: 'reader', hidden: true });
    box.appendChild(el('div', { class: 'toolbar' }, [q]));
    box.appendChild(info);
    box.appendChild(el('div', { class: 'split' }, [res, reader]));
    function open(d, b) {
      res.querySelectorAll('.item.sel').forEach(function (x) { x.classList.remove('sel'); }); b.classList.add('sel');
      reader.hidden = false; clear(reader);
      var actions = [el('span', { class: 'muted small-t', text: d.key })];
      if (d.kind === 'skill') actions.push(el('button', { class: 'small ghost', onclick: function () { ST.kv.set('officina.skill', 'skill:' + d.key.split('/')[1]); SC.show('officina'); }, text: 'Apri nell\'Officina' }));
      reader.appendChild(el('div', { class: 'row between' }, actions));
      if (!/^\s*#\s/.test(d.raw)) reader.appendChild(el('h3', { text: d.title }));
      reader.appendChild(/\.docx$|\.html?$/i.test(d.key) ? el('pre', { class: 'pre tall', text: d.raw }) : el('div', { class: 'md', html: C.mdToHtml(d.raw) }));
    }
    var timer;
    async function run() {
      var text = q.value.trim();
      clear(res);
      if (!text) { info.textContent = ''; return; }
      if (!INDEX) info.textContent = 'Preparazione dell\'indice…';
      var docs = await buildIndex(function (a, b) { info.textContent = 'Preparazione dell\'indice: ' + a + ' / ' + b; });
      var r = C.search(docs, text);
      var groups = C.groupResults(r.results);
      info.textContent = r.results.length ? r.results.length + ' risultati in ' + groups.length + ' gruppi' : 'Nessun risultato.';
      groups.forEach(function (g) {
        res.appendChild(el('h3', { text: g.etichetta + ' (' + g.risultati.length + ')' }));
        var shown = 0;
        function more(n) {
          g.risultati.slice(shown, shown + n).forEach(function (x) {
            var b = el('button', { class: 'item' }, [el('span', { class: 'it-title', text: x.doc.title }), x.doc.date ? el('span', { class: 'it-meta', text: C.fmtDate(x.doc.date) }) : null,
              x.snip ? el('span', { class: 'it-snip' }, [x.snip.before, el('mark', { text: x.snip.match }), x.snip.after]) : null]);
            b.onclick = function () { open(x.doc, b); };
            res.insertBefore(b, btn);
          });
          shown += n;
          if (shown >= g.risultati.length) btn.remove(); else btn.textContent = 'Altri ' + (g.risultati.length - shown);
        }
        var btn = el('button', { class: 'small ghost', text: '' });
        btn.onclick = function () { more(20); };
        res.appendChild(btn);
        more(8);
      });
    }
    q.oninput = function () { clearTimeout(timer); timer = setTimeout(run, 250); };
    if (S.cercaQuery) { q.value = S.cercaQuery; S.cercaQuery = ''; run(); }
  };

  /* ---------- Cronologia dalle sintesi settimanali */
  async function allEntries() {
    var files = await SC.bench.readAll('chats/digests/');
    var out = [];
    files.forEach(function (f) { out = out.concat(C.parseDigest(f.text, f.path.split('/').pop())); });
    // la stessa conversazione può comparire in più settimane: si tiene la voce più recente
    var byKey = {};
    out.forEach(function (e) { var k = e.link || e.titolo; if (!byKey[k] || String(e.settimana) > String(byKey[k].settimana)) byKey[k] = e; });
    return Object.keys(byKey).map(function (k) { return byKey[k]; }).sort(function (a, b) { return String(a.data).localeCompare(String(b.data)); });
  }
  function drawTimeline(box, entries, title) {
    if (!entries.length) { box.appendChild(el('p', { class: 'muted', text: 'Nessuna voce nelle sintesi settimanali. Le sintesi arrivano con la raccolta; una conversazione entra nella cronologia di un progetto quando la sintesi ne indica il nome o quando l\'esportazione la collega al progetto.' })); return; }
    var open = entries.filter(function (e) { return e.aperte; }).slice(-1)[0];
    box.appendChild(el('div', { class: 'row' }, [el('button', { class: 'small ghost', onclick: function () { U.download('Cronologia - ' + C.fileName(title) + '.md', new Blob([C.timelineMd(title, entries)], { type: 'text/markdown' })); }, text: 'Scarica in Markdown' }), el('span', { class: 'muted', text: entries.length + ' voci' })]));
    if (open) box.appendChild(el('div', { class: 'card warn' }, [el('h3', { text: 'Ultime questioni aperte' }), el('p', { class: 'muted small-t', text: C.fmtDate(open.data) + ' · ' + open.titolo }), el('p', { text: open.aperte })]));
    var ol = el('ol', { class: 'timeline' });
    entries.slice().reverse().forEach(function (e) {
      ol.appendChild(el('li', null, [
        el('div', { class: 'tl-date', text: e.data ? C.fmtDate(e.data) : e.settimana }),
        el('div', { class: 'tl-body' }, [
          el('strong', { text: e.titolo }), e.progetto ? el('span', { class: 'muted small-t', text: ' · ' + e.progetto }) : null,
          e.decisioni ? el('p', null, [el('b', { text: 'Decisioni. ' }), e.decisioni]) : null,
          e.testi ? el('p', null, [el('b', { text: 'Testi prodotti. ' }), e.testi]) : null,
          e.aperte ? el('p', null, [el('b', { text: 'Questioni aperte. ' }), e.aperte]) : null,
          e.link ? el('a', { href: e.link, target: '_blank', rel: 'noopener', class: 'small-t', text: 'conversazione (account d\'ateneo)' }) : null
        ])
      ]));
    });
    box.appendChild(ol);
  }
  SC.timelineInto = async function (pane, project) {
    pane.appendChild(el('p', { class: 'muted', text: 'Lettura delle sintesi…' }));
    var entries = C.projectTimeline(await allEntries(), project, S.chatIndex);
    clear(pane);
    drawTimeline(pane, entries, project.name);
  };
  SC.RENDER.cronologia = async function (box) {
    box.appendChild(U.head('Cronologia', 'Decisioni, testi prodotti e questioni aperte, dalle sintesi settimanali: per riprendere un lavoro dopo settimane.'));
    if (U.needVault(box)) return;
    var all = await allEntries();
    var projNames = {};
    all.forEach(function (e) { if (e.progetto) projNames[e.progetto] = 1; });
    S.projIndex.forEach(function (p) { projNames[p.name] = 1; });
    var sel = el('select', null, [el('option', { value: '', text: 'Tutte le conversazioni' }), el('option', { value: '__none', text: 'Senza progetto' })].concat(Object.keys(projNames).sort().map(function (n) { return el('option', { value: n, text: n }); })));
    var q = el('input', { type: 'search', class: 'search', placeholder: 'Filtra per parola' });
    var out = el('div');
    box.appendChild(el('div', { class: 'toolbar' }, [sel, q]));
    box.appendChild(out);
    function draw() {
      var list = all;
      if (sel.value === '__none') list = list.filter(function (e) { return !e.progetto; });
      else if (sel.value) {
        var p = S.projIndex.filter(function (x) { return x.name === sel.value; })[0] || { uuid: '', name: sel.value };
        list = C.projectTimeline(list, p, S.chatIndex);
      }
      if (q.value.trim()) { var docs = list.map(function (e) { return { key: e.link + e.titolo, title: e.titolo, text: [e.decisioni, e.testi, e.aperte].join('\n'), e: e }; }); list = C.search(docs, q.value).results.map(function (r) { return r.doc.e; }).sort(function (a, b) { return String(a.data).localeCompare(String(b.data)); }); }
      clear(out); drawTimeline(out, list, sel.value && sel.value !== '__none' ? sel.value : 'tutte le conversazioni');
    }
    sel.onchange = draw; q.oninput = draw;
    draw();
  };

  /* ---------- Officina delle skill */
  function isText(p) { return /\.(md|txt|json|ya?ml|csv|py|js|sh|html?|xml|toml|ini)$/i.test(p) || !/\.[a-z0-9]{1,5}$/i.test(p); }
  function diffView(a, b, labelA, labelB) {
    var sets = C.diffFileSets(a, b);
    var box = el('div', { class: 'card' }, [el('h3', { text: 'Confronto: ' + labelA + ' → ' + labelB })]);
    var changed = sets.filter(function (x) { return x.stato !== 'uguale'; });
    if (!changed.length) { box.appendChild(el('p', { class: 'muted', text: 'Le due versioni sono identiche.' })); return box; }
    box.appendChild(el('p', { class: 'muted', text: changed.length + ' file diversi su ' + sets.length + ': ' + changed.map(function (x) { return x.path + ' (' + x.stato + ')'; }).join(', ') }));
    changed.forEach(function (x) {
      var d = C.diffHunks(C.diffLines(x.a || '', x.b || ''), 3);
      var sec = el('details', { class: 'diff', open: changed.length <= 3 }, [el('summary', null, [el('code', { text: x.path }), el('span', { class: 'muted small-t', text: '  +' + d.aggiunte + ' −' + d.tolte })])]);
      d.hunks.forEach(function (h) {
        var pre = el('div', { class: 'hunk' });
        h.forEach(function (r) { pre.appendChild(el('div', { class: 'dl ' + (r.op === '+' ? 'add' : r.op === '-' ? 'del' : 'ctx') }, [el('span', { class: 'ln', text: r.op === '+' ? '' : String(r.a || '') }), el('span', { class: 'ln', text: r.op === '-' ? '' : String(r.b || '') }), el('span', { class: 'tx', text: (r.op === ' ' ? '  ' : r.op + ' ') + r.testo })])); });
        sec.appendChild(pre);
      });
      box.appendChild(sec);
    });
    return box;
  }
  async function filesFromUpload(file) {
    if (/\.(zip|skill)$/i.test(file.name)) {
      var entries = await C.readZip(window.JSZip, new Uint8Array(await file.arrayBuffer()));
      var sk = C.findSkills(entries)[0];
      if (!sk) throw new Error('Nello ZIP non c\'è una skill (manca SKILL.md).');
      return sk.files.map(function (f) { return { path: f.path, data: f.data, text: isText(f.path) ? C.decode(f.data) : '' }; });
    }
    var buf = new Uint8Array(await file.arrayBuffer());
    return [{ path: /^skill\.md$/i.test(file.name) ? 'SKILL.md' : file.name, data: buf, text: C.decode(buf) }];
  }

  SC.RENDER.officina = async function (box) {
    box.appendChild(U.head('Officina delle skill', 'Modifica una skill, provala sul banco di prova, confronta le versioni riga per riga e salva la nuova versione per entrambi gli account.'));
    if (U.needVault(box)) return;
    var list = Object.keys(S.ledger.items).filter(function (k) { return k.indexOf('skill:') === 0 && !S.ledger.items[k].escluso; }).map(function (k) { return S.ledger.items[k]; }).sort(function (a, b) { return a.titolo.localeCompare(b.titolo); });
    if (!list.length) { box.appendChild(el('p', { class: 'muted', text: 'Nessuna skill nel vault.' })); return; }
    var pick = el('select', null, list.map(function (it) { return el('option', { value: it.id, text: it.titolo + (it.stato === 'divergente' ? ' · divergente' : it.ateneoIndietro ? ' · da caricare nell\'ateneo' : '') }); }));
    var last = await ST.kv.get('officina.skill');
    if (last && S.ledger.items[last]) pick.value = last;
    var area = el('div');
    box.appendChild(el('div', { class: 'row' }, [el('strong', { text: 'Skill' }), pick]));
    box.appendChild(area);
    pick.onchange = function () { ST.kv.set('officina.skill', pick.value); load(); };
    load();

    async function load() {
      var it = S.ledger.items[pick.value];
      clear(area).appendChild(el('p', { class: 'muted', text: 'Lettura della skill…' }));
      var vault = [];
      for (var i = 0; i < it.files.length; i++) {
        var p = it.files[i], bytes = await S.vault.readBytes(it.dir + '/' + p);
        vault.push({ path: p, data: bytes, text: isText(p) && bytes ? C.decode(bytes) : '' });
      }
      var key = 'officina:' + it.id;
      var saved = await ST.kv.get(key);
      var draft = {};
      vault.forEach(function (f) { draft[f.path] = f.text; });
      if (saved && saved.files) Object.keys(saved.files).forEach(function (p) { draft[p] = saved.files[p]; });
      var stale = saved && saved.base && saved.base !== it.hashHarvest;
      var uploaded = null, current = 'SKILL.md';
      clear(area);
      if (it.stato === 'divergente') area.appendChild(el('div', { class: 'card warn' }, [el('h3', { text: 'Versione diversa nell\'account personale' }), el('p', { text: 'Nell\'account personale questa skill è diversa dal vault. Scarica la sua versione da claude.ai (account personale › la skill › … › Download), caricala qui con «Carica una versione» e confrontala; poi scegli quale tenere.' })]));
      if (it.ateneoIndietro) area.appendChild(el('div', { class: 'card warn' }, el('p', { text: 'Nel vault c\'è una versione più recente di quella installata nell\'account d\'ateneo: scarica lo ZIP qui sotto e caricalo anche lì.' })));
      if (stale) area.appendChild(el('div', { class: 'card warn' }, el('p', { text: 'Questa bozza parte da una versione della skill che nel frattempo è cambiata nel vault: confrontala con la versione del vault prima di salvarla.' })));

      var files = el('div', { class: 'list files' });
      var ed = el('textarea', { class: 'code', spellcheck: 'false', rows: '28' });
      var title = el('div', { class: 'row between' });
      function dirty(p) { var v = vault.filter(function (f) { return f.path === p; })[0]; return !v || v.text !== draft[p]; }
      function drawFiles() {
        clear(files);
        Object.keys(draft).sort(function (a, b) { return a === 'SKILL.md' ? -1 : b === 'SKILL.md' ? 1 : a.localeCompare(b); }).forEach(function (p) {
          var bin = !isText(p);
          var b = el('button', { class: 'item' + (p === current ? ' sel' : '') }, [el('span', { class: 'it-title', text: p + (dirty(p) && !bin ? ' •' : '') }), bin ? el('span', { class: 'it-meta', text: 'file non di testo' }) : null]);
          b.onclick = function () { if (bin) return; current = p; drawFiles(); openFile(); };
          files.appendChild(b);
        });
        var np = el('button', { class: 'small ghost', text: 'Nuovo file' });
        np.onclick = function () { var n = prompt('Percorso del nuovo file (per esempio references/esempi.md):'); if (!n) return; n = n.replace(/^\/+/, ''); if (draft[n] !== undefined) return; draft[n] = ''; current = n; persist(); drawFiles(); openFile(); };
        files.appendChild(np);
      }
      function openFile() { ed.value = draft[current] || ''; clear(title).appendChild(el('code', { text: current })); title.appendChild(el('span', { class: 'muted small-t', text: dirty(current) ? 'modificato' : 'come nel vault' })); }
      var pt;
      function persist() { ST.kv.set(key, { base: it.hashHarvest, files: draft }); }
      ed.oninput = function () { draft[current] = ed.value; clearTimeout(pt); pt = setTimeout(function () { persist(); drawFiles(); title.lastChild.textContent = dirty(current) ? 'modificato' : 'come nel vault'; }, 400); };
      area.appendChild(el('div', { class: 'officina' }, [files, el('div', null, [title, ed])]));
      drawFiles(); openFile();

      function draftFiles() {
        return Object.keys(draft).map(function (p) {
          var v = vault.filter(function (f) { return f.path === p; })[0];
          if (!isText(p)) return { path: p, data: v ? v.data : new Uint8Array(0), text: '' };
          return { path: p, data: draft[p], text: draft[p] };
        });
      }
      var changed = function () { return Object.keys(draft).some(dirty); };

      // azioni
      var bench = el('button', { text: 'Prova la bozza sul banco' });
      bench.onclick = async function () {
        var cases = await SC.bench.readCases(it);
        if (!cases.length) { toast('Questa skill non ha casi di prova: aggiungili nel Banco di prova.', true); return; }
        U.busy(bench, true, 'Esecuzione…');
        try {
          var df = draftFiles();
          var h = await C.hashFiles(df.map(function (f) { return { path: f.path, data: f.data }; }));
          var writes = await SC.bench.runBench(it, cases, { files: df.map(function (f) { return { path: f.path, text: f.text }; }), versione: 'bozza' + h.slice(0, 7), onStep: function (i, n) { bench.textContent = 'Caso ' + (i + 1) + ' di ' + n + '…'; } });
          await U.write(writes, 'Scrinium: banco di prova della bozza di ' + it.titolo);
          toast('Esiti della bozza salvati: confrontali nel Banco di prova (versione «bozza…»).');
        } catch (e) { toast(e.message, true); }
        U.busy(bench, false);
      };
      var up = el('input', { type: 'file', accept: '.zip,.skill,.md,.txt', hidden: true });
      up.onchange = async function () { try { uploaded = { nome: up.files[0].name, files: await filesFromUpload(up.files[0]) }; toast('Versione caricata: ' + uploaded.nome + '. Ora puoi confrontarla.'); drawCompare(); } catch (e) { toast(e.message, true); } up.value = ''; };
      var save = el('button', { class: 'primary', text: 'Salva come nuova versione' });
      save.onclick = async function () {
        if (!changed()) { toast('Nessuna modifica rispetto al vault.'); return; }
        if (!confirm('Salvare nel vault la nuova versione di «' + it.titolo + '»? Andrà poi caricata in entrambi gli account.')) return;
        await saveVersion(draftFiles(), 'officina', save);
        await ST.kv.del(key);
      };
      var reset = el('button', { class: 'ghost', text: 'Scarta le modifiche' });
      reset.onclick = async function () { if (!confirm('Scartare tutte le modifiche della bozza?')) return; await ST.kv.del(key); load(); };
      var dl = el('button', { class: 'ghost', text: 'Scarica lo ZIP del vault' });
      dl.onclick = async function () { U.download(it.dir.split('/').pop() + '.zip', await U.skillZip(S.ledger.items[it.id])); };
      area.appendChild(el('div', { class: 'row' }, [save, bench, el('button', { class: 'ghost', onclick: function () { up.click(); }, text: 'Carica una versione' }), up, dl, reset]));

      async function saveVersion(df, origin, btn) {
        U.busy(btn, true, 'Salvataggio…');
        try {
          var main = df.filter(function (f) { return f.path.toLowerCase() === 'skill.md'; })[0];
          var fm = C.parseFrontmatter(main ? main.text || C.decode(main.data) : '').fields;
          var sk = { name: fm.name || it.titolo, folder: it.dir.split('/').pop(), description: fm.description || it.descrizione || '', files: df.map(function (f) { return { path: f.path, data: typeof f.data === 'string' ? new TextEncoder().encode(f.data) : f.data }; }), source: origin };
          var plan = await C.planSkillImport([sk], U.clone(S.ledger), { source: origin });
          if (!plan.writes.length) { toast('Questa versione è già nel vault.'); U.busy(btn, false); return; }
          await U.write(plan.writes, 'Scrinium: ' + it.titolo + ', nuova versione (' + origin + ')');
          S.ledger = plan.ledger;
          toast('Nuova versione salvata. Scarica lo ZIP e caricalo in entrambi gli account; nell\'account personale lo porta anche il ripristino.');
          load();
        } catch (e) { U.busy(btn, false); toast(e.message, true); }
      }

      // confronto
      var cmp = el('div');
      area.appendChild(cmp);
      var hist = [];
      if (S.vault.history) { try { hist = await S.vault.history(it.dir, 15); } catch (e) { hist = []; } }
      function drawCompare() {
        var opts = [['vault', 'Vault (attuale)'], ['bozza', 'Bozza']];
        if (uploaded) opts.push(['file', 'Caricata: ' + uploaded.nome]);
        hist.forEach(function (h) { opts.push(['git:' + h.sha, C.fmtDate(h.data) + ' · ' + h.messaggio.slice(0, 60)]); });
        var a = el('select', null, opts.map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
        var b = el('select', null, opts.map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
        a.value = uploaded ? 'vault' : (hist[1] ? 'git:' + hist[1].sha : 'vault'); b.value = uploaded ? 'file' : 'bozza';
        var go = el('button', { text: 'Confronta' }), outv = el('div');
        go.onclick = async function () {
          U.busy(go, true, 'Confronto…');
          try {
            var A = await source(a.value), B = await source(b.value);
            clear(outv).appendChild(diffView(A, B, a.options[a.selectedIndex].text, b.options[b.selectedIndex].text));
            if (b.value === 'file' || a.value === 'file') {
              var keep = el('button', { class: 'ghost', text: 'Tieni la versione caricata' });
              keep.onclick = function () { if (confirm('Salvare nel vault la versione caricata come versione corrente di «' + it.titolo + '»?')) saveVersion(uploaded.files, 'versione caricata (' + uploaded.nome + ')', keep); };
              outv.appendChild(el('div', { class: 'row' }, [keep, el('span', { class: 'muted small-t', text: 'Se tieni quella del vault non serve fare nulla qui: il ripristino la porterà nell\'account personale.' })]));
            }
          } catch (e) { toast(e.message, true); }
          U.busy(go, false);
        };
        clear(cmp).appendChild(el('div', { class: 'card' }, [el('h3', { text: 'Confronta due versioni' }), el('div', { class: 'row' }, [a, el('span', { text: '→' }), b, go]),
          !S.vault.history ? el('p', { class: 'muted small-t', text: 'Le versioni precedenti si leggono dalla cronologia di GitHub: con il vault in una cartella sono disponibili solo vault, bozza e versione caricata.' }) : null, outv]));
      }
      async function source(v) {
        if (v === 'vault') return vault.map(function (f) { return { path: f.path, text: f.text }; });
        if (v === 'bozza') return draftFiles().map(function (f) { return { path: f.path, text: f.text }; });
        if (v === 'file') return uploaded.files.map(function (f) { return { path: f.path, text: f.text }; });
        var sha = v.slice(4), pre = it.dir + '/';
        var fl = await S.vault.filesAt(sha, pre), out = [];
        for (var i = 0; i < fl.length; i++) {
          var p = fl[i].path.slice(pre.length);
          if (p === '.scrinium.json') continue;
          out.push({ path: p, text: isText(p) ? C.decode(await S.vault.readBlob(fl[i].sha)) : '' });
        }
        return out;
      }
      drawCompare();
    }
  };

  /* ---------- Piano di uscita */
  var EXIT_PROMPTS = {
    raccolta: 'Esegui la raccolta finale di Scrinium con la skill scrinium-raccolta, in modalità finale: tutto, senza limiti di artifact; se non finisci, dimmi che cosa resta e ripartiamo.',
    progetto: 'Raccogli questo progetto per Scrinium con la skill scrinium-raccolta, in modalità progetto: istruzioni e file di conoscenza.',
    ripristino: 'Ripristina da Scrinium con la skill scrinium-ripristino: mostrami prima il piano, poi procedi.'
  };
  SC.RENDER.uscita = async function (box) {
    box.appendChild(U.head('Piano di uscita', 'Se l\'account d\'ateneo finisce: una procedura per portare via tutto e un resoconto di che cosa manca ancora.'));
    if (U.needVault(box)) return;
    var rep = C.exitReport(S.ledger, S.projIndex);
    var st = (await ST.kv.get('uscita')) || {};
    var warns = C.routineWarnings(S.ledger, C.ROUTINE_MIN);
    var steps = [
      ['skill', 'Skill aggiornate', warns.length ? 'Ricarica: ' + warns.map(function (w) { return w.skill; }).join(', ') + '.' : 'Le due skill sono alla versione dell\'app.', null],
      ['raccolta', 'Raccolta finale nell\'account d\'ateneo', 'In una conversazione dell\'account d\'ateneo:', EXIT_PROMPTS.raccolta],
      ['progetti', 'Raccolta di ogni progetto', 'In una conversazione dentro ciascun progetto dell\'account d\'ateneo' + (S.projIndex.length ? ' (' + S.projIndex.map(function (p) { return p.name; }).join(', ') + ')' : '') + ':', EXIT_PROMPTS.progetto],
      ['export', 'Esportazione finale', 'Settings › Privacy › «Export data»; trascina in Importa l\'indice e poi tutti i file.', null],
      ['ripristino', 'Ripristino finale nell\'account personale', 'In una conversazione dell\'account personale:', EXIT_PROMPTS.ripristino],
      ['copia', 'Copia di sicurezza', 'Impostazioni › «Scarica il vault in ZIP», e salvalo su OneDrive.', null]
    ];
    var card = el('div', { class: 'card' }, [el('h3', { text: 'Procedura' })]);
    var ol = el('ol', { class: 'steps' });
    steps.forEach(function (s) {
      var cb = el('input', { type: 'checkbox' }); cb.checked = !!st[s[0]];
      cb.onchange = function () { st[s[0]] = cb.checked ? new Date().toISOString() : false; ST.kv.set('uscita', st); li.classList.toggle('done', cb.checked); };
      var li = el('li', { class: st[s[0]] ? 'done' : '' }, [el('div', { class: 'row between' }, [el('strong', { text: s[1] }), el('label', { class: 'check small' }, [cb, ' fatto'])]), el('p', { text: s[2] }), s[3] ? U.promptBox(['', s[3]]) : null]);
      ol.appendChild(li);
    });
    card.appendChild(ol);
    var head2 = el('div', { class: 'card ' + (rep.pronto ? '' : 'warn') }, [
      el('h3', { text: rep.pronto ? 'Tutto è nel vault e nell\'account personale' : 'Mancano ancora ' + rep.voci.filter(function (v) { return !v.ok; }).length + ' punti' }),
      el('button', { class: 'small ghost', onclick: function () { U.download('Piano di uscita - resoconto.md', new Blob([C.exitReportMd(rep)], { type: 'text/markdown' })); }, text: 'Scarica il resoconto' })
    ]);
    var tbl = el('div', { class: 'card' });
    rep.voci.forEach(function (v) {
      var d = el('details', { class: 'exit', open: !v.ok && v.dettagli.length <= 8 }, [el('summary', null, [el('span', { class: v.ok ? 'ok-t' : 'ko-t', text: v.ok ? '✓ ' : '✗ ' }), v.titolo, v.dettagli.length && !v.ok ? el('span', { class: 'muted small-t', text: ' (' + v.dettagli.length + ')' }) : null])]);
      if (v.dettagli.length) d.appendChild(el('ul', { class: 'plain' }, v.dettagli.map(function (x) { return el('li', { text: x }); })));
      if (!v.ok && v.consiglio) d.appendChild(el('p', { class: 'muted small-t', text: v.consiglio }));
      tbl.appendChild(d);
    });
    box.appendChild(head2);
    box.appendChild(tbl);
    box.appendChild(card);
  };
})();
