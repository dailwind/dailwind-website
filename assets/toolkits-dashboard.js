/* Toolkits page as a dashboard (Nov 2026): a workspace hero with the search box and quick
   numbers, a "toolkits by category" chart, an on-device gauge and recently used tools.
   Built from the cards already on the page, so new toolkits appear here automatically.
   Does nothing on pages without the toolkit finder. */
(function () {
  'use strict';
  var hero = document.querySelector('.finder-hero');
  var form = document.getElementById('toolkit-search-form');
  if (!hero || !form) return;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var cards = Array.prototype.slice.call(document.querySelectorAll('.toolkit-card[data-toolkit]'));
  var cats = Array.prototype.slice.call(document.querySelectorAll('.finder-categories button[data-finder-category]'))
    .filter(function (b) { return b.dataset.finderCategory !== 'All'; })
    .map(function (b) {
      var n = parseInt((b.querySelector('.finder-chip-count') || {}).textContent, 10) || 0;
      return { name: b.dataset.finderCategory, count: n, btn: b };
    });
  var local = cards.filter(function (c) { return c.querySelector('.is-on-device'); }).length;
  var nameOf = function (c) { return (c.querySelector('h3') || {}).textContent || ''; };

  document.body.classList.add('tk-dash');
  var dash = el('section', 'tkd wrap');
  dash.setAttribute('aria-label', 'Toolkits overview');

  /* 1. Workspace hero */
  var h = el('div', 'tkd-card tkd-hero');
  var bg = el('div', 'tkd-hero-lines');
  bg.setAttribute('aria-hidden', 'true');
  [['the evidence', 'suggests', 'that the corpus'], ['in a large', 'corpus', 'of spoken English'], ['frequency of', 'patterns', 'across registers'],
   ['collocates of', 'research', 'in academic prose'], ['a reference', 'corpus', 'for comparison'], ['the keyness', 'of words', 'in each text']]
    .forEach(function (l) {
      var r = el('div', 'tkd-kwic');
      r.append(el('span', '', l[0]), el('b', '', l[1]), el('span', '', l[2]));
      bg.append(r);
    });
  var hr = new Date().getHours();
  var hi = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  var copy = el('div', 'tkd-hero-copy');
  copy.append(el('p', 'tkd-hello', hi + ' · Dailwind Toolkits'), el('h1', 'tkd-title', 'Research Workspace'),
    el('p', 'tkd-sub', 'Describe your task. We match the right toolkit — privately, on your device.'));
  copy.append(form);
  var stats = el('div', 'tkd-stats');
  [[cards.length, 'Toolkits', 'ready to use'], [cats.length, 'Categories', 'of research work'], [local, 'On device', 'no file uploads'], ['0', 'Accounts', 'needed to start']]
    .forEach(function (s) {
      var d = el('div', 'tkd-stat');
      d.append(el('span', 'tkd-stat-label', s[1]), el('strong', '', String(s[0])), el('small', '', s[2]));
      stats.append(d);
    });
  h.append(bg, copy, stats);

  /* 2. Toolkits by category (bars; a click filters the list below) */
  var chart = el('div', 'tkd-card tkd-chart');
  var top = el('div', 'tkd-card-head');
  var t = el('div');
  t.append(el('h2', '', 'Toolkits by category'), el('p', '', 'Tap a bar to show that category'));
  top.append(t);
  var big = el('div', 'tkd-big');
  big.append(el('strong', '', String(cards.length)), el('span', '', 'toolkits'));
  var bars = el('div', 'tkd-bars');
  var max = Math.max.apply(null, cats.map(function (c) { return c.count; }).concat([1]));
  cats.forEach(function (c, i) {
    var b = el('button', 'tkd-bar');
    b.type = 'button';
    b.setAttribute('aria-label', c.name + ': ' + c.count + ' toolkits');
    var col = el('span', 'tkd-bar-col');
    var fill = el('span', 'tkd-bar-fill');
    fill.style.height = Math.max(8, Math.round(c.count / max * 100)) + '%';
    fill.style.animationDelay = (i * 60) + 'ms';
    var num = el('em', '', String(c.count));
    col.append(fill, num);
    b.append(col, el('small', '', c.name.replace(/ & .*/, '').replace(/^Writing.*/, 'Writing').replace(/^Catalogue.*/, 'Catalogue')));
    b.addEventListener('click', function () {
      c.btn.click();
      var lib = document.querySelector('.finder-library');
      if (lib) lib.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    bars.append(b);
  });
  chart.append(top, big, bars);

  /* 3. On-device gauge */
  var gauge = el('div', 'tkd-card tkd-gauge');
  var gh = el('div', 'tkd-card-head');
  var gt = el('div');
  gt.append(el('h2', '', 'Private by design'), el('p', '', 'Toolkits that never upload your files'));
  gh.append(gt);
  var pct = cards.length ? Math.round(local / cards.length * 100) : 0;
  var ring = el('div', 'tkd-ring');
  ring.style.setProperty('--p', pct);
  var ringIn = el('div', 'tkd-ring-in');
  ringIn.append(el('strong', '', pct + '%'), el('span', '', local + ' of ' + cards.length + ' on device'));
  ring.append(ringIn);
  gauge.append(gh, ring);

  /* 4. Recently used */
  var rec = el('div', 'tkd-card tkd-recent tkd-dark');
  var rh = el('div', 'tkd-card-head');
  var rt = el('div');
  rt.append(el('h2', '', 'Recently used'), el('p', '', 'Saved in this browser only'));
  rh.append(rt);
  rec.append(rh);
  var list = [];
  try { list = JSON.parse(localStorage.getItem('dailwind:recentTools') || '[]'); } catch (e) {}
  var bySlug = {};
  cards.forEach(function (c) { bySlug[c.dataset.toolkit] = c; });
  list = list.filter(function (x) { return x && bySlug[x.slug]; }).slice(0, 4);
  if (list.length) {
    var ul = el('div', 'tkd-recent-list');
    list.forEach(function (x) {
      var c = bySlug[x.slug], a = el('a', 'tkd-recent-item');
      a.href = (c.querySelector('a.button') || {}).getAttribute ? c.querySelector('a.button').getAttribute('href') : '../' + x.slug + '/';
      var sym = c.querySelector('.toolkit-symbol'), art = sym && sym.querySelector('img');
      var ic = el('span', 'tkd-recent-icon' + (art ? ' has-art' : ''), art ? '' : ((sym || {}).textContent || '').trim());
      if (art) { var im = art.cloneNode(); im.removeAttribute('loading'); ic.append(im); }
      else ic.style.background = 'linear-gradient(135deg,' + (c.style.getPropertyValue('--t1') || '#555') + ',' + (c.style.getPropertyValue('--t2') || '#888') + ')';
      var tx = el('span', 'tkd-recent-text');
      tx.append(el('b', '', nameOf(c).replace(/^Dailwind\s+/, '')), el('small', '', ((c.querySelector('.toolkit-task') || {}).textContent || '')));
      a.append(ic, tx, el('i', 'tkd-arrow', '↗'));
      ul.append(a);
    });
    rec.append(ul);
    var clr = el('button', 'tkd-recent-clear', 'Clear');
    clr.type = 'button';
    clr.setAttribute('aria-label', 'Clear recently used tools');
    clr.addEventListener('click', function () {
      try { localStorage.removeItem('dailwind:recentTools'); } catch (e) {}
      var old = document.querySelector('.finder-recent'); if (old) old.remove();
      ul.remove(); clr.remove();
      rec.append(el('p', 'tkd-empty', 'Tools you open will appear here, so you can jump straight back in.'));
    });
    rh.append(clr);
  } else {
    rec.append(el('p', 'tkd-empty', 'Tools you open will appear here, so you can jump straight back in.'));
  }

  var side = el('div', 'tkd-side');
  var pair = el('div', 'tkd-pair');
  pair.append(gauge, rec);
  side.append(chart, pair);
  dash.append(h, side);
  hero.after(dash);

  /* the toolkit cards get a round ↗ button in the corner */
  cards.forEach(function (c) {
    var link = c.querySelector('a.button');
    var top = c.querySelector('.toolkit-card-top');
    if (!link || !top || top.querySelector('.tkd-go')) return;
    var go = el('a', 'tkd-go', '↗');
    go.href = link.getAttribute('href');
    go.setAttribute('aria-label', 'Open ' + nameOf(c));
    go.tabIndex = -1;
    top.append(go);
  });
})();
