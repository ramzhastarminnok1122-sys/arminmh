import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams, useLocation, Navigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Field } from '../components/ui';
import RealChabaharMap from '../components/RealChabaharMap';
import { cn, toFa, uid, reqCode, addrError, declError, aiCheckLocation, aiCheckVehicle, detectPinAddressConflict, normPhone, BRAND_GROUPS, VEHICLE_DB, getBestTech, telHref } from '../lib/utils';
import { notifyOwner } from '../lib/notify';
import { persistCustomerRecord } from '../lib/customerRecords';

const PROBLEMS = [
  { key: 'باتری خوابیده', icon: 'battery', hint: 'استارت نمی‌خورد' },
  { key: 'روشن نمی‌شود', icon: 'car', hint: 'برق ضعیف است' },
  { key: 'نیاز به تعویض باتری', icon: 'wrench', hint: 'باتری نو می‌خواهم' },
  { key: 'تست باتری و دینام', icon: 'gauge', hint: 'بررسی دیجیتال' },
  { key: 'سایر موارد برق', icon: 'info', hint: 'مورد دیگر' }
];
const STEPS = ['مشکل و خودرو', 'نقشه آنلاین و تأیید آدرس', 'بیعانه و اعزام فوری'];
const CUST_KEY = 'chb_customer';
const DRAFT_KEY = 'chb_em_draft_v19';
const PREFILL_KEY = 'chb_prefill_loc';
const accountIdentity = () => {
  try {
    const account = JSON.parse(localStorage.getItem(CUST_KEY) || 'null');
    return account && (account.id || account.phone) ? String(account.id || account.phone) : '';
  } catch {
    return '';
  }
};
const scopedStorageKey = (key) => {
  const identity = accountIdentity();
  return identity ? `${key}:${encodeURIComponent(identity)}` : `${key}:guest`;
};
const draftKeyForAccount = () => scopedStorageKey(DRAFT_KEY);
const prefillKeyForAccount = () => scopedStorageKey(PREFILL_KEY);

function resolveInitialProblem(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (PROBLEMS.some((p) => p.key === s)) return s;
  if (/تعویض|نصب|خرید|سنگین|تریلی|لنج/.test(s)) return 'نیاز به تعویض باتری';
  if (/تست|دینام|بررسی|عیب/.test(s)) return 'تست باتری و دینام';
  if (/روشن|استارت/.test(s)) return 'روشن نمی‌شود';
  if (/خوابیده|امداد|باتری|کمکی/.test(s)) return 'باتری خوابیده';
  return 'سایر موارد برق';
}

