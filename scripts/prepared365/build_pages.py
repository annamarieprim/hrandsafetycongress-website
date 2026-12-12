#!/usr/bin/env python3
"""Build the Prepared365 pages from one shared template.

Every page gets the same compact emergency banner, site header, breadcrumbs,
Prepared365 menu (with search, location and mobile menu) and footer.
Page bodies live in scripts/prepared365/pages/<slug>.html.
Navigation comes from prepared365/content.json -> "nav", so adding a section or
a planned sub-area there updates the menu, the dashboard and search everywhere.

Run:  python3 scripts/prepared365/build_pages.py
"""
import html, json
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "prepared365"
PAGES = Path(__file__).resolve().parent / "pages"
C = json.loads((OUT / "content.json").read_text())
NAV = C["nav"]
E = html.escape

# Which pages to build. Each section page is added here once it is approved.
BUILD = ["index", "prepare", "respond", "recover", "local", "get-help", "learn"]

PIN = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>'
LENS = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M10 2a8 8 0 0 1 6.32 12.9l5.39 5.4-1.42 1.4-5.39-5.38A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/></svg>'


OGIMG = {'/prepared365/prepare/': 'og-p365-prepare.png', '/prepared365/respond/': 'og-p365-respond.png', '/prepared365/recover/': 'og-p365-recover.png',
         '/prepared365/local/': 'og-p365-local.png', '/prepared365/get-help/': 'og-p365-get-help.png', '/prepared365/learn/': 'og-p365-learn.png'}

def head(title, desc, canonical, og=None, og_alt=None):
    ogu = og or 'https://hrandsafetycongress.com/assets/og/' + OGIMG.get(canonical, 'og-prepared365.png')
    return f'''<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="https://hrandsafetycongress.com{canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="HR + Safety Congress™">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:url" content="https://hrandsafetycongress.com{canonical}">
<meta property="og:image" content="{ogu}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{E(og_alt or (title.split(' | ')[0] + ', Prepared365, powered by HR + Safety Congress™'))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="{ogu}">
<meta name="theme-color" content="#001257">
<link rel="icon" type="image/png" href="/assets/hrsc-logo.png">
<link rel="preconnect" href="https://api.weather.gov">
<script>
(function(){{var d=document.documentElement,t,l;
try{{t=localStorage.getItem('p365-theme');l=localStorage.getItem('p365-lowbw')==='1'}}catch(e){{}}
if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
d.setAttribute('data-theme',t);if(l)d.classList.add('lowbw');
if(!l){{var a=document.createElement('link');a.rel='stylesheet';a.href='https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;600;700;800;900&display=swap';document.head.appendChild(a)}}}})();
</script>
<link rel="stylesheet" href="/prepared365/p365.css">
<script defer src="/prepared365/qrcode.js"></script>
<script defer src="/prepared365/p365.js"></script>
<script defer src="/assets/analytics.js"></script>
</head>'''


BANNER = '''<div class="e911" role="region" aria-label="Emergency contacts">
<div class="wrap">
<span class="e-lead">Emergency?</span>
<a href="tel:911"><span class="long">Call </span>911</a>
<a href="tel:988"><span class="long">Crisis: call or text </span>988</a>
<a href="tel:18002221222">Poison<span class="long"> Help 1-800-222-1222</span></a>
<a class="e-more" href="/prepared365/get-help/">More help<span class="long"> lines</span></a>
<small class="long">Prepared365 is not an emergency or dispatch service.</small>
</div>
</div>'''

SITE = '''<header class="site">
<div class="wrap">
<a class="brand" href="/"><img src="/assets/hrsc-logo.png" alt="HR + Safety Congress logo" width="44" height="44"><span>HR <span class="plus">+</span> Safety Congress<sup class="tm">TM</sup></span></a>
<nav aria-label="Site"><a href="/">Home</a><a href="/the-safety-pulse/">Safety Pulse</a><a href="/renew/">RENEW.</a><a href="/subscribe/">Subscribe</a></nav>
</div>
</header>'''


def crumbs(trail):
    items = ['<li><a href="/">Home</a></li>']
    for i, (label, url) in enumerate(trail):
        last = i == len(trail) - 1
        items.append(f'<li aria-current="page">{E(label)}</li>' if last else f'<li><a href="{url}">{E(label)}</a></li>')
    return f'<nav class="crumbs" aria-label="Breadcrumb"><div class="wrap"><ol>{"".join(items)}</ol></div></nav>'


