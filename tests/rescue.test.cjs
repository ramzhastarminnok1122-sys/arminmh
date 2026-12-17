const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { harness, phones, rescue, secret, root } = require('./harness.cjs');
const { cityAmount, calibratedRouteMinutes, zoneAt, cityOutline } = require(path.join(root, 'shared/dispatch.mjs'));
const shop = {lat:25.2978,lng:60.66217};
const city = {lat:25.2919,lng:60.643,desc:'مرکز شهر چابهار، بلوار امام'};
const zone = {lat:25.3235,lng:60.6215,desc:'چابهار، کمربندی منطقه آزاد'};
const road = {lat:25.3604,lng:60.4001,desc:'محور تیس به کنارک'};
const border = {lat:25.4125,lng:61.516,desc:'پایانه مرزی ریمدان'};
function signed(q,location=city) {
  return {...rescue(),location,quoteId:q.quoteId,zone:q.zone,quotedAmount:q.amount};
}

test('city tariff preserves agreed anchors and interpolates smoothly between calibrated route times',()=>{
  for(const [time,value] of [[0,500000],[5,500000],[6,530000],[10,650000],[11,690000],[15,850000],[19,970000],[20,1000000],[90,1000000]]) {
    assert.equal(cityAmount(time),value);
  }
  assert.equal(cityAmount(7.99),590000);
  assert.ok(Math.abs(cityAmount(8.01)-cityAmount(7.99))<=10000);
  assert.equal(calibratedRouteMinutes(240,3800),8);
  assert.equal(calibratedRouteMinutes(0,0),0);
  assert.ok(Math.abs(calibratedRouteMinutes(240,2990)-calibratedRouteMinutes(240,3010))<0.2);
  for(let n=6;n<=20;n++) assert.ok(cityAmount(n)>cityAmount(n-1));
  for(const bad of [-1,null,Infinity,NaN,'4']) assert.throws(()=>cityAmount(bad));
  for (const p of [shop,city,zone,{lat:25.308,lng:60.604},{lat:25.3282,lng:60.6214},...cityOutline.map(([lat,lng])=>({lat,lng}))]) assert.equal(zoneAt(p),'city');
  for (const p of [road,{lat:25.3585,lng:60.6231},{lat:25.468,lng:61.125}]) assert.equal(zoneAt(p),'outside');
  for (const p of [border,{lat:25.3986,lng:61.5392}]) assert.equal(zoneAt(p),'rimdan');
});

