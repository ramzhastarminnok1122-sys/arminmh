import React, { useState } from 'react';
import { MissionSettings } from './MissionLink';
import { useStore } from '../../lib/store';
import { Btn, Icon, Field, Modal, Badge } from '../../components/ui';
import RealChabaharMap from '../../components/MapOnDemand';
import { cityRates, outsideAmount, zoneAt } from '../../../shared/dispatch.mjs';
import { fmtToman, toFa, cn } from '../../lib/utils';
export default function Settings() {
  const { state, act, toast } = useStore();
  const [editingPoint, setEditingPoint] = useState(false);
  const [edits, setEdits] = useState({});
  const s = { ...state.settings,...edits };
  const set = (key,value) => setEdits(e => ({ ...e, [key]:value }));
  const update = fn => {
    const result = fn({ settings:s }).settings;
    for (const key of Object.keys(result)) if (result[key] !== s[key]) set(key,result[key]);
  };
  const save = async () => {
    if (editingPoint) return toast('اول جای مغازه روی نقشه را تأیید کنید یا از ویرایش آن برگردید.', 'error');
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
          <div className="span2">
            <h3 style={{ fontSize: '1rem' }}>مبدأ محاسبه زمان رانندگی</h3>
            {s.shopLocation ? (
              <p>جای مغازه: <bdi dir="ltr">{s.shopLocation.lat}, {s.shopLocation.lng}</bdi> ·{' '}
                <a className="btn-link" href={`https://www.openstreetmap.org/?mlat=${s.shopLocation.lat}&mlon=${s.shopLocation.lng}#map=18/${s.shopLocation.lat}/${s.shopLocation.lng}`} target="_blank" rel="noopener noreferrer">دیدن روی نقشه</a>
              </p>
            ) : <p className="field-error">تا تعیین محل مغازه، زمان مسیرهای داخل شهر باید در صندوق درخواست‌ها بررسی شود.</p>}
            <p className="field-hint">قبل از پذیرش درخواست، جای مغازه را بررسی کنید. اگر آدرس را تغییر دادید، محل را هم روی نقشه تأیید کنید.</p>
            <Btn variant="outline-brand" icon="pin" onClick={() => setEditingPoint(!editingPoint)}>
              {editingPoint ? 'انصراف از تغییر نقطه' : 'تعیین جای مغازه روی نقشه'}
            </Btn>
            {editingPoint && <RealChabaharMap value={s.shopLocation} selectOrigin pricing height={300}
              approveButtonLabel="تأیید جای مغازه" onAddressApproved={({ lat, lng }) => {
                if (zoneAt({ lat, lng }) !== 'city') {
                  toast('نقطه مغازه باید داخل چابهار باشد.', 'error');
                  return false;
                }
                set('shopLocation', { lat, lng });
                setEditingPoint(false);
                toast('برای ثبت مبدأ مسیر، «ذخیره تنظیمات» را بزنید.');
                return true;
              }} />}
          </div>
        </div>
      </div>

      <div className="admin-panel">
        <div className="panel-head"><div><h2>بیعانه حضور</h2><p>تعرفه برای درخواست‌های جدید است و مبلغ پرونده‌های قبلی تغییر نمی‌کند.</p></div></div>
        <div className="form-grid">
          <Field label="وضعیت بیعانه">
            <button className={cn('chip', s.deposit?.enabled && 'on')} onClick={() => update((st) => ({ ...st, settings: { ...st.settings, deposit: { ...st.settings.deposit, enabled: !st.settings.deposit?.enabled } } }))}>
              <Icon name="shield" size={16} /> {s.deposit?.enabled ? 'بیعانه فعال است' : 'بیعانه غیرفعال است'}
            </button>
          </Field>
          <div className="span2 summary-box">
            <b>داخل چابهار · زمان رانندگی از مغازه</b>
            {cityRates.map(([time, amount], i) => (
              <div key={time} className="sum-row">
                <span>{i === 0 && 'تا '}{toFa(time)} دقیقه{i === cityRates.length - 1 && ' و بیشتر'}</span><b>{fmtToman(amount)}</b>
              </div>
            ))}
            <div className="sum-row"><span>بیرون شهر و مرز ریمدان</span><b>{fmtToman(outsideAmount)}</b></div>
            <p className="field-hint">بین این زمان‌ها، مبلغ به نسبت دقیقه‌های کامل مسیر تغییر می‌کند. اگر مسیریابی ممکن نبود، زمان را در جزئیات درخواست بررسی و ثبت کنید.</p>
          </div>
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
        <div className="panel-head"><div><h2>پیامک کارت و ماندهٔ فاکتور</h2><p>پس از ثبت پایان کار امداد، مبلغ با کسر بیعانه و در صورت فعال بودن، اطلاعات کارت برای شمارهٔ مشتری همان پرونده ارسال می‌شود. پیش‌فرض خاموش است.</p></div></div>
        <div className="form-grid">
          <Field label="ارسال پیامک کارت به مشتری" className="span2">
            <button type="button" className={cn('chip',s.paymentCard?.enabled && 'on')} onClick={() => set('paymentCard',{...(s.paymentCard || {}),enabled:!s.paymentCard?.enabled})}>
              <Icon name="banknote" size={16} /> {s.paymentCard?.enabled ? 'روشن — پس از پایان کار ارسال شود' : 'خاموش — هیچ اطلاعات کارتی ارسال نشود'}
            </button>
          </Field>
          <Field label="نام صاحب کارت">
            <input className="input" value={s.paymentCard?.holder || ''} maxLength={80} onChange={e=>set('paymentCard',{...(s.paymentCard || {}),holder:e.target.value})} />
          </Field>
          <Field label="شماره کارت ۱۶ رقمی" hint="فقط شماره کارت؛ رمز، CVV2 یا تاریخ انقضا وارد نکنید.">
            <input className="input" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={19} value={s.paymentCard?.number || ''} onChange={e=>set('paymentCard',{...(s.paymentCard || {}),number:e.target.value.replace(/[^0-9۰-۹٠-٩ -]/g,'')})} />
          </Field>
        </div>
        <p className="field-hint">پیام فقط پس از پایان مأموریت امدادی و وقتی مانده مثبت باشد ارسال می‌شود. مبلغ سفارش باتریِ پیش‌پرداخت‌شده دوباره مطالبه نمی‌شود. بعد از تأیید الگوی پیامک `emdad-balance` در کاوه‌نگار، این گزینه را روشن کنید.</p>
      </div>
      <MissionSettings enabled={!!s.missionSms} onChange={v=>set('missionSms',v)} />
      <div className="admin-panel">
        <h2>وضعیت اتصال</h2>
        <p>ورود مدیر، مالک و امدادگر: {state.availability.directStaff ? 'فقط رمز' : 'رمز و پیامک'} · ورود مشتری: پیامک</p>
        <p>اعلان قدیمی تک‌کدی: {state.configured.alerts ? 'تنظیم شده' : 'اختیاری، تنظیم نشده'} · پیامک ورود: {state.configured.sms ? 'تنظیم شده' : 'نیاز به تنظیم'} · زیبال: {state.configured.payment ? 'تنظیم شده' : 'نیاز به تنظیم'}</p>
        <p>وارد شدن تنظیمات به معنی موفقیت تراکنش نیست. تغییر کلیدها و رمز مدیریت فقط در تنظیمات محرمانهٔ سرور انجام می‌شود.</p>
      </div>
      <Btn variant="primary" icon="check" onClick={save}>ذخیره تنظیمات</Btn>
    </>
  );
}
