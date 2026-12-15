const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { root, harness, phones, secret, order, rescue } = require('./harness.cjs');
const prices = fs.readFileSync(path.join(__dirname,'../releases/emdad-liara-12-prices-toman.csv'),'utf8').trim().split('\n').slice(1)
  .map(row => row.split(',')).map(([id,brand,capacity,price]) => ({id,brand,capacity:+capacity,price:+price}));
function catalog(rows) {
  assert.equal(rows.length,12);
  assert.deepEqual(rows.map(({id,brand,capacity,price})=>({id,brand,capacity,price})),prices);
  assert.ok(rows.every(b=>b.oldPrice==null));
  assert.equal(rows.reduce((a,x)=>a+x.price,0),101500000);
}
test('fresh runtime has the full application and exactly 12 prices, no demo users or customer data',async t=>{
  const h = harness(t);const c = await h.client();
  assert.equal((await h.raw('/api/health')).json().version,'18.7.4');
  assert.equal((await h.raw('/')).statusCode,200);
  catalog(c.state.batteries); catalog((await h.raw('/api/catalog')).json().batteries);
  for (const k of ['users','technicians','orders','requests','payments','messages','garage']) assert.deepEqual(h.db()[k],[]);
  assert.equal(c.state.viewer.role,'guest');
  assert.ok(!JSON.stringify(c.state).includes('Password'));
  assert.equal((await h.raw('/api/db')).statusCode,410);
  assert.equal((await h.raw('/api/db',{method:'POST'})).statusCode,410);
  assert.equal((await h.raw('/api/sms',{method:'POST'})).statusCode,410);
  assert.equal((await h.raw('/data/database.json')).statusCode,404);
  const guestOrder=await c.record('order',order());
  assert.equal(guestOrder.paid,false);
  const stranger=await h.client();assert.equal(stranger.state.orders.length,0);
  await stranger.pay('order',guestOrder.id,guestOrder.price,403);
});
test('v20 conversion keeps business history and existing stock, backs up before migration, survives restart',async t=>{
  const old={__v:20, __rev:82, settings:{adminPassword:secret(),ownerPw:secret(),aiConfig:{apiKey:secret()},deposit:{enabled:true,amount:65000}},
    batteries:[{id:'bt-azar-55',stock:'out',active:false,price:1,warranty:32},{id:'bt-azar-150',stock:'in'}],
    technicians:[{id:'old',password:secret(),phone:phones.tech,online:true}],
    orders:[{id:'o1',phone:phones.customer,status:'پرداخت شد — ثبت دستی',price:111111}],
    requests:[{id:'q1',phone:phones.second,internalNotes:[{text:'staff only'}]}],payments:[{id:'p1',amount:9000,status:'approved',refId:'prior'}]};
  const h=harness(t,{legacy:old});const d=h.db();catalog(d.batteries);
  assert.equal(d.batteries[1].stock,'out');assert.equal(d.batteries[1].warranty,32);
  assert.equal(d.retiredBatteries[0].id,'bt-azar-150');
  assert.equal(d.settings.deposit.amount,65000);assert.equal(d.settings.adminPassword,undefined);
  assert.equal(d.technicians[0].password,undefined);assert.equal(d.technicians[0].online,false);
  assert.equal(d.orders[0].legacyCheck,true);assert.equal(d.orders[0].price,111111);
  assert.equal(d.orders[0].paid,undefined);assert.deepEqual(d.payments,old.payments);
  const backup=fs.readdirSync(h.dir).find(f=>f.endsWith('.bak'));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(h.dir,backup),'utf8')),old);
  h.restart();assert.deepEqual(h.db(),d);
  const a=await h.client();assert.equal(a.state.orders.length,0);assert.equal(a.state.requests.length,0);
  await a.login();await a.pay('order','o1',111111,409);
  fs.writeFileSync(h.file,'not a database');assert.throws(h.restart);assert.equal(fs.readFileSync(h.file,'utf8'),'not a database');
});
test('SMS challenge is server-issued, short-lived, retry-limited and single use; logout invalidates cookie',async t=>{
  const h=harness(t);const c=await h.client();const phone=phones.customer;
  const first=await c.call('auth/start',{role:'customer',phone});
  const code=h.sms.get(phone);
  await c.call('auth/start',{role:'customer',phone},429);
  await c.call('auth/confirm',{ticket:first.ticket,code:'no'},400);
  h.advance(121000);await c.call('auth/confirm',{ticket:first.ticket,code},400);
  const next=await c.call('auth/start',{role:'customer',phone});
  for (let n=0;n<5;n++) await c.call('auth/confirm',{ticket:next.ticket,code:'no'},400);
  await c.call('auth/confirm',{ticket:next.ticket,code:h.sms.get(phone)},400);
  h.advance(61000);const good=await c.call('auth/start',{role:'customer',phone});
  const data={ticket:good.ticket,code:h.sms.get(phone),name:'حساب آزمون'};
  await c.call('auth/confirm',data);assert.equal(c.state.viewer.role,'customer');
  await c.call('auth/confirm',data,400);
  const cookie=c.cookie;await c.call('auth/logout',{});
  const loggedOut=await h.raw('/api/state',{headers:{cookie}});
  assert.equal(loggedOut.json().state.viewer.role,'guest');
  assert.equal(loggedOut.json().state.users.length,0);
});
test('admin and owner require a password AND the phone code; a blocked user and revoked technician lose access',async t=>{
  const h=harness(t); const a=await h.client();
  await a.call('auth/start',{role:'admin',phone:phones.admin,password:secret()},401);
  assert.equal(h.sms.size,0);await a.login('admin');
  const o=await h.client();await o.login('owner');
  await o.act('settings',{patch:{brandName:'تست'}},403);
  const customer=await h.client(); await customer.login();
  await a.act('customer',{id:customer.state.viewer.id,blocked:true});
  await customer.refresh();assert.equal(customer.state.viewer.role,'guest');
  const worker=await h.technician(a);const tech=h.db().technicians[0];
  assert.ok(tech.digest && !tech.password);assert.ok(!JSON.stringify(a.state).includes(tech.digest));
  await a.act('save',{list:'technicians',id:tech.id,item:{...a.state.technicians[0],password:secret()}});
  await worker.refresh();assert.equal(worker.state.viewer.role,'guest');
  h.advance(4*3600000+1);await a.refresh();assert.equal(a.state.viewer.role,'guest');
});
test('guest write permissions, CSRF and cross-account ownership, private notes, customer garage and chat',async t=>{
  const h=harness(t);const a=await h.client(),b=await h.client(),admin=await h.client();
  await a.call('actions',{action:'online'},401,{'x-emdad-csrf':''});
  await a.call('actions',{action:'online'},403,{origin:'https://different.example.test'});
  await a.record('request',rescue(),403);
  await a.login();await b.login('customer','second');await admin.login('admin');
  const r=await a.record('request',{...rescue(),deposit:{status:'waived'},technicianId:'none'});
  assert.equal(r.deposit.status,'pending');assert.equal(r.deposit.amount,80000);assert.equal(r.technicianId,null);
  assert.equal(a.state.garage.length,1);
  await admin.act('note',{id:r.id,text:'staff-only'});
  await a.act('chat',{id:r.id,text:'تست'});assert.equal(a.state.requests[0].chat[0].from,'customer');
  assert.ok(!JSON.stringify(a.state).includes('staff-only'));
  await b.refresh();assert.equal(b.state.garage.length+b.state.requests.length,0);
  await b.act('chat',{id:r.id,text:'other'},403);await b.act('removeCar',{id:a.state.garage[0].id},403);
  await b.pay('deposit',r.code,80000,403);
  await a.act('waive',{id:r.id,reason:'تست'},403);await a.act('customer',{id:b.state.viewer.id,blocked:true},403);
  await a.act('settings',{patch:{deposit:{enabled:false,amount:0}}},403);
  await admin.act('settings',{patch:{deposit:{enabled:false,amount:0}}});
  await a.refresh();assert.equal(a.state.requests[0].deposit.amount,80000);
  const r2=await a.record('request',rescue());assert.equal(r2.deposit.status,'waived');assert.notEqual(r.code,r2.code);
  await a.act('removeCar',{id:a.state.garage[0].id});assert.equal(a.state.garage.length,0);
});
test('contact and review persist, public cannot approve or see customer phones',async t=>{
  const h=harness(t),c=await h.client();const m={phone:phones.customer,name:'نام آزمایشی',text:'پیام آزمایشی برای پشتیبانی',id:secret()};
  const first=await c.record('message',m);const retry=await c.record('message',m);
  assert.equal(first.id,retry.id);assert.equal(h.db().messages.length,1);
  const r=await c.record('review',{...m,approved:true,rating:5});assert.equal(r.approved,false);
  assert.equal(c.state.reviews.length+c.state.messages.length,0);
  const admin=await h.client();await admin.login('admin');
  await admin.act('save',{list:'reviews',id:r.id,item:{approved:true}});
  await c.refresh();assert.equal(c.state.reviews[0].text,m.text);assert.ok(!JSON.stringify(c.state).includes(phones.customer));
});
test('twelve-item basket, exact Toman, no coupon or membership price, out-of-stock race and retired SKU',async t=>{
  const h=harness(t), c=await h.client();await c.login();
  const admin=await h.client();await admin.login('admin');
  await admin.act('customer',{id:c.state.viewer.id,bonusPoints:500});
  const items=prices.map(x=>({batteryId:x.id,price:x.price,qty:1}));
  const o=await c.record('order',{...order(),items,price:101500000,discount:99999,paid:true});
  assert.equal(o.price,101500000);assert.equal(o.paid,false);assert.equal(o.items.length,12);
  await c.record('order',{...order(),price:1},409);
  await c.record('order',{...order(),batteryId:'bt-carpile-74'},409);
  await admin.act('save',{list:'batteries',id:prices[0].id,item:{price:1}},403);
  await admin.act('stock',{id:prices[0].id,stock:'out'});
  await c.record('order',order(),409);await c.pay('order',o.id,101500000,409);
  assert.equal(h.transactions.size,0);
});
test('when credentials are absent or provider fails, real operations are not simulated',async t=>{
  const h=harness(t,{emptyConfig:true}), c=await h.client();
  await c.call('auth/start',{role:'customer',phone:phones.customer},503);
  const o=await c.record('order',order());await c.pay('order',o.id,o.price,503);
  assert.equal(h.db().orders.length,1);assert.equal(h.db().payments.length,0);
  const h2=harness(t); h2.options.smsFail=true;const b=await h2.client();await b.call('auth/start',{role:'customer',phone:phones.customer},502);
  assert.equal(h2.db().users.length,0);
});