test('authenticated routing sends only two pins, calibrates ETA and distance, locks the quote and refuses tampering', async t=>{
  const h=harness(t),u=await h.client(),other=await h.client(),m=await h.client();
  await u.quote({location:city},403);
  await u.login();await other.login('customer','second');await m.login('admin');
  await m.quote({location:city},403);
  assert.deepEqual(u.state.settings.shopLocation,shop);
  for (const point of [{...city,approximate:true},{lat:25.3},{lat:'25.3',lng:60.64},{lat:-98,lng:61},{lat:26,lng:185},{lat:0,lng:0}]) await u.quote({location:point,zone:'outside'},400);
  await u.quote({location:{desc:'چابهار، بلوار آزمون'}},400);
  const near=await u.quote({location:shop});
  assert.equal(near.amount,500000);assert.equal(near.minutes,0);assert.equal(h.drives.length,0);
  h.options.driveSeconds=240;h.options.driveDistance=3800;
  const {quote:q}=await u.call('rescue-quote',{location:city,zone:'outside',duration:20,amount:1,origin:border});
  assert.equal(q.amount,590000);assert.equal(q.zone,'city');assert.equal(q.minutes,8);assert.equal(q.distanceKm,3.8);
  assert.equal(q.status,'pending');assert.equal(q.source,'route');assert.equal(h.drives.length,1);
  assert.equal(h.drives[0].origin,'https://routing.example.test');
  assert.equal(h.drives[0].pathname,'/route/v1/driving/60.66217,25.29780;60.64300,25.29190');
  assert.ok(!h.drives[0].href.includes(phones.customer));
  assert.equal((await u.quote({location:city})).quoteId,q.quoteId);
  const ok=signed(q);
  await other.record('request',{...ok,phone:phones.second},409);
  for (const change of [{quoteId:''},{quotedAmount:1},{zone:'outside'},{location:zone},{location:border},{location:{desc:city.desc}}]) {
    await u.record('request',{...ok,...change},409);
  }
  await u.record('request',{...ok,location:{...city,desc:'مرز ریمدان پایانه اصلی'}},400);
  assert.equal(h.db().requests.length,0);assert.equal(h.db().garage.length,0);
  const data={...ok,id:secret(),minutes:2,deposit:{amount:10,status:'waived'}};
  const r=await u.record('request',data);
  assert.deepEqual(r.deposit,{zone:'city',amount:590000,minutes:8,distanceKm:3.8,source:'route',status:'pending'});
  assert.equal(r.technicianId,null);assert.equal(r.quoteId,undefined);
  h.advance(11*60000);
  await u.record('request',ok,409);
  assert.equal((await u.record('request',data)).code,r.code,'retry after a lost acknowledgement must not duplicate an expired quote');
  h.options.driveSeconds=1300;
  const later=await u.quote({location:city});assert.equal(later.amount,1000000);
  await m.act('settings',{patch:{deposit:{enabled:false}}});
  await u.record('request',signed(later),409);
  await u.pay('deposit',r.code,1000000,409);
  const {trackId}=await u.pay('deposit',r.code,590000);
  assert.equal(h.transactions.get(trackId).amount,5900000);
  await h.callback(trackId);await h.callback(trackId);
  assert.equal(h.db().payments.length,1);assert.equal(h.db().requests[0].deposit.minutes,8);
  assert.equal((await u.request()).deposit.status,'waived');
});

test('outside town, Rimdan and manual road addresses all use 7 million; no route lookup; keep surplus',async t=>{
  const h=harness(t),u=await h.client(),m=await h.client();await u.login();await m.login('admin');
  const tech=await h.technician(m);
  for(const [input,expected] of [[road,'outside'],[border,'rimdan']]) {
    const q=await u.quote({location:input,zone:'city'});
    assert.equal(q.zone,expected);assert.equal(q.amount,7000000);
    await u.record('request',{...signed(q,input),zone:'city'},409);
    const r=await u.record('request',signed(q,input));
    assert.equal(r.deposit.minutes,null);assert.equal(r.deposit.amount,7000000);
    await u.pay('deposit',r.code,1000000,409);
    const tx=await u.pay('deposit',r.code,7000000);
    assert.equal(h.transactions.get(tx.trackId).amount,70000000);
    await h.callback(tx.trackId);await h.callback(tx.trackId);
    await tech.act('advance',{id:r.id,status:'enroute'});await tech.act('advance',{id:r.id,status:'arrived'});
    await tech.act('report',{id:r.id,price:5350000,batteryId:'bt-azar-50',oldState:'خراب'});
    const saved=h.db().requests[0];assert.equal(saved.invoicePaid,true);assert.deepEqual(saved.surplus,{amount:1650000,status:'pending'});
    await u.pay('service',r.code,5350000,409);
  }
  const address={desc:'مرز ریمدان، ورودی پایانه بار'};
  const r=await u.request({...rescue(),zone:'rimdan',location:address});
  assert.equal(r.deposit.amount,7000000);assert.equal(r.location.approximate,true);
  assert.equal((await u.quote({location:{desc:road.desc},zone:'outside'})).amount,7000000);
  await u.request({...rescue(),zone:'city',location:address},400);
  assert.equal(h.drives.length,0);assert.equal(h.db().payments.length,2);
});