def pnav(current):
    def link(s):
        cur = ' aria-current="page"' if s["id"] == current else ''
        bell = ' <b class="pbell" data-bell hidden></b>' if s["id"] == "local" else ''
        return f'<li><a href="{s["url"]}"{cur}>{E(s["title"])}{bell}</a></li>'
    prim = "".join(link(s) for s in NAV if s.get("tier") == "primary")
    sec = "".join(link(s) for s in NAV if s.get("tier") != "primary")
    cur_attr = ' aria-current="page"'
    def mitem(s):
        return f'<li><a href="{s["url"]}"{cur_attr if s["id"] == current else ""}><b>{E(s["title"])}</b><span>{E(s["desc"])}</span></a></li>'
    menu = ('<li class="pn-group"><ul class="pn-menu pn-primary">' + "".join(mitem(s) for s in NAV if s.get("tier") == "primary") + '</ul></li>'
            '<li class="pn-group"><ul class="pn-menu pn-secondary">' + "".join(mitem(s) for s in NAV if s.get("tier") != "primary") + '</ul></li>')
    cur_title = next((s["title"] for s in NAV if s["id"] == current), "Dashboard")
    return f'''<nav class="pnav" aria-label="Prepared365">
<div class="wrap pnav-bar">
<a class="pnav-home" href="/prepared365/" title="Prepared365 dashboard"><span class="pm">Prepared<span>365</span></span><span class="sr"> dashboard</span></a>
<span class="pnav-cur" aria-hidden="true">{E(cur_title)}</span>
<div class="pnav-groups"><ul class="pnav-links pnav-primary">{prim}</ul><ul class="pnav-links pnav-secondary">{sec}</ul></div>
<div class="pnav-tools">
<button class="pnav-btn" type="button" data-panel="pn-search" aria-expanded="false" aria-controls="pn-search">{LENS}<span class="lbl">Search</span></button>
<button class="pnav-btn" type="button" data-panel="pn-loc" aria-expanded="false" aria-controls="pn-loc">{PIN}<span class="lbl" data-loc-label>Set location</span></button>
<button class="pnav-btn pnav-menu" type="button" data-panel="pn-menu" aria-expanded="false" aria-controls="pn-menu">Menu</button>
</div>
</div>
<div class="pnav-panel" id="pn-search" hidden>
<div class="wrap">
<div class="p-search" data-search>
<label for="pn-q" class="sr">Search Prepared365</label>
<input type="search" id="pn-q" class="p-search-in" placeholder="Search emergencies, hazards, help lines, tools…" autocomplete="off">
<div class="p-search-out" aria-live="polite"></div>
</div>
</div>
</div>
<div class="pnav-panel" id="pn-loc" hidden>
<div class="wrap pn-loc">
<div class="pn-locq"><form class="locq" data-locq role="search" aria-label="Find a location">
<label for="pn-lq">ZIP code, city or county</label>
<div class="locq-row"><input type="search" id="pn-lq" autocomplete="off" placeholder="e.g. 78701 or Austin, TX" maxlength="60"><button class="btn" type="submit">Go</button></div>
<div class="locq-out" aria-live="polite"></div>
</form></div>
<div><label for="pn-state">Or choose a state</label><select id="pn-state" data-state><option value="">Choose…</option></select></div>
<div><button class="btn ghost" type="button" data-geo>Use my location</button></div>
<div><label for="pn-theme">Display</label><select id="pn-theme" data-theme-sel><option value="light">Light</option><option value="dark">Dark</option><option value="contrast">High contrast</option></select></div>
<div><label class="toggle"><input type="checkbox" data-lowbw> Low-bandwidth mode</label></div>
<p class="src pn-note" data-geo-msg>Your location stays in this browser. It is only sent to the National Weather Service and USGS to look up alerts and conditions.</p>
</div>
</div>
<div class="pnav-panel" id="pn-menu" hidden>
<div class="wrap"><ul class="pn-groups">{menu}<li class="pn-group"><ul class="pn-menu"><li><a href="/prepared365/"><b>Dashboard</b><span>Back to “What do you need today?”</span></a></li></ul></li></ul></div>
</div>
</nav>'''


FOOT = '''<footer class="ft">
<div class="wrap">
<p style="margin:0"><a href="/prepared365/">Prepared365 dashboard</a> · <a href="/">Home</a> · <a href="/the-safety-pulse/">Safety Pulse</a> · <a href="/privacypolicy/">Privacy</a> · <a href="/termsofuse/">Terms</a></p>
</div>
</footer>'''


