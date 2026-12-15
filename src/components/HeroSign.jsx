import React from 'react';
import { cn, telHref } from '../lib/utils';

export const DEFAULT_DESK = '/assets/images/hero-sign-desktop.webp?v=18.7.2';
export const DEFAULT_MOB = '/assets/images/hero-sign-mobile.webp?v=18.7.2';

// The downloadable posters include the printed number. On the site, the same
// space is a real call link that follows later changes to the emergency line.
function CallLink({ phone, layout }) {
  const href = telHref(phone);
  const number = href.slice(4);
  return (
    <a className={`sign-call sign-call-${layout}`} href={href} dir="ltr" aria-label={`تماس فوری با امداد ${number}`}>
      <svg viewBox="0 0 380 80" preserveAspectRatio="none" aria-hidden="true">
        <rect width="380" height="80" fill="#ffca27" />
        <text x="190" y="59" textAnchor="middle" fontWeight="900" fontSize="56" fill="#071a39"
          textLength="364" lengthAdjust="spacingAndGlyphs">{number}</text>
      </svg>
    </a>
  );
}

export default function HeroSign({ hero, phone, preview }) {
  const desktop = hero.bgDesktop || DEFAULT_DESK;
  const mobile = hero.bgMobile || DEFAULT_MOB;
  const useMobile = preview === 'mobile';
  const alt = preview ? (useMobile ? 'پیش‌نمایش موبایل' : 'پیش‌نمایش دسکتاپ') : 'امداد باتری ایرانیان در چابهار، کنارک و مرز ریمدان؛ خدمات شبانه‌روزی، ارسال و نصب رایگان';
  return (
    <div className={cn('hero-sign', preview ? `sign-preview-${preview}` : 'sign-live')}>
      <picture style={hero.overlayBlur ? { filter: `blur(${hero.overlayBlur}px)` } : undefined}>
        {!preview && <source media="(max-width: 640px)" srcSet={mobile} width="1080" height="1440" />}
        <img src={useMobile ? mobile : desktop} alt={alt} fetchpriority="high"
          width={useMobile ? 1080 : 1920} height={useMobile ? 1440 : 840} />
      </picture>
      {!useMobile && desktop === DEFAULT_DESK && <CallLink layout="desktop" phone={phone} />}
      {preview !== 'desktop' && mobile === DEFAULT_MOB && <CallLink layout="mobile" phone={phone} />}
      <span className="sign-veil" aria-hidden="true" style={{ backgroundColor: hero.overlayColor, opacity: (hero.overlayOpacity ?? 0) / 100 }} />
    </div>
  );
}
