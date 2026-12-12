import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Field, Badge } from './ui';
import { cn, toFa, fmtToman, isMobile, normPhone, uid, loyaltyOf } from '../lib/utils';
import { notifyOwner, fmMoney } from '../lib/notify';

const CUST_KEY = 'chb_customer';

export default function CartDrawer() {
  const {
    state, update, toast, validateDiscountCode,
    cart, cartOpen, setCartOpen, setCartQty, removeFromCart, clearCart, cartCount, cartTotal
  } = useStore();
  const nav = useNavigate();

  const acct = (() => {
    try { return JSON.parse(localStorage.getItem(CUST_KEY)) || null; } catch { return null; }
  })();

  const [stepCheckout, setStepCheckout] = useState(false);
  const [touched, setTouched] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [appliedOffer, setAppliedOffer] = useState(null);
  const [form, setForm] = useState({
    name: acct?.name || '',
    phone: acct?.phone || '',
    address: '',
    note: ''
  });

  if (!cartOpen) return null;

  const loy = acct ? loyaltyOf(state, acct.phone) : null;
  const loyDisc = loy?.discount || 0;
  const totalDiscPercent = Math.min(50, loyDisc + Number(appliedOffer?.discountPercent || 0));
  const finalPayable = totalDiscPercent > 0
    ? Math.round((cartTotal * (1 - totalDiscPercent / 100)) / 1000) * 1000
    : cartTotal;

  const totalAmps = cart.reduce((s, it) => s + Number(it.capacity || 0) * (it.qty || 1), 0);

  const hasActiveCoupon = (state.offers || []).some(
    (o) => o.active && o.code && Number(o.discountPercent) > 0 && Number(o.end || 0) > Date.now()
  );

  const applyCoupon = () => {
    const res = validateDiscountCode(couponCode, cartTotal);
    if (!res.valid) {
      setAppliedOffer(null);
      toast(res.error, 'error');
      return;
    }
    setAppliedOffer(res.offer);
    toast(`کد تخفیف ${res.offer.code} (${toFa(res.percent)}٪) روی صندوق باتری اعمال شد!`);
  };

  const formOk = form.name.trim().length >= 3 && isMobile(form.phone) && form.address.trim().length >= 5;

  const submitCartOrder = () => {
    if (!navigator.onLine) {
      toast('اتصال اینترنت برقرار نیست.', 'error');
      return;
    }
    if (!formOk) {
      setTouched(true);
      return;
    }
    const itemsSummary = cart
      .map((it) => `${it.brand} ${it.model}${it.qty > 1 ? ` (×${toFa(it.qty)})` : ''}`)
      .join(' + ');

    const order = {
      id: uid(),
      items: cart.map((it) => ({
        batteryId: it.id,
        title: `${it.brand} ${it.model}`,
        capacity: it.capacity,
        qty: it.qty,
        unitPrice: it.price
      })),
      batteryId: cart[0]?.id,
      batteryLabel: itemsSummary,
      batteryTitle: itemsSummary,
      name: form.name.trim(),
      phone: normPhone(form.phone),
      vehicle: '—',
      note: form.note.trim(),
      address: form.address.trim(),
      price: finalPayable,
      listPrice: cartTotal,
      discount: totalDiscPercent,
      discountCode: appliedOffer?.code || null,
      paid: false,
      status: 'در انتظار پرداخت',
      createdAt: Date.now()
    };

    update((s) => ({ ...s, orders: [order, ...(s.orders || [])] }));
    notifyOwner(state, {
      title: `🧰 سفارش صندوق باتری (${toFa(cartCount)} عدد)`,
      body: `${order.name} — ${order.phone}\n${itemsSummary}\nمبلغ کل: ${fmMoney(order.price)} تومان\nآدرس: ${order.address}`
    });

    clearCart();
    setStepCheckout(false);
    setCartOpen(false);
    toast('سفارش صندوق باتری ثبت شد؛ در حال انتقال به درگاه پرداخت...');
    nav(`/pay?order=${order.id}`);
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
              <div className="cart-items-list">
                {cart.map((it) => (
                  <div key={it.id} className="cart-item-card">
                    <img src={it.image} alt={it.model} className="cart-item-img" />
                    <div className="cart-item-info">
                      <b>{it.brand}</b>
                      <span>{it.model} • {toFa(it.capacity)} آمپر</span>
                      <strong className="cart-item-price">{fmtToman(it.price * it.qty)}</strong>
                    </div>
                    <div className="cart-qty-ctrl">
                      <button type="button" onClick={() => setCartQty(it.id, it.qty + 1)} aria-label="افزایش تعداد">
                        <Icon name="plus" size={14} />
                      </button>
                      <b>{toFa(it.qty)}</b>
                      <button type="button" onClick={() => setCartQty(it.id, it.qty - 1)} aria-label="کاهش تعداد">
                        <Icon name={it.qty === 1 ? 'trash' : 'minus'} size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="cart-perks-box">
                <div><Icon name="check" size={15} /> ارسال و نصب رایگان در چابهار و مرز ریمدان</div>
                <div><Icon name="gauge" size={15} /> تست دیجیتال سلامت دینام رایگان در محل</div>
                <div><Icon name="bolt" size={15} /> مجموع ظرفیت انتخابی: <b>{toFa(totalAmps)} آمپرساعت</b></div>
              </div>

              {hasActiveCoupon && (
                <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    style={{ flex: 1, direction: 'ltr', textAlign: 'left' }}
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="کد تخفیف..."
                  />
                  <Btn variant="ghost" size="sm" onClick={applyCoupon}>اعمال</Btn>
                </div>
              )}
            </>
          ) : (
            <div className="cart-checkout-form">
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
              <span>مبلغ قابل پرداخت ({toFa(cartCount)} باتری):</span>
              <div>
                {totalDiscPercent > 0 && (
                  <s style={{ color: 'var(--muted-2)', fontSize: '0.84rem', marginInlineEnd: 8 }}>{fmtToman(cartTotal)}</s>
                )}
                <strong style={{ color: 'var(--brand)', fontSize: '1.24rem', fontWeight: 900 }}>{fmtToman(finalPayable)}</strong>
              </div>
            </div>
            {!stepCheckout ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <Btn variant="ghost" size="sm" icon="trash" onClick={clearCart}>خالی کردن</Btn>
                <Btn variant="primary" style={{ flex: 1, justifyContent: 'center' }} icon="check" onClick={() => setStepCheckout(true)}>
                  ادامه و تکمیل آدرس ارسال
                </Btn>
              </div>
            ) : (
              <Btn variant="primary" size="lg" style={{ width: '100%', justifyContent: 'center' }} icon="shield" onClick={submitCartOrder}>
                ثبت نهایی و انتقال به درگاه زیبال
              </Btn>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