test('new SMS invalidates the old device challenge; supplied roles, login codes and profile flags are not credentials',async t=>{
  const h=harness(t),first=await h.client(),second=await h.client();
  const phone=phones.customer;
  const challenge=await first.call('auth/start',{role:'customer',phone,code:'100000'});
  const original=h.sms.get(phone);
  h.advance(61000);const later=await second.call('auth/start',{role:'customer',phone});
  await first.call('auth/confirm',{ticket:challenge.ticket,code:original},400);
  await first.call('auth/confirm',{ticket:later.ticket,code:h.sms.get(phone)},400);
  const before=second.cookie;
  await second.call('auth/confirm',{ticket:later.ticket,code:h.sms.get(phone),role:'owner',phone:phones.owner,blocked:false});
  assert.notEqual(before,second.cookie);assert.equal(second.state.viewer.role,'customer');assert.equal(second.state.viewer.phone,phone);
  const state=await second.refresh();const unchanged=await h.raw('/api/state',{headers:{cookie:second.cookie,'x-emdad-revision':String(state.state.__rev),'x-emdad-csrf':state.csrf}});
  assert.deepEqual(unchanged.json(),{ok:true,unchanged:true});
  assert.ok(unchanged.headers['cache-control'].includes('no-store'));
  h.restart();await second.refresh();assert.equal(second.state.viewer.role,'guest');assert.equal(second.state.users.length,0);
});

