import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Modal, Field, Badge, Empty } from '../components/ui';
import { cn, isMobile, normPhone, toFa, toEn, fmtToman, uid, loyaltyOf } from '../lib/utils';
import { notifyOwner, fmMoney } from '../lib/notify';

const CUST_KEY = 'chb_customer';

export default function Batteries() {
  const {
    state, update, toast, validateDiscountCode,
    cart, addToCart, setCartQty, cartCount, setCartOpen
  } = useStore();
  const nav = useNavigate();
  const [acct] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CUST_KEY)) || null; } catch { return null; }
  });
  const loy = acct ? loyaltyOf(state, acct.phone) : null;
  const loyDisc = loy?.discount || 0;

  const [category, setCategory] = useState('all'); // all | light | semi | heavy
  const [brand, setBrand] = useState('');
  const [cap, setCap] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('cap');
  const [orderFor, setOrderFor] = useState(null);
  const [form, setForm] = useState(() => ({
    name: acct?.name || '',
    phone: acct?.phone || '',
    address: '',
    note: ''
  }));
  const [couponCode, setCouponCode] = useState('');
  const [appliedOffer, setAppliedOffer] = useState(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [touched, setTouched] = useState(false);

  const hasActiveCoupon = useMemo(
    () => (state.offers || []).some((o) => {
      const now = Date.now();
      return o.active && o.code && Number(o.discountPercent) > 0 && (!o.start || Number(o.start) <= now) && Number(o.end || 0) > now;
    }),
    [state.offers]
  );

  const all = (state.batteries || []).filter((b) => b.active !== false);
  const brands = [...new Set(all.map((b) => b.brand))];
  const caps = [...new Set(all.map((b) => b.capacity))].sort((a, b) => a - b);

  const cartQtyMap = useMemo(() => {
    const m = new Map();
    cart.forEach((it) => m.set(it.id, it.qty));
    return m;
  }, [cart]);

  const list = useMemo(() => {
    const qClean = toEn(q).trim().toLowerCase();
    let l = all.filter((b) => {
      if (category === 'light' && b.capacity > 74) return false;
      if (category === 'semi' && (b.capacity <= 74 || b.capacity > 100)) return false;
      if (category === 'heavy' && b.capacity < 150) return false;
      if (brand && b.brand !== brand) return false;
      if (cap && String(b.capacity) !== cap) return false;
      if (qClean) {
        const hay = toEn(`${b.brand} ${b.model} ${b.capacity} ${b.suitable || ''}`).toLowerCase();
        if (!hay.includes(qClean)) return false;
      }
      return true;
    });
    if (sort === 'cheap') l = [...l].sort((a, b) => a.price - b.price);
    else if (sort === 'exp') l = [...l].sort((a, b) => b.price - a.price);
    else if (sort === 'cap') l = [...l].sort((a, b) => a.capacity - b.capacity || a.price - b.price);
    else l = [...l].sort((a, b) => (a.order || 0) - (b.order || 0));
    return l;
  }, [all, category, brand, cap, q, sort]);

  const applyOfferCode = (codeToApply) => {
    const targetCode = typeof codeToApply === 'string' ? codeToApply : couponCode;
    setCouponMsg('');
    const res = validateDiscountCode(targetCode, orderFor?.price || 5350000);
    if (!res.valid) {
      setAppliedOffer(null);
      setCouponMsg(res.error);
      toast(res.error, 'error');
      return;
    }
    setCouponCode(res.offer.code);
    setAppliedOffer(res.offer);
    setCouponMsg('');
    toast(`کد تخفیف ${res.offer.code} (${toFa(res.percent)}٪) فعال شد! 🎉`);
  };

  const totalDiscPercent = Math.min(50, loyDisc + Number(appliedOffer?.discountPercent || 0));

  const calcFinalBatteryPrice = (basePrice) => {
    const raw = Number(basePrice || 0);
    if (totalDiscPercent <= 0) return raw;
    return Math.round((raw * (1 - totalDiscPercent / 100)) / 1000) * 1000;
  };

  const orderValid = form.name.trim().length >= 3 && isMobile(form.phone) && form.address.trim().length >= 5;

  const submitOrder = () => {
    if (!navigator.onLine) {
      toast('شما آفلاین هستید. لطفاً اینترنت خود را بررسی کنید.', 'error');
      return;
    }
    const liveBat = (state.batteries || []).find((x) => x.id === orderFor?.id);
    if (!liveBat || liveBat.stock === 'out' || liveBat.active === false) {
      toast('موجودی این باتری به پایان رسیده است.', 'error');
      setOrderFor(null);
      return;
    }
    if (!orderValid) { setTouched(true); return; }
    const finalPrice = calcFinalBatteryPrice(liveBat.price);
    const label = `${liveBat.brand} — ${liveBat.model}`;
    const order = {
      id: uid(),
      batteryId: orderFor.id,
      batteryLabel: label,
      batteryTitle: label,
      name: form.name.trim(),
      phone: normPhone(form.phone),
      vehicle: '—',
      note: form.note.trim(),
      address: form.address.trim(),
      price: finalPrice,
      listPrice: orderFor.oldPrice || orderFor.price,
      discount: totalDiscPercent,
      discountCode: appliedOffer?.code || null,
      paid: false,
      status: 'در انتظار پرداخت',
      createdAt: Date.now()
    };
    update((s) => ({ ...s, orders: [order, ...(s.orders || [])] }));
    notifyOwner(state, {
      title: '🛒 سفارش باتری جدید',
      body: `${order.name} — ${order.phone}\n${order.batteryLabel} — ${fmMoney(order.price)} تومان${totalDiscPercent > 0 ? ` (تخفیف ${toFa(totalDiscPercent)}٪)` : ''}\n${order.address}`
    });
    setOrderFor(null);
    setTouched(false);
    toast(totalDiscPercent > 0 ? `سفارش ثبت شد — ${toFa(totalDiscPercent)}٪ تخفیف اعمال شد!` : 'سفارش ثبت شد؛ در حال انتقال به درگاه پرداخت...');
    nav(`/pay?order=${order.id}`, { replace: true });
  };

  return (
    <div className="page">
      <div className="container">
        <div className="page-head" style={{ textAlign: 'center' }}>
          <span className="kicker">ارسال، نصب و تست دینام رایگان در چابهار و مرز ریمدان • امداد سنگین تا ۱۵۰ کیلومتر</span>
          <h1>فروشگاه و لیست قیمت روز باتری</h1>
          <p style={{ marginInline: 'auto' }}>
            عرضه مستقیم باتری‌های آکبند <b>آذر (AZAR)</b>، <b>کارپیل (اشجع)</b>، <b>کومهو (وایا باتری)</b> و <b>ای‌پلاس (دورنا باتری)</b> از ۵۰ تا ۲۲۵ آمپر با گارانتی معتبر شرکتی.
          </p>
        </div>

        {/* نوار سریع صندوق باتری در صورت انتخاب آیتم */}
        {cartCount > 0 && (
          <div className="cart-inline-banner" onClick={() => setCartOpen(true)}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="cart-head-ic"><Icon name="box" size={19} /></span>
              <div>
                <b>{toFa(cartCount)} عدد باتری در «صندوق باتری» شما آماده ثبت است</b>
                <small style={{ display: 'block', color: 'var(--muted)' }}>می‌توانید باتری دیگری اضافه کنید یا یکجا تسویه نمایید.</small>
              </div>
            </div>
            <Btn variant="primary" size="sm" iconEnd="chevron">مشاهده صندوق باتری</Btn>
          </div>
        )}

        {loy && loyDisc > 0 && (
          <div className="loyalty-card" style={{ padding: '16px 20px', marginBottom: 22 }}>
            <span className="tier-badge" style={{ background: loy.tier.bg, color: '#fff', border: `1.5px solid ${loy.tier.color}` }}>
              <Icon name="star" size={15} /> عضویت {loy.tier.name} — {toFa(loyDisc)}٪ تخفیف وفاداری
            </span>
            <small style={{ flex: 1, textAlign: 'end' }}>تخفیف باشگاه مشتریان شما به صورت خودکار روی قیمت نهایی اعمال می‌شود. ✨</small>
          </div>
        )}

        {/* تب‌های دسته‌بندی سریع آمپراژ */}
        <div className="chip-row" style={{ justifyContent: 'center', marginBottom: 18 }}>
          {[
            ['all', `همه باتری‌ها (${toFa(all.length)})`],
            ['light', '🚗 سواری و سبک (۵۰ تا ۷۴ آمپر)'],
            ['semi', '🚙 شاسی و نیمه‌سنگین (۹۰ و ۱۰۰ آمپر)'],
            ['heavy', '🚚 سنگین، تریلی و لنج (۱۵۰ تا ۲۲۵ آمپر)']
          ].map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              className={cn('chip', category === id && 'on')}
              onClick={() => setCategory(id)}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="filters-bar">
          <input
            className="input"
            style={{ maxWidth: 240 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجوی آمپر، برند یا خودرو..."
          />
          <select className="input" value={brand} onChange={(e) => setBrand(e.target.value)}>
            <option value="">همه برندها</option>
            {brands.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <select className="input" value={cap} onChange={(e) => setCap(e.target.value)}>
            <option value="">همه آمپراژها</option>
            {caps.map((c) => <option key={c} value={c}>{toFa(c)} آمپر</option>)}
          </select>
          <select className="input" value={sort} onChange={(e) => setSort(e.target.value)} style={{ marginInlineStart: 'auto' }}>
            <option value="cap">مرتب‌سازی بر اساس آمپر</option>
            <option value="cheap">ارزان‌ترین</option>
            <option value="exp">گران‌ترین</option>
          </select>
        </div>

        {list.length === 0 ? (
          <Empty icon="battery" title="باتری با این فیلترها پیدا نشد" desc="فیلترها را تغییر دهید یا برای مشاوره رایگان تماس بگیرید." />
        ) : (
          <div className="cards-grid g3">
            {list.map((b, idx) => {
              const hasRealOldPrice = Boolean(b.oldPrice && b.oldPrice > b.price);
              const finalDisplayPrice = calcFinalBatteryPrice(b.price);
              const strikePrice = hasRealOldPrice ? b.oldPrice : (totalDiscPercent > 0 ? b.price : null);
              const off = strikePrice ? Math.max(1, Math.round((1 - finalDisplayPrice / strikePrice) * 100)) : 0;
              const qtyInCart = cartQtyMap.get(b.id) || 0;
              const zoneAttr = idx % 5 === 0 ? Math.min(3, Math.floor((idx / Math.max(1, list.length)) * 4)) : undefined;

              return (
                <div key={b.id} className="card battery-card" style={{ height: '100%' }} {...(zoneAttr !== undefined ? { 'data-bg-zone': zoneAttr } : {})}>
                  <div className="battery-img">
                    <img src={b.image} alt={`${b.brand} ${b.model}`} loading="lazy" decoding="async" />
                    {off > 0 ? (
                      <span className="off-tag">{toFa(off)}٪ تخفیف</span>
                    ) : (
                      <span className="off-tag" style={{ background: 'var(--navy)', color: '#fff' }}>نصب رایگان</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <h3>
                      {b.brand} <span style={{ color: 'var(--muted)', fontWeight: 600, fontSize: '.95rem' }}>{b.model}</span>
                    </h3>
                    {b.stock === 'in' && <Badge tone="green">موجود</Badge>}
                    {b.stock === 'low' && <Badge tone="amber">آخرین موجودی</Badge>}
                    {b.stock === 'out' && <Badge tone="gray">ناموجود</Badge>}
                  </div>
                  <div className="spec-chips" style={{ marginTop: 10 }}>
                    <Badge tone="brand">{toFa(b.capacity)} آمپر</Badge>
                    {b.cca ? <Badge tone="gray">CCA {toFa(b.cca)}</Badge> : null}
                    {b.type && String(b.type).trim() !== '' ? <Badge tone="gray">{b.type}</Badge> : null}
                    <Badge tone="violet">{toFa(b.warranty)} ماه گارانتی</Badge>
                  </div>
                  {b.suitable && (
                    <p style={{ fontSize: '.84rem', color: 'var(--muted)', margin: '6px 0 14px' }}>
                      کاربرد رایج: {b.suitable}
                    </p>
                  )}

                  <div className="dual-price-box" style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px dashed var(--line)' }}>
                    {strikePrice && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>قیمت قبل:</span>
                        <s className="old-price-strike" style={{ textDecoration: 'line-through', color: '#94a3b8', fontSize: '0.92rem', fontWeight: 600 }}>
                          {fmtToman(strikePrice)}
                        </s>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginTop: strikePrice ? 4 : 0 }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink)' }}>قیمت روز (با نصب رایگان):</span>
                      <b className="new-price-brand" style={{ color: 'var(--brand)', fontSize: '1.32rem', fontWeight: 900 }}>
                        {fmtToman(finalDisplayPrice)}
                      </b>
                    </div>
                  </div>

                  <div className="battery-actions">
                    <Btn
                      variant="primary"
                      icon="bolt"
                      size="sm"
                      disabled={b.stock === 'out'}
                      onClick={() => {
                        setOrderFor(b);
                        setTouched(false);
                      }}
                    >
                      {b.stock === 'out' ? 'ناموجود' : 'خرید فوری'}
                    </Btn>

                    {qtyInCart > 0 ? (
                      <div className="card-cart-stepper">
                        <button type="button" onClick={() => setCartQty(b.id, qtyInCart + 1)} aria-label="افزایش">+</button>
                        <span onClick={() => setCartOpen(true)} title="مشاهده صندوق باتری">{toFa(qtyInCart)} در صندوق</span>
                        <button type="button" onClick={() => setCartQty(b.id, qtyInCart - 1)} aria-label="کاهش">−</button>
                      </div>
                    ) : (
                      <Btn
                        variant="ghost"
                        icon="box"
                        size="sm"
                        disabled={b.stock === 'out'}
                        onClick={() => {
                          addToCart(b, 1);
                          toast(`${b.brand} (${toFa(b.capacity)} آمپر) به صندوق باتری اضافه شد 🧰`);
                        }}
                      >
                        + صندوق باتری
                      </Btn>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: '.88rem', marginTop: 32, fontWeight: 600 }}>
          <Icon name="info" size={15} /> تمامی قیمت‌ها به همراه ارسال، نصب و تست دینام رایگان در چابهار و مرز ریمدان می‌باشد.
        </p>
      </div>

      {/* مودال خرید فوری تکی — باز شدن آنی بدون تاخیر */}
      <Modal
        open={!!orderFor}
        onClose={() => setOrderFor(null)}
        title={orderFor ? `ثبت سریع سفارش — ${orderFor.brand} ${orderFor.model}` : ''}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setOrderFor(null)}>انصراف</Btn>
            <Btn variant="primary" icon="check" onClick={submitOrder}>
              ثبت سفارش و پرداخت — {orderFor ? fmtToman(calcFinalBatteryPrice(orderFor.price)) : ''}
            </Btn>
          </>
        }
      >
        {orderFor && (
          <>
            <div className="summary-box" style={{ marginBottom: 16 }}>
              <div className="sum-row">
                <span>باتری انتخابی</span>
                <b>{orderFor.brand} — {orderFor.model} ({toFa(orderFor.capacity)} آمپر)</b>
              </div>
              <div className="sum-row">
                <span>ارسال، نصب و تست دینام (چابهار و مرز ریمدان)</span>
                <b style={{ color: 'var(--green)' }}>رایگان ✔</b>
              </div>
              {appliedOffer && (
                <div className="sum-row">
                  <span style={{ color: 'var(--green)' }}>کد تخفیف فعال ({appliedOffer.code})</span>
                  <b style={{ color: 'var(--green)' }}>{toFa(appliedOffer.discountPercent)}٪ تخفیف</b>
                </div>
              )}
              <div className="sum-row">
                <span>مبلغ قابل پرداخت</span>
                <b style={{ color: 'var(--brand)', fontSize: '1.2rem' }}>{fmtToman(calcFinalBatteryPrice(orderFor.price))}</b>
              </div>
            </div>

            {hasActiveCoupon && (
              <div style={{ marginBottom: 16 }}>
                <label className="field-label" style={{ display: 'block', marginBottom: 6, fontSize: '0.86rem' }}>
                  کد تخفیف دارید؟
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    style={{ flex: 1, direction: 'ltr', textAlign: 'left', fontWeight: 700 }}
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="کد تخفیف"
                  />
                  <Btn variant="ghost" size="sm" icon="tag" onClick={() => applyOfferCode(couponCode)}>اعمال کد</Btn>
                </div>
                {couponMsg && <span className="field-error" style={{ marginTop: 4 }}>{couponMsg}</span>}
              </div>
            )}

            <div className="form-grid">
              <Field label="نام و نام خانوادگی" error={touched && form.name.trim().length < 3 && 'نام را کامل بنویسید'}>
                <input
                  className={cn('input', touched && form.name.trim().length < 3 && 'err')}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="مثلاً: محمد آرمین محمدی"
                />
              </Field>
              <Field label="شماره موبایل" error={touched && !isMobile(form.phone) && 'شماره موبایل معتبر وارد کنید'}>
                <input
                  className={cn('input', touched && !isMobile(form.phone) && 'err')}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="0915 123 4567"
                  dir="ltr"
                />
              </Field>
              <Field label="آدرس دقیق جهت ارسال و نصب رایگان" className="span2" error={touched && form.address.trim().length < 5 && 'آدرس را دقیق‌تر بنویسید'}>
                <textarea
                  className={cn('input', touched && form.address.trim().length < 5 && 'err')}
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="چابهار، منطقه آزاد یا مسیر مرز ریمدان..."
                />
              </Field>
              <Field label="توضیحات دلخواه (اختیاری — نیازی به ثبت مدل خودرو نیست)" className="span2">
                <input
                  className="input"
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  placeholder="ساعت تحویل یا توضیح تکمیلی..."
                />
              </Field>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
