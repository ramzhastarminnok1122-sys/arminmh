'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { check, permit, mobile, pick, sha, same } = require('./common');
const { activeLink, verified } = require('./missions');
const { job, order, event } = require('./actions');
const { reasons, missionRef } = require('../shared/mission.mjs');

// One static, self-contained document. A GET, including an SMS preview, can
// neither consume a ticket nor retrieve any job. The fragment is never a URL
// parameter; only the JSON POST below sees it. No account or cookie is issued.
const html = fs.readFileSync(path.join(__dirname,'quick.html'),'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const hash = crypto.createHash('sha256').update(script).digest('base64');
function page(req,res) {
  res.set({
    'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex, nofollow, noarchive', 'X-Emdad-Page':req.path === '/q/' ? 'weak-network' : 'standard',
    'Content-Security-Policy':`default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
  }).type('html').send(html);
}
function locate(d, key, now) {
  const hash = sha(key);
  const matches = r => r.ticket?.hash === hash;
  const row = d.requests.find(matches) || d.orders.find(matches);
  const tech = row && d.technicians.find(t => t.id === row.technicianId);
  check(d.settings.missionSms === true && row && same(row.ticket.hash,hash) && activeLink(row,tech,now) && verified(d,row),
    410, 'این لینک بسته شده یا اعتبار ندارد. آخرین پیامک را باز کنید یا از مدیر لینک تازه بخواهید.');
  return row;
}
function brief(d,row,now) {
  const rescue = !!row.code;
  const out = {
    stage:row.ticket.stage, ref:missionRef(row), rescue,
    title:rescue ? row.problem : row.batteryLabel,
    car:rescue ? [row.vehicle?.brand,row.vehicle?.model,row.vehicle?.year].filter(Boolean).join(' ') : undefined,
    area:rescue ? ({city:'چابهار',outside:'خارج شهر',rimdan:'مرز ریمدان'})[row.deposit.zone]
      : String(row.address).match(/ریمدان|کنارک|منطقه آزاد|چابهار/)?.[0],
    minutes:Math.ceil((row.ticket.expiresAt - now) / 60000)
  };
  if (out.stage === 'offer') {
    out.choices = Object.entries(reasons).map(([key,r]) => [key,r.button]);
    out.busySoon = true;
    return out;
  }
  // Only an accepted job's second ticket can see the contact and address.
  out.phone = mobile(row.phone);
  out.address = rescue ? row.location?.desc : row.address;
  out.memo = rescue ? [row.location?.note,row.serviceDetail,row.declaration].filter(Boolean).join(' · ') : row.note;
  if (rescue) {
    const {lat,lng,approximate} = row.location || {};
    if (!approximate && Number.isFinite(lat) && Number.isFinite(lng)) out.point = {lat,lng};
    out.deposit = row.deposit.amount;
    out.batteries = d.batteries.filter(b => b.active && b.stock !== 'out').map(b => pick(b,['id','brand','model','price']));
  }
  return out;
}
function apply(d, row, body, at) {
  const actor = { role:'tech', id:row.technicianId };
  const id = row.id;
  const {action} = body;
  if (row.ticket.stage === 'offer') {
    const accept = action === 'accept' || action === 'busySoon';
    check(accept || (typeof action === 'string' && Object.hasOwn(reasons,action)));
    if (row.code) job(d,{actor},accept ? {id,action:'advance',status:'enroute'} : {id,action:'decline',reason:action},at);
    else order(d,actor,accept ? {id,action:'startDelivery'} : {id,action:'declineOrder',reason:action},at);
  } else if (row.code) {
    check(action === 'report' && body.arrived === true);
    // Explicit arrival + final report are one commit. If price or stock
    // changed, neither progress nor consumption survives the rejection.
    if (row.status === 'enroute') job(d,{actor},{id,action:'advance',status:'arrived'},at);
    job(d,{actor},{id,action:'report',...pick(body,['price','batteryId'])},at);
  } else {
    check(action === 'deliver');
    order(d,actor,{id,action:'deliver'},at);
  }
  delete row.ticket;
  event(d,actor,'sms:'+action,id,at);
}
function handle({db,now,services},req,res) {
  permit(services.missionReady && req.get('Origin') === services.origin);
  const key = req.body?.ticket;
  check(typeof key === 'string' && /^[a-f0-9]{32}$/.test(key));
  const at = now();
  // Reject bad tickets before the cost of cloning the database. Recheck
  // the live assignment, payment and one-use grant inside the transaction.
  const row = locate(db.read(),key,at);
  if (!Object.hasOwn(req.body,'action')) return res.json({ok:true,job:brief(db.read(),row,at)});
  db.change(d => apply(d,locate(d,key,at),req.body,at));
  res.json({ok:true});
}
module.exports = { page, handle };
