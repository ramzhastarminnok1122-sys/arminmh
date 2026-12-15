'use strict';
const { randomBytes } = require('node:crypto');
const { mobile, sha } = require('./common');
const { receipt, verified, stage, binding, activeLink } = require('./missions');
const { reasons, missionRef } = require('../shared/mission.mjs');

// Prepare only on the transition, not on page opens, repeated callbacks,
// receipts for the remainder, or notification acknowledgements. No personal
// details, prices, arbitrary text or credentials go into a template.
function alerts({ env, services, limit, now }) {
  const manager = mobile(env.OWNER_PHONE) || mobile(env.ADMIN_PHONE);
  async function send({ phone, type, first, second }) {
    try {
      limit('alert:' + phone, 40, 600000);
      if (type === 'reference') await services.sendAlert(phone, first);
      else await services.sendMission(phone, type, first, second);
      return 'submitted'; // Accepted by the provider, not proof of delivery.
    } catch {
      console.warn('SMS submission not confirmed:', type);
      return 'unknown';
    }
  }
  async function submit(messages, change) {
    const results = await Promise.all(messages.map(send));
    if (!messages.some(m => m.field)) return;
    // A reply, reassignment or replacement SMS can win while the provider
    // is responding. Never update the replacement with an older result.
    change(d => messages.forEach((m, i) => {
      if (!m.field) return;
      const target = d[m.list].find(r => r.id === m.id)?.[m.field];
      if (target && (m.field === 'ticket' ? target.hash : target.id) === m.match) target.sms = results[i];
    }));
  }
  return (before, after) => {
    const enabled = after.settings.missionSms === true && services.missionReady;
    if (!services.alertReady && !enabled && !before.settings.missionSms) return;
    const at = now();
    const messages = [];
    const techs = new Map(after.technicians.map(t => [t.id,t]));
    for (const list of ['requests','orders']) {
      const oldRows = new Map(before[list].map(r => [r.id,r]));
      for (const row of after[list]) {
        const old = oldRows.get(row.id);
        const tech = techs.get(row.technicianId);
        if (row.ticket && (!enabled || !activeLink(row, tech, at))) delete row.ticket;
        const paid = receipt(row);
        if (!paid) continue;
        const newPayment = !receipt(old);
        const changed = newPayment || row.technicianId !== old?.technicianId;
        const reply = row.reply && row.reply.id !== old?.reply?.id;
        const resend = row.linkRequestId !== old?.linkRequestId;
        const settled = row.invoicePaid && !old?.invoicePaid;
        if (!(changed || reply || resend || settled) || !verified(after,row)) continue;
        const first = missionRef(row);
        if (services.alertReady && manager && (newPayment || settled || (reply && row.reply.code !== 'accept'))) {
          messages.push({ phone:manager, type:'reference', first });
        }
        if (enabled && reply && mobile(row.phone)) {
          const reason = reasons[row.reply.code];
          row.reply.sms = 'queued';
          messages.push({ list, id:row.id, phone:mobile(row.phone), field:'reply', match:row.reply.id,
            type:reason ? 'decline' : 'accept', first, second:reason?.sms });
        }
        const type = stage(row);
        if (!type || !(changed || reply || resend) || !binding(tech)) continue;
        const phone = mobile(tech.phone);
        if (enabled) {
          const key = randomBytes(16).toString('hex');
          const hash = sha(key);
          row.ticket = { hash, binding:binding(tech), stage:type, issuedAt:at, sms:'queued',
            expiresAt:at + (type === 'offer' ? 30 : 720) * 60000 };
          messages.push({ list, id:row.id, phone, type, field:'ticket', match:hash, first:key, second:first });
        } else if (services.alertReady && changed && type === 'offer') {
          messages.push({ phone, type:'reference', first });
        }
      }
    }
    if (messages.length) return change => {
      submit(messages,change).catch(() => console.warn('SMS status unavailable'));
    };
  };
}
module.exports = { alerts };
