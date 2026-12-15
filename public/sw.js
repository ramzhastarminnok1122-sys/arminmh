/* Emdad Battery Iranian — Zero-Stale Live Network Service Worker (v18.7.5) */
const SW_VERSION = 'v18.7.5';

const OFFLINE_HTML =
  '<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"/>' +
  '<meta name="viewport" content="width=device-width,initial-scale=1"/>' +
  '<title>عدم اتصال به اینترنت | امداد باتری ایرانیان</title>' +
  '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a1226;color:#fff;font-family:Tahoma,sans-serif;text-align:center;padding:24px}' +
  '.box{max-width:420px;background:#111d3a;border:1.5px solid rgba(255,184,0,.45);border-radius:22px;padding:28px 22px}' +
  'h1{font-size:1.25rem;color:#ffd24c;margin:0 0 10px}p{font-size:.92rem;line-height:1.8;color:#cbd5e1;margin:0 0 18px}' +
  'a,button{display:block;width:100%;box-sizing:border-box;padding:13px 18px;border-radius:14px;font-weight:700;font-size:.96rem;text-decoration:none;cursor:pointer;border:none;margin-top:10px}' +
  '.call{background:#ffb800;color:#091534}.retry{background:#1e6bff;color:#fff}</style></head>' +
  '<body><div class="box"><h1>اتصال اینترنت برقرار نیست</h1>' +
  '<p>لطفاً اینترنت همراه یا وای‌فای خود را بررسی کرده و دوباره تلاش کنید، یا همین حالا مستقیم با امداد باتری ایرانیان تماس بگیرید:</p>' +
  '<a class="call" href="tel:09378330096">تماس فوری امداد: ۰۹۳۷ ۸۳۳ ۰۰۹۶</a>' +
  '<button class="retry" onclick="location.reload()">تلاش مجدد و بارگذاری آنلاین</button>' +
  '</div></body></html>';

function purgeAppCaches() {
  if (!self.caches) return Promise.resolve();
  return caches.keys().then((keys) => Promise.all(keys.filter(k => /^(chb-|emdad-)/i.test(k)).map((k) => caches.delete(k))));
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(purgeAppCaches());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    purgeAppCaches().then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
          })
      )
    );
  }
});
