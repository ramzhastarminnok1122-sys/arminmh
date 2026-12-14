import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore, RANK } from '../lib/store';
import { Btn, Icon, PhotoIcon, Reveal, SectionHead, Stars, Badge, isExternalUrl, normalizeExternalUrl } from '../components/ui';
import { toFa, cn, telHref } from '../lib/utils';

const DEFAULT_HERO_DESKTOP = '/assets/images/hero-sign-desktop.webp?v=16';
const DEFAULT_HERO_MOBILE = '/assets/images/hero-sign-mobile.webp?v=16';

const SVC_PHOTOS = [
  '/assets/images/offer-free-install.webp',
  '/assets/images/hero-van.webp',
  '/assets/images/gallery-counter-shelves.webp',
  '/assets/images/offer-heavy-rimdan.webp',
  '/assets/images/offer-boxes-lineup.webp',
  '/assets/images/gallery-warehouse-stacks.webp',
  '/assets/images/battery-product.webp'
];

const DEFAULT_PERKS = [
  ['تست دیجیتال شارژ دینام قبل از تعویض', 'نصب استاندارد بدون ریست شدن ECU', 'پوشش ۲۴ ساعته شهری و جاده‌ای'],
  ['بازگشایی کارتن پلمپ در حضور مشتری', 'برگه گارانتی معتبر شرکتی و فاکتور رسمی', 'مقاوم در برابر گرما و رطوبت چابهار'],
  ['موجودی کامل ۹۰ تا ۲۲۵ آمپر سنگین', 'اعزام سریع به محور ترانزیتی ریمدان', 'پشتیبانی کامیون، تریلی و لنج']
];

const REVIEW_ROUTES = ['چابهار — مسیر تیس', 'منطقه آزاد چابهار', 'محور ترانزیتی مرز ریمدان'];

/* نبض زنده امداد — آمار واقعی لحظه‌ای */
function LivePulse() {
  const { state } = useStore();
  const online = (state.technicians || []).filter((t) => t.online);
  const active = (state.requests || []).filter((r) => RANK[r.status] >= 2 && RANK[r.status] < 5);
  const todayDone = (state.requests || []).filter(
    (r) => r.doneAt && new Date(r.doneAt).toDateString() === new Date().toDateString()
  );
  const avg = online.length
    ? Math.max(12, Math.round(online.reduce((t, x) => t + (x.travel || 25), 0) / online.length / 6))
    : 25;

  return (
    <div className="container live-pulse-wrap">
      <div className="live-pulse">
        <span className="lp-dot" />
        <span><b>وضعیت لحظه‌ای:</b> {toFa(online.length)} واحد سیار آماده اعزام</span>
        <span className="lp-sep" />
        <span>{toFa(active.length)} مأموریت در جریان</span>
        <span className="lp-sep" />
        <span>امروز {toFa(todayDone.length)} خودرو سرویس شد</span>
        <span className="lp-sep" />
        <span>میانگین حضور ~{toFa(avg)} دقیقه</span>
      </div>
    </div>
  );
}

