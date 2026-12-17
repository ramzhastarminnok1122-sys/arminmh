import React, { lazy, Suspense } from 'react';

// No map runtime or map CSS on an ordinary home, account or store visit.
const Map = lazy(() => import('./RealChabaharMap').catch(() => ({ default: MapUnavailable })));
function MapUnavailable() {
  return <div className="note-box" role="alert">نقشه دریافت نشد. اتصال اینترنت را بررسی کنید. برای ثبت امداد می‌توانید آدرس را بنویسید یا با پشتیبانی تماس بگیرید.</div>;
}
export default function MapOnDemand(props) {
  return <Suspense fallback={<div className="note-box" role="status">در حال آماده‌سازی نقشه…</div>}>
    <Map {...props} />
  </Suspense>;
}
