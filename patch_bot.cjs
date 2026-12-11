const fs = require('fs');

let code = fs.readFileSync('src/components/Chatbot.jsx', 'utf8');

// We want to rewrite the `generateSmartOfflineResponse` function to be extremely powerful.
const newBot = code.replace(
  /function generateSmartOfflineResponse[\s\S]*?return match\.resp;\n    \}\n  \}\n\n  return/m,
  `function generateSmartOfflineResponse(txt, activeBatteries, s, nav, setCartOpen) {
  // Enhanced Fuzzy Matcher & Action Parser
  const dict = [
    { k: ['سلام', 'درود', 'خوبی', 'هستی', 'ربات', 'سلامتی'], r: 'سلام عزیز! 👋 من دستیار هوشمند سامانه امداد باتری چابهار هستم. چه کاری از دستم برمیاد؟', a: [] },
    { k: ['قیمت', 'چنده', 'چند', 'نرخ', 'لیست', 'هزینه'], r: 'برای مشاهده قیمت لحظه‌ای تمام باتری‌ها (آذر، کارپیل و...) با تخفیف و ارسال رایگان به فروشگاه مراجعه کنید:', a: [{ label: 'ورود به فروشگاه باتری', action: () => nav('/batteries') }] },
    { k: ['امداد', 'خراب', 'روشن نمیشه', 'استارت نمیخوره', 'باتری خوابیده', 'تعویض', 'کمک', 'الان', 'سریع'], r: 'تکنسین‌های ما آماده اعزام فوری در چابهار و ریمدان هستند. همین الان درخواست بده تا کمتر از 30 دقیقه برسیم:', a: [{ label: 'درخواست فوری امداد', action: () => nav('/emergency') }] },
    { k: ['حساب', 'کاربری', 'ورود', 'ثبت نام', 'پروفایل', 'سفارشات', 'فاکتور'], r: 'از طریق پنل کاربری می‌تونید وضعیت سفارشات، گارانتی‌ها و فاکتورهاتون رو مدیریت کنید:', a: [{ label: 'ورود به حساب کاربری', action: () => nav('/account') }] },
    { k: ['پیگیری', 'کد', 'سفارش', 'وضعیت', 'رسید', 'کجاست'], r: 'برای پیگیری دقیق سفارشتون، کد پیگیری پیامک شده رو در صفحه زیر وارد کنید:', a: [{ label: 'پیگیری سفارش', action: () => nav('/track') }] },
    { k: ['صندوق', 'سبد', 'خریدها', 'پرداخت'], r: 'صندوق باتری شما اینجاست. می‌تونید خریدهاتون رو نهایی کنید:', a: [{ label: 'باز کردن صندوق باتری', action: () => setCartOpen(true) }] },
    { k: ['گارانتی', 'ضمانت', 'تضمین'], r: 'تمام باتری‌های ما (آذر، کارپیل، کومهو و ای‌پلاس) دارای ۱۲ تا ۲۴ ماه گارانتی معتبر شرکتی به همراه ضمانت‌نامه کتبی هستند.' },
    { k: ['ریمدان', 'کنارک', 'محدوده', 'پوشش', 'کجاها'], r: 'ما تمام مناطق چابهار، منطقه آزاد، تیس، کنارک و حتی مرز ریمدان رو با ارسال و نصب رایگان پوشش می‌دیم!' },
    { k: ['داغی', 'فرسوده', 'کهنه'], r: 'دوست عزیز، قیمت‌های اعلام شده ما بر اساس تحویل باتری فرسوده هم‌آمپر محاسبه شدن. اگر باتری فرسوده ندارید یا آمپرش متفاوته، مابه‌التفاوتش هنگام نصب محاسبه میشه.' },
    { k: ['نظرات', 'نظر', 'شکایت', 'انتقاد'], r: 'برای ثبت نظر یا پیگیری مشکلات، لطفا وارد حساب کاربریتون بشید و در بخش نظرات پیام بگذارید تا سریعاً رسیدگی کنیم.', a: [{ label: 'ثبت نظر', action: () => nav('/account') }] }
  ];

  for (const item of dict) {
    if (item.k.some(kw => txt.includes(kw))) {
      return { text: item.r, actions: item.a || [] };
    }
  }

  return { text: 'من متوجه منظورتون نشدم. می‌تونید از من درباره قیمت باتری‌ها، شرایط گارانتی، یا درخواست امداد بپرسید. یا مستقیماً به بخش‌های زیر برید:', actions: [
    { label: 'فروشگاه باتری', action: () => nav('/batteries') },
    { label: 'درخواست امداد', action: () => nav('/emergency') }
  ]};
}

// Ignore original return string
`
);

let botCodeReplaced = newBot.replace(
  /const ans = generateSmartOfflineResponse\(norm\);/g,
  `const res = generateSmartOfflineResponse(norm, activeBatteries, s, nav, setCartOpen);
      const ans = typeof res === 'object' ? res.text : res;
      const acts = res.actions || [];`
).replace(
  /setMsgs\(\(prev\) => \[\{ role: 'assistant', content: ans \}, \.\.\.prev\]\);/g,
  `setMsgs((prev) => [{ role: 'assistant', content: ans, actions: acts }, ...prev]);`
);

fs.writeFileSync('src/components/Chatbot.jsx', botCodeReplaced);
`
