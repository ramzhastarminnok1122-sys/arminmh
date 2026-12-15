import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Field, Badge } from './ui';
import { cn, toFa, fmtToman, isMobile, normPhone, uid } from '../lib/utils';
import { notifyOwner, fmMoney } from '../lib/notify';
import { persistCustomerRecord } from '../lib/customerRecords';

const CUST_KEY = 'chb_customer';

export default function CartDrawer() {
  const {
    state, update, toast,
    cart, cartOpen, setCartOpen, setCartQty, removeFromCart, acknowledgeCartPriceChanges, clearCart, cartCount, cartTotal
  } = useStore();
  const nav = useNavigate();
  const location = useLocation();

  const acct = (() => {
    try { return JSON.parse(localStorage.getItem(CUST_KEY)) || null; } catch { return null; }
  })();

  const [stepCheckout, setStepCheckout] = useState(false);
  const [touched, setTouched] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [form, setForm] = useState({
    name: acct?.name || '',
    phone: acct?.phone || '',
    address: '',
    note: ''
  });

  React.useEffect(() => {
    const syncCustomer = () => {
      try {
        const curAcct = JSON.parse(localStorage.getItem(CUST_KEY)) || null;
        setForm(curAcct ? { name: curAcct.name || '', phone: curAcct.phone || '', address: '', note: '' } : { name: '', phone: '', address: '', note: '' });
      } catch { setForm({ name: '', phone: '', address: '', note: '' }); }
    };
    window.addEventListener('customer_changed', syncCustomer);
    window.addEventListener('storage', syncCustomer);
    return () => { window.removeEventListener('customer_changed', syncCustomer); window.removeEventListener('storage', syncCustomer); };
  }, []);

  const routeKey = `${location.pathname}${location.search}${location.hash}`;
  const previousRoute = React.useRef(routeKey);
  React.useEffect(() => {
    if (previousRoute.current !== routeKey) setCartOpen(false);
    previousRoute.current = routeKey;
  }, [routeKey, setCartOpen]);

  if (!cartOpen) return null;

  const finalPayable = cartTotal;

  const unavailableItems = cart.filter((it) => it.stock === 'out' || it.active === false);
  const invalidPriceItems = cart.filter((it) => !Number.isFinite(Number(it.price)) || Number(it.price) <= 0);
  const changedPriceItems = cart.filter((it) => it.quotedPrice != null && Number(it.price) !== Number(it.quotedPrice));
  const validCart = cart.filter((it) => it.stock !== 'out' && it.active !== false);
  const validCount = validCart.reduce((s, it) => s + (it.qty || 1), 0);
  const totalAmps = validCart.reduce((s, it) => s + Number(it.capacity || 0) * (it.qty || 1), 0);

  const formOk = form.name.trim().length >= 3 && isMobile(form.phone) && form.address.trim().length >= 5;

  const submitCartOrder = async () => {
    if (!navigator.onLine || submittingOrder) {
      toast('اتصال سرور برقرار نیست یا سفارش در حال ثبت است؛ هیچ سفارش تازه‌ای ثبت نشد.', 'error');
      return;
    }
    if (normPhone(form.phone) && (state.users || []).some((u) => normPhone(u.phone) === normPhone(form.phone) && u.blocked)) {
      toast('امکان ثبت سفارش برای این شماره به‌دلیل محدودیت حساب وجود ندارد.', 'error');
      return;
    }
    if (invalidPriceItems.length > 0) {
      toast('قیمت یک یا چند باتری معتبر نیست؛ صندوق را به‌روزرسانی یا اقلام را حذف کنید.', 'error');
      setStepCheckout(false);
      return;
    }
    if (unavailableItems.length > 0) {
      toast('برخی اقلام صندوق ناموجود شده‌اند؛ ابتدا آن‌ها را حذف کنید.', 'error');
      setStepCheckout(false);
      return;
    }
    if (validCart.length === 0) {
      toast('صندوق باتری شما خالی است.', 'error');
      return;
    }
    if (changedPriceItems.length > 0) {
      toast('قیمت یک یا چند باتری تغییر کرده؛ به فهرست برگردید و مبلغ جدید را تأیید کنید.', 'error');
      setStepCheckout(false);
      return;
    }
    if (!formOk) {
      setTouched(true);
      setTimeout(() => {
        const firstInvalid = document.querySelector('.cart-drawer-body .input.err');
        if (firstInvalid) {
          firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
          firstInvalid.focus({ preventScroll: true });
        }
      }, 0);
      return;
    }
    const itemsSummary = validCart
      .map((it) => `${it.brand} ${it.model}${it.qty > 1 ? ` (×${toFa(it.qty)})` : ''}`)
      .join(' + ');

    const order = {
      id: uid(),
      items: validCart.map((it) => ({
        batteryId: it.id,
        brand: it.brand,
        model: it.model,
        title: `${it.brand} ${it.model}`,
        capacity: it.capacity,
        qty: it.qty,
        price: it.price,
        unitPrice: it.price
      })),
      batteryId: validCart[0]?.id,
      batteryLabel: itemsSummary,
      batteryTitle: itemsSummary,
      name: form.name.trim(),
      phone: normPhone(form.phone),
      vehicle: '—',
      note: form.note.trim(),
      address: form.address.trim(),
      price: finalPayable,
      listPrice: cartTotal,
      discount: 0,
      discountCode: null,
      paid: false,
      status: 'در انتظار پرداخت',
      createdAt: Date.now()
    };

    setSubmittingOrder(true);
    try {
      const savedOrder = await persistCustomerRecord('order', order);
      update((s) => ({ ...s, orders: [savedOrder, ...(s.orders || []).filter((x) => x.id !== savedOrder.id)] }));
      notifyOwner(state, {
        title: `🧰 سفارش صندوق باتری (${toFa(cartCount)} عدد)`,
        body: `${savedOrder.name} — ${savedOrder.phone}\n${itemsSummary}\nمبلغ کل: ${fmMoney(savedOrder.price)} تومان\nآدرس: ${savedOrder.address}`
      });
      clearCart();
      setStepCheckout(false);
      setCartOpen(false);
      toast('ثبت سفارش توسط سرور تأیید شد؛ در حال انتقال به پرداخت…');
      nav(`/pay?order=${savedOrder.id}`);
    } catch (error) {
      toast(error.message || 'سرور سفارش را ثبت نکرد؛ صندوق شما دست‌نخورده باقی ماند.', 'error');
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <div className="cart-drawer-root" role="dialog" aria-modal="true" aria-label="صندوق باتری">
      <div className="cart-drawer-ov" onClick={() => setCartOpen(false)} />
      <aside className="cart-drawer-panel">
        <div className="cart-drawer-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="cart-head-ic">
              <Icon name="box" size={20} />
            </span>
            <div>
              <b style={{ display: 'block', fontSize: '1.05rem', color: 'var(--ink)' }}>
                صندوق باتری {cartCount > 0 && <Badge tone="brand">{toFa(cartCount)} عدد</Badge>}
              </b>
              <small style={{ color: 'var(--muted)', fontSize: '0.77rem' }}>
                سفارش یکجای یک یا چند باتری با ارسال و نصب رایگان
              </small>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={() => setCartOpen(false)} aria-label="بستن صندوق باتری">
            <Icon name="x" size={20} />
          </button>
        </div>

        <div className="cart-drawer-body">
          {cart.length === 0 ? (
            <div className="cart-empty-state">
              <span className="cart-empty-ic"><Icon name="battery" size={34} /></span>
              <h4>صندوق باتری شما خالی است</h4>
              <p>می‌توانید یک یا چند باتری (سبک یا سنگین) را از فروشگاه به صندوق باتری اضافه کنید و یکجا سفارش دهید.</p>
              <Btn
                variant="primary"
                icon="battery"
                onClick={() => {
                  setCartOpen(false);
                  nav('/batteries');
                }}
              >
                مشاهده لیست باتری‌ها
              </Btn>
            </div>
          ) : !stepCheckout ? (
            <>
              {unavailableItems.length > 0 && (
                <div className="note-box" style={{ marginBottom: 12, borderColor: 'rgba(239,68,68,.45)', background: 'rgba(239,68,68,.08)', color: 'var(--red)' }}>
                  <Icon name="alert" size={17} />
                  <span style={{ flex: 1 }}>موجودی {toFa(unavailableItems.length)} مورد به پایان رسیده است؛ برای ادامه تسویه آن‌ها را حذف کنید.</span>
                  <Btn variant="red" size="sm" onClick={() => unavailableItems.forEach((u) => removeFromCart(u.id))}>حذف ناموجود</Btn>
                </div>
              )}
              <div className="cart-items-list">
                {cart.map((it) => {
                  const isOut = it.stock === 'out' || it.active === false;
                  return (
                    <div key={it.id} className="cart-item-card" style={isOut ? { opacity: 0.65, borderColor: 'rgba(239,68,68,.35)' } : undefined}>
                      <img src={it.image} alt={it.model} className="cart-item-img" />
                      <div className="cart-item-info">
                        <b>{it.brand} {isOut && <Badge tone="gray">ناموجود</Badge>}</b>
                        <span>{it.model} • {toFa(it.capacity)} آمپر</span>
                        <strong className="cart-item-price">{isOut ? 'اتمام موجودی' : fmtToman(it.price * it.qty)}</strong>
                      </div>
                      <div className="cart-qty-ctrl">
                        {!isOut && (
                          <button type="button" onClick={() => setCartQty(it.id, it.qty + 1)} aria-label="افزایش تعداد">
                            <Icon name="plus" size={14} />
                          </button>
                        )}
                        <b>{toFa(it.qty)}</b>
                        <button type="button" onClick={() => (isOut ? removeFromCart(it.id) : setCartQty(it.id, it.qty - 1))} aria-label="کاهش تعداد">
                          <Icon name={isOut || it.qty === 1 ? 'trash' : 'minus'} size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="cart-perks-box">
                <div><Icon name="check" size={15} /> ارسال و نصب رایگان در چابهار و مرز ریمدان</div>
                <div><Icon name="gauge" size={15} /> تست دیجیتال سلامت دینام رایگان در محل</div>
                <div><Icon name="bolt" size={15} /> مجموع ظرفیت انتخابی: <b>{toFa(totalAmps)} آمپرساعت</b></div>
              </div>
            </>
          ) : (
            <div className="cart-checkout-form">
              {unavailableItems.length > 0 && (
                <div className="note-box" style={{ borderColor: 'rgba(239,68,68,.45)', background: 'rgba(239,68,68,.08)', color: 'var(--red)', marginBottom: 10 }}>
                  <Icon name="alert" size={17} />
                  <span>یک یا چند باتری در این مدت ناموجود شده است؛ سفارش ثبت نمی‌شود. به فهرست برگردید و قلم ناموجود را حذف کنید.</span>
                </div>
              )}
              {invalidPriceItems.length > 0 && (
                <div className="note-box" style={{ borderColor: 'rgba(239,68,68,.45)', background: 'rgba(239,68,68,.08)', color: 'var(--red)', marginBottom: 10 }}>
                  <Icon name="alert" size={17} />
                  <span>قیمت یکی از اقلام معتبر نیست؛ فهرست را بازبینی کنید.</span>
                </div>
              )}
              <button
                type="button"
                className="cart-back-link"
                onClick={() => setStepCheckout(false)}
              >
                ← بازگشت به لیست باتری‌های انتخاب‌شده ({toFa(cartCount)} عدد)
              </button>

              <div className="form-grid" style={{ gridTemplateColumns: '1fr', gap: 12, marginTop: 10 }}>
                <Field label="نام و نام خانوادگی تحویل‌گیرنده" error={touched && form.name.trim().length < 3 && 'نام را کامل بنویسید'}>
                  <input
                    className={cn('input', touched && form.name.trim().length < 3 && 'err')}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="مثلاً: محمد آرمین محمدی"
                  />
                </Field>
                <Field label="شماره موبایل معتبر" error={touched && !isMobile(form.phone) && 'شماره موبایل معتبر وارد کنید'}>
                  <input
                    className={cn('input', touched && !isMobile(form.phone) && 'err')}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="0915 123 4567"
                    dir="ltr"
                  />
                </Field>
                <Field label="آدرس دقیق جهت ارسال و نصب رایگان" error={touched && form.address.trim().length < 5 && 'آدرس را دقیق‌تر بنویسید'}>
                  <textarea
                    className={cn('input', touched && form.address.trim().length < 5 && 'err')}
                    rows={2}
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="چابهار، منطقه آزاد یا مسیر مرز ریمدان..."
                  />
                </Field>
                <Field label="توضیح تکمیلی (اختیاری)">
                  <input
                    className="input"
                    value={form.note}
                    onChange={(e) => setForm({ ...form, note: e.target.value })}
                    placeholder="ساعت تحویل یا نکته خاص..."
                  />
                </Field>
              </div>
            </div>
          )}
        </div>

        {cart.length > 0 && (
          <div className="cart-drawer-foot">
            <div className="cart-total-row">
              <span>مبلغ قابل پرداخت ({toFa(validCount)} باتری):</span>
              <div>
                <strong style={{ color: 'var(--brand)', fontSize: '1.24rem', fontWeight: 900 }}>{fmtToman(finalPayable)}</strong>
              </div>
            </div>
            {!stepCheckout ? (
              <div className="cart-foot-actions">
                <Btn variant="ghost" size="sm" icon="trash" onClick={clearCart}>خالی کردن</Btn>
                <Btn
                  variant="primary"
                  className="cart-submit-btn"
                  style={{ flex: 1, justifyContent: 'center' }}
                  icon="check"
                  disabled={submittingOrder || unavailableItems.length > 0 || invalidPriceItems.length > 0 || validCart.length === 0}
                  onClick={() => {
                    if (changedPriceItems.length > 0) {
                      acknowledgeCartPriceChanges();
                      toast('قیمت‌های جدید پذیرفته شد؛ لطفاً مبلغ تازه را بررسی و دوباره ادامه دهید.');
                      return;
                    }
                    setStepCheckout(true);
                  }}
                >
                  {changedPriceItems.length > 0 ? 'تأیید قیمت‌های جدید' : 'ادامه و تکمیل آدرس ارسال'}
                </Btn>
              </div>
            ) : (
              <Btn
                variant="primary"
                size="lg"
                className="cart-submit-btn"
                style={{ width: '100%', justifyContent: 'center' }}
                icon="shield"
                disabled={submittingOrder || unavailableItems.length > 0 || invalidPriceItems.length > 0 || validCart.length === 0}
                onClick={submitCartOrder}
              >
                {submittingOrder ? 'در انتظار تأیید سرور…' : 'ثبت نهایی و انتقال به درگاه زیبال'}
              </Btn>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