test('staff keys, password hashes, config, internal notes, order editing and private customer lists have server-side boundaries',async t=>{
  const h=harness(t);const a=await h.client(),owner=await h.client(),c=await h.client();
  await a.login('admin');await owner.login('owner');await c.login();
  const tech=await h.technician(a);
  const r=await c.record('request',rescue());
  await a.act('note',{id:r.id,text:'internal-only'});
  await owner.act('assign',{id:r.id,techId:tech.state.viewer.id});await tech.refresh();
  for(const who of [owner,tech,c]) {
    await who.act('stock',{id:'bt-azar-50',stock:'out'},403);
    await who.act('save',{list:'payments',item:{kind:'deposit',status:'approved'}},403);
    await who.act('settings',{patch:{status:'offline'}},403);
    await who.act('note',{id:r.id,text:'not allowed'},403);
    assert.ok(!JSON.stringify(who.state).includes('internal-only'));
  }
  assert.deepEqual(owner.state.users,[]);assert.deepEqual(tech.state.messages,[]);
  await a.act('save',{list:'orders',id:'any',item:{paid:true}},403);
  await a.act('settings',{patch:{adminPassword:secret()}},403);
  await a.act('settings',{patch:{status:'offline'}});await c.record('request',rescue(),409);
  await a.act('settings',{patch:{status:'active'}});
  await a.act('save',{list:'technicians',id:tech.state.viewer.id,item:{...a.state.technicians[0],disabled:true}});
  await tech.refresh();assert.equal(tech.state.viewer.role,'guest');
  for(const value of [...Object.values(h.passwords),h.env.ADMIN_PASSWORD_HASH,h.env.OWNER_PASSWORD_HASH,h.env.KAVENEGAR_API_KEY,h.env.ZIBAL_MERCHANT,h.db().technicians[0].digest]) {
    for(const who of [a,c,owner,tech]) assert.equal(JSON.stringify(who.state).includes(value),false);
  }
});

