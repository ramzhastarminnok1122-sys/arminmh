'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { shopPoint } = require('./deposits');
const { quarantine } = require('./legacy');
const { pick, id, sha, digits } = require('./common');
const defaults = require('./defaults.json');
const VERSION = defaults.__v;
const settingKeys = [...Object.keys(defaults.settings), 'brandLogo', 'brandLogoSize', 'logoSize'];
const businessLists = ['batteries', 'offers', 'services', 'slides', 'banners', 'faqs', 'areas', 'galleryCats', 'galleryItems', 'media'];
const anyCollection = [...Object.keys(defaults).filter(k => Array.isArray(defaults[k])), 'gatewayIntents', 'audit', 'retiredBatteries'];

function cleanDescription(v) {
  if (typeof v === 'string') return v
    .replace(/، آذر، کومهو(?: \(وایا باتری\))? و ای‌پلاس(?: \(دورنا باتری\))?/g, ' و آذر')
    .replace(/۹۰ تا ۲۲۵ آمپر کارپیل و کومهو/g, '۲۲۵ آمپر کارپیل')
    .replace(/(?:۹۰ تا|۱۵۰ تا|۹۰، ۱۰۰، ۱۵۰، ۲۰۰ و) ۲۲۵ آمپر(?: همیشه موجود است)?/g, '۲۲۵ آمپر کارپیل')
    .replace(/موجودی کامل آمپراژ سنگین ۲۴ ولت و ۱۲ ولت/g, 'بررسی موجودی ۲۲۵ آمپر کارپیل در فروشگاه');
  if (Array.isArray(v)) return v.map(cleanDescription);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, item]) => [k, cleanDescription(item)]));
  return v;
}
// Only business copy is updated, never locations on historical jobs, staff
// details, prices, battery capacities, phone numbers or payment records.
function removeRadius(value) {
  if (typeof value === 'string') {
    if (!/متر|km/i.test(value) || /^(?:data:|https?:|\/)/i.test(value)) return value;
    const cleaned = value.replace(/(?:تا\s*)?(?:شعاع\s*)?(?<![0-9۰-۹٠-٩])(?:[1۱١][5۵٥][0۰٠]|صد\s*و\s*پنجاه)[\s‌]*(?:[کك][یي]لو[\s‌]*متر[یي]?|km\b)/gi, '');
    if (cleaned === value) return value;
    return cleaned.trim().replace(/^پوشش$/, 'ویژه ناوگان سنگین').replace(/و محورهای$/, 'و محورهای ترانزیتی')
      .replace(/ +([.،؛!])/g, '$1').replace(/ {2,}/g, ' ').replace(/ (?:و|یا)$/, '');
  }
  if (Array.isArray(value)) return value.map(removeRadius);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,removeRadius(v)]));
}
const singleDeposit = db => db?.settings?.deposit?.amount != null;
function migrateTariff(db, previous, upgrading) {
  if (singleDeposit(previous) || upgrading) {
    const old = Number(previous.settings?.deposit?.amount ?? 0);
    if (!Number.isSafeInteger(old) || old < 0) throw Error('Invalid deposit. Check backup.');
    if (singleDeposit(previous) && old === 0) db.settings.deposit.enabled = false;
    // An administrator may have quoted their own former flat fee in the copy.
    const quotesOldPrice = value => {
      const copy = digits(value).replace(/(\d)[٬،, ](?=\d{3}\b)/g, '$1');
      for (const [,number,unit] of copy.matchAll(/(\d+)\s*(هزار|میلیون)?/g)) {
        const amount = Number(number) * (unit === 'هزار' ? 1000 : unit === 'میلیون' ? 1e6 : 1);
        if (amount === 80_000 || (old > 0 && amount === old)) return true;
      }
      return false;
    };
    const note = db.settings.deposit.note;
    if (typeof note !== 'string' || !note || note.includes('بابت حق سرویس و ایاب‌وذهاب محاسبه') || quotesOldPrice(note)) {
      db.settings.deposit.note = defaults.settings.deposit.note;
    }
    const faq = defaults.faqs.find(f => f.id === 'fq3');
    for (const row of db.faqs) {
      if (/بیعانه/.test(row.q) && (/بیعانه ثبت درخواست جهت اطمینان از حضور مشتری/.test(row.a) || quotesOldPrice(row.a))) {
        row.a = faq.a;
      }
    }
  }
  // Never adopt a guessed point for a customized address, or trust an
  // unverified shop pin from an old browser-written database.
  const knownAddress = db.settings.address === defaults.settings.address;
  const stored = previous?.settings?.shopLocation;
  if (upgrading || stored === undefined) db.settings.shopLocation = knownAddress ? defaults.settings.shopLocation : null;
  else db.settings.shopLocation = stored === null ? null : shopPoint(stored);
  for (const key of ['settings', 'homeContent', ...businessLists]) db[key] = removeRadius(db[key]);
}
function migrate(previous) {
  // The previous API accepted browser snapshots. Never import a login, role or password from one.
  if (previous && (Array.isArray(previous) || typeof previous !== 'object' ||
    !Array.isArray(previous.batteries) || Number(previous.__v) > VERSION)) throw Error('Unknown database format; file unchanged');
  const db = { ...structuredClone(defaults), ...previous };
  const upgrading = !!previous && previous.__v !== VERSION;
  for (const key of anyCollection) {
    if (!Object.hasOwn(db, key)) db[key] = [];
    if (!Array.isArray(db[key]) || db[key].some(x => !x || typeof x !== 'object' || Array.isArray(x))) throw Error(`Invalid ${key}; file unchanged`);
  }
  // An ambiguous identifier must not link a different customer's receipt, assignment or vehicle.
  for (const [list,field] of [['requests','id'],['requests','code'],['orders','id'],['users','id'],['technicians','id'],['garage','id']]) {
    const keys = db[list].map(x => x[field]).filter(Boolean);
    if (new Set(keys).size !== keys.length) throw Error(`Duplicate ${list}.${field}; verify backup before migrating`);
  }
  db.settings = { ...defaults.settings, ...pick(db.settings, settingKeys) };
  for (const k of ['deposit', 'limits', 'paymentCard']) db.settings[k] = { ...defaults.settings[k], ...pick(db.settings[k], Object.keys(defaults.settings[k])) };
  if (upgrading) {
    db.settings.missionSms = false;
    for (const r of [...db.requests, ...db.orders]) {
      delete r.ticket;
      delete r.reply;
      delete r.linkRequestId;
    }
    for (const o of db.orders) delete o.enrouteAt;
  }
  if (typeof db.settings.missionSms !== 'boolean') db.settings.missionSms = false;
  if (typeof db.settings.deposit.enabled !== 'boolean') throw Error('Invalid deposit setting');
  for (const key of ['maxActive','maxDaily']) {
    const limit = Number(db.settings.limits[key]);
    if (!Number.isSafeInteger(limit) || limit < 1) throw Error('Invalid request limits. Check backup.');
    db.settings.limits[key] = limit;
  }
  const current = new Map(db.batteries.map(b => [b.id, b]));
  if (current.size !== db.batteries.length) throw Error('Duplicate inventory ID. Check backup.');
  db.batteries = defaults.batteries.map(base => {
    const prior = current.get(base.id);
    current.delete(base.id);
    // Identifiers and prices are contractual. Missing inventory on upgrade is not proof of stock.
    const stock = prior && ['in','low','out'].includes(prior.stock) ? prior.stock : (previous ? 'out' : base.stock);
    return { ...base, ...pick(prior, ['warranty', 'cca', 'type', 'suitable', 'image']), active: prior?.active !== false, stock };
  });
  // Admin-created catalog items survive process restarts; only retired legacy entries stay archived.
  const custom = [...current.values()].filter(b => b.custom === true);
  db.batteries.push(...custom);
  db.retiredBatteries.push(...[...current.values()].filter(b => b.custom !== true));
  for (const collection of ['offers','banners']) {
    // Drop old promotions, including a label left over after the old discount fields were reset.
    db[collection] = db[collection].filter(x => !x.discountPercent && !x.code && !x.oldPrice && !x.newPrice && !x.discount &&
      !/تخفیف|کوپن|کومهو|ای[‌ ]?پلاس/.test([x.title,x.desc,x.subtitle,x.highlight].join(' ')));
    for (const x of db[collection]) for (const key of ['discount','discountPercent','code','oldPrice','newPrice']) delete x[key];
  }
  if (upgrading) {
    for (const k of ['homeContent', ...businessLists]) db[k] = cleanDescription(db[k]);
    for (const k of ['offers','services','slides','banners','faqs','galleryItems']) {
      db[k] = db[k].filter(x => !/تخفیف|کوپن|کومهو|ای[‌ ]?پلاس/.test([x.title,x.desc,x.subtitle,x.q,x.a,x.highlight].join(' ')));
    }
    if (/تخفیف|کوپن/.test(JSON.stringify(db.homeContent?.offers))) db.homeContent.offers = defaults.homeContent.offers;
    // Keep historical invoices and receipts intact, but do not rely on old staff credentials.
    delete db.techLookupSalt;
    db.technicians = db.technicians.map(t => ({ ...pick(t, ['id', 'name', 'phone', 'zone', 'rating', 'completed', 'color']), online: false }));
    db.users = db.users.map(u => ({ ...pick(u, ['id', 'name', 'phone', 'blocked', 'bonusPoints', 'createdAt', 'lastLoginAt']), verified: false }));
    for (const k of Object.keys(db)) if (/password|apiKey|secret|session|otp|token|merchant|aiConfig/i.test(k)) delete db[k];
    quarantine(db);
    db.audit = [];
  }
  migrateTariff(db, previous, upgrading);
  for (const t of db.technicians) { delete t.password; delete t.pw; }
  for (const u of db.users) { delete u.password; delete u.role; }
  db.__v = VERSION;
  db.__rev = (Number.isSafeInteger(db.__rev) ? db.__rev : 0) + (upgrading || singleDeposit(previous) ? 1 : 0);
  return db;
}

