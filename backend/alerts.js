'use strict';
const { randomBytes } = require('node:crypto');
const { mobile, sha } = require('./common');
const { receipt, verified, stage, binding, activeLink } = require('./missions');
const { reasons, missionRef } = require('../shared/mission.mjs');

// The SMS capability itself is never stored in the database. A delayed finish
// ticket keeps only its hash and deadline; if Node restarts, start() replaces
// the unknown hash with a newly generated one before sending it.
function alerts({ env, services, limit, now }) {
  const manager = mobile(env.OWNER_PHONE) || mobile(env.ADMIN_PHONE);
  const timers = new Map();
  const rawKeys = new Map();
  let latest = null;
  const rowKey = (list,id) => list+':'+id;
  function current(list,id,hash) {
    const row = latest?.[list]?.find(r=>r.id===id);
    return row && row.ticket?.hash===hash ? row : null;
  }
  async function send({ phone, type, first, second, third }) {
    try {
      limit('alert:' + phone, 40, 600000);
      if (type === 'reference') await services.sendAlert(phone, first);
      else if (type === 'balance') await services.sendBalance(phone, first, Number(second), third.holder, third.number);
      else await services.sendMission(phone, type, first, second);
      return 'submitted'; // Provider acceptance is not proof of handset delivery.
    } catch {
      console.warn('SMS submission not confirmed:', type);
      return 'unknown';
    }
  }
  function mark(change,list,id,field,hash,status) {
    change(d=>{
      const row=d[list].find(r=>r.id===id);
      if (!row) return;
      if (field==='balanceSms') { if(row.id===hash) row.balanceSms=status; return; }
      const target=row[field];
      if (target && (field==='ticket' ? target.hash : target.id)===hash) target.sms=status;
    });
  }
  async function submit(messages,change) {
    const results=await Promise.all(messages.map(send));
    messages.forEach((m,i)=>{ if(m.field) mark(change,m.list,m.id,m.field,m.match,results[i]); });
  }
  function clear(key) {
    const item=timers.get(key);
    if (item) clearTimeout(item.timer);
    timers.delete(key); rawKeys.delete(key);
  }
  function schedule(message,change) {
    const {list,id,hash,key,sendAt}=message, keyId=rowKey(list,id);
    const old=timers.get(keyId);
    if (old?.hash===hash) return;
    if (old) clearTimeout(old.timer);
    rawKeys.set(keyId,key);
    const item={hash,timer:null,sendAt};
    const run=async()=>{
      clearTimeout(item.timer);
      timers.delete(keyId);
      const row=current(list,id,hash), tech=row&&latest.technicians.find(t=>t.id===row.technicianId);
      const time=now();
      if (!row || row.ticket.sms!=='queued' || !row.ticket.sendAt || !activeLink(row,tech,time) || !verified(latest,row)) {
        rawKeys.delete(keyId); return;
      }
      const wait=row.ticket.sendAt-time;
      if (wait>0) { item.timer=setTimeout(run,Math.min(wait,2147483647));item.timer.unref?.();timers.set(keyId,item);return; }
      const sentAt=time;
      change(d=>{
        const live=d[list].find(r=>r.id===id);
        if (live?.ticket?.hash===hash) { live.ticket.expiresAt=sentAt+12*60*60000;delete live.ticket.sendAt; }
      });
      const result=await send({phone:message.phone,type:'finish',first:key,second:message.ref});
      rawKeys.delete(keyId);
      mark(change,list,id,'ticket',hash,result);
    };
    item.run=run;
    const delay=Math.max(0,Number(message.sendAt)-now());
    item.timer=setTimeout(run,Math.min(delay,2147483647));
    item.timer.unref?.(); timers.set(keyId,item);
  }
  function sync(after,change,keys=new Map()) {
    latest=after;
    const pending=new Map();
    for (const list of ['requests','orders']) for (const row of after[list]) {
      const t=row.ticket;
      if(t?.stage==='finish' && t.sms==='queued' && Number.isFinite(t.sendAt)) pending.set(rowKey(list,row.id),{list,id:row.id,hash:t.hash,sendAt:t.sendAt,phone:mobile(after.technicians.find(x=>x.id===row.technicianId)?.phone),ref:missionRef(row)});
    }
    for (const [key,item] of timers) if(!pending.has(key) || pending.get(key).hash!==item.hash) clear(key);
    for (const [key,m] of pending) {
      const secret=keys.get(key)||rawKeys.get(key);
      if(secret) schedule({...m,key:secret},change);
    }
  }
  function start(read,change) {
    latest=read();
    const pending=[];
    for(const list of ['requests','orders']) for(const row of latest[list]) {
      if(row.ticket?.stage==='finish' && row.ticket.sms==='queued' && Number.isFinite(row.ticket.sendAt)) pending.push({list,id:row.id,oldHash:row.ticket.hash});
    }
    for(const p of pending) {
      const key=randomBytes(16).toString('hex'), hash=sha(key), keyId=rowKey(p.list,p.id);
      rawKeys.set(keyId,key);
      change(d=>{const row=d[p.list].find(r=>r.id===p.id);if(row?.ticket?.hash===p.oldHash) row.ticket.hash=hash;});
    }
    sync(read(),change);
  }
  function prepare(before,after) {
    const enabled=after.settings.missionSms===true && services.missionReady;
    if(!services.alertReady && !enabled && !before.settings.missionSms && !after.settings.paymentCard?.enabled) return;
    const at=now(), messages=[], keys=new Map(), techs=new Map(after.technicians.map(t=>[t.id,t]));
    for(const list of ['requests','orders']) {
      const oldRows=new Map(before[list].map(r=>[r.id,r]));
      for(const row of after[list]) {
        const old=oldRows.get(row.id), tech=techs.get(row.technicianId);
        if(row.ticket && (!enabled || !activeLink(row,tech,at))) delete row.ticket;
        const paid=receipt(row);if(!paid) continue;
        const newPayment=!receipt(old), changed=newPayment || row.technicianId!==old?.technicianId;
        const reply=row.reply && row.reply.id!==old?.reply?.id, resend=row.linkRequestId!==old?.linkRequestId;
        const settled=row.invoicePaid && !old?.invoicePaid, completedRescue=!!row.code && !!row.report && !old?.report;
        if(!(changed||reply||resend||settled||completedRescue)||!verified(after,row)) continue;
        const first=missionRef(row), card=after.settings.paymentCard;
        const due=row.report?Math.max(0,Number(row.report.price||0)-Number(row.deposit?.amount||0)):0;
        if(completedRescue && due>0 && card?.enabled===true && services.balanceReady && mobile(row.phone) && !row.balanceSms) {
          row.balanceSms='queued';messages.push({list,id:row.id,phone:mobile(row.phone),type:'balance',field:'balanceSms',match:row.id,first,second:String(due),third:{holder:card.holder,number:card.number}});
        }
        if(services.alertReady && manager && (newPayment||settled||(reply&&row.reply.code!=='accept'))) messages.push({phone:manager,type:'reference',first});
        if(enabled && reply && mobile(row.phone)) {
          const reason=reasons[row.reply.code];row.reply.sms='queued';
          messages.push({list,id:row.id,phone:mobile(row.phone),field:'reply',match:row.reply.id,type:reason?'decline':'accept',first,second:reason?.sms});
        }
        const type=stage(row);
        if(!type || !(changed||reply||resend) || !binding(tech)) continue;
        const phone=mobile(tech.phone);
        if(enabled) {
          const key=randomBytes(16).toString('hex'),hash=sha(key);
          const isDelayedFinish=type==='finish' && !resend;
          const routeMinutes=Number(row.deposit?.minutes ?? row.routeMinutes ?? 0);
          const delayMinutes=isDelayedFinish?Math.max(5,Math.ceil(Math.max(0,routeMinutes)/2)):0;
          const sendAt=at+delayMinutes*60000;
          row.ticket={hash,binding:binding(tech),stage:type,issuedAt:at,sms:'queued',expiresAt:sendAt+(type==='offer'?30:720)*60000,...(delayMinutes?{sendAt}:{})};
          if(delayMinutes) { const keyId=rowKey(list,row.id);keys.set(keyId,key);messages.push({list,id:row.id,phone,type:'finish',field:'ticket',match:hash,first:key,second:first,sendAt,ref:first,key,deferred:true}); }
          else messages.push({list,id:row.id,phone,type,field:'ticket',match:hash,first:key,second:first});
        } else if(services.alertReady && changed && type==='offer') messages.push({phone,type:'reference',first});
      }
    }
    if(!messages.length) return change=>sync(after,change,keys);
    return change=>{
      latest=after;
      const immediate=messages.filter(m=>!m.deferred);
      if(immediate.length) submit(immediate,change).catch(()=>console.warn('SMS status unavailable'));
      sync(after,change,keys);
    };
  }
  prepare.start=start;
  prepare.runDue=()=>{for(const item of [...timers.values()])if(item.sendAt<=now())item.run?.();};
  prepare.stop=()=>{for(const key of timers.keys())clear(key);};
  return prepare;
}
module.exports={alerts};
