#!/usr/bin/env python3
"""HR + Safety Congress Workplace Intelligence Center: data refresh.

Downloads published statistics from official public sources and writes one JSON file per
source to intelligence/data/. Rules (see /intelligence/ "About the data"):
  * Only values returned by the source are written. Nothing is estimated or invented.
  * Every file records source, links, reporting period, finality and refresh times.
  * If a source fails, the previous good file is kept and its original refresh time is kept.
  * Keys (optional) come only from environment variables (GitHub encrypted secrets).
Standard library only.
"""
import csv, gzip, io, json, os, re, sys, time, traceback, urllib.parse, urllib.request
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'intelligence', 'data')
UA = 'HRSC-WorkplaceIntelligence/1.0 (+https://hrandsafetycongress.com; info@hrandsafetycongress.com)'
NOW = datetime.now(timezone.utc)
STAMP = NOW.strftime('%Y-%m-%dT%H:%M:%SZ')
BLS_KEY = os.environ.get('BLS_API_KEY', '').strip()
LOG = []

STATES = {'01':'AL','02':'AK','04':'AZ','05':'AR','06':'CA','08':'CO','09':'CT','10':'DE','11':'DC','12':'FL','13':'GA','15':'HI','16':'ID','17':'IL','18':'IN','19':'IA','20':'KS','21':'KY','22':'LA','23':'ME','24':'MD','25':'MA','26':'MI','27':'MN','28':'MS','29':'MO','30':'MT','31':'NE','32':'NV','33':'NH','34':'NJ','35':'NM','36':'NY','37':'NC','38':'ND','39':'OH','40':'OK','41':'OR','42':'PA','44':'RI','45':'SC','46':'SD','47':'TN','48':'TX','49':'UT','50':'VT','51':'VA','53':'WA','54':'WV','55':'WI','56':'WY'}

def log(*a):
    msg = ' '.join(str(x) for x in a); print(msg, flush=True); LOG.append(msg)

def http(url, data=None, headers=None, timeout=90, tries=3):
    h = {'User-Agent': UA, 'Accept': '*/*', 'Accept-Encoding': 'gzip'}
    h.update(headers or {})
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=h)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                b = r.read()
                if r.headers.get('Content-Encoding') == 'gzip': b = gzip.decompress(b)
                return b
        except Exception as e:
            last = e; time.sleep(3 * (i + 1))
    raise last

def jget(url, **kw):
    for i in range(3):
        b = http(url, **kw)
        try: return json.loads(b)
        except ValueError:
            if i == 2: raise RuntimeError(f'invalid JSON from {url.split("?")[0]} ({len(b)} bytes)')
            time.sleep(10 * (i + 1))

def stream_lines(url):
    """Yield text lines from a (possibly large) download without holding it all in memory."""
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=300) as r:
        for raw in io.TextIOWrapper(r, encoding='utf-8', errors='replace'):
            yield raw.rstrip('\n')

def save(name, meta, data):
    path = os.path.join(OUT, name + '.json')
    doc = {'meta': dict(meta, refreshed_at=STAMP, last_attempt=STAMP, ok=True, error=None), 'data': data}
    old = None
    if os.path.exists(path):
        try: old = json.load(open(path))
        except Exception: old = None
    # keep the old refresh time when nothing in the data changed, so the commit stays quiet
    if old and old.get('data') == data and old.get('meta', {}).get('ok'):
        doc['meta']['refreshed_at'] = old['meta'].get('refreshed_at', STAMP)
        doc['meta']['last_attempt'] = old['meta'].get('last_attempt', STAMP)
    json.dump(doc, open(path, 'w'), indent=1, ensure_ascii=False)
    log(f'[ok] {name}')

def fail(name, meta, err):
    path = os.path.join(OUT, name + '.json')
    if os.path.exists(path):
        doc = json.load(open(path))
        doc['meta'].update(last_attempt=STAMP, ok=False, error=str(err)[:300])
    else:
        doc = {'meta': dict(meta, refreshed_at=None, last_attempt=STAMP, ok=False, error=str(err)[:300]), 'data': None}
    json.dump(doc, open(path, 'w'), indent=1, ensure_ascii=False)
    log(f'[FAILED] {name}: {err}')

def run(name, meta, fn):
    try:
        data, extra = fn()
        save(name, dict(meta, **(extra or {})), data)
    except Exception as e:
        traceback.print_exc(); fail(name, meta, e)

