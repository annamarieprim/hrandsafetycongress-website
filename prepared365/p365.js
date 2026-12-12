/* Prepared365 — client-side only. No keys, no tracking of entries. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso); if (isNaN(d)) return esc(iso);
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  }
  function longDate(s) { var d = new Date(s + 'T12:00:00'); return isNaN(d) ? s : d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }); }
  function srcLink(l) { return '<a href="' + esc(l.u) + '" rel="noopener">' + esc(l.t) + '</a>'; }

  var STATES = [['AL','Alabama'],['AK','Alaska'],['AZ','Arizona'],['AR','Arkansas'],['CA','California'],['CO','Colorado'],['CT','Connecticut'],['DE','Delaware'],['DC','District of Columbia'],['FL','Florida'],['GA','Georgia'],['HI','Hawaii'],['ID','Idaho'],['IL','Illinois'],['IN','Indiana'],['IA','Iowa'],['KS','Kansas'],['KY','Kentucky'],['LA','Louisiana'],['ME','Maine'],['MD','Maryland'],['MA','Massachusetts'],['MI','Michigan'],['MN','Minnesota'],['MS','Mississippi'],['MO','Missouri'],['MT','Montana'],['NE','Nebraska'],['NV','Nevada'],['NH','New Hampshire'],['NJ','New Jersey'],['NM','New Mexico'],['NY','New York'],['NC','North Carolina'],['ND','North Dakota'],['OH','Ohio'],['OK','Oklahoma'],['OR','Oregon'],['PA','Pennsylvania'],['RI','Rhode Island'],['SC','South Carolina'],['SD','South Dakota'],['TN','Tennessee'],['TX','Texas'],['UT','Utah'],['VT','Vermont'],['VA','Virginia'],['WA','Washington'],['WV','West Virginia'],['WI','Wisconsin'],['WY','Wyoming'],['AS','American Samoa'],['GU','Guam'],['MP','Northern Mariana Islands'],['PR','Puerto Rico'],['VI','U.S. Virgin Islands']];
  var stateName = {}; STATES.forEach(function (s) { stateName[s[0]] = s[1]; });

  /* ---------- settings ---------- */
  var root = document.documentElement;
  var themeSel = $('#theme'), lowbw = $('#lowbw'), animBtn = $('#anim');
  themeSel.value = root.getAttribute('data-theme') || 'light';
  themeSel.addEventListener('change', function () { root.setAttribute('data-theme', themeSel.value); store.set('p365-theme', themeSel.value); });
  lowbw.checked = root.classList.contains('lowbw');
  lowbw.addEventListener('change', function () { root.classList.toggle('lowbw', lowbw.checked); store.set('p365-lowbw', lowbw.checked ? '1' : '0'); });
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { animBtn.hidden = true; }
  animBtn.addEventListener('click', function () {
    var p = root.classList.toggle('paused'); animBtn.setAttribute('aria-pressed', p ? 'true' : 'false');
    animBtn.textContent = p ? 'Play animation' : 'Pause animation';
  });

  /* ---------- location ---------- */
  var sel = $('#state');
  STATES.forEach(function (s) { var o = document.createElement('option'); o.value = s[0]; o.textContent = s[1]; sel.appendChild(o); });
  var loc = { state: store.get('p365-state') || '', point: null, label: '' };
  if (loc.state && stateName[loc.state]) sel.value = loc.state; else loc.state = '';
  sel.addEventListener('change', function () {
    loc.state = sel.value; loc.point = null; loc.label = stateName[loc.state] || '';
    if (loc.state) store.set('p365-state', loc.state); else store.del('p365-state');
    resetLocal(); loadAlerts();
  });
  $('#geo').addEventListener('click', function () {
    var msg = $('#geo-msg');
    if (!navigator.geolocation) { msg.textContent = 'Your browser does not support location. Choose a state instead.'; return; }
    msg.textContent = 'Asking your browser for your location…';
    navigator.geolocation.getCurrentPosition(function (p) {
      loc.point = [+p.coords.latitude.toFixed(4), +p.coords.longitude.toFixed(4)];
      loc.label = 'your location';
      msg.textContent = 'Using your current location for this visit only. It is not saved.';
      loadAlerts(); loadPoint(); loadQuakes();
    }, function () {
      msg.textContent = 'Location was not shared. You can choose a state instead.';
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  });

  /* ---------- alerts (NWS) ---------- */
  var NWS = 'https://api.weather.gov';
  var alerts = [], sevFilter = 'all', timer = null;
  var SEVRANK = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };
  function getJSON(url, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, ms || 20000) : null;
    return fetch(url, { headers: { Accept: 'application/geo+json' }, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (t) clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function setBell(n) {
    var b = $('#bell');
    if (n == null) { b.textContent = '–'; b.className = 'na'; b.setAttribute('aria-label', 'Alert count not available'); return; }
    b.textContent = n; b.className = ''; b.setAttribute('aria-label', n + ' active alert' + (n === 1 ? '' : 's'));
  }
  function setStatus(kind, text) {
    var b = $('#al-badge');
    b.className = 'badge ' + (kind === 'live' ? 'b-live' : 'b-na');
    b.textContent = kind === 'live' ? 'Live' : kind === 'loading' ? 'Loading' : kind === 'error' ? 'Unavailable' : 'Not loaded';
    $('#al-status').innerHTML = text;
  }
  function loadAlerts() {
    if (!loc.state && !loc.point) { setStatus('idle', 'Choose a state or use your location to see active alerts.'); setBell(null); $('#al-list').innerHTML = ''; $('#al-filters').hidden = true; return; }
    var q = loc.point ? 'point=' + loc.point[0] + ',' + loc.point[1] : 'area=' + loc.state;
    var where = loc.point ? 'your location' : stateName[loc.state];
    setStatus('loading', 'Checking the National Weather Service for ' + esc(where) + '…');
    clearTimeout(timer);
    getJSON(NWS + '/alerts/active?' + q).then(function (j) {
      alerts = (j.features || []).map(function (f) { return f.properties || {}; })
        .filter(function (p) { return p.status === 'Actual'; })
        .sort(function (a, b) { return (SEVRANK[a.severity] || 4) - (SEVRANK[b.severity] || 4) || new Date(b.sent || 0) - new Date(a.sent || 0); });
      setBell(alerts.length);
      setStatus('live', esc(alerts.length) + ' active alert' + (alerts.length === 1 ? '' : 's') + ' for ' + esc(where) + '. Source: <a href="https://www.weather.gov/" rel="noopener">National Weather Service</a>. Checked ' + fmtDate(new Date().toISOString()) + '; refreshes every 5 minutes.');
      $('#al-refresh').hidden = false;
      $('#al-filters').hidden = !alerts.length;
      renderAlerts(where);
    }).catch(function () {
      alerts = []; setBell(null);
      setStatus('error', 'Alerts could not be loaded right now. This is not the same as no alerts. Check <a href="https://www.weather.gov/" rel="noopener">weather.gov</a>, local news or your local emergency management agency.');
      $('#al-list').innerHTML = ''; $('#al-filters').hidden = true; $('#al-refresh').hidden = false;
    }).then(function () { timer = setTimeout(loadAlerts, 5 * 60 * 1000); });
  }
  function renderAlerts(where) {
    var list = $('#al-list');
    if (!alerts.length) {
      list.innerHTML = '<div class="empty"><strong>No active National Weather Service alerts for ' + esc(where) + ' right now.</strong>This does not mean the area is safe. Weather alerts don\'t cover every hazard. Stay alert to local news and follow instructions from local officials.</div>';
      return;
    }
    var shown = alerts.filter(function (p) {
      if (sevFilter === 'all') return true;
      if (sevFilter === 'Minor') return p.severity === 'Minor' || p.severity === 'Unknown' || !p.severity;
      return p.severity === sevFilter;
    });
    if (!shown.length) { list.innerHTML = '<div class="empty">No alerts at this severity. Choose “All” to see every active alert.</div>'; return; }
    list.innerHTML = shown.map(function (p) {
      var sev = p.severity || 'Unknown';
      var body = [p.description, p.instruction ? 'WHAT TO DO\n' + p.instruction : ''].filter(Boolean).join('\n\n');
      return '<article class="alert ' + esc(sev) + '">' +
        '<h3>' + esc(p.event || 'Alert') + '</h3>' +
        (p.headline ? '<p style="margin:0">' + esc(p.headline) + '</p>' : '') +
        '<div class="meta"><span>Severity: <b class="sevtag">' + esc(sev) + '</b></span><span>Urgency: <b>' + esc(p.urgency || '—') + '</b></span><span>Certainty: <b>' + esc(p.certainty || '—') + '</b></span></div>' +
        '<div class="meta"><span>Effective: <b>' + fmtDate(p.effective || p.onset) + '</b></span><span>Expires: <b>' + fmtDate(p.ends || p.expires) + '</b></span><span>Issued by: <b>' + esc(p.senderName || 'National Weather Service') + '</b></span></div>' +
        '<div class="meta"><span>Areas: ' + esc(p.areaDesc || '—') + '</span></div>' +
        (body ? '<details><summary>Read the full official alert</summary><pre>' + esc(body) + '</pre></details>' : '') +
        '<p class="src" style="margin-top:8px">Source: <a href="' + esc(p['@id'] || 'https://www.weather.gov/') + '" rel="noopener">NWS alert record</a> · <a href="https://www.weather.gov/" rel="noopener">weather.gov</a></p>' +
        '</article>';
    }).join('');
  }
  $$('#al-filters .chip').forEach(function (b) {
    b.addEventListener('click', function () {
      sevFilter = b.getAttribute('data-sev');
      $$('#al-filters .chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      renderAlerts(loc.point ? 'your location' : stateName[loc.state]);
    });
  });
  $('#al-refresh').addEventListener('click', function () { loadAlerts(); if (loc.point) { loadPoint(); loadQuakes(); } });

  /* ---------- forecast & quakes (point only) ---------- */
  function resetLocal() {
    $('#fc').innerHTML = '<p class="src" style="margin:0">Use your location to see the National Weather Service forecast for where you are.</p>';
    $('#eq').innerHTML = '<p class="src" style="margin:0">Use your location to see magnitude 2.5+ earthquakes within 250 km, from USGS.</p>';
  }
  function loadPoint() {
    var fc = $('#fc'); fc.innerHTML = '<p class="src" style="margin:0">Loading forecast…</p>';
    getJSON(NWS + '/points/' + loc.point[0] + ',' + loc.point[1]).then(function (j) {
      var pr = j.properties || {}, rl = (pr.relativeLocation || {}).properties || {};
      if (rl.state && stateName[rl.state]) { sel.value = rl.state; loc.state = rl.state; }
      return getJSON(pr.forecast).then(function (f) {
        var per = ((f.properties || {}).periods || []).slice(0, 4);
        if (!per.length) throw new Error('no periods');
        fc.innerHTML = (rl.city ? '<p style="margin:0 0 8px">Near <b>' + esc(rl.city) + ', ' + esc(rl.state) + '</b></p>' : '') +
          '<div class="fc">' + per.map(function (p) { return '<div><b>' + esc(p.name) + '</b>' + esc(p.temperature) + '°' + esc(p.temperatureUnit) + '<br>' + esc(p.shortForecast) + '</div>'; }).join('') + '</div>' +
          '<p class="src">Source: <a href="https://forecast.weather.gov/MapClick.php?lat=' + loc.point[0] + '&amp;lon=' + loc.point[1] + '" rel="noopener">National Weather Service forecast</a>. Updated ' + fmtDate((f.properties || {}).updateTime || (f.properties || {}).generatedAt) + '.</p>';
      });
    }).catch(function () {
      fc.innerHTML = '<p style="margin:0">The forecast could not be loaded right now. Check <a href="https://www.weather.gov/" rel="noopener">weather.gov</a>.</p>';
    });
  }
  function km(a, b, c, d) { var R = 6371, r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2); return 2 * R * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y)); }
  function loadQuakes() {
    var eq = $('#eq'); eq.innerHTML = '<p class="src" style="margin:0">Loading earthquakes…</p>';
    getJSON('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson').then(function (j) {
      var near = (j.features || []).map(function (f) {
        var c = f.geometry.coordinates; return { p: f.properties, d: km(loc.point[0], loc.point[1], c[1], c[0]) };
      }).filter(function (q) { return q.d <= 250; }).sort(function (a, b) { return b.p.time - a.p.time; });
      var gen = (j.metadata || {}).generated;
      eq.innerHTML = (near.length ? near.slice(0, 6).map(function (q) {
        return '<div class="quake"><b>M' + esc(q.p.mag != null ? q.p.mag.toFixed(1) : '?') + '</b> · ' + esc(q.p.place || '') + ' · ' + fmtDate(new Date(q.p.time).toISOString()) + ' · <a href="' + esc(q.p.url) + '" rel="noopener">details</a></div>';
      }).join('') : '<p style="margin:0">No magnitude 2.5+ earthquakes within 250 km in the last 24 hours.</p>') +
        '<p class="src">Source: <a href="https://earthquake.usgs.gov/earthquakes/map/" rel="noopener">U.S. Geological Survey</a>' + (gen ? '. Feed generated ' + fmtDate(new Date(gen).toISOString()) : '') + '.</p>';
    }).catch(function () {
      eq.innerHTML = '<p style="margin:0">Earthquake data could not be loaded right now. Check <a href="https://earthquake.usgs.gov/earthquakes/map/" rel="noopener">USGS</a>.</p>';
    });
  }

  /* ---------- content ---------- */
  var C = null;
  var WAY = { call: 'Call', text: 'Text', chat: 'Chat', tty: 'TTY', web: 'Online' };
  function wayLink(w) {
    if (w.k === 'chat' || w.k === 'web') return '<a href="' + esc(w.v) + '" rel="noopener">' + WAY[w.k] + '</a>';
    if (w.k === 'text') {
      var m = /^(.*) to (\d+)$/.exec(w.v);
      if (m) return '<a href="sms:' + esc(m[2]) + '?&amp;body=' + encodeURIComponent(m[1]) + '">Text ' + esc(m[1]) + ' to ' + esc(m[2]) + '</a>';
      return '<a href="sms:' + esc(w.v) + '">Text</a>';
    }
    return '<a href="tel:' + esc(w.v) + '">' + WAY[w.k] + (w.k === 'tty' ? ' ' + esc(w.v.length > 4 ? w.v.replace(/^1?(\d{3})(\d{3})(\d{4})$/, '1-$1-$2-$3') : w.v) : '') + '</a>';
  }
  function renderContacts() {
    $('#contacts').innerHTML = C.contacts.map(function (c) {
      var call = c.how.filter(function (w) { return w.k === 'call'; })[0];
      return '<div class="ct' + (c.id === '911' || c.id === '988' ? ' hot' : '') + '"><h3>' + esc(c.name) + '</h3>' +
        (call ? '<a class="num" href="tel:' + esc(call.v) + '">' + esc(c.primary) + '</a>' : '<span class="num">' + esc(c.primary) + '</span>') +
        '<div class="ways">' + c.how.map(wayLink).join('') + '</div><p>' + esc(c.note) + '</p>' +
        '<p class="src">Source: ' + srcLink(c.src) + '</p></div>';
    }).join('');
    $('#ct-verified').textContent = 'Numbers last verified ' + longDate(C.verified) + '.';
  }
  function renderCards() {
    $('#qcards').innerHTML = C.cards.map(function (c) {
      return '<article class="qc" id="qc-' + esc(c.id) + '" data-print-card><header><h3>' + esc(c.title) + '</h3><p>' + esc(c.for) + '</p></header><div class="body"><ol>' +
        c.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
        (c.note ? '<p class="note">' + esc(c.note) + '</p>' : '') +
        '<p class="src">Source: ' + c.src.map(srcLink).join(' · ') + '. Reviewed ' + longDate(C.verified) + '.</p>' +
        (c.train ? '<p class="src" style="margin-top:4px">Learn more: ' + srcLink(c.train) + '</p>' : '') +
        '<div class="tools noprint"><button class="chip" type="button" data-p365-print>Print this card</button></div></div>' +
        '<a class="call" href="tel:911">Emergency? Call 911</a></article>';
    }).join('');
  }
  function tickList(key, items, ul, onchange) {
    var saved = {}; try { saved = JSON.parse(store.get(key) || '{}'); } catch (e) {}
    items.forEach(function (it, i) {
      if (it.h) { var hl = document.createElement('li'); hl.className = 'hd'; hl.innerHTML = '<h4>' + esc(it.h) + '</h4>'; ul.appendChild(hl); return; }
      var id = key + '-' + i, li = document.createElement('li');
      li.innerHTML = '<label for="' + id + '"><input type="checkbox" id="' + id + '"' + (saved[it.id] ? ' checked' : '') + '><span>' + esc(it.t) + '</span></label>';
      li.querySelector('input').addEventListener('change', function (e) { if (e.target.checked) saved[it.id] = 1; else delete saved[it.id]; store.set(key, JSON.stringify(saved)); onchange && onchange(); });
      ul.appendChild(li);
    });
  }
  function renderKit() {
    var ul = $('#kit'); ul.innerHTML = '';
    var items = [{ h: 'Basic kit' }].concat(C.kit.basic.map(function (t, i) { return { id: 'b' + i, t: t }; }), [{ h: 'Also consider' }], C.kit.extra.map(function (t, i) { return { id: 'x' + i, t: t }; }));
    function upd() {
      var n = $$('#kit input:checked').length, total = $$('#kit input').length, basic = C.kit.basic.length;
      var nb = $$('#kit input').slice(0, basic).filter(function (x) { return x.checked; }).length;
      $('#kit-bar').style.width = Math.round(100 * nb / basic) + '%';
      $('#kit-count').textContent = nb + ' of ' + basic + ' basic items ticked' + (n > nb ? ', plus ' + (n - nb) + ' extra' : '') + '.';
    }
    tickList('p365-kit', items, ul, upd); upd();
    $('#kit-src').innerHTML = 'Source: ' + srcLink(C.kit.src) + '. Store water and food in a cool, dry place and replace items as they expire.';
    $('#kit-reset').onclick = function () { store.del('p365-kit'); renderKit(); };
  }
  function renderChecklists() {
    var box = $('#checklists'); box.innerHTML = '';
    C.checklists.forEach(function (cl) {
      var d = document.createElement('div'); d.style.marginBottom = '18px';
      d.innerHTML = '<h3>' + esc(cl.title) + '</h3><ul class="cl" style="columns:1"></ul><p class="src">Source: ' + srcLink(cl.src) + '</p>';
      box.appendChild(d);
      tickList('p365-cl-' + cl.id, cl.items.map(function (t, i) { return { id: 'i' + i, t: t }; }), d.querySelector('ul'));
    });
  }
  var FIELDS = [['f-name', 'Name'], ['f-oc', 'Out-of-area contact'], ['f-ocp', 'Phone'], ['f-lc', 'Local contact'], ['f-lcp', 'Phone'], ['f-wc', 'Work emergency contact'], ['f-wcp', 'Phone'], ['f-m1', 'Meet near home'], ['f-m2', 'Meet outside neighborhood']];
  function renderSheet() {
    var v = {}; FIELDS.forEach(function (f) { v[f[0]] = $('#' + f[0]).value.trim(); });
    var rows = [['Out-of-area contact', [v['f-oc'], v['f-ocp']]], ['Local contact', [v['f-lc'], v['f-lcp']]], ['Work emergency contact', [v['f-wc'], v['f-wcp']]], ['Meeting place near home', [v['f-m1']]], ['Meeting place outside neighborhood', [v['f-m2']]]]
      .map(function (r) { return [r[0], r[1].filter(Boolean).join(' · ')]; }).filter(function (r) { return r[1]; });
    var text = 'EMERGENCY CONTACTS' + (v['f-name'] ? '\n' + v['f-name'] : '') + '\n' + rows.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n') + '\nEmergency: 911\nCrisis: 988\nPoison Help: 1-800-222-1222';
    var qr = '';
    try { if (window.qrcode) { var q = qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(text))); q.make(); qr = q.createSvgTag({ cellSize: 3, margin: 2, scalable: true }); } } catch (e) { qr = ''; }
    $('#sheet').innerHTML = '<div><h3>Emergency contacts' + (v['f-name'] ? ': ' + esc(v['f-name']) : '') + '</h3>' +
      (rows.length ? '<dl>' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' : '<p style="margin:0">Fill in the form above to build your sheet.</p>') +
      '</div><div class="qr" role="img" aria-label="QR code containing these contacts">' + qr + '</div>' +
      '<p class="natl"><b>Emergency: 911</b> · Crisis: call or text 988 · Poison Help: 1-800-222-1222 · Disaster Distress: 1-800-985-5990 · Local help: 211</p>';
    if ($('#f-keep').checked) store.set('p365-sheet', JSON.stringify(v)); else store.del('p365-sheet');
  }
  function initSheet() {
    var saved = null; try { saved = JSON.parse(store.get('p365-sheet') || 'null'); } catch (e) {}
    if (saved) { FIELDS.forEach(function (f) { if (saved[f[0]]) $('#' + f[0]).value = saved[f[0]]; }); $('#f-keep').checked = true; }
    $('#sheet-form').addEventListener('input', renderSheet);
    $('#sheet-form').addEventListener('change', renderSheet);
    $('#sheet-form').addEventListener('submit', function (e) { e.preventDefault(); });
    $('#sheet-clear').addEventListener('click', function () { $('#sheet-form').reset(); store.del('p365-sheet'); renderSheet(); });
    renderSheet();
  }
  function renderHazards() {
    var box = $('#hz');
    box.innerHTML = C.hazards.map(function (h) {
      return '<details class="hz" data-q="' + esc((h.title + ' ' + h.sum + ' ' + h.links.map(function (l) { return l.t; }).join(' ')).toLowerCase()) + '"><summary><span class="k" aria-hidden="true">' + esc(h.k) + '</span>' + esc(h.title) + '</summary><div class="in"><p style="margin:0">' + esc(h.sum) + '</p><ul>' +
        h.links.map(function (l) { return '<li>' + srcLink(l) + '</li>'; }).join('') + '</ul></div></details>';
    }).join('') + '<p class="empty" id="hz-none" hidden>No category matches. Try a broader word, or browse <a href="https://www.ready.gov/" rel="noopener">Ready.gov</a>.</p>';
    $('#hz-q').addEventListener('input', function (e) {
      var q = e.target.value.trim().toLowerCase(), any = false;
      $$('#hz .hz').forEach(function (d) { var m = !q || d.getAttribute('data-q').indexOf(q) > -1; d.hidden = !m; if (m) any = true; if (q && m) d.open = true; });
      $('#hz-none').hidden = any;
    });
  }
  function renderRecover() { $('#rec').innerHTML = C.recover.map(function (l) { return '<li>' + srcLink(l) + '</li>'; }).join(''); }
  function renderCalendar() {
    var now = new Date().getMonth(), cal = $('#cal');
    cal.innerHTML = C.calendar.map(function (m, i) { return '<button type="button" class="mo' + (i === now ? ' now' : '') + '" data-i="' + i + '" aria-pressed="false"><b>' + esc(m.m) + (i === now ? ' · this month' : '') + '</b><span>' + esc(m.theme) + '</span></button>'; }).join('');
    function show(i) {
      var m = C.calendar[i];
      $$('#cal .mo').forEach(function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-i') === i ? 'true' : 'false'); });
      $('#mo-detail').innerHTML = '<h3>' + esc(m.m) + ': ' + esc(m.theme) + '</h3><p style="margin:0 0 6px"><b>This month, try to:</b></p><ul style="margin:0 0 8px;padding-left:18px">' + m.actions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul><p class="src" style="margin:0">Official resources: ' + m.links.map(srcLink).join(' · ') + '</p>';
    }
    $$('#cal .mo').forEach(function (b) { b.addEventListener('click', function () { show(+b.getAttribute('data-i')); }); });
    show(now);
  }
  function renderAbout() {
    $('#verified').textContent = longDate(C.verified);
    $('#reviewby').textContent = longDate(C.reviewBy);
    fetch('_links.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      $('#linkcheck').textContent = 'Last check: ' + fmtDate(j.checked.replace('Z', ':00Z')) + ' — ' + j.ok + ' of ' + j.total + ' links working' + (j.blocked ? ', ' + j.blocked + ' could not be checked automatically' : '') + (j.broken ? ', ' + j.broken + ' broken and being fixed' : '') + '.';
    }).catch(function () {});
  }

  /* ---------- tabs & print ---------- */
  var tabs = $$('[role="tab"]');
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      tabs.forEach(function (x) { var on = x === t; x.setAttribute("aria-selected", on); $('#' + x.getAttribute('aria-controls')).hidden = !on; });
    });
    t.addEventListener('keydown', function (e) {
      var i = tabs.indexOf(t), n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (n) { var nx = tabs[(i + n + tabs.length) % tabs.length]; nx.focus(); nx.click(); }
    });
  });
  /* ---------- print component ----------
     Any button with data-p365-print prints one card, isolated from the page.
     Target: the selector in data-p365-print, or else the closest [data-print-card].
     Elements marked .noprint or [data-noprint], and all buttons, are left out. */
  var P365Print = (function () {
    var box = null;
    function cleanup() {
      document.body.classList.remove('p365-printing');
      if (box && box.parentNode) box.parentNode.removeChild(box);
      box = null;
    }
    function freeze(src, dst) {
      // carry live form state into the copy as static, printable marks
      var si = src.querySelectorAll('input,textarea,select'), di = dst.querySelectorAll('input,textarea,select');
      for (var k = 0; k < di.length; k++) {
        var s = si[k], d = di[k], rep;
        if (d.type === 'checkbox' || d.type === 'radio') {
          rep = document.createElement('span');
          rep.className = 'pp-box' + (s.checked ? ' on' : '');
          rep.setAttribute('aria-label', s.checked ? 'Done' : 'Not done');
          rep.textContent = s.checked ? '✓' : '';
        } else {
          rep = document.createElement('span');
          rep.className = 'pp-val';
          rep.textContent = d.tagName === 'SELECT' ? (s.options[s.selectedIndex] || {}).text || '' : s.value;
        }
        d.parentNode.replaceChild(rep, d);
      }
    }
    function print(target, title) {
      if (!target) return;
      cleanup();
      var copy = target.cloneNode(true);
      freeze(target, copy);
      Array.prototype.forEach.call(copy.querySelectorAll('button,.noprint,[data-noprint],script,.prog'), function (n) { n.parentNode && n.parentNode.removeChild(n); });
      [copy].concat(Array.prototype.slice.call(copy.querySelectorAll('[id],[for],[aria-controls],[aria-labelledby]'))).forEach(function (n) {
        n.removeAttribute('id'); n.removeAttribute('for'); n.removeAttribute('aria-controls'); n.removeAttribute('aria-labelledby');
      });
      copy.removeAttribute('hidden');
      var today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
      box = document.createElement('div');
      box.id = 'p365-print';
      box.innerHTML = '<div class="pp-head"><span class="pp-mark">Prepared<span>365</span></span><span class="pp-by">Powered by HR <span class="plus">+</span> Safety Congress<sup class="tm">TM</sup></span></div>' +
        (title ? '<h2 class="pp-title">' + esc(title) + '</h2>' : '') +
        '<div class="pp-body"></div>' +
        '<div class="pp-foot"><b>In an emergency, call 911.</b> Prepared365 shares information from official sources and is not an emergency service.<br>' +
        (C && C.verified ? 'Information verified ' + esc(longDate(C.verified)) + ' · ' : '') + 'Printed ' + esc(today) + ' · hrandsafetycongress.com/prepared365</div>';
      box.querySelector('.pp-body').appendChild(copy);
      document.body.appendChild(box);
      document.body.classList.add('p365-printing');
      window.print();
    }
    window.addEventListener('afterprint', cleanup);
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-p365-print]');
      if (!b) return;
      var sel = b.getAttribute('data-p365-print');
      var target = sel ? $(sel) : b.closest('[data-print-card]');
      print(target, b.getAttribute('data-p365-print-title'));
    });
    return { print: print, cleanup: cleanup };
  })();
  window.P365Print = P365Print;

  /* ---------- section highlight ---------- */
  if ('IntersectionObserver' in window) {
    var links = $$('.secnav a');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) links.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id); }); });
    }, { rootMargin: '-40% 0px -55% 0px' });
    $$('section.blk').forEach(function (s) { io.observe(s); });
  }

  /* ---------- boot ---------- */
  fetch('content.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (j) {
    C = j;
    renderContacts(); renderCards(); renderKit(); renderChecklists(); initSheet(); renderHazards(); renderRecover(); renderCalendar(); renderAbout();
  }).catch(function () {
    $('#contacts').innerHTML = '<div class="empty"><strong>This section could not load.</strong>In an emergency call 911. Crisis: call or text 988. Poison Help: 1-800-222-1222.</div>';
  });
  if (loc.state) { loc.label = stateName[loc.state]; loadAlerts(); }
})();
