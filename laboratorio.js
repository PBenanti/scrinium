/* Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Scrinium — fase 4: banco di prova delle skill, libreria di prompt e istruzioni, ponte con Obsidian (e Socius). */
(function () {
  'use strict';
  var C = window.ScriniumCore, ST = window.ScriniumStore, SC = window.Scrinium;
  if (!SC) return;
  var S = SC.S, U = SC.ui, el = U.el, clear = U.clear, toast = U.toast;

  function skills() {
    return Object.keys(S.ledger.items).filter(function (k) { return k.indexOf('skill:') === 0 && !S.ledger.items[k].escluso; })
      .map(function (k) { return S.ledger.items[k]; }).sort(function (a, b) { return a.titolo.localeCompare(b.titolo); });
  }
  async function readAll(prefix, re) {
    var files = (await S.vault.list(prefix)).filter(function (f) { return (re || /\.md$/).test(f.path); });
    var out = [];
    for (var i = 0; i < files.length; i++) out.push({ path: files[i].path, text: (await S.vault.readText(files[i].path)) || '' });
    return out;
  }

  /* ---------- motori: LM Studio sul PC, oppure l'API di Anthropic */
  var DEF = { motore: 'lmstudio', lmstudio: { base: 'http://localhost:1234/v1', modello: '' }, anthropic: { chiave: '', modello: 'claude-sonnet-5-5' } };
  async function engines() { var e = await ST.kv.get('motori'); return Object.assign({}, DEF, e || {}, { lmstudio: Object.assign({}, DEF.lmstudio, (e || {}).lmstudio), anthropic: Object.assign({}, DEF.anthropic, (e || {}).anthropic) }); }

  async function lmModels(base) {
    var r = await fetch(base.replace(/\/+$/, '') + '/models');
    if (!r.ok) throw new Error('LM Studio ha risposto ' + r.status);
    return ((await r.json()).data || []).map(function (m) { return m.id; });
  }

  async function runEngine(cfg, system, user) {
    var t0 = Date.now(), text;
    if (cfg.motore === 'lmstudio') {
      var r;
      try {
        r = await fetch(cfg.lmstudio.base.replace(/\/+$/, '') + '/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: cfg.lmstudio.modello || undefined, temperature: 0.3, stream: false, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] })
        });
      } catch (e) { throw new Error('LM Studio non risponde: avvia il server locale (Developer › Start Server) e attiva «Enable CORS».'); }
      if (!r.ok) throw new Error('LM Studio: ' + r.status + ' ' + (await r.text()).slice(0, 200));
      var j = await r.json();
      text = j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : '';
    } else {
      if (!cfg.anthropic.chiave) throw new Error('Manca la chiave API di Anthropic.');
      var ra = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': cfg.anthropic.chiave, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: cfg.anthropic.modello, max_tokens: 8192, system: system, messages: [{ role: 'user', content: user }] })
      });
      var ja = await ra.json();
      if (!ra.ok) throw new Error('API di Anthropic: ' + ((ja.error && ja.error.message) || ra.status));
      text = (ja.content || []).filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join('\n');
    }
    return { testo: text || '', secondi: Math.round((Date.now() - t0) / 1000), modello: cfg.motore === 'lmstudio' ? (cfg.lmstudio.modello || 'modello caricato') : cfg.anthropic.modello, motore: cfg.motore === 'lmstudio' ? 'LM Studio' : 'API Anthropic' };
  }

  function engineCard(cfg, onChange) {
    var sel = el('select', null, [el('option', { value: 'lmstudio', text: 'LM Studio sul PC (nulla esce dal computer)' }), el('option', { value: 'anthropic', text: 'API di Anthropic (il testo va ad Anthropic)' })]);
    sel.value = cfg.motore;
    var base = el('input', { value: cfg.lmstudio.base }), lmModel = el('input', { value: cfg.lmstudio.modello, placeholder: 'vuoto = il modello caricato', list: 'lm-modelli' });
    var dl = el('datalist', { id: 'lm-modelli' });
    var key = el('input', { type: 'password', value: cfg.anthropic.chiave, placeholder: 'sk-ant-…', autocomplete: 'off' }), apiModel = el('input', { value: cfg.anthropic.modello });
    var lmBox = el('div', { class: 'form' }, [el('label', null, ['Indirizzo del server', base]), el('label', null, ['Modello', lmModel, dl])]);
    var apiBox = el('div', { class: 'form' }, [el('label', null, ['Chiave API', key]), el('label', null, ['Modello', apiModel])]);
    function sync() { lmBox.hidden = sel.value !== 'lmstudio'; apiBox.hidden = sel.value !== 'anthropic'; }
    async function save() {
      cfg.motore = sel.value; cfg.lmstudio.base = base.value.trim() || DEF.lmstudio.base; cfg.lmstudio.modello = lmModel.value.trim();
      cfg.anthropic.chiave = key.value.trim(); cfg.anthropic.modello = apiModel.value.trim() || DEF.anthropic.modello;
      await ST.kv.set('motori', cfg); if (onChange) onChange(cfg);
    }
    [sel, base, lmModel, key, apiModel].forEach(function (i) { i.onchange = function () { sync(); save(); }; });
    var test = el('button', { class: 'small ghost', text: 'Prova LM Studio' });
    test.onclick = async function () {
      try { var ms = await lmModels(base.value.trim()); clear(dl); ms.forEach(function (m) { dl.appendChild(el('option', { value: m })); }); toast('LM Studio risponde: ' + (ms.length ? ms.join(', ') : 'nessun modello caricato')); }
      catch (e) { toast('LM Studio non risponde: avvia il server locale e attiva «Enable CORS».', true); }
    };
    sync();
    return el('div', { class: 'card' }, [
      el('h3', { text: 'Motore' }),
      el('div', { class: 'row' }, [sel, test]),
      lmBox, apiBox,
      el('p', { class: 'muted small-t', text: 'LM Studio: in Developer avvia il server locale e attiva «Enable CORS». La chiave API e le impostazioni restano in questo browser. Le skill che producono file o eseguono codice qui rispondono solo con il testo.' })
    ]);
  }

  /* Esegue dei casi con una versione della skill (quella del vault, o una bozza dell'Officina).
     Restituisce le scritture degli esiti, senza scriverle. */
  async function runBench(it, cases, opts) {
    opts = opts || {};
    var cfg = await engines();
    var sp = C.skillSystemPrompt(it.titolo, opts.files || await U.skillTexts(it));
    var folder = it.dir.split('/').pop(), versione = opts.versione || it.hashHarvest, writes = [];
    for (var i = 0; i < cases.length; i++) {
      if (opts.onStep) opts.onStep(i, cases.length);
      var r = await runEngine(cfg, sp.prompt, cases[i].testo);
      var when = new Date().toISOString();
      writes.push({ path: C.resultPath(folder, cases[i].titolo, when, versione), data: C.resultMd({ caso: cases[i].titolo, skill: it.titolo, versione: versione, motore: r.motore, modello: r.modello, data: when, secondi: r.secondi, testo: r.testo }) });
    }
    return writes;
  }
  async function readCases(it) {
    return (await readAll('banco/' + it.dir.split('/').pop() + '/casi/')).map(function (f) { return C.parseCase(f.text, f.path); });
  }
  SC.bench = { engines: engines, runEngine: runEngine, runBench: runBench, readCases: readCases, readAll: readAll, engineCard: engineCard };

  /* ---------- Banco di prova */
  SC.RENDER.banco = async function (box) {
    box.appendChild(U.head('Banco di prova', 'Casi di prova per ogni skill: lo stesso testo, passato a versioni diverse della skill, mostra se una modifica migliora o peggiora la resa.'));
    if (U.needVault(box)) return;
    var list = skills();
    if (!list.length) { box.appendChild(el('p', { class: 'muted', text: 'Nessuna skill nel vault.' })); return; }
    var cfg = await engines();
    box.appendChild(engineCard(cfg));
    var pick = el('select', null, list.map(function (it) { return el('option', { value: it.id, text: it.titolo }); }));
    var last = await ST.kv.get('banco.skill');
    if (last && list.some(function (x) { return x.id === last; })) pick.value = last;
    var area = el('div');
    box.appendChild(el('div', { class: 'row' }, [el('strong', { text: 'Skill' }), pick]));
    box.appendChild(area);
    pick.onchange = function () { ST.kv.set('banco.skill', pick.value); render(); };
    render();

    async function render() {
      var it = S.ledger.items[pick.value];
      var folder = it.dir.split('/').pop();
      clear(area).appendChild(el('p', { class: 'muted', text: 'Lettura dei casi…' }));
      var cases = (await readAll('banco/' + folder + '/casi/')).map(function (f) { return C.parseCase(f.text, f.path); });
      var results = (await readAll('banco/' + folder + '/esiti/')).map(function (f) { return C.parseResult(f.text, f.path); }).sort(function (a, b) { return String(b.data).localeCompare(String(a.data)); });
      var current = String(it.hashHarvest || '').slice(0, 12);
      clear(area);

      // casi
      var cc = el('div', { class: 'card' }, [el('h3', { text: 'Casi (' + cases.length + ')' })]);
      if (!cases.length) cc.appendChild(el('p', { class: 'muted', text: 'Nessun caso: aggiungine uno qui sotto, con un testo tipico per questa skill.' }));
      cases.forEach(function (c) {
        var run = el('button', { class: 'small', text: 'Esegui' });
        run.onclick = function () { runCases([c], run); };
        cc.appendChild(el('div', { class: 'case' }, [
          el('div', { class: 'row between' }, [el('strong', { text: c.titolo }), el('span', null, [run, el('button', { class: 'small ghost', onclick: function () { editCase(c); }, text: 'Modifica' })])]),
          c.attese ? el('div', { class: 'muted small-t', text: 'Atteso: ' + c.attese }) : null,
          el('div', { class: 'it-snip', text: c.testo.slice(0, 220) + (c.testo.length > 220 ? '…' : '') })
        ]));
      });
      var all = el('button', { class: 'primary', text: 'Esegui tutti i casi' });
      all.disabled = !cases.length;
      all.onclick = function () { runCases(cases, all); };
      cc.appendChild(el('div', { class: 'row' }, [all, el('button', { class: 'ghost', onclick: function () { editCase(null); }, text: 'Nuovo caso' })]));
      area.appendChild(cc);
      var editor = el('div');
      area.appendChild(editor);

      // esiti
      var rc = el('div', { class: 'card' }, [el('h3', { text: 'Esiti (' + results.length + ')' })]);
      var chosen = [];
      var cmp = el('button', { class: 'small', text: 'Confronta i due selezionati', disabled: true });
      var view = el('div');
      if (!results.length) rc.appendChild(el('p', { class: 'muted', text: 'Nessun esito ancora.' }));
      else {
        rc.appendChild(el('p', { class: 'muted small-t', text: 'La versione è l\'impronta della skill nel vault: «attuale» indica quella di adesso. Seleziona due esiti dello stesso caso per confrontarli.' }));
        rc.appendChild(el('table', { class: 'tbl' }, [
          el('thead', null, el('tr', null, ['', 'Data', 'Caso', 'Versione', 'Motore', 'Parole', 'Marker Score', 'Sec.'].map(function (h) { return el('th', { text: h }); }))),
          el('tbody', null, results.map(function (r) {
            var cb = el('input', { type: 'checkbox' });
            cb.onchange = function () { if (cb.checked) chosen.push(r); else chosen = chosen.filter(function (x) { return x !== r; }); cmp.disabled = chosen.length !== 2; };
            var open = el('a', { href: '#', text: r.caso });
            open.onclick = function (e) { e.preventDefault(); clear(view).appendChild(resultBox(r)); view.scrollIntoView({ behavior: 'smooth' }); };
            return el('tr', null, [el('td', null, cb), el('td', { class: 'nowrap', text: String(r.data).replace('T', ' ').slice(0, 16) }), el('td', null, open),
              el('td', null, [el('code', { text: r.versione.slice(0, 8) }), r.versione && current.indexOf(r.versione) === 0 ? el('span', { class: 'muted small-t', text: ' attuale' }) : null]),
              el('td', { class: 'small-t', text: r.motore + (r.modello ? ' · ' + r.modello : '') }), el('td', { text: r.parole == null ? '' : String(r.parole) }),
              el('td', { text: r.markerPre == null ? '' : r.markerPre + (r.markerPost == null ? '' : ' → ' + r.markerPost) }), el('td', { text: r.secondi == null ? '' : String(r.secondi) })]);
          }))
        ]));
        cmp.onclick = function () { clear(view).appendChild(el('div', { class: 'cards two' }, chosen.map(resultBox))); view.scrollIntoView({ behavior: 'smooth' }); };
        rc.appendChild(el('div', { class: 'row' }, cmp));
      }
      area.appendChild(rc);
      area.appendChild(view);

      function resultBox(r) {
        return el('div', { class: 'card' }, [
          el('div', { class: 'row between' }, [el('strong', { text: r.caso }), el('span', { class: 'muted small-t', text: String(r.data).slice(0, 16).replace('T', ' ') + ' · ' + r.versione.slice(0, 8) + ' · ' + r.motore })]),
          el('div', { class: 'md', html: C.mdToHtml(r.testo) })
        ]);
      }

      function editCase(c) {
        var t = el('input', { value: c ? c.titolo : '', placeholder: 'Titolo del caso' });
        var a = el('input', { value: c ? c.attese : '', placeholder: 'Che cosa ti aspetti (per esempio: Marker Score post sotto 3, nessun tricolon)' });
        var x = el('textarea', { rows: '10', placeholder: 'Il testo da dare alla skill, con eventuali indicazioni (profilo, destinazione…)' });
        x.value = c ? c.testo : '';
        var save = el('button', { class: 'primary', text: 'Salva il caso' });
        save.onclick = async function () {
          if (!t.value.trim() || !x.value.trim()) { toast('Servono titolo e testo.', true); return; }
          U.busy(save, true, 'Salvataggio…');
          var path = c ? c.path : 'banco/' + folder + '/casi/' + C.slug(t.value, 60) + '.md';
          try {
            await U.write([{ path: path, data: C.caseMd({ titolo: t.value.trim(), skill: it.titolo, attese: a.value.trim(), testo: x.value, creato: c ? c.creato : '' }) }], 'Scrinium: caso di prova «' + t.value.trim() + '» per ' + it.titolo);
            toast('Caso salvato.'); render();
          } catch (e) { U.busy(save, false); toast(e.message, true); }
        };
        var del = c ? el('button', { class: 'ghost', text: 'Elimina il caso' }) : null;
        if (del) del.onclick = async function () {
          if (!confirm('Eliminare il caso «' + c.titolo + '»? Gli esiti già salvati restano.')) return;
          try { await U.write([{ path: c.path, remove: true }], 'Scrinium: caso di prova «' + c.titolo + '» eliminato'); toast('Caso eliminato.'); render(); } catch (e) { toast(e.message, true); }
        };
        clear(editor).appendChild(el('div', { class: 'card' }, [el('h3', { text: c ? 'Modifica il caso' : 'Nuovo caso' }), el('div', { class: 'stack' }, [t, a, x]), el('div', { class: 'row' }, [save, del, el('button', { class: 'ghost', onclick: function () { clear(editor); }, text: 'Annulla' })])]));
        t.focus();
      }

      async function runCases(cs, btn) {
        U.busy(btn, true, 'Esecuzione…');
        var writes = [];
        try {
          writes = await runBench(it, cs, { onStep: function (i, n) { btn.textContent = 'Caso ' + (i + 1) + ' di ' + n + '…'; } });
          await U.write(writes, 'Scrinium: banco di prova di ' + it.titolo + ' (' + writes.length + ' esiti)');
          toast(writes.length === 1 ? 'Esito salvato.' : writes.length + ' esiti salvati.');
          render();
        } catch (e) {
          if (writes.length) { try { await U.write(writes, 'Scrinium: banco di prova di ' + it.titolo + ' (parziale)'); } catch (e2) { /* niente */ } }
          U.busy(btn, false); toast(e.message, true);
        }
      }
    }
  };

  /* ---------- Libreria di prompt e istruzioni */
  SC.RENDER.libreria = async function (box) {
    box.appendChild(U.head('Libreria', 'Prompt e istruzioni di progetto che funzionano, pronti da copiare in entrambi gli account.'));
    if (U.needVault(box)) return;
    var entries = (await readAll('libreria/')).map(function (f) { return C.parseLibrary(f.text, f.path); }).sort(function (a, b) { return a.titolo.localeCompare(b.titolo); });
    var q = el('input', { type: 'search', class: 'search', placeholder: 'Cerca nei titoli, nelle etichette e nel testo' });
    var tipo = el('select', null, [el('option', { value: '', text: 'Tutti i tipi' }), el('option', { value: 'prompt', text: 'Prompt' }), el('option', { value: 'istruzioni', text: 'Istruzioni di progetto' }), el('option', { value: 'altro', text: 'Altro' })]);
    var list = el('div', { class: 'list' }), view = el('div', { class: 'reader' }, el('p', { class: 'muted', text: entries.length ? 'Scegli una voce.' : 'La libreria è vuota.' }));
    var imp = el('button', { class: 'ghost', text: 'Importa le istruzioni dei progetti' });
    box.appendChild(el('div', { class: 'toolbar' }, [q, tipo, el('button', { class: 'primary', onclick: function () { edit(null); }, text: 'Nuova voce' }), imp]));
    box.appendChild(el('div', { class: 'split' }, [list, view]));
    function draw() {
      clear(list);
      var docs = entries.map(function (e) { return { key: e.path, title: e.titolo, text: e.etichette.join(' ') + '\n' + e.testo, e: e }; }).filter(function (d) { return !tipo.value || d.e.tipo === tipo.value; });
      var shown = q.value.trim() ? C.search(docs, q.value).results.map(function (r) { return r.doc; }) : docs;
      shown.forEach(function (d) {
        var b = el('button', { class: 'item' }, [el('span', { class: 'it-title', text: d.e.titolo }), el('span', { class: 'it-meta', text: d.e.tipo + (d.e.etichette.length ? ' · ' + d.e.etichette.join(', ') : '') })]);
        b.onclick = function () { list.querySelectorAll('.item.sel').forEach(function (x) { x.classList.remove('sel'); }); b.classList.add('sel'); open(d.e); };
        list.appendChild(b);
      });
    }
    function open(e) {
      clear(view).appendChild(el('div', { class: 'row end' }, [el('button', { class: 'small', onclick: function () { U.copy(e.testo); }, text: 'Copia' }), el('button', { class: 'small ghost', onclick: function () { edit(e); }, text: 'Modifica' })]));
      view.appendChild(el('h3', { text: e.titolo }));
      if (e.origine) view.appendChild(el('p', { class: 'muted small-t', text: 'Origine: ' + e.origine }));
      view.appendChild(el('pre', { class: 'pre tall', text: e.testo }));
    }
    function edit(e) {
      var t = el('input', { value: e ? e.titolo : '', placeholder: 'Titolo' });
      var ty = el('select', null, ['prompt', 'istruzioni', 'altro'].map(function (v) { return el('option', { value: v, text: v }); })); ty.value = e ? e.tipo : 'prompt';
      var tags = el('input', { value: e ? e.etichette.join(', ') : '', placeholder: 'Etichette, separate da virgole' });
      var x = el('textarea', { rows: '14' }); x.value = e ? e.testo : '';
      var save = el('button', { class: 'primary', text: 'Salva' });
      save.onclick = async function () {
        if (!t.value.trim() || !x.value.trim()) { toast('Servono titolo e testo.', true); return; }
        var ne = { titolo: t.value.trim(), tipo: ty.value, etichette: tags.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean), testo: x.value, origine: e ? e.origine : '' };
        var path = e ? e.path : C.libraryPath(ne);
        if (!e && entries.some(function (o) { return o.path === path; })) { toast('C\'è già una voce con questo titolo.', true); return; }
        U.busy(save, true, 'Salvataggio…');
        try { await U.write([{ path: path, data: C.libraryMd(ne) }], 'Scrinium: libreria, «' + ne.titolo + '»'); toast('Salvato.'); SC.show('libreria'); }
        catch (err) { U.busy(save, false); toast(err.message, true); }
      };
      var del = e ? el('button', { class: 'ghost', text: 'Elimina' }) : null;
      if (del) del.onclick = async function () {
        if (!confirm('Eliminare «' + e.titolo + '» dalla libreria?')) return;
        try { await U.write([{ path: e.path, remove: true }], 'Scrinium: libreria, «' + e.titolo + '» eliminato'); toast('Eliminato.'); SC.show('libreria'); } catch (err) { toast(err.message, true); }
      };
      clear(view).appendChild(el('div', { class: 'stack' }, [el('h3', { text: e ? 'Modifica' : 'Nuova voce' }), t, ty, tags, x, el('div', { class: 'row' }, [save, del])]));
      t.focus();
    }
    imp.onclick = async function () {
      U.busy(imp, true, 'Lettura dei progetti…');
      var writes = [];
      for (var i = 0; i < S.projIndex.length; i++) {
        var p = S.projIndex[i];
        var instr = ((await S.vault.readText(p.dir + '/istruzioni.md')) || '').trim();
        if (!instr) continue;
        var origin = 'progetto «' + p.name + '»';
        if (entries.some(function (e) { return e.origine === origin; })) continue;
        var ne = { titolo: 'Istruzioni — ' + p.name, tipo: 'istruzioni', etichette: ['progetto'], testo: instr, origine: origin };
        writes.push({ path: C.libraryPath(ne), data: C.libraryMd(ne) });
      }
      U.busy(imp, false);
      if (!writes.length) { toast('Nessuna istruzione nuova da importare.'); return; }
      if (!confirm('Aggiungere alla libreria le istruzioni di ' + writes.length + ' progetti?')) return;
      try { await U.write(writes, 'Scrinium: libreria, istruzioni di ' + writes.length + ' progetti'); toast('Importate.'); SC.show('libreria'); } catch (err) { toast(err.message, true); }
    };
    q.oninput = draw; tipo.onchange = draw;
    draw();
  };

  /* ---------- Ponte con Obsidian (e Socius) */
  async function writeInto(root, relPath, text) {
    var parts = relPath.split('/'), d = root;
    for (var i = 0; i < parts.length - 1; i++) d = await d.getDirectoryHandle(parts[i], { create: true });
    var name = parts[parts.length - 1];
    try { var old = await (await (await d.getFileHandle(name)).getFile()).text(); if (old === text) return false; } catch (e) { /* nuovo */ }
    var w = await (await d.getFileHandle(name, { create: true })).createWritable();
    await w.write(text); await w.close();
    return true;
  }

  SC.RENDER.ponte = async function (box) {
    box.appendChild(U.head('Ponte con Obsidian', 'Copia nel vault di Obsidian, nella cartella Scrinium/, le sintesi delle conversazioni, i verbali, le istruzioni dei progetti, la libreria e, se vuoi, le conversazioni. Socius le trova lì.'));
    if (U.needVault(box)) return;
    if (!window.showDirectoryPicker) { box.appendChild(el('p', { class: 'warn-t', text: 'Serve Edge o Chrome sul computer.' })); return; }
    var handle = await ST.kv.get('obsidian');
    var perm = handle ? await handle.queryPermission({ mode: 'readwrite' }) : 'prompt';
    var where = el('p', { text: handle ? 'Vault di Obsidian: «' + handle.name + '»' + (perm === 'granted' ? '' : ' (accesso da riconfermare)') : 'Nessun vault di Obsidian scelto.' });
    var pick = el('button', { text: handle ? 'Scegli un altro vault' : 'Scegli il vault di Obsidian' });
    pick.onclick = async function () {
      try {
        var h = await window.showDirectoryPicker({ mode: 'readwrite', id: 'scrinium-obsidian' });
        var isVault = true; try { await h.getDirectoryHandle('.obsidian'); } catch (e) { isVault = false; }
        if (!isVault && !confirm('«' + h.name + '» non sembra un vault di Obsidian (manca .obsidian). Usarla comunque?')) return;
        await ST.kv.set('obsidian', h); SC.show('ponte');
      } catch (e) { /* annullato */ }
    };
    var KINDS = [['sintesi', 'Sintesi settimanali delle conversazioni', true], ['verbale', 'Verbali delle raccolte', true], ['progetto', 'Istruzioni e memoria dei progetti', true], ['libreria', 'Libreria di prompt e istruzioni', true], ['conversazione', 'Conversazioni complete (possono essere molte)', false]];
    var saved = (await ST.kv.get('ponte.scelte')) || {};
    var boxes = {};
    var opts = el('div', null, KINDS.map(function (k) {
      var cb = el('input', { type: 'checkbox' }); cb.checked = saved[k[0]] !== undefined ? saved[k[0]] : k[2]; boxes[k[0]] = cb;
      cb.onchange = function () { saved[k[0]] = cb.checked; ST.kv.set('ponte.scelte', saved); };
      return el('label', { class: 'check' }, [cb, ' ' + k[1]]);
    }));
    var go = el('button', { class: 'primary', text: 'Esporta in Obsidian', disabled: !handle });
    var log = el('p', { class: 'muted' });
    go.onclick = async function () {
      if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') { toast('Serve il permesso di scrittura sul vault di Obsidian.', true); return; }
      U.busy(go, true, 'Esportazione…');
      var notes = [];
      try {
        if (boxes.sintesi.checked) (await readAll('chats/digests/')).forEach(function (f) { notes.push(C.obsidianNote('sintesi', { nome: f.path.split('/').pop(), text: f.text })); });
        if (boxes.verbale.checked) (await readAll('harvests/')).forEach(function (f) { notes.push(C.obsidianNote('verbale', { nome: f.path.split('/').pop(), text: f.text })); });
        if (boxes.progetto.checked) for (var i = 0; i < S.projIndex.length; i++) {
          var p = S.projIndex[i];
          notes.push(C.obsidianNote('progetto', { nome: p.name, descrizione: p.description, istruzioni: (await S.vault.readText(p.dir + '/istruzioni.md')) || '', memoria: ((await S.vault.readText(p.dir + '/memoria.md')) || '').replace(/^# Memoria del progetto\s*/, '') }));
        }
        if (boxes.libreria.checked) (await readAll('libreria/')).forEach(function (f) { notes.push(C.obsidianNote('libreria', C.parseLibrary(f.text, f.path))); });
        if (boxes.conversazione.checked) (await readAll('chats/normalized/')).forEach(function (f) { notes.push(C.obsidianNote('conversazione', { nome: f.path.split('/').pop(), text: f.text })); });
        var root = await handle.getDirectoryHandle('Scrinium', { create: true });
        var changed = 0;
        for (var j = 0; j < notes.length; j++) {
          if (await writeInto(root, notes[j].path, notes[j].text)) changed++;
          if (j % 20 === 0) log.textContent = 'Note ' + (j + 1) + ' di ' + notes.length + '…';
        }
        log.textContent = notes.length + ' note: ' + changed + ' nuove o aggiornate, ' + (notes.length - changed) + ' invariate, nella cartella Scrinium/ di «' + handle.name + '».';
        toast('Esportazione completata.');
      } catch (e) { toast(e.message, true); }
      U.busy(go, false);
    };
    box.appendChild(el('div', { class: 'card' }, [el('h3', { text: 'Dove' }), where, pick]));
    box.appendChild(el('div', { class: 'card' }, [el('h3', { text: 'Che cosa' }), opts, el('div', { class: 'row' }, [go]), log]));
    box.appendChild(el('div', { class: 'card' }, [el('h3', { text: 'E Socius' }), el('p', { text: 'Socius legge le note Markdown delle cartelle che indichi come fonti. In Socius › Fonti aggiungi la cartella Scrinium del vault di Obsidian: le sintesi e le istruzioni entrano nella memoria dell\'opera e nella ricerca. Scrinium scrive soltanto dentro Scrinium/ e aggiorna solo le note cambiate.' })]));
  };
})();
