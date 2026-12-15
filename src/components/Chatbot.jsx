import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Icon } from './ui';
import { cn, toFa, toEn, fmtToman, normPhone } from '../lib/utils';

const VEHICLE_AMP_MAP = [
  { keys: ['پراید', 'تیبا', 'ساینا', 'کوییک', 'ماتیز', '111', '131', '132', '151'], amps: [50, 55], label: 'پراید / تیبا / کوییک / ساینا' },
  { keys: ['206', '207', 'رانا', 'ال90', 'ال 90', 'ال نود', 'تندر', 'برلیانس', 'جک j4'], amps: [55, 60], label: 'پژو ۲۰۶ / ۲۰۷ / رانا / ال۹۰' },
  { keys: ['405', 'پارس', 'پرشیا', 'سمند', 'سورن', 'دنا', 'تارا', 'شاهین', 'زانتیا'], amps: [66, 70, 74], label: 'پژو ۴۰۵ / پارس / سمند / دنا / شاهین / تارا' },
  { keys: ['نیسان', 'وانت', 'پیکان', 'مزدا', 'جک s5', 'تیگو', 'هایما', 'سراتو', 'النترا', 'توسان', 'اسپورتیج', 'سانتافه'], amps: [60, 66, 70, 74], label: 'شاسی‌بلند / کره‌ای / چینی / وانت' },
  { keys: ['پرادو', 'لندکروز', 'هایلوکس', 'پاترول', 'رونیز', 'پیکاپ', 'ون'], amps: [74, 90], label: 'شاسی‌بلند دو دیفرانسیل / هایلوکس / لندکروزر' },
  { keys: ['خاور', 'ایسوزو', 'کامیونت', 'مینی بوس', 'مینی‌بوس', 'ژنراتور'], amps: [90, 100], label: 'کامیونت / ایسوزو / خاور' },
  { keys: ['کامیون', 'تریلی', 'کشنده', 'ولوو', 'اسکانیا', 'بنز', 'داف', 'اتوبوس', 'لودر', 'بیل', 'لنج', 'شناور', 'سنگین'], amps: [150, 200, 225], label: 'کامیون / تریلی / ماشین‌آلات سنگین / لنج' }
];

const QUICK_QUESTIONS = [
  'لیست قیمت باتری‌های آذر، کارپیل، کومهو و ای‌پلاس چنده؟',
  'ماشینم استارت نمی‌خوره، چقدر طول می‌کشه برسید؟',
  'تا مرز ریمدان هم ارسال و نصب رایگان دارید؟',
  'چطور چند تا باتری رو یکجا سفارش بدم؟'
];

const ALL_SHORTCUTS = [
  { label: '🔋 فروشگاه باتری', to: '/batteries' },
  { label: '⚡ درخواست امداد', to: '/emergency' },
  { label: '🧰 صندوق باتری', event: 'open-cart' },
  { label: '💳 درگاه پرداخت', to: '/pay' },
  { label: '🚗 حساب و گاراژ من', to: '/account' },
  { label: '📍 پیگیری امداد', to: '/track' },
  { label: '⭐ نظرات مشتریان', to: '/reviews' },
  { label: '✅ مزایای خرید', to: '/offers' },
  { label: '🗺️ مناطق پوشش', to: '/areas' },
  { label: '🛠️ همه خدمات', to: '/services' },
  { label: '📞 پشتیبانی و تماس', to: '/contact' },
  { label: '🧭 راهنمای گام‌به‌گام', event: 'open-tour' }
];

