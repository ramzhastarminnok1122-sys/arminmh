import React, { useEffect, useState } from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Icon, Logo, Btn } from './ui';
import { toFa, cn, telHref, waHref } from '../lib/utils';
import Chatbot from './Chatbot';
import { InstallApp, InstallButton } from './InstallApp';
import { customerApp } from '../lib/mode';
import VpnBanner from './VpnBanner';
import CartDrawer from './CartDrawer';
import ScrollToTopBtn from './ScrollToTopBtn';
import TourGuide from './TourGuide';

const NAV = [
  { to: '/', label: 'خانه' },
  { to: '/batteries', label: 'فروشگاه باتری' },
  { to: '/services', label: 'خدمات' },
  { to: '/offers', label: 'مزایای خرید' },
  { to: '/areas', label: 'مناطق پوشش' },
  { to: '/reviews', label: 'نظرات' },
  { to: '/contact', label: 'تماس با ما' }
];

const ALL_DRAWER_LINKS = [
  { to: '/', label: 'خانه' },
  { to: '/batteries', label: 'فروشگاه و لیست قیمت باتری' },
  { to: '/services', label: 'خدمات تخصصی در محل' },
  { to: '/offers', label: 'مزایای خرید و خدمات رایگان' },
  { to: '/areas', label: 'مناطق تحت پوشش (چابهار و ریمدان)' },
  { to: '/reviews', label: 'نظرات مشتریان و ثبت دیدگاه' },
  { to: '/gallery', label: 'گالری تصاویر واقعی' },
  { to: '/faq', label: 'سوالات متداول' },
  { to: '/about', label: 'درباره ما' },
  { to: '/contact', label: 'پشتیبانی و تماس با ما' },
  { to: '/terms', label: 'قوانین و مقررات حقوقی' }
];

const MOBILE_NAV = [
  { to: '/', label: 'خانه', icon: 'home' },
  { to: '/batteries', label: 'فروشگاه', icon: 'battery' },
  { to: '/emergency', label: '', icon: 'bolt', em: true },
  { to: '/track', label: 'پیگیری', icon: 'pin' },
  { to: '/account', label: 'حساب من', icon: 'user' }
];

/* دکمهٔ شناور دایره‌ای موبایل — پشتیبان هوشمند، صندوق باتری، تماس، فهرست */
function SpeedDial({ phone, onMenu }) {
  const { state, setCartOpen, cartCount } = useStore();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    document.body.classList.toggle('speeddial-is-open', open);
    return () => document.body.classList.remove('speeddial-is-open');
  }, [open]);

  const iconSrc = state.settings?.speedDialIcon || '/assets/images/speed-dial-icon.png';
  const items = [
    { icon: 'sparkle', label: 'پشتیبان هوشمند آنلاین', action: () => window.dispatchEvent(new CustomEvent('open-chatbot')), cls: 'sd-amber' },
    { icon: 'box', label: `صندوق باتری${cartCount > 0 ? ` (${toFa(cartCount)})` : ''}`, action: () => setCartOpen(true), cls: 'sd-blue' },
    { icon: 'globe', label: 'راهنمای گام‌به‌گام سامانه', action: () => window.dispatchEvent(new CustomEvent('open-tour')), cls: 'sd-blue' },
    { icon: 'phone', label: 'تماس فوری با امداد', href: telHref(phone), cls: 'sd-green' },
    { icon: 'menu', label: 'فهرست کامل بخش‌ها', action: onMenu, cls: 'sd-navy' }
  ];
  return (
    <div className={cn('speed-dial', open && 'open')}>
      {open && <div className="sd-ov" onClick={() => setOpen(false)} />}
      {open && (
        <div className="sd-items">
          {items.map((it, i) => (
            <span key={i} className="sd-item" style={{ transitionDelay: `${i * 28}ms` }}>
              <span className="sd-lbl">{it.label}</span>
              {it.href
                ? <a className={cn('sd-btn', it.cls)} href={it.href} onClick={() => setOpen(false)} aria-label={it.label}><Icon name={it.icon} size={20} /></a>
                : <button type="button" className={cn('sd-btn', it.cls)} onClick={() => { setOpen(false); if (it.action) it.action(); }} aria-label={it.label}><Icon name={it.icon} size={20} /></button>}
            </span>
          ))}
        </div>
      )}
      <button type="button" className={cn('sd-main', open && 'open')} onClick={() => setOpen(!open)} aria-label="دسترسی سریع" aria-expanded={open}>
        {open ? (
          <Icon name="x" size={24} />
        ) : (
          <img src={iconSrc} style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover' }} alt="امداد باتری" />
        )}
      </button>
    </div>
  );
}

