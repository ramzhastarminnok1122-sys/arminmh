import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { seed } from './seed';
import { uid } from './utils';

const KEY = 'chb_store_v20';
const LEGACY_STORAGE_KEYS = ['chb_store_v19', 'chb_store_v18', 'chb_store_v17', 'chb_store_v16', 'chb_store_v15', 'chb_store_v14'];
const CART_KEY = 'chb_battery_box_v1';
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
const OFFICIAL_CHART_PRICES = {
  'bt-azar-50': 5350000,
  'bt-azar-55': 5850000,
  'bt-azar-60': 6450000,
  'bt-azar-66': 7050000,
  'bt-azar-70': 7500000,
  'bt-azar-74': 7900000,
  'bt-carpile-50': 5850000,
  'bt-carpile-55': 6450000,
  'bt-carpile-60': 6950000,
  'bt-carpile-66': 7700000,
  'bt-carpile-70': 8150000,
  'bt-carpile-225': 26300000
};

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

const LEGACY_ASSET_MAP = {
  '/assets/speed-dial-icon.webp': '/assets/images/speed-dial-icon.png',
  '/assets/speed-dial-icon.png': '/assets/images/speed-dial-icon.png',
  '/assets/images/speed-dial-icon.webp': '/assets/images/speed-dial-icon.png',
  '/assets/images/banner-sale.webp': '/assets/images/slide-azar-carpile.webp',
  '/assets/images/banner-install.webp': '/assets/images/slide-geran-nakharid.webp',
  '/assets/images/offer-1.webp': '/assets/images/offer-free-install.webp',
  '/assets/images/box-60.webp': '/assets/images/offer-boxes-lineup.webp',
  '/assets/images/box-200.webp': '/assets/images/offer-heavy-rimdan.webp',
  '/assets/images/box-100.webp': '/assets/images/gallery-heavy-boxes.webp',
  '/assets/images/gallery-inventory.webp': '/assets/images/gallery-warehouse-stacks.webp',
  '/assets/images/gallery-service.webp': '/assets/images/gallery-counter-shelves.webp'
};

function fixImgPath(p) {
  if (!p || typeof p !== 'string') return p;
  if (LEGACY_ASSET_MAP[p]) return LEGACY_ASSET_MAP[p];
  if (p.startsWith('/assets/') && !p.startsWith('/assets/images/')) {
    return '/assets/images/' + p.slice('/assets/'.length);
  }
  return p;
}

