import React from 'react';
import { useStore } from '../lib/store';
import { Btn, Icon, Badge, Reveal } from '../components/ui';
import { toFa } from '../lib/utils';

export default function Areas() {
  const { state } = useStore();
  const areas = (state.areas || []).filter((a) => a.active);
  const s = state.settings;

  return (
    <div className="page">
      <div className="container">
        <div className="page-head" style={{ textAlign: 'center' }}>
          <span className="kicker">شبانه‌روزی از مرکز شهر چابهار تا پایانه مرزی ریمدان</span>
          <h1>مناطق تحت پوشش امداد و ارسال رایگان</h1>
          <p style={{ marginInline: 'auto' }}>
            واحدهای سیار امداد باتری ایرانیان به صورت ۲۴ ساعته در سراسر چابهار، منطقه آزاد، کنارک، تیس و محور ترانزیتی مرز ریمدان آماده خدمت‌رسانی هستند.
          </p>
        </div>

        <div className="cards-grid g3">
          {areas.map((a, i) => (
            <Reveal key={a.id} delay={i * 45}>
              <div className="card" style={{ height: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span className="svc-ic" style={{ margin: 0, width: 44, height: 44, borderRadius: 12 }}>
                    <Icon name={i === 2 ? 'truck' : 'pin'} size={21} />
                  </span>
                  <Badge tone="green" dot>پوشش فعال ۲۴/۷</Badge>
                </div>
                <h3>{a.name}</h3>
                <p style={{ margin: '8px 0 16px' }}>{a.desc}</p>
                <div className="card-meta">
                  <Badge tone="brand"><Icon name="clock" size={12} /> {a.eta}</Badge>
                  <Btn to="/emergency" variant="ghost" size="sm" iconEnd="chevron">ثبت درخواست</Btn>
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        <div className="note-box" style={{ marginTop: 28, justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon name="truck" size={20} />
            <span>
              <b>ناوگان سنگین، تریلی و جاده‌ای:</b> ارسال باتری‌های ۹۰ تا ۲۲۵ آمپر تا شعاع ۱۵۰ کیلومتری و مرز ریمدان انجام می‌شود.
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