function cleanQueryText(raw) {
  return toEn(String(raw || ''))
    .toLowerCase()
    .replace(/[\u200c\u200b]/g, ' ')
    .replace(/باطری/g, 'باتری')
    .replace(/اذر/g, 'آذر')
    .replace(/اي پلاس|ای پلاس|اپلاس|a plus|aplus/g, 'ای‌پلاس')
    .replace(/کومهو|وایا|kumho/g, 'کومهو')
    .replace(/اشجع|carpile/g, 'کارپیل')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function Chatbot() {
  const { state, setCartOpen, cartCount } = useStore();
  const nav = useNavigate();
  const s = state.settings || {};
  const configuredDepositAmount = s.deposit && s.deposit.amount != null ? Number(s.deposit.amount) : 80000;
  const depositInfo = s.deposit?.enabled !== false && configuredDepositAmount > 0
    ? `بیعانه ثبت درخواست امداد: ${fmtToman(configuredDepositAmount)}`
    : 'برای درخواست‌های جدید بیعانه‌ای دریافت نمی‌شود؛ پرونده‌های باز را از پیگیری بررسی کنید';
  const activeBatteries = useMemo(
    () => (state.batteries || []).filter((b) => b.active !== false && b.stock !== 'out'),
    [state.batteries]
  );

  const [open, setOpen] = useState(false);
  const [showHub, setShowHub] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [onlineAiActive, setOnlineAiActive] = useState(false);
  const [msgs, setMsgs] = useState([
    {
      role: 'assistant',
      content:
        'سلام! 👋 من دستیار هوشمند «امداد باتری شبانه‌روزی ایرانیان» هستم.\n' +
        'به تمام اطلاعات موجودی، قیمت روز باتری‌ها (آذر، کارپیل، کومهو و ای‌پلاس از ۵۰ تا ۲۲۵ آمپر)، امداد فوری در چابهار و مرز ریمدان و همه بخش‌ها مسلط هستم. سوالتان را راحت و محاوره‌ای بپرسید!',
      actions: [
        { label: '🔋 فروشگاه باتری', to: '/batteries' },
        { label: '⚡ درخواست امداد فوری', to: '/emergency' },
        { label: '🧰 صندوق باتری', event: 'open-cart' },
        { label: '🚗 گاراژ و حساب من', to: '/account' }
      ]
    }
  ]);

  const bodyRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    document.body.classList.toggle('chatbot-is-open', open);
    return () => document.body.classList.remove('chatbot-is-open');
  }, [open]);

  useEffect(() => {
    if (!open || sessionStorage.getItem('chb_vpn_warn')) return;
    fetch('/api/client-info', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.vpnLikely === true && !sessionStorage.getItem('chb_vpn_warn')) {
          sessionStorage.setItem('chb_vpn_warn', '1');
          setMsgs((prev) => [
            ...prev,
            {
              role: 'assistant',
              content: '⚠️ کاربر گرامی، به نظر می‌رسد VPN شما روشن است. برای دریافت سریع پیامک تایید، درگاه پرداخت و موقعیت‌یابی دقیق، خاموش کردن VPN پیشنهاد می‌شود.',
              actions: []
            }
          ]);
        }
      })
      .catch(() => {});
  }, [open]);


  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener('open-chatbot', handleOpen);
    return () => window.removeEventListener('open-chatbot', handleOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      if (endRef.current) endRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 30);
    return () => clearTimeout(timer);
  }, [msgs, open, loading, showHub]);

  // خلاصه کامل وضعیت زنده سامانه برای تغذیه به هوش مصنوعی آنلاین
  const liveContextSummary = useMemo(() => {
    const batLines = activeBatteries
      .map((b) => `- ${b.brand} ${b.model} (${b.capacity} آمپر): ${b.price.toLocaleString('en-US')} تومان | گارانتی ${b.warranty} ماه | مناسب: ${b.suitable}`)
      .join('\n');
    return (
      `شماره تماس امداد شبانه‌روزی (حمید): ${s.emergencyPhone || '0937 833 0096'}\n` +
      `آدرس شعبه مرکزی: ${s.address || 'چابهار، کمربندی به سمت منطقه آزاد، بریدگی دوم'}\n` +
      `ساعات کاری: شبانه‌روزی ۲۴ ساعته حتی تعطیلات\n` +
      `پوشش امداد و ارسال رایگان: سراسر چابهار، منطقه آزاد، تیس، کنارک، دشتیاری و مرز ریمدان (ارسال باتری سنگین تا شعاع ۱۵۰ کیلومتری)\n` +
      `${depositInfo} از طریق درگاه امن زیبال\n` +
      `امکانات سامانه: فروشگاه باتری (خرید تکی یا افزودن چندتایی به صندوق باتری)، درخواست امداد ۳ مرحله‌ای با نقشه واقعی و GPS خودکار، درگاه پرداخت زیبال، حساب کاربری و گاراژ من (ذخیره خودروها و کارت باشگاه مشتریان)، پیگیری زنده کد درخواست و بخش نظرات مشتریان.\n` +
      `لیست دقیق باتری‌های موجود:\n${batLines}`
    );
  }, [activeBatteries, s]);

  // تشخیص هوشمند دکمه‌های میانبر متناسب با موضوع پیام کاربر یا پاسخ هوش مصنوعی
  const inferSmartActions = (rawUserText, replyText = '') => {
    const q = cleanQueryText(`${rawUserText} ${replyText}`);
    const phone = s.emergencyPhone || '0937 833 0096';
    const telHref = `tel:${normPhone(phone)}`;
    const acts = [];
    const add = (a) => {
      if (!acts.some((x) => x.label === a.label)) acts.push(a);
    };

    if (q.includes('صندوق') || q.includes('چند تا') || q.includes('چندتا') || q.includes('صندوق')) {
      add({ label: `🧰 باز کردن صندوق باتری${cartCount ? ` (${toFa(cartCount)})` : ''}`, event: 'open-cart' });
    }
    if (q.includes('باتری') || q.includes('قیمت') || q.includes('آمپر') || q.includes('کومهو') || q.includes('ای‌پلاس') || q.includes('آذر') || q.includes('کارپیل')) {
      add({ label: '🔋 رفتن به فروشگاه باتری', to: '/batteries' });
    }
    if (q.includes('امداد') || q.includes('خوابیده') || q.includes('روشن') || q.includes('استارت') || q.includes('خراب') || q.includes('دینام')) {
      add({ label: '⚡ ثبت درخواست امداد فوری', to: '/emergency' });
      add({ label: `📞 تماس فوری: ${toFa(phone)}`, href: telHref });
    }
    if (q.includes('پرداخت') || q.includes('زیبال') || q.includes('درگاه') || q.includes('فاکتور') || q.includes('بیعانه')) {
      add({ label: '💳 صفحه درگاه پرداخت', to: '/pay' });
    }
    if (q.includes('گاراژ') || q.includes('حساب') || q.includes('پروفایل') || q.includes('باشگاه') || q.includes('ثبت نام') || q.includes('ورود')) {
      add({ label: '🚗 حساب کاربری و گاراژ من', to: '/account' });
    }
    if (q.includes('پیگیری') || q.includes('کد') || q.includes('کجاست')) {
      add({ label: '📍 پیگیری وضعیت امداد', to: '/track' });
    }
    if (q.includes('نظر') || q.includes('رضایت') || q.includes('دیدگاه')) {
      add({ label: '⭐ مشاهده و ثبت نظر', to: '/reviews' });
    }
    if (q.includes('ریمدان') || q.includes('کنارک') || q.includes('تیس') || q.includes('منطقه') || q.includes('آدرس')) {
      add({ label: '🗺️ مناطق تحت پوشش', to: '/areas' });
    }
    if (q.includes('ضمانت') || q.includes('گارانتی') || q.includes('رایگان') || q.includes('مزایا')) {
      add({ label: '✅ مزایای خرید و ضمانت‌ها', to: '/offers' });
    }
    if (acts.length === 0) {
      add({ label: '🔋 فروشگاه باتری', to: '/batteries' });
      add({ label: '⚡ درخواست امداد', to: '/emergency' });
      add({ label: `📞 تماس: ${toFa(phone)}`, href: telHref });
    }
    return acts.slice(0, 4);
  };

  // موتور محاوره‌ای فارسی با درک کامل همه بخش‌ها (پشتیبان آنی در صورت عدم تنظیم کلید API خارجی)
  const buildConversationalReply = (rawText) => {
    const q = cleanQueryText(rawText);
    const phone = s.emergencyPhone || '0937 833 0096';
    const telHref = `tel:${normPhone(phone)}`;

    // ۱. سلام و احوال‌پرسی محاوره‌ای
    if (/^(سلام|درود|خسته نباشی|وقت بخیر|روز بخیر|شب بخیر|چطوری|خوبی)/.test(q) && q.split(' ').length <= 5) {
      return {
        content:
          'سلام و درود! خیلی خوش آمدید 🌹\n' +
          'در خدمتم؛ چه کمکی از دستم برمی‌آید؟ اگر باتری خودرویتان خوابیده، قیمت روز باتری می‌خواهید یا قصد رفتن به بخش خاصی را دارید، کافیست بگویید!',
        actions: [
          { label: '🔋 لیست قیمت باتری‌ها', to: '/batteries' },
          { label: '⚡ درخواست امداد فوری', to: '/emergency' },
          { label: '🧰 صندوق باتری', event: 'open-cart' },
          { label: '🚗 حساب و گاراژ من', to: '/account' }
        ]
      };
    }

    // ۲. تشکر و خداحافظی
    if (/^(ممنون|مرسی|دمت گرم|تشکر|سپاس|دستت درد نکنه|خداحافظ)/.test(q)) {
      return {
        content: `خواهش می‌کنم، باعث افتخار ماست! 🙏 هر ساعت از شبانه‌روز در چابهار، کنارک و مرز ریمدان نیاز به باتری یا امداد داشتید روی ما حساب کنید (${toFa(phone)}).`,
        actions: [
          { label: '🔋 فروشگاه باتری', to: '/batteries' },
          { label: '⭐ ثبت نظر شما', to: '/reviews' }
        ]
      };
    }

    // ۳. راهنمای تصویری گام‌به‌گام سامانه
    if (q.includes('راهنمای') || /(^|[\s،,.!?؛:])تور(?=$|[\s،,.!?؛:])/u.test(q) || q.includes('آموزش')) {
      setTimeout(() => {
        setOpen(false);
        window.dispatchEvent(new CustomEvent('open-tour'));
      }, 200);
      return {
        content: 'با کمال میل! الان راهنمای گام‌به‌گام ۱۲ مرحله‌ای سامانه را برایتان باز می‌کنم تا همه بخش‌ها را با تمرکز روی صفحه ببینید. 🧭',
        actions: []
      };
    }

    // ۴. صندوق باتری و خرید چندتایی
    if (q.includes('صندوق') || q.includes('صندوق') || q.includes('چند تا') || q.includes('چندتا') || q.includes('یکجا')) {
      return {
        content:
          'برای سفارش همزمان چند باتری، قابلیت «صندوق باتری» را برایتان قرار داده‌ایم! 🧰\n' +
          'در فروشگاه روی هر باتری دکمه «+ صندوق باتری» را بزنید تا همه باتری‌های دلخواهتان جمع شوند و با یک فرم ساده یکجا به همراه ارسال و نصب رایگان ثبت شوند.',
        actions: [
          { label: `🧰 باز کردن صندوق باتری${cartCount ? ` (${toFa(cartCount)})` : ''}`, event: 'open-cart' },
          { label: '🔋 انتخاب باتری از فروشگاه', to: '/batteries' }
        ]
      };
    }

    // ۵. برندهای جدید کومهو و ای‌پلاس + آذر و کارپیل
    if (q.includes('کومهو') || q.includes('ای‌پلاس')) {
      const list = activeBatteries.filter((b) =>
        (q.includes('کومهو') && b.brand.includes('کومهو')) ||
        (q.includes('ای‌پلاس') && b.brand.includes('ای‌پلاس'))
      );
      const shown = list.length ? list : activeBatteries.filter((b) => b.brand.includes('کومهو') || b.brand.includes('ای‌پلاس'));
      return {
        content:
          'موجودی باتری‌های جدید فروشگاه با ارسال، نصب و تست دینام رایگان:\n\n' +
          shown.map((b) => `• ${b.brand} — ${b.model}: ${fmtToman(b.price)} (${toFa(b.warranty)} ماه گارانتی)`).join('\n'),
        actions: [
          { label: '🔋 مشاهده و خرید در فروشگاه', to: '/batteries' },
          { label: '🧰 باز کردن صندوق باتری', event: 'open-cart' }
        ]
      };
    }

    // ۶. استعلام دقیق آمپراژ (۵۰ تا ۲۲۵ آمپر)
    const ampMatches = [...q.matchAll(/\b(50|55|60|66|70|74|90|100|150|200|225)\b/g)].map((m) => Number(m[1]));
    if (ampMatches.length > 0) {
      const uniqueAmps = [...new Set(ampMatches)];
      const found = activeBatteries.filter((b) => uniqueAmps.includes(Number(b.capacity)));
      if (found.length > 0) {
        const lines = found.map((b) => `• ${b.brand} (${b.model}): ${fmtToman(b.price)} — ${toFa(b.warranty)} ماه گارانتی`);
        return {
          content:
            `قیمت روز باتری ${uniqueAmps.map((a) => toFa(a)).join(' و ')} آمپر در انبار:\n\n` +
            lines.join('\n') +
            '\n\n✅ به همراه ارسال، نصب و تست دینام رایگان در چابهار و مرز ریمدان.',
          actions: [
            { label: '🔋 خرید از فروشگاه', to: '/batteries' },
            { label: '🧰 صندوق باتری', event: 'open-cart' },
            { label: `📞 تماس: ${toFa(phone)}`, href: telHref }
          ]
        };
      }
    }

    // ۷. تشخیص هوشمند خودرو
    for (const group of VEHICLE_AMP_MAP) {
      if (group.keys.some((k) => q.includes(k))) {
        const recommended = activeBatteries.filter((b) => group.amps.includes(Number(b.capacity)));
        const lines = recommended.slice(0, 7).map((b) => `• ${b.brand} ${toFa(b.capacity)} آمپر: ${fmtToman(b.price)}`);
        return {
          content:
            `برای «${group.label}» باتری‌های ${group.amps.map((a) => toFa(a)).join(' یا ')} آمپر بهترین گزینه هستند:\n\n` +
            lines.join('\n') +
            '\n\nمی‌توانید مستقیم از فروشگاه سفارش دهید یا اگر خودرویتان خاموش شده درخواست اعزام فوری ثبت کنید.',
          actions: [
            { label: '🔋 انتخاب و خرید باتری', to: '/batteries' },
            { label: '⚡ اعزام فوری امدادگر', to: '/emergency' }
          ]
        };
      }
    }

    // ۸. برند آذر یا کارپیل
    if (q.includes('آذر') && !q.includes('کارپیل')) {
      const list = activeBatteries.filter((b) => b.brand.includes('آذر'));
      return {
        content:
          'لیست قیمت روز باتری‌های «آذر (AZAR)» با ارسال و نصب رایگان:\n\n' +
          list.map((b) => `• ${toFa(b.capacity)} آمپر: ${fmtToman(b.price)}`).join('\n'),
        actions: [{ label: '🔋 سفارش باتری آذر', to: '/batteries' }]
      };
    }
    if (q.includes('کارپیل') && !q.includes('آذر')) {
      const list = activeBatteries.filter((b) => b.brand.includes('کارپیل'));
      return {
        content:
          'لیست قیمت روز باتری‌های «کارپیل (اشجع)» با ارسال و نصب رایگان:\n\n' +
          list.map((b) => `• ${toFa(b.capacity)} آمپر: ${fmtToman(b.price)}`).join('\n'),
        actions: [{ label: '🔋 سفارش باتری کارپیل', to: '/batteries' }]
      };
    }

    // ۹. مرز ریمدان، مناطق تحت پوشش و باتری سنگین
    if (q.includes('ریمدان') || q.includes('مرز') || q.includes('کنارک') || q.includes('تیس') || q.includes('منطقه') || q.includes('پوشش') || q.includes('کجاها')) {
      return {
        content:
          '🗺️ مناطق تحت پوشش شبانه‌روزی ما:\n' +
          '• سراسر شهر چابهار و کمربندی منطقه آزاد (۱۵ تا ۲۵ دقیقه)\n' +
          '• بندر کنارک، تیس و اسکله‌های صیادی و تجاری\n' +
          '• پایانه و مرز ریمدان، دشتیاری و محورهای ترانزیتی تا شعاع ۱۵۰ کیلومتری!\n\n' +
          'در فرم «درخواست امداد» نقشه واقعی کل مسیر چابهار تا مرز ریمدان و مکان‌یاب خودکار GPS هم فعال است.',
        actions: [
          { label: '⚡ ثبت امداد روی نقشه واقعی', to: '/emergency' },
          { label: '🗺️ مشاهده مناطق پوشش', to: '/areas' },
          { label: `📞 تماس: ${toFa(phone)}`, href: telHref }
        ]
      };
    }

    // ۱۰. گاراژ من، حساب کاربری و باشگاه مشتریان
    if (q.includes('گاراژ') || q.includes('حساب') || q.includes('عضویت') || q.includes('ورود') || q.includes('باشگاه')) {
      return {
        content:
          'در بخش «حساب من» می‌توانید:\n' +
          '🚗 خودروهای خودتان را در «گاراژ من» ذخیره کنید تا موقع درخواست امداد با یک لمس انتخاب شوند.\n' +
          '🏆 کارت عضویت باشگاه مشتریان و امتیاز فعالیت خودتان را ببینید.\n' +
          '📋 تاریخچه سفارش‌ها، درخواست‌های امداد و رسیدهای پرداخت را مدیریت کنید.',
        actions: [
          { label: '🚗 ورود به حساب و گاراژ من', to: '/account' },
          { label: '🔐 ورود / ثبت‌نام سریع پیامکی', to: '/auth' }
        ]
      };
    }

    // ۱۱. پرداخت، درگاه زیبال، بیعانه و پیگیری
    if (q.includes('پرداخت') || q.includes('درگاه') || q.includes('زیبال') || q.includes('بیعانه') || q.includes('فاکتور') || q.includes('پیگیری')) {
      return {
        content:
          `💳 پرداخت سفارش فروشگاه، صندوق باتری و تسویهٔ فاکتور از طریق درگاه امن شاپرک (زیبال) انجام می‌شود. ${depositInfo}.\n` +
          'همچنین در بخش «پیگیری» می‌توانید با کد رهگیری، وضعیت لحظه‌ای حرکت امدادگر را ببینید.',
        actions: [
          { label: '💳 رفتن به درگاه پرداخت', to: '/pay' },
          { label: '📍 پیگیری وضعیت امداد', to: '/track' }
        ]
      };
    }

    // ۱۲. نظرات مشتریان و ثبت دیدگاه
    if (q.includes('نظر') || q.includes('دیدگاه') || q.includes('رضایت') || q.includes('امتیاز')) {
      return {
        content:
          '⭐ در بخش «نظرات مشتریان» می‌توانید تجربه رانندگان دیگر را بخوانید و نظر و امتیاز خودتان را ثبت کنید تا پس از تایید مدیریت نمایش داده شود.',
        actions: [
          { label: '⭐ مشاهده و ثبت نظر', to: '/reviews' },
          { label: '⚖️ قوانین ثبت دیدگاه', to: '/terms' }
        ]
      };
    }

    // ۱۳. استارت نخوردن / خوابیدن باتری / خرابی دینام
    if (q.includes('خوابیده') || q.includes('روشن') || q.includes('استارت') || q.includes('دینام') || q.includes('برق') || q.includes('خاموش') || q.includes('امداد') || q.includes('چقدر طول')) {
      return {
        content:
          'نگران نباشید! واحد سیار ما ۲۴ ساعته بیدار است ⚡\n' +
          '• میانگین زمان رسیدن در چابهار و منطقه آزاد: ۱۵ تا ۲۵ دقیقه\n' +
          '• ابتدا با دستگاه دیجیتال سلامت باتری و دینام شما تست می‌شود؛ اگر باتری سالم باشد فقط راه‌اندازی انجام می‌دهیم و هزینه اضافی تعویض نمی‌گیرید!\n' +
          'همین الان می‌توانید آنلاین لوکیشن بدهید یا مستقیم با حمید آقا تماس بگیرید.',
        actions: [
          { label: '⚡ ثبت فوری درخواست امداد', to: '/emergency' },
          { label: `📞 تماس فوری: ${toFa(phone)}`, href: telHref }
        ]
      };
    }

    // ۱۴. استعلام کلی قیمت باتری
    if (q.includes('قیمت') || q.includes('لیست') || q.includes('چنده') || q.includes('چند') || q.includes('باتری')) {
      const minP = activeBatteries.length ? Math.min(...activeBatteries.map((b) => b.price)) : 5350000;
      const maxP = activeBatteries.length ? Math.max(...activeBatteries.map((b) => b.price)) : 26300000;
      return {
        content:
          `عرضه مستقیم ${toFa(activeBatteries.length)} مدل باتری آکبند «آذر»، «کارپیل (اشجع)»، «کومهو (وایا باتری)» و «ای‌پلاس (دورنا باتری)» از ۵۰ تا ۲۲۵ آمپر:\n\n` +
          `• شروع قیمت سواری (۵۰ آمپر): از ${fmtToman(minP)}\n` +
          `• باتری‌های سنگین و تریلی تا ۲۲۵ آمپر: تا ${fmtToman(maxP)}\n\n` +
          '✅ به همراه ارسال، نصب و تست دینام رایگان در چابهار و مرز ریمدان! نام خودرو یا آمپر مورد نظرتان را بنویسید تا دقیق بگویم.',
        actions: [
          { label: '🔋 مشاهده کامل فروشگاه', to: '/batteries' },
          { label: '🧰 صندوق باتری', event: 'open-cart' },
          { label: `📞 مشاوره تلفنی: ${toFa(phone)}`, href: telHref }
        ]
      };
    }

    // ۱۵. پاسخ عمومی هوشمند با دسترسی به همه بخش‌ها
    return {
      content:
        'من به تمام بخش‌های امداد باتری ایرانیان مسلط هستم:\n' +
        '• برای قیمت دقیق، نام ماشین (مثلاً پژو پارس، پراید، ولوو) یا آمپر (۵۰ تا ۲۲۵) را بنویسید.\n' +
        '• برای اعزام تکنسین در چابهار، کنارک یا مرز ریمدان از دکمه «درخواست امداد» استفاده کنید.\n' +
        'یا از دکمه‌های زیر مستقیماً وارد بخش مورد نظرتان شوید:',
      actions: [
        { label: '🔋 فروشگاه باتری', to: '/batteries' },
        { label: '⚡ درخواست امداد', to: '/emergency' },
        { label: '🧰 صندوق باتری', event: 'open-cart' },
        { label: '🚗 حساب و گاراژ من', to: '/account' }
      ]
    };
  };

  const runAction = (act) => {
    if (act.event === 'open-cart') {
      setOpen(false);
      setCartOpen(true);
      return;
    }
    if (act.event === 'open-tour') {
      setOpen(false);
      window.dispatchEvent(new CustomEvent('open-tour'));
      return;
    }
    if (act.to) {
      setOpen(false);
      nav(act.to);
    }
  };

  const send = async (overrideText) => {
    const text = (typeof overrideText === 'string' ? overrideText : input).trim();
    if (!text || loading) return;

    const nextHistory = [...msgs, { role: 'user', content: text }];
    setMsgs(nextHistory);
    setInput('');
    setShowHub(false);
    setLoading(true);

    // تلاش اول: هوش مصنوعی متفکر آنلاین (/api/ai-chat) — در صورت نبود کلید API بدون مکث روی موتور محاوره‌ای هوشمند سوییچ می‌شود
    try {
      const r = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          contextSummary: liveContextSummary
        })
      });
      const data = await r.json();
      if (data?.ok && data.reply) {
        setOnlineAiActive(true);
        const actions = inferSmartActions(text, data.reply);
        setMsgs((prev) => [...prev, { role: 'assistant', content: data.reply, actions }]);
        setLoading(false);
        return;
      }
    } catch {}

    const localReply = buildConversationalReply(text);
    setMsgs((prev) => [...prev, { role: 'assistant', content: localReply.content, actions: localReply.actions }]);
    setLoading(false);
  };

  return (
    <div className="chatbot-wrapper">
      <div className={cn('chatbot-window', open && 'open')} aria-hidden={!open}>
        <div className="chatbot-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="chatbot-avatar">
              <Icon name="sparkle" size={18} />
            </span>
            <div>
              <b style={{ display: 'block', fontSize: '0.94rem', lineHeight: 1.3, color: '#fff' }}>
                پشتیبان هوشمند امداد باتری
              </b>
              <small style={{ color: 'rgba(255,255,255,0.92)', fontSize: '0.73rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                <i className="chatbot-online-dot" />
                {onlineAiActive ? 'متصل به هوش مصنوعی آنلاین' : 'پاسخگویی آنی • موجودی و راهنمای کامل'}
              </small>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => setShowHub((v) => !v)}
              className="chatbot-hub-toggle"
              title="میانبر همه بخش‌ها"
            >
              {showHub ? 'بستن میانبرها' : 'همه بخش‌ها'}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="chatbot-close-btn"
              aria-label="بستن پشتیبان هوشمند"
            >
              <Icon name="x" size={19} />
            </button>
          </div>
        </div>

        {/* پنل میانبر سریع به تک‌تک بخش‌های سامانه */}
        {showHub && (
          <div className="chatbot-shortcuts-drawer">
            <small>انتقال مستقیم با یک لمس:</small>
            <div className="chatbot-shortcuts-grid">
              {ALL_SHORTCUTS.map((sc, idx) => (
                <button key={idx} type="button" className="chatbot-shortcut-pill" onClick={() => runAction(sc)}>
                  {sc.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div ref={bodyRef} className="chatbot-messages">
          {msgs.map((m, i) => (
            <div key={i} className={cn('chatbot-bubble', m.role === 'user' ? 'user' : 'assistant')}>
              <div style={{ whiteSpace: 'pre-line' }}>{m.content}</div>
              {m.actions && m.actions.length > 0 && (
                <div className="chatbot-msg-actions">
                  {m.actions.map((act, idx) =>
                    act.href ? (
                      <a key={idx} href={act.href} className="chatbot-action-btn">
                        {act.label}
                      </a>
                    ) : (
                      <button
                        key={idx}
                        type="button"
                        className="chatbot-action-btn"
                        onClick={() => runAction(act)}
                      >
                        {act.label}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="chatbot-bubble assistant typing-bubble" aria-label="در حال تفکر">
              <span className="dot-flashing"><i /><i /><i /></span>
            </div>
          )}
          <div ref={endRef} style={{ height: 2 }} />
        </div>

        {!loading && (
          <div className="chatbot-quick-bar">
            {QUICK_QUESTIONS.map((q, idx) => (
              <button key={idx} type="button" className="chatbot-quick-chip" onClick={() => send(q)}>
                {q}
              </button>
            ))}
          </div>
        )}

        <div className="chatbot-input-row">
          <input
            className="chatbot-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
            placeholder="هر سوالی دارید راحت بپرسید..."
          />
          <button
            type="button"
            onClick={() => send()}
            disabled={!input.trim() || loading}
            className={cn('chatbot-send-btn', input.trim() && !loading && 'ready')}
            aria-label="ارسال پیام"
          >
            <Icon name="send" size={18} />
          </button>
        </div>
      </div>

      {/* تنها دکمه شناور دسکتاپ: پشتیبان هوشمند (دکمه راهنمای صوتی طبق دستور به فوتر منتقل شد) */}
      <div className="desktop-floating-tools">
        <button
          type="button"
          className={cn('chatbot-toggle', open && 'open')}
          onClick={() => setOpen((o) => !o)}
          aria-label="پشتیبان هوشمند"
          title="پشتیبان هوشمند امداد باتری"
        >
          <Icon name={open ? 'x' : 'sparkle'} size={24} />
        </button>
      </div>
    </div>
  );
}
