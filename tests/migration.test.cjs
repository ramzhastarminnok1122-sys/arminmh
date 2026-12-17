const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {root,harness,phones,order,rescue,secret} = require('./harness.cjs');
const {copyWithCredits} = require(path.join(root,'backend/offline-credit.js'));
const {openStorage} = require(path.join(root,'backend/storage.js'));
const prices = fs.readFileSync(path.join(__dirname,'../releases/emdad-liara-12-prices-toman.csv'),'utf8').trim().split('\n').slice(1).map(row=>{
  const [id, brand, capacity, price] = row.split(',');
  return {id,brand,capacity:+capacity,price:+price};
});
const expired = ['azar-90','azar-100','azar-150','carpile-74','carpile-90','carpile-100','carpile-150','carpile-200','aplus-60','aplus-74','kumho-225'];
const records = () => [...prices.map((b,i)=>({...b,stock:['in','out','low'][i%3],price:1,oldPrice:80000000})),...expired.map(k=>({id:'bt-'+k,stock:'in'}))];

for(const version of [undefined,20,21]) test(`full catalogue conversion from schema ${version || 'unversioned'}: 23→12, history, credentials, restore and restart`, async t=>{
  const injected = secret();
  const db = {__v:version,batteries:records(),__rev:8,settings:{aiConfig:{apiKey:injected},ownerPw:injected},
    priceHistory:[{batteryId:'bt-azar-150',at:33,price:23}],technicians:[{id:'past',online:true,phone:phones.tech, digest:injected,password:injected}],
    users:[{id:'old',role:'admin',phone:phones.customer,password:injected}],garage:[{id:'g',phone:phones.customer,brand:'پژو',model:'پارس'}],
    orders:[{id:'closed',batteryId:'bt-azar-150',price:10,warranty:22,deliveredAt:29,phone:phones.second}],
    offers:[{title:'تخفیف ویژه',code:'OLD'}],banners:[{title:'تخفیف',discount:'20%'}]};
  const h=harness(t,{legacy:db});
  const migrated = h.db();
  assert.equal(migrated.__v,22);assert.equal(migrated.__rev,9);assert.equal(migrated.retiredBatteries.length,11);
  assert.equal(migrated.technicians[0].online,false);assert.equal(migrated.users[0].role,undefined);
  assert.ok(!JSON.stringify(migrated).includes(injected));assert.deepEqual(migrated.priceHistory,db.priceHistory);
  assert.deepEqual(migrated.orders,db.orders);assert.deepEqual(migrated.garage,db.garage);
  const check = async () => {
    const c=await h.client();assert.equal(c.state.offers.length+c.state.banners.length,0);
    for(const list of [c.state.batteries, (await h.raw('/api/catalog')).json().batteries, h.db().batteries]) {
      assert.deepEqual(list.map(({id,brand,capacity,price})=>({id,brand,capacity,price})),prices);
      assert.deepEqual(list.map(x=>x.stock),db.batteries.slice(0,12).map(x=>x.stock));
      assert.ok(list.every(b=>!b.oldPrice));
    }
  };
  await check();h.restart();await check();assert.deepEqual(h.db(),migrated);
  const bak=fs.readdirSync(h.dir).find(k=>k.endsWith('.bak'));
  assert.equal(fs.readFileSync(path.join(h.dir,bak),'utf8'),JSON.stringify(db));
  fs.copyFileSync(path.join(h.dir,bak),h.file);h.restart();await check();assert.deepEqual(h.db(),migrated);
  const c=await h.client();await c.login();assert.equal(c.state.orders.length,0);assert.equal(c.state.garage.length,1);
  for(const k of expired) await c.record('order',{...order(),batteryId:'bt-'+k},409);
  assert.equal(h.db().orders.length,1);
});

