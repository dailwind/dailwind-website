/* Corpus Toolkit, Crextio-style workspace (Nov 2026): a welcome line, the three steps as
   status pills, big live numbers, soft glass cards. Visual only — every tool works as before. */
(function () {
  'use strict';
  var head = document.querySelector('.workspace-heading');
  if (!head) return;
  document.body.classList.add('cdash');
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function svg(d) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = d; return s;
  }
  var hr = new Date().getHours();
  var eyebrow = head.querySelector('.eyebrow');
  if (eyebrow) eyebrow.textContent = (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening') + ' — welcome to your corpus';

  var nums = el('div', 'cx-nums');
  function num(icon, label) {
    var d = el('div', 'cx-num'), v = el('strong', '', '0'), l = el('span', 'cx-num-label');
    var ic = el('i', 'cx-num-icon'); ic.append(svg(icon));
    l.append(ic, document.createTextNode(label));
    d.append(v, l); nums.append(d); return v;
  }
  var tok = num('<path d="M5 7h14M5 12h14M5 17h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>', 'Tokens');
  var fil = num('<path d="M7 3.5h7l4.5 4.5v12.5H7z M14 3.5V8h4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>', 'Files');
  num('<path d="M5 19V11M10 19V5M15 19v-6M20 19V9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>', 'Analyses').textContent = String(document.querySelectorAll('#tool-nav .tool-btn').length || 23);
  head.append(nums);

  var srcTok = document.getElementById('token-count'), srcFil = document.getElementById('file-count');
  function sync() {
    if (srcTok) tok.textContent = srcTok.textContent.trim() || '0';
    if (srcFil) fil.textContent = (srcFil.textContent.match(/[\d,.]+/) || ['0'])[0];
  }
  sync();
  // the dark quick-start card carries a live task list of the three steps (like an onboarding list)
  function tasks(tries) {
  var guide = document.querySelector('.dailwind-guide');
  var stepsNav = document.querySelector('.dw-steps');
  if (!(guide && stepsNav && stepsNav.querySelector('ol > li'))) { if (tries < 40) setTimeout(function () { tasks(tries + 1); }, 150); return; }
  if (guide.querySelector('.cx-tasks')) return;
  {
    var box = el('div', 'cx-tasks');
    var th = el('div', 'cx-tasks-head');
    var count = el('strong', '', '0/3');
    th.append(el('span', '', 'Your progress'), count);
    var ul = el('div', 'cx-task-list');
    box.append(th, ul);
    var icons = ['<path d="M7 3.5h7l4.5 4.5v12.5H7z M14 3.5V8h4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
      '<circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m15.5 15.5 4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      '<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'];
    var items = Array.prototype.slice.call(stepsNav.querySelectorAll('ol > li')).map(function (li, i) {
      var row = el('div', 'cx-task'); row.setAttribute('role', 'button'); row.tabIndex = 0; row.dataset.noUi = '1';
      var ic = el('i', 'cx-task-icon'); ic.append(svg(icons[i] || icons[0]));
      var tx = el('span', 'cx-task-text');
      tx.append(el('b', '', (li.querySelector('.dw-step-text b') || {}).textContent || ''), el('small', '', (li.querySelector('.dw-step-text small') || {}).textContent || ''));
      row.append(ic, tx, el('i', 'cx-task-check'));
      row.addEventListener('click', function () { var b = li.querySelector('button'); if (b) b.click(); });
      row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); } });
      ul.append(row);
      return { li: li, row: row };
    });
    function paint() {
      var done = 0;
      items.forEach(function (x) {
        var d = x.li.classList.contains('is-done'); if (d) done++;
        x.row.classList.toggle('is-done', d);
        x.row.classList.toggle('is-current', x.li.classList.contains('is-current'));
      });
      count.textContent = done + '/' + items.length;
    }
    paint();
    new MutationObserver(paint).observe(stepsNav, { attributes: true, subtree: true, attributeFilter: ['class'] });
    var intro = guide.querySelector('.guide-intro');
    (intro || guide.firstElementChild).after(box);
  }
  }
  tasks(0);
  [srcTok, srcFil].forEach(function (n) { if (n) new MutationObserver(sync).observe(n, { childList: true, characterData: true, subtree: true }); });
})();
