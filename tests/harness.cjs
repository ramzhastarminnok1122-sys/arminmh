// In-process integration tests only. No listener, SMS, bank, customer database or live URL.
const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const inject = require('light-my-request');
const root = path.resolve(process.env.TEST_PACKAGE || path.join(__dirname, '..'));
const { createApp } = require(path.join(root, 'server.js'));
const staffSecrets = { admin: secret(), owner: secret() };
function digest(password) {
  const salt = crypto.randomBytes(32).toString('base64url');
  return `s1.${salt}.${crypto.scryptSync(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024}).toString('base64url')}`;
}
const hashes = {admin:digest(staffSecrets.admin),owner:digest(staffSecrets.owner)};
const host = 'shop.example.test';
const origin = 'https://'+host;
const phones = { admin: '09126514783', owner: '09126514784', tech:'09126514785', otherTech:'09126514786', customer:'09126514787', second:'09126514788' };
function secret() { return crypto.randomBytes(24).toString('base64url'); }
function harness(t, { legacy, emptyConfig = false, alerts = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emdad-mocked-'));
  t.after(() => fs.rmSync(dir, { recursive:true, force:true }));
  const file = path.join(dir, 'database.json');
  if (legacy !== undefined) fs.writeFileSync(file,JSON.stringify(legacy));
  const db = () => JSON.parse(fs.readFileSync(file,'utf8'));
  const passwords = { ...staffSecrets, tech:secret(), otherTech:secret() };
  const env = emptyConfig ? {} : {
    ...(alerts ? { KAVENEGAR_ALERT_TEMPLATE: 'example-assignment' } : {}),
    APP_ORIGIN:origin, KAVENEGAR_API_KEY:secret(), ZIBAL_MERCHANT: secret(),
    ADMIN_PHONE:phones.admin, ADMIN_PASSWORD_HASH:hashes.admin, OWNER_PHONE:phones.owner, OWNER_PASSWORD_HASH:hashes.owner
  };
  let time = Date.now(), app;
  const notices = [], drives = [];
  const sms = new Map(), transactions = new Map();
  const options = { driveSeconds:180, driveDistance:1650, smsFail:false, verifyFail:false, expectedServices:env };
  async function transport(url, request) {
    const expected = options.expectedServices;
    if (request.method === 'GET') {
      const route = new URL(url);
      drives.push(route);
      if (options.drive) return options.drive(route,request);
      return Response.json({ code:'Ok', routes:[{ duration:options.driveSeconds, distance:options.driveDistance }], waypoints:[{distance:8},{distance:12}] });
    }
    assert.equal(request.method,'POST');
    if (url.startsWith('https://api.kavenegar.com/')) {
      assert.ok(url === `https://api.kavenegar.com/v1/${encodeURIComponent(expected.KAVENEGAR_API_KEY)}/verify/lookup.json`);
      const form = new URLSearchParams(request.body);
      if ((alerts && form.get('template') === expected.KAVENEGAR_ALERT_TEMPLATE) ||
          ['emdad-job','emdad-finish','emdad-moving','emdad-reassign','emdad-balance'].includes(form.get('template'))) {
        notices.push(Object.fromEntries(form));
        if (options.notice) return options.notice(Object.fromEntries(form));
        return Response.json({return:{status:200},entries:[{status:1}]});
      }
      assert.equal(form.get('template'),expected.KAVENEGAR_TEMPLATE || 'chabahar-auth');
      if (options.smsFail) return Response.json({return:{status:401}});
      sms.set(form.get('receptor'),form.get('token'));
      return Response.json({ return:{status:200}, entries:[{status:1}] });
    }
    assert.ok(url.startsWith('https://gateway.zibal.ir/v1/'));
    const data = JSON.parse(request.body);
    assert.equal(data.merchant,expected.ZIBAL_MERCHANT);
    if (url.endsWith('/request')) {
      assert.ok(data.callbackUrl.startsWith(origin+'/api/zibal/return/'));
      const trackId = String(100001 + transactions.size);
      transactions.set(trackId,{...data,trackId,refNumber:trackId+'222', mode:'success', verifies:0});
      return Response.json({result:100,trackId});
    }
    const tx = transactions.get(String(data.trackId));
    assert.ok(tx);
    if (options.verifyFail) throw Error('provider timed out');
    const result = { amount:tx.amount,refNumber:tx.refNumber,orderId:tx.orderId,trackId:tx.trackId };
    if (url.endsWith('/verify')) {
      tx.verifies++;
      if (tx.mode !== 'success') return Response.json({result:tx.mode === 'already' ? 201 : 202});
      return Response.json({...result,result:100,status:1});
    }
    assert.ok(url.endsWith('/inquiry'));
    return Response.json({...result,result:100,status:({cancel:3,already:1,pending:-1})[tx.mode]});
  }
  function restart() { app?.locals.stopScheduled?.(); app = createApp({dir,env:{OSRM_BASE_URL:'https://routing.example.test',...env},transport,now:()=>time}); }
  restart();
  async function raw(url, {method='GET',headers={},payload} = {}) {
    return inject(app,{method,url,headers:{host, 'x-forwarded-proto':'https', ...headers},payload,remoteAddress:'192.0.2.20'});
  }
  async function client() {
    let state, csrf, cookie;
    async function call(url, body, status = 200, custom = {}) {
      const response = await raw('/api/'+url,{method:body?'POST':'GET', payload:body,
        headers:{...(cookie?{cookie}:{}),...(body?{origin,'x-emdad-csrf':csrf}:{}),...custom}});
      const r = response.json();
      assert.equal(response.statusCode,status,`${url} -> ${response.statusCode}: ${r.error || ''}`);
      if (response.headers['set-cookie']) {
        const c = String(response.headers['set-cookie']);
        for (const part of ['__Host-', 'HttpOnly', 'Secure', 'SameSite=Lax']) assert.ok(c.includes(part));
        cookie = c.split(';')[0];
      }
      if (r.state) { state = r.state; csrf = r.csrf; }
      return r;
    }
    async function login(role = 'customer', alias = role, pw = passwords[alias]) {
      const phone = phones[alias];
      const start = await call('auth/start',{ role, phone, password:pw });
      assert.ok(!Object.hasOwn(start,'code') && !Object.hasOwn(start,'otp'));
      const code = sms.get(phone);
      assert.match(code,/^\d{6}$/);
      await call('auth/confirm',{ ticket:start.ticket, code, name:'نام آزمایشی' });
      assert.equal(state.viewer.role, role);
    }
    const refresh = () => call('state');
    async function quote({location,zone},status) {
      return (await call('rescue-quote',{location,zone},status)).quote;
    }
    async function request(input=rescue(),status) {
      const {quoteId,amount,zone}=await quote(input);
      const record = {id:secret(),...input,quoteId,quotedAmount:amount,zone};
      return (await call('customer-record',{kind:'request',record},status)).record;
    }
    await refresh();
    return { call, login, refresh, quote, request, get state() { return state; }, get cookie(){return cookie;},
      act:(action, data = {}, status) => call('actions',{action,...data}, status),
      record:async (kind,record,status)=>(await call('customer-record',{kind,record:{id:secret(),...record}},status)).record,
      pay:async (kind,orderId,toman,status)=>(await call('zibal/request',{kind,orderId,amount:toman*10},status)).data };
  }
  async function technician(admin, alias='tech') {
    await admin.act('save', { list:'technicians',item:{name:'همکار آزمایشی',phone:phones[alias],password:passwords[alias],online:true,rating:5} });
    const tech = await client();
    await tech.login('tech',alias);
    return tech;
  }
  async function callback(track, success='1') {
    const tx = transactions.get(String(track));
    const res = await raw(new URL(tx.callbackUrl).pathname+`?trackId=${track}&success=${success}`);
    assert.equal(res.statusCode,303, res.statusMessage);
    return res.headers.location;
  }
  return { client, raw, env, restart, dir, file, db, sms, notices, drives, transactions, technician, callback, options, passwords, advance:(ms)=>time+=ms, getTime:()=>time, runScheduled:()=>app.locals.runScheduled?.() };
}
function order(phone=phones.customer) { return { phone, name:'نام آزمایشی',address:'نشانی تستی چابهار', batteryId:'bt-azar-50',price:5350000 }; }
function rescue() { return { name:'نام آزمایشی',phone:phones.customer, problem:'تست باتری', vehicle:{brand:'پژو',model:'پارس',year:'1401'}, location:{desc:'نشانی تستی چابهار',lat:25.31,lng:60.64} }; }
module.exports = { root, harness, secret, phones, order, rescue, origin };
