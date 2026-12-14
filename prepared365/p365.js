/* Prepared365 — shared script for every Prepared365 page.
   Client-side only. No keys, no tracking of entries.
   Each feature runs only on pages that contain its elements. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var session = {
    get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { sessionStorage.removeItem(k); } catch (e) {} }
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso); if (isNaN(d)) return esc(iso);
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  }
  function longDate(s) { var d = new Date(s + 'T12:00:00'); return isNaN(d) ? s : d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }); }
  function srcLink(l) { return '<a href="' + esc(l.u) + '" rel="noopener">' + esc(l.t) + '</a>'; }
  var PAGE = document.body.getAttribute('data-page') || '';
  var BASE = '/prepared365/';

  /* ---------- legacy single-page links forward to the new pages ---------- */
  if (PAGE === 'dashboard' && location.hash) {
    var h0 = location.hash.slice(1);
    var MOVED = { alerts: 'local/', help: 'get-help/', cards: 'respond/', prepare: 'prepare/', hazards: 'learn/#hazards', recover: 'recover/', calendar: 'prepare/#calendar', about: 'learn/#about' };
    var to = MOVED[h0] || (/^qc-/.test(h0) ? 'respond/#' + h0.slice(3) : null);
    if (to) { location.replace(BASE + to); return; }
  }
  if (PAGE === 'dashboard') window.addEventListener('hashchange', function () {
    var h = location.hash.slice(1);
    if (/^(alerts|help|cards|prepare|hazards|recover|calendar|about|qc-.+)$/.test(h)) location.reload();
  });

  var STATES = [['AL','Alabama'],['AK','Alaska'],['AZ','Arizona'],['AR','Arkansas'],['CA','California'],['CO','Colorado'],['CT','Connecticut'],['DE','Delaware'],['DC','District of Columbia'],['FL','Florida'],['GA','Georgia'],['HI','Hawaii'],['ID','Idaho'],['IL','Illinois'],['IN','Indiana'],['IA','Iowa'],['KS','Kansas'],['KY','Kentucky'],['LA','Louisiana'],['ME','Maine'],['MD','Maryland'],['MA','Massachusetts'],['MI','Michigan'],['MN','Minnesota'],['MS','Mississippi'],['MO','Missouri'],['MT','Montana'],['NE','Nebraska'],['NV','Nevada'],['NH','New Hampshire'],['NJ','New Jersey'],['NM','New Mexico'],['NY','New York'],['NC','North Carolina'],['ND','North Dakota'],['OH','Ohio'],['OK','Oklahoma'],['OR','Oregon'],['PA','Pennsylvania'],['RI','Rhode Island'],['SC','South Carolina'],['SD','South Dakota'],['TN','Tennessee'],['TX','Texas'],['UT','Utah'],['VT','Vermont'],['VA','Virginia'],['WA','Washington'],['WV','West Virginia'],['WI','Wisconsin'],['WY','Wyoming'],['AS','American Samoa'],['GU','Guam'],['MP','Northern Mariana Islands'],['PR','Puerto Rico'],['VI','U.S. Virgin Islands']];
  var stateName = {}; STATES.forEach(function (s) { stateName[s[0]] = s[1]; });

  /* ---------- display settings (shared keys: p365-theme, p365-lowbw) ---------- */
  var root = document.documentElement;
  $$('[data-theme-sel]').forEach(function (sel) {
    sel.value = root.getAttribute('data-theme') || 'light';
    sel.addEventListener('change', function () {
      root.setAttribute('data-theme', sel.value); store.set('p365-theme', sel.value);
      $$('[data-theme-sel]').forEach(function (o) { o.value = sel.value; });
    });
  });
  $$('[data-lowbw]').forEach(function (cb) {
    cb.checked = root.classList.contains('lowbw');
    cb.addEventListener('change', function () {
      root.classList.toggle('lowbw', cb.checked); store.set('p365-lowbw', cb.checked ? '1' : '0');
      $$('[data-lowbw]').forEach(function (o) { o.checked = cb.checked; });
    });
  });
  var animBtn = $('#anim');
  if (animBtn) {
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) animBtn.hidden = true;
    animBtn.addEventListener('click', function () {
      var p = root.classList.toggle('paused'); animBtn.setAttribute('aria-pressed', p ? 'true' : 'false');
      animBtn.textContent = p ? 'Play animation' : 'Pause animation';
    });
  }

  /* ---------- location (state saved on device; "my location" for this visit only) ---------- */
  var loc = { state: store.get('p365-state') || '', point: null };
  if (!stateName[loc.state]) loc.state = '';
  try { var sp = JSON.parse(session.get('p365-point') || 'null'); if (sp && sp.length === 2) loc.point = sp; loc.label = session.get('p365-label') || ''; } catch (e) {}
  var locListeners = [];
  function onLoc(fn) { locListeners.push(fn); }
  function where() { return loc.point ? (loc.label || 'your location') : (stateName[loc.state] || ''); }
  function locChanged() {
    $$('[data-state]').forEach(function (s) { s.value = loc.state; });
    $$('[data-loc-label]').forEach(function (l) { l.textContent = loc.point ? (loc.label || 'My location') : (loc.state ? stateName[loc.state] : 'Set location'); });
    locListeners.forEach(function (fn) { fn(); });
  }
  $$('[data-state]').forEach(function (sel) {
    STATES.forEach(function (s) { var o = document.createElement('option'); o.value = s[0]; o.textContent = s[1]; sel.appendChild(o); });
    sel.value = loc.state;
    sel.addEventListener('change', function () {
      loc.state = sel.value; loc.point = null; loc.label = ''; session.del('p365-point'); session.del('p365-label');
      if (loc.state) store.set('p365-state', loc.state); else store.del('p365-state');
      locChanged();
    });
  });
  function geoMsg(t) { $$('[data-geo-msg]').forEach(function (m) { m.textContent = t; }); }
  $$('[data-geo]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!navigator.geolocation) { geoMsg('Your browser does not support location. Choose a state instead.'); return; }
      geoMsg('Asking your browser for your location…');
      navigator.geolocation.getCurrentPosition(function (p) {
        loc.point = [+p.coords.latitude.toFixed(4), +p.coords.longitude.toFixed(4)];
        session.set('p365-point', JSON.stringify(loc.point)); loc.label = ''; session.del('p365-label'); fillStateFromPoint();
        geoMsg('Using your current location for this visit only. It is not saved on this device.');
        locChanged();
      }, function () { geoMsg('Location was not shared. You can choose a state instead.'); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
    });
  });

  /* ---------- ZIP / city / county search (U.S. Census Gazetteer, built by GitHub Actions) ---------- */
  var GEO = BASE + 'geo/', geoCache = {};
  function geoFile(path) {
    if (!geoCache[path]) geoCache[path] = fetch(GEO + path, { cache: 'force-cache' }).then(function (r) { if (!r.ok) throw new Error('missing'); return r.json(); });
    return geoCache[path];
  }
  function norm(x) { return String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^(saint|st\.?)\s+/, 'st ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim(); }
  function setPoint(lat, lon, label, state) {
    loc.point = [lat, lon]; loc.label = label || '';
    session.set('p365-point', JSON.stringify(loc.point)); session.set('p365-label', loc.label);
    if (state && stateName[state]) { loc.state = state; store.set('p365-state', state); locChanged(); }
    else { locChanged(); fillStateFromPoint(); }
  }
  function fillStateFromPoint() {
    if (!loc.point) return;
    getJSON(NWS + '/points/' + loc.point[0] + ',' + loc.point[1]).then(function (j) {
      var rl = ((j.properties || {}).relativeLocation || {}).properties || {};
      if (rl.state && stateName[rl.state] && rl.state !== loc.state) {
        loc.state = rl.state; store.set('p365-state', rl.state);
        if (!loc.label && rl.city) { loc.label = rl.city + ', ' + rl.state; session.set('p365-label', loc.label); }
        $$('[data-state]').forEach(function (s) { s.value = loc.state; });
        $$('[data-loc-label]').forEach(function (l) { l.textContent = loc.label || 'My location'; });
        stateListeners.forEach(function (fn) { fn(); });
      }
    }).catch(function () {});
  }
  var stateListeners = [];
  function findPlaces(q) {
    var m = /^(.*?)(?:,\s*|\s+)([A-Za-z]{2})$/.exec(q.trim()), st = null, name = q;
    if (m && stateName[m[2].toUpperCase()]) { st = m[2].toUpperCase(); name = m[1]; }
    var n = norm(name); if (!n) return Promise.resolve([]);
    var key = /^[a-z]/.test(n) ? n[0] : '0';
    return geoFile('place/' + key + '.json').then(function (list) {
      var exact = [], starts = [];
      list.forEach(function (p) {
        if (st && p[1] !== st) return;
        var pn = norm(p[0]);
        if (pn === n || pn === n + ' county' || pn === n + ' parish') exact.push(p);
        else if (pn.indexOf(n) === 0) starts.push(p);
      });
      return exact.concat(starts).slice(0, 8);
    });
  }
  function bindLocq(form) {
    var input = $('input', form), out = $('.locq-out', form);
    function choose(lat, lon, label, st) {
      out.innerHTML = '<p class="src" style="margin:4px 0 0">Showing alerts and information for <b>' + esc(label) + '</b>. This stays in this browser for this visit.</p>';
      input.value = '';
      setPoint(lat, lon, label, st);
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = input.value.trim(); if (!q) return;
      out.innerHTML = '<p class="src" style="margin:4px 0 0">Looking up “' + esc(q) + '”…</p>';
      if (/^\d{5}$/.test(q)) {
        geoFile('zip/' + q.slice(0, 2) + '.json').then(function (z) {
          if (!z[q]) { out.innerHTML = '<p class="src" style="margin:4px 0 0">We couldn’t find ZIP code ' + esc(q) + '. Try a city or county, or choose your state.</p>'; return; }
          choose(z[q][0], z[q][1], 'ZIP ' + q, null);
        }).catch(function () { out.innerHTML = '<p class="src" style="margin:4px 0 0">Location search isn’t available right now. Choose your state instead.</p>'; });
        return;
      }
      findPlaces(q).then(function (res) {
        if (!res.length) { out.innerHTML = '<p class="src" style="margin:4px 0 0">No match for “' + esc(q) + '”. Try adding the state, like “Springfield, IL”, or enter a ZIP code.</p>'; return; }
        var nq = norm(q.replace(/(,\s*|\s+)[A-Za-z]{2}$/, '')), hasSt = /(,\s*|\s+)[A-Za-z]{2}$/.test(q.trim()) && stateName[q.trim().slice(-2).toUpperCase()];
        var exact = res.filter(function (p) { return norm(p[0]) === nq && p[4] === 'place'; });
        if (res.length === 1 || (hasSt && exact.length === 1)) { var p = res.length === 1 ? res[0] : exact[0]; choose(p[2], p[3], p[0] + ', ' + p[1], p[1]); return; }
        out.innerHTML = '<p class="src" style="margin:4px 0 2px">Did you mean:</p><ul class="locq-list">' + res.map(function (p, i) {
          return '<li><button type="button" class="chip" data-i="' + i + '">' + esc(p[0]) + ', ' + esc(p[1]) + (p[4] === 'county' ? '' : '') + '</button></li>';
        }).join('') + '</ul>';
        $$('button[data-i]', out).forEach(function (b) {
          b.addEventListener('click', function () { var p = res[+b.getAttribute('data-i')]; choose(p[2], p[3], p[0] + ', ' + p[1], p[1]); });
        });
        var first = $('button[data-i]', out); if (first) first.focus();
      }).catch(function () { out.innerHTML = '<p class="src" style="margin:4px 0 0">Location search isn’t available right now. Choose your state instead.</p>'; });
    });
  }
  $$('[data-locq]').forEach(bindLocq);

  /* ---------- Prepared365 menu panels (search, location, mobile menu) ---------- */
  var panelBtns = $$('.pnav [data-panel]');
  function closePanels(except) {
    panelBtns.forEach(function (b) {
      if (b === except) return;
      b.setAttribute('aria-expanded', 'false'); var p = document.getElementById(b.getAttribute('data-panel')); if (p) p.hidden = true;
    });
  }
  panelBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var p = document.getElementById(b.getAttribute('data-panel')), open = b.getAttribute('aria-expanded') !== 'true';
      closePanels(b);
      b.setAttribute('aria-expanded', open ? 'true' : 'false'); p.hidden = !open;
      if (open) { var f = p.querySelector('input,select,a'); if (f) f.focus(); }
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      var openBtn = panelBtns.filter(function (b) { return b.getAttribute('aria-expanded') === 'true'; })[0];
      if (openBtn) { closePanels(); openBtn.focus(); }
    }
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) {
      var big = $('#ds-q'); if (big) { e.preventDefault(); big.focus(); return; }
      var sb = $('.pnav [data-panel="pn-search"]'); if (sb) { e.preventDefault(); sb.click(); }
    }
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.pnav')) closePanels();
  });

  /* ---------- NWS alerts (shared) ---------- */
  var NWS = 'https://api.weather.gov';
  var SEVRANK = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };
  function getJSON(url, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, ms || 20000) : null;
    return fetch(url, { headers: { Accept: 'application/geo+json' }, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (t) clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function fetchAlerts() {
    var q = loc.point ? 'point=' + loc.point[0] + ',' + loc.point[1] : 'area=' + loc.state;
    return getJSON(NWS + '/alerts/active?' + q).then(function (j) {
      return (j.features || []).map(function (f) { return f.properties || {}; })
        .filter(function (p) { return p.status === 'Actual' && p.messageType !== 'Cancel'; })
        .sort(function (a, b) { return (SEVRANK[a.severity] || 4) - (SEVRANK[b.severity] || 4) || new Date(b.sent || 0) - new Date(a.sent || 0); });
    });
  }
  function setBell(n) {
    $$('[data-bell]').forEach(function (b) {
      if (n == null || n === 0) { b.hidden = true; return; }
      b.hidden = false; b.textContent = n; b.setAttribute('aria-label', n + ' active alert' + (n === 1 ? '' : 's'));
    });
  }
  var alertListeners = [], lastAlerts = null, alertTimer = null;
  function refreshAlerts() {
    clearTimeout(alertTimer);
    if (!loc.state && !loc.point) { lastAlerts = null; setBell(null); alertListeners.forEach(function (fn) { fn('none'); }); return; }
    alertListeners.forEach(function (fn) { fn('loading'); });
    fetchAlerts().then(function (list) {
      lastAlerts = list; setBell(list.length);
      alertListeners.forEach(function (fn) { fn('live', list); });
    }).catch(function () {
      lastAlerts = null; setBell(null);
      alertListeners.forEach(function (fn) { fn('error'); });
    }).then(function () { alertTimer = setTimeout(refreshAlerts, 5 * 60 * 1000); });
  }
  onLoc(refreshAlerts);

  /* ---------- Alert Center (Local Conditions page) ---------- */
  if ($('#al-list')) {
    var sevFilter = 'all';
    var setStatus = function (kind, text) {
      var b = $('#al-badge');
      b.className = 'badge ' + (kind === 'live' ? 'b-live' : 'b-na');
      b.textContent = kind === 'live' ? 'Live' : kind === 'loading' ? 'Loading' : kind === 'error' ? 'Unavailable' : 'Not loaded';
      $('#al-status').innerHTML = text;
    };
    var renderAlerts = function () {
      var list = $('#al-list'), alerts = lastAlerts || [];
      if (!alerts.length) {
        list.innerHTML = '<div class="empty"><strong>No active National Weather Service alerts for ' + esc(where()) + ' right now.</strong>This does not mean the area is safe. Weather alerts don\'t cover every hazard. Stay alert to local news and follow instructions from local officials.</div>';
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
    };
    alertListeners.push(function (state, list) {
      if (state === 'none') { setStatus('idle', 'Choose a state or use your location to see active alerts.'); $('#al-list').innerHTML = ''; $('#al-filters').hidden = true; return; }
      if (state === 'loading') { setStatus('loading', 'Checking the National Weather Service for ' + esc(where()) + '…'); return; }
      $('#al-refresh').hidden = false;
      if (state === 'error') {
        setStatus('error', 'Alerts could not be loaded right now. This is not the same as no alerts. Check <a href="https://www.weather.gov/" rel="noopener">weather.gov</a>, local news or your local emergency management agency.');
        $('#al-list').innerHTML = ''; $('#al-filters').hidden = true; return;
      }
      setStatus('live', esc(list.length) + ' active alert' + (list.length === 1 ? '' : 's') + ' for ' + esc(where()) + '. Source: <a href="https://www.weather.gov/" rel="noopener">National Weather Service</a>. Checked ' + fmtDate(new Date().toISOString()) + '; refreshes every 5 minutes.');
      $('#al-filters').hidden = !list.length;
      renderAlerts();
    });
    $$('#al-filters .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        sevFilter = b.getAttribute('data-sev');
        $$('#al-filters .chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        renderAlerts();
      });
    });
    $('#al-refresh').addEventListener('click', function () { refreshAlerts(); if (loc.point) { loadPoint(); loadQuakes(); } });
  }

  /* ---------- forecast & quakes (Local Conditions page, point only) ---------- */
  function resetLocal() {
    if ($('#fc')) $('#fc').innerHTML = '<p class="src" style="margin:0">Use your location to see the National Weather Service forecast for where you are.</p>';
    if ($('#eq')) $('#eq').innerHTML = '<p class="src" style="margin:0">Use your location to see magnitude 2.5+ earthquakes within 250 km, from USGS.</p>';
  }
  function loadPoint() {
    var fc = $('#fc'); if (!fc || !loc.point) return;
    fc.innerHTML = '<p class="src" style="margin:0">Loading forecast…</p>';
    getJSON(NWS + '/points/' + loc.point[0] + ',' + loc.point[1]).then(function (j) {
      var pr = j.properties || {}, rl = (pr.relativeLocation || {}).properties || {};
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
    var eq = $('#eq'); if (!eq || !loc.point) return;
    eq.innerHTML = '<p class="src" style="margin:0">Loading earthquakes…</p>';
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
  onLoc(function () { if (loc.point) { loadPoint(); loadQuakes(); } else resetLocal(); });

  /* ---------- dashboard: severe & extreme alert notice ---------- */
  var sevBox = $('#sev');
  if (sevBox) {
    alertListeners.push(function (state, list) {
      var top = state === 'live' ? list.filter(function (p) { return p.severity === 'Extreme' || p.severity === 'Severe'; }) : [];
      if (!top.length) { sevBox.hidden = true; sevBox.innerHTML = ''; return; }
      var ext = top.some(function (p) { return p.severity === 'Extreme'; });
      var area = function (s) { s = s || '—'; return s.length > 170 ? s.slice(0, 167).replace(/;[^;]*$/, '') + '; and more' : s; };
      sevBox.innerHTML = '<div class="wrap"><section class="sev" role="region" aria-labelledby="sev-h">' +
        '<h2 id="sev-h">' + (ext ? 'Extreme' : 'Severe') + ' weather alert' + (top.length > 1 ? 's' : '') + ' in effect for ' + esc(where()) + '</h2>' +
        '<p style="margin:0" class="src">Official alerts from the National Weather Service, shown as issued. Follow instructions from local officials.</p><ul>' +
        top.slice(0, 3).map(function (p) {
          return '<li><b>' + esc(p.event || 'Alert') + '</b> <span class="sevtag">(' + esc(p.severity) + ')</span>' +
            '<div class="meta"><span>Issued by: <b>' + esc(p.senderName || 'National Weather Service') + '</b></span><span>Updated: <b>' + fmtDate(p.sent || p.effective) + '</b></span><span>Expires: <b>' + fmtDate(p.ends || p.expires) + '</b></span></div>' +
            '<div class="meta"><span>Areas: ' + esc(area(p.areaDesc)) + '</span></div></li>';
        }).join('') + '</ul>' +
        (top.length > 3 ? '<p class="src" style="margin:8px 0 0">' + (top.length - 3) + ' more extreme or severe alert' + (top.length - 3 === 1 ? '' : 's') + ' in effect.</p>' : '') +
        '<div class="acts"><a class="btn red" href="/prepared365/local/#alerts">Read the full alerts</a><a class="btn ghost" href="https://www.weather.gov/" rel="noopener">weather.gov</a></div>' +
        '</section></div>';
      sevBox.hidden = false;
    });
  }

  /* ---------- dashboard tile: Local Conditions ---------- */
  var tileLocal = $('[data-tile="local"]');
  if (tileLocal) {
    alertListeners.push(function (state, list) {
      if (state === 'none') tileLocal.textContent = 'Set your location to see alerts for your area.';
      else if (state === 'loading') tileLocal.textContent = 'Checking alerts for ' + where() + '…';
      else if (state === 'error') tileLocal.textContent = 'Alerts can’t be loaded right now. Check weather.gov.';
      else if (!list.length) tileLocal.textContent = 'No active weather alerts for ' + where() + '. That doesn’t mean the area is safe.';
      else {
        var sev = list.some(function (p) { return p.severity === 'Extreme' || p.severity === 'Severe'; });
        tileLocal.innerHTML = '<span class="' + (sev ? 'warn' : '') + '">' + list.length + ' active alert' + (list.length === 1 ? '' : 's') + ' for ' + esc(where()) + '</span>';
      }
    });
  }

  /* ---------- state cards (Local Conditions) and directory (Get Help) ---------- */
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }
  function renderArea() {
    if (!C || !$('[data-area]')) return;
    var st = loc.state, info = st && C.states[st];
    var tr = $('[data-area="travel"]'), air = $('[data-area="air"]'), ema = $('[data-area="ema"]');
    air.innerHTML = '<p style="margin:0 0 8px">Current air quality and smoke readings come from the EPA and partner agencies.</p><p style="margin:0"><a class="btn ghost" href="https://www.airnow.gov/" rel="noopener">AirNow (EPA)</a> <a class="btn ghost" href="https://fire.airnow.gov/" rel="noopener">Fire and smoke map</a></p><p class="src">Air quality alerts issued by the National Weather Service also appear in the Alert Center above.</p>';
    if (!info) {
      tr.innerHTML = '<p class="src" style="margin:0">Choose a state or search for a place to see official road conditions.</p>';
      ema.innerHTML = '<p class="src" style="margin:0">Choose a state or search for a place to see your state agency.</p>';
      return;
    }
    tr.innerHTML = (info.r511 ? '<p style="margin:0 0 8px">Official road conditions and closures for ' + esc(stateName[st]) + '.</p><p style="margin:0"><a class="btn ghost" href="' + esc(info.r511) + '" rel="noopener">' + esc(hostOf(info.r511)) + '</a></p>'
      : '<p style="margin:0 0 8px">Road information for ' + esc(stateName[st]) + ' is published by its transportation department.</p>') +
      '<p class="src">In many states you can also dial 511 for travel information. <a href="https://ops.fhwa.dot.gov/511/" rel="noopener">About 511 (FHWA)</a></p>';
    ema.innerHTML = '<p style="margin:0 0 8px"><b>' + esc(info.ema.t) + '</b></p><p style="margin:0"><a class="btn ghost" href="' + esc(info.ema.u) + '" rel="noopener">' + esc(hostOf(info.ema.u)) + '</a></p><p class="src">Official emergency information, preparedness guidance and, in many states, county and local emergency management contacts. For an emergency, call 911.</p>';
  }
  function renderEmaDirectory() {
    var list = $('[data-ema-list]'); if (!C || !list) return;
    list.innerHTML = STATES.map(function (s) { var e = C.states[s[0]]; return e ? '<li id="ema-' + s[0] + '"><b>' + esc(s[1]) + '</b><a href="' + esc(e.ema.u) + '" rel="noopener">' + esc(e.ema.t) + '</a></li>' : ''; }).join('');
    var mine = $('[data-ema-mine]'), e = loc.state && C.states[loc.state];
    mine.innerHTML = e ? '<div class="ct hot ema-mine"><h3>Your state: ' + esc(stateName[loc.state]) + '</h3><a class="num" style="font-size:20px" href="' + esc(e.ema.u) + '" rel="noopener">' + esc(e.ema.t) + '</a><p class="src">' + esc(hostOf(e.ema.u)) + '</p></div>'
      : '<p class="src">Choose your state from the location button in the menu to see your agency first.</p>';
  }
  onLoc(function () { renderArea(); renderEmaDirectory(); });
  stateListeners.push(function () { renderArea(); renderEmaDirectory(); });

  /* ---------- content-driven parts ---------- */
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
  function contactCard(c, tag) {
    var call = c.how.filter(function (w) { return w.k === 'call'; })[0];
    return '<div class="ct' + (c.id === '911' || c.id === '988' ? ' hot' : '') + '" id="' + esc(c.id === '911' ? 'call-911' : c.id) + '"><' + tag + '>' + esc(c.name) + '</' + tag + '>' +
      (call ? '<a class="num" href="tel:' + esc(call.v) + '">' + esc(c.primary) + '</a>' : '<span class="num">' + esc(c.primary) + '</span>') +
      '<div class="ways">' + c.how.map(wayLink).join('') + '</div><p>' + esc(c.note) + '</p>' +
      '<p class="src">Source: ' + srcLink(c.src) + '</p></div>';
  }
  function renderContacts() {
    var box = $('#contacts');
    if (box && PAGE === 'get-help') {
      var subs = C.nav.filter(function (n) { return n.id === 'get-help'; })[0].subs.filter(function (x) { return !x.planned; });
      box.className = 'ct-groups';
      box.innerHTML = subs.map(function (g, gi) {
        var list = C.contacts.filter(function (c) { return c.group === g.a; });
        if (!list.length) return '';
        var cards = '<div class="contacts">' + list.map(function (c) { return contactCard(c, 'h4'); }).join('') + '</div>';
        if (gi === 0) return '<div class="ct-group" id="' + esc(g.a) + '"><h3>' + esc(g.t) + '</h3>' + cards + '</div>';
        return '<details class="hz ct-group" id="' + esc(g.a) + '"><summary><span class="k" aria-hidden="true">' + list.length + '</span><h3>' + esc(g.t) + '</h3><span class="ct-count">' + list.length + ' help line' + (list.length === 1 ? '' : 's') + '</span></summary><div class="in">' + cards + '</div></details>';
      }).join('');
    } else if (box) {
      box.innerHTML = C.contacts.map(function (c) { return contactCard(c, 'h3'); }).join('');
    }
    if ($('#ct-verified')) $('#ct-verified').textContent = 'Numbers last verified ' + longDate(C.verified) + '.';
    var sup = $('#support-lines');
    if (sup) sup.innerHTML = ['fema', 'sba', '211', 'ddh'].map(function (id) { return C.contacts.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean).map(function (c) { return contactCard(c, 'h3'); }).join('');
  }
  /* ---------- topics: related resources and the topic browser ---------- */
  function topicName(id) { var t = (C.topics || []).filter(function (x) { return x.id === id; })[0]; return t ? t.t : ''; }
  function shares(a, b) { a = a || []; b = b || []; for (var i = 0; i < a.length; i++) if (a[i] !== 'general' && b.indexOf(a[i]) > -1) return true; return false; }
  function relatedHTML(c) {
    if (!c.hz) return '';
    var cards = C.cards.filter(function (x) { return x.id !== c.id && shares(c.hz, x.hz); }).sort(function (a, b) { return (b.cat === c.cat) - (a.cat === c.cat); }).slice(0, 3);
    var hz = C.hazards.filter(function (h) { return shares(c.hz, h.hz); }).slice(0, 1);
    if (!cards.length && !hz.length) return '';
    return '<p class="related noprint"><span>Related:</span> ' + cards.map(function (x) { return '<a href="' + BASE + 'respond/#' + esc(x.id) + '">' + esc(x.title) + '</a>'; })
      .concat(hz.map(function (h) { return '<a href="' + BASE + 'learn/#hazard-' + esc(h.k.toLowerCase()) + '">Hazard library ' + esc(h.k) + '</a>'; })).join(' · ') + '</p>';
  }
  function renderBrowse() {
    var tb = $('#br-topics'), ab = $('#br-aud'), out = $('#br-out'); if (!tb || !C.topics) return;
    var st = { t: 'medical', a: 'all' };
    var hm = /^#browse-([a-z]+)$/.exec(location.hash); if (hm && topicName(hm[1])) st.t = hm[1];
    var AUD = [['all', 'Everyone'], ['home', 'Home and family'], ['work', 'Workplaces']];
    function chips() {
      tb.innerHTML = C.topics.map(function (t) { return '<button type="button" class="chip" aria-pressed="' + (st.t === t.id) + '" data-t="' + t.id + '">' + esc(t.t) + '</button>'; }).join('');
      ab.innerHTML = AUD.map(function (a) { return '<button type="button" class="chip" aria-pressed="' + (st.a === a[0]) + '" data-a="' + a[0] + '">' + a[1] + '</button>'; }).join('');
    }
    function has(x) { return (x.hz || []).indexOf(st.t) > -1 && (st.a === 'all' || !x.aud || x.aud.indexOf(st.a) > -1); }
    function draw() {
      chips();
      var cards = C.cards.filter(has), tools = (C.tools || []).filter(has), lines = C.contacts.filter(has), hz = C.hazards.filter(has);
      var grp = function (title, list, fn) { return list.length ? '<div class="br-g"><h3>' + title + ' <span>' + list.length + '</span></h3><ul>' + list.map(fn).join('') + '</ul></div>' : ''; };
      var h = grp('Quick cards', cards, function (c) { return '<li><a href="' + BASE + 'respond/#' + esc(c.id) + '">' + esc(c.title) + '</a><span>' + esc(c.for) + '</span></li>'; }) +
        grp('Tools and live information', tools, function (t) { return '<li><a href="' + BASE + t.u + '">' + esc(t.t) + '</a><span>' + esc(t.s) + '</span></li>'; }) +
        grp('Help lines', lines, function (c) { return '<li><a href="' + BASE + 'get-help/#' + (c.id === '911' ? 'call-911' : esc(c.id)) + '">' + esc(c.name) + ' · ' + esc(c.primary) + '</a><span>' + esc(c.note) + '</span></li>'; }) +
        grp('Hazard library', hz, function (x) { return '<li><a href="' + BASE + 'learn/#hazard-' + esc(x.k.toLowerCase()) + '">' + esc(x.k) + '. ' + esc(x.title) + '</a><span>' + esc(x.sum) + '</span></li>'; });
      out.innerHTML = h ? '<div class="br-grid">' + h + '</div>' : '<p class="empty">Nothing for this combination yet. Try “Everyone”.</p>';
    }
    tb.addEventListener('click', function (e) { var b = e.target.closest('[data-t]'); if (!b) return; st.t = b.getAttribute('data-t'); draw(); $('[data-t="' + st.t + '"]', tb).focus(); });
    ab.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (!b) return; st.a = b.getAttribute('data-a'); draw(); $('[data-a="' + st.a + '"]', ab).focus(); });
    draw();
  }

  function cardHTML(c) {
      return '<article class="qc" id="' + esc(c.id) + '" data-cat="' + esc(c.cat || '') + '" data-print-card><header><h3>' + esc(c.title) + '</h3><p>' + esc(c.for) + '</p></header><div class="body"><ol>' +
        c.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
        (c.note ? '<p class="note">' + esc(c.note) + '</p>' : '') +
        '<p class="src">Source: ' + c.src.map(srcLink).join(' · ') + '. Reviewed ' + longDate(C.verified) + '.</p>' +
        (c.train ? '<p class="src" style="margin-top:4px">Learn more: ' + srcLink(c.train) + '</p>' : '') +
        relatedHTML(c) +
        '<div class="tools noprint"><button class="chip" type="button" data-p365-print>Print this card</button><button class="chip" type="button" data-copy-link="' + esc(c.id) + '">Copy link</button></div></div>' +
        '<a class="call" href="tel:911">Emergency? Call 911</a></article>';
  }
  function renderCards() {
    var box = $('#qcards'); if (!box) return;
    var subs = C.nav.filter(function (n) { return n.id === 'respond'; })[0].subs.filter(function (x) { return !x.planned; });
    box.className = 'qc-groups';
    box.innerHTML = subs.map(function (g) {
      var list = C.cards.filter(function (c) { return c.cat === g.a; });
      if (!list.length) return '';
      return '<section class="qc-group" data-group="' + esc(g.a) + '" aria-labelledby="qg-' + esc(g.a) + '"><h3 class="qc-gh" id="qg-' + esc(g.a) + '">' + esc(g.t) + ' <span>' + list.length + '</span></h3><div class="grid g3">' + list.map(cardHTML).join('') + '</div></section>';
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
    var ul = $('#kit'); if (!ul) return;
    ul.innerHTML = '';
    var items = [{ h: 'Basic kit' }].concat(C.kit.basic.map(function (t, i) { return { id: 'b' + i, t: t }; }), [{ h: 'Also consider' }], C.kit.extra.map(function (t, i) { return { id: 'x' + i, t: t }; }));
    function upd() {
      var n = $$('#kit input:checked').length, basic = C.kit.basic.length;
      var nb = $$('#kit input').slice(0, basic).filter(function (x) { return x.checked; }).length;
      $('#kit-bar').style.width = Math.round(100 * nb / basic) + '%';
      $('#kit-count').textContent = nb + ' of ' + basic + ' basic items ticked' + (n > nb ? ', plus ' + (n - nb) + ' extra' : '') + '.';
    }
    tickList('p365-kit', items, ul, upd); upd();
    $('#kit-src').innerHTML = 'Source: ' + srcLink(C.kit.src) + '. Store water and food in a cool, dry place and replace items as they expire.';
    $('#kit-reset').onclick = function () { store.del('p365-kit'); renderKit(); };
  }
  function renderChecklists() {
    var box = $('#checklists'); if (!box) return;
    box.innerHTML = '';
    C.checklists.forEach(function (cl) {
      var d = document.createElement('div'); d.style.marginBottom = '18px';
      d.innerHTML = '<h3>' + esc(cl.title) + '</h3><ul class="cl" style="columns:1"></ul><p class="src">Source: ' + srcLink(cl.src) + '</p>';
      box.appendChild(d);
      tickList('p365-cl-' + cl.id, cl.items.map(function (t, i) { return { id: 'i' + i, t: t }; }), d.querySelector('ul'));
    });
  }
  var FIELDS = ['f-name', 'f-oc', 'f-ocp', 'f-lc', 'f-lcp', 'f-wc', 'f-wcp', 'f-m1', 'f-m2'];
  function renderSheet() {
    var v = {}; FIELDS.forEach(function (f) { v[f] = $('#' + f).value.trim(); });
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
    if (!$('#sheet-form')) return;
    var saved = null; try { saved = JSON.parse(store.get('p365-sheet') || 'null'); } catch (e) {}
    if (saved) { FIELDS.forEach(function (f) { if (saved[f]) $('#' + f).value = saved[f]; }); $('#f-keep').checked = true; }
    $('#sheet-form').addEventListener('input', renderSheet);
    $('#sheet-form').addEventListener('change', renderSheet);
    $('#sheet-form').addEventListener('submit', function (e) { e.preventDefault(); });
    $('#sheet-clear').addEventListener('click', function () { $('#sheet-form').reset(); store.del('p365-sheet'); renderSheet(); });
    renderSheet();
  }
  function renderHazards() {
    var box = $('#hz'); if (!box) return;
    box.innerHTML = C.hazards.map(function (h) {
      return '<details class="hz" id="hazard-' + esc(h.k.toLowerCase()) + '" data-q="' + esc((h.title + ' ' + h.sum + ' ' + h.links.map(function (l) { return l.t; }).join(' ')).toLowerCase()) + '"><summary><span class="k" aria-hidden="true">' + esc(h.k) + '</span>' + esc(h.title) + '</summary><div class="in"><p style="margin:0">' + esc(h.sum) + '</p><ul>' +
        h.links.map(function (l) { return '<li>' + srcLink(l) + '</li>'; }).join('') + '</ul>' + (function () {
          var cs = C.cards.filter(function (x) { return shares(h.hz, x.hz); });
          return cs.length ? '<p class="related"><span>Quick cards:</span> ' + cs.map(function (x) { return '<a href="' + BASE + 'respond/#' + esc(x.id) + '">' + esc(x.title) + '</a>'; }).join(' · ') + '</p>' : '';
        })() + '<p class="related"><a href="' + BASE + 'learn/#browse-' + esc((h.hz || ['general'])[0]) + '">Everything on this topic</a></p></div></details>';
    }).join('') + '<p class="empty" id="hz-none" hidden>No category matches. Try a broader word, or browse <a href="https://www.ready.gov/" rel="noopener">Ready.gov</a>.</p>';
    var q = $('#hz-q');
    if (q) q.addEventListener('input', function (e) {
      var v = e.target.value.trim().toLowerCase(), any = false;
      $$('#hz .hz').forEach(function (d) { var m = !v || d.getAttribute('data-q').indexOf(v) > -1; d.hidden = !m; if (m) any = true; if (v && m) d.open = true; });
      $('#hz-none').hidden = any;
    });
  }
  function renderRecover() { var r = $('#rec'); if (r) r.innerHTML = C.recover.map(function (l) { return '<li>' + srcLink(l) + '</li>'; }).join(''); }
  function renderCalendar() {
    var cal = $('#cal'); if (!cal) return;
    var now = new Date().getMonth();
    cal.innerHTML = C.calendar.map(function (m, i) { return '<button type="button" class="mo' + (i === now ? ' now' : '') + '" data-i="' + i + '" id="calendar-' + m.m.toLowerCase() + '" aria-pressed="false"><b>' + esc(m.m) + (i === now ? ' · this month' : '') + '</b><span>' + esc(m.theme) + '</span></button>'; }).join('');
    function show(i) {
      var m = C.calendar[i];
      $$('#cal .mo').forEach(function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-i') === i ? 'true' : 'false'); });
      var today = new Date(), isNow = i === today.getMonth();
      var days = (m.days || []).map(function (d, k) {
        var cur = isNow && k + 1 === today.getDate();
        return '<li' + (cur ? ' class="today" aria-current="date"' : '') + ' id="tip-' + (i + 1) + '-' + (k + 1) + '"><b>' + esc(m.m.slice(0, 3)) + ' ' + (k + 1) + (cur ? ' · today' : '') + '</b> ' + esc(d.t) + ' <span class="src">' + srcLink(d.s) + '</span> <a class="day-share" href="' + dayUrl(i, k + 1) + '">Share<span class="sr"> ' + esc(m.m) + ' ' + (k + 1) + '</span></a></li>';
      }).join('');
      $('#mo-detail').innerHTML = '<h3>' + esc(m.m) + ': ' + esc(m.theme) + '</h3><p style="margin:0 0 6px"><b>This month, try to:</b></p><ul style="margin:0 0 8px;padding-left:18px">' + m.actions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul><p class="src" style="margin:0 0 12px">Official resources: ' + m.links.map(srcLink).join(' · ') + '</p>' +
        (days ? '<details class="hz daily"' + (isNow ? ' open' : '') + '><summary><span class="k" aria-hidden="true">' + m.days.length + '</span>One action a day in ' + esc(m.m) + '</summary><div class="in"><ol class="daily-list">' + days + '</ol><p class="src">Each action links to the official source it comes from. Reviewed ' + esc(longDate(C.verified)) + '.</p></div></details>' : '');
    }
    $$('#cal .mo').forEach(function (b) { b.addEventListener('click', function () { show(+b.getAttribute('data-i')); }); });
    var hm = /^#calendar-(\w+)/.exec(location.hash), start = now, ht = /^#tip-(\d+)-\d+$/.exec(location.hash);
    if (ht) start = Math.max(0, Math.min(11, +ht[1] - 1));
    if (hm) C.calendar.forEach(function (m, i) { if (m.m.toLowerCase() === hm[1]) start = i; });
    show(start);
  }
  function renderAbout() {
    if (!$('#verified')) return;
    $('#verified').textContent = longDate(C.verified);
    $('#reviewby').textContent = longDate(C.reviewBy);
    fetch(BASE + '_links.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      $('#linkcheck').textContent = 'Last check: ' + fmtDate(j.checked.replace('Z', ':00Z')) + ' — ' + j.ok + ' of ' + j.total + ' links working' + (j.blocked ? ', ' + j.blocked + ' could not be checked automatically' : '') + (j.broken ? ', ' + j.broken + ' broken and being fixed' : '') + '.';
    }).catch(function () {});
  }

  /* ---------- dashboard: tiles and 365 Days of Preparedness ---------- */
  /* 365 squares behind the Days of Preparedness band: past days lit, today red */
  function daysBg(band) {
    if (!band || $('.d365-bg', band)) return;
    var d = new Date(), y = d.getFullYear(), leap = new Date(y, 1, 29).getMonth() === 1, total = leap ? 366 : 365;
    var doy = Math.floor((Date.UTC(y, d.getMonth(), d.getDate()) - Date.UTC(y, 0, 1)) / 864e5);
    var bg = document.createElement('div'); bg.className = 'd365-bg'; bg.setAttribute('aria-hidden', 'true');
    var h = '';
    for (var i = 0; i < total; i++) h += '<i class="' + (i < doy ? 'p' : i === doy ? 't' : 'f') + '" style="--k:' + Math.min(i, doy) + '"></i>';
    bg.innerHTML = h; band.insertBefore(bg, band.firstChild);
    function fit() {
      var W = band.clientWidth, H = band.clientHeight; if (!W || !H) return;
      var cols = Math.max(12, Math.round(Math.sqrt(total * W / H)));
      var rows = Math.ceil(total / cols);
      bg.style.gridTemplateColumns = 'repeat(' + cols + ',1fr)'; bg.style.gridTemplateRows = 'repeat(' + rows + ',1fr)';
    }
    fit(); window.addEventListener('resize', fit);
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { start(); io.disconnect(); } }, { threshold: 0.2 });
      io.observe(band);
    } else start();
    // sweep the year in, hold a moment, then fade the squares away
    function start() {
      bg.classList.add('go');
      setTimeout(function () { bg.classList.add('done'); }, doy * 7 + 500 + 1500);
    }
  }

  /* ---------- Prepare: emergency supply calculator (Ready.gov guidance) ---------- */
  function initCalc() {
    var f = $('#calc-form'); if (!f) return;
    var P = $('#c-people'), D = $('#c-days'), H = $('#c-hot'), out = $('#calc-out');
    function clamp(el) { var v = Math.round(+el.value || 0), lo = +el.min, hi = +el.max; v = Math.max(lo, Math.min(hi, v)); el.value = v; return v; }
    function n(x) { return x.toLocaleString(); }
    function run() {
      var p = clamp(P), d = clamp(D), g = p * d, hot = H.checked;
      var bottles = Math.ceil(g * 128 / 16.9);
      out.innerHTML =
        '<div class="calc-big"><span class="calc-n" data-n="' + g + '">' + n(g) + '</span><span class="calc-u">gallon' + (g === 1 ? '' : 's') + ' of water</span></div>' +
        '<p class="calc-eq">' + n(p) + ' ' + (p === 1 ? 'person' : 'people') + ' × ' + n(d) + ' day' + (d === 1 ? '' : 's') + ' × 1 gallon. That’s about <b>' + n(g) + '</b> one-gallon jugs or <b>' + n(bottles) + '</b> 16.9 oz bottles.</p>' +
        (hot ? '<p class="calc-hot">In very hot temperatures, water needs can double. Plan for up to <b>' + n(g * 2) + ' gallons</b>.</p>' : '') +
        '<p class="calc-food"><b>Food:</b> non-perishable food for ' + n(p) + ' ' + (p === 1 ? 'person' : 'people') + ' for ' + n(d) + ' day' + (d === 1 ? '' : 's') + ', plus a manual can opener.</p>';
      try { store.set('p365-calc', JSON.stringify({ p: p, d: d, h: hot ? 1 : 0 })); } catch (e) {}
    }
    try { var sv = JSON.parse(store.get('p365-calc') || 'null'); if (sv) { P.value = sv.p; D.value = sv.d; H.checked = !!sv.h; } } catch (e) {}
    [P, D].forEach(function (el) { el.addEventListener('input', function () { if (el.value !== '') run(); }); el.addEventListener('change', run); });
    H.addEventListener('change', run);
    $$('[data-step]', f).forEach(function (b) { b.addEventListener('click', function () { var el = $('#' + b.getAttribute('data-step')); el.value = (+el.value || 0) + (+b.getAttribute('data-d')); run(); }); });
    $$('[data-days]', f).forEach(function (b) { b.addEventListener('click', function () { D.value = b.getAttribute('data-days'); run(); }); });
    run();
  }

  /* ---------- Prepare: "How prepared is your workplace?" (no score, not a certification) ---------- */
  function renderWorkCheck() {
    var box = $('#wc'); if (!box || !C.workcheck) return;
    var ans = {}; try { ans = JSON.parse(store.get('p365-work') || '{}'); } catch (e) {}
    var CH = [['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure'], ['na', 'Doesn’t apply']];
    box.innerHTML = C.workcheck.map(function (g, gi) {
      return '<fieldset class="wc-g"><legend>' + esc(g.g) + '</legend>' + g.items.map(function (it) {
        return '<div class="wc-q" role="radiogroup" aria-labelledby="wcq-' + it.id + '"><p id="wcq-' + it.id + '">' + esc(it.q) + '</p><div class="wc-a">' +
          CH.filter(function (c) { return c[0] !== 'na' || it.na; }).map(function (c) {
            return '<label class="wc-opt"><input type="radio" name="wc-' + it.id + '" value="' + c[0] + '"' + (ans[it.id] === c[0] ? ' checked' : '') + '><span>' + c[1] + '</span></label>';
          }).join('') + '</div></div>';
      }).join('') + '</fieldset>';
    }).join('');
    function draw() {
      var steps = [], have = [], left = 0, all = [];
      C.workcheck.forEach(function (g) { g.items.forEach(function (it) { all.push(it); var a = ans[it.id]; if (!a) left++; else if (a === 'yes') have.push(it); else if (a !== 'na') steps.push([it, a]); }); });
      var h = '';
      if (steps.length) h += '<h4>Your next steps (' + steps.length + ')</h4><ol class="wc-steps">' + steps.map(function (x) {
        return '<li><b>' + esc(x[0].step) + '</b>' + (x[1] === 'unsure' ? ' <span class="wc-tag">You weren’t sure</span>' : '') + '<span class="src">Source: ' + srcLink(x[0].s) + '</span></li>';
      }).join('') + '</ol>';
      if (have.length) h += '<details class="wc-have"><summary>What you have in place (' + have.length + ')</summary><ul>' + have.map(function (it) { return '<li>' + esc(it.q) + '</li>'; }).join('') + '</ul></details>';
      if (left) h += '<p class="src">' + left + ' of ' + all.length + ' questions still to answer.</p>';
      else if (!steps.length) h += '<p><b>No next steps from this check.</b> Keep reviewing your plan with employees and whenever it changes.</p>';
      $('#wc-out').innerHTML = h;
    }
    box.addEventListener('change', function (e) {
      var t = e.target; if (t.type !== 'radio') return;
      ans[t.name.slice(3)] = t.value; try { store.set('p365-work', JSON.stringify(ans)); } catch (er) {} draw();
    });
    $('#wc-reset').addEventListener('click', function () { ans = {}; try { store.set('p365-work', '{}'); } catch (e) {} $$('input', box).forEach(function (i) { i.checked = false; }); draw(); });
    draw();
  }

  /* ---------- Prepare: plan builder (templates in content.json "plans") ---------- */
  function renderPlanBuilder() {
    var form = $('#pb-form'), doc = $('#pb-doc'); if (!form || !C.plans) return;
    var pick0 = location.hash === '#after-action' ? 'aar' : (store.get('p365-plan-cur') || C.plans[0].id);
    var plan = C.plans.filter(function (p) { return p.id === pick0; })[0] || C.plans[0], key = function () { return 'p365-plan-' + plan.id; }, v = {};
    function load() { try { v = JSON.parse(store.get(key()) || '{}') || {}; } catch (e) { v = {}; } }
    function save() { try { store.set(key(), JSON.stringify(v)); } catch (e) {} }
    function fid(sec, f) { return 'pb-' + sec.id + '-' + f.id; }
    function val(sec, f) { return v[sec.id + '.' + f.id]; }
    function drawPick() {
      $('#pb-pick').innerHTML = C.plans.length > 1 ? C.plans.map(function (p) { return '<button type="button" class="chip" aria-pressed="' + (p.id === plan.id) + '" data-plan="' + p.id + '">' + esc(p.title) + '</button>'; }).join('') + '<p class="pb-intro">' + esc(plan.intro) + '</p>' : '';
      var pb = $('[data-p365-print="#pb-doc"]'); if (pb) pb.setAttribute('data-p365-print-title', plan.title);
    }
    $('#pb-pick').addEventListener('click', function (e) {
      var b = e.target.closest('[data-plan]'); if (!b) return;
      plan = C.plans.filter(function (p) { return p.id === b.getAttribute('data-plan'); })[0];
      try { store.set('p365-plan-cur', plan.id); } catch (er) {}
      load(); drawPick(); drawForm(); drawDoc(); $('[data-plan="' + plan.id + '"]').focus();
    });
    function field(sec, f) {
      var id = fid(sec, f), cur = val(sec, f), lab = '<label for="' + id + '">' + esc(f.l) + '</label>';
      if (f.t === 'area') return '<div class="pb-f">' + lab + '<textarea id="' + id + '" rows="3" data-k="' + sec.id + '.' + f.id + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + '>' + esc(cur || '') + '</textarea></div>';
      if (f.t === 'rows') {
        var rows = (cur && cur.length ? cur : [f.cols.map(function () { return ''; })]);
        return '<div class="pb-f"><p class="pb-lbl" id="' + id + '-l">' + esc(f.l) + '</p><table class="pb-rows" aria-labelledby="' + id + '-l"><thead><tr>' + f.cols.map(function (c) { return '<th scope="col">' + esc(c) + '</th>'; }).join('') + '<th><span class="sr">Remove</span></th></tr></thead><tbody>' +
          rows.map(function (r, ri) { return '<tr>' + f.cols.map(function (c, ci) { return '<td><input type="text" aria-label="' + esc(c) + ', row ' + (ri + 1) + '" data-row="' + sec.id + '.' + f.id + '" data-ri="' + ri + '" data-ci="' + ci + '" value="' + esc(r[ci] || '') + '"></td>'; }).join('') + '<td><button type="button" class="chip pb-del" data-del="' + sec.id + '.' + f.id + '" data-ri="' + ri + '" aria-label="Remove row ' + (ri + 1) + '">×</button></td></tr>'; }).join('') +
          '</tbody></table><button type="button" class="chip" data-add="' + sec.id + '.' + f.id + '" data-n="' + f.cols.length + '">Add a row</button></div>';
      }
      if (f.t === 'checks') return '<div class="pb-f"><p class="pb-lbl">' + esc(f.l) + '</p><div class="pb-checks">' + f.opts.map(function (o) { return '<label class="toggle"><input type="checkbox" data-chk="' + sec.id + '.' + f.id + '" value="' + o[0] + '"' + ((cur || []).indexOf(o[0]) > -1 ? ' checked' : '') + '> ' + esc(o[1]) + '</label>'; }).join('') + '</div></div>';
      return '<div class="pb-f">' + lab + '<input id="' + id + '" type="' + (f.t === 'date' ? 'date' : 'text') + '" data-k="' + sec.id + '.' + f.id + '" value="' + esc(cur || '') + '"></div>';
    }
    function drawForm() {
      form.innerHTML = plan.sections.map(function (sec, i) {
        var na = v[sec.id + '.__na'];
        return '<fieldset class="pb-sec"><legend><span class="pb-n">' + (i + 1) + '</span>' + esc(sec.h) + (sec.req ? ' <span class="pb-req">' + (plan.id === 'eap' ? '1910.38' : '') + esc(sec.req) + '</span>' : '') + '</legend>' +
          (sec.na ? '<label class="toggle pb-na"><input type="checkbox" data-na="' + sec.id + '"' + (na ? ' checked' : '') + '> Doesn’t apply to this site</label>' : '') +
          '<div class="pb-fields"' + (na ? ' hidden' : '') + '>' + sec.fields.map(function (f) { return field(sec, f); }).join('') + '</div></fieldset>';
      }).join('');
    }
    function para(t) { return esc(t).replace(/\n/g, '<br>'); }
    function drawDoc() {
      var o = v['org.org'] || '[Organization]', h = '<p class="pb-d-k">' + esc(plan.title) + '</p><h4>' + esc(o) + '</h4>' +
        '<p class="pb-d-meta">' + esc(v['org.site'] || (plan.id === 'eap' ? '[Site]' : '[Incident or exercise]')) + (v['org.date'] ? ' · ' + esc(longDate(v['org.date'])) : '') + '</p>';
      plan.sections.forEach(function (sec) {
        if (sec.id === 'org') {
          var cf = sec.fields.filter(function (f) { return f.id === 'contact'; })[0];
          h += '<h5>' + (plan.id === 'eap' ? 'Plan contact' : esc(cf.l)) + '</h5><p>' + (v['org.contact'] ? esc(v['org.contact']) + (v['org.contact_how'] ? ', ' + esc(v['org.contact_how']) : '') : '<span class="pb-todo">' + (plan.id === 'eap' ? 'Add the person or job title to contact.' : 'Add who led the review.') + '</span>') + '</p>';
          return;
        }
        h += '<h5>' + esc(sec.h) + '</h5>';
        if (v[sec.id + '.__na']) { h += '<p>Does not apply at this site.</p>'; return; }
        sec.fields.forEach(function (f) {
          var x = val(sec, f);
          if (f.t === 'rows') {
            var rows = (x || []).filter(function (r) { return r.some(Boolean); });
            h += rows.length ? '<table><thead><tr>' + f.cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + f.cols.map(function (c, ci) { return '<td>' + esc(r[ci] || '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' : '<p class="pb-todo">' + esc(f.l) + '.</p>';
          } else if (f.t === 'checks') {
            var on = f.opts.filter(function (op) { return (x || []).indexOf(op[0]) > -1; });
            if (on.length) h += '<ul>' + on.map(function (op) { var card = C.cards.filter(function (c) { return c.id === op[2]; })[0]; return '<li>' + esc(op[1]) + (card ? ': follow the Prepared365 quick card “' + esc(card.title) + '” (' + location.origin + BASE + 'respond/#' + op[2] + ')' : '') + '</li>'; }).join('') + '</ul>';
            else h += '<p class="pb-todo">No hazard-specific procedures added.</p>';
          } else {
            h += x ? '<p><b>' + esc(f.l) + ':</b> ' + para(x) + '</p>' : '<p class="pb-todo">' + esc(f.l) + '.</p>';
          }
        });
      });
      h += '<p class="pb-d-foot">Prepared with Prepared365 (hrandsafetycongress.com/prepared365), based on ' + plan.src.map(function (s) { return esc(s.t); }).join(' and ') + '. A planning aid, not legal advice or a certification. In an emergency, call 911.</p>';
      doc.innerHTML = h;
    }
    function blank(k) { var n = 3; plan.sections.forEach(function (sc) { sc.fields.forEach(function (f) { if (sc.id + '.' + f.id === k && f.cols) n = f.cols.length; }); }); return new Array(n).fill(''); }
    function rowsOf(k) { var r = v[k]; if (!r || !r.length) r = v[k] = [blank(k)]; return r; }
    form.addEventListener('input', function (e) {
      var t = e.target;
      if (t.hasAttribute('data-k')) v[t.getAttribute('data-k')] = t.value;
      else if (t.hasAttribute('data-row')) { var r = rowsOf(t.getAttribute('data-row')); r[+t.getAttribute('data-ri')][+t.getAttribute('data-ci')] = t.value; }
      else return;
      save(); drawDoc();
    });
    form.addEventListener('change', function (e) {
      var t = e.target;
      if (t.hasAttribute('data-na')) { v[t.getAttribute('data-na') + '.__na'] = t.checked; t.closest('fieldset').querySelector('.pb-fields').hidden = t.checked; }
      else if (t.hasAttribute('data-chk')) { var k = t.getAttribute('data-chk'); v[k] = $$('[data-chk="' + k + '"]', form).filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); }
      else return;
      save(); drawDoc();
    });
    form.addEventListener('click', function (e) {
      var a = e.target.closest('[data-add],[data-del]'); if (!a) return;
      if (a.hasAttribute('data-add')) { var k = a.getAttribute('data-add'); rowsOf(k).push(new Array(+a.getAttribute('data-n')).fill('')); }
      else { var k2 = a.getAttribute('data-del'), r = rowsOf(k2); r.splice(+a.getAttribute('data-ri'), 1); if (!r.length) r.push(blank(k2)); }
      save(); drawForm(); drawDoc();
    });
    $('#pb-clear').addEventListener('click', function () { if (!window.confirm('Clear every answer in this plan? This can’t be undone.')) return; v = {}; save(); drawForm(); drawDoc(); });
    $('#pb-dl').addEventListener('click', function () {
      var html = '<html><head><meta charset="utf-8"><title>' + esc(plan.title) + '</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#111}h4{font-size:18pt;color:#001257;margin:0}h5{font-size:13pt;color:#001257;margin:16pt 0 4pt}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:4pt;text-align:left}.pb-d-k{font-size:9pt;letter-spacing:2pt;text-transform:uppercase;color:#BD2024;font-weight:bold}.pb-todo{color:#777;font-style:italic}.pb-d-foot{font-size:9pt;color:#555;margin-top:18pt}</style></head><body>' + doc.innerHTML + '</body></html>';
      var blob = new Blob(['﻿', html], { type: 'application/msword' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = (v['org.org'] ? v['org.org'].replace(/[^\w]+/g, '-') + '-' : '') + plan.title.toLowerCase().replace(/[^\w]+/g, '-') + '.doc';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });
    window.addEventListener('hashchange', function () { if (location.hash === '#after-action' && plan.id !== 'aar') { var b = $('[data-plan="aar"]'); if (b) b.click(); } });
    load(); drawPick(); drawForm(); drawDoc();
  }

  /* ---------- Recover: recovery roadmap with progress saved on the device ---------- */
  function renderRoadmap() {
    var box = $('#rm'); if (!box || !C.recovery) return;
    var who = store.get('p365-rm-who') || 'home', done = {};
    try { done = JSON.parse(store.get('p365-rm') || '{}') || {}; } catch (e) {}
    function draw() {
      var phases = C.recovery[who], total = 0, n = 0;
      phases.forEach(function (ph, pi) { ph.steps.forEach(function (st, si) { total++; if (done[who + '-' + pi + '-' + si]) n++; }); });
      $$('[data-rm-who]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-rm-who') === who); });
      $('#rm-count').textContent = n + ' of ' + total + ' steps done';
      $('#rm-bar').style.width = (total ? Math.round(n / total * 100) : 0) + '%';
      box.innerHTML = phases.map(function (ph, pi) {
        var pn = ph.steps.filter(function (st, si) { return done[who + '-' + pi + '-' + si]; }).length;
        return '<div class="rm-ph"><h3><span class="rm-pn">' + (pi + 1) + '</span>' + esc(ph.p) + ' <span class="rm-pc">' + pn + ' of ' + ph.steps.length + '</span></h3><ul>' + ph.steps.map(function (st, si) {
          var id = who + '-' + pi + '-' + si;
          return '<li><label class="rm-step"><input type="checkbox" data-rm="' + id + '"' + (done[id] ? ' checked' : '') + '><span><b>' + esc(st[0]) + '</b><span class="src">Source: ' + srcLink(st[1]) + '</span></span></label></li>';
        }).join('') + '</ul></div>';
      }).join('') + (who === 'work' ? '<p class="rm-more"><a href="' + BASE + 'prepare/#after-action">Start an after-action review in the Plan builder</a></p>' : '');
    }
    $('#rm-who').addEventListener('click', function (e) { var b = e.target.closest('[data-rm-who]'); if (!b) return; who = b.getAttribute('data-rm-who'); try { store.set('p365-rm-who', who); } catch (er) {} draw(); });
    box.addEventListener('change', function (e) { var c = e.target; if (!c.hasAttribute('data-rm')) return; if (c.checked) done[c.getAttribute('data-rm')] = 1; else delete done[c.getAttribute('data-rm')]; try { store.set('p365-rm', JSON.stringify(done)); } catch (er) {} var y = window.scrollY; draw(); window.scrollTo(0, y); $('[data-rm="' + c.getAttribute('data-rm') + '"]').focus(); });
    $('#rm-reset').addEventListener('click', function () { if (!window.confirm('Clear your progress on this roadmap?')) return; Object.keys(done).forEach(function (k) { if (k.indexOf(who + '-') === 0) delete done[k]; }); try { store.set('p365-rm', JSON.stringify(done)); } catch (er) {} draw(); });
    draw();
  }

  /* ---------- Prepare: tabletop exercise generator (content.json "ttx") ---------- */
  function wordDownload(node, title, name) {
    var html = '<html><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#111}h4{font-size:18pt;color:#001257;margin:0}h5{font-size:13pt;color:#001257;margin:16pt 0 4pt}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:4pt;text-align:left}.pb-d-k{font-size:9pt;letter-spacing:2pt;text-transform:uppercase;color:#BD2024;font-weight:bold}.pb-todo{color:#777;font-style:italic}.pb-d-foot{font-size:9pt;color:#555;margin-top:18pt}.tx-notes{border-bottom:1px solid #999;height:18pt}</style></head><body>' + node.innerHTML + '</body></html>';
    var blob = new Blob(['﻿', html], { type: 'application/msword' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function renderTTX() {
    var doc = $('#tx-doc'); if (!doc || !C.ttx) return;
    var T = C.ttx, st = {}; try { st = JSON.parse(store.get('p365-ttx') || '{}') || {}; } catch (e) {}
    st.s = st.s || T.scenarios[0].id;
    ['org', 'date', 'start', 'len'].forEach(function (k) { if (st[k]) $('#tx-' + k).value = st[k]; });
    function save() { try { store.set('p365-ttx', JSON.stringify(st)); } catch (e) {} }
    function clock(min) { var h = Math.floor(min / 60) % 24, m = min % 60, ap = h < 12 ? 'a.m.' : 'p.m.', hh = h % 12 || 12; return hh + ':' + (m < 10 ? '0' : '') + m + ' ' + ap; }
    function draw() {
      var sc = T.scenarios.filter(function (x) { return x.id === st.s; })[0] || T.scenarios[0];
      $('#tx-scen').innerHTML = T.scenarios.map(function (x) { return '<button type="button" class="chip" aria-pressed="' + (x.id === sc.id) + '" data-sc="' + x.id + '">' + esc(x.t) + '</button>'; }).join('');
      var org = $('#tx-org').value.trim(), date = $('#tx-date').value, len = +$('#tx-len').value, t0 = ($('#tx-start').value || '09:00').split(':'), start = (+t0[0]) * 60 + (+t0[1] || 0);
      var intro = 10, wash = len >= 90 ? 20 : 15, mod = Math.floor((len - intro - wash) / sc.mods.length / 5) * 5, t = start;
      var agenda = [['Welcome, objectives and ground rules', intro]].concat(sc.mods.map(function (m, i) { return ['Module ' + (i + 1) + ': ' + m.h, mod]; }), [['Hot wash', len - intro - wash - mod * sc.mods.length + wash]]);
      var card = C.cards.filter(function (c) { return c.id === sc.card; })[0];
      var h = '<p class="pb-d-k">Tabletop exercise</p><h4>' + esc(sc.t) + '</h4><p class="pb-d-meta">' + esc(org || '[Organization]') + (date ? ' · ' + esc(longDate(date)) : '') + ' · ' + (len === 60 ? '1 hour' : len === 120 ? '2 hours' : '90 minutes') + '</p>' +
        '<h5>Objectives</h5><ul>' + sc.obj.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul>' +
        '<h5>Ground rules</h5><ul>' + T.rules.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' +
        '<h5>Agenda</h5><table><tbody>' + agenda.map(function (a) { var row = '<tr><td>' + clock(t) + '</td><td>' + esc(a[0]) + '</td></tr>'; t += a[1]; return row; }).join('') + '<tr><td>' + clock(t) + '</td><td>End</td></tr></tbody></table>' +
        sc.mods.map(function (m, i) { return '<h5>Module ' + (i + 1) + ': ' + esc(m.h) + '</h5><p><i>' + esc(m.s) + '</i></p><p><b>Discussion questions</b></p><ol>' + m.q.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ol><p class="tx-nl">Notes</p><div class="tx-notes"></div><div class="tx-notes"></div>'; }).join('') +
        '<h5>Hot wash</h5><ol>' + T.hotwash.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ol>' +
        '<h5>After the exercise</h5><p>Record what worked, what needs to improve, and who will fix it by when in an after-action review (Prepared365 Plan builder: ' + location.origin + BASE + 'prepare/#after-action).' + (card ? ' For reference during discussion, see the quick card “' + esc(card.title) + '” (' + location.origin + BASE + 'respond/#' + card.id + ').' : '') + '</p>' +
        '<p class="pb-d-foot">Prepared with Prepared365 (hrandsafetycongress.com/prepared365) in the format of ' + T.src.map(function (s) { return esc(s.t); }).join(' and ') + '. The scenario is fictional and for discussion only. In a real emergency, call 911.</p>';
      doc.innerHTML = h;
    }
    $('#tx-scen').addEventListener('click', function (e) { var b = e.target.closest('[data-sc]'); if (!b) return; st.s = b.getAttribute('data-sc'); save(); draw(); $('[data-sc="' + st.s + '"]').focus(); });
    ['org', 'date', 'start', 'len'].forEach(function (k) { $('#tx-' + k).addEventListener('input', function () { st[k] = this.value; save(); draw(); }); $('#tx-' + k).addEventListener('change', function () { st[k] = this.value; save(); draw(); }); });
    $('#tx-dl').addEventListener('click', function () { var sc = T.scenarios.filter(function (x) { return x.id === st.s; })[0]; wordDownload(doc, 'Tabletop exercise: ' + sc.t, 'tabletop-exercise-' + sc.id + '.doc'); });
    draw();
  }

  /* ---------- Dashboard: "Help me find" guided helper (rules only, no AI) ---------- */
  function renderHelpMeFind() {
    var box = $('#hmf'); if (!box || !C.tools) return;
    var a = {}, step = 0;
    try { a = JSON.parse(store.get('p365-hmf') || '{}') || {}; if (a.done) step = 99; } catch (e) {}
    var Q = [
      { k: 'who', q: 'Who are you preparing?', o: [['home', 'Myself and my household'], ['work', 'A workplace'], ['both', 'Both']] },
      { k: 'when', q: 'Where are you right now?', o: [['prepare', 'Getting ready'], ['now', 'Something is happening now'], ['after', 'Recovering after an emergency']] },
      { k: 'hz', q: 'What concerns you most? Choose any that apply.', multi: true },
      { k: 'size', q: 'How many employees work at the site?', o: [['small', '10 or fewer'], ['large', '11 or more']], only: function () { return a.who !== 'home' && a.when === 'prepare'; } }];
    function save() { try { store.set('p365-hmf', JSON.stringify(a)); } catch (e) {} }
    function steps() { return Q.filter(function (q) { return !q.only || q.only(); }).filter(function (q) { return !(a.when === 'now' && q.k === 'hz' && false); }); }
    function chips(q) {
      if (q.multi) {
        var tp = C.topics.filter(function (t) { return t.id !== 'general' && t.id !== 'recovery' && (a.who !== 'home' || t.id !== 'work'); });
        var sel = a.hz || [];
        return '<div class="br-chips">' + tp.map(function (t) { return '<button type="button" class="chip" aria-pressed="' + (sel.indexOf(t.id) > -1) + '" data-hz="' + t.id + '">' + esc(t.t) + '</button>'; }).join('') + '</div>' +
          '<div class="hmf-nav"><button type="button" class="btn" data-next>' + (sel.length ? 'Show my starting points' : 'Not sure: show the basics') + '</button></div>';
      }
      return '<div class="br-chips">' + q.o.map(function (o) { return '<button type="button" class="chip" aria-pressed="' + (a[q.k] === o[0]) + '" data-ans="' + q.k + '" data-v="' + o[0] + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>';
    }
    function aud(x) { return a.who === 'both' || !x.aud || x.aud.indexOf(a.who) > -1; }
    function hzScore(x) { var h = a.hz && a.hz.length ? a.hz : ['general']; return (x.hz || []).filter(function (z) { return h.indexOf(z) > -1; }).length; }
    function results() {
      var stage = a.when === 'now' ? 'respond' : a.when === 'after' ? 'recover' : 'prepare';
      var tools = C.tools.filter(function (t) { return t.st === stage && aud(t); }).map(function (t) { return [t, hzScore(t) + ((t.hz || []).indexOf('general') > -1 ? 0.5 : 0) + (a.who !== 'home' && (t.hz || []).indexOf('work') > -1 ? 2 : 0) + (a.who === 'home' && t.aud && t.aud.length === 1 && t.aud[0] === 'home' ? 2 : 0) + (a.who !== 'home' && t.u === 'prepare/#workplace-check' ? 3 : 0) + (a.who !== 'home' && t.u === 'prepare/#plan-builder' ? 2 : 0)]; }).filter(function (x) { return a.when !== 'now' || hzScore(x[0]) > 0 || !(a.hz && a.hz.length); })
        .sort(function (x, y) { return y[1] - x[1]; }).slice(0, 4).map(function (x) { return x[0]; });
      var hz = a.hz && a.hz.length ? a.hz : [];
      var cards = [];
      if (hz.length) {
        var pools = hz.map(function (z) { return C.cards.filter(function (c) { return aud(c) && (c.hz || [])[0] === z; }).concat(C.cards.filter(function (c) { return aud(c) && (c.hz || []).indexOf(z) > 0; })); });
        for (var r = 0; cards.length < 6 && r < 12; r++) pools.forEach(function (pl) { var c = pl[r]; if (c && cards.indexOf(c) < 0 && cards.length < 6) cards.push(c); });
      } else if (a.when !== 'after') cards = C.cards.filter(function (c) { return ['call-911', 'cpr', 'fire', 'tornado', 'evacuation', 'shelter-in-place'].indexOf(c.id) > -1; });
      var lines = C.contacts.filter(function (c) { return c.id === '911' || (hz.length ? hz.some(function (z) { return (c.hz || []).indexOf(z) > -1; }) : false) || (a.when === 'after' && (c.hz || []).indexOf('recovery') > -1); }).slice(0, 5);
      var li = function (href, t, s) { return '<li><a href="' + href + '">' + esc(t) + '</a>' + (s ? '<span>' + esc(s) + '</span>' : '') + '</li>'; };
      var h = '';
      if (a.when === 'now') h += '<div class="hmf-911"><b>If anyone is in danger, call 911 now.</b> Prepared365 is not an emergency or dispatch service.</div>';
      h += '<div class="br-grid hmf-res">';
      var cardsHTML = cards.length ? '<div class="br-g"><h3>' + (a.when === 'now' ? 'What to do right now' : 'Know what to do') + '</h3><ul>' + cards.map(function (c) { return li(BASE + 'respond/#' + c.id, c.title, c.for); }).join('') + '</ul></div>' : '';
      if (a.when === 'now') h += cardsHTML;
      if (tools.length) h += '<div class="br-g"><h3>' + (a.when === 'now' ? 'Live information' : 'Start here') + '</h3><ul>' + tools.map(function (t) { return li(BASE + t.u, t.t, t.s); }).join('') + '</ul>' +
        (a.size === 'small' ? '<p class="hmf-note">OSHA allows an employer with 10 or fewer employees to communicate an emergency action plan orally instead of in writing. A written plan is still a good reference. <a href="https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.38" rel="noopener">29 CFR 1910.38(b)</a></p>' : '') + '</div>';
      if (a.when !== 'now') h += cardsHTML;
      if (lines.length) h += '<div class="br-g"><h3>Help lines</h3><ul>' + lines.map(function (c) { return li(BASE + 'get-help/#' + (c.id === '911' ? 'call-911' : c.id), c.name + ' · ' + c.primary, c.note); }).join('') + '</ul></div>';
      if (hz.length) h += '<div class="br-g"><h3>Everything on your topics</h3><ul>' + hz.map(function (z) { return li(BASE + 'learn/#browse-' + z, topicName(z), ''); }).join('') + '</ul></div>';
      h += '</div><div class="hmf-nav"><button type="button" class="btn ghost" data-restart>Start over</button></div>';
      return h;
    }
    function draw() {
      var ss = steps();
      if (step >= ss.length) { a.done = 1; save(); box.innerHTML = '<p class="hmf-k">Your starting points</p>' + results(); return; }
      var q = ss[step];
      box.innerHTML = '<p class="hmf-k">Question ' + (step + 1) + ' of ' + ss.length + '</p><h3 class="hmf-q" tabindex="-1">' + esc(q.q) + '</h3>' + chips(q) + (step ? '<div class="hmf-nav"><button type="button" class="chip" data-back>Back</button></div>' : '');
    }
    function focusQ() { var h = $('.hmf-q, .hmf-k', box); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
    box.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-ans')) { a[t.getAttribute('data-ans')] = t.getAttribute('data-v'); delete a.done; if (a.who === 'home') delete a.size; step++; save(); draw(); focusQ(); }
      else if (t.hasAttribute('data-hz')) { var z = t.getAttribute('data-hz'); a.hz = a.hz || []; var i = a.hz.indexOf(z); if (i > -1) a.hz.splice(i, 1); else a.hz.push(z); save(); draw(); var b2 = $('[data-hz="' + z + '"]', box); if (b2) b2.focus(); }
      else if (t.hasAttribute('data-next')) { step++; draw(); focusQ(); }
      else if (t.hasAttribute('data-back')) { step = Math.max(0, step - 1); delete a.done; draw(); focusQ(); }
      else if (t.hasAttribute('data-restart')) { a = {}; step = 0; save(); draw(); focusQ(); }
    });
    draw();
  }

  function renderDashboard() {
    var t;
    if ((t = $('[data-tile="prepare"]'))) {
      var saved = {}; try { saved = JSON.parse(store.get('p365-kit') || '{}'); } catch (e) {}
      var nb = Object.keys(saved).filter(function (k) { return /^b/.test(k); }).length;
      t.textContent = nb ? 'Your kit: ' + nb + ' of ' + C.kit.basic.length + ' basic items ticked' : 'Start your emergency kit checklist';
    }
    if ((t = $('[data-tile="respond"]'))) t.textContent = C.cards.length + ' quick cards, ready to print';
    if ((t = $('[data-tile="get-help"]'))) t.textContent = '911 and ' + (C.contacts.length - 1) + ' national help lines';
    if ((t = $('[data-tile="recover"]'))) t.textContent = C.recover.length + ' official assistance and support resources';
    if ((t = $('[data-tile="learn"]'))) t.textContent = C.hazards.length + ' hazard categories, A–K';
    if ($('[data-now-day]')) {
      var nd = new Date(), nm = C.calendar[nd.getMonth()], ntip = (nm.days || [])[nd.getDate() - 1];
      $('[data-now-m]').textContent = nm.m.slice(0, 3).toUpperCase();
      $('[data-now-d]').textContent = nd.getDate();
      $('[data-now-theme]').innerHTML = '<span class="n">365</span> ' + esc(nm.m) + ': ' + esc(nm.theme);
      if (ntip) {
        $('[data-now-tip]').textContent = ntip.t;
        $('[data-now-src]').innerHTML = 'Source: ' + srcLink(ntip.s);
        var tm = new Date(nd.getTime() + 864e5), tmm = C.calendar[tm.getMonth()], tt = (tmm.days || [])[tm.getDate() - 1];
        if (tt) $('[data-now-next]').innerHTML = '<b>Tomorrow:</b> ' + esc(tt.t);
        $('[data-now-more]').setAttribute('href', BASE + 'prepare/#tip-' + (nd.getMonth() + 1) + '-' + nd.getDate());
        $('[data-now-more]').textContent = 'See every day in ' + nm.m;
        var sh = $('[data-now-share]');
        if (sh) { sh.setAttribute('data-url', dayUrl(nd.getMonth(), nd.getDate())); sh.setAttribute('data-share-text', ntip.t); sh.setAttribute('data-share-title', nm.m + ' ' + nd.getDate() + ': preparedness action'); sh.hidden = false; }
      }
    }
    var mEl = $('[data-d365-month]');
    if (mEl) {
      var now = new Date().getMonth(), m = C.calendar[now];
      mEl.textContent = m.m;
      $('[data-d365-theme]').textContent = m.theme;
      var dn = new Date().getDate(), tip = (m.days || [])[dn - 1], td = $('[data-d365-today]');
      if (tip && td) td.innerHTML = '<span class="lbl">Today, ' + esc(m.m) + ' ' + dn + '</span><span class="tip">' + esc(tip.t) + '</span><span class="from">Source: ' + srcLink(tip.s) + ' · <a href="' + BASE + 'prepare/#tip-' + (now + 1) + '-' + dn + '">See every day in ' + esc(m.m) + '</a></span>';
      $('[data-d365-actions]').innerHTML = '<ul>' + m.actions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>';
      $('[data-d365-links]').innerHTML = 'Official resources: ' + m.links.map(srcLink).join(' · ');
      daysBg($('.p365-days'));
      $('[data-d365-year]').innerHTML = C.calendar.map(function (x, i) {
        return '<li' + (i === now ? ' class="now"' : '') + '><a href="' + BASE + 'prepare/#calendar-' + x.m.toLowerCase() + '"' + (i === now ? ' aria-current="date"' : '') + '><b>' + esc(x.m.slice(0, 3)) + '</b><span>' + esc(x.theme) + '</span></a></li>';
      }).join('');
    }
  }

  /* ---------- Respond: topic filters and direct links ---------- */
  function initRespond() {
    var grid = $('#qcards'); if (!grid || PAGE !== 'respond') return;
    var nav = $('.subnav');
    var all = document.createElement('a'); all.className = 'chip'; all.href = '#all'; all.setAttribute('data-sub', 'all'); all.textContent = 'All';
    nav.insertBefore(all, nav.firstChild);
    var cats = {}; C.nav.filter(function (n) { return n.id === 'respond'; })[0].subs.forEach(function (s) { cats[s.a] = s.t; });
    function apply(scroll) {
      var h = location.hash.slice(1), cat = cats[h] ? h : 'all', card = !cats[h] && h && document.getElementById(h);
      $$('.qc-group', grid).forEach(function (g) { g.hidden = cat !== 'all' && g.getAttribute('data-group') !== cat; });
      $$('.qc', grid).forEach(function (q) { q.hidden = cat !== 'all' && q.getAttribute('data-cat') !== cat; q.classList.remove('p-target'); });
      $$('.subnav [data-sub]').forEach(function (a) { var on = a.getAttribute('data-sub') === cat; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      var n = $$('.qc', grid).filter(function (q) { return !q.hidden; }).length;
      $('[data-filter-note]').textContent = cat === 'all' ? 'Showing all ' + n + ' cards.' : 'Showing ' + cats[cat] + ': ' + n + ' card' + (n === 1 ? '' : 's') + '.';
      $('[data-filter-empty]').hidden = n > 0;
      if (card && card.classList.contains('qc')) { card.classList.add('p-target'); if (scroll) card.scrollIntoView({ block: 'start' }); }
    }
    $$('[data-sub]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var s = a.getAttribute('data-sub');
        history.replaceState(null, '', s === 'all' ? location.pathname : '#' + s);
        apply(false);
      });
    });
    window.addEventListener('hashchange', function () { apply(true); });
    apply(true);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-copy-link]');
    if (!b) return;
    var url = location.origin + location.pathname + '#' + b.getAttribute('data-copy-link');
    var done = function () { b.textContent = 'Link copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { location.hash = b.getAttribute('data-copy-link'); });
    else location.hash = b.getAttribute('data-copy-link');
  });

  /* ---------- share a day's preparedness action ---------- */
  var MONS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function dayUrl(m, d) { return BASE + 'day/' + MONS[m] + '-' + (d < 10 ? '0' : '') + d + '/'; }
  function copyText(t, btn, label) {
    var done = function () { var o = btn.innerHTML; btn.textContent = 'Link copied'; setTimeout(function () { btn.innerHTML = o; }, 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () { window.prompt('Copy this link:', t); });
    else window.prompt('Copy this link:', t);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-share],[data-copy-url]');
    if (!b) return;
    var url = location.origin + (b.getAttribute('data-url') || location.pathname);
    if (b.hasAttribute('data-copy-url')) { copyText(url, b); return; }
    if (navigator.share) {
      navigator.share({ title: b.getAttribute('data-share-title') || document.title, text: b.getAttribute('data-share-text') || '', url: url }).catch(function () {});
    } else copyText(url, b);
  });

  /* ---------- universal search ---------- */
  var KEYWORDS = {
    cpr: 'cardiac arrest collapse collapsed unresponsive aed defibrillator chest compressions',
    overdose: 'opioid opioids fentanyl heroin naloxone narcan drug drugs overdose unresponsive breathing',
    stroke: 'fast face arm arms speech slurred numbness brain',
    tornado: 'tornado twister funnel storm shelter warning watch wind',
    flood: 'flood flooding flash water road rain hurricane',
    active: 'active shooter attacker gunman armed intruder lockdown violence workplace violence run hide fight',
    crisis: 'suicide suicidal crisis mental health distress 988 depression anxiety',
    'call-911': '911 emergency call dispatcher text location ambulance police fire',
    'heart-attack': 'heart attack chest pain pressure arm jaw shortness breath cardiac',
    bleeding: 'bleeding blood wound tourniquet cut injury trauma stop the bleed',
    choking: 'choking heimlich abdominal thrusts airway food',
    seizure: 'seizure epilepsy convulsion fit',
    anaphylaxis: 'allergy allergic anaphylaxis epipen epinephrine bee sting peanut swelling',
    heat: 'heat stroke exhaustion hot temperature summer cramps',
    hypothermia: 'hypothermia cold frostbite freezing shivering',
    fire: 'fire smoke alarm burning escape',
    'gas-leak': 'gas leak natural gas rotten egg smell pipeline',
    'carbon-monoxide': 'carbon monoxide co alarm generator fumes headache',
    chemical: 'chemical spill hazmat exposure toxic fumes decontamination',
    lightning: 'lightning thunder thunderstorm storm',
    hurricane: 'hurricane tropical storm surge wind evacuation',
    earthquake: 'earthquake shaking drop cover hold aftershock',
    'winter-storm': 'winter storm snow ice blizzard cold freezing',
    'power-outage': 'power outage blackout electricity generator',
    evacuation: 'evacuation evacuate leave route assembly',
    'shelter-in-place': 'shelter in place stay inside indoors lockdown',
    'suspicious-item': 'bomb threat suspicious package item unattended bag',
    'workplace-violence': 'workplace violence threat harassment assault intimidation report',
    'cyber-incident': 'cyber ransomware hack hacked breach phishing malware data'
  };
  var INDEX = [];
  function secTitle(id) { var s = C.nav.filter(function (n) { return n.id === id; })[0]; return s ? s.title : ''; }
  function buildIndex() {
    INDEX = [];
    var add = function (g, t, s, u, k) { INDEX.push({ g: g, t: t, s: s || '', u: u, k: (k || ''), hay: (t + ' ' + (s || '') + ' ' + (k || '')).toLowerCase() }); };
    C.nav.forEach(function (n) {
      add(n.title, n.title, n.desc, n.url, 'section');
      n.subs.forEach(function (x) { if (!x.planned) add(n.title, x.t, n.title, n.url + '#' + x.a); });
    });
    var tn = function (x) { return (x.hz || []).map(topicName).join(' ') + ' ' + ((x.hz || []).indexOf('work') > -1 ? 'workplace employer employees' : ''); };
    C.cards.forEach(function (c) { add(secTitle('respond'), c.title, c.for, BASE + 'respond/#' + c.id, (KEYWORDS[c.id] || '') + ' ' + c.steps.join(' ') + ' ' + tn(c)); });
    C.contacts.forEach(function (c) { add(secTitle('get-help'), c.name + ' · ' + c.primary, c.note, BASE + 'get-help/#' + (c.id === '911' ? 'call-911' : c.id), 'call phone hotline help line number ' + c.primary + ' ' + tn(c)); });
    (C.topics || []).forEach(function (t) { add(secTitle('learn'), 'Browse: ' + t.t, 'Every quick card, tool, help line and guide on this topic', BASE + 'learn/#browse-' + t.id, t.t + ' topic browse'); });
    C.hazards.forEach(function (h) { add(secTitle('learn'), h.k + '. ' + h.title, h.sum, BASE + 'learn/#hazard-' + h.k.toLowerCase(), h.links.map(function (l) { return l.t; }).join(' ')); });
    add(secTitle('prepare'), 'Emergency supply kit', 'Ready.gov basic disaster supplies kit checklist', BASE + 'prepare/#kit', C.kit.basic.concat(C.kit.extra).join(' ') + ' supplies');
    C.checklists.forEach(function (cl) { add(secTitle('prepare'), cl.title, 'Checklist', BASE + 'prepare/#checklists', cl.items.join(' ') + ' plan'); });
    add(secTitle('prepare'), 'Emergency contact sheet', 'Printable contact sheet with QR code', BASE + 'prepare/#contact-sheet', 'family contacts meeting place wallet card qr');
    C.calendar.forEach(function (m) { add('365 Days of Preparedness', m.m + ': ' + m.theme, m.actions.join(' · '), BASE + 'prepare/#calendar-' + m.m.toLowerCase(), m.links.map(function (l) { return l.t; }).join(' ')); });
    add(secTitle('recover'), 'Disaster assistance', 'Apply for help, loans and support after a disaster', BASE + 'recover/#assistance', C.recover.map(function (l) { return l.t; }).join(' ') + ' fema sba aid recovery');
    STATES.forEach(function (st) { var e = C.states && C.states[st[0]]; if (e) add(secTitle('get-help'), e.ema.t, st[1] + ' emergency management agency', BASE + 'get-help/#ema-' + st[0], st[1] + ' ' + st[0] + ' state emergency management agency ema'); });
    add(secTitle('local'), 'Roads & travel', 'Official 511 road conditions for your state', BASE + 'local/#travel', 'roads traffic road closures 511 travel driving');
    add(secTitle('local'), 'Air quality', 'AirNow air quality and smoke map', BASE + 'local/#air-quality', 'air quality smoke wildfire aqi pollution');
    add(secTitle('local'), 'Alert Center', 'Live National Weather Service alerts for your area', BASE + 'local/#alerts', 'weather alerts warnings watches nws');
    add(secTitle('learn'), 'About Prepared365 and its sources', 'How information is verified and kept up to date', BASE + 'learn/#about', 'sources verified accuracy report correction');
  }
  function search(q) {
    var toks = q.toLowerCase().replace(/[^\w\s-]/g, ' ').split(/\s+/).filter(Boolean);
    if (!toks.length) return [];
    var seen = {};
    return INDEX.map(function (e) {
      var tl = e.t.toLowerCase(), kl = e.k.toLowerCase(), score = 0;
      for (var i = 0; i < toks.length; i++) {
        var re = new RegExp('(^|[^a-z0-9])' + toks[i].replace(/[-]/g, '\\-'));
        if (!re.test(e.hay)) return null;
        score += re.test(tl) ? 3 : (re.test(kl) ? 2 : 1);
      }
      if (e.k === 'section') score += 1;
      return { e: e, score: score };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).filter(function (r) {
      if (seen[r.e.u]) return false; seen[r.e.u] = 1; return true;
    }).slice(0, 10).map(function (r) { return r.e; });
  }
  function bindSearch(box) {
    var input = $('.p-search-in', box), out = $('.p-search-out', box);
    var run = function () {
      var q = input.value.trim();
      if (!q) { out.innerHTML = ''; return; }
      if (!INDEX.length) { out.innerHTML = '<p class="sr-none">Loading…</p>'; return; }
      var res = search(q);
      if (!res.length) {
        out.innerHTML = '<p class="sr-none"><b>No matches for “' + esc(q) + '”.</b> Try another word, or choose a topic below. In an emergency, call 911.</p>';
        return;
      }
      var groups = {}, order = [];
      res.forEach(function (r) { if (!groups[r.g]) { groups[r.g] = []; order.push(r.g); } groups[r.g].push(r); });
      out.innerHTML = '<p class="sr-count">' + res.length + ' result' + (res.length === 1 ? '' : 's') + '</p>' + order.map(function (g) {
        return '<p class="sr-group">' + esc(g) + '</p>' + groups[g].map(function (r) {
          return '<a class="sr-item" href="' + esc(r.u) + '"><b>' + esc(r.t) + '</b><span>' + esc(r.s.length > 120 ? r.s.slice(0, 117) + '…' : r.s) + '</span></a>';
        }).join('');
      }).join('');
    };
    input.addEventListener('input', run);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var first = $('.sr-item', out); if (first) { e.preventDefault(); first.click(); } }
      if (e.key === 'ArrowDown') { var f = $('.sr-item', out); if (f) { e.preventDefault(); f.focus(); } }
    });
    out.addEventListener('keydown', function (e) {
      var items = $$('.sr-item', out), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i < items.length - 1) { e.preventDefault(); items[i + 1].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? items[i - 1] : input).focus(); }
    });
    box._run = run;
  }
  var searchBoxes = $$('[data-search]');
  searchBoxes.forEach(bindSearch);

  /* ---------- Prepare tools: tabs ---------- */
  var tabs = $$('[role="tab"]');
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', on); $('#' + x.getAttribute('aria-controls')).hidden = !on; });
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
      copy.removeAttribute('hidden'); copy.classList.remove('p-target');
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

  /* ---------- direct links: open the right tab or section, then scroll ---------- */
  var TAB_FOR = { kit: 't-kit', checklists: 't-plan', 'contact-sheet': 't-sheet', 'supply-calculator': 't-calc', 'workplace-check': 't-work', 'plan-builder': 't-plan-b', 'after-action': 't-plan-b', 'tabletop': 't-ttx' };
  function goToHash() {
    var h = location.hash.slice(1); if (!h) return;
    $$('.subnav [href]').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + h); });
    var el;
    if (TAB_FOR[h] && $('#' + TAB_FOR[h])) { $('#' + TAB_FOR[h]).click(); el = $('#tools'); }
    else if (/^browse-/.test(h) && $('#browse')) { el = $('#browse'); var chip = $('#br-topics [data-t="' + h.slice(7) + '"]'); if (chip && chip.getAttribute('aria-pressed') !== 'true') chip.click(); }
    else el = document.getElementById(h);
    if (!el) return;
    for (var d = el; d; d = d.parentElement) if (d.tagName === 'DETAILS') d.open = true;
    if (/^calendar-/.test(h) && el.tagName === 'BUTTON') el.click();
    el.scrollIntoView({ block: 'start' });
  }

  /* ---------- boot ---------- */
  locChanged();
  fetch(BASE + 'content.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (j) {
    C = j;
    renderContacts(); renderCards(); renderKit(); renderChecklists(); initSheet(); initCalc(); renderWorkCheck(); renderPlanBuilder(); renderTTX(); renderHazards(); renderBrowse(); renderRecover(); renderRoadmap(); renderCalendar(); daysBg($('#calendar')); renderAbout();
    renderDashboard(); renderHelpMeFind(); initRespond(); renderArea(); renderEmaDirectory(); buildIndex();
    searchBoxes.forEach(function (b) { if (b._run) b._run(); });
    if (PAGE !== 'respond') { goToHash(); window.addEventListener('hashchange', goToHash); }
  }).catch(function () {
    var c = $('#contacts') || $('#qcards');
    if (c) c.innerHTML = '<div class="empty"><strong>This section could not load.</strong>In an emergency call 911. Crisis: call or text 988. Poison Help: 1-800-222-1222.</div>';
  });
})();
