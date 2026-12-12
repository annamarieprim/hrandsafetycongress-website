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
