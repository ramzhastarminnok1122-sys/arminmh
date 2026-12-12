import React, { useEffect, useState } from 'react';

const SESSION_PRELOAD_KEY = 'chb_preloaded_v3';

export default function Preloader() {
  const [phase, setPhase] = useState(() => {
    try {
      return sessionStorage.getItem(SESSION_PRELOAD_KEY) ? 'done' : 'loading';
    } catch {
      return 'done';
    }
  });

  useEffect(() => {
    if (phase === 'done') return undefined;

    let finished = false;
    const complete = () => {
      if (finished) return;
      finished = true;
      setPhase('fading');
      try { sessionStorage.setItem(SESSION_PRELOAD_KEY, '1'); } catch {}
      setTimeout(() => setPhase('done'), 180);
    };

    const fastTimer = setTimeout(complete, 220);
    window.addEventListener('pointerdown', complete, { once: true, passive: true });
    window.addEventListener('keydown', complete, { once: true });

    return () => {
      clearTimeout(fastTimer);
      window.removeEventListener('pointerdown', complete);
      window.removeEventListener('keydown', complete);
    };
  }, [phase]);

  if (phase === 'done') return null;

  return (
    <div
      className={`preloader-screen ${phase === 'fading' ? 'fade-out' : ''}`}
      style={{ pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <div className="preloader-modern">
        <div className="preloader-logo-wrap">
          <svg viewBox="0 0 24 24" className="preloader-bolt-svg">
            <circle cx="12" cy="12" r="12" fill="#ffb800" />
            <path d="M13.2 3 5.5 14h4.8l-1 7 7.7-11h-4.8l1-7Z" fill="#0a1226" />
          </svg>
        </div>
        <div className="preloader-text-wrap">
          <h2>امداد باتری ایرانیان</h2>
          <div className="preloader-bar">
            <div className="preloader-progress"></div>
          </div>
        </div>
      </div>
    </div>
  );
}
