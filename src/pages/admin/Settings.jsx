import React, { useState } from 'react';
import { useStore } from '../../lib/store';
import { Btn, Icon, Field, Modal, Badge } from '../../components/ui';
import { toFa, cn } from '../../lib/utils';
export default function Settings() {
  const { state, act } = useStore();
  const [edits, setEdits] = useState({});
  const s = { ...state.settings,...edits };
  const set = (key,value) => setEdits(e => ({ ...e, [key]:value }));
  const update = fn => {
    const result = fn({ settings:s }).settings;
    for (const key of Object.keys(result)) if (result[key] !== s[key]) set(key,result[key]);
  };
  const save = async () => {
    if (await act('settings',{patch:edits},'تنظیمات روی سرور ذخیره شد.')) setEdits({});
  };

  const STATUS = [
    { k: 'active', label: 'فعال — پذیرش کامل درخواست‌ها', tone: 'green' },
    { k: 'limited', label: 'محدود — پذیرش با ظرفیت کمتر', tone: 'amber' },
    { k: 'offline', label: 'آفلاین — توقف موقت پذیرش آنلاین', tone: 'red' }
  ];

  return (
    <>
      <div className="admin-panel">
        <div className="panel-head"><div><h2>هویت کسب‌وکار</h2><p>نام‌ها و معرفی برند در سراسر سامانه</p></div></div>
        <div className="form-grid">
          <Field label="نام کامل برند"><input className="input" value={s.brandName} onChange={(e) => set('brandName', e.target.value)} /></Field>
          <Field label="نام کوتاه (لوگو)"><input className="input" value={s.brandShort} onChange={(e) => set('brandShort', e.target.value)} /></Field>
          <Field label="شعار (زیر لوگو)"><input className="input" value={s.tagline} onChange={(e) => set('tagline', e.target.value)} /></Field>
          <Field label="معرفی کوتاه (فوتر و درباره ما)" className="span2">
            <textarea className="input" rows={3} value={s.aboutShort} onChange={(e) => set('aboutShort', e.target.value)} />
          </Field>
        </div>
      </div>

      <div className="admin-panel">
        <div className="panel-head">
          <div>
            <h2>امضای سازنده / طراح در انتهای سایت (فوتر)</h2>
            <p>نمایش و ویرایش عبارت «ساخته شده توسط ...» در بخش پایینی صفحات سایت</p>
          </div>
        </div>
        <div className="form-grid">
          <Field label="وضعیت نمایش در فوتر">
            <button
              type="button"
              className={cn('chip', s.creatorCreditEnabled !== false && 'on')}
              onClick={() => set('creatorCreditEnabled', s.creatorCreditEnabled === false)}
            >
              <Icon name="sparkle" size={16} />
              {s.creatorCreditEnabled !== false ? 'نمایش در پایین سایت فعال است' : 'مخفی (غیرفعال)'}
            </button>
          </Field>
          <Field label="عنوان پیشوند" hint="مثلاً: ساخته شده توسط">
            <input
              className="input"
              value={s.creatorPrefix ?? 'ساخته شده توسط'}
              onChange={(e) => set('creatorPrefix', e.target.value)}
              placeholder="ساخته شده توسط"
            />
          </Field>
          <Field label="نام سازنده (قابل تغییر به هر نام دلخواه)" className="span2" hint="مثلاً: آقای آرمین محمدی">
            <input
              className="input"
              value={s.creatorName ?? 'آقای آرمین محمدی'}
              onChange={(e) => set('creatorName', e.target.value)}
              placeholder="مثلاً: آقای آرمین محمدی"
            />
          </Field>
        </div>
      </div>

      <div className="admin-panel">
        <div className="panel-head"><div><h2>لوگو و آیکون‌ها</h2><p>تصاویر اصلی سامانه و دکمه‌های شناور (پیشنهاد: مربع بدون پس‌زمینه (PNG))</p></div></div>
        <div className="form-grid">
          <Field label="لوگوی سامانه (هدر و فوتر)" hint="پیشنهاد: حداقل 200x200 پیکسل">
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              {s.brandLogo ? <img src={s.brandLogo} style={{ width: 44, height: 44, objectFit: 'contain' }} alt="" /> : <Icon name="image" size={32} />}
              <label className="btn btn-outline-brand btn-sm" style={{ cursor: 'pointer' }}>
                انتخاب تصویر
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = () => update((st) => ({ ...st, settings: { ...st.settings, brandLogo: r.result } }));
                  r.readAsDataURL(f);
                }} />
              </label>
              {s.brandLogo && <button className="btn btn-outline-red btn-sm" onClick={() => update((st) => ({ ...st, settings: { ...st.settings, brandLogo: '' } }))}>حذف</button>}
            </div>
          </Field>
          
          <Field label="آیکون مکعب زرد (دکمه شناور امداد)" hint="پیشنهاد: مربع 128x128 پیکسل">
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              {s.speedDialIcon ? <img src={s.speedDialIcon} style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: '50%' }} alt="" /> : <div style={{ width: 44, height: 44, background: 'var(--brand)', borderRadius: '50%', display: 'grid', placeItems: 'center' }}><Icon name="bolt" /></div>}
              <label className="btn btn-outline-brand btn-sm" style={{ cursor: 'pointer' }}>
                انتخاب تصویر
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = () => update((st) => ({ ...st, settings: { ...st.settings, speedDialIcon: r.result } }));
                  r.readAsDataURL(f);
                }} />
              </label>
              {s.speedDialIcon && <button className="btn btn-outline-red btn-sm" onClick={() => update((st) => ({ ...st, settings: { ...st.settings, speedDialIcon: '' } }))}>حذف</button>}
            </div>
          </Field>
        </div>
      </div>

      <div className="admin-panel">
        <div className="panel-head"><div><h2>آدرس و ساعات کاری</h2></div></div>
        <div className="form-grid">
          <Field label="آدرس دفتر / فروشگاه" className="span2"><input className="input" value={s.address} onChange={(e) => set('address', e.target.value)} /></Field>
          <Field label="ساعات کاری" className="span2"><input className="input" value={s.hours} onChange={(e) => set('hours', e.target.value)} /></Field>
        </div>
      </div>

      <div className="admin-panel">
        <div className="panel-head"><div><h2>بیعانه حضور</h2><p>مبلغ بیعانه جهت اطمینان از حضور مشتری در محل و حق سرویس و ایاب‌وذهاب اعزام امدادگر</p></div></div>
        <div className="form-grid">
          <Field label="وضعیت بیعانه">
            <button className={cn('chip', s.deposit?.enabled && 'on')} onClick={() => update((st) => ({ ...st, settings: { ...st.settings, deposit: { ...st.settings.deposit, enabled: !st.settings.deposit?.enabled } } }))}>
              <Icon name="shield" size={16} /> {s.deposit?.enabled ? 'بیعانه فعال است' : 'بیعانه غیرفعال است'}
            </button>
          </Field>
          <Field label="مبلغ بیعانه (تومان)">
            <input className="input" type="number" min="0" step="5000" value={s.deposit?.amount ?? 0} onChange={(e) => update((st) => ({ ...st, settings: { ...st.settings, deposit: { ...st.settings.deposit, amount: Number(e.target.value) || 0 } } }))} />
          </Field>
          <Field label="توضیح برای مشتری" className="span2">
            <textarea className="input" rows={2} value={s.deposit?.note || ''} onChange={(e) => update((st) => ({ ...st, settings: { ...st.settings, deposit: { ...st.settings.deposit, note: e.target.value } } }))} />
          </Field>
        </div>
      </div>

      <div className="admin-panel">
        <div className="panel-head"><div><h2>سقف‌های ضد سوءاستفاده</h2><p>برای جلوگیری از ثبت درخواست‌های ساختگی</p></div></div>
        <div className="form-grid">
          <Field label="حداکثر درخواست فعال همزمان به ازای هر مشتری">
            <input className="input" type="number" min="1" value={s.limits?.maxActive ?? 1} onChange={(e) => update((st) => ({ ...st, settings: { ...st.settings, limits: { ...st.settings.limits, maxActive: Number(e.target.value) || 1 } } }))} />
          </Field>
          <Field label="حداکثر درخواست در روز به ازای هر مشتری">
            <input className="input" type="number" min="1" value={s.limits?.maxDaily ?? 3} onChange={(e) => update((st) => ({ ...st, settings: { ...st.settings, limits: { ...st.settings.limits, maxDaily: Number(e.target.value) || 1 } } }))} />
          </Field>
        </div>
      </div>

      <div className="admin-panel">
        <div className="panel-head"><div><h2>وضعیت کسب‌وکار</h2><p>روی همه صفحات سامانه به‌صورت نوار اطلاع‌رسانی نمایش داده می‌شود</p></div></div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          {STATUS.map((st) => (
            <button key={st.k} onClick={() => set('status', st.k)}
              style={{ borderRadius: 13, border: `2px solid ${s.status === st.k ? 'var(--brand)' : 'var(--line-2)'}`, padding: '10px 16px', background: s.status === st.k ? 'var(--brand-soft)' : 'var(--surface-2)', fontWeight: 700, fontSize: '.88rem' }}>
              <Badge tone={st.tone} dot>{st.label}</Badge>
            </button>
          ))}
        </div>
        <Field label="پیام سفارشی وضعیت" hint="مثلاً دلیل محدودیت یا تشکر از صبر مشتریان">
          <input className="input" value={s.statusMessage} onChange={(e) => set('statusMessage', e.target.value)} />
        </Field>
      </div>

      <div className="admin-panel">
        <h2>وضعیت اتصال</h2>
        <p>ورود مدیر، مالک و امدادگر: {state.availability.directStaff ? 'فقط رمز' : 'رمز و پیامک'} · ورود مشتری: پیامک</p>
        <p>اعلان پیامکی همکاران: {state.configured.alerts ? 'تنظیم شده' : 'اختیاری، تنظیم نشده'} · پیامک ورود: {state.configured.sms ? 'تنظیم شده' : 'نیاز به تنظیم'} · زیبال: {state.configured.payment ? 'تنظیم شده' : 'نیاز به تنظیم'}</p>
        <p>وارد شدن تنظیمات به معنی موفقیت تراکنش نیست. تغییر کلیدها و رمز مدیریت فقط در تنظیمات محرمانهٔ سرور انجام می‌شود.</p>
      </div>
      <Btn variant="primary" icon="check" onClick={save}>ذخیره تنظیمات</Btn>
    </>
  );
}
