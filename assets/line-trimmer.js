'use strict';
/* Dailwind Line Trimmer: remove the first and/or last lines of many TXT files at once.
   Everything runs in this browser tab. Original files are never changed. */
(() => {
  const $ = id => document.getElementById(id);
  const MAX_FILES = 5000, MAX_BYTES = 50 * 1024 * 1024, VIEW_EDGE = 40, TABLE_ROWS = 8;
  let files = [];          // {path, name, text, eol, endsNl, bom, recoded}
  let current = 0, timer = 0, url = null;

  const status = t => { $('lt-status').textContent = t; };
  const fmt = n => Number(n).toLocaleString();
  const isTxt = name => /\.txt$/i.test(name);

  /* ---------- Reading ---------- */
  async function readFile(file, path) {
    const buf = await file.arrayBuffer();
    let text, recoded = false;
    try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buf); }
    catch (e) { text = new TextDecoder('windows-1252', { ignoreBOM: true }).decode(buf); recoded = true; }
    const bom = text.charCodeAt(0) === 0xFEFF;
    if (bom) text = text.slice(1);
    const eol = /\r\n/.test(text) ? '\r\n' : (/\r(?!\n)/.test(text) && !/\n/.test(text) ? '\r' : '\n');
    const endsNl = /(\r\n|\n|\r)$/.test(text);
    return { path, name: file.name, text, eol, endsNl, bom, recoded };
  }

  async function addFiles(list) {
    const all = [...list];
    const txt = all.filter(f => isTxt(f.name));
    const skipped = all.length - txt.length;
    let big = 0, added = 0;
    status('Reading ' + fmt(txt.length) + ' file(s) on this device…');
    const used = new Set(files.map(f => f.path));
    for (let i = 0; i < txt.length; i++) {
      if (files.length >= MAX_FILES) { status('Stopped at ' + fmt(MAX_FILES) + ' files. Trim these first, then add the rest.'); break; }
      const f = txt[i];
      if (f.size > MAX_BYTES) { big++; continue; }
      let path = (f.webkitRelativePath || f._path || f.name).replace(/^\/+/, '');
      if (used.has(path)) { let n = 2; const stem = path.replace(/\.txt$/i, ''); while (used.has(stem + ' (' + n + ').txt')) n++; path = stem + ' (' + n + ').txt'; }
      used.add(path);
      files.push(await readFile(f, path));
      added++;
      if (i % 50 === 49) { status('Reading files… ' + fmt(i + 1) + ' / ' + fmt(txt.length)); await new Promise(r => setTimeout(r)); }
    }
    files.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
    const notes = [];
    if (added) notes.push(fmt(added) + ' TXT file(s) added');
    if (skipped) notes.push(fmt(skipped) + ' non-TXT file(s) skipped');
    if (big) notes.push(fmt(big) + ' file(s) over 50 MB skipped');
    status((notes.join(' · ') || 'No TXT files found') + '. Now choose how many lines to cut.');
    current = 0;
    render();
  }

  /* Folders dropped on the drop area: open them, sub-folders included. */
  function walk(entry, prefix) {
    return new Promise(resolve => {
      if (entry.isFile) entry.file(f => { f._path = prefix + f.name; resolve([f]); }, () => resolve([]));
      else if (entry.isDirectory) {
        const reader = entry.createReader(), out = [];
        const next = () => reader.readEntries(async batch => {
          if (!batch.length) { const nested = await Promise.all(out.map(e => walk(e, prefix + entry.name + '/'))); resolve(nested.flat()); return; }
          out.push(...batch); next();
        }, () => resolve([]));
        next();
      } else resolve([]);
    });
  }

  /* ---------- The trimming rule ---------- */
  function settings() {
    return {
      top: Math.max(0, Math.min(1000, parseInt($('lt-top-n').value, 10) || 0)),
      bottom: Math.max(0, Math.min(1000, parseInt($('lt-bottom-n').value, 10) || 0)),
      skipBlank: $('lt-skip-blank').checked,
      tidy: $('lt-tidy').checked,
      protect: $('lt-protect').checked
    };
  }

  function splitLines(text) {
    const lines = text.split(/\r\n|\n|\r/);
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }
  const blank = s => s.trim() === '';

  // Returns {lines, start, end, short}: lines[start..end) are kept.
  function plan(doc, o) {
    const lines = splitLines(doc.text), n = lines.length;
    let start = 0, end = n;
    if (o.top) {
      let seen = 0, i = 0;
      while (i < n && seen < o.top) { if (!o.skipBlank || !blank(lines[i])) seen++; i++; }
      start = i;
    }
    if (o.bottom) {
      let seen = 0, j = n;
      while (j > start && seen < o.bottom) { if (!o.skipBlank || !blank(lines[j - 1])) seen++; j--; }
      end = j;
    }
    if (o.tidy && (o.top || o.bottom)) {
      while (start < end && blank(lines[start])) start++;
      while (end > start && blank(lines[end - 1])) end--;
    }
    let hasText = false;
    for (let k = start; k < end; k++) if (!blank(lines[k])) { hasText = true; break; }
    const short = (o.top || o.bottom) && !hasText && lines.some(l => !blank(l));
    if (short && o.protect) return { lines, start: 0, end: n, short: true, kept: true };
    return { lines, start, end, short, kept: false };
  }

  function output(doc, p) {
    if (p.start === 0 && p.end === p.lines.length) return (doc.bom ? '﻿' : '') + doc.text;
    const body = p.lines.slice(p.start, p.end).join(doc.eol);
    return (doc.bom ? '﻿' : '') + body + (body && doc.endsNl ? doc.eol : '');
  }

  /* ---------- Rendering ---------- */
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }

  function renderList() {
    const list = $('lt-list'); list.replaceChildren();
    const lines = files.reduce((n, f) => n + splitLines(f.text).length, 0);
    $('lt-summary').textContent = files.length ? fmt(files.length) + ' TXT file(s) · ' + fmt(lines) + ' lines' : '';
    $('lt-clear').hidden = !files.length;
    files.slice(0, 200).forEach((f, i) => {
      const li = el('li'); const b = el('button', i === current ? 'is-on' : '', f.path); b.type = 'button';
      b.addEventListener('click', () => { current = i; renderPreview(); renderList(); });
      li.append(b); list.append(li);
    });
    if (files.length > 200) list.append(el('li', 'lt-more', '+ ' + fmt(files.length - 200) + ' more files (all are included)'));
    const pick = $('lt-pick'); pick.replaceChildren();
    files.forEach((f, i) => { const o = el('option', '', f.path); o.value = i; pick.append(o); });
    pick.value = String(current);
  }

  function lineItem(num, text, cut) {
    const li = el('li', cut ? 'cut' : 'keep');
    li.append(el('span', 'n', String(num)), el('span', 't', text === '' ? ' ' : text));
    if (cut) li.append(el('em', '', 'removed'));
    return li;
  }

  function renderPreview() {
    const o = settings(), doc = files[current];
    $('lt-preview-panel').hidden = $('lt-download-panel').hidden = !doc;
    if (!doc) return;
    $('lt-pick').value = String(current);
    const p = plan(doc, o), box = $('lt-lines'); box.replaceChildren();
    const n = p.lines.length, cutTop = p.kept ? 0 : p.start, cutBottom = p.kept ? 0 : n - p.end;
    const show = new Set();
    for (let i = 0; i < Math.min(n, cutTop + VIEW_EDGE); i++) show.add(i);
    for (let i = Math.max(0, n - cutBottom - VIEW_EDGE); i < n; i++) show.add(i);
    let gap = 0;
    for (let i = 0; i < n; i++) {
      if (!show.has(i)) { gap++; continue; }
      if (gap) { box.append(el('li', 'gap', '··· ' + fmt(gap) + ' lines kept, not shown ···')); gap = 0; }
      box.append(lineItem(i + 1, p.lines[i], !p.kept && (i < p.start || i >= p.end)));
    }
    if (gap) box.append(el('li', 'gap', '··· ' + fmt(gap) + ' lines kept, not shown ···'));
    if (!n) box.append(el('li', 'gap', 'This file is empty.'));
    const notes = [];
    if (p.kept) notes.push('⚠ This file is too short: removing these lines would leave no text, so it will be kept unchanged.');
    else notes.push(fmt(cutTop) + ' line(s) removed from the top · ' + fmt(cutBottom) + ' from the bottom · ' + fmt(p.end - p.start) + ' kept.');
    if (doc.recoded) notes.push('This file was not UTF-8; it was read as Windows-1252 and will be saved as UTF-8.');
    $('lt-file-note').textContent = notes.join(' ');
    $('lt-file-note').classList.toggle('warn', !!p.kept);
  }

  function renderBatch() {
    const o = settings();
    let removed = 0, kept = 0, short = 0, changed = 0;
    const rows = [];
    files.forEach((doc, i) => {
      const p = plan(doc, o);
      if (p.short) short++;
      if (!p.kept) { removed += p.start + (p.lines.length - p.end); if (p.start || p.end < p.lines.length) changed++; }
      kept += p.kept ? p.lines.length : p.end - p.start;
      if (rows.length < TABLE_ROWS) rows.push({ i, doc, p });
    });
    const m = $('lt-metrics'); m.replaceChildren();
    for (const [v, k] of [[files.length, 'files'], [changed, 'files changed'], [removed, 'lines removed'], [short, o.protect ? 'short files kept as they are' : 'files left empty']]) {
      const d = el('div'); d.append(el('b', '', fmt(v)), el('span', '', k)); m.append(d);
    }
    const tb = $('lt-table').tBodies[0]; tb.replaceChildren();
    for (const { i, doc, p } of rows) {
      const tr = el('tr'); if (p.kept) tr.className = 'warn';
      const name = el('button', 'lt-link', doc.path); name.type = 'button';
      name.addEventListener('click', () => { current = i; renderList(); renderPreview(); $('lt-lines').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
      const td0 = el('td'); td0.append(name);
      const first = p.kept || !p.start ? '—' : p.lines.slice(0, p.start).find(l => !blank(l)) || '(blank line)';
      const lastCut = p.lines.slice(p.end);
      const last = p.kept || !lastCut.length ? '—' : [...lastCut].reverse().find(l => !blank(l)) || '(blank line)';
      tr.append(td0, el('td', 'cut', first), el('td', 'cut', last), el('td', 'num', p.kept ? 'kept as is' : fmt(p.end - p.start)));
      tb.append(tr);
    }
    $('lt-table-note').textContent = files.length > TABLE_ROWS ? 'Showing the first ' + TABLE_ROWS + ' of ' + fmt(files.length) + ' files. Pick any file above to check it line by line.' : '';
    $('lt-one').hidden = !files.length;
    $('lt-zip').textContent = files.length > 1 ? 'Download all ' + fmt(files.length) + ' as ZIP' : 'Download as ZIP';
  }

  function render() { renderList(); renderPreview(); renderBatch(); }
  function soon() { clearTimeout(timer); renderPreview(); timer = setTimeout(renderBatch, files.length > 300 ? 220 : 60); }

  /* ---------- Controls ---------- */
  function bind(side) {
    const range = $('lt-' + side), num = $('lt-' + side + '-n');
    const paint = () => { const v = Math.min(+range.value, 20); range.style.setProperty('--fill', (v / 20 * 100) + '%'); };
    range.addEventListener('input', () => { num.value = range.value; paint(); soon(); });
    num.addEventListener('input', () => { const v = Math.max(0, Math.min(1000, parseInt(num.value, 10) || 0)); range.value = Math.min(v, 20); paint(); soon(); });
    num.addEventListener('change', () => { num.value = Math.max(0, Math.min(1000, parseInt(num.value, 10) || 0)); });
    paint();
  }
  bind('top'); bind('bottom');
  ['lt-skip-blank', 'lt-tidy', 'lt-protect'].forEach(id => $(id).addEventListener('change', soon));

  $('lt-files').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
  $('lt-folder').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
  if (!('webkitdirectory' in document.createElement('input'))) $('lt-folder-btn').hidden = true;
  $('lt-clear').addEventListener('click', () => { files = []; current = 0; render(); status('Cleared. Add TXT files or a folder to begin.'); });
  $('lt-pick').addEventListener('change', e => { current = +e.target.value; renderPreview(); renderList(); });
  $('lt-prev').addEventListener('click', () => { if (!files.length) return; current = (current - 1 + files.length) % files.length; renderPreview(); renderList(); });
  $('lt-next').addEventListener('click', () => { if (!files.length) return; current = (current + 1) % files.length; renderPreview(); renderList(); });

  const drop = $('lt-drop');
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('is-over')));
  drop.addEventListener('drop', async e => {
    e.preventDefault();
    const items = [...(e.dataTransfer.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (items.length) addFiles((await Promise.all(items.map(en => walk(en, '')))).flat());
    else addFiles(e.dataTransfer.files);
  });

  /* ---------- Sample: news articles with a source header and a footer ---------- */
  $('lt-sample').addEventListener('click', () => {
    const make = (title, body) => 'Source: BBC News\nPublished: 12 March 2026\nURL: https://www.bbc.co.uk/news/example\n\n' + title + '\n\n' + body + '\n\n© BBC 2026. All rights reserved.\nShare this article\n';
    const samples = [
      ['news/bbc/climate-talks.txt', make('Climate talks reach late-night deal', 'Negotiators agreed a draft text after two weeks of talks.\nThe agreement sets new targets for cutting emissions by 2035.\nSeveral delegations said the wording on finance was still too weak.')],
      ['news/bbc/school-reading.txt', make('Reading scores rise in primary schools', 'New figures show more pupils are reading at the expected level.\nTeachers credit daily reading time and smaller groups.\nThe gap between regions remains wide.')],
      ['news/bbc/river-clean-up.txt', make('Volunteers clean a river in one weekend', 'More than 400 people collected rubbish along the riverbank.\nThe council will now test the water every month.')]
    ];
    files = samples.map(([path, text]) => ({ path, name: path.split('/').pop(), text, eol: '\n', endsNl: true, bom: false, recoded: false }));
    current = 0;
    $('lt-top').value = $('lt-top-n').value = 3; $('lt-bottom').value = $('lt-bottom-n').value = 2;
    $('lt-top').dispatchEvent(new Event('input')); $('lt-bottom').dispatchEvent(new Event('input'));
    render();
    status('Sample loaded: 3 news articles. The source lines at the top and the copyright lines at the bottom are marked in red.');
  });

  /* ---------- Download ---------- */
  function outName(path) { return document.querySelector('input[name=lt-names]:checked').value === 'suffix' ? path.replace(/\.txt$/i, '') + '-trimmed.txt' : path; }
  function save(data, name, type) {
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  }
  $('lt-zip').addEventListener('click', async () => {
    if (!files.length) return;
    const o = settings(), btn = $('lt-zip'); btn.disabled = true;
    try {
      const out = [];
      for (let i = 0; i < files.length; i++) {
        const doc = files[i]; out.push({ name: outName(doc.path), data: output(doc, plan(doc, o)) });
        if (i % 200 === 199) { status('Preparing ZIP… ' + fmt(i + 1) + ' / ' + fmt(files.length)); await new Promise(r => setTimeout(r)); }
      }
      save(CorpusExports.zip(out), 'Trimmed-Files.zip', 'application/zip');
      status('ZIP ready: ' + fmt(out.length) + ' trimmed file(s). Your originals are unchanged.');
    } catch (e) { status('The ZIP could not be made: ' + e.message); }
    finally { btn.disabled = false; }
  });
  $('lt-one').addEventListener('click', () => {
    const doc = files[current]; if (!doc) return;
    save(output(doc, plan(doc, settings())), outName(doc.name), 'text/plain;charset=utf-8');
    status('Downloaded ' + outName(doc.name) + '.');
  });

  // Exposed for automated checks only.
  globalThis.DailwindLineTrimmer = { plan, output, splitLines };
})();
