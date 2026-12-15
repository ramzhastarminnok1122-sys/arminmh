import { customer } from '../lib/api';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, PhotoIcon, Badge, Reveal } from '../components/ui';
import RealChabaharMap from '../components/RealChabaharMap';
import { toFa } from '../lib/utils';

const prefillStorageKey = () => {
  try {
    const account = customer();
    const identity = account && (account.id || account.phone);
    return identity ? `chb_prefill_loc:${encodeURIComponent(String(identity))}` : 'chb_prefill_loc:guest';
  } catch {
    return 'chb_prefill_loc:guest';
  }
};

const AREA_PHOTOS = [
  '/assets/images/hero-van.webp',
  '/assets/images/about-team.webp',
  '/assets/images/offer-heavy-rimdan.webp'
];

export default function Areas() {
  const { state, toast } = useStore();
  const nav = useNavigate();
  const [mapLoc, setMapLoc] = useState({ lat: null, lng: null, desc: '' });
  const areas = (state.areas || []).filter((a) => a.active);
  const s = state.settings;

  return (
    <div className="page">
      <div className="container">
        <div className="page-head" style={{ textAlign: 'center' }} data-bg-zone="0">
          <span className="kicker">شبانه‌روزی از مرکز شهر چابهار تا پایانه مرزی ریمدان</span>
          <h1>نقشه آنلاین و مناطق تحت پوشش</h1>
          <p style={{ marginInline: 'auto' }}>
            واحدهای سیار امداد باتری ایرانیان به صورت ۲۴ ساعته در سراسر چابهار، منطقه آزاد، کنارک، تیس و محور ترانزیتی مرز ریمدان آماده خدمت‌رسانی هستند.
          </p>
        </div>

        <div className="bento-map-panel" style={{ marginBottom: 38 }} data-bg-zone="1">
          <RealChabaharMap
            value={mapLoc}
            pricing shop={s.shopLocation}
            height={390}
            approveButtonLabel="تأیید همین آدرس و ثبت درخواست امداد فوری"
            onChange={(nx) => setMapLoc((p) => ({ ...p, ...nx }))}
            onAddressApproved={(approved) => {
              try {
                sessionStorage.setItem(prefillStorageKey(), JSON.stringify({ ...approved, confirmed: true, at: Date.now() }));
              } catch {}
              toast('موقعیت شما ذخیره شد — خودرو و مشکل را انتخاب کنید');
              nav('/emergency');
            }}
          />
        </div>

        <div className="cards-grid g3">
          {areas.map((a, i) => (
            <Reveal key={a.id} delay={i * 45}>
              <div className="card card-sculpted" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <div className="svc-visual-head">
                  <img src={a.image || AREA_PHOTOS[i % AREA_PHOTOS.length]} alt={a.name} loading="lazy" />
                  <PhotoIcon name={i === 2 ? 'truck' : 'pin'} size={54} className="svc-jewel-float" />
                </div>
                <div className="svc-card-body" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <div style={{ marginBottom: 8 }}>
                    <Badge tone="green" dot>پوشش فعال ۲۴/۷</Badge>
                  </div>
                  <h3>{a.name}</h3>
                  <p style={{ margin: '8px 0 16px' }}>{a.desc}</p>
                  <div className="card-meta" style={{ marginTop: 'auto' }}>
                    <Badge tone="brand"><Icon name="clock" size={12} /> {a.eta}</Badge>
                    <Btn to="/emergency" variant="primary" size="sm" iconEnd="chevron">ثبت درخواست</Btn>
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        <div className="note-box" style={{ marginTop: 28, justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon name="truck" size={20} />
            <span>
              <b>ناوگان سنگین، تریلی و جاده‌ای:</b> ارسال باتری ۲۲۵ آمپر کارپیل در محور چابهار و مرز ریمدان انجام می‌شود.
            </span>
          </div>
          <Btn href={`tel:${s.emergencyPhone.replace(/\s/g, '')}`} variant="primary" size="sm" icon="phone">
            تماس مستقیم: {toFa(s.emergencyPhone)}
          </Btn>
        </div>
      </div>
    </div>
  );
}
