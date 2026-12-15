'use strict';
const { randomInt } = require('node:crypto');
const { check, permit, text, id, mobile, sha } = require('./common');
const { owns, publicRecord } = require('./visibility');

const paidDeposit = r => r.deposit?.paid === true || ['approved', 'paid'].includes(r.deposit?.status);
const cleared = r => !r.legacyCheck && (paidDeposit(r) || r.deposit?.status === 'waived');
const activeTech = t => t?.online && !t.disabled && !!t.digest;
function selectTech(d) {
  const load = t => d.requests.filter(r => r.technicianId === t.id && !['done','approved'].includes(r.status)).length
    + d.orders.filter(o => o.technicianId === t.id && !o.deliveredAt).length;
  return d.technicians.filter(activeTech).sort((a,b) => load(a)-load(b))[0];
}
function available(d, key) {
  const b = d.batteries.find(x => x.id === key);
  check(b && b.active && b.stock !== 'out', 409, 'این باتری برای فروش موجود نیست. سبد را بررسی کنید.', 'CATALOG_CHANGED');
  return b;
}
function orderItems(d, body) {
  const requested = body.items ?? [{ batteryId: body.batteryId, qty: 1, price: body.price }];
  check(Array.isArray(requested) && requested.length && requested.length <= d.batteries.length, 400, 'اقلام سفارش معتبر نیستند.');
  const seen = new Set();
  let total = 0;
  const items = requested.map(row => {
    const b = available(d, row?.batteryId);
    check(!seen.has(b.id) && Number.isInteger(row.qty) && row.qty > 0 && row.qty <= 20);
    seen.add(b.id);
    check(row.price === b.price, 409, 'قیمت باتری تغییر کرده است.', 'PRICE_CHANGED', { currentPrice: b.price });
    total += b.price * row.qty;
    return { batteryId: b.id, qty: row.qty, capacity: b.capacity, brand: b.brand, model: b.model, title: b.brand + ' ' + b.model, price: b.price, unitPrice: b.price };
  });
  check(body.price === total, 409, 'مبلغ خرید را دوباره بررسی کنید.', 'PRICE_CHANGED', { currentTotal: total });
  const label = items.map(x => x.title + (x.qty > 1 ? ' ×' + x.qty : '')).join(' + ');
  return { items, batteryId: items[0].batteryId, batteryTitle: label, batteryLabel: label, price: total, listPrice: total };
}
function vehicle(input) {
  const year = text(String(input?.year ?? ''), 10);
  return { brand: text(input?.brand, 80, 1), model: text(input?.model, 100, 1), year };
}
function addCar(d, phone, car) {
  if (d.garage.some(g => mobile(g.phone) === phone && g.brand === car.brand && g.model === car.model && String(g.year || '') === car.year)) return;
  check(d.garage.filter(g => mobile(g.phone) === phone).length < 50, 409, 'گاراژ پر است.');
  d.garage.unshift({ id: id(), phone, ...car });
}
function rescue(d, session, input, base, now) {
  permit(session.actor.role === 'customer');
  check(d.settings.status !== 'offline', 409, 'پذیرش آنلاین امداد متوقف است. با پشتیبانی تماس بگیرید.');
  const mine = d.requests.filter(r => owns(session, r));
  const { limits, deposit } = d.settings;
  check(mine.filter(r => !['done','approved','cancelled'].includes(r.status)).length < Number(limits.maxActive) &&
    mine.filter(r => r.createdAt >= now - 86400000).length < Number(limits.maxDaily), 409, 'حد درخواست امداد پر شده است. از بخش پیگیری یا تماس استفاده کنید.');
  const loc = input.location;
  const lat = loc?.lat ?? null, lng = loc?.lng ?? null;
  check((lat === null && lng === null) || (Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180), 400, 'مختصات را دوباره انتخاب کنید.');
  const car = vehicle(input.vehicle);
  addCar(d, base.phone, car);
  const amount = deposit.enabled ? Number(deposit.amount) : 0;
  const tech = !amount && selectTech(d);
  let code;
  do { code = 'CHB-' + randomInt(100000, 1000000); } while (d.requests.some(r => r.code === code));
  return {
    ...base, code, vehicle: car, problem: text(input.problem, 180, 1), serviceDetail: text(input.serviceDetail, 500),
    location: { lat, lng, desc: text(loc?.desc, 500, lat == null ? 10 : 4), approximate: lat == null || !!loc?.approximate, note: text(loc?.note),
      x: Number.isFinite(loc?.x) ? loc.x : null, y: Number.isFinite(loc?.y) ? loc.y : null },
    declaration: text(input.declaration, 1000), status: tech ? 'assigned' : 'new',
    deposit: { status: amount ? 'pending' : 'waived', amount }, createdAt: now, updatedAt: now,
    technicianId: tech?.id || null, timeline: [{ status: 'new', at: now }, ...(tech ? [{ status: 'assigned', at: now }] : [])],
    report: null, chat: [], internalNotes: []
  };
}
function createRecord(d, session, { kind, record }, now) {
  check(record && typeof record === 'object' && ['order','request','message','review'].includes(kind));
  const { actor } = session;
  permit(['customer','guest'].includes(actor.role));
  const phone = mobile(record.phone);
  check(phone && (actor.role === 'guest' || phone === actor.phone), 400, 'شماره همراه معتبر و مطابق حساب وارد کنید.');
  permit(!d.users.some(u => u.blocked && mobile(u.phone) === phone));
  const key = { order: 'orders', request: 'requests', review: 'reviews', message: 'messages' }[kind];
  // A browser-generated id is only a retry key within this authenticated session, never an object id.
  const retryHash = sha(`${session.key}:${kind}:${text(record.id, 100, 1)}`);
  const previous = d[key].find(x => x.retryHash === retryHash);
  if (previous) return publicRecord(kind, previous);
  const base = { id: id(), name: text(kind === 'review' ? record.name : actor.name || record.name, 90, 3), phone, retryHash };
  let saved;
  if (kind === 'order') {
    saved = { ...base, ...orderItems(d, record), address: text(record.address, 500, 5), note: text(record.note, 1000),
      status: 'در انتظار پرداخت', paid: false, createdAt: now, updatedAt: now };
    if (actor.role === 'guest') saved.guestHash = session.key;
  } else if (kind === 'request') {
    saved = rescue(d, session, record, base, now);
  } else {
    const content = text(record.text, 2000, 10);
    if (kind === 'review') {
      check(Number.isInteger(record.rating) && record.rating >= 1 && record.rating <= 5);
      saved = { ...base, text: content, rating: record.rating, approved: false, featured: false, at: now };
    } else saved = { ...base, text: content, read: false, at: now };
  }
  d[key].unshift(saved);
  return publicRecord(kind, saved);
}
module.exports = { createRecord, orderItems, available, activeTech, selectTech, vehicle, addCar, paidDeposit, cleared };