function migrate(s) {
  const base = seed();
  if (!s || typeof s !== 'object') return base;

  const ver = Number(s.__v) || 0;
  const state = deepMerge(base, s);

  if (ver < 8) {
    // ارتقا به نسخه ۸: یکپارچه‌سازی مسیر تصاویر در /assets/images/ با حفظ قیمت‌ها و سفارش‌های مشتریان
    const baseMap = new Map(base.batteries.map((b) => [b.id, b]));
    const existingMap = new Map(
      (s.batteries || [])
        .filter((b) => b && b.id && !LEGACY_BATTERY_IDS.has(b.id))
        .map((b) => [b.id, b])
    );

    const mergedBase = base.batteries.map((bb) => {
      const prev = existingMap.get(bb.id);
      if (!prev) return bb;
      const isCustomDataUrl = typeof prev.image === 'string' && prev.image.startsWith('data:');
      return {
        ...bb,
        price: Number(prev.price) > 0 ? prev.price : bb.price,
        oldPrice: null,
        stock: prev.stock || bb.stock,
        active: prev.active !== false,
        type: '',
        model: bb.model,
        image: isCustomDataUrl ? prev.image : bb.image
      };
    });

    const customExtras = (s.batteries || [])
      .filter((b) => b && b.id && !LEGACY_BATTERY_IDS.has(b.id) && !baseMap.has(b.id))
      .map((b) => ({ ...b, image: fixImgPath(b.image) }));
    state.batteries = [...mergedBase, ...customExtras];

    state.homeContent = {
      ...base.homeContent,
      ...(s.homeContent || {}),
      hero: {
        ...base.homeContent.hero,
        ...(s.homeContent?.hero || {}),
        heroMode: 'image',
        bgDesktop: base.homeContent.hero.bgDesktop,
        bgMobile: base.homeContent.hero.bgMobile,
        overlayColor: '#050d24',
        overlayOpacity: 58,
        overlayBlur: 0,
        badge: base.homeContent.hero.badge,
        subtitle: base.homeContent.hero.subtitle
      }
    };

    state.settings.emergencyPhone = base.settings.emergencyPhone;
    state.settings.whatsapp = base.settings.whatsapp;
    state.settings.officePhone = base.settings.officePhone;
    state.settings.instagram = base.settings.instagram;
    state.settings.address = base.settings.address;
    state.settings.tagline = base.settings.tagline;
    state.settings.aboutShort = base.settings.aboutShort;
    state.settings.speedDialIcon = (!s.settings?.speedDialIcon || !s.settings.speedDialIcon.startsWith('data:'))
      ? base.settings.speedDialIcon
      : s.settings.speedDialIcon;
    state.settings.aiConfig = { ...base.settings.aiConfig, ...(s.settings?.aiConfig || {}) };

    state.areas = base.areas;
    state.banners = base.banners;
    state.slides = base.slides;
    state.faqs = base.faqs;
    state.galleryCats = base.galleryCats;
    state.galleryItems = base.galleryItems;
    state.media = base.media;
    state.offers = base.offers;
  }

  if (ver < 9) {
    if (!state.homeContent) state.homeContent = base.homeContent;
    const curBg = state.homeContent.hero?.bgDesktop;
    if (!curBg || curBg === '/assets/images/hero-main-sign.webp' || curBg === '/assets/hero-main-sign.webp') {
      state.homeContent.hero = {
        ...base.homeContent.hero,
        ...(state.homeContent.hero || {}),
        heroMode: 'image',
        bgDesktop: base.homeContent.hero.bgDesktop,
        bgMobile: base.homeContent.hero.bgMobile,
        overlayColor: '#060e24',
        overlayOpacity: 32,
        overlayBlur: 0,
        cta2: base.homeContent.hero.cta2
      };
    }
    state.homeContent.offers = {
      ...base.homeContent.offers,
      ...(state.homeContent.offers || {}),
      enabled: true
    };
    state.slides = base.slides;
    if (Array.isArray(state.banners)) {
      state.banners = state.banners.map((b) => ({ ...b, discount: '' }));
    }
  }

  if (ver < 10) {
    if (!state.homeContent) state.homeContent = base.homeContent;
    const prevDesk = state.homeContent.hero?.bgDesktop || '';
    const prevMob = state.homeContent.hero?.bgMobile || '';
    const isCustomDesk = prevDesk.startsWith('data:');
    const isCustomMob = prevMob.startsWith('data:');

    state.homeContent.hero = {
      ...base.homeContent.hero,
      ...(state.homeContent.hero || {}),
      heroMode: 'image',
      bgDesktop: isCustomDesk ? prevDesk : base.homeContent.hero.bgDesktop,
      bgMobile: isCustomMob ? prevMob : base.homeContent.hero.bgMobile,
      overlayColor: state.homeContent.hero?.overlayColor || '#040c24',
      overlayOpacity: isCustomDesk ? (state.homeContent.hero?.overlayOpacity ?? 44) : 44,
      overlayBlur: state.homeContent.hero?.overlayBlur ?? 0,
      cta2: base.homeContent.hero.cta2
    };
    state.homeContent.offers = base.homeContent.offers;
    state.slides = base.slides;
    state.offers = base.offers;
    state.media = base.media;
    if (Array.isArray(state.banners)) {
      state.banners = state.banners.map((b) => ({ ...b, discount: '' }));
    }
  }

  if (ver < 16) {
    state.homeContent = {
      ...base.homeContent,
      ...(state.homeContent || {}),
      hero: {
        ...base.homeContent.hero,
        ...(state.homeContent?.hero || {}),
        heroMode: 'image',
        bgDesktop: base.homeContent.hero.bgDesktop,
        bgMobile: base.homeContent.hero.bgMobile,
        overlayColor: '#011542',
        overlayOpacity: 24,
        overlayBlur: 0,
        cta1: base.homeContent.hero.cta1,
        cta2: base.homeContent.hero.cta2
      },
      offers: base.homeContent.offers
    };
    state.slides = base.slides;
    state.offers = base.offers;
    state.media = base.media;
    if (Array.isArray(state.banners)) {
      state.banners = state.banners.map((b) => ({ ...b, discount: '' }));
    }
  }

  if (ver < 18) {
    if (!state.settings) state.settings = { ...base.settings };
    const oldBrands = new Set([
      '',
      'امداد باطری شبانه‌روزی چابهار',
      'امداد باتری شبانه‌روزی چابهار',
      'امداد باتری چابهار',
      'امداد باطری چابهار'
    ]);
    if (oldBrands.has((state.settings.brandName || '').trim())) {
      state.settings.brandName = 'امداد باتری ایرانیان';
    }
    if (oldBrands.has((state.settings.brandShort || '').trim())) {
      state.settings.brandShort = 'امداد باتری ایرانیان';
    }
    if (state.settings.payCard && oldBrands.has((state.settings.payCard.holder || '').trim())) {
      state.settings.payCard = { ...state.settings.payCard, holder: 'امداد باتری ایرانیان' };
    }
    if (state.settings.creatorCreditEnabled === undefined) {
      state.settings.creatorCreditEnabled = true;
    }
    if (!state.settings.creatorPrefix) {
      state.settings.creatorPrefix = 'ساخته شده توسط';
    }
    if (state.settings.creatorName === undefined) {
      state.settings.creatorName = 'آقای آرمین محمدی';
    }
  }

  if (ver < 19) {
    // ارتقا به نسخه ۱۹: همگام‌سازی قطعی قیمت باتری‌ها با لیست رسمی کارپیل (اشجع) و آذر، حذف کامل قیمت قبل (oldPrice) و حذف تمام آفرها/تخفیف‌های ساختگی
    const curBats = Array.isArray(state.batteries) ? state.batteries : [];
    const hasLegacyBats = curBats.length === 0 || curBats.some((b) => !b || LEGACY_BATTERY_IDS.has(b.id)) || !curBats.some((b) => b && b.id === 'bt-azar-50');
    if (hasLegacyBats) {
      state.batteries = base.batteries.map((bb) => ({ ...bb, oldPrice: null }));
    } else {
      const baseMap = new Map(base.batteries.map((b) => [b.id, b]));
      const seenIds = new Set();
      const synced = base.batteries.map((bb) => {
        const prev = curBats.find((x) => x && x.id === bb.id);
        seenIds.add(bb.id);
        if (!prev) return { ...bb, oldPrice: null };
        const isCustomDataUrl = typeof prev.image === 'string' && prev.image.startsWith('data:');
        const officialPrice = OFFICIAL_CHART_PRICES[bb.id];
        return {
          ...bb,
          price: Number(prev.price) > 0 ? Number(prev.price) : (officialPrice || bb.price),
          oldPrice: null,
          stock: prev.stock || bb.stock,
          active: prev.active !== false,
          image: isCustomDataUrl ? prev.image : bb.image
        };
      });
      const extras = curBats
        .filter((b) => b && b.id && !LEGACY_BATTERY_IDS.has(b.id) && !baseMap.has(b.id) && !seenIds.has(b.id))
        .map((b) => ({ ...b, oldPrice: null, image: fixImgPath(b.image) }));
      state.batteries = [...synced, ...extras];
    }

    // Preserve administrator-managed offer/banner/slide content during data upgrades.
    // The sanitizers below remove obsolete discount metadata without replacing titles or images.
    if (!state.homeContent) state.homeContent = { ...base.homeContent };
    const curOffSec = state.homeContent.offers || {};
    if (
      !curOffSec.title ||
      /آفر|تخفیف/.test(String(curOffSec.title || '')) ||
      /آفر|تخفیف/.test(String(curOffSec.desc || '')) ||
      /آفر|تخفیف/.test(String(curOffSec.badge || ''))
    ) {
      state.homeContent.offers = { ...base.homeContent.offers };
    }
  }

  state.__v = 20;

  if (Array.isArray(state.batteries)) {
    state.batteries = state.batteries.map((b) => ({
      ...b,
      oldPrice: null,
      image: fixImgPath(b.image)
    }));
  }
  if (Array.isArray(state.offers)) {
    state.offers = state.offers
      .filter((o) => o && !LEGACY_OFFER_CODES.has(String(o.code || '').trim().toUpperCase()) && !/آفر ویژه/.test(String(o.title || '')) && !/آفر ویژه/.test(String(o.highlight || '')))
      .map((o) => ({
        ...o,
        image: fixImgPath(o.image),
        ribbonEnabled: o.ribbonEnabled !== false,
        highlight: /آفر|تخفیف/.test(String(o.highlight || o.badge || '')) ? '' : (o.highlight !== undefined ? o.highlight : (o.badge || '')),
        code: '',
        discountPercent: 0,
        oldPrice: null,
        newPrice: null,
        end: o.end || Date.now() + 365 * 86400000
      }));
  }
  if (Array.isArray(state.banners)) {
    state.banners = state.banners.map((bn) => ({
      ...bn,
      discount: '',
      imageDesktop: fixImgPath(bn.imageDesktop),
      imageMobile: fixImgPath(bn.imageMobile)
    }));
  }
  if (Array.isArray(state.slides)) {
    state.slides = state.slides.map((sl) => ({
      ...sl,
      image: fixImgPath(sl.image),
      showText: sl.showText !== false
    }));
  }
  if (Array.isArray(state.galleryItems)) {
    state.galleryItems = state.galleryItems.map((g) => ({ ...g, image: fixImgPath(g.image) }));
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
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const oldRaw = localStorage.getItem(legacyKey);
      if (oldRaw) {
        const oldParsed = JSON.parse(oldRaw);
        localStorage.removeItem(legacyKey);
        if (oldParsed && typeof oldParsed === 'object') {
          const upgraded = migrate(oldParsed);
          try { localStorage.setItem(KEY, JSON.stringify(upgraded)); } catch { /* ignore */ }
          return upgraded;
        }
      }
    }
  } catch (e) { /* ignore */ }
  return seed();
}

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((it) => ({ ...it, oldPrice: null, image: fixImgPath(it.image) }));
      }
    }
  } catch (e) { /* ignore */ }
  return [];
}

