import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { seed } from './seed';
import { uid } from './utils';

const KEY = 'chb_store_v1';
const Ctx = createContext(null);

export const RANK = { new: 0, reviewing: 1, assigned: 2, enroute: 3, arrived: 4, done: 5, approved: 5 };
export const ORDER = ['new', 'reviewing', 'assigned', 'enroute', 'arrived', 'done'];
export const LABEL = {
  new: 'ثبت شد', reviewing: 'در حال بررسی', assigned: 'امدادگر تعیین شد',
  enroute: 'در مسیر شما', arrived: 'رسید به محل', done: 'عملیات انجام شد',
  approved: 'تایید و پرداخت شد'
};

const LEGACY_BATTERY_IDS = new Set(['bt1', 'bt2', 'bt3', 'bt4', 'bt5', 'bt6', 'bt7', 'bt8']);
const LEGACY_OFFER_CODES = new Set(['CHB15', 'FREEINSTALL', 'SAFAR30']);

function deepMerge(target, source) {
  if (typeof target !== 'object' || target === null) return source;
  if (typeof source !== 'object' || source === null) return target;
  if (Array.isArray(target) || Array.isArray(source)) return source;

  const out = { ...target };
  for (const key of Object.keys(source)) {
    if (source[key] !== undefined) {
      if (typeof source[key] === 'object' && source[key] !== null && !Array.isArray(source[key])) {
        out[key] = deepMerge(target[key] || {}, source[key]);
      } else {
        out[key] = source[key];
      }
    }
  }
  return out;
}

function migrate(s) {
  const base = seed();
  if (!s || typeof s !== 'object') return base;

  const isLegacyVersion = (Number(s.__v) || 0) < 4;
  const state = deepMerge(base, s);

  if (isLegacyVersion) {
    // 1. Replace old demo batteries (bt1..bt8) with real Azar & CarPile 50-225A batteries, keeping any custom admin batteries
    const customBatteries = (s.batteries || []).filter(
      (b) => b && b.id && !LEGACY_BATTERY_IDS.has(b.id) && !String(b.id).startsWith('bt-azar-') && !String(b.id).startsWith('bt-carpile-')
    );
    state.batteries = [...base.batteries, ...customBatteries];

    // 2. Upgrade legacy default phones, address, instagram & deposit wording
    if (!state.settings.emergencyPhone || state.settings.emergencyPhone.includes('0915')) {
      state.settings.emergencyPhone = base.settings.emergencyPhone;
    }
    if (!state.settings.whatsapp || state.settings.whatsapp.includes('0915')) {
      state.settings.whatsapp = base.settings.whatsapp;
    }
    if (!state.settings.officePhone || state.settings.officePhone.includes('054')) {
      state.settings.officePhone = base.settings.officePhone;
    }
    if (!state.settings.instagram || state.settings.instagram === 'chabahar.battery') {
      state.settings.instagram = base.settings.instagram;
    }
    if (!state.settings.address || state.settings.address.includes('بلوار ملت')) {
      state.settings.address = base.settings.address;
    }
    if (!state.settings.speedDialIcon) {
      state.settings.speedDialIcon = base.settings.speedDialIcon;
    }
    if (state.settings.deposit?.note && state.settings.deposit.note.includes('ودیعه')) {
      state.settings.deposit.note = base.settings.deposit.note;
    }

    // 3. Upgrade legacy technician phone
    if (Array.isArray(state.technicians)) {
      state.technicians = state.technicians.map((t) =>
        t.id === 'tc1' && (!t.phone || t.phone === '09962896763' || t.phone.includes('0915'))
          ? { ...t, phone: '09378330096', zone: base.technicians[0].zone }
          : t
      );
    }

    // 4. Upgrade legacy single-area to full 3-zone coverage if unmodified
    if (!Array.isArray(state.areas) || (state.areas.length === 1 && state.areas[0]?.id === 'ar1')) {
      state.areas = base.areas;
    }

    // 5. Remove legacy fake coupon offers (CHB15, FREEINSTALL, SAFAR30) and refresh default hero/banners/slides
    const customOffers = (s.offers || []).filter(
      (o) => o && !LEGACY_OFFER_CODES.has(String(o.code || '').toUpperCase()) && !['of1', 'of2', 'of3'].includes(o.id)
    );
    state.offers = customOffers.length > 0 ? [...base.offers, ...customOffers] : base.offers;
    state.banners = base.banners;
    state.slides = base.slides;
    state.faqs = base.faqs;
    if (!s.homeContent?.hero?.bgDesktop || String(s.homeContent.hero.bgDesktop).includes('hero-van')) {
      state.homeContent.hero = {
        ...base.homeContent.hero,
        title: state.homeContent?.hero?.title || base.homeContent.hero.title
      };
    }
  }

  state.__v = 4;

  // Normalize offers without injecting fake coupon codes
  if (Array.isArray(state.offers)) {
    state.offers = state.offers.map((o) => ({
      ...o,
      code: o.code ? String(o.code).trim().toUpperCase() : '',
      discountPercent: Number(o.discountPercent ?? 0),
      end: o.end || Date.now() + 30 * 86400000
    }));
  }

  return state;
}

