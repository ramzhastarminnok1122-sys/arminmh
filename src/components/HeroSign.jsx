import React from 'react';
import { cn, telHref } from '../lib/utils';

export const DEFAULT_DESK = '/assets/images/hero-sign-desktop.webp?v=18.7.5';
export const DEFAULT_MOB = '/assets/images/hero-sign-mobile.webp?v=18.7.3';
const PRINTED_PHONE = '09378330096';

// Both photos already carry the right number. Only replace the digits for a
// different hotline, using the perspective of that particular phone field.
function SignContact({ phone, layout }) {
  const href = telHref(phone);
  const number = href.slice(4);
  const desk = layout === 'desktop';
  return (
    <a className={`sign-call sign-call-${layout}`} href={href} dir="ltr" aria-label={`تماس فوری با امداد ${number}`}>
      {number !== PRINTED_PHONE && (
        <svg aria-hidden="true" viewBox={desk ? '0 0 240 112' : '0 0 244 88'} preserveAspectRatio="none">
          <g transform={desk ? 'translate(62 29) skewY(6.25) scale(.975 1.13)' : 'translate(61 23) skewY(2.8)'}>
            <rect width="181" height="39" fill="#efbc02" />
            <text x="90.5" y="33" fontSize="38" fontWeight="900" textAnchor="middle" fill="#070b12"
              textLength="174" lengthAdjust="spacingAndGlyphs">{number}</text>
          </g>
        </svg>
      )}
    </a>
  );
}

export default function HeroSign({ hero, phone, preview }) {
  const desktop = hero.bgDesktop || DEFAULT_DESK;
  const mobile = hero.bgMobile || DEFAULT_MOB;
  const useMobile = preview === 'mobile';
  const alt = preview ? (useMobile ? 'پیش‌نمایش موبایل' : 'پیش‌نمایش دسکتاپ')
    : 'تابلوی امداد باتری چابهار؛ خدمات شبانه‌روزی، ارسال و نصب رایگان باتری سبک و سنگین با گارانتی معتبر';
  return (
    <div className={cn('hero-sign', preview ? `sign-preview-${preview}` : 'sign-live')}>
      <picture>
        {!preview && <source media="(max-width: 900px)" srcSet={mobile} width="1080" height="608" />}
        <img src={useMobile ? mobile : desktop} alt={alt} fetchpriority="high"
          width={useMobile ? 1080 : 1920} height={useMobile ? 608 : 1200} />
      </picture>
      {hero.overlayOpacity > 0 && <span className="sign-veil" aria-hidden="true" style={{ backgroundColor: hero.overlayColor, opacity: hero.overlayOpacity / 100 }} />}
      {!useMobile && desktop === DEFAULT_DESK && <SignContact layout="desktop" phone={phone} />}
      {preview !== 'desktop' && mobile === DEFAULT_MOB && <SignContact layout="mobile" phone={phone} />}
    </div>
  );
}
