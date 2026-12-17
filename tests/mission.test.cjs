// The only transport is the local fixture. No live SMS, URL, customer or payment.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { harness, phones, order, rescue, origin, secret } = require('./harness.cjs');

const minute = 60000;
const jobs = h => h.notices.filter(n => n.template === 'emdad-job');
const finish = h => h.notices.filter(n => n.template === 'emdad-finish');
const posted = h => h.notices.filter(n => ['emdad-moving','emdad-reassign'].includes(n.template));
async function setup(t,workers = 1,options) {
  const h = harness(t,options);
  const a = await h.client();
  await a.login('admin');
  await a.act('settings',{patch:{missionSms:true}});
  const tech = workers ? await h.technician(a) : null;
  const other = workers > 1 ? await h.technician(a,'otherTech') : null;
  const c = await h.client();
  await c.login();
  return {h,a,c,tech,other};
}
async function call(h, ticket, params = {}, status = 200, headers = {}) {
  const res = await h.raw('/api/mission', {method:'POST',headers:{origin,...headers},payload:{ticket,...params}});
  assert.equal(res.statusCode,status, res.json().error || 'mission');
  assert.match(res.headers['cache-control'], /no-store/);
  assert.equal(res.headers['set-cookie'],undefined);
  assert.ok(!res.body.includes(ticket));
  return res.json().job;
}
async function pay(h,c,r) {
  const {trackId} = r.code ? await c.pay('deposit',r.code,r.deposit.amount) : await c.pay('order',r.id,r.price);
  await h.callback(trackId);
  return trackId;
}
const accept = {action:'accept'};
const deliver = {action:'deliver'};
const invoice = {action:'report',arrived:true,price:770000,batteryId:null};
async function finishSms(h) { h.advance(5*minute); await h.runScheduled(); await new Promise(resolve=>setImmediate(resolve)); }