test('optional dispatch SMS destinations are selected by the server; no PII or duplicate notifications for repeated events',async t=>{
  const h=harness(t,{alerts:true});const a=await h.client(),c=await h.client();
  await a.login('admin');await h.technician(a);await c.login();
  const request={...rescue(),id:secret(),to:phones.second,token:phones.customer};
  const r=await c.record('request',request);await c.record('request',request);
  assert.equal(h.notices.length,1);
  const {trackId}=await c.pay('deposit',r.code,r.deposit.amount);
  await h.callback(trackId);await h.callback(trackId);
  assert.deepEqual(h.notices.map(v=>v.receptor),[phones.owner,phones.owner,phones.tech]);
  for (const notice of h.notices) {
    assert.equal(notice.token,r.code.replace('-',''));
    assert.equal(JSON.stringify(notice).includes(phones.customer),false);
  }
});

test('optional shared management PIN is scoped to each role; SMS remains required and sessions stay separate', async t => {
  const { hashPanelPin, validDigest, passwordMatches } = require(path.join(root,'backend/common.js'));
  const value = String(require('node:crypto').randomInt(1000000)).padStart(6,'0');
  const persian = value.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const hashes = await hashPanelPin(persian);
  const h = harness(t);
  assert.equal(validDigest(hashes.ADMIN_PASSWORD_HASH,'admin'),true);
  assert.equal(validDigest(hashes.OWNER_PASSWORD_HASH,'owner'),true);
  assert.equal(validDigest(hashes.OWNER_PASSWORD_HASH,'admin'),false);
  assert.equal(await passwordMatches(value,hashes.ADMIN_PASSWORD_HASH,'tech'),false);
  const relabeled = hashes.OWNER_PASSWORD_HASH.replace('p1.owner.', 'p1.admin.');
  assert.equal(await passwordMatches(value,relabeled,'admin'),false);
  assert.notEqual(hashes.ADMIN_PASSWORD_HASH.split('.')[2],hashes.OWNER_PASSWORD_HASH.split('.')[2]);
  Object.assign(h.env, hashes, { KAVENEGAR_TEMPLATE:'test-login' });
  h.restart();
  const a = await h.client(), owner = await h.client();
  await a.call('auth/start',{role:'admin',phone:phones.owner,password:value},401);
  assert.equal(h.sms.size,0);
  const {ticket} = await a.call('auth/start',{role:'admin',phone:phones.admin,password:persian});
  await a.refresh();
  assert.equal(a.state.viewer.role,'guest');
  const code = h.sms.get(phones.admin);
  await owner.call('auth/confirm',{ticket,code},400);
  await a.call('auth/confirm',{ticket,code:'invalid'},400);
  await a.call('auth/confirm',{ticket,code,role:'owner'});
  assert.equal(a.state.viewer.role,'admin');
  await owner.login('owner','owner',value);
  await owner.act('settings',{patch:{brandShort:'نمونه'}},403);
  await a.act('save',{list:'technicians',item:{name:'همکار آزمایشی',phone:phones.tech,password:value}},400);
  for (const hash of Object.values(hashes)) {
    for (const output of [a.state,owner.state,h.db()]) assert.ok(!JSON.stringify(output).includes(hash));
  }
  h.env.ADMIN_PASSWORD_HASH = hashes.OWNER_PASSWORD_HASH;
  assert.throws(h.restart,/ADMIN_PASSWORD_HASH/);
});