test('v21 bank deposit: matching inquiry only, then subtract the original 65,000 once, never use the new setting',async t=>{
  const code='CHB-987654',trackId='800300',ref='880066',amount=65000;
  const legacy={__v:21,batteries:records(),requests:[{...rescue(),id:'past',code,status:'done',report:{price:350000},deposit:{amount,paid:true,status:'approved',ref}}],
    payments:[{id:'old-receipt',kind:'deposit',refId:code,gateway:'zibal',amount,trackId,status:'approved',refCode:ref}],
    gatewayIntents:[{status:'approved',kind:'deposit',refId:code,amount:amount*10,trackId}]};
  const h=harness(t,{legacy});const a=await h.client();await a.login('admin');const c=await h.client();await c.login();
  assert.equal(a.state.pending[0].status,'legacy-review');assert.equal(c.state.requests[0].legacyCheck,true);
  await c.pay('service',code,285000,409);await c.call('zibal/verify',{trackId},404);
  h.transactions.set(trackId,{mode:'already',refNumber:ref,amount:amount*10,orderId:'wrong',trackId,verifies:0});
  await a.call('zibal/verify',{trackId},409);assert.equal(h.db().requests[0].legacyCheck,true);
  h.transactions.get(trackId).orderId=code;
  await a.call('zibal/verify',{trackId});assert.equal(h.transactions.get(trackId).verifies,0);
  assert.equal(a.state.pending.length,0);assert.equal(h.db().payments.length,1);
  assert.equal(h.db().requests[0].legacyCheck,undefined);
  h.restart();h.advance(61000);await c.refresh();await c.login();
  await c.pay('deposit',code,amount,409);await c.pay('service',code,270000,409);
  const final=await c.pay('service',code,285000);await h.callback(final.trackId);
  assert.equal(h.db().requests[0].invoicePaid,true);
  assert.deepEqual(h.db().payments.map(p=>p.amount),[285000,65000]);
});
test('unverified old order receipt and pending intent cannot authorize delivery; previous old orders retain history', async t=>{
  const id='previous',trackId='567321';
  const h=harness(t,{legacy:{__v:20,batteries:records(),orders:[{...order(),id,paid:true,paymentRef:'345678'}],
    gatewayIntents:[{kind:'order',refId:id,trackId,status:'pending',amount:53500000,nonce:'abandoned',gatewayOrderId:id}]}});
  const admin=await h.client();await admin.login('admin');
  await admin.act('deliver',{id},409);
  assert.equal((await h.raw('/api/zibal/return/abandoned?trackId='+trackId)).statusCode,404);
  h.transactions.set(trackId,{mode:'already',amount:53500000,refNumber:'345678',orderId:id,trackId});
  await admin.call('zibal/verify',{trackId});await admin.act('deliver',{id});
  assert.equal(h.db().payments.length,1);assert.equal(h.db().orders[0].status,'تحویل و نصب شد');
});
test('only a previously recorded offline deposit can match the private ledger copy, never creates a receipt or edits the original',async t=>{
  const code='CHB-789456',amount=50000,ref='123456';
  const h=harness(t,{legacy:{__v:20,batteries:records(),requests:[{...rescue(),id:'legacy',code,status:'done',report:{price:350000},deposit:{status:'approved',amount,ref}}]}});
  const ledger=path.join(h.dir,'ledger.json'),output=path.join(h.dir,'reviewed.json');
  fs.writeFileSync(ledger,JSON.stringify([{code,amount:amount+1,ref}]));assert.throws(()=>copyWithCredits(h.file,ledger,output));
  fs.writeFileSync(ledger,JSON.stringify([{code,amount,ref}]));copyWithCredits(h.file,ledger,output);
  assert.equal(h.db().requests[0].legacyCheck,true);assert.throws(()=>copyWithCredits(h.file,ledger,output));
  fs.copyFileSync(output,h.file);h.restart();assert.equal(h.db().requests[0].legacyCheck,undefined);assert.equal(h.db().payments.length,0);
  const c=await h.client();await c.login();await c.pay('service',code,300000);
});
test('no silent reset on missing, truncated, ambiguous or newer databases',t=>{
  const h=harness(t);fs.unlinkSync(h.file);assert.throws(h.restart);
  assert.throws(()=>openStorage(path.join(h.dir,'missing'),true));
  for(const raw of ['{}','null','{','{"__v":300,"batteries":[]}',JSON.stringify({batteries:[],requests:[{id:'one',code:'same'},{id:'two',code:'same'}]})]) {
    fs.writeFileSync(h.file,raw);assert.throws(h.restart);assert.equal(fs.readFileSync(h.file,'utf8'),raw);
  }
});
