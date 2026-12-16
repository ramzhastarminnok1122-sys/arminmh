import React, { useState } from 'react';
import { useStore } from '../lib/store';
import { Btn, Icon, PhotoIcon, Field, Reveal } from '../components/ui';
import { cn, isMobile, normPhone, toFa, uid, telHref, waHref } from '../lib/utils';
import { persistCustomerRecord } from '../lib/customerRecords';

export default function Contact() {
  const { state, customer, toast } = useStore();
  const s = state.settings;
  const [form, setForm] = useState({ name: customer?.name || '', phone: customer?.phone || '', text: '' });
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const valid = form.name.trim().length >= 3 && (!!customer || isMobile(form.phone)) && form.text.trim().length >= 10;

  const send = async () => {
    if (!navigator.onLine) {
      toast('شما آفلاین هستید. لطفاً اینترنت خود را بررسی کنید.', 'error');
      return;
    }
    if (!valid || submitting) { setTouched(true); return; }
    setSubmitting(true);
    const message = { id: uid(), name: form.name.trim(), phone: normPhone(form.phone), text: form.text.trim() };
    try {
      await persistCustomerRecord('message', message);
      setForm({ name: customer?.name || '', phone: customer?.phone || '', text: '' }); setTouched(false);
      toast('پیام شما با تأیید سرور ثبت شد؛ در اولین فرصت تماس می‌گیریم.');
    } catch (error) {
      toast(error.message || 'سرور ثبت پیام را تأیید نکرد؛ پیام ذخیره نشده است.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const wa = waHref(s.whatsapp);

  return (
    <div className="page">
      <div className="container">
        <div className="page-head" style={{ textAlign: 'center' }}>
          <span className="kicker">هر ساعتی، هر سوالی</span>
          <h1>تماس با ما</h1>
          <p style={{ marginInline: 'auto' }}>برای امداد فوری حتماً تماس بگیرید؛ برای بقیه موارد، پیام بگذارید.</p>
        </div>

        <div className="cards-grid" style={{ marginBottom: 40 }} data-bg-zone="1">
          <Reveal><a className="card contact-card" href={telHref(s.emergencyPhone)} style={{ height: '100%' }}>
            <PhotoIcon name="phone" size={54} />
            <div><span>خط امداد شبانه‌روزی</span><b>{toFa(s.emergencyPhone)}</b></div>
          </a></Reveal>
          <Reveal delay={70}><a className="card contact-card" href={wa} target="_blank" rel="noreferrer" style={{ height: '100%' }}>
            <PhotoIcon name="whatsapp" size={54} />
            <div><span>واتساپ (ارسال عکس و موقعیت)</span><b>{toFa(s.whatsapp)}</b></div>
          </a></Reveal>
          <Reveal delay={140}><a className="card contact-card" href={telHref(s.officePhone)} style={{ height: '100%' }}>
            <PhotoIcon name="headset" size={54} />
            <div><span>تماس مستقیم مدیریت</span><b>{toFa(s.officePhone)}</b></div>
          </a></Reveal>
          <Reveal delay={210}><a className="card contact-card" href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noreferrer" style={{ height: '100%' }}>
            <PhotoIcon name="shield" size={54} />
            <div><span>صفحه رسمی اینستاگرام</span><b style={{ direction: 'ltr' }}>@{s.instagram}</b></div>
          </a></Reveal>
        </div>

        <div className="grid-2">
          <Reveal className="admin-panel">
            <h2 style={{ fontSize: '1.15rem', marginBottom: 6 }}>پیام بگذارید</h2>
            <p style={{ color: 'var(--muted)', fontSize: '.88rem', marginBottom: 18 }}>سؤال، پیشنهاد یا انتقاد — همه خوانده می‌شود.</p>
            <div className="form-grid">
              <Field label="نام شما" error={touched && form.name.trim().length < 3 && 'نام را کامل بنویسید'}>
                <input className={cn('input', touched && form.name.trim().length < 3 && 'err')} readOnly={!!customer} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="شماره موبایل" error={touched && !(!!customer || isMobile(form.phone)) && 'شماره معتبر وارد کنید'}>
                <input className={cn('input', touched && !(!!customer || isMobile(form.phone)) && 'err')} readOnly={!!customer} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0912 345 6789" />
              </Field>
              <Field label="پیام شما" className="span2" error={touched && form.text.trim().length < 10 && 'پیام را کامل‌تر بنویسید'}>
                <textarea className={cn('input', touched && form.text.trim().length < 10 && 'err')} rows={4} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />
              </Field>
            </div>
            <Btn variant="primary" icon="check" onClick={send} disabled={submitting} style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>{submitting ? 'در حال ارسال…' : 'ارسال پیام'}</Btn>
          </Reveal>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <Reveal delay={80} className="admin-panel" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
                <PhotoIcon name="pin" size={48} />
                <div>
                  <h3 style={{ fontSize: '1.02rem', marginBottom: 4 }}>مسیریابی و اعزام فوری</h3>
                  <p style={{ fontSize: '.86rem', color: 'var(--muted)', margin: 0 }}>{s.address}</p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Btn to="/areas" variant="primary" size="sm" icon="map">نقشه زنده مناطق پوشش</Btn>
                <Btn to="/emergency" variant="red" size="sm" icon="bolt">درخواست امداد در محل</Btn>
              </div>
            </Reveal>
            <Reveal delay={140} className="card" style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <img src="/assets/images/hero-shop.webp" alt="فروشگاه امداد باتری ایرانیان" style={{ width: 150, height: 110, objectFit: 'cover', borderRadius: 14, flex: 'none' }} />
              <div style={{ flex: '1 1 180px' }}>
                <h3 style={{ fontSize: '1rem' }}>فروشگاه و انبار مرکزی</h3>
                <p style={{ fontSize: '.86rem', color: 'var(--muted)', margin: '6px 0' }}>{s.address}</p>
                <span style={{ fontSize: '.84rem', color: 'var(--muted)', display: 'flex', gap: 6, alignItems: 'center' }}><Icon name="clock" size={14} /> {s.hours}</span>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </div>
  );
}
