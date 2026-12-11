import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

const ZONES = [
  { id: 0, src: '/assets/images/bg-zone-1.webp', mode: 'light' },
  { id: 1, src: '/assets/images/bg-zone-2.webp', mode: 'light' },
  { id: 2, src: '/assets/images/bg-zone-3.webp', mode: 'light' },
  { id: 3, src: '/assets/images/bg-zone-4.webp', mode: 'twilight' }
];

/**
 * موتور پس‌زمینه چندناحیه‌ای متحرک و حساس به اسکرول (60fps GPU-Composited)
 * - تغییر نرم و سینمایی تصویر پس‌زمینه بر اساس محدوده اسکرول صفحه
 * - حرکت لوپ پیوسته (چرخش حلقه‌های هندسی طلایی + حرکت نرم به سمت چپ و بالا)
 * - pointer-events: none مطلق برای صفر بودن هرگونه تداخل با تاچ موبایل
 */
export default function ScrollStage() {
  const [activeZone, setActiveZone] = useState(0);
  const stageRef = useRef(null);
  const zoneRef = useRef(0);
  const { pathname } = useLocation();

  useEffect(() => {
    let rafId = null;

    const updateOnScroll = () => {
      rafId = null;
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));

      // بررسی بخش‌های دارای data-bg-zone در صورت وجود، در غیر این صورت تقسیم نرم اسکرول
      let nextZone = 0;
      const tagged = document.querySelectorAll('[data-bg-zone]');
      if (tagged.length > 0) {
        const probeY = window.innerHeight * 0.48;
        for (let i = 0; i < tagged.length; i++) {
          const rect = tagged[i].getBoundingClientRect();
          if (rect.top <= probeY) {
            nextZone = Number(tagged[i].getAttribute('data-bg-zone')) || 0;
          }
        }
      } else {
        if (progress < 0.28) nextZone = 0;
        else if (progress < 0.58) nextZone = 1;
        else if (progress < 0.84) nextZone = 2;
        else nextZone = 3;
      }

      // در انتهای هر صفحه، ورود نرم به فاز گرگ‌ومیش سورمه‌ای-طلایی قبل از فوتر
      if (progress > 0.88) nextZone = 3;

      if (nextZone !== zoneRef.current) {
        zoneRef.current = nextZone;
        setActiveZone(nextZone);
      }

      if (stageRef.current) {
        const deg = (progress * 140).toFixed(1);
        const shiftX = (progress * -48).toFixed(1);
        const shiftY = (progress * -36).toFixed(1);
        stageRef.current.style.setProperty('--st-deg', `${deg}deg`);
        stageRef.current.style.setProperty('--st-x', `${shiftX}px`);
        stageRef.current.style.setProperty('--st-y', `${shiftY}px`);
      }
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateOnScroll);
      }
    };

    updateOnScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [pathname]);

  return (
    <div
      ref={stageRef}
      className={`scroll-stage zone-mode-${ZONES[activeZone]?.mode || 'light'}`}
      aria-hidden="true"
    >
      {/* لایه ۱: ۴ تصویر هنری مجزا با تغییر نرم در محدوده‌های اسکرول + حرکت لوپ پیوسته */}
      {ZONES.map((z, idx) => (
        <div
          key={z.id}
          className={`scroll-stage-layer layer-${idx} ${activeZone === idx ? 'is-active' : ''}`}
        >
          <img src={z.src} alt="" decoding="async" />
        </div>
      ))}

      {/* لایه ۲: حلقه‌های هندسی چرخان طلایی-سلطنتی (لوپ پیوسته + واکنش به اسکرول) */}
      <div className="scroll-stage-astrolabe">
        <svg viewBox="0 0 600 600" className="astrolabe-svg ring-outer">
          <circle cx="300" cy="300" r="270" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="8 14" />
          <circle cx="300" cy="300" r="236" fill="none" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.55" />
          <circle cx="300" cy="30" r="5" fill="currentColor" />
          <circle cx="570" cy="300" r="4" fill="currentColor" />
          <circle cx="300" cy="570" r="5" fill="currentColor" />
          <circle cx="30" cy="300" r="4" fill="currentColor" />
        </svg>
        <svg viewBox="0 0 600 600" className="astrolabe-svg ring-inner">
          <polygon
            points="300,72 497,186 497,414 300,528 103,414 103,186"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeOpacity="0.45"
          />
          <circle cx="300" cy="300" r="165" fill="none" stroke="currentColor" strokeWidth="1.1" strokeDasharray="3 10" />
        </svg>
      </div>

      {/* لایه ۳: رشته‌های نوری فریم‌به‌فریم شناور به سمت چپ و بالا */}
      <div className="scroll-stage-ribbons">
        <span className="st-orb orb-1" />
        <span className="st-orb orb-2" />
        <span className="st-orb orb-3" />
        <span className="st-orb orb-4" />
      </div>

      {/* لایه ۴: پرده تنظیم کنتراست نرم برای خوانایی ۱۰۰٪ متون */}
      <div className="scroll-stage-veil" />
    </div>
  );
}
