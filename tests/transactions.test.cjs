const test = require('node:test');
const assert = require('node:assert/strict');
const { harness, order, rescue } = require('./harness.cjs');

test('request → deposit → assigned crew → arrival → report → 270,000 service balance → single receipt per charge', async t=>{
  const h=harness(t), manager=await h.client();await manager.login('admin');
  const worker=await h.technician(manager),other=await h.technician(manager,'otherTech');
  const u=await h.client();await u.login();
  const r=await u.request();
  const report={ id:r.id, oldState:'تخلیه کامل',batteryId:null,price:770000,note:'سرویس' };
  await manager.act('assign',{id:r.id,techId:worker.state.viewer.id});
  await worker.act('advance',{id:r.id,status:'enroute'},409);
  await manager.act('advance',{id:r.id,status:'enroute'},409);
  await worker.act('report',report,409);
  await u.pay('service',r.code,770000,409);
  const dep=await u.pay('deposit',r.code,500000);
  assert.equal(h.transactions.get(dep.trackId).amount,5000000);
  await manager.act('waive',{id:r.id,reason:'تست'},409);
  const location=await h.callback(dep.trackId);assert.match(location,/result=approved/);
  await worker.refresh();await other.refresh();assert.equal(other.state.requests.length,0);
  assert.equal(worker.state.requests[0].status,'assigned');
  await other.act('advance',{id:r.id,status:'enroute'},403);
  await worker.act('advance',{id:r.id,status:'enroute'});
  await worker.act('chat',{id:r.id,text:'در راه هستم'});
  await worker.act('advance',{id:r.id,status:'arrived'});
  await worker.act('report',{...report,oldState:''},400);
  await worker.act('report',{...report,batteryId:'bt-azar-50'},409);
  await worker.act('report',report);
  await worker.act('report',report,409);
  await worker.act('advance',{id:r.id,status:'enroute'},409);
  await u.refresh();assert.equal(u.state.requests[0].chat[0].from,'agent');
  assert.equal(u.state.requests[0].report.price,770000);
  await u.pay('service',r.code,770000,409);
  const paid=await u.pay('service',r.code,270000);
  assert.equal(h.transactions.get(paid.trackId).amount,2700000);
  await Promise.all([h.callback(paid.trackId),h.callback(paid.trackId)]);
  await u.refresh();assert.equal(u.state.requests[0].invoicePaid,true);
  assert.deepEqual(u.state.payments.map(p=>p.amount),[270000,500000]);
  await u.pay('service',r.code,270000,409);
  assert.equal(h.db().technicians.find(x=>x.id===worker.state.viewer.id).completed,1);
  const next=await u.request({...rescue(),zone:'outside',location:{desc:'نشانی آزمایشی دیگر'}});
  assert.notEqual(next.code,r.code);assert.equal(next.deposit.status,'pending');
  assert.equal(u.state.requests.find(x=>x.id===r.id).invoicePaid,true);
});
test('manual exemption is separate from payment; inventory is rechecked when reporting a replacement',async t=>{
  const h=harness(t);const m=await h.client();await m.login('admin');
  const a=await h.technician(m);const u=await h.client();await u.login();
  const r=await u.request();const id=r.id;
  await m.act('waive',{id,reason:'معافیت مصوب'});await m.act('assign',{id,techId:a.state.viewer.id});
  await a.act('advance',{id,status:'enroute'});await a.act('advance',{id,status:'arrived'});
  const report = {id,price:5350000,batteryId:'bt-azar-50',oldState:'خراب'};
  await m.act('stock',{id:report.batteryId,stock:'out'});await a.act('report',report,409);
  await m.act('stock',{id:report.batteryId,stock:'low'});await a.act('report',report);
  const tx=await u.pay('service',r.code,5350000);await h.callback(tx.trackId);
  assert.equal(h.db().payments.length,1);assert.equal(h.db().batteries[0].stock,'low');
  assert.equal(h.db().requests[0].deposit.status,'waived');
});
test('deposit overpayment is tracked, never charged twice',async t=>{
  const h=harness(t);const m=await h.client();await m.login('admin');const a=await h.technician(m);const u=await h.client();await u.login();
  const r=await u.request();const {id}=r;
  const pay=await u.pay('deposit',r.code,500000);await h.callback(pay.trackId);
  await a.act('advance',{id,status:'enroute'});await a.act('advance',{id,status:'arrived'});
  await a.act('report',{id,oldState:'تخلیه کامل',batteryId:null,price:50000});
  assert.equal(h.db().requests[0].surplus.amount,450000);
  await u.pay('service',r.code,450000,409);
});
test('order belongs to its guest session; payment is durable and duplicate callbacks cannot undo delivery',async t=>{
  const h=harness(t),guest=await h.client(),admin=await h.client(),other=await h.client();
  const row=await guest.record('order',order());
  assert.ok(!row.guestHash);await admin.login('admin');
  await admin.act('deliver',{id:row.id},409);
  await guest.pay('order',row.id,1,409);
  const {trackId}=await guest.pay('order',row.id,5350000);
  assert.equal(h.db().gatewayIntents[0].amount,53500000);
  assert.equal(h.db().orders[0].paid,false);
  await other.call('zibal/verify',{trackId},403);await guest.call('zibal/verify',{trackId:'unknown'},404);
  h.restart();await h.callback(trackId);assert.equal(h.db().orders[0].paid,true);
  await admin.refresh();await admin.login('admin');
  const tech=await h.technician(admin);await admin.act('assignOrder',{id:row.id,techId:tech.state.viewer.id});
  await tech.act('deliver',{id:row.id},409);
  await tech.act('startDelivery',{id:row.id});
  await tech.act('deliver',{id:row.id});await h.callback(trackId);
  const d=h.db();assert.equal(d.orders[0].status,'تحویل و نصب شد');assert.equal(d.payments.length,1);
  assert.equal(h.transactions.get(trackId).verifies,1);
  await guest.refresh();await guest.login();assert.equal(guest.state.orders[0].deliveredAt,d.orders[0].deliveredAt);
  await guest.pay('order',row.id,5350000,409);
});
test('cancel/retry, pending verification, callback cannot approve a cancelled charge, lost responses recovered by inquiry',async t=>{
  const h=harness(t),c=await h.client();const o=await c.record('order',order());
  const start=()=>c.pay('order',o.id,o.price);
  const a=await start();h.transactions.get(a.trackId).mode='cancel';
  assert.match(await h.callback(a.trackId,'1'),/failed/);assert.equal(h.db().orders[0].paid,false);
  const b=await start();assert.notEqual(a.trackId,b.trackId);
  h.transactions.get(b.trackId).mode='pending';
  assert.match(await h.callback(b.trackId,'0'),/pending/);
  assert.equal((await start()).trackId,b.trackId);
  h.options.verifyFail=true;
  assert.match(await h.callback(b.trackId),/pending/);
  assert.equal(h.db().payments.length,0);
  h.options.verifyFail=false;h.transactions.get(b.trackId).mode='already';
  const result=await c.call('zibal/verify',{trackId:b.trackId});
  assert.equal(result.data.status,'approved');assert.equal(h.db().payments.length,1);
  assert.equal(h.transactions.size,2);
});
test('bank amount and order reference mismatch are held for review rather than charging again',async t=>{
  const h=harness(t), c=await h.client();
  for(const field of ['amount','orderId','trackId']) {
    const o=await c.record('order',order());const {trackId}=await c.pay('order',o.id,o.price);
    h.transactions.get(trackId)[field]=field==='amount'?1:'different';
    await h.callback(trackId);await c.refresh();assert.equal(c.state.orders[0].paid,false);
    await c.pay('order',o.id,o.price,409);
  }
  assert.equal(h.db().payments.length,0);
  assert.ok(h.db().gatewayIntents.every(i=>i.status==='review'));
});

