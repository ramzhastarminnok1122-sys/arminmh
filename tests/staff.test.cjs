// Exercise the packaged server with synthetic credentials and temporary private disks.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { root, harness, phones, secret, rescue } = require('./harness.cjs');
const { hashPanelPin, passwordMatches } = require(path.join(root,'backend/common.js'));

// Independent equivalent of the offline tool. Do not cache or print a setup code.
const passwords = { admin:secret(), owner:secret() };
function directHash(role) {
  const salt = `d1.${role}.${crypto.randomBytes(32).toString('base64url')}`;
  const key = crypto.scryptSync(passwords[role],salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});
  return salt+'.'+key.toString('base64url');
}
const panels = { ADMIN_PASSWORD_HASH:directHash('admin'), OWNER_PASSWORD_HASH:directHash('owner') };
const setup = (values, version = 'e2') => version+'.'+Buffer.from(JSON.stringify(values)).toString('base64url');
function enable(h) {
  h.env.EMDAD_SETUP = setup(panels);
  h.restart();
}
async function login(h,role,password=passwords[role]) {
  const client = await h.client();
  await client.call('auth/password',{role,password});
  assert.equal(client.state.viewer.role,role);
  return client;
}
const technician = (h,key) => ({ name:'همکار آزمایشی', phone:phones[key], password:h.passwords[key], online:true });
const save = (client,item,status) => client.act('save',{list:'technicians',id:item.id,item},status);

test('password-only is an explicit deployment choice, never a fallback for e1, a missing phone, PIN or SMS failure', async t => {
  const h = harness(t);
  const legacy = { ...h.env };
  const pin = String(crypto.randomInt(1000000)).padStart(6,'0');
  const hashes = await hashPanelPin(pin);
  const c = await h.client();
  assert.equal(c.state.availability.directStaff,false);
  for (const role of ['admin','owner','tech']) {
    await c.call('auth/password',{role,password:h.passwords[role],directStaff:true},403);
  }
  h.env.EMDAD_SETUP = setup({ ...legacy, ...hashes },'e1');
  h.restart();
  h.options.smsFail = true;
  await c.refresh();
  await c.call('auth/start',{role:'admin',phone:phones.admin,password:pin},502);
  await c.call('auth/password',{role:'admin',password:pin},403);
  assert.equal(c.state.viewer.role,'guest');
  // Removing fields or changing the envelope cannot turn an old secret into a direct login.
  for (const bad of [
    setup(panels,'e1'), setup(panels,'e3'), setup(hashes), setup({}),
    setup({ADMIN_PASSWORD_HASH:legacy.ADMIN_PASSWORD_HASH, OWNER_PASSWORD_HASH:legacy.OWNER_PASSWORD_HASH}),
    setup({ ...panels, OWNER_PASSWORD_HASH:panels.ADMIN_PASSWORD_HASH }),
    setup({ ...panels, ADMIN_PHONE:phones.admin }), setup({ ...panels, OWNER_PHONE:phones.owner }),
    setup({ ...panels, directStaff:'true' }), setup({ ...panels, ADMIN_PASSWORD_HASH:pin }),
    setup({ ...panels, OWNER_PASSWORD_HASH:hashes.OWNER_PASSWORD_HASH }),
    setup({ ...panels, ADMIN_PHONE:phones.admin, OWNER_PHONE:phones.owner },'e1')
  ]) {
    h.env.EMDAD_SETUP = bad;
    assert.throws(h.restart,/^Error: Invalid EMDAD_SETUP\./);
  }
  const relabeled = panels.OWNER_PASSWORD_HASH.replace('d1.owner.','d1.admin.');
  assert.equal(await passwordMatches(passwords.owner,relabeled,'admin',true),false);
  assert.equal(await passwordMatches(passwords.owner,panels.OWNER_PASSWORD_HASH,'owner'),false);
  assert.equal(await passwordMatches(pin,hashes.ADMIN_PASSWORD_HASH,'admin',true),false);
  delete h.env.EMDAD_SETUP;
  delete h.env.ADMIN_PHONE;
  assert.throws(h.restart,/ADMIN_PHONE/);
});