/* اسلایدر تمام‌عکس ۱۶:۹ (نمایش ۱۰۰٪ کامل عکس در موبایل و دسکتاپ بدون هیچ کادر مزاحم روی تصویر) */
function PhotoOnlySlider({ slides }) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef(null);
  const n = slides.length;

  useEffect(() => {
    if (paused || n <= 1) return undefined;
    const t = setTimeout(() => {
      setIdx((i) => (i + 1) % n);
    }, 5200);
    return () => clearTimeout(t);
  }, [idx, paused, n]);

  const go = (nextIdx) => {
    if (n <= 0) return;
    setIdx(((nextIdx % n) + n) % n);
  };

  const onTouchStart = (e) => {
    touchX.current = e.touches?.[0]?.clientX ?? null;
  };
  const onTouchEnd = (e) => {
    if (touchX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchX.current;
    const diff = endX - touchX.current;
    touchX.current = null;
    if (Math.abs(diff) > 42) {
      go(diff > 0 ? idx + 1 : idx - 1);
    }
  };

  return (
    <section className="section tight sec-bg-light-grid">
      <div className="container">
        <div
          className="pure-photo-slider"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {slides.map((sl, i) => {
            const active = i === idx;
            const rawLink = (sl.link || '/emergency').trim();
            const ext = isExternalUrl(rawLink);
            const hasCaption = sl.showText !== false && Boolean((sl.title || sl.subtitle || sl.badge || '').trim());
            const slideInner = (
              <>
                <img src={sl.image} alt={sl.title || 'اسلاید امداد باتری ایرانیان'} loading={i === 0 ? 'eager' : 'lazy'} />
                {hasCaption && (
                  <div className="pps-caption">
                    <div className="pps-caption-text">
                      {sl.badge && <span className="pps-badge">{sl.badge}</span>}
                      {sl.title && <h3 className="pps-title">{sl.title}</h3>}
                      {sl.subtitle && <p className="pps-sub">{sl.subtitle}</p>}
                    </div>
                    {sl.ctaText && (
                      <span className="pps-cta">
                        {sl.ctaText}
                        <Icon name="chevron" size={14} style={{ transform: 'rotate(180deg)' }} />
                      </span>
                    )}
                  </div>
                )}
              </>
            );

            if (ext) {
              return (
                <a
                  key={sl.id}
                  href={normalizeExternalUrl(rawLink)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn('pure-photo-slide', active && 'is-active')}
                  aria-hidden={!active}
                  tabIndex={active ? 0 : -1}
                >
                  {slideInner}
                </a>
              );
            }

            return (
              <Link
                key={sl.id}
                to={rawLink}
                className={cn('pure-photo-slide', active && 'is-active')}
                aria-hidden={!active}
                tabIndex={active ? 0 : -1}
              >
                {slideInner}
              </Link>
            );
          })}

          {n > 1 && (
            <>
              <button
                type="button"
                className="pps-arrow pps-prev"
                onClick={(e) => { e.preventDefault(); go(idx - 1); }}
                aria-label="اسلاید قبلی"
              >
                <Icon name="chevron" size={20} />
              </button>
              <button
                type="button"
                className="pps-arrow pps-next"
                onClick={(e) => { e.preventDefault(); go(idx + 1); }}
                aria-label="اسلاید بعدی"
              >
                <Icon name="chevron" size={20} style={{ transform: 'scaleX(-1)' }} />
              </button>

              <div className="pps-dots" role="tablist" aria-label="انتخاب اسلاید">
                {slides.map((sl, i) => (
                  <button
                    key={sl.id}
                    type="button"
                    role="tab"
                    aria-selected={i === idx}
                    aria-label={`اسلاید ${toFa(i + 1)}`}
                    className={cn('pps-dot', i === idx && 'is-active')}
                    onClick={(e) => { e.preventDefault(); go(i); }}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const { state } = useStore();
  const hc = state.homeContent;
  const s = state.settings;
  const slides = (state.slides || []).filter((x) => x.active).sort((a, b) => a.order - b.order);
  const services = (state.services || []).filter((x) => x.active).sort((a, b) => a.order - b.order).slice(0, 4);
  const offers = (state.offers || []).filter((o) => o.active).slice(0, 3);
  const banner = (state.banners || []).filter((b) => b.active).sort((a, b) => a.order - b.order)[0];
  const reviews = (state.reviews || []).filter((r) => r.approved && r.featured).slice(0, 3);
  const galleryTop = (state.galleryItems || []).slice(0, 5);
  const AV = ['#1e6bff', '#0d9488', '#d97706', '#0284c7', '#dc2626', '#0a44c8'];

  const desktopBg = hc.hero.bgDesktop || DEFAULT_HERO_DESKTOP;
  const mobileBg = hc.hero.bgMobile || desktopBg || DEFAULT_HERO_MOBILE;
  const overlayColor = hc.hero.overlayColor || '#011542';
  const overlayAlpha = Math.min(0.92, Math.max(0.08, (hc.hero.overlayOpacity ?? 24) / 100));
  const blurStyle = hc.hero.overlayBlur ? { filter: `blur(${hc.hero.overlayBlur}px)` } : undefined;

  return (
    <>
      {/* ---------- Hero تمام‌صفحه دوحالته (دسکتاپ + موبایل متصل به پنل ادمین) ---------- */}
      <section className="hero hero-fullbleed-sign">
        <div className="hero-bg">
          <img
            src={desktopBg}
            alt="امداد باتری ایرانیان"
            className="hero-media-desktop"
            style={blurStyle}
          />
          <img
            src={mobileBg}
            alt="امداد باتری ایرانیان"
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

      {/* ---------- بخش ۱: نوار وضعیت، اعتماد، آمار و اسلایدر تمام‌عکس (پس‌زمینه روشن مشبک مهندسی) ---------- */}
      <div className="sec-bg-light-grid">
        <LivePulse />

        {hc.trust.enabled !== false && (
          <div className="container trust-strip">
            <div className="trust-grid">
              {hc.trust.items.map((t, i) => (
                <Reveal key={i} className="trust-item">
                  <PhotoIcon name={t.icon} size={50} />
                  <span className="trust-copy">
                    <b>{t.title}</b>
                    <span>{t.desc}</span>
                  </span>
                </Reveal>
              ))}
            </div>
          </div>
        )}

        {hc.stats?.enabled !== false && (
          <section className="section tight">
            <div className="container">
              <div className="stats-row">
                {hc.stats.items.map((it, i) => (
                  <Reveal key={i} className="stat-cell">
                    <b>{it.n}</b>
                    <span>{it.l}</span>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* ---------- اسلایدر تمام‌عکس (کل تصویر در موبایل و دسکتاپ پیدا است) ---------- */}
      {slides.length > 0 && <PhotoOnlySlider slides={slides} />}

      {/* ---------- بخش ۲: خدمات تخصصی (کارت‌های سفید روی پس‌زمینه سرمه‌ای و طلایی شیک) ---------- */}
      {hc.services.enabled !== false && (
        <section className="section sec-bg-navy-gold">
          <div className="container">
            <SectionHead
              kicker="سرپایی و در محل شما"
              title={hc.services.title}
              desc={hc.services.desc}
              action={<Btn to="/services" variant="yellow" iconEnd="chevron">مشاهده همه خدمات</Btn>}
            />
            <div className="cards-grid">
              {services.map((sv, i) => (
                <Reveal key={sv.id}>
                  <div className="card card-sculpted" style={{ height: '100%' }}>
                    <div className="svc-visual-head">
                      <img src={sv.image || SVC_PHOTOS[i % SVC_PHOTOS.length]} alt={sv.title} loading="lazy" />
                      <PhotoIcon name={sv.icon} size={42} className="svc-jewel-float" />
                    </div>
                    <div className="svc-card-body">
                      <h3>{sv.title}</h3>
                      <p>{sv.desc}</p>
                      <div className="card-meta">
                        <span className="svc-duration"><Icon name="clock" size={14} /> {sv.duration}</span>
                        <Link className="card-link" to={`/emergency?problem=${encodeURIComponent(sv.title)}`}>
                          درخواست <Icon name="chevron" size={15} style={{ transform: 'rotate(180deg)' }} />
                        </Link>
                      </div>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------- بخش ۳: مزایا و ضمانت‌های واقعی خرید مستقیم (پس‌زمینه سفید یخی طرح‌دار متناسب با دکمه‌های سرمه‌ای/زرد) ---------- */}
      {hc.offers.enabled !== false && (
        <section className="section sec-bg-ice-clean">
          <div className="container">
            <SectionHead
              kicker="ضمانت اصالت و خدمات رایگان"
              title={hc.offers.title}
              desc={hc.offers.desc}
              action={<Btn to="/offers" variant="ghost" iconEnd="chevron">مشاهده جزئیات خدمات</Btn>}
            />
            {banner && (
              <Reveal className="banner-hero" style={{ marginBottom: 28 }}>
                <picture><source media="(max-width: 640px)" srcSet={banner.imageMobile || banner.imageDesktop} /><img src={banner.imageDesktop} alt={banner.title} loading="lazy" /></picture>
                <div className="banner-ov">
                  <div>
                    <h3>{banner.title}</h3>
                    <p>{banner.subtitle}</p>
                  </div>
                  <Btn to={banner.link || '/batteries'} variant="yellow" iconEnd="chevron">{banner.link === '/emergency' ? 'درخواست امداد' : banner.link === '/offers' ? 'مشاهده مزایا' : banner.link === '/account' ? 'ورود به حساب' : /^https?:/i.test(banner.link || '') ? 'مشاهده جزئیات' : 'مشاهده فروشگاه'}</Btn>
                </div>
              </Reveal>
            )}
            <div className="cards-grid g3">
              {offers.map((o, i) => {
                const perks = Array.isArray(o.perks) && o.perks.length ? o.perks : DEFAULT_PERKS[i % DEFAULT_PERKS.length];
                const ribbonText = String(o.highlight ?? '').trim();
                const showRibbon = o.ribbonEnabled !== false && Boolean(ribbonText);
                return (
                  <Reveal key={o.id}>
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
                        <div className="adv-foot">
                          <Btn to={i === 1 ? '/batteries' : '/emergency'} variant="primary" size="sm" iconEnd="chevron">
                            {i === 1 ? 'استعلام قیمت روز باتری' : 'ثبت درخواست در محل'}
                          </Btn>
                        </div>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ---------- بخش ۴: نظرات مشتریان + گالری واقعی + فراخوان پایانی (پس‌زمینه سفید صدفی با نقطه‌نگاری ظریف سرمه‌ای) ---------- */}
      <div className="sec-bg-ivory-dots">
        {hc.reviews.enabled !== false && (
          <section className="section">
            <div className="container">
              <SectionHead
                kicker="تجربه واقعی رانندگان چابهار و ریمدان"
                title={hc.reviews.title}
                desc={hc.reviews.desc}
                action={<Btn to="/reviews" variant="ghost" iconEnd="chevron">ثبت نظر و مشاهده همه دیدگاه‌ها</Btn>}
              />
              <div className="cards-grid g3">
                {reviews.map((r, i) => (
                  <Reveal key={r.id}>
                    <article className="card review-card-royal" style={{ height: '100%' }}>
                      <div className="rcr-top">
                        <div className="rcr-author">
                          <span className="rcr-avatar" style={{ '--av-c': AV[i % AV.length] }}>
                            {r.name[0]}
                            <i className="rcr-verified" title="مشتری تاییدشده">✓</i>
                          </span>
                          <div>
                            <b>{r.name}</b>
                            <small>{REVIEW_ROUTES[i % REVIEW_ROUTES.length]}</small>
                          </div>
                        </div>
                        <span className="rcr-quote-mark" aria-hidden="true">«»</span>
                      </div>
                      <div className="rcr-rating-bar">
                        <Stars n={r.rating} size={15} />
                        <span className="rcr-date">
                          {toFa(new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(r.at))}
                        </span>
                      </div>
                      <p className="rcr-text">{r.text}</p>
                      <div className="rcr-foot">
                        <Badge tone="green" dot>سرویس تاییدشده امداد باتری</Badge>
                      </div>
                    </article>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        )}

        {galleryTop.length > 0 && (
          <section className="section tight">
            <div className="container">
              <SectionHead
                kicker="به روایت تصویر واقعی"
                title="گالری فروشگاه و انبار مرکزی"
                desc="تصاویر واقعی شعبه کمربندی منطقه آزاد، چیدمان باکس‌های پلمپ و واحد اعزام سیار."
                action={<Btn to="/gallery" variant="ghost" iconEnd="chevron">مشاهده گالری کامل</Btn>}
              />
              <div className="gallery-strip">
                {galleryTop.map((g) => (
                  <Reveal key={g.id} className="gallery-strip-item">
                    <img src={g.image} alt={g.title} loading="lazy" />
                    <span>{g.title}</span>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        )}

        {hc.cta.enabled !== false && (
          <section className="section tight">
            <div className="container">
              <Reveal className="cta-band">
                <div>
                  <h2>{hc.cta.title}</h2>
                  <p>{hc.cta.desc}</p>
                  <a className="cta-phone" href={telHref(s.emergencyPhone)} style={{ marginTop: 14 }}>
                    <small>خط مستقیم امداد — {s.hours}</small>
                    <b>{toFa(s.emergencyPhone)} <Icon name="phone" size={19} /></b>
                  </a>
                </div>
                <div className="cta-band-actions">
                  <Btn to="/emergency" variant="red" size="lg" icon="bolt">{hc.cta.btn}</Btn>
                  <Btn to="/track" variant="outline-light" size="lg" iconEnd="chevron">پیگیری درخواست قبلی</Btn>
                </div>
              </Reveal>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
