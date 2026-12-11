import React, { useState, useEffect } from 'react';
import { Icon } from './ui';
import { cn } from '../lib/utils';
import { useStore } from '../lib/store';

export default function ScrollToTopBtn() {
  const { cartOpen } = useStore();
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      setShow(y > 380);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const goTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={goTop}
      aria-label="بازگشت به بالای صفحه"
      className={cn('scroll-top-fab', show && !cartOpen && 'visible')}
    >
      <Icon name="arrow-up" size={20} />
    </button>
  );
}
