const express = require('express');
const path = require('path');
const https = require('https');
const http = require('http');
const fs = require('fs');

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const SEC_LOG_FILE = path.join(DATA_DIR, 'security-logs.json');

if (!fs.existsSync(DATA_DIR)) {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}
}

/* ---------- ابزار تشخیص IP واقعی و ثبت لاگ امنیتی (پلیس فتا / ضد سوءاستفاده) ---------- */
function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff) return String(xff).split(',')[0].trim();
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

function appendSecurityLog(entry) {
  try {
    let logs = [];
    if (fs.existsSync(SEC_LOG_FILE)) {
      try { logs = JSON.parse(fs.readFileSync(SEC_LOG_FILE, 'utf8')) || []; } catch (e) { logs = []; }
    }
    logs.unshift({ ...entry, at: new Date().toISOString(), ts: Date.now() });
    if (logs.length > 500) logs = logs.slice(0, 500);
    fs.writeFileSync(SEC_LOG_FILE, JSON.stringify(logs, null, 2));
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

/* ---------- اعتبارسنجی سروری ضد شماره فیک و ربات پیامک ---------- */
const smsPhoneLog = new Map(); // phone -> [timestamps]
const smsIpLog = new Map();    // ip -> [timestamps]

function normDigits(s) {
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  const ar = '٠١٢٣٤٥٦٧٨٩';
  return String(s || '')
    .replace(/[۰-۹]/g, (d) => String(fa.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ar.indexOf(d)))
    .replace(/\D/g, '');
}

function isValidRealIranMobile(raw) {
  let p = normDigits(raw);
  if (p.startsWith('989') && p.length === 12) p = '0' + p.slice(2);
  if (!/^09\d{9}$/.test(p)) return false;

  // پیش‌شماره‌های معتبر اپراتورهای واقعی ایران
  const prefix = p.slice(0, 4);
  const validPrefixes = new Set([
    '0910','0911','0912','0913','0914','0915','0916','0917','0918','0919',
    '0990','0991','0992','0993','0994','0996',
    '0930','0933','0935','0936','0937','0938','0939',
    '0900','0901','0902','0903','0904','0905',
    '0920','0921','0922','0923','0998','0999'
  ]);
  if (!validPrefixes.has(prefix)) return false;

  const sub = p.slice(4); // 7 رقم پایانی
  // جلوگیری از ارقام تکراری مثل 1111111 یا 0000000
  if (/(\d)\1{4,}/.test(p)) return false;
  // جلوگیری از تنوع بسیار کم ارقام در ۷ رقم مشترک (مثلاً 1212121 یا 5556555)
  if (new Set(sub.split('')).size < 3) return false;
  // جلوگیری از الگوهای متوالی ساختگی
  if (/012345|123456|234567|345678|456789|987654|876543|765432|654321|543210/.test(p)) return false;
  // جلوگیری از تکرار جفتی مثل 121212 یا 343434
  if (/(\d\d)\1{2,}/.test(sub)) return false;

  return true;
}

/* ---------- فیلتر هوشمند ضد فحاشی و دور زدن کلمات (فارسی + فینگلیش) ---------- */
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
    .replace(/[\u200B-\u200D\uFEFF\u0640]/g, '') // حذف نیم‌فاصله و کشیده
    .replace(/ك/g, 'ک')
    .replace(/[يئ]/g, 'ی')
    .replace(/ة/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[0۰]/g, 'o')
    .replace(/[@4۴]/g, 'a')
    .replace(/[1!|]/g, 'i')
    .replace(/[$5۵]/g, 's')
    .replace(/[._\-*/\\+,:;~`'"()[\]{}<>|؟?!@#$%^&*=0-9۰-۹\s]+/g, '') // حذف فاصله و علائم بین حروف
    .replace(/(.)\1{2,}/g, '$1'); // تبدیل حروف کشیده‌شده مثل بـیییشعووور به بیشعور
}

function checkProfanity(text) {
  const raw = String(text || '').trim();
  const squashed = normalizeObfuscatedPersian(raw);
  for (const w of BAD_PATTERNS_FA) {
    const cleanW = normalizeObfuscatedPersian(w);
    if (cleanW && squashed.includes(cleanW)) {
      return { clean: false, reason: 'استفاده از الفاظ نامناسب یا توهین‌آمیز' };
    }
  }
  for (const w of BAD_PATTERNS_EN) {
    if (squashed.includes(w)) {
      return { clean: false, reason: 'استفاده از کلمات نامناسب' };
    }
  }
  if (/https?:\/\/|www\.|\.com|\.ir|t\.me\//i.test(raw)) {
    return { clean: false, reason: 'درج لینک تبلیغاتی در نظرات مجاز نیست' };
  }
  return { clean: true };
}

/* ---------- API سلامت و تشخیص شبکه/VPN ---------- */
app.get('/api/health', (req, res) => {
  res.json({ ok: true, app: 'emdad-battery', ts: Date.now() });
});

// بلاک‌های دیتاسنتر و رنج‌های خارج از RIPE ایران (کلودفلر وارپ، آمازون، گوگل، دیجیتال‌اوشن، هتزنر، OVH و ...)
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
  if (cleanIp.startsWith('127.') || cleanIp.startsWith('10.') || cleanIp.startsWith('192.168.')) return false;
  const o1 = Number(cleanIp.split('.')[0]);
  if (NON_IRAN_FIRST_OCTETS.has(o1)) return true;
  if (KNOWN_VPN_PREFIXES.some((p) => cleanIp.startsWith(p))) return true;
  return false;
}

app.get('/api/client-info', (req, res) => {
  const ip = getClientIp(req);
  const country = String(
    req.headers['cf-ipcountry'] ||
    req.headers['x-country-code'] ||
    req.headers['x-geo-country'] ||
    req.headers['ar-real-country'] ||
    ''
  ).toUpperCase().trim();

  const isForeignIp = detectForeignOrVpnIp(ip, country);
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, ipMasked: ip.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)/, '$1.$2.***.*'), country: country || null, vpnLikely: isForeignIp });
});

/* ---------- API دیتابیس ---------- */
app.get('/api/db', (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  if (fs.existsSync(DB_FILE)) {
    res.sendFile(DB_FILE);
  } else {
    res.json(null);
  }
});

app.post('/api/db', (req, res) => {
  const tempFile = DB_FILE + '.tmp';
  fs.writeFile(tempFile, JSON.stringify(req.body), (err) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });
    fs.rename(tempFile, DB_FILE, (err2) => {
      if (err2) return res.status(500).json({ ok: false, error: err2.message });
      res.json({ ok: true });
    });
  });
});

/* ---------- API بررسی هوشمند نظر مشتری + ثبت لاگ قانونی ---------- */
app.post('/api/reviews/moderate', (req, res) => {
  const { name, phone, text } = req.body || {};
  const ip = getClientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 180);

  if (!isValidRealIranMobile(phone)) {
    return res.status(400).json({ ok: false, error: 'لطفاً شماره موبایل معتبر خود را وارد کنید.' });
  }
  const mod = checkProfanity(`${name || ''} ${text || ''}`);
  if (!mod.clean) {
    appendSecurityLog({
      type: 'BLOCKED_REVIEW_PROFANITY',
      ip,
      ua,
      phone: normDigits(phone),
      name: String(name || '').slice(0, 60),
      text: String(text || '').slice(0, 300),
      reason: mod.reason
    });
    return res.status(422).json({
      ok: false,
      blocked: true,
      error: `${mod.reason}. طبق مقررات جرایم رایانه‌ای، مشخصات فنی ارسال‌کننده ثبت گردید.`
    });
  }

  appendSecurityLog({
    type: 'REVIEW_SUBMITTED',
    ip,
    ua,
    phone: normDigits(phone),
    name: String(name || '').slice(0, 60)
  });

  res.json({
    ok: true,
    ipMasked: ip.includes('.') ? ip.split('.').slice(0, 2).join('.') + '.*.*' : 'ثبت‌شده'
  });
});

/* ---------- API هوش مصنوعی آنلاین (پشتیبان متفکر) ---------- */
function httpsPostJson(urlStr, headers, bodyObj, timeoutMs = 16000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const lib = u.protocol === 'http:' ? http : https;
    const payload = JSON.stringify(bodyObj);
    const req = lib.request(
      {
        hostname: u.hostname,
        port: u.port || (u.protocol === 'http:' ? 80 : 443),
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...headers
        },
        timeout: timeoutMs
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          try { resolve({ status: res.statusCode, json: JSON.parse(data) }); }
          catch (e) { resolve({ status: res.statusCode, raw: data }); }
        });
      }
    );
    req.on('timeout', () => { req.destroy(); reject(new Error('AI timeout')); });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

app.post('/api/ai-chat', async (req, res) => {
  try {
    const { messages = [], contextSummary = '' } = req.body || {};
    const db = readDbSync();
    const aiCfg = db?.settings?.aiConfig || {};

    const provider = process.env.AI_PROVIDER || aiCfg.provider || (process.env.GEMINI_API_KEY ? 'gemini' : 'openai');
    const apiKey = process.env.GEMINI_API_KEY || process.env.AI_API_KEY || aiCfg.apiKey || '';
    const baseUrl = (process.env.AI_BASE_URL || aiCfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = process.env.AI_MODEL || aiCfg.model || (provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini');

    if (!apiKey || aiCfg.enabled === false) {
      return res.status(200).json({ ok: false, offlineFallback: true, reason: 'NO_API_KEY' });
    }

    const systemPrompt =
      'تو دستیار هوشمند، صمیمی، دقیق و همه‌چیزدان «امداد باتری شبانه‌روزی ایرانیان (چابهار)» هستی.\n' +
      'قوانین مهم پاسخگویی:\n' +
      '۱) هرگز از کلمه «سایت»، «وب‌سایت»، «اپ» یا «اپلیکیشن» استفاده نکن؛ به جای آن بگو «سامانه امداد باتری چابهار» یا نام بخش‌ها (مثل «فروشگاه باتری»، «صندوق باتری»، «درخواست امداد»، «حساب من»).\n' +
      '۲) پاسخ‌ها روان، محترمانه، کوتاه و کاربردی به زبان فارسی باشد و قیمت‌ها را دقیق از اطلاعات زنده زیر بگو.\n' +
      '۳) ارسال، نصب و تست دیجیتال دینام در چابهار و مرز ریمدان کاملاً رایگان است و ارسال باتری سنگین تا شعاع ۱۵۰ کیلومتری انجام می‌شود.\n' +
      '۴) مشتری برای خرید از فروشگاه مجبور به ثبت مدل خودرو نیست و می‌تواند چند باتری را هم در «صندوق باتری» یکجا سفارش دهد.\n\n' +
      'اطلاعات زنده سامانه و موجودی فعلی:\n' + contextSummary;

    const cleanHistory = (Array.isArray(messages) ? messages : []).slice(-8).map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: String(m.content || '').slice(0, 1200)
    }));

    if (provider === 'gemini') {
      const gemUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const contents = cleanHistory.map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }]
      }));
      const r = await httpsPostJson(gemUrl, {}, {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 700 }
      });
      const reply = r.json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
      if (reply) return res.json({ ok: true, reply: reply.trim(), provider: 'gemini' });
      return res.json({ ok: false, offlineFallback: true, error: r.json?.error?.message || 'Gemini empty response' });
    }

    // OpenAI-compatible (OpenAI, OpenRouter, Groq, AvalAI, GapGPT, DeepSeek)
    const chatUrl = `${baseUrl}/chat/completions`;
    const r = await httpsPostJson(
      chatUrl,
      { Authorization: `Bearer ${apiKey}` },
      {
        model,
        temperature: 0.4,
        max_tokens: 700,
        messages: [{ role: 'system', content: systemPrompt }, ...cleanHistory]
      }
    );
    const reply = r.json?.choices?.[0]?.message?.content || '';
    if (reply) return res.json({ ok: true, reply: reply.trim(), provider });
    return res.json({ ok: false, offlineFallback: true, error: r.json?.error?.message || 'AI error' });
  } catch (e) {
    return res.json({ ok: false, offlineFallback: true, error: e.message });
  }
});

/* ---------- درگاه زیبال ---------- */
app.post('/api/zibal/request', (req, res) => {
  const { amount, callbackUrl, description, orderId } = req.body || {};
  const merchant = process.env.ZIBAL_MERCHANT || '6ae7394c75be4d13465c9a09';

  const data = JSON.stringify({ merchant, amount, callbackUrl, description, orderId });
  const options = {
    hostname: 'gateway.zibal.ir',
    path: '/v1/request',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
  };

  const zReq = https.request(options, (zRes) => {
    let d = '';
    zRes.on('data', (chunk) => { d += chunk; });
    zRes.on('end', () => {
      try {
        const parsed = JSON.parse(d);
        res.status(200).json({ ok: parsed.result === 100, data: parsed });
      } catch (e) {
        res.status(500).json({ ok: false, error: 'Failed to parse Zibal response' });
      }
    });
  });
  zReq.on('error', (e) => res.status(500).json({ ok: false, error: e.message }));
  zReq.write(data);
  zReq.end();
});

app.post('/api/zibal/verify', (req, res) => {
  const { trackId } = req.body || {};
  const merchant = process.env.ZIBAL_MERCHANT || '6ae7394c75be4d13465c9a09';

  const data = JSON.stringify({ merchant, trackId });
  const options = {
    hostname: 'gateway.zibal.ir',
    path: '/v1/verify',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
  };

  const zReq = https.request(options, (zRes) => {
    let d = '';
    zRes.on('data', (chunk) => { d += chunk; });
    zRes.on('end', () => {
      try {
        const parsed = JSON.parse(d);
        res.status(200).json({ ok: parsed.result === 100, data: parsed });
      } catch (e) {
        res.status(500).json({ ok: false, error: 'Failed to parse Zibal response' });
      }
    });
  });
  zReq.on('error', (e) => res.status(500).json({ ok: false, error: e.message }));
  zReq.write(data);
  zReq.end();
});

/* ---------- ارسال پیامک کاوه‌نگار با سپر ضد شماره فیک و محدودیت نرخ ---------- */
app.post('/api/sms', (req, res) => {
  const { to, message, template, token, token2, token3, hp } = req.body || {};
  const ip = getClientIp(req);
  const now = Date.now();

  // ۱) تله Honeypot ضد ربات
  if (hp) {
    appendSecurityLog({ type: 'SMS_HONEYPOT_BLOCKED', ip, to });
    return res.status(403).json({ ok: false, error: 'درخواست نامعتبر تشخیص داده شد.' });
  }

  // ۲) اعتبارسنجی دقیق شماره موبایل واقعی ایران
  const cleanPhone = normDigits(to);
  if (!isValidRealIranMobile(cleanPhone)) {
    appendSecurityLog({ type: 'SMS_FAKE_PHONE_BLOCKED', ip, to: cleanPhone });
    return res.status(400).json({ ok: false, error: 'شماره موبایل واردشده معتبر نیست یا الگوی آزمایشی دارد.' });
  }

  // ۳) محدودیت نرخ ارسال بر اساس شماره و IP برای جلوگیری از سوختن شارژ پنل پیامکی
  const isOtp = Boolean(template && token && !token2);
  if (isOtp) {
    const pHist = (smsPhoneLog.get(cleanPhone) || []).filter((t) => now - t < 24 * 3600 * 1000);
    const ipHist = (smsIpLog.get(ip) || []).filter((t) => now - t < 24 * 3600 * 1000);

    if (pHist.length > 0 && now - pHist[pHist.length - 1] < 85 * 1000) {
      return res.status(429).json({ ok: false, error: 'کد تایید به تازگی ارسال شده است؛ لطفاً ۱.۵ دقیقه صبر کنید.' });
    }
    if (pHist.filter((t) => now - t < 3600 * 1000).length >= 3 || pHist.length >= 5) {
      appendSecurityLog({ type: 'SMS_PHONE_RATE_LIMIT', ip, to: cleanPhone });
      return res.status(429).json({ ok: false, error: 'سقف دریافت پیامک این شماره پر شده است. با پشتیبانی تماس بگیرید.' });
    }
    if (ipHist.filter((t) => now - t < 15 * 60 * 1000).length >= 5 || ipHist.length >= 10) {
      appendSecurityLog({ type: 'SMS_IP_RATE_LIMIT', ip, to: cleanPhone });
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

  https.get(url, (apiRes) => {
    let data = '';
    apiRes.on('data', (chunk) => { data += chunk; });
    apiRes.on('end', () => {
      try {
        const parsed = JSON.parse(data);
        res.status(apiRes.statusCode === 200 ? 200 : (parsed.return && parsed.return.status === 412 ? 412 : 502)).json({
          ok: apiRes.statusCode === 200,
          data: parsed
        });
      } catch (e) {
        res.status(500).json({ ok: false, error: 'Failed to parse SMS provider response' });
      }
    });
  }).on('error', (e) => {
    res.status(500).json({ ok: false, error: e.message });
  });
});

const DIST_DIR = path.join(__dirname, 'dist');
const PUBLIC_DIR = path.join(__dirname, 'public');

// حذف خودکار هرگونه Service Worker قدیمی مرورگر کاربران از نسخه‌های قبل
app.get(['/sw.js', '/service-worker.js'], (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.send(
    "self.addEventListener('install', () => self.skipWaiting());" +
    "self.addEventListener('activate', (e) => { e.waitUntil(self.registration.unregister().then(() => self.clients.matchAll()).then((cs) => cs.forEach((c) => c.navigate(c.url)))); });"
  );
});

app.use(express.static(DIST_DIR, {
  maxAge: '7d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('index.html') || filePath.endsWith('.webmanifest')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
  }
}));

// پشتیبانی تکمیلی از پوشه public
if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR, { maxAge: '7d' }));
}

// اگر مرورگر کاربر index.html قدیمی را کش کرده باشد و دنبال فایل هش‌شده قبلی (index-OLD.js / index-OLD.css) بگردد،
// به جای برگرداندن اشتباهی index.html (که صفحه سفید می‌دهد)، باندل جدید فعلی را به او تحویل بده!
app.get('/assets/:file', (req, res) => {
  const reqFile = String(req.params.file || '');
  const assetsDir = path.join(DIST_DIR, 'assets');
  try {
    if (fs.existsSync(assetsDir)) {
      if (/^index-[A-Za-z0-9_-]+\.js$/.test(reqFile)) {
        const currentJs = fs.readdirSync(assetsDir).find((f) => /^index-[A-Za-z0-9_-]+\.js$/.test(f));
        if (currentJs) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          res.type('application/javascript');
          return res.sendFile(path.join(assetsDir, currentJs));
        }
      }
      if (/^index-[A-Za-z0-9_-]+\.css$/.test(reqFile)) {
        const currentCss = fs.readdirSync(assetsDir).find((f) => /^index-[A-Za-z0-9_-]+\.css$/.test(f));
        if (currentCss) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          res.type('text/css');
          return res.sendFile(path.join(assetsDir, currentCss));
        }
      }
    }
  } catch (e) {}
  return res.status(404).end();
});

app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  const indexFile = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexFile)) {
    return res.sendFile(indexFile);
  }
  res.status(503).send('در حال آماده‌سازی سامانه — لطفاً چند لحظه دیگر صفحه را رفرش کنید.');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log('Server started successfully on port ' + PORT + ' | dist ready: ' + fs.existsSync(path.join(DIST_DIR, 'index.html')));
});
