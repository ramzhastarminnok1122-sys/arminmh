import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

const TOUR_STORAGE_KEY = 'chb_tour_seen_v2';

const STEPS = [
  {
    title: 'امداد باتری شبانه‌روزی چابهار ⚡',
    text: 'خوش آمدید! اگر باتری خودروی شما خوابیده و نیاز فوری به اعزام امدادگر دارید، از دکمه «درخواست امداد فوری» اقدام کنید تا سریعاً به محل شما برسیم.',
    audio: '/assets/tour-step1.mp3',
    selectors: ['.hero-cta a[href="#/emergency"]', '.header-cta a[href="#/emergency"]', '.bn-em-btn']
  },
  {
    title: 'فروشگاه باتری با ارسال و نصب رایگان 🔋',
    text: 'در بخش «فروشگاه باتری» لیست کامل باتری‌های آذر و کارپیل (اشجع) از ۵۰ تا ۲۲۵ آمپر به قیمت روز قرار دارد و بدون نیاز به وارد کردن مدل خودرو قابل سفارش است.',
    audio: '/assets/tour-step2.mp3',
    selectors: ['.hero-cta a[href="#/batteries"]', '.main-nav a[href="#/batteries"]', '.bottom-nav a[href="#/batteries"]']
  },
  {
    title: 'پشتیبان هوشمند و مشاوره فوری 💬',
    text: 'هر زمان سؤالی درباره قیمت روز، موجودی انبار یا آمپر مناسب خودرویتان داشتید، از دکمه «پشتیبان هوشمند» در پایین صفحه بپرسید.',
    audio: '/assets/tour-step3.mp3',
    selectors: ['.chatbot-toggle', '.sd-main']
  }
];

function clearHighlights() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('.tour-highlight').forEach((el) => {
    el.classList.remove('tour-highlight');
  });
}

function findVisibleTarget(selectors) {
  if (typeof document === 'undefined') return null;
  for (const sel of selectors) {
    const nodes = document.querySelectorAll(sel);
    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      const style = window.getComputedStyle(node);
      if (style.display !== 'none' && style.visibility !== 'hidden' && (rect.width > 0 || rect.height > 0)) {
        return node;
      }
    }
  }
  return null;
}

export default function TourGuide() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [needsInteraction, setNeedsInteraction] = useState(false);
  const audioRef = useRef(null);

  const isPrivateRoute = pathname.startsWith('/admin') || pathname.startsWith('/tech') || pathname.startsWith('/owner');

  // Listen for manual trigger from SpeedDial or Desktop tour button
  useEffect(() => {
    const handleOpen = () => {
      setStep(0);
      setMuted(false);
      setNeedsInteraction(false);
      setOpen(true);
    };
    window.addEventListener('open-tour', handleOpen);
    return () => window.removeEventListener('open-tour', handleOpen);
  }, []);

  // Auto-open once for first-time visitors on public pages
  useEffect(() => {
    if (isPrivateRoute) return;
    try {
      const seen = localStorage.getItem(TOUR_STORAGE_KEY);
      if (!seen) {
        const timer = setTimeout(() => {
          setStep(0);
          setOpen(true);
        }, 1400);
        return () => clearTimeout(timer);
      }
    } catch (e) { /* ignore */ }
  }, [isPrivateRoute]);

  // Stop audio & clear highlights when closed or unmounted
  useEffect(() => {
    if (!open) {
      clearHighlights();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setPlaying(false);
      return;
    }

    const current = STEPS[step];
    clearHighlights();

    const target = findVisibleTarget(current.selectors);
    if (target) {
      target.classList.add('tour-highlight');
      const rect = target.getBoundingClientRect();
      const isFixed = window.getComputedStyle(target).position === 'fixed' || Boolean(target.closest('header, .mobile-bar, .speed-dial, .chatbot-toggle'));
      if (!isFixed && (rect.top < 80 || rect.bottom > window.innerHeight - 120)) {
        try {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch (e) { /* ignore */ }
      }
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    if (!muted && current.audio) {
      const audio = new Audio(current.audio);
      audioRef.current = audio;
      audio.onplay = () => {
        setPlaying(true);
        setNeedsInteraction(false);
      };
      audio.onended = () => setPlaying(false);
      audio.onerror = () => setPlaying(false);
      audio.play().catch(() => {
        setPlaying(false);
        setNeedsInteraction(true);
      });
    } else {
      setPlaying(false);
    }

    return () => {
      clearHighlights();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, [open, step, muted]);

  const finishTour = () => {
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, '1');
    } catch (e) { /* ignore */ }
    setOpen(false);
  };

  const replayAudio = () => {
    const current = STEPS[step];
    if (!current?.audio) return;
    setMuted(false);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(current.audio);
    audioRef.current = audio;
    audio.onplay = () => {
      setPlaying(true);
      setNeedsInteraction(false);
    };
    audio.onended = () => setPlaying(false);
    audio.play().catch(() => setPlaying(false));
  };

  const toggleMute = () => {
    if (muted) {
      setMuted(false);
    } else {
      setMuted(true);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setPlaying(false);
    }
  };

  if (!open || isPrivateRoute) return null;

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <div className="tour-overlay" role="dialog" aria-modal="true" aria-label="راهنمای صوتی سایت">
      <div className="tour-backdrop" onClick={finishTour} />
      <div className="tour-card">
        <div className="tour-card-head">
          <span className="tour-step-badge">
            گام {step + 1} از {STEPS.length}
            {playing && <span className="tour-wave" title="در حال پخش صدا"> 🔊</span>}
          </span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="tour-icon-btn"
              onClick={needsInteraction ? replayAudio : toggleMute}
              title={muted ? 'پخش صدا' : 'قطع صدا'}
            >
              {muted ? '🔇 بی‌صدا' : playing ? '🔊 در حال پخش' : '▶️ پخش صدا'}
            </button>
            <button type="button" className="tour-close-btn" onClick={finishTour} aria-label="بستن راهنما">
              ✕
            </button>
          </div>
        </div>

        <h4 className="tour-title">{current.title}</h4>
        <p className="tour-text">{current.text}</p>

        {needsInteraction && !muted && (
          <button type="button" className="tour-play-prompt" onClick={replayAudio}>
            🔊 برای شنیدن راهنمای صوتی اینجا بزنید
          </button>
        )}

        <div className="tour-footer">
          <div className="tour-dots">
            {STEPS.map((_, idx) => (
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
              <button type="button" className="btn btn-ghost btn-sm" onClick={finishTour}>
                رد کردن
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (isLast) finishTour();
                else setStep((s) => s + 1);
              }}
            >
              {isLast ? 'متوجه شدم ✓' : 'بعدی ←'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
