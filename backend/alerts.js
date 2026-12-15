'use strict';
const {mobile} = require('./common');
const {cleared,activeTech} = require('./records');

// Customer names, phones, addresses, free text and amounts must never be placed in an SMS notification.
// Notify only after an atomic commit. Delivery is best effort and cannot undo a reservation or payment.
function alerts({env, services, limit}) {
  if (!services.alertReady) return;
  const manager = mobile(env.OWNER_PHONE) || mobile(env.ADMIN_PHONE);
  async function send(phone, reference) {
    if (!phone || !reference) return;
    try {
      limit('alert:'+phone, 40, 600000);
      await services.sendAlert(phone, reference);
    } catch { console.warn('Staff notification unavailable'); }
  }
  return (before, after) => {
    const previous = new Map([...before.requests,...before.orders].map(r => [r.id,r]));
    for (const row of [...after.requests,...after.orders]) {
      const old = previous.get(row.id);
      const rescue = !!row.code;
      const reference = (rescue ? 'CHB' + String(row.code).replace(/\D/g,'') : 'ORD' + String(row.id).replace(/[^0-9a-f]/gi,'').slice(0,10));
      const ready = !row.legacyCheck && (rescue ? cleared(row) : row.paid);
      const wasReady = old && !old.legacyCheck && (rescue ? cleared(old) : old.paid);
      if ((!old && rescue) || (ready && !wasReady) || (row.invoicePaid && !old?.invoicePaid)) send(manager, reference);
      if (ready && row.technicianId && (!wasReady || row.technicianId !== old?.technicianId) && !row.report && !row.deliveredAt) {
        const tech = after.technicians.find(t => t.id === row.technicianId && activeTech(t));
        if (tech) send(mobile(tech.phone), reference);
      }
    }
  };
}
module.exports = { alerts };