export default function SiteLayout() {
  const navigate = useNavigate();
  const { state, cartCount, setCartOpen } = useStore();
  const s = state.settings;
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);

  useEffect(() => {
    const brandTitle = s.brandName || 'امداد باتری ایرانیان';
    document.title = `${brandTitle} | شبانه‌روزی، ارسال و نصب رایگان در محل`;
  }, [s.brandName, loc.pathname]);

  useEffect(() => {
    let sx = 0, sy = 0, t0 = Date.now();
    const start = (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; t0 = Date.now(); };
    const end = (e) => {
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = Math.abs(t.clientY - sy);
      if (Date.now() - t0 > 600 || dy > 70) return;
      if (dx < -55 && sx > window.innerWidth - 45) setOpen(true);
      if (dx > 75) setOpen((o) => (o ? false : o));
    };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchend', end, { passive: true });
    return () => { document.removeEventListener('touchstart', start); document.removeEventListener('touchend', end); };
  }, []);

  return (
    <div className="site-root">
      {!customerApp && <><InstallApp /><VpnBanner /></>}

      {s.status !== 'active' && (
        <div className={cn('status-banner', s.status)} role="alert">
          <div className="container">
            <Icon name={s.status === 'offline' ? 'alert' : 'info'} size={15} /> {s.statusMessage}
          </div>
        </div>
      )}

      <header className="site-header">
        <div className="container header-in">
          <Link to="/" className="header-logo-link" aria-label={s.brandName}><Logo brand={s} /></Link>
          <nav className="main-nav" aria-label="ناوبری اصلی">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'}>{n.label}</NavLink>)}
          </nav>
          <div className="header-cta">
            <a className="phone-chip" href={telHref(s.emergencyPhone)} title="تماس مستقیم با امداد">
              <Icon name="phone" size={15} /><span>{toFa(s.emergencyPhone)}</span>
            </a>

            <button
              type="button"
              className="cart-header-btn"
              onClick={() => setCartOpen(true)}
              aria-label="صندوق باتری"
              title="صندوق باتری (سفارش یک یا چند باتری)"
            >
              <Icon name="box" size={18} />
              <span className="cart-btn-label">صندوق باتری</span>
              {cartCount > 0 && <i className="cart-count-badge">{toFa(cartCount)}</i>}
            </button>

            {customerApp && loc.pathname !== '/' ? (
              <button type="button" className="icon-btn app-back" aria-label="بازگشت" onClick={()=>{
                if (window.history.state?.idx > 0) navigate(-1);
                else navigate('/',{replace:true});
              }}><Icon name="chevron" size={20} /></button>
            ) : <AccountBtn />}
            
            {!customerApp && <Link to="/tech" className="tech-entry-link" title="ورود تکنسین / همکاران" aria-label="ورود تکنسین / همکاران">
              <Icon name="wrench" size={17} />
            </Link>}
            <Btn to="/emergency" variant="red" icon="bolt" size="sm" className="header-em-btn">درخواست امداد</Btn>

            <button type="button" className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="فهرست">
              <Icon name="menu" size={23} />
            </button>
          </div>
        </div>
      </header>

      <div className={cn('drawer', open && 'open')}>
        <div className="drawer-ov" onClick={() => setOpen(false)} />
        <div className="drawer-panel">
          <div className="drawer-head">
            <Logo small brand={s} />
            <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="بستن"><Icon name="x" size={20} /></button>
          </div>
          <InstallButton className="btn btn-yellow" onShow={()=>setOpen(false)} />
          {ALL_DRAWER_LINKS.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} onClick={() => setOpen(false)}>
              {n.label}
            </NavLink>
          ))}
          <NavLink to="/track" onClick={() => setOpen(false)}><Icon name="pin" size={17} /> پیگیری وضعیت امداد</NavLink>
          <NavLink to="/account" onClick={() => setOpen(false)}><Icon name="user" size={17} /> حساب کاربری و گاراژ من</NavLink>
          <button
            type="button"
            onClick={() => { setOpen(false); setCartOpen(true); }}
            className="drawer-action-btn"
          >
            🧰 صندوق باتری {cartCount > 0 ? `(${toFa(cartCount)} عدد)` : ''}
          </button>
          <button
            type="button"
            onClick={() => { setOpen(false); window.dispatchEvent(new CustomEvent('open-tour')); }}
            className="drawer-action-btn tour"
          >
            🧭 راهنمای گام‌به‌گام سامانه
          </button>
          <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 18 }}>
            <a className="phone-chip" style={{ justifyContent: 'center', display: 'inline-flex' }} href={telHref(s.emergencyPhone)}>
              <Icon name="phone" size={16} />{toFa(s.emergencyPhone)}
            </a>
            <Btn to="/emergency" variant="red" icon="bolt" onClick={() => setOpen(false)}>درخواست امداد فوری</Btn>
            {!customerApp && <div style={{ display: 'flex', gap: 8 }}>
              <Link to="/tech/login" onClick={() => setOpen(false)} className="btn btn-outline-light btn-sm" style={{ flex: 1, justifyContent: 'center', fontSize: '.74rem' }}>ورود امدادگر</Link>
              <Link to="/owner" onClick={() => setOpen(false)} className="btn btn-outline-light btn-sm" style={{ flex: 1, justifyContent: 'center', fontSize: '.74rem' }}>پنل مدیر</Link>
              <Link to="/admin/login" onClick={() => setOpen(false)} className="btn btn-outline-light btn-sm" style={{ flex: 1, justifyContent: 'center', fontSize: '.74rem' }}>پنل ادمین</Link>
            </div>}
          </div>
        </div>
      </div>

      <main>
        <div className="route-anim" key={loc.pathname}>
          <Outlet />
        </div>
      </main>

      {/* پل انتقالی نرم و موج‌دار گرگ‌ومیش به فوتر — بدون هیچ برش تیز سیاه */}
      <div className="footer-aurora-bridge" aria-hidden="true">
        <div className="footer-mist-fade" />
        <svg className="footer-waves-svg" viewBox="0 0 1440 150" preserveAspectRatio="none">
          <path
            className="fw-layer-1"
            d="M0,48 C280,128 560,4 880,68 C1140,120 1320,42 1440,64 L1440,150 L0,150 Z"
          />
          <path
            className="fw-layer-2"
            d="M0,84 C260,24 620,136 960,74 C1180,34 1340,86 1440,72 L1440,150 L0,150 Z"
          />
          <path
            className="fw-gold-crest"
            d="M0,84 C260,24 620,136 960,74 C1180,34 1340,86 1440,72"
            fill="none"
          />
          <path
            className="fw-layer-3"
            d="M0,112 C340,72 680,142 1060,98 C1250,76 1370,104 1440,96 L1440,150 L0,150 Z"
          />
        </svg>
      </div>

      <Footer />

      <nav className="bottom-nav" aria-label="ناوبری موبایل">
        <div className="container bottom-nav-in">
          {MOBILE_NAV.map((n) =>
            n.em ? (
              <div key="em" className="bn-item bn-em">
                <Link to="/emergency" className="bn-em-btn" aria-label="درخواست امداد فوری"><Icon name="bolt" size={26} /></Link>
              </div>
            ) : (
              <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cn('bn-item', isActive && 'active')}>
                <Icon name={n.icon} size={21} /><span>{n.label}</span>
              </NavLink>
            )
          )}
        </div>
      </nav>

      {/* منوی دایره‌ای شناور موبایل */}
      <SpeedDial phone={s.emergencyPhone} onMenu={() => setOpen(true)} />

      {/* صندوق باتری، پشتیبان هوشمند، راهنمای ۱۲ مرحله‌ای و دکمه بازگشت به بالا */}
      <CartDrawer />
      <Chatbot />
      <TourGuide />
      <ScrollToTopBtn />
    </div>
  );
}