function openStorage(dir, requireExisting = false, prepareAlerts) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, 'database.json');
  const marker = path.join(dir, `.v${VERSION}-initialized`);
  const exists = fs.existsSync(file);
  if (!exists && (requireExisting || fs.existsSync(marker))) throw Error('Database missing. Restore before starting.');
  const before = exists ? fs.readFileSync(file, 'utf8') : null;
  let prev;
  try { prev = exists ? JSON.parse(before) : null; }
  catch { throw Error('Invalid database JSON. Restore before starting.'); }
  // v21 was also used by the catalogue-only build. Neither that file nor a browser-written
  // version number from an older build can opt a disk into the new trusted schema.
  if (prev?.__v === VERSION && !fs.existsSync(marker)) throw Error('Restore the complete data directory including its initialization marker.');
  if (exists && !prev) throw Error('Unreadable database. Restore before starting.');
  let current = migrate(prev);
  function persist(raw) {
    const tmp = `${file}.${id()}.tmp`;
    const fd = fs.openSync(tmp, 'wx', 0o600);
    try {
      try { fs.writeFileSync(fd, raw); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fs.renameSync(tmp, file);
    } finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
  }
  const after = JSON.stringify(current);
  if (before !== after) {
    if (exists && (prev.__v !== VERSION || singleDeposit(prev))) {
      const backup = path.join(dir, `before-v${VERSION}-${sha(before).slice(0, 16)}.bak`);
      if (!fs.existsSync(backup)) fs.writeFileSync(backup, before, { flag: 'wx', mode: 0o600 });
      if (fs.readFileSync(backup, 'utf8') !== before) throw Error('Backup mismatch');
    }
    if (!fs.existsSync(marker)) fs.writeFileSync(marker, 'single writer', {flag:'wx',mode:0o600});
    persist(after);
  }
  // Exactly one Node process owns the Liara disk. No awaits between validation and atomic commit.
  function change(fn) {
    const draft = structuredClone(current);
    const result = fn(draft);
    if (result?.then) throw Error('Database changes must be synchronous');
    // Persist only capability hashes alongside the business change. Never
    // notify until the rename succeeded. No delivery failures undo a commit.
    const afterCommit = prepareAlerts?.(current, draft);
    draft.__rev = current.__rev + 1;
    persist(JSON.stringify(draft));
    current = draft;
    if (afterCommit) {
      try { afterCommit(change); } catch { console.warn('Notification skipped'); }
    }
    return result;
  }
  return { read: () => current, change };
}
module.exports = { openStorage, businessLists, settingKeys, defaults, migrate, removeRadius };