export default function Emergency() {
  const { state, update, toast } = useStore();
  const nav = useNavigate();
  const locRoute = useLocation();
  const [sp, setSp] = useSearchParams();
  const wizardRef = useRef(null);
  const didMountRef = useRef(false);
  const manualAddressEditedRef = useRef(false);

  const isTourMode = sp.get('tour') === '1';
  const tourStepParam = Number(sp.get('tstep') || 0);
  const urlStepParam = Number(sp.get('wstep') || 0);
  const rawServiceParam = (sp.get('problem') || sp.get('service') || '').trim();

  const [step, setStepState] = useState(() => {
    if (isTourMode) return Math.min(2, Math.max(0, tourStepParam));
    if (sp.has('wstep') && Number.isFinite(urlStepParam)) return Math.min(2, Math.max(0, urlStepParam));
    return 0;
  });

  const setStep = (nextVal, opts = {}) => {
    setStepState((prev) => {
      const resolved = typeof nextVal === 'function' ? nextVal(prev) : nextVal;
      const clamped = Math.min(2, Math.max(0, Number(resolved) || 0));
      if (!isTourMode && clamped !== prev) {
        const nextParams = new URLSearchParams(sp);
        if (clamped === 0) nextParams.delete('wstep');
        else nextParams.set('wstep', String(clamped));
        setSp(nextParams, { replace: Boolean(opts.replace) });
      }
      return clamped;
    });
  };

  const [touched, setTouched] = useState(false);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const submitLockRef = useRef(false);
  const [ai, setAi] = useState(null);
  const [modelOverride, setModelOverride] = useState(false);
  const [customModel, setCustomModel] = useState(false);
  const [f, setF] = useState(() => {
    if (!isTourMode) {
      try {
        const savedDraft = JSON.parse(sessionStorage.getItem(draftKeyForAccount()) || 'null');
        const prefill = JSON.parse(sessionStorage.getItem(prefillKeyForAccount()) || 'null');
        const hasPrefill = prefill && prefill.lat != null && prefill.lng != null && Number.isFinite(Number(prefill.lat)) && Number.isFinite(Number(prefill.lng));
        const prefillMoved = Boolean(hasPrefill && savedDraft && savedDraft.loc && savedDraft.loc.lat != null && savedDraft.loc.lng != null && (
          Math.abs(Number(savedDraft.loc.lat) - Number(prefill.lat)) > 0.005 ||
          Math.abs(Number(savedDraft.loc.lng) - Number(prefill.lng)) > 0.005
        ));
        if (savedDraft && typeof savedDraft === 'object') {
          return {
            problem: (rawServiceParam ? resolveInitialProblem(rawServiceParam) : '') || savedDraft.problem || '',
            serviceDetail: rawServiceParam || savedDraft.serviceDetail || '',
            brand: savedDraft.brand || '',
            model: savedDraft.model || '',
            garageId: savedDraft.garageId || null,
            loc: hasPrefill ? {
              lat: Number(prefill.lat), lng: Number(prefill.lng),
              x: prefill.x || 445, y: prefill.y || 300,
              desc: prefill.desc || prefill.addr || '', confirmed: Boolean(prefill.confirmed)
            } : savedDraft.loc || { lat: null, lng: null, x: null, y: null, desc: '', confirmed: false },
            note: prefillMoved ? '' : (savedDraft.note || ''),
            decl: savedDraft.decl || ''
          };
        }
      } catch {}
    }
    let preLoc = { lat: null, lng: null, x: null, y: null, desc: '', confirmed: false };
    try {
      const saved = JSON.parse(sessionStorage.getItem(prefillKeyForAccount()) || 'null');
      if (saved && saved.lat && saved.lng) {
        preLoc = {
          lat: saved.lat,
          lng: saved.lng,
          x: saved.x || 445,
          y: saved.y || 300,
          desc: saved.desc || saved.addr || '',
          confirmed: Boolean(saved.confirmed)
        };
      }
    } catch {}
    return {
      problem: resolveInitialProblem(rawServiceParam) || (isTourMode ? 'باتری خوابیده' : ''),
      serviceDetail: rawServiceParam || '',
      brand: isTourMode ? 'پژو' : '',
      model: isTourMode ? 'پارس' : '',
      garageId: null,
      loc: preLoc,
      note: '',
      decl: ''
    };
  });
  const set = (part) => setF((p) => ({ ...p, ...part }));

  useEffect(() => {
    if (isTourMode) {
      setStepState(Math.min(2, Math.max(0, tourStepParam)));
      return;
    }
    const target = sp.has('wstep') && Number.isFinite(urlStepParam) ? Math.min(2, Math.max(0, urlStepParam)) : 0;
    setStepState(target);
  }, [isTourMode, tourStepParam, urlStepParam, sp]);

  const activeDraftKey = draftKeyForAccount();
  const activePrefillKey = prefillKeyForAccount();
  const activeScopeRef = useRef(activeDraftKey);
  const skipDraftSaveRef = useRef(false);
  useEffect(() => {
    if (activeScopeRef.current === activeDraftKey) return;
    activeScopeRef.current = activeDraftKey;
    skipDraftSaveRef.current = true;
    let savedDraft = null;
    let prefill = null;
    try { savedDraft = JSON.parse(sessionStorage.getItem(activeDraftKey) || 'null'); } catch {}
    try { prefill = JSON.parse(sessionStorage.getItem(activePrefillKey) || 'null'); } catch {}
    setF({
      problem: rawServiceParam ? resolveInitialProblem(rawServiceParam) : (savedDraft?.problem || ''),
      serviceDetail: rawServiceParam || savedDraft?.serviceDetail || '',
      brand: savedDraft?.brand || '',
      model: savedDraft?.model || '',
      garageId: savedDraft?.garageId || null,
      loc: prefill ? { ...prefill, confirmed: Boolean(prefill.confirmed) } : (savedDraft?.loc || { lat: null, lng: null, x: null, y: null, desc: '', confirmed: false }),
      note: savedDraft?.note || '',
      decl: savedDraft?.decl || ''
    });
  }, [activeDraftKey, activePrefillKey, rawServiceParam]);

  useEffect(() => {
    if (isTourMode) return;
    if (skipDraftSaveRef.current) {
      skipDraftSaveRef.current = false;
      return;
    }
    try { sessionStorage.setItem(activeDraftKey, JSON.stringify(f)); } catch {}
  }, [f, isTourMode, activeDraftKey]);

  useEffect(() => {
    if (!rawServiceParam) return;
    const mapped = resolveInitialProblem(rawServiceParam);
    setF((prev) => ({
      ...prev,
      problem: prev.problem || mapped || '',
      serviceDetail: rawServiceParam
    }));
  }, [rawServiceParam]);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (wizardRef.current) {
      const y = wizardRef.current.getBoundingClientRect().top + window.scrollY - 84;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [step]);

  const rawAcct = useMemo(() => {
    try { return JSON.parse(localStorage.getItem(CUST_KEY)) || null; } catch { return null; }
  }, []);

  const authNextTarget = encodeURIComponent(locRoute.pathname + (locRoute.search || ''));
  if (!rawAcct && !isTourMode) return <Navigate to={`/auth?next=${authNextTarget}`} replace />;
  const acct = rawAcct || { id: 'tour', name: 'مهمان راهنما', phone: '09150000000' };

  const myGarage = (state.garage || []).filter((g) => g.phone === acct.phone);
  const selectedGarageCar = myGarage.find((g) => g.id === f.garageId) || null;
  const userBlocked = useMemo(
    () => !isTourMode && (state.users || []).some((u) => normPhone(u.phone) === normPhone(acct.phone) && u.blocked),
    [state.users, acct.phone, isTourMode]
  );

  const hasExactCoords = Boolean(f.loc.lat != null && f.loc.lng != null && Number(f.loc.lat) > 10);
  const picked = Boolean(hasExactCoords || (f.loc.x != null && f.loc.y != null && Number(f.loc.x) > 0 && Number(f.loc.y) > 0));
  const pinConflictErr = hasExactCoords ? detectPinAddressConflict(f.loc.desc, { lat: f.loc.lat, lng: f.loc.lng }) : null;
  const locErr = addrError(f.loc.desc, picked) || pinConflictErr;
  const declT = f.decl.trim();
  const declErrV = declT.length > 0 ? declError(declT) : null;

  const veh = useMemo(
    () => (f.brand && f.model) ? aiCheckVehicle({ brand: f.brand, model: f.model, year: '' }) : null,
    [f.brand, f.model]
  );
  const modelUnknown = veh?.modelState === 'unknown';
  const modelBad = veh?.modelState === 'bad';
  const vehOk = !!f.garageId || (!!f.brand && !!f.model.trim() && !modelBad && (!modelUnknown || modelOverride));

  const valid = useMemo(() => [
    !!f.problem && vehOk,
    !locErr && (picked || f.loc.desc.trim().length >= 10),
    !declErrV
  ], [f.problem, f.loc.desc, locErr, declErrV, picked, vehOk]);

  const s = state.settings;
  const offline = s.status === 'offline';
  const dep = s.deposit || { amount: 0, enabled: true };
  const depRequired = Boolean(dep.enabled && Number(dep.amount) > 0);

  const myReqs = (state.requests || []).filter((r) => normPhone(r.phone) === normPhone(acct.phone));
  const activeReqs = myReqs.filter((r) => r.status !== 'done');
  const activeCount = activeReqs.length;
  const openPendingDepReq = activeReqs.find((r) => {
    const depPay = (state.payments || []).find((p) => p.kind === 'deposit' && p.refId === r.code);
    const isPaid = r.deposit?.status === 'approved' || r.deposit?.status === 'paid' || r.deposit?.status === 'waived' || r.deposit?.paid || depPay?.status === 'approved';
    return !isPaid && r.deposit?.status === 'pending';
  });
  const todayCount = myReqs.filter((r) => new Date(r.createdAt).toDateString() === new Date().toDateString()).length;
  const lim = s.limits || { maxActive: 3, maxDaily: 5 };
  const activeLimitHit = !isTourMode && activeCount >= (lim.maxActive || 3);
  const dailyLimitHit = !isTourMode && todayCount >= (lim.maxDaily || 5);
  const limitBlocked = activeLimitHit || dailyLimitHit || userBlocked;
  const limitBlockMsg = userBlocked
    ? 'حساب کاربری شما مسدود شده است. برای بررسی با پشتیبانی تماس بگیرید.'
    : activeLimitHit
      ? `شما هم‌اکنون ${toFa(activeCount)} درخواست فعال دارید (سقف هم‌زمان: ${toFa(lim.maxActive || 3)} مورد). برای پیگیری یا موارد فوری تماس بگیرید.`
      : `سقف درخواست‌های روزانه شما (${toFa(lim.maxDaily || 5)} مورد در روز) تکمیل شده است. برای موارد اضطراری مستقیماً تماس بگیرید.`;

  const next = () => {
    if (offline) {
      toast('در حال حاضر پذیرش آنلاین متوقف است؛ لطفاً پیش از تکمیل فرم با شماره امداد تماس بگیرید.', 'error');
      return;
    }
    if (limitBlocked) {
      toast(limitBlockMsg, 'error');
      return;
    }
    if (!valid[step]) {
      setTouched(true);
      if (step === 0 && modelUnknown && !modelOverride && f.model.trim()) {
        toast('لطفاً تیک تأیید مدل سفارشی خودرو را فعال کنید.', 'error');
      } else if (step === 1 && locErr) {
        toast(locErr, 'error');
      }
      return;
    }
    setTouched(false);
    setStep((x) => Math.min(2, x + 1));
  };
  const back = () => { setTouched(false); setStep((x) => Math.max(0, x - 1)); };

  const runAi = (loc = f.loc) => {
    const result = aiCheckLocation({
      desc: loc.desc,
      point: loc.lat != null && loc.lng != null ? { lat: loc.lat, lng: loc.lng } : null
    });
    setAi({ running: false, result });
  };

  const effectiveProblemLabel = useMemo(() => {
    const base = f.problem || '';
    const extra = (f.serviceDetail || '').trim();
    if (extra && extra !== base && !base.includes(extra)) {
      return `${base} (${extra})`;
    }
    return base;
  }, [f.problem, f.serviceDetail]);

  const submit = async () => {
    if (submitLockRef.current) return;
    if (!rawAcct) {
      nav(`/auth?next=${authNextTarget}`);
      return;
    }
    if (navigator.onLine === false) { toast('شما آفلاین هستید. لطفاً اینترنت خود را بررسی کنید.', 'error'); return; }
    if (offline) { toast('در حال حاضر امکان ثبت آنلاین نیست؛ با شماره امداد تماس بگیرید.', 'error'); return; }
    if (limitBlocked) { toast(limitBlockMsg, 'error'); return; }
    if (!valid[0]) {
      setStep(0);
      setTouched(true);
      toast('لطفاً نوع مشکل و مشخصات خودرو را تکمیل کنید.', 'error');
      return;
    }
    if (!valid[1]) {
      setStep(1);
      setTouched(true);
      toast(locErr || 'لطفاً نشانی محل توقف خودرو را کامل‌تر بنویسید.', 'error');
      return;
    }
    if (!valid[2]) {
      setTouched(true);
      toast(declErrV || 'لطفاً متن توضیحات را بررسی کنید.', 'error');
      return;
    }

    const g = (state.garage || []).find((x) => x.id === f.garageId);
    const vehicle = g ? { brand: g.brand, model: g.model, year: g.year || '' } : { brand: f.brand, model: f.model.trim(), year: '' };
    const code = reqCode();
    const check = ai?.result || aiCheckLocation({
      desc: f.loc.desc,
      point: hasExactCoords ? { lat: f.loc.lat, lng: f.loc.lng } : null
    });
    const defaultTech = getBestTech(state);
    const nowTs = Date.now();

    const req = {
      id: uid(), code, name: acct.name, phone: acct.phone,
      problem: effectiveProblemLabel,
      serviceDetail: (f.serviceDetail || '').trim() || undefined,
      vehicle,
      location: {
        desc: f.loc.desc.trim(),
        lat: hasExactCoords ? f.loc.lat : null,
        lng: hasExactCoords ? f.loc.lng : null,
        x: picked ? (f.loc.x || 445) : null,
        y: picked ? (f.loc.y || 300) : null,
        approximate: !hasExactCoords,
        note: (f.note || '').trim()
      },
      declaration: declT,
      aiCheck: { confidence: check.confidence, area: check.area, flags: check.flags },
      vehCheck: veh ? { modelState: veh.modelState, suggestion: veh.suggestion, override: modelOverride } : null,
      deposit: depRequired ? { status: 'pending', amount: dep.amount } : { status: 'waived', amount: 0 },
      status: 'new',
      createdAt: nowTs,
      updatedAt: nowTs,
      timeline: [{ status: 'new', at: nowTs }],
      technicianId: defaultTech ? defaultTech.id : null,
      travel: 150 + Math.floor(Math.random() * 90),
      manualHold: false, internalNotes: [], report: null, chat: []
    };

    submitLockRef.current = true;
    setSubmittingRequest(true);
    let savedRequest;
    try {
      savedRequest = await persistCustomerRecord('request', req);
    } catch (error) {
      toast(error.message || 'سرور درخواست امداد را ثبت نکرد؛ اعزامی انجام نشده است.', 'error');
      submitLockRef.current = false;
      setSubmittingRequest(false);
      return;
    }

    update((st) => {
      const exists = (st.garage || []).some((x) => x.phone === acct.phone && x.brand === vehicle.brand && x.model === vehicle.model);
      const garage = exists ? st.garage : [...(st.garage || []), { id: uid(), phone: acct.phone, brand: vehicle.brand, model: vehicle.model, year: '' }];
      return { ...st, requests: [savedRequest, ...(st.requests || []).filter((x) => x.id !== savedRequest.id)], garage };
    });

    const isDepositPending = savedRequest.deposit && savedRequest.deposit.status === 'pending';
    const assignedTech = (state.technicians || []).find((x) => x.id === savedRequest.technicianId);
    if (!isDepositPending && assignedTech && assignedTech.phone) {
      fetch('/api/sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: assignedTech.phone,
          template: 'tech-alert',
          token: acct.phone,
          token2: (vehicle.brand + '-' + vehicle.model).replace(/\s+/g, '_').substring(0, 20),
          token3: code.replace(/-/g, '')
        })
      }).catch(() => {});
    }
    notifyOwner(state, {
      title: '🚨 درخواست امداد جدید — ' + code,
      body: `${acct.name} — ${acct.phone}\n${effectiveProblemLabel} — ${vehicle.brand} ${vehicle.model}\nموقعیت: ${savedRequest.location.desc}${savedRequest.location.note ? ` (${savedRequest.location.note})` : ''}`
    });
    try {
      sessionStorage.removeItem(prefillKeyForAccount());
      sessionStorage.removeItem(draftKeyForAccount());
    } catch {}
    if (isDepositPending) {
      toast(`ثبت درخواست ${toFa(code)} توسط سرور تأیید شد — برای اعزام بیعانه را پرداخت کنید`);
      nav(`/pay?req=${code}&kind=deposit`, { replace: true });
    } else {
      toast(`ثبت درخواست ${toFa(code)} توسط سرور تأیید شد.`);
      nav(`/track/${code}`, { replace: true });
    }
    submitLockRef.current = false;
    setSubmittingRequest(false);
  };

  const modelList = VEHICLE_DB[f.brand] || [];

  return (
    <div className="page">
      <div className="container">
        <div className="page-head" style={{ textAlign: 'center' }}>
          <span className="kicker">پوشش شبانه‌روزی چابهار، کنارک و مرز ریمدان</span>
          <h1>درخواست امداد فوری</h1>
          <p style={{ marginInline: 'auto' }}>سه مرحله ساده: انتخاب مشکل و خودرو، ثبت نقطه روی نقشه واقعی، تایید نهایی.</p>
        </div>

        {s.status !== 'active' && (
          <div className="note-box" style={{ marginBottom: 22, justifyContent: 'center' }}>
            <Icon name="alert" size={18} /> {s.statusMessage} — برای هماهنگی: <b style={{ direction: 'ltr' }}>{toFa(s.emergencyPhone)}</b>
          </div>
        )}
        {openPendingDepReq && !limitBlocked && (
          <div className="note-box" style={{ marginBottom: 22, justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, borderColor: 'rgba(255,184,0,.55)', background: 'rgba(255,184,0,.1)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon name="shield" size={18} />
              <span>پرونده باز با کد <b dir="ltr">{openPendingDepReq.code}</b> منتظر تکمیل بیعانه اعزام است.</span>
            </span>
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Btn to={`/pay?req=${openPendingDepReq.code}&kind=deposit`} variant="yellow" size="sm" icon="card">پرداخت بیعانه پرونده فعال</Btn>
              <Btn to={`/track/${openPendingDepReq.code}`} variant="ghost" size="sm">مشاهده وضعیت</Btn>
            </span>
          </div>
        )}
        {limitBlocked && (
          <div className="note-box" style={{ marginBottom: 22, justifyContent: 'center', borderColor: 'rgba(238,58,44,.5)', background: 'rgba(238,58,44,.07)', color: 'var(--red)' }}>
            <Icon name="alert" size={18} /> {limitBlockMsg}
          </div>
        )}

        <div className="wizard" ref={wizardRef}>
          <div className="progress-steps" aria-label="مراحل درخواست">
            {STEPS.map((label, i) => (
              <div key={label} className={cn('pstep', i === step && 'active', i < step && 'done')}>
                <span className="pstep-dot">{i < step ? <Icon name="check" size={15} /> : toFa(i + 1)}</span>
                <span>{label}</span>
              </div>
            ))}
          </div>

          <div className="wiz-card">
            {/* ===== مرحله ۰: مشکل + خودرو ===== */}
            {step === 0 && (
              <>
                <div className="wiz-title"><span className="svc-ic"><Icon name="alert" size={22} /></span><div><h2>چه اتفاقی افتاده؟</h2><p style={{ color: 'var(--muted)', fontSize: '.9rem' }}>نوع مشکل و خودرو را انتخاب کنید</p></div></div>

                {f.serviceDetail && f.serviceDetail !== f.problem && (
                  <div className="note-box" style={{ marginBottom: 14, justifyContent: 'space-between', gap: 8 }}>
                    <span><Icon name="check" size={16} /> خدمت انتخابی شما: <b>{f.serviceDetail}</b></span>
                    <button type="button" className="btn-link" onClick={() => set({ serviceDetail: '' })} style={{ fontSize: '.8rem' }}>حذف عنوان خدمت</button>
                  </div>
                )}

                <div className="chip-row" role="radiogroup">
                  {PROBLEMS.map((p) => (
                    <button key={p.key} type="button" className={cn('chip', f.problem === p.key && 'on')} onClick={() => set({ problem: p.key })} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: '12px 16px' }}>
                      <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Icon name={p.icon} size={18} /> {p.key}</span>
                      <small style={{ fontWeight: 500, fontSize: '.76rem', opacity: 0.75 }}>{p.hint}</small>
                    </button>
                  ))}
                </div>
                {touched && !f.problem && <p className="field-error" style={{ marginTop: 14 }}><Icon name="alert" size={14} /> لطفاً نوع مشکل را انتخاب کنید.</p>}

                <div style={{ height: 1, background: 'var(--line)', margin: '20px 0' }} />
                <div className="wiz-title" style={{ marginBottom: 14 }}><span className="svc-ic"><Icon name="car" size={22} /></span><div><h2>خودروی شما چیست؟</h2><p style={{ color: 'var(--muted)', fontSize: '.9rem' }}>از گاراژ من یا فهرست دکمه‌ای انتخاب کنید</p></div></div>

                {myGarage.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <p style={{ fontWeight: 700, fontSize: '.9rem', marginBottom: 10 }}><Icon name="star" size={15} /> خودروهای ذخیره‌شده در گاراژ من:</p>
                    <div className="chip-row">
                      {myGarage.map((g) => (
                        <button key={g.id} type="button" className={cn('chip', f.garageId === g.id && 'on')} onClick={() => { set({ garageId: f.garageId === g.id ? null : g.id, brand: f.garageId === g.id ? '' : g.brand, model: f.garageId === g.id ? '' : g.model }); setModelOverride(false); }}>
                          <Icon name="car" size={16} /> {g.brand} {g.model}{g.year ? ` (${toFa(g.year)})` : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {BRAND_GROUPS.map((grp) => (
                  <div key={grp.label} style={{ marginBottom: 14 }}>
                    <p style={{ fontWeight: 700, fontSize: '.84rem', color: 'var(--muted)', marginBottom: 8 }}>{grp.label}:</p>
                    <div className="chip-row">
                      {grp.items.map((b) => (
                        <button key={b} type="button" className={cn('chip', f.brand === b && !f.garageId && 'on')} onClick={() => { set({ brand: b, model: '', garageId: null }); setModelOverride(false); setCustomModel(false); }}>{b}</button>
                      ))}
                    </div>
                  </div>
                ))}

                {f.brand && !f.garageId && (
                  <div style={{ marginTop: 6 }}>
                    <p style={{ fontWeight: 700, fontSize: '.9rem', marginBottom: 10 }}><Icon name="chevron" size={15} /> مدل {f.brand}:</p>
                    {modelList.length > 0 ? (
                      <>
                        <div className="chip-row">
                          {modelList.map((mm) => (
                            <button key={mm} type="button" className={cn('chip', f.model === mm && !customModel && 'on')} onClick={() => { set({ model: mm }); setModelOverride(false); setCustomModel(false); }}>{mm}</button>
                          ))}
                          <button type="button" className={cn('chip', customModel && 'on')} onClick={() => { setCustomModel(true); set({ model: '' }); setModelOverride(false); }}><Icon name="edit" size={15} /> مدل دیگر</button>
                        </div>
                        {customModel && (
                          <div style={{ marginTop: 10 }}>
                            <Field label="مدل خودرو را بنویسید" className="span2" error={modelBad && 'مدل معتبر وارد کنید'}>
                              <input className={cn('input', modelBad && 'err')} value={f.model} onChange={(e) => { set({ model: e.target.value }); setModelOverride(false); }} placeholder="مثلاً: ۲۰۶ تیپ ۵" autoFocus />
                            </Field>
                            {modelUnknown && !modelBad && f.model.trim() && (
                              <label
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 8,
                                  marginTop: 10,
                                  padding: '8px 12px',
                                  borderRadius: 10,
                                  background: 'var(--brand-soft)',
                                  color: 'var(--brand)',
                                  fontWeight: 700,
                                  fontSize: '.86rem',
                                  cursor: 'pointer'
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={modelOverride}
                                  onChange={(e) => setModelOverride(e.target.checked)}
                                />
                                <span>تأیید می‌کنم مدل خودرو «{f.model.trim()}» صحیح است</span>
                              </label>
                            )}
                          </div>
                        )}
                      </>
                    ) : (
                      <Field label={`مدل / نوع ${f.brand}`} error={touched && !f.model.trim() && 'مدل را بنویسید'}>
                        <input className={cn('input', touched && !f.model.trim() && 'err')} value={f.model} onChange={(e) => { set({ model: e.target.value }); setModelOverride(true); }} placeholder="مثلاً: کشنده، لنج، ژنراتور…" />
                      </Field>
                    )}
                  </div>
                )}
                {touched && !vehOk && (
                  <p className="field-error" style={{ marginTop: 12 }}>
                    <Icon name="alert" size={14} />{' '}
                    {modelUnknown && !modelOverride && f.model.trim()
                      ? 'لطفاً تیک تأیید مدل سفارشی خودرو را در بالا فعال کنید.'
                      : 'لطفاً برند و مدل خودرو را نیز مشخص کنید.'}
                  </p>
                )}
              </>
            )}

            {/* ===== مرحله ۱: نقشه واقعی چابهار تا مرز ریمدان + موقعیت‌یاب ۲ مرحله‌ای ===== */}
            {step === 1 && (
              <>
                <div className="wiz-title">
                  <span className="svc-ic"><Icon name="pin" size={22} /></span>
                  <div>
                    <h2>کجا هستید؟ (چابهار تا مرز ریمدان)</h2>
                    <p style={{ color: 'var(--muted)', fontSize: '.9rem' }}>
                      موقعیت خود را خودکار با GPS تشخیص دهید و یا روی نقشه واقعی زیر لمس کنید
                    </p>
                  </div>
                </div>

                <RealChabaharMap
                  value={f.loc}
                  approveButtonLabel="بله، همین آدرس مورد تأیید است — ادامه به مرحله بیعانه"
                  onChange={(nextLoc) => {
                    const incoming = { ...nextLoc };
                    const reverseGeocoded = incoming.reverseGeocoded === true;
                    delete incoming.reverseGeocoded;
                    if (reverseGeocoded && manualAddressEditedRef.current) {
                      delete incoming.desc;
                      delete incoming.address;
                    } else if (!reverseGeocoded) {
                      manualAddressEditedRef.current = false;
                    }
                    const hadPinnedLocation = f.loc.lat != null && f.loc.lng != null;
                    const hasNewPinnedLocation = incoming.lat != null && incoming.lng != null;
                    const locationChanged = hadPinnedLocation && (!hasNewPinnedLocation ||
                      Math.abs(Number(f.loc.lat) - Number(incoming.lat)) > 0.005 ||
                      Math.abs(Number(f.loc.lng) - Number(incoming.lng)) > 0.005);
                    const merged = { ...f.loc, ...incoming };
                    set(locationChanged ? { loc: merged, note: '' } : { loc: merged });
                    runAi(merged);
                  }}
                  onConfirmed={(confirmed) => {
                    runAi({ ...f.loc, lat: confirmed.lat, lng: confirmed.lng, desc: f.loc.desc || confirmed.addr });
                  }}
                  onAddressApproved={(approved) => {
                    const finalDesc = (approved.desc || '').trim();
                    const checkErr = addrError(finalDesc, true) || detectPinAddressConflict(finalDesc, { lat: approved.lat, lng: approved.lng });
                    const merged = {
                      ...f.loc,
                      lat: approved.lat,
                      lng: approved.lng,
                      x: approved.x,
                      y: approved.y,
                      desc: finalDesc,
                      confirmed: !checkErr
                    };
                    set({ loc: merged });
                    runAi(merged);
                    if (checkErr) {
                      setTouched(true);
                      toast(checkErr, 'error');
                      return false;
                    }
                    toast('آدرس دقیق شما تأیید شد — انتقال به مرحله بیعانه و اعزام ✔');
                    setTouched(false);
                    setStep(2);
                    return true;
                  }}
                />

                <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <Field
                    label="آدرس دقیق و نشانی محل توقف خودرو"
                    hint="آدرس تشخیص‌داده‌شده را در صورت نیاز تکمیل کنید (مثلاً نام کوچه، مغازه یا کیلومتر جاده)"
                    error={(touched && locErr) && locErr}
                  >
                    <textarea
                      className={cn('input', (touched && locErr) && 'err')}
                      rows={2}
                      value={f.loc.desc}
                      onChange={(e) => {
                        manualAddressEditedRef.current = true;
                        const nextLoc = { ...f.loc, desc: e.target.value };
                        set({ loc: nextLoc });
                        runAi(nextLoc);
                      }}
                      placeholder="چابهار، کمربندی منطقه آزاد / بلوار ملت / محور مرز ریمدان..."
                    />
                  </Field>
                  <Field label="توضیحات تکمیلی برای امدادگر (اختیاری)">
                    <input
                      className="input"
                      value={f.note || ''}
                      onChange={(e) => set({ note: e.target.value })}
                      placeholder="مثلاً: فلاشر روشن است، روبروی پمپ بنزین..."
                    />
                  </Field>
                </div>

                {ai?.result && (
                  <div className="ai-panel" style={{ marginTop: 14 }}>
                    <div className="ai-result">
                      <div className="ai-head">
                        <span className={cn('ai-verdict', ai.result.ok ? 'ok' : 'warn')}>
                          <Icon name={ai.result.ok ? 'check' : 'info'} size={16} />
                          {ai.result.ok ? 'موقعیت آماده اعزام است' : 'آدرس را کمی دقیق‌تر بنویسید'}
                        </span>
                        {ai.result.area && <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--brand)' }}>📍 {ai.result.area}</span>}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ===== مرحله ۲: تایید نهایی ===== */}
            {step === 2 && (
              <>
                <div className="wiz-title"><span className="svc-ic" style={{ background: 'linear-gradient(140deg,#2a0d0a,#571a14)', color: '#ff8d84' }}><Icon name="bolt" size={22} /></span><div><h2>تایید و اعزام واحد سیار</h2><p style={{ color: 'var(--muted)', fontSize: '.9rem' }}>مشخصات را بررسی و تایید کنید</p></div></div>
                <div className="summary-box">
                  <div className="sum-row"><span>درخواست‌دهنده</span><b>{acct.name} — {toFa(acct.phone)} ✔</b></div>
                  <div className="sum-row"><span>نوع مشکل / خدمت</span><b>{effectiveProblemLabel}</b></div>
                  <div className="sum-row"><span>خودرو</span><b>{f.brand} {f.model}{selectedGarageCar?.year ? ` — سال ${toFa(selectedGarageCar.year)}` : ''}</b></div>
                  <div className="sum-row">
                    <span>موقعیت ثبت‌شده</span>
                    <b style={{ textAlign: 'left' }}>
                      {f.loc.desc || 'ثبت‌شده روی نقشه'}
                      {hasExactCoords ? ` (${Number(f.loc.lat).toFixed(4)}, ${Number(f.loc.lng).toFixed(4)})` : ' (نشانی متنی بدون پین نقشه)'}
                    </b>
                  </div>
                  {(f.note || '').trim() && (
                    <div className="sum-row">
                      <span>نشانه محل برای امدادگر</span>
                      <b style={{ textAlign: 'left' }}>{f.note.trim()}</b>
                    </div>
                  )}
                  <div className="sum-row"><span>بیعانه حضور امدادگر</span><b>{depRequired ? `${toFa((dep.amount || 0).toLocaleString('en-US'))} تومان` : 'معاف (بدون نیاز به بیعانه)'}</b></div>
                </div>
                <div style={{ marginTop: 14 }}>
                  <Field label="توضیح اضافه (اختیاری)" error={(touched && declErrV) && declErrV}>
                    <textarea className={cn('input', (touched && declErrV) && 'err')} rows={2} value={f.decl}
                      onChange={(e) => set({ decl: e.target.value })}
                      placeholder="اگر نکته دیگری هست بنویسید..." />
                  </Field>
                </div>
                <div className="note-box" style={{ marginTop: 12 }}>
                  <Icon name="shield" size={17} />{' '}
                  {depRequired
                    ? 'پس از ثبت درخواست و تأیید بیعانه حضور، نزدیک‌ترین واحد سیار به موقعیت شما اعزام می‌شود.'
                    : 'پس از ثبت درخواست، بدون نیاز به بیعانه نزدیک‌ترین واحد سیار مستقیماً به موقعیت شما اعزام می‌شود.'}
                </div>
              </>
            )}

            <div className="wiz-nav">
              {step > 0 ? <Btn variant="ghost" icon="chevron" onClick={back}>مرحله قبل</Btn> : <span />}
              {step < 2
                ? <Btn onClick={next} iconEnd="chevron" disabled={limitBlocked || offline}>مرحله بعد</Btn>
                : <Btn variant="red" size="lg" icon="bolt" onClick={submit} disabled={offline || limitBlocked || submittingRequest}>{submittingRequest ? 'در انتظار تأیید ثبت سرور…' : (depRequired ? 'تأیید و پرداخت بیعانه اعزام' : 'تایید و اعزام امداد')}</Btn>}
            </div>
          </div>

          <p style={{ textAlign: 'center', marginTop: 18, fontSize: '.88rem', color: 'var(--muted)' }}>
            نیاز به هماهنگی تلفنی فوری دارید؟ <a href={telHref(s.emergencyPhone)} style={{ color: 'var(--red)', fontWeight: 800 }}>{toFa(s.emergencyPhone)}</a>
          </p>
        </div>
      </div>
    </div>
  );
}
