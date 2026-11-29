/* Dailwind Journals library (Nov 2026): greeting + live clock, sections, search (with voice where
   the browser offers it), Carousel/Gallery views, taking a book off the shelf, "now reading" with
   an auto-advance ring, a random pick, share, and a small reading streak kept in this browser. */
(function () {
  'use strict';
  var d = document, room = d.querySelector('.jl-room');
  if (!room) return;
  var $ = function (s, el) { return (el || d).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || d).querySelectorAll(s)); };
  var books = $$('[data-jl-book]'), rows = $$('[data-jl-row]');
  var store = { get: function (k, v) { try { var x = localStorage.getItem('dj-' + k); return x === null ? v : JSON.parse(x); } catch (e) { return v; } },
                set: function (k, v) { try { localStorage.setItem('dj-' + k, JSON.stringify(v)); } catch (e) {} } };

  /* greeting and clock */
  var greet = $('[data-jl-greet]'), clock = $('[data-jl-clock]');
  function tick() {
    var now = new Date(), h = now.getHours();
    if (greet) greet.textContent = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    if (clock) clock.textContent = String(h).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  }
  tick(); setInterval(tick, 15000);

  /* streak, pieces today, reading time (this browser only) */
  var today = new Date().toISOString().slice(0, 10);
  var st = store.get('streak', { last: '', days: 0 });
  if (st.last !== today) {
    var y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    st = { last: today, days: st.last === y ? st.days + 1 : 1 }; store.set('streak', st);
  }
  var opened = store.get('opened', { day: today, n: 0, min: 0 });
  if (opened.day !== today) opened = { day: today, n: 0, min: 0 };
  function paintStats() {
    var s = $('[data-jl-streak]'), t = $('[data-jl-today]'), m = $('[data-jl-time]');
    if (s) s.textContent = st.days + (st.days === 1 ? ' day' : ' days');
    if (t) t.textContent = opened.n;
    if (m) m.textContent = opened.min + ' min';
  }
  paintStats();
  var started = Date.now();
  window.addEventListener('pagehide', function () {
    var add = Math.round((Date.now() - started) / 60000);
    if (add) { opened.min += add; store.set('opened', opened); }
  });
  function countOpen() { opened.n += 1; store.set('opened', opened); }

  /* writer faces on the invite button */
  var faces = $('[data-jl-faces]'), seen = {}, cols = ['#c2410c', '#2563eb', '#16a34a', '#9333ea', '#db2777'];
  if (faces) books.forEach(function (b) {
    var a = b.dataset.author; if (seen[a] || Object.keys(seen).length >= 3) return; seen[a] = 1;
    var i = d.createElement('i'); i.textContent = b.dataset.initials; i.style.setProperty('--c', cols[Object.keys(seen).length % cols.length]); faces.append(i);
  });

  /* choose a book */
  var nowAv = $('[data-jl-now-av]'), nowAuthor = $('[data-jl-now-author]'), nowTitle = $('[data-jl-now-title]'), nowLink = $('[data-jl-now-link]');
  var cur = null;
  function visible() { return books.filter(function (b) { return !b.hidden; }); }
  function open(b, scroll) {
    if (!b) return;
    books.forEach(function (x) { x.classList.toggle('is-open', x === b); });
    cur = b;
    nowAv.textContent = b.dataset.initials; nowAuthor.textContent = b.dataset.author;
    nowTitle.textContent = '“' + b.dataset.title + '”'; nowLink.href = b.dataset.url;
    if (scroll) { var sh = $('[data-jl-shelf]'); if (sh.scrollWidth > sh.clientWidth) { var br = b.getBoundingClientRect(), sr = sh.getBoundingClientRect(); sh.scrollTo({ left: sh.scrollLeft + (br.left - sr.left) - (sr.width - br.width) / 2, behavior: 'smooth' }); } }
    restartRing();
  }
  books.forEach(function (b) {
    $('.jl-spine', b).addEventListener('click', function () { open(b, true); });
    $('.jl-cover', b).addEventListener('click', function (e) {
      if (room.classList.contains('is-gallery') && cur !== b) { e.preventDefault(); open(b, true); return; }
      countOpen();
    });
  });
  nowLink.addEventListener('click', function () { countOpen(); });
  rows.forEach(function (r) { r.addEventListener('click', countOpen); });

  /* next, with a ring that fills while it waits */
  var ring = $('[data-jl-ring]'), wait = 9000, hold = false, fallback = 0;
  /* The ring is a CSS animation (no per-frame script); it pauses on hover and while the room is off screen. */
  function restartRing() {
    if (!ring) { clearTimeout(fallback); fallback = setTimeout(next, wait); return; }
    ring.classList.remove('is-run'); void ring.getBoundingClientRect(); ring.classList.add('is-run');
  }
  if (ring) ring.addEventListener('animationend', function (e) { if (e.animationName === 'jlHalfL') next(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { room.classList.toggle('is-off', !en[0].isIntersecting); }).observe(room);
  function next() { var v = visible(); if (!v.length) return; var i = v.indexOf(cur); open(v[(i + 1) % v.length], true); }
  $('[data-jl-next]').addEventListener('click', next);
  room.addEventListener('pointerover', function (e) { if (e.pointerType === 'mouse' && e.target.closest('.jl-shelf,.jl-now,.jl-bar,.jl-side')) { hold = true; room.classList.add('is-hold'); } });
  room.addEventListener('pointerout', function (e) { if (e.pointerType === 'mouse') { hold = false; room.classList.remove('is-hold'); } });

  /* sections + search */
  var section = 'all', input = d.getElementById('article-search'), empty = $('[data-jl-empty]'), count = d.getElementById('article-count'), none = d.getElementById('article-no-results');
  function filter() {
    var q = (input.value || '').trim().toLocaleLowerCase(), shown = 0;
    books.forEach(function (b, k) {
      var ok = (section === 'all' || b.dataset.section === section) && (!q || b.dataset.search.indexOf(q) > -1);
      b.hidden = !ok; if (rows[k]) rows[k].hidden = !ok; if (ok) shown++;
    });
    empty.hidden = shown > 0;
    if (count) count.textContent = shown + (shown === 1 ? ' piece' : ' pieces');
    if (none) none.hidden = shown > 0 || !books.length;
    if (!cur || cur.hidden) open(visible()[Math.min(2, visible().length - 1)] || visible()[0]);
  }
  $$('[data-jl-section]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      section = btn.dataset.jlSection;
      $$('[data-jl-section]').forEach(function (x) { var on = x === btn; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
      cur = null; filter();
    });
  });
  input.addEventListener('input', function () { cur = null; filter(); });

  /* voice search, where the browser has it */
  var mic = $('[data-jl-voice]'), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) mic.addEventListener('click', function () { input.focus(); });
  else mic.addEventListener('click', function () {
    var r = new SR(); r.lang = 'en-US'; r.interimResults = false; mic.classList.add('is-on');
    r.onresult = function (e) { input.value = e.results[0][0].transcript; input.dispatchEvent(new Event('input')); };
    r.onend = function () { mic.classList.remove('is-on'); };
    try { r.start(); } catch (e) { mic.classList.remove('is-on'); }
  });

  /* random piece */
  $('[data-jl-random]').addEventListener('click', function () {
    var v = visible(); if (!v.length) return;
    var b = v[Math.floor(Math.random() * v.length)]; countOpen(); location.href = b.dataset.url;
  });

  /* carousel / gallery */
  $$('[data-jl-view]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var g = btn.dataset.jlView === 'gallery';
      room.classList.toggle('is-gallery', g);
      $$('[data-jl-view]').forEach(function (x) { var on = x === btn; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
      store.set('view', btn.dataset.jlView);
    });
  });
  if (store.get('view', 'carousel') === 'gallery') { var gb = $('[data-jl-view="gallery"]'); if (gb) gb.click(); }

  /* share */
  var toast = d.querySelector('.rh-toast'), tt = 0;
  function say(m) { if (!toast) return; toast.textContent = m; toast.hidden = false; clearTimeout(tt); tt = setTimeout(function () { toast.hidden = true; }, 2200); }
  $$('[data-share]').forEach(function (b) {
    b.addEventListener('click', function () {
      var url = location.href.split('#')[0];
      if (navigator.share) navigator.share({ title: 'Dailwind Journals', url: url }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { say('Link copied'); });
    });
  });

  filter();
  restartRing();
})();
/* Keep the room tucked exactly under the see-through header. */
(()=>{const h=document.querySelector('.header');if(!h)return;const f=()=>document.body.style.setProperty('--jl-hh',h.offsetHeight+'px');f();addEventListener('resize',f,{passive:true});})();