test('independent manager logins work without phones or SMS, rotate sessions and never authorize customer or role changes', async t => {
  const h = harness(t,{emptyConfig:true});
  enable(h);
  const a = await h.client();
  assert.equal(a.state.availability.directStaff,true);
  assert.equal(a.state.availability.smsConfigured,false);
  assert.equal(a.state.availability.paymentConfigured,false);
  const cookie = a.cookie, {csrf} = await a.refresh();
  const input = {role:'admin',password:passwords.admin};
  await a.call('auth/password',input,401,{'x-emdad-csrf':''});
  await a.call('auth/password',input,403,{origin:'https://other.example.test'});
  await a.call('auth/password',{...input,role:'customer'},403);
  await a.call('auth/password',{...input,role:'owner'},401);
  await a.call('auth/password',{...input,password:passwords.owner},401);
  await a.call('auth/password',{...input,password:secret().slice(0,6)},401);
  for (const role of ['admin','owner','tech']) await a.call('auth/start',{...input,role,phone:phones[role]},403);
  await a.call('auth/start',{role:'customer',phone:phones.customer},503);
  const result = await a.call('auth/password',input);
  assert.ok(result.csrf !== csrf && a.cookie !== cookie && !result.ticket);
  assert.deepEqual(a.state.viewer,{role:'admin',id:'admin',name:'مدیر'});
  assert.equal((await h.raw('/api/state',{headers:{cookie}})).json().state.viewer.role,'guest');
  await a.call('actions',{action:'settings',patch:{status:'offline'}},401,{'x-emdad-csrf':csrf});
  await a.call('auth/password',{role:'owner',password:passwords.owner},403);
  const o = await login(h,'owner');
  await o.act('settings',{patch:{status:'offline'}},403);
  await save(o,technician(h,'tech'),403);
  await a.act('settings',{patch:{directStaff:false}},403);
  const outputs = JSON.stringify([a.state,o.state,h.db()]);
  for (const v of [h.env.EMDAD_SETUP,...Object.values(panels),...Object.values(passwords)]) assert.ok(!outputs.includes(v));
  await a.call('auth/logout',{});
  assert.equal(a.state.viewer.role,'guest');
  h.advance(4*3600000+1);
  await o.refresh();
  assert.equal(o.state.viewer.role,'guest');
  assert.equal(h.sms.size,0);
});

test('individual technician passwords identify only their own work; customer OTP and optional operational alerts still work', async t => {
  const h = harness(t,{alerts:true});
  enable(h);
  const a = await login(h,'admin');
  const first = technician(h,'tech'), second = technician(h,'otherTech');
  await save(a,{...first,password:secret().slice(0,6)},400);
  await save(a,first);
  await save(a,{...second,password:first.password},409);
  await save(a,second);
  const row = key => a.state.technicians.find(t => t.phone === phones[key]);
  const id1 = row('tech').id, id2 = row('otherTech').id;
  const guest = await h.client();
  assert.deepEqual(guest.state.technicians,[]);
  // Client-supplied numbers or record IDs cannot select a different worker.
  await guest.call('auth/password',{role:'tech',password:first.password,id:id2,phone:second.phone});
  assert.equal(guest.state.viewer.id,id1);
  assert.deepEqual(guest.state.technicians.map(t => t.id),[id1]);
  const worker2 = await login(h,'tech',second.password);
  assert.equal(worker2.state.viewer.id,id2);
  assert.equal(h.sms.size,0);
  const c = await h.client();
  await c.call('auth/password',{role:'customer',password:secret()},403);
  await c.login();
  assert.deepEqual([...h.sms.keys()],[phones.customer]);
  const request = await c.request();
  await a.act('assign',{id:request.id,techId:id1});
  const {trackId} = await c.pay('deposit',request.code,request.deposit.amount);
  await h.callback(trackId);
  await worker2.refresh();
  await guest.refresh();
  assert.equal(guest.state.requests[0].id,request.id);
  assert.deepEqual(worker2.state.requests,[]);
  assert.deepEqual(h.notices.map(n => n.receptor),[phones.owner,phones.tech]);
  const db = h.db();
  const views = JSON.stringify([guest.state,worker2.state,a.state,c.state]);
  for (const key of [db.techLookupSalt,...db.technicians.flatMap(t => [t.digest,t.entryTag])]) {
    assert.ok(key && !views.includes(key));
  }
  for (const pw of [first.password,second.password]) assert.ok(!JSON.stringify(db).includes(pw) && !views.includes(pw));
  h.restart();
  const admin = await login(h,'admin');
  const tech = await login(h,'tech',first.password);
  assert.equal(tech.state.viewer.id,id1);
  const fresh = secret();
  await save(admin,{...row('tech'),password:fresh});
  await tech.refresh();
  assert.equal(tech.state.viewer.role,'guest');
  await tech.call('auth/password',{role:'tech',password:first.password},401);
  await tech.call('auth/password',{role:'tech',password:fresh});
  assert.equal(tech.state.viewer.id,id1);
  await save(admin,{...row('tech'),disabled:true});
  await tech.refresh();
  assert.equal(tech.state.viewer.role,'guest');
  await tech.call('auth/password',{role:'tech',password:fresh},401);
  await save(admin,{...row('otherTech'),password:fresh},409);
  const other = await login(h,'tech',second.password);
  await admin.act('remove',{list:'technicians',id:id2});
  await other.refresh();
  assert.equal(other.state.viewer.role,'guest');
  await other.call('auth/password',{role:'tech',password:second.password},401);
});

