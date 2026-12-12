#!/usr/bin/env python3
"""Prepared365 daily action images (navy). Run: python3 scripts/prepared365/build_day_images.py [jan-01 ...]"""
import json, sys, base64
from playwright.sync_api import sync_playwright
from pathlib import Path
REPO = Path(__file__).resolve().parents[2]
FONTS = (Path(__file__).resolve().parent / 'og-fonts.css').read_text()
C = json.loads((REPO / 'prepared365' / 'content.json').read_text())
LOGO = 'data:image/png;base64,' + base64.b64encode((REPO / 'assets' / 'hrsc-logo.png').read_bytes()).decode()
MON=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
RING='<svg class="ring" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><circle class="r2" cx="50" cy="50" r="46"/><circle class="r1" cx="50" cy="50" r="46"/></svg>'
def doc(m, d, theme, W, H):
    mo=C['calendar'][m]; tip=mo['days'][d-1]
    dark = theme=='navy'; sq = W==H
    bg = '#001257' if dark else '#FFFFFF'; ink = '#FFFFFF' if dark else '#001257'; sub = '#C9D2F2' if dark else '#4A5470'
    tl=len(tip['t'])
    fs = (82 if tl<60 else 70 if tl<90 else 60) if sq else (56 if tl<60 else 48 if tl<90 else 42)
    pad = 80 if sq else 60
    band = 250 if sq else 170
    css=f'''{FONTS}
*{{box-sizing:border-box;margin:0}}html,body{{width:{W}px;height:{H}px;overflow:hidden}}
body{{font-family:'Public Sans',sans-serif;background:{bg};color:{ink};-webkit-font-smoothing:antialiased;position:relative}}
sup{{font-size:.42em;vertical-align:super;line-height:0;margin-left:.06em}}
.main{{position:absolute;left:{pad}px;right:{pad}px;top:0;bottom:{band}px;display:flex;flex-direction:column;justify-content:center}}
.tip{{font-size:{fs}px;line-height:1.12;font-weight:800;letter-spacing:-.02em}}
.src{{margin-top:{24 if sq else 16}px;font-size:{24 if sq else 20}px;color:{sub}}}
.band{{position:absolute;left:0;right:0;bottom:0;height:{band}px;background:#FFFFFF;display:flex;align-items:center;justify-content:space-between;gap:24px;padding:0 {pad}px;{'' if dark else 'border-top:0'}}}
.brand{{display:flex;align-items:center;gap:{26 if sq else 20}px}}
.seal{{width:{128 if sq else 96}px;height:{128 if sq else 96}px;border-radius:50%;display:block;flex:none}}
.wmb .by{{font-size:{15 if sq else 13}px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#001257;margin-bottom:6px}}
.wm{{font-size:{62 if sq else 46}px;font-weight:800;letter-spacing:-.035em;line-height:.95;color:#001257}}
.wm .n{{color:#BD2024;position:relative;display:inline-block;padding:0 .06em 0 .14em}}
.ring{{position:absolute;left:50%;top:50%;width:122%;height:128%;transform:translate(-50%,-50%);overflow:visible}}
.ring circle{{fill:none;stroke:#BD2024;stroke-width:{3 if sq else 2.5};stroke-linecap:round;vector-effect:non-scaling-stroke}}
.ring .r1{{stroke-dasharray:40 210;transform-origin:50% 50%;transform:rotate(200deg)}}
.ring .r2{{stroke-dasharray:2 10;opacity:.4}}
.cta{{text-align:right}}
.cta b{{display:block;font-size:{30 if sq else 24}px;font-weight:800;color:#001257;letter-spacing:-.01em}}
.cta span{{display:block;font-size:{20 if sq else 17}px;font-weight:700;color:#BD2024;margin-top:6px}}
.cta i{{display:block;font-style:normal;font-size:{18 if sq else 15}px;color:#4A5470;margin-top:4px}}
'''
    body=f'''<div class="main"><p class="tip">{tip["t"]}</p><p class="src">Source: {tip["s"]["t"]}</p></div>
<div class="band"><div class="brand"><img class="seal" src="{LOGO}" alt=""><div class="wmb"><p class="by">HR + Safety Congress<sup>TM</sup></p><div class="wm">Prepared<span class="n">365{RING}</span></div></div></div>
<div class="cta"><b>Stay prepared.</b><span>Subscribe today</span><i>hrandsafetycongress.com/subscribe</i></div></div>'''
    return f'<!doctype html><html><head><meta charset="utf-8"><style>{css}</style></head><body>{body}</body></html>'
def main():
    """Render a square post (1080x1080) and a link preview (1200x630) for every day, Feb 29 included."""
    import io
    from PIL import Image
    out = REPO / 'prepared365' / 'day' / 'img'
    out.mkdir(parents=True, exist_ok=True)
    only = sys.argv[1:]
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page()
        for m, mo in enumerate(C['calendar']):
            for d in range(1, len(mo['days']) + 1):
                slug = f"{MON[m]}-{d:02d}"
                if only and slug not in only: continue
                for W, H, k in [(1200, 630, 'wide'), (1080, 1080, 'square')]:
                    pg.set_viewport_size({'width': W, 'height': H}); pg.set_content(doc(m, d, 'navy', W, H)); pg.wait_for_timeout(60)
                    im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB').quantize(128, method=Image.Quantize.MEDIANCUT)
                    im.save(out / f"{slug}-{k}.png", optimize=True)
                print(slug)
        b.close()

if __name__ == '__main__':
    main()
