'use strict';
const { check, permit, staff, id, token, same } = require('./common');
const { owns } = require('./visibility');
const { reconcile } = require('./legacy');
const { orderItems, cleared, paidDeposit, activeTech, selectTech } = require('./records');

const trackOk = v => (typeof v === 'string' || Number.isSafeInteger(v)) && /^[1-9]\d{0,24}$/.test(String(v));
const target = (d, kind, ref) => kind === 'order' ? d.orders.find(o => o.id === ref) : d.requests.find(r => r.code === ref);
const open = (d, kind, ref) => d.gatewayIntents.find(i => i.refId === ref && i.kind === kind && ['pending','review','legacy-review'].includes(i.status));
function amountDue(d, kind, ref, newPayment) {
  const r = target(d, kind, ref);
  check(r && !r.legacyCheck && !d.payments.some(p => p.kind === kind && p.refId === ref && (p.status === 'approved' || p.paid)), 409, 'این فاکتور بسته است یا به بررسی پشتیبانی نیاز دارد.');
  let value;
  if (kind === 'order') {
    check(!r.paid && !r.paidAt && !r.paymentRef && !r.deliveredAt && !/لغو|تحویل/.test(r.status), 409, 'این سفارش قابل پرداخت نیست.');
    if (newPayment) orderItems(d,r);
    value = r.price;
  } else if (kind === 'deposit') {
    check(!r.report && !cleared(r) && ['pending','rejected'].includes(r.deposit?.status), 409, 'بیعانه نیاز به پرداخت ندارد.');
    value = r.deposit.amount;
  } else {
    check(kind === 'service' && r.report && r.status === 'done' && cleared(r) && !r.invoicePaid && !r.paymentRef, 409, 'فاکتور نهایی آمادهٔ پرداخت نیست.');
    value = r.report.price - (paidDeposit(r) ? r.deposit.amount : 0);
  }
  check(Number.isSafeInteger(value) && value > 0 && Number.isSafeInteger(value*10), 409, 'مبلغ پرداخت معتبر نیست.');
  return value * 10;
}
function settle(db, intent, result, now) {
  return db.change(d => {
    const i = d.gatewayIntents.find(x => x.trackId === intent.trackId);
    check(i?.status === 'pending' && i.amount === amountDue(d,i.kind,i.refId,false), 409, 'تغییر فاکتور؛ با پشتیبانی تماس بگیرید.');
    const ref = String(result.refNumber);
    check(!d.payments.some(p => String(p.trackId) === i.trackId || (p.gateway === 'zibal' && String(p.refCode) === ref)), 409, 'رسید تکراری؛ نیاز به بررسی پشتیبانی است.');
    const r = target(d,i.kind,i.refId);
    const toman = i.amount/10;
    if (i.kind === 'order') {
      const tech = selectTech(d);
      Object.assign(r, { paid: true, paidAt: now, paymentRef: ref, status: tech ? 'پرداخت شد — منتظر پاسخ امدادگر' : 'پرداخت شد — در حال آماده‌سازی', technicianId: tech?.id || null });
    } else if (i.kind === 'deposit') {
      r.deposit = { ...r.deposit, status: 'approved', paid: true, ref, paidAt: now };
      const tech = d.technicians.find(t => t.id === r.technicianId && activeTech(t)) || selectTech(d);
      if (tech) {
        r.technicianId = tech.id;
        if (r.status !== 'assigned') (r.timeline ||= []).push({ status: 'assigned', at: now });
        r.status = 'assigned';
      } else if (r.technicianId) {
        r.technicianId = null;
        r.status = 'reviewing';
        (r.timeline ||= []).push({ status: 'reviewing', at: now });
      }
    } else Object.assign(r, { invoicePaid:true, paymentRef:ref, paidAt:now });
    r.updatedAt = now;
    d.payments.unshift({ id: id(), kind:i.kind, refId:i.refId, amount:toman, status:'approved', paid:true, trackId:i.trackId,
      gateway:'zibal', refCode:ref, name:r.name, phone:r.phone, label:r.batteryLabel || r.code, at:now, updatedAt:now });
    Object.assign(i, { status:'approved', refNumber:ref, verifiedAt:now });
    return i;
  });
}
function matches(i, data) {
  return Number(data.amount) === i.amount &&
    String(data.orderId) === i.gatewayOrderId &&
    (data.trackId == null || String(data.trackId) === i.trackId);
}
function createGateway({ db, services, auth, now }) {
  const issuing = new Set();
  const checking = new Map();
  const lookup = key => db.read().gatewayIntents.find(x => x.trackId === key && x.gatewayOrderId && x.nonce);
  async function performCheck(i) {
    if (i.status !== 'pending') return i;
    // Browser success, failure and amount are all untrusted. Only the bank can end a pending attempt.
    const call = name => services.zibal(name, { trackId:i.trackId });
    let response = await call('verify');
    const verified = Number(response.result) === 100;
    let success = verified && Number(response.status) === 1;
    const mismatch = verified && ((response.amount != null && Number(response.amount) !== i.amount) ||
      (response.orderId != null && String(response.orderId) !== i.gatewayOrderId) ||
      (response.trackId != null && String(response.trackId) !== i.trackId));
    if (!mismatch && (!success || !response.refNumber || response.orderId == null || response.amount == null)) {
      // Covers cancelled, delayed, and already-verified (201) transactions after a lost response.
      response = await call('inquiry');
      if (Number(response.result) !== 100) return i;
      if (!verified && [3,4,5,6,7,8,9,10,11,12,21].includes(Number(response.status)) && matches(i,response)) {
        return db.change(d => {
          const current = d.gatewayIntents.find(x => x.trackId === i.trackId);
          if (current.status === 'pending') { current.status = 'failed'; current.checkedAt = now(); }
          return current;
        });
      }
      if (!verified && Number(response.status) === -1 && matches(i,response)) return {...i,resumable:true};
      success = Number(response.status) === 1;
    }
    if (!success && !mismatch) return i;
    if (!mismatch && matches(i,response) && trackOk(response.refNumber)) {
      try { return settle(db, i, response, now()); }
      catch (err) { if (err.status !== 409) throw err; }
    }
    db.change(d => { d.gatewayIntents.find(x => x.trackId === i.trackId).status = 'review'; });
    check(false, 409, 'مغایرت در تأیید درگاه؛ دوباره پرداخت نکنید. با پشتیبانی تماس بگیرید.');
  }
  function verify(track) {
    const i = lookup(track);
    check(i, 404, 'تراکنش معتبر نیست.');
    if (!checking.has(track)) checking.set(track, performCheck(i).finally(() => checking.delete(track)));
    return checking.get(track);
  }
  async function initiate(req) {
    const { kind, orderId: ref, amount } = req.body;
    check(['order','deposit','service'].includes(kind) && typeof ref === 'string' && ref.length <= 100);
    permit(owns(req.session, target(db.read(), kind, ref), kind === 'order'));
    const due = amountDue(db.read(),kind,ref,true);
    check(due === amount, 409, 'مبلغ با فاکتور یکسان نیست؛ صفحه را تازه کنید.');
    const key = `${kind}:${ref}`;
    check(!issuing.has(key), 409, 'پرداخت در حال ایجاد است؛ کمی صبر کنید.');
    issuing.add(key);
    try {
      const prior = open(db.read(),kind,ref);
      if (prior) {
        check(prior.status === 'pending' && prior.amount === due, 409, 'ابتدا پشتیبانی باید تراکنش باز را بررسی کند.');
        const checked = await verify(prior.trackId);
        if (checked.status === 'approved') return { alreadyPaid: true };
        // Reuse the original link only. Never issue a second charge when a result is uncertain.
        if (checked.status === 'pending' && checked.resumable) return { trackId: checked.trackId, resumed: true };
        check(checked.status === 'failed', 409, 'پرداخت قبلی نیازمند بررسی است.');
      }
      const nonce = token();
      const gatewayOrderId = id().replaceAll('-','');
      const response = await services.zibal('request', {
        orderId: gatewayOrderId, amount: due,
        callbackUrl: `${services.origin}/api/zibal/return/${nonce}`,
        description: { deposit:'بیعانه امداد باتری', service:'صورت‌حساب نهایی امداد', order:'خرید باتری' }[kind]
      });
      check(Number(response.result) === 100 && trackOk(response.trackId), 502, 'درگاه درخواست پرداخت را تأیید نکرد.');
      const trackId = String(response.trackId);
      permit(auth.current(req) === req.session);
      db.change(d => {
        check(!d.gatewayIntents.some(x => String(x.trackId) === trackId) && !open(d,kind,ref) && amountDue(d,kind,ref,true) === due, 409, 'فاکتور تغییر کرده است.');
        d.gatewayIntents.unshift({ kind, refId:ref, app:req.session.app, gatewayOrderId, trackId, amount:due, nonce, createdAt:now(), status:'pending' });
      });
      return { trackId };
    } finally { issuing.delete(key); }
  }
  async function recheck(req) {
    const trackId = String(req.body.trackId || '');
    const i = lookup(trackId);
    if (!i && req.session.actor.role === 'admin') return reconcile({db,services,now},trackId);
    check(i,404,'تراکنش یافت نشد.');
    permit(staff(req.session.actor) || owns(req.session,target(db.read(),i.kind,i.refId),i.kind==='order'));
    const checked = await verify(trackId);
    return { status: checked.status, kind: i.kind, refId: i.refId };
  }
  async function callback(req,res) {
    const trackId = String(req.query.trackId || '');
    const i = lookup(trackId);
    check(i && same(req.params.nonce, i.nonce), 404, 'تراکنش معتبر نیست.');
    let result = 'pending';
    try { result = (await verify(trackId)).status; } catch { result = lookup(trackId)?.status || 'pending'; }
    const q = new URLSearchParams({ kind:i.kind, [i.kind === 'order'?'order':'req']:i.refId, result });
    res.redirect(303, `${i.app ? '/app/' : '/'}#/pay?${q}`);
  }
  return { initiate, recheck, callback };
}
module.exports = { createGateway };
