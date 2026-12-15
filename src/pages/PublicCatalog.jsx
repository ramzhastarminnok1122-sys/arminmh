import React from 'react';
import { useStore } from '../lib/store';
import { fmtToman, toFa } from '../lib/utils';

export default function PublicCatalog() {
  const { state } = useStore();
  const products = (state.batteries || []).filter((item) => item && item.active !== false).slice().sort((a, b) => a.price - b.price);
  return (
    <main style={{ minHeight: '100vh', background: 'linear-gradient(145deg,#07152d,#102c56 60%,#eaf1f8 60%)', padding: '32px 18px 56px', color: '#f8fbff' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <header style={{ padding: '20px 4px 34px' }}>
          <div style={{ color: '#ffd34d', fontWeight: 800, letterSpacing: '.02em' }}>امداد باتری ایرانیان</div>
          <h1 style={{ fontSize: 'clamp(1.8rem,5vw,3.2rem)', margin: '14px 0 8px' }}>فهرست رسمی قیمت باتری</h1>
          <p style={{ margin: 0, color: '#d7e5f7', lineHeight: 1.9 }}>قیمت یکسان و نهایی برای همه؛ بدون تخفیف، کوپن یا هزینه پنهان.</p>
        </header>
        <section aria-label="فهرست باتری‌ها" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(235px,1fr))', gap: 14 }}>
          {products.map((battery) => (
            <article key={battery.id} style={{ background: '#fff', color: '#13213b', borderRadius: 16, padding: 20, boxShadow: '0 14px 40px #06152a26', border: '1px solid #e2eaf4' }}>
              <div style={{ color: '#3c63a0', fontSize: '.84rem', fontWeight: 800 }}>{battery.brand}</div>
              <h2 style={{ margin: '8px 0 12px', fontSize: '1.15rem' }}>{battery.model}</h2>
              <div style={{ color: '#687891', fontSize: '.9rem' }}>{toFa(battery.capacity)} آمپر</div>
              <div style={{ marginTop: 18, fontSize: '1.22rem', fontWeight: 900, color: '#0d4d96' }}>{fmtToman(battery.price)}</div>
              <div style={{ marginTop: 4, color: '#687891', fontSize: '.78rem' }}>قیمت نهایی به تومان</div>
            </article>
          ))}
        </section>
        <footer style={{ marginTop: 26, padding: 22, borderRadius: 16, background: '#fff', color: '#17243a', lineHeight: 1.9 }}>
          <strong>تماس برای پرسش درباره موجودی و گارانتی</strong>
          <div style={{ marginTop: 10 }}><a href="tel:09378330096" style={{ color: '#0d4d96', fontWeight: 900, textDecoration: 'none' }}>۰۹۳۷ ۸۳۳ ۰۰۹۶</a></div>
          <small style={{ display: 'block', color: '#718096', marginTop: 12 }}>این صفحه فقط جهت معرفی و اعلام قیمت است؛ ثبت سفارش، ورود کاربران و پرداخت آنلاین موقتاً غیرفعال است.</small>
        </footer>
      </div>
    </main>
  );
}
