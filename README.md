# hrandsafetycongress.com

Static website for HR + Safety Congress™. Plain HTML, no build step.

- Pages live in folders (`/renew/index.html` → hrandsafetycongress.com/renew).
- Images and the recap video are in `/assets`.
- Signup forms post to the HR + Safety Congress Mailchimp audience.

Hosting: connect this repository to Netlify or Cloudflare Pages with no build command and the publish directory set to the repository root.

## Visitor counts

`/assets/analytics.js` is loaded on every page. It only counts on the live domain and
uses no cookies. To turn it on, paste a Cloudflare Web Analytics token into `CF_TOKEN`
(or a GoatCounter code into `GC_CODE`) and push.

## Old addresses

GitHub Pages ignores `_redirects`, so the old addresses (`/sponsortiers`, `/terms`,
`/privacy`, `/registration`, ...) each have a small forwarding page in their own folder.

## The Safety Pulse™ (`/the-safety-pulse/`)

- Page: `the-safety-pulse/index.html`, `intel.css`, `intel.js`, `us-states.json` (map shapes).
  Not linked from the site menu yet. The old address /intelligence/ forwards here.
- Data: `the-safety-pulse/data/*.json`, refreshed daily by `.github/workflows/safety-pulse-data.yml`
  running `scripts/safety-pulse/fetch.py` (Python standard library only). Run it any time from
  GitHub → Actions → "The Safety Pulse data refresh" → Run workflow.
- Every file carries its source, reporting period, finality, last successful refresh and last
  attempt. A failed source keeps its last good data and is flagged on the page.
- Live weather alerts are fetched by the visitor's browser from api.weather.gov.
- Optional secret: `BLS_API_KEY` (free) raises BLS limits. Nothing else needs a key.

## Prepared365

`/prepared365/` is a standalone preparedness page (working name, pending trademark clearance). It runs entirely in the browser:

- Live alerts from the National Weather Service API (`api.weather.gov`), forecasts by location, and earthquakes from the USGS GeoJSON feed. No keys.
- Help lines, quick cards, hazard links, the kit list and the monthly calendar live in `prepared365/content.json`. Each item cites an official source. Review it every quarter and update `verified` and `reviewBy`.
- Kit, checklists and contact sheet are saved only in the visitor's browser (localStorage).
- `.github/workflows/prepared365-links.yml` checks every external link weekly (Mondays) and whenever `content.json` changes, and saves results to `prepared365/_links.json`. A broken link fails the run so GitHub notifies you.
- Printing: any button with `data-p365-print` prints one card on its own (Letter size, white, with Prepared365 branding, sources and dates). It prints the closest element marked `data-print-card`, or the element named in the attribute, e.g. `data-p365-print="#p-kit"`. Add `data-p365-print-title` for a heading, and `.noprint` to leave something out.
- QR codes use the vendored `qrcode.js` (qrcode-generator 1.4.4, MIT).
