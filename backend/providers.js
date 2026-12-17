'use strict';
const { check, Problem } = require('./common');

// The browser never chooses the SMS recipient for staff, message text, gateway host or return URL.
function providers(env, transport = globalThis.fetch) {
  const key = env.KAVENEGAR_API_KEY?.trim();
  const template = env.KAVENEGAR_TEMPLATE?.trim() || 'chabahar-auth';
  const alertTemplate = env.KAVENEGAR_ALERT_TEMPLATE?.trim();
  const merchant = env.ZIBAL_MERCHANT?.trim();
  let origin;
  if (env.APP_ORIGIN) {
    const url = new URL(env.APP_ORIGIN);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw Error('APP_ORIGIN must be an HTTPS origin with no path, query or credentials');
    }
    origin = url.origin;
  }
  const smsReady = !!key && !!template;
  const alertReady = smsReady && !!alertTemplate && alertTemplate !== template;
  // The HTTPS address is fixed in each approved template. Only the fragment
  // is substituted. Keep the server-side names distinct from the OTP template.
  const patterns = {
    offer: { name: 'emdad-job', text: 'ماموریت امداد %token2 برای شما ثبت شد. برای پاسخ، میانبر پنل امدادگر را باز کنید.' },
    finish: { name: 'emdad-finish', text: 'زمان ثبت نتیجهٔ مأموریت %token2 است. برای پایان کار، میانبر پنل امدادگر را باز کنید.' },
    accept: { name: 'emdad-moving', text: 'امداد باتری ایرانیان\n%token پذیرفته شد. امدادگر در راه است.' },
    decline: { name: 'emdad-reassign', text: 'امداد باتری ایرانیان\n%token پذیرفته نشد؛ %token2\nدر پیگیری' },
    balance: { name: 'emdad-balance', text: 'مانده %token2\n%token3\n%token' }
  };
  const missionReady = smsReady && !['offer','finish','accept','decline'].some(k => [template,alertTemplate].includes(patterns[k].name));
  const balanceReady = smsReady && patterns.balance.name !== template && patterns.balance.name !== alertTemplate;
  const paymentReady = !!origin && !!merchant && merchant !== 'zibal';
  async function post(url, body, form = false) {
    try {
      const response = await transport(url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
        headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
        body: form ? new URLSearchParams(body).toString() : JSON.stringify(body)
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!data || typeof data !== 'object') throw Error();
      return data;
    } catch {
      throw new Problem(502, 'پاسخ قطعی از سرویس دریافت نشد. دوباره بررسی کنید.', 'PROVIDER');
    }
  }
  async function lookup(phone, code, template, token2, token3) {
    check(smsReady, 503, 'پیامک ورود تنظیم نشده است.');
    const body = await post(`https://api.kavenegar.com/v1/${encodeURIComponent(key)}/verify/lookup.json`, { receptor: phone, token: code, ...(token2 ? { token2 } : {}), ...(token3 ? { token3 } : {}), template }, true);
    check(Number(body.return?.status) === 200 && body.entries?.length > 0, 502, 'ارسال کد پیامک تأیید نشد.');
  }
  async function zibal(endpoint, args) {
    check(paymentReady, 503, 'درگاه هنوز تنظیم نشده است. سفارش شما محفوظ است.');
    check(['request', 'verify', 'inquiry'].includes(endpoint));
    return post('https://gateway.zibal.ir/v1/'+endpoint, { ...args, merchant });
  }
  // An operator can supply a dedicated OSRM-compatible endpoint. No customer
  // name, address, phone, session or credentials travel with these two points.
  const router = new URL(env.OSRM_BASE_URL?.trim() || 'https://router.project-osrm.org');
  if (router.protocol !== 'https:' || router.username || router.password || router.search || router.hash) {
    throw Error('OSRM_BASE_URL must be an HTTPS base URL without credentials or query');
  }
  let nextRouteAt = 0;
  async function drive(from, to) {
    if (router.hostname === 'router.project-osrm.org') {
      // Bound demand on the public, low-volume service. Defer excess trips
      // to the operator instead of letting clients overload the endpoint.
      const start = Math.max(Date.now(), nextRouteAt);
      const wait = start - Date.now();
      if (wait > 2300) return null;
      nextRouteAt = start + 1100;
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    }
    const points = [from, to].map(p => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
    const base = router.href.replace(/\/$/, '');
    try {
      const response = await transport(`${base}/route/v1/driving/${points}?overview=false&steps=false&alternatives=false&radiuses=250;250`, {
        method: 'GET', signal: AbortSignal.timeout(5500), redirect: 'error',
        headers: { 'User-Agent': `Emdad-Battery/${require('../package.json').version}${origin ? ' (' + origin + ')' : ''}` }
      });
      if (!response.ok) return null;
      const data = await response.json();
      const route = data?.routes?.[0];
      if (data?.code !== 'Ok' || !Number.isFinite(route?.duration) || route.duration < 0 || route.duration > 86400 ||
        !Number.isFinite(route.distance) || route.distance < 0 || (!route.duration && route.distance > 0) ||
        data.waypoints?.length !== 2 || !data.waypoints.every(p => Number.isFinite(p.distance) && p.distance >= 0 && p.distance <= 250)) return null;
      return { duration:route.duration, distance:route.distance };
    } catch { return null; }
  }
  const sendCode = (phone,code) => lookup(phone,code,template);
  const sendAlert = (phone,ref) => lookup(phone,ref,alertTemplate);
  function sendMission(phone, kind, value, second) {
    check(missionReady && ['offer','finish','accept','decline'].includes(kind));
    return lookup(phone, value, patterns[kind].name, second);
  }
  function sendBalance(phone, ref, amount, holder, number) {
    check(balanceReady && Number.isSafeInteger(amount) && amount > 0);
    return lookup(phone, ref, patterns.balance.name, String(amount), `${holder} ${number}`);
  }
  return { origin, sendCode, sendAlert, drive, zibal, smsReady, paymentReady, alertReady, patterns, missionReady, balanceReady, sendMission, sendBalance };
}
module.exports = { providers };