test('only matching paid receipts notify; SMS previews, waived, unpaid, cancelled and browser-supplied flags have no effect', async t=>{
  const {h,a,tech,c} = await setup(t,1,{alerts:true});
  assert.deepEqual(a.state.configured.patterns.map(p=>p.name),['emdad-job','emdad-finish','emdad-moving','emdad-reassign','emdad-balance']);
  for (const pattern of a.state.configured.patterns.filter(p=>['emdad-job','emdad-finish'].includes(p.name))) {
    assert.match(pattern.text,/پنل امدادگر/);
    assert.doesNotMatch(pattern.text,/https?:|\/t\/|\/q\//);
  }
  const weak = await h.raw('/q/');
  assert.equal(weak.headers['x-emdad-page'],'weak-network');
  assert.equal(weak.statusCode,200);
  assert.equal(c.state.configured,undefined);
  assert.equal(c.state.settings.missionSms,undefined);
  const html = await h.raw('/t/');
  assert.match(html.headers['cache-control'],/no-store/);
  assert.equal(html.headers['set-cookie'],undefined);
  assert.match(html.headers['x-robots-tag'],/noindex/);
  assert.equal(html.headers['referrer-policy'],'no-referrer');
  assert.ok(html.rawPayload.length < 14000);
  assert.doesNotMatch(html.body,/script src|innerHTML|localStorage|sessionStorage|\/api\/state|\/assets\//);
  const script = html.body.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(html.headers['content-security-policy'].includes('sha256-'+crypto.createHash('sha256').update(script).digest('base64')));
  assert.equal((await h.raw('/api/mission')).statusCode,404);
  await c.act('settings',{patch:{missionSms:true}},403);
  const r = await c.request({...rescue(),deposit:{paid:true,status:'approved',ref:'987'},reply:accept,ticket:{hash:secret()}});
  await a.act('assign',{id:r.id,techId:tech.state.viewer.id});
  await a.act('resendMission',{list:'requests',id:r.id},409);
  await a.act('waive',{id:r.id,reason:'آزمایشی'});
  await tech.act('advance',{id:r.id,status:'enroute'});
  await a.act('resendMission',{list:'requests',id:r.id},409);
  const o = await c.record('order',{...order(),paid:true,technicianId:tech.state.viewer.id});
  const {trackId} = await c.pay('order',o.id,o.price);
  h.transactions.get(trackId).mode = 'cancel';
  await h.callback(trackId,'1');
  assert.equal(h.notices.length,0);
  const pending = await c.request();
  const tx = await c.pay('deposit',pending.code,pending.deposit.amount);
  h.transactions.get(tx.trackId).amount++;
  await h.callback(tx.trackId,'1');
  assert.equal(h.notices.length,0);
  await c.act('resendMission',{list:'requests',id:r.id},403);
  await call(h,secret(),{},400);
  await call(h,'e'.repeat(32),{},410);
  assert.equal(h.db().requests.some(r=>r.ticket || r.reply),false);
});

test('independent one-use rescue SMS, single acceptance under contention, private follow-up, atomic arrival + service bill + deduction', async t=>{
  const {h,c,a,tech} = await setup(t);
  const first = await c.request(), second = await c.request();
  const track = await pay(h,c,first);
  await Promise.all([h.callback(track),h.callback(track),pay(h,c,second)]);
  const [offer,another] = jobs(h);
  assert.equal(jobs(h).length,2);
  assert.notEqual(offer.token,another.token);
  assert.equal(offer.token2,first.code.replace('-',''));
  assert.match(offer.token,/^[0-9a-f]{32}$/);
  assert.equal(offer.receptor,phones.tech);
  assert.ok(!JSON.stringify(offer).includes(phones.customer));
  const ticket = offer.token;
  const row = () => h.db().requests.find(r=>r.id===first.id);
  const stored = row().ticket;
  assert.equal(stored.hash,crypto.createHash('sha256').update(ticket).digest('hex'));
  assert.equal(stored.expiresAt-stored.issuedAt,30*minute);
  assert.ok(!fs.readFileSync(h.file,'utf8').includes(ticket));
  await Promise.all([a.refresh(),c.refresh(),tech.refresh()]);
  for (const who of [a,c,tech]) {
    const state = JSON.stringify(who.state);
    for (const key of [ticket,stored.hash,stored.binding]) assert.ok(!state.includes(key));
  }
  assert.equal(c.state.requests[0].linkInfo,undefined);
  assert.equal(a.state.requests[0].linkInfo.stage,'offer');
  await call(h,ticket,accept,403,{origin:'https://other.test'});
  await call(h,ticket,accept,403,{'sec-fetch-site':'cross-site'});
  await call(h,ticket,invoice,400);
  await call(h,ticket,{action:'__proto__'},400);
  const before = await call(h,ticket);
  assert.equal(before.stage,'offer');
  assert.equal(before.choices.length,4);
  assert.equal(before.busySoon,true);
  assert.equal(before.address,undefined);
  assert.equal(before.phone,undefined);
  assert.deepEqual(await call(h,ticket),before);
  const send = () => h.raw('/api/mission',{method:'POST',headers:{origin},payload:{ticket,...accept,id:second.id,phone:phones.second,technicianId:secret()}});
  assert.deepEqual((await Promise.all([send(),send()])).map(r=>r.statusCode).sort(),[200,410]);
  assert.equal(row().status,'enroute');
  assert.equal(row().reply.code,'accept');
  assert.equal(posted(h).length,1);
  assert.deepEqual(posted(h)[0],{receptor:phones.customer,token:offer.token2,template:'emdad-moving'});
  assert.equal(finish(h).length,0);
  await finishSms(h);
  assert.equal(finish(h).length,1);
  const end = finish(h)[0].token;
  assert.notEqual(end,ticket);
  await call(h,ticket,{},410);
  await call(h,end,accept,400);
  await call(h,end,deliver,400);
  const view = await call(h,end);
  assert.equal(view.stage,'finish');
  assert.equal(view.phone,phones.customer);
  assert.equal(view.address,rescue().location.desc);
  assert.equal(view.deposit,500000);
  assert.equal(view.batteries.length,12);
  assert.equal(view.minutes,720);
  await call(h,end,{...invoice,arrived:false},400);
  await call(h,end,{...invoice,price:-1},400);
  await call(h,end,{...invoice,batteryId:'bt-azar-50'},409);
  assert.equal(row().arrivedAt,undefined);
  assert.ok(!row().report);
  await call(h,end,{...invoice,amount:1,invoicePaid:true,deposit:0});
  assert.equal(row().status,'done');
  assert.equal(row().report.price,770000);
  assert.equal(Object.hasOwn(row().report,'oldState'),false);
  assert.equal(Object.hasOwn(row().report,'note'),false);
  assert.equal(row().invoicePaid,false);
  assert.deepEqual(row().timeline.slice(-2).map(t=>t.status),['arrived','done']);
  assert.equal(h.db().technicians[0].completed,1);
  assert.ok(!row().ticket);
  await call(h,end,invoice,410);
  const tx = await c.pay('service',first.code,270000);
  await h.callback(tx.trackId);
  await h.callback(track);
  await c.refresh();
  assert.equal(c.state.requests.find(r=>r.id===first.id).invoicePaid,true);
  assert.equal(c.state.requests.find(r=>r.id===first.id).reply.sms,undefined);
  assert.equal(h.notices.length,4);
  assert.equal((await call(h,another.token)).stage,'offer');
  await call(h,another.token,{action:'busySoon'});
  const nextRow=h.db().requests.find(r=>r.code!==first.code);
  assert.equal(nextRow.reply.code,'accept');
  assert.equal(nextRow.status,'enroute');
});

test('four fixed decline reasons release only the selected job; manager can reassign and acceptance notifies the same payer', async t=>{
  const {h,a,c,tech,other} = await setup(t,2);
  const r = await c.request();
  const id = r.id;
  await a.act('assign',{id,techId:tech.state.viewer.id});
  await pay(h,c,r);
  for (const [i,reason] of ['unavailable','busy','distance','vehicle'].entries()) {
    const offer = jobs(h)[i];
    assert.equal(offer.receptor,phones.tech);
    await call(h,offer.token,{action:reason,text:'custom',phone:phones.second,token2:'custom'});
    await call(h,offer.token,accept,410);
    const notice = posted(h)[i];
    assert.equal(notice.template,'emdad-reassign');
    assert.equal(notice.receptor,phones.customer);
    assert.equal(notice.token,offer.token2);
    assert.doesNotMatch(notice.token2,/\s|custom/);
    await c.refresh();
    assert.equal(c.state.requests[0].technicianId,null);
    assert.equal(c.state.requests[0].deposit.paid,true);
    assert.equal(c.state.requests[0].status,'reviewing');
    assert.equal(c.state.requests[0].reply.code,reason);
    await tech.act('advance',{id,status:'enroute'},403);
    await a.act('assign',{id,techId:(i === 3 ? other : tech).state.viewer.id});
    assert.equal(a.state.requests[0].reply,undefined);
  }
  assert.equal(new Set(posted(h).map(n=>n.token2)).size,4);
  const pattern = a.state.configured.patterns.find(p=>p.name === 'emdad-reassign');
  for (const sms of posted(h)) {
    const example = pattern.text.replace('%token2',sms.token2).replace('%token','ORD1234567890');
    assert.ok(example.length <= 70);
    assert.ok(example.includes('پذیرفته نشد'));
  }
  assert.equal(jobs(h).length,5);
  assert.equal(finish(h).length,0);
  assert.equal(jobs(h)[4].receptor,phones.otherTech);
  await other.act('advance',{id,status:'enroute'});
  await call(h,jobs(h)[4].token,accept,410);
  await finishSms(h);
  assert.equal(finish(h)[0].receptor,phones.otherTech);
  assert.equal(posted(h).at(-1).template,'emdad-moving');
  assert.equal(h.db().payments.length,1);
});

test('paid guest battery order without an available tech waits, can be declined and reassigned; delivery cannot change the bill', async t=>{
  const {h,a} = await setup(t,0);
  const g = await h.client();
  const o = await g.record('order',order(phones.second));
  const id = o.id;
  const trackId = await pay(h,g,o);
  assert.equal(h.notices.length,0);
  const tech = await h.technician(a);
  const techId = tech.state.viewer.id;
  await a.act('assignOrder',{id,techId});
  await a.act('assignOrder',{id,techId});
  assert.equal(jobs(h).length,1);
  assert.match(jobs(h)[0].token2,/^ORD[0-9a-f]{10}$/);
  await call(h,jobs(h)[0].token,{action:'busy'});
  await g.refresh();
  assert.equal(g.state.orders[0].paid,true);
  assert.equal(g.state.orders[0].technicianId,null);
  assert.equal(g.state.orders[0].reply.code,'busy');
  await a.act('assignOrder',{id,techId});
  const ticket = jobs(h).at(-1).token;
  await call(h,ticket,deliver,400);
  await call(h,ticket,accept);
  assert.equal(finish(h).length,0);
  await finishSms(h);
  assert.deepEqual(posted(h).map(n=>n.receptor),[phones.second,phones.second]);
  const key = finish(h)[0].token;
  const details = await call(h,key);
  assert.equal(details.address,o.address);
  assert.equal(details.batteries,undefined);
  await call(h,key,invoice,400);
  await a.act('assignOrder',{id,techId:''},409);
  await call(h,key,{...deliver,price:1});
  await call(h,key,deliver,410);
  await h.callback(trackId);
  assert.equal(h.db().orders[0].price,5350000);
  assert.equal(h.db().orders[0].status,'تحویل و نصب شد');
  assert.equal(h.db().payments.length,1);
  assert.equal(h.notices.length,5);
});

test('replacement, credential change, offline toggle, expiry, opt-out and panel closure revoke links, even after restart', async t=>{
  const {h,c,a,tech,other} = await setup(t,2);
  const r = await c.request();
  const id = r.id;
  const techId = tech.state.viewer.id;
  const resend = (status=200) => a.act('resendMission',{id,list:'requests'},status);
  await a.act('assign',{id,techId});
  await pay(h,c,r);
  const first = jobs(h)[0].token;
  await a.act('assign',{id,techId:other.state.viewer.id});
  await a.act('assign',{id,techId});
  await call(h,first,accept,410);
  const active = jobs(h).at(-1).token;
  await resend(429);
  h.advance(minute);
  await resend();
  await call(h,active,accept,410);
  const replacement = jobs(h).at(-1).token;
  await tech.act('online',{online:false});
  await tech.act('online',{online:true});
  await call(h,replacement,accept,410);
  await resend();
  const before = jobs(h).at(-1).token;
  await a.act('save',{list:'technicians',id:techId,item:{...a.state.technicians.find(t=>t.id===techId),password:secret()}});
  await call(h,before,accept,410);
  await resend();
  const key = jobs(h).at(-1).token;
  h.advance(30*minute);
  await call(h,key,accept,410);
  await resend();
  const last = jobs(h).at(-1).token;
  await a.act('settings',{patch:{missionSms:false}});
  await a.act('settings',{patch:{missionSms:true}});
  await call(h,last,accept,410);
  await resend();
  const n = jobs(h).length;
  const valid = jobs(h).at(-1).token;
  h.restart();
  assert.equal(jobs(h).length,n);
  await call(h,valid,accept);
  await finishSms(h);
  const end = finish(h).at(-1).token;
  h.advance(720*minute);
  await call(h,end,invoice,410);
  await a.refresh();await a.login('admin');
  await resend();
  const fresh = finish(h).at(-1).token;
  assert.notEqual(fresh,end);
  assert.equal(posted(h).length,1);
  await a.act('advance',{id,status:'arrived'});
  await a.act('stock',{id:'bt-azar-50',stock:'out'});
  await call(h,fresh,{...invoice,batteryId:'bt-azar-50',price:5350000},409);
  await call(h,fresh,{...invoice,price:100000});
  assert.equal(h.db().requests[0].surplus.amount,400000);
  await resend(409);
});

test('SMS rejection cannot undo payment or reply; staff see status and can replace the link without notifying customers twice', async t=>{
  const {h,a,c} = await setup(t);
  const r = await c.request();
  h.options.notice = ()=> Response.json({return:{status:401}});
  await pay(h,c,r);
  await a.refresh();
  assert.equal(a.state.requests[0].linkInfo.sms,'unknown');
  assert.equal(h.db().payments.length,1);
  h.advance(minute);
  const resend = () => a.act('resendMission',{list:'requests',id:r.id});
  let done;
  h.options.notice = () => new Promise(resolve=>{done=resolve;});
  await resend();
  const stale = jobs(h).at(-1).token;
  h.advance(minute);
  delete h.options.notice;
  await resend();
  done(Response.json({return:{status:500}}));
  await new Promise(resolve=>setImmediate(resolve));
  await call(h,stale,accept,410);
  await a.refresh();
  assert.equal(a.state.requests[0].linkInfo.sms,'submitted');
  h.options.notice = ()=>{ throw Error('no response'); };
  await call(h,jobs(h).at(-1).token,accept);
  await new Promise(resolve=>setImmediate(resolve));
  await finishSms(h);
  await a.refresh();
  assert.equal(a.state.requests[0].reply.sms,'unknown');
  assert.equal(a.state.requests[0].status,'enroute');
  assert.equal(a.state.requests[0].linkInfo.sms,'unknown');
  assert.equal(posted(h).length,1);
});

test('the lightweight technician shortcut is scoped to staff and does not restore a public customer PWA',async t=>{
  const h=harness(t);
  assert.equal((await h.raw('/staff/')).statusCode,200);
  const manifest=await h.raw('/staff/manifest.webmanifest');assert.equal(manifest.statusCode,200);
  assert.equal(manifest.json().scope,'/staff/');assert.equal(manifest.json().start_url,'/staff/#/tech/login');
  assert.equal((await h.raw('/staff/sw.js')).statusCode,200);
  assert.equal((await h.raw('/app/')).statusCode,404);
  assert.equal((await h.raw('/')).statusCode,200);
});

test('website uses one authenticated session and checkout always returns to the normal site',async t=>{
  const h=harness(t), admin=await h.client();await admin.login('admin');
  const customer=await h.client();await customer.login();
  assert.match(customer.cookie,/^__Host-emdad=/);
  assert.equal(customer.state.settings.paymentCard,undefined);
  const orderRecord=await customer.record('order',order());
  const {trackId}=await customer.pay('order',orderRecord.id,orderRecord.price);
  assert.match(await h.callback(trackId),/^\/#\/pay\?/);
  await admin.refresh();assert.equal(admin.state.viewer.role,'admin');
  await customer.refresh();assert.equal(customer.state.orders[0].paid,true);
});

test('SMS battery replacement uses current server price, preserves outside deposit surplus and never requests a second charge', async t=>{
  const {h,c}=await setup(t);
  const r=await c.request({...rescue(),zone:'rimdan',location:{lat:25.4125,lng:61.516,desc:'پایانه تمرینی مرز ریمدان'}});
  await pay(h,c,r);
  await call(h,jobs(h)[0].token,accept);
  await finishSms(h);
  const key=finish(h)[0].token;
  const screen=await call(h,key);
  const battery=screen.batteries.find(b=>b.id==='bt-azar-50');
  assert.equal(screen.deposit,7000000);
  assert.equal(battery.price,5350000);
  await call(h,key,{...invoice,batteryId:battery.id,price:battery.price,amount:1,invoicePaid:false});
  await c.refresh();
  const row=c.state.requests[0];
  assert.equal(row.invoicePaid,true);
  assert.equal(row.surplus.amount,1650000);
  assert.equal(row.report.batteryId,battery.id);
  assert.equal(row.report.price,battery.price);
  await c.pay('service',r.code,battery.price,409);
  assert.equal(h.db().payments.length,1);
});

test('the saved receipt, gateway reference and amount must all match at redemption; no automatic broadcast on opt-in', async t=>{
  const {h,a,c}=await setup(t);
  await a.act('settings',{patch:{missionSms:false}});
  const r=await c.request();await pay(h,c,r);
  await a.act('settings',{patch:{missionSms:true}});
  assert.equal(h.notices.length,0);
  await a.act('resendMission',{id:r.id,list:'requests'});
  const key=jobs(h)[0].token;
  await new Promise(resolve=>setImmediate(resolve));
  const original=h.db();
  for(const change of [d=>d.payments[0].amount++,d=>d.gatewayIntents[0].status='review',d=>d.requests[0].legacyCheck=true,d=>d.requests[0].deposit.ref='invalid']) {
    const db=structuredClone(original);
    change(db);
    fs.writeFileSync(h.file,JSON.stringify(db));h.restart();
    await call(h,key,accept,410);
    assert.equal(h.db().requests[0].status,'assigned');
    assert.equal(h.notices.length,1);
  }
});

test('optional card details stay private, are off by default and send only once to the paid customer after a positive final balance',async t=>{
  const {h,a,c}=await setup(t,1);
  assert.equal(a.state.settings.paymentCard.enabled,false);
  await a.act('settings',{patch:{paymentCard:{enabled:true,holder:'صاحب کارت آزمایشی',number:'1234 5678 9012 3456'}}});
  await a.refresh();await c.refresh();
  assert.equal(a.state.settings.paymentCard.number,'1234567890123456');
  assert.equal(c.state.settings.paymentCard,undefined);
  const job=await c.request();const track=await pay(h,c,job);
  const offer=jobs(h).at(-1);await call(h,offer.token,accept);
  await finishSms(h);
  const end=finish(h).at(-1);await call(h,end.token,invoice);
  await new Promise(resolve=>setImmediate(resolve));
  const card=h.notices.filter(n=>n.template==='emdad-balance');
  assert.equal(card.length,1);
  assert.equal(card[0].receptor,phones.customer);
  assert.equal(card[0].token,offer.token2);
  assert.equal(card[0].token2,'270000');
  assert.equal(card[0].token3,'صاحب کارت آزمایشی 1234567890123456');
  await h.callback(track);
  assert.equal(h.notices.filter(n=>n.template==='emdad-balance').length,1);
});

test('finish link waits half the recorded driving ETA (at least five minutes) and is valid for 12 hours after dispatch',async t=>{
  const {h,c}=await setup(t);
  const row=await c.request();await pay(h,c,row);
  const first=jobs(h).at(-1);await call(h,first.token,accept);
  const data=()=>h.db().requests.find(r=>r.id===row.id);
  assert.equal(finish(h).length,0);
  const wait=data().ticket.sendAt-data().ticket.issuedAt;
  assert.equal(wait,5*minute);
  h.advance(wait-1);await h.runScheduled();assert.equal(finish(h).length,0);
  h.advance(1);await h.runScheduled();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(finish(h).length,1);
  assert.equal(data().ticket.expiresAt-h.getTime(),12*60*minute);
});

test('a Node restart before the ETA timer rotates the unsent capability and still sends one fresh 12-hour link when due',async t=>{
  const {h,c}=await setup(t);
  const row=await c.request();await pay(h,c,row);const offer=jobs(h).at(-1);
  await call(h,offer.token,accept);const pending=h.db().requests[0].ticket;
  assert.ok(pending.sendAt>h.getTime());assert.equal(finish(h).length,0);
  h.restart();const rotated=h.db().requests[0].ticket;
  assert.notEqual(rotated.hash,pending.hash);
  h.advance(rotated.sendAt-h.getTime());await h.runScheduled();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(finish(h).length,1);
  assert.notEqual(finish(h)[0].token,offer.token);
  assert.equal(h.db().requests[0].ticket.expiresAt-h.getTime(),12*60*minute);
});
