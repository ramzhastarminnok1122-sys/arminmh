const FA = '۰۱۲۳۴۵۶۷۸۹';
export const toFa = (s) => String(s ?? '').replace(/\d/g, (d) => FA[+d]);
export const toEn = (s) =>
  String(s ?? '')
    .replace(/[۰-۹]/g, (d) => String(FA.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

export const fmtNum = (n) => toFa(Number(n || 0).toLocaleString('en-US'));
export const fmtToman = (n) => `${fmtNum(n)} تومان`;

export const normPhone = (p) => {
  const raw = toEn(p).replace(/\D/g, '');
  if (raw.startsWith('989') && raw.length === 12) return '0' + raw.slice(2);
  return raw;
};

export function bannerCtaText(link, customText) {
  const custom = String(customText || '').trim();
  if (custom) return custom;
  const path = String(link || '/batteries').split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const labels = {
    '/': 'مشاهده صفحه اصلی',
    '/batteries': 'مشاهده فروشگاه',
    '/offers': 'مشاهده مزایا',
    '/account': 'ورود به حساب',
    '/faq': 'سوالات متداول',
    '/services': 'مشاهده خدمات',
    '/areas': 'مناطق تحت پوشش',
    '/contact': 'تماس با ما',
    '/emergency': 'درخواست امداد'
  };
  return labels[path] || (/^https?:/i.test(path) ? 'مشاهده جزئیات' : 'مشاهده صفحه');
}

export const telHref = (p) => {
  const en = toEn(String(p || '')).trim();
  const plus = en.startsWith('+') ? '+' : '';
  const digits = en.replace(/\D/g, '');
  return digits ? `tel:${plus}${digits}` : 'tel:09378330096';
};

export const waHref = (p) => {
  let digits = toEn(String(p || '')).replace(/\D/g, '');
  if (!digits) return 'https://wa.me/989378330096';
  if (digits.startsWith('0098')) digits = '98' + digits.slice(4);
  else if (digits.startsWith('0')) digits = '98' + digits.slice(1);
  else if (!digits.startsWith('98') && digits.length === 10 && digits.startsWith('9')) digits = '98' + digits;
  return `https://wa.me/${digits}`;
};

const VALID_IR_PREFIXES = new Set([
  '0910','0911','0912','0913','0914','0915','0916','0917','0918','0919',
  '0990','0991','0992','0993','0994','0996',
  '0930','0933','0935','0936','0937','0938','0939',
  '0900','0901','0902','0903','0904','0905',
  '0920','0921','0922','0923','0998','0999'
]);

// تشخیص دقیق شماره واقعی اپراتورهای ایران و مسدودسازی الگوهای فیک/تکراری
export function isMobile(p) {
  const t = normPhone(p);
  if (!/^09\d{9}$/.test(t)) return false;
  if (!VALID_IR_PREFIXES.has(t.slice(0, 4))) return false;
  const sub = t.slice(4);
  if (/(\d)\1{4,}/.test(t)) return false;
  if (new Set(sub.split('')).size < 3) return false;
  if (/012345|123456|234567|345678|456789|987654|876543|765432|654321|543210/.test(t)) return false;
  if (/(\d\d)\1{2,}/.test(sub)) return false;
  return true;
}

export const uid = () => Math.random().toString(36).slice(2, 10);
export const reqCode = () => 'CHB-' + Math.floor(100000 + Math.random() * 900000);

const dtf = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' });
const dfOnly = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' });
const dayFmt = new Intl.DateTimeFormat('fa-IR', { weekday: 'short', day: 'numeric', month: 'short' });
export const dt = (ts) => dtf.format(new Date(ts));
export const dOnly = (ts) => dfOnly.format(new Date(ts));
export const dayLabel = (ts) => dayFmt.format(new Date(ts));
export const isToday = (ts) => dOnly(ts) === dOnly(Date.now());

export const ago = (ts) => {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'لحظه‌ای پیش';
  if (m < 60) return `${toFa(m)} دقیقه پیش`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${toFa(h)} ساعت پیش`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${toFa(d)} روز پیش`;
  return dOnly(ts);
};

export const cn = (...a) => a.filter(Boolean).join(' ');
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const countdown = (ms) => {
  if (ms <= 0) return null;
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return { d, h, m, s };
};

/* ================= اعتبارسنجی‌های ضد ورود بی‌معنا و ضد شماره فیک ================= */

export function nameError(n) {
  const t = (n || '').trim().replace(/\s+/g, ' ');
  if (!t) return 'نام الزامی است';
  const w = t.split(' ');
  if (w.length < 2) return 'نام و نام خانوادگی را کامل بنویسید';
  if (t.length < 5) return 'نام واردشده کوتاه است';
  if (/\d/.test(t)) return 'در نام نباید عدد بنویسید';
  if (/[a-zA-Z\u0600-\u06FF]/.test(t) === false) return 'نام فقط باید حرف باشد';
  if (/([\u0600-\u06FFa-zA-Z])\1{2,}/.test(t)) return 'متن نام معتبر نیست';
  if (w.some((x) => x.length < 2)) return 'هر بخش از نام حداقل ۲ حرف باشد';
  return null;
}

export function addrError(desc, pickedOnMap) {
  const t = (desc || '').trim();
  if (t && /(.+?)\1{4,}/.test(t)) return 'متن آدرس معتبر نیست';
  if (pickedOnMap && t.length >= 4) return null;
  if (pickedOnMap && t.length < 4) return 'لطفاً یک توضیح کوتاه (نام خیابان یا نشانه) در کادر آدرس بنویسید';
  if (t.length < 10) return 'آدرس را دقیق‌تر بنویسید یا موقعیت را روی نقشه مشخص کنید';
  const w = t.split(/\s+/).filter(Boolean);
  if (w.length < 2) return 'آدرس باید حداقل دو کلمه باشد';
  if (/([\u0600-\u06FF])\1{3,}/.test(t)) return 'متن آدرس معتبر نیست';
  return null;
}

export function declError(t) {
  const s = (t || '').trim();
  if (s.length < 10) return 'توضیح باید حداقل ۱۰ کاراکتر باشد';
  const w = s.split(/\s+/).filter(Boolean);
  if (w.length < 2) return 'توضیح باید حداقل ۲ کلمه باشد';
  if (/(.+?)\1{4,}/.test(s)) return 'متن واردشده معتبر نیست';
  return null;
}

export const hashPw = (p) => btoa(unescape(encodeURIComponent('chb#' + p))).split('').reverse().join('');

export function phoneError(p) {
  const t = normPhone(p);
  if (!t) return 'شماره موبایل الزامی است';
  if (!/^09/.test(t)) return 'شماره باید با ۰۹ شروع شود';
  if (t.length !== 11) return 'شماره موبایل باید ۱۱ رقم باشد';
  if (!VALID_IR_PREFIXES.has(t.slice(0, 4))) return 'پیش‌شماره اپراتور معتبر نیست (همراه‌اول، ایرانسل، رایتل یا شاتل)';
  if (!isMobile(t)) return 'این شماره ساختگی یا تکراری تشخیص داده شد؛ شماره واقعی خود را وارد کنید';
  return null;
}

/* ================= فیلتر هوشمند ضد فحاشی و دور زدن کلمات (سمت کاربر) ================= */
const PROFANITY_LIST_FA = [
  'بیشعور','بی شعور','احمق','نفهم','کثافت','حرومزاده','حرامزاده','دیوث','پدرسگ',
  'مادرسگ','توله سگ','لاشی','عوضی','آشغال','اشغال','کلاهبردار','دزد','جنده',
  'کصکش','کسکش','کونی','کیر','کیری','کصشر','کسشر','گایید','بگا','پفیوز',
  'مادرجنده','خارکصه','خواهرکصه','بی ناموس','بیناموس','گوه خور','گه خور',
  'خفه شو','مرتیکه','زنیکه','بی شرف','بیشرف','عنتر','اسکل','پدرسوخته'
];
const PROFANITY_LIST_EN = [
  'koskesh','kir','kooni','jende','madarjende','binamoos','bishoor',
  'fuck','bitch','asshole','bastard','dick','pussy','lashi','avazi'
];

export function normalizeObfuscatedText(text) {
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

export function checkReviewProfanity(text) {
  const raw = String(text || '').trim();
  const sanitizedRaw = raw.replace(/اسکله(?:‌?ها|‌?ای)?/g, ' ');
  const squashed = normalizeObfuscatedText(sanitizedRaw);
  for (const w of PROFANITY_LIST_FA) {
    const cw = normalizeObfuscatedText(w);
    if (cw && squashed.includes(cw)) {
      return { clean: false, error: 'متن حاوی الفاظ نامناسب یا توهین‌آمیز است (حتی با علائم فاصله‌گذار نیز قابل ثبت نیست).' };
    }
  }
  for (const w of PROFANITY_LIST_EN) {
    if (squashed.includes(w)) {
      return { clean: false, error: 'استفاده از کلمات نامناسب مجاز نیست.' };
    }
  }
  if (/https?:\/\/|www\.|\.com|\.ir|t\.me\//i.test(raw)) {
    return { clean: false, error: 'درج لینک در متن نظر مجاز نیست.' };
  }
  return { clean: true };
}

/* ================= دستیار هوشمند خودرو ================= */

export const VEHICLE_DB = {
  'پراید': ['131', '132', '111', '151 وانت', 'SL', 'SE'],
  'تیبا': ['تیبا ۱', 'تیبا ۲', 'هاچبک'],
  'کوییک': ['R', 'S', 'اتوماتیک', 'GX'],
  'ساینا': ['S', 'EX', 'اتوماتیک'],
  'پژو': ['206', '207i', 'پارس', '405', 'SLX', 'روآ'],
  'سمند': ['LX', 'EF7', 'سورن', 'سورن پلاس'],
  'رانا': ['رانا', 'رانا پلاس', 'L90'],
  'دنا': ['دنا', 'دنا پلاس', 'توربو'],
  'شاهین': ['G', 'GL', 'اتوماتیک'],
  'تارا': ['دنده‌ای', 'اتوماتیک V2', 'V4'],
  'هیوندای': ['النترا', 'اکسنت', 'توسان', 'سانتافه', 'سوناتا'],
  'کیا': ['سراتو', 'ریو', 'اسپورتیج', 'سورنتو', 'اپتیما'],
  'تویوتا': ['کمری', 'کرولا', 'پرادو', 'لندکروزر', 'هایلوکس', 'یاریس'],
  'نیسان': ['زامیاد وانت', 'پاترول', 'رونیز', 'جوک', 'قشقایی'],
  'مزدا': ['3', '323', 'وانت 2000'],
  'ام‌وی‌ام': ['X22', 'X33', 'X55', '315', '110'],
  'جک': ['J4', 'S3', 'S5', 'T8'],
  'وانت': ['زامیاد', 'پیکان وانت', 'آریسان', 'کارا', 'پراید وانت'],
  'کامیون بنز': ['1924', '2624', 'آکسور', 'آکتروس', '608'],
  'ولوو': ['FH500', 'FH460', 'FH12', 'FM', 'N12'],
  'اسکانیا': ['R450', 'G400', 'مارال', '113'],
  'خاور': ['608', '808', 'کمپرسی'],
  'ایسوزو': ['6 تن', '8 تن', 'NPR', 'کامیونت'],
  'فوتون': ['آومان کشنده', 'کامیونت'],
  'داف / رنو': ['DAF XF', 'رنو پریمیوم', 'رنو T'],
  'تریلی / کشنده': ['فاو', 'دیما', 'امپاور', 'دونگ‌فنگ', 'سایر کشنده‌ها'],
  'لنج و شناور': ['لنج صیادی', 'لنج باری', 'قایق موتوری'],
  'ماشین‌آلات راه‌سازی': ['لودر', 'بیل مکانیکی', 'گریدر', 'ژنراتور'],
  'سایر': []
};

export const BRAND_GROUPS = [
  { label: 'سواری، شاسی و وانت', items: ['پراید', 'تیبا', 'کوییک', 'ساینا', 'پژو', 'سمند', 'دنا', 'تارا', 'رانا', 'شاهین', 'تویوتا', 'هیوندای', 'کیا', 'نیسان', 'مزدا', 'ام‌وی‌ام', 'جک', 'وانت'] },
  { label: 'سنگین، تریلی و شناور (تا شعاع ۱۵۰ کیلومتر و مرز ریمدان)', items: ['کامیون بنز', 'ولوو', 'اسکانیا', 'داف / رنو', 'تریلی / کشنده', 'خاور', 'ایسوزو', 'فوتون', 'لنج و شناور', 'ماشین‌آلات راه‌سازی', 'سایر'] }
];

export function aiCheckVehicle({ brand, model, year }) {
  const tips = [];
  let ok = true, severity = 'ok', suggestion = null;
  const y = toEn(String(year || '')).trim().replace(/[^\d]/g, '');
  let yearMsg = null;
  if (y) {
    const ny = parseInt(y, 10);
    const jalali = ny >= 1340 && ny <= 1406;
    const greg = ny >= 1965 && ny <= 2027;
    if (!jalali && !greg) {
      ok = false; severity = 'error';
      yearMsg = `سال «${year}» منطقی نیست.`;
    }
  }

  const m = (model || '').trim();
  let modelState = 'ok';
  if (m) {
    const list = VEHICLE_DB[brand] || [];
    const inDb = list.some((k) => m === k || m.includes(k) || k.includes(m));
    if (!inDb && (/(.)\1{2,}/.test(m) || m.length < 1 || m.length > 30)) {
      modelState = 'bad'; ok = false;
      if (severity === 'ok') severity = 'warn';
      tips.push(`مدل «${m}» معتبر به نظر نمی‌رسد.`);
    } else if (!inDb && list.length) {
      modelState = 'unknown';
      if (severity === 'ok') severity = 'warn';
      const near = list.find((k) => k[0]?.toLowerCase() === m[0]?.toLowerCase());
      suggestion = near || null;
      tips.push(`اگر مدل خودروی شما «${m}» است، تیک تایید پایین را بزنید.`);
    }
  }
  return { ok, yearMsg, modelState, suggestion, tips, severity };
}

/* ================= باشگاه مشتریان ================= */

export const LOYALTY_TIERS = [
  { name: 'برنزی', min: 0, disc: 0, color: '#c47a3d', bg: 'rgba(196,122,61,.13)' },
  { name: 'نقره‌ای', min: 80, disc: 0, color: '#7c8aa0', bg: 'rgba(124,138,160,.14)' },
  { name: 'طلایی', min: 200, disc: 0, color: '#c99a10', bg: 'rgba(217,165,20,.15)' }
];

export function loyaltyOf(state, phone) {
  const done = (state.requests || []).filter((r) => r.phone === phone && r.status === 'done').length;
  const approvedSum = (state.payments || []).filter((p) => p.phone === phone && p.status === 'approved').reduce((a, p) => a + (p.amount || 0), 0);
  const u = (state.users || []).find((x) => x.phone === phone);
  const bonus = u?.bonusPoints || 0;
  const points = done * 15 + Math.floor(approvedSum / 100000) * 3 + bonus;
  let ti = 0;
  LOYALTY_TIERS.forEach((t, i) => { if (points >= t.min) ti = i; });
  const next = LOYALTY_TIERS[ti + 1] || null;
  return {
    points, tier: LOYALTY_TIERS[ti], next, discount: 0,
    progress: next ? Math.min(100, Math.round(((points - LOYALTY_TIERS[ti].min) / (next.min - LOYALTY_TIERS[ti].min)) * 100)) : 100
  };
}

/* ================= بررسی هوشمند موقعیت جغرافیایی چابهار تا مرز ریمدان ================= */
export const SERVICE_HUBS = [
  { name: 'شهر چابهار', lat: 25.2919, lng: 60.6430 },
  { name: 'منطقه آزاد چابهار', lat: 25.3282, lng: 60.6214 },
  { name: 'تیس و اسکله‌ها', lat: 25.3585, lng: 60.6231 },
  { name: 'بندر کنارک', lat: 25.3604, lng: 60.3995 },
  { name: 'نوبندیان و دشتیاری', lat: 25.4680, lng: 61.1250 },
  { name: 'مرز ریمدان', lat: 25.3986, lng: 61.5392 }
];

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function minHubDistanceKm(lat, lng) {
  let nearest = null;
  let minKm = Infinity;
  for (const h of SERVICE_HUBS) {
    const km = haversineKm(lat, lng, h.lat, h.lng);
    if (km < minKm) {
      minKm = km;
      nearest = h;
    }
  }
  return { minKm, nearest };
}

export function detectPinAddressConflict(desc = '', point = null) {
  if (!point || point.lat == null || point.lng == null) return null;
  const lat = Number(point.lat);
  const lng = Number(point.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat <= 10) return null;

  const { minKm } = minHubDistanceKm(lat, lng);
  if (minKm > 150) {
    return 'نقطه انتخاب‌شده روی نقشه خارج از شعاع ۱۵۰ کیلومتری چابهار و مرز ریمدان است؛ لطفاً موقعیت صحیح را روی نقشه انتخاب کنید.';
  }

  const t = String(desc || '').trim();
  if (!t) return null;
  const distKonarak = haversineKm(lat, lng, 25.3604, 60.3995);
  const distRimdan = haversineKm(lat, lng, 25.3986, 61.5392);
  const distChabahar = Math.min(
    haversineKm(lat, lng, 25.2919, 60.6430),
    haversineKm(lat, lng, 25.3282, 60.6214),
    haversineKm(lat, lng, 25.3585, 60.6231)
  );

  const mentionsKonarak = t.includes('کنارک') && !t.includes('چابهار به کنارک') && !t.includes('محور تیس به کنارک');
  const mentionsRimdan = t.includes('ریمدان') && !t.includes('چابهار به') && !t.includes('مسیر ریمدان') && !t.includes('محور ترانزیتی چابهار');
  const mentionsChabaharOnly = (t.includes('بلوار امام') || t.includes('مرکز شهر چابهار')) && !t.includes('کنارک') && !t.includes('ریمدان');

  if (mentionsKonarak && distKonarak > 15 && distChabahar < distKonarak) {
    return 'متن آدرس «کنارک» است اما پین نقشه روی نقطه دیگری قرار دارد؛ لطفاً نقطه کنارک را روی نقشه انتخاب کنید یا پین قبلی را پاک کنید.';
  }
  if (mentionsRimdan && distRimdan > 35 && distChabahar < 25) {
    return 'متن آدرس «ریمدان» است اما پین نقشه هنوز روی چابهار قرار دارد؛ لطفاً نقطه جدید را روی نقشه انتخاب کنید یا پین قبلی را پاک کنید.';
  }
  if (mentionsChabaharOnly && distChabahar > 22) {
    return 'متن آدرس با نقطه انتخاب‌شده روی نقشه هم‌خوانی ندارد؛ لطفاً نقطه روی نقشه را اصلاح یا حذف کنید.';
  }
  return null;
}

const ADDR_KW = ['بلوار', 'خیابان', 'کوچه', 'میدان', 'جاده', 'شهرک', 'فلکه', 'پمپ', 'جنب', 'نبش', 'چابهار', 'منطقه آزاد', 'کنارک', 'تیس', 'ریمدان', 'مرز', 'اسکله', 'کمربندی', 'بریدگی', 'دشتیاری', 'نگور'];

export function aiCheckLocation({ desc = '', point = null }) {
  const flags = [];
  let score = 0;
  const text = (desc || '').trim();
  const hasRealCoords = Boolean(point && point.lat != null && point.lng != null && Number(point.lat) > 10);
  if (hasRealCoords) score += 50;
  else flags.push('نقطه دقیق روی نقشه علامت‌گذاری نشده است');

  if (ADDR_KW.some((k) => text.includes(k))) score += 30;
  else if (text) flags.push('نام بلوار، خیابان یا منطقه را هم بنویسید تا امدادگر سریع‌تر برسد');

  if (text.length >= 12) score += 20;
  else flags.push('توضیح آدرس کوتاه است');

  let nearest = null;
  let minKm = Infinity;
  let outOfRange = false;
  if (hasRealCoords) {
    const res = minHubDistanceKm(Number(point.lat), Number(point.lng));
    minKm = res.minKm;
    nearest = res.nearest;
    if (minKm > 150) {
      outOfRange = true;
      score = 20;
      flags.push('موقعیت خارج از شعاع ۱۵۰ کیلومتری چابهار و مرز ریمدان است — لطفاً نقطه داخل محدوده را انتخاب کنید');
    }
    const conflict = detectPinAddressConflict(text, point);
    if (conflict) {
      score = Math.min(score, 35);
      flags.push(conflict);
    }
  }

  return {
    confidence: clamp(score, 15, 99),
    area: nearest ? `${nearest.name} (~${toFa(Math.max(1, Math.round(minKm)))} کیلومتر)` : null,
    ok: score >= 60 && !outOfRange,
    outOfRange,
    flags
  };
}

export function compressImage(file, maxW = 1000, q = 0.72) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = reject;
    r.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const sc = Math.min(1, maxW / img.width);
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * sc);
        cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        resolve(cv.toDataURL('image/jpeg', q));
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

export const getBestTech = (state) => {
  const list = Array.isArray(state) ? state : (state?.technicians || []);
  const techs = list.filter((t) => t.online);
  if (techs.length === 0) return null;
  if (techs.length === 1) return techs[0];

  const counts = {};
  techs.forEach((t) => { counts[t.id] = 0; });

  const activeReqs = (state.requests || []).filter((r) => r.status && r.status !== 'done' && r.status !== 'canceled');
  activeReqs.forEach((r) => {
    if (r.technicianId && counts[r.technicianId] !== undefined) counts[r.technicianId]++;
  });

  const activeOrders = (state.orders || []).filter((o) => o.paid === true || !!o.paymentRef || !!o.paidAt || (state.payments || []).some((p) => p.kind === 'order' && p.refId === o.id && p.status === 'approved'));
  activeOrders.forEach((o) => {
    if (o.technicianId && counts[o.technicianId] !== undefined) counts[o.technicianId]++;
  });

  let best = techs[0];
  for (let i = 1; i < techs.length; i++) {
    if (counts[techs[i].id] < counts[best.id]) best = techs[i];
  }
  return best;
};
