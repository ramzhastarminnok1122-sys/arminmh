import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Field, PhoneInput } from '../components/ui';
import { cn, isMobile, normPhone, phoneError, nameError, toEn, toFa, uid } from '../lib/utils';

const CUST_KEY = 'chb_customer';
const SMS_COOLDOWN_KEY = 'chb_sms_cooldown_until';

function makeChallenge() {
  const a = 2 + Math.floor(Math.random() * 5);
  const b = 1 + Math.floor(Math.random() * 4);
  const ans = a + b;
  const opts = [...new Set([ans, ans + 2, Math.max(1, ans - 1)])].sort(() => Math.random() - 0.5);
  return { a, b, ans, opts };
}

export default function Auth() {
  const { state, update, toast } = useStore();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const next = sp.get('next') || '/account';

  const [step, setStep] = useState(1);
  const [f, setF] = useState({ phone: '', otp: '', name: '', hp: '' });
  const [challenge, setChallenge] = useState(makeChallenge);
  const [pickedAns, setPickedAns] = useState(null);
  const [err, setErr] = useState('');
  const [sentOtp, setSentOtp] = useState('');
  const [sending, setSending] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState(() => {
    try {
      const until = Number(sessionStorage.getItem(SMS_COOLDOWN_KEY) || 0);
      return Math.max(0, Math.ceil((until - Date.now()) / 1000));
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const t = setInterval(() => {
      setCooldownLeft((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownLeft]);

  const set = (p) => setF((prev) => ({ ...prev, ...p }));

  const existingUser = useMemo(() => {
    const p = normPhone(f.phone);
    if (!isMobile(p)) return null;
    return (state.users || []).find((x) => x.phone === p) || null;
  }, [f.phone, state.users]);

  const sendOtp = async () => {
    if (!navigator.onLine) {
      const offlineMsg = 'شما آفلاین هستید. لطفاً اینترنت خود را بررسی کنید.';
      toast(offlineMsg, 'error');
      setErr(offlineMsg);
      return;
    }
    if (f.hp) {
      setErr('درخواست نامعتبر تشخیص داده شد.');
      return;
    }
    const pErr = phoneError(f.phone);
    if (pErr) {
      setErr(pErr);
      return;
    }
    if (pickedAns !== challenge.ans) {
      setErr('لطفاً ابتدا گزینه درست تایید امنیتی (ضد ربات) را انتخاب کنید.');
      return;
    }
    if (cooldownLeft > 0) {
      setErr(`لطفاً ${toFa(cooldownLeft)} ثانیه دیگر برای ارسال مجدد صبر کنید.`);
      return;
    }

    const p = normPhone(f.phone);
    const u = (state.users || []).find((x) => x.phone === p);
    if (u && u.blocked) {
      setErr('دسترسی این شماره مسدود شده است. لطفاً با پشتیبانی تماس بگیرید.');
      return;
    }

    setErr('');
    setSending(true);

    const generatedCode = Math.floor(10000 + Math.random() * 90000).toString();
    setSentOtp(generatedCode);

    try {
      const res = await fetch('/api/sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: p,
          hp: f.hp,
          message: `کد تایید ورود به امداد باتری ایرانیان:\n${generatedCode}`,
          template: 'chabahar-auth',
          token: generatedCode
        })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const status = errorData?.data?.return?.status;
        let errStr = errorData?.error || errorData?.data?.return?.message || errorData?.data?.entries?.[0]?.statustext || 'ارتباط با سرور پیامک برقرار نشد';

        if (status === 412) {
          errStr = 'خطای خط فرستنده کاوه‌نگار (۴۱۲): مقدار KAVENEGAR_SENDER را در تنظیمات سرور بررسی کنید.';
        } else if (status === 411) {
          errStr = 'دریافت پیامک خدماتی/تبلیغاتی روی خط شما بسته است.';
        } else if (status === 401 || status === 403) {
          errStr = 'کلید API پیامک در سرور تنظیم نشده یا منقضی است.';
        }

        setErr(errStr);
        toast(errStr, 'error');
        setSending(false);
        return;
      }
    } catch (e) {
      setErr('خطا در ارتباط با سرور پیامک.');
      setSending(false);
      return;
    }

    const until = Date.now() + 90 * 1000;
    try { sessionStorage.setItem(SMS_COOLDOWN_KEY, String(until)); } catch {}
    setCooldownLeft(90);
    setSending(false);

    if (u && u.name && !f.name) {
      set({ name: u.name });
    }
    toast('کد تایید ۵ رقمی به موبایل شما پیامک شد.', 'success');
    setStep(2);
  };

  const verifyOtp = () => {
    if (!navigator.onLine) {
      const offlineMsg = 'شما آفلاین هستید. لطفاً اینترنت خود را بررسی کنید.';
      toast(offlineMsg, 'error');
      setErr(offlineMsg);
      return;
    }

    const enteredOtp = toEn(f.otp).trim();
    if (enteredOtp !== sentOtp) {
      setErr('کد وارد شده اشتباه است. لطفاً مجدداً بررسی کنید.');
      return;
    }

    const p = normPhone(f.phone);
    const existing = (state.users || []).find((x) => x.phone === p);
    const cleanName = (f.name || '').trim().replace(/\s+/g, ' ');

    if (!existing && cleanName && nameError(cleanName)) {
      setErr(nameError(cleanName));
      return;
    }

    setErr('');
    const finalName = existing?.name || cleanName || 'مشتری امداد چابهار';
    const userObj = existing
      ? { ...existing, name: cleanName || existing.name, verified: true, lastLoginAt: Date.now() }
      : {
          id: uid(),
          name: finalName,
          phone: p,
          verified: true,
          createdAt: Date.now(),
          blocked: false,
          bonusPoints: 15
        };

    update((s) => {
      const list = [...(s.users || [])];
      const idx = list.findIndex((x) => x.phone === p);
      if (idx >= 0) list[idx] = userObj;
      else list.unshift(userObj);
      return { ...s, users: list };
    });

    localStorage.setItem(
      CUST_KEY,
      JSON.stringify({ id: userObj.id, name: userObj.name, phone: userObj.phone })
    );
    window.dispatchEvent(new Event('customer_changed'));

    toast(`خوش آمدید ${userObj.name} عزیز 🎉`, 'success');
    nav(next, { replace: true });
  };

  return (
    <div className="page auth-page">
      <div className="container" style={{ maxWidth: 520 }}>
        <div className="page-head" style={{ textAlign: 'center' }}>
          <span className="kicker">احراز هویت امن پیامکی • محافظت‌شده در برابر شماره‌های فیک</span>
          <h1 className="page-title text-brand">ورود و عضویت سریع</h1>
          <p className="page-desc">
            با ورود به حساب خود، درخواست امداد فوری ثبت می‌کنید، خودروهایتان را در «گاراژ من» ذخیره می‌کنید و سوابق سفارش‌ها و امدادهای خود را یکجا دنبال می‌کنید.
          </p>
        </div>

        <div className="auth-box auth-card">
          {step === 1 && (
            <>
              {/* فیلد مخفی ضد ربات (Honeypot) */}
              <input
                type="text"
                name="website_url"
                value={f.hp}
                onChange={(e) => set({ hp: e.target.value })}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', height: 0, width: 0 }}
              />

              <div className="form-grid" style={{ gridTemplateColumns: '1fr', gap: 16 }}>
                <Field label="شماره موبایل واقعی (همراه‌اول، ایرانسل، رایتل یا شاتل)" required>
                  <PhoneInput
                    value={f.phone}
                    onChange={(v) => set({ phone: v })}
                    placeholder="0915 123 4567"
                    autoFocus
                  />
                </Field>

                {!existingUser && isMobile(f.phone) && (
                  <Field label="نام و نام خانوادگی" hint="جهت صدور برگ گارانتی و فاکتور رسمی">
                    <input
                      type="text"
                      className="input"
                      placeholder="مثلاً: محمد آرمین محمدی"
                      value={f.name}
                      onChange={(e) => set({ name: e.target.value })}
                    />
                  </Field>
                )}

                {existingUser && (
                  <div className="note-box" style={{ background: 'rgba(23, 178, 106, 0.09)', borderColor: 'rgba(23, 178, 106, 0.32)', color: '#0e7a48' }}>
                    <Icon name="check" size={16} />
                    <span>حساب <b>{existingUser.name}</b> شناسایی شد. تایید امنیتی زیر را بزنید تا کد ارسال شود.</span>
                  </div>
                )}

                {/* تایید یک‌لمسی انسان‌بودن برای جلوگیری از سوختن شارژ پیامک توسط ربات */}
                <div className="human-check-box">
                  <span>
                    <Icon name="shield" size={15} /> تایید کاربر واقعی: حاصل <b>{toFa(challenge.a)} + {toFa(challenge.b)}</b> چند می‌شود؟
                  </span>
                  <div className="human-check-opts">
                    {challenge.opts.map((num) => (
                      <button
                        key={num}
                        type="button"
                        className={cn('chip', pickedAns === num && 'on')}
                        onClick={() => { setPickedAns(num); setErr(''); }}
                      >
                        {toFa(num)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {err && (
                <p className="field-error" style={{ marginTop: 12 }}>
                  <Icon name="alert" size={14} /> {err}
                </p>
              )}

              <Btn
                variant="primary"
                icon={sending ? 'clock' : 'send'}
                disabled={sending || cooldownLeft > 0}
                onClick={sendOtp}
                style={{ width: '100%', justifyContent: 'center', marginTop: 18, minHeight: 52 }}
              >
                {sending
                  ? 'در حال ارسال پیامک تایید...'
                  : cooldownLeft > 0
                    ? `ارسال مجدد تا ${toFa(cooldownLeft)} ثانیه دیگر`
                    : 'دریافت کد تایید پیامکی'}
              </Btn>

              <p style={{ fontSize: '0.77rem', color: 'var(--muted)', marginTop: 12, textAlign: 'center' }}>
                ورود شما به منزله پذیرش <Link to="/terms" style={{ color: 'var(--brand)', fontWeight: 700 }}>قوانین و مقررات امنیتی سامانه</Link> است.
              </p>
            </>
          )}

          {step === 2 && (
            <>
              <div className="form-grid" style={{ gridTemplateColumns: '1fr', gap: 16 }}>
                <Field label={`کد ۵ رقمی ارسال‌شده به ${toFa(f.phone)}`} required style={{ textAlign: 'center' }}>
                  <input
                    type="tel"
                    className="input otp-input"
                    maxLength={5}
                    value={f.otp}
                    onChange={(e) => set({ otp: e.target.value })}
                    style={{ fontSize: '1.5rem', letterSpacing: 8, textAlign: 'center', direction: 'ltr' }}
                    autoFocus
                    placeholder="_ _ _ _ _"
                    onKeyDown={(e) => e.key === 'Enter' && toEn(f.otp).trim().length === 5 && verifyOtp()}
                  />
                </Field>
              </div>

              {err && (
                <p className="field-error" style={{ marginTop: 12, textAlign: 'center' }}>
                  <Icon name="alert" size={14} /> {err}
                </p>
              )}

              <Btn
                variant="primary"
                onClick={verifyOtp}
                disabled={toEn(f.otp).trim().length !== 5}
                style={{ width: '100%', justifyContent: 'center', marginTop: 18, minHeight: 52 }}
              >
                تایید کد و ورود
              </Btn>

              <div style={{ textAlign: 'center', marginTop: 16 }}>
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => {
                    setStep(1);
                    set({ otp: '' });
                    setChallenge(makeChallenge());
                    setPickedAns(null);
                    setErr('');
                  }}
                  style={{ fontSize: '0.9rem', color: 'var(--muted)' }}
                >
                  اصلاح شماره موبایل
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
