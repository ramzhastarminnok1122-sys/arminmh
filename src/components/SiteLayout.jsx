import React, { useEffect, useState } from 'react';
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Icon, Logo, Btn } from './ui';
import { toFa, cn } from '../lib/utils';
import Chatbot from './Chatbot';
import TourGuide from './TourGuide';

const NAV = [
  { to: '/', label: 'خانه' },
  { to: '/services', label: 'خدمات' },
  { to: '/batteries', label: 'فروشگاه باتری' },
  { to: '/offers', label: 'طرح‌های ویژه' },
  { to: '/areas', label: 'مناطق تحت پوشش' },
  { to: '/about', label: 'درباره ما' },
  { to: '/faq', label: 'سوالات متداول' },
  { to: '/contact', label: 'تماس با ما' }
];

const MOBILE_NAV = [
  { to: '/', label: 'خانه', icon: 'home' },
  { to: '/batteries', label: 'فروشگاه', icon: 'battery' },
  { to: '/emergency', label: '', icon: 'bolt', em: true },
  { to: '/track', label: 'پیگیری', icon: 'pin' },
  { to: '/account', label: 'حساب من', icon: 'user' }
];

/* دکمهٔ شناور هوشمند موبایل — پشتیبان هوشمند، راهنمای صوتی، تماس، پیگیری، منو */
function SpeedDial({ phone, onMenu }) {
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  const iconSrc = state.settings?.speedDialIcon || '/assets/speed-dial-icon.png';
  const items = [
    { icon: 'sparkle', label: 'پشتیبان هوشمند', action: () => window.dispatchEvent(new CustomEvent('open-chatbot')), cls: 'sd-amber' },
    { icon: 'headset', label: 'راهنمای صوتی سایت', action: () => window.dispatchEvent(new CustomEvent('open-tour')), cls: 'sd-blue' },
    { icon: 'phone', label: 'تماس فوری با امداد', href: `tel:${(phone || '').replace(/\s/g, '')}`, cls: 'sd-green' },
    { icon: 'pin', label: 'پیگیری درخواست', to: '/track', cls: 'sd-blue' },
    { icon: 'menu', label: 'فهرست کامل سایت', action: onMenu, cls: 'sd-navy' }
  ];
  return (
    <div className={cn('speed-dial', open && 'open')}>
      {open && <div className="sd-ov" onClick={() => setOpen(false)} />}
      <div className="sd-items">
        {items.map((it, i) => (
          <span key={i} className="sd-item" style={{ transitionDelay: open ? `${i * 45}ms` : '0ms' }}>
            <span className="sd-lbl">{it.label}</span>
            {it.href
              ? <a className={cn('sd-btn', it.cls)} href={it.href} onClick={() => setOpen(false)} aria-label={it.label}><Icon name={it.icon} size={20} /></a>
              : it.to
                ? <Link className={cn('sd-btn', it.cls)} to={it.to} onClick={() => setOpen(false)} aria-label={it.label}><Icon name={it.icon} size={20} /></Link>
                : <button type="button" className={cn('sd-btn', it.cls)} onClick={() => { setOpen(false); if (it.action) it.action(); }} aria-label={it.label}><Icon name={it.icon} size={20} /></button>}
          </span>
        ))}
      </div>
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
  const { state } = useStore();
  const s = state.settings;
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);

  // سوایپ موبایل: از لبهٔ راست = باز شدن منو، به راست = بستن
  useEffect(() => {
    let sx = 0, sy = 0, t0 = 0;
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
      {s.status !== 'active' && (
        <div className={cn('status-banner', s.status)} role="alert">
          <div className="container">
            <Icon name={s.status === 'offline' ? 'alert' : 'info'} size={15} /> {s.statusMessage}
          </div>
        </div>
      )}

      <header className="site-header">
        <div className="container header-in">
          <Link to="/" aria-label={s.brandName}><Logo brand={s} /></Link>
          <nav className="main-nav" aria-label="ناوبری اصلی">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'}>{n.label}</NavLink>)}
          </nav>
          <div className="header-cta">
            <a className="phone-chip" href={`tel:${s.emergencyPhone.replace(/\s/g, '')}`} title="تماس مستقیم با امداد">
              <Icon name="phone" size={16} />{toFa(s.emergencyPhone)}
            </a>
            <Link to="/tech/login" className="tech-entry-link" title="ورود امدادگران"><Icon name="truck" size={15} /> ورود امدادگر</Link>
            <AccountBtn />
            <Btn to="/emergency" variant="red" icon="bolt" size="sm">درخواست امداد</Btn>
            <button type="button" className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="منو">
              <Icon name="menu" size={24} />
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
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'}>{n.label}</NavLink>)}
          <NavLink to="/track"><Icon name="pin" size={17} /> پیگیری درخواست</NavLink>
          <NavLink to="/account"><Icon name="user" size={17} /> حساب کاربری</NavLink>
          <button
            type="button"
            onClick={() => { setOpen(false); window.dispatchEvent(new CustomEvent('open-tour')); }}
            style={{ background: 'rgba(30,107,255,.12)', border: '1px solid rgba(30,107,255,.28)', color: 'var(--brand)', borderRadius: 12, padding: '10px 14px', fontFamily: 'inherit', fontWeight: 800, cursor: 'pointer', textAlign: 'right', marginTop: 8 }}
          >
            🔊 پخش راهنمای صوتی سایت
          </button>
          <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 18 }}>
            <a className="phone-chip" style={{ justifyContent: 'center' }} href={`tel:${s.emergencyPhone.replace(/\s/g, '')}`}>
              <Icon name="phone" size={16} />{toFa(s.emergencyPhone)}
            </a>
            <Btn to="/emergency" variant="red" icon="bolt">درخواست امداد فوری</Btn>
            <div style={{ display: 'flex', gap: 8, opacity: 0.85 }}>
              <Link to="/tech/login" className="btn btn-outline-light btn-sm" style={{ flex: 1, justifyContent: 'center', fontSize: '.72rem' }}>ورود امدادگر</Link>
              <Link to="/owner" className="btn btn-outline-light btn-sm" style={{ flex: 1, justifyContent: 'center', fontSize: '.72rem' }}>پنل مدیر</Link>
              <Link to="/admin/login" className="btn btn-outline-light btn-sm" style={{ flex: 1, justifyContent: 'center', fontSize: '.72rem' }}>پنل ادمین</Link>
            </div>
          </div>
        </div>
      </div>

      <main>
        <div className="route-anim" key={loc.pathname}>
          <Outlet />
        </div>
      </main>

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

      {/* دکمه شناور چندکاره موبایل */}
      <SpeedDial phone={s.emergencyPhone} onMenu={() => setOpen(true)} />

      {/* پشتیبان هوشمند + راهنمای صوتی */}
      <Chatbot />
      <TourGuide />
    </div>
  );
}

