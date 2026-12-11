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

  useEffect(() => {
    const hasSeen = localStorage.getItem('chb_tour_v4');
    if (!hasSeen && location.pathname === '/') {
      const timer = setTimeout(() => setRun(true), 2500);
      return () => clearTimeout(timer);
    }
  }, [location.pathname]);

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
      localStorage.setItem('chb_tour_v4', 'true');
    } else if (type === 'step:after') {
      setStepIndex(index + (action === 'prev' ? -1 : 1));
    }
  };

  return (
    <Joyride
      steps={steps}
      run={run}
      stepIndex={stepIndex}
      continuous
      showProgress
      showSkipButton
      disableOverlayClose
      callback={handleCallback}
      styles={{
        options: { zIndex: 10005, primaryColor: '#ffb800' },
        overlay: { backgroundColor: 'rgba(10, 18, 38, 0.75)', backdropFilter: 'blur(5px)' },
        spotlight: { borderRadius: '12px' },
        tooltipContainer: { textAlign: 'right', direction: 'rtl' }
      }}
      tooltipComponent={Tooltip}
    />
  );

  function Tooltip({ index, step, tooltipProps, primaryProps, skipProps, backProps, isLastStep }) {
    return (
      <div {...tooltipProps} style={{ background: '#0a1226', border: '1px solid #1e293b', borderRadius: '16px', padding: '20px', maxWidth: '320px', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, color: '#ffb800', fontSize: '1.1rem' }}>{step.title}</h3>
          <button {...skipProps} style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer' }}>✕</button>
        </div>
        <p style={{ color: '#e2e8f0', fontSize: '0.9rem', lineHeight: 1.7, margin: '0 0 20px 0' }}>{step.content}</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
          {index > 0 && (
            <button {...backProps} style={{ padding: '8px 16px', borderRadius: '8px', background: '#1e293b', color: '#fff', border: 'none', cursor: 'pointer' }}>قبلی</button>
          )}
          <button {...primaryProps} style={{ padding: '8px 16px', borderRadius: '8px', background: '#ffb800', color: '#0a1226', border: 'none', cursor: 'pointer', fontWeight: 'bold', flex: 1 }}>
            {isLastStep ? 'پایان' : 'بعدی'}
          </button>
        </div>
      </div>
    );
  }
}
