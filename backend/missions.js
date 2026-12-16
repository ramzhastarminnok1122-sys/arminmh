'use strict';
const { check, mobile, sha, id } = require('./common');

// A waived deposit, checkout redirect, legacy claim, service invoice or
// client-supplied payment flag is NOT evidence of a paid dispatch.
function receipt(row) {
  if (!row || row.legacyCheck || row.matchedDeposit) return null;
  if (row.code) {
    const dep = row.deposit;
    return dep?.paid === true && dep.status === 'approved' && dep.ref || null;
  }
  return row.paid === true && row.paymentRef || null;
}
function verified(d, row) {
  const ref = receipt(row);
  const kind = row.code ? 'deposit' : 'order';
  const refId = row.code || row.id;
  const amount = row.code ? row.deposit?.amount : row.price;
  if (!ref || !Number.isSafeInteger(amount) || amount <= 0) return false;
  const p = d.payments.find(p => p.kind === kind && p.refId === refId && p.gateway === 'zibal' &&
    p.status === 'approved' && p.paid === true && p.amount === amount && p.refCode === ref && p.trackId);
  return !!p && d.gatewayIntents.some(i => i.kind === kind && i.refId === refId && i.status === 'approved' &&
    i.trackId === p.trackId && i.refNumber === ref && i.amount === amount * 10);
}
function stage(row) {
  if (!receipt(row) || !row.technicianId || row.report || row.deliveredAt) return null;
  if (!row.code) return /لغو|^تحویل و نصب شد/.test(row.status) ? null : row.enrouteAt != null ? 'finish' : 'offer';
  if (row.status === 'assigned') return 'offer';
  return ['enroute','arrived'].includes(row.status) ? 'finish' : null;
}
function binding(tech) {
  if (!tech?.online || tech.disabled || !tech.digest || !mobile(tech.phone)) return null;
  return sha(JSON.stringify([tech.id, tech.digest, mobile(tech.phone)]));
}
function activeLink(row, tech, now) {
  const t = row.ticket;
  return t && t.expiresAt > now && t.stage === stage(row) && row.technicianId === tech?.id &&
    t.binding && t.binding === binding(tech);
}
function requestLink(d, row, services, now) {
  const tech = d.technicians.find(t => t.id === row.technicianId);
  check(d.settings.missionSms && services.missionReady, 409, 'پیامک مأموریت فعال نیست.');
  check(stage(row) && verified(d,row) && binding(tech), 409, 'پرداخت تأییدشده، مأموریت باز و امدادگر آنلاین لازم است.');
  check(!row.ticket || now - row.ticket.issuedAt >= 60000, 429, 'برای لینک تازه یک دقیقه صبر کنید.');
  row.linkRequestId = id();
}
module.exports = { receipt, verified, stage, binding, activeLink, requestLink };
