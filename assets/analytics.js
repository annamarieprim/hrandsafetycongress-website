/* HR + Safety Congress visitor counts.
   Privacy-friendly: no cookies, no personal data, no cookie banner needed.
   To turn counting on, paste ONE of these and push:
     CF_TOKEN  - Cloudflare Web Analytics site token (free)
     GC_CODE   - GoatCounter site code, e.g. "hrsc" for hrsc.goatcounter.com
   Counting only runs on the live domain, never in previews or on localhost. */
(function () {
  var CF_TOKEN = '';
  var GC_CODE = '';
  if (!/(^|\.)hrandsafetycongress\.com$/.test(location.hostname)) return;
  function add(src, attrs) {
    var s = document.createElement('script'); s.defer = true; s.src = src;
    for (var k in attrs) s.setAttribute(k, attrs[k]);
    document.head.appendChild(s);
  }
  if (CF_TOKEN) add('https://static.cloudflareinsights.com/beacon.min.js', { 'data-cf-beacon': JSON.stringify({ token: CF_TOKEN }) });
  else if (GC_CODE) add('https://gc.zgo.at/count.js', { 'data-goatcounter': 'https://' + GC_CODE + '.goatcounter.com/count' });
})();
