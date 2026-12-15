'use strict';
const { check, id } = require('./common');

// v20 and v21 could contain browser-written payment flags. Keep the original history, but neither
// collect again nor authorize fulfilment on the strength of those flags. No browser can lift a hold.
const kinds = ['order','deposit','service'];
const byRef = (d, kind, ref) => kind === 'order' ? d.orders.find(o => o.id === ref) : d.requests.find(r => r.code === ref);
const approved = p => p.paid || ['approved','paid'].includes(p.status);
function claimed(row, kind) {
  if (kind === 'deposit') return row.deposit && approved(row.deposit);
  if (row.paymentRef || row.paidAt || row.paid) return true;
  if (kind === 'order') return /^پرداخت شد/.test(row.status);
  const covered = row.report && row.deposit && approved(row.deposit) && Number(row.deposit.amount) >= Number(row.report.price);
  return !covered && (row.invoicePaid || row.status === 'approved');
}
function hold(row, kind) {
  if (!row) return;
  row.legacyCheck = true;
  row.legacyHolds ||= [];
  if (!row.legacyHolds.includes(kind)) row.legacyHolds.push(kind);
}
function release(row, kind) {
  row.legacyHolds = row.legacyHolds.filter(k => k !== kind);
  if (!row.legacyHolds.length) {
    delete row.legacyHolds;
    delete row.legacyCheck;
  }
}
function quarantine(d) {
  for (const row of [...d.orders, ...d.requests]) {
    delete row.legacyCheck;
    delete row.legacyHolds;
    delete row.guestHash;
    delete row.retryHash;
    if (row.technicianId && !d.technicians.some(t => t.id === row.technicianId)) row.technicianId = null;
  }
  for (const row of d.orders) if (claimed(row, 'order')) hold(row,'order');
  for (const row of d.requests) {
    if (claimed(row,'deposit')) hold(row,'deposit');
    if (claimed(row,'service')) hold(row,'service');
  }
  const tracks = new Set(d.gatewayIntents.map(i => String(i.trackId)));
  for (const p of d.payments) {
    if (!kinds.includes(p.kind) || !p.refId || (!approved(p) && p.status !== 'pending')) continue;
    const row = byRef(d,p.kind,p.refId);
    if (!row) continue;
    hold(row,p.kind);
    // Older releases retained only the last 300 intents. A receipt can still identify the bank inquiry.
    if (p.gateway === 'zibal' && /^\d{1,25}$/.test(p.trackId) && !tracks.has(String(p.trackId))) {
      d.gatewayIntents.push({trackId:String(p.trackId),refId:p.refId,kind:p.kind,amount:Number(p.amount)*10,status:p.status,createdAt:p.at});
      tracks.add(String(p.trackId));
    }
  }
  for (const i of d.gatewayIntents) {
    delete i.nonce;
    delete i.gatewayOrderId;
    if (!kinds.includes(i.kind) || !i.refId || ['failed','rejected','cancelled'].includes(i.status)) continue;
    if (i.trackId != null) i.trackId = String(i.trackId);
    i.legacyStatus = i.status;
    i.status = 'legacy-review';
    hold(byRef(d,i.kind,i.refId),i.kind);
  }
}
const tracked = (d, track) => d.gatewayIntents.find(i => i.trackId === track && i.status === 'legacy-review');
const mismatch = 'تطبیق بانکی این پرداخت قدیمی ممکن نشد. تا بررسی دستی، دوباره وجه نگیرید.';
function legacyAmount(r, kind) {
  if (kind === 'order') return Number(r.price);
  if (kind === 'deposit') return Number(r.deposit?.amount);
  check(!r.legacyHolds.includes('deposit'),409,'اول بیعانهٔ همین پرونده را بررسی کنید.');
  return Number(r.report?.price) - (claimed(r,'deposit') ? Number(r.deposit.amount) : 0);
}
async function reconcile({db,services,now}, trackId) {
  check(/^\d{1,25}$/.test(trackId) && tracked(db.read(),trackId),404,'تراکنش یافت نشد.');
  // Inquiry only. Never initiate or confirm an old charge using an identifier from the imported disk.
  const response = await services.zibal('inquiry',{trackId});
  return db.change(d => {
    const i = tracked(d,trackId);
    check(i && d.gatewayIntents.filter(x => x.trackId === trackId).length === 1,409,mismatch);
    const {kind, refId} = i;
    const row = byRef(d,kind,refId);
    check(row?.legacyHolds?.includes(kind),409,mismatch);
    const amount = legacyAmount(row,kind);
    check(Number.isSafeInteger(amount) && amount > 0 && Number(i.amount) === amount*10 &&
      Number(response.result) === 100 && Number(response.amount) === amount*10 &&
      String(response.orderId) === refId && (response.trackId == null || String(response.trackId) === trackId),409,mismatch);
    const others = d.gatewayIntents.some(x => x !== i && x.kind === kind && x.refId === refId && x.status === 'legacy-review');
    const payments = d.payments.filter(p => p.kind === kind && p.refId === refId && (approved(p) || p.status === 'pending'));
    if (Number(response.status) !== 1) {
      check([3,4,5,6,7,8,9,10,11,12,21].includes(Number(response.status)) && i.legacyStatus === 'pending'
        && !claimed(row,kind) && !payments.length,409,mismatch);
      Object.assign(i,{status:'failed',checkedAt:now()});
      if (!others) release(row,kind);
      return {status:i.status,kind,refId};
    }
    const ref = String(response.refNumber);
    const prior = payments[0];
    const priorRef = kind === 'deposit' ? row.deposit?.ref : row.paymentRef;
    check(!others && /^\d{1,40}$/.test(ref) && (!priorRef || String(priorRef) === ref) && payments.length <= 1,409,mismatch);
    if (prior) check(String(prior.trackId) === trackId && Number(prior.amount) === amount && (!prior.refCode || String(prior.refCode) === ref),409,mismatch);
    check(!d.payments.some(p => p !== prior && (String(p.trackId) === trackId || String(p.refCode) === ref)),409,mismatch);
    const at = now();
    if (kind === 'deposit') Object.assign(row.deposit,{ status:'approved', paid:true, ref, amount });
    else {
      row.paymentRef = ref;
      row.paidAt ||= prior?.at || at;
      if (kind === 'order') {
        row.paid = true;
        if (!row.deliveredAt && !/تحویل/.test(row.status)) row.status = 'پرداخت شد — در حال آماده‌سازی';
      } else row.invoicePaid = true;
    }
    const receipt = prior || {id:id(),kind,refId,amount,trackId,name:row.name,phone:row.phone,at,label:row.batteryLabel || row.code};
    Object.assign(receipt,{ status:'approved', paid:true, gateway:'zibal', refCode:ref, updatedAt:at });
    if (!prior) d.payments.unshift(receipt);
    Object.assign(i,{status:'approved',refNumber:ref,verifiedAt:at});
    release(row,kind);
    return { status:i.status, kind, refId };
  });
}
module.exports = { quarantine, reconcile, release };
