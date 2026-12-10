import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toFa } from '../lib/utils';

export const TOUR_STEPS = [
  {
    id: 1,
    route: '/',
    title: 'شروع سریع خدمات امداد و فروشگاه ⚡',
    text: 'از این دو دکمه اصلی در بالای صفحه می‌توانید مستقیماً درخواست اعزام فوری امدادگر ثبت کنید یا وارد لیست قیمت روز باتری‌ها شوید.',
    selectors: ['.hero-cta', '.header-em-btn'],
    preferPos: 'below'
  },
  {
    id: 2,
    route: '/emergency?tour=1&tstep=0',
    title: 'درخواست امداد — گام ۱: انتخاب مشکل و خودرو 🚗',
    text: 'فقط با لمس دکمه‌های آماده، نوع ایراد (مثل خوابیدن باتری) و مدل خودروی سبک یا سنگین خود را بدون تایپ طولانی انتخاب کنید.',
    selectors: ['.wiz-card .chip-row', '.wiz-steps'],
    preferPos: 'below'
  },
  {
    id: 3,
    route: '/emergency?tour=1&tstep=1',
    title: 'درخواست امداد — گام ۲: نقشه واقعی و موقعیت‌یاب 📍',
    text: 'با زدن «دریافت خودکار موقعیت» یا لمس نقشه واقعی چابهار تا مرز ریمدان، مکان شما دقیق پیدا شده و با تایید شما ثبت می‌گردد.',
    selectors: ['.real-map-toolbar', '.real-map-viewport'],
    preferPos: 'below'
  },
  {
    id: 4,
    route: '/emergency?tour=1&tstep=2',
    title: 'درخواست امداد — گام ۳: تایید نهایی و کد رهگیری ✓',
    text: 'خلاصه اطلاعات را مرور کنید و دکمه ثبت نهایی را بزنید تا کد پیگیری صادر شده و نزدیک‌ترین امدادگر راه بیفتد.',
    selectors: ['.wiz-nav', '.summary-box'],
    preferPos: 'above'
  },
  {
    id: 5,
    route: '/batteries',
    title: 'جستجو و فیلتر سریع آمپر باتری 🔋',
    text: 'در فروشگاه می‌توانید بر اساس نام خودرو یا آمپراژ (۵۰ تا ۲۲۵ آمپر) بین برندهای آذر، کارپیل، کومهو و ای‌پلاس فیلتر کنید.',
    selectors: ['.filters-bar', '.chip-row'],
    preferPos: 'below'
  },
  {
    id: 6,
    route: '/batteries',
    title: 'خرید فوری با ارسال و نصب رایگان 🛒',
    text: 'زیر هر باتری با دکمه «خرید فوری» فقط نام، شماره و آدرس را وارد کنید تا باتری با نصب و تست دینام رایگان ارسال شود.',
    selectors: ['.battery-actions'],
    preferPos: 'below'
  },
  {
    id: 7,
    route: '/batteries',
    title: 'صندوق باتری (انتخاب همزمان چند باتری) 🧰',
    text: 'هر زمان بیش از یک باتری نیاز داشتید، از دکمه «صندوق باتری» در نوار بالای صفحه همه موارد انتخابی را یکجا سفارش دهید.',
    selectors: ['.cart-header-btn'],
    preferPos: 'below'
  },
  {
    id: 8,
    route: '/track',
    title: 'پیگیری زنده وضعیت اعزام امدادگر 📡',
    text: 'با وارد کردن کد پیگیری یا شماره موبایل در این بخش، وضعیت لحظه‌به‌لحظه حرکت امدادگر و جزئیات پرونده را مشاهده می‌کنید.',
    selectors: ['.track-search', '.wiz-card .input', '.page-head h1'],
    preferPos: 'below'
  },
  {
    id: 9,
    route: '/account?tour=1',
    title: 'حساب کاربری، کارت عضویت و گاراژ من 🏆',
    text: 'در حساب کاربری، کارت وفاداری مشتریان، سوابق خرید و امداد، و خودروهای ذخیره‌شده در «گاراژ من» همیشه در دسترس شماست.',
    selectors: ['.mc-scene', '.tabs'],
    preferPos: 'below'
  },
  {
    id: 10,
    route: '/reviews',
    title: 'مشاهده تجربه رانندگان و ثبت دیدگاه ⭐',
    text: 'در این بخش هم تجربه واقعی مشتریان را می‌خوانید و هم می‌توانید امتیاز و نظر محترمانه خودتان را ثبت نمایید.',
    selectors: ['.star-picker', '#review-submit-box h3'],
    preferPos: 'below'
  },
  {
    id: 11,
    route: '/contact',
    title: 'تماس مستقیم شبانه‌روزی و آدرس فروشگاه 📞',
    text: 'شماره خط مستقیم امداد (۰۹۳۷۸۳۳۰۰۹۶) و نشانی فروشگاه در کمربندی منطقه آزاد، بریدگی دوم همیشه اینجاست.',
    selectors: ['.contact-cards .card', '.card'],
    preferPos: 'below'
  },
  {
    id: 12,
    route: '/',
    title: 'دستیار هوشمند و دسترسی سریع 💬',
    text: 'در هر صفحه‌ای سوال فنی داشتید یا دنبال بخشی می‌گشتید، روی این دکمه شناور در گوشه پایین بزنید.',
    selectors: ['.chatbot-toggle', '.sd-main'],
    preferPos: 'above'
  }
];

