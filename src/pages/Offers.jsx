import React from 'react';
import { useStore } from '../lib/store';
import { Btn, Icon, PhotoIcon, Reveal, useFakeLoad, Skeleton } from '../components/ui';
import { toFa } from '../lib/utils';

const DEFAULT_PERKS = [
  ['تست دیجیتال شارژ دینام قبل از تعویض', 'نصب استاندارد بدون ریست شدن حافظه ECU', 'اعزام سریع شبانه‌روزی در شهر و جاده'],
  ['بازگشایی کارتن پلمپ در حضور مشتری', 'برگه گارانتی معتبر شرکتی و فاکتور رسمی', 'مقاوم در برابر گرما و رطوبت اقلیم چابهار'],
  ['موجودی کامل باتری‌های ۹۰ تا ۲۲۵ آمپر', 'اعزام واحد سیار تا پایانه مرزی ریمدان', 'پشتیبانی تخصصی کامیون، تریلی و شناور']
];

export default function Offers() {
  const { state } = useStore();
  const loading = useFakeLoad();
  const s = state.settings;
  const offers = (state.offers || []).filter((o) => o.active);
  const banners = (state.banners || []).filter((b) => b.active).sort((a, b) => a.order - b.order);

  return (
    <div className="page">
      <div className="container">
        <div className="page-head" style={{ textAlign: 'center' }} data-bg-zone="0">
          <span className="kicker">شفافیت قیمت، اصالت کالا و خدمات رایگان در محل</span>
          <h1>مزایا و ضمانت‌های خرید مستقیم</h1>
          <p style={{ marginInline: 'auto' }}>
            ما به جای وعده‌های تبلیغاتی غیرواقعی، خدمات واقعی و ملموس ارائه می‌دهیم: ارسال، نصب و تست دیجیتال دینام رایگان به همراه گارانتی معتبر شرکتی.
          </p>
        </div>

        {loading ? (
          <div className="cards-grid g3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="card">
                <Skeleton h={180} r={14} />
                <Skeleton h={22} w="70%" style={{ marginTop: 14 }} />
                <Skeleton h={14} w="90%" style={{ marginTop: 8 }} />
              </div>
            ))}
          </div>
        ) : (
          <>
            {banners.map((b, i) => (
              <Reveal key={b.id} delay={i * 50} style={{ marginBottom: 28 }}>
                <div className="banner-hero" data-bg-zone="1">
                  <picture><source media="(max-width: 640px)" srcSet={b.imageMobile || b.imageDesktop} /><img src={b.imageDesktop} alt={b.title} /></picture>
                  <div className="banner-ov">
                    <div>
                      <h3>{b.title}</h3>
                      <p>{b.subtitle}</p>
                    </div>
                    <Btn to={b.link || '/batteries'} variant="yellow" iconEnd="chevron">{b.link === '/emergency' ? 'درخواست امداد' : b.link === '/offers' ? 'مشاهده مزایا' : /^https?:/i.test(b.link || '') ? 'مشاهده جزئیات' : 'مشاهده لیست قیمت باتری‌ها'}</Btn>
                  </div>
                </div>
              </Reveal>
            ))}

            <div className="cards-grid g3" data-bg-zone="2">
              {offers.map((o, i) => {
                const perks = Array.isArray(o.perks) && o.perks.length ? o.perks : DEFAULT_PERKS[i % DEFAULT_PERKS.length];
                const ribbonText = String(o.highlight ?? '').trim();
                const showRibbon = o.ribbonEnabled !== false && Boolean(ribbonText);
                return (
                  <Reveal key={o.id} delay={i * 60}>
                    <div className="card advantage-card" style={{ height: '100%' }}>
                      <div className="adv-media">
                        {o.image ? <img src={o.image} alt={o.title} loading="lazy" /> : null}
                        {showRibbon && <span className="adv-ribbon">{ribbonText}</span>}
                        <PhotoIcon name={o.icon || (i === 0 ? 'clock' : i === 1 ? 'shield' : 'truck')} size={44} className="adv-jewel" />
                      </div>
                      <div className="adv-body">
                        <h3>{o.title}</h3>
                        <p>{o.desc}</p>
                        <ul className="adv-perks">
                          {perks.map((pk, idx2) => (
                            <li key={idx2}><Icon name="check" size={15} /> <span>{pk}</span></li>
                          ))}
                        </ul>
                        <div className="adv-foot" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <Btn to="/batteries" variant="primary" size="sm" icon="battery">فروشگاه باتری</Btn>
                          <Btn to="/emergency" variant="ghost" size="sm" icon="bolt">درخواست امداد</Btn>
                        </div>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>

            <div className="cta-band" style={{ marginTop: 42 }} data-bg-zone="3">
              <div>
                <h2>نیاز به مشاوره انتخاب آمپر مناسب خودرویتان دارید؟</h2>
                <p>مستقیم با تکنسین مجرب مجموعه تماس بگیرید تا دقیق‌ترین باتری متناسب با خودروی شما معرفی شود.</p>
              </div>
              <div className="cta-band-actions">
                <Btn href={`tel:${s.emergencyPhone.replace(/\s/g, '')}`} variant="yellow" size="lg" icon="phone">
                  {toFa(s.emergencyPhone)}
                </Btn>
                <Btn to="/batteries" variant="outline-light" size="lg" iconEnd="chevron">مشاهده لیست قیمت</Btn>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
