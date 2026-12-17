import React from 'react';
import { useStore } from '../../lib/store';
import { fmtToman, toFa } from '../../lib/utils';

export default function Inventory() {
  const { state, act } = useStore();
  return <section className="admin-panel">
    <div className="panel-head"><div><h2>موجودی {toFa(state.batteries.length)} باتری</h2><p>قیمت واحد برای همه یکسان است. موجودی را پس از فروش یا نصب به‌روز کنید.</p></div></div>
    {state.batteries.map(b => <div className="stock-line" key={b.id}>
      <img width="72" height="54" src={b.image} alt="" />
      <div><strong>{b.brand} · {toFa(b.capacity)} آمپر</strong><p>{fmtToman(b.price)}</p></div>
      <select className="input" aria-label={'موجودی '+b.model} value={b.active ? b.stock : 'out'} onChange={e => act('stock',{id:b.id,stock:e.target.value},'موجودی به‌روز شد.')}>
        <option value="in">موجود</option><option value="low">رو به اتمام</option><option value="out">ناموجود</option>
      </select>
    </div>)}
  </section>;
}
