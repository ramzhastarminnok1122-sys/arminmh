'use strict';
const crypto = require('node:crypto');
const { check, permit, pick, token, same, sha, digits, mobile, text, id, validDigest, validPassword, passwordMatches, hashPassword, technicianTag } = require('./common');

const minute = 60000;
const allowed = ['customer', 'admin', 'owner', 'tech'];
// A customer app and the website can be open on the same phone, even when
// the website is in an admin session. This header can only narrow access.
const appOnly = req => req.get('X-Emdad-App') === 'customer';
const cookieName = req => appOnly(req) ? '__Host-emdad-app' : '__Host-emdad';
function cookie(req) {
  return (req.headers.cookie || '').split(';').map(c => c.trim()).find(c => c.startsWith(cookieName(req) + '='))?.slice(cookieName(req).length + 1) || '';
}
function operatorConfig(env, role, directStaff) {
  const prefix = role.toUpperCase();
  const digest = env[`${prefix}_PASSWORD_HASH`];
  if (directStaff) {
    // Optional Liara phone variables are for operational alerts only.
    if (!validDigest(digest, role, true)) throw Error('Full staff password required');
    return { id: role, digest };
  }
  const phone = mobile(env[`${prefix}_PHONE`]);
  if (!phone && !digest && !env[`${prefix}_PHONE`]) return null;
  if (!phone || !validDigest(digest, role)) throw Error(`Configure ${prefix}_PHONE and ${prefix}_PASSWORD_HASH together`);
  return { id: role, phone, digest };
}
function prepareTechnicianLogins(db) {
  const { techLookupSalt, technicians } = db.read();
  const indexed = technicians.filter(t => Object.hasOwn(t, 'entryTag'));
  const tags = new Set(indexed.map(t => t.entryTag));
  // Only a new lookup index may generate a salt. Never pick the first account
  // from a damaged or ambiguous index on a restored disk.
  const salt = !indexed.length && techLookupSalt === undefined ? token() : techLookupSalt;
  if (typeof salt !== 'string' || !/^[\w-]{43}$/.test(salt) || tags.size !== indexed.length ||
      indexed.some(t => typeof t.entryTag !== 'string' || !/^[\w-]{22}$/.test(t.entryTag) || !validDigest(t.digest,'tech',true))) {
    throw Error('Invalid technician login index. Check the private data backup.');
  }
  // Do not silently promote old two-factor accounts or assign new work to
  // them. Keep IDs and history; the admin must first set individual passwords.
  if (technicians.some(t => t.online && !t.entryTag)) {
    db.change(d => { for (const t of d.technicians) if (!t.entryTag) t.online = false; });
  }
  return salt;
}
function sessions({ db, env, services, limit, now, directStaff = false }) {
  const sessions = new Map();
  const operators = { admin: operatorConfig(env, 'admin', directStaff), owner: operatorConfig(env, 'owner', directStaff) };
  if (operators.admin && operators.admin.digest === operators.owner?.digest) throw Error('Staff hashes must be independent');
  const lookupSalt = directStaff ? prepareTechnicianLogins(db) : null;
  async function technicianCredential(password) {
    const digest = await hashPassword(password);
    if (!directStaff) return { digest };
    return { digest, entryTag: await technicianTag(password, lookupSalt), lookupSalt };
  }
  const pepper = crypto.randomBytes(32);
  const proof = (ticket, code) => crypto.createHmac('sha256', pepper).update(ticket + ':' + code).digest('hex');
  const findTech = ident => db.read().technicians.find(t => t.id === ident && !t.disabled && t.digest);
  const findUser = phone => db.read().users.find(u => mobile(u.phone) === phone);
  function current(req) {
    const sid = cookie(req);
    if (!sid) return null;
    const item = sessions.get(sha(sid));
    if (!item || item.app !== appOnly(req)) return null;
    const { actor } = item;
    let valid = item.expires > now();
    if (actor.role === 'customer') {
      const u = findUser(actor.phone);
      valid &&= u?.id === actor.id && !u.blocked;
    }
    if (actor.role === 'tech') {
      const t = findTech(actor.id);
      valid &&= !!t && t.digest === item.digest && mobile(t.phone) === actor.phone;
    }
    if (!valid) { sessions.delete(item.key); return null; }
    return item;
  }
  function issue(req, res, actor = { role: 'guest' }, digest) {
    permit(!appOnly(req) || ['guest','customer'].includes(actor.role));
    const sid = token();
    const key = sha(sid);
    const seconds = ({ guest: 86400, customer: 43200, admin: 14400, owner: 14400, tech: 28800 })[actor.role];
    if (sessions.size >= 10000) {
      for (const [k,s] of sessions) if (s.expires < now()) sessions.delete(k);
      check(sessions.size < 10000, 429, 'سرور شلوغ است. دوباره تلاش کنید.');
    }
    if (req.session) sessions.delete(req.session.key);
    req.session = { key, app:appOnly(req), actor, csrf: token(), digest, expires: now() + seconds * 1000 };
    sessions.set(key, req.session);
    res.setHeader('Set-Cookie', `${cookieName(req)}=${sid}; Max-Age=${seconds}; Path=/; Secure; HttpOnly; SameSite=Lax`);
    return req.session;
  }
  function identify(req, res, next) {
    req.session = current(req);
    if (req.method === 'GET' && /^\/state\/?$/i.test(req.path) && !req.session) {
      limit('sessions:'+req.ip, 100, minute);
      issue(req, res);
    }
    if (req.method === 'POST') {
      check(req.session && same(req.get('X-Emdad-CSRF'), req.session.csrf), 401, 'نشست تغییر کرده است؛ دوباره وارد شوید.', 'SESSION');
      check(req.is('application/json'), 415, 'فرمت درخواست معتبر نیست.');
    }
    next();
  }
  const bad = 'شماره یا رمز نادرست است یا این حساب فعال نیست.';
  async function passwordLogin(req,res) {
    const { role, password } = req.body;
    const s = req.session;
    permit(!s.app && directStaff && s.actor.role === 'guest' && ['admin','owner','tech'].includes(role));
    limit('direct-ip:'+req.ip, 10, 10*minute);
    limit('direct-role:'+role, role === 'tech' ? 60 : 15, 10*minute);
    const invalid = 'رمز ورود اشتباه است یا حساب فعال نیست.';
    check(validPassword(password), 401, invalid, 'CREDENTIALS');
    let subject = operators[role];
    if (role === 'tech') {
      const tag = await technicianTag(password, lookupSalt);
      subject = db.read().technicians.find(t => !t.disabled && same(tag,t.entryTag));
    }
    check(subject && await passwordMatches(password, subject.digest, role, directStaff), 401, invalid, 'CREDENTIALS');
    // Logout, revocation and edits may have happened during the slow hash.
    check(current(req) === s, 401, 'نشست تغییر کرده است؛ دوباره وارد شوید.', 'SESSION');
    const actor = { role, id: subject.id };
    if (role === 'tech') {
      const live = findTech(subject.id);
      permit(live && live.digest === subject.digest && live.entryTag === subject.entryTag && mobile(live.phone));
      actor.name = live.name;
      actor.phone = mobile(live.phone);
    } else actor.name = role === 'admin' ? 'مدیر' : 'مالک';
    issue(req, res, actor, subject.digest);
  }
  async function send(req) {
    const { role, password } = req.body;
    permit((!directStaff && !req.session.app) || role === 'customer');
    const phone = mobile(req.body.phone);
    check(phone && allowed.includes(role), 400, 'شماره موبایل معتبر وارد کنید.');
    const s = req.session;
    limit('start-ip:'+req.ip, 25, 10*minute);
    // Throttle by role and number across devices, before deriving any keys.
    const maxStarts = operators[role]?.digest.startsWith('p1.') ? 5 : 10;
    limit('start:'+role+phone, maxStarts, 10*minute);
    let subject, credential;
    if (role !== 'customer') {
      if (role === 'tech') {
        subject = db.read().technicians.find(t => mobile(t.phone) === phone && !t.disabled && t.digest);
      } else if (operators[role]?.phone === phone) subject = operators[role];
      credential = subject?.digest;
      check(subject && await passwordMatches(password, credential, role), 401, bad, 'CREDENTIALS');
    } else {
      subject = findUser(phone);
      check(!subject?.blocked, 403, 'این حساب غیرفعال است. با پشتیبانی تماس بگیرید.');
    }
    check(current(req) === s, 401, 'لطفاً مجدداً وارد شوید.', 'SESSION');
    check(services.smsReady, 503, 'پیامک ورود هنوز در سرور تنظیم نشده است. لطفاً با پشتیبانی تماس بگیرید.');
    limit('sms:'+phone, 1, minute);
    limit('sms-hour:'+phone, 6, 60*minute);
    limit('sms-ip:'+req.ip, 12, 10*minute);
    limit('sms-all', 100, 10*minute);
    const code = String(crypto.randomInt(100000, 1000000));
    const ticket = token();
    const challenge = { ticket, phone, role, subjectId: subject?.id, credential, proof: proof(ticket, code), tries: 0, until: now() + 2*minute };
    delete s.challenge;
    s.pending = ticket;
    await services.sendCode(phone, code);
    check(s.pending === ticket && current(req) === s, 409, 'فقط آخرین کد معتبر است.');
    // A newer code for this role and phone replaces older ones, including on other devices.
    for (const item of sessions.values()) {
      if (item.challenge?.phone === phone && item.challenge.role === role) delete item.challenge;
    }
    s.challenge = challenge;
    return { ticket, expiresIn: 120, retryAfter: 60 };
  }
  function confirm(req, res) {
    const s = req.session;
    const c = s.challenge;
    const code = digits(req.body.code).trim();
    const name = text(req.body.name, 80);
    limit('verify:'+req.ip, 60, 10*minute);
    check(c && c.ticket === req.body.ticket && now() < c.until, 400, 'کد منقضی یا نامعتبر است. دوباره کد بگیرید.');
    if (++c.tries >= 5) delete s.challenge;
    check(/^\d{6}$/.test(code) && same(c.proof, proof(c.ticket, code)), 400, 'کد پیامک درست نیست.');
    delete s.challenge;
    const actor = { role: c.role, phone: c.phone, id: c.subjectId };
    if (c.role === 'customer') {
      permit(!findUser(c.phone)?.blocked);
      const user = db.change(d => {
        let u = d.users.find(x => mobile(x.phone) === c.phone);
        if (!u) {
          u = { id: id(), name: name.length >= 3 ? name : 'مشتری امداد', phone: c.phone, createdAt: now(), bonusPoints: 0, blocked: false };
          d.users.unshift(u);
        }
        if (!u.id) u.id = id();
        u.phone = c.phone;
        if (name.length >= 3) u.name = name;
        u.verified = true;
        u.lastLoginAt = now();
        return u;
      });
      Object.assign(actor, pick(user, ['id','name']));
    } else if (c.role === 'tech') {
      const tech = findTech(c.subjectId);
      permit(tech && mobile(tech.phone) === c.phone && tech.digest === c.credential);
      actor.name = tech.name;
    } else {
      actor.name = c.role === 'admin' ? 'مدیر' : 'مالک';
    }
    issue(req, res, actor, c.credential);
  }
  function revoke(role, target) {
    for (const [key, s] of sessions) {
      if (s.actor.role === role && s.actor.id === target) sessions.delete(key);
      if (s.challenge?.role === role && s.challenge.subjectId === target) delete s.challenge;
    }
  }
  return { identify, current, issue, send, confirm, revoke, passwordLogin, directStaff, technicianCredential };
}
module.exports = { sessions };