test('no default PIN, no short standard passwords, no PIN-only fallback when SMS fails; limited attempts', async t => {
  const { hashPanelPin, hashPassword } = require(path.join(root,'backend/common.js'));
  const pin = String(require('node:crypto').randomInt(1000000)).padStart(6,'0');
  const h = harness(t);
  const a = await h.client();
  const start = {role:'admin',phone:phones.admin,password:pin};
  await a.call('auth/start', start, 401);
  await assert.rejects(hashPassword(pin));
  for (const invalid of [null,pin.slice(1),pin+'0',pin.slice(1)+'x',Number(pin)]) await assert.rejects(hashPanelPin(invalid));
  h.env.ADMIN_PASSWORD_HASH = pin;
  assert.throws(h.restart, /ADMIN_PASSWORD_HASH/);
  Object.assign(h.env, await hashPanelPin(pin));
  h.restart();
  await a.refresh();
  const wrong = String((Number(pin)+1)%1000000).padStart(6,'0');
  for (let attempt=0; attempt<5; attempt++) await a.call('auth/start',{...start,password:wrong},401);
  await a.call('auth/start', start, 429);
  assert.equal(h.sms.size,0);
  h.advance(600001);
  h.options.smsFail = true;
  await a.call('auth/start', start, 502);
  await a.refresh();
  assert.equal(a.state.viewer.role,'guest');
  h.options.smsFail = false;
  h.advance(61000);
  await a.login('admin','admin',pin);
  delete h.env.KAVENEGAR_API_KEY;
  h.restart();
  await a.refresh();
  await a.call('auth/start', start, 503);
  assert.equal(a.state.viewer.role,'guest');
});

const makeCode = data => 'e1.' + Buffer.from(JSON.stringify(data)).toString('base64url');

test('one private setting keeps existing provider variables when omitted; a shared phone still needs two SMS challenges', async t => {
  const { hashPanelPin } = require(path.join(root,'backend/common.js'));
  const pin = String(require('node:crypto').randomInt(1000000)).padStart(6,'0');
  const h = harness(t);
  const settings = { ADMIN_PHONE:phones.admin, OWNER_PHONE:phones.admin, ...await hashPanelPin(pin) };
  h.env.EMDAD_SETUP = makeCode(settings);
  h.restart();
  const a = await h.client(), owner = await h.client(), guest = await h.client();
  assert.equal(guest.state.availability.smsConfigured, true);
  assert.equal(guest.state.availability.paymentConfigured, true);
  assert.equal(guest.state.configured, undefined);
  await a.login('admin','admin',pin);
  const ownerStart = {role:'owner',phone:phones.admin,password:pin};
  await owner.call('auth/start',ownerStart,429);
  assert.equal(owner.state.viewer.role,'guest');
  h.advance(61000);
  await owner.login('owner','admin',pin);
  await owner.act('settings',{patch:{status:'offline'}},403);
  await a.act('settings',{patch:{EMDAD_SETUP:secret()}},403);
  const outputs = JSON.stringify([a.state, owner.state, guest.state, h.db(), (await h.raw('/api/health')).json()]);
  for (const privateValue of [h.env.EMDAD_SETUP,settings.ADMIN_PASSWORD_HASH,settings.OWNER_PASSWORD_HASH,h.env.KAVENEGAR_API_KEY,h.env.ZIBAL_MERCHANT]) {
    assert.ok(!outputs.includes(privateValue));
  }
  delete h.env.ZIBAL_MERCHANT;
  h.restart();
  await guest.refresh();
  assert.equal(guest.state.availability.paymentConfigured,false);
  assert.equal(guest.state.availability.smsConfigured,true);
});

