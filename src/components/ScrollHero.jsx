import React, { useEffect, useRef, useState } from 'react';
import { Btn, Icon } from './ui';
import { toFa } from '../lib/utils';

const BULBS_TOP = Array.from({ length: 13 }, (_, i) => i);
const BULBS_SIDE = Array.from({ length: 4 }, (_, i) => i);

export default function ScrollHero({ hero, phone }) {
  const trackRef = useRef(null);
  const sceneRef = useRef(null);
  const canvasRef = useRef(null);
  const framesRef = useRef([]);
  const [framesReady, setFramesReady] = useState(false);

  const isFramesMode = hero?.heroMode === 'frames';
  const frameCount = Math.min(90, Math.max(10, Number(hero?.frameCount || 36)));

  // بارگذاری اختیاری سکانس فریم‌های ویدیویی (در صورت قرارگیری در public/assets/hero-frames)
  useEffect(() => {
    if (!isFramesMode) {
      setFramesReady(false);
      return;
    }
    let cancelled = false;
    const loaded = [];
    let okCount = 0;

    for (let i = 1; i <= frameCount; i++) {
      const img = new Image();
      const num = String(i).padStart(3, '0');
      img.src = `/assets/hero-frames/frame-${num}.webp`;
      img.onload = () => {
        if (cancelled) return;
        okCount++;
        if (okCount >= Math.min(6, frameCount)) setFramesReady(true);
      };
      loaded.push(img);
    }
    framesRef.current = loaded;
    return () => { cancelled = true; };
  }, [isFramesMode, frameCount]);

  // موتور اسکرول ۶۰ فریم بر ثانیه با متغیرهای CSS روی GPU (بدون رندر مجدد ری‌اکت در هر پیکسل)
  useEffect(() => {
    const track = trackRef.current;
    const scene = sceneRef.current;
    if (!track || !scene) return;

    let rafId = null;

    const updateProgress = () => {
      rafId = null;
      const rect = track.getBoundingClientRect();
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const raw = -rect.top / scrollable;
      const p = Math.min(1, Math.max(0, raw));

      // محاسبه نرم حرکت پراید از راست به چپ، چرخش چرخ‌ها، تاری پس‌زمینه و فلاش چراغ جلو
      const easeOut = 1 - Math.pow(1 - p, 2.4);
      const carX = 108 - easeOut * 108; // از +108% بیرون کادر راست تا 0% نقطه توقف
      const wheelRot = -(easeOut * 920);
      const bgBlur = Math.max(0, (1 - Math.min(1, p * 2.6)) * 5.2);
      const hintOpacity = Math.max(0, 1 - p * 5.5);

      // دو پالس فلاش چراغ جلو حین ورود خودرو + روشن ماندن ملایم در انتها
      const flash1 = Math.exp(-Math.pow((p - 0.28) / 0.08, 2));
      const flash2 = Math.exp(-Math.pow((p - 0.58) / 0.07, 2));
      const beamPower = Math.min(1, 0.25 + flash1 * 0.95 + flash2 * 0.95 + (p > 0.75 ? 0.42 : 0));

      // پف‌های دود فانتزی اگزوز هنگام حرکت
      const smokeOpacity = p > 0.04 && p < 0.92 ? Math.min(0.88, Math.sin(p * Math.PI) * 0.95) : 0.12;
      const ctaReveal = Math.min(1, Math.max(0.18, (p - 0.15) / 0.55));

      scene.style.setProperty('--p', p.toFixed(4));
      scene.style.setProperty('--car-x', `${carX.toFixed(2)}%`);
      scene.style.setProperty('--wheel-rot', `${wheelRot.toFixed(1)}deg`);
      scene.style.setProperty('--room-blur', `${bgBlur.toFixed(2)}px`);
      scene.style.setProperty('--hint-op', hintOpacity.toFixed(3));
      scene.style.setProperty('--beam-op', beamPower.toFixed(3));
      scene.style.setProperty('--smoke-op', smokeOpacity.toFixed(3));
      scene.style.setProperty('--cta-op', ctaReveal.toFixed(3));

      // رسم فریم ویدیویی در صورت فعال بودن حالت سکانس فریم
      if (isFramesMode && framesReady && canvasRef.current && framesRef.current.length > 0) {
        const idx = Math.min(framesRef.current.length - 1, Math.floor(p * (framesRef.current.length - 1)));
        const frm = framesRef.current[idx];
        if (frm && frm.complete && frm.naturalWidth > 0) {
          const cvs = canvasRef.current;
          const ctx = cvs.getContext('2d');
          if (cvs.width !== frm.naturalWidth) {
            cvs.width = frm.naturalWidth;
            cvs.height = frm.naturalHeight;
          }
          ctx.drawImage(frm, 0, 0, cvs.width, cvs.height);
        }
      }
    };

    const onScroll = () => {
      if (rafId == null) rafId = requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId != null) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [isFramesMode, framesReady]);

  const scrollPastHero = () => {
    if (!trackRef.current) return;
    const targetY = trackRef.current.offsetTop + trackRef.current.offsetHeight - window.innerHeight * 0.15;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  };

  const scrollDriveIn = () => {
    if (!trackRef.current) return;
    const targetY = trackRef.current.offsetTop + (trackRef.current.offsetHeight - window.innerHeight) * 0.92;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  };

  return (
    <section ref={trackRef} className="scroll-hero-track" aria-label="معرفی امداد باتری ایرانیان">
      <div ref={sceneRef} className="scroll-hero-sticky">
        {/* لایه اتاق تیره کارگاهی فانتزی (با افکت محو اولیه که با اسکرول شفاف می‌شود) */}
        <div className="sh-room-bg">
          {isFramesMode && framesReady ? (
            <canvas ref={canvasRef} className="sh-frames-canvas" />
          ) : (
            <>
              <div className="sh-wall-grid" />
              <div className="sh-ceiling-lamp" />
              <div className="sh-spotlight-cone" />
              <div className="sh-floor" />
            </>
          )}
        </div>

        {/* تابلوی لامپ‌دار فانتزی روی دیوار تیره: امداد باتری ایرانیان */}
        {(!isFramesMode || !framesReady) && (
          <div className="sh-marquee-wrap">
            <div className="sh-marquee-board">
              <div className="sh-bulb-row top">
                {BULBS_TOP.map((b) => <i key={b} className="sh-bulb" style={{ animationDelay: `${(b % 3) * 0.35}s` }} />)}
              </div>
              <div className="sh-bulb-col right">
                {BULBS_SIDE.map((b) => <i key={b} className="sh-bulb" style={{ animationDelay: `${((b + 1) % 3) * 0.35}s` }} />)}
              </div>
              <div className="sh-bulb-col left">
                {BULBS_SIDE.map((b) => <i key={b} className="sh-bulb" style={{ animationDelay: `${((b + 2) % 3) * 0.35}s` }} />)}
              </div>

              <div className="sh-marquee-inner">
                <span className="sh-marquee-kicker">⚡ شبانه‌روزی ۲۴/۷ • چابهار و مرز ریمدان</span>
                <strong className="sh-marquee-title">امداد باتری ایرانیان</strong>
                <span className="sh-marquee-phone" dir="ltr">{toFa(phone || '0937 833 0096')}</span>
              </div>

              <div className="sh-bulb-row bottom">
                {BULBS_TOP.map((b) => <i key={b} className="sh-bulb" style={{ animationDelay: `${((b + 1) % 3) * 0.35}s` }} />)}
              </div>
            </div>
          </div>
        )}

        {/* صحنه ورود خودرو پراید امداد از راست به چپ با فلاش چراغ و دود فانتزی */}
        {(!isFramesMode || !framesReady) && (
          <div className="sh-stage">
            <div className="sh-car-rig">
              {/* مخروط نور چراغ جلو و فلاش زنون روی آسفالت تیره */}
              <div className="sh-headlight-beam" />
              <div className="sh-headlight-flare" />

              {/* پف‌های دود فانتزی از اگزوز عقب (سمت راست خودرو) */}
              <div className="sh-exhaust-group" aria-hidden="true">
                <span className="sh-puff p1" />
                <span className="sh-puff p2" />
                <span className="sh-puff p3" />
              </div>

              {/* تصویر برداری سه‌بعدی‌نما و فانتزی پراید امداد باتری (نمای سه‌رخ رو به چپ) */}
              <svg className="sh-pride-svg" viewBox="0 0 560 235" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="خودرو امداد باتری ایرانیان">
                <defs>
                  <linearGradient id="prideBody" x1="0" y1="55" x2="0" y2="185" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="58%" stopColor="#eef3fb" />
                    <stop offset="100%" stopColor="#cbd6e8" />
                  </linearGradient>
                  <linearGradient id="prideGlass" x1="150" y1="68" x2="360" y2="128" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#1e3a6e" />
                    <stop offset="50%" stopColor="#0f1f3d" />
                    <stop offset="100%" stopColor="#274b8a" />
                  </linearGradient>
                  <linearGradient id="emdadStripe" x1="90" y1="135" x2="480" y2="155" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#ffb800" />
                    <stop offset="55%" stopColor="#ff9500" />
                    <stop offset="100%" stopColor="#ee3a2c" />
                  </linearGradient>
                  <radialGradient id="beaconGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#ffb800" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#ffb800" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* سایه کف گاراژ زیر خودرو */}
                <ellipse cx="282" cy="206" rx="228" ry="18" fill="rgba(0,0,0,0.68)" />

                {/* هاله چراغ گردان سقفی امداد */}
                <circle cx="288" cy="44" r="34" fill="url(#beaconGlow)" className="sh-beacon-pulse" />
                {/* پایه و آژیر سقفی زرد-قرمز امداد */}
                <rect x="262" y="48" width="52" height="10" rx="4" fill="#1e293b" />
                <rect x="266" y="38" width="22" height="12" rx="4" fill="#ffb800" />
                <rect x="290" y="38" width="22" height="12" rx="4" fill="#ee3a2c" />

                {/* بدنه اصلی پراید کلاسیک فانتزی (رو به سمت چپ) */}
                <path
                  d="M52 154 C52 136, 68 124, 98 118 L168 108 L224 64 C236 56, 252 54, 276 54 L388 56 C408 57, 424 66, 438 84 L474 114 L504 120 C516 123, 522 134, 522 152 L520 174 C520 183, 510 188, 494 188 L72 188 C58 188, 48 181, 48 170 Z"
                  fill="url(#prideBody)"
                  stroke="#94a3b8"
                  strokeWidth="2"
                />

                {/* سپر جلو و عقب مشکی کلاسیک پراید */}
                <path d="M44 156 L86 156 L86 184 L54 184 C46 184, 42 178, 42 170 Z" fill="#1e293b" />
                <path d="M482 154 L525 154 L523 182 L482 182 Z" fill="#1e293b" />

                {/* شیشه‌های جلو، بغل و عقب */}
                <path d="M180 108 L230 67 C238 62, 248 61, 274 61 L284 61 L284 108 Z" fill="url(#prideGlass)" />
                <path d="M294 61 L384 63 C398 64, 410 70, 422 86 L440 108 L294 108 Z" fill="url(#prideGlass)" />
                {/* خط براق شیشه */}
                <path d="M202 104 L242 68 L256 68 L216 104 Z" fill="rgba(255,255,255,0.22)" />

                {/* آینه بغل */}
                <rect x="174" y="98" width="18" height="11" rx="5" fill="#0f172a" />

                {/* نوار شبرنگ امداد باتری روی بدنه */}
                <path d="M84 138 L508 134 L508 150 L84 154 Z" fill="url(#emdadStripe)" />
                <rect x="198" y="122" width="156" height="24" rx="7" fill="#0a1226" stroke="#ffb800" strokeWidth="1.6" />
                <text x="276" y="138" textAnchor="middle" fill="#ffd23f" fontSize="13.5" fontWeight="900" fontFamily="Vazirmatn, Tahoma, sans-serif">
                  امداد باتری ایرانیان ⚡
                </text>

                {/* دستگیره درها */}
                <rect x="256" y="116" width="18" height="4.5" rx="2" fill="#334155" />
                <rect x="368" y="116" width="18" height="4.5" rx="2" fill="#334155" />

                {/* چراغ جلو پراید + راهنمای نارنجی */}
                <path d="M52 130 L84 125 L84 146 L52 148 Z" fill="#fef9c3" stroke="#eab308" strokeWidth="1.5" />
                <path d="M84 125 L96 124 L96 145 L84 146 Z" fill="#fb923c" />
                {/* چراغ خطر عقب قرمز */}
                <rect x="508" y="124" width="13" height="24" rx="3" fill="#ef4444" />

                {/* گلگیرها */}
                <path d="M98 188 A46 46 0 0 1 190 188 Z" fill="#0b1120" />
                <path d="M376 188 A46 46 0 0 1 468 188 Z" fill="#0b1120" />

                {/* چرخ جلو با چرخش هماهنگ اسکرول */}
                <g transform="translate(144, 184)">
                  <g className="sh-wheel-spin">
                    <circle r="36" fill="#111827" stroke="#334155" strokeWidth="3" />
                    <circle r="22" fill="#cbd5e1" stroke="#64748b" strokeWidth="2" />
                    <circle r="7" fill="#1e293b" />
                    <path d="M-20 0 H20 M0 -20 V20 M-14 -14 L14 14 M-14 14 L14 -14" stroke="#475569" strokeWidth="2.4" />
                  </g>
                </g>

                {/* چرخ عقب با چرخش هماهنگ اسکرول */}
                <g transform="translate(422, 184)">
                  <g className="sh-wheel-spin">
                    <circle r="36" fill="#111827" stroke="#334155" strokeWidth="3" />
                    <circle r="22" fill="#cbd5e1" stroke="#64748b" strokeWidth="2" />
                    <circle r="7" fill="#1e293b" />
                    <path d="M-20 0 H20 M0 -20 V20 M-14 -14 L14 14 M-14 14 L14 -14" stroke="#475569" strokeWidth="2.4" />
                  </g>
                </g>
              </svg>
            </div>
          </div>
        )}

        {/* محتوای متنی و دکمه‌های فراخوان (پایین صحنه با وضوح بالا) */}
        <div className="container sh-bottom-content">
          <div className="sh-cta-card">
            <span className="hero-badge" style={{ marginBottom: 10 }}>
              <i className="dot" /> {hero?.badge || 'پاسخگویی ۲۴ ساعته در چابهار، کنارک و مرز ریمدان'}
            </span>
            <h1 className="sh-main-heading">{hero?.title || 'باتری خوابیده؟ ما راه می‌افتیم. ⚡'}</h1>
            <p className="sh-sub-text">{hero?.subtitle}</p>
            <div className="hero-cta" style={{ marginTop: 14 }}>
              <Btn to="/emergency" variant="red" size="lg" icon="bolt">{hero?.cta1 || 'درخواست امداد فوری'}</Btn>
              <Btn to="/batteries" variant="outline-light" size="lg" iconEnd="chevron">{hero?.cta2 || 'مشاهده لیست قیمت باتری‌ها'}</Btn>
            </div>
          </div>
        </div>

        {/* نشانگر «به پایین بکشید» با انیمیشن موس/اسکرول در ابتدای ورود */}
        <button type="button" className="sh-scroll-prompt" onClick={scrollDriveIn} aria-label="به پایین بکشید">
          <span className="sh-mouse-icon">
            <i className="sh-mouse-wheel" />
          </span>
          <b>به پایین بکشید</b>
        </button>

        <button type="button" className="sh-skip-btn" onClick={scrollPastHero}>
          رد شدن ↓
        </button>
      </div>
    </section>
  );
}
