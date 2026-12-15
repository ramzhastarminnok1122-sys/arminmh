import React from 'react';
import { Routes, Route } from 'react-router-dom';
import TechLogin from './pages/tech/TechLogin';
import TechDashboard from './pages/tech/TechDashboard';
import OwnerPanel from './pages/owner/OwnerPanel';
import AdminLogin from './pages/admin/Login';
import AdminLayout from './pages/admin/AdminLayout';
import Dashboard from './pages/admin/Dashboard';
import Dispatch from './pages/admin/Dispatch';
import HomeContent from './pages/admin/HomeContent';
import Phones from './pages/admin/Phones';
import Settings from './pages/admin/Settings';
import ReviewsAdmin from './pages/admin/ReviewsAdmin';
import PaymentsAdmin from './pages/admin/Payments';
import Customers from './pages/admin/Customers';
import GalleryAdmin from './pages/admin/GalleryAdmin';
import Inventory from './pages/admin/Inventory';
import Crud from './pages/admin/Crud';

export default function StaffPages() {
  return <Routes>
    {/* پنل امدادگر و صاحب‌کار */}
    <Route path="/tech/login" element={<TechLogin />} />
    <Route path="/tech" element={<TechDashboard />} />
    <Route path="/owner" element={<OwnerPanel />} />

    {/* پنل مدیریت */}
    <Route path="/admin/login" element={<AdminLogin />} />
    <Route path="/admin" element={<AdminLayout />}>
      <Route index element={<Dashboard />} />
      <Route path="dispatch" element={<Dispatch />} />
      <Route path="payments" element={<PaymentsAdmin />} />
      <Route path="customers" element={<Customers />} />
      <Route path="home-content" element={<HomeContent />} />
      <Route path="services" element={<Crud moduleKey="services" />} />
      <Route path="offers" element={<Crud moduleKey="offers" />} />
      <Route path="banners" element={<Crud moduleKey="banners" />} />
      <Route path="slides" element={<Crud moduleKey="slides" />} />
      <Route path="pricing" element={<Inventory />} />
      <Route path="gallery" element={<GalleryAdmin />} />
      <Route path="technicians" element={<Crud moduleKey="technicians" />} />
      <Route path="areas" element={<Crud moduleKey="areas" />} />
      <Route path="reviews" element={<ReviewsAdmin />} />
      <Route path="faq" element={<Crud moduleKey="faqs" />} />
      <Route path="phones" element={<Phones />} />
      <Route path="settings" element={<Settings />} />
    </Route>
  </Routes>;
}