function loadLocal() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.__v) return migrate(s);
    }
  } catch (e) { /* ignore */ }
  return seed();
}

const REPORTS = [
  { battery: 'آذر AZAR ۶۰ آمپر سیلد', oldState: 'سلول معیوب — غیرقابل شارژ', price: 6450000, note: 'باتری تعویض؛ دینام تست شد و سالم بود.' },
  { battery: 'آذر AZAR ۵۵ آمپر سیلد', oldState: 'تخلیه کامل — نیازمند تعویض', price: 5850000, note: 'تعویض انجام شد؛ قطب‌ها سرویس شد.' },
  { battery: '—', oldState: 'باتری سالم؛ اتصالات شل', price: 250000, note: 'سرویس اتصالات و تست شارژ؛ بدون نیاز به تعویض باتری.' },
  { battery: 'کارپیل CARPILE ۷۴ آمپر سیلد', oldState: 'کاملاً فرسوده — پایان عمر مفید', price: 8700000, note: 'نصب و تست دیجیتال انجام شد؛ گارانتی تحویل شد.' }
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function genReport() {
  const r = pick(REPORTS);
  return { ...r, at: Date.now() };
}

function simulate(s) {
  const now = Date.now();
  let changed = false;
  const techs = s.technicians || [];
  const reqs = (s.requests || []).map((r) => {
    if (r.manualHold || RANK[r.status] >= 5) return r;
    let r2 = { ...r };
    const t = (now - r.createdAt) / 1000;
    const adv = (st) => {
      if (RANK[r2.status] < RANK[st]) {
        r2.timeline = [...(r2.timeline || []), { status: st, at: now }];
        r2.status = st; changed = true;
      }
    };
    if (!r2.technicianId && techs.length) {
      const online = techs.filter((x) => x.online);
      r2.technicianId = (online[0] || techs[0]).id;
      changed = true;
    }
    if (t > 30) adv('reviewing');
    const depOk = !r2.deposit || r2.deposit.status === 'approved' || r2.deposit.status === 'waived' || r2.deposit.paid === true;
    if (t > 80 && depOk && RANK[r2.status] < 2) {
      const online = techs.filter((x) => x.online);
      if (online.length) {
        if (!r2.technicianId) r2.technicianId = pick(online).id;
        adv('assigned');
      }
    }
    if (t > 110 && RANK[r2.status] < 3) { r2.enrouteAt = now; adv('enroute'); }
    if (r2.status === 'enroute' && r2.enrouteAt && now - r2.enrouteAt > (r2.travel || 180) * 1000) {
      r2.arrivedAt = now; adv('arrived');
    }
    if (r2.status === 'arrived' && r2.arrivedAt && now - r2.arrivedAt > 60000) {
      r2.doneAt = now;
      if (!r2.report) r2.report = genReport();
      adv('done');
    }
    return r2;
  });
  return changed ? { ...s, requests: reqs } : s;
}

export function StoreProvider({ children }) {
  const [state, setState] = useState(loadLocal());
  const [isLoaded, setIsLoaded] = useState(false);

  // Fetch initial state from remote server
  useEffect(() => {
    fetch('/api/db?t=' + Date.now())
      .then((r) => r.json())
      .then((remoteState) => {
        if (remoteState && remoteState.__v) {
          setState(migrate(remoteState));
        }
        setIsLoaded(true);
      })
      .catch((e) => {
        console.warn('Failed to fetch remote DB, falling back to local', e);
        setIsLoaded(true);
      });
  }, []);

  const [toasts, setToasts] = useState([]);

  const toast = (msg, type = 'success') => {
    const id = uid();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  };

  // Save to remote server whenever state changes
  useEffect(() => {
    if (!isLoaded) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
      }).then((r) => {
        if (!r.ok) {
          console.error('Server DB save rejected with status', r.status);
          if (r.status === 413) toast('خطا: حجم اطلاعات (تصاویر) برای ذخیره بسیار زیاد است!', 'error');
        }
      }).catch((e) => console.warn('Failed to save to remote DB', e));
    } catch (e) { /* ignore */ }
  }, [state, isLoaded]);

  const update = (fn) => setState((prev) => fn(prev));
  const upsert = (coll, item) => update((s) => {
    const list = [...(s[coll] || [])];
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = { ...list[i], ...item };
    else list.push({ ...item, id: item.id || uid() });
    return { ...s, [coll]: list };
  });
  const remove = (coll, id) => update((s) => ({ ...s, [coll]: (s[coll] || []).filter((x) => x.id !== id) }));
  const patch = (coll, id, part) => update((s) => ({
    ...s, [coll]: (s[coll] || []).map((x) => (x.id === id ? { ...x, ...part } : x))
  }));

  const validateDiscountCode = (rawCode, basePrice = 0) => {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return { valid: false, error: 'کد تخفیف را وارد کنید.' };
    const now = Date.now();
    const offer = (state.offers || []).find(
      (o) => o.active && o.code && String(o.code).trim().toUpperCase() === clean && Number(o.discountPercent) > 0
    );
    if (!offer) return { valid: false, error: 'کد تخفیف وارد شده معتبر نیست.' };
    if (offer.end && Number(offer.end) <= now) return { valid: false, error: 'مهلت استفاده از این کد تخفیف به پایان رسیده است.' };
    const pct = Math.min(90, Math.max(0, Number(offer.discountPercent || 0)));
    const discountAmount = Math.round(((Number(basePrice) || 0) * pct) / 100 / 1000) * 1000;
    const finalPrice = Math.max(0, (Number(basePrice) || 0) - discountAmount);
    return { valid: true, offer, percent: pct, discountAmount, finalPrice };
  };

  const calculateInvoice = (reqCodeOrObj, discountCode = '') => {
    const req = typeof reqCodeOrObj === 'string'
      ? (state.requests || []).find((r) => r.code === reqCodeOrObj.toUpperCase())
      : reqCodeOrObj;
    const depSetting = state.settings?.deposit || { enabled: true, amount: 80000 };
    if (!req) {
      return { rawAmount: 0, depositPaid: false, depositAmount: 0, couponDiscount: 0, finalAmount: 0 };
    }
    const rawAmount = Math.max(0, Number(req.report?.price ?? 0));
    const hasApprovedDepPayment = (state.payments || []).some(
      (p) => p.kind === 'deposit' && p.refId === req.code && (p.status === 'approved' || p.paid === true)
    );
    const depositPaid = Boolean(
      req.deposit?.paid === true ||
      req.deposit?.status === 'approved' ||
      hasApprovedDepPayment ||
      (depSetting.enabled && RANK[req.status] >= 3 && req.deposit?.status !== 'waived')
    );

    let couponDiscount = 0;
    let appliedOffer = null;
    if (discountCode) {
      const check = validateDiscountCode(discountCode, rawAmount);
      if (check.valid) {
        couponDiscount = check.discountAmount;
        appliedOffer = check.offer;
      }
    }
    const finalAmount = Math.max(0, rawAmount - couponDiscount);
    return {
      rawAmount,
      depositPaid,
      depositAmount: 0,
      afterDeposit: rawAmount,
      couponDiscount,
      appliedOffer,
      finalAmount
    };
  };

  // Disable rapid polling (24h) to prevent admin panel dirty-state race conditions
  useEffect(() => {
    if (!isLoaded) return;
    const interval = setInterval(() => {
      fetch('/api/db?t=' + Date.now())
        .then((r) => r.json())
        .then((remoteState) => {
          if (remoteState && remoteState.__v) {
            setState((prev) => {
              const prevStr = JSON.stringify(prev);
              const remoteStr = JSON.stringify(remoteState);
              return prevStr !== remoteStr ? migrate(remoteState) : prev;
            });
          }
        })
        .catch(() => {});
    }, 86400000);
    return () => clearInterval(interval);
  }, [isLoaded]);

  useEffect(() => {
    const iv = setInterval(() => setState((prev) => simulate(prev)), 4000);
    return () => clearInterval(iv);
  }, []);

  const value = useMemo(
    () => ({ state, update, upsert, remove, patch, toast, toasts, validateDiscountCode, calculateInvoice }),
    [state, toasts]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
export { genReport };
