import React, { useEffect, useState } from 'react';
import { Icon } from './ui';

const SESSION_PRELOAD_KEY = 'chb_preloaded_v1';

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
      setTimeout(() => setPhase('done'), 380);
    };

    // صبر کوتاه برای فونت و تصویر اولیه — حداکثر ۸۵۰ میلی‌ثانیه تا سرعت ورود فوق‌العاده بالا بماند
    const maxTimer = setTimeout(complete, 850);
    const minTimer = setTimeout(() => {
      if (document.readyState === 'complete') complete();
      else window.addEventListener('load', complete, { once: true });
    }, 520);

    return () => {
      clearTimeout(maxTimer);
      clearTimeout(minTimer);
      window.removeEventListener('load', complete);
    };
  }, [phase]);

  if (phase === 'done') return null;

  return (
    <div className={`preloader-screen ${phase === 'fading' ? 'fade-out' : ''}`} aria-hidden="true">
      <div className="preloader-core">
        <div className="preloader-bolt-ring">
          <span className="preloader-bolt">
            <Icon name="bolt" size={30} />
          </span>
        </div>
        <strong className="preloader-title">امداد باتری ایرانیان</strong>
        <span className="preloader-sub">چابهار • کنارک • مرز ریمدان</span>
        <div className="preloader-battery-bar">
          <i />
        </div>
      </div>
    </div>
  );
}
