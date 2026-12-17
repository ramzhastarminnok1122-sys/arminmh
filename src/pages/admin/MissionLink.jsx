import React, { useState } from 'react';
import { useStore } from '../../lib/store';
import { dt } from '../../lib/utils';
import { Btn } from '../../components/ui';
import { MissionStatus } from '../../components/MissionStatus';

const labels = { queued:'درخواست ثبت شد؛ پاسخ سرویس نامشخص است', submitted:'سرویس پیامک پذیرفت', unknown:'ارسال تأیید نشد؛ تلفنی پیگیری کنید' };
export function MissionLink({ row }) {
  const { state, act } = useStore();
  const [pending,setPending] = useState(false);
  if (row.legacyCheck || !(row.code ? row.deposit?.paid : row.paid)) return null;
  const link = row.linkInfo;
  const open = !row.deliveredAt && !row.report;
  const canSend = open && row.technicianId && state.configured.missionReady && state.settings.missionSms;
  const send = async () => {
    if (pending || !window.confirm('لینک قبلی همین مأموریت بسته و لینک تازه فقط به شماره امدادگر مسئول پیامک شود؟')) return;
    setPending(true);
    await act('resendMission',{id:row.id, list:row.code ? 'requests' : 'orders'},'درخواست لینک تازه ثبت شد. وضعیت پیامک را بررسی کنید.');
    setPending(false);
  };
  return <div className="mission-admin">
    <MissionStatus row={row} />
    {open && !row.technicianId && <strong>امدادگر آنلاین را انتخاب و با مشتری هماهنگ کنید.</strong>}
    {row.reply?.sms && <p>پیامک مشتری: {labels[row.reply.sms]}</p>}
    {link && <p>پیامک {link.stage === 'offer' ? 'پذیرش' : 'پایان کار'}: {labels[link.sms]} · اعتبار تا {dt(link.expiresAt)}</p>}
    {canSend && <Btn disabled={pending} variant="ghost" size="sm" onClick={send}>ارسال لینک تازه به امدادگر</Btn>}
  </div>;
}

export function MissionSettings({ enabled, onChange }) {
  const { state:{configured}, toast } = useStore();
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('متن الگو کپی شد.'); }
    catch { toast('متن داخل کادر را انتخاب و کپی کنید.', 'error'); }
  }
  return <section className="admin-panel mission-settings">
    <h2>اعزام با لینک پیامکی</h2>
    <p>چهار الگوی نخست را برای اعزام ثبت کنید؛ الگوی پنجم `emdad-balance` فقط برای پیام کارتِ اختیاری است. هرکدام را با همین نام و متن در «اعتبارسنجی» کاوه‌نگار ثبت کنید. نشانی لینک باید دامنهٔ اصلی همین سایت باشد. الگوی ورود مشتری را تغییر ندهید.</p>
    <details>
      <summary>متن آماده برای کاوه‌نگار</summary>
      {configured.patterns.map(p => <div className="mission-pattern" key={p.name}>
        <bdi>{p.name}</bdi>
        <Btn variant="ghost" size="sm" onClick={()=>copy(p.text)}>کپی متن</Btn>
        <pre>{p.text}</pre>
      </div>)}
      <p>در لینک، بخش پس از # کد یک‌بارمصرف است. در پیامک نپذیرفتن، متغیر دوم علت کوتاه است. لینک را به کسی ندهید.</p>
    </details>
    {!configured.missionReady && <p className="secure-error">کلید معتبر، نشانی HTTPS سایت و نام‌های مجزا از الگوی ورود و اعلان قدیمی لازم است.</p>}
    <label><input type="checkbox" checked={enabled} disabled={!configured.missionReady && !enabled} onChange={e=>onChange(e.target.checked)} />
      الگوها تأیید شده‌اند؛ لینک امدادگر و پیامک پاسخ به مشتری فعال شود</label>
    <p>«ذخیره تنظیمات» را بزنید. فقط برای بیعانه یا خرید پرداخت‌شده است. برای کار قبلی از جزئیات درخواست یا سفارش، «ارسال لینک تازه» را بزنید. خاموش‌کردن این گزینه لینک‌های باز را می‌بندد.</p>
  </section>;
}
