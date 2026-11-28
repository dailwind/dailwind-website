/* Corpus-Toolkit look for every toolkit (Nov 2026). Runs before the tool's own scripts finish
   and only rearranges the page around them: a hero at the top (private pill, big title, the
   three steps as tiles), numbered white cards, the Cite button at the bottom. Each toolkit keeps
   its own controls, ids and behaviour; the colour comes from --ck-accent on <body>. */
(function () {
  'use strict';
  var d = document, body = d.body;
  if (!body || !body.hasAttribute('data-ck-skin')) return;
  var q = function (s, el) { return (el || d).querySelector(s); };
  var qa = function (s, el) { return Array.prototype.slice.call((el || d).querySelectorAll(s)); };

  /* hero: the tool's own title block, moved to the top and given the private pill and step tiles */
  var hero = q('.language-title, .prep-title, section.intro');
  if (hero) {
    hero.classList.add('ckx-hero');
    var copy = hero.firstElementChild && hero.firstElementChild.tagName === 'DIV' ? hero.firstElementChild : hero;
    var pill = d.createElement('p'); pill.className = 'ck-kicker';
    pill.innerHTML = '<span class="ck-dot" aria-hidden="true"></span>Private · runs on your device';
    copy.insertBefore(pill, copy.firstChild);
    var layout = q('.prep-layout') || q('.desktop-window');
    if (layout && layout.contains(hero)) layout.parentNode.insertBefore(hero, layout);
    var steps = qa('.language-steps article');
    if (steps.length) {
      var tiles = d.createElement('div'); tiles.className = 'ck-stats'; tiles.setAttribute('aria-hidden', 'true');
      steps.slice(0, 3).forEach(function (a, i) {
        var t = d.createElement('div'); t.className = 'ck-stat';
        var b = d.createElement('strong'); b.textContent = String(i + 1);
        var s = d.createElement('span'); s.textContent = (a.querySelector('p') || a).textContent.trim().replace(/\.$/, '');
        t.append(b, s); tiles.append(t);
      });
      hero.append(tiles);
    }
  }

  /* numbered white cards */
  var cards = qa('.prep-sidebar, .language-panel, .prep-panel, main section.panel');
  cards.forEach(function (c) {
    c.classList.add('ck-card');
    var h = c.querySelector('h2');
    if (!h || h.closest('.ck-card') !== c || h.querySelector('.ck-num')) return;
    var n = d.createElement('span'); n.className = 'ck-num'; n.setAttribute('aria-hidden', 'true');
    h.insertBefore(n, h.firstChild); h.classList.add('ck-h');
  });

  /* the status line */
  qa('.language-status, .prep-status, main > .status').forEach(function (s) { s.classList.add('ck-status'); });

  /* Cite at the bottom, next to the page's own footer links */
  var foot = q('.language-footer') || q('main footer') || q('.prep-main footer') || qa('footer').filter(function (f) { return !f.closest('.dw-site-header'); })[0];
  var spot = d.createElement('span'); spot.className = 'ck-cite'; spot.setAttribute('data-cite-here', '');
  if (foot) { foot.classList.add('ck-footer'); foot.append(spot); }
  else { var main = q('.language-main, .prep-main, main'); var f = d.createElement('div'); f.className = 'ck-footer'; f.append(spot); if (main) main.append(f); }
  function moveCite() {
    var end = q('.dsh-local-end');
    if (end && end.children.length) while (end.firstChild) spot.append(end.firstChild);
  }
  moveCite(); setTimeout(moveCite, 0); setTimeout(moveCite, 400); setTimeout(moveCite, 1500);
  d.addEventListener('DOMContentLoaded', moveCite);
})();
