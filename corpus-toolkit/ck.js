/* Corpus Toolkit interface (Nov 2026 redesign): analysis list with search and icons,
   a quick "choose an analysis" sheet, drag-and-drop files, phone drawer, live counts.
   The analysis engine (app.js) is unchanged; this file only drives the new layout. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var nav = $('tool-nav'), side = $('tools'), toggle = $('toggle-nav');
  if (!nav) return;

  /* group of each analysis, for icons and the chooser */
  var group = '';
  Array.prototype.forEach.call(nav.children, function (n) {
    if (n.classList.contains('tool-group')) { group = n.textContent.trim(); n.dataset.group = group; return; }
    n.dataset.group = group;
  });
  var buttons = Array.prototype.slice.call(nav.querySelectorAll('.tool-btn'));

  /* find an analysis in the side list */
  var filter = $('ck-filter');
  if (filter) filter.addEventListener('input', function () {
    var q = filter.value.trim().toLowerCase(), seen = {};
    buttons.forEach(function (b) { var on = !q || b.textContent.toLowerCase().indexOf(q) > -1 || b.dataset.group.toLowerCase().indexOf(q) > -1; b.hidden = !on; if (on) seen[b.dataset.group] = 1; });
    nav.querySelectorAll('.tool-group').forEach(function (g) { g.hidden = !seen[g.dataset.group]; });
  });

  /* phone drawer */
  var scrim = document.createElement('div'); scrim.className = 'ck-scrim'; document.body.append(scrim);
  function drawer(open) { side.classList.toggle('open', open); document.body.classList.toggle('ck-drawer', open); toggle.setAttribute('aria-expanded', String(open)); }
  toggle.addEventListener('click', function () { setTimeout(function () { drawer(side.classList.contains('open')); }, 0); });   // app.js flips the class; follow it
  scrim.addEventListener('click', function () { drawer(false); });
  var close = $('ck-side-close'); if (close) close.addEventListener('click', function () { drawer(false); });
  buttons.forEach(function (b) { b.addEventListener('click', function () { drawer(false); if (matchMedia('(max-width:980px)').matches) document.querySelector('.analysis-panel').scrollIntoView({ block: 'start', behavior: 'smooth' }); }); });

  /* "Change analysis" sheet with search */
  var dlg = $('launcher-dialog'), q = $('launcher-query'), list = $('launcher-results'), empty = $('launcher-empty');
  function fill() {
    var term = q.value.trim().toLowerCase(), last = '', count = 0;
    list.replaceChildren();
    buttons.forEach(function (b) {
      if (term && b.textContent.toLowerCase().indexOf(term) < 0 && b.dataset.group.toLowerCase().indexOf(term) < 0) return;
      if (b.dataset.group !== last) { var h = document.createElement('p'); h.className = 'ck-sheet-group'; h.dataset.group = b.dataset.group; h.textContent = b.dataset.group; list.append(h); last = b.dataset.group; }
      var x = document.createElement('button'); x.type = 'button'; x.className = 'ck-sheet-item'; x.dataset.group = b.dataset.group;
      x.textContent = b.textContent; if (b.hasAttribute('aria-current')) x.setAttribute('aria-current', 'true');
      x.addEventListener('click', function () { b.click(); dlg.close(); document.querySelector('.analysis-panel').scrollIntoView({ block: 'start', behavior: 'smooth' }); });
      list.append(x); count++;
    });
    empty.hidden = count > 0;
  }
  function openSheet() { q.value = ''; fill(); dlg.showModal(); if (matchMedia('(hover:hover)').matches) q.focus(); }
  var pick = $('ck-pick'); if (pick) pick.addEventListener('click', openSheet);
  q.addEventListener('input', fill);
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var f = list.querySelector('.ck-sheet-item'); if (f) f.click(); } });
  $('launcher-close').addEventListener('click', function () { dlg.close(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  document.addEventListener('keydown', function (e) { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (dlg.open) dlg.close(); else openSheet(); } });

  /* drag and drop files onto the drop area (or anywhere on the page) */
  var drop = $('ck-drop'), input = $('file-input'), add = $('add-target');
  function takeFiles(files) {
    if (!files || !files.length || add.disabled) return;
    var real = input.click; input.click = function () {};          // let app.js set "target", without opening the picker
    try { add.click(); } finally { input.click = real; }
    try { var dt = new DataTransfer(); Array.prototype.forEach.call(files, function (f) { dt.items.add(f); }); input.files = dt.files; } catch (e) { return; }
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  ['dragenter', 'dragover'].forEach(function (t) { document.addEventListener(t, function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') > -1) { e.preventDefault(); drop.classList.add('is-over'); } }); });
  ['dragleave', 'drop'].forEach(function (t) { document.addEventListener(t, function (e) { if (t === 'dragleave' && e.relatedTarget) return; drop.classList.remove('is-over'); }); });
  document.addEventListener('drop', function (e) {
    if (!e.dataTransfer || !e.dataTransfer.files.length) return;
    if (e.target.closest && e.target.closest('dialog,textarea,input')) return;
    e.preventDefault(); takeFiles(e.dataTransfer.files);
  });

  /* live numbers */
  var fc = $('file-count'), fn = $('ck-files');
  function files() { fn.textContent = ((fc.textContent || '').match(/[\d,]+/) || ['0'])[0]; document.body.classList.toggle('ck-has-files', fn.textContent !== '0'); }
  files(); new MutationObserver(files).observe(fc, { childList: true, characterData: true, subtree: true });

  /* results card shows once there is something to show */
  var res = $('results'), chart = $('chart'), card = document.querySelector('.ck-results');
  function results() { card.classList.toggle('has-results', !!(res.childElementCount || chart.childElementCount)); }
  results(); new MutationObserver(results).observe(res, { childList: true }); new MutationObserver(results).observe(chart, { childList: true });
})();
