'use strict';
const { check, permit, text, staff, pick, id, mobile, digits } = require('./common');
const { defaults, businessLists, settingKeys, removeRadius } = require('./storage');
const { owns, publicFields, homeContent, techFields } = require('./visibility');
const { shopPoint, confirmDrive } = require('./deposits');
const { activeTech, cleared, paidDeposit, addCar, vehicle, available } = require('./records');
const { reasons } = require('../shared/mission.mjs');
const { verified, requestLink } = require('./missions');

const pending = (d, key) => d.gatewayIntents.some(i => i.refId === key && ['pending','review','legacy-review'].includes(i.status));
function event(d, actor, action, target, now) {
  d.audit.push({ actor: actor.id, role: actor.role, action, target, at: now });
}
function find(d, list, key) {
  const r = d[list].find(x => x.id === key);
  check(r, 404, 'رکورد پیدا نشد.');
  return r;
}
function progress(r, status, at) {
  r.status = status;
  if (['enroute','arrived','done'].includes(status)) r[status+'At'] = at;
  (r.timeline ||= []).push({ status, at });
}
function assignment(d, techId) {
  if (!techId) return null;
  const t = find(d, 'technicians', techId);
  check(activeTech(t), 409, 'امدادگر باید حساب فعال، رمز تنظیم‌شده و وضعیت آماده داشته باشد.');
  return t.id;
}
function respond(d, row, code, now) {
  check(typeof code === 'string' && (code === 'accept' || Object.hasOwn(reasons, code)));
  check(verified(d,row), 409, 'پرداخت تأییدشده برای این مأموریت پیدا نشد.');
  row.reply = { id:id(), code, by:row.technicianId, at:now };
  if (code !== 'accept') row.technicianId = null;
}
function decline(d, row, reason, now) {
  check(typeof reason === 'string' && Object.hasOwn(reasons, reason));
  respond(d, row, reason, now);
}
function job(d, session, body, now) {
  const { action, id: key } = body;
  const actor = session.actor;
  const manager = staff(actor);
  if (actor.role === 'owner') permit(['assign','chat'].includes(action));
  const r = d.requests.find(r => r.id === key);
  const assigned = r && actor.role === 'tech' && r.technicianId === actor.id;
  permit(r && (manager || assigned || (action === 'chat' && owns(session, r))));
  if (action === 'chat') {
    const customer = actor.role === 'customer';
    (r.chat ||= []).push({ id: id(), text: text(body.text, 1000, 1), from: customer ? 'customer' : 'agent', by: actor.name, at: now });
  } else if (action === 'note') {
    permit(manager);
    (r.internalNotes ||= []).push({ text: text(body.text, 1000, 1), at: now, by: actor.id });
  } else if (action === 'routeTime') {
    confirmDrive(r, body.minutes, actor, now);
  } else if (action === 'waive') {
    permit(manager);
    check(!r.legacyCheck && ['pending','rejected'].includes(r.deposit?.status) && !paidDeposit(r) && !pending(d, r.code), 409, 'این بیعانه قابل معافیت نیست یا تراکنش باز دارد.');
    r.deposit = { ...r.deposit, status: 'waived', waivedBy: actor.id, reason: text(body.reason, 300, 2), waivedAt: now };
  } else if (action === 'assign') {
    permit(manager);
    check(['new','assigned','reviewing'].includes(r.status) && !r.report && !r.legacyCheck, 409, 'امکان تغییر مسئول در این مرحله نیست.');
    check(r.deposit?.status !== 'awaiting_route', 409, 'ابتدا مسیر و مبلغ بیعانه را بررسی کنید.');
    const next = assignment(d, body.techId);
    if (r.technicianId !== next) delete r.reply;
    r.technicianId = next;
    progress(r, r.technicianId ? 'assigned' : 'reviewing', now);
  } else if (action === 'decline') {
    permit(assigned);
    check(r.status === 'assigned' && !r.report, 409, 'وضعیت این درخواست تغییر کرده است.');
    decline(d,r,body.reason,now);
    progress(r, 'reviewing', now);
  } else if (action === 'advance') {
    const next = { new: 'reviewing', assigned: 'enroute', enroute: 'arrived' }[r.status];
    check(next && body.status === next && !r.report, 409, 'مرحله تغییر کرده یا ابتدا باید امدادگر را انتخاب کنید.');
    if (next !== 'reviewing') {
      check(cleared(r) && !!r.technicianId, 409, 'بیعانه باید پرداخت یا با مجوز معاف شود.');
      const tech = find(d, 'technicians', r.technicianId);
      check(!tech.disabled && tech.digest && (next !== 'enroute' || tech.online), 409, 'امدادگر در دسترس نیست.');
    }
    // A privately reconciled pre-migration offline credit can still progress
    // in the authenticated panel, but is never eligible for a dispatch SMS.
    if (next === 'enroute' && paidDeposit(r) && !r.matchedDeposit) respond(d,r,'accept',now);
    progress(r, next, now);
  } else if (action === 'report') {
    permit(assigned);
    check(cleared(r) && r.status === 'arrived' && !r.report, 409, 'پایان خدمت تنها یک بار، بعد از رسیدن مجاز است.');
    const price = body.price;
    check(Number.isSafeInteger(price) && price >= 0 && price <= 200000000, 400, 'مبلغ معتبر را به تومان وارد کنید.');
    check(body.batteryId === null || typeof body.batteryId === 'string');
    const b = body.batteryId === null ? null : available(d, body.batteryId);
    check(!b || b.price === price, 409, 'مبلغ باتری باید برابر با قیمت مصوب باشد.');
    r.report = { at: now, price, batteryId: b?.id || null,
      battery: b ? `${b.brand} ${b.model}` : 'سرویس و تست تخصصی در محل (بدون تعویض باتری)' };
    const credit = paidDeposit(r) ? r.deposit.amount : 0;
    r.invoicePaid = price <= credit;
    if (credit > price) r.surplus = { amount: credit - price, status: 'pending' };
    progress(r, 'done', now);
    const t = find(d,'technicians',actor.id);
    t.completed = (Number(t.completed) || 0) + 1;
  } else permit(false);
  r.updatedAt = now;
}
function order(d, actor, body, now) {
  const o = d.orders.find(x => x.id === body.id);
  permit(o && (actor.role === 'admin' || (actor.role === 'tech' && actor.id === o.technicianId)));
  check(o.paid === true && !o.legacyCheck && o.paymentRef && !o.deliveredAt && !pending(d, o.id), 409, 'تحویل یا تخصیص فقط برای سفارش پرداخت‌شده و باز مجاز است.');
  if (body.action === 'assignOrder') {
    permit(actor.role === 'admin');
    check(o.enrouteAt == null, 409, 'سفارش در مسیر است.');
    const next = assignment(d, body.techId);
    if (o.technicianId !== next) delete o.reply;
    o.technicianId = next;
    o.status = next ? 'پرداخت شد — منتظر پاسخ امدادگر' : 'پرداخت شد — در حال آماده‌سازی';
  } else if (body.action === 'startDelivery' || body.action === 'declineOrder') {
    permit(actor.role === 'tech');
    check(o.enrouteAt == null && activeTech(find(d,'technicians',actor.id)), 409, 'وضعیت سفارش یا امدادگر تغییر کرده است.');
    if (body.action === 'startDelivery') {
      respond(d,o,'accept',now);
      o.status = 'امدادگر در مسیر تحویل است';
      o.enrouteAt = now;
    } else {
      decline(d,o,body.reason,now);
      o.status = 'پرداخت شد — منتظر تعیین جایگزین';
    }
  } else {
    check(actor.role === 'admin' || o.enrouteAt != null, 409, 'ابتدا حرکت برای تحویل را ثبت کنید.');
    o.status = 'تحویل و نصب شد';
    o.deliveredAt = now;
  }
  o.updatedAt = now;
}
function validateContent(value, depth = 0) {
  check(depth < 9);
  if (value === null || typeof value === 'boolean' || Number.isFinite(value)) return;
  if (typeof value === 'string') {
    check(!/^\s*(?:javascript|vbscript|file|data)\s*:/i.test(value) || /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value), 400, 'فرمت تصویر یا پیوند مجاز نیست.');
    check(value.length <= 3500000, 413, 'حجم تصویر زیاد است.');
    check(removeRadius(value) === value, 400, 'متن مربوط به شعاع پوشش معتبر نیست. آن را حذف کنید.');
    return;
  }
  check(value && typeof value === 'object' && Object.keys(value).length < 100);
  for (const [k,v] of Object.entries(value)) {
    check(!['__proto__','constructor','prototype'].includes(k));
    if (k === 'link' && v) check(/^(?:\/(?!\/)|https:\/\/|#\/)/.test(v), 400, 'نشانی باید داخلی یا HTTPS باشد.');
    validateContent(v, depth + 1);
  }
}
function settings(d, patch) {
  check(patch && typeof patch === 'object' && !Array.isArray(patch));
  validateContent(patch);
  for (const [k,v] of Object.entries(patch)) {
    permit(settingKeys.includes(k));
    if (k === 'deposit') {
      check(typeof v?.enabled === 'boolean' && !Object.hasOwn(v, 'amount'), 400, 'بیعانه بر اساس مسیر محاسبه می‌شود. صفحه را تازه کنید.');
      d.settings.deposit = { enabled: v.enabled, note: text(v.note ?? d.settings.deposit.note, 1000) };
    } else if (k === 'paymentCard') {
      check(v && typeof v === 'object' && typeof v.enabled === 'boolean');
      const holder = text(v.holder, 80);
      const number = digits(v.number || '').replace(/[\s-]/g,'');
      check(!number || /^\d{16}$/.test(number), 400, 'شماره کارت باید ۱۶ رقم باشد.');
      check(!v.enabled || (holder.length >= 2 && /^\d{16}$/.test(number)), 400, 'برای فعال‌سازی نام صاحب کارت و شماره ۱۶ رقمی لازم است.');
      d.settings.paymentCard = { enabled:v.enabled, holder, number };
    } else if (k === 'shopLocation') {
      d.settings.shopLocation = shopPoint(v);
    } else if (k === 'address') {
      const address = text(v, 500, 4);
      check(address === d.settings.address || patch.shopLocation, 400, 'همراه آدرس جدید، جای مغازه را روی نقشه تأیید کنید.');
      d.settings.address = address;
    } else if (k === 'limits') {
      check([v?.maxActive, v?.maxDaily].every(x => Number.isInteger(x) && x > 0 && x <= 100));
      d.settings.limits = pick(v, ['maxActive','maxDaily']);
    } else {
      check(typeof v === typeof (defaults.settings[k] ?? ''));
      if (k === 'status') check(['active','limited','offline'].includes(v));
      d.settings[k] = v;
    }
  }
}
function content(d, actor, body, credential, directStaff, now) {
  permit(actor.role === 'admin');
  const { action, list, item, id: key } = body;
  if (action === 'settings') return settings(d, body.patch);
  if (action === 'home') {
    validateContent(body.item);
    d.homeContent = homeContent(body.item);
    return;
  }
  permit([...businessLists, 'reviews', 'technicians'].includes(list));
  const old = key && d[list].find(r => r.id === key);
  if (action === 'remove') {
    check(old);
    if (list === 'batteries') {
      check(!d.orders.some(o => o.batteryId === key && !o.deliveredAt), 409, 'باتری در سفارش باز استفاده شده؛ ابتدا سفارش را تعیین تکلیف کنید.');
      d.retiredBatteries.push({ ...old, retiredAt: now });
    }
    if (list === 'technicians') {
      const assigned = d.requests.some(r => r.technicianId === key && !r.doneAt) || d.orders.some(o => o.technicianId === key && !o.deliveredAt);
      check(!assigned, 409, 'ابتدا مأموریت‌های باز این همکار را منتقل کنید.');
    }
    d[list] = d[list].filter(x => x.id !== key);
    return;
  }
  check(action === 'save' && item && typeof item === 'object');
  if (key) check(old, 409, 'ردیف انتخاب‌شده دیگر موجود نیست.');
  const target = old || { id: id(), at: now };
  if (list === 'technicians') {
    const phone = mobile(item.phone);
    check(phone && !d.technicians.some(t => t.id !== key && mobile(t.phone) === phone), 400, 'شماره معتبر و غیرتکراری وارد کنید.');
    const keep = old && phone === mobile(old.phone) && (old.digest || (directStaff && item.disabled === true));
    check(credential || keep, 400, 'برای همکار جدید یا تغییر شماره، رمز تازه الزامی است.');
    if (credential) {
      target.digest = credential.digest;
      if (directStaff) {
        // Recheck uniqueness inside the atomic update, after any concurrent saves.
        check(!d.technicians.some(t => t.id !== key && t.entryTag === credential.entryTag), 409, 'برای هر امدادگر یک رمز متفاوت انتخاب کنید.');
        d.techLookupSalt = credential.lookupSalt;
        target.entryTag = credential.entryTag;
      } else delete target.entryTag;
    }
    check(!directStaff || target.entryTag || item.disabled, 400, 'برای ورود فقط با رمز، ابتدا برای این امدادگر یک رمز تازه بگذارید.');
    Object.assign(target, pick(item, techFields.filter(k => !['id','completed'].includes(k))), {
      name: text(item.name, 80, 2), phone, online: !!item.online && !item.disabled
    });
  } else {
    validateContent(item);
    if (list === 'batteries') {
      const brand = text(item.brand, 60, 2), model = text(item.model, 100, 1);
      check(Number.isSafeInteger(item.capacity) && item.capacity >= 20 && item.capacity <= 300, 400, 'آمپراژ معتبر وارد کنید.');
      check(Number.isSafeInteger(item.price) && item.price >= 0 && item.price <= 200000000, 400, 'قیمت معتبر وارد کنید.');
      check(Number.isSafeInteger(item.cca) && item.cca >= 0 && item.cca <= 5000, 400, 'CCA معتبر وارد کنید.');
      check(Number.isSafeInteger(item.warranty) && item.warranty >= 0 && item.warranty <= 120, 400, 'مدت گارانتی معتبر وارد کنید.');
      check(['in','low','out'].includes(item.stock), 400, 'وضعیت موجودی معتبر نیست.');
      const priorPrice = old && Number(old.price);
      const selected = pick(item, ['brand','model','capacity','cca','type','warranty','price','stock','suitable','image','active','order']);
      Object.assign(target, selected, { brand, model });
      if (!old) target.custom = true;
      if (old && priorPrice !== item.price) d.priceHistory.unshift({ id:id(), batteryId:target.id, brand, model, old:priorPrice, price:item.price, at:now });
      if (!old) target.order = Number.isSafeInteger(item.order) ? item.order : d.batteries.length + 1;
    } else {
      const fields = list === 'reviews' ? ['name','text','rating','approved','featured','reply'] : publicFields[list];
      Object.assign(target, pick(item, fields.filter(k => !['id','at','updatedAt'].includes(k))));
    }
    if (list === 'offers' || list === 'banners') check(!/تخفیف|کوپن|کومهو|ای[‌ ]?پلاس/.test([target.title,target.desc,target.subtitle,target.highlight].join(' ')),400,'فقط مزایای خدمات و کالاهای فروشگاه مجاز است.');
  }
  target.updatedAt = now;
  if (!old) d[list].unshift(target);
}

async function applyAction(ctx, req) {
  const { auth, db, now } = ctx;
  const { session, body } = req;
  const { actor } = session;
  const { action, id: key } = body;
  permit(actor.role !== 'guest');
  let credential;
  if (action === 'save' && body.list === 'technicians' && body.item?.password) {
    permit(actor.role === 'admin');
    credential = await auth.technicianCredential(body.item.password);
    permit(auth.current(req) === session);
  }
  db.change(d => {
    const at = now();
    if (action === 'settings' && body.patch?.missionSms === true) {
      permit(actor.role === 'admin');
      check(ctx.services.missionReady, 409, 'اول کلید پیامک، نشانی HTTPS و الگوهای مجزا را تنظیم کنید.');
    }
    if (action === 'settings' && body.patch?.paymentCard?.enabled === true) {
      permit(actor.role === 'admin');
      check(ctx.services.balanceReady, 409, 'ابتدا الگوی پیامک کارت را با نام emdad-balance در کاوه‌نگار تأیید و تنظیمات پیامک را بررسی کنید.');
    }
    if (['chat','advance','assign','waive','routeTime','note','report','decline'].includes(action)) job(d, session, body, at);
    else if (['assignOrder','startDelivery','declineOrder','deliver'].includes(action)) order(d, actor, body, at);
    else if (action === 'resendMission') {
      permit(actor.role === 'admin');
      check(['requests','orders'].includes(body.list));
      requestLink(d,find(d,body.list,key),ctx.services,at);
    } else if (action === 'online') {
      permit(actor.role === 'tech');
      check(typeof body.online === 'boolean');
      find(d,'technicians',actor.id).online = body.online;
    } else if (action === 'addCar' || action === 'removeCar') {
      permit(actor.role === 'customer');
      if (action === 'addCar') addCar(d,actor.phone,vehicle(body.vehicle));
      else {
        permit(owns(session, d.garage.find(g => g.id === key)));
        d.garage = d.garage.filter(x => x.id !== key);
      }
    } else if (action === 'markRead') {
      permit(actor.role === 'admin');
      for (const m of d.messages) if (!key || m.id === key) m.read = true;
    } else if (action === 'stock') {
      permit(actor.role === 'admin');
      check(['out','low','in'].includes(body.stock));
      const b = find(d,'batteries',key);
      b.stock = body.stock;
      b.active = true;
    } else if (action === 'customer') {
      permit(actor.role === 'admin');
      const u = find(d,'users',key);
      if (typeof body.blocked === 'boolean') u.blocked = body.blocked;
      else {
        check(Number.isInteger(body.bonusPoints) && body.bonusPoints >= 0 && body.bonusPoints <= 1000000);
        u.bonusPoints = body.bonusPoints;
      }
    } else if (['save','remove','settings','home'].includes(action)) content(d,actor,body,credential,auth.directStaff,at);
    else permit(false);
    if (actor.role !== 'customer') event(d, actor, action, typeof key === 'string' ? key.slice(0,100) : text(body.list,40), at);
  });
  if (action === 'customer' && body.blocked === true) auth.revoke('customer',key);
  if (['save','remove'].includes(action) && body.list === 'technicians' && key && (credential || action === 'remove' || body.item?.disabled)) auth.revoke('tech',key);
}
module.exports = { applyAction, job, order, event };
