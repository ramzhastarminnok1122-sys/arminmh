import React, { useMemo, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Badge, Empty } from '../components/ui';
import { cn, toFa, fmtToman, uid, dt, getBestTech, telHref } from '../lib/utils';
import { notifyOwner, fmMoney } from '../lib/notify';

export default function Pay() {
  const { state, isLoaded, update, toast } = useStore();
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const verifyHandledRef = useRef('');

  useEffect(() => {
    document.body.classList.add('pay-page-open');
    return () => document.body.classList.remove('pay-page-open');
  }, []);

  const rawSearch = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const cbKind = sp.get('kind') || rawSearch.get('kind');
  const cbOrderId = sp.get('orderId') || rawSearch.get('orderId');

  // فقط شناسه صریح سفارش یا پرونده؛ بدون نمایش خودکار فاکتور سایر مشتریان
  const paramOrder = sp.get('order') || rawSearch.get('order') || (cbKind === 'order' ? cbOrderId : null);
  const paramReq = (sp.get('req') || rawSearch.get('req') || (cbKind && cbKind !== 'order' ? cbOrderId : '') || '').toUpperCase();
  const paramKind = cbKind;
  const isVerifyPending = sp.get('verify') === '1' || rawSearch.get('verify') === '1';

  const order = paramOrder ? (state.orders || []).find((o) => o.id === paramOrder) : null;
  const req = paramReq ? (state.requests || []).find((r) => r.code === paramReq) : null;
  const kind = order ? 'order' : paramKind === 'deposit' && req ? 'deposit' : req ? 'service' : null;

  const [gatewayModal, setGatewayModal] = useState(null); // null | 'connecting' | 'success'
  const [lastRefCode, setLastRefCode] = useState('');

  const dep = state.settings?.deposit || { enabled: true, amount: 80000 };
  const depStandardAmount = Number(dep.amount || 80000);
  const requestDepositAmount = req && req.deposit && req.deposit.amount != null
    ? Math.max(0, Number(req.deposit.amount) || 0)
    : depStandardAmount;

  // تشخیص دقیق بیعانه واقعاً پرداخت‌شده (بدون فرض پرداخت خودکار)
  const depApproved = Boolean(
    req?.deposit?.status === 'approved' ||
    req?.deposit?.paid === true ||
    (state.payments || []).some(
      (p) => p.kind === 'deposit' && p.refId === req?.code && (p.status === 'approved' || p.paid === true)
    )
  );
  const isDepositWaived = kind === 'deposit' && Boolean(req && (
    req.deposit?.status === 'waived' ||
    (req.deposit && req.deposit.amount != null && Number(req.deposit.amount) <= 0) ||
    (!req.deposit && !dep.enabled)
  ));
  const hasServiceReport = Boolean(req?.report && req.report.price != null && Number(req.report.price) >= 0);

  // محاسبه دقیق مبالغ فاکتور، کسر بیعانه پرداخت‌شده و کد تخفیف
  let rawAmount = 0;
  let deductedDeposit = 0;
  let label = '';
  let name = '';
  let phone = '';

  if (kind === 'order' && order) {
    rawAmount = Math.max(0, Number(order.price || 0));
    label = `سفارش باتری — ${order.batteryLabel}`;
    name = order.name;
    phone = order.phone;
  } else if (kind === 'deposit' && req) {
    rawAmount = isDepositWaived ? 0 : requestDepositAmount;
    label = `بیعانه حضور امدادگر — پرونده ${req.code}`;
    name = req.name;
    phone = req.phone;
  } else if (kind === 'service' && req) {
    rawAmount = hasServiceReport ? Math.max(0, Number(req.report.price || 0)) : 0;
    deductedDeposit = hasServiceReport && depApproved
      ? Math.min(rawAmount, requestDepositAmount)
      : 0;
    label = `فاکتور نهایی امداد — پرونده ${req.code}`;
    name = req.name;
    phone = req.phone;
  }

  const amountAfterDeposit = Math.max(0, rawAmount - deductedDeposit);
  const amount = amountAfterDeposit;

  useEffect(() => {
    if (!isLoaded) return;
    const urlSearch = new URLSearchParams(window.location.search);
    const isVerify = sp.get('verify') === '1' || urlSearch.get('verify') === '1';
    const success = sp.get('success') === '1' || urlSearch.get('success') === '1';
    const trackId = sp.get('trackId') || urlSearch.get('trackId');
    const orderId = sp.get('orderId') || urlSearch.get('orderId') || paramOrder || paramReq;
    const vKind = sp.get('kind') || urlSearch.get('kind') || (paramOrder ? 'order' : 'service');

    if (!isVerify || !trackId) return;
    const verifyKey = `${vKind}:${orderId}:${trackId}`;
    if (verifyHandledRef.current === verifyKey) return;
    verifyHandledRef.current = verifyKey;

    const restoreCleanParams = () => {
      const cleanParams = {};
      if (vKind === 'order' && orderId) {
        cleanParams.order = orderId;
      } else if (orderId) {
        cleanParams.req = orderId;
        if (vKind === 'deposit') cleanParams.kind = 'deposit';
      }
      setSp(cleanParams, { replace: true });
      if (window.location.search) {
        const hashPart = window.location.hash.split('?')[0];
        const qs = new URLSearchParams(cleanParams).toString();
        window.history.replaceState({}, '', window.location.pathname + hashPart + (qs ? '?' + qs : ''));
      }
    };

    if (!success) {
      restoreCleanParams();
      toast('پرداخت توسط کاربر لغو شد یا ناموفق بود؛ می‌توانید مجدداً تلاش کنید.', 'error');
      return;
    }

    setGatewayModal('connecting');
    fetch('/api/zibal/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackId })
    })
      .then((r) => r.json())
      .then((res) => {
        if (res.ok) {
          const refStr = String(res.data?.refNumber || trackId);
          setLastRefCode(refStr);
          setGatewayModal('success');

          update((s) => {
            const ns = { ...s };
            const nowTs = Date.now();
            const bestTech = getBestTech(s);
            let title = '';
            let body = '';
            let recLabel = '';
            let recName = '';
            let recPhone = '';
            const verifiedToman = res.data?.amount ? Math.round(Number(res.data.amount) / 10) : amount;

            if (vKind === 'order' && orderId) {
              ns.orders = (ns.orders || []).map((o) => {
                if (o.id === orderId) {
                  recLabel = `سفارش باتری — ${o.batteryLabel}`;
                  recName = o.name;
                  recPhone = o.phone;
                  const finalToman = verifiedToman || Number(o.price || 0);
                  title = '💰 پرداخت سفارش باتری';
                  body = 'سفارش ' + (o.batteryLabel || '') + ' پرداخت شد.\nمبلغ: ' + fmMoney(finalToman) + ' تومان\nمشتری: ' + o.name + ' (' + o.phone + ')';

                  if (bestTech && bestTech.phone) {
                    fetch('/api/sms', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        to: bestTech.phone,
                        template: 'tech-order-alert',
                        token: o.phone,
                        token2: (o.batteryLabel || '').replace(/\s+/g, '_').substring(0, 20),
                        token3: String(finalToman)
                      })
                    }).catch(() => {});
                  }

                  return {
                    ...o,
                    paid: true,
                    status: o.status === 'تحویل و نصب شد' || o.deliveredAt ? o.status : 'پرداخت شد — در حال آماده‌سازی',
                    paymentRef: refStr,
                    paidAt: nowTs,
                    technicianId: bestTech?.id || o.technicianId,
                    updatedAt: nowTs
                  };
                }
                return o;
              });
            } else if (vKind === 'deposit' && orderId) {
              const targetCode = String(orderId).toUpperCase();
              ns.requests = (ns.requests || []).map((r) => {
                if (r.code === targetCode) {
                  recLabel = `بیعانه حضور امدادگر — پرونده ${r.code}`;
                  recName = r.name;
                  recPhone = r.phone;
                  const finalToman = verifiedToman || Number(r.deposit?.amount || depStandardAmount);
                  title = '🛡 بیعانه امداد پرداخت شد';
                  body = 'مشتری: ' + r.name + ' (' + r.phone + ')\nکد پیگیری: ' + r.code + '\nماشین: ' + (r.vehicle?.brand || '') + ' ' + (r.vehicle?.model || '') + '\nمبلغ: ' + fmMoney(finalToman) + ' تومان';

                  const assignedTech = (s.technicians || []).find((t) => t.id === r.technicianId && t.online) || bestTech;
                  if (assignedTech && assignedTech.phone) {
                    fetch('/api/sms', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        to: assignedTech.phone,
                        template: 'tech-alert',
                        token: r.phone,
                        token2: ((r.vehicle?.brand || '') + '-' + (r.vehicle?.model || '')).replace(/\s+/g, '_').substring(0, 20),
                        token3: r.code.replace(/-/g, '')
                      })
                    }).catch(() => {});
                  }

                  return {
                    ...r,
                    technicianId: r.technicianId || assignedTech?.id || null,
                    status: r.status === 'new' && assignedTech ? 'assigned' : r.status,
                    deposit: { ...(r.deposit || {}), status: 'approved', paid: true, amount: finalToman, ref: refStr },
                    updatedAt: nowTs
                  };
                }
                return r;
              });
            } else if (vKind === 'service' && orderId) {
              const targetCode = String(orderId).toUpperCase();
              ns.requests = (ns.requests || []).map((r) => {
                if (r.code === targetCode) {
                  recLabel = `فاکتور نهایی امداد — پرونده ${r.code}`;
                  recName = r.name;
                  recPhone = r.phone;
                  const finalToman = verifiedToman || Number(r.report?.price || 0);
                  title = '⚡ تسویه فاکتور امداد';
                  body = 'مشتری: ' + r.name + ' (' + r.phone + ')\nکد: ' + r.code + '\nمبلغ: ' + fmMoney(finalToman) + ' تومان';
                  return { ...r, invoicePaid: true, invoiceRejected: false, paymentRef: refStr, paidAt: nowTs, updatedAt: nowTs };
                }
                return r;
              });
            }

            if (orderId) {
              const normRef = vKind === 'order' ? orderId : String(orderId).toUpperCase();
              const alreadyRecorded = (ns.payments || []).some(
                (p) => p.kind === vKind && p.refId === normRef && (p.trackId === String(trackId) || p.refCode === refStr)
              );
              if (!alreadyRecorded) {
                const payEntry = {
                  id: uid(),
                  kind: vKind,
                  refId: normRef,
                  label: recLabel || label || 'پرداخت آنلاین زیبال',
                  name: recName || name || 'مشتری',
                  phone: recPhone || phone || '',
                  amount: verifiedToman || amount,
                  refCode: refStr,
                  trackId: String(trackId),
                  gateway: 'zibal',
                  paid: true,
                  status: 'approved',
                  at: nowTs,
                  updatedAt: nowTs
                };
                ns.payments = [payEntry, ...(ns.payments || [])];
              }
            }

            if (title) notifyOwner(ns, { title, body });
            return ns;
          });

          restoreCleanParams();
        } else {
          setGatewayModal(null);
          restoreCleanParams();
          toast('پرداخت تایید نشد (احتمالاً قبلاً تایید شده یا تراکنش نامعتبر است).', 'error');
        }
      })
      .catch(() => {
        setGatewayModal(null);
        restoreCleanParams();
        toast('خطا در ارتباط با سرور هنگام تایید پرداخت.', 'error');
      });
  }, [isLoaded]);

  const existing = useMemo(() => {
    if (order) {
      const p = (state.payments || []).find((x) => x.kind === 'order' && x.refId === order.id && x.status === 'approved');
      if (p) return p;
      if (order.paid || order.paymentRef || order.paidAt) {
        return {
          id: 'ord-' + order.id,
          kind: 'order',
          refId: order.id,
          label: `سفارش باتری — ${order.batteryLabel}`,
          amount: Number(order.price || 0),
          refCode: order.paymentRef || 'تاییدشده',
          status: 'approved',
          at: order.paidAt || order.createdAt || Date.now()
        };
      }
      return null;
    }
    if (req && kind === 'deposit') {
      const p = (state.payments || []).find((x) => x.kind === 'deposit' && x.refId === req.code && x.status === 'approved');
      if (p) return p;
      if (depApproved) {
        return {
          id: 'dep-' + req.code,
          kind: 'deposit',
          refId: req.code,
          label: `بیعانه حضور امدادگر — پرونده ${req.code}`,
          amount: requestDepositAmount,
          refCode: req.deposit?.ref || 'تاییدشده',
          status: 'approved',
          at: req.updatedAt || req.createdAt || Date.now()
        };
      }
      return null;
    }
    if (req && kind === 'service') {
      const p = (state.payments || []).find((x) => x.kind === 'service' && x.refId === req.code && x.status === 'approved');
      if (p) return p;
      if (req.invoicePaid || (hasServiceReport && rawAmount > 0 && amountAfterDeposit === 0)) {
        return {
          id: 'srv-' + req.code,
          kind: 'service',
          refId: req.code,
          label: `فاکتور نهایی امداد — پرونده ${req.code}`,
          amount: amountAfterDeposit,
          refCode: req.paymentRef || (amountAfterDeposit === 0 ? 'تسویه با بیعانه' : 'تاییدشده'),
          status: 'approved',
          at: req.paidAt || req.report?.at || req.createdAt || Date.now()
        };
      }
    }
    return null;
  }, [state.payments, order, req, kind, depApproved, depStandardAmount, hasServiceReport, rawAmount, amountAfterDeposit]);

  const rejectedPayment = useMemo(() => {
    const targetId = order ? order.id : req?.code;
    if (!targetId || !kind) return null;
    return (state.payments || []).find((p) => p.kind === kind && p.refId === targetId && p.status === 'rejected') || null;
  }, [state.payments, order, req, kind]);

  let activeCustomer = null;
  try { activeCustomer = JSON.parse(localStorage.getItem('chb_customer') || 'null'); } catch { activeCustomer = null; }
  const customerPhoneKey = String(activeCustomer?.phone || '').replace(/\D/g, '');
  const openPayOrders = customerPhoneKey ? (state.orders || []).filter((o) => String(o.phone || '').replace(/\D/g, '') === customerPhoneKey && !o.paid && !o.paymentRef && !o.paidAt && !(state.payments || []).some((p) => p.kind === 'order' && p.refId === o.id && p.status === 'approved')) : [];
  const openPayDeposits = customerPhoneKey ? (state.requests || []).filter((r) => {
    const pending = r.deposit?.status === 'pending' || r.deposit?.status === 'rejected';
    const amount = r.deposit && r.deposit.amount != null ? Number(r.deposit.amount) : depStandardAmount;
    const approved = r.deposit?.status === 'approved' || r.deposit?.status === 'paid' || r.deposit?.status === 'waived' || r.deposit?.paid || (state.payments || []).some((p) => p.kind === 'deposit' && p.refId === r.code && p.status === 'approved');
    return String(r.phone || '').replace(/\D/g, '') === customerPhoneKey && pending && !approved && amount > 0;
  }) : [];
  const openPayInvoices = customerPhoneKey ? (state.requests || []).filter((r) => { const paidDep = r.deposit?.paid || r.deposit?.status === 'approved' || r.deposit?.status === 'paid'; const depositAmount = r.deposit && r.deposit.amount != null ? Number(r.deposit.amount) : depStandardAmount; const due = Math.max(0, Number(r.report?.price || 0) - (paidDep ? depositAmount : 0)); return String(r.phone || '').replace(/\D/g, '') === customerPhoneKey && r.report && due > 0 && !r.invoicePaid && !((state.payments || []).some((p) => p.kind === 'service' && p.refId === r.code && p.status === 'approved')); }) : [];

  if (!isLoaded && (paramOrder || paramReq || isVerifyPending || !kind)) {
    return (
      <div className="page">
        <div className="container" style={{ maxWidth: 640, textAlign: 'center', padding: '64px 20px' }}>
          <Empty icon="banknote" title="در حال بارگذاری اطلاعات صورت‌حساب…" desc="لطفاً چند لحظه صبر کنید." />
        </div>
      </div>
    );
  }

  if (!kind) {
    return (
      <div className="page pay-page">
        <div className="container" style={{ maxWidth: 740 }}>
          {(openPayOrders.length || openPayDeposits.length || openPayInvoices.length) ? (
            <div className="admin-panel">
              <div className="panel-head"><div><h2>پرداخت‌های باز شما</h2><p>سفارش‌ها و فاکتورهای پرداخت‌نشده مرتبط با حساب واردشده</p></div></div>
              {openPayOrders.map((o) => <div className="req-row" key={o.id}><div><b>{o.batteryLabel || 'سفارش باتری'}</b><div style={{ color: 'var(--muted)', fontSize: '.84rem' }}>{fmtToman(o.price)}</div></div><Btn to={`/pay?order=${o.id}`} variant="yellow" size="sm" icon="banknote">پرداخت سفارش</Btn></div>)}
              {openPayDeposits.map((r) => { const amount = r.deposit && r.deposit.amount != null ? Number(r.deposit.amount) : depStandardAmount; return <div className="req-row" key={r.id}><div><b>بیعانه حضور امدادگر — {r.code}</b><div style={{ color: 'var(--muted)', fontSize: '.84rem' }}>{fmtToman(amount)}</div></div><Btn to={`/pay?req=${r.code}&kind=deposit`} variant="yellow" size="sm" icon="shield">پرداخت بیعانه</Btn></div>; })}
              {openPayInvoices.map((r) => { const paidDep = r.deposit?.paid || r.deposit?.status === 'approved' || r.deposit?.status === 'paid'; const depositAmount = r.deposit && r.deposit.amount != null ? Number(r.deposit.amount) : depStandardAmount; const due = Math.max(0, Number(r.report.price || 0) - (paidDep ? depositAmount : 0)); return <div className="req-row" key={r.id}><div><b>فاکتور امداد — {r.code}</b><div style={{ color: 'var(--muted)', fontSize: '.84rem' }}>{fmtToman(due)}</div></div><Btn to={`/pay?req=${r.code}`} variant="yellow" size="sm" icon="banknote">پرداخت فاکتور</Btn></div>; })}
            </div>
          ) : (
            <Empty icon="banknote" title="صورت‌حسابی برای پرداخت یافت نشد" desc="از حساب کاربری، فروشگاه باتری یا صفحه پیگیری، سفارش مورد نظر خود را انتخاب کنید." action={<Btn to="/account" variant="primary" icon="user">حساب کاربری من</Btn>} />
          )}
        </div>
      </div>
    );
  }

  const startZibalPayment = async () => {
    if (navigator.onLine === false) {
      toast('شما آفلاین هستید. لطفاً اینترنت خود را بررسی کنید.', 'error');
      return;
    }
    if (isDepositWaived) {
      toast('این درخواست از پرداخت بیعانه معاف شده است.', 'success');
      return;
    }
    if (kind === 'service' && !hasServiceReport) {
      toast('صورت‌حساب نهایی هنوز توسط امدادگر ثبت نشده است.', 'error');
      return;
    }
    if (amount <= 0) {
      toast('مبلغ قابل پرداخت صفر است و نیازی به واریز مجدد نیست.', 'success');
      return;
    }

    setGatewayModal('connecting');

    try {
      const orderId = (order ? order.id : req.code) || 'REQ-' + Date.now();
      const extraParam = kind === 'order' ? '&order=' + encodeURIComponent(orderId) : '&req=' + encodeURIComponent(orderId);
      const callbackUrl =
        window.location.origin +
        window.location.pathname +
        '#/pay?verify=1&kind=' +
        encodeURIComponent(kind) +
        '&orderId=' +
        encodeURIComponent(orderId) +
        extraParam;

      const res = await fetch('/api/zibal/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amount * 10,
          callbackUrl,
          description: 'پرداخت ' + (kind === 'deposit' ? 'بیعانه امداد' : kind === 'order' ? 'سفارش باتری' : 'فاکتور'),
          kind: kind,
          orderId
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && data.data && data.data.trackId) {
        window.location.href = 'https://gateway.zibal.ir/start/' + data.data.trackId;
      } else {
        setGatewayModal(null);
        toast('خطا در اتصال به درگاه پرداخت زیبال؛ لطفاً دقایقی دیگر تلاش کنید یا با پشتیبانی تماس بگیرید.', 'error');
      }
    } catch {
      setGatewayModal(null);
      toast('ارتباط با درگاه پرداخت برقرار نشد؛ لطفاً اتصال اینترنت را بررسی کنید.', 'error');
    }
  };

  const kindChip = {
    order: '🛒 سفارش باتری',
    deposit: '🛡 بیعانه حضور',
    service: '⚡ فاکتور نهایی امداد'
  }[kind];

  const assignedTechObj = req?.technicianId ? (state.technicians || []).find((t) => t.id === req.technicianId) : null;

  return (
    <div className="page pay-page">
      <div className="container" style={{ maxWidth: 740 }}>
        <div className="page-head" style={{ textAlign: 'center' }}>
          <span className="kicker">{kindChip} — درگاه امن شاپرک</span>
          <h1>درگاه پرداخت آنلاین زیبال</h1>
          <p style={{ marginInline: 'auto' }}>{label}</p>
        </div>

        {/* نوار سوییچ سریع بین فاکتور */}
        {req && !order && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 22, flexWrap: 'wrap' }}>
            {hasServiceReport && (
              <button
                type="button"
                className={cn('chip', kind === 'service' && 'on')}
                onClick={() => setSp({ req: req.code })}
              >
                <Icon name="banknote" size={15} /> فاکتور نهایی امداد
              </button>
            )}
            {dep.enabled && req.deposit?.status !== 'waived' && (
              <button
                type="button"
                className={cn('chip', kind === 'deposit' && 'on')}
                onClick={() => setSp({ req: req.code, kind: 'deposit' })}
              >
                <Icon name="shield" size={15} /> پرداخت بیعانه حضور ({fmtToman(requestDepositAmount)})
              </button>
            )}
          </div>
        )}

        {isDepositWaived ? (
          <div className="wiz-card" style={{ textAlign: 'center', padding: '32px 24px' }}>
            <Badge tone="blue" dot>معاف از پرداخت بیعانه ✔</Badge>
            <h2 style={{ fontSize: '1.25rem', margin: '14px 0 8px' }}>نیازی به پرداخت بیعانه برای این پرونده نیست</h2>
            <p style={{ color: 'var(--muted)', marginBottom: 20 }}>
              این درخواست از پرداخت بیعانه حضور معاف شده و فرآیند هماهنگی و اعزام امدادگر فعال است.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Btn to={`/track/${req.code}`} variant="primary" icon="pin">مشاهده صفحه پیگیری ({req.code})</Btn>
              <Btn to="/account" variant="ghost" icon="user">حساب کاربری من</Btn>
            </div>
          </div>
        ) : kind === 'service' && !hasServiceReport && !existing ? (
          <div className="wiz-card" style={{ textAlign: 'center', padding: '32px 24px' }}>
            <Badge tone="amber" dot>در انتظار ثبت گزارش امدادگر</Badge>
            <h2 style={{ fontSize: '1.25rem', margin: '14px 0 8px' }}>صورت‌حساب نهایی هنوز صادر نشده است</h2>
            <p style={{ color: 'var(--muted)', marginBottom: 20 }}>
              پس از تست باتری و دینام در محل و ثبت مبلغ دقیق توسط امدادگر، امکان تسویه آنلاین این فاکتور فعال می‌شود.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Btn to={`/track/${req.code}`} variant="primary" icon="pin">بازگشت به پیگیری پرونده ({req.code})</Btn>
              {dep.enabled && !depApproved && req.deposit?.status !== 'waived' && (
                <Btn to={`/pay?req=${req.code}&kind=deposit`} variant="yellow" icon="shield">پرداخت بیعانه حضور</Btn>
              )}
            </div>
          </div>
        ) : existing && !gatewayModal ? (
          <div className="dispatch-command-card wiz-card">
            <div className="dcc-hero">
              <div className="dcc-radar-orb">
                <span className="dcc-pulse-ring" />
                <Icon name="check" size={30} />
              </div>
              <span className="dcc-status-pill">
                {kind === 'deposit' ? 'بیعانه تایید شد • آماده اعزام واحد سیار' : 'پرداخت شما با موفقیت تایید و تسویه شده است'}
              </span>
              <h2>
                {kind === 'deposit'
                  ? 'بیعانه حضور شما ثبت و تایید گردید'
                  : 'این صورت‌حساب قبلاً تسویه شده است'}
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
                      {assignedTechObj ? assignedTechObj.name : 'در حال هماهنگی واحد سیار چابهار'}
                    </b>
                    <span>{assignedTechObj ? 'زمان تقریبی رسیدن به نقطه شما: حدود ۱۸ تا ۲۰ دقیقه' : 'واحد پشتیبانی در حال تخصیص نزدیک‌ترین امدادگر فعال است'}</span>
                  </div>
                </div>
                <a
                  href={telHref(state.settings?.emergencyPhone || '09378330096')}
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
              {req?.location?.lat != null && req?.location?.lng != null && !req?.location?.approximate && (
                <div className="sum-row">
                  <span>مختصات ثبت‌شده روی نقشه آنلاین</span>
                  <a
                    href={`https://www.google.com/maps?q=${req.location.lat},${req.location.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--brand)', fontWeight: 800, direction: 'ltr' }}
                  >
                    {Number(req.location.lat).toFixed(4)}, {Number(req.location.lng).toFixed(4)} ↗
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
            {rejectedPayment && (
              <div className="note-box" style={{ marginBottom: 18, background: 'rgba(239,68,68,.08)', borderColor: 'rgba(239,68,68,.4)', color: 'var(--red)' }}>
                <Icon name="alert" size={18} />
                <span>
                  <b>پرداخت قبلی تایید نشد:</b> {rejectedPayment.note || 'مدرک ارسالی قابل تایید نبود.'} — می‌توانید اکنون از طریق درگاه آنلاین تسویه را تکمیل کنید.
                </span>
              </div>
            )}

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
              {order?.items?.length > 0 && (
                <div className="sum-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                  <span>ریز اقلام سفارش ({toFa(order.items.length)} ردیف)</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, background: 'var(--surface-2)', padding: '8px 12px', borderRadius: 10 }}>
                    {order.items.map((it, idx) => {
                      const itemTitle = it.title || `${it.brand || ''} ${it.model || ''}`.trim() || 'باتری خودرو';
                      const unitP = Number(it.unitPrice ?? it.price ?? 0);
                      const qtyN = Number(it.qty || 1);
                      return (
                        <div key={it.batteryId || it.id || idx} className="invoice-item-row" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '0.84rem' }}>
                          <span>• {itemTitle}{it.capacity ? ` (${toFa(it.capacity)} آمپر)` : ''} × {toFa(qtyN)} عدد</span>
                          <b>{fmtToman(unitP * qtyN)}</b>
                        </div>
                      );
                    })}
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
                <span>مبلغ صورت‌حساب</span>
                <b style={{ fontSize: '1.05rem' }}>{fmtToman(rawAmount)}</b>
              </div>

              {kind === 'service' && depApproved && deductedDeposit > 0 && (
                <div className="sum-row deposit-deduct-row">
                  <span style={{ color: 'var(--green)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Icon name="check" size={16} /> کسر بیعانه پرداخت‌شده
                  </span>
                  <b
                    data-testid="deposit-deduction"
                    style={{ color: 'var(--green)', fontWeight: 900, fontSize: '1.08rem', direction: 'ltr', display: 'inline-block' }}
                  >
                    - {fmtToman(deductedDeposit)}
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

            {/* دکمه اصلی پرداخت زیبال */}
            <div className="pay-action-wrap" style={{ textAlign: 'center', marginTop: 10 }}>
              <Btn
                variant="primary"
                size="lg"
                icon="shield"
                onClick={startZibalPayment}
                disabled={gatewayModal === 'connecting' || amount <= 0}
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

      {/* مودال وضعیت اتصال و تایید درگاه زیبال */}
      {gatewayModal && typeof document !== 'undefined' && createPortal(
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
            ) : (
              <div className="gw-success">
                <div className="pay-success-icon">
                  <Icon name="check" size={36} />
                </div>
                <span className="badge badge-green" style={{ marginBottom: 10 }}>تراکنش موفق • کد رهگیری: {lastRefCode}</span>
                <h3 style={{ fontSize: '1.38rem', marginBottom: 8, color: '#0e7a48' }}>پرداخت موفقیت‌آمیز بود</h3>
                <p style={{ color: 'var(--muted)', fontSize: '0.92rem', marginBottom: 20 }}>
                  مبلغ <b>{fmtToman(amount)}</b> با موفقیت پرداخت شد و وضعیت سفارش شما به <b>تایید شده</b> تغییر یافت.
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
        </div>,
        document.body
      )}
    </div>
  );
}
