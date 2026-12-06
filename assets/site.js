// Aria AI: the behaviours the kit does not carry.
// 1. The nav turns warm white with a soft blur once the page leaves the top.
// 2. The hero film: a lighter file on small screens; nothing plays under reduced motion.
// 3. The footer height, so the demo band above it fills the rest of the last screen.
// 4. The autonomy steps: one step per scroll on desktop.
// 5. The pager: every section is one screen, and one wheel gesture, swipe or key moves exactly one section.
(function () {
  var nav = document.querySelector('header.nav');
  if (nav) {
    var onScroll = function () { nav.classList.toggle('is-scrolled', window.scrollY > 24); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  var film = document.querySelector('video[data-film]');
  if (!film) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var small = window.matchMedia('(max-width: 900px)');
  if (reduce.matches) return;
  film.src = small.matches ? film.getAttribute('data-src-sm') : film.getAttribute('data-src');
  film.muted = true;
  var play = function () { var p = film.play(); if (p && p.catch) p.catch(function () {}); };
  play();
  document.addEventListener('visibilitychange', function () { if (document.hidden) film.pause(); else play(); });
})();

(function () {
  var f = document.querySelector('footer.closing'); if (!f) return;
  function set() { document.documentElement.style.setProperty('--foot-h', f.offsetHeight + 'px'); }
  set(); window.addEventListener('resize', set); window.addEventListener('load', set);
})();

// 4. Autonomy steps. On desktop the pager asks this section to advance a step before it leaves the section.
(function () {
  var sec = document.querySelector('[data-scrolly]');
  if (!sec) return;
  var steps = sec.querySelectorAll('.scrolly__steps li'), cards = sec.querySelectorAll('.sc-card');
  var stacked = window.matchMedia('(max-width: 1023px), (prefers-reduced-motion: reduce)');
  var cur = 0;
  function show(i) {
    cur = Math.max(0, Math.min(steps.length - 1, i));
    steps.forEach(function (s, k) { s.classList.toggle('sc-on', stacked.matches || k === cur); });
    cards.forEach(function (c, k) { c.classList.toggle('sc-on', stacked.matches || k === cur); });
    sec.style.setProperty('--sp', ((cur + 1) / steps.length).toFixed(3));
  }
  show(0);
  stacked.addEventListener('change', function () { show(cur); });
  steps.forEach(function (s, k) { s.addEventListener('click', function () { show(k); }); });
  // returns true when the step changed, so the page stays put
  sec.__step = function (dir) {
    if (stacked.matches) return false;
    var next = cur + dir;
    if (next < 0 || next >= steps.length) return false;
    show(next); return true;
  };
  sec.__reset = function (dir) { if (!stacked.matches) show(dir > 0 ? 0 : steps.length - 1); };
})();

// 5. The pager. Pages marked data-free-scroll (blog, articles, posts) scroll normally.
(function () {
  var root = document.documentElement;
  if (root.hasAttribute('data-free-scroll')) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var pages = [], tops = [], busy = false, quietAt = 0, lastWheel = 0;
  // presses and separate scrolls that arrive while a move is still running are queued, not dropped: a double press or
  // a double scroll moves two sections. At most two wait; pressing the other way replaces them.
  var pending = 0, chain = false;
  function queue(dir) { pending = (pending && (pending > 0) !== (dir > 0)) ? dir : Math.max(-2, Math.min(2, pending + dir)); }
  function drain() {
    if (!pending) return;
    var d = pending > 0 ? 1 : -1; pending -= d;
    var before = window.scrollY; chain = true; step(d); chain = false;
    if (!busy && Math.abs(window.scrollY - before) < 2) pending = 0;   // at the end of the page: nothing left to do
  }
  var navH = function () { var n = document.querySelector('header.nav'); return n ? n.offsetHeight : 0; };

  function measure() {
    var list = [].slice.call(document.querySelectorAll('main > section'));
    var max = root.scrollHeight - window.innerHeight;
    pages = []; tops = [];
    list.forEach(function (s) {
      var top = s.getBoundingClientRect().top + window.scrollY - (s.classList.contains('hero') ? 0 : navH());
      top = Math.max(0, Math.min(max, Math.round(top)));
      if (!tops.length || top > tops[tops.length - 1] + 2) { pages.push(s); tops.push(top); }
    });
    // the footer, when it does not fit under the demo band: stop with the footer's top just under the nav, so the
    // band above it is fully out of view rather than cut in half (a footer taller than the window then moves on
    // a screen at a time like any tall section)
    var foot = document.querySelector('footer.closing');
    if (foot && tops.length && max > tops[tops.length - 1] + 2) {
      var ft = Math.max(0, Math.min(max, Math.round(foot.getBoundingClientRect().top + window.scrollY - navH())));
      if (ft > tops[tops.length - 1] + 2) { pages.push(foot); tops.push(ft); }
      else { pages.push(foot); tops.push(max); }
    }
  }
  function index() {
    var y = window.scrollY, best = 0;
    for (var i = 0; i < tops.length; i++) if (tops[i] <= y + 4) best = i;
    return best;
  }
  // ease-in-out sine: the gentlest S-curve, no sudden surge in the middle, so a move never feels like a jump
  // ease-out: the page moves the instant the user scrolls, then settles softly
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  // where the page stands when a section's last line meets the bottom of the window (= its top when it fits)
  function endOf(i) {
    var s = pages[i]; if (!s) return tops[i];
    var max = root.scrollHeight - window.innerHeight;
    var e = Math.round(s.getBoundingClientRect().bottom + window.scrollY - window.innerHeight);
    return Math.max(tops[i], Math.min(max, e));
  }
  function go(i, dir) {
    i = Math.max(0, Math.min(tops.length - 1, i));
    var target = pages[i];
    if (target && target.__reset) target.__reset(dir);
    // a section that scrolls on its own (overflow auto) starts at the near end; any other section is never
    // scrolled inside itself, so its heading can never slide up under the fixed nav
    if (target && target.scrollTop) {
      var own = /(auto|scroll)/.test(getComputedStyle(target).overflowY);
      target.scrollTop = own && dir < 0 ? target.scrollHeight : 0;
    }
    glide(tops[i], dir);
  }
  // never rest with a heading sliced by the fixed nav: moving down, carry it fully past the nav; moving up,
  // stop just above it so it shows whole
  function cleanStop(to, dir) {
    var nb = navH(), max = root.scrollHeight - window.innerHeight;
    var hs = [].slice.call(document.querySelectorAll('main h1, main h2, main h3'));
    for (var pass = 0; pass < 4; pass++) {
      var moved = false;
      for (var k = 0; k < hs.length; k++) {
        if (hs[k].closest('[hidden]')) continue;
        // measure the heading's text, not its box (a heading in a grid cell can stretch to the cell's height)
        var rg = document.createRange(); rg.selectNodeContents(hs[k]);
        var r = rg.getBoundingClientRect(); if (!r.height) continue;
        var top = r.top + window.scrollY - to, bot = r.bottom + window.scrollY - to;   // where it would sit at `to`
        if (top < nb - 2 && bot > nb - 4 && bot > 0) {
          var next = dir > 0 ? to + (bot - nb) + 6 : to - (nb - top) - 14;
          next = Math.max(0, Math.min(max, Math.round(next)));
          if (next !== to) { to = next; moved = true; }
        }
      }
      if (!moved) break;
    }
    return to;
  }
  function glide(to, dir) {
    to = cleanStop(to, dir);
    var from = window.scrollY;
    // never move against the gesture (at either end of the page)
    if ((dir > 0 && to < from - 2) || (dir < 0 && to > from + 2)) return;
    if (Math.abs(to - from) < 2) return;
    busy = true;
    if (reduce.matches) { window.scrollTo(0, to); busy = false; quietAt = Date.now() + 250; setTimeout(drain, 0); return; }
    // short hops are quick, longer ones take a little more time, never so long that the page feels slow;
    // a queued follow-on move is quicker, so a double press feels like one quick double jump
    var t0 = performance.now(), dur = Math.max(320, Math.min(520, 260 + Math.abs(to - from) * 0.25)), done = false;
    if (chain || pending) dur = Math.min(dur, 300);
    function finish() { if (done) return; done = true; window.scrollTo(0, to); busy = false; quietAt = Date.now() + 100; if (pending) setTimeout(drain, 0); }
    // if animation frames stop (a hidden tab), the move still completes and scrolling never stays locked
    var safety = setTimeout(finish, dur + 300);
    (function frame(now) {
      if (done) return;
      var k = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, from + (to - from) * ease(k));
      if (k < 1) requestAnimationFrame(frame); else { clearTimeout(safety); finish(); }
    })(t0);
  }
  // can this element (or one between it and the section) still scroll in this direction?
  function canScroll(el, dir) {
    var pageEl = pages[index()];
    while (el && el !== document.body && el !== root) {
      var cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) {
        if (dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 2 : el.scrollTop > 2) return true;
      }
      if (el === pageEl) break;
      el = el.parentElement;
    }
    return false;
  }
  function step(dir, target) {
    measure();
    var i = index(), cur = pages[i];
    if (cur && cur.__step && Math.abs(window.scrollY - tops[i]) < 4 && cur.__step(dir)) { busy = true; setTimeout(function () { busy = false; quietAt = Date.now() + 100; if (pending) drain(); }, 320); return; }
    // a section taller than the window (a long form on a short laptop screen): move through it a screen at a time
    var y = window.scrollY, end = endOf(i), screen = Math.max(200, window.innerHeight - navH() - 48);
    if (end > tops[i] + 4) {
      if (dir > 0 && y < end - 4) { glide(Math.min(end, y + screen), dir); return; }
      if (dir < 0 && y > tops[i] + 4) { glide(Math.max(tops[i], y - screen), dir); return; }
    }
    // between pages (after a scrollbar drag or a link), settle on the right one first
    if (Math.abs(window.scrollY - tops[i]) > 4 && dir < 0) { go(i, dir); return; }
    go(i + dir, dir);
  }
  function typing(el) { return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); }

  window.addEventListener('wheel', function (e) {
    if (e.ctrlKey || document.body.classList.contains('nav-locked')) return;
    var dir = e.deltaY > 0 ? 1 : e.deltaY < 0 ? -1 : 0;
    if (!dir) return;
    if (canScroll(e.target, dir)) return;
    e.preventDefault();
    var now = Date.now(), gap = now - lastWheel; lastWheel = now;
    // one gesture moves one section. A mouse-wheel notch after a short pause, or a fresh trackpad swipe after a real
    // pause, is a new gesture; the steady stream of a single swipe and its momentum is not.
    // one flick of a mouse wheel sends several notches a few dozen milliseconds apart, and a trackpad keeps
    // streaming while it coasts, so the wheel never queues a move: anything that arrives while a section is moving
    // is part of the same gesture and is dropped. The next scroll after the move lands moves the next section.
    var notch = Math.abs(e.deltaY) >= 40;
    var fresh = gap > (notch ? 150 : 400);
    if (busy) { pending = 0; return; }
    if (now < quietAt && !fresh) { quietAt = Math.max(quietAt, now + 120); return; }
    if (gap < 120 && Math.abs(e.deltaY) < 4) return;
    step(dir, e.target);
  }, { passive: false });

  window.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey || typing(document.activeElement) || document.body.classList.contains('nav-locked')) return;
    var k = e.key, dir = 0;
    if (k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey)) dir = 1;
    else if (k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey)) dir = -1;
    else if (k === 'Home') { e.preventDefault(); measure(); go(0, -1); return; }
    else if (k === 'End') { e.preventDefault(); measure(); go(tops.length - 1, 1); return; }
    if (!dir) return;
    if (canScroll(document.activeElement, dir)) return;
    e.preventDefault();
    // a press while a move is running waits its turn; holding a key down keeps one move queued, not dozens
    if (busy) { if (!e.repeat || !pending) queue(dir); return; }
    step(dir);
  });

  var ty = null, tTarget = null;
  // the open phone menu scrolls on its own; the page behind it never moves
  window.addEventListener('touchstart', function (e) { ty = document.body.classList.contains('nav-locked') || e.target.closest('header.nav') ? null : e.touches[0].clientY; tTarget = e.target; }, { passive: true });
  window.addEventListener('touchmove', function (e) {
    if (ty === null) return;
    var dir = ty - e.touches[0].clientY > 0 ? 1 : -1;
    if (!canScroll(tTarget, dir)) e.preventDefault();
  }, { passive: false });
  window.addEventListener('touchend', function (e) {
    if (ty === null) return;
    var dy = ty - e.changedTouches[0].clientY; ty = null;
    if (Math.abs(dy) < 40 || busy) return;
    var dir = dy > 0 ? 1 : -1;
    if (canScroll(tTarget, dir)) return;
    step(dir);
  }, { passive: true });

  // Settle: a scroll the pager did not drive (trackpad momentum, a scrollbar drag, the browser restoring
  // the position on Back) can stop between two screens, leaving a section half under the fixed nav.
  // When scrolling stops there, glide to the nearest clean resting point: a section's top, or, for a section
  // taller than the window, its bottom. Inside a section more than two screens tall any point is a fine rest.
  var settleT = 0;
  function settle() {
    if (busy || document.body.classList.contains('nav-locked')) return;
    measure();
    var y = window.scrollY, rests = [];
    for (var i = 0; i < tops.length; i++) {
      var e = endOf(i);
      if (e - tops[i] > window.innerHeight && y > tops[i] + 2 && y < e - 2) return;
      rests.push(tops[i]); if (e > tops[i] + 4) rests.push(cleanStop(e, 1));
    }
    var to = y, d = Infinity;
    rests.forEach(function (r) { var dd = Math.abs(r - y); if (dd < d) { d = dd; to = r; } });
    if (d <= 2) return;
    pages.forEach(function (s) { if (s && s.scrollTop && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s.scrollTop = 0; });
    glide(to, to > y ? 1 : -1);
  }
  window.addEventListener('scroll', function () {
    if (busy) return;
    clearTimeout(settleT);
    settleT = setTimeout(settle, 180);
  }, { passive: true });
  // browsers that report the end of a scroll (trackpad lift, scrollbar release) settle at once
  window.addEventListener('scrollend', function () { if (!busy) { clearTimeout(settleT); settleT = setTimeout(settle, 40); } }, { passive: true });

  measure();
  window.addEventListener('load', function () { measure(); settle(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) { measure(); settle(); } });
  window.addEventListener('resize', function () { measure(); if (!busy) window.scrollTo(0, tops[index()]); });
  root.classList.add('is-paged');
})();