# ---------------------------------------------------------------- FEMA (OpenFEMA)
def fema():
    base = 'https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries'
    sel = 'disasterNumber,state,declarationType,declarationDate,incidentType,declarationTitle,fyDeclared'
    since = f"{NOW.year - 15}-01-01T00:00:00.000Z"
    rows, skip = [], 0
    while True:
        q = {'$select': sel, '$filter': f"declarationDate ge '{since}'", '$orderby': 'declarationDate desc', '$top': '10000', '$skip': str(skip), '$format': 'json'}
        j = jget(base + '?' + urllib.parse.urlencode(q))
        part = j.get('DisasterDeclarationsSummaries', [])
        rows += part; skip += len(part)
        if len(part) < 10000: break
    if not rows: raise RuntimeError('no rows returned')
    dis = {}
    for r in rows:  # one row per county; collapse to one per declaration
        k = r['disasterNumber']
        if k not in dis:
            dis[k] = {'id': k, 'state': r['state'], 'type': r['declarationType'], 'date': r['declarationDate'][:10],
                      'incident': r['incidentType'], 'title': (r.get('declarationTitle') or '').title()}
    d = sorted(dis.values(), key=lambda x: x['date'], reverse=True)
    by_year, by_state_year, by_type_year = {}, {}, {}
    for x in d:
        y = x['date'][:4]
        by_year[y] = by_year.get(y, 0) + 1
        by_state_year.setdefault(x['state'], {}); by_state_year[x['state']][y] = by_state_year[x['state']].get(y, 0) + 1
        by_type_year.setdefault(x['incident'], {}); by_type_year[x['incident']][y] = by_type_year[x['incident']].get(y, 0) + 1
    return ({'declarations_by_year': by_year, 'by_state_year': by_state_year, 'by_incident_year': by_type_year,
             'latest': d[:15], 'first_date': d[-1]['date'], 'last_date': d[0]['date'],
             'all': [[x['date'], x['state'], x['incident'], x['type']] for x in d]},
            {'reporting_period': f"Declarations dated {d[-1]['date']} to {d[0]['date']}"})

# ---------------------------------------------------------------- CISA KEV
def kev():
    j = jget('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json')
    v = j['vulnerabilities']
    by_year, ransom, vendors = {}, 0, {}
    for x in v:
        y = x['dateAdded'][:4]; by_year[y] = by_year.get(y, 0) + 1
        if (x.get('knownRansomwareCampaignUse') or '').lower() == 'known': ransom += 1
        vendors[x['vendorProject']] = vendors.get(x['vendorProject'], 0) + 1
    cut = (NOW - timedelta(days=30)).strftime('%Y-%m-%d')
    last30 = sum(1 for x in v if x['dateAdded'] >= cut)
    latest = sorted(v, key=lambda x: x['dateAdded'], reverse=True)[:12]
    return ({'total': len(v), 'catalog_version': j.get('catalogVersion'), 'catalog_released': j.get('dateReleased'),
             'added_by_year': by_year, 'added_last_30_days': last30, 'last_30_from': cut, 'known_ransomware_use': ransom,
             'top_vendors': sorted(vendors.items(), key=lambda kv: -kv[1])[:10],
             'latest': [{'cve': x['cveID'], 'vendor': x['vendorProject'], 'product': x['product'], 'name': x['vulnerabilityName'],
                         'added': x['dateAdded'], 'due': x.get('dueDate'), 'ransomware': x.get('knownRansomwareCampaignUse')} for x in latest]},
            {'reporting_period': f"Catalog version {j.get('catalogVersion')}, released {str(j.get('dateReleased'))[:10]}"})

# ---------------------------------------------------------------- Federal Register
FR_NAMES = {'Occupational Safety and Health Administration': 'OSHA', 'Mine Safety and Health Administration': 'MSHA',
            'Cybersecurity and Infrastructure Security Agency': 'CISA', 'Federal Emergency Management Agency': 'FEMA',
            'National Institute for Occupational Safety and Health': 'NIOSH'}
