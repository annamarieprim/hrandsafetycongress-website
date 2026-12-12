/* The Safety Pulse(TM) · Keeping a Pulse on Workplace Safety, Health, Risk & Preparedness Through Data · powered by HR + Safety Congress(TM)
   Data integrity: every figure shown comes from a file in /the-safety-pulse/data (refreshed daily by a
   GitHub Action from the official source) or, for live alerts, straight from api.weather.gov.
   Nothing here estimates, fills gaps or scores risk. Missing data shows a notice instead. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var NAMES = {AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
  var FILES = ['fema', 'kev', 'federal_register', 'workforce', 'cfoi', 'soii', 'overdose'];
  var D = {};               // loaded data files
  var LIVE = { counts: null, alerts: null, at: null, err: null };
  var S = { state: '', industry: '', layer: 'nws' };
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------------- helpers */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function num(n, d) { if (n == null || isNaN(n)) return '—'; return Number(n).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function dateFmt(s) { if (!s) return '—'; var d = new Date(s.length === 10 ? s + 'T12:00:00' : s); return isNaN(d) ? s : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
  function dtFmt(s) { if (!s) return '—'; var d = new Date(s); return isNaN(d) ? s : d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }); }
  function ym(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }); }
  function pct(a, b) { if (a == null || b == null || !b) return null; return (a - b) / b * 100; }
  function yoyChip(a, b, label, unitPts) {
    if (a == null || b == null) return '';
    var diff = unitPts ? (a - b) : pct(a, b); if (diff == null) return '';
    var arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '■';
    var txt = unitPts ? (diff > 0 ? '+' : '') + diff.toFixed(1) + ' pts' : (diff > 0 ? '+' : '') + diff.toFixed(1) + '%';
    return '<span class="ic-yoy" title="Change ' + esc(label) + '">' + arrow + ' ' + txt + ' <span style="font-weight:600;color:var(--ink-3)">' + esc(label) + '</span></span>';
  }
  function badge(kind) {
    var m = { live: ['b-live', 'Live'], final: ['b-final', 'Final'], prelim: ['b-prelim', 'Preliminary'], prov: ['b-prelim', 'Provisional'], pub: ['b-pub', 'Published data'], na: ['b-na', 'Unavailable'] }[kind] || ['b-pub', kind];
    return '<span class="b ' + m[0] + '">' + m[1] + '</span>';
  }
  function src(meta, extra) {
    if (!meta) return '';
    var ok = meta.ok, stale = meta.refreshed_at && (Date.now() - new Date(meta.refreshed_at)) > 3 * 864e5;
    return '<div class="ic-src">' +
      '<div class="row"><span>Source:</span> <a href="' + esc(meta.source_url) + '" target="_blank" rel="noopener">' + esc(meta.source) + '</a></div>' +
      (meta.reporting_period ? '<div class="row"><span>Reporting period:</span> <b>' + esc(meta.reporting_period) + '</b></div>' : '') +
      (extra ? '<div class="row">' + extra + '</div>' : '') +
      '<div class="row"><span>Last successful refresh:</span> <b>' + (meta.refreshed_at ? esc(dtFmt(meta.refreshed_at)) : 'never') + '</b>' +
      (!ok ? ' <span class="b b-prelim" title="' + esc(meta.error || '') + '">' + (meta.refreshed_at ? 'Latest refresh failed; showing last good data' : 'Refresh failed') + '</span>' : '') +
      (ok && stale ? ' <span class="b b-prelim">Not refreshed in over 3 days</span>' : '') + '</div>' +
      (meta.status_note ? '<div class="row" style="color:var(--ink-3)">' + esc(meta.status_note) + '</div>' : '') +
      '</div>';
  }
  function unavailable(name, why) {
    var m = D[name] && D[name].meta;
    return '<div class="ic-na"><b>Data unavailable.</b> ' + esc(why || 'This source has not returned data yet.') +
      (m && m.last_attempt ? ' Last attempt: ' + esc(dtFmt(m.last_attempt)) + '.' : '') + ' No figures are shown rather than estimates.</div>' + (m ? src(m) : '');
  }
  function has(name) { var d = D[name] && D[name].data; if (!d) return false; if (name === 'fema' && !d.all) return false; return true; }

  /* ---------------------------------------------------------------- charts (plain SVG) */
  function lineChart(pts, o) {
    o = o || {}; var W = 440, H = o.h || 160, L = 48, R = 10, T = 12, B = 26;
    pts = pts.filter(function (p) { return p.y != null && !isNaN(p.y); });
    if (pts.length < 2) return '';
    var ys = pts.map(function (p) { return p.y; }).concat((o.y2 || []).map(function (p) { return p.y; }).filter(function (v) { return v != null; }));
    var lo = o.zero ? 0 : Math.min.apply(null, ys), hi = Math.max.apply(null, ys); if (hi === lo) { hi += 1; lo -= 1; }
    var nt = nice(lo, hi, 3); lo = nt[0]; hi = nt[1]; var stp = nt[2];
    var X = function (i) { return L + i * (W - L - R) / (pts.length - 1); }, Y = function (v) { return T + (hi - v) * (H - T - B) / (hi - lo); };
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.y).toFixed(1); }).join('');
    var area = d + 'L' + X(pts.length - 1).toFixed(1) + ' ' + (H - B) + 'L' + L + ' ' + (H - B) + 'Z';
    var g = '';
    for (var v = lo; v <= hi + stp / 2; v += stp) { var y = Y(v); g += '<line class="ax" x1="' + L + '" x2="' + (W - R) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/><text class="tx" x="' + (L - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end">' + esc(o.fmt ? o.fmt(v) : num(v, o.dec || 0)) + '</text>'; }
    var step = Math.max(1, Math.ceil(pts.length / 6));
    pts.forEach(function (p, i) { if (i % step === 0 || i === pts.length - 1) g += '<text class="tx" x="' + X(i).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle">' + esc(p.x) + '</text>'; });
    var d2 = '';
    if (o.y2) d2 = '<path class="ln2" d="' + o.y2.map(function (p, i) { return p.y == null ? '' : ((i && o.y2[i - 1].y != null ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.y).toFixed(1)); }).join('') + '"/>';
    var dots = pts.map(function (p, i) { return (p.pre || i === pts.length - 1) ? '<circle class="pt' + (p.pre ? ' pre' : '') + '" cx="' + X(i).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="3.5"><title>' + esc(p.x + ': ' + (o.fmt ? o.fmt(p.y) : num(p.y, o.dec || 0)) + (p.pre ? ' (preliminary)' : '')) + '</title></circle>' : ''; }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Trend chart') + '">' + g + '<path class="ar" d="' + area + '"/>' + d2 + '<path class="ln" d="' + d + '"/>' + dots + '</svg>';
  }
  function nice(lo, hi, n) {
    var raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    var step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step, step];
  }
  function barChart(pts, o) {
    o = o || {}; var W = 440, H = o.h || 160, L = 48, R = 10, T = 12, B = 26;
    if (!pts.length) return '';
    var hi = nice(0, Math.max.apply(null, pts.map(function (p) { return p.y; })) || 1, 3)[1];
    var bw = (W - L - R) / pts.length, g = '';
    for (var k = 0; k <= 3; k++) { var v = hi * k / 3, y = T + (hi - v) * (H - T - B) / hi; g += '<line class="ax" x1="' + L + '" x2="' + (W - R) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/><text class="tx" x="' + (L - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end">' + num(v) + '</text>'; }
    var step = Math.max(1, Math.ceil(pts.length / 8));
    pts.forEach(function (p, i) {
      var h = (p.y / hi) * (H - T - B), x = L + i * bw + bw * .15;
      g += '<rect class="br' + (p.hl ? ' hl' : '') + '" x="' + x.toFixed(1) + '" y="' + (H - B - h).toFixed(1) + '" width="' + (bw * .7).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2"><title>' + esc(p.x + ': ' + num(p.y) + (p.note ? ' (' + p.note + ')' : '')) + '</title></rect>';
      if (i % step === 0 || i === pts.length - 1) g += '<text class="tx" x="' + (x + bw * .35).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle">' + esc(p.x) + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Bar chart') + '">' + g + '</svg>';
  }
  function table(head, rows) {
    return '<div class="ic-tablewrap"><table><thead><tr>' + head.map(function (h, i) { return '<th' + (i ? ' class="n"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (i ? ' class="n"' : '') + '>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }

  /* ---------------------------------------------------------------- downloads */
  function download(name, text, type) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csv(rows) { return rows.map(function (r) { return r.map(function (c) { c = c == null ? '' : String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n'); }
  var CSV = {};             // card id -> function returning rows (header first)
  function dlButtons(id, file) {
    return '<div class="ic-dl"><button class="ic-btn" type="button" data-csv="' + id + '">Download CSV</button>' +
      (file ? '<a class="ic-btn" href="data/' + file + '.json" download>Source data (JSON)</a>' : '') + '</div>';
  }
  function provenanceRows(meta) {
    return [[], ['Source', meta.source], ['Source link', meta.source_url], ['Reporting period', meta.reporting_period || ''], ['Last successful refresh (UTC)', meta.refreshed_at || 'never'], ['Status', meta.finality || ''], ['Note', meta.status_note || ''], ['Downloaded from', 'The Safety Pulse™ (HR + Safety Congress™), ' + location.origin + '/the-safety-pulse/']];
  }

  /* ---------------------------------------------------------------- card builder */
  function card(o) {
    return '<article class="ic-card" id="c-' + o.id + '">' +
      '<div class="ic-card-top"><p class="ic-card-k"><span>' + esc(o.kicker) + '</span>' + (o.badge || '') + '</p><h3>' + o.title + '</h3>' + (o.big || '') + '</div>' +
      (o.chart ? '<div class="ic-chart">' + o.chart + '</div>' : '') + (o.body || '') +
      (o.more ? '<details><summary>' + esc(o.moreLabel || 'Details and data table') + '</summary><div class="ic-more">' + o.more + (o.csv ? dlButtons(o.id, o.file) : '') + '</div></details>' : '') +
      (o.meta ? src(o.meta, o.srcExtra) : '') + '</article>';
  }

  /* ---------------------------------------------------------------- KPIs */
  function countUp(el) {
    var to = parseFloat(el.getAttribute('data-to')), dec = +(el.getAttribute('data-dec') || 0);
    if (isNaN(to)) return;
    if (reduced) { el.textContent = num(to, dec); return; }
    var t0 = null, dur = 1100;
    function f(t) { t0 = t0 || t; var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = num(to * e, dec); if (k < 1) requestAnimationFrame(f); }
    requestAnimationFrame(f);
  }
  var LINKS = {
    nws: function () { return { href: 'https://www.weather.gov/alerts', label: 'See all alerts on weather.gov' }; },
    fema: function () { return { href: 'https://www.fema.gov/disaster/declarations', label: 'Browse declarations on FEMA.gov' }; },
    kev: function () { return { href: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog', label: 'Open the CISA catalog' }; },
    cfoi: function (st) { return st ? { href: 'https://www.bls.gov/iif/state-data.htm', label: 'State fatal injury data at BLS' } : { href: 'https://www.bls.gov/iif/fatal-injuries-tables.htm', label: 'Fatal injury tables at BLS' }; },
    unemp: function () { return { href: 'https://www.bls.gov/cps/', label: 'Employment situation at BLS' }; },
    overdose: function () { return { href: 'https://www.cdc.gov/nchs/nvss/vsrr/drug-overdose-data.htm', label: 'CDC overdose dashboard' }; }
  };
  function more(l) { return l ? '<a class="ic-more-link" href="' + esc(l.href) + '" target="_blank" rel="noopener">' + esc(l.label) + '<span class="sr"> (opens in a new tab)</span> <span aria-hidden="true">↗</span></a>' : ''; }
  function kpi(o) {
    return '<div class="ic-kpi' + (o.live ? ' is-live' : '') + '"><p class="ic-kpi-k"><span>' + esc(o.k) + '</span>' + o.badge + '</p>' +
      (o.value == null ? '<p class="ic-kpi-n" style="font-size:1.2rem;color:var(--ink-3)">Unavailable</p>' :
        '<p class="ic-kpi-n"><span class="cu" data-to="' + o.value + '" data-dec="' + (o.dec || 0) + '">0</span>' + (o.unit ? '<small>' + esc(o.unit) + '</small>' : '') + '</p>') +
      '<p class="ic-kpi-s">' + o.sub + '</p><p class="ic-kpi-f">' + o.foot + (o.link ? '<br>' + more(o.link) : '') + '</p></div>';
  }
  function renderKPIs() {
    var out = [], st = S.state, stName = st ? NAMES[st] : 'United States';
    // live alerts
    var c = LIVE.counts, v = null;
    if (c) v = st ? ((c.areas || {})[st] || 0) : c.land;
    out.push(kpi({ k: 'Active weather alerts', badge: badge(LIVE.err ? 'na' : 'live'), live: true, value: LIVE.err ? null : v,
      link: LINKS.nws(st), sub: st ? 'Watches, warnings and advisories in ' + esc(stName) : 'Watches, warnings and advisories over land', foot: LIVE.at ? 'National Weather Service · checked ' + LIVE.at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : 'National Weather Service' }));
    // FEMA YTD vs same period last year
    if (has('fema')) {
      var now = new Date(), y = now.getFullYear(), md = (now.toISOString().slice(5, 10));
      var all = D.fema.data.all.filter(function (r) { return !st || r[1] === st; });
      var ytd = all.filter(function (r) { return r[0].slice(0, 4) === String(y); }).length;
      var prev = all.filter(function (r) { return r[0].slice(0, 4) === String(y - 1) && r[0].slice(5) <= md; }).length;
      out.push(kpi({ k: 'Disaster declarations', badge: badge('pub'), link: LINKS.fema(st), value: ytd, sub: (st ? esc(stName) + ', ' : '') + y + ' to date · ' + yoyChip(ytd, prev, 'vs. same period ' + (y - 1)), foot: 'FEMA · refreshed ' + dateFmt(D.fema.meta.refreshed_at) }));
    } else out.push(kpi({ k: 'Disaster declarations', badge: badge('na'), value: null, sub: 'FEMA data not yet available', foot: 'FEMA' }));
    // KEV last 30 days
    if (has('kev')) out.push(kpi({ k: 'New exploited vulnerabilities', badge: badge('pub'), link: LINKS.kev(), value: D.kev.data.added_last_30_days, sub: 'Added to the CISA catalog in the 30 days since ' + dateFmt(D.kev.data.last_30_from) + ' (national)', foot: 'CISA KEV · ' + num(D.kev.data.total) + ' in catalog' }));
    else out.push(kpi({ k: 'New exploited vulnerabilities', badge: badge('na'), value: null, sub: 'CISA data not yet available', foot: 'CISA' }));
    // CFOI
    if (has('cfoi')) {
      var cf = D.cfoi.data, cv, cp, lbl;
      if (st && cf.by_state_latest && cf.by_state_latest[st] != null) { cv = cf.by_state_latest[st]; lbl = esc(stName) + ', ' + cf.latest_year; }
      else { var u = cf.us; cv = u[u.length - 1].value; cp = u.length > 1 ? u[u.length - 2].value : null; lbl = (st ? 'National (no state figure) · ' : 'United States, ') + cf.latest_year + ' · ' + yoyChip(cv, cp, 'vs. ' + (cf.latest_year - 1)); }
      out.push(kpi({ k: 'Fatal work injuries', badge: badge('final'), link: LINKS.cfoi(st && cf.by_state_latest && cf.by_state_latest[st] != null ? st : ''), value: cv, sub: lbl, foot: 'BLS Census of Fatal Occupational Injuries (annual)' }));
    } else out.push(kpi({ k: 'Fatal work injuries', badge: badge('na'), value: null, sub: 'BLS data not yet available', foot: 'BLS CFOI' }));
    // unemployment
    if (has('workforce') && D.workforce.data.LNS14000000) {
      var p = D.workforce.data.LNS14000000.points, l = p[p.length - 1], a = p.length > 12 ? p[p.length - 13] : null;
      out.push(kpi({ k: 'Unemployment rate', badge: badge(l.preliminary ? 'prelim' : 'pub'), link: LINKS.unemp(), value: l.value, dec: 1, unit: '%', sub: 'National, ' + esc(l.label + ' ' + l.year) + ' · ' + yoyChip(l.value, a && a.value, 'vs. a year earlier', true), foot: 'BLS Current Population Survey (monthly)' }));
    } else out.push(kpi({ k: 'Unemployment rate', badge: badge('na'), value: null, sub: 'BLS data not yet available', foot: 'BLS' }));
    // overdose
    if (has('overdose')) {
      var od = D.overdose.data, row = st ? od.by_state_latest[st] : od.us[od.us.length - 1];
      var val = row ? (row.predicted != null ? row.predicted : row.reported) : null;
      out.push(kpi({ k: 'Drug overdose deaths', badge: badge('prov'), link: LINKS.overdose(), value: val, sub: (st ? esc(stName) : 'United States') + ', 12 months ending ' + ym(od.latest_month) + (row && row.predicted != null ? ' (CDC predicted provisional)' : ' (reported, provisional)'), foot: 'CDC NCHS Vital Statistics Rapid Release' }));
    } else out.push(kpi({ k: 'Drug overdose deaths', badge: badge('na'), value: null, sub: 'CDC data not yet available', foot: 'CDC NCHS' }));
    $('#kpis').innerHTML = out.join('');
    $$('#kpis .cu').forEach(countUp);
  }

  /* ---------------------------------------------------------------- map */
  var MAP = null;
  var LAYERS = {
    nws: { label: 'Live weather alerts', unit: 'active alerts', live: true },
    fema: { label: 'Disaster declarations, last 12 months', unit: 'declarations' },
    cfoi: { label: 'Fatal work injuries', unit: 'deaths' },
    overdose: { label: 'Drug overdose deaths', unit: 'deaths (12-month, provisional)' }
  };
  function layerValues(k) {
    var v = {}, meta = '';
    if (k === 'nws') { if (!LIVE.counts) return null; Object.keys(NAMES).forEach(function (s) { v[s] = (LIVE.counts.areas || {})[s] || 0; }); meta = 'Live from the National Weather Service · checked ' + (LIVE.at ? LIVE.at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''); }
    if (k === 'fema') { if (!has('fema')) return null; var cut = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10); Object.keys(NAMES).forEach(function (s) { v[s] = 0; }); D.fema.data.all.forEach(function (r) { if (r[0] >= cut && v[r[1]] != null) v[r[1]]++; }); meta = 'FEMA declarations dated ' + dateFmt(cut) + ' onward · refreshed ' + dateFmt(D.fema.meta.refreshed_at); }
    if (k === 'cfoi') { if (!has('cfoi') || !D.cfoi.data.by_state_latest) return null; v = D.cfoi.data.by_state_latest; meta = 'BLS CFOI, calendar year ' + D.cfoi.data.latest_year + ' (final). Counts, not rates: larger workforces have more deaths.'; }
    if (k === 'overdose') { if (!has('overdose')) return null; Object.keys(D.overdose.data.by_state_latest).forEach(function (s) { var r = D.overdose.data.by_state_latest[s]; if (r) v[s] = r.predicted != null ? r.predicted : r.reported; }); meta = 'CDC NCHS, 12 months ending ' + ym(D.overdose.data.latest_month) + ' (provisional). Counts, not rates.'; }
    return { v: v, meta: meta };
  }
  function breaks(vals) {
    var a = vals.filter(function (x) { return x != null; }).sort(function (x, y) { return x - y; });
    if (!a.length) return [0, 0, 0, 0];
    var q = function (p) { return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
    return [q(.2), q(.4), q(.6), q(.8)];
  }
  function cls(x, b) { if (x == null) return 'var(--map-none)'; if (x <= b[0]) return 'var(--map-0)'; if (x <= b[1]) return 'var(--map-1)'; if (x <= b[2]) return 'var(--map-2)'; if (x <= b[3]) return 'var(--map-3)'; return 'var(--map-4)'; }
  function renderMap() {
    if (!MAP) return;
    var L = layerValues(S.layer), box = $('#map'), tip = $('#map-tip') || (function () { var t = document.createElement('div'); t.className = 'ic-tip'; t.id = 'map-tip'; t.setAttribute('aria-hidden', 'true'); return t; })();
    $$('#layers button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.layer === S.layer)); });
    $('#map-h').textContent = LAYERS[S.layer].label + (S.state ? ' · ' + NAMES[S.state] + ' selected' : '');
    if (!L) {
      box.innerHTML = '<div class="ic-na"><b>Data unavailable for this layer.</b> ' + (S.layer === 'nws' ? 'Live alerts could not be reached from your browser. No older alerts are shown as live.' : 'This source has not returned data yet.') + '</div>';
      $('#legend').innerHTML = ''; $('#mapmeta').textContent = ''; renderSide(); return;
    }
    var vals = Object.keys(NAMES).map(function (s) { return L.v[s]; }), b = breaks(vals);
    var svg = '<svg viewBox="' + MAP.viewBox + '" role="group" aria-label="United States map: ' + esc(LAYERS[S.layer].label) + '. Select a state to filter the dashboard.">' +
      MAP.states.map(function (s) {
        var x = L.v[s.id];
        return '<path class="st' + (S.state === s.id ? ' sel' : '') + '" d="' + s.d + '" fill="' + cls(x, b) + '" data-st="' + s.id + '" tabindex="0" role="button" aria-pressed="' + (S.state === s.id) + '" aria-label="' + esc(s.name + ': ' + (x == null ? 'no data' : num(x) + ' ' + LAYERS[S.layer].unit)) + '"></path>';
      }).join('') + '</svg>';
    box.innerHTML = svg; box.appendChild(tip);
    var nums = vals.filter(function (x) { return x != null; }), mn = nums.length ? Math.min.apply(null, nums) : 0, mx = nums.length ? Math.max.apply(null, nums) : 0;
    $('#legend').innerHTML = '<span style="font-weight:800">' + esc(LAYERS[S.layer].unit) + ':</span><span>' + num(mn) + '</span><span>' + ['--map-0', '--map-1', '--map-2', '--map-3', '--map-4'].map(function (c) { return '<i style="background:var(' + c + ');margin:0"></i>'; }).join('') + '</span><span>' + num(mx) + '</span><span style="color:var(--ink-3)">(shaded in fifths of states)</span><span><i style="background:var(--map-none)"></i>No data</span>' + (LAYERS[S.layer].live ? badge('live') : '');
    $('#mapmeta').textContent = L.meta;
    $$('#map path.st').forEach(function (p) {
      var id = p.dataset.st;
      function show(e) { var r = box.getBoundingClientRect(); tip.innerHTML = '<b>' + esc(NAMES[id]) + '</b><br>' + (L.v[id] == null ? 'No data' : num(L.v[id]) + ' ' + esc(LAYERS[S.layer].unit)); tip.style.opacity = 1; var x = (e.clientX || r.left + r.width / 2) - r.left + 12, y = (e.clientY || r.top + 40) - r.top + 12; tip.style.left = Math.min(x, r.width - 200) + 'px'; tip.style.top = y + 'px'; }
      p.addEventListener('mousemove', show); p.addEventListener('mouseleave', function () { tip.style.opacity = 0; });
      p.addEventListener('click', function () { setState(S.state === id ? '' : id); });
      p.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setState(S.state === id ? '' : id); } });
    });
    // accessible table alternative
    var rows = Object.keys(NAMES).map(function (s) { return [NAMES[s], L.v[s] == null ? 'No data' : num(L.v[s])]; }).sort(function (a, b) { return (parseFloat(String(b[1]).replace(/,/g, '')) || -1) - (parseFloat(String(a[1]).replace(/,/g, '')) || -1); });
    $('#maptable').innerHTML = table(['State', LAYERS[S.layer].unit], rows);
    CSV.map = function () { return [['State', LAYERS[S.layer].label + ' (' + LAYERS[S.layer].unit + ')']].concat(Object.keys(NAMES).map(function (s) { return [NAMES[s], L.v[s] == null ? '' : L.v[s]]; })).concat([[], ['Note', L.meta]]); };
    renderSide();
  }
  function renderSide() {
    var st = S.state, out = '<h3>' + (st ? esc(NAMES[st]) : 'United States') + '</h3>';
    function row(label, val, note, b, l) { out += '<div class="ic-statrow"><span>' + label + '</span><b>' + val + '</b>' + (note || b ? '<em>' + (b || '') + ' ' + (note || '') + (l ? ' · ' + more(l) : '') + '</em>' : '') + '</div>'; }
    var c = LIVE.counts;
    row('Active weather alerts', c ? num(st ? ((c.areas || {})[st] || 0) : c.land) : 'Unavailable', 'National Weather Service', badge(c ? 'live' : 'na'), LINKS.nws(st));
    if (has('fema')) { var y = new Date().getFullYear(); var n = D.fema.data.all.filter(function (r) { return (!st || r[1] === st) && r[0].slice(0, 4) === String(y); }).length; row('Disaster declarations, ' + y + ' to date', num(n), 'FEMA', badge('pub'), LINKS.fema(st)); }
    if (has('cfoi')) { var cf = D.cfoi.data, v = st ? (cf.by_state_latest || {})[st] : cf.us[cf.us.length - 1].value; row('Fatal work injuries, ' + cf.latest_year, v == null ? 'No data' : num(v), 'BLS CFOI', badge('final'), LINKS.cfoi(st)); }
    if (has('overdose')) { var od = D.overdose.data, r = st ? od.by_state_latest[st] : od.us[od.us.length - 1]; row('Drug overdose deaths, 12 mo. to ' + ym(od.latest_month), r ? num(r.predicted != null ? r.predicted : r.reported) : 'No data', 'CDC NCHS', badge('prov'), LINKS.overdose()); }
    out += st ? '<button class="ic-btn" type="button" id="clear-state">Show all states</button>' : '<p style="margin:0;font-size:13px;color:var(--ink-3)">Select a state on the map or in the filter to focus the dashboard. National-only measures are labeled.</p>';
    $('#side').innerHTML = out;
    var cb = $('#clear-state'); if (cb) cb.addEventListener('click', function () { setState(''); });
  }

  /* ---------------------------------------------------------------- live NWS */
  function fetchLive() {
    var st = S.state;
    var cURL = 'https://api.weather.gov/alerts/active/count';
    var aURL = 'https://api.weather.gov/alerts/active?status=actual&message_type=alert,update&severity=Extreme,Severe' + (st ? '&area=' + st : '');
    var opt = { headers: { Accept: 'application/geo+json' }, cache: 'no-store' };
    return Promise.all([fetch(cURL, opt).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }),
      fetch(aURL, opt).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })])
      .then(function (res) { LIVE.counts = res[0]; LIVE.alerts = res[1].features || []; LIVE.at = new Date(); LIVE.err = null; })
      .catch(function (e) { LIVE.err = e; LIVE.counts = null; LIVE.alerts = null; })
      .then(function () { if (LIVE.err && S.layer === 'nws' && !S.layerChosen) { S.layer = ['fema', 'cfoi', 'overdose'].filter(function (k) { return layerValues(k); })[0] || 'nws'; } renderTicker(); renderKPIs(); renderMap(); renderStatus(); renderEP(); renderRisk(); });
  }
  var SEV = { Extreme: 'var(--sev-extreme)', Severe: 'var(--sev-severe)', Moderate: 'var(--sev-moderate)', Minor: 'var(--sev-minor)' };
  function renderTicker() {
    var t = $('#ticker');
    t.classList.toggle('static', !!LIVE.err || !(LIVE.alerts || []).length);
    if (LIVE.err) { t.innerHTML = '<ul><li>Live alerts are unavailable right now. No older alerts are shown in their place. Check <a href="https://www.weather.gov/alerts" target="_blank" rel="noopener" style="color:#fff">weather.gov/alerts</a>.</li></ul>'; return; }
    var a = (LIVE.alerts || []).slice().sort(function (x, y) { return (x.properties.severity === 'Extreme' ? 0 : 1) - (y.properties.severity === 'Extreme' ? 0 : 1); }).slice(0, 40);
    if (!a.length) { t.innerHTML = '<ul><li><b>No extreme or severe weather alerts' + (S.state ? ' in ' + esc(NAMES[S.state]) : '') + ' right now.</b> ' + (LIVE.counts ? num(S.state ? (LIVE.counts.areas || {})[S.state] || 0 : LIVE.counts.land) + ' lower-severity alerts are active.' : '') + '</li></ul>'; return; }
    var items = a.map(function (f) {
      var p = f.properties, area = (p.areaDesc || '').split(';').slice(0, 3).join(';') + ((p.areaDesc || '').split(';').length > 3 ? '…' : '');
      return '<li><span class="sev" style="background:' + (SEV[p.severity] || 'var(--sev-unknown)') + '">' + esc(p.severity) + '</span><b>' + esc(p.event) + '</b><span>' + esc(area) + '</span><span style="color:#C9D1EE">until ' + esc(p.expires ? new Date(p.expires).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) : '—') + '</span></li>';
    }).join('');
    t.innerHTML = '<ul style="--dur:' + Math.max(40, a.length * 9) + 's">' + items + items.replace(/<li>/g, '<li aria-hidden="true">') + '</ul>';
  }

  /* ---------------------------------------------------------------- sections */
  function renderSafety() {
    var out = [];
    if (has('cfoi')) {
      var cf = D.cfoi.data, u = cf.us, l = u[u.length - 1], p = u.length > 1 ? u[u.length - 2] : null;
      CSV.cfoi = function () { return [['Year', 'Fatal work injuries (United States)']].concat(u.map(function (x) { return [x.year, x.value]; })).concat(provenanceRows(D.cfoi.meta)); };
      out.push(card({ id: 'cfoi', kicker: 'Fatal work injuries · United States', badge: badge('final'), title: 'Workers killed on the job each year',
        big: '<div class="ic-big"><b>' + num(l.value) + '</b><span>in ' + l.year + '</span>' + yoyChip(l.value, p && p.value, 'vs. ' + (p && p.year)) + '</div>',
        chart: lineChart(u.map(function (x) { return { x: x.year, y: x.value }; }), { label: 'Fatal work injuries by year, United States' }),
        more: (u.some(function (x) { return x.series === 'FW'; }) ? '<p style="margin:0 0 6px">Years before ' + u.filter(function (x) { return x.series !== 'FW'; })[0].year + ' come from BLS’s earlier CFOI database (series FWU00X00000080N00); later years from the current database (FAU00X00000080N00).</p>' : '') + table(['Year', 'Deaths'], u.slice().reverse().map(function (x) { return [x.year, num(x.value)]; })), csv: 1, file: 'cfoi', meta: D.cfoi.meta }));
      if (S.state) {
        var sv = (cf.by_state_latest || {})[S.state];
        out.push(card({ id: 'cfoi-state', kicker: 'Fatal work injuries · ' + NAMES[S.state], badge: badge('final'), title: NAMES[S.state] + ', ' + cf.latest_year,
          big: sv == null ? '' : '<div class="ic-big"><b>' + num(sv) + '</b><span>deaths in ' + cf.latest_year + '</span></div>',
          body: sv == null ? '<div class="ic-na">BLS did not publish a figure for this state and year.</div>' : '<p class="ic-more" style="padding-top:8px">State counts reflect where the fatal injury occurred. They are counts, not rates, so states with more workers generally have more deaths.</p>', meta: D.cfoi.meta }));
      }
    } else out.push(card({ id: 'cfoi', kicker: 'Fatal work injuries', badge: badge('na'), title: 'Workers killed on the job each year', body: unavailable('cfoi') }));
    if (has('soii') && D.soii.data.industries && D.soii.data.industries.length) {
      var inds = D.soii.data.industries, sel = inds.filter(function (x) { return x.industry_code === S.industry; })[0] || inds[0];
      var pts = sel.points, l2 = pts[pts.length - 1], p2 = pts.length > 1 ? pts[pts.length - 2] : null;
      CSV.soii = function () { return [['Industry', 'Year', 'Total recordable case rate (per 100 FTE workers)']].concat(inds.reduce(function (a, x) { return a.concat(x.points.map(function (p) { return [x.industry, p.year, p.value]; })); }, [])).concat(provenanceRows(D.soii.meta)); };
      var latestRows = inds.map(function (x) { var q = x.points[x.points.length - 1]; return [x.industry, q ? q.value.toFixed(1) : '—']; });
      out.push(card({ id: 'soii', kicker: 'Nonfatal injuries and illnesses · ' + sel.industry, badge: badge('final'), title: 'Total recordable case rate',
        big: '<div class="ic-big"><b>' + l2.value.toFixed(1) + '</b><span>cases per 100 full-time workers, ' + l2.year + '</span>' + yoyChip(l2.value, p2 && p2.value, 'vs. ' + (p2 && p2.year), true) + '</div>',
        chart: lineChart(pts.map(function (x) { return { x: x.year, y: x.value }; }), { dec: 1, label: 'Total recordable case rate by year, ' + sel.industry }),
        more: '<p style="margin:0 0 6px">Latest year by industry (use the Industry filter to chart one):</p>' + table(['Industry', 'Rate'], latestRows), csv: 1, file: 'soii', meta: D.soii.meta,
        srcExtra: S.state ? '<span>National data; BLS state estimates are not included here.</span>' : '' }));
    } else out.push(card({ id: 'soii', kicker: 'Nonfatal injuries and illnesses', badge: badge('na'), title: 'Total recordable case rate', body: unavailable('soii', 'The BLS injury and illness series are still being matched to BLS’s published codes.') }));
    out.push(card({ id: 'niosh', kicker: 'Research and guidance', badge: badge('pub'), title: 'NIOSH and OSHA resources',
      body: '<ul class="ic-list"><li><a class="t" href="https://www.cdc.gov/niosh/" target="_blank" rel="noopener">NIOSH research and recommendations</a><p>Occupational health research from CDC’s National Institute for Occupational Safety and Health.</p></li><li><a class="t" href="https://www.osha.gov/data" target="_blank" rel="noopener">OSHA data and statistics</a><p>Inspection, citation and injury reporting data. Integration requires a free Department of Labor API key.</p></li><li><a class="t" href="https://injuryfacts.nsc.org/" target="_blank" rel="noopener">National Safety Council Injury Facts</a><p>Linked for reference only. NSC data are licensed and not reproduced here.</p></li></ul>' }));
    $('#safety-cards').innerHTML = out.join('');
  }
  function renderViolence() {
    var out = [];
    if (has('cfoi') && D.cfoi.data.violence && D.cfoi.data.violence.length) {
      var v = D.cfoi.data.violence, hom = D.cfoi.data.homicides || [], l = v[v.length - 1], p = v.length > 1 ? v[v.length - 2] : null, us = D.cfoi.data.us;
      var hl = hom.filter(function (x) { return x.year === l.year; })[0];
      var share = (function () { var t = us.filter(function (x) { return x.year === l.year; })[0]; return t ? (l.value / t.value * 100) : null; })();
      var yrs = v.map(function (x) { return x.year; });
      CSV.violence = function () { return [['Year', 'Fatal work injuries: violent acts (all)', 'Of which: homicides']].concat(v.map(function (x) { var h = hom.filter(function (y) { return y.year === x.year; })[0]; return [x.year, x.value, h ? h.value : '']; })).concat([['Series', (D.cfoi.data.violence_series || [])[0] || '', (D.cfoi.data.homicide_series || [])[0] || '']]).concat(provenanceRows(D.cfoi.meta)); };
      out.push(card({ id: 'violence', kicker: 'Workplace violence · United States', badge: badge('final'), title: 'Workers killed by violent acts on the job',
        big: '<div class="ic-big"><b>' + num(l.value) + '</b><span>in ' + l.year + (share != null ? ' · ' + share.toFixed(1) + '% of all work deaths' : '') + '</span>' + yoyChip(l.value, p && p.value, 'vs. ' + (p && p.year)) + '</div>' +
          (hl ? '<p style="margin:6px 0 0;font-size:14px;color:var(--ink-2)">Including <b style="color:var(--ink)">' + num(hl.value) + ' homicides</b> (violent acts by another person).</p>' : ''),
        chart: lineChart(v.map(function (x) { return { x: x.year, y: x.value }; }), { label: 'Fatal work injuries from violent acts and from homicides, by year', zero: true, y2: yrs.map(function (y) { var h = hom.filter(function (q) { return q.year === y; })[0]; return { y: h ? h.value : null }; }) }) +
          '<p style="margin:2px 6px 8px;font-size:12px;color:var(--ink-3)"><span style="color:var(--accent);font-weight:800">━</span> All violent acts &nbsp; <span style="color:var(--red);font-weight:800">┅</span> Homicides</p>',
        more: '<p style="margin:0 0 6px">BLS “Violent acts” covers fatal injuries intentionally caused by another person (homicides) and intentional self-harm (suicides) at work.' + ' BLS changed its event classification starting with 2023 data, so earlier years are not comparable and are not shown.' + '</p>' + table(['Year', 'Violent acts', 'Homicides'], v.slice().reverse().map(function (x) { var h = hom.filter(function (y) { return y.year === x.year; })[0]; return [x.year, num(x.value), h ? num(h.value) : '—']; })), csv: 1, file: 'cfoi', meta: D.cfoi.meta,
        srcExtra: S.state ? '<span>National data only.</span>' : '' }));
    } else out.push(card({ id: 'violence', kicker: 'Workplace violence', badge: badge('na'), title: 'Fatal work injuries from violence', body: unavailable('cfoi', 'The BLS violence series has not been matched yet.') }));
    out.push(card({ id: 'violence-scope', kicker: 'About this measure', badge: badge('pub'), title: 'What the federal data can and cannot show',
      body: '<div class="ic-more" style="padding-top:8px"><p style="margin:0 0 8px">There is no live federal feed of workplace violence incidents. The most reliable national measure is the annual BLS count of fatal injuries from violent acts, including homicides. Nonfatal workplace violence cases appear in BLS survey tables and are planned for a later phase.</p><p style="margin:0">FBI crime statistics are not used here because they do not identify incidents that occurred at work.</p></div>' }));
    $('#violence-cards').innerHTML = out.join('');
  }
  function renderMental() {
    var out = [];
    if (has('overdose')) {
      var od = D.overdose.data, st = S.state, series, label = st ? NAMES[st] : 'United States';
      if (st) { series = null; } // state trend: only the latest point is cached
      var u = od.us.filter(function (x, i) { return i % 3 === 0 || i === od.us.length - 1; });
      var l = od.us[od.us.length - 1], a = od.us.filter(function (x) { return x.ym === (parseInt(l.ym) - 1) + l.ym.slice(4); })[0];
      var val = function (r) { return r ? (r.predicted != null ? r.predicted : r.reported) : null; };
      CSV.overdose = function () { return [['12 months ending', 'Reported deaths', 'CDC predicted deaths', 'Percent complete']].concat(od.us.map(function (x) { return [x.ym, x.reported, x.predicted, x.pct_complete]; })).concat([[], ['State', '12 months ending', 'Reported', 'Predicted']]).concat(Object.keys(od.by_state_latest).sort().map(function (s) { var r = od.by_state_latest[s]; return [NAMES[s] || s, od.latest_month, r && r.reported, r && r.predicted]; })).concat(provenanceRows(D.overdose.meta)); };
      var srow = st ? od.by_state_latest[st] : null;
      out.push(card({ id: 'overdose', kicker: 'Mental health and wellbeing · ' + label, badge: badge('prov'), title: 'Drug overdose deaths, rolling 12 months',
        big: '<div class="ic-big"><b>' + num(st ? val(srow) : val(l)) + '</b><span>12 months ending ' + ym(od.latest_month) + '</span>' + (st ? '' : yoyChip(val(l), val(a), 'vs. a year earlier')) + '</div>',
        chart: lineChart(u.map(function (x) { return { x: ym(x.ym).replace(' ', ' ’').replace('’20', '’'), y: x.reported }; }), { label: 'Reported and predicted 12-month drug overdose deaths, United States', y2: u.map(function (x) { return { y: x.predicted }; }) }) +
          '<p style="margin:2px 6px 8px;font-size:12px;color:var(--ink-3)"><span style="color:var(--accent);font-weight:800">━</span> Reported (incomplete for recent months) &nbsp; <span style="color:var(--red);font-weight:800">┅</span> CDC predicted ' + (st ? '· Chart shows the national trend' : '') + '</p>',
        more: '<p style="margin:0 0 6px">Provisional counts. CDC’s predicted values adjust for reports still pending. Both will change as records are finalized.</p>' + table(['12 months ending', 'Reported', 'Predicted'], od.us.slice(-12).reverse().map(function (x) { return [ym(x.ym), num(x.reported), num(x.predicted)]; })), csv: 1, file: 'overdose', meta: D.overdose.meta }));
    } else out.push(card({ id: 'overdose', kicker: 'Mental health and wellbeing', badge: badge('na'), title: 'Drug overdose deaths', body: unavailable('overdose') }));
    out.push(card({ id: 'mh-res', kicker: 'Annual research and support', badge: badge('pub'), title: 'Mental health data and resources',
      body: '<ul class="ic-list"><li><a class="t" href="https://www.samhsa.gov/data/data-we-collect/nsduh-national-survey-drug-use-and-health" target="_blank" rel="noopener">SAMHSA National Survey on Drug Use and Health</a><p>The national source for mental illness and substance use estimates. Published annually as reports and files, with no live data feed.</p></li><li><a class="t" href="https://988lifeline.org/" target="_blank" rel="noopener">988 Suicide &amp; Crisis Lifeline</a><p>Call or text 988 for free, confidential support, 24/7.</p></li></ul>' }));
    $('#mental-cards').innerHTML = out.join('');
  }
  function renderRisk() {
    var y = new Date().getFullYear(), st = S.state, rows = [];
    var item = function (label, val, srcName, b, note, l) { rows.push('<li><div class="meta">' + b + '<span>' + esc(srcName) + '</span></div><span class="t" style="font-weight:700">' + esc(label) + ': ' + val + '</span>' + (note ? '<p>' + esc(note) + '</p>' : '') + (l ? '<p>' + more(l) + '</p>' : '') + '</li>'); };
    if (LIVE.counts) item('Active weather alerts' + (st ? ' in ' + NAMES[st] : ' (land)'), num(st ? (LIVE.counts.areas || {})[st] || 0 : LIVE.counts.land), 'National Weather Service', badge('live'), '', LINKS.nws(st));
    if (has('fema')) item('Disaster declarations ' + y + ' to date' + (st ? ' in ' + NAMES[st] : ''), num(D.fema.data.all.filter(function (r) { return (!st || r[1] === st) && r[0].slice(0, 4) === String(y); }).length), 'FEMA', badge('pub'), '', LINKS.fema(st));
    if (has('kev')) item('Exploited vulnerabilities added in the last 30 days', num(D.kev.data.added_last_30_days), 'CISA', badge('pub'), 'National', LINKS.kev());
    if (has('federal_register')) { var c = D.federal_register.data.count_by_agency_year, t = 0; Object.keys(c).forEach(function (a) { t += c[a][String(y)] || 0; }); item('Federal Register documents from ' + Object.keys(c).sort().join(', ') + ' in ' + y, num(t), 'Federal Register', badge('pub'), 'Rules, proposed rules, notices and presidential documents; national', { href: 'https://www.federalregister.gov/', label: 'Search the Federal Register' }); }
    if (has('workforce') && D.workforce.data.JTS000000000000000QUR) { var q = D.workforce.data.JTS000000000000000QUR.points, l = q[q.length - 1]; item('Quits rate, ' + l.label + ' ' + l.year, l.value.toFixed(1) + '%', 'BLS JOLTS', badge(l.preliminary ? 'prelim' : 'pub'), 'National', { href: 'https://www.bls.gov/jlt/', label: 'Job openings and turnover at BLS' }); }
    $('#risk-cards').innerHTML = card({ id: 'risk', kicker: 'Risk indicators' + (st ? ' · ' + NAMES[st] : ''), badge: '', title: 'Exposure indicators at a glance',
      body: '<p class="ic-more" style="padding-top:8px;margin:0">These are the underlying published indicators only. The dashboard does not combine them into a risk score, because no official methodology supports one.</p><ul class="ic-list">' + (rows.join('') || '<li>No indicators are available yet.</li>') + '</ul>' });
  }
  function renderEP() {
    var out = [];
    if (has('fema')) {
      var f = D.fema.data, st = S.state, y = new Date().getFullYear();
      var yrs = []; for (var k = y - 14; k <= y; k++) yrs.push(String(k));
      var cnt = function (yr) { return st ? ((f.by_state_year[st] || {})[yr] || 0) : (f.declarations_by_year[yr] || 0); };
      var pts = yrs.map(function (yr) { return { x: yr.slice(2) === yr.slice(2) ? "'" + yr.slice(2) : yr, y: cnt(yr), hl: yr === String(y), note: yr === String(y) ? 'year to date' : '' }; });
      var md = new Date().toISOString().slice(5, 10);
      var ytd = f.all.filter(function (r) { return (!st || r[1] === st) && r[0].slice(0, 4) === String(y); }).length, prev = f.all.filter(function (r) { return (!st || r[1] === st) && r[0].slice(0, 4) === String(y - 1) && r[0].slice(5) <= md; }).length;
      var types = {}; f.all.forEach(function (r) { if ((!st || r[1] === st) && r[0] >= String(y - 4)) types[r[2]] = (types[r[2]] || 0) + 1; });
      CSV.fema = function () { return [['Declaration date', 'State', 'Incident type', 'Declaration type']].concat(f.all.filter(function (r) { return !st || r[1] === st; })).concat(provenanceRows(D.fema.meta)); };
      out.push(card({ id: 'fema', kicker: 'Disaster declarations · ' + (st ? NAMES[st] : 'United States'), badge: badge('pub'), title: 'Federal disaster and emergency declarations by year',
        big: '<div class="ic-big"><b>' + num(ytd) + '</b><span>in ' + y + ' to date</span>' + yoyChip(ytd, prev, 'vs. same period ' + (y - 1)) + '</div>',
        chart: barChart(pts, { label: 'FEMA declarations per year' + (st ? ' in ' + NAMES[st] : '') + '; the current year is year to date' }) + '<p style="margin:0 6px 8px;font-size:12px;color:var(--ink-3)">Red bar: ' + y + ' year to date.</p>',
        more: '<p style="margin:0 0 6px">By incident type since ' + (y - 4) + ':</p>' + table(['Incident type', 'Declarations'], Object.keys(types).sort(function (a, b) { return types[b] - types[a]; }).map(function (k) { return [k, num(types[k])]; })), csv: 1, file: 'fema', meta: D.fema.meta }));
      var latest = f.all.filter(function (r) { return !st || r[1] === st; }).slice(0, 8);
      var byId = {}; f.latest.forEach(function (x) { byId[x.date + x.state + x.incident] = x; });
      out.push(card({ id: 'fema-latest', kicker: 'Latest declarations', badge: badge('pub'), title: 'Most recent FEMA declarations' + (st ? ' in ' + NAMES[st] : ''),
        body: '<ul class="ic-list">' + (latest.map(function (r) { var x = byId[r[0] + r[1] + r[2]]; return '<li><div class="meta"><span class="ic-agency">' + esc(r[1]) + '</span><span>' + esc(dateFmt(r[0])) + '</span><span>' + esc(r[3] === 'DR' ? 'Major disaster' : r[3] === 'EM' ? 'Emergency' : r[3] === 'FM' ? 'Fire management' : r[3]) + '</span></div>' + (function () { var id = r[4] || (x && x.id), t = esc(x ? x.title : r[2]); return id ? '<a class="t" href="https://www.fema.gov/disaster/' + esc(id) + '" target="_blank" rel="noopener">' + t + '<span class="sr"> (FEMA disaster ' + esc(id) + ', opens in a new tab)</span><span aria-hidden="true">↗</span></a>' : '<span class="t" style="font-weight:700">' + t + '</span>'; })() + '<p>' + esc(r[2]) + ((r[4] || (x && x.id)) ? ' · FEMA-' + esc(r[4] || x.id) : '') + '</p></li>'; }).join('') || '<li>No declarations on record for this filter.</li>') + '</ul>', meta: D.fema.meta }));
    } else out.push(card({ id: 'fema', kicker: 'Disaster declarations', badge: badge('na'), title: 'Federal disaster declarations', body: unavailable('fema') }));
    var live = '';
    if (LIVE.err) live = '<div class="ic-na"><b>Live alerts unavailable.</b> The National Weather Service could not be reached from your browser. No older alerts are shown as live.</div>';
    else if (LIVE.alerts) {
      var a = LIVE.alerts.slice(0, 8);
      live = '<ul class="ic-list">' + (a.map(function (fe) { var p = fe.properties; return '<li><div class="meta"><span class="b" style="background:' + (SEV[p.severity] || 'var(--sev-unknown)') + ';color:#000A33">' + esc(p.severity) + '</span><span>Expires ' + esc(p.expires ? dtFmt(p.expires) : '—') + '</span>' + (p.senderName ? '<span>' + esc(p.senderName) + '</span>' : '') + '</div><span class="t" style="font-weight:700">' + esc(p.headline || p.event) + '</span><p>' + esc((p.areaDesc || '').slice(0, 180)) + '</p>' +
        ((p.description || p.instruction) ? '<details class="ic-alert"><summary>Read the full alert</summary>' + (p.description ? '<p class="ic-pre">' + esc(p.description) + '</p>' : '') + (p.instruction ? '<p class="ic-pre"><b>What to do:</b> ' + esc(p.instruction) + '</p>' : '') + '<p style="color:var(--ink-3)">Official text from the National Weather Service.</p></details>' : '') + '</li>'; }).join('') || '<li>No extreme or severe alerts' + (S.state ? ' in ' + esc(NAMES[S.state]) : '') + ' right now.</li>') + '</ul>';
    } else live = '<div class="ic-na">Checking the National Weather Service…</div>';
    live += '<p class="ic-more" style="padding-top:8px">' + more(LINKS.nws(S.state)) + ' · ' + more({ href: 'https://www.ready.gov/', label: 'Preparedness guidance at Ready.gov' }) + '</p>';
    out.push(card({ id: 'nws', kicker: 'Live · National Weather Service', badge: badge(LIVE.err ? 'na' : 'live'), title: 'Extreme and severe weather alerts' + (S.state ? ' in ' + NAMES[S.state] : ''), body: live,
      meta: { source: 'National Weather Service API (api.weather.gov)', source_url: 'https://www.weather.gov/documentation/services-web-api', reporting_period: 'Live: alerts in effect now', refreshed_at: LIVE.at ? LIVE.at.toISOString() : null, ok: !LIVE.err, status_note: 'Fetched by your browser every 5 minutes. For official warnings, always follow your local NWS office and emergency officials.' } }));
    $('#ep-cards').innerHTML = out.join('');
  }
  function renderCyber() {
    var out = [];
    if (has('kev')) {
      var k = D.kev.data, y = new Date().getFullYear(), yrs = Object.keys(k.added_by_year).sort();
      var md = new Date().toISOString().slice(5, 10);
      CSV.kev = function () { return [['Year added', 'Vulnerabilities added']].concat(yrs.map(function (x) { return [x, k.added_by_year[x]]; })).concat([[], ['CVE', 'Vendor', 'Product', 'Name', 'Date added', 'Known ransomware use']]).concat(k.latest.map(function (x) { return [x.cve, x.vendor, x.product, x.name, x.added, x.ransomware]; })).concat(provenanceRows(D.kev.meta)); };
      out.push(card({ id: 'kev', kicker: 'Cybersecurity · national', badge: badge('pub'), title: 'Known exploited vulnerabilities added each year',
        big: '<div class="ic-big"><b>' + num(k.total) + '</b><span>in the catalog · ' + num(k.known_ransomware_use) + ' known to be used in ransomware</span></div>',
        chart: barChart(yrs.map(function (x) { return { x: "'" + x.slice(2), y: k.added_by_year[x], hl: x === String(y), note: x === String(y) ? 'year to date' : '' }; }), { label: 'Vulnerabilities added to the CISA KEV catalog per year' }) + '<p style="margin:0 6px 8px;font-size:12px;color:var(--ink-3)">Red bar: ' + y + ' year to date. The catalog began in November 2021.</p>',
        more: '<p style="margin:0 0 6px">Most frequent vendors in the catalog:</p>' + table(['Vendor', 'Entries'], k.top_vendors.map(function (v) { return [v[0], num(v[1])]; })), csv: 1, file: 'kev', meta: D.kev.meta, srcExtra: S.state ? '<span>National data only.</span>' : '' }));
      out.push(card({ id: 'kev-latest', kicker: 'Latest additions', badge: badge('pub'), title: 'Newest exploited vulnerabilities to patch',
        body: '<ul class="ic-list">' + k.latest.slice(0, 5).map(function (x) { return '<li><div class="meta"><span class="ic-agency">' + esc(x.cve) + '</span><span>Added ' + esc(dateFmt(x.added)) + '</span>' + (x.due ? '<span>Federal due date ' + esc(dateFmt(x.due)) + '</span>' : '') + (String(x.ransomware).toLowerCase() === 'known' ? '<span class="b b-live">Ransomware</span>' : '') + '</div><a class="t" href="https://nvd.nist.gov/vuln/detail/' + esc(x.cve) + '" target="_blank" rel="noopener">' + esc(x.name) + '</a><p>' + esc(x.vendor + ' ' + x.product) + '</p></li>'; }).join('') + '</ul>', meta: D.kev.meta }));
    } else out.push(card({ id: 'kev', kicker: 'Cybersecurity', badge: badge('na'), title: 'Known exploited vulnerabilities', body: unavailable('kev') }));
    $('#cyber-cards').innerHTML = out.join('');
  }
  function renderWorkforce() {
    var out = [];
    if (has('workforce')) {
      var w = D.workforce.data;
      Object.keys(w).forEach(function (sid) {
        var s = w[sid], p = s.points.slice(-36), l = p[p.length - 1], a = s.points.length > 12 ? s.points[s.points.length - 13] : null, pct = s.unit === '%';
        var anyPre = p.some(function (x) { return x.preliminary; });
        CSV['wf-' + sid] = function () { return [['Month', s.name + ' (' + s.unit + ')', 'Preliminary']].concat(s.points.map(function (x) { return [x.year + '-' + x.period.slice(1), x.value, x.preliminary ? 'yes' : '']; })).concat([['Series', sid, s.description]]).concat(provenanceRows(D.workforce.meta)); };
        out.push(card({ id: 'wf-' + sid, kicker: s.description, badge: badge(l.preliminary ? 'prelim' : 'pub'), title: s.name + ' · United States',
          big: '<div class="ic-big"><b>' + (pct ? l.value.toFixed(1) + '%' : num(l.value / 1000, 1) + 'M') + '</b><span>' + esc(l.label + ' ' + l.year) + '</span>' + yoyChip(l.value, a && a.value, 'vs. a year earlier', pct) + '</div>',
          chart: lineChart(p.map(function (x) { return { x: x.label.slice(0, 3) + " '" + x.year.slice(2), y: x.value, pre: x.preliminary }; }), { dec: pct ? 1 : 0, fmt: pct ? function (v) { return v.toFixed(1) + '%'; } : function (v) { return num(v / 1000, 0) + 'M'; }, label: s.name + ', last 36 months' }) +
            (anyPre ? '<p style="margin:0 6px 8px;font-size:12px;color:var(--ink-3)">Amber points are preliminary and will be revised.</p>' : ''),
          more: table(['Month', s.name], s.points.slice(-13).reverse().map(function (x) { return [x.label + ' ' + x.year + (x.preliminary ? ' (P)' : ''), pct ? x.value.toFixed(1) + '%' : num(x.value)]; })), csv: 1, file: 'workforce', meta: D.workforce.meta,
          srcExtra: '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">BLS series ' + esc(sid) + '</a>' + (S.state ? ' · National data only' : '') }));
      });
    } else out.push(card({ id: 'wf', kicker: 'Workforce intelligence', badge: badge('na'), title: 'Labor market indicators', body: unavailable('workforce') }));
    $('#workforce-cards').innerHTML = out.join('');
  }
  var REG_AGENCY = '';
  function renderReg() {
    if (!has('federal_register')) { $('#reg').innerHTML = unavailable('federal_register'); return; }
    var r = D.federal_register.data, docs = r.documents.filter(function (d) { return !REG_AGENCY || d.agencies.indexOf(REG_AGENCY) >= 0; }).slice(0, 12);
    var ags = Object.keys(r.count_by_agency_year || {}).sort();
    var y = new Date().getFullYear();
    CSV.reg = function () { return [['Published', 'Agencies', 'Type', 'Title', 'Link']].concat(r.documents.map(function (d) { return [d.date, d.agencies.join(' '), d.type, d.title, d.url]; })).concat([[], ['Agency'].concat([y - 5, y - 4, y - 3, y - 2, y - 1, y + ' (to date)'])]).concat(ags.map(function (a) { return [a].concat([y - 5, y - 4, y - 3, y - 2, y - 1, y].map(function (k) { return (r.count_by_agency_year[a] || {})[k]; })); })).concat(provenanceRows(D.federal_register.meta)); };
    var yoy = ags.map(function (a) { var c = r.count_by_agency_year[a] || {}; return [a, num(c[y - 2]), num(c[y - 1]), num(c[y])]; });
    $('#reg').innerHTML = '<div class="ic-panel"><div class="ic-panel-h"><h3>Latest from the Federal Register</h3><div class="ic-seg" role="group" aria-label="Filter by agency">' +
      ['All'].concat(ags).map(function (a) { var k = a === 'All' ? '' : a; return '<button type="button" data-ag="' + k + '" aria-pressed="' + (REG_AGENCY === k) + '">' + a + '</button>'; }).join('') + '</div></div>' +
      '<ul class="ic-list">' + (docs.map(function (d) { return '<li><div class="meta">' + d.agencies.map(function (a) { return '<span class="ic-agency">' + esc(a) + '</span>'; }).join('') + '<span>' + esc(d.type) + '</span><span>' + esc(dateFmt(d.date)) + '</span></div><a class="t" href="' + esc(d.url) + '" target="_blank" rel="noopener">' + esc(d.title) + '</a>' + (d.abstract ? '<p>' + esc(d.abstract.length > 240 ? d.abstract.slice(0, 237) + '…' : d.abstract) + '</p>' : '') + '</li>'; }).join('') || '<li>No recent documents for this agency.</li>') + '</ul>' +
      '<details style="border-top:1px solid var(--line)"><summary style="padding:11px 16px;font-weight:800;cursor:pointer">Year-over-year document counts</summary><div class="ic-more">' + table(['Agency', String(y - 2), String(y - 1), y + ' to date'], yoy) + dlButtons('reg', 'federal_register') + '</div></details>' +
      src(D.federal_register.meta) + '</div>';
    $$('#reg [data-ag]').forEach(function (b) { b.addEventListener('click', function () { REG_AGENCY = b.dataset.ag; renderReg(); }); });
  }
  function renderStatus() {
    var live = $('#st-live'), data = $('#st-data');
    live.innerHTML = '<span class="ic-dot ' + (LIVE.err ? 'bad' : LIVE.counts ? 'live' : '') + '"></span>' + (LIVE.err ? 'Live alerts unavailable' : LIVE.counts ? 'Live alerts connected' : 'Connecting to live alerts…');
    var metas = FILES.map(function (f) { return D[f] && D[f].meta; }).filter(Boolean), okN = metas.filter(function (m) { return m.ok && m.refreshed_at; }).length;
    var last = metas.map(function (m) { return m.refreshed_at; }).filter(Boolean).sort().pop();
    data.innerHTML = '<span class="ic-dot ' + (okN === FILES.length ? 'ok' : 'bad') + '"></span>' + okN + ' of ' + FILES.length + ' published sources current' + (last ? ' · last refresh ' + dtFmt(last) : '');
    var rows = FILES.map(function (f) { var m = D[f] && D[f].meta; return '<tr><td><b>' + esc(m ? m.title : f) + '</b><br><a href="' + esc(m ? m.source_url : '#') + '" target="_blank" rel="noopener">' + esc(m ? m.source : '') + '</a></td><td>' + esc(m ? (m.reporting_period || '') : '') + '</td><td>' + esc(m ? m.finality : '') + '</td><td>' + (m && m.refreshed_at ? esc(dtFmt(m.refreshed_at)) : 'Not yet') + (m && !m.ok ? '<br><span class="b b-prelim">Last attempt failed</span>' : '') + '</td></tr>'; }).join('');
    $('#srcs').innerHTML = '<thead><tr><th>Dataset</th><th>Reporting period</th><th>Status</th><th>Last successful refresh</th></tr></thead><tbody>' +
      '<tr><td><b>Live weather alerts</b><br><a href="https://www.weather.gov/documentation/services-web-api" target="_blank" rel="noopener">National Weather Service API</a></td><td>Alerts in effect now</td><td>Live</td><td>' + (LIVE.at ? esc(dtFmt(LIVE.at.toISOString())) + ' (your browser)' : LIVE.err ? 'Unavailable' : 'Checking') + '</td></tr>' + rows + '</tbody>';
  }

  /* ---------------------------------------------------------------- state and wiring */
  function setState(st) {
    S.state = st; $('#f-state').value = st;
    try { var u = new URL(location.href); st ? u.searchParams.set('state', st) : u.searchParams.delete('state'); history.replaceState(null, '', u); } catch (e) {}
    fetchLive(); renderAll();
    $('#live-region').textContent = st ? 'Showing ' + NAMES[st] + ' where state data are available.' : 'Showing the United States.';
  }
  function renderAll() { renderKPIs(); renderMap(); renderSafety(); renderViolence(); renderMental(); renderRisk(); renderEP(); renderCyber(); renderWorkforce(); renderReg(); renderStatus(); fillIndustry(); }
  function fillIndustry() {
    var sel = $('#f-ind'); if (!has('soii')) { sel.disabled = true; sel.innerHTML = '<option>Not available yet</option>'; return; }
    if (sel.options.length > 1 && !sel.disabled) return;
    sel.disabled = false;
    sel.innerHTML = D.soii.data.industries.map(function (x) { return '<option value="' + esc(x.industry_code) + '">' + esc(x.industry) + '</option>'; }).join('');
    sel.value = S.industry || D.soii.data.industries[0].industry_code;
  }
  function theme(t) { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('ic-theme', t); } catch (e) {} var b = $('#theme'); if (b) { b.setAttribute('aria-pressed', String(t === 'dark')); b.querySelector('span').textContent = t === 'dark' ? 'Light mode' : 'Dark mode'; } }

  document.addEventListener('DOMContentLoaded', function () {
    var saved = null; try { saved = localStorage.getItem('ic-theme'); } catch (e) {}
    theme(saved || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    $('#theme').addEventListener('click', function () { theme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); });
    $('#f-state').innerHTML = '<option value="">All states (United States)</option>' + Object.keys(NAMES).sort(function (a, b) { return NAMES[a] < NAMES[b] ? -1 : 1; }).map(function (s) { return '<option value="' + s + '">' + NAMES[s] + '</option>'; }).join('');
    $('#f-state').addEventListener('change', function (e) { setState(e.target.value); });
    $('#f-ind').addEventListener('change', function (e) { S.industry = e.target.value; renderSafety(); });
    $$('#layers button').forEach(function (b) { b.addEventListener('click', function () { S.layer = b.dataset.layer; S.layerChosen = true; renderMap(); }); });
    $('#tick-pause').addEventListener('click', function () { var t = $('#ticker'), p = t.classList.toggle('paused'); this.setAttribute('aria-pressed', String(p)); this.textContent = p ? 'Play' : 'Pause'; });
    $('#pulse-toggle').addEventListener('click', function () { var h = $('.ic-hero'), p = h.classList.toggle('sp-paused'); this.setAttribute('aria-pressed', String(p)); this.textContent = p ? 'Play animation' : 'Pause animation'; });
    $('#print').addEventListener('click', function () { $$('details').forEach(function (d) { d.setAttribute('open', ''); }); window.print(); });
    document.addEventListener('click', function (e) { var b = e.target.closest('[data-csv]'); if (!b) return; var f = CSV[b.dataset.csv]; if (f) download('the-safety-pulse-' + b.dataset.csv + (S.state ? '-' + S.state : '') + '-' + new Date().toISOString().slice(0, 10) + '.csv', csv(f()), 'text/csv'); });
    $('#dl-map').addEventListener('click', function () { if (CSV.map) download('the-safety-pulse-map-' + S.layer + '-' + new Date().toISOString().slice(0, 10) + '.csv', csv(CSV.map()), 'text/csv'); });
    var qs = new URLSearchParams(location.search); if (NAMES[qs.get('state')]) S.state = qs.get('state'), $('#f-state').value = S.state;
    // section highlight in the category bar
    if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) $$('.ic-cats a').forEach(function (a) { a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + e.target.id)); }); }); }, { rootMargin: '-40% 0px -55% 0px' }); $$('.ic-sec[id]').forEach(function (s) { io.observe(s); }); }
    Promise.all([fetch('us-states.json').then(function (r) { return r.json(); }).then(function (m) { MAP = m; }).catch(function () {})]
      .concat(FILES.map(function (f) { return fetch('data/' + f + '.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) D[f] = j; }).catch(function () {}); })))
      .then(function () { renderAll(); fetchLive(); setInterval(fetchLive, 5 * 60 * 1000); });
  });
})();
