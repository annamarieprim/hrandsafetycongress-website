#!/usr/bin/env python3
"""Weekly link check for Prepared365.

Reads every external link in prepared365/content.json and every Prepared365 page,
requests each one, and writes prepared365/_links.json with the result.
Exits non-zero when a link is broken, so GitHub flags the run.
Standard library only. No keys.
"""
import json, re, sys, time, urllib.request, urllib.error, ssl
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "prepared365"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 Prepared365-linkcheck"

def collect():
    urls = set()
    def walk(o):
        if isinstance(o, dict):
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
        elif isinstance(o, str) and o.startswith("http"): urls.add(o)
    walk(json.loads((ROOT / "content.json").read_text()))
    for page in ROOT.glob("**/index.html"):
        for u in re.findall(r'href="(https?://[^"]+)"', page.read_text()):
            urls.add(u.replace("&amp;", "&"))
    return sorted(u for u in urls if "fonts.g" not in u and "hrandsafetycongress.com" not in u)

def check(url):
    ctx = ssl.create_default_context()
    last = None
    for method in ("HEAD", "GET"):
        for attempt in range(2):
            try:
                req = urllib.request.Request(url, method=method, headers={"User-Agent": UA, "Accept": "text/html,*/*"})
                with urllib.request.urlopen(req, timeout=25, context=ctx) as r:
                    return {"url": url, "status": r.status, "final": r.geturl(), "result": "ok"}
            except urllib.error.HTTPError as e:
                last = e.code
                if e.code in (404, 410): break
            except urllib.error.URLError as e:
                last = "URLError: " + str(getattr(e, "reason", e))[:80]
            except Exception as e:
                last = type(e).__name__ + ": " + str(e)[:80]
            time.sleep(2)
    text = str(last).lower()
    if last in (401, 403, 405, 406, 429, 503) or any(w in text for w in ("timed out", "timeout", "reset", "refused", "ssl", "certificate", "remotedisconnected")):
        res = "blocked"   # bot protection or the site refusing automated checks; check by hand
    else:
        res = "broken"
    return {"url": url, "status": last, "result": res}

def main():
    urls = collect()
    with ThreadPoolExecutor(8) as ex:
        results = list(ex.map(check, urls))
    broken = [r for r in results if r["result"] == "broken"]
    blocked = [r for r in results if r["result"] == "blocked"]
    out = {"checked": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "total": len(results),
           "ok": len(results) - len(broken) - len(blocked), "blocked": len(blocked), "broken": len(broken), "results": results}
    (ROOT / "_links.json").write_text(json.dumps(out, indent=1))
    print(f"{out['ok']} ok, {len(blocked)} could not be checked automatically, {len(broken)} broken")
    for r in blocked: print("  CHECK BY HAND", r["status"], r["url"])
    for r in broken: print("  BROKEN", r["status"], r["url"])
    return 1 if broken else 0

if __name__ == "__main__":
    sys.exit(main())
