import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useStore, RANK, ORDER, LABEL } from '../../lib/store';
import { Btn, Icon, Field, StatusBadge, Stars, Badge, Modal } from '../../components/ui';
import RealChabaharMap from '../../components/RealChabaharMap';
import { cn, toFa, toEn, dt, fmtToman, uid, isToday, telHref } from '../../lib/utils';

const TECH_KEY = 'chb_tech';
const OLD_STATES = ['سالم — مشکلی نداشت', 'تخلیه کامل — قابل شارژ', 'سلول معیوب', 'کاملاً فرسوده — اسقاطی', 'در حال بررسی'];

export default function TechDashboard() {
  const { state, update, toast } = useStore();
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

  const techId = localStorage.getItem(TECH_KEY);
  const me = (state.technicians || []).find((t) => t.id === techId) || (state.technicians || [])[0];
  if (!techId || !me) return <Navigate to="/tech/login" replace />;

  // نمایش تمام ماموریت‌های تخصیص‌یافته به حمید و همچنین درخواست‌های جدید بدون تکنسین
  const myReqs = useMemo(
    () =>
      (state.requests || [])
        .filter((r) => !r.technicianId || r.technicianId === me.id)
        .sort((a, b) => RANK[a.status] - RANK[b.status] || b.createdAt - a.createdAt),
    [state.requests, me.id]
  );
  const myOrders = useMemo(
    () =>
      (state.orders || [])
        .filter((o) => (!o.technicianId || o.technicianId === me.id) && (o.paid === true || !!o.paymentRef || !!o.paidAt || (state.payments || []).some((p) => p.kind === 'order' && p.refId === o.id && p.status === 'approved')))
        .sort((a, b) => b.createdAt - a.createdAt),
    [state.orders, me.id]
  );
  
  const orderTasks = myOrders.filter(o => o.status !== 'تحویل و نصب شد');
  const todayDoneOrders = myOrders.filter((o) => o.status === 'تحویل و نصب شد' && o.deliveredAt && isToday(o.deliveredAt));
  const tasks = myReqs.filter((r) => RANK[r.status] < 5);
  const todayDone = myReqs.filter((r) => r.doneAt && isToday(r.doneAt));
  const allDoneCount = todayDone.length + todayDoneOrders.length;

  const logout = () => {
    localStorage.removeItem(TECH_KEY);
    nav('/tech/login', { replace: true });
  };

  const isDepositCleared = (r) => {
    const st = r?.deposit?.status;
    if (st === 'approved' || st === 'paid' || st === 'waived' || r?.deposit?.paid === true) return true;
    const configuredAmount = r?.deposit && r.deposit.amount != null
      ? Number(r.deposit.amount)
      : Number(state.settings?.deposit?.amount || 0);
    if (configuredAmount <= 0) return true;
    return (state.payments || []).some(
      (p) => p.kind === 'deposit' && p.refId === r?.code && (p.status === 'approved' || p.paid === true)
    );
  };

  const setStatus = (r, st) => {
    if (RANK[st] < RANK[r.status]) {
      toast('وضعیت مأموریت فقط از مسیر مدیریتی قابل بازگشت است.', 'error');
      return;
    }
    if (st === 'done' && r.status !== 'arrived') {
      toast('ثبت پایان کار فقط پس از رسیدن امدادگر به محل فعال می‌شود.', 'error');
      return;
    }
    if (RANK[st] >= 3 && !isDepositCleared(r)) {
      toast('بیعانه حضور این پرونده هنوز پرداخت یا معاف نشده است؛ تا پیش از تایید بیعانه امکان اعزام نیست.', 'error');
      return;
    }
    const nowTs = Date.now();
    update((s) => ({
      ...s,
      requests: s.requests.map((x) =>
        x.id === r.id
          ? {
              ...x,
              technicianId: me.id,
              status: st,
              manualHold: true,
              updatedAt: nowTs,
              enrouteAt: st === 'enroute' ? nowTs : x.enrouteAt,
              arrivedAt: st === 'arrived' ? nowTs : x.arrivedAt,
              doneAt: st === 'done' ? nowTs : x.doneAt,
              timeline: [...(x.timeline || []).filter((t) => t.status !== st), { status: st, at: nowTs }]
            }
          : x
      )
    }));
    toast(`وضعیت درخواست ${r.code} به «${LABEL[st]}» تغییر کرد.`);
  };

  const sendChat = (r) => {
    const text = (drafts[r.id] || '').trim();
    if (!text) return;
    update((s) => ({
      ...s,
      requests: s.requests.map((x) =>
        x.id === r.id
          ? { ...x, chat: [...(x.chat || []), { id: uid(), from: 'agent', text, at: Date.now(), by: me.name }] }
          : x
      )
    }));
    setDrafts((d) => ({ ...d, [r.id]: '' }));
    toast('پاسخ شما برای مشتری ارسال شد.');
  };

  const submitReport = () => {
    const r = reportFor;
    if (!r || r.status !== 'arrived') {
      toast('پایان کار فقط پس از ثبت رسیدن به محل امکان‌پذیر است.', 'error');
      return;
    }
    if (!isDepositCleared(r)) {
      toast('بیعانه این پرونده هنوز تسویه یا معاف نشده است؛ ابتدا وضعیت بیعانه باید تایید شود.', 'error');
      return;
    }
    const selectedBattery = rep.batteryId ? (state.batteries || []).find((b) => b.id === rep.batteryId) : null;
    if (rep.batteryId && (!selectedBattery || selectedBattery.active === false || selectedBattery.stock === 'out')) {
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
    const nowTs = Date.now();

    update((s) => ({
      ...s,
      requests: s.requests.map((x) =>
        x.id === r.id
          ? {
              ...x,
              technicianId: me.id,
              status: 'done',
              doneAt: nowTs,
              updatedAt: nowTs,
              manualHold: true,
              timeline: [...(x.timeline || []).filter((t) => t.status !== 'done'), { status: 'done', at: nowTs }],
              invoicePaid: finalPrice === 0 || (isDepositCleared(x) && (x.deposit?.status === 'approved' || x.deposit?.status === 'paid' || x.deposit?.paid === true) && finalPrice <= Number(x.deposit.amount || s.settings?.deposit?.amount || 0)),
              invoiceRejected: false,
              report: {
                battery: bat ? `${bat.brand} ${bat.model}` : 'سرویس و تست تخصصی در محل (بدون تعویض باتری)',
                oldState: rep.oldState,
                price: finalPrice,
                note: rep.note.trim(),
                at: nowTs
              }
            }
          : x
      ),
      technicians: s.technicians.map((t) => (t.id === me.id ? { ...t, completed: (t.completed || 0) + 1 } : t)),
      batteries:
        bat && bat.stock !== 'out'
          ? s.batteries.map((b) => (b.id === bat.id ? { ...b, stock: b.stock === 'low' ? 'out' : 'low' } : b))
          : s.batteries
    }));
    setReportFor(null);
    setRep({ batteryId: '', oldState: '', price: 350000, note: '' });
    toast(`گزارش عملیات و قیمت نهایی (${fmtToman(finalPrice)}) ثبت شد! 🙌`);
  };

  const depChip = (r) => {
    const st = r.deposit?.status;
    if (st === 'approved' || st === 'paid' || r.deposit?.paid) return <Badge tone="green" dot>بیعانه پرداخت شده ✔</Badge>;
    if (st === 'waived') return <Badge tone="blue" dot>معاف از بیعانه</Badge>;
    if (st === 'pending') return <Badge tone="amber" dot>بیعانه در انتظار</Badge>;
    if (st === 'rejected') return <Badge tone="red" dot>فیش بیعانه رد شد</Badge>;
    return null;
  };

  const list = tab === 'tasks' ? tasks : tab === 'today' ? todayDone : tab === 'orders' ? [] : myReqs;

  const claimOrder = (order) => update((s) => ({ ...s, orders: (s.orders || []).map((o) => o.id === order.id ? { ...o, technicianId: me.id, updatedAt: Date.now() } : o) }));
  const finishOrder = (order) => update((s) => ({ ...s, orders: (s.orders || []).map((o) => o.id === order.id ? { ...o, technicianId: me.id, status: 'تحویل و نصب شد', deliveredAt: Date.now(), updatedAt: Date.now() } : o) }));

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
            onClick={() => update((s) => ({ ...s, technicians: s.technicians.map((t) => (t.id === me.id ? { ...t, online: !t.online } : t)) }))}
          >
            <i style={{ width: 9, height: 9, borderRadius: 99, background: me.online ? '#4ae39a' : '#aab', display: 'inline-block' }} />
            {me.online ? 'آنلاینم' : 'آفلاینم'}
          </button>
          <Link to="/" className="btn btn-outline-light btn-sm">سامانه</Link>
          <Btn variant="outline-light" size="sm" icon="logout" onClick={logout}>خروج</Btn>
        </div>
      </header>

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
              {o.status !== 'تحویل و نصب شد' && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>{!o.technicianId && <Btn variant="primary" size="sm" icon="check" onClick={() => claimOrder(o)}>پذیرش و تخصیص به من</Btn>}<Btn variant="green" size="sm" icon="check" onClick={() => finishOrder(o)}>ثبت تحویل و نصب</Btn></div>}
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
              </div>
              <div style={{ fontSize: '.9rem', color: 'var(--muted)', marginTop: 4 }}>
                <b>{r.name}</b> — {toFa(r.phone)}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Btn href={telHref(r.phone)} variant="green" size="sm" icon="phone">تماس</Btn>
              {r.status !== 'enroute' && RANK[r.status] < 4 && (
                <Btn variant="primary" size="sm" icon="truck" onClick={() => setStatus(r, 'enroute')}>
                  تغییر وضعیت به «در مسیر»
                </Btn>
              )}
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
                      oldState: OLD_STATES[2],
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
              <span>مبلغ دقیق قابل پرداخت را ثبت نمایید تا لینک تسویه آنلاین برای مشتری فعال شود.</span>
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
                  <option value="">بدون تعویض (فقط سرویس راه‌اندازی)</option>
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
