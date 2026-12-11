import React, { useState, useEffect } from 'react';
import { Icon } from './ui';

export default function ScrollToTopBtn() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setShow(window.scrollY > 300);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  if (!show) return null;

  return (
    <button
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      style={{
        position: 'fixed',
        bottom: 'calc(84px + env(safe-area-inset-bottom))',
        right: '16px',
        zIndex: 90,
        width: '45px',
        height: '45px',
        borderRadius: '50%',
        background: 'var(--brand)',
        color: '#0a1226',
        border: 'none',
        boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer'
      }}
      aria-label="بازگشت به بالا"
    >
      <Icon name="arrow-up" size={24} />
    </button>
  );
}
