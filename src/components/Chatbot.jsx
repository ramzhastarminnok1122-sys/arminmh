import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Icon } from './ui';
import { cn, toFa, toEn, fmtToman, normPhone } from '../lib/utils';

const VEHICLE_AMP_MAP = [
  { keys: ['پراید', 'تیبا', 'ساینا', 'کوییک', 'ماتیز', '111', '131', '132'], amps: [50, 55], label: 'پراید / تیبا / کوییک / ساینا' },
  { keys: ['206', '207', 'رانا', 'ال90', 'ال 90', 'ال نود', 'تندر', 'برلیانس', 'جک j4'], amps: [55, 60], label: 'پژو ۲۰۶ / ۲۰۷ / رانا / ال۹۰' },
  { keys: ['405', 'پارس', 'پرشیا', 'سمند', 'سورن', 'دنا', 'تارا', 'شاهین', 'زانتیا'], amps: [66, 70, 74], label: 'پژو ۴۰۵ / پارس / سمند / دنا / شاهین / تارا' },
  { keys: ['نیسان', 'وانت', 'پیکان', 'مزدا', 'جک s5', 'تیگو', 'هایما', 'سراتو', 'النترا', 'توسان', 'اسپورتیج', 'سانتافه'], amps: [66, 70, 74], label: 'شاسی‌بلند / کره‌ای / چینی / وانت' },
  { keys: ['پرادو', 'لندکروز', 'هایلوکس', 'پاترول', 'رونیز', 'پیکاپ', 'ون'], amps: [74, 90], label: 'شاسی‌بلند دو دیفرانسیل / هایلوکس / لندکروزر' },
  { keys: ['خاور', 'ایسوزو', 'کامیونت', 'مینی بوس', 'مینی‌بوس', 'ژنراتور'], amps: [90, 100], label: 'کامیونت / ایسوزو / خاور' },
  { keys: ['کامیون', 'تریلی', 'کشنده', 'ولوو', 'اسکانیا', 'بنز', 'اتوبوس', 'لودر', 'بیل', 'لنج', 'شناور', 'سنگین'], amps: [150, 200, 225], label: 'کامیون / تریلی / ماشین‌آلات سنگین / لنج' }
];

const QUICK_QUESTIONS = [
  'لیست قیمت باتری‌های آذر و کارپیل چنده؟',
  'باتری ۶۰ آمپر و ۷۴ آمپر چند تومنه؟',
  'باتری ماشینم خوابیده، چقدر طول می‌کشه برسید؟',
  'باتری سنگین و تریلی تا چند آمپر دارید؟'
];

