/* Emdad Battery Iranian 18.8.0 — never cache orders, links, API or gateway traffic. */
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    if (self.caches) {
      const old = (await caches.keys()).filter(k => /^(chb-|emdad-)/i.test(k));
      await Promise.all(old.map(k => caches.delete(k)));
    }
    await self.clients.claim();
  })());
});

// A cold offline launch needs no network or Cache Storage. Only retry this
// top-level navigation, never an API, bank callback, or an interrupted POST.
function offline() {
  const nonce = crypto.randomUUID();
  const page = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#081630"><title>امداد باتری ایرانیان</title><link rel="icon" href="data:,">
<style>
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;box-sizing:border-box;background:radial-gradient(ellipse at 50% 28%,#133770,#081630 65%);text-align:center;color:white;font:16px/1.9 Tahoma,Arial,sans-serif;padding:24px}
main{width:100%;max-width:328px}small{color:#ffcd38;font-weight:bold}svg{display:block;margin:0 auto 18px}h1{font-size:1.25rem;margin:10px 0}p{color:#ccdaee;margin:8px 0 25px}
a,button{display:block;box-sizing:border-box;width:100%;padding:12px;background:#ffcb36;border:0;text-decoration:none;border-radius:15px;font:inherit;font-weight:bold;color:#081630;cursor:pointer}button{background:#ffffff0d;color:white;border:1px solid #597197;margin-top:12px}
</style></head><body><main>
<svg viewBox="0 0 100 100" width="90" height="90" aria-hidden="true" fill="none" stroke="#ffcd38" stroke-width="6" stroke-linecap="round"><circle cx="50" cy="50" r="46" fill="#ffffff0a" stroke="#96bcff44" stroke-width="2"/><path d="M19 41q6-5 12-7m11-4q19-4 39 11M29 55q8-7 14-7m15-1q7 2 13 8M42 67q8-6 16 0M50 77h0M23 21l55 58"/></svg>
<small>امداد باتری ایرانیان</small><h1>ارتباط با مرکز برقرار نیست</h1>
<p>اینترنت را بررسی کنید. برای امداد فوری، بدون اینترنت هم می‌توانید تماس بگیرید.</p>
<a href="tel:09378330096">تماس فوری · ۰۹۳۷۸۳۳۰۰۹۶</a><button>تلاش دوباره</button></main>
<script nonce="${nonce}">function retry(){location.reload()}document.querySelector('button').addEventListener('click',retry);window.addEventListener('online',retry);</script></body></html>`;
  return new Response(page, {headers:{
    'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer',
    'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; frame-ancestors 'none'`
  }});
}
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !['/','/index.html','/app/','/app','/t','/t/'].includes(url.pathname)) return;
  event.respondWith((async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(),15000);
    try {
      const response = await fetch(req, {cache:'no-store', signal:controller.signal});
      return response.status >= 500 ? offline() : response;
    } catch { return offline(); }
    finally { clearTimeout(timeout); }
  })());
});
