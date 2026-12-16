import React, { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Icon } from '../components/ui';
import { normPhone, toEn, toFa, telHref } from '../lib/utils';

const titles = { customer:'ورود و عضویت', admin:'ورود مدیر', owner:'ورود مالک', tech:'ورود امدادگر' };
export default function Auth({ role = 'customer' }) {
  const [sp] = useSearchParams();
  const { state, POST, logout } = useStore();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [ticket, setTicket] = useState('');
  const [wait, setWait] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isCustomer = role === 'customer';
  const isManager = role === 'admin' || role === 'owner';
  const direct = !isCustomer && state.availability.directStaff;
  const loginLabel = isManager && !direct ? 'رمز یا پین مدیریت' : 'رمز ورود';
  const instructions = isCustomer ? 'برای ثبت امداد و دیدن سفارش‌های خود، با شماره موبایلتان وارد شوید.'
    : !direct ? 'شمارهٔ ثبت‌شده و رمز خود را وارد کنید. در مرحله بعد، پیامک ورود را تأیید کنید.'
    : isManager ? 'رمز مخصوص این پنل را وارد کنید. نیازی به پیامک نیست.'
    : 'رمز اختصاصی خود را از مدیر بگیرید. برای ورود نیازی به شماره یا پیامک نیست.';
  const next = sp.get('next');
  const destination = isCustomer ? (/^\/(account|emergency|track|pay|batteries|reviews)(?:[/?]|$)/.test(next || '') ? next : '/account') : '/' + role;
  useEffect(() => {
    if (wait < 1) return;
    const timer = setTimeout(() => setWait(n => Math.max(0,n-1)), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  if (state.viewer.role === role) return <Navigate to={destination} replace />;
  const start = async () => {
    if (busy || wait) return;
    setError('');
    const normalized = normPhone(phone);
    if (!direct && !/^09\d{9}$/.test(normalized)) return setError('شماره همراه ۱۱ رقمی را با ۰۹ وارد کنید.');
    setBusy(true);
    try {
      if (direct) {
        await POST('auth/password',{ role, password });
        return;
      }
      const data = await POST('auth/start', { role, phone:normalized, ...(isCustomer ? {} : { password }) });
      setPassword('');
      setTicket(data.ticket);
      setWait(data.retryAfter);
      setCode('');
    } catch (e) {
      setError(e.message);
      if (direct) setPassword('');
      if (e.retryAfter) setWait(e.retryAfter);
    } finally { setBusy(false); }
  };
  const confirm = async () => {
    if (busy) return;
    if (!/^\d{6}$/.test(code)) return setError('هر شش رقم پیامک را وارد کنید.');
    if (name && name.trim().length < 3) return setError('نام را کامل بنویسید.');
    setBusy(true);
    setError('');
    try { await POST('auth/confirm',{ticket,code,name:name.trim()}); }
    catch (e) { setError(e.message); setCode(''); }
    finally { setBusy(false); }
  };
  const change = () => { setError(''); setTicket(''); setCode(''); };
  return <main className="secure-entry" dir="rtl">
    <section className="secure-card">
      <div className="secure-title"><span><Icon name="bolt" size={23}/></span> {state.settings.brandShort}</div>
      <h1>{ticket ? 'تأیید شماره همراه' : titles[role]}</h1>
      {state.viewer.role !== 'guest' ? <>
        <p>اکنون با حساب دیگری وارد شده‌اید. برای تغییر حساب ابتدا از آن خارج شوید.</p>
        <button className="btn btn-primary" onClick={logout}>خروج و تغییر حساب</button>
      </> : <form onSubmit={e => { e.preventDefault(); ticket ? confirm() : start(); }}>
        {!ticket ? <>
          <p>{instructions}</p>
          {!direct && <label>شماره همراه<input className="input" value={phone} onChange={e=>setPhone(toEn(e.target.value))} required dir="ltr" placeholder="09xxxxxxxxx" type="tel" autoComplete="tel" inputMode="tel" /></label>}
          {!isCustomer && <label>{loginLabel}<input className="input" type="password" required value={password} onChange={e=>setPassword(e.target.value)} dir="ltr" autoComplete="current-password" maxLength={128} /></label>}
        </> : <>
          <p>کد ۶ رقمی به <b dir="ltr">{toFa(phone)}</b> ارسال شد. تا ۲ دقیقه معتبر است.</p>
          <label>کد پیامکی<input autoFocus dir="ltr" className="input otp-field" autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={e=>setCode(toEn(e.target.value).replace(/\D/g,''))} required /></label>
          {isCustomer && <label>نام و نام خانوادگی <small> (برای عضویت جدید)</small><input className="input" autoComplete="name" value={name} maxLength={80} onChange={e=>setName(e.target.value)} /></label>}
        </>}
        {error && <div className="secure-error" role="alert">{error}</div>}
        <button type="submit" className="btn btn-primary" disabled={busy || (!ticket && wait > 0)}>
          {busy ? 'لطفاً صبر کنید…' : ticket ? 'تأیید و ورود' : wait ? `تلاش دوباره تا ${toFa(wait)} ثانیه دیگر` : direct ? 'ورود با رمز' : 'دریافت کد پیامکی'}
        </button>
        {ticket && <div className="secure-actions">
          <button type="button" onClick={change} disabled={busy}>ویرایش شماره</button>
          <button type="button" disabled={wait>0 || busy} onClick={isCustomer ? start : change}>{wait ? `ارسال مجدد (${toFa(wait)})` : 'ارسال مجدد'}</button>
        </div>}
      </form>}
      {isManager && !ticket && <aside className="login-services" aria-label="وضعیت پیامک و پرداخت">
        <div>{direct ? 'پیامک مشتری' : 'پیامک کاوه‌نگار'} <strong>{state.availability.smsConfigured ? 'کلید وارد شده' : 'تنظیم نشده'}</strong></div>
        <div>درگاه زیبال <strong>{state.availability.paymentConfigured ? 'اطلاعات وارد شده' : 'تنظیم نشده'}</strong></div>
        <small>این وضعیت فقط نشان می‌دهد اطلاعات وارد شده یا نه. برای اطمینان، پیامک و پرداخت را امتحان کنید.</small>
      </aside>}
      <footer><Link to="/">بازگشت به خانه</Link><a href={telHref(state.settings.emergencyPhone)}>تماس فوری با امداد</a></footer>
    </section>
  </main>;
}
