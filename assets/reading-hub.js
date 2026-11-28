/* Reading Room v2 (Nov 2026): today's date, "2 days ago" times, search + category pills,
   the stacked "Featured" deck (auto-plays, swipe or tap a card behind), share buttons and
   gentle reveal-on-scroll. Works on the list page and on every article page. */
(function () {
  'use strict';
  var doc = document, root = doc.querySelector('.rh');
  if (!root) return;
  doc.documentElement.classList.add('rh-js');
  var $$ = function (s, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(s)); };

  /* today's date and relative times */
  var today = doc.querySelector('[data-rh-today]');
  if (today) try { today.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) {}
  $$('[data-rh-ago]').forEach(function (t) {
    var d = new Date(t.getAttribute('datetime') + 'T12:00:00');
    if (isNaN(d)) return;
    var days = Math.round((Date.now() - d) / 864e5), txt;
    if (days < 1) txt = 'Today'; else if (days === 1) txt = 'Yesterday';
    else if (days < 7) txt = days + ' days ago'; else if (days < 30) { var w = Math.round(days / 7); txt = w + (w === 1 ? ' week ago' : ' weeks ago'); }
    else return;
    t.title = t.textContent; t.textContent = txt;
  });

  /* toast + share */
  var toastEl = doc.querySelector('.rh-toast'), toastT = 0;
  function toast(msg) { if (!toastEl) return; toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { toastEl.hidden = true; }, 2200); }
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-share]');
    if (!b) return;
    e.preventDefault();
    var url = root.classList.contains('rh-read') ? location.href.split('#')[0] : new URL(b.getAttribute('data-share'), location.href).href;
    var title = b.getAttribute('data-title') || doc.title;
    if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Link copied'); }, function () { toast(url); });
    else toast(url);
  });

  /* search + category pills (list page) */
  var input = doc.getElementById('article-search'), rows = $$('[data-article-row]'), count = doc.getElementById('article-count'), empty = doc.getElementById('article-no-results');
  var pills = $$('[data-rh-cat]'), cat = 'all';
  function filter() {
    var q = input ? input.value.trim().toLocaleLowerCase() : '', shown = 0;
    rows.forEach(function (r) {
      var okCat = cat === 'all' || (cat === 'pdf' ? r.dataset.format === 'pdf' : r.dataset.cat === cat);
      var ok = okCat && (!q || r.dataset.search.indexOf(q) > -1);
      r.hidden = !ok; if (ok) shown++;
    });
    if (count) count.textContent = shown + (shown === 1 ? ' piece' : ' pieces');
    if (empty) empty.hidden = !rows.length || shown > 0;
  }
  pills.forEach(function (p) {
    p.addEventListener('click', function () {
      cat = p.dataset.rhCat;
      pills.forEach(function (x) { var on = x === p; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
      filter();
      if (cat !== 'all') { var all = doc.getElementById('rh-all'); if (all && all.getBoundingClientRect().top > innerHeight) all.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
  });
  if (input) input.addEventListener('input', function () { filter(); });
  var sBtn = doc.querySelector('[data-rh-search-toggle]'), sBox = doc.getElementById('rh-search');
  if (sBtn && sBox) sBtn.addEventListener('click', function () {
    var open = sBox.hidden; sBox.hidden = !open; sBtn.setAttribute('aria-expanded', String(open));
    if (open) input.focus(); else { input.value = ''; filter(); }
  });
  if (rows.length) filter();

  /* featured deck */
  var deck = doc.querySelector('[data-rh-deck]');
  if (deck) {
    var cards = $$('.rh-dcard', deck), n = cards.length, front = 0, timer = 0, hold = false;
    var dotsBox = doc.querySelector('[data-rh-dots]'), dots = [];
    function place() {
      cards.forEach(function (c, i) { var pos = (i - front + n) % n; c.dataset.pos = String(pos); c.setAttribute('aria-hidden', pos === 0 ? 'false' : 'true'); });
      dots.forEach(function (d, i) { d.setAttribute('aria-current', i === front ? 'true' : 'false'); });
    }
    function go(i) { var old = cards[front]; front = (i + n) % n; if (old && old !== cards[front]) { old.classList.add('is-leaving'); setTimeout(function () { old.classList.remove('is-leaving'); }, 700); } place(); }
    function auto() { clearTimeout(timer); timer = setTimeout(function () { if (!hold && !doc.hidden) go(front + 1); auto(); }, 5200); }
    if (dotsBox && n > 1) cards.forEach(function (c, i) {
      var d = doc.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', 'Show featured piece ' + (i + 1));
      d.addEventListener('click', function () { go(i); auto(); }); dotsBox.append(d); dots.push(d);
    });
    cards.forEach(function (c, i) { c.addEventListener('click', function (e) { if (c.dataset.pos !== '0') { e.preventDefault(); go(i); auto(); } }); });
    deck.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hold = true; });
    deck.addEventListener('pointerleave', function () { hold = false; });
    var sx = null;
    deck.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    deck.addEventListener('touchend', function (e) { if (sx === null) return; var dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 40) { go(front + (dx < 0 ? 1 : -1)); auto(); } }, { passive: true });
    place(); if (n > 1) auto();
  }

  /* reveal on scroll */
  var items = $$('.rh-card, .rh-mini, .rh-submit, .rh-latest');
  if ('IntersectionObserver' in window) {
    items.forEach(function (el, i) { el.classList.add('rh-reveal'); el.style.setProperty('--d', (i % 3) * 90 + 'ms'); });
    var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('rh-in'); io.unobserve(x.target); } }); }, { rootMargin: '0px 0px -40px 0px' });
    items.forEach(function (el) { io.observe(el); });
  }
})();