const REPORTS = [
  { battery: 'آذر AZAR ۶۰ آمپر', oldState: 'سلول معیوب — غیرقابل شارژ', price: 6450000, note: 'باتری تعویض؛ دینام تست شد و سالم بود.' },
  { battery: 'آذر AZAR ۵۵ آمپر', oldState: 'تخلیه کامل — نیازمند تعویض', price: 5850000, note: 'تعویض انجام شد؛ قطب‌ها سرویس شد.' },
  { battery: '—', oldState: 'باتری سالم؛ اتصالات شل', price: 250000, note: 'سرویس اتصالات و تست شارژ؛ بدون نیاز به تعویض باتری.' },
  { battery: 'کارپیل CARPILE ۷۰ آمپر', oldState: 'فرسودگی کامل — پایان عمر مفید', price: 8150000, note: 'نصب و تست دیجیتال انجام شد؛ گارانتی تحویل شد.' }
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
    if (r.manualHold || RANK[r.status] >= 2) return r;
    let r2 = { ...r };
    const t = (now - r.createdAt) / 1000;
    const adv = (st) => {
      if (RANK[r2.status] < RANK[st]) {
        r2.timeline = [...(r2.timeline || []), { status: st, at: now }];
        r2.status = st;
        r2.updatedAt = now;
        changed = true;
      }
    };
    if (t > 30 && r2.status === 'new') adv('reviewing');
    const depOk = !r2.deposit || r2.deposit.status === 'approved' || r2.deposit.status === 'waived' || r2.deposit.paid === true;
    if (t > 60 && depOk && RANK[r2.status] < 2) {
      const online = techs.filter((x) => x.online);
      if (online.length) {
        if (!r2.technicianId) r2.technicianId = pick(online).id;
        adv('assigned');
      }
    }
    return r2;
  });
  return changed ? { ...s, requests: reqs } : s;
}

