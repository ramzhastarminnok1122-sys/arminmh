import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore, RANK } from '../lib/store';
import { Btn, Icon, PhotoIcon, Reveal, Stars } from '../components/ui';
import RealChabaharMap from '../components/RealChabaharMap';
import { toFa, fmtToman, cn } from '../lib/utils';

const DEFAULT_HERO_DESKTOP = '/assets/images/hero-sign-desktop.webp?v=14';
const DEFAULT_HERO_MOBILE = '/assets/images/hero-sign-mobile.webp?v=14';

const REVIEW_ROUTES = ['چابهار — مسیر تیس', 'منطقه آزاد چابهار', 'محور ترانزیتی مرز ریمدان'];

/* نوار وضعیت مهندسی لحظه‌ای — الهام‌گرفته از Linear / Rivian Telemetry */
function TelemetryStrip() {
  const { state } = useStore();
  const online = (state.technicians || []).filter((t) => t.online);
  const active = (state.requests || []).filter((r) => RANK[r.status] >= 2 && RANK[r.status] < 5);
  const avg = online.length
    ? Math.max(15, Math.round(online.reduce((t, x) => t + (x.travel || 25), 0) / online.length / 6))
    : 20;

  const metrics = [
    { code: '01', label: 'واحدهای سیار آنلاین', value: `${toFa(online.length)} اکیپ فعال`, live: true },
    { code: '02', label: 'زمان رسیدن در شهر چابهار', value: `میانگین ${toFa(avg)} دقیقه` },
    { code: '03', label: 'شعاع پوشش جاده‌ای', value: 'چابهار، کنارک تا مرز ریمدان' },
    { code: '04', label: 'مأموریت‌های فعال لحظه‌ای', value: `${toFa(active.length)} پرونده در مسیر` }
  ];

  return (
    <div className="telemetry-rail-wrap" data-bg-zone="0">
      <div className="container">
        <div className="telemetry-rail">
          {metrics.map((m) => (
            <div key={m.code} className="telemetry-cell">
              <span className="tm-index">{m.code}</span>
              <div className="tm-body">
                <small>
                  {m.live && <i className="tm-live-dot" />}
                  {m.label}
                </small>
                <b>{m.value}</b>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* اسلایدر معماری Split-Deck — تلفیق Polestar + Rivian با کنترل‌های کاملاً روان و لمسی */
function SplitDeckSlider({ slides }) {
  const [idx, setIdx] = useState(0);
  const [animKey, setAnimKey] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef(null);
  const n = slides.length;

  useEffect(() => {
    if (paused || n <= 1) return undefined;
    const timer = setTimeout(() => {
      setIdx((prev) => (prev + 1) % n);
      setAnimKey((k) => k + 1);
    }, 5600);
    return () => clearTimeout(timer);
  }, [idx, paused, n, animKey]);

  const go = (target) => {
    if (n <= 0) return;
    setIdx(((target % n) + n) % n);
    setAnimKey((k) => k + 1);
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };
  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 42) {
      go(delta > 0 ? idx + 1 : idx - 1);
    }
  };

  const current = slides[idx] || slides[0];
  if (!current) return null;

  return (
    <section className="section aw-slider-section" data-bg-zone="1">
      <div className="container">
        <div className="aw-sec-bar">
          <div>
            <span className="aw-eyebrow">گزارش مستند میدانی • FIELD DISPATCH</span>
            <h2>عملیات واقعی در سراسر چابهار و محورهای ترانزیتی</h2>
          </div>
          {n > 1 && (
            <div className="aw-slider-controls" aria-label="کنترل اسلایدر">
              <button
                type="button"
                className="aw-pill-nav"
                onClick={() => go(idx - 1)}
                aria-label="اسلاید قبلی"
              >
                <Icon name="chevron" size={18} />
              </button>
              <span className="aw-slide-fraction" dir="ltr">
                {String(idx + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
              </span>
              <button
                type="button"
                className="aw-pill-nav"
                onClick={() => go(idx + 1)}
                aria-label="اسلاید بعدی"
              >
                <Icon name="chevron" size={18} style={{ transform: 'scaleX(-1)' }} />
              </button>
            </div>
          )}
        </div>

        <div
          className="split-deck-frame"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* ستون تصویر مستند */}
          <div className="sdeck-visual">
            {slides.map((sl, i) => (
              <div
                key={sl.id}
                className={cn('sdeck-photo-layer', i === idx && 'is-active')}
                aria-hidden={i !== idx}
              >
                <img src={sl.image} alt={sl.title} loading={i === 0 ? 'eager' : 'lazy'} />
              </div>
            ))}
            <div className="sdeck-photo-tag">
              <span className="sdeck-dot" />
              <span>{current.badge || 'واحد عملیاتی چابهار'}</span>
            </div>
            {n > 1 && (
              <div className="sdeck-stage-arrows">
                <button type="button" className="sdeck-stage-btn" onClick={() => go(idx - 1)} aria-label="اسلاید قبلی">
                  <Icon name="chevron" size={20} />
                </button>
                <button type="button" className="sdeck-stage-btn" onClick={() => go(idx + 1)} aria-label="اسلاید بعدی">
                  <Icon name="chevron" size={20} style={{ transform: 'scaleX(-1)' }} />
                </button>
              </div>
            )}
          </div>

          {/* ستون متن و فصل‌های تعاملی */}
          <div className="sdeck-editorial">
            <div className="sdeck-active-copy" key={current.id}>
              <span className="sdeck-step-num" dir="ltr">
                CHAPTER {String(idx + 1).padStart(2, '0')}
              </span>
              <h3>{current.title}</h3>
              {current.subtitle && <p>{current.subtitle}</p>}
              <div className="sdeck-cta-row">
                <Btn to={current.link || '/emergency'} variant="primary" iconEnd="chevron">
                  {current.ctaText || 'مشاهده و اقدام'}
                </Btn>
              </div>
            </div>

            {n > 1 && (
              <div className="sdeck-track-list" role="tablist" aria-label="انتخاب اسلاید">
                {slides.map((sl, i) => {
                  const active = i === idx;
                  return (
                    <button
                      key={sl.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={cn('sdeck-track-item', active && 'is-active')}
                      onClick={() => go(i)}
                    >
                      <span className="sdeck-ti-num" dir="ltr">{String(i + 1).padStart(2, '0')}</span>
                      <span className="sdeck-ti-title">{sl.title}</span>
                      <i
                        key={active ? animKey : 'idle'}
                        className="sdeck-ti-bar"
                        style={
                          active && !paused
                            ? { animation: 'albumFill 5.6s linear forwards' }
                            : { width: i < idx ? '100%' : '0%' }
                        }
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const { state, addToCart, setCartOpen, toast } = useStore();
  const nav = useNavigate();
  const hc = state.homeContent;
  const s = state.settings;

  const slides = (state.slides || []).filter((x) => x.active).sort((a, b) => a.order - b.order);
  const services = (state.services || []).filter((x) => x.active).sort((a, b) => a.order - b.order).slice(0, 4);
  const offers = (state.offers || []).filter((o) => o.active).slice(0, 3);
  const reviews = (state.reviews || []).filter((r) => r.approved && r.featured).slice(0, 3);

  const [batFilter, setBatFilter] = useState('all');
  const [homeMapLoc, setHomeMapLoc] = useState({ lat: 25.2919, lng: 60.643, desc: '' });

  const showroomBatteries = useMemo(() => {
    const all = (state.batteries || []).filter((b) => b.active !== false);
    const filtered = all.filter((b) => {
      if (batFilter === 'light') return b.capacity <= 74;
      if (batFilter === 'suv') return b.capacity > 74 && b.capacity <= 100;
      if (batFilter === 'heavy') return b.capacity >= 150;
      return true;
    });
    return filtered.slice(0, 6);
  }, [state.batteries, batFilter]);

  const desktopBg = hc.hero.bgDesktop || DEFAULT_HERO_DESKTOP;
  const mobileBg = hc.hero.bgMobile || desktopBg || DEFAULT_HERO_MOBILE;
  const overlayColor = hc.hero.overlayColor || '#040c24';
  const overlayAlpha = Math.min(0.92, Math.max(0.08, (hc.hero.overlayOpacity ?? 44) / 100));
  const blurStyle = hc.hero.overlayBlur ? { filter: `blur(${hc.hero.overlayBlur}px)` } : undefined;

  return (
    <>
      {/* ========== HERO تمام‌صفحه دوگانه (حفظ کامل طبق دستور کاربر + اتصال پنل ادمین) ========== */}
      <section className="hero hero-fullbleed-sign" data-bg-zone="0">
        <div className="hero-bg">
          <img
            src={desktopBg}
            alt="امداد باتری شبانه‌روزی چابهار"
            className="hero-media-desktop"
            style={blurStyle}
          />
          <img
            src={mobileBg}
            alt="امداد باتری شبانه‌روزی چابهار"
            className="hero-media-mobile"
            style={blurStyle}
          />
        </div>
        <div
          className="hero-sign-veil"
          style={{
            '--hero-ov-color': overlayColor,
            '--hero-ov-alpha': overlayAlpha
          }}
        />
        <div className="container hero-in hero-in-royal">
          <div className="hero-floating-copy">
            <span className="hero-badge"><i className="dot" /> {hc.hero.badge}</span>
            <h1>{hc.hero.title}</h1>
            <p className="hero-sub">{hc.hero.subtitle}</p>
            <div className="hero-cta">
              <Btn to="/emergency" variant="red" size="lg" icon="bolt">{hc.hero.cta1}</Btn>
              <Btn to="/batteries" variant="outline-light" size="lg" iconEnd="chevron">{hc.hero.cta2}</Btn>
              <button
                type="button"
                className="hero-tour-pill"
                onClick={() => window.dispatchEvent(new CustomEvent('open-tour'))}
              >
                <Icon name="globe" size={17} /> راهنمای گام‌به‌گام
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ========== ۱. نوار وضعیت مهندسی لحظه‌ای (Linear / Rivian Telemetry) ========== */}
      <TelemetryStrip />

      {/* ========== ۲. اسلایدر مستند Split-Deck (Polestar / Rivian Concept) ========== */}
      {slides.length > 0 && <SplitDeckSlider slides={slides} />}

      {/* ========== ۳. شبکه نامتقارن Bento خدمات و تعهدات فنی (Apple / Awwwards Bento Grid) ========== */}
      <section className="section aw-bento-section" data-bg-zone="1">
        <div className="container">
          <div className="aw-sec-bar">
            <div>
              <span className="aw-eyebrow">معماری خدمات • SERVICE ARCHITECTURE</span>
              <h2>استاندارد مهندسی امداد و نصب در محل</h2>
            </div>
            <Btn to="/services" variant="ghost" iconEnd="chevron">مشاهده تمام خدمات</Btn>
          </div>

          <div className="aw-bento-grid">
            {/* تایل ویژه تیره ۲ ستونه */}
            <Reveal className="aw-bento-cell aw-bento-dark aw-span-2">
              <div className="aw-bento-top">
                <PhotoIcon name="bolt" size={48} tone="amber" />
                <span className="aw-bento-code" dir="ltr">DISPATCH • 24/7</span>
              </div>
              <div className="aw-bento-main">
                <div className="aw-giant-stat">۲۰<span>دقیقه</span></div>
                <h3>اعزام فوری تکنسین برق خودرو به نقطه دقیق شما</h3>
                <p>
                  پیش از تعویض هر باتری، سلامت دینام، استارت و نشتی برق خودرو با دستگاه تستر دیجیتال بررسی می‌شود تا اگر باتری فعلی سالم بود، هزینه اضافی نپردازید.
                </p>
              </div>
              <div className="aw-bento-foot">
                <Btn to="/emergency" variant="amber" icon="bolt">درخواست اعزام فوری</Btn>
                <a href={`tel:${s.emergencyPhone.replace(/\s/g, '')}`} className="aw-inline-tel" dir="ltr">
                  <Icon name="phone" size={16} /> {toFa(s.emergencyPhone)}
                </a>
              </div>
            </Reveal>

            {/* ۴ تایل معماری خدمات */}
            {services.map((svc, i) => (
              <Reveal
                key={svc.id}
                delay={i * 55}
                className={cn('aw-bento-cell', i === 1 && 'aw-bento-tinted')}
              >
                <div className="aw-bento-top">
                  <PhotoIcon name={svc.icon || 'shield'} size={46} tone={i % 2 === 0 ? 'blue' : 'dark'} />
                  <span className="aw-bento-num" dir="ltr">0{i + 1}</span>
                </div>
                <h3>{svc.title}</h3>
                <p>{svc.short}</p>
                <div className="aw-bento-meta">
                  <span><Icon name="clock" size={14} /> {svc.eta}</span>
                  <Link to="/emergency" className="aw-bento-link">
                    ثبت درخواست <Icon name="chevron" size={14} />
                  </Link>
                </div>
              </Reveal>
            ))}
          </div>

          {/* نوار ۳ ستونه تضمین‌های شفاف بدون هیچ تخفیف دروغین */}
          {offers.length > 0 && (
            <div className="aw-guarantee-strip">
              {offers.map((o, idx) => (
                <div key={o.id} className="aw-guarantee-item">
                  <span className="aw-g-num" dir="ltr">G-0{idx + 1}</span>
                  <div>
                    <b>{o.title}</b>
                    <p>{o.subtitle || o.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ========== ۴. شوروم صنعتی فروشگاه باتری (Polestar / Hardware Spec Showroom) ========== */}
      <section className="section aw-showroom-section" data-bg-zone="2">
        <div className="container">
          <div className="aw-sec-bar">
            <div>
              <span className="aw-eyebrow">فروشگاه تخصصی • BATTERY HARDWARE SHOWROOM</span>
              <h2>انتخاب باتری استاندارد بر اساس آمپراژ خودرو</h2>
            </div>
            <div className="aw-filter-pills" role="tablist" aria-label="فیلتر آمپراژ باتری">
              {[
                { id: 'all', label: 'همه مدل‌ها' },
                { id: 'light', label: 'سواری (۵۰ تا ۷۴ آمپر)' },
                { id: 'suv', label: 'شاسی و وانت (۸۰ تا ۱۰۰)' },
                { id: 'heavy', label: 'سنگین و لنج (۱۵۰ تا ۲۰۰)' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={batFilter === tab.id}
                  className={cn('aw-filter-pill', batFilter === tab.id && 'is-active')}
                  onClick={() => setBatFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="hw-showroom-grid">
            {showroomBatteries.map((b) => {
              const ampPercent = Math.min(100, Math.max(22, Math.round((Number(b.capacity || 60) / 200) * 100)));
              return (
                <article key={b.id} className="hw-battery-card">
                  <div className="hw-card-head">
                    <span className="hw-brand-pill">{b.brand}</span>
                    <span className="hw-amp-spec" dir="ltr">{b.capacity} Ah</span>
                  </div>

                  <div className="hw-visual-stage">
                    <img src={b.image || '/assets/images/battery-product.webp'} alt={`${b.brand} ${b.model}`} loading="lazy" />
                  </div>

                  <div className="hw-card-body">
                    <h3>باتری {toFa(b.capacity)} آمپر {b.brand} مدل {b.model}</h3>
                    <p className="hw-compat">{b.suitable || 'مناسب خودروهای داخلی و وارداتی'}</p>

                    <div className="hw-meter-row">
                      <div className="hw-meter-labels">
                        <span>توان خروجی</span>
                        <b>{toFa(b.capacity)} آمپر ساعت • {b.warranty || 'گارانتی شرکتی'}</b>
                      </div>
                      <div className="hw-meter-track">
                        <i style={{ width: `${ampPercent}%` }} />
                      </div>
                    </div>

                    <div className="hw-card-foot">
                      <div className="hw-price-block">
                        <small>قیمت رسمی با نصب در محل</small>
                        <b>{fmtToman(b.price)}</b>
                      </div>
                      <div className="hw-actions">
                        <button
                          type="button"
                          className="hw-cart-btn"
                          onClick={() => {
                            addToCart(b, 1);
                            toast(`${b.brand} ${toFa(b.capacity)} آمپر به صندوق اضافه شد`);
                            setCartOpen(true);
                          }}
                          aria-label="افزودن به سبد خرید"
                        >
                          <Icon name="plus" size={17} />
                          <span>سفارش</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="aw-showroom-more">
            <Btn to="/batteries" variant="primary" size="lg" iconEnd="chevron">
              ورود به کاتالوگ کامل ۲۳ مدل باتری و جستجوی پیشرفته
            </Btn>
          </div>
        </div>
      </section>

      {/* ========== ۵. نقشه واقعی آنلاین چابهار + موقعیت‌یاب خودکار ۲ مرحله‌ای (Uber Dispatch State Machine) ========== */}
      <section className="section aw-map-section" data-bg-zone="2">
        <div className="container">
          <div className="aw-map-layout">
            <div className="aw-map-copy">
              <span className="aw-eyebrow">رادار آنلاین چابهار • LIVE GPS DISPATCH</span>
              <h2>موقعیت دقیق خود را روی نقشه واقعی چابهار ثبت کنید</h2>
              <p>
                کافیست دکمه <b>«پیدا کردن خودکار موقعیت مکانی»</b> را بزنید: در گام اول لوکیشن گوشی را روشن می‌کنید، در گام دوم گزینه <b>Allow</b> را می‌زنید و پس از تأیید آدرس دقیق، مستقیم وارد مرحله ثبت بیعانه و اعزام فوری می‌شوید.
              </p>

              <div className="aw-map-steps-mini">
                <div className="aw-ms-row">
                  <span>۰۱</span>
                  <div>
                    <b>تشخیص دو مرحله‌ای با GPS واقعی</b>
                    <small>روشن کردن لوکیشن + تأیید مجوز Allow مرورگر</small>
                  </div>
                </div>
                <div className="aw-ms-row">
                  <span>۰۲</span>
                  <div>
                    <b>تأیید نهایی آدرس خیابان و پلاک</b>
                    <small>استخراج خودکار نام خیابان در چابهار، کنارک و ریمدان</small>
                  </div>
                </div>
                <div className="aw-ms-row">
                  <span>۰۳</span>
                  <div>
                    <b>پرداخت امن بیعانه و حرکت فوری واحد سیار</b>
                    <small>صدور کد رهگیری و مشاهده زنده مسیر امدادگر</small>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>
                <Btn to="/emergency" variant="red" icon="bolt">شروع درخواست امداد</Btn>
                <Btn to="/areas" variant="ghost" iconEnd="chevron">همه مناطق پوشش</Btn>
              </div>
            </div>

            <div className="aw-map-stage">
              <RealChabaharMap
                value={homeMapLoc}
                height={390}
                approveButtonLabel="تأیید همین آدرس و ادامه به ثبت خودرو و بیعانه"
                onChange={(nx) => setHomeMapLoc((prev) => ({ ...prev, ...nx }))}
                onAddressApproved={(approved) => {
                  try {
                    sessionStorage.setItem('chb_prefill_loc', JSON.stringify({ ...approved, confirmed: true }));
                  } catch {}
                  toast('موقعیت دقیق شما تأیید شد — اکنون خودروی خود را انتخاب کنید');
                  nav('/emergency');
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ========== ۶. دیوار تحریریه دیدگاه مشتریان + بند فرمان کربنی متصل به فوتر ========== */}
      <section className="section aw-editorial-reviews" data-bg-zone="3">
        <div className="container">
          <div className="aw-sec-bar">
            <div>
              <span className="aw-eyebrow">تجربه رانندگان • VERIFIED DRIVER LOGS</span>
              <h2>گزارش واقعی رانندگان چابهار و محور ریمدان</h2>
            </div>
            <div className="aw-rating-pill">
              <b>۴.۹</b>
              <span>از ۵ امتیاز • ثبت‌شده توسط مشتریان واقعی</span>
            </div>
          </div>

          <div className="aw-reviews-grid">
            {reviews.map((r, i) => (
              <Reveal key={r.id} delay={i * 65}>
                <article className="aw-review-card">
                  <div className="aw-rev-top">
                    <Stars value={r.rating} />
                    <span className="aw-rev-route">{REVIEW_ROUTES[i % REVIEW_ROUTES.length]}</span>
                  </div>
                  <blockquote className="aw-rev-quote">«{r.comment}»</blockquote>
                  <div className="aw-rev-author">
                    <span className="aw-rev-avatar">{r.name.slice(0, 1)}</span>
                    <div>
                      <b>{r.name}</b>
                      <small>{r.car || 'خودروی سرویس‌شده در محل'}</small>
                    </div>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 26 }}>
            <Btn to="/reviews" variant="ghost" iconEnd="chevron">مشاهده همه دیدگاه‌ها و ثبت نظر</Btn>
          </div>
        </div>
      </section>

      {/* ========== ۷. بند پایانی کربنی پیش از اتصال نرم به فوتر ========== */}
      <section className="section tight aw-carbon-cta-sec" data-bg-zone="3">
        <div className="container">
          <div className="aw-carbon-band">
            <div className="aw-cb-copy">
              <span className="aw-cb-tag">پشتیبانی ۲۴ ساعته بدون تعطیلی</span>
              <h2>در جاده یا شهر متوقف شده‌اید؟</h2>
              <p>تیم کشیک شبانه‌روزی چابهار همین لحظه آماده اعزام به موقعیت شماست.</p>
            </div>
            <div className="aw-cb-actions">
              <a href={`tel:${s.emergencyPhone.replace(/\s/g, '')}`} className="aw-cb-phone" dir="ltr">
                <Icon name="phone" size={20} />
                <span>{toFa(s.emergencyPhone)}</span>
              </a>
              <Btn to="/emergency" variant="amber" size="lg" icon="bolt">ثبت آنلاین موقعیت و اعزام</Btn>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