// 6. Arrival: a section's content settles into place as it comes on screen (once each; never under reduced motion).
(function () {
  var root = document.documentElement;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  var secs = [].slice.call(document.querySelectorAll('main > section:not(.hero)'));
  secs.forEach(function (s) { if (s.getBoundingClientRect().top > window.innerHeight * .6) s.classList.add('arrive'); });
  root.classList.add('arrive-ready');
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { threshold: 0.35 });
  secs.forEach(function (s) { if (s.classList.contains('arrive')) io.observe(s); });
})();

// 7. Governance band: when it comes on screen the rails fill, their counts rise and the audit log writes itself.
(function () {
  var sec = document.getElementById('governance');
  if (!sec || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  var nums = [].slice.call(sec.querySelectorAll('.rail-row > b'));
  var finals = nums.map(function (b) { return Number(b.textContent.replace(/,/g, '')); });
  document.documentElement.classList.add('gov-ready');
  nums.forEach(function (b) { b.textContent = '0'; });
  function count() {
    var t0 = performance.now();
    (function frame(now) {
      var done = true;
      nums.forEach(function (b, i) {
        var k = Math.min(1, Math.max(0, (now - t0 - i * 180) / 1200)); if (k < 1) done = false;
        var e = 1 - Math.pow(1 - k, 3);
        b.textContent = Math.round(finals[i] * e).toLocaleString('en-US');
      });
      if (!done) requestAnimationFrame(frame);
    })(t0);
  }
  var io = new IntersectionObserver(function (es) {
    if (es[0].isIntersecting) { sec.classList.add('gov-play'); count(); io.disconnect(); }
  }, { threshold: 0.4 });
  io.observe(sec);
})();

// 9. Book a demo: remember which page the visitor clicked "Book a demo" on, so the demo form can send it to the sheet.
//    The click adds ?from=<page> to the link (works even when storage is blocked); the page title rides in sessionStorage.
(function () {
  // the page's clean name: /about → about, /about.html → about, / → home
  var pageName = function (path) { var n = (path.split('/').pop() || '').replace(/\.html$/, ''); return !n || n === 'index' ? 'home' : n; };
  var here = pageName(location.pathname);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var url = new URL(a.getAttribute('href'), location.href);
    if (url.origin !== location.origin || !/\/demo(\.html)?$/.test(url.pathname) || here === 'demo') return;
    var sec = a.closest('main > section[id], header, footer');
    var from = here + (sec && sec.id ? '#' + sec.id : sec && sec.tagName === 'HEADER' ? ' (nav)' : sec && sec.tagName === 'FOOTER' ? ' (footer)' : '');
    url.searchParams.set('from', from);
    a.href = url.pathname.split('/').pop() + url.search + url.hash;
    try { sessionStorage.setItem('demoFromTitle', document.title); } catch (err) {}
  }, true);

  if (here !== 'demo') return;
  var page = document.querySelector('input[name="clicked_from_page"]');
  var link = document.querySelector('input[name="clicked_from_url"]');
  if (!page || !link) return;
  var from = new URLSearchParams(location.search).get('from');
  var title = '';
  try { title = sessionStorage.getItem('demoFromTitle') || ''; } catch (err) {}
  if (!from && document.referrer) {
    try { var r = new URL(document.referrer); if (r.origin === location.origin) from = pageName(r.pathname); else from = 'External: ' + r.hostname; } catch (err) {}
  }
  link.value = from || 'Direct visit';
  page.value = title ? title.replace(/\s*\|\s*Aria XAI.*$/, '') : (from ? from.replace(/[#(].*$/, '').trim().replace(/-/g, ' ') : 'Direct visit');
})();

// 10. Home hero slider: each slide shows for its own time (data-dur) and the active bar fills as it runs. It always
//     keeps rotating; a click never stops it. By hand it moves in either direction and wraps around: the left and
//     right arrows at the hero's edges, the bars (jump to any slide), a sideways mouse drag or finger swipe, a sideways
//     trackpad scroll and the left/right arrow keys. Every manual move restarts that slide's time. It waits only while
//     the hero is off screen or the tab is hidden. Visitors who ask for less motion get no automatic rotation.
(function () {
  var box = document.querySelector('[data-hero-slider]'); if (!box) return;
  var hero = box.closest('section') || box;
  var slides = [].slice.call(box.querySelectorAll('.hs__slide'));
  var dots = [].slice.call(box.querySelectorAll('.hs__dot'));
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var i = 0, elapsed = 0, last = 0, away = false;
  var dur = function (k) { return +(slides[k].getAttribute('data-dur')) || 6000; };
  var running = function () { return !reduce.matches && !away && !document.hidden; };

  function paint() { dots.forEach(function (d, k) { d.style.setProperty('--p', k === i ? Math.min(1, elapsed / dur(i)) : 0); }); }
  function show(n) {
    i = (n + slides.length) % slides.length; elapsed = 0;
    slides.forEach(function (s, k) { var on = k === i; s.classList.toggle('is-active', on); if (on) { s.removeAttribute('aria-hidden'); s.inert = false; } else { s.setAttribute('aria-hidden', 'true'); s.inert = true; } });
    dots.forEach(function (d, k) { if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    paint();
    countUp(slides[i]);
    films(i);
  }
  // each slide's background film: fades in with its slide (slide 1 shows the hero's own film underneath), is fetched
  // the first time it is needed (a lighter file on smaller screens), the next one is fetched ahead, and hidden ones pause
  var filmEls = [].slice.call(hero.querySelectorAll('[data-hs-film]'));
  var small = window.matchMedia('(max-width: 900px)');
  function load(v) { if (!v.getAttribute('src') && !reduce.matches) { v.preload = 'auto'; v.src = small.matches ? v.getAttribute('data-src-sm') : v.getAttribute('data-src'); } }
  function play(v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  function films(k) {
    if (reduce.matches) return;
    filmEls.forEach(function (v) {
      if (+v.getAttribute('data-hs-film') === k) { load(v); v.classList.add('is-on'); play(v); }
      else if (v.classList.contains('is-on')) { v.classList.remove('is-on'); setTimeout(function () { if (!v.classList.contains('is-on')) v.pause(); }, 1300); }
    });
    var ahead = filmEls.filter(function (v) { return +v.getAttribute('data-hs-film') === (k + 1) % slides.length; })[0];
    if (ahead) setTimeout(function () { load(ahead); }, 1500);
  }
  document.addEventListener('visibilitychange', function () { filmEls.forEach(function (v) { if (document.hidden) v.pause(); else if (v.classList.contains('is-on')) play(v); }); });
  // key figures count up from zero each time their slide comes in (eased out; skipped for less motion)
  function countUp(slide) {
    var nums = slide.querySelectorAll('[data-count]'); if (!nums.length || reduce.matches) return;
    var t0 = Date.now(), len = 1100;
    [].forEach.call(nums, function (n) { n.textContent = '0'; });
    var step = function () {
      var k = Math.min(1, (Date.now() - t0) / len), e = 1 - Math.pow(1 - k, 3);
      [].forEach.call(nums, function (n) { n.textContent = String(Math.round(+n.getAttribute('data-count') * e)); });
      if (k < 1) setTimeout(step, 30);
    };
    setTimeout(step, 250);
  }

  // a steady clock, independent of animation frames; a gap over three seconds means the device slept
  setInterval(function () {
    var now = Date.now(), dt = last ? now - last : 0; last = now; if (dt > 3000) dt = 0;
    if (running()) { elapsed += dt; if (elapsed >= dur(i)) show(i + 1); else paint(); }
  }, 100);

  // arrows at the edges, and the bars
  var prev = hero.querySelector('[data-hs-prev]'), next = hero.querySelector('[data-hs-next]');
  if (prev) prev.addEventListener('click', function () { show(i - 1); });
  if (next) next.addEventListener('click', function () { show(i + 1); });
  dots.forEach(function (d, k) { d.addEventListener('click', function () { show(k); }); });

  // drag or swipe sideways to move
  var sx = 0, sy = 0, down = false;
  hero.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('a, button')) return;
    down = true; sx = e.clientX; sy = e.clientY;
  });
  window.addEventListener('pointerup', function (e) {
    if (!down) return; down = false;
    var dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) show(i + (dx < 0 ? 1 : -1));
  });
  window.addEventListener('pointercancel', function () { down = false; });
  // a drag should move the slide, not select its words
  hero.addEventListener('dragstart', function (e) { e.preventDefault(); });

  // keys: left and right arrows while focus is in the hero
  hero.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(i + 1); }
  });

  // a sideways trackpad scroll over the hero moves one slide per gesture
  var wheelAt = 0;
  hero.addEventListener('wheel', function (e) {
    if (Math.abs(e.deltaX) < 20 || Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.5) return;
    e.preventDefault(); var now = Date.now(); if (now - wheelAt < 700) return; wheelAt = now;
    show(i + (e.deltaX > 0 ? 1 : -1));
  }, { passive: false });

  // off screen it waits
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { away = !es[0].isIntersecting; }, { threshold: 0.35 }).observe(hero);

  show(0);
})();
