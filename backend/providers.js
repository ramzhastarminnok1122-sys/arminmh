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
  async function lookup(phone, code, template) {
    check(smsReady, 503, 'پیامک ورود تنظیم نشده است.');
    const body = await post(`https://api.kavenegar.com/v1/${encodeURIComponent(key)}/verify/lookup.json`, { receptor: phone, token: code, template }, true);
    check(Number(body.return?.status) === 200 && body.entries?.length > 0, 502, 'ارسال کد پیامک تأیید نشد.');
  }
  async function zibal(endpoint, args) {
    check(paymentReady, 503, 'درگاه هنوز تنظیم نشده است. سفارش شما محفوظ است.');
    check(['request', 'verify', 'inquiry'].includes(endpoint));
    return post('https://gateway.zibal.ir/v1/'+endpoint, { ...args, merchant });
  }
  const sendCode = (phone,code) => lookup(phone,code,template);
  const sendAlert = (phone,ref) => lookup(phone,ref,alertTemplate);
  return { origin, sendCode, sendAlert, zibal, smsReady, paymentReady, alertReady };
}
module.exports = { providers };