test('bad setup codes stop startup without revealing secrets or silently retaining earlier credentials', async t => {
  const h = harness(t);
  const {ADMIN_PHONE, OWNER_PHONE, ADMIN_PASSWORD_HASH, OWNER_PASSWORD_HASH} = h.env;
  const settings = {ADMIN_PHONE, OWNER_PHONE, ADMIN_PASSWORD_HASH, OWNER_PASSWORD_HASH};
  const before = h.db();
  for (const bad of [secret(), 'e1.', 'e1.'+'x'.repeat(8193), makeCode(null), makeCode([]), makeCode({}),
    ...[{ADMIN_PHONE:''},{OWNER_PHONE:[OWNER_PHONE]},{ADMIN_PASSWORD_HASH:'short'},{OWNER_PASSWORD_HASH:ADMIN_PASSWORD_HASH},{KAVENEGAR_API_KEY:' '},
      {ZIBAL_MERCHANT:secret()},{ZIBAL_MERCHANT:'zibal',APP_ORIGIN:h.env.APP_ORIGIN},{APP_ORIGIN:'http://shop.example.test'},
      {APP_ORIGIN:`https://${secret()}@shop.example.test`},{APP_ORIGIN:'https://shop.example.test/pay'},
      {REQUIRE_EXISTING_DATA:'false'},{['__proto__']:{status:'active'}},{PIN:secret()}].map(patch => makeCode({...settings,...patch}))]) {
    h.env.EMDAD_SETUP = bad;
    assert.throws(h.restart, error => error.message === 'Invalid EMDAD_SETUP. Recreate it with the offline panel-pin.html file.');
  }
  assert.deepEqual(h.db(),before);
});

test('old sign paths refresh on existing disks; custom photos, titles and emergency line survive', async t => {
  const old = { bgDesktop:'/assets/images/hero-sign-desktop.webp?v=16',bgMobile:'/assets/images/hero-sign-mobile.webp?v=16',
    title:'متن دلخواه',overlayColor:'#011542',overlayOpacity:24 };
  const h = harness(t,{ legacy:{__v:20, batteries:[], homeContent:{hero:old}} });
  const admin = await h.client();
  await admin.login('admin');
  const hero = admin.state.homeContent.hero;
  assert.equal(hero.bgDesktop,'/assets/images/hero-sign-desktop.webp?v=18.7.3');
  assert.equal(hero.bgMobile,'/assets/images/hero-sign-mobile.webp?v=18.7.3');
  assert.equal(hero.title,old.title);
  assert.equal(hero.overlayOpacity,0);
  assert.equal(admin.state.settings.emergencyPhone, '09378330096');
  const previous = {...hero, bgDesktop:'/assets/images/hero-main-sign.webp?v=18.7.2',
    bgMobile:'/assets/images/hero-sign-mobile.webp?v=18.7.2'};
  await admin.act('home',{item:{...admin.state.homeContent,hero:previous}});
  assert.deepEqual(admin.state.homeContent.hero,hero);
  const custom = {...hero,bgMobile:'/assets/images/hero-van.webp',overlayOpacity:18};
  await admin.act('home',{item:{...admin.state.homeContent,hero:custom}});
  await admin.act('settings',{patch:{emergencyPhone:phones.second}});
  h.restart();
  const guest = await h.client();
  assert.deepEqual(guest.state.homeContent.hero,custom);
  assert.equal(guest.state.settings.emergencyPhone,phones.second);
});
