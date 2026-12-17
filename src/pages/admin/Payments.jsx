import React, { useState } from 'react';
import { MissionLink } from './MissionLink';
import { useStore } from '../../lib/store';
import { Badge, Btn, Empty } from '../../components/ui';
import { fmtToman, dt, toFa, telHref } from '../../lib/utils';
const names = { service:'فاکتور امداد', deposit:'بیعانه', order:'خرید باتری' };
export default function Payments() {
  const { state, act, POST, toast } = useStore();
  const [tab, select] = useState('orders');
  const [checking, setChecking] = useState('');
  const [query, setQuery] = useState('');
  const match = row => !query.trim() || [row.id,row.phone,row.name,row.refId,row.trackId,row.refCode,row.batteryLabel].some(x => x && (String(x).includes(query.trim()) || toFa(String(x)).includes(query.trim())));
  const orders = state.orders.filter(match);
  const payments = state.payments.filter(match);
  const pending = state.pending.filter(match);
  const check = async trackId => {
    setChecking(trackId);
    try {
      const {data} = await POST('zibal/verify',{trackId});
      toast(({ approved:'وصول تأیید شد.', failed:'تراکنش ناموفق بود.', pending:'هنوز نتیجهٔ قطعی اعلام نشده است.' })[data.status] || 'نیاز به تطبیق بانکی دارد.');
    } catch (err) { toast(err.message,'error'); }
    finally { setChecking(''); }
  };
  return <section className="admin-panel">
    <div className="panel-head"><div><h2>سفارش و دریافت وجه</h2><p>وصول فقط با تأیید زیبال ثبت می‌شود. درخواست باز را استعلام کنید، نه اینکه دوباره پول بگیرید.</p></div></div>
    <input className="input" placeholder="جست‌وجوی نام، شماره، کد یا مرجع" aria-label="جست‌وجو" value={query} onChange={e=> setQuery(e.target.value)} />
    <div className="secure-options">
      {[[ 'orders','سفارش‌ها',orders ],['payments','پرداخت‌ها',payments],['pending','استعلام',pending]].map(([key,label,items]) => <button className={'chip '+(tab===key?'on':'')} key={key} onClick={()=>select(key)}>{label} ({toFa(items.length)})</button>)}
    </div>
    {tab === 'orders' && orders.map(o => <article className="secure-row" key={o.id}>
      <strong>{o.batteryLabel} · {fmtToman(o.price)}</strong>
      <div>{o.name} — <a href={telHref(o.phone)} dir="ltr">{toFa(o.phone)}</a> · {dt(o.createdAt)}</div>
      <p>{o.address} {o.note}</p>
      <div><Badge tone={o.legacyCheck?'amber':o.paid?'green':'gray'}>{o.legacyCheck ? 'تطبیق گردش بانکی قبلی لازم است' : o.status}</Badge></div>
      <MissionLink row={o} />
      {o.paid && !o.legacyCheck && !o.deliveredAt && <div className="secure-options">
        <select className="input" aria-label="مسئول تحویل" disabled={o.enrouteAt != null} value={o.technicianId || ''} onChange={e=>act('assignOrder',{id:o.id,techId:e.target.value},'مسئول تحویل ثبت شد.')}>
          <option value="">انتخاب مسئول تحویل</option>
          {state.technicians.map(t=><option disabled={!t.online || !t.configured} value={t.id} key={t.id}>{t.name}</option>)}
        </select>
        <Btn variant="dark" size="sm" onClick={()=>window.confirm('آیا نصب و تحویل انجام شده است؟') && act('deliver',{ id:o.id },'تحویل ثبت شد.')}>ثبت تحویل</Btn>
      </div>}
    </article>)}
    {tab === 'payments' && payments.map(p => <article className="secure-row" key={p.id}>
      <strong>{names[p.kind]} — {fmtToman(p.amount)}</strong>
      <p>{p.name} · {dt(p.at)} · {p.status==='approved'?'وصول شده': 'سابقهٔ پرداخت'}</p>
      <p>شناسه فاکتور: <bdi>{p.refId}</bdi> · مرجع: <bdi>{p.refCode || '—'}</bdi></p>
      {p.receipt && <img style={{maxWidth:'100%'}} alt="رسید پیشین" src={p.receipt} />}
    </article>)}
    {tab === 'pending' && pending.map(p => <article className="secure-row" key={p.trackId}>
      <strong>{names[p.kind]} · {fmtToman(p.amount/10)}</strong>
      <p>شناسه فاکتور: <bdi>{p.refId}</bdi> · پیگیری: <bdi>{p.trackId}</bdi></p>
      {['pending','legacy-review'].includes(p.status) && p.trackId ? <Btn disabled={!!checking} onClick={()=>check(p.trackId)}>{checking===p.trackId?'در حال استعلام…':p.status==='legacy-review'?'تطبیق با زیبال':'استعلام درگاه'}</Btn> : <p>تطبیق با صورتحساب بانکی الزامی است.</p>}
    </article>)}
    {!({orders,payments,pending})[tab].length && <Empty icon="banknote" title="ردیفی برای نمایش نیست" />}
  </section>;
}