export const CUST_KEY = 'chb_customer';

export function useCustomer() {
  const [cust, setCust] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CUST_KEY)) || null; } catch { return null; }
  });
  useEffect(() => {
    const handle = () => {
      try { setCust(JSON.parse(localStorage.getItem(CUST_KEY)) || null); } catch { setCust(null); }
    };
    window.addEventListener('storage', handle);
    window.addEventListener('customer_changed', handle);
    return () => {
      window.removeEventListener('storage', handle);
      window.removeEventListener('customer_changed', handle);
    };
  }, []);
  return [cust, setCust];
}

function AccountBtn() {
  const [cust] = useCustomer();
  if (cust) {
    return (
      <Link to="/account" className="acct-btn on" title="حساب کاربری من">
        <Icon name="user" size={18} /><span className="acct-name">{cust.name.split(' ')[0]}</span>
      </Link>
    );
  }
  return (
    <Link to="/auth" className="acct-btn">
      <Icon name="user" size={18} /><span className="acct-name">ورود | ثبت‌نام</span>
    </Link>
  );
}

function Footer() {
  const { state } = useStore();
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
              <a href={`https://wa.me/98${(s.whatsapp || '').replace(/\D/g, '').replace(/^0/, '')}`} target="_blank" rel="noreferrer" aria-label="واتساپ"><Icon name="whatsapp" size={19} /></a>
              <a href={`tel:${(s.officePhone || '').replace(/\s/g, '')}`} aria-label="تلفن دفتر"><Icon name="phone" size={19} /></a>
            </div>
          </div>
          <div>
            <h4>دسترسی سریع</h4>
            <div className="footer-links">
              <Link to="/emergency">درخواست امداد فوری</Link>
              <Link to="/track">پیگیری درخواست</Link>
              <Link to="/batteries">فروشگاه و لیست قیمت باتری</Link>
              <Link to="/offers">طرح‌های ویژه و نصب رایگان</Link>
              <Link to="/gallery">گالری تصاویر</Link>
              <Link to="/reviews">نظرات مشتریان</Link>
              <Link to="/account">حساب کاربری</Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-tour'))}
                style={{ background: 'none', border: 'none', color: '#93c5fd', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit', padding: 0, textAlign: 'right' }}
              >
                🔊 راهنمای صوتی سایت
              </button>
              <Link to="/tech/login">ورود امدادگر</Link>
              <Link to="/owner">پنل مدیر</Link>
              <Link to="/admin/login">ورود مدیر</Link>
            </div>
          </div>
          <div>
            <h4>خدمات پرطرفدار</h4>
            <div className="footer-links">
              {svcs.map((x) => <Link key={x.id} to="/services">{x.title}</Link>)}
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
          <h4>مجوزها و نمادها</h4>
          <div
            className="enamad-symbol"
            dangerouslySetInnerHTML={{
              __html: `<a referrerpolicy='origin' target='_blank' href='https://trustseal.enamad.ir/?id=8560450&Code=GFZWngMPan65FVht1pkZ8nHYxGC85Cd2'><img referrerpolicy='origin' src='https://trustseal.enamad.ir/logo.aspx?id=8560450&Code=GFZWngMPan65FVht1pkZ8nHYxGC85Cd2' alt='اینماد' style='cursor:pointer' code='GFZWngMPan65FVht1pkZ8nHYxGC85Cd2'></a>`
            }}
          />
        </div>
        <div className="footer-bottom">
          <span>© تمامی حقوق متعلق به «{s.brandName}» است.</span>
          <span>ارسال و نصب رایگان در چابهار و حومه • باتری سنگین تا شعاع ۱۵۰ کیلومتری</span>
        </div>
      </div>
    </footer>
  );
}