def subnav(sec):
    chips = []
    for s in sec["subs"]:
        if s.get("planned"):
            chips.append(f'<a class="chip planned" href="#{s["a"]}" title="Coming soon">{E(s["t"])} <small>Soon</small></a>')
        else:
            chips.append(f'<a class="chip" href="#{s["a"]}" data-sub="{s["a"]}">{E(s["t"])}</a>')
    return f'<nav class="subnav" aria-label="{E(sec["title"])} topics">{"".join(chips)}</nav>'


def section_page(sec, body):
    return f'''{head(sec["title"] + " | Prepared365 | HR + Safety Congress™", "Prepared365 " + sec["title"] + ": " + sec["desc"], sec["url"])}
<body data-page="{sec["id"]}">
<a class="hsc-skip" href="#main">Skip to main content</a>
{BANNER}
{SITE}
{crumbs([("Prepared365", "/prepared365/"), (sec["title"], sec["url"])])}
{pnav(sec["id"])}
<main id="main">
<section class="ptitle" aria-labelledby="pt-h">
<div class="wrap">
<a class="back" href="/prepared365/">← All topics</a>
<p class="eyebrow">Prepared365</p>
<h1 id="pt-h">{E(sec["title"])}</h1>
<p class="lede">{E(sec["desc"])}</p>
{subnav(sec)}
</div>
</section>
{body}
</main>
{FOOT}
</body>
</html>
'''


ICONS = {
    "prepare": '<path d="M9 3h6v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3zm0 4H7v13h10V7h-2v1H9zm1.6 9.2 4.6-4.6 1.4 1.4-6 6-3.2-3.2 1.4-1.4z"/>',
    "respond": '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
    "local": '<path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/>',
    "get-help": '<path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/>',
    "recover": '<path d="M12 3 2 12h3v8h5v-5h4v5h5v-8h3z"/>',
    "learn": '<path d="M4 4h6a3 3 0 0 1 2 .77A3 3 0 0 1 14 4h6v15h-6a2 2 0 0 0-2 2 2 2 0 0 0-2-2H4zm2 2v11h4a4 4 0 0 1 1 .13V7a1 1 0 0 0-1-1zm12 0h-4a1 1 0 0 0-1 1v10.13A4 4 0 0 1 14 17h4z"/>',
}


def tiles():
    rows = {"primary": [], "secondary": []}
    for s in NAV:
        out = rows["primary" if s.get("tier") == "primary" else "secondary"]
        subs = " · ".join(E(x["t"]) for x in s["subs"] if not x.get("planned"))
        extra = ""
        if s["id"] == "get-help":
            extra = '<span class="t-call"><a href="tel:911">Call 911</a><a href="tel:988">Call or text 988</a></span>'
        icon = ICONS.get(s["id"], "")
        out.append(
            f'<li class="tile t-{s["id"]}">'
            f'<span class="t-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" focusable="false"><g fill="currentColor">{icon}</g></svg></span>'
            f'<h3><a href="{s["url"]}">{E(s["title"])}</a></h3>'
            f'<p class="t-desc">{E(s["desc"])}</p>'
            f'<p class="t-subs">{subs}</p>'
            f'<p class="t-live" data-tile="{s["id"]}"></p>{extra}</li>')
    return ('<ul class="tiles tiles-primary">' + "\n".join(rows["primary"]) + "</ul>"
            '<ul class="tiles tiles-secondary">' + "\n".join(rows["secondary"]) + "</ul>")


def dashboard(body):
    return f'''{head("Prepared365 | HR + Safety Congress™", "Prepared365, powered by HR + Safety Congress™: verified emergency help lines, live National Weather Service alerts, quick reference cards from official sources, and free preparedness tools for workplaces and families.", "/prepared365/")}
<body data-page="dashboard">
<a class="hsc-skip" href="#main">Skip to main content</a>
{BANNER}
{SITE}
{crumbs([("Prepared365", "/prepared365/")])}
{body.replace("<!--PNAV-->", pnav("dashboard")).replace("<!--TILES-->", tiles())}
{FOOT}
</body>
</html>
'''


def planned(sec_id):
    sec = next(s for s in NAV if s["id"] == sec_id)
    items = "".join(f'<li id="{x["a"]}"><b>{E(x["t"])}</b>{E(x.get("d", ""))}</li>' for x in sec["subs"] if x.get("planned"))
    return f'<ul class="planned">{items}</ul>'


def fill(body):
    import re
    return re.sub(r"<!--PLANNED:([\w-]+)-->", lambda m: planned(m.group(1)), body)


MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
SHARE_ICO = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>'