test('written city address, missing provider, invalid time or remote snap: no charge or dispatch until one staff review',async t=>{
  const h=harness(t),u=await h.client(),m=await h.client(),owner=await h.client();
  await u.login();await m.login('admin');await owner.login('owner');const tech=await h.technician(m);
  const address={desc:'چابهار، بلوار ملت مقابل میدان'};
  const r=await u.request({...rescue(),zone:'city',location:address});
  assert.equal(r.deposit.source,'no_pin');assert.equal(r.deposit.amount,null);assert.equal(r.technicianId,null);
  await m.act('assign',{id:r.id,techId:tech.state.viewer.id},409);
  await owner.act('assign',{id:r.id,techId:tech.state.viewer.id},409);
  await m.act('waive',{id:r.id,reason:'عدم دسترسی'},409);
  await u.pay('deposit',r.code,500000,409);
  await u.act('routeTime',{id:r.id,minutes:1},403);await owner.act('routeTime',{id:r.id,minutes:1},403);
  for(const n of [null,1.5,-1,'10',1441]) await m.act('routeTime',{id:r.id,minutes:n},400);
  for(const response of [null,{}, {code:'NoRoute'}, {code:'Ok',routes:[{duration:-2,distance:1}],waypoints:[{distance:0},{distance:0}]},
    {code:'Ok',routes:[{duration:55,distance:42}],waypoints:[{distance:25},{distance:800}]}]) {
    h.options.drive=()=>Response.json(response);
    const q=await u.quote({location:city});assert.equal(q.status,'awaiting_route');assert.equal(q.amount,null);
  }
  h.options.drive=()=>{throw Error('timeout');};
  const outage=await u.request({...rescue(),location:city});
  assert.equal(outage.deposit.status,'awaiting_route');assert.equal(outage.deposit.source,'unavailable');
  assert.equal(outage.technicianId,null);assert.equal(h.transactions.size,0);
  assert.equal(outage.deposit.origin,undefined);
  await m.act('settings',{patch:{shopLocation:zone}});
  const original=m.state.requests.find(x=>x.id===outage.id).deposit.origin;
  assert.equal(original.lng,shop.lng);assert.equal(original.lat,shop.lat);
  await m.act('routeTime',{id:r.id,minutes:15,amount:1});
  await m.act('routeTime',{id:r.id,minutes:20},409);
  await u.refresh();const approved=u.state.requests.find(x=>x.id===r.id);
  assert.deepEqual(approved.deposit,{status:'pending',minutes:15,amount:850000,distanceKm:null,source:'operator',zone:'city'});
  const {trackId}=await u.pay('deposit',r.code,850000);await h.callback(trackId);
  assert.equal(h.db().requests.find(x=>x.id===r.id).technicianId,tech.state.viewer.id);
  await m.act('routeTime',{id:r.id,minutes:1},409);
});

test('only the administrator can change the shop pin; old quotes go stale, no fallback to a city centroid',async t=>{
  const h=harness(t,{legacy:{batteries:[],settings:{address:'آدرس تغییریافته فروشگاه'}}});
  const u=await h.client(),m=await h.client();await u.login();await m.login('admin');
  assert.equal((await u.quote({location:city})).source,'no_origin');assert.equal(h.drives.length,0);
  const patch={shopLocation:shop};await u.act('settings',{patch},403);
  await m.act('settings',{patch:{address:'نشانی جدید مغازه'}},400);
  await m.act('settings',{patch:{shopLocation:road}},400);
  await m.act('settings',{patch:{deposit:{enabled:true,amount:50000}}},400);
  await m.act('settings',{patch:{...patch,address:'آدرس مغازه آزمایشی'}});
  const q=await u.quote({location:city});
  await m.act('settings',{patch:{shopLocation:zone}});
  await u.record('request',signed(q),409);
  h.options.driveSeconds=900;
  const r=await u.request({...rescue(),location:city});
  assert.equal(r.deposit.amount,1000000);
  assert.match(h.drives.at(-1).pathname,/60\.62150,25\.32350;/);
  h.restart();assert.deepEqual(h.db().settings.shopLocation,{lat:zone.lat,lng:zone.lng});
});

