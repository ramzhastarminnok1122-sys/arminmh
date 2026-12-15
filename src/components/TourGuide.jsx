import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toFa } from '../lib/utils';

export const TOUR_STEPS = [
  {
    id: 1,
    route: '/',
    title: 'خوش آمدید به امداد باتری ایرانیان ⚡',
    text: 'در صفحه اصلی، از دکمه‌های بالای صفحه می‌توانید مستقیماً درخواست امداد فوری ثبت کنید یا وارد فروشگاه باتری با ارسال و نصب رایگان شوید.',
    selectors: ['.hero-cta', '.hero-in', '.site-header']
  },
  {
    id: 2,
    route: '/emergency?tour=1&tstep=0',
    title: 'درخواست امداد — گام اول: انتخاب مشکل و خودرو 🚗',
    text: 'در مرحله اول درخواست امداد، بدون نیاز به تایپ طولانی، فقط نوع مشکل (مثل خوابیدن باتری) و برند و مدل خودروی سبک یا سنگین خود را انتخاب می‌کنید.',
    selectors: ['.wiz-card']
  },
  {
    id: 3,
    route: '/emergency?tour=1&tstep=1',
    title: 'درخواست امداد — گام دوم: نقشه واقعی و مکان‌یاب 📍',
    text: 'در مرحله دوم، روی نقشه واقعی چابهار تا مرز ریمدان موقعیت خود را لمس کنید یا دکمه «مکان‌یابی خودکار GPS» را بزنید تا نقطه دقیق شما ثبت شود.',
    selectors: ['.real-map-wrapper', '.wiz-card']
  },
  {
    id: 4,
    route: '/emergency?tour=1&tstep=2',
    title: 'درخواست امداد — گام سوم: تایید نهایی و اعزام ⚡',
    text: 'در مرحله سوم، خلاصه اطلاعات و مبلغ بیعانه حضور نمایش داده می‌شود و با زدن دکمه تایید، کد پیگیری صادر شده و نزدیک‌ترین امدادگر اعزام می‌گردد.',
    selectors: ['.wiz-card']
  },
  {
    id: 5,
    route: '/batteries',
    title: 'فروشگاه باتری با ارسال و نصب رایگان 🔋',
    text: 'در فروشگاه، قیمت روز باتری‌های آذر، کارپیل، کومهو و ای‌پلاس از ۵۰ تا ۲۲۵ آمپر قرار دارد و می‌توانید بر اساس آمپراژ یا خودرو فیلتر کنید.',
    selectors: ['.filters-bar', '.chip-row']
  },
  {
    id: 6,
    route: '/batteries',
    title: 'فرم خرید سریع باتری در محل 🛒',
    text: 'روی هر کارت باتری، با زدن دکمه «خرید فوری» فقط نام، شماره تماس و آدرس را وارد می‌کنید تا باتری آکبند با نصب و تست دینام رایگان برایتان ارسال شود.',
    selectors: ['.battery-card']
  },
  {
    id: 7,
    route: '/batteries',
    title: 'صندوق باتری (سفارش همزمان چند باتری) 🧰',
    text: 'اگر بیش از یک باتری نیاز دارید، با افزودن باتری‌ها به «صندوق باتری» می‌توانید چند مدل مختلف را یکجا ثبت و تسویه نمایید.',
    selectors: ['.cart-header-btn', '.battery-actions']
  },
  {
    id: 8,
    route: '/pay',
    title: 'درگاه پرداخت امن آنلاین و رسید آنی 💳',
    text: 'تمامی پرداخت‌های سفارش باتری، بیعانه حضور و صورت‌حساب خدمات از طریق درگاه امن زیبال انجام شده و رسید فوری صادر می‌گردد.',
    selectors: ['.wiz-card', '.empty', '.page-head']
  },
  {
    id: 9,
    route: '/account?tour=1',
    title: 'حساب کاربری، باشگاه مشتریان و گاراژ من 🏆',
    text: 'در بخش حساب من، خودروهای خود را در «گاراژ من» ذخیره کنید، کارت عضویت باشگاه مشتریان را ببینید و سوابق سفارش‌ها و امدادهای خود را دنبال نمایید.',
    selectors: ['.tour-account-preview', '.mc-scene', '.tabs', '.auth-card']
  },
  {
    id: 10,
    route: '/reviews',
    title: 'مشاهده و ثبت نظرات مشتریان ⭐',
    text: 'در بخش نظرات می‌توانید تجربه واقعی رانندگان چابهار و حومه را بخوانید و دیدگاه و امتیاز خودتان را ثبت کنید.',
    selectors: ['#review-submit-box', '.review-card']
  },
  {
    id: 11,
    route: '/contact',
    title: 'پشتیبانی مستقیم و راه‌های ارتباطی 📞',
    text: 'در بخش تماس با ما، خط مستقیم امداد شبانه‌روزی (۰۹۳۷۸۳۳۰۰۹۶)، آدرس فروشگاه و فرم پیام مستقیم همیشه در دسترس شماست.',
    selectors: ['.contact-card', '.card', '.page-head']
  },
  {
    id: 12,
    route: '/',
    title: 'پشتیبان هوشمند آنلاین و دسترسی سریع 💬',
    text: 'هر زمان سوالی داشتید، از دکمه «پشتیبان هوشمند» یا منوی دایره‌ای سریع استفاده کنید. اکنون در صفحه اصلی آماده خدمت‌رسانی به شما هستیم!',
    selectors: ['.chatbot-toggle', '.sd-main', '.bottom-nav']
  }
];