function findVisibleTarget(selectors) {
  if (typeof document === 'undefined') return null;
  for (const sel of selectors) {
    const nodes = document.querySelectorAll(sel);
    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      const style = window.getComputedStyle(node);
      if (style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 10 && rect.height > 10) {
        return node;
      }
    }
  }
  return null;
}

export default function TourGuide() {
  const { pathname, search } = useLocation();
  const nav = useNavigate();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [spotRect, setSpotRect] = useState(null);
  const [cardStyle, setCardStyle] = useState({});
  const [arrowDir, setArrowDir] = useState('none'); // 'up' | 'down' | 'none'
  const cardRef = useRef(null);

  const isPrivateRoute = pathname.startsWith('/admin') || pathname.startsWith('/tech') || pathname.startsWith('/owner');

  useEffect(() => {
    const handleOpen = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener('open-tour', handleOpen);
    return () => window.removeEventListener('open-tour', handleOpen);
  }, []);

  // اسکرول هوشمند المان هدف به موقعیتی که فضای کافی در بخش بلور برای زیرنویس باقی بماند
  useEffect(() => {
    if (!open || isPrivateRoute) {
      setSpotRect(null);
      return;
    }

    const current = TOUR_STEPS[step];
    const currentFull = pathname + (search || '');
    if (current.route && currentFull !== current.route) {
      nav(current.route);
    }

    let raf = null;
    const measureTarget = (shouldScroll = false) => {
      const el = findVisibleTarget(current.selectors || []);
      if (!el) {
        setSpotRect(null);
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isMobile = vw <= 760;
      const headerSafe = isMobile ? 64 : 62;
      const bottomSafe = isMobile ? 86 : 20;

      if (shouldScroll) {
        const st = window.getComputedStyle(el);
        const isFixed = st.position === 'fixed' || Boolean(el.closest('header, .bottom-nav, .speed-dial, .desktop-floating-tools, .chatbot-wrapper'));
        if (!isFixed) {
          const rawRect = el.getBoundingClientRect();
          const absTop = window.scrollY + rawRect.top;
          // اگر ترجیح زیرنویس «بالای دکمه» است، المان را کمی پایین‌تر بیاوریم؛ اگر «زیر دکمه» است، المان را نزدیک بالای صفحه بیاوریم تا زیرش فضای بلور کافی باشد
          const desiredViewportY = current.preferPos === 'above'
            ? Math.max(headerSafe + 185, Math.min(vh - bottomSafe - Math.min(rawRect.height, 180) - 24, vh * 0.56))
            : headerSafe + 22;
          window.scrollTo({ top: Math.max(0, absTop - desiredViewportY), behavior: 'smooth' });
        }
      }

      const r = el.getBoundingClientRect();
      const pad = isMobile ? 7 : 9;
      const maxSpotH = Math.max(90, vh - headerSafe - bottomSafe - 185);
      const clampedH = Math.min(r.height + pad * 2, maxSpotH);
      const top = Math.max(4, r.top - pad);
      const left = Math.max(6, r.left - pad);
      const width = Math.min(vw - left - 6, r.width + pad * 2);
      const height = Math.min(vh - top - 6, clampedH);

      setSpotRect({ top, left, width, height, right: left + width, bottom: top + height });
    };

    const t1 = setTimeout(() => measureTarget(true), 120);
    const t2 = setTimeout(() => measureTarget(false), 440);
    const t3 = setTimeout(() => measureTarget(false), 720);

    const onViewportChange = () => {
      if (raf == null) {
        raf = requestAnimationFrame(() => {
          raf = null;
          measureTarget(false);
        });
      }
    };

    window.addEventListener('scroll', onViewportChange, { passive: true });
    window.addEventListener('resize', onViewportChange, { passive: true });

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      if (raf != null) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [open, step, pathname, search, isPrivateRoute]);

  // محاسبه پیکسل‌به‌پیکسل محل قرارگیری کارت زیرنویس در ناحیه بلور (بدون هیچ همپوشانی با کادر روشن‌شده)
  useLayoutEffect(() => {
    if (!open || isPrivateRoute) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw <= 760;
    const cardEl = cardRef.current;
    const cardW = Math.min(isMobile ? vw - 24 : 370, vw - 24);
    const cardH = cardEl ? cardEl.offsetHeight : 162;
    const topSafe = isMobile ? 64 : 62;
    const bottomSafe = isMobile ? 84 : 18;
    const gap = 14;

    if (!spotRect) {
      setArrowDir('none');
      setCardStyle({
        width: `${cardW}px`,
        left: `${Math.round((vw - cardW) / 2)}px`,
        top: `${Math.round(Math.max(topSafe, (vh - cardH) / 2))}px`
      });
      return;
    }

    const spaceBelow = vh - bottomSafe - spotRect.bottom;
    const spaceAbove = spotRect.top - topSafe;
    const spaceLeft = spotRect.left - 16;
    const spaceRight = vw - spotRect.right - 16;

    let top = 0;
    let left = Math.round(Math.min(Math.max(12, spotRect.left + spotRect.width / 2 - cardW / 2), vw - cardW - 12));
    let dir = 'none';

    const current = TOUR_STEPS[step];
    const wantAbove = current?.preferPos === 'above';

    if (!wantAbove && spaceBelow >= cardH + gap) {
      // قرارگیری در فضای بلور پایینِ دکمه
      top = Math.round(spotRect.bottom + gap);
      dir = 'up';
    } else if (spaceAbove >= cardH + gap) {
      // قرارگیری در فضای بلور بالایِ دکمه
      top = Math.round(spotRect.top - cardH - gap);
      dir = 'down';
    } else if (spaceBelow >= spaceAbove && spaceBelow >= 120) {
      top = Math.round(Math.min(vh - cardH - 10, spotRect.bottom + 10));
      dir = 'up';
    } else if (!isMobile && spaceLeft >= cardW + gap) {
      // در دسکتاپ اگر دکمه بلند و سمت راست باشد، کارت در فضای بلور سمت چپ قرار می‌گیرد
      left = Math.round(Math.max(16, spotRect.left - cardW - gap));
      top = Math.round(Math.min(Math.max(topSafe, spotRect.top), vh - cardH - bottomSafe));
      dir = 'none';
    } else if (!isMobile && spaceRight >= cardW + gap) {
      left = Math.round(Math.min(vw - cardW - 16, spotRect.right + gap));
      top = Math.round(Math.min(Math.max(topSafe, spotRect.top), vh - cardH - bottomSafe));
      dir = 'none';
    } else {
      top = spaceAbove > spaceBelow
        ? Math.max(8, spotRect.top - cardH - 8)
        : Math.min(vh - cardH - 8, spotRect.bottom + 8);
      dir = spaceAbove > spaceBelow ? 'down' : 'up';
    }

    setArrowDir(dir);
    setCardStyle({ width: `${cardW}px`, top: `${top}px`, left: `${left}px` });
  }, [open, step, spotRect, isPrivateRoute]);

  const finishTour = (returnHome = true) => {
    setOpen(false);
    setSpotRect(null);
    if (returnHome) {
      nav('/');
      setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 60);
    }
  };

  if (!open || isPrivateRoute) return null;

  const current = TOUR_STEPS[step];
  const isLast = step === TOUR_STEPS.length - 1;

  return (
    <div className="tour-overlay" role="dialog" aria-modal="true" aria-label="راهنمای تصویری گام‌به‌گام">
      {/* ۴ پنل بلور اطراف سوژه: بقیه صفحه تار می‌شود و فقط سوژه روشن و خوانا می‌ماند */}
      {spotRect ? (
        <>
          <div className="tour-blur-pane" onClick={() => finishTour(true)} style={{ top: 0, left: 0, right: 0, height: spotRect.top }} />
          <div className="tour-blur-pane" onClick={() => finishTour(true)} style={{ top: spotRect.bottom, left: 0, right: 0, bottom: 0 }} />
          <div className="tour-blur-pane" onClick={() => finishTour(true)} style={{ top: spotRect.top, left: 0, width: spotRect.left, height: spotRect.height }} />
          <div className="tour-blur-pane" onClick={() => finishTour(true)} style={{ top: spotRect.top, left: spotRect.right, right: 0, height: spotRect.height }} />
          <div
            className="tour-spotlight-ring"
            style={{ top: spotRect.top, left: spotRect.left, width: spotRect.width, height: spotRect.height }}
          />
        </>
      ) : (
        <div className="tour-backdrop" onClick={() => finishTour(true)} />
      )}

      {/* کارت زیرنویس جمع‌وجور بدون دکمه صدا — دقیقاً درون بخش بلور بدون مزاحمت برای دید دکمه */}
      <div ref={cardRef} className={`tour-card tour-subtitle-card arrow-${arrowDir}`} style={cardStyle}>
        <div className="tour-card-head">
          <span className="tour-step-badge">
            راهنمای گام {toFa(step + 1)} از {toFa(TOUR_STEPS.length)}
          </span>
          <button type="button" className="tour-close-btn" onClick={() => finishTour(true)} aria-label="بستن راهنما">
            ✕
          </button>
        </div>

        <h4 className="tour-title">{current.title}</h4>
        <p className="tour-text">{current.text}</p>

        <div className="tour-footer">
          <div className="tour-dots">
            {TOUR_STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                className={`tour-dot ${idx === step ? 'active' : ''}`}
                onClick={() => setStep(idx)}
                aria-label={`گام ${idx + 1}`}
              />
            ))}
          </div>
          <div className="tour-actions">
            {step > 0 ? (
              <button type="button" className="btn btn-ghost btn-sm tour-nav-btn" onClick={() => setStep((s) => s - 1)}>
                قبلی
              </button>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm tour-nav-btn" onClick={() => finishTour(true)}>
                بستن
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm tour-nav-btn"
              onClick={() => {
                if (isLast) finishTour(true);
                else setStep((s) => s + 1);
              }}
            >
              {isLast ? 'پایان راهنما ✓' : 'گام بعدی ←'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