export function useCustomer() {
  return [useStore().customer];
}

function AccountBtn() {
  const [cust] = useCustomer();
  if (cust) {
    return (
      <Link to="/account" className="acct-btn on" aria-label="حساب کاربری من" title="حساب کاربری من">
        <Icon name="user" size={17} /><span className="acct-name">{cust.name.split(' ')[0]}</span>
      </Link>
    );
  }
  return (
    <Link to="/auth" className="acct-btn" aria-label="ورود یا عضویت">
      <Icon name="user" size={17} /><span className="acct-name">ورود | عضویت</span>
    </Link>
  );
}

function Footer() {
  const { state, setCartOpen } = useStore();
  const s = state.settings;
  const svcs = (state.services || []).filter((x) => x.active).slice(0, 5);
  const digits = (num) => toFa(num);
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-in">
          <div>
            <Logo brand={s} />
            <p className="footer-about">{s.aboutShort}</p>
            <div className="socials">
              <a href={`https://instagram.com/${(s.instagram || '').replace(/^@/, '')}`} target="_blank" rel="noreferrer" aria-label="اینستاگرام"><Icon name="instagram" size={19} /></a>
              <a href={`https://t.me/${(s.telegram || '').replace(/^@/, '')}`} target="_blank" rel="noreferrer" aria-label="تلگرام"><Icon name="telegram" size={19} /></a>
              <a href={waHref(s.whatsapp)} target="_blank" rel="noreferrer" aria-label="واتساپ"><Icon name="whatsapp" size={19} /></a>
              <a href={telHref(s.officePhone)} aria-label="تلفن دفتر"><Icon name="phone" size={19} /></a>
            </div>
          </div>
          <div>
            <h4>دسترسی سریع</h4>
            <div className="footer-links">
              <Link to="/emergency">درخواست امداد فوری</Link>
              <Link to="/track">پیگیری درخواست</Link>
              <Link to="/batteries">فروشگاه و لیست قیمت باتری</Link>
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="footer-action-link"
              >
                🧰 صندوق باتری
              </button>
              <Link to="/offers">مزایای خرید و نصب رایگان</Link>
              <Link to="/reviews">نظرات مشتریان</Link>
              <Link to="/account">حساب کاربری و گاراژ من</Link>
              <InstallButton className="footer-action-link highlight" />
              <Link to="/terms">قوانین و مقررات حقوقی</Link>
              <Link to="/faq">سوالات متداول</Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-tour'))}
                className="footer-action-link highlight"
              >
                🧭 راهنمای گام‌به‌گام سامانه
              </button>
            </div>
          </div>
          <div>
            <h4>خدمات پرطرفدار</h4>
            <div className="footer-links">
              {svcs.map((x) => <Link key={x.id} to="/services">{x.title}</Link>)}
              {!customerApp && <>
              <Link to="/tech/login" style={{ marginTop: 8, opacity: 0.78 }}>ورود امدادگر</Link>
              <Link to="/owner" style={{ opacity: 0.78 }}>پنل مدیر</Link>
              <Link to="/admin/login" style={{ opacity: 0.78 }}>ورود مدیریت</Link>
              </>}
            </div>
          </div>
          <div>
            <h4>تماس با ما</h4>
            <ul className="footer-contact">
              <li><Icon name="phone" size={16} /><span>خط امداد شبانه‌روزی: <b style={{ direction: 'ltr', display: 'inline-block' }}>{digits(s.emergencyPhone)}</b></span></li>
              <li><Icon name="headset" size={16} /><span>تماس مستقیم: <b style={{ direction: 'ltr', display: 'inline-block' }}>{digits(s.officePhone)}</b></span></li>
              <li><Icon name="pin" size={16} /><span>{s.address}</span></li>
              <li><Icon name="clock" size={16} /><span>{s.hours}</span></li>
            </ul>
          </div>
        </div>

        <div className="enamad-box">
          <h4>مجوزها و نماد اعتماد</h4>
          <div
            className="enamad-symbol"
            dangerouslySetInnerHTML={{
              __html: `<a referrerpolicy='origin' target='_blank' href='https://trustseal.enamad.ir/?id=8560450&Code=GFZWngMPan65FVht1pkZ8nHYxGC85Cd2'><img referrerpolicy='origin' src='https://trustseal.enamad.ir/logo.aspx?id=8560450&Code=GFZWngMPan65FVht1pkZ8nHYxGC85Cd2' alt='اینماد' style='cursor:pointer' code='GFZWngMPan65FVht1pkZ8nHYxGC85Cd2'></a>`
            }}
          />
        </div>
        {s.creatorCreditEnabled !== false && String(s.creatorName || '').trim() && (
          <div className="footer-creator-bar">
            <span className="footer-creator-pill">
              <Icon name="sparkle" size={15} />
              <span>{s.creatorPrefix || 'ساخته شده توسط'}</span>
              <b>{s.creatorName}</b>
            </span>
          </div>
        )}

        <div className="footer-bottom">
          <span>© تمامی حقوق مادی و معنوی متعلق به «{s.brandName || 'امداد باتری ایرانیان'}» بوده و تحت حفاظت قوانین جرایم رایانه‌ای است.</span>
          <span>ارسال، نصب و تست دینام رایگان در چابهار و مرز ریمدان</span>
        </div>
      </div>
    </footer>
  );
}
