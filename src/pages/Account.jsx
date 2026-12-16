import React, { useState } from 'react';
import { MissionStatus } from '../components/MissionStatus';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Field, Badge, StatusBadge, Empty } from '../components/ui';
import { cn, toFa, fmtToman, dt, uid, loyaltyOf } from '../lib/utils';


export default function Account() {
  const { state, act, logout, toast, customer:acct, calculateInvoice } = useStore();
  const [sp] = useSearchParams();
  const isTourMode = sp.get('tour') === '1';

  const [tab, setTab] = useState('garage');
  const [veh, setVeh] = useState({ brand: '', model: '', year: '' });
  const [mcFlip, setMcFlip] = useState(false);

  if (!acct && !isTourMode) {
    return <Navigate to="/auth" replace />;
  }

  const activeAcct = acct || { id: 'tour', name: 'کاربر نمونه (نمایش راهنما)', phone: '09150000000' };
  const myReqs = (state.requests || []).filter((r) => r.phone === activeAcct.phone);
  const myOrders = (state.orders || []).filter((o) => o.phone === activeAcct.phone);
  const myPays = acct ? state.payments : [];
  const garage = (state.garage || []).filter((g) => g.phone === activeAcct.phone);
  const loy = loyaltyOf(state, activeAcct.phone);
  const memCode = 'CHB-' + (activeAcct.phone || '').replace(/\D/g, '').slice(-4) + '-' + String((activeAcct.id || 'x').replace(/\D/g, '').padStart(4, '7').slice(0, 4));

  const addVeh = async () => {
    if (!acct) { toast('ابتدا وارد حساب خود شوید', 'error'); return; }
    if (!veh.brand.trim() || !veh.model.trim()) { toast('برند و مدل خودرو را وارد کنید', 'error'); return; }
    if (!await act('addCar',{ vehicle:veh })) return;
    setVeh({ brand: '', model: '', year: '' });
    toast('خودرو به گاراژ من اضافه شد.');
  };

  const payStatus = (o) => (state.payments || []).find((p) => p.refId === o.id);

  return (
    <div className="page">
      <div className="container tour-account-preview" style={{ maxWidth: 920 }}>
        <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', gap: 15, alignItems: 'center' }}>
            <span className="avatar" style={{ width: 64, height: 64, background: 'var(--brand)', fontSize: '1.5rem', boxShadow: '0 10px 26px -8px rgba(30,107,255,.6)' }}>{activeAcct.name[0]}</span>
            <div>
              <h1 style={{ fontSize: '1.55rem' }}>{activeAcct.name} <Badge tone="green">✔ احراز شده</Badge></h1>
              <p style={{ color: 'var(--muted)', direction: 'ltr', textAlign: 'right' }}>{toFa(activeAcct.phone)}</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Btn to="/emergency" variant="red" icon="bolt">درخواست امداد</Btn>
            {acct ? (
              <Btn variant="ghost" icon="logout" size="sm" onClick={logout}>خروج</Btn>
            ) : (
              <Btn to="/auth" variant="primary" size="sm" icon="user">ورود واقعی به حساب</Btn>
            )}
          </div>
        </div>

        {/* کارت عضویت باشگاه مشتریان */}
        <div className="mc-scene">
          <div className={cn('member-card', mcFlip && 'flip')} onClick={() => setMcFlip(!mcFlip)}>
            <div className="mc-face mc-front">
              <span className="mc-shine" />
              <div className="mc-brand">
                <span>باشگاه مشتریان — {state.settings?.brandShort || 'امداد باتری ایرانیان'}</span>
                <span className="tier-badge" style={{ background: loy.tier.bg, border: `1.5px solid ${loy.tier.color}` }}><Icon name="star" size={13} /> {loy.tier.name}</span>
              </div>
              <div className="mc-chip" />
              <div>
                <div className="mc-name">{activeAcct.name}</div>
                <div className="mc-code">{memCode}</div>
              </div>
            </div>
            <div className="mc-face mc-back">
              <span className="mc-shine" />
              <div className="mc-brand"><span>امتیاز باشگاه مشتریان</span><Icon name="battery" size={20} /></div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 8 }}>
                  <span style={{ fontSize: '.85rem', opacity: .85 }}>امتیاز شما</span>
                  <b style={{ fontSize: '1.6rem', color: '#ffd23f' }}>{toFa(loy.points)}</b>
                </div>
                <div className="mc-bar"><i style={{ width: `${loy.progress}%` }} /></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.78rem', marginTop: 6, opacity: .85 }}>
                  <span>{loy.next ? `تا ${loy.next.name}: ${toFa(loy.next.min - loy.points)} امتیاز` : 'بالاترین سطح! 🏆'}</span>
                  <span>سطح عضویت: {loy.tier.name}</span>
                </div>
              </div>
            </div>
          </div>
          <p className="mc-hint">👆 کارت را لمس کنید تا بچرخد — کد عضویت شما: {memCode}</p>
        </div>

        <div className="tabs">
          {[
            ['garage', '🚗 گاراژ من'],
            ['profile', 'پروفایل'],
            ['requests', `درخواست‌ها (${toFa(myReqs.length)})`],
            ['orders', `سفارش‌ها (${toFa(myOrders.length)})`],
            ['payments', `پرداخت‌ها (${toFa(myPays.length)})`]
          ].map(([k, l]) => (
            <button key={k} className={cn('tab', tab === k && 'active')} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>

        {tab === 'profile' && (
          <div className="admin-panel">
            <h2 style={{ fontSize: '1.05rem', marginBottom: 14 }}>اطلاعات حساب</h2>
            <div className="summary-box">
              <div className="sum-row"><span>نام</span><b>{activeAcct.name}</b></div>
              <div className="sum-row"><span>موبایل</span><b>{toFa(activeAcct.phone)}</b></div>
              <div className="sum-row"><span>وضعیت احراز</span><b style={{ color: 'var(--green)' }}>شماره موبایل تایید شده</b></div>
            </div>
            <p style={{ color: 'var(--muted)', fontSize: '.88rem', marginTop: 14 }}>
              در فرم <Link to="/emergency" style={{ color: 'var(--brand)', fontWeight: 700 }}>درخواست امداد</Link> خودروهای گاراژ من خودکار پیشنهاد می‌شوند.
            </p>
          </div>
        )}

        {tab === 'garage' && (
          <div className="admin-panel">
            <h2 style={{ fontSize: '1.05rem', marginBottom: 14 }}>گاراژ من (ذخیره خودروهای سبک و سنگین شما)</h2>
            {garage.length === 0 && <Empty icon="car" title="گاراژ من خالی است" desc="خودروهای خود را اضافه کنید تا هنگام درخواست امداد با یک لمس انتخاب شوند." />}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {garage.map((g) => (
                <div key={g.id} className="card veh-card" style={{ padding: 16 }}>
                  <div className="veh-info">
                    <span className="svc-ic"><Icon name="car" size={20} /></span>
                    <div><b>{g.brand} {g.model}</b><br /><small style={{ color: 'var(--muted)' }}>{g.year ? `سال ${toFa(g.year)}` : ''}</small></div>
                  </div>
                  <button className="icon-btn" style={{ color: 'var(--red)' }} onClick={() => { act('removeCar',{ id:g.id }, 'خودرو حذف شد.'); }} aria-label="حذف">
                    <Icon name="trash" size={17} />
                  </button>
                </div>
              ))}
            </div>
            <div className="form-grid" style={{ marginTop: 18 }}>
              <Field label="برند خودرو"><input className="input" value={veh.brand} onChange={(e) => setVeh({ ...veh, brand: e.target.value })} placeholder="مثلاً: پژو، پراید، ولوو" list="brands-list" /></Field>
              <Field label="مدل"><input className="input" value={veh.model} onChange={(e) => setVeh({ ...veh, model: e.target.value })} placeholder="مثلاً: پارس، ۲۰۶، FH500" /></Field>
              <Field label="سال (اختیاری)"><input className="input" value={veh.year} onChange={(e) => setVeh({ ...veh, year: e.target.value })} placeholder="۱۴۰۲" /></Field>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}><Btn variant="dark" icon="plus" onClick={addVeh} style={{ width: '100%', justifyContent: 'center' }}>افزودن به گاراژ من</Btn></div>
            </div>
            <datalist id="brands-list">{['پراید', 'تیبا', 'کوییک', 'پژو', 'سمند', 'رانا', 'دنا', 'تارا', 'شاهین', 'هیوندای', 'کیا', 'تویوتا', 'نیسان', 'ولوو', 'اسکانیا', 'بنز'].map((b) => <option key={b} value={b} />)}</datalist>
          </div>
        )}

        {tab === 'requests' && (
          <div className="admin-panel">
            <h2 style={{ fontSize: '1.05rem', marginBottom: 8 }}>درخواست‌های امداد من</h2>
            {myReqs.length === 0 ? <Empty icon="bolt" title="هنوز درخواستی ندارید" desc="وقتی امداد بخواهید، وضعیت لحظه‌ای اینجا نمایش داده می‌شود."
              action={<Btn to="/emergency" variant="red" icon="bolt">ثبت درخواست</Btn>} /> : (
              myReqs.map((r) => {
                const due = calculateInvoice(r).finalAmount;
                return <div key={r.id} className="req-row">
                  <div>
                    <b>{r.problem}</b>
                    <MissionStatus row={r} />
                    <div style={{ fontSize: '.82rem', color: 'var(--muted)' }}>{dt(r.createdAt)} — {r.location.desc}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    {r.deposit?.status === 'awaiting_route' && <Badge tone="amber">در انتظار بررسی مسیر</Badge>}
                    {r.surplus?.amount > 0 && <Badge tone="amber">مازاد در انتظار رسیدگی: {fmtToman(r.surplus.amount)}</Badge>}
                    {!r.legacyCheck && r.deposit?.status === 'pending' && r.deposit.amount > 0 && (
                      <Btn to={`/pay?req=${r.code}&kind=deposit`} variant="yellow" size="sm">پرداخت بیعانه {fmtToman(r.deposit.amount)}</Btn>
                    )}
                    {!r.legacyCheck && due > 0 && !r.invoicePaid && <Badge tone="amber">فاکتور پرداخت‌نشده — {fmtToman(due)}</Badge>}
                    <StatusBadge status={r.status} />
                    <Link className="btn btn-ghost btn-sm" to={`/track/${r.code}`}>پیگیری</Link>
                  </div>
                </div>;
              })
            )}
          </div>
        )}

        {tab === 'orders' && (
          <div className="admin-panel">
            <h2 style={{ fontSize: '1.05rem', marginBottom: 8 }}>سفارش‌های باتری من</h2>
            {myOrders.length === 0 ? <Empty icon="battery" title="سفارشی ثبت نشده" desc="از فروشگاه یا صندوق باتری سفارش نصب رایگان بدهید."
              action={<Btn to="/batteries" variant="dark" icon="battery">مشاهده فروشگاه</Btn>} /> : (
              myOrders.map((o) => {
                const p = payStatus(o);
                const isRejectedOrder = p?.status === 'rejected' || String(o.status || '').includes('رد شد');
                const paidOrder = Boolean(o.paid || o.paymentRef || o.paidAt || (p?.kind === 'order' && p?.status === 'approved'));
                const canPayOrder = !o.legacyCheck && !paidOrder && o.status !== 'لغو شده';
                return (
                  <div key={o.id} className="req-row">
                    <div>
                      <b>{o.batteryLabel}</b>
                      <MissionStatus row={o} />
                      <div style={{ fontSize: '.82rem', color: 'var(--muted)' }}>{dt(o.createdAt)} — {o.address}</div>
                      {isRejectedOrder && p?.note && (
                        <div style={{ fontSize: '.8rem', color: 'var(--red)', marginTop: 4 }}>علت رد: {p.note}</div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                      <b style={{ fontSize: '.95rem' }}>{fmtToman(o.price)}</b>
                      {canPayOrder && (
                        <Link to={`/pay?order=${o.id}`} className="btn btn-yellow btn-sm">
                          {isRejectedOrder ? 'پرداخت آنلاین مجدد' : 'پرداخت فاکتور'}
                        </Link>
                      )}
                      {!o.legacyCheck && p?.status === 'approved' && <Badge tone="green" dot>پرداخت تایید شد</Badge>}
                      {o.legacyCheck ? <Badge tone="amber">در انتظار تطبیق بانکی</Badge> : <Badge tone={o.status?.includes('تحویل') || o.status?.includes('آماده') ? 'green' : isRejectedOrder ? 'red' : 'gray'}>
                        {isRejectedOrder ? 'رد شد — آماده پرداخت مجدد' : o.status}
                      </Badge>}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'payments' && (
          <div className="admin-panel">
            <h2 style={{ fontSize: '1.05rem', marginBottom: 8 }}>فاکتورها و پرداخت‌های من</h2>
            {myPays.length === 0 ? <Empty icon="banknote" title="پرداختی ثبت نشده" desc="رسید تراکنش‌های درگاه زیبال در این بخش نمایش داده می‌شود." /> : (
              myPays.map((p) => {
                const retryHref = p.status === 'rejected'
                  ? (p.kind === 'order'
                      ? `/pay?order=${p.refId}`
                      : p.kind === 'deposit'
                        ? `/pay?req=${p.refId}&kind=deposit`
                        : `/pay?req=${p.refId}`)
                  : null;
                return (
                  <div key={p.id} className="req-row">
                    <div>
                      <b>{p.label}</b>
                      <div style={{ fontSize: '.82rem', color: 'var(--muted)' }}>{dt(p.at)}</div>
                      {p.status === 'rejected' && p.note && (
                        <div style={{ fontSize: '.8rem', color: 'var(--red)', marginTop: 4 }}>علت رد: {p.note}</div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                      <b>{fmtToman(p.amount)}</b>
                      {p.status === 'approved' && <Link className="btn btn-ghost btn-sm" to={p.kind === 'order' ? `/pay?order=${p.refId}` : `/pay?req=${p.refId}&kind=${p.kind}`}>مشاهده رسید</Link>}
                      {retryHref && <Link to={retryHref} className="btn btn-yellow btn-sm">پرداخت آنلاین مجدد</Link>}
                      <Badge tone={p.status === 'approved' ? 'green' : p.status === 'rejected' ? 'red' : 'amber'} dot>
                        {p.status === 'approved' ? 'تایید شد' : p.status === 'rejected' ? 'رد شد' : 'در انتظار تایید'}
                      </Badge>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
