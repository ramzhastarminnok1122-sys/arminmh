import React from 'react';
import { reasons, missionRef } from '../../shared/mission.mjs';

export function missionStatus(row) {
  if (!row || row.legacyCheck || !(row.code ? row.deposit?.paid : row.paid)) return null;
  if (row.deliveredAt || row.report) return { tone:'ok', title: row.code ? 'گزارش پایان کار ثبت شد' : 'تحویل و نصب انجام شد' };
  if (row.status === 'arrived') return { tone:'ok', title:'امدادگر به محل رسید' };
  if (row.reply?.code === 'accept' || row.enrouteAt) return { tone:'ok', title:'پذیرفته شد؛ امدادگر در راه است' };
  const reason = reasons[row.reply?.code];
  if (reason) return { tone:'hold', title:`پذیرفته نشد؛ ${reason.label}`, detail:'پرونده برای تعیین جایگزین به پشتیبانی برگشت. پرداخت شما محفوظ است.' };
  return { tone:'wait', title: row.technicianId ? 'منتظر پاسخ امدادگر' : 'در انتظار تعیین امدادگر', detail:'حرکت هنوز تأیید نشده است.' };
}
export function MissionStatus({ row }) {
  const info = missionStatus(row);
  if (!info) return null;
  return <div className={`mission-status ${info.tone}`} role="status">
    <b>{info.title}</b> <bdi>{missionRef(row)}</bdi>
    {info.detail && <span>{info.detail}</span>}
  </div>;
}
