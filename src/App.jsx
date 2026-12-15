import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import SiteLayout from './components/SiteLayout';
import Home from './pages/Home';
import Emergency from './pages/Emergency';
import Track from './pages/Track';
import Services from './pages/Services';
import Batteries from './pages/Batteries';
import Offers from './pages/Offers';
import Areas from './pages/Areas';
import About from './pages/About';
import Faq from './pages/Faq';
import Contact from './pages/Contact';
import ReviewsPage from './pages/Reviews';
import Terms from './pages/Terms';
import Account from './pages/Account';
import Auth from './pages/Auth';
import Gallery from './pages/Gallery';
import Pay from './pages/Pay';
import { customerApp } from './lib/mode';

const StaffPages = React.lazy(() => import('./StaffPages').catch(() => ({ default: StaffUnavailable })));
function StaffUnavailable() {
  return <main className="secure-loading">پنل دریافت نشد. اتصال را بررسی کنید.<button className="btn btn-primary" onClick={()=>location.reload()}>تلاش مجدد</button></main>;
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  return null;
}

export default function App() {
  const { pathname } = useLocation();
  if (/^\/(admin|owner|tech)(?:\/|$)/i.test(pathname)) {
    if (customerApp) return <Navigate to="/" replace />;
    return <React.Suspense fallback={<main className="secure-loading">در حال دریافت پنل…</main>}>
      <ScrollTop /><StaffPages />
    </React.Suspense>;
  }
  return (
    <>
      <ScrollTop />
      <Routes>
        {/* بخش‌های عمومی */}
        <Route element={<SiteLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/emergency" element={<Emergency />} />
          <Route path="/track" element={<Track />} />
          <Route path="/track/:code" element={<Track />} />
          <Route path="/services" element={<Services />} />
          <Route path="/batteries" element={<Batteries />} />
          <Route path="/offers" element={<Offers />} />
          <Route path="/areas" element={<Areas />} />
          <Route path="/about" element={<About />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/reviews" element={<ReviewsPage />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/account" element={<Account />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/pay" element={<Pay />} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
    </>
  );
}
