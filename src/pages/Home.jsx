import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore, RANK } from '../lib/store';
import { Btn, Icon, PhotoIcon, Reveal, SectionHead, Stars, Badge } from '../components/ui';
import { toFa, cn } from '../lib/utils';

const DEFAULT_HERO_DESKTOP = '/assets/images/hero-sign-desktop.webp';
const DEFAULT_HERO_MOBILE = '/assets/images/hero-sign-mobile.webp';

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

/* اسلایدر سینمایی مستند و تعاملی — بدون هیچ باگ تاچ، بدون کادر زرد اضافی، با سوایپ نرم موبایل */
function EditorialSlider({ slides }) {
  const [idx, setIdx] = useState(0);
  const [animKey, setAnimKey] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef(null);
  const n = slides.length;

  useEffect(() => {
    if (paused || n <= 1) return;
    const t = setTimeout(() => {
      setIdx((i) => (i + 1) % n);
      setAnimKey((k) => k + 1);
    }, 6500);
    return () => clearTimeout(t);
  }, [idx, paused, n, animKey]);

  const go = (nextIdx) => {
    setIdx(((nextIdx % n) + n) % n);
    setAnimKey((k) => k + 1);
  };

  const onTouchStart = (e) => {
    touchX.current = e.touches?.[0]?.clientX ?? null;
  };
  const onTouchEnd = (e) => {
    if (touchX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchX.current;
    const diff = endX - touchX.current;
    touchX.current = null;
    if (Math.abs(diff) > 48) {
      // در چیدمان راست‌به‌چپ کشیدن به راست/چپ طبیعی
      go(diff > 0 ? idx + 1 : idx - 1);
    }
  };

  return (
    <section className="section tight" data-bg-zone="1">
      <div className="container">
        <div
          className="cinema-slider"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {slides.map((sl, i) => {
            const active = i === idx;
            return (
              <article
                key={sl.id}
                className={cn('cinema-slide', active && 'is-active')}
                aria-hidden={!active}
              >
                <div className="cinema-slide-media">
                  <img src={sl.image} alt={sl.title} loading={i === 0 ? 'eager' : 'lazy'} />
                  <div className="cinema-slide-gradient" />
                </div>

                <div className="cinema-story-dock">
                  <div className="cinema-story-top">
                    {sl.badge && <span className="cinema-badge"><i className="cb-dot" /> {sl.badge}</span>}
                    <span className="cinema-counter">
                      {toFa(String(i + 1).padStart(2, '0'))} / {toFa(String(n).padStart(2, '0'))}
                    </span>
                  </div>
                  <h3>{sl.title}</h3>
                  {sl.subtitle && <p>{sl.subtitle}</p>}
                  <div className="cinema-story-actions">
                    <Btn to={sl.link || '/batteries'} variant="yellow" size="sm" iconEnd="chevron">
                      {sl.ctaText || 'مشاهده جزئیات'}
                    </Btn>
                  </div>
                </div>
              </article>
            );
          })}

          {n > 1 && (
            <div className="cinema-nav-arrows">
              <button type="button" className="cinema-arrow" onClick={() => go(idx - 1)} aria-label="اسلاید قبلی">
                <Icon name="chevron" size={20} />
              </button>
              <button type="button" className="cinema-arrow" onClick={() => go(idx + 1)} aria-label="اسلاید بعدی">
                <Icon name="chevron" size={20} style={{ transform: 'scaleX(-1)' }} />
              </button>
            </div>
          )}
        </div>

        {/* نوار فصل‌بندی تصویری زیر اسلایدر */}
        {n > 1 && (
          <div className="cinema-chapters" role="tablist" aria-label="فصل‌های تصویری">
            {slides.map((sl, i) => {
              const active = i === idx;
              return (
                <button
                  key={sl.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={cn('cinema-chapter-btn', active && 'is-active')}
                  onClick={() => go(i)}
                >
                  <span className="cc-thumb">
                    <img src={sl.image} alt="" loading="lazy" />
                  </span>
                  <span className="cc-meta">
                    <small>{sl.badge || `بخش ${toFa(i + 1)}`}</small>
                    <b>{sl.title}</b>
                  </span>
                  <i
                    key={active ? animKey : 'idle'}
                    className="cc-progress"
                    style={
                      active && !paused
                        ? { animation: 'albumFill 6.5s linear forwards' }
                        : { width: i < idx ? '100%' : '0%' }
                    }
                  />
                </button>
              );
            })}
          </div>
        )}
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
  const AV = ['#1e6bff', '#0d9488', '#d97706', '#7c3aed', '#dc2626', '#0284c7'];

  const desktopBg = hc.hero.bgDesktop || DEFAULT_HERO_DESKTOP;
  const mobileBg = hc.hero.bgMobile || desktopBg || DEFAULT_HERO_MOBILE;
  const overlayColor = hc.hero.overlayColor || '#040c24';
  const overlayAlpha = Math.min(0.92, Math.max(0.08, (hc.hero.overlayOpacity ?? 44) / 100));
  const blurStyle = hc.hero.overlayBlur ? { filter: `blur(${hc.hero.overlayBlur}px)` } : undefined;

  return (
    <>
      {/* ---------- Hero تمام‌صفحه دوحالته (دسکتاپ + موبایل مجزا از پنل ادمین) بدون هیچ باکس سیاه دور متن ---------- */}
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

      {/* ---------- نبض زنده امداد ---------- */}
      <LivePulse />

      {/* ---------- نوار اعتماد با مدالیون‌های سه‌بعدی عکسی ---------- */}
      {hc.trust.enabled !== false && (
        <div className="container trust-strip" data-bg-zone="0">
          <div className="trust-grid">
            {hc.trust.items.map((t, i) => (
              <Reveal key={i} delay={i * 40} className="trust-item">
                <PhotoIcon name={t.icon} size={56} />
                <span className="trust-copy">
                  <b>{t.title}</b>
                  <span>{t.desc}</span>
                </span>
              </Reveal>
            ))}
          </div>
        </div>
      )}

      {/* ---------- آمار شاخص ---------- */}
      {hc.stats?.enabled !== false && (
        <section className="section tight" data-bg-zone="0">
          <div className="container">
            <div className="stats-row">
              {hc.stats.items.map((it, i) => (
                <Reveal key={i} delay={i * 40} className="stat-cell">
                  <b>{it.n}</b>
                  <span>{it.l}</span>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------- اسلایدر سینمایی مستند ---------- */}
      {slides.length > 0 && <EditorialSlider slides={slides} />}

      {/* ---------- خدمات تخصصی با کارت‌های برش‌خورده عکسی و مدالیون سه‌بعدی ---------- */}
      {hc.services.enabled !== false && (
        <section className="section" data-bg-zone="1">
          <div className="container">
            <SectionHead
              kicker="سرپایی و در محل شما"
              title={hc.services.title}
              desc={hc.services.desc}
              action={<Btn to="/services" variant="ghost" iconEnd="chevron">مشاهده همه خدمات</Btn>}
            />
            <div className="cards-grid">
              {services.map((sv, i) => (
                <Reveal key={sv.id} delay={i * 40}>
                  <div className="card card-sculpted" style={{ height: '100%' }}>
                    <div className="svc-visual-head">
                      <img src={sv.image || SVC_PHOTOS[i % SVC_PHOTOS.length]} alt={sv.title} loading="lazy" />
                      <PhotoIcon name={sv.icon} size={54} className="svc-jewel-float" />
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

      {/* ---------- مزایا و ضمانت‌های واقعی خرید مستقیم (بدون هیچ تخفیف یا تایمر دروغین) ---------- */}
      {hc.offers.enabled !== false && (
        <section className="section section-alt" data-bg-zone="2">
          <div className="container">
            <SectionHead
              kicker="ضمانت اصالت و خدمات رایگان"
              title={hc.offers.title}
              desc={hc.offers.desc}
              action={<Btn to="/offers" variant="ghost" iconEnd="chevron">مشاهده جزئیات خدمات</Btn>}
            />
            {banner && (
              <Reveal className="banner-hero" style={{ marginBottom: 28 }}>
                <img src={banner.imageDesktop} alt={banner.title} loading="lazy" />
                <div className="banner-ov">
                  <div>
                    <h3>{banner.title}</h3>
                    <p>{banner.subtitle}</p>
                  </div>
                  <Btn to={banner.link || '/batteries'} variant="yellow" iconEnd="chevron">مشاهده فروشگاه</Btn>
                </div>
              </Reveal>
            )}
            <div className="cards-grid g3">
              {offers.map((o, i) => {
                const perks = Array.isArray(o.perks) && o.perks.length ? o.perks : DEFAULT_PERKS[i % DEFAULT_PERKS.length];
                return (
                  <Reveal key={o.id} delay={i * 45}>
                    <div className="card advantage-card" style={{ height: '100%' }}>
                      <div className="adv-media">
                        {o.image ? <img src={o.image} alt={o.title} loading="lazy" /> : null}
                        <span className="adv-ribbon">{o.highlight || 'تعهد رسمی خدمات'}</span>
                        <PhotoIcon name={o.icon || (i === 0 ? 'clock' : i === 1 ? 'shield' : 'truck')} size={52} className="adv-jewel" />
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

      {/* ---------- مشتریان چه می‌گویند (طراحی لوکس کارت‌های گواهی رضایت رانندگان) ---------- */}
      {hc.reviews.enabled !== false && (
        <section className="section" data-bg-zone="3">
          <div className="container">
            <SectionHead
              kicker="تجربه واقعی رانندگان چابهار و ریمدان"
              title={hc.reviews.title}
              desc={hc.reviews.desc}
              action={<Btn to="/reviews" variant="ghost" iconEnd="chevron">ثبت نظر و مشاهده همه دیدگاه‌ها</Btn>}
            />
            <div className="cards-grid g3">
              {reviews.map((r, i) => (
                <Reveal key={r.id} delay={i * 45}>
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

      {/* ---------- گالری تصاویر واقعی ---------- */}
      {galleryTop.length > 0 && (
        <section className="section tight" data-bg-zone="3">
          <div className="container">
            <SectionHead
              kicker="به روایت تصویر واقعی"
              title="گالری فروشگاه و انبار مرکزی"
              desc="تصاویر واقعی شعبه کمربندی منطقه آزاد، چیدمان باکس‌های پلمپ و واحد اعزام سیار."
              action={<Btn to="/gallery" variant="ghost" iconEnd="chevron">مشاهده گالری کامل</Btn>}
            />
            <div className="gallery-strip">
              {galleryTop.map((g, i) => (
                <Reveal key={g.id} delay={i * 35} className="gallery-strip-item">
                  <img src={g.image} alt={g.title} loading="lazy" />
                  <span>{g.title}</span>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------- فراخوان پایانی ---------- */}
      {hc.cta.enabled !== false && (
        <section className="section tight" data-bg-zone="3">
          <div className="container">
            <Reveal className="cta-band">
              <div>
                <h2>{hc.cta.title}</h2>
                <p>{hc.cta.desc}</p>
                <a className="cta-phone" href={`tel:${s.emergencyPhone.replace(/\s/g, '')}`} style={{ marginTop: 14 }}>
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
    </>
  );
}
