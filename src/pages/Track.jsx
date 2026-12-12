import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useStore, LABEL, ORDER, RANK } from '../lib/store';
import { Btn, Icon, StatusBadge, Stars, Badge } from '../components/ui';
import RealChabaharMap from '../components/RealChabaharMap';
import { cn, clamp, toFa, toEn, dt, uid } from '../lib/utils';

function normalizeTrackInput(raw) {
  const en = toEn(String(raw || '')).toUpperCase().replace(/\s+/g, '').trim();
  if (!en) return '';
  if (/^\d{4,8}$/.test(en)) return `CHB-${en}`;
  if (/^CHB\d{4,8}$/.test(en)) return `CHB-${en.slice(3)}`;
  return en;
}

/* ---------- دستیار هوشمند پاسخگو ---------- */
function botReply(req, text, techName) {
  const t = text.toLowerCase();
  const has = (...w) => w.some((x) => text.includes(x));
  if (has('سلام', 'درود', 'وقت')) return 'سلام و درود! 👋 من دستیار هوشمند امداد هستم. هر سوالی درباره درخواست‌تان دارید بپرسید؛ اگر پیچیده بود، همکاران انسانی هم در چت هستند.';
  if (has('کجا', 'کِجا', 'دیر', 'طول', 'چقدر', 'کی می', 'چه وقت', 'راه')) {
    if (RANK[req.status] >= 4) return 'امدادگر به محل رسیده و مشغول کار است. الان کنار خودروی شماست. 🚻';
    if (req.status === 'enroute') return `${techName || 'امدادگر ما'} الان در مسیر شماست و بر اساس ترافیک مسیر، حدود ${Math.max(1, Math.ceil(((req.travel || 180) * 1000 - (Date.now() - req.enrouteAt)) / 60000))} دقیقه دیگر می‌رسد. نقشه زنده بالای همین صفحه را ببینید. 🚗`;
    if (req.status === 'assigned') return `${techName || 'امدادگر'} تعیین شده و دارد تجهیزات را آماده می‌کند؛ چند دقیقه دیگر حرکت می‌کند.`;
    return 'درخواست شما در صف بررسی است و در حال هماهنگی نزدیک‌ترین امدادگر هستیم. معمولاً کل فرایند کمتر از ۳۰ دقیقه است.';
  }
  if (has('قیمت', 'هزینه', 'تومان', 'چند', 'پول', 'نرخ')) {
    if (req.report && req.report.price > 0) return `صورت‌حساب نهایی شما ${toFa(req.report.price.toLocaleString('en-US'))} تومان است؛ از دکمه «پرداخت فاکتور» در همین صفحه می‌توانید رسید را آپلود کنید.`;
    if (req.report) return 'برای شما هزینه امداد صفر ثبت شده — مشکل بدون تعویض باتری حل شد. 🙌';
    return 'هزینه دقیق بعد از تست در محل مشخص می‌شود و قبل از شروع کار با خودتان هماهنگ می‌شود؛ هیچ هزینه پنهانی نداریم.';
  }
  if (has('باتری', 'شارژ', 'دینام')) return 'امدادگر دستگاه تستر همراه دارد؛ اول باتری و دینام را تست می‌کند و اگر باتری سالم باشد، صادقانه همین را می‌گوید — چیزی که لازم ندارید نمی‌فروشیم.';
  if (has('شکایت', 'ناراضی', 'مشکل داشت', 'بد بود')) return 'متأسفیم از تجربه نامطلوب! پیام شما با اولویت به مدیر پشتیبانی ارجاع شد و حداکثر تا چند ساعت آینده برای پیگیری با شما تماس می‌گیرند. 🙏';
  if (has('ممنون', 'مرسی', 'سپاس', 'لطف')) return 'خواهش می‌کنم! وظیفه‌است. 🌟 اگر رضایت داشتید، نظرتان در صفحه «نظرات» برای ما گران‌بهاست.';
  return 'پیام شما ثبت شد و امدادگر در جریان است. اگر فوری است، تماس مستقیم با امدادگر یا شماره شبانه‌روزی سریع‌تر جواب می‌دهد.';
}

