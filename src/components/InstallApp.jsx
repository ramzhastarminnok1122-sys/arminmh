import React, { useEffect, useState } from 'react';
import { Btn, Modal } from './ui';
import { customerApp } from '../lib/mode';

// Install prompts are single-use and only the browser can make one available.
let deferred;
if (!customerApp) {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e;
    window.dispatchEvent(new Event('emdad-installable'));
  });
}
export function InstallApp() {
  const [open,setOpen] = useState(false);
  const [ready,setReady] = useState(!!deferred);
  const [installed,setInstalled] = useState(false);
  const close = () => setOpen(false);
  useEffect(() => {
    const done = () => { deferred = null; setInstalled(true); setReady(false); };
    const show = () => setOpen(true);
    const available = () => setReady(true);
    if (deferred) available();
    window.addEventListener('emdad-show-install',show);
    window.addEventListener('emdad-installable',available);
    window.addEventListener('appinstalled',done);
    return () => {
      window.removeEventListener('emdad-show-install',show);
      window.removeEventListener('emdad-installable',available);
      window.removeEventListener('appinstalled',done);
    };
  },[]);
  const install = async () => {
    const prompt = deferred;
    deferred = null;
    setReady(false);
    try {
      await prompt.prompt();
      const {outcome} = await prompt.userChoice;
      if (outcome === 'accepted') close();
    } catch { /* Manual instructions remain available below. */ }
  };
  return <Modal open={open} onClose={close} width={435} title="برنامهٔ مشتریان">
    <div className="install-panel">
      <img alt="" src="/assets/images/app-192.png" width="72" height="72" />
      <h3>امداد باتری ایرانیان</h3>
      {installed ? <p>برنامه نصب شد. از روی صفحهٔ اصلی بازش کنید.</p> : <>
        <p>از صفحهٔ اصلی گوشی، مستقیم به درخواست امداد، خرید و پیگیری بروید.</p>
        {ready && <Btn icon="bolt" variant="yellow" onClick={install}>نصب روی این دستگاه</Btn>}
        <div><b>اندروید · Chrome</b>
          <p>از منوی سه‌نقطه، «نصب برنامه» یا «افزودن به صفحهٔ اصلی» و سپس «نصب» را بزنید.</p>
          <b>آیفون · Safari</b>
          <p>«اشتراک‌گذاری» ← «افزودن به صفحهٔ اصلی» (Add to Home Screen) ← «افزودن». اگر گزینهٔ Open as Web App را می‌بینید، روشنش کنید.</p>
        </div>
        <a href="/app/">باز کردن نسخهٔ مشتری بدون نصب</a>
      </>}
    </div>
  </Modal>;
}
export function InstallButton({ onShow, className='' }) {
  if (customerApp) return null;
  return <button className={className} type="button" onClick={()=>{
    onShow?.();
    window.dispatchEvent(new Event('emdad-show-install'));
  }}>نصب برنامه مشتریان</button>;
}
