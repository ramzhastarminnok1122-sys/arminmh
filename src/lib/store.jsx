import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { uid, telHref } from './utils';
import { currentState, subscribe, refreshState, customer, post } from './api';

const CART_KEY = 'chb_battery_box_v1';
const MISSION_QUEUE = 'emdad_tech_mission_queue_v1:';
const Ctx = createContext(null);
const readQueue = key => { try { const value=JSON.parse(localStorage.getItem(key)||'[]'); return Array.isArray(value)?value:[]; } catch { return []; } };
const queueable = body => body?.action==='advance' || body?.action==='report' || body?.action==='decline' || body?.action==='declineOrder' || body?.action==='deliver';

export const RANK = { new: 0, reviewing: 1, assigned: 2, enroute: 3, arrived: 4, done: 5, approved: 5 };
export const ORDER = ['new', 'reviewing', 'assigned', 'enroute', 'arrived', 'done'];
export const LABEL = {
  new: 'ثبت شد', reviewing: 'در حال بررسی', assigned: 'امدادگر تعیین شد',
  enroute: 'در مسیر شما', arrived: 'رسید به محل', done: 'عملیات انجام شد',
  approved: 'تایید و پرداخت شد'
};

// Foreground jobs and staff keep their short refresh interval. An idle home
// screen only checks the revision occasionally, and never when in the background.
function needsLiveUpdates(state) {
  return state && (['admin','owner','tech'].includes(state.viewer.role) || state.pending.length > 0 ||
    state.requests.some(r => !r.report && !['done','approved','cancelled'].includes(r.status)) ||
    state.orders.some(o => o.paid && !o.deliveredAt));
}
export function StoreProvider({ children }) {
  const state = useSyncExternalStore(subscribe, currentState);
  const [failed, setFailed] = useState(!navigator.onLine);
  const period = needsLiveUpdates(state) ? 5000 : 45000;
  useLayoutEffect(() => {
    const launch = document.getElementById('launch');
    const techOffline = failed && state?.viewer.role === 'tech';
    launch.dataset.active = 'true';
    launch.hidden = !!state && (!failed || techOffline);
    launch.classList.toggle('failed',failed && !techOffline);
    document.getElementById('root').inert = failed && !techOffline;
    if (state) document.getElementById('urgent').href = telHref(state.settings.emergencyPhone || '09378330096');
  }, [state, failed]);
  useEffect(() => {
    let timer, disposed = false;
    const retry = document.getElementById('try-again');
    const offline = () => {
      clearTimeout(timer);
      setFailed(true);
      if (!document.hidden && navigator.onLine) timer = setTimeout(sync,15000);
    };
    async function sync() {
      clearTimeout(timer);
      if (document.hidden) return;
      if (!navigator.onLine) return offline();
      try {
        await refreshState();
        if (disposed || !navigator.onLine) return;
        setFailed(false);
        clearTimeout(timer);
        if (!document.hidden) timer = setTimeout(sync,period);
      } catch { if (!disposed) offline(); }
    }
    retry.onclick = e => { e.preventDefault(); sync(); };
    sync();
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
    window.addEventListener('online', sync);
    window.addEventListener('offline', offline);
    window.addEventListener('emdad-disconnected', offline);
    return () => {
      disposed = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', offline);
      window.removeEventListener('emdad-disconnected', offline);
    };
  }, [period]);
  if (!state) return null;
  return <SessionStore key={state.viewer.role + ':' + state.viewer.id} state={state}>{children}</SessionStore>;
}
function SessionStore({ state, children }) {
  const cartKey = CART_KEY + ':' + (state.viewer.id || 'guest');
  const queueKey = MISSION_QUEUE + (state.viewer.id || 'anonymous');
  const [offlineQueue,setOfflineQueue] = useState(()=>readQueue(queueKey));
  const flushing = useRef(false);
  const [cart, setCart] = useState(() => {
    try {
      const items = JSON.parse(localStorage.getItem(cartKey) || '[]');
      return items.filter(it => state.batteries.some(b => b.id === it.id) && Number.isInteger(it.qty) && it.qty > 0 && it.qty <= 20);
    } catch { return []; }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const toast = (msg, type='success') => {
    const id = uid();
    setToasts(t => [...t.slice(-2), { id, msg, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4500);
  };
  useEffect(()=>{ setOfflineQueue(readQueue(queueKey)); },[queueKey]);
  useEffect(()=>{
    if(state.viewer.role!=='tech') return;
    let stopped=false;
    const flush=async()=>{
      if(stopped||flushing.current||!navigator.onLine) return;
      flushing.current=true;
      try {
        try { await refreshState(); } catch { return; }
        if(stopped||currentState()?.viewer.role!=='tech'||currentState()?.viewer.id!==state.viewer.id) return;
        while(!stopped&&navigator.onLine) {
          const items=readQueue(queueKey), item=items[0];
          if(!item) break;
          try { await post('actions',item.body); }
          catch(err) {
            if(!err.status) break;
            toast('یک اقدام آفلاین دیگر به‌دلیل تغییر وضعیت مأموریت ثبت نشد؛ لطفاً آن را بررسی کنید.','error');
          }
          const next=readQueue(queueKey).filter(x=>x.id!==item.id);
          try { localStorage.setItem(queueKey,JSON.stringify(next)); } catch {}
          setOfflineQueue(next);
        }
      } finally { flushing.current=false; }
    };
    window.addEventListener('online',flush);flush();
    return()=>{stopped=true;window.removeEventListener('online',flush);};
  },[queueKey,state.viewer.role]);
  useEffect(() => {
    const open = () => setCartOpen(true);
    window.addEventListener('open-cart',open);
    return () => window.removeEventListener('open-cart',open);
  }, []);
  useEffect(() => {
    try {
      localStorage.removeItem(CART_KEY);
      localStorage.setItem(cartKey, JSON.stringify(cart.map(({id,qty,quotedPrice}) => ({id,qty,quotedPrice}))));
    } catch {}
  }, [cart, cartKey]);
  async function act(action, payload = {}, success) {
    const body={...payload,action};
    try {
      await post('actions',body);
      if (success) toast(success);
      return true;
    } catch (err) {
      if(state.viewer.role==='tech'&&!err.status&&queueable(body)) {
        const items=readQueue(queueKey);
        const duplicate=items.some(x=>x.body.action===body.action&&x.body.id===body.id&&JSON.stringify(x.body)===JSON.stringify(body));
        if(!duplicate&&items.length<20) {
          const next=[...items,{id:uid(),body,queuedAt:Date.now()}];
          try { localStorage.setItem(queueKey,JSON.stringify(next));setOfflineQueue(next);toast('روی گوشی صف شد؛ هنوز به سرور نرسیده. با برگشت اینترنت خودکار ارسال می‌شود.','warning');return true; } catch {}
        }
      }
      toast(err.message,'error');return false;
    }
  }
  const logout = async () => {
    try { await post('auth/logout', {}); return true; }
    catch (err) { toast('خروج از حساب تأیید نشد. '+err.message,'error'); return false; }
  };
  const upsert = (list,item) => act('save',{list, item, id:state[list]?.some(x => x.id === item.id) ? item.id : undefined},'ذخیره شد.');
  const remove = (list,id) => act('remove',{list,id},'حذف شد.');
  const patch = (list,id,part) => list === 'users'
    ? act('customer',{id,...part},'تغییرات حساب ذخیره شد.')
    : act('save',{list,id,item:part},'تغییر ثبت شد.');

  /* ---------- عملیات «صندوق باتری» (صندوق باتری چندتایی) ---------- */
  const addToCart = (battery, qty = 1) => {
    if (!battery || !battery.id || battery.stock === 'out' || battery.active === false) return;
    setCart((prev) => {
      const idx = prev.findIndex((it) => it.id === battery.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: Math.min(20, next[idx].qty + qty) };
        return next;
      }
      return [
        ...prev,
        {
          id: battery.id,
          brand: battery.brand,
          model: battery.model,
          capacity: battery.capacity,
          price: battery.price,
          quotedPrice: battery.price,
          image: battery.image,
          stock: battery.stock || 'in',
          active: battery.active !== false,
          qty: Math.max(1, qty)
        }
      ];
    });
  };

  const setCartQty = (id, qty) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((it) => it.id !== id));
    } else {
      setCart((prev) => prev.map((it) => (it.id === id ? { ...it, qty: Math.min(20, qty) } : it)));
    }
  };

  const removeFromCart = (id) => setCart((prev) => prev.filter((it) => it.id !== id));
  const acknowledgeCartPriceChanges = () => {
    const batteryMap = new Map((state.batteries || []).map((battery) => [battery.id, battery]));
    setCart((prev) => prev.map((it) => {
      const live = batteryMap.get(it.id);
      return live ? { ...it, price: live.price, quotedPrice: live.price } : it;
    }));
  };
  const clearCart = () => setCart([]);

  const cartItemsResolved = useMemo(() => {
    const batMap = new Map((state.batteries || []).map((b) => [b.id, b]));
    return cart.map((it) => {
      const live = batMap.get(it.id);
      return live
        ? {
            ...it,
            brand: live.brand,
            model: live.model,
            capacity: live.capacity,
            quotedPrice: it.quotedPrice != null ? it.quotedPrice : it.price,
            price: live.price,
            image: live.image,
            stock: live.stock || 'in',
            active: live.active !== false
          }
        : { ...it, stock: 'out', active: false };
    });
  }, [cart, state.batteries]);

  const cartCount = useMemo(() => cartItemsResolved.reduce((s, it) => s + (it.qty || 1), 0), [cartItemsResolved]);
  const cartTotal = useMemo(
    () => cartItemsResolved.filter((it) => it.stock !== 'out' && it.active !== false).reduce((s, it) => s + Number(it.price || 0) * (it.qty || 1), 0),
    [cartItemsResolved]
  );

  const calculateInvoice = (reqCodeOrObj) => {
    const req = typeof reqCodeOrObj === 'string'
      ? (state.requests || []).find((r) => r.code === reqCodeOrObj.toUpperCase())
      : reqCodeOrObj;
    if (!req) {
      return { rawAmount: 0, depositPaid: false, depositAmount: 0, finalAmount: 0 };
    }
    const rawAmount = Math.max(0, Number(req.report?.price ?? 0));
    const hasApprovedDepPayment = (state.payments || []).some(
      (p) => p.kind === 'deposit' && p.refId === req.code && (p.status === 'approved' || p.paid === true)
    );
    const depositPaid = Boolean(
      req.deposit?.paid === true ||
      ['approved','paid'].includes(req.deposit?.status) ||
      hasApprovedDepPayment
    );
    const depositAmount = depositPaid ? Math.max(0, Number(req.deposit?.amount ?? 0)) : 0;
    const afterDeposit = Math.max(0, rawAmount - depositAmount);

    return {
      rawAmount,
      depositPaid,
      depositAmount,
      afterDeposit,
      finalAmount: afterDeposit
    };
  };

  return <Ctx.Provider value={{ state, customer:customer(), isLoaded:true, act, POST:post, upsert, remove, patch, logout, toast, toasts, offlineQueue, calculateInvoice,
    cart:cartItemsResolved, cartOpen, setCartOpen, addToCart, setCartQty, removeFromCart, acknowledgeCartPriceChanges, clearCart, cartCount, cartTotal
  }}>{children}</Ctx.Provider>;
}
export const useStore = () => useContext(Ctx);
