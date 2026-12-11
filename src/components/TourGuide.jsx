import React, { useState, useEffect } from 'react';
import * as JoyrideModule from 'react-joyride';
const Joyride = JoyrideModule.default ? JoyrideModule.default : (JoyrideModule.Joyride || JoyrideModule);
const STATUS = JoyrideModule.STATUS;
import { useLocation, useNavigate } from 'react-router-dom';

export default function TourGuide() {
  const [run, setRun] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  
  // Checking online status to prevent running tour when images/scripts are failing
  const isOnline = navigator.onLine;

  useEffect(() => {
    // Only run tour if online to avoid the blurred screen bug you reported.
    if (!isOnline) return;

    const hasSeen = localStorage.getItem('chb_tour_v5');
    
    const handleOpenTour = () => {
      setStepIndex(0);
      setRun(true);
    };
    
    window.addEventListener('open-tour', handleOpenTour);

    if (!hasSeen && location.pathname === '/') {
      const timer = setTimeout(() => setRun(true), 3000);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('open-tour', handleOpenTour);
      };
    }
    
    return () => window.removeEventListener('open-tour', handleOpenTour);
  }, [location.pathname, isOnline]);

  const steps = [
    {
      target: 'body',
      placement: 'center',
      title: 'خوش آمدید! ⚡',
      content: 'به سامانه هوشمند امداد باتری چابهار خوش آمدید. در اینجا تمام خدمات اعزام و فروش به صورت مکانیزه انجام می‌شود.',
      disableBeacon: true,
      spotlightPadding: 0
    },
    {
      target: '.header-em-btn',
      placement: 'bottom',
      title: 'درخواست فوری امداد',
      content: 'با یک کلیک، موقعیت شما روی نقشه واقعی ثبت شده و نزدیک‌ترین تکنسین اعزام می‌شود.',
      disableBeacon: true,
      spotlightPadding: 10
    },
    {
      target: '.cart-header-btn',
      placement: 'bottom',
      title: 'صندوق باتری',
      content: 'باتری‌های دلخواه خود را به صندوق اضافه کنید تا همه با هم با ارسال و نصب رایگان تحویل شوند.',
      disableBeacon: true,
      spotlightPadding: 10
    },
    {
      target: '.acct-btn',
      placement: 'bottom',
      title: 'حساب کاربری',
      content: 'وضعیت سفارشات، فاکتورها و گارانتی‌های خود را به راحتی از اینجا مدیریت کنید.',
      disableBeacon: true,
      spotlightPadding: 10
    }
  ];

  const handleCallback = (data) => {
    const { status, type, action, index } = data;
    if ([STATUS.FINISHED, STATUS.SKIPPED].includes(status) || action === 'close') {
      setRun(false);
      localStorage.setItem('chb_tour_v5', 'true');
    } else if (type === 'step:after') {
      const nextIndex = index + (action === 'prev' ? -1 : 1);
      
      // Safety check: if element doesn't exist, just skip tour entirely to avoid bugs
      const nextStep = steps[nextIndex];
      if (nextStep && nextStep.target !== 'body') {
        const el = document.querySelector(nextStep.target);
        if (!el || window.getComputedStyle(el).display === 'none') {
          // If the target button is hidden (like on mobile), we skip to next logic or just end tour
          setRun(false);
          localStorage.setItem('chb_tour_v5', 'true');
          return;
        }
      }
      
      setStepIndex(nextIndex);
    }
  };

  if (!isOnline) return null;

  return (
    <Joyride
      steps={steps}
      run={run}
      stepIndex={stepIndex}
      continuous
      showProgress
      showSkipButton
      disableOverlayClose={false} // Allowing user to click outside to close if it gets stuck
      callback={handleCallback}
      styles={{
        options: { zIndex: 100000, primaryColor: '#ffb800' },
        overlay: { backgroundColor: 'rgba(10, 18, 38, 0.85)', backdropFilter: 'blur(8px)' },
        spotlight: { borderRadius: '12px' },
        tooltipContainer: { textAlign: 'right', direction: 'rtl' }
      }}
      tooltipComponent={Tooltip}
    />
  );

  function Tooltip({ index, step, tooltipProps, primaryProps, skipProps, backProps, isLastStep }) {
    return (
      <div {...tooltipProps} style={{ background: '#0a1226', border: '1px solid #1e293b', borderRadius: '16px', padding: '24px', maxWidth: '340px', boxShadow: '0 20px 50px rgba(0,0,0,0.8)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ margin: 0, color: '#ffb800', fontSize: '1.2rem', fontWeight: '800' }}>{step.title}</h3>
          <button {...skipProps} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', cursor: 'pointer', width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
        </div>
        <p style={{ color: '#e2e8f0', fontSize: '0.95rem', lineHeight: 1.8, margin: '0 0 24px 0' }}>{step.content}</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
          {index > 0 && (
            <button {...backProps} style={{ padding: '10px 16px', borderRadius: '10px', background: '#1e293b', color: '#fff', border: 'none', cursor: 'pointer', fontSize: '0.9rem' }}>مرحله قبل</button>
          )}
          <button {...primaryProps} style={{ padding: '10px 16px', borderRadius: '10px', background: '#ffb800', color: '#0a1226', border: 'none', cursor: 'pointer', fontWeight: 'bold', flex: 1, fontSize: '0.95rem' }}>
            {isLastStep ? 'شروع کار با سامانه' : 'بعدی'}
          </button>
        </div>
      </div>
    );
  }
}
