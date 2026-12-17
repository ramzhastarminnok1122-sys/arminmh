import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useStore, RANK, ORDER, LABEL } from '../../lib/store';
import { Btn, Icon, Field, StatusBadge, Stars, Badge, Modal } from '../../components/ui';
import { RouteInfo } from '../../components/RescueDeposit';
import RealChabaharMap from '../../components/MapOnDemand';
import { cn, toFa, toEn, dt, fmtToman, uid, isToday, telHref } from '../../lib/utils';

import { diagnoses as OLD_STATES, reasons } from '../../../shared/mission.mjs';

function Decline({ row }) {
  const { act } = useStore();
  const choose = e => {
    const reason = e.target.value;
    e.target.value = '';
    if (reason && window.confirm('این کار برای تعیین جایگزین به مدیر برگردد؟')) {
      act(row.code ? 'decline' : 'declineOrder', { id:row.id, reason }, 'عدم پذیرش به پشتیبانی اعلام شد.');
    }
  };
  return <select aria-label="علت نپذیرفتن" className="input" style={{width:'auto'}} onChange={choose}>
    <option value="">امکان اعزام ندارم…</option>
    {Object.entries(reasons).map(([name,r]) => <option value={name} key={name}>{r.button}</option>)}
  </select>;
}

export default function TechDashboard() {
  const { state, act, toast, logout, offlineQueue } = useStore();
  const nav = useNavigate();
  const [tab, setTab] = useState('tasks');
  const [reportFor, setReportFor] = useState(null);
  const [rep, setRep] = useState({ batteryId: '', oldState: '', price: 350000, note: '' });
  const [drafts, setDrafts] = useState({});

  useEffect(() => {
    if (!rep.batteryId) return;
    const selected = (state.batteries || []).find((b) => b.id === rep.batteryId);
    if (selected && Number(rep.price) !== Number(selected.price)) {
      setRep((current) => ({ ...current, price: selected.price }));
    }
  }, [state.batteries, rep.batteryId]);

  const techId = state.viewer.role === 'tech' ? state.viewer.id : null;
  const me = state.technicians.find(t => t.id === techId);

  const myReqs = useMemo(
    () =>
      (state.requests || [])
        .filter((r) => r.technicianId === techId)
        .sort((a, b) => RANK[a.status] - RANK[b.status] || b.createdAt - a.createdAt),
    [state.requests, techId]
  );
  const myOrders = useMemo(
    () =>
      (state.orders || [])
        .filter((o) => (o.technicianId === techId) && (o.paid === true || !!o.paymentRef || !!o.paidAt || (state.payments || []).some((p) => p.kind === 'order' && p.refId === o.id && p.status === 'approved')))
        .sort((a, b) => b.createdAt - a.createdAt),
    [state.orders, techId]
  );
  
  if (!me) return <Navigate to="/tech/login" replace />;
  const orderTasks = myOrders.filter(o => o.status !== 'تحویل و نصب شد');
  const todayDoneOrders = myOrders.filter((o) => o.status === 'تحویل و نصب شد' && o.deliveredAt && isToday(o.deliveredAt));
  const tasks = myReqs.filter((r) => RANK[r.status] < 5);
  const todayDone = myReqs.filter((r) => r.doneAt && isToday(r.doneAt));
  const allDoneCount = todayDone.length + todayDoneOrders.length;

  const isDepositCleared = (r) => {
    if (r.legacyCheck) return false;
    const st = r?.deposit?.status;
    if (st === 'approved' || st === 'paid' || st === 'waived' || r?.deposit?.paid === true) return true;
    return (state.payments || []).some(
      (p) => p.kind === 'deposit' && p.refId === r?.code && (p.status === 'approved' || p.paid === true)
    );
  };

  const setStatus = (r, status) => act('advance', { id:r.id, status }, 'وضعیت جدید به مشتری اعلام شد.');
  const sendChat = async r => {
    const text = drafts[r.id]?.trim();
    if (text && await act('chat',{id:r.id,text})) setDrafts(d => ({...d, [r.id]:''}));
  };

  const submitReport = async () => {
    const r = reportFor;
    if (!r || r.status !== 'arrived') {
      toast('پایان کار فقط پس از ثبت رسیدن به محل امکان‌پذیر است.', 'error');
      return;
    }
    if (!isDepositCleared(r)) {
      toast('بیعانه این پرونده هنوز تسویه یا معاف نشده است؛ ابتدا وضعیت بیعانه باید تایید شود.', 'error');
      return;
    }
    const selectedBattery = rep.batteryId && rep.batteryId !== 'none' ? (state.batteries || []).find((b) => b.id === rep.batteryId) : null;
    if (rep.batteryId && rep.batteryId !== 'none' && (!selectedBattery || selectedBattery.active === false || selectedBattery.stock === 'out')) {
      toast('باتری انتخاب‌شده دیگر موجود نیست؛ لطفاً انتخاب را بازبینی کنید و در صورت عدم تعویض، «بدون تعویض» را صریحاً انتخاب کنید.', 'error');
      return;
    }
    const bat = selectedBattery;
    if (!rep.oldState) {
      toast('لطفاً وضعیت باتری قبلی را صریحاً انتخاب کنید.', 'error');
      return;
    }
    const rawStr = toEn(String(rep.price ?? '')).trim();
    if (rawStr === '') {
      toast('لطفاً مبلغ نهایی صورت‌حساب (حتی ۰ تومان در صورت رایگان بودن) را وارد کنید.', 'error');
      return;
    }
    const parsedPrice = Number(rawStr);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      toast('مبلغ صورت‌حساب نمی‌تواند منفی یا نامعتبر باشد.', 'error');
      return;
    }
    if (bat && parsedPrice <= 0) {
      toast('برای باتری تعویض‌شده مبلغ معتبر وارد کنید.', 'error');
      return;
    }
    const finalPrice = Math.round(parsedPrice);
    if (rep.batteryId === '') return toast('تعویض یا عدم تعویض باتری را انتخاب کنید.', 'error');
    if (!await act('report', { id:r.id, price:finalPrice, oldState:rep.oldState, batteryId:bat?.id || null, note:rep.note })) return;
    setReportFor(null);
    setRep({ batteryId: '', oldState: '', price: 350000, note: '' });
    toast(`گزارش عملیات و قیمت نهایی (${fmtToman(finalPrice)}) ثبت شد! 🙌`);
  };

  const depChip = (r) => {
    const st = r.deposit?.status;
    if (st === 'approved' || st === 'paid' || r.deposit?.paid) return <Badge tone="green" dot>بیعانه پرداخت شده ✔</Badge>;
    if (st === 'waived') return <Badge tone="blue" dot>معاف از بیعانه</Badge>;
    if (st === 'awaiting_route') return <Badge tone="amber" dot>در انتظار بررسی مسیر</Badge>;
    if (st === 'pending') return <Badge tone="amber" dot>بیعانه در انتظار</Badge>;
    if (st === 'rejected') return <Badge tone="red" dot>فیش بیعانه رد شد</Badge>;
    return null;
  };

  const list = tab === 'tasks' ? tasks : tab === 'today' ? todayDone : tab === 'orders' ? [] : myReqs;

  const finishOrder = order => act('deliver', { id:order.id }, 'تحویل ثبت شد.');

  return (
    <div className="tech-shell">
      <header className="tech-top">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <span className="avatar" style={{ background: me.color, width: 46, height: 46, fontSize: '1.2rem' }}>{me.name[0]}</span>
          <div>
            <b>پنل امدادگر — {me.name}</b>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Stars n={me.rating} size={12} />
              <small style={{ color: 'var(--muted)' }}>{toFa(me.rating)} — {toFa(todayDone.length)} سرویس امروز</small>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className={cn('chip', me.online && 'on')}
            onClick={() => act('online',{online: !me.online})}
          >
            <i style={{ width: 9, height: 9, borderRadius: 99, background: me.online ? '#4ae39a' : '#aab', display: 'inline-block' }} />
            {me.online ? 'آنلاینم' : 'آفلاینم'}
          </button>
          <a href="/staff/#/tech/login" className="btn btn-outline-light btn-sm">میانبر نصب‌شدنی امدادگر</a>
          <Link to="/" className="btn btn-outline-light btn-sm">سامانه</Link>
          <Btn variant="outline-light" size="sm" icon="logout" onClick={logout}>خروج</Btn>
        </div>
      </header>
      {offlineQueue?.length > 0 && <div role="status" style={{margin:'12px 0',padding:'12px',borderRadius:12,background:'#fff4d6',color:'#744b00',border:'1px solid #f0cf72'}}>‏{toFa(offlineQueue.length)} اقدام روی گوشی صف شده و هنوز روی سرور ثبت نشده؛ با اتصال اینترنت خودکار ارسال می‌شود.</div>}

      <div className="tech-tabs">
        {[['tasks', `ماموریت‌های فعال (${toFa(tasks.length)})`], ['orders', `سفارش‌های باتری (${toFa(orderTasks.length)})`], ['today', `انجام‌شده امروز (${toFa(todayDone.length)})`], ['all', `همه درخواست‌ها (${toFa(myReqs.length)})`]].map(([k, l]) => (
          <button key={k} className={cn('tab', tab === k && 'active')} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'orders' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {myOrders.map((o) => (
            <div key={o.id} className="card tech-task">
              <div className="tech-task-head">
                <div><b>{o.batteryLabel || 'سفارش باتری'}</b><div style={{ color: 'var(--muted)', marginTop: 4 }}>{o.name} — {toFa(o.phone)}</div></div>
                <Badge tone={o.status === 'تحویل و نصب شد' ? 'green' : 'blue'} dot>{o.status || 'پرداخت‌شده'}</Badge>
              </div>
              <div className="summary-box" style={{ marginTop: 12 }}>
                <div className="sum-row"><span>آدرس نصب</span><b>{o.address || '—'}</b></div>
                <div className="sum-row"><span>مبلغ پرداخت‌شده</span><b>{fmtToman(o.price)}</b></div>
                {o.note && <div className="sum-row"><span>یادداشت مشتری</span><b>{o.note}</b></div>}
              </div>
              {!o.deliveredAt && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                {o.enrouteAt != null ? <Btn variant="green" size="sm" icon="check" onClick={() => finishOrder(o)}>ثبت تحویل و نصب</Btn> : <>
                  <Btn variant="primary" icon="truck" size="sm" onClick={()=>act('startDelivery',{id:o.id},'حرکت برای تحویل ثبت شد.')}>در مسیر تحویل هستم</Btn>
                  <Decline row={o} />
                </>}
              </div>}
            </div>
          ))}
          {!myOrders.length && <div className="empty" style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 18 }}><span className="empty-ic"><Icon name="battery" size={26} /></span><h3>سفارش باتری پرداخت‌شده‌ای وجود ندارد</h3><p>پس از تایید پرداخت، سفارش‌های فروشگاه در این تب نمایش داده می‌شوند.</p></div>}
        </div>
      )}

      {list.map((r) => (
        <div key={r.id} className="card tech-task">
          <div className="tech-task-head">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <b style={{ fontSize: '1.08rem', direction: 'ltr' }}>{r.code}</b>
                <StatusBadge status={r.status} />
                {depChip(r)}
                <RouteInfo deposit={r.deposit} />
                {r.deposit?.amount > 0 && r.deposit.status !== 'waived' && <b>بیعانه: {fmtToman(r.deposit.amount)}</b>}
              </div>
              <div style={{ fontSize: '.9rem', color: 'var(--muted)', marginTop: 4 }}>
                <b>{r.name}</b> — {toFa(r.phone)}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Btn href={telHref(r.phone)} variant="green" size="sm" icon="phone">تماس</Btn>
              {r.status !== 'enroute' && RANK[r.status] < 4 && (
                <Btn variant="primary" size="sm" icon="truck" disabled={!isDepositCleared(r)} onClick={() => setStatus(r, 'enroute')}>
                  تغییر وضعیت به «در مسیر»
                </Btn>
              )}
              {r.status === 'assigned' && r.deposit?.paid && <Decline row={r} />}
              {r.status === 'enroute' && (
                <Btn variant="dark" size="sm" icon="pin" onClick={() => setStatus(r, 'arrived')}>
                  رسیدم به محل
                </Btn>
              )}
              {r.status === 'arrived' && (
                <Btn
                  variant="red"
                  size="sm"
                  icon="check"
                  onClick={() => {
                    if (!isDepositCleared(r)) {
                      toast('تا پیش از تایید یا معافیت بیعانه حضور، امکان ثبت پایان کار نیست.', 'error');
                      return;
                    }
                    setReportFor(r);
                    setRep({
                      batteryId: '',
                      oldState: '',
                      price: 350000,
                      note: ''
                    });
                  }}
                >
                  ثبت قیمت نهایی و پایان کار
                </Btn>
              )}
              {r.report && (
                <Badge tone="green">
                  قیمت ثبت‌شده: {fmtToman(r.report.price)}
                </Badge>
              )}
            </div>
          </div>

          <div className="summary-box" style={{ marginTop: 14 }}>
            <div className="sum-row"><span>مشکل اعلامی</span><b>{r.problem}</b></div>
            <div className="sum-row"><span>خودرو</span><b>{r.vehicle?.brand} {r.vehicle?.model} {r.vehicle?.year && `— ${toFa(r.vehicle.year)}`}</b></div>
            <div className="sum-row"><span>موقعیت مشتری</span><b style={{ textAlign: 'left' }}>{r.location?.desc}</b></div>
            {Number.isFinite(r.location?.lat) && Number.isFinite(r.location?.lng) && <a className="btn-link" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps?q=${r.location.lat},${r.location.lng}`}>باز کردن مستقیم موقعیت در نقشه</a>}
            {r.location?.note && <div className="sum-row"><span>نشانه محل / توضیحات مکان</span><b style={{ textAlign: 'left', color: 'var(--brand)' }}>{r.location.note}</b></div>}
            {r.declaration && <div className="sum-row"><span>شرح مشتری</span><b style={{ textAlign: 'left' }}>{r.declaration}</b></div>}
            {r.report && (
              <div className="sum-row">
                <span>گزارش و صورت‌حساب ثبت‌شده</span>
                <b style={{ color: 'var(--brand)' }}>{r.report.battery} — {fmtToman(r.report.price)}</b>
              </div>
            )}
          </div>

          {RANK[r.status] < 5 && (
            <div style={{ marginTop: 12 }}>
              <RealChabaharMap readOnly value={r.location} height={240} />
            </div>
          )}

          {/* چت با مشتری */}
          <div className="mini-chat">
            {(r.chat || []).length === 0 && <small style={{ color: 'var(--muted-2)' }}>پیام‌های مشتری در اینجا نمایش داده می‌شود.</small>}
            {(r.chat || []).map((m) => (
              <div key={m.id} className={cn('chat-msg', m.from)}>
                {m.text}
                <small>{m.from === 'agent' ? `${m.by || me.name} — ` : ''}{dt(m.at)}</small>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <input
              className="input"
              value={drafts[r.id] || ''}
              onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && sendChat(r)}
              placeholder={`پاسخ به ${r.name.split(' ')[0]}…`}
            />
            <Btn variant="dark" icon="send" onClick={() => sendChat(r)}>ارسال</Btn>
          </div>
        </div>
      ))}

      {list.length === 0 && tab !== 'orders' && (
        <div className="empty" style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 18 }}>
          <span className="empty-ic"><Icon name="truck" size={26} /></span>
          <h3>ماموریتی در این تب وجود ندارد</h3>
          <p>درخواست‌های جدید مشتریان بلافاصله در این لیست نمایان می‌شوند.</p>
        </div>
      )}

      {/* مودال ثبت گزارش عملیات و قیمت نهایی */}
      <Modal
        open={!!reportFor}
        onClose={() => setReportFor(null)}
        width={560}
        title={reportFor ? `ثبت قیمت نهایی و گزارش عملیات — ${reportFor.code}` : ''}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setReportFor(null)}>انصراف</Btn>
            <Btn variant="green" icon="check" onClick={submitReport}>ثبت نهایی قیمت و بستن پرونده</Btn>
          </>
        }
      >
        {reportFor && (
          <>
            <div className="note-box" style={{ marginBottom: 16 }}>
              <Icon name="info" size={17} />
              <span>مبلغ دقیق قابل پرداخت را ثبت نمایید تا لینک تسویه آنلاین برای مشتری فعال شود. ثبت این گزارش موجودی کاتالوگ را تغییر نمی‌دهد؛ به‌روزرسانی انبار با مدیر است.</span>
            </div>
            <div className="form-grid">
              <Field label="باتری تعویض‌شده (از انبار)">
                <select
                  className="input"
                  value={rep.batteryId}
                  onChange={(e) => {
                    const bId = e.target.value;
                    const found = (state.batteries || []).find((x) => x.id === bId);
                    setRep({ ...rep, batteryId: bId, price: found ? found.price : 350000 });
                  }}
                >
                  <option value="">انتخاب کنید…</option>
                  <option value="none">بدون تعویض (فقط سرویس راه‌اندازی)</option>
                  {(state.batteries || []).filter((b) => b.active !== false && b.stock !== 'out').map((b) => (
                    <option key={b.id} value={b.id}>{b.brand} {b.model} — {fmtToman(b.price)}</option>
                  ))}
                </select>
              </Field>
              <Field label="وضعیت باتری قبلی">
                <select className="input" value={rep.oldState} onChange={(e) => setRep({ ...rep, oldState: e.target.value })}>
                  <option value="">انتخاب وضعیت تشخیصی…</option>
                  {OLD_STATES.map((o) => <option key={o}>{o}</option>)}
                </select>
              </Field>
              <Field label="مبلغ نهایی صورت‌حساب (تومان)" className="span2">
                <input
                  className="input"
                  type="number"
                  min={0}
                  step={10000}
                  readOnly={rep.batteryId !== 'none'}
                  value={rep.price}
                  onChange={(e) => setRep({ ...rep, price: e.target.value })}
                  placeholder={rep.batteryId ? 'مثلاً: 5350000' : 'مثلاً: 350000 (اجرت راه‌اندازی)'}
                />
              </Field>
              <Field label="یادداشت فنی امدادگر" className="span2">
                <textarea
                  className="input"
                  rows={2}
                  value={rep.note}
                  onChange={(e) => setRep({ ...rep, note: e.target.value })}
                  placeholder="مثلاً: باتری نصب و دینام تست شد، ولتاژ شارژ ۱۴.۲ ولت سالم بود."
                />
              </Field>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
