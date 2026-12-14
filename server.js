const express = require('express');
const path = require('path');
const https = require('https');
const http = require('http');
const fs = require('fs');
const urlMod = require('url');

// محافظ ضد کرش پردازش اصلی سرور در تمام نسخه‌های Node.js روی لیارا
process.on('uncaughtException', function (err) {
  console.error('[UNCAUGHT_EXCEPTION]', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', function (reason) {
  console.error('[UNHANDLED_REJECTION]', reason);
});

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const SEC_LOG_FILE = path.join(DATA_DIR, 'security-logs.json');

if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (e) {
    try { fs.mkdirSync(DATA_DIR); } catch (e2) {}
  }
}

/* ---------- ابزار تشخیص IP واقعی و ثبت لاگ امنیتی ---------- */
function getClientIp(req) {
  const headers = (req && req.headers) || {};
  const xff = headers['x-forwarded-for'];
  if (xff) return String(xff).split(',')[0].trim();
  if (headers['x-real-ip']) return String(headers['x-real-ip']).trim();
  if (req && req.socket && req.socket.remoteAddress) return req.socket.remoteAddress;
  if (req && req.connection && req.connection.remoteAddress) return req.connection.remoteAddress;
  return 'unknown';
}

function appendSecurityLog(entry) {
  try {
    let logs = [];
    if (fs.existsSync(SEC_LOG_FILE)) {
      try { logs = JSON.parse(fs.readFileSync(SEC_LOG_FILE, 'utf8')) || []; } catch (e) { logs = []; }
    }
    const row = Object.assign({}, entry, { at: new Date().toISOString(), ts: Date.now() });
    logs.unshift(row);
    if (logs.length > 500) logs = logs.slice(0, 500);
    const tmpSec = SEC_LOG_FILE + '.tmp';
    fs.writeFileSync(tmpSec, JSON.stringify(logs, null, 2));
    fs.renameSync(tmpSec, SEC_LOG_FILE);
  } catch (e) { /* ignore disk log errors */ }
}

function readDbSync() {
  try {
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    }
  } catch (e) {}
  return null;
}

/* صف نوشتن اتمیک (.tmp -> rename) برای جلوگیری کامل از تداخل یا خرابی JSON روی دیسک لیارا */
let dbWriteChain = Promise.resolve();
function writeDbAtomic(payloadStr) {
  dbWriteChain = dbWriteChain.catch(function () {}).then(function () {
    return new Promise(function (resolve, reject) {
      const tempFile = DB_FILE + '.tmp';
      fs.writeFile(tempFile, payloadStr, 'utf8', function (err) {
        if (err) {
          return fs.writeFile(DB_FILE, payloadStr, 'utf8', function (errFallback) {
            if (errFallback) return reject(errFallback);
            resolve();
          });
        }
        fs.rename(tempFile, DB_FILE, function (errRename) {
          if (errRename) {
            return fs.writeFile(DB_FILE, payloadStr, 'utf8', function (errFallback2) {
              if (errFallback2) return reject(errFallback2);
              resolve();
            });
          }
          resolve();
        });
      });
    });
  });
  return dbWriteChain;
}

/* ---------- اعتبارسنجی سروری ضد شماره فیک و ربات پیامک ---------- */
const smsPhoneLog = new Map();
const smsIpLog = new Map();

function normDigits(s) {
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  const ar = '٠١٢٣٤٥٦٧٨٩';
  return String(s || '')
    .replace(/[۰-۹]/g, function (d) { return String(fa.indexOf(d)); })
    .replace(/[٠-٩]/g, function (d) { return String(ar.indexOf(d)); })
    .replace(/\D/g, '');
}

function isValidRealIranMobile(raw) {
  let p = normDigits(raw);
  if (p.indexOf('989') === 0 && p.length === 12) p = '0' + p.slice(2);
  if (!/^09\d{9}$/.test(p)) return false;

  const prefix = p.slice(0, 4);
  const validPrefixes = new Set([
    '0910','0911','0912','0913','0914','0915','0916','0917','0918','0919',
    '0990','0991','0992','0993','0994','0996',
    '0930','0933','0935','0936','0937','0938','0939',
    '0900','0901','0902','0903','0904','0905',
    '0920','0921','0922','0923','0998','0999'
  ]);
  if (!validPrefixes.has(prefix)) return false;

  const sub = p.slice(4);
  if (/(\d)\1{4,}/.test(p)) return false;
  if (new Set(sub.split('')).size < 3) return false;
  if (/012345|123456|234567|345678|456789|987654|876543|765432|654321|543210/.test(p)) return false;
  if (/(\d\d)\1{2,}/.test(sub)) return false;

  return true;
}

/* ---------- فیلتر هوشمند ضد فحاشی ---------- */
const BAD_PATTERNS_FA = [
  'بیشعور', 'بی شعور', 'احمق', 'نفهم', 'کثافت', 'حرومزاده', 'حرامزاده', 'دیوث', 'پدرسگ',
  'مادرسگ', 'توله سگ', 'لاشی', 'عوضی', 'آشغال', 'اشغال', 'کلاهبردار', 'دزد', 'جنده',
  'کصکش', 'کسکش', 'کونی', 'کیر', 'کیری', 'کصشر', 'کسشر', 'گایید', 'بگا', 'پفیوز',
  'مادرجنده', 'خارکصه', 'خواهرکصه', 'بی ناموس', 'بیناموس', 'پدرصگ', 'گوه خور', 'گه خور',
  'خفه شو', 'مرتیکه', 'زنیکه', 'بی شرف', 'بیشرف', 'عنتر', 'اسکل', 'پدرسوخته'
];
const BAD_PATTERNS_EN = [
  'koskesh', 'kir', 'kooni', 'jende', 'madarjende', 'binamoos', 'bishoor', 'koloobardar',
  'fuck', 'bitch', 'asshole', 'bastard', 'dick', 'pussy', 'motherfucker', 'lashi', 'avazi'
];

