import React, { useEffect, useState } from 'react';
import { post } from '../lib/api';
import { cn, fmtToman, toFa } from '../lib/utils';
import { zones, outsideAmount } from '../../shared/dispatch.mjs';
import { Icon } from './ui';

export function ZoneChoices({ selected, onSelect, enabled }) {
  return (
    <div className="rescue-zones">
      <h2>خودرو کجاست؟</h2>
      <div role="group" aria-label="محدوده اعزام" className="zone-choices">
        {Object.entries(zones).map(([key, label]) => (
          <button type="button" key={key} className={cn('zone-choice', selected === key && 'selected')}
            aria-pressed={selected === key} onClick={() => onSelect(key === selected ? '' : key)}>
            <span><Icon name={selected === key ? 'check' : 'pin'} size={18} />{label}</span>
            {enabled && <small>{key === 'city' ? '۵۰۰ هزار تا ۱ میلیون تومان' : fmtToman(outsideAmount)}</small>}
          </button>
        ))}
      </div>
      <p>{enabled && 'مبالغ بالا بیعانه است. '}با انتخاب نقطه روی نقشه یا استفاده از GPS، محدوده خودکار مشخص می‌شود.</p>
    </div>
  );
}

// A quote is only valid for one destination. Never persist it in a draft,
// reuse it while the map moves, or let a slow response replace a newer one.
export function useDepositQuote({ active, zone, point, settings }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const lat = point?.lat ?? null, lng = point?.lng ?? null;
  const key = active && zone ? JSON.stringify([zone, lat, lng, settings.shopLocation, settings.deposit.enabled, attempt]) : '';
  useEffect(() => {
    setResult(null);
    if (!key) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const { quote } = await post('rescue-quote', { zone, location: { lat, lng } });
        if (current) setResult({ key, quote });
      } catch (error) {
        if (current) setResult({ key, error: error.message });
      }
    }, lat === null ? 0 : 300);
    return () => { current = false; clearTimeout(timer); };
  }, [key, zone, lat, lng]);
  return { ...(result?.key === key ? result : {}), retry: () => setAttempt(n => n + 1) };
}

export function RouteInfo({ deposit }) {
  if (!deposit?.zone || !Object.hasOwn(zones, deposit.zone)) return null;
  const { zone, minutes, source } = deposit;
  return (
    <span className="route-info">
      <b>{zones[zone]}</b>
      {Number.isInteger(minutes) && <> · زمان برآوردی مسیر: {minutes ? `حدود ${toFa(minutes)} دقیقه` : 'کمتر از یک دقیقه'}{source === 'operator' && ' (بررسی پشتیبانی)'}</>}
      {Number.isFinite(deposit.distanceKm) && <> · مسافت جاده‌ای: {toFa(deposit.distanceKm)} کیلومتر</>}
    </span>
  );
}

export function DriveEstimate({ offer, zone, conflict, acceptPoint, address, summary = false }) {
  const { quote, error, retry } = offer;
  if (!zone) return <p className="field-hint">روی نقشه نقطه بگذارید یا برای نشانی متنی، محدوده را انتخاب کنید.</p>;
  const review = quote?.status === 'awaiting_route';
  return (
    <div className={cn('drive-estimate', (conflict || error || review) && 'attention')} aria-live="polite" data-zone={zone}>
      <div className="drive-price">
        <RouteInfo deposit={quote || { zone }} />
        {quote && <strong>{review ? '۵۰۰ هزار تا ۱ میلیون تومان' : quote.amount ? `بیعانه: ${fmtToman(quote.amount)}` : 'بدون بیعانه'}</strong>}
      </div>
      {!quote && !error && <p>{zone === 'city' ? 'در حال بررسی مسیر از مغازه…' : 'در حال بررسی مبلغ…'}</p>}
      {error && <p>{error} <button type="button" className="btn-link" onClick={retry}>تلاش دوباره</button></p>}
      {quote?.source === 'route' && <p>مبدأ: {address} · این زمان تقریبی مسیر برای محاسبه بیعانه است، نه زمان رسیدن امدادگر.</p>}
      {review && <p>
        {quote.source === 'no_pin'
          ? 'برای محاسبه خودکار، محل خودرو را روی نقشه بزنید.'
          : 'زمان رانندگی از مغازه هنوز مشخص نیست.'}{' '}
        با ثبت برای بررسی، پشتیبانی زمان مسیر را بررسی می‌کند. مبلغ در «پیگیری» نمایش داده می‌شود. فعلاً پولی پرداخت نمی‌کنید.
        {quote.source === 'unavailable' && <> <button type="button" className="btn-link" onClick={retry}>بررسی دوباره مسیر</button></>}
      </p>}
      {summary && quote?.amount > 0 && zone !== 'city' && <p>پیش از پرداخت، امکان اعزام به این نقطه را با پشتیبانی هماهنگ کنید.</p>}
      {conflict && <div className="zone-conflict" role="alert">
        <p>شما «{zones[conflict]}» را انتخاب کردید، ولی نقطه روی نقشه در «{zones[zone]}» است. نقطه را تغییر دهید یا محدوده نقشه را تأیید کنید.</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={acceptPoint}>تأیید محدوده نقشه: {zones[zone]}</button>
      </div>}
    </div>
  );
}
