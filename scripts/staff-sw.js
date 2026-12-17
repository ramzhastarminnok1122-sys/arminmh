'use strict';
const CACHE='emdad-staff-shell-v1';
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  const response=await fetch('/staff/',{cache:'reload'});
  if(!response.ok) throw Error('staff shell unavailable');
  await cache.put('/staff/',response);
  const html=await response.clone().text();
  const assets=[...html.matchAll(/(?:src|href)="(\/assets\/[^"?#]+(?:\?[^\"]*)?)"/g)].map(x=>x[1]);
  await Promise.allSettled(assets.map(url=>cache.add(url)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('emdad-staff-')&&key!==CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')) return;
  if(url.pathname==='/staff/'||url.pathname==='/staff') {
    event.respondWith(fetch(req).then(response=>{if(response.ok)caches.open(CACHE).then(cache=>cache.put('/staff/',response.clone()));return response;}).catch(async()=>await caches.match('/staff/')));
    return;
  }
  if(url.pathname.startsWith('/assets/')) event.respondWith((async()=>{
    const cache=await caches.open(CACHE),cached=await cache.match(req);
    if(cached) return cached;
    const response=await fetch(req);
    if(response.ok) await cache.put(req,response.clone());
    return response;
  })());
});
