import React, { useEffect, useState } from 'react';

const SESSION_PRELOAD_KEY = 'chb_preloaded_v2';

export default function Preloader() {
  const [phase, setPhase] = useState(() => {
    try {
      return sessionStorage.getItem(SESSION_PRELOAD_KEY) ? 'done' : 'loading';
    } catch {
      return 'loading';
    }
  });

  useEffect(() => {
    if (phase === 'done') return;

    let finished = false;
    const complete = () => {
      if (finished) return;
      finished = true;
      setPhase('fading');
      try { sessionStorage.setItem(SESSION_PRELOAD_KEY, '1'); } catch {}
      setTimeout(() => setPhase('done'), 600);
    };

    const maxTimer = setTimeout(complete, 1200);
    const minTimer = setTimeout(() => {
      if (document.readyState === 'complete') complete();
      else window.addEventListener('load', complete, { once: true });
    }, 600);

    return () => {
      clearTimeout(maxTimer);
      clearTimeout(minTimer);
      window.removeEventListener('load', complete);
    };
  }, [phase]);

  if (phase === 'done') return null;

  return (
    <div className={`preloader-screen ${phase === 'fading' ? 'fade-out' : ''}`} aria-hidden="true">
      <div className="preloader-modern">
        <div className="preloader-logo-wrap">
          <svg viewBox="0 0 24 24" className="preloader-bolt-svg">
            <circle cx="12" cy="12" r="12" fill="#ffb800" />
            <path d="M13.2 3 5.5 14h4.8l-1 7 7.7-11h-4.8l1-7Z" fill="#0a1226" />
          </svg>
        </div>
        <div className="preloader-text-wrap">
          <h2>امداد باتری چابهار</h2>
          <div className="preloader-bar">
            <div className="preloader-progress"></div>
          </div>
        </div>
      </div>
    </div>
  );
}
