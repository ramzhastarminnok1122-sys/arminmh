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
// A short PIN is an explicit operator-only configuration. Never accept one for a
// standard s1 password, a technician record, or as a replacement for the SMS check.
const managementRoles = ['admin', 'owner'];
const validPin = value => typeof value === 'string' && /^\d{6}$/.test(digits(value));
const passwordFormat = /^s1\.[\w-]{43}\.[\w-]{86}$/;
// Only a new, role-bound d1 credential can enable password-only management.
// The full prefix is part of the scrypt salt, not just a label on an s1 hash.
const panelFormat = /^(p1|d1)\.(admin|owner)\.[\w-]{43}\.[\w-]{86}$/;
function validDigest(encoded, role, directStaff = false) {
  if (typeof encoded !== 'string') return false;
  if (passwordFormat.test(encoded)) return !directStaff || role === 'tech';
  const panel = panelFormat.exec(encoded);
  return panel !== null && panel[1] === (directStaff ? 'd1' : 'p1') && panel[2] === role;
}
async function keyFor(input, salt) {
  return (await derive(input, salt, 64, cost)).toString('base64url');
}
// Find the one technician associated with a password without trying every
// account. Use a separate, installation-salted slow lookup (never a fast hash
// of a password). The selected account still needs its own scrypt verification.
async function technicianTag(pw, salt) {
  check(validPassword(pw) && typeof salt === 'string' && /^[\w-]{43}$/.test(salt));
  return (await keyFor(pw, `technician-lookup:${salt}`)).slice(0, 22);
}
async function hashPassword(pw) {
  check(validPassword(pw), 400, 'رمز باید بین ۱۲ و ۱۲۸ نویسه باشد.');
  const salt = token();
  return `s1.${salt}.${await keyFor(pw, salt)}`;
}
async function hashPanelPin(pin) {
  check(validPin(pin), 400, 'پین مدیریت باید دقیقاً ۶ رقم باشد.');
  const hashes = {};
  for (const role of managementRoles) {
    const salt = `p1.${role}.${token()}`;
    hashes[`${role.toUpperCase()}_PASSWORD_HASH`] = `${salt}.${await keyFor(digits(pin), salt)}`;
  }
  return hashes;
}
async function passwordMatches(pw, encoded, role, directStaff = false) {
  if (!validDigest(encoded, role, directStaff)) return false;
  const pin = encoded.startsWith('p1.');
  if (!(pin ? validPin(pw) : validPassword(pw))) return false;
  const end = encoded.lastIndexOf('.');
  const salt = encoded.slice(encoded.startsWith('s1.') ? 3 : 0, end);
  return same(encoded.slice(end + 1), await keyFor(pin ? digits(pw) : pw, salt));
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
module.exports = { Problem, check, permit, pick, id, token, sha, same, digits, mobile, text, staff, validPassword, validPin, validDigest, hashPassword, hashPanelPin, passwordMatches, technicianTag, createLimiter };
