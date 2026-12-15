import React from 'react';
import { cn, telHref } from '../lib/utils';

export const DEFAULT_DESK = '/assets/images/hero-sign-desktop.webp?v=18.7.3';
export const DEFAULT_MOB = '/assets/images/hero-sign-mobile.webp?v=18.7.3';
const PRINTED_PHONE = '09378330096';
const services = 'خدمات شبانه‌روزی، ارسال و نصب رایگان';
const warranty = 'انواع باتری سبک و سنگین با گارانتی معتبر';

// The original board is landscape on both devices. Never paint over its digits
// unless the manager has actually changed the emergency line.
function SignContact({ phone, layout }) {
  const href = telHref(phone);
  const number = href.slice(4);
  return (
    <div className={`sign-contact sign-contact-${layout}`}>
      <span className="sign-caption" aria-hidden="true">{services}<br />{warranty}</span>
      <a className="sign-call" href={href} dir="ltr" aria-label={`تماس فوری با امداد ${number}`}>
        <span className="sign-hotspot" aria-hidden="true">
          {number !== PRINTED_PHONE && <svg viewBox="0 0 244 88" preserveAspectRatio="none">
            <g transform="translate(61 23) skewY(2.8)">
              <rect width="181" height="39" fill="#efbc02" />
              <text x="90.5" y="33" fontSize="38" fontWeight="900" textAnchor="middle" fill="#070b12"
                textLength="174" lengthAdjust="spacingAndGlyphs">{number}</text>
            </g>
          </svg>}
        </span>
        <bdi className="sign-digits">{number}</bdi>
      </a>
    </div>
  );
}

export default function HeroSign({ hero, phone, preview }) {
  const desktop = hero.bgDesktop || DEFAULT_DESK;
  const mobile = hero.bgMobile || DEFAULT_MOB;
  const useMobile = preview === 'mobile';
  const alt = preview ? (useMobile ? 'پیش‌نمایش موبایل' : 'پیش‌نمایش دسکتاپ') : `امداد باتری چابهار؛ ${services}؛ ${warranty}`;
  return (
    <div className={cn('hero-sign', preview ? `sign-preview-${preview}` : 'sign-live')}>
      <div className="sign-art">
        <picture style={hero.overlayBlur ? { filter: `blur(${hero.overlayBlur}px)` } : undefined}>
          {!preview && <source media="(max-width: 640px)" srcSet={mobile} width="1080" height="608" />}
          <img src={useMobile ? mobile : desktop} alt={alt} fetchpriority="high"
            width={useMobile ? 1080 : 1672} height={useMobile ? 608 : 941} />
        </picture>
        <span className="sign-veil" aria-hidden="true" style={{ backgroundColor: hero.overlayColor, opacity: (hero.overlayOpacity ?? 0) / 100 }} />
      </div>
      {!useMobile && desktop === DEFAULT_DESK && <SignContact layout="desktop" phone={phone} />}
      {preview !== 'desktop' && mobile === DEFAULT_MOB && <SignContact layout="mobile" phone={phone} />}
    </div>
  );
}