function stampChangedItems(prev, next, dirtySet) {
  if (!next || next === prev) return next;
  const now = Date.now();
  let patchedNext = next;
  const keys = Object.keys(next);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k === '__rev') continue;
    if (next[k] !== (prev ? prev[k] : undefined)) {
      dirtySet.add(k);
      if (Array.isArray(next[k]) && prev && Array.isArray(prev[k])) {
        const prevById = new Map();
        prev[k].forEach((it) => { if (it && it.id) prevById.set(it.id, it); });
        let arrMutated = false;
        const stampedArr = next[k].map((it) => {
          if (!it || typeof it !== 'object' || !it.id) return it;
          const oldIt = prevById.get(it.id);
          if (!oldIt || oldIt !== it) {
            arrMutated = true;
            return { ...it, updatedAt: Math.max(now, Number(it.updatedAt || 0)) };
          }
          return it;
        });
        if (arrMutated) {
          if (patchedNext === next) patchedNext = { ...next };
          patchedNext[k] = stampedArr;
        }
      }
    }
  }
  return patchedNext;
}

export function StoreProvider({ children }) {
  const [state, setState] = useState(loadLocal());
  const [isLoaded, setIsLoaded] = useState(false);
  const [cart, setCart] = useState(loadCart);
  const [cartOpen, setCartOpen] = useState(false);

  const revRef = React.useRef(Number(state?.__rev) || 0);
  const needsPushRef = React.useRef(false);
  const forceResetRef = React.useRef(false);
  const dirtyKeysRef = React.useRef(new Set());
  const inFlightSavesRef = React.useRef(0);

  useEffect(() => {
    const handleOpenCart = () => setCartOpen(true);
    window.addEventListener('open-cart', handleOpenCart);
    return () => window.removeEventListener('open-cart', handleOpenCart);
  }, []);

  useEffect(() => {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
  }, [cart]);

  useEffect(() => {
    fetch('/api/db?t=' + Date.now(), { cache: 'no-store' })
      .then((r) => r.json())
      .then((remoteState) => {
        if (remoteState && remoteState.__v) {
          revRef.current = Number(remoteState.__rev) || 0;
          const migrated = migrate(remoteState);
          setState(migrated);
          try { localStorage.setItem(KEY, JSON.stringify(migrated)); } catch (e) {}
        } else {
          needsPushRef.current = true;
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
    setToasts((t) => [...t.slice(-2), { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  };

  useEffect(() => {
    if (!isLoaded || !needsPushRef.current) return;
    needsPushRef.current = false;
    const changedKeys = Array.from(dirtyKeysRef.current);
    dirtyKeysRef.current.clear();
    const forceReset = forceResetRef.current;
    forceResetRef.current = false;

    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) { /* ignore */ }

    const bodyPayload = {
      ...state,
      __baseRev: revRef.current,
      __changedKeys: changedKeys,
      ...(forceReset ? { __forceReset: true } : {})
    };

    inFlightSavesRef.current += 1;
    fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload)
    })
      .then(async (r) => {
        if (!r.ok && r.status === 413) {
          toast('خطا: حجم تصویر انتخاب‌شده بیش از حد مجاز است!', 'error');
          return null;
        }
        return r.json().catch(() => null);
      })
      .then((res) => {
        inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
        if (res && res.rev) {
          revRef.current = Math.max(revRef.current, Number(res.rev) || 0);
        }
        if (res && res.db && inFlightSavesRef.current === 0 && !needsPushRef.current) {
          const synced = migrate(res.db);
          try { localStorage.setItem(KEY, JSON.stringify(synced)); } catch (e) {}
          setState(synced);
        }
      })
      .catch(() => {
        inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      });
  }, [state, isLoaded]);

  /* همگام‌سازی زنده بین تب‌ها و پنل‌ها (مشتری، امدادگر، مدیر، مدیریت) */
  useEffect(() => {
    if (!isLoaded) return;
    const syncRemote = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (inFlightSavesRef.current > 0 || needsPushRef.current) return;
      fetch('/api/db?t=' + Date.now(), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((remote) => {
          if (!remote || !remote.__v) return;
          if (inFlightSavesRef.current > 0 || needsPushRef.current) return;
          const remoteRev = Number(remote.__rev) || 0;
          if (remoteRev > revRef.current) {
            revRef.current = remoteRev;
            const migrated = migrate(remote);
            try { localStorage.setItem(KEY, JSON.stringify(migrated)); } catch (e) {}
            setState(migrated);
          }
        })
        .catch(() => {});
    };
    const iv = setInterval(syncRemote, 3500);
    window.addEventListener('focus', syncRemote);
    return () => {
      clearInterval(iv);
      window.removeEventListener('focus', syncRemote);
    };
  }, [isLoaded]);

  const update = (fn) => setState((prev) => {
    const rawNext = fn(prev);
    if (!rawNext || rawNext === prev) return prev;
    if (rawNext.__forceReset) forceResetRef.current = true;
    const stamped = stampChangedItems(prev, rawNext, dirtyKeysRef.current);
    needsPushRef.current = true;
    return stamped;
  });
  const upsert = (coll, item) => update((s) => {
    const list = [...(s[coll] || [])];
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = { ...list[i], ...item, updatedAt: Date.now() };
    else list.push({ ...item, id: item.id || uid(), updatedAt: Date.now() });
    return { ...s, [coll]: list };
  });
  const remove = (coll, id) => update((s) => ({
    ...s,
    [coll]: (s[coll] || []).filter((x) => x.id !== id),
    __deleted: [...(Array.isArray(s.__deleted) ? s.__deleted.slice(-290) : []), { coll, id, at: Date.now() }]
  }));
  const patch = (coll, id, part) => update((s) => ({
    ...s, [coll]: (s[coll] || []).map((x) => (x.id === id ? { ...x, ...part, updatedAt: Date.now() } : x))
  }));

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

  const validateDiscountCode = () => {
    return { valid: false, error: 'کد تخفیفی در سامانه تعریف نشده است؛ تمامی قیمت‌ها مصوب و به همراه ارسال و نصب رایگان است.' };
  };

  const calculateInvoice = (reqCodeOrObj) => {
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
      hasApprovedDepPayment
    );
    const depositAmount = depositPaid ? Math.max(0, Number(req.deposit?.amount ?? depSetting.amount ?? 0)) : 0;
    const afterDeposit = Math.max(0, rawAmount - depositAmount);

    return {
      rawAmount,
      depositPaid,
      depositAmount,
      afterDeposit,
      couponDiscount: 0,
      appliedOffer: null,
      finalAmount: afterDeposit
    };
  };

  useEffect(() => {
    const iv = setInterval(() => {
      setState((prev) => {
        const next = simulate(prev);
        if (next !== prev) {
          dirtyKeysRef.current.add('requests');
          needsPushRef.current = true;
        }
        return next;
      });
    }, 4000);
    return () => clearInterval(iv);
  }, []);

  const value = useMemo(
    () => ({
      state, isLoaded, update, upsert, remove, patch, toast, toasts,
      validateDiscountCode, calculateInvoice,
      cart: cartItemsResolved, cartOpen, setCartOpen, addToCart, setCartQty, removeFromCart, acknowledgeCartPriceChanges, clearCart, cartCount, cartTotal
    }),
    [state, isLoaded, toasts, cartItemsResolved, cartOpen, cartCount, cartTotal]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
export { genReport };
