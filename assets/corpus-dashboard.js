/* Corpus Toolkit as a dashboard (Nov 2026 preview): a workspace hero with live corpus numbers,
   white rounded cards, a dark quick-start card. Visual only — every tool works as before. */
(function () {
  'use strict';
  var head = document.querySelector('.workspace-heading');
  if (!head) return;
  document.body.classList.add('cdash');
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  var hr = new Date().getHours();
  var eyebrow = head.querySelector('.eyebrow');
  if (eyebrow) eyebrow.textContent = (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening') + ' · Private by default';

  var lines = el('div', 'cd-kwic');
  lines.setAttribute('aria-hidden', 'true');
  [['the evidence', 'suggests', 'that the corpus'], ['in a large', 'corpus', 'of spoken English'], ['the frequency of', 'patterns', 'across registers'],
   ['collocates of', 'research', 'in academic prose'], ['compared with a', 'reference', 'corpus of news']].forEach(function (l) {
    var r = el('div'); r.append(el('span', '', l[0]), el('b', '', l[1]), el('span', '', l[2])); lines.append(r);
  });

  var tools = document.querySelectorAll('#tool-nav .tool-btn').length;
  var strip = el('div', 'cd-strip');
  function stat(label, id, sub) {
    var d = el('div', 'cd-stat'); var v = el('strong', '', '0'); if (id) v.id = id;
    d.append(el('span', '', label), v, el('small', '', sub)); strip.append(d); return v;
  }
  var tok = stat('Target corpus', 'cd-tokens', 'tokens');
  var fil = stat('Files', 'cd-files', 'in this workspace');
  stat('Analyses', null, 'ready to run').textContent = String(tools || 20);
  stat('On device', null, 'nothing uploaded').textContent = '100%';
  head.append(lines, strip);

  var srcTok = document.getElementById('token-count'), srcFil = document.getElementById('file-count');
  function sync() {
    if (srcTok) tok.textContent = srcTok.textContent.trim() || '0';
    if (srcFil) fil.textContent = (srcFil.textContent.match(/[\d,.]+/) || ['0'])[0];
  }
  sync();
  [srcTok, srcFil].forEach(function (n) { if (n) new MutationObserver(sync).observe(n, { childList: true, characterData: true, subtree: true }); });
})();
