import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const STEPS = [
  { target: null, title: 'خوش آمدید! ⚡', content: 'به سامانه هوشمند امداد باتری چابهار خوش آمدید. در اینجا تمام خدمات اعزام و فروش به صورت مکانیزه انجام می‌شود.' },
  { target: '.header-em-btn', title: 'درخواست فوری امداد', content: 'با یک کلیک، موقعیت شما روی نقشه واقعی ثبت شده و نزدیک‌ترین تکنسین اعزام می‌شود.' },
  { target: '.cart-header-btn', title: 'صندوق باتری', content: 'باتری‌های دلخواه خود را به صندوق اضافه کنید تا همه با هم با ارسال و نصب رایگان تحویل شوند.' },
  { target: '.acct-btn', title: 'حساب کاربری', content: 'وضعیت سفارشات، فاکتورها و گارانتی‌های خود را به راحتی از اینجا مدیریت کنید.' },
  { target: '.sd-main', title: 'دسترسی سریع (موبایل)', content: 'از طریق این دکمه شناور همیشه به پشتیبان هوشمند، صندوق باتری و میانبرها دسترسی دارید.'}
];

export default function NativeTour() {
  const [run, setRun] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [pos, setPos] = useState(null);
  const loc = useLocation();

  useEffect(() => {
    const handleOpen = () => { setStepIdx(0); setRun(true); };
    window.addEventListener('open-tour', handleOpen);
    const seen = localStorage.getItem('chb_native_tour');
    if (!seen && loc.pathname === '/') {
      const t = setTimeout(() => setRun(true), 3500);
      return () => { clearTimeout(t); window.removeEventListener('open-tour', handleOpen); };
    }
    return () => window.removeEventListener('open-tour', handleOpen);
  }, [loc.pathname]);

  useEffect(() => {
    if (!run) return;
    const step = STEPS[stepIdx];
    if (!step.target) { setPos(null); return; }
    
    const el = document.querySelector(step.target);
    if (!el || window.getComputedStyle(el).display === 'none') {
      if (stepIdx < STEPS.length - 1) setStepIdx(stepIdx + 1);
      else close();
      return;
    }
    
    const rect = el.getBoundingClientRect();
    setPos({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
    
    if (rect.top < 0 || rect.bottom > window.innerHeight) {
       window.scrollTo({ top: window.scrollY + rect.top - 100, behavior: 'smooth' });
    }
  }, [run, stepIdx]);

  const close = () => {
    setRun(false);
    localStorage.setItem('chb_native_tour', 'true');
  };

  if (!run) return null;
  const step = STEPS[stepIdx];

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 999999, pointerEvents: 'auto', overflow: 'hidden' }}>
      {/* Spotlight cutout mask (using box-shadow) - No blur to avoid lag/visual bugs */}
      <div 
        onClick={close}
        style={{
          position: 'absolute',
          top: pos ? pos.top - 6 : window.innerHeight / 2, 
          left: pos ? pos.left - 6 : window.innerWidth / 2, 
          width: pos ? pos.width + 12 : 0, 
          height: pos ? pos.height + 12 : 0,
          boxShadow: '0 0 0 9999px rgba(8,13,30,0.85)',
          border: pos ? '2px solid #ffb800' : 'none',
          borderRadius: '12px', 
          transition: 'all 0.3s ease-out'
        }} 
      />
      
      {/* Tooltip Box */}
      <div style={{
        position: 'absolute',
        top: pos ? Math.min(pos.top + pos.height + 25, window.innerHeight - 220) : '50%',
        left: '50%',
        transform: pos ? 'translateX(-50%)' : 'translate(-50%, -50%)',
        width: '90%', maxWidth: '340px',
        background: '#0a1226', border: '1px solid #1e293b', borderRadius: '16px',
        padding: '24px', boxShadow: '0 20px 50px rgba(0,0,0,0.8)',
        direction: 'rtl', transition: 'all 0.3s ease-out', zIndex: 10
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ margin: 0, color: '#ffb800', fontSize: '1.2rem', fontWeight: '800' }}>{step.title}</h3>
          <button onClick={close} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', width: '32px', height: '32px', borderRadius: '50%', cursor: 'pointer' }}>✕</button>
        </div>
        <p style={{ color: '#e2e8f0', fontSize: '0.95rem', lineHeight: 1.8, margin: '0 0 24px 0' }}>{step.content}</p>
        <div style={{ display: 'flex', gap: '12px' }}>
          {stepIdx > 0 && (
            <button onClick={() => setStepIdx(stepIdx - 1)} style={{ padding: '10px 16px', borderRadius: '10px', background: '#1e293b', color: '#fff', border: 'none', cursor: 'pointer', fontSize: '0.9rem' }}>مرحله قبل</button>
          )}
          <button onClick={() => { if (stepIdx < STEPS.length - 1) setStepIdx(stepIdx + 1); else close(); }} style={{ padding: '10px 16px', borderRadius: '10px', background: '#ffb800', color: '#0a1226', border: 'none', cursor: 'pointer', fontWeight: 'bold', flex: 1, fontSize: '0.95rem' }}>
            {stepIdx === STEPS.length - 1 ? 'پایان' : 'بعدی'}
          </button>
        </div>
      </div>
    </div>
  );
}
