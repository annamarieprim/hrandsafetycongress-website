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

## Workplace Intelligence Center (`/intelligence/`)

- Page: `intelligence/index.html`, `intel.css`, `intel.js`, `us-states.json` (map shapes).
  Not linked from the site menu yet.
- Data: `intelligence/data/*.json`, refreshed daily by `.github/workflows/intelligence-data.yml`
  running `scripts/intel/fetch.py` (Python standard library only). Run it any time from
  GitHub → Actions → "Workplace Intelligence data refresh" → Run workflow.
- Every file carries its source, reporting period, finality, last successful refresh and last
  attempt. A failed source keeps its last good data and is flagged on the page.
- Live weather alerts are fetched by the visitor's browser from api.weather.gov.
- Optional secret: `BLS_API_KEY` (free) raises BLS limits. Nothing else needs a key.
