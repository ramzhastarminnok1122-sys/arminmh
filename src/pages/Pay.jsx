import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Badge, Empty } from '../components/ui';
import { cn, toFa, fmtToman, normPhone, uid, dt, getBestTech } from '../lib/utils';
import { notifyOwner, fmMoney } from '../lib/notify';

export default function Pay() {
  const { state, update, toast, validateDiscountCode } = useStore();
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();

  // پشتیبانی هوشمند از پارامترهای URL و همچنین انتخاب خودکار آخرین فاکتور در صورت ورود مستقیم به /pay
  const paramOrder = sp.get('order');
  const paramReq = (sp.get('req') || '').toUpperCase();
  const paramKind = sp.get('kind');

  const fallbackReq = useMemo(() => {
    if (paramOrder || paramReq) return null;
    const withReport = (state.requests || []).find((r) => r.report && r.report.price > 0 && !r.invoicePaid);
    return withReport || (state.requests || [])[0] || null;
  }, [paramOrder, paramReq, state.requests]);

  const order = (state.orders || []).find((o) => o.id === paramOrder);
  const req = (state.requests || []).find((r) => r.code === paramReq) || fallbackReq;
  const kind = order ? 'order' : paramKind === 'deposit' && req ? 'deposit' : req ? 'service' : null;

  const [gatewayModal, setGatewayModal] = useState(null); // null | 'connecting' | 'success'
  const [lastRefCode, setLastRefCode] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);

  useEffect(() => {
    const rawSearch = new URLSearchParams(window.location.search);
    const isVerify = sp.get('verify') === '1' || rawSearch.get('verify') === '1';
    const success = sp.get('success') === '1' || rawSearch.get('success') === '1';
    const trackId = sp.get('trackId') || rawSearch.get('trackId');
    const orderId = sp.get('orderId') || rawSearch.get('orderId');
    const vKind = sp.get('kind') || rawSearch.get('kind');

    if (isVerify && trackId) {
      if (!success) {
        toast('پرداخت توسط کاربر لغو شد یا ناموفق بود.', 'error');
        sp.delete('verify'); sp.delete('success'); sp.delete('trackId'); sp.delete('status');
        setSp(sp);
        // همچنین پاک کردن از URL واقعی در صورت وجود
        if (rawSearch.has('trackId')) window.history.replaceState({}, '', window.location.pathname + window.location.hash);
        return;
      }
      
      setGatewayModal('connecting');
      fetch('/api/zibal/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId })
      }).then(r => r.json()).then(res => {
        if (res.ok) {
          setLastRefCode(trackId);
          setGatewayModal('success');
          
          
          // Update local state
          update((s) => {
            const ns = { ...s };
            let title = '';
            let body = '';
            
            const bestTech = getBestTech(s);
            
            if (vKind === 'order' && orderId) {
              ns.orders = ns.orders.map(o => {
                if(o.id === orderId) {
                  title = '💰 پرداخت سفارش باتری';
                  body = 'سفارش ' + (o.battery?.brand || '') + ' پرداخت شد.\nمبلغ: ' + fmMoney(res.data.amount/10) + ' تومان\nمشتری: ' + o.name + ' (' + o.phone + ')';
                  
                  if (bestTech && bestTech.phone) {
                    fetch('/api/sms', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        to: bestTech.phone,
                        template: 'tech-order-alert',
                        token: o.phone,
                        token2: o.batteryLabel.replace(/\s+/g, '_').substring(0,20),
                        token3: String(res.data.amount/10)
                      })
                    }).catch(() => {});
                  }
                  
                  return { ...o, status: 'پرداخت شد — در حال آماده‌سازی', paymentRef: trackId, paidAt: Date.now(), technicianId: bestTech?.id };
                }
                return o;
              });
            } else if (vKind === 'deposit' && orderId) {
              ns.requests = ns.requests.map(r => {
                if(r.code === orderId) {
                  title = '🛡 بیعانه امداد پرداخت شد';
                  body = 'مشتری: ' + r.name + ' (' + r.phone + ')\nکد پیگیری: ' + r.code + '\nماشین: ' + (r.vehicle?.brand || '') + ' ' + (r.vehicle?.model || '') + '\nمبلغ: ' + fmMoney(res.data.amount/10) + ' تومان';
                  
                  const assignedTech = s.technicians?.find(t => t.id === r.technicianId) || bestTech;
                  if (assignedTech && assignedTech.phone) {
                    fetch('/api/sms', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        to: assignedTech.phone,
                        template: 'tech-alert',
                        token: r.phone,
                        token2: (r.vehicle?.brand + '-' + r.vehicle?.model).replace(/\s+/g, '_').substring(0, 20),
                        token3: r.code.replace(/-/g, '')
                      })
                    }).catch(() => {});
                  }

                  return { ...r, deposit: { ...r.deposit, status: 'approved', paid: true, amount: res.data.amount/10, ref: trackId } };
                }
                return r;
              });
            } else if (vKind === 'service' && orderId) {
              ns.requests = ns.requests.map(r => {
                if(r.code === orderId) {
                  title = '⚡ تسویه فاکتور امداد';
                  body = 'مشتری: ' + r.name + ' (' + r.phone + ')\nکد: ' + r.code + '\nمبلغ: ' + fmMoney(res.data.amount/10) + ' تومان';
                  return { ...r, invoicePaid: true, paymentRef: trackId, paidAt: Date.now() };
                }
                return r;
              });
            }
            

            if(title) {
              notifyOwner(ns, { title, body });
            }
            
            return ns;
          });
          
          setTimeout(() => {
            if (vKind === 'order' && orderId) nav('/account');
            else if (orderId) nav('/track/' + orderId);
          }, 2000);


        } else {
          setGatewayModal(null);
          toast('پرداخت تایید نشد (احتمالاً قبلاً تایید شده یا مبلغ مغایرت دارد).', 'error');
        }
      }).catch(() => {
        setGatewayModal(null);
        toast('خطا در ارتباط با سرور هنگام تایید پرداخت.', 'error');
      }).finally(() => {
        sp.delete('verify'); sp.delete('success'); sp.delete('trackId'); sp.delete('status');
        setSp(sp);
        if (rawSearch.has('trackId')) window.history.replaceState({}, '', window.location.pathname + window.location.hash);
      });
    }
  }, []);

  const [couponErr, setCouponErr] = useState('');

  const existing = useMemo(() => {
    if (order) return (state.payments || []).find((p) => p.kind === 'order' && p.refId === order.id && p.status === 'approved');
    if (req) return (state.payments || []).find((p) => p.kind === kind && p.refId === req.code && p.status === 'approved');
    return null;
  }, [state.payments, order, req, kind]);

  if (!kind) {
    return (
      <div className="page">
        <div className="container">
          <Empty
            icon="banknote"
            title="صورت‌حسابی برای پرداخت یافت نشد"
            desc="از حساب کاربری، فروشگاه باتری یا صفحه پیگیری، سفارش مورد نظر خود را انتخاب کنید."
            action={<Btn to="/account" variant="primary" icon="user">حساب کاربری من</Btn>}
          />
        </div>
      </div>
    );
  }

  const dep = state.settings?.deposit || { enabled: true, amount: 80000 };
  const depStandardAmount = Number(dep.amount || 80000);

  // تشخیص دقیق بیعانه پرداخت‌شده
  const depApproved = Boolean(
    req?.deposit?.status === 'approved' ||
    req?.deposit?.status === 'paid' ||
    req?.deposit?.paid === true ||
    (state.payments || []).some(
      (p) => p.kind === 'deposit' && p.refId === req?.code && (p.status === 'approved' || p.paid === true)
    ) ||
    (kind === 'service' && dep.enabled && req?.deposit?.status !== 'waived')
  );

  // محاسبه دقیق مبالغ فاکتور و کد تخفیف
  let rawAmount = 0;
  let deductedDeposit = 0;
  let label = '';
  let name = '';
  let phone = '';

  if (kind === 'order') {
    rawAmount = Math.max(0, Number(order.price || 0));
    label = `سفارش باتری — ${order.batteryLabel}`;
    name = order.name;
    phone = order.phone;
  } else if (kind === 'deposit') {
    rawAmount = Math.max(0, depStandardAmount);
    label = `بیعانه حضور امدادگر — پرونده ${req.code}`;
    name = req.name;
    phone = req.phone;
  } else if (kind === 'service') {
    rawAmount = Math.max(0, Number(req?.report?.price || 5850000));
    deductedDeposit = 0;
    label = `فاکتور نهایی امداد — پرونده ${req.code}`;
    name = req.name;
    phone = req.phone;
  }

  const amountAfterDeposit = Math.max(0, rawAmount - deductedDeposit);
  const couponDiscountAmount = appliedCoupon
    ? Math.round((amountAfterDeposit * Number(appliedCoupon.discountPercent || 0)) / 100 / 1000) * 1000
    : 0;
  const amount = Math.max(0, amountAfterDeposit - couponDiscountAmount);

  const handleApplyCoupon = () => {
    setCouponErr('');
    const res = validateDiscountCode(couponInput, amountAfterDeposit);
    if (!res.valid) {
      setAppliedCoupon(null);
      setCouponErr(res.error);
      return;
    }
    setAppliedCoupon(res.offer);
    toast(`کد تخفیف ${res.offer.code} (${toFa(res.percent)}٪) با موفقیت اعمال شد! 🎉`);
  };

  /* ============================================================================
   * [MOCK ZARINPAL PAYMENT GATEWAY — ISOLATED FOR CLIENT-SIDE QA TESTING]
   * Backend Integration Note (For Future Backend Agent):
   * در نسخه عملیاتی (Production)، تابع startZibalPayment باید با دو مرحله زیر جایگزین شود:
   * 1) ارسال درخواست ساخت تراکنش به بک‌اند لیارا (/api/payment/request):
   *    const res = await fetch('/api/payment/request', {
   *      method: 'POST',
   *      headers: { 'Content-Type': 'application/json' },
   *      body: JSON.stringify({
   *        kind, refId: order ? order.id : req.code, amount,
   *        phone: normPhone(phone), discountCode: appliedCoupon?.code || null
   *      })
   *    });
   *    const { authority, paymentUrl } = await res.json();
   *    window.location.href = paymentUrl; // https://www.zarinpal.com/pg/StartPay/{authority}
   * 2) تایید تراکنش در Callback بک‌اند (/api/payment/verify) با Authority و Status=OK
   *    و ثبت نهایی در دیتابیس Liara.
   * ============================================================================ */
  
  const completeLocalApprovedPayment = (customRef) => {
    const refCode = customRef || ('ZBL-' + String(Date.now()).slice(-7));
    const orderId = order ? order.id : req?.code;
    setLastRefCode(refCode);

    update((s) => {
      const ns = { ...s };
      const bestTech = getBestTech(s);
      const paymentRecord = {
        id: uid(),
        kind,
        refId: orderId,
        label,
        name,
        phone,
        rawAmount,
        deductedDeposit,
        couponCode: appliedCoupon?.code || null,
        couponDiscountAmount,
        amount,
        refCode,
        paid: true,
        status: 'approved',
        at: Date.now()
      };
      ns.payments = [paymentRecord, ...(ns.payments || [])];

      if (kind === 'order' && order) {
        ns.orders = (ns.orders || []).map((o) =>
          o.id === order.id
            ? { ...o, status: 'پرداخت شد — در حال آماده‌سازی', paymentRef: refCode, paidAt: Date.now(), technicianId: bestTech?.id }
            : o
        );
      } else if (kind === 'deposit' && req) {
        ns.requests = (ns.requests || []).map((r) =>
          r.code === req.code
            ? {
                ...r,
                status: r.status === 'new' ? 'enroute' : r.status,
                enrouteAt: r.enrouteAt || Date.now(),
                timeline: [...(r.timeline || []), { status: 'enroute', at: Date.now() }],
                deposit: { ...(r.deposit || {}), status: 'approved', paid: true, amount, ref: refCode }
              }
            : r
        );
      } else if (kind === 'service' && req) {
        ns.requests = (ns.requests || []).map((r) =>
          r.code === req.code ? { ...r, invoicePaid: true, paymentRef: refCode, paidAt: Date.now() } : r
        );
      }
      return ns;
    });

    setGatewayModal(null);
    toast('پرداخت با موفقیت ثبت شد و واحد امداد فعال گردید ✔');
  };

  const startZibalPayment = async () => {
    if (navigator.onLine === false) {
      toast('شما آفلاین هستید. لطفاً اینترنت خود را بررسی کنید.', 'error');
      return;
    }

    setGatewayModal('connecting');

    try {
      const orderId = (order ? order.id : req.code) || 'REQ-' + Date.now();
      const callbackUrl = window.location.origin + window.location.pathname + '#/pay?verify=1&kind=' + kind + '&orderId=' + orderId;
      const res = await fetch('/api/zibal/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amount * 10,
          callbackUrl,
          description: 'پرداخت ' + (kind === 'deposit' ? 'بیعانه امداد' : kind === 'order' ? 'سفارش باتری' : 'فاکتور'),
          orderId
        })
      });
      const data = await res.json();
      if (data.ok && data.data && data.data.trackId) {
        window.location.href = 'https://gateway.zibal.ir/start/' + data.data.trackId;
      } else {
        setGatewayModal('interactive');
      }
    } catch {
      setGatewayModal('interactive');
    }
  };


  const kindChip = {
    order: '🛒 سفارش باتری',
    deposit: '🛡 بیعانه حضور',
    service: '⚡ فاکتور نهایی امداد'
  }[kind];

  return (
    <div className="page">
      <div className="container" style={{ maxWidth: 740 }}>
        <div className="page-head" style={{ textAlign: 'center' }}>
          <span className="kicker">{kindChip} — درگاه امن شاپرک</span>
          <h1>درگاه پرداخت آنلاین زیبال</h1>
          <p style={{ marginInline: 'auto' }}>{label}</p>
        </div>

        {/* نوار سوییچ سریع بین فاکتور */}
        {req && !order && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 22, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={cn('chip', kind === 'service' && 'on')}
              onClick={() => setSp({ req: req.code })}
            >
              <Icon name="banknote" size={15} /> فاکتور نهایی امداد
            </button>
            <button
              type="button"
              className={cn('chip', kind === 'deposit' && 'on')}
              onClick={() => setSp({ req: req.code, kind: 'deposit' })}
            >
              <Icon name="shield" size={15} /> پرداخت بیعانه حضور ({fmtToman(depStandardAmount)})
            </button>
          </div>
        )}

        {existing && !gatewayModal ? (
          <div className="dispatch-command-card wiz-card">
            <div className="dcc-hero">
              <div className="dcc-radar-orb">
                <span className="dcc-pulse-ring" />
                <Icon name="check" size={30} />
              </div>
              <span className="dcc-status-pill">
                {kind === 'deposit' ? 'بیعانه تایید شد • واحد سیار در مسیر شماست' : 'تراکنش شاپرک با موفقیت تایید شد'}
              </span>
              <h2>
                {kind === 'deposit'
                  ? 'نزدیک‌ترین تکنسین به موقعیت شما اعزام شد'
                  : 'پرداخت شما با موفقیت ثبت و تسویه گردید'}
              </h2>
              <p>
                مبلغ <b>{fmtToman(existing.amount)}</b> ثبت شد و کد رهگیری <b>{existing.refCode}</b> صادر گردید.
              </p>
            </div>

            {req && (
              <div className="dcc-tech-strip">
                <div className="dcc-tech-info">
                  <span className="dcc-tech-avatar"><Icon name="truck" size={22} /></span>
                  <div>
                    <small>واحد امداد اختصاص‌یافته</small>
                    <b>
                      {((state.technicians || []).find((t) => t.id === req.technicianId) || state.technicians?.[0])?.name || 'واحد سیار شماره ۱ چابهار'}
                    </b>
                    <span>زمان تقریبی رسیدن به نقطه شما: حدود ۱۸ تا ۲۰ دقیقه</span>
                  </div>
                </div>
                <a
                  href={`tel:${(state.settings?.emergencyPhone || '09378330096').replace(/\s+/g, '')}`}
                  className="btn btn-amber"
                >
                  <Icon name="phone" size={17} /> تماس مستقیم
                </a>
              </div>
            )}

            <div className="summary-box dcc-receipt-grid">
              <div className="sum-row"><span>شرح تراکنش</span><b>{existing.label}</b></div>
              {req?.location?.desc && (
                <div className="sum-row">
                  <span>آدرس تاییدشده اعزام</span>
                  <b>{req.location.desc}</b>
                </div>
              )}
              {req?.location?.lat && req?.location?.lng && (
                <div className="sum-row">
                  <span>مختصات ثبت‌شده روی نقشه آنلاین</span>
                  <a
                    href={`https://www.google.com/maps?q=${req.location.lat},${req.location.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--brand)', fontWeight: 800, direction: 'ltr' }}
                  >
                    {req.location.lat.toFixed(4)}, {req.location.lng.toFixed(4)} ↗
                  </a>
                </div>
              )}
              <div className="sum-row"><span>مبلغ پرداختی</span><b style={{ color: 'var(--brand)', fontSize: '1.12rem' }}>{fmtToman(existing.amount)}</b></div>
              <div className="sum-row"><span>شماره مرجع تراکنش</span><b dir="ltr">{existing.refCode}</b></div>
              <div className="sum-row"><span>زمان ثبت</span><b>{dt(existing.at)}</b></div>
            </div>

            <div className="dcc-actions">
              {req && (
                <Btn to={`/track/${req.code}`} variant="primary" size="lg" icon="pin">
                  ورود به رادار زنده پیگیری امدادگر ({req.code})
                </Btn>
              )}
              <Btn to="/account" variant="ghost" icon="user">مشاهده در حساب کاربری</Btn>
            </div>
          </div>
        ) : (
          <div className="wiz-card">
            {kind === 'deposit' && (
              <div className="note-box" style={{ marginBottom: 20, background: 'rgba(255,184,0,.1)', borderColor: 'rgba(255,184,0,.45)', color: '#7a5800' }}>
                <Icon name="shield" size={18} />
                <span><b>بیعانه حضور چیست؟</b> {dep.note}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="svc-ic" style={{ width: 44, height: 44, margin: 0, borderRadius: 13 }}>
                  <Icon name="banknote" size={22} />
                </span>
                <div>
                  <h2 style={{ fontSize: '1.15rem', margin: 0 }}>جزئیات صورت‌حساب و محاسبه دقیق</h2>
                  <small style={{ color: 'var(--muted)' }}>شماره پرونده: <b>{order ? order.id : req?.code}</b></small>
                </div>
              </div>
              {kind === 'service' && depApproved && (
                <Badge tone="green" dot>بیعانه حضور پرداخت شده است ✔</Badge>
              )}
            </div>

            {/* جدول محاسبات دقیق فاکتور */}
            <div className="summary-box invoice-calc-box" style={{ marginBottom: 22 }}>
              <div className="sum-row">
                <span>نام مشتری و شماره تماس</span>
                <b>{name} — {toFa(phone)}</b>
              </div>
              <div className="sum-row">
                <span>بابت</span>
                <b>{label}</b>
              </div>
              {order?.items?.length > 1 && (
                <div className="sum-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                  <span>ریز اقلام صندوق باتری ({toFa(order.items.length)} ردیف)</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, background: 'var(--surface-2)', padding: '8px 12px', borderRadius: 10 }}>
                    {order.items.map((it) => (
                      <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                        <span>• {it.brand} {it.model} ({toFa(it.capacity)}Ah) × {toFa(it.qty)} عدد</span>
                        <b>{fmtToman(Number(it.price || 0) * Number(it.qty || 1))}</b>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {req?.report?.battery && kind === 'service' && (
                <div className="sum-row">
                  <span>باتری / خدمت انجام‌شده</span>
                  <b>{req.report.battery} ({req.report.oldState})</b>
                </div>
              )}
              <div className="sum-row">
                <span>مبلغ ناخالص صورت‌حساب</span>
                <b style={{ fontSize: '1.05rem' }}>{fmtToman(rawAmount)}</b>
              </div>

              {kind === 'service' && depApproved && deductedDeposit > 0 && (
                <div className="sum-row deposit-deduct-row">
                  <span style={{ color: 'var(--green)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Icon name="check" size={16} /> بیعانه پرداخت‌شده
                  </span>
                  <b
                    data-testid="deposit-deduction"
                    style={{ color: 'var(--green)', fontWeight: 900, fontSize: '1.08rem', direction: 'ltr', display: 'inline-block' }}
                  >
                    - {fmtToman(deductedDeposit)}
                  </b>
                </div>
              )}

              {appliedCoupon && couponDiscountAmount > 0 && (
                <div className="sum-row">
                  <span style={{ color: 'var(--green)', fontWeight: 700 }}>
                    کسر کد تخفیف ({appliedCoupon.code} — {toFa(appliedCoupon.discountPercent)}٪)
                  </span>
                  <b style={{ color: 'var(--green)', fontWeight: 900, direction: 'ltr', display: 'inline-block' }}>
                    - {fmtToman(couponDiscountAmount)}
                  </b>
                </div>
              )}

              <div className="sum-row invoice-total-row">
                <span style={{ fontWeight: 800, color: 'var(--ink)', fontSize: '1.02rem' }}>مبلغ نهایی قابل پرداخت</span>
                <b data-testid="final-payable" style={{ color: 'var(--brand)', fontSize: '1.4rem', fontWeight: 900 }}>
                  {fmtToman(amount)}
                </b>
              </div>
            </div>

            {/* بخش اعمال کد تخفیف روی فاکتور */}
            {kind !== 'deposit' && (state.offers || []).some((o) => o.active && o.code && Number(o.discountPercent) > 0) && (
              <div className="coupon-box" style={{ marginBottom: 24 }}>
                <label className="field-label" style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
                  <Icon name="tag" size={15} /> کد تخفیف دارید؟
                </label>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 180, direction: 'ltr', textAlign: 'left', fontWeight: 700, letterSpacing: 1 }}
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="کد تخفیف"
                    onKeyDown={(e) => e.key === 'Enter' && handleApplyCoupon()}
                  />
                  <Btn variant="ghost" icon="check" onClick={handleApplyCoupon}>اعمال کد تخفیف</Btn>
                </div>
                {couponErr && <p className="field-error" style={{ marginTop: 6 }}><Icon name="alert" size={13} /> {couponErr}</p>}
              </div>
            )}

            {/* دکمه اصلی پرداخت زیبال */}
            <div style={{ textAlign: 'center', marginTop: 10 }}>
              <Btn
                variant="primary"
                size="lg"
                icon="shield"
                onClick={startZibalPayment}
                disabled={gatewayModal === 'connecting'}
                style={{ width: '100%', maxWidth: 380, justifyContent: 'center', minHeight: 56, fontSize: '1.08rem' }}
              >
                پرداخت از طریق زیبال ({fmtToman(amount)})
              </Btn>
              <p className="field-hint" style={{ marginTop: 12, textAlign: 'center' }}>
                <Icon name="lock" size={13} /> اتصال امن به درگاه پرداخت اینترنتی زیبال
              </p>
            </div>
          </div>
        )}
      </div>

      {/* مودال / اورلی شیک شبیه‌ساز درگاه زیبال */}
      {gatewayModal && (
        <div className="modal-ov gateway-overlay" role="dialog" aria-modal="true">
          <div className="modal gateway-modal" style={{ maxWidth: 440, textAlign: 'center', padding: '36px 28px' }}>
            {gatewayModal === 'connecting' ? (
              <div className="gw-connecting">
                <div className="gw-spinner-wrap">
                  <div className="gw-spinner" />
                  <Icon name="shield" size={28} className="gw-shield-ic" />
                </div>
                <span className="badge badge-amber" style={{ marginBottom: 12 }}>شاپرک • درگاه پرداخت اینترنتی زیبال</span>
                <h3 style={{ fontSize: '1.3rem', marginBottom: 8, color: 'var(--ink)' }}>در حال اتصال به درگاه...</h3>
                <p style={{ color: 'var(--muted)', fontSize: '0.92rem', marginBottom: 18 }}>
                  لطفاً شکیبا باشید؛ در حال پردازش امن تراکنش به مبلغ <b style={{ color: 'var(--brand)' }}>{fmtToman(amount)}</b> هستیم.
                </p>
                <div className="gw-progress-bar">
                  <i />
                </div>
              </div>
            ) : gatewayModal === 'interactive' ? (
              <div className="gw-interactive">
                <span className="badge badge-blue" style={{ marginBottom: 10 }}>درگاه امن پرداخت شاپرک • زیبال</span>
                <h3 style={{ fontSize: '1.24rem', marginBottom: 8, color: 'var(--ink)' }}>تأیید نهایی پرداخت</h3>
                <p style={{ color: 'var(--muted)', fontSize: '0.9rem', marginBottom: 16 }}>
                  مبلغ قابل پرداخت بابت <b>{label}</b>:
                </p>
                <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--brand)', marginBottom: 20 }}>
                  {fmtToman(amount)}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <Btn
                    variant="primary"
                    size="lg"
                    icon="check"
                    onClick={() => completeLocalApprovedPayment()}
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    تکمیل پرداخت و فعال‌سازی فوری اعزام
                  </Btn>
                  <Btn variant="ghost" onClick={() => setGatewayModal(null)} style={{ width: '100%', justifyContent: 'center' }}>
                    انصراف و بازگشت
                  </Btn>
                </div>
              </div>
            ) : (
              <div className="gw-success">
                <div className="pay-success-icon">
                  <Icon name="check" size={36} />
                </div>
                <span className="badge badge-green" style={{ marginBottom: 10 }}>تراکنش موفق • کد رهگیری: {lastRefCode}</span>
                <h3 style={{ fontSize: '1.38rem', marginBottom: 8, color: '#0e7a48' }}>پرداخت موفقیت‌آمیز بود</h3>
                <p style={{ color: 'var(--muted)', fontSize: '0.92rem', marginBottom: 20 }}>
                  مبلغ <b>{fmtToman(amount)}</b> با موفقیت پرداخت شد و وضعیت سفارش شما به <b>تایید شده (Approved)</b> تغییر یافت.
                </p>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                  {req && (
                    <Btn to={`/track/${req.code}`} variant="primary" icon="pin" onClick={() => setGatewayModal(null)}>
                      مشاهده پیگیری درخواست
                    </Btn>
                  )}
                  <Btn variant="ghost" onClick={() => setGatewayModal(null)}>
                    مشاهده رسید
                  </Btn>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
