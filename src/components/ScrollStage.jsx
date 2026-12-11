import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

const PATTERN_ZONES = [
  {
    id: 0,
    cls: 'pzone-blueprint',
    label: 'Swiss Blueprint Grid'
  },
  {
    id: 1,
    cls: 'pzone-topo',
    label: 'Coastal Topographic Contours'
  },
  {
    id: 2,
    cls: 'pzone-dotmatrix',
    label: 'Precision Dot Matrix'
  },
  {
    id: 3,
    cls: 'pzone-carbon',
    label: 'Architectural Slate Grid'
  }
];

export default function ScrollStage() {
  const [activeZone, setActiveZone] = useState(0);
  const { pathname } = useLocation();

  useEffect(() => {
    setActiveZone(0);
  }, [pathname]);

  useEffect(() => {
    let rafId = 0;

    const computeZone = () => {
      rafId = 0;
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);

      const markers = document.querySelectorAll('[data-bg-zone]');
      if (markers.length > 0) {
        const probeY = window.innerHeight * 0.44;
        let chosen = 0;
        for (let i = 0; i < markers.length; i++) {
          const rect = markers[i].getBoundingClientRect();
          if (rect.top <= probeY) {
            const z = Number(markers[i].getAttribute('data-bg-zone')) || 0;
            chosen = Math.max(0, Math.min(3, z));
          }
        }
        setActiveZone((prev) => (prev === chosen ? prev : chosen));
        return;
      }

      const ratio = Math.max(0, Math.min(0.999, scrollTop / maxScroll));
      const idx = Math.min(3, Math.floor(ratio * 4));
      setActiveZone((prev) => (prev === idx ? prev : idx));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(computeZone);
      }
    };

    computeZone();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [pathname]);

  return (
    <div className="scroll-stage" aria-hidden="true" data-active-zone={activeZone}>
      {PATTERN_ZONES.map((z) => (
        <div
          key={z.id}
          className={`scroll-stage-layer ${z.cls}${activeZone === z.id ? ' is-active' : ''}`}
        />
      ))}
      <div className="scroll-stage-rails" />
    </div>
  );
}