def fedreg():
    items, counts = {}, {}
    ags = jget('https://www.federalregister.gov/api/v1/agencies')
    slugs = {}
    for a in ags:
        for name, short in FR_NAMES.items():
            if a.get('name', '').strip().lower() == name.lower() and a.get('slug'): slugs[a['slug']] = short
    for a in ags:  # fall back to keyword matches for agencies whose official name differs slightly
        n = a.get('name', '').lower()
        if 'CISA' not in slugs.values() and 'cybersecurity' in n and 'infrastructure' in n: slugs[a['slug']] = 'CISA'
        if 'NIOSH' not in slugs.values() and 'national institute' in n and 'occupational safety' in n: slugs[a['slug']] = 'NIOSH'
    log('  Federal Register agencies matched:', slugs)
    for slug, short in slugs.items():
        q = [('per_page', '8'), ('order', 'newest'), ('conditions[agencies][]', slug)] + \
            [('fields[]', f) for f in ('title', 'type', 'publication_date', 'html_url', 'document_number', 'abstract', 'agencies')]
        try:
            j = jget('https://www.federalregister.gov/api/v1/documents.json?' + urllib.parse.urlencode(q), tries=1)
        except Exception as e:
            log(f'  Federal Register: {short} skipped ({e})'); continue
        for r in j.get('results', []):
            it = items.setdefault(r['document_number'], {'id': r['document_number'], 'title': r['title'], 'type': r['type'],
                 'date': r['publication_date'], 'url': r['html_url'], 'abstract': (r.get('abstract') or '')[:400], 'agencies': []})
            if short not in it['agencies']: it['agencies'].append(short)
        # documents per year (last 6 years) for year-over-year comparison
        for y in range(NOW.year - 5, NOW.year + 1):
            q2 = [('per_page', '1'), ('conditions[agencies][]', slug),
                  ('conditions[publication_date][gte]', f'{y}-01-01'), ('conditions[publication_date][lte]', f'{y}-12-31')]
            try: c = jget('https://www.federalregister.gov/api/v1/documents.json?' + urllib.parse.urlencode(q2), tries=1).get('count', 0)
            except Exception as e: log(f'  Federal Register count {short} {y}: {e}'); continue
            counts.setdefault(short, {})[str(y)] = c
    lst = sorted(items.values(), key=lambda x: x['date'], reverse=True)[:30]
    if not lst: raise RuntimeError('no documents returned for any agency')
    return ({'documents': lst, 'count_by_agency_year': counts},
            {'reporting_period': f"Published through {lst[0]['date'] if lst else 'n/a'}; {NOW.year} counts are year to date"})