function normalizeObfuscatedPersian(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF\u0640]/g, '')
    .replace(/ك/g, 'ک')
    .replace(/[يئ]/g, 'ی')
    .replace(/ة/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[0۰]/g, 'o')
    .replace(/[@4۴]/g, 'a')
    .replace(/[1!|]/g, 'i')
    .replace(/[$5۵]/g, 's')
    .replace(/[._\-*/\\+,:;~`'"()[\]{}<>|؟?!@#$%^&*=0-9۰-۹\s]+/g, '')
    .replace(/(.)\1{2,}/g, '$1');
}

const SAFE_HARBOUR_RE = /اسکله(?:‌?ها|‌?ای)?/g;

function checkProfanity(text) {
  const raw = String(text || '').trim();
  const sanitizedRaw = raw.replace(SAFE_HARBOUR_RE, ' ');
  const squashed = normalizeObfuscatedPersian(sanitizedRaw);
  for (let i = 0; i < BAD_PATTERNS_FA.length; i++) {
    const cleanW = normalizeObfuscatedPersian(BAD_PATTERNS_FA[i]);
    if (cleanW && squashed.indexOf(cleanW) !== -1) {
      return { clean: false, reason: 'استفاده از الفاظ نامناسب یا توهین‌آمیز' };
    }
  }
  for (let j = 0; j < BAD_PATTERNS_EN.length; j++) {
    if (squashed.indexOf(BAD_PATTERNS_EN[j]) !== -1) {
      return { clean: false, reason: 'استفاده از کلمات نامناسب' };
    }
  }
  if (/https?:\/\/|www\.|\.com|\.ir|t\.me\//i.test(raw)) {
    return { clean: false, reason: 'درج لینک تبلیغاتی در نظرات مجاز نیست' };
  }
  return { clean: true };
}

/* ---------- API سلامت، پروکسی نقشه بدون وی‌پی‌ان و تشخیص شبکه ---------- */
app.get('/api/health', function (req, res) {
  res.json({ ok: true, app: 'emdad-battery', version: '18.3.0', ts: Date.now() });
});

const TILE_CACHE_DIR = path.join(DATA_DIR, 'tile-cache');
if (!fs.existsSync(TILE_CACHE_DIR)) {
  try { fs.mkdirSync(TILE_CACHE_DIR, { recursive: true }); } catch (e) {}
}

function fetchBufferHttps(targetUrl, timeoutMs) {
  return new Promise(function (resolve, reject) {
    const reqUp = https.get(targetUrl, {
      headers: {
        'User-Agent': 'EmdadBatteryChabahar/17.0 (https://emdadbatteryiranian.ir)',
        'Accept': 'image/png,image/*;q=0.9,*/*;q=0.8'
      },
      timeout: timeoutMs || 6500
    }, function (upRes) {
      if (upRes.statusCode !== 200) {
        upRes.resume();
        return reject(new Error('HTTP ' + upRes.statusCode));
      }
      const chunks = [];
      upRes.on('data', function (c) { chunks.push(c); });
      upRes.on('end', function () { resolve(Buffer.concat(chunks)); });
    });
    reqUp.on('timeout', function () { reqUp.destroy(); reject(new Error('timeout')); });
    reqUp.on('error', function (e) { reject(e); });
  });
}

// پروکسی سریع کاشی‌های نقشه چابهار برای لود آنی با اینترنت عادی ایران بدون نیاز به VPN
app.get('/api/map-tile/:z/:x/:y', function (req, res) {
  const z = parseInt(req.params.z, 10);
  const x = parseInt(req.params.x, 10);
  const y = parseInt(String(req.params.y || '').replace(/\.png$/i, ''), 10);
  if (isNaN(z) || isNaN(x) || isNaN(y) || z < 0 || z > 19 || x < 0 || y < 0) {
    return res.status(400).end();
  }
  const cacheFile = path.join(TILE_CACHE_DIR, z + '_' + x + '_' + y + '.png');
  if (fs.existsSync(cacheFile)) {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=2592000');
    return res.sendFile(cacheFile);
  }
  const sub = ['a', 'b', 'c'][(x + y) % 3];
  const urls = [
    'https://' + sub + '.tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png',
    'https://' + sub + '.basemaps.cartocdn.com/rastertiles/voyager/' + z + '/' + x + '/' + y + '.png'
  ];
  fetchBufferHttps(urls[0], 5500)
    .catch(function () { return fetchBufferHttps(urls[1], 5500); })
    .then(function (buf) {
      if (buf && buf.length > 64) {
        fs.writeFile(cacheFile, buf, function () {});
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=2592000');
        return res.end(buf);
      }
      res.status(502).end();
    })
    .catch(function () {
      res.status(502).end();
    });
});

app.get('/api/reverse-geocode', function (req, res) {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!isFinite(lat) || !isFinite(lng)) return res.status(400).json({ ok: false });
  const nomUrl = 'https://nominatim.openstreetmap.org/reverse?format=json&lat=' +
    encodeURIComponent(lat.toFixed(5)) + '&lon=' + encodeURIComponent(lng.toFixed(5)) +
    '&zoom=18&addressdetails=1&accept-language=fa';
  const reqUp = https.get(nomUrl, {
    headers: { 'User-Agent': 'EmdadBatteryChabahar/16.0 (https://emdadbatteryiranian.ir)' },
    timeout: 5000
  }, function (upRes) {
    let raw = '';
    upRes.on('data', function (c) { raw += c; });
    upRes.on('end', function () {
      try {
        const parsed = JSON.parse(raw);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.json({ ok: true, display_name: parsed.display_name || '' });
      } catch (e) {
        return res.json({ ok: false });
      }
    });
  });
  reqUp.on('timeout', function () { reqUp.destroy(); res.json({ ok: false }); });
  reqUp.on('error', function () { res.json({ ok: false }); });
});

const NON_IRAN_FIRST_OCTETS = new Set([
  3,4,8,12,13,15,16,18,20,23,24,34,35,40,44,45,47,50,52,54,
  63,64,65,66,67,68,69,70,71,72,73,74,75,76,
  96,97,98,99,100,103,104,107,108,
  136,137,138,139,140,142,143,144,146,147,149,150,152,154,155,156,157,158,159,
  161,162,165,166,167,168,170,173,174,184,198,199,204,205,206,207,208,209,216
]);
const KNOWN_VPN_PREFIXES = [
  '95.216.', '116.203.', '135.181.', '148.251.', '185.220.', '195.201.',
  '172.64.', '172.65.', '172.66.', '172.67.', '172.68.', '172.69.', '172.70.', '172.71.',
  '88.198.', '78.46.', '78.47.', '5.75.', '49.12.', '49.13.', '128.140.'
];

function detectForeignOrVpnIp(ip, countryHeader) {
  if (countryHeader && countryHeader !== 'IR' && countryHeader !== 'XX') return true;
  if (countryHeader === 'IR') return false;
  const cleanIp = String(ip || '').replace(/^::ffff:/, '').trim();
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(cleanIp)) return false;
  if (cleanIp.indexOf('127.') === 0 || cleanIp.indexOf('10.') === 0 || cleanIp.indexOf('192.168.') === 0) return false;
  const o1 = Number(cleanIp.split('.')[0]);
  if (NON_IRAN_FIRST_OCTETS.has(o1)) return true;
  for (let i = 0; i < KNOWN_VPN_PREFIXES.length; i++) {
    if (cleanIp.indexOf(KNOWN_VPN_PREFIXES[i]) === 0) return true;
  }
  return false;
}

app.get('/api/client-info', function (req, res) {
  const ip = getClientIp(req);
  const headers = req.headers || {};
  const country = String(
    headers['cf-ipcountry'] ||
    headers['x-country-code'] ||
    headers['x-geo-country'] ||
    headers['ar-real-country'] ||
    ''
  ).toUpperCase().trim();

  const isForeignIp = detectForeignOrVpnIp(ip, country);
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, ipMasked: ip.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)/, '$1.$2.***.*'), country: country || null, vpnLikely: isForeignIp });
});

/* ---------- API دیتابیس + ارتقای خودکار دیتابیس قدیمی لیارا به v14 ---------- */
const V14_CLEAN_SLIDES = [
  {
    id: 'sl1',
    order: 1,
    active: true,
    badge: 'امداد شبانه‌روزی در محل',
    title: 'اعزام فوری واحد سیار با تست دیجیتال رایگان دینام و برق',
    subtitle: 'حضور سریع در تمام محله‌های چابهار، منطقه آزاد، کنارک و تیس؛ عیب‌یابی دقیق پیش از تعویض باتری.',
    ctaText: 'ثبت درخواست امداد فوری',
    link: '/emergency',
    image: '/assets/images/slide-real-night-rescue.webp'
  },
  {
    id: 'sl2',
    order: 2,
    active: true,
    badge: 'باتری‌های اصلی با گارانتی شرکتی',
    title: 'عرضه مستقیم باتری آکبند کارپیل، آذر، کومهو و ای‌پلاس',
    subtitle: 'مناسب شرایط آب‌وهوایی گرم و شرجی چابهار از ۵۰ تا ۲۲۵ آمپر همراه با نصب استاندارد در محل شما.',
    ctaText: 'مشاهده کاتالوگ و قیمت‌ها',
    link: '/batteries',
    image: '/assets/images/offer-free-install.webp'
  },
  {
    id: 'sl3',
    order: 3,
    active: true,
    badge: 'ویژه اسکله، لنج و ناوگان سنگین',
    title: 'تأمین باتری‌های آمپر بالا برای کامیون، تریلی و شناورها',
    subtitle: 'پشتیبانی تخصصی اسکله شهید بهشتی، شیلات و محور ترانزیتی چابهار تا پایانه مرزی ریمدان.',
    ctaText: 'مشاهده باتری‌های سنگین',
    link: '/batteries',
    image: '/assets/images/slide-real-marine-dock.webp'
  },
  {
    id: 'sl4',
    order: 4,
    active: true,
    badge: 'انبار مرکزی چابهار',
    title: 'موجودی کامل باتری‌های تاریخ روز با برگه ضمانت معتبر',
    subtitle: 'تحویل باتری پلمپ با تاریخ تولید جدید و تست سلامت شارژ پس از نصب در حضور مشتری.',
    ctaText: 'مشاهده خدمات و تضمین‌ها',
    link: '/offers',
    image: '/assets/images/gallery-warehouse-stacks.webp'
  }
];

const V14_CLEAN_OFFERS = [
  {
    id: 'of1',
    active: true,
    badge: 'تعهد خدمات در محل',
    title: 'ارسال، نصب تخصصی و تست دیجیتال دینام در محل',
    subtitle: 'عیب‌یابی کامل سیستم شارژ و استارت پیش از تعویض باتری در سراسر چابهار و کنارک',
    desc: 'تکنسین‌های ما پیش از تعویض باتری، سلامت دینام، استارت و برق‌دزدی خودرو را با دستگاه دیجیتال بررسی می‌کنند تا در صورت سالم بودن باتری، هزینه اضافی به شما تحمیل نشود.',
    ctaText: 'درخواست اعزام تکنسین',
    link: '/emergency',
    code: '',
    discountPercent: 0,
    image: '/assets/images/offer-free-install.webp'
  },
  {
    id: 'of2',
    active: true,
    badge: 'اصالت و تاریخ تولید روز',
    title: 'باتری‌های آکبند با ضمانت‌نامه رسمی شرکتی',
    subtitle: 'موجودی کامل برندهای کارپیل (اشجع)، آذر، کومهو و ای‌پلاس از ۵۰ تا ۲۲۵ آمپر',
    desc: 'تمامی باتری‌ها با کارتن پلمپ، تاریخ تولید جدید و گارانتی معتبر کارخانه عرضه شده و متناسب با گرما و رطوبت جنوب انتخاب شده‌اند.',
    ctaText: 'مشاهده لیست باتری‌ها',
    link: '/batteries',
    code: '',
    discountPercent: 0,
    image: '/assets/images/offer-boxes-lineup.webp'
  },
  {
    id: 'of3',
    active: true,
    badge: 'پوشش جاده‌ای و بندری',
    title: 'پشتیبانی تخصصی خودروهای سنگین، تریلی و شناورها',
    subtitle: 'امدادرسانی در اسکله‌ها، منطقه آزاد و محور ترانزیتی چابهار به مرز ریمدان',
    desc: 'تأمین و نصب باتری‌های ۹۰ تا ۲۲۵ آمپر جفت و تک برای کشنده‌ها، کامیون‌ها، اتوبوس‌ها و لنج‌های صیادی و تجاری به صورت شبانه‌روزی.',
    ctaText: 'ثبت درخواست امداد جاده‌ای',
    link: '/emergency',
    code: '',
    discountPercent: 0,
    image: '/assets/images/offer-heavy-rimdan.webp'
  }
];

const V19_OFFICIAL_BATTERIES = [
  { id: 'bt-azar-50', brand: 'آذر باتری', model: 'AZAR ۵۰ آمپر', capacity: 50, cca: 450, type: '', warranty: 14, price: 5350000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، ساینا، ام‌وی‌ام ۱۱۰، ماتیز', image: '/assets/images/bat-azar-50.webp', order: 1, active: true },
  { id: 'bt-azar-55', brand: 'آذر باتری', model: 'AZAR ۵۵ آمپر', capacity: 55, cca: 480, type: '', warranty: 14, price: 5850000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، پژو ۲۰۶، ۲۰۷، رانا', image: '/assets/images/bat-azar-55.webp', order: 2, active: true },
  { id: 'bt-azar-60', brand: 'آذر باتری', model: 'AZAR ۶۰ آمپر', capacity: 60, cca: 540, type: '', warranty: 14, price: 6450000, oldPrice: null, stock: 'in', suitable: 'پژو ۲۰۶، ۲۰۷، رانا، ال۹۰، برلیانس، جک J4، ام‌وی‌ام', image: '/assets/images/bat-azar-60.webp', order: 3, active: true },
  { id: 'bt-azar-66', brand: 'آذر باتری', model: 'AZAR ۶۶ آمپر', capacity: 66, cca: 590, type: '', warranty: 14, price: 7050000, oldPrice: null, stock: 'in', suitable: 'پژو ۴۰۵، پارس، سمند، دنا، سورن، تارا، شاهین', image: '/assets/images/bat-azar-66.webp', order: 4, active: true },
  { id: 'bt-azar-70', brand: 'آذر باتری', model: 'AZAR ۷۰ آمپر', capacity: 70, cca: 630, type: '', warranty: 14, price: 7500000, oldPrice: null, stock: 'in', suitable: 'سمند EF7، دنا پلاس، پژو پارس، زانتیا، سراتو، جک S5', image: '/assets/images/bat-azar-70.webp', order: 5, active: true },
  { id: 'bt-azar-74', brand: 'آذر باتری', model: 'AZAR ۷۴ آمپر', capacity: 74, cca: 680, type: '', warranty: 14, price: 7900000, oldPrice: null, stock: 'in', suitable: 'زانتیا، ماکسیما، اپتیما، سانتافه، توسان، تیگو ۷، هایلوکس', image: '/assets/images/bat-azar-74.webp', order: 6, active: true },
  { id: 'bt-azar-90', brand: 'آذر باتری', model: 'AZAR ۹۰ آمپر نیمه‌سنگین', capacity: 90, cca: 780, type: '', warranty: 12, price: 9700000, oldPrice: null, stock: 'in', suitable: 'پاترول، رونیز، پیکاپ، لندکروز، نیسان دیزل، ایسوزو سبک', image: '/assets/images/bat-azar-90.webp', order: 7, active: true },
  { id: 'bt-azar-100', brand: 'آذر باتری', model: 'AZAR ۱۰۰ آمپر سنگین', capacity: 100, cca: 850, type: '', warranty: 12, price: 10750000, oldPrice: null, stock: 'in', suitable: 'ایسوزو ۶ تن، خاور، مینی‌بوس، لندکروز، دیزل ژنراتور', image: '/assets/images/bat-azar-100.webp', order: 8, active: true },
  { id: 'bt-azar-150', brand: 'آذر باتری', model: 'AZAR ۱۵۰ آمپر سنگین', capacity: 150, cca: 1050, type: '', warranty: 12, price: 16500000, oldPrice: null, stock: 'in', suitable: 'کامیون بنز تک و جفت، بادسان، اتوبوس، تراکتور سنگین، لنج سبک', image: '/assets/images/bat-azar-150.webp', order: 9, active: true },
  { id: 'bt-carpile-50', brand: 'کارپیل (اشجع)', model: 'CARPILE ۵۰ آمپر', capacity: 50, cca: 470, type: '', warranty: 16, price: 5850000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، ساینا، ام‌وی‌ام ۱۱۰', image: '/assets/images/bat-carpile-50.webp', order: 10, active: true },
  { id: 'bt-carpile-55', brand: 'کارپیل (اشجع)', model: 'CARPILE ۵۵ آمپر', capacity: 55, cca: 500, type: '', warranty: 16, price: 6450000, oldPrice: null, stock: 'in', suitable: 'کوییک، ساینا، پژو ۲۰۶، ۲۰۷، رانا پلاس', image: '/assets/images/bat-carpile-55.webp', order: 11, active: true },
  { id: 'bt-carpile-60', brand: 'کارپیل (اشجع)', model: 'CARPILE ۶۰ آمپر', capacity: 60, cca: 560, type: '', warranty: 16, price: 6950000, oldPrice: null, stock: 'in', suitable: 'پژو ۲۰۶، ۲۰۷، ال۹۰، ساندرو، برلیانس، آریو', image: '/assets/images/bat-carpile-60.webp', order: 12, active: true },
  { id: 'bt-carpile-66', brand: 'کارپیل (اشجع)', model: 'CARPILE ۶۶ آمپر', capacity: 66, cca: 610, type: '', warranty: 16, price: 7700000, oldPrice: null, stock: 'in', suitable: 'پژو پارس، ۴۰۵، سمند، دنا، تارا، شاهین، جک J5', image: '/assets/images/bat-carpile-66.webp', order: 13, active: true },
  { id: 'bt-carpile-70', brand: 'کارپیل (اشجع)', model: 'CARPILE ۷۰ آمپر', capacity: 70, cca: 650, type: '', warranty: 16, price: 8150000, oldPrice: null, stock: 'in', suitable: 'دنا پلاس توربو، سمند سورن، پژو پارس، مزدا ۳، سراتو، چری تیگو ۵', image: '/assets/images/bat-carpile-70.webp', order: 14, active: true },
  { id: 'bt-carpile-74', brand: 'کارپیل (اشجع)', model: 'CARPILE ۷۴ آمپر', capacity: 74, cca: 700, type: '', warranty: 16, price: 8700000, oldPrice: null, stock: 'in', suitable: 'سوناتا، آزرا، سانتافه، اسپورتیج، فیدلیتی، دیگنیتی، هایلوکس', image: '/assets/images/bat-carpile-74.webp', order: 15, active: true },
  { id: 'bt-carpile-90', brand: 'کارپیل (اشجع)', model: 'CARPILE ۹۰ آمپر نیمه‌سنگین', capacity: 90, cca: 800, type: '', warranty: 14, price: 10500000, oldPrice: null, stock: 'in', suitable: 'پاترول، رونیز، پیکاپ ریچ، کاپرا، ایسوزو، کلوت، آمیکو', image: '/assets/images/bat-carpile-90.webp', order: 16, active: true },
  { id: 'bt-carpile-100', brand: 'کارپیل (اشجع)', model: 'CARPILE ۱۰۰ آمپر سنگین', capacity: 100, cca: 880, type: '', warranty: 14, price: 11750000, oldPrice: null, stock: 'in', suitable: 'ایسوزو ۶ و ۸ تن، هیوندای مایتی، خاور، لندکروز دیزل، قایق موتوری', image: '/assets/images/bat-carpile-100.webp', order: 17, active: true },
  { id: 'bt-carpile-150', brand: 'کارپیل (اشجع)', model: 'CARPILE ۱۵۰ آمپر سنگین', capacity: 150, cca: 1100, type: '', warranty: 14, price: 18000000, oldPrice: null, stock: 'in', suitable: 'کامیون ۱۰ تن و جفت، اتوبوس بین‌شهری، لودر، لنج صیادی', image: '/assets/images/bat-carpile-150.webp', order: 18, active: true },
  { id: 'bt-carpile-200', brand: 'کارپیل (اشجع)', model: 'CARPILE ۲۰۰ آمپر فوق‌سنگین', capacity: 200, cca: 1300, type: '', warranty: 14, price: 23500000, oldPrice: null, stock: 'in', suitable: 'تریلی و کشنده (ولوو FH، اسکانیا، داف، رنو)، لنج تجاری و شناور', image: '/assets/images/bat-carpile-200.webp', order: 19, active: true },
  { id: 'bt-carpile-225', brand: 'کارپیل (اشجع)', model: 'CARPILE ۲۲۵ آمپر فوق‌سنگین', capacity: 225, cca: 1450, type: '', warranty: 14, price: 26300000, oldPrice: null, stock: 'in', suitable: 'کشنده‌های سنگین ترانزیتی مرز ریمدان، ولوو، اسکانیا، لنج‌های بزرگ صیادی و ژنراتور صنعتی', image: '/assets/images/bat-carpile-225.webp', order: 20, active: true },
  { id: 'bt-aplus-60', brand: 'ای‌پلاس (دورنا باتری)', model: 'A-PLUS ۶۰ آمپر', capacity: 60, cca: 550, type: '', warranty: 15, price: 6850000, oldPrice: null, stock: 'in', suitable: 'پژو ۲۰۶، ۲۰۷، ال۹۰، برلیانس، رانا، ساینا و کوییک', image: '/assets/images/bat-aplus-60.webp', order: 21, active: true },
  { id: 'bt-aplus-74', brand: 'ای‌پلاس (دورنا باتری)', model: 'A-PLUS ۷۴ آمپر', capacity: 74, cca: 690, type: '', warranty: 15, price: 8550000, oldPrice: null, stock: 'in', suitable: 'پژو پارس، سمند، دنا پلاس، زانتیا، سانتافه، تیگو ۷ و جک S5', image: '/assets/images/bat-aplus-74.webp', order: 22, active: true },
  { id: 'bt-kumho-225', brand: 'کومهو (وایا باتری)', model: 'KUMHO Heavy Duty ۲۲۵ آمپر', capacity: 225, cca: 1480, type: '', warranty: 14, price: 26300000, oldPrice: null, stock: 'in', suitable: 'ویژه تریلی و کشنده‌های سنگین ترانزیتی ریمدان، کمپرسی، لنج صیادی و دیزل ژنراتور', image: '/assets/images/bat-kumho-225.webp', order: 23, active: true }
];

const OFFICIAL_CHART_PRICES_SRV = {
  'bt-azar-50': 5350000,
  'bt-azar-55': 5850000,
  'bt-azar-60': 6450000,
  'bt-azar-66': 7050000,
  'bt-azar-70': 7500000,
  'bt-azar-74': 7900000,
  'bt-carpile-50': 5850000,
  'bt-carpile-55': 6450000,
  'bt-carpile-60': 6950000,
  'bt-carpile-66': 7700000,
  'bt-carpile-70': 8150000,
  'bt-carpile-225': 26300000
};

const LEGACY_BATTERY_IDS_SRV = { bt1: 1, bt2: 1, bt3: 1, bt4: 1, bt5: 1, bt6: 1, bt7: 1, bt8: 1 };
const LEGACY_OFFER_CODES_SRV = { CHB15: 1, FREEINSTALL: 1, SAFAR30: 1 };

const V19_CLEAN_BANNERS = [
  {
    id: 'bn1',
    title: 'فروش مستقیم انواع باتری سبک و سنگین — ارسال و نصب رایگان',
    subtitle: 'پوشش کامل چابهار، منطقه آزاد، کنارک و مرز ریمدان به همراه تست دیجیتال دینام در محل',
    discount: '',
    imageDesktop: '/assets/images/offer-banner-wide.webp',
    imageMobile: '/assets/images/offer-banner-wide.webp',
    link: '/batteries',
    order: 1,
    active: true
  }
];

const V19_HOME_OFFERS_SEC = {
  enabled: true,
  title: 'مزایا و ضمانت‌های خرید مستقیم',
  desc: 'خدمات واقعی و بدون هزینه پنهان؛ ارسال، نصب تخصصی و تست دیجیتال دینام رایگان با گارانتی معتبر شرکتی.'
};

function sanitizeDbNoFakePricing(dbObj) {
  if (!dbObj || typeof dbObj !== 'object') return dbObj;
  let mutated = false;
  if (Array.isArray(dbObj.batteries)) {
    dbObj.batteries = dbObj.batteries.map(function (b) {
      if (!b || typeof b !== 'object') return b;
      let clean = b;
      if (!Number.isFinite(Number(b.price)) || Number(b.price) <= 0) {
        clean = Object.assign({}, clean, { active: false, stock: 'out' });
        mutated = true;
      }
      if (clean.oldPrice !== null && clean.oldPrice !== undefined) {
        clean = Object.assign({}, clean, { oldPrice: null });
        mutated = true;
      }
      return clean;
    });
  }
  if (Array.isArray(dbObj.offers)) {
    const filteredOffers = [];
    for (let i = 0; i < dbObj.offers.length; i++) {
      const o = dbObj.offers[i];
      if (!o || typeof o !== 'object') continue;
      const codeStr = String(o.code || '').trim().toUpperCase();
      if (LEGACY_OFFER_CODES_SRV[codeStr] || /آفر ویژه/.test(String(o.title || ''))) {
        mutated = true;
        continue;
      }
      const rawHl = o.highlight !== undefined ? o.highlight : (o.badge || '');
      const cleanHl = /آفر|تخفیف/.test(String(rawHl || '')) ? '' : rawHl;
      if (o.code || Number(o.discountPercent || 0) > 0 || o.oldPrice != null || o.newPrice != null || cleanHl !== o.highlight) {
        mutated = true;
        filteredOffers.push(Object.assign({}, o, {
          code: '',
          discountPercent: 0,
          oldPrice: null,
          newPrice: null,
          ribbonEnabled: o.ribbonEnabled !== false,
          highlight: cleanHl
        }));
      } else {
        filteredOffers.push(o);
      }
    }
    dbObj.offers = filteredOffers;
  }
  if (Array.isArray(dbObj.banners)) {
    dbObj.banners = dbObj.banners.map(function (bn) {
      if (!bn || typeof bn !== 'object') return bn;
      if (bn.discount) {
        mutated = true;
        return Object.assign({}, bn, { discount: '' });
      }
      return bn;
    });
  }
  return { db: dbObj, mutated: mutated };
}

function upgradeServerDbIfNeeded(db) {
  if (!db || typeof db !== 'object') return { db: db, upgraded: false };
  const ver = Number(db.__v) || 0;
  if (ver >= 19) {
    const copy = Object.assign({}, db);
    const san = sanitizeDbNoFakePricing(copy);
    return { db: san.db, upgraded: san.mutated };
  }

  const out = Object.assign({}, db);
  if (ver < 16) {
    if (!out.homeContent || typeof out.homeContent !== 'object') out.homeContent = {};
    const prevHero = (out.homeContent && out.homeContent.hero) ? out.homeContent.hero : {};
    out.homeContent.hero = Object.assign({}, prevHero, {
      heroMode: 'image',
      bgDesktop: '/assets/images/hero-sign-desktop.webp?v=16',
      bgMobile: '/assets/images/hero-sign-mobile.webp?v=16',
      overlayColor: '#011542',
      overlayOpacity: 24,
      overlayBlur: 0,
      cta1: prevHero.cta1 || 'درخواست امداد فوری',
      cta2: 'مشاهده لیست قیمت باتری‌ها'
    });
    out.slides = V14_CLEAN_SLIDES;
  }

  // همگام‌سازی قطعی باتری‌ها با لیست رسمی کارپیل (اشجع) و آذر و حذف کامل قیمت قبل (oldPrice)
  const curBats = Array.isArray(out.batteries) ? out.batteries : [];
  let hasLegacy = curBats.length === 0;
  let hasAzar50 = false;
  for (let i = 0; i < curBats.length; i++) {
    const item = curBats[i];
    if (!item || LEGACY_BATTERY_IDS_SRV[item.id]) hasLegacy = true;
    if (item && item.id === 'bt-azar-50') hasAzar50 = true;
  }
  if (hasLegacy || !hasAzar50) {
    out.batteries = V19_OFFICIAL_BATTERIES.map(function (bb) { return Object.assign({}, bb, { oldPrice: null }); });
  } else {
    const baseById = {};
    for (let j = 0; j < V19_OFFICIAL_BATTERIES.length; j++) {
      baseById[V19_OFFICIAL_BATTERIES[j].id] = V19_OFFICIAL_BATTERIES[j];
    }
    const synced = [];
    const seen = {};
    for (let k = 0; k < V19_OFFICIAL_BATTERIES.length; k++) {
      const bb = V19_OFFICIAL_BATTERIES[k];
      seen[bb.id] = 1;
      let prev = null;
      for (let m = 0; m < curBats.length; m++) {
        if (curBats[m] && curBats[m].id === bb.id) { prev = curBats[m]; break; }
      }
      if (!prev) {
        synced.push(Object.assign({}, bb, { oldPrice: null }));
      } else {
        const isDataImg = typeof prev.image === 'string' && prev.image.indexOf('data:') === 0;
        const chartPrice = OFFICIAL_CHART_PRICES_SRV[bb.id];
        synced.push(Object.assign({}, bb, {
          price: chartPrice || (Number(prev.price) > 0 ? Number(prev.price) : bb.price),
          oldPrice: null,
          stock: prev.stock || bb.stock,
          active: prev.active !== false,
          image: isDataImg ? prev.image : bb.image
        }));
      }
    }
    for (let x = 0; x < curBats.length; x++) {
      const ext = curBats[x];
      if (ext && ext.id && !LEGACY_BATTERY_IDS_SRV[ext.id] && !baseById[ext.id] && !seen[ext.id]) {
        synced.push(Object.assign({}, ext, { oldPrice: null }));
      }
    }
    out.batteries = synced;
  }

  out.offers = V14_CLEAN_OFFERS.map(function (o) {
    return Object.assign({}, o, {
      code: '',
      discountPercent: 0,
      oldPrice: null,
      newPrice: null,
      ribbonEnabled: true,
      highlight: o.badge || ''
    });
  });
  out.banners = V19_CLEAN_BANNERS.map(function (bn) { return Object.assign({}, bn); });
  out.slides = V14_CLEAN_SLIDES.map(function (sl) {
    return Object.assign({}, sl, { showText: sl.showText !== false });
  });

  if (!out.homeContent || typeof out.homeContent !== 'object') out.homeContent = {};
  const curOffSec = out.homeContent.offers || {};
  if (
    !curOffSec.title ||
    /آفر|تخفیف/.test(String(curOffSec.title || '')) ||
    /آفر|تخفیف/.test(String(curOffSec.desc || '')) ||
    /آفر|تخفیف/.test(String(curOffSec.badge || ''))
  ) {
    out.homeContent.offers = Object.assign({}, V19_HOME_OFFERS_SEC);
  }

  out.__v = 19;
  out.settings = Object.assign({}, out.settings || {});
  const oldBrands = ['امداد باطری شبانه‌روزی چابهار', 'امداد باتری شبانه‌روزی چابهار', 'امداد باتری چابهار', 'امداد باطری چابهار', ''];
  if (oldBrands.indexOf(String(out.settings.brandName || '').trim()) !== -1) {
    out.settings.brandName = 'امداد باتری ایرانیان';
  }
  if (oldBrands.indexOf(String(out.settings.brandShort || '').trim()) !== -1) {
    out.settings.brandShort = 'امداد باتری ایرانیان';
  }
  if (out.settings.payCard && oldBrands.indexOf(String(out.settings.payCard.holder || '').trim()) !== -1) {
    out.settings.payCard = Object.assign({}, out.settings.payCard, { holder: 'امداد باتری ایرانیان' });
  }
  if (out.settings.creatorCreditEnabled === undefined) out.settings.creatorCreditEnabled = true;
  if (!out.settings.creatorPrefix) out.settings.creatorPrefix = 'ساخته شده توسط';
  if (out.settings.creatorName === undefined) out.settings.creatorName = 'آقای آرمین محمدی';

  sanitizeDbNoFakePricing(out);
  return { db: out, upgraded: true };
}

// ارتقای خودکار دیتابیس دیسک لیارا در همان لحظه بوت سرور
(function bootUpgradeDiskDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const bootRaw = readDbSync();
      if (bootRaw) {
        const bootRes = upgradeServerDbIfNeeded(bootRaw);
        if (bootRes.upgraded) {
          writeDbAtomic(JSON.stringify(bootRes.db)).catch(function () {});
        }
      }
    }
  } catch (e) {}
})();

app.get('/api/db', function (req, res) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  if (fs.existsSync(DB_FILE)) {
    const rawDb = readDbSync();
    if (rawDb) {
      const resUp = upgradeServerDbIfNeeded(rawDb);
      if (resUp.upgraded) {
        writeDbAtomic(JSON.stringify(resUp.db)).catch(function () {});
      }
      return res.json(resUp.db);
    }
  }
  res.json(null);
});

const STATUS_RANK_SRV = { new: 0, reviewing: 1, assigned: 2, enroute: 3, arrived: 4, done: 5 };
const TX_COLLECTIONS = ['requests', 'orders', 'payments', 'users', 'garage', 'messages', 'reviews'];

function itemTs(x) {
  if (!x || typeof x !== 'object') return 0;
  return Number(x.updatedAt || x.doneAt || x.arrivedAt || x.enrouteAt || x.paidAt || x.createdAt || x.at || 0);
}

function mergeUniqueArrayByKey(a, b, keyFn, sortFn) {
  const map = new Map();
  const listA = Array.isArray(a) ? a : [];
  const listB = Array.isArray(b) ? b : [];
  for (let i = 0; i < listA.length; i++) {
    const it = listA[i];
    if (it && typeof it === 'object') map.set(keyFn(it, 'a' + i), it);
  }
  for (let j = 0; j < listB.length; j++) {
    const it2 = listB[j];
    if (it2 && typeof it2 === 'object') {
      const k = keyFn(it2, 'b' + j);
      const prev = map.get(k);
      map.set(k, prev ? Object.assign({}, prev, it2) : it2);
    }
  }
  const out = Array.from(map.values());
  if (sortFn) out.sort(sortFn);
  return out;
}

function mergeRequestRecord(diskReq, incReq, isStaleBase) {
  const dTs = itemTs(diskReq);
  const iTs = itemTs(incReq);
  const incNewer = iTs > dTs || (!isStaleBase && iTs === dTs);
  const merged = incNewer ? Object.assign({}, diskReq, incReq) : Object.assign({}, incReq, diskReq);

  merged.chat = mergeUniqueArrayByKey(
    diskReq.chat,
    incReq.chat,
    function (m, fb) { return String(m.id || (m.at + ':' + (m.text || '')) || fb); },
    function (x, y) { return Number(x.at || 0) - Number(y.at || 0); }
  );
  merged.timeline = mergeUniqueArrayByKey(
    diskReq.timeline,
    incReq.timeline,
    function (t, fb) { return String(t.status || fb); },
    function (x, y) { return Number(x.at || 0) - Number(y.at || 0); }
  );
  if (Array.isArray(diskReq.internalNotes) || Array.isArray(incReq.internalNotes)) {
    merged.internalNotes = mergeUniqueArrayByKey(
      diskReq.internalNotes,
      incReq.internalNotes,
      function (n, fb) { return String(n.id || (n.at + ':' + (n.text || '')) || fb); },
      function (x, y) { return Number(x.at || 0) - Number(y.at || 0); }
    );
  }

  const clearReport = Boolean(incReq.__clearReport && Number(incReq.reportOverrideAt || 0) > dTs);
  if (diskReq.report && !incReq.report && !clearReport) {
    merged.report = diskReq.report;
  } else if (diskReq.report && incReq.report) {
    merged.report = Number(incReq.report.at || 0) > Number(diskReq.report.at || 0) ? incReq.report : diskReq.report;
  }

  const dDep = diskReq.deposit || {};
  const iDep = incReq.deposit || {};
  const dDepSettled = Boolean(dDep.paid || dDep.status === 'approved' || dDep.status === 'waived');
  const iDepSettled = Boolean(iDep.paid || iDep.status === 'approved' || iDep.status === 'waived');
  const depositOverride = Number(incReq.depositOverrideAt || 0) > dTs;
  if (dDepSettled && !depositOverride) merged.deposit = dDep;
  else if (dDepSettled && !iDepSettled) merged.deposit = dDep;

  const invoiceOverride = Number(incReq.invoiceOverrideAt || 0) > dTs && incReq.invoiceRejected === true;
  if (diskReq.invoicePaid && !invoiceOverride) {
    merged.invoicePaid = true;
    merged.invoiceRejected = false;
    merged.paymentRef = incReq.paymentRef || diskReq.paymentRef;
    merged.paidAt = incReq.paidAt || diskReq.paidAt;
  } else if (incReq.invoicePaid) {
    merged.invoicePaid = true;
    merged.invoiceRejected = false;
    merged.paymentRef = incReq.paymentRef || diskReq.paymentRef;
    merged.paidAt = incReq.paidAt || diskReq.paidAt;
  }

  const dRank = STATUS_RANK_SRV[diskReq.status] != null ? STATUS_RANK_SRV[diskReq.status] : 0;
  const iRank = STATUS_RANK_SRV[incReq.status] != null ? STATUS_RANK_SRV[incReq.status] : 0;
  const statusOverride = Number(incReq.adminStatusOverrideAt || 0) > dTs && incReq.adminStatusOverride === incReq.status;
  if (!statusOverride && dRank > iRank) {
    merged.status = diskReq.status;
    merged.technicianId = diskReq.technicianId !== undefined ? diskReq.technicianId : merged.technicianId;
    merged.enrouteAt = diskReq.enrouteAt || merged.enrouteAt;
    merged.arrivedAt = diskReq.arrivedAt || merged.arrivedAt;
    merged.doneAt = diskReq.doneAt || merged.doneAt;
  }
  merged.updatedAt = Math.max(dTs, iTs, Number(merged.updatedAt || 0));
  return merged;
}

function isOrderPaid(o) {
  if (!o) return false;
  const st = String(o.status || '');
  return Boolean(o.paid || o.paymentRef || o.paidAt || st.indexOf('پرداخت شد') === 0);
}

function mergeOrderRecord(diskOrd, incOrd, isStaleBase) {
  const dTs = itemTs(diskOrd);
  const iTs = itemTs(incOrd);
  const incNewer = iTs > dTs || (!isStaleBase && iTs === dTs);
  const merged = incNewer ? Object.assign({}, diskOrd, incOrd) : Object.assign({}, incOrd, diskOrd);
  if (isOrderPaid(diskOrd) && !isOrderPaid(incOrd)) {
    merged.paid = true;
    merged.paymentRef = incOrd.paymentRef || diskOrd.paymentRef;
    merged.paidAt = incOrd.paidAt || diskOrd.paidAt;
    if (!String(merged.status || '').startsWith('پرداخت شد') && !['ارسال شد', 'تحویل و نصب شد'].includes(merged.status)) {
      merged.status = 'پرداخت شد — در حال آماده‌سازی';
    }
  }
  merged.updatedAt = Math.max(dTs, iTs, Number(merged.updatedAt || 0));
  return merged;
}

function mergeCollection(collName, diskArr, incArr, deletedSet, isStaleBase) {
  const dList = Array.isArray(diskArr) ? diskArr : [];
  const iList = Array.isArray(incArr) ? incArr : [];
  const dMap = new Map();
  for (let i = 0; i < dList.length; i++) {
    const it = dList[i];
    if (it && it.id && !deletedSet.has(collName + ':' + it.id)) dMap.set(it.id, it);
  }
  const seenIds = new Set();
  const seenPayRefs = new Set();
  const out = [];

  function pushItem(rec) {
    if (!rec || !rec.id || deletedSet.has(collName + ':' + rec.id) || seenIds.has(rec.id)) return;
    if (collName === 'payments' && (rec.trackId || rec.refNumber)) {
      const pKey = String(rec.kind || '') + ':' + String(rec.refId || '') + ':' + String(rec.trackId || rec.refNumber);
      if (seenPayRefs.has(pKey)) return;
      seenPayRefs.add(pKey);
    }
    seenIds.add(rec.id);
    out.push(rec);
  }

  for (let j = 0; j < iList.length; j++) {
    const inc = iList[j];
    if (!inc || !inc.id || deletedSet.has(collName + ':' + inc.id)) continue;
    const disk = dMap.get(inc.id);
    if (!disk) {
      pushItem(inc);
    } else if (collName === 'requests') {
      pushItem(mergeRequestRecord(disk, inc, isStaleBase));
    } else if (collName === 'orders') {
      pushItem(mergeOrderRecord(disk, inc, isStaleBase));
    } else {
      const incNewer = itemTs(inc) > itemTs(disk) || (!isStaleBase && itemTs(inc) === itemTs(disk));
      pushItem(incNewer ? Object.assign({}, disk, inc) : Object.assign({}, inc, disk));
    }
  }
  dMap.forEach(function (diskItem, id) {
    if (!seenIds.has(id)) pushItem(diskItem);
  });
  return out;
}

function mergeDbPayloads(diskDb, incomingRaw) {
  const now = Date.now();
  const incoming = Object.assign({}, incomingRaw);
  const changedKeys = Array.isArray(incoming.__changedKeys) ? incoming.__changedKeys : null;
  const baseRev = Number(incoming.__baseRev) || 0;
  const forceReset = Boolean(incoming.__forceReset);
  delete incoming.__changedKeys;
  delete incoming.__baseRev;
  delete incoming.__forceReset;

  if (!diskDb || typeof diskDb !== 'object' || forceReset) {
    incoming.__rev = (diskDb && Number(diskDb.__rev) ? Number(diskDb.__rev) : 0) + 1;
    incoming.__deleted = [];
    sanitizeDbNoFakePricing(incoming);
    return incoming;
  }

  const diskRev = Number(diskDb.__rev) || 0;
  const isStaleBase = diskRev > 0 && baseRev < diskRev;
  const changedSet = changedKeys ? new Set(changedKeys) : null;

  const delCombined = []
    .concat(Array.isArray(diskDb.__deleted) ? diskDb.__deleted : [])
    .concat(Array.isArray(incoming.__deleted) ? incoming.__deleted : [])
    .filter(function (d) { return d && d.coll && d.id && (now - Number(d.at || now)) < 24 * 3600 * 1000; });
  const delMap = new Map();
  for (let i = 0; i < delCombined.length; i++) {
    const entry = delCombined[i];
    delMap.set(entry.coll + ':' + entry.id, entry);
  }
  const deletedList = Array.from(delMap.values()).slice(-300);
  const deletedSet = new Set(deletedList.map(function (d) { return d.coll + ':' + d.id; }));

  const out = Object.assign({}, diskDb);
  const allKeys = new Set(Object.keys(diskDb).concat(Object.keys(incoming)));
  allKeys.forEach(function (k) {
    if (k === '__rev' || k === '__deleted') return;
    if (TX_COLLECTIONS.indexOf(k) !== -1) {
      out[k] = mergeCollection(k, diskDb[k], incoming[k], deletedSet, isStaleBase);
      return;
    }
    if (isStaleBase && changedSet && !changedSet.has(k) && diskDb[k] !== undefined) {
      out[k] = diskDb[k];
      return;
    }
    if (incoming[k] !== undefined) {
      if (Array.isArray(incoming[k])) {
        out[k] = incoming[k].filter(function (it) {
          return !(it && it.id && deletedSet.has(k + ':' + it.id));
        });
      } else {
        out[k] = incoming[k];
      }
    }
  });

  out.__v = Math.max(Number(diskDb.__v) || 19, Number(incoming.__v) || 19, 19);
  out.__rev = diskRev + 1;
  out.__deleted = deletedList;
  sanitizeDbNoFakePricing(out);
  return out;
}

app.post('/api/db', function (req, res) {
  if (!req.body || typeof req.body !== 'object') {
    return res.status(400).json({ ok: false, error: 'Invalid database payload' });
  }
  const incomingVer = Number(req.body.__v) || 0;
  if (incomingVer < 19) {
    // جلوگیری از بازنویسی دیتابیس جدید توسط تب‌های کش‌شده قدیمی مرورگر
    return res.json({ ok: true, skippedStaleVersion: incomingVer });
  }
  dbWriteChain = dbWriteChain.catch(function () {}).then(function () {
    const rawDiskDb = readDbSync();
    const diskUp = rawDiskDb ? upgradeServerDbIfNeeded(rawDiskDb).db : null;
    const merged = mergeDbPayloads(diskUp, req.body);
    const payload = JSON.stringify(merged);
    return new Promise(function (resolve, reject) {
      const tempFile = DB_FILE + '.tmp';
      fs.writeFile(tempFile, payload, 'utf8', function (err) {
        if (err) {
          return fs.writeFile(DB_FILE, payload, 'utf8', function (errFallback) {
            if (errFallback) return reject(errFallback);
            resolve(merged);
          });
        }
        fs.rename(tempFile, DB_FILE, function (errRename) {
          if (errRename) {
            return fs.writeFile(DB_FILE, payload, 'utf8', function (errFallback2) {
              if (errFallback2) return reject(errFallback2);
              resolve(merged);
            });
          }
          resolve(merged);
        });
      });
    });
  });

  dbWriteChain
    .then(function (merged) {
      res.json({ ok: true, rev: merged.__rev, db: merged });
    })
    .catch(function (err) {
      res.status(500).json({ ok: false, error: err && err.message ? err.message : 'Write failed' });
    });
});

/* ---------- API بررسی هوشمند نظر مشتری + ثبت لاگ قانونی ---------- */
app.post('/api/reviews/moderate', function (req, res) {
  const body = req.body || {};
  const name = body.name;
  const phone = body.phone;
  const text = body.text;
  const ip = getClientIp(req);
  const ua = String((req.headers && req.headers['user-agent']) || '').slice(0, 180);

  if (!isValidRealIranMobile(phone)) {
    return res.status(400).json({ ok: false, error: 'لطفاً شماره موبایل معتبر خود را وارد کنید.' });
  }
  const mod = checkProfanity((name || '') + ' ' + (text || ''));
  if (!mod.clean) {
    appendSecurityLog({
      type: 'BLOCKED_REVIEW_PROFANITY',
      ip: ip,
      ua: ua,
      phone: normDigits(phone),
      name: String(name || '').slice(0, 60),
      text: String(text || '').slice(0, 300),
      reason: mod.reason
    });
    return res.status(422).json({
      ok: false,
      blocked: true,
      error: mod.reason + '. طبق مقررات جرایم رایانه‌ای، مشخصات فنی ارسال‌کننده ثبت گردید.'
    });
  }

  appendSecurityLog({
    type: 'REVIEW_SUBMITTED',
    ip: ip,
    ua: ua,
    phone: normDigits(phone),
    name: String(name || '').slice(0, 60)
  });

  res.json({
    ok: true,
    ipMasked: ip.indexOf('.') !== -1 ? ip.split('.').slice(0, 2).join('.') + '.*.*' : 'ثبت‌شده'
  });
});

/* ---------- API هوش مصنوعی آنلاین ---------- */
function httpsPostJson(urlStr, extraHeaders, bodyObj, timeoutMs) {
  const tMs = timeoutMs || 16000;
  return new Promise(function (resolve, reject) {
    let parsedUrl;
    try {
      parsedUrl = new urlMod.URL(urlStr);
    } catch (e) {
      return reject(e);
    }
    const isHttp = parsedUrl.protocol === 'http:';
    const lib = isHttp ? http : https;
    const payload = JSON.stringify(bodyObj);
    const headers = Object.assign(
      {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      },
      extraHeaders || {}
    );
    const reqOut = lib.request(
      {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttp ? 80 : 443),
        path: parsedUrl.pathname + parsedUrl.search,
        method: 'POST',
        headers: headers,
        timeout: tMs
      },
      function (resIn) {
        let data = '';
        resIn.on('data', function (chunk) { data += chunk; });
        resIn.on('end', function () {
          try { resolve({ status: resIn.statusCode, json: JSON.parse(data) }); }
          catch (e) { resolve({ status: resIn.statusCode, raw: data }); }
        });
      }
    );
    reqOut.on('timeout', function () { reqOut.destroy(); reject(new Error('AI timeout')); });
    reqOut.on('error', reject);
    reqOut.write(payload);
    reqOut.end();
  });
}

app.post('/api/ai-chat', async function (req, res) {
  try {
    const body = req.body || {};
    const messages = body.messages || [];
    const contextSummary = body.contextSummary || '';
    const db = readDbSync();
    const aiCfg = (db && db.settings && db.settings.aiConfig) ? db.settings.aiConfig : {};

    const provider = process.env.AI_PROVIDER || aiCfg.provider || (process.env.GEMINI_API_KEY ? 'gemini' : 'openai');
    const apiKey = process.env.GEMINI_API_KEY || process.env.AI_API_KEY || aiCfg.apiKey || '';
    const baseUrl = String(process.env.AI_BASE_URL || aiCfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = process.env.AI_MODEL || aiCfg.model || (provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini');

    if (!apiKey || aiCfg.enabled === false) {
      return res.status(200).json({ ok: false, offlineFallback: true, reason: 'NO_API_KEY' });
    }

    const systemPrompt =
      'تو دستیار هوشمند، صمیمی، دقیق و همه‌چیزدان «امداد باتری شبانه‌روزی ایرانیان (چابهار)» هستی.\n' +
      'قوانین مهم پاسخگویی:\n' +
      '۱) همیشه تنها از واژه «سامانه امداد باتری ایرانیان» و «صندوق باتری» و نام بخش‌های سامانه (مثل «فروشگاه باتری»، «درخواست امداد»، «حساب من») استفاده کن.\n' +
      '۲) پاسخ‌ها روان، محترمانه، کوتاه و کاربردی به زبان فارسی باشد و قیمت‌ها را دقیق از اطلاعات زنده زیر بگو.\n' +
      '۳) ارسال، نصب و تست دیجیتال دینام در چابهار و مرز ریمدان کاملاً رایگان است و ارسال باتری سنگین تا شعاع ۱۵۰ کیلومتری انجام می‌شود.\n' +
      '۴) مشتری برای خرید از فروشگاه مجبور به ثبت مدل خودرو نیست و می‌تواند چند باتری را هم در «صندوق باتری» یکجا سفارش دهد.\n\n' +
      'اطلاعات زنده سامانه و موجودی فعلی:\n' + contextSummary;

    const cleanHistory = (Array.isArray(messages) ? messages : []).slice(-8).map(function (m) {
      return {
        role: m && m.role === 'user' ? 'user' : 'assistant',
        content: String((m && m.content) || '').slice(0, 1200)
      };
    });

    if (provider === 'gemini') {
      const gemUrl = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);
      const contents = cleanHistory.map(function (m) {
        return {
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.content }]
        };
      });
      const r = await httpsPostJson(gemUrl, {}, {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 700 }
      });
      let reply = '';
      if (r && r.json && r.json.candidates && r.json.candidates[0] && r.json.candidates[0].content && Array.isArray(r.json.candidates[0].content.parts)) {
        reply = r.json.candidates[0].content.parts.map(function (p) { return p && p.text ? p.text : ''; }).join('');
      }
      if (reply) return res.json({ ok: true, reply: reply.trim(), provider: 'gemini' });
      const gemErr = (r && r.json && r.json.error && r.json.error.message) ? r.json.error.message : 'Gemini empty response';
      return res.json({ ok: false, offlineFallback: true, error: gemErr });
    }

    const chatUrl = baseUrl + '/chat/completions';
    const r2 = await httpsPostJson(
      chatUrl,
      { Authorization: 'Bearer ' + apiKey },
      {
        model: model,
        temperature: 0.4,
        max_tokens: 700,
        messages: [{ role: 'system', content: systemPrompt }].concat(cleanHistory)
      }
    );
    let reply2 = '';
    if (r2 && r2.json && r2.json.choices && r2.json.choices[0] && r2.json.choices[0].message && r2.json.choices[0].message.content) {
      reply2 = r2.json.choices[0].message.content;
    }
    if (reply2) return res.json({ ok: true, reply: reply2.trim(), provider: provider });
    const aiErr = (r2 && r2.json && r2.json.error && r2.json.error.message) ? r2.json.error.message : 'AI error';
    return res.json({ ok: false, offlineFallback: true, error: aiErr });
  } catch (e) {
    return res.json({ ok: false, offlineFallback: true, error: e.message });
  }
});

/* ---------- درگاه زیبال ---------- */
app.post('/api/zibal/request', function (req, res) {
  const body = req.body || {};
  const merchant = process.env.ZIBAL_MERCHANT || '6ae7394c75be4d13465c9a09';

  const data = JSON.stringify({
    merchant: merchant,
    amount: body.amount,
    callbackUrl: body.callbackUrl,
    description: body.description,
    orderId: body.orderId
  });
  const options = {
    hostname: 'gateway.zibal.ir',
    path: '/v1/request',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
  };

  const zReq = https.request(options, function (zRes) {
    let d = '';
    zRes.on('data', function (chunk) { d += chunk; });
    zRes.on('end', function () {
      try {
        const parsed = JSON.parse(d);
        res.status(200).json({ ok: parsed.result === 100, data: parsed });
      } catch (e) {
        res.status(500).json({ ok: false, error: 'Failed to parse Zibal response' });
      }
    });
  });
  zReq.on('error', function (e) { res.status(500).json({ ok: false, error: e.message }); });
  zReq.write(data);
  zReq.end();
});

app.post('/api/zibal/verify', function (req, res) {
  const body = req.body || {};
  const merchant = process.env.ZIBAL_MERCHANT || '6ae7394c75be4d13465c9a09';

  const data = JSON.stringify({ merchant: merchant, trackId: body.trackId });
  const options = {
    hostname: 'gateway.zibal.ir',
    path: '/v1/verify',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
  };

  const zReq = https.request(options, function (zRes) {
    let d = '';
    zRes.on('data', function (chunk) { d += chunk; });
    zRes.on('end', function () {
      try {
        const parsed = JSON.parse(d);
        res.status(200).json({ ok: parsed.result === 100, data: parsed });
      } catch (e) {
        res.status(500).json({ ok: false, error: 'Failed to parse Zibal response' });
      }
    });
  });
  zReq.on('error', function (e) { res.status(500).json({ ok: false, error: e.message }); });
  zReq.write(data);
  zReq.end();
});

/* ---------- ارسال پیامک کاوه‌نگار با سپر ضد شماره فیک و محدودیت نرخ ---------- */
app.post('/api/sms', function (req, res) {
  const body = req.body || {};
  const to = body.to;
  const message = body.message;
  const template = body.template;
  const token = body.token;
  const token2 = body.token2;
  const token3 = body.token3;
  const hp = body.hp;
  const ip = getClientIp(req);
  const now = Date.now();

  if (hp) {
    appendSecurityLog({ type: 'SMS_HONEYPOT_BLOCKED', ip: ip, to: to });
    return res.status(403).json({ ok: false, error: 'درخواست نامعتبر تشخیص داده شد.' });
  }

  const cleanPhone = normDigits(to);
  if (!isValidRealIranMobile(cleanPhone)) {
    appendSecurityLog({ type: 'SMS_FAKE_PHONE_BLOCKED', ip: ip, to: cleanPhone });
    return res.status(400).json({ ok: false, error: 'شماره موبایل واردشده معتبر نیست یا الگوی آزمایشی دارد.' });
  }

  const isOtp = Boolean(template && token && !token2);
  if (isOtp) {
    const pHist = (smsPhoneLog.get(cleanPhone) || []).filter(function (t) { return now - t < 24 * 3600 * 1000; });
    const ipHist = (smsIpLog.get(ip) || []).filter(function (t) { return now - t < 24 * 3600 * 1000; });

    if (pHist.length > 0 && now - pHist[pHist.length - 1] < 85 * 1000) {
      return res.status(429).json({ ok: false, error: 'کد تایید به تازگی ارسال شده است؛ لطفاً ۱.۵ دقیقه صبر کنید.' });
    }
    if (pHist.filter(function (t) { return now - t < 3600 * 1000; }).length >= 3 || pHist.length >= 5) {
      appendSecurityLog({ type: 'SMS_PHONE_RATE_LIMIT', ip: ip, to: cleanPhone });
      return res.status(429).json({ ok: false, error: 'سقف دریافت پیامک این شماره پر شده است. با پشتیبانی تماس بگیرید.' });
    }
    if (ipHist.filter(function (t) { return now - t < 15 * 60 * 1000; }).length >= 5 || ipHist.length >= 10) {
      appendSecurityLog({ type: 'SMS_IP_RATE_LIMIT', ip: ip, to: cleanPhone });
      return res.status(429).json({ ok: false, error: 'تعداد درخواست‌های پیامک از شبکه شما بیش از حد مجاز است.' });
    }

    pHist.push(now);
    ipHist.push(now);
    smsPhoneLog.set(cleanPhone, pHist);
    smsIpLog.set(ip, ipHist);
  }

  const key = process.env.KAVENEGAR_API_KEY;
  if (!key) return res.status(500).json({ ok: false, error: 'KAVENEGAR_API_KEY is not set' });

  let url = '';
  if (template && token) {
    url = 'https://api.kavenegar.com/v1/' + key + '/verify/lookup.json?receptor=' + encodeURIComponent(cleanPhone) + '&token=' + encodeURIComponent(token) + '&template=' + encodeURIComponent(template);
    if (token2) url += '&token2=' + encodeURIComponent(token2);
    if (token3) url += '&token3=' + encodeURIComponent(token3);
  } else {
    if (!message) return res.status(400).json({ ok: false, error: 'message required' });
    const sender = process.env.KAVENEGAR_SENDER || '';
    url = 'https://api.kavenegar.com/v1/' + key + '/sms/send.json?receptor=' + encodeURIComponent(cleanPhone) + '&message=' + encodeURIComponent(message);
    if (sender) url += '&sender=' + encodeURIComponent(sender);
  }

  https.get(url, function (apiRes) {
    let data = '';
    apiRes.on('data', function (chunk) { data += chunk; });
    apiRes.on('end', function () {
      try {
        const parsed = JSON.parse(data);
        const st = apiRes.statusCode === 200 ? 200 : (parsed && parsed.return && parsed.return.status === 412 ? 412 : 502);
        res.status(st).json({
          ok: apiRes.statusCode === 200,
          data: parsed
        });
      } catch (e) {
        res.status(500).json({ ok: false, error: 'Failed to parse SMS provider response' });
      }
    });
  }).on('error', function (e) {
    res.status(500).json({ ok: false, error: e.message });
  });
});

const DIST_DIR = path.join(__dirname, 'dist');
const PUBLIC_DIR = path.join(__dirname, 'public');

function applyNoCacheHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
}

app.get(['/sw.js', '/registerSW.js', '/manifest.webmanifest'], function (req, res, next) {
  applyNoCacheHeaders(res);
  res.setHeader('Service-Worker-Allowed', '/');
  const cleanName = path.basename(req.path);
  const distTarget = path.join(DIST_DIR, cleanName);
  if (fs.existsSync(distTarget)) return res.sendFile(distTarget);
  const pubTarget = path.join(PUBLIC_DIR, cleanName);
  if (fs.existsSync(pubTarget)) return res.sendFile(pubTarget);
  return next();
});

function staticCacheFilter(res, filePath) {
  const baseName = path.basename(filePath);
  if (
    baseName === 'index.html' ||
    baseName === 'sw.js' ||
    baseName === 'registerSW.js' ||
    filePath.slice(-12) === '.webmanifest' ||
    baseName.indexOf('workbox-') === 0
  ) {
    applyNoCacheHeaders(res);
  }
}

app.use(express.static(DIST_DIR, {
  maxAge: '7d',
  setHeaders: staticCacheFilter
}));

if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR, {
    maxAge: '7d',
    setHeaders: staticCacheFilter
  }));
}

// پشتیبانی هوشمند از مسیرهای قدیمی تصاویر در دیتابیس و باندل‌های کش‌شده
app.get('/assets/images/speed-dial-icon.webp', function (req, res) {
  const pngFallback = path.join(DIST_DIR, 'assets', 'images', 'speed-dial-icon.png');
  if (fs.existsSync(pngFallback)) return res.sendFile(pngFallback);
  const pubFallback = path.join(PUBLIC_DIR, 'assets', 'images', 'speed-dial-icon.png');
  if (fs.existsSync(pubFallback)) return res.sendFile(pubFallback);
  return res.status(404).end();
});

const LEGACY_IMG_ALIASES = {
  'speed-dial-icon.webp': 'speed-dial-icon.png',
  'banner-sale.webp': 'slide-azar-carpile.webp',
  'banner-install.webp': 'slide-geran-nakharid.webp',
  'offer-1.webp': 'offer-free-install.webp',
  'box-60.webp': 'offer-boxes-lineup.webp',
  'box-200.webp': 'offer-heavy-rimdan.webp',
  'box-100.webp': 'gallery-heavy-boxes.webp',
  'gallery-inventory.webp': 'gallery-warehouse-stacks.webp',
  'gallery-service.webp': 'gallery-counter-shelves.webp'
};

app.get('/assets/images/:file', function (req, res) {
  const reqFile = path.basename(String((req.params && req.params.file) || ''));
  const targetName = LEGACY_IMG_ALIASES[reqFile] || reqFile;
  const distImg = path.join(DIST_DIR, 'assets', 'images', targetName);
  if (fs.existsSync(distImg)) return res.sendFile(distImg);
  const pubImg = path.join(PUBLIC_DIR, 'assets', 'images', targetName);
  if (fs.existsSync(pubImg)) return res.sendFile(pubImg);
  return res.status(404).end();
});

app.get('/assets/:file', function (req, res) {
  const reqFile = path.basename(String((req.params && req.params.file) || ''));
  const targetName = LEGACY_IMG_ALIASES[reqFile] || reqFile;
  const distImg = path.join(DIST_DIR, 'assets', 'images', targetName);
  if (fs.existsSync(distImg)) {
    return res.sendFile(distImg);
  }
  const pubImg = path.join(PUBLIC_DIR, 'assets', 'images', targetName);
  if (fs.existsSync(pubImg)) {
    return res.sendFile(pubImg);
  }
  const assetsDir = path.join(DIST_DIR, 'assets');
  try {
    if (fs.existsSync(assetsDir)) {
      if (/^index-[A-Za-z0-9_-]+\.js$/.test(reqFile)) {
        const filesJs = fs.readdirSync(assetsDir);
        for (let i = 0; i < filesJs.length; i++) {
          if (/^index-[A-Za-z0-9_-]+\.js$/.test(filesJs[i])) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            res.type('application/javascript');
            return res.sendFile(path.join(assetsDir, filesJs[i]));
          }
        }
      }
      if (/^index-[A-Za-z0-9_-]+\.css$/.test(reqFile)) {
        const filesCss = fs.readdirSync(assetsDir);
        for (let j = 0; j < filesCss.length; j++) {
          if (/^index-[A-Za-z0-9_-]+\.css$/.test(filesCss[j])) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            res.type('text/css');
            return res.sendFile(path.join(assetsDir, filesCss[j]));
          }
        }
      }
    }
  } catch (e) {}
  return res.status(404).end();
});

app.get('/assets/*', function (req, res) {
  return res.status(404).end();
});

app.get('*', function (req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  const indexFile = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexFile)) {
    return res.sendFile(indexFile);
  }
  res.status(503).send('در حال آماده‌سازی سامانه — لطفاً چند لحظه دیگر صفحه را رفرش کنید.');
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, '0.0.0.0', function () {
  console.log('Server started successfully on 0.0.0.0:' + PORT + ' | dist ready: ' + fs.existsSync(path.join(DIST_DIR, 'index.html')));
});