test('v22 single-price migration removes old reach on disk and in public settings without repricing open cases',async t=>{
  const h=harness(t),old=h.db();
  const ad='تا شعاع ۱۵۰ کیلومتری';
  old.settings.deposit.amount=65000;old.settings.deposit.note='پرداخت بیعانه ۶۵٬۰۰۰ تومان';delete old.settings.shopLocation;
  old.settings.tagline='مجموعه ما تا 150 km';old.homeContent.trust.items[3].title='امداد سنگین تا ۱۵۰ کیلومتر';
  old.homeContent.hero.subtitle='اعزام '+ad;old.homeContent.hero.title='به انتخاب مدیر';
  old.areas[2].name='ریمدان و محورهای '+ad;old.offers[2].highlight='پوشش ١٥٠ كيلومتري';
  old.offers[2].perks.push('امداد ۱۵۰ آمپر');old.services[0].desc='امداد '+ad;old.slides[0].subtitle=ad;
  old.faqs[2].a='بیعانه فقط ۸۰ هزار تومان';old.faqs[6].a='محور مرز '+ad;
  const original={...rescue(),id:'older',code:'CHB-500045',status:'new',deposit:{status:'pending',amount:80000}};
  old.requests=[original];const raw=JSON.stringify(old);fs.writeFileSync(h.file,raw);h.restart();
  const saved=h.db();assert.equal(saved.settings.deposit.amount,undefined);assert.deepEqual(saved.settings.shopLocation,shop);
  assert.doesNotMatch(saved.settings.deposit.note,/۶۵/);
  assert.equal(saved.__rev,old.__rev+1);assert.deepEqual(saved.requests,[original]);
  assert.ok(fs.readdirSync(h.dir).some(k=>k.endsWith('.bak') && fs.readFileSync(path.join(h.dir,k),'utf8')===raw));
  assert.deepEqual(saved.batteries,old.batteries);assert.equal(saved.homeContent.hero.title,'به انتخاب مدیر');
  assert.equal(saved.offers[2].perks.at(-1),'امداد ۱۵۰ آمپر');assert.match(saved.faqs[2].a,/۷ میلیون/);
  h.restart();assert.deepEqual(h.db(),saved);
  const c=await h.client();
  for(const data of [saved,c.state])assert.doesNotMatch(JSON.stringify(data),/(?:۱۵۰|150|١٥٠)\s*(?:km|[کك][یي]لو)/i);
  await c.login();const tx=await c.pay('deposit',original.code,80000);assert.equal(h.transactions.get(tx.trackId).amount,800000);
  await h.callback(tx.trackId);assert.equal(h.db().payments[0].amount,80000);
  const next=await c.request();assert.equal(next.deposit.amount,500000);
  const m=await h.client();await m.login('admin');
  await m.act('settings',{patch:{tagline:'پوشش '+ad}},400);
  await m.act('save',{list:'services',item:{title:'امداد '+ad}},400);
  await m.act('home',{item:{hero:{title:'امداد '+ad}}},400);
});

test('previously disabled collection stays off until explicitly enabled; offline requests cannot be filed', async t=>{
  const h=harness(t),db=h.db();db.settings.deposit.amount=0;
  fs.writeFileSync(h.file,JSON.stringify(db));h.restart();
  const u=await h.client(),m=await h.client();await u.login();await m.login('admin');
  assert.equal(u.state.settings.deposit.enabled,false);
  const off=await u.quote({location:border});assert.equal(off.status,'waived');assert.equal(off.amount,0);
  assert.equal((await u.quote({location:city})).status,'waived');assert.equal(h.drives.length,0);
  await m.act('settings',{patch:{deposit:{enabled:true}}});
  await u.record('request',signed(off,border),409);
  const on=await u.quote({location:border});assert.equal(on.amount,7000000);
  await m.act('settings',{patch:{status:'offline'}});
  await u.record('request',signed(on,border),409);await u.quote({location:border},409);
  assert.equal(h.db().requests.length,0);
});