# ---------------------------------------------------------------- BLS
def bls_api(series, years=10):
    url = 'https://api.bls.gov/publicAPI/v2/timeseries/data/' if BLS_KEY else 'https://api.bls.gov/publicAPI/v1/timeseries/data/'
    out = {}
    for i in range(0, len(series), 25):
        body = {'seriesid': series[i:i + 25], 'startyear': str(NOW.year - years + 1), 'endyear': str(NOW.year)}
        if BLS_KEY: body['registrationkey'] = BLS_KEY
        j = json.loads(http(url, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'}))
        if j.get('status') != 'REQUEST_SUCCEEDED': raise RuntimeError('BLS: ' + '; '.join(j.get('message', [])))
        notes = [m for m in j.get('message', []) if 'No Data Available' not in m]
        for m in notes[:10]: log('  BLS note:', m)
        for s in j['Results']['series']:
            pts = []
            for p in s['data']:
                if p['value'] in ('-', ''): continue
                foot = [f.get('code') for f in p.get('footnotes', []) if f and f.get('code')]
                pts.append({'year': p['year'], 'period': p['period'], 'label': p['periodName'], 'value': float(p['value']), 'preliminary': 'P' in foot})
            pts.sort(key=lambda x: (x['year'], x['period']))
            out[s['seriesID']] = pts
    return out

WORKFORCE = {'LNS14000000': ('Unemployment rate', '%', 'Current Population Survey, seasonally adjusted'),
             'JTS000000000000000QUR': ('Quits rate', '%', 'JOLTS, total nonfarm, seasonally adjusted'),
             'JTS000000000000000JOR': ('Job openings rate', '%', 'JOLTS, total nonfarm, seasonally adjusted'),
             'CES0000000001': ('Total nonfarm employment', 'thousands', 'Current Employment Statistics, seasonally adjusted')}
def workforce():
    d = bls_api(list(WORKFORCE))
    res = {}
    for sid, (name, unit, desc) in WORKFORCE.items():
        pts = [p for p in d.get(sid, []) if p['period'].startswith('M') and p['period'] != 'M13']
        if not pts: raise RuntimeError(f'no data for {sid}')
        res[sid] = {'name': name, 'unit': unit, 'description': desc, 'points': pts[-60:],
                    'url': f'https://data.bls.gov/timeseries/{sid}'}
    last = max(p['year'] + p['period'] for s in res.values() for p in s['points'][-1:])
    return res, {'reporting_period': f"Monthly through {last[:4]}-{last[5:]}", 'status_note': 'Recent months are preliminary and are revised by BLS.'}

def bls_lookup(survey, want, probe=None):
    """Find series IDs by exact BLS series titles in BLS's own series list (no guessing).
    probe: list of substrings; matching titles are logged so the selection can be reviewed."""
    base = f'https://download.bls.gov/pub/time.series/{survey}/{survey}.series'
    found, header, cands = {}, None, []
    for line in stream_lines(base):
        cols = line.split('\t')
        if header is None: header = [c.strip() for c in cols]; continue
        row = dict(zip(header, [c.strip() for c in cols]))
        t = row.get('series_title', '')
        for key, rx in want.items():
            if key not in found and re.fullmatch(rx, t):
                found[key] = (row['series_id'], t)
        if probe and len(cands) < 25 and all(x in t for x in probe): cands.append((row['series_id'], t))
        if len(found) == len(want) and not probe: break
    if probe: log('  probe', survey, probe, '->', cands)
    return found, header

def cfoi():
    sids = {'US': 'FAU00X00000080N00', 'US_FW': 'FWU00X00000080N00'}
    sids.update({st: f'FAU00X00000080S{f}' for f, st in STATES.items()})
    cache = os.path.join(OUT, '_bls_series.json')
    known = json.load(open(cache)) if os.path.exists(cache) else {}
    TARGETS = {'cfoi_violent_acts': 'VIOLENT ACTS', 'cfoi_homicides': 'Homicides (Violent acts by other person)'}
    if any(k not in known for k in TARGETS):
        ev = bls_map('fa', 'event')
        codes = {k: next((r.get('event_code') for r in ev if r.get('event_text', '').strip().lower() == t.lower()), None) for k, t in TARGETS.items()}
        log('  CFOI violence event codes:', codes)
        base, cands, header = None, {}, None
        for line in stream_lines('https://download.bls.gov/pub/time.series/fa/fa.series'):
            cols = [c.strip() for c in line.split('\t')]
            if header is None: header = cols; continue
            row = dict(zip(header, cols))
            if row.get('series_id') == 'FAU00X00000080N00': base = row
            for k, c in codes.items():
                if c and row.get('event_code') == c and row.get('area_code') == 'N00': cands.setdefault(k, []).append(row)
        log('  CFOI base row:', base, '| candidates:', {k: [(r['series_id'], r.get('category_code'), r.get('datatype_code'), r.get('case_code')) for r in v][:6] for k, v in cands.items()})
        if base:
            same = ('category_code', 'datatype_code', 'seasonal')  # all workers, fatal injury count
            for k, rows in cands.items():
                pick = [r for r in rows if all(r.get(f) == base.get(f) for f in same)]
                if pick: known[k] = (pick[0]['series_id'], 'Fatal injuries (count), all workers, event: ' + TARGETS[k] + ', All U.S.')
            json.dump(known, open(cache, 'w'), indent=1)
    for k in TARGETS:
        if k in known: sids[k] = known[k][0]; sids[k + '_FW'] = 'FWU' + known[k][0][3:]  # earlier database, same codes (kept only if BLS returns data)
    d = bls_api(list(sids.values()))
    inv = {v: k for k, v in sids.items()}
    series = {inv[s]: [{'year': p['year'], 'value': p['value'], 'preliminary': p['preliminary']} for p in pts if p['period'] == 'A01'] for s, pts in d.items()}
    series = {k: v for k, v in series.items() if v}
    if 'US' not in series: raise RuntimeError('national CFOI series returned no data')
    hist = series.pop('US_FW', None)
    if hist:  # 2011-2022 from the earlier CFOI series; never overlaps or replaces FA years
        have = {p['year'] for p in series['US']}
        series['US'] = sorted([dict(p, series='FW') for p in hist if p['year'] not in have] + series['US'], key=lambda p: p['year'])
    for k in TARGETS:  # prepend earlier-database years where available, never overlapping
        h = series.pop(k + '_FW', None)
        if h and k in series:
            have = {p['year'] for p in series[k]}
            series[k] = sorted([dict(p, series='FW') for p in h if p['year'] not in have] + series[k], key=lambda p: p['year'])
    latest = series['US'][-1]['year']
    by_state = {k: next((p['value'] for p in v if p['year'] == latest), None) for k, v in series.items() if len(k) == 2 and k != 'US'}
    return ({'us': series['US'], 'violence': series.get('cfoi_violent_acts'), 'homicides': series.get('cfoi_homicides'),
             'violence_series': known.get('cfoi_violent_acts'), 'homicide_series': known.get('cfoi_homicides'),
             'by_state_latest': by_state, 'latest_year': latest, 'series_ids': sids},
            {'reporting_period': f'Calendar years through {latest}', 'status_note': 'CFOI data are released each December and are final for the year shown unless BLS notes a revision.'})

def bls_map(survey, name):
    rows, header = [], None
    for line in stream_lines(f'https://download.bls.gov/pub/time.series/{survey}/{survey}.{name}'):
        cols = [c.strip() for c in line.split('\t')]
        if header is None: header = cols; continue
        if any(cols): rows.append(dict(zip(header, cols)))
    return rows

def soii():
    """Private-industry total recordable case (TRC) incidence rates, national, by sector.
    Codes are read from BLS's own mapping files by their published text, then requested from the API."""
    dt = bls_map('is', 'data_type'); ct = bls_map('is', 'case_type'); ar = bls_map('is', 'area'); ind = bls_map('is', 'industry')
    def pick(rows, code_key, text_key, rx):
        for r in rows:
            if re.search(rx, r.get(text_key, ''), re.I): return r[code_key]
        return None
    d_code = pick(dt, 'data_type_code', 'data_type_text', r'^rate of injur(y|ies) and illness(es)? cases per 100 full-time workers$') or pick(dt, 'data_type_code', 'data_type_text', r'rate.*injur.*illness.*per 100')
    c_code = pick(ct, 'case_type_code', 'case_type_text', r'^total recordable cases$')
    a_code = pick(ar, 'area_code', 'area_text', r'^private industry, all u\.s\.$') or pick(ar, 'area_code', 'area_text', r'private industry.*all u\.s')
    log('  SOII codes:', d_code, c_code, a_code, '| data_type:', [(r.get('data_type_code'), r.get('data_type_text')) for r in dt][:12],
        '| case_type:', [(r.get('case_type_code'), r.get('case_type_text')) for r in ct][:12], '| area:', [(r.get('area_code'), r.get('area_text')) for r in ar if 'All U.S' in r.get('area_text', '')][:10])
    if not (d_code and c_code and a_code): raise RuntimeError('could not identify SOII codes from BLS mapping files')
    # private industry and its sectors (display_level 0 to 2), from the industry mapping file
    sect = [r for r in ind if r.get('display_level') in ('0', '1', '2')]
    log('  SOII industries sample:', [(r.get('industry_code'), r.get('industry_text'), r.get('display_level')) for r in sect][:30])
    cands = {}
    for line in stream_lines('https://download.bls.gov/pub/time.series/is/is.series'):
        cols = line.split('\t')
        if not cands and 'series_id' in cols[0]: header = [c.strip() for c in cols]; cands['_h'] = header; continue
        row = dict(zip(cands['_h'], [c.strip() for c in cols]))
        if row.get('data_type_code') == d_code and row.get('case_type_code') == c_code and row.get('area_code') == a_code:
            cands[row['industry_code']] = row['series_id']
    cands.pop('_h', None)
    names = {r['industry_code']: r.get('industry_text', '') for r in sect}
    pick_ids = {code: sid for code, sid in cands.items() if code in names}
    log('  SOII series picked:', len(pick_ids), list(pick_ids.items())[:8])
    if not pick_ids: raise RuntimeError('no SOII series matched')
    d = bls_api(list(pick_ids.values())[:50])
    inv = {v: k for k, v in pick_ids.items()}
    out = []
    for sid, pts in d.items():
        ann = [{'year': p['year'], 'value': p['value']} for p in pts if p['period'] == 'A01']
        if ann: out.append({'industry_code': inv[sid], 'industry': 'Private industry, all industries' if inv[sid] == '000000' else names[inv[sid]], 'series_id': sid, 'points': ann})
    out.sort(key=lambda x: x['industry_code'])
    latest = max(p['year'] for x in out for p in x['points'])
    return ({'industries': out, 'latest_year': latest, 'unit': 'cases per 100 full-time equivalent workers'},
            {'reporting_period': f'Calendar years through {latest}', 'status_note': 'Annual estimates from an employer survey; BLS releases each year in November.'})

# ---------------------------------------------------------------- CDC VSRR overdose
def overdose():
    q = {'$select': 'state,state_name,year,month,indicator,data_value,predicted_value,percent_complete,footnote',
         '$where': f"indicator='Number of Drug Overdose Deaths' AND year >= '{NOW.year - 6}'", '$limit': '50000'}
    rows = jget('https://data.cdc.gov/resource/xkb8-kh2a.json?' + urllib.parse.urlencode(q))
    if not rows: raise RuntimeError('no rows')
    M = {m: i for i, m in enumerate(['January','February','March','April','May','June','July','August','September','October','November','December'], 1)}
    pts = {}
    for r in rows:
        try: k = (int(r['year']), M[r['month']])
        except Exception: continue
        st = r['state']
        val = r.get('data_value')
        pts.setdefault(st, []).append({'ym': f'{k[0]}-{k[1]:02d}', 'reported': float(val.replace(',', '')) if val else None,
                                        'predicted': float(r['predicted_value'].replace(',', '')) if r.get('predicted_value') else None,
                                        'pct_complete': r.get('percent_complete'), 'name': r.get('state_name')})
    for v in pts.values(): v.sort(key=lambda x: x['ym'])
    us = pts.get('US') or pts.get('United States')
    if not us: raise RuntimeError('no national rows')
    last = us[-1]['ym']
    by_state = {st: next((p for p in v if p['ym'] == last), None) for st, v in pts.items() if len(st) == 2 and st != 'US'}
    return ({'us': us[-72:], 'by_state_latest': by_state, 'latest_month': last},
            {'reporting_period': f'12-month periods ending {us[0]["ym"]} to {last}',
             'status_note': 'Provisional counts. Reported values are incomplete for recent months; CDC also publishes predicted values that adjust for reporting delays.'})

SOURCES = [
    ('fema', {'title': 'FEMA disaster declarations', 'source': 'FEMA OpenFEMA, Disaster Declarations Summaries (v2)', 'source_url': 'https://www.fema.gov/openfema-data-page/disaster-declarations-summaries-v2', 'kind': 'published', 'finality': 'Administrative records; updated as declarations are made'}, fema),
    ('kev', {'title': 'Known Exploited Vulnerabilities', 'source': 'CISA Known Exploited Vulnerabilities Catalog', 'source_url': 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog', 'kind': 'published', 'finality': 'Catalog of record; entries added continuously'}, kev),
    ('federal_register', {'title': 'Regulatory and safety developments', 'source': 'Federal Register API (National Archives)', 'source_url': 'https://www.federalregister.gov/developers/documentation/api/v1', 'kind': 'published', 'finality': 'Official publications'}, fedreg),
    ('workforce', {'title': 'Workforce indicators', 'source': 'U.S. Bureau of Labor Statistics (CPS, JOLTS, CES)', 'source_url': 'https://www.bls.gov/bls/api_features.htm', 'kind': 'published', 'finality': 'Mixed: recent months preliminary'}, workforce),
    ('cfoi', {'title': 'Fatal work injuries', 'source': 'U.S. Bureau of Labor Statistics, Census of Fatal Occupational Injuries', 'source_url': 'https://www.bls.gov/iif/fatal-injuries-tables.htm', 'kind': 'published', 'finality': 'Final annual counts'}, cfoi),
    ('soii', {'title': 'Nonfatal injury and illness rates', 'source': 'U.S. Bureau of Labor Statistics, Survey of Occupational Injuries and Illnesses', 'source_url': 'https://www.bls.gov/iif/nonfatal-injuries-and-illnesses-tables.htm', 'kind': 'published', 'finality': 'Annual estimates'}, soii),
    ('overdose', {'title': 'Provisional drug overdose deaths', 'source': 'CDC National Center for Health Statistics, Vital Statistics Rapid Release', 'source_url': 'https://www.cdc.gov/nchs/nvss/vsrr/drug-overdose-data.htm', 'kind': 'published', 'finality': 'Provisional'}, overdose),
]

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    only = set(sys.argv[1:])
    for name, meta, fn in SOURCES:
        if only and name not in only: continue
        log(f'--- {name}'); run(name, meta, fn)
    status = {'run_at': STAMP, 'log': LOG[-200:], 'sources': {}}
    for name, meta, _ in SOURCES:
        p = os.path.join(OUT, name + '.json')
        if os.path.exists(p):
            m = json.load(open(p))['meta']
            status['sources'][name] = {k: m.get(k) for k in ('title', 'ok', 'refreshed_at', 'last_attempt', 'error', 'reporting_period')}
    json.dump(status, open(os.path.join(OUT, '_status.json'), 'w'), indent=1)