test('switching from SMS requires an explicit technician reset, preserves jobs and does not silently promote legacy passwords', async t => {
  const h = harness(t);
  const a = await h.client();
  await a.login('admin');
  const worker = await h.technician(a);
  const techId = worker.state.viewer.id;
  const customer = await h.client();
  await customer.login();
  const r = await customer.request();
  await a.act('assign',{id:r.id,techId});
  enable(h);
  const admin = await login(h,'admin');
  const old = admin.state.technicians[0];
  assert.equal(old.configured,false);
  assert.equal(old.online,false);
  assert.equal(admin.state.requests[0].technicianId,techId);
  await worker.refresh();
  assert.equal(worker.state.viewer.role,'guest');
  await worker.call('auth/password',{role:'tech',password:h.passwords.tech},401);
  await save(admin,{...old,online:true,configured:true,entryTag:secret()},400);
  const password = secret();
  await save(admin,{...old,online:true,password});
  const restored = await login(h,'tech',password);
  assert.equal(restored.state.viewer.id,techId);
  assert.equal(restored.state.requests[0].id,r.id);
  delete h.env.EMDAD_SETUP;
  h.restart();
  await restored.refresh();
  await restored.call('auth/password',{role:'tech',password},403);
  await restored.login('tech','tech',password);
  const smsAdmin = await h.client();
  await smsAdmin.login('admin');
  const replacement = secret();
  await save(smsAdmin,{...smsAdmin.state.technicians[0],password:replacement});
  enable(h);
  await restored.refresh();
  for (const pw of [password,replacement]) await restored.call('auth/password',{role:'tech',password:pw},401);
  assert.equal(h.db().technicians[0].online,false);
});

test('direct login has a shared retry limit across sessions; ambiguous technician indexes fail closed', async t => {
  const h = harness(t,{emptyConfig:true});
  enable(h);
  const body = {role:'admin',password:passwords.admin};
  for (let i=0; i<10; i++) {
    const c = await h.client();
    await c.call('auth/password',{...body,password:''},401);
  }
  const c = await h.client();
  const result = await c.call('auth/password',body,429);
  assert.equal(result.retryAfter,600);
  h.advance(600001);
  await c.call('auth/password',body);
  await save(c,technician(h,'tech'));
  const healthy = h.db();
  const bad = structuredClone(healthy);
  bad.technicians.push({...bad.technicians[0],id:secret(),phone:phones.otherTech});
  fs.writeFileSync(h.file,JSON.stringify(bad));
  assert.throws(h.restart,/Invalid technician login index/);
  delete healthy.techLookupSalt;
  fs.writeFileSync(h.file,JSON.stringify(healthy));
  assert.throws(h.restart,/Invalid technician login index/);
});

test('e2 works without a manager phone: technician links are independent of customer OTP', async t => {
  const h=harness(t);
  delete h.env.OWNER_PHONE;
  delete h.env.ADMIN_PHONE;
  h.env.EMDAD_SETUP=setup({...panels,APP_ORIGIN:h.env.APP_ORIGIN,KAVENEGAR_API_KEY:h.env.KAVENEGAR_API_KEY,ZIBAL_MERCHANT:h.env.ZIBAL_MERCHANT});
  h.restart();
  const a=await login(h,'admin');
  await save(a,technician(h,'tech'));
  await a.act('settings',{patch:{missionSms:true}});
  const customer=await h.client();
  await customer.login();
  const job=await customer.request();
  const {trackId}=await customer.pay('deposit',job.code,job.deposit.amount);
  await h.callback(trackId);
  assert.deepEqual(h.notices.map(n=>[n.template,n.receptor]),[['emdad-job',phones.tech]]);
  assert.deepEqual([...h.sms.keys()],[phones.customer]);
  assert.equal(a.state.settings.missionSms,true);
  // The protected panel can still finish the work and consumes any live grant.
  const tech=await login(h,'tech',h.passwords.tech);
  await tech.act('advance',{id:job.id,status:'enroute'});
  await tech.act('advance',{id:job.id,status:'arrived'});
  assert.equal(h.db().requests[0].ticket.stage,'finish');
  await tech.act('report',{id:job.id,price:780000,batteryId:null,oldState:'بررسی شد'});
  assert.ok(!h.db().requests[0].ticket);
  assert.equal(h.notices.length,2); // the delayed finish SMS is cancelled when work is completed first
});
test('admin can create, edit, remove and retain custom batteries with price history',async t=>{
 const h=harness(t), a=await h.client();await a.login('admin');
 const item={brand:'آزمایشی',model:'۶۵ آمپر تست',capacity:65,cca:600,type:'AGM',warranty:24,price:6900000,stock:'in',suitable:'خودروی تست',image:'/assets/images/battery-product.webp',active:true};
 await a.act('save',{list:'batteries',item});
 const b=h.db().batteries.find(x=>x.brand==='آزمایشی');assert.ok(b?.custom);assert.equal(b.price,item.price);
 await h.restart();const a2=await h.client();await a2.login('admin');assert.ok(a2.state.batteries.some(x=>x.id===b.id));
 await a2.act('save',{list:'batteries',id:b.id,item:{...b,price:7100000}});
 assert.equal(h.db().priceHistory[0].old,6900000);assert.equal(h.db().priceHistory[0].price,7100000);
 await a2.act('remove',{list:'batteries',id:b.id});assert.ok(!h.db().batteries.some(x=>x.id===b.id));assert.ok(h.db().retiredBatteries.some(x=>x.id===b.id));
});
