'use strict';
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const derive = promisify(crypto.scrypt);
const cost = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

class Problem extends Error {
  constructor(status, message, code, extra) {
    super(message);
    Object.assign(this, { status, code, extra });
  }
}
function check(test, status = 400, message = 'اطلاعات معتبر نیست.', code, extra) {
  if (!test) throw new Problem(status, message, code, extra);
}
function permit(test) { check(test, 403, 'مجوز این کار را ندارید.'); }
function pick(obj, keys) {
  return Object.fromEntries(keys.filter(k => Object.hasOwn(obj || {}, k)).map(k => [k, obj[k]]));
}
const id = () => crypto.randomUUID();
const token = () => crypto.randomBytes(32).toString('base64url');
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function digits(value) {
  return String(value ?? '').replace(/[۰-۹٠-٩]/g, n => String(n.charCodeAt(0) & 15));
}
function mobile(value) {
  const n = digits(value).replace(/[\s-]/g, '').replace(/^(?:\+98|0098|98)(?=9)/, '0');
  return /^09\d{9}$/.test(n) ? n : '';
}
function text(v, max = 500, min = 0) {
  const clean = typeof v === 'string' ? v.trim().replace(/[\u0000-\u0008\u000b-\u001f]/g, '') : '';
  check(clean.length >= min && clean.length <= max, 400, 'طول متن یا اطلاعات واردشده درست نیست.');
  return clean;
}
const staff = a => ['admin', 'owner'].includes(a?.role);
const validPassword = x => typeof x === 'string' && x.trim().length >= 12 && x.length <= 128;
const validDigest = encoded => typeof encoded === 'string' && /^s1\.[\w-]{43}\.[\w-]{86}$/.test(encoded);
async function hashPassword(pw) {
  check(validPassword(pw), 400, 'رمز باید بین ۱۲ و ۱۲۸ نویسه باشد.');
  const salt = token();
  return `s1.${salt}.${(await derive(pw, salt, 64, cost)).toString('base64url')}`;
}
async function passwordMatches(pw, encoded) {
  if (!validPassword(pw) || !validDigest(encoded)) return false;
  const [, salt, digest] = encoded.split('.');
  return same(digest, (await derive(pw, salt, 64, cost)).toString('base64url'));
}
function createLimiter(now) {
  const windows = new Map();
  return function limit(key, count, duration) {
    const time = now();
    let record = windows.get(key);
    if (!record || record.end <= time) {
      if (windows.size >= 10000) {
        for (const [k, v] of windows) if (v.end <= time) windows.delete(k);
        check(windows.size < 10000, 429, 'لطفاً کمی بعد تلاش کنید.');
      }
      record = { n: 0, end: time + duration };
      windows.set(key, record);
    }
    check(++record.n <= count, 429, 'تعداد تلاش زیاد است. لطفاً کمی بعد تلاش کنید.', 'RATE', { retryAfter: Math.ceil((record.end - time) / 1000) });
  };
}
module.exports = { Problem, check, permit, pick, id, token, sha, same, digits, mobile, text, staff, validPassword, validDigest, hashPassword, passwordMatches, createLimiter };
