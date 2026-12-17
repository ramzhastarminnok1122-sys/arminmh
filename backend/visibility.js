'use strict';
const { pick, mobile, staff } = require('./common');
const { defaults, businessLists, settingKeys } = require('./storage');

const fields = s => s.split(' ');
const techFields = fields('id name phone zone rating completed online color disabled');
const requestFields = fields('id code name phone problem serviceDetail vehicle location declaration status deposit createdAt updatedAt timeline technicianId report chat enrouteAt arrivedAt doneAt invoicePaid paymentRef paidAt surplus balanceSms legacyCheck');
const orderFields = fields('id batteryId batteryLabel batteryTitle items price listPrice phone name note address vehicle status createdAt updatedAt technicianId enrouteAt deliveredAt paid paymentRef paidAt legacyCheck');
const paymentFields = fields('id kind refId amount gateway status at updatedAt refCode paid trackId label name');
const reviewFields = fields('id name text rating approved featured at reply updatedAt');
const publicFields = Object.fromEntries(businessLists.map(k => [k, [...new Set([...defaults[k].flatMap(x => Object.keys(x)), 'updatedAt', 'at', 'ctaText','active','order','end','start','expiresAt'])]]));
function homeContent(raw) {
  const result = {};
  for (const [section, sample] of Object.entries(defaults.homeContent)) {
    const o = { ...sample, ...pick(raw?.[section], Object.keys(sample)) };
    if (sample.items) o.items = Array.isArray(o.items) ? o.items.map(x => pick(x, Object.keys(sample.items[0]))) : sample.items;
    if (section === 'hero') {
      // Refresh only the shipped artwork, not uploaded images or other saved edits.
      const builtIn = src => !src || /^\/assets\/images\/hero-(?:main-sign|sign-(?:mobile|desktop))\.webp(?:\?.*)?$/.test(src);
      if (builtIn(o.bgDesktop) && builtIn(o.bgMobile) && /\?v=16$/.test(o.bgDesktop) &&
          o.overlayColor === '#011542' && o.overlayOpacity === 24) o.overlayOpacity = sample.overlayOpacity;
      for (const key of ['bgDesktop','bgMobile']) if (builtIn(o[key])) o[key] = sample[key];
    }
    result[section] = o;
  }
  return result;
}
function owns(session, r, order = false) {
  if (!r) return false;
  const { actor } = session;
  if (actor.role === 'customer') return !!actor.phone && mobile(r.phone) === actor.phone;
  return order && actor.role === 'guest' && session.key === r.guestHash;
}
function responseFields(row, admin) {
  const out = {};
  if (row.reply) out.reply = pick(row.reply, admin ? ['code','at','sms'] : ['code','at']);
  if (admin && row.ticket) out.linkInfo = pick(row.ticket, ['stage','issuedAt','expiresAt','sms']);
  return out;
}
function publicRecord(kind, record, manager = false) {
  if (kind === 'request') {
    const r = pick(record, requestFields);
    r.location = pick(r.location, fields('desc lat lng x y approximate note'));
    r.vehicle = pick(r.vehicle, fields('brand model year'));
    r.deposit = pick(r.deposit, fields('amount status paid ref zone minutes distanceKm source'));
    if (r.report) r.report = pick(r.report, fields('batteryId battery oldState price note at'));
    r.timeline = (r.timeline || []).map(x => pick(x, ['status','at']));
    r.chat = (r.chat || []).map(x => pick(x, fields('id from text by at')));
    if (manager) {
      r.internalNotes = record.internalNotes || [];
      if (record.deposit?.origin) r.deposit.origin = pick(record.deposit.origin, fields('lat lng address'));
    }
    return Object.assign(r, responseFields(record, manager));
  }
  if (kind === 'order') {
    const o = pick(record, orderFields);
    o.items = (o.items || []).map(x => pick(x, fields('batteryId brand model title capacity qty unitPrice price')));
    return Object.assign(o, responseFields(record, manager));
  }
  if (kind === 'review') return pick(record, reviewFields);
  return pick(record, fields('id name text phone at read'));
}
function project(db, session, services, directStaff = false) {
  const { actor } = session;
  const manager = staff(actor);
  const admin = actor.role === 'admin';
  const tech = actor.role === 'tech';
  const own = r => owns(session,r);
  const requests = db.requests.filter(r => manager || own(r) || (tech && r.technicianId === actor.id));
  const orders = db.orders.filter(o => manager || owns(session,o,true) || (tech && o.technicianId === actor.id && o.paid && !o.legacyCheck));
  const held = new Set([...requests.filter(r => r.legacyCheck).map(r => r.code), ...orders.filter(o => o.legacyCheck).map(o => o.id)]);
  const refs = new Set(requests.map(r => r.code).filter(Boolean));
  const orderIds = new Set(orders.map(o => o.id).filter(Boolean));
  const techIds = new Set(requests.map(r => r.technicianId).filter(Boolean));
  const payments = db.payments.filter(p => manager || (!tech && (p.kind === 'order' ? orderIds.has(p.refId) : ['service','deposit'].includes(p.kind) && refs.has(p.refId))));
  const visibleSettings = pick(db.settings, settingKeys);
  if (!admin) delete visibleSettings.paymentCard;
  const state = {
    viewer: actor, __rev: db.__rev,
    availability: {
      // The login screen can explain a missing setup without revealing any credentials.
      smsConfigured: services.smsReady, paymentConfigured: services.paymentReady, directStaff,
      online: db.technicians.filter(t => t.online && !t.disabled && t.digest).length,
      active: db.requests.filter(r => ['assigned','enroute','arrived'].includes(r.status)).length
    },
    settings: visibleSettings, homeContent: homeContent(db.homeContent),
    batteries: db.batteries,
    priceHistory: [],
    requests: requests.map(r => publicRecord('request', r, admin)),
    orders: orders.map(o => publicRecord('order', o, admin)),
    garage: db.garage.filter(own).map(g => pick(g, fields('id phone brand model year'))),
    users: db.users.filter(u => admin || own(u)).map(u => pick(u, fields('id name phone verified blocked lastLoginAt createdAt bonusPoints'))),
    reviews: db.reviews.filter(r => admin || r.approved === true || own(r)).map(r => pick(r, admin ? [...reviewFields,'phone','ipMasked'] : reviewFields)),
    technicians: db.technicians.filter(t => manager || (tech ? t.id === actor.id : techIds.has(t.id))).map(t => {
      if (manager) return { ...pick(t, techFields), configured: Boolean(t.digest && (!directStaff || t.entryTag)) };
      return pick(t, tech ? techFields : fields('id name phone rating color'));
    }),
    payments: payments.map(p => {
      const result = pick(p, manager ? [...paymentFields,'receipt','receiptDataUrl','phone'] : paymentFields);
      if (actor.role === 'customer') result.phone = actor.phone;
      if (held.has(p.refId)) { result.status = 'review'; result.paid = false; }
      return result;
    }),
    messages: admin ? db.messages.map(m => publicRecord('message',m)) : []
  };
  for (const key of businessLists) {
    state[key] = db[key].filter(x => manager || x.active !== false).map(x => pick(x,publicFields[key]));
  }
  state.pending = db.gatewayIntents.filter(i => ['pending','review','legacy-review'].includes(i.status) &&
    (admin || (!manager && !tech && i.status !== 'legacy-review' && (i.kind === 'order' ? orderIds.has(i.refId) : refs.has(i.refId)))))
    .map(i => pick(i, fields('trackId status refId kind amount createdAt')));
  if (!admin) delete state.settings.missionSms;
  if (admin) {
    state.configured = { sms: services.smsReady, payment: services.paymentReady, alerts:services.alertReady,
      missionReady:services.missionReady, balanceReady:services.balanceReady, patterns:services.origin ? Object.values(services.patterns) : [] };
  }
  return state;
}
module.exports = { owns, project, publicRecord, publicFields, homeContent, techFields };
