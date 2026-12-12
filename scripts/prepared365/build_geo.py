#!/usr/bin/env python3
"""Build Prepared365 location lookup files from the U.S. Census Gazetteer.

The Census Gazetteer files are public domain (U.S. Census Bureau). This script
downloads the ZCTA (ZIP Code Tabulation Area), place and county files and writes:

  prepared365/geo/zip/NN.json     ZIP -> [lat, lon, state]   (sharded by first 2 digits)
  prepared365/geo/place/X.json    [name, state, lat, lon, kind]  (sharded by first letter)
  prepared365/geo/meta.json       source, vintage, build time, counts

Only centroid coordinates are stored. Nothing about visitors is collected.
Standard library only. Runs in GitHub Actions (prepared365-geo.yml).
"""
import io, json, re, sys, urllib.request, zipfile
from datetime import datetime, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "prepared365" / "geo"
BASE = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/{y}_Gazetteer/{y}_Gaz_{k}_national.zip"
UA = "Prepared365 geo build (hrandsafetycongress.com)"
STATES = set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI".split())
SUFFIX = re.compile(r"\s+(city and borough|consolidated government.*|metropolitan government.*|unified government.*|city|town|village|borough|CDP|municipality|comunidad|zona urbana|urban county|plantation|corporation)$", re.I)


def fetch(kind):
    year = datetime.now(timezone.utc).year
    for y in range(year, year - 4, -1):
        url = BASE.format(y=y, k=kind)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            data = urllib.request.urlopen(req, timeout=120).read()
            z = zipfile.ZipFile(io.BytesIO(data))
            name = [n for n in z.namelist() if n.endswith(".txt")][0]
            text = z.read(name).decode("utf-8", "replace")
            print(f"{kind}: {url}")
            return y, url, text
        except Exception as e:
            print(f"{kind}: {y} not available ({type(e).__name__})")
    raise SystemExit(f"Could not download Gazetteer {kind}")


def col(r, *names):
    """Find a column whatever its exact case or suffix (the Census renames them now and then)."""
    for n in names:
        for k in r:
            if k.upper() == n:
                return r[k]
    for n in names:
        for k in r:
            if k.upper().startswith(n):
                return r[k]
    raise KeyError(f"{names} not in {list(r)}")


def rows(text):
    lines = text.splitlines()
    sep = "|" if lines[0].count("|") > lines[0].count("\t") else "\t"
    head = [h.strip().lstrip("\ufeff") for h in lines[0].split(sep)]
    print("  columns:", head)
    for ln in lines[1:]:
        if ln.strip():
            yield dict(zip(head, [c.strip() for c in ln.split(sep)]))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    meta = {"source": "U.S. Census Bureau Gazetteer Files (public domain)", "built": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "files": {}}

    # ZIP codes (ZCTAs). State comes from the first place match is not available here,
    # so the browser asks NWS /points for the state.
    y, url, text = fetch("zcta")
    shards = {}
    for r in rows(text):
        z = col(r, "GEOID")
        if len(z) != 5:
            continue
        shards.setdefault(z[:2], {})[z] = [round(float(col(r, "INTPTLAT", "LAT")), 4), round(float(col(r, "INTPTLONG", "INTPTLON", "LON")), 4)]
    (OUT / "zip").mkdir(exist_ok=True)
    for k, v in shards.items():
        (OUT / "zip" / f"{k}.json").write_text(json.dumps(v, separators=(",", ":")))
    meta["files"]["zcta"] = {"vintage": y, "url": url, "count": sum(len(v) for v in shards.values())}

    places = {}
    def add(name, st, lat, lon, kind):
        if st not in STATES or not name:
            return
        key = name[0].lower()
        key = key if key.isalpha() and key.isascii() else "0"
        places.setdefault(key, []).append([name, st, round(float(lat), 4), round(float(lon), 4), kind])

    y, url, text = fetch("place")
    n = 0
    for r in rows(text):
        raw = col(r, "NAME")
        name = SUFFIX.sub("", raw).strip()
        kind = "cdp" if raw.endswith(" CDP") else "place"
        add(name, col(r, "USPS", "STATE"), col(r, "INTPTLAT", "LAT"), col(r, "INTPTLONG", "INTPTLON", "LON"), kind); n += 1
    meta["files"]["place"] = {"vintage": y, "url": url, "count": n}

    y, url, text = fetch("counties")
    n = 0
    for r in rows(text):
        add(col(r, "NAME"), col(r, "USPS", "STATE"), col(r, "INTPTLAT", "LAT"), col(r, "INTPTLONG", "INTPTLON", "LON"), "county"); n += 1
    meta["files"]["counties"] = {"vintage": y, "url": url, "count": n}

    (OUT / "place").mkdir(exist_ok=True)
    order = {"place": 0, "county": 1, "cdp": 2}
    for k, v in places.items():
        v.sort(key=lambda p: (p[0].lower(), order[p[4]], p[1]))
        (OUT / "place" / f"{k}.json").write_text(json.dumps(v, separators=(",", ":"), ensure_ascii=False))
    (OUT / "meta.json").write_text(json.dumps(meta, indent=1))
    print(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