export default function Track() {
  const { code } = useParams();
  const nav = useNavigate();
  const { state, update, toast } = useStore();
  const [q, setQ] = useState(() => (code ? normalizeTrackInput(code) : ''));
  const [tick, setTick] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [typing, setTyping] = useState(false);
  const chatEnd = useRef(null);

  useEffect(() => {
    if (code) setQ(normalizeTrackInput(code));
  }, [code]);

  useEffect(() => {
    document.body.classList.toggle('support-chat-open', chatOpen);
    return () => document.body.classList.remove('support-chat-open');
  }, [chatOpen]);

  useEffect(() => {
    const iv = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(iv);
  }, []);

  const normalizedUrlCode = useMemo(() => normalizeTrackInput(code), [code]);

  const req = useMemo(() => {
    if (!normalizedUrlCode) return null;
    const rawDigits = normalizedUrlCode.replace(/^CHB-/, '');
    return (state.requests || []).find((r) => {
      const rc = normalizeTrackInput(r.code);
      return rc === normalizedUrlCode || rc.replace(/^CHB-/, '') === rawDigits;
    });
  }, [state.requests, normalizedUrlCode]);

  const myRecentRequests = useMemo(() => {
    const myPhone = state.currentUser?.phone;
    if (!myPhone) return [];
    return (state.requests || [])
      .filter((r) => r.customer?.phone === myPhone)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 3);
  }, [state.requests, state.currentUser?.phone]);

  const submitLookup = (e) => {
    if (e) e.preventDefault();
    const cleaned = normalizeTrackInput(q);
    if (!cleaned) {
      toast('لطفاً کد پیگیری خود را وارد کنید (مثلاً CHB-314507)', 'error');
      return;
    }
    nav(`/track/${encodeURIComponent(cleaned)}`);
  };
  const tech = req && (state.technicians || []).find((t) => t.id === req.technicianId);

  const progress = useMemo(() => {
    if (!req || req.status === 'new' || req.status === 'reviewing') return null;
    if (RANK[req.status] >= 4) return 1;
    if (!req.enrouteAt) return 0;
    return clamp((Date.now() - req.enrouteAt) / ((req.travel || 180) * 1000), 0, 1);
  }, [req, state, tick]);

  const etaMin = useMemo(() => {
    if (!req) return null;
    if (RANK[req.status] >= 4) return 0;
    if (!req.enrouteAt) return null;
    return Math.max(1, Math.ceil(((req.travel || 180) * 1000 - (Date.now() - req.enrouteAt)) / 60000));
  }, [req, state, tick]);

  const payments = useMemo(() => req ? (state.payments || []).filter((p) => p.refId === req.code) : [], [state.payments, req]);
  const dep = state.settings.deposit || { amount: 0 };
  const depPayment = payments.find((p) => p.kind === 'deposit');
  const depApproved = req && (req.deposit?.status === 'approved' || req.deposit?.status === 'paid' || req.deposit?.paid || req.deposit?.status === 'waived' || depPayment?.status === 'approved');
  const depPending = req && req.deposit?.status === 'pending';
  const invoicePayment = payments.find((p) => p.kind === 'service');
  const invoicePaid = req && (req.invoicePaid || req.paid || req.status === 'approved' || invoicePayment?.status === 'approved');
  const rawInvoice = req?.report ? (req.report.price || 0) : 0;
  const invoiceRemaining = rawInvoice;

  const sendMsg = () => {
    if (!navigator.onLine) {
      toast('شما آفلاین هستید. لطفاً اینترنت خود را بررسی کنید.', 'error');
      return;
    }
    if (!msg.trim() || !req) return;
    const text = msg.trim();
    update((s) => ({
      ...s,
      requests: s.requests.map((r) => r.id === req.id ? { ...r, chat: [...(r.chat || []), { id: uid(), from: 'customer', text, at: Date.now() }] } : r)
    }));
    setMsg('');
    const hasAgent = (req.chat || []).some((m) => m.from === 'agent');
    if (!hasAgent) {
      setTyping(true);
      const reply = botReply(req, text, tech?.name);
      setTimeout(() => {
        update((s) => ({
          ...s,
          requests: s.requests.map((r) => r.id === req.id ? { ...r, chat: [...(r.chat || []), { id: uid(), from: 'bot', text: reply, at: Date.now() }] } : r)
        }));
        setTyping(false);
      }, 1500);
    }
  };

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth' }); }, [req?.chat?.length, typing, chatOpen]);

  if (!code || !req) {
    const emergencyTel = (state.settings?.emergencyPhone || '09378330096').replace(/\s/g, '');
    return (
      <div className="page">
        <div className="container" style={{ maxWidth: 640 }}>
          <div className="page-head" style={{ textAlign: 'center' }}>
            <span className="kicker">رهگیری زنده و لحظه‌ای</span>
            <h1>پیگیری وضعیت درخواست امداد</h1>
            <p style={{ marginInline: 'auto' }}>
              کد پیگیری دریافتی (مانند <b dir="ltr">CHB-314507</b> یا فقط عدد کد) را وارد کرده و دکمه جستجو را بزنید.
            </p>
          </div>

          <div className="wiz-card track-lookup-card">
            <form onSubmit={submitLookup} className="track-lookup-form" noValidate>
              <label htmlFor="track-code-field" className="track-lookup-label">
                <Icon name="pin" size={16} />
                <span>کد پیگیری درخواست امداد:</span>
              </label>

              <div className="track-lookup-row">
                <div className="track-input-wrap">
                  <input
                    id="track-code-field"
                    type="text"
                    inputMode="text"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    className="track-code-input"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="CHB-314507"
                    aria-label="کد پیگیری درخواست امداد"
                  />
                  {q && (
                    <button
                      type="button"
                      className="track-clear-btn"
                      onClick={() => {
                        setQ('');
                        if (code) nav('/track', { replace: true });
                      }}
                      aria-label="پاک کردن کد"
                    >
                      <Icon name="x" size={16} />
                    </button>
                  )}
                </div>

                <button type="submit" className="btn btn-yellow track-search-btn">
                  <Icon name="search" size={20} />
                  <span>جستجو و رهگیری آنی</span>
                </button>
              </div>

              <div className="track-lookup-hint">
                <span>می‌توانید اعداد را فارسی یا انگلیسی (با یا بدون پیشوند <b dir="ltr">CHB-</b>) وارد کنید.</span>
              </div>
            </form>

            {myRecentRequests.length > 0 && (
              <div className="track-recent-box">
                <span className="track-recent-title">درخواست‌های اخیر شما:</span>
                <div className="track-recent-chips">
                  {myRecentRequests.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className="track-recent-chip"
                      onClick={() => {
                        setQ(r.code);
                        nav(`/track/${encodeURIComponent(r.code)}`);
                      }}
                    >
                      <b dir="ltr">{r.code}</b>
                      <small>{LABEL[r.status] || r.status}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {code && !req && (
              <div className="track-notfound-box" role="alert">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <Icon name="alert" size={20} style={{ flex: 'none', marginTop: 2 }} />
                  <div>
                    <b>درخواستی با کد «<span dir="ltr">{normalizedUrlCode || code}</span>» پیدا نشد.</b>
                    <p>لطفاً صحت کد واردشده را بررسی کنید یا برای پیگیری فوری مستقیماً با واحد اعزام تماس بگیرید.</p>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                  <a href={`tel:${emergencyTel}`} className="btn btn-yellow btn-sm">
                    <Icon name="phone" size={16} /> تماس مستقیم پشتیبانی
                  </a>
                  <Btn to="/emergency" variant="red" size="sm" icon="bolt">ثبت درخواست امداد جدید</Btn>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const rank = RANK[req.status];
  const chat = req.chat || [];

  return (
    <div className="page">
      <div className="container">
        <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <span className="kicker">رهگیری زنده</span>
            <h1>وضعیت درخواست شما</h1>
            <p style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
              <span className="copy-code">{req.code}
                <button className="icon-btn" style={{ color: '#ffd23f', width: 28, height: 28 }} aria-label="کپی کد"
                  onClick={() => { navigator.clipboard?.writeText(req.code); toast('کد پیگیری کپی شد'); }}>
                  <Icon name="copy" size={15} />
                </button>
              </span>
              <StatusBadge status={req.status} />
              {(req.deposit?.status === 'approved' || req.deposit?.status === 'paid' || req.deposit?.paid) && <Badge tone="green" dot>بیعانه تایید شد</Badge>}
              {req.deposit?.status === 'waived' && <Badge tone="blue" dot>معاف از بیعانه</Badge>}
              {invoicePaid && <Badge tone="green">فاکتور پرداخت شد</Badge>}
              {rank === 5 && invoiceRemaining > 0 && !invoicePaid && <Badge tone="amber">فاکتور پرداخت‌نشده</Badge>}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Btn to="/track" variant="ghost" icon="search">جستجوی کد دیگر</Btn>
            {rank === 5 && invoiceRemaining > 0 && !invoicePaid && (
              <Btn to={`/pay?req=${req.code}`} variant="yellow" icon="banknote">پرداخت فاکتور — {toFa(invoiceRemaining.toLocaleString('en-US'))} تومان</Btn>
            )}
            <Btn to="/emergency" variant="red" icon="bolt">درخواست جدید</Btn>
          </div>
        </div>

        <div className="track-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* بیعانه حضور */}
            {depPending && rank < 5 && (
              <div className="deposit-card">
                <span className="dc-ring"><Icon name="shield" size={26} /></span>
                <div style={{ flex: 1 }}>
                  <b>برای فعال‌سازی اعزام، بیعانه حضور را پرداخت کنید</b>
                  <div className="deposit-note">
                    مبلغ بیعانه: <b>{toFa((dep.amount || 0).toLocaleString('en-US'))} تومان</b> — {dep.note || 'اگر امدادگر به محل شما برسد و کسی حضور نداشته باشد، بیعانه به‌عنوان هزینه وقت تلف‌شده امدادگر برقرار می‌ماند. در غیر این صورت، کامل بابت حق سرویس و ایاب‌وذهاب محاسبه می‌شود.'}
                  </div>
                </div>
                <Btn to={`/pay?req=${req.code}&kind=deposit`} variant="yellow" icon="banknote">پرداخت بیعانه</Btn>
              </div>
            )}

            {/* ETA */}
            {rank < 5 && (
              <div className="eta-card">
                <span className="eta-ring"><Icon name="truck" size={30} /></span>
                <div style={{ flex: 1 }}>
                  {rank <= 1 && <><b style={{ fontSize: '1.15rem', color: '#ffd23f' }}>{depPending ? 'در انتظار تایید بیعانه…' : 'در حال بررسی…'}</b><span>{depPending ? 'پس از پرداخت بیعانه، امدادگر بلافاصله به‌سمت شما اعزام می‌شود.' : 'چند لحظه دیگر امدادگر تعیین می‌شود و به‌سمت شما حرکت می‌کند.'}</span></>}
                  {rank === 2 && <><b style={{ fontSize: '1.15rem', color: '#ffd23f' }}>امدادگر تعیین شد</b><span>{tech ? `${tech.name} آماده حرکت است.` : 'در حال آماده‌سازی نیرو…'}</span></>}
                  {rank === 3 && <><b>حدود {toFa(etaMin)} دقیقه</b><span>خودروی امدادی در مسیر شماست — موقعیتش را روی نقشه ببینید.</span></>}
                </div>
              </div>
            )}
            {rank >= 5 && (
              <div className="eta-card" style={{ background: 'linear-gradient(135deg,#0c2d1e,#123c2a)' }}>
                <span className="eta-ring" style={{ borderColor: 'rgba(23,178,106,.6)', color: '#4ae39a' }}><Icon name="check" size={30} /></span>
                <div><b style={{ fontSize: '1.2rem', color: '#4ae39a' }}>عملیات انجام شد ✅</b><span>خودروی شما راه افتاد. از اعتمادتان سپاسگزاریم — فاکتور و گارانتی تحویل شد.</span></div>
              </div>
            )}
            {rank === 5 && (
              <div className="note-box" style={{ background: 'rgba(30,107,255,.07)', borderColor: 'rgba(30,107,255,.35)', color: 'var(--brand)' }}>
                <Icon name="sparkle" size={18} />
                <span>🎉 <b>+۱۵ امتیاز</b> باشگاه مشتریان به حساب شما اضافه شد — امتیازها در سفارش بعدی باتری، تخفیف می‌شوند.</span>
              </div>
            )}

            {/* نقشه زنده واقعی چابهار */}
            <div className="admin-panel" style={{ padding: 14 }}>
              <RealChabaharMap readOnly value={req.location} height={290} />
            </div>

            {/* Technician */}
            {tech && (
              <div className="card" style={{ display: 'flex', gap: 15, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="avatar" style={{ width: 54, height: 54, background: tech.color, fontSize: '1.3rem' }}>{tech.name[0]}</span>
                <div style={{ flex: 1 }}>
                  <b>{tech.name}</b>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Stars n={tech.rating} /> <small style={{ color: 'var(--muted)' }}>{toFa(tech.rating)} — {tech.zone}</small>
                  </div>
                </div>
                <Btn href={`tel:${tech.phone.replace(/\s/g, '')}`} variant="green" icon="phone" size="sm">تماس با امدادگر</Btn>
              </div>
            )}

            {/* Details */}
            <div className="card">
              <h3 style={{ marginBottom: 12 }}><Icon name="info" size={18} /> مشخصات درخواست</h3>
              <div className="summary-box">
                <div className="sum-row"><span>نوع مشکل</span><b>{req.problem}</b></div>
                <div className="sum-row"><span>خودرو</span><b>{req.vehicle.brand} {req.vehicle.model} {req.vehicle.year && `— ${toFa(req.vehicle.year)}`}</b></div>
                <div className="sum-row"><span>موقعیت</span><b style={{ textAlign: 'left' }}>{req.location.desc}</b></div>
                <div className="sum-row"><span>زمان ثبت</span><b>{dt(req.createdAt)}</b></div>
                {req.declaration && <div className="sum-row"><span>بیانیه شما</span><b style={{ textAlign: 'left' }}>{req.declaration}</b></div>}
                {req.aiCheck && (
                  <div className="sum-row"><span>بررسی هوشمند آدرس</span><b>{req.aiCheck.area ? `نزدیک ${req.aiCheck.area} — ` : ''}دقت {toFa(req.aiCheck.confidence)}٪</b></div>
                )}
              </div>
            </div>
          </div>

          {/* Timeline */}
          <div className="admin-panel">
            <h2 style={{ fontSize: '1.1rem', marginBottom: 6 }}>مسیر پیشرفت درخواست</h2>
            <p style={{ color: 'var(--muted)', fontSize: '.86rem' }}>وضعیت به‌صورت زنده به‌روزرسانی می‌شود.</p>
            <div className="timeline">
              {ORDER.map((st) => {
                const ev = (req.timeline || []).find((t) => t.status === st);
                const done = rank > RANK[st] || (ev && rank >= RANK[st]);
                const current = rank === RANK[st] && st !== 'done';
                return (
                  <div key={st} className={cn('tl-item', (done || (ev && rank === RANK[st])) && 'done', current && 'current')}>
                    <span className="tl-dot">
                      <Icon name={st === 'done' ? 'check' : st === 'enroute' ? 'truck' : st === 'arrived' ? 'pin' : st === 'assigned' ? 'users' : st === 'reviewing' ? 'search' : 'bolt'} size={15} />
                    </span>
                    <div className="tl-body">
                      <b>{LABEL[st]}</b>
                      <span>{ev ? dt(ev.at) : 'در انتظار…'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            {req.report && (
              <div className="card" style={{ background: 'var(--surface-2)', marginTop: 16 }}>
                <h3 style={{ fontSize: '.95rem', marginBottom: 10 }}><Icon name="wrench" size={15} /> گزارش عملیات و صورت‌حساب</h3>
                <div className="summary-box">
                  <div className="sum-row"><span>باتری تعویضی</span><b>{req.report.battery}</b></div>
                  <div className="sum-row"><span>وضعیت باتری قبلی</span><b>{req.report.oldState}</b></div>
                  {rawInvoice > 0 && <div className="sum-row"><span>مبلغ صورت‌حساب</span><b>{toFa(rawInvoice.toLocaleString('en-US'))} تومان</b></div>}
                  <div className="sum-row"><span>وضعیت پرداخت</span><b style={{ color: invoicePaid ? 'var(--green)' : (invoiceRemaining > 0 ? 'var(--brand)' : 'var(--green)') }}>{invoicePaid ? 'تسویه شد ✔' : (invoiceRemaining > 0 ? `${toFa(invoiceRemaining.toLocaleString('en-US'))} تومان` : 'تسویه شد ✔')}</b></div>
                  {invoicePayment && <div className="sum-row"><span>وضعیت فیش فاکتور</span><b>{invoicePayment.status === 'approved' ? 'تایید شد ✔' : invoicePayment.status === 'rejected' ? 'رد شد' : 'در انتظار تایید حسابداری'}</b></div>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ---------- چت زنده با پشتیبانی و دستیار هوشمند ---------- */}
      {chatOpen && (
        <div className="chat-panel" role="dialog" aria-label="گفتگوی پشتیبانی">
          <div className="chat-head">
            <span className="chat-ava"><Icon name="headset" size={18} /></span>
            <div style={{ flex: 1 }}>
              <b>پشتیبانی امداد</b>
              <small>{typing ? 'دستیار هوشمند در حال نوشتن…' : 'آنلاین — معمولاً چند ثانیه‌ای جواب می‌دهد'}</small>
            </div>
            <button className="icon-btn" style={{ color: '#fff' }} onClick={() => setChatOpen(false)} aria-label="بستن گفتگو"><Icon name="x" size={18} /></button>
          </div>
          <div className="chat-body">
            {chat.length === 0 && (
              <div className="chat-msg bot">
                سلام 👋 من دستیار هوشمند امدادم. درباره <b>زمان رسیدن</b>، <b>هزینه‌ها</b> یا هر ابهام دیگری در درخواست‌تان بپرسید؛ همکاران انسانی هم اینجا هستند.
              </div>
            )}
            {chat.map((m) => (
              <div key={m.id} className={cn('chat-msg', m.from)}>
                {m.text}
                <small>{dt(m.at)}</small>
              </div>
            ))}
            {typing && (
              <div className="chat-msg bot typing"><i /><i /><i /></div>
            )}
            <div ref={chatEnd} />
          </div>
          <div className="chat-input">
            <input className="input" value={msg} onChange={(e) => setMsg(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMsg()} placeholder="پیام خود را بنویسید…" />
            <Btn variant="primary" icon="telegram" onClick={sendMsg} aria-label="ارسال" />
          </div>
        </div>
      )}
      {!chatOpen && (
        <button className="chat-fab" onClick={() => setChatOpen(true)} aria-label="گفتگو با پشتیبانی">
          <Icon name="headset" size={23} />
          <i className="chat-fab-badge">۱</i>
        </button>
      )}
    </div>
  );
}
