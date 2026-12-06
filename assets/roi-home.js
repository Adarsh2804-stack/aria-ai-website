// Home page ROI estimate: two search-and-select fields fed by the client's industry master
// (assets/industries.js), three numbers, and a result that recalculates on every change.
(function () {
  var F = window.ARIA_FAMILIES, V = window.ARIA_VERTICALS;
  var root = document.getElementById('roi');
  if (!root || !F || !V) return;
  var $ = function (s) { return root.querySelector(s); };

  // Planning figures (stated under the result): 40-hour weeks, 46 working weeks, year-two take-up.
  var WEEKS = 46, FTE = 1840, TAKE = 0.60, CATCH = 0.65, REWORK_H = 1.5;

  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var norm = function (t) { return String(t).toLowerCase(); };
  function mark(label, q) {
    if (!q) return esc(label);
    var i = norm(label).indexOf(norm(q));
    if (i < 0) return esc(label);
    return esc(label.slice(0, i)) + '<mark>' + esc(label.slice(i, i + q.length)) + '</mark>' + esc(label.slice(i + q.length));
  }

  // ---- a searchable select: type to filter, the list opens under the field and scrolls
  function Combo(box, getItems, onPick) {
    var input = box.querySelector('input'), list = box.querySelector('[role="listbox"]'), btn = box.querySelector('.combo__toggle');
    var items = [], active = -1, value = null;
    function render(q) {
      items = getItems(q);
      var html = '', last = null, n = 0;
      items.forEach(function (it, i) {
        if (it.group && it.group !== last) { html += '<li class="combo__group" role="presentation">' + esc(it.group) + '</li>'; last = it.group; }
        html += '<li role="option" id="' + list.id + '-' + i + '" data-i="' + i + '" aria-selected="' + (value === it.value) + '"><span>' + mark(it.label, q) + '</span>' + (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</li>';
        n++;
      });
      list.innerHTML = n ? html : '<li class="combo__none" role="presentation">No match. Try a shorter word.</li>';
      active = -1; input.removeAttribute('aria-activedescendant');
    }
    function open(q) { render(q || ''); list.hidden = false; box.classList.add('is-open'); input.setAttribute('aria-expanded', 'true'); var sel = list.querySelector('[aria-selected="true"]'); if (sel && !q) list.scrollTop = sel.offsetTop - 40; }
    function close() { list.hidden = true; box.classList.remove('is-open'); input.setAttribute('aria-expanded', 'false'); if (value) input.value = value.label; }
    function move(d) {
      var opts = list.querySelectorAll('[role="option"]'); if (!opts.length) return;
      active = (active + d + opts.length) % opts.length;
      opts.forEach(function (o, k) { o.classList.toggle('is-active', k === active); });
      var o = opts[active]; input.setAttribute('aria-activedescendant', o.id);
      if (o.offsetTop < list.scrollTop) list.scrollTop = o.offsetTop - 8;
      else if (o.offsetTop + o.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = o.offsetTop + o.offsetHeight - list.clientHeight + 8;
    }
    function pick(it, silent) { value = it; input.value = it.label; close(); if (!silent) onPick(it); }
    input.addEventListener('focus', function () { input.select(); open(''); });
    input.addEventListener('input', function () { open(input.value.trim()); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) open(''); else move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter') { if (!list.hidden) { e.preventDefault(); var o = list.querySelectorAll('[role="option"]')[active < 0 ? 0 : active]; if (o) pick(items[+o.dataset.i]); } }
      else if (e.key === 'Escape') { close(); }
      else if (e.key === 'Tab') { close(); }
    });
    list.addEventListener('mousedown', function (e) { e.preventDefault(); });
    list.addEventListener('click', function (e) { var o = e.target.closest('[role="option"]'); if (o) pick(items[+o.dataset.i]); });
    if (btn) btn.addEventListener('click', function () { if (list.hidden) { input.focus(); } else close(); });
    document.addEventListener('click', function (e) { if (!box.contains(e.target)) close(); });
    return { set: pick, get: function () { return value; }, refresh: function () { if (!list.hidden) render(input.value.trim()); } };
  }

  var LIMIT = 250;
  var vertical = Combo($('[data-combo="vertical"]'), function (q) {
    var out = [], more = [], n = norm(q);
    // verticals whose own name matches come first, then the rest of a matching sector
    V.forEach(function (v, i) {
      var it = { label: v[0], group: v[1], value: i, i: i };
      if (!n || norm(v[0]).indexOf(n) >= 0) out.push(it); else if (norm(v[1]).indexOf(n) >= 0) more.push(it);
    });
    if (n) { out.forEach(function (it) { it.group = 'Matching verticals'; }); more.forEach(function (it) { it.group = 'In matching sectors · ' + it.group; }); }
    return out.concat(more);
  }, function (it) {
    var v = V[it.i];
    industry.set({ label: v[2][0][0], sub: v[0], value: it.i + ':0', v: it.i, k: 0 }, true);
    calc();
  });
  var industry = Combo($('[data-combo="industry"]'), function (q) {
    var n = norm(q), cur = vertical.get(), out = [];
    if (!n && cur) {
      V[cur.i][2].forEach(function (ind, k) { out.push({ label: ind[0], group: V[cur.i][0], value: cur.i + ':' + k, v: cur.i, k: k }); });
      return out;
    }
    // with a search, look across every industry in the master list
    V.forEach(function (v, i) { v[2].forEach(function (ind, k) { if (out.length < LIMIT && (!n || norm(ind[0]).indexOf(n) >= 0)) out.push({ label: ind[0], sub: v[0], value: i + ':' + k, v: i, k: k }); }); });
    return out;
  }, function (it) {
    var cur = vertical.get();
    if (!cur || cur.i !== it.v) vertical.set({ label: V[it.v][0], group: V[it.v][1], value: it.v, i: it.v }, true);
    calc();
  });

  // ---- the estimate
  function num(id) { var v = String($('#' + id).value).replace(/[, $]/g, ''); return v === '' ? NaN : Number(v); }
  function money(n) { if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + 'M'; if (n >= 1e4) return '$' + Math.round(n / 1e3) + 'k'; return '$' + Math.round(n).toLocaleString('en-US'); }
  function int(n) { return Math.round(n).toLocaleString('en-US'); }
  function pct(n) { return (n * 100).toFixed(1) + '%'; }
  function out(k, t) { var el = root.querySelector('[data-o="' + k + '"]'); if (el) el.textContent = t; }

  function calc() {
    var ind = industry.get(); if (!ind) return;
    var row = V[ind.v][2][ind.k], fam = F[row[1]];
    var people = num('rh-people'), cases = num('rh-cases'), rate = num('rh-rate');
    var ok = people > 0 && cases >= 0 && rate > 0;
    root.classList.toggle('is-invalid', !ok);
    if (!ok) return;
    var teamHours = people * 40 * WEEKS;
    var hoursBack = teamHours * fam.r * TAKE;
    var errRate = fam.e * 0.6;
    var errorsYear = cases * 12 * errRate, caught = errorsYear * CATCH;
    var labour = hoursBack * rate, rework = caught * REWORK_H * rate;
    out('acc-now', pct(1 - errRate));
    out('acc-aria', pct(1 - errRate * (1 - CATCH)));
    out('caught', int(caught));
    out('total', money(labour + rework));
    out('hours', int(hoursBack));
    out('fte', (hoursBack / FTE).toFixed(1));
    out('rework', money(rework));
    out('story', 'A ' + int(people) + '-person team in ' + row[0].toLowerCase() + ', handling ' + int(cases) + ' cases a month. Aria takes on ' + fam.flow + '.');
  }
  ['rh-people', 'rh-cases', 'rh-rate'].forEach(function (id) { $('#' + id).addEventListener('input', calc); });

  // start on a regulated example
  var start = V.findIndex(function (v) { return v[0] === 'Insurance'; }); if (start < 0) start = 0;
  vertical.set({ label: V[start][0], group: V[start][1], value: start, i: start }, true);
  industry.set({ label: V[start][2][0][0], value: start + ':0', v: start, k: 0 }, true);
  calc();
})();
