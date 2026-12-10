import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toFa } from '../lib/utils';

export const TOUR_STEPS = [
  {
    id: 1,
    route: '/',
    title: 'خوش آمدید به امداد باتری ایرانیان ⚡',
    text: 'در صفحه آغازین، با کشیدن صفحه به پایین خودروی امداد وارد صحنه می‌شود و از دکمه‌های اصلی می‌توانید مستقیماً وارد درخواست امداد فوری یا لیست قیمت باتری‌ها شوید.',
    audio: '/assets/tour/step-01.mp3',
    selectors: ['.sh-cta-card', '.hero-in', '.site-header']
  },
  {
    id: 2,
    route: '/emergency?tour=1&tstep=0',
    title: 'درخواست امداد — گام اول: انتخاب مشکل و خودرو 🚗',
    text: 'در مرحله اول درخواست امداد، بدون نیاز به تایپ طولانی، فقط نوع مشکل (مثل خوابیدن باتری) و برند و مدل خودروی سبک یا سنگین خود را با لمس دکمه‌ها انتخاب می‌کنید.',
    audio: '/assets/tour/step-02.mp3',
    selectors: ['.wiz-card']
  },
  {
    id: 3,
    route: '/emergency?tour=1&tstep=1',
    title: 'درخواست امداد — گام دوم: نقشه واقعی و مکان‌یاب 📍',
    text: 'در مرحله دوم، روی نقشه واقعی چابهار تا مرز ریمدان نقطه خود را مشخص کنید یا دکمه «تشخیص خودکار موقعیت» را بزنید تا مکان شما خودکار پیدا و تایید شود.',
    audio: '/assets/tour/step-03.mp3',
    selectors: ['.real-map-section', '.wiz-card']
  },
  {
    id: 4,
    route: '/emergency?tour=1&tstep=2',
    title: 'درخواست امداد — گام سوم: تایید نهایی و اعزام ⚡',
    text: 'در مرحله سوم، خلاصه اطلاعات و مبلغ بیعانه حضور نمایش داده می‌شود و با زدن دکمه تایید، کد پیگیری صادر شده و نزدیک‌ترین امدادگر راه می‌افتد.',
    audio: '/assets/tour/step-04.mp3',
    selectors: ['.wiz-card']
  },
  {
    id: 5,
    route: '/batteries',
    title: 'فروشگاه باتری با ارسال و نصب رایگان 🔋',
    text: 'در فروشگاه، قیمت روز باتری‌های آذر، کارپیل، کومهو و ای‌پلاس از ۵۰ تا ۲۲۵ آمپر قرار دارد. با فیلترهای بالا می‌توانید بر اساس آمپر یا نوع خودرو جستجو کنید.',
    audio: '/assets/tour/step-05.mp3',
    selectors: ['.filters-bar', '.chip-row']
  },
  {
    id: 6,
    route: '/batteries',
    title: 'فرم خرید سریع و بدون دردسر باتری 🛒',
    text: 'روی هر کارت باتری، بدون الزام به ثبت مشخصات پیچیده خودرو، با دکمه «خرید فوری» فقط نام، شماره تماس و آدرس را وارد کرده و سفارش با نصب و تست دینام رایگان ثبت می‌شود.',
    audio: '/assets/tour/step-06.mp3',
    selectors: ['.battery-card']
  },
  {
    id: 7,
    route: '/batteries',
    title: 'صندوق باتری (سفارش همزمان چند باتری) 🧰',
    text: 'اگر بیش از یک باتری نیاز دارید، با زدن دکمه «صندوق باتری» می‌توانید چند مدل مختلف را جمع کنید و از دکمه بالای صفحه یکجا تسویه نمایید.',
    audio: '/assets/tour/step-07.mp3',
    selectors: ['.cart-header-btn', '.battery-actions']
  },
  {
    id: 8,
    route: '/pay',
    title: 'درگاه پرداخت امن آنلاین و تسویه آنی 💳',
    text: 'تمامی پرداخت‌های سفارش باتری، بیعانه حضور و فاکتور خدمات از طریق درگاه رسمی و امن زیبال انجام شده و رسید آنی در سامانه ثبت می‌گردد.',
    audio: '/assets/tour/step-08.mp3',
    selectors: ['.wiz-card', '.empty', '.page-head']
  },
  {
    id: 9,
    route: '/account?tour=1',
    title: 'حساب کاربری، باشگاه مشتریان و گاراژ من 🏆',
    text: 'در بخش حساب من، خودروهای خود را در «گاراژ من» ذخیره کنید، کارت تخفیف باشگاه مشتریان را ببینید و سوابق سفارش‌ها و امدادهای خود را دنبال نمایید.',
    audio: '/assets/tour/step-09.mp3',
    selectors: ['.tour-account-preview', '.mc-scene', '.tabs', '.auth-card']
  },
  {
    id: 10,
    route: '/reviews',
    title: 'مشاهده و ثبت نظرات مشتریان ⭐',
    text: 'در بخش نظرات می‌توانید تجربه واقعی رانندگان را بخوانید و دیدگاه و امتیاز خودتان را با رعایت قوانین محترمانه ثبت کنید.',
    audio: '/assets/tour/step-10.mp3',
    selectors: ['#review-submit-box', '.review-card']
  },
  {
    id: 11,
    route: '/contact',
    title: 'پشتیبانی مستقیم و راه‌های ارتباطی 📞',
    text: 'در بخش تماس و پشتیبانی، شماره مستقیم امداد شبانه‌روزی، آدرس فروشگاه در کمربندی منطقه آزاد و فرم پیام مستقیم همیشه در دسترس شماست.',
    audio: '/assets/tour/step-11.mp3',
    selectors: ['.contact-cards', '.card', '.page-head']
  },
  {
    id: 12,
    route: '/',
    title: 'پشتیبان هوشمند آنلاین و دسترسی سریع 💬',
    text: 'هر زمان سوالی داشتید، از دکمه «پشتیبان هوشمند» یا منوی دایره‌ای سریع در گوشه پایین استفاده کنید. اکنون به صفحه اول بازگشتیم و آماده خدمت‌رسانی به شما هستیم!',
    audio: '/assets/tour/step-12.mp3',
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
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [spotRect, setSpotRect] = useState(null);
  const audioRef = useRef(null);

  const isPrivateRoute = pathname.startsWith('/admin') || pathname.startsWith('/tech') || pathname.startsWith('/owner');

  useEffect(() => {
    const handleOpen = () => {
      setStep(0);
      setMuted(false);
      setOpen(true);
    };
    window.addEventListener('open-tour', handleOpen);
    return () => window.removeEventListener('open-tour', handleOpen);
  }, []);

  // ناوبری خودکار بین صفحات و محاسبه دقیق کادر فوکوس (تار کردن سایر بخش‌های صفحه)
  useEffect(() => {
    if (!open || isPrivateRoute) {
      setSpotRect(null);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlaying(false);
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
      if (shouldScroll) {
        const st = window.getComputedStyle(el);
        const isFixed = st.position === 'fixed' || Boolean(el.closest('header, .bottom-nav, .speed-dial, .desktop-floating-tools'));
        if (!isFixed) {
          try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
        }
      }
      const r = el.getBoundingClientRect();
      const pad = 10;
      const top = Math.max(4, r.top - pad);
      const left = Math.max(4, r.left - pad);
      const width = Math.min(window.innerWidth - left - 4, r.width + pad * 2);
      const height = Math.min(window.innerHeight - top - 4, r.height + pad * 2);
      setSpotRect({ top, left, width, height, right: left + width, bottom: top + height });
    };

    const t1 = setTimeout(() => measureTarget(true), 160);
    const t2 = setTimeout(() => measureTarget(false), 520);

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

    // پخش خودکار فایل صوتی گام فعلی (در صورت وجود فایل در /assets/tour/step-XX.mp3)
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (!muted && current.audio) {
      const audio = new Audio(current.audio);
      audioRef.current = audio;
      audio.onplay = () => setPlaying(true);
      audio.onended = () => setPlaying(false);
      audio.onerror = () => setPlaying(false);
      audio.play().catch(() => setPlaying(false));
    } else {
      setPlaying(false);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (raf != null) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
      if (audioRef.current) audioRef.current.pause();
    };
  }, [open, step, muted, pathname, search, isPrivateRoute]);

  const finishTour = (returnHome = true) => {
    setOpen(false);
    setSpotRect(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (returnHome) {
      nav('/');
      setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 80);
    }
  };

  const replayAudio = () => {
    const current = TOUR_STEPS[step];
    if (!current?.audio) return;
    setMuted(false);
    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(current.audio);
    audioRef.current = audio;
    audio.onplay = () => setPlaying(true);
    audio.onended = () => setPlaying(false);
    audio.onerror = () => setPlaying(false);
    audio.play().catch(() => setPlaying(false));
  };

  if (!open || isPrivateRoute) return null;

  const current = TOUR_STEPS[step];
  const isLast = step === TOUR_STEPS.length - 1;

  // تصمیم هوشمند برای قرارگیری کارت راهنما در بالا یا پایین صفحه تا هرگز روی کادر فوکوس نیفتد
  const placeCardAtTop = spotRect && spotRect.bottom > window.innerHeight * 0.58 && spotRect.top > 190;

  return (
    <div className="tour-overlay" role="dialog" aria-modal="true" aria-label="راهنمای صوتی گام‌به‌گام">
      {/* ۴ پنل بلور اطراف المان هدف: بقیه صفحه تار می‌شود و فقط المان هدف کاملاً شفاف و روشن می‌ماند */}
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
            گام {toFa(step + 1)} از {toFa(TOUR_STEPS.length)}
            {playing && <span className="tour-wave" title="در حال پخش صدا"> 🔊</span>}
          </span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="tour-icon-btn"
              onClick={() => {
                if (muted) setMuted(false);
                else if (playing) {
                  setMuted(true);
                  if (audioRef.current) audioRef.current.pause();
                  setPlaying(false);
                } else {
                  replayAudio();
                }
              }}
            >
              {muted ? '🔇 بی‌صدا' : playing ? '🔊 در حال پخش' : '▶️ پخش صدا'}
            </button>
            <button type="button" className="tour-close-btn" onClick={() => finishTour(true)} aria-label="خروج و بازگشت به خانه">
              ✕
            </button>
          </div>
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
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep((s) => s - 1)}>
                قبلی
              </button>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => finishTour(true)}>
                پایان
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (isLast) finishTour(true);
                else setStep((s) => s + 1);
              }}
            >
              {isLast ? 'بازگشت به خانه ✓' : 'گام بعدی ←'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
