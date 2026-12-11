import React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export default function ReloadPrompt() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      // console.log('SW Registered: ' + r)
    },
    onRegisterError(error) {
      console.log('SW registration error', error)
    },
  });

  const close = () => {
    setOfflineReady(false);
    setNeedRefresh(false);
  };

  if (!offlineReady && !needRefresh) return null;

  return (
    <div className="pwa-toast">
      <div className="pwa-message">
        {offlineReady
          ? <span>سامانه برای استفاده آفلاین آماده است.</span>
          : <span>نسخه جدید سامانه در دسترس است. برای بروزرسانی کلیک کنید.</span>}
      </div>
      <div className="pwa-actions">
        {needRefresh && <button onClick={() => updateServiceWorker(true)}>بروزرسانی</button>}
        <button onClick={() => close()}>بستن</button>
      </div>
    </div>
  );
}
