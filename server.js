'use strict';
const express = require('express');
const path = require('node:path');
const { openStorage } = require('./backend/storage');
const { Problem, check, permit, createLimiter, same } = require('./backend/common');
const { deploymentSettings } = require('./backend/setup');
const { providers } = require('./backend/providers');
const { alerts } = require('./backend/alerts');
const quick = require('./backend/quick');
const { sessions } = require('./backend/sessions');
const { project } = require('./backend/visibility');
const { createRecord } = require('./backend/records');
const { quoteRescue } = require('./backend/deposits');
const { applyAction } = require('./backend/actions');
const { createGateway } = require('./backend/gateway');
const { checkProfanity } = require('./backend/reviews');
const { version } = require('./package.json');

const wrap = fn => (req, res, next) => Promise.resolve(fn(req,res)).catch(next);
function createApp({ dir = path.join(__dirname,'data'), env = process.env, transport, now = Date.now } = {}) {
  const app = express();
  const { settings, directStaff } = deploymentSettings(env);
  const services = providers(settings, transport);
  const limit = createLimiter(now);
  const notificationHook = alerts({env: settings, services, limit, now});
  const db = openStorage(dir, settings.REQUIRE_EXISTING_DATA === 'true', notificationHook);
  notificationHook.start(db.read,db.change);
  app.locals.runScheduled=notificationHook.runDue;
  app.locals.stopScheduled=notificationHook.stop;
  const auth = sessions({ db, env: settings, services, limit, now, directStaff });
  const ctx = { db, auth, services, now };
  const gateway = createGateway(ctx);
  const snapshot = req => ({ ok:true, csrf:req.session.csrf, state:project(db.read(),req.session,services,directStaff) });
  app.disable('x-powered-by');
  app.disable('etag');
  app.set('trust proxy', 1);
  app.use((req,res,next) => {
    res.set({ 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer',
      'Permissions-Policy':'camera=(), microphone=(), geolocation=(self)',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; media-src 'self' https: blob:; connect-src 'self'" });
    if (services.origin) {
      res.set('Content-Security-Policy', res.get('Content-Security-Policy') + "; frame-ancestors 'none'");
    }
    if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  app.use('/api',(req,res,next) => {
    res.set('Cache-Control','private, no-store');
    res.set('X-Robots-Tag','noindex');
    next();
  });
  app.get('/api/health', (req,res) => res.json({ ok:true, app:'emdad-battery',version }));
  app.get('/api/catalog', (req,res) => res.json({ ok:true, batteries:db.read().batteries }));
  app.get('/api/client-info', (req,res) => res.json({ ok:true, vpnLikely:false }));
  app.get('/api/map-tile/:z/:x/:y', wrap(async (req,res) => {
    limit('tile:'+req.ip, 600, 60000);
    const { z,x,y } = req.params;
    check(/^\d{1,2}$/.test(z) && +z <= 19 && /^\d+$/.test(x) && /^\d+(?:\.png)?$/.test(y) && +x < 2**z && parseInt(y,10) < 2**z);
    const up = await fetch(`https://tile.openstreetmap.org/${+z}/${+x}/${parseInt(y,10)}.png`, {
      headers: { 'User-Agent': 'Emdad-Battery/'+version }, signal:AbortSignal.timeout(6000)
    });
    check(up.ok && up.headers.get('content-type')?.startsWith('image/png'),502,'نقشه در دسترس نیست.');
    res.set('Cache-Control','public, max-age=604800').type('png').send(Buffer.from(await up.arrayBuffer()));
  }));
  app.get('/api/reverse-geocode', wrap(async (req,res) => {
    limit('geo:'+req.ip, 40, 60000);
    const lat = Number(req.query.lat), lng = Number(req.query.lng);
    check(Math.abs(lat) <= 90 && Math.abs(lng) <= 180);
    const up = await fetch('https://nominatim.openstreetmap.org/reverse?' + new URLSearchParams({
      lat: lat.toFixed(5), lon: lng.toFixed(5), format:'jsonv2', addressdetails:'1', zoom:18, 'accept-language':'fa'
    }), { signal:AbortSignal.timeout(5000), headers:{ 'User-Agent': 'Emdad-Battery/'+version }});
    check(up.ok,502,'نشانی در دسترس نیست.');
    const result=await up.json(), a=result.address||{};
    const street=a.road||a.pedestrian||a.residential||a.path||a.footway||'';
    const area=a.neighbourhood||a.quarter||a.suburb||a.city_district||'';
    const poi=result.name||result.namedetails?.name||'';
    const local=[street,area,poi].filter((v,i,x)=>v&&x.indexOf(v)===i).join('، ');
    // Never invent a cross street or landmark. If the geocoder lacks local
    // features, return its name for the user to supplement manually.
    res.json({ ok:true, display_name:local||result.display_name||'' });
  }));
  app.get('/api/zibal/return/:nonce', wrap(async (req,res) => {
    limit('callback:'+req.ip, 60, 60000);
    await gateway.callback(req,res);
  }));
  // There is intentionally no whole-database read or write protocol, even for administrators.
  app.all(['/api/db','/api/sms'], (req,res) => res.status(410).json({ ok:false, error:'نسخهٔ مرورگر قدیمی است؛ صفحه را تازه کنید.' }));
  app.use('/api', (req,res,next) => {
    if (req.method !== 'GET') {
      permit(req.method === 'POST' && !['cross-site', 'same-site'].includes(req.get('Sec-Fetch-Site')));
      const origin = req.get('Origin');
      if (origin) permit(origin === (services.origin || `${req.protocol}://${req.get('host')}`));
      limit('write:'+req.ip, 150, 60000);
    }
    next();
  });
  app.get(['/t/','/q/'], quick.page);
  app.all(/^\/app(?:\/|$)/, (req,res) => res.sendStatus(404));
  // Capability-only endpoint. Never authorize via a web or app session.
  app.post('/api/mission', (req,res,next) => {
    limit('mission:' + req.ip, 45, 60000);
    check(req.is('application/json'), 415);
    next();
  }, express.json({ limit:'6kb' }), (req,res) => quick.handle(ctx,req,res));
  // Check the session and CSRF before accepting a body. Only admin image edits need the larger limit.
  const small = express.json({ limit: '48kb' });
  const media = express.json({ limit: '5mb' });
  app.use('/api', auth.identify, (req,res,next) => {
    const parse = req.session?.actor.role === 'admin' && req.path === '/actions' ? media : small;
    parse(req,res,next);
  }, (req,res,next) => {
    if (req.method === 'POST') check(req.body && typeof req.body === 'object' && !Array.isArray(req.body), 415);
    next();
  });
  app.get('/api/state',(req,res) => {
    if (req.get('X-Emdad-Revision') === String(db.read().__rev) && same(req.get('X-Emdad-CSRF'),req.session.csrf)) {
      return res.json({ ok:true, unchanged:true });
    }
    res.json(snapshot(req));
  });
  app.post('/api/auth/start',wrap(async (req,res) => res.json({ ok:true, ...await auth.send(req) })));
  app.post('/api/auth/password',wrap(async (req,res) => {
    await auth.passwordLogin(req,res);
    res.json(snapshot(req));
  }));
  app.post('/api/auth/confirm',(req,res) => { auth.confirm(req,res); res.json(snapshot(req)); });
  app.post('/api/auth/logout',(req,res) => { auth.issue(req,res); res.json(snapshot(req)); });
  app.post('/api/rescue-quote', wrap(async (req,res) => {
    limit('rescue-quote:'+req.session.key, 24, 60000);
    res.json({ ok:true, quote:await quoteRescue(ctx,req) });
  }));
  app.post('/api/customer-record',(req,res) => {
    limit('record:'+req.ip, 20, 60000);
    if (req.body.kind === 'review') {
      const result = checkProfanity(req.body.record?.text);
      check(result.clean,400,result.reason);
    }
    const record = db.change(d => createRecord(d, req.session, req.body, now()));
    res.json({ ...snapshot(req), record });
  });
  app.post('/api/actions',wrap(async (req,res) => {
    await applyAction(ctx,req);
    res.json(snapshot(req));
  }));
  for (const [route, apply] of [['request', gateway.initiate],['verify',gateway.recheck]]) {
    app.post('/api/zibal/'+route,wrap(async (req,res) => {
      limit('gateway:'+req.ip, 30, 60000);
      const data = await apply(req);
      permit(auth.current(req) === req.session);
      res.json({ ...snapshot(req), data });
    }));
  }
  app.use('/api',(req,res) => res.status(404).json({ok:false,error:'مسیر پیدا نشد.'}));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof Problem) return res.status(err.status).json({ ok:false,error:err.message,code:err.code,...err.extra });
    const bad = ['entity.too.large','entity.parse.failed'].includes(err.type);
    if (!bad) console.error('Server error', err.name, err.code || ''); // never log OTP, request, callback or credentials
    res.status(bad ? err.status : 500).json({ ok:false, error:bad ? 'حجم یا ساختار دادهٔ ارسال‌شده معتبر نیست.' : 'پاسخ قطعی دریافت نشد. دوباره بررسی کنید.' });
  });
  const dist = path.join(__dirname,'dist');
  app.get('/staff/manifest.webmanifest',(req,res)=>res.set('Cache-Control','no-cache').sendFile(path.join(__dirname,'scripts/staff.webmanifest')));
  app.get('/staff/sw.js',(req,res)=>res.set({'Cache-Control':'no-cache','Service-Worker-Allowed':'/staff/'}).type('application/javascript').sendFile(path.join(__dirname,'scripts/staff-sw.js')));
  app.get('/staff/',(req,res)=>res.set('Cache-Control','no-store').sendFile(path.join(dist,'index.html')));
  app.use(express.static(dist, { dotfiles:'deny', setHeaders(res,file) {
    res.set('Cache-Control', /-[\w-]{8,}\.(js|css|woff2)$/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache');
  }}));
  app.get('*',(req,res) => {
    if (req.path.startsWith('/assets/') || req.path.includes('.')) return res.sendStatus(404);
    res.set('Cache-Control','no-store').sendFile(path.join(dist,'index.html'));
  });
  return app;
}
if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port,'0.0.0.0',() => console.log(`Emdad Battery ${version} on ${port}`));
}
module.exports = { createApp };