def day_pages():
    """One shareable page per day (Feb 29 included) with its own link-preview image and a square post to download."""
    days = [(m, d) for m, mo in enumerate(C["calendar"]) for d in range(1, len(mo["days"]) + 1)]
    root = OUT / "day"
    for i, (m, d) in enumerate(days):
        mo = C["calendar"][m]; tip = mo["days"][d - 1]
        slug = f"{MON[m]}-{d:02d}"; url = f"/prepared365/day/{slug}/"
        pm, pd = days[i - 1]; nm, nd = days[(i + 1) % len(days)]
        prev = f"{MON[pm]}-{pd:02d}"; nxt = f"{MON[nm]}-{nd:02d}"
        when = f"{mo['m']} {d}"
        title = f"{when}: {tip['t']} | Prepared365"
        img = f"https://hrandsafetycongress.com/prepared365/day/img/{slug}-wide.png"
        body = f'''<section class="ptitle day-hero" aria-labelledby="pt-h">
<div class="wrap">
<a class="back" href="/prepared365/prepare/#tip-{m + 1}-{d}">← 365 Days of Preparedness</a>
<p class="eyebrow">{E(when)} · {E(mo["theme"])}</p>
<h1 id="pt-h" class="day-tip">{E(tip["t"])}</h1>
<p class="day-src">Source: <a href="{E(tip["s"]["u"])}" rel="noopener">{E(tip["s"]["t"])}</a></p>
<div class="day-actions">
<button class="btn" type="button" data-share data-share-title="{E(when)}: preparedness action" data-share-text="{E(tip["t"])}">{SHARE_ICO} Share</button>
<button class="btn ghost" type="button" data-copy-url>Copy link</button>
<a class="btn ghost" href="/prepared365/day/img/{slug}-square.png" download="prepared365-{slug}.png">Download image</a>
</div>
<p class="day-msg" aria-live="polite"></p>
</div>
</section>
<section class="blk day-body">
<div class="wrap day-grid">
<figure class="day-fig"><img src="/prepared365/day/img/{slug}-square.png" width="1080" height="1080" alt="{E(tip["t"])} Source: {E(tip["s"]["t"])}. Prepared365, HR + Safety Congress." loading="lazy"><figcaption>Square image for Instagram, LinkedIn and other posts. Links shared from this page show a wide version automatically.</figcaption></figure>
<div>
<h2>More from {E(mo["m"])}</h2>
<p>{E(mo["m"])}'s theme is <b>{E(mo["theme"])}</b>.</p>
<p><a class="btn ghost" href="/prepared365/prepare/#tip-{m + 1}-{d}">See every day in {E(mo["m"])}</a></p>
<nav class="day-nav" aria-label="Other days"><a href="/prepared365/day/{prev}/" rel="prev">← {E(C["calendar"][pm]["m"])} {pd}</a><a href="/prepared365/day/{nxt}/" rel="next">{E(C["calendar"][nm]["m"])} {nd} →</a></nav>
<p class="src">Prepared365 shares one action a day from official sources. It is general preparedness information, not medical or legal advice. In an emergency, call 911.</p>
<p><a href="/subscribe/">Stay prepared: subscribe for updates</a></p>
</div>
</div>
</section>'''
        page = f'''{head(title, tip["t"] + " Source: " + tip["s"]["t"] + ". One preparedness action a day from Prepared365, powered by HR + Safety Congress™.", url, img, tip["t"] + " Source: " + tip["s"]["t"])}
<body data-page="day">
<a class="hsc-skip" href="#main">Skip to main content</a>
{BANNER}
{SITE}
{crumbs([("Prepared365", "/prepared365/"), ("365 Days of Preparedness", "/prepared365/prepare/#calendar"), (when, url)])}
{pnav("prepare")}
<main id="main">
{body}
</main>
{FOOT}
</body>
</html>
'''
        dd = root / slug; dd.mkdir(parents=True, exist_ok=True)
        (dd / "index.html").write_text(page)
    print(f"built {len(days)} day pages")


def main():
    day_pages()
    by_id = {s["id"]: s for s in NAV}
    for slug in BUILD:
        body = fill((PAGES / f"{slug}.html").read_text())
        if slug == "index":
            (OUT / "index.html").write_text(dashboard(body))
            print("built prepared365/index.html")
        else:
            d = OUT / slug
            d.mkdir(exist_ok=True)
            (d / "index.html").write_text(section_page(by_id[slug], body))
            print(f"built prepared365/{slug}/index.html")


if __name__ == "__main__":
    main()