test('no unauthenticated callback, no payment on missing bank reference or duplicate receipt, no quantity/price substitution',async t=>{
  const h=harness(t);const c=await h.client();
  const items=[{batteryId:'bt-azar-50',qty:2,price:5350000},{batteryId:'bt-carpile-225',qty:1,price:26300000}];
  for(const qty of [-1,0,1.5,21,'2']) await c.record('order',{...order(),items:[{...items[0],qty}]},400);
  await c.record('order',{...order(),items:[items[1],items[1]]},400);
  const basket=await c.record('order',{...order(),items,price:37000000,discountCode:'invalid',unitPrice:1});
  const first=await c.pay('order',basket.id,37000000);assert.equal(h.transactions.get(first.trackId).amount,370000000);
  const bad=await h.raw('/api/zibal/return/wrong?trackId='+first.trackId+'&success=1');
  assert.equal(bad.statusCode,404);assert.equal(h.transactions.get(first.trackId).verifies,0);
  await h.callback(first.trackId);await h.callback(first.trackId);assert.equal(h.db().payments.length,1);
  for(const key of ['orderId','refNumber','duplicate']) {
    const row=await c.record('order',order());const tx=await c.pay('order',row.id,row.price);
    if(key==='duplicate') h.transactions.get(tx.trackId).refNumber=h.transactions.get(first.trackId).refNumber;
    else delete h.transactions.get(tx.trackId)[key];
    await h.callback(tx.trackId);assert.equal(h.db().orders[0].paid,false);
  }
  assert.equal(h.db().payments.length,1);
});

test('with no available crew, a verified deposit waits for assignment; transferred jobs disappear from the prior account',async t=>{
  const h=harness(t),c=await h.client(),a=await h.client();await c.login();await a.login('admin');
  const r=await c.request();const pay=await c.pay('deposit',r.code,500000);await h.callback(pay.trackId);
  assert.equal(h.db().requests[0].technicianId,null);
  const worker=await h.technician(a),next=await h.technician(a,'otherTech');
  await a.act('assign',{id:r.id,techId:worker.state.viewer.id});await worker.refresh();assert.equal(worker.state.requests.length,1);
  await a.act('assign',{id:r.id,techId:next.state.viewer.id});await worker.refresh();assert.equal(worker.state.requests.length,0);
  await worker.act('chat',{id:r.id,text:'آزمون'},403);
  await next.act('advance',{id:r.id,status:'enroute'});assert.equal(h.db().requests[0].status,'enroute');
});