export default function Chatbot() {
  const { state } = useStore();
  const nav = useNavigate();
  const s = state.settings || {};
  const activeBatteries = (state.batteries || []).filter((b) => b.active !== false && b.stock !== 'out');

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [msgs, setMsgs] = useState([
    {
      role: 'assistant',
      content:
        'سلام! 👋 من پشتیبان هوشمند «امداد باتری شبانه‌روزی چابهار» هستم.\n' +
        'می‌توانید نام خودرو، آمپر باتری (۵۰ تا ۲۲۵ آمپر) یا برند (آذر / کارپیل) را بنویسید تا قیمت روز و موجودی لحظه‌ای را اعلام کنم.',
      actions: [
        { label: '🔋 مشاهده لیست قیمت باتری‌ها', to: '/batteries' },
        { label: '⚡ درخواست امداد فوری', to: '/emergency' }
      ]
    }
  ]);

  const bodyRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener('open-chatbot', handleOpen);
    return () => window.removeEventListener('open-chatbot', handleOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      if (endRef.current) {
        endRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
      } else if (bodyRef.current) {
        bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
      }
    }, 40);
    return () => clearTimeout(timer);
  }, [msgs, open, loading]);

  const buildSmartReply = (rawText) => {
    const normalized = toEn(String(rawText || '')).toLowerCase().trim();
    const phone = s.emergencyPhone || '0937 833 0096';
    const telHref = `tel:${normPhone(phone)}`;

    // 1. Specific amperage(s) mentioned (e.g. 60, 74, 150, 200, 225)
    const ampMatches = [...normalized.matchAll(/\b(50|55|60|66|70|74|90|100|150|200|225)\b/g)].map((m) => Number(m[1]));
    if (ampMatches.length > 0) {
      const uniqueAmps = [...new Set(ampMatches)];
      const found = activeBatteries.filter((b) => uniqueAmps.includes(Number(b.capacity)));
      if (found.length > 0) {
        const lines = found.map((b) => `• ${b.brand} (${b.model}): ${fmtToman(b.price)} — گارانتی ${toFa(b.warranty)} ماه`);
        return {
          content:
            `موجودی و قیمت روز باتری ${uniqueAmps.map((a) => toFa(a)).join(' و ')} آمپر در انبار:\n\n` +
            lines.join('\n') +
            '\n\n✅ ارسال و نصب در چابهار و حومه رایگان است و بدون الزام به ثبت مدل خودرو می‌توانید مستقیم سفارش دهید.',
          actions: [
            { label: 'ثبت سفارش از فروشگاه', to: '/batteries' },
            { label: `تماس مستقیم: ${toFa(phone)}`, href: telHref }
          ]
        };
      }
    }

    // 2. Vehicle match
    for (const group of VEHICLE_AMP_MAP) {
      if (group.keys.some((k) => normalized.includes(k))) {
        const recommended = activeBatteries.filter((b) => group.amps.includes(Number(b.capacity)));
        const lines = recommended.slice(0, 6).map((b) => `• ${b.brand} ${toFa(b.capacity)} آمپر: ${fmtToman(b.price)}`);
        return {
          content:
            `برای «${group.label}» معمولاً باتری ${group.amps.map((a) => toFa(a)).join(' یا ')} آمپر مناسب است:\n\n` +
            lines.join('\n') +
            '\n\n💡 در فروشگاه می‌توانید هر آمپر و برندی که بخواهید را مستقیماً (بدون اجبار به انتخاب خودرو) سفارش دهید.',
          actions: [
            { label: 'انتخاب و سفارش باتری', to: '/batteries' },
            { label: 'درخواست اعزام امدادگر', to: '/emergency' }
          ]
        };
      }
    }

    // 3. Brand inquiry (Azar / CarPile)
    const asksAzar = normalized.includes('آذر') || normalized.includes('اذر') || normalized.includes('azar');
    const asksCarpile = normalized.includes('کارپیل') || normalized.includes('اشجع') || normalized.includes('carpile');
    if (asksAzar && !asksCarpile) {
      const list = activeBatteries.filter((b) => b.brand.includes('آذر'));
      return {
        content:
          'لیست قیمت روز باتری‌های «آذر (AZAR)» با ارسال و نصب رایگان:\n\n' +
          list.map((b) => `• ${toFa(b.capacity)} آمپر: ${fmtToman(b.price)}`).join('\n'),
        actions: [{ label: 'سفارش باتری آذر', to: '/batteries' }]
      };
    }
    if (asksCarpile && !asksAzar) {
      const list = activeBatteries.filter((b) => b.brand.includes('کارپیل'));
      return {
        content:
          'لیست قیمت روز باتری‌های «کارپیل (اشجع)» با ارسال و نصب رایگان:\n\n' +
          list.map((b) => `• ${toFa(b.capacity)} آمپر: ${fmtToman(b.price)}`).join('\n'),
        actions: [{ label: 'سفارش باتری کارپیل', to: '/batteries' }]
      };
    }

    // 4. Heavy / Trailer batteries
    if (normalized.includes('سنگین') || normalized.includes('تریلی') || normalized.includes('کامیون') || normalized.includes('150 کیلومتر')) {
      const heavy = activeBatteries.filter((b) => Number(b.capacity) >= 90);
      return {
        content:
          'موجودی باتری‌های نیمه‌سنگین، سنگین و تریلی (ارسال تا شعاع ۱۵۰ کیلومتری):\n\n' +
          heavy.map((b) => `• ${b.brand} ${toFa(b.capacity)} آمپر: ${fmtToman(b.price)}`).join('\n'),
        actions: [
          { label: 'سفارش باتری سنگین', to: '/batteries' },
          { label: 'تماس با امداد سنگین', href: telHref }
        ]
      };
    }

    // 5. General price list inquiry
    if (normalized.includes('قیمت') || normalized.includes('لیست') || normalized.includes('چند') || normalized.includes('تعرفه') || normalized.includes('باتری')) {
      const azarPrices = activeBatteries.filter((b) => b.brand.includes('آذر')).map((b) => b.price);
      const cpPrices = activeBatteries.filter((b) => b.brand.includes('کارپیل')).map((b) => b.price);
      const minAzar = azarPrices.length ? Math.min(...azarPrices) : 5350000;
      const minCp = cpPrices.length ? Math.min(...cpPrices) : 5850000;
      const maxAll = activeBatteries.length ? Math.max(...activeBatteries.map((b) => b.price)) : 26300000;
      return {
        content:
          'عرضه مستقیم باتری‌های «آذر (AZAR)» و «کارپیل (اشجع)» از ۵۰ تا ۲۲۵ آمپر با گارانتی شرکتی:\n\n' +
          `• شروع قیمت آذر باتری (۵۰ آمپر): ${fmtToman(minAzar)}\n` +
          `• شروع قیمت کارپیل اشجع (۵۰ آمپر): ${fmtToman(minCp)}\n` +
          `• باتری‌های سنگین و تریلی تا ۲۲۵ آمپر: تا ${fmtToman(maxAll)}\n\n` +
          'ارسال، نصب و تست دینام در چابهار و حومه کاملاً رایگان است! آمپر مورد نظرتان را بنویسید یا وارد فروشگاه شوید.',
        actions: [
          { label: 'مشاهده کامل ۲۰ مدل باتری', to: '/batteries' },
          { label: `تماس مستقیم: ${toFa(phone)}`, href: telHref }
        ]
      };
    }

    // 6. Technical / Dead battery / Dispatch ETA
    if (normalized.includes('خوابیده') || normalized.includes('روشن') || normalized.includes('دینام') || normalized.includes('استارت') || normalized.includes('برق') || normalized.includes('چقدر طول') || normalized.includes('امداد')) {
      const depAmt = s.deposit?.enabled ? fmtToman(s.deposit.amount) : null;
      return {
        content:
          `واحد سیار ما شبانه‌روزی ۲۴ ساعته در چابهار و حومه آماده اعزام فوری است (میانگین زمان رسیدن در شهر: ۱۵ تا ۲۵ دقیقه).\n\n` +
          (depAmt ? `جهت ثبت آنلاین اعزام، بیعانه حضور (${depAmt}) پرداخت می‌شود. ` : '') +
          `برای مشاوره فنی مستقیم با امدادگر (حمید آقا) هم می‌توانید با شماره ${toFa(phone)} تماس بگیرید.`,
        actions: [
          { label: 'ثبت درخواست امداد فوری', to: '/emergency' },
          { label: `تماس با امدادگر: ${toFa(phone)}`, href: telHref }
        ]
      };
    }

    // 7. Deposit / Tracking / Payment
    if (normalized.includes('بیعانه') || normalized.includes('پرداخت') || normalized.includes('فاکتور') || normalized.includes('پیگیری')) {
      return {
        content:
          `پرداخت بیعانه حضور (${fmtToman(s.deposit?.amount || 80000)}) و تسویه صورت‌حساب از طریق درگاه امن آنلاین زیبال انجام می‌شود. همچنین با کد پیگیری می‌توانید وضعیت لحظه‌ای امدادگر را ببینید.`,
        actions: [
          { label: 'پیگیری وضعیت امداد', to: '/track' },
          { label: 'صفحه پرداخت آنلاین', to: '/pay' }
        ]
      };
    }

    // 8. Address / Warranty / Free install
    if (normalized.includes('آدرس') || normalized.includes('کجا') || normalized.includes('ارسال') || normalized.includes('نصب') || normalized.includes('رایگان') || normalized.includes('گارانتی')) {
      return {
        content:
          `📍 آدرس فروشگاه: ${s.address || 'چابهار، کمربندی به سمت منطقه آزاد، بریدگی دوم'}\n` +
          `⏰ ساعت کاری: ${s.hours || 'شبانه‌روزی ۲۴ ساعته'}\n` +
          '🛡️ تمامی باتری‌ها آکبند با گارانتی معتبر شرکتی و ارسال و نصب رایگان در چابهار و حومه هستند (ارسال سنگین تا شعاع ۱۵۰ کیلومتر).',
        actions: [
          { label: 'مناطق تحت پوشش', to: '/areas' },
          { label: 'تماس با ما', to: '/contact' }
        ]
      };
    }

    // 9. Audio tour
    if (normalized.includes('صوتی') || normalized.includes('راهنما') || normalized.includes('تور')) {
      setTimeout(() => {
        setOpen(false);
        window.dispatchEvent(new CustomEvent('open-tour'));
      }, 300);
      return {
        content: 'حتماً! الان راهنمای صوتی سایت را برایتان پخش می‌کنم. 🔊',
        actions: []
      };
    }

    return {
      content:
        'من پشتیبان هوشمند امداد باتری چابهار هستم. کافیست آمپر مورد نظر (مثلاً «۶۰ آمپر» یا «۲۰۰ آمپر») یا مدل خودرویتان را بنویسید تا قیمت دقیق را بگویم.\n' +
        `برای هماهنگی تلفنی فوری هم خط مستقیم ما شبانه‌روزی برقرار است: ${toFa(phone)}`,
      actions: [
        { label: 'فروشگاه باتری', to: '/batteries' },
        { label: 'درخواست امداد فوری', to: '/emergency' }
      ]
    };
  };

  const send = (overrideText) => {
    const text = (typeof overrideText === 'string' ? overrideText : input).trim();
    if (!text || loading) return;

    setMsgs((prev) => [...prev, { role: 'user', content: text }]);
    setInput('');
    setLoading(true);

    setTimeout(() => {
      const reply = buildSmartReply(text);
      setMsgs((prev) => [...prev, { role: 'assistant', content: reply.content, actions: reply.actions }]);
      setLoading(false);
    }, 320);
  };

  return (
    <div className="chatbot-wrapper">
      {/* پنجره چت */}
      <div className={cn('chatbot-window', open && 'open')} aria-hidden={!open}>
        <div className="chatbot-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <span className="chatbot-avatar">
              <Icon name="sparkle" size={18} />
            </span>
            <div>
              <b style={{ display: 'block', fontSize: '0.96rem', lineHeight: 1.3, color: '#fff' }}>پشتیبان هوشمند امداد باتری</b>
              <small style={{ color: 'rgba(255,255,255,0.9)', fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                <i className="chatbot-online-dot" /> آنلاین • استعلام آنی موجودی و قیمت روز
              </small>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="chatbot-close-btn"
            aria-label="بستن پشتیبان هوشمند"
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        <div ref={bodyRef} className="chatbot-messages">
          {msgs.map((m, i) => (
            <div
              key={i}
              className={cn('chatbot-bubble', m.role === 'user' ? 'user' : 'assistant')}
            >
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
                        onClick={() => {
                          setOpen(false);
                          nav(act.to);
                        }}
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
            <div className="chatbot-bubble assistant typing-bubble" aria-label="در حال بررسی">
              <span className="dot-flashing">
                <i />
                <i />
                <i />
              </span>
            </div>
          )}
          <div ref={endRef} style={{ height: 2 }} />
        </div>

        {!loading && (
          <div className="chatbot-quick-bar">
            {QUICK_QUESTIONS.map((q, idx) => (
              <button
                key={idx}
                type="button"
                className="chatbot-quick-chip"
                onClick={() => send(q)}
              >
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
            placeholder="مثلاً: باتری ۶۰ آمپر یا پژو پارس..."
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

      {/* دکمه‌های شناور دسکتاپ: پشتیبان هوشمند + راهنمای صوتی (در موبایل از SpeedDial استفاده می‌شود) */}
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
        <button
          type="button"
          className="desktop-tour-btn"
          onClick={() => window.dispatchEvent(new CustomEvent('open-tour'))}
          title="پخش راهنمای صوتی سایت"
        >
          🔊 راهنمای صوتی
        </button>
      </div>
    </div>
  );
}