function findVisibleTarget(selectors) {
  if (typeof document === 'undefined') return null;
  for (const sel of selectors) {
    const nodes = document.querySelectorAll(sel);
    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      const style = window.getComputedStyle(node);
      if (style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 8 && rect.height > 8) {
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

  const isPrivateRoute = pathname.startsWith('/admin') || pathname.startsWith('/tech') || pathname.startsWith('/owner');

  useEffect(() => {
    const handleOpen = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener('open-tour', handleOpen);
    return () => window.removeEventListener('open-tour', handleOpen);
  }, []);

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
      const isMob = window.innerWidth <= 760;
      const st = window.getComputedStyle(el);
      const isFixed = st.position === 'fixed' || Boolean(el.closest('header, .bottom-nav, .speed-dial, .desktop-floating-tools, .chatbot-wrapper'));

      if (shouldScroll && !isFixed) {
        try {
          if (isMob) {
            const rawTop = el.getBoundingClientRect().top + window.scrollY;
            const targetScroll = Math.max(0, rawTop - 82);
            window.scrollTo({ top: targetScroll, behavior: 'smooth' });
          } else {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        } catch {}
      }

      const r = el.getBoundingClientRect();
      const pad = isMob ? 6 : 10;
      const top = Math.max(4, r.top - pad);
      const left = Math.max(4, r.left - pad);
      const width = Math.min(window.innerWidth - left - 4, r.width + pad * 2);
      let height = Math.min(window.innerHeight - top - 4, r.height + pad * 2);

      if (isMob && !isFixed && top < window.innerHeight * 0.48) {
        const maxBottomBeforeCard = window.innerHeight - 218;
        if (top + height > maxBottomBeforeCard && maxBottomBeforeCard - top > 90) {
          height = maxBottomBeforeCard - top;
        }
      }

      setSpotRect({ top, left, width, height, right: left + width, bottom: top + height, isFixed });
    };

    const t1 = setTimeout(() => measureTarget(true), 140);
    const t2 = setTimeout(() => measureTarget(false), 460);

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
      if (raf != null) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [open, step, pathname, search, isPrivateRoute, nav]);

  const finishTour = (returnHome = true) => {
    setOpen(false);
    setSpotRect(null);
    if (returnHome) {
      nav('/');
      setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 80);
    }
  };

  if (!open || isPrivateRoute) return null;

  const current = TOUR_STEPS[step];
  const isLast = step === TOUR_STEPS.length - 1;
  const placeCardAtTop = Boolean(
    spotRect && (
      spotRect.top > window.innerHeight * 0.48 ||
      (!spotRect.isFixed && spotRect.bottom > window.innerHeight - 200 && spotRect.top > 210)
    )
  );

  return (
    <div className="tour-overlay" role="dialog" aria-modal="true" aria-label="راهنمای گام‌به‌گام سامانه">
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

      <div className={`tour-card ${placeCardAtTop ? 'at-top' : ''}`}>
        <div className="tour-card-head">
          <span className="tour-step-badge">
            راهنمای سامانه • گام {toFa(step + 1)} از {toFa(TOUR_STEPS.length)}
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
              <button type="button" className="btn btn-outline-light btn-sm tour-nav-btn" onClick={() => setStep((s) => s - 1)}>
                قبلی
              </button>
            ) : (
              <button type="button" className="btn btn-outline-light btn-sm tour-nav-btn" onClick={() => finishTour(true)}>
                بستن
              </button>
            )}
            <button
              type="button"
              className="btn btn-yellow btn-sm tour-nav-btn"
              onClick={() => {
                if (isLast) finishTour(true);
                else setStep((s) => s + 1);
              }}
            >
              {isLast ? 'پایان و شروع کار ✓' : 'گام بعدی ←'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
