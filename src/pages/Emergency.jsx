import { customer } from '../lib/api';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams, useLocation, Navigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Field } from '../components/ui';
import RealChabaharMap from '../components/MapOnDemand';
import { cn, toFa, fmtToman, uid, addrError, declError, aiCheckLocation, aiCheckVehicle, detectPinAddressConflict, normPhone, BRAND_GROUPS, VEHICLE_DB, telHref } from '../lib/utils';
import { ZoneChoices, DriveEstimate, useDepositQuote } from '../components/RescueDeposit';
import { zones, zoneAt, zoneConflict } from '../../shared/dispatch.mjs';
import { persistCustomerRecord } from '../lib/customerRecords';

const PROBLEMS = [
  { key: 'باتری خوابیده', icon: 'battery', hint: 'استارت نمی‌خورد' },
  { key: 'روشن نمی‌شود', icon: 'car', hint: 'برق ضعیف است' },
  { key: 'نیاز به تعویض باتری', icon: 'wrench', hint: 'باتری نو می‌خواهم' },
  { key: 'تست باتری و دینام', icon: 'gauge', hint: 'بررسی دیجیتال' },
  { key: 'سایر موارد برق', icon: 'info', hint: 'مورد دیگر' }
];
const STEPS = ['مشکل و خودرو', 'نقشه آنلاین و تأیید آدرس', 'بیعانه و اعزام فوری'];
const DRAFT_KEY = 'chb_em_draft_v19';
const PREFILL_KEY = 'chb_prefill_loc';
const accountIdentity = () => {
  try {
    const account = customer();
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
  const { state, toast } = useStore();
  const nav = useNavigate();
  const locRoute = useLocation();
  const [sp, setSp] = useSearchParams();
  const wizardRef = useRef(null);
  const didMountRef = useRef(false);

  const isTourMode = sp.get('tour') === '1';
  const tourStepParam = Number(sp.get('tstep') || 0);
  const urlStepParam = Number(sp.get('wstep') || 0);
  const rawServiceParam = (sp.get('problem') || sp.get('service') || '').trim();

  const [step, setStepState] = useState(() => {
    if (isTourMode) return Math.min(2, Math.max(0, tourStepParam));
    if (sp.has('wstep') && Number.isFinite(urlStepParam)) return Math.min(2, Math.max(0, urlStepParam));
    return 0;
  });

  const setStep = (value) => {
    const next = typeof value === 'function' ? value(step) : value;
    if (isTourMode || next === step) return;
    const params = new URLSearchParams(sp);
    if (next === 0) params.delete('wstep');
    else params.set('wstep', String(next));
    setSp(params);
  };

  const [touched, setTouched] = useState(false);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const submitLockRef = useRef(false);
  const [ai, setAi] = useState(null);
  const [modelOverride, setModelOverride] = useState(false);
  const [customModel, setCustomModel] = useState(false);
  const activeDraftKey = draftKeyForAccount();
  const activePrefillKey = prefillKeyForAccount();
  const [f, setF] = useState(() => {
    let draft, prefill;
    if (!isTourMode) {
      try { draft = JSON.parse(sessionStorage.getItem(activeDraftKey)); } catch {}
      try { prefill = JSON.parse(sessionStorage.getItem(activePrefillKey)); } catch {}
    }
    const fromMap = prefill?.confirmed && Math.abs(Date.now() - prefill.at) < 15 * 60000
      && Number.isFinite(prefill.lat) && Number.isFinite(prefill.lng);
    return {
      problem: resolveInitialProblem(rawServiceParam) || draft?.problem || (isTourMode ? 'باتری خوابیده' : ''),
      serviceDetail: rawServiceParam || draft?.serviceDetail || '',
      brand: draft?.brand || (isTourMode ? 'پژو' : ''),
      model: draft?.model || (isTourMode ? 'پارس' : ''),
      garageId: draft?.garageId || null,
      zone: fromMap ? '' : (draft?.zone || ''),
      loc: fromMap ? prefill : draft?.loc || { lat: null, lng: null, desc: '', confirmed: false },
      note: fromMap ? '' : (draft?.note || ''),
      decl: draft?.decl || ''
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

  useEffect(() => {
    if (isTourMode || !customer()) return;
    try {
      sessionStorage.setItem(activeDraftKey, JSON.stringify(f));
      sessionStorage.removeItem(activePrefillKey);
    } catch {}
  }, [f, isTourMode, activeDraftKey, activePrefillKey]);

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

  const rawAcct = customer();

  const authNextTarget = encodeURIComponent(locRoute.pathname + (locRoute.search || ''));
  const acct = rawAcct || { id: 'tour', name: 'مهمان راهنما', phone: '09150000000' };

  const myGarage = (state.garage || []).filter((g) => g.phone === acct.phone);
  const selectedGarageCar = myGarage.find((g) => g.id === f.garageId) || null;
  const userBlocked = useMemo(
    () => !isTourMode && (state.users || []).some((u) => normPhone(u.phone) === normPhone(acct.phone) && u.blocked),
    [state.users, acct.phone, isTourMode]
  );

  const s = state.settings;
  const offline = s.status === 'offline';
  const depRequired = s.deposit.enabled;
  const hasExactCoords = Number.isFinite(f.loc.lat) && Number.isFinite(f.loc.lng) && !f.loc.approximate;
  const point = hasExactCoords ? f.loc : null;
  const manualZone = Object.hasOwn(zones, f.zone) ? f.zone : '';
  const zone = point ? zoneAt(point) : manualZone;
  const conflict = manualZone && zone !== manualZone && (zone === 'city' || manualZone === 'city') ? manualZone : '';
  const offer = useDepositQuote({ active: !!rawAcct && !isTourMode && !offline && step > 0, zone, point, settings: s });
  const review = offer.quote?.status === 'awaiting_route';
  const waived = offer.quote?.status === 'waived';
  const estimate = <DriveEstimate zone={zone} offer={offer} address={s.address} summary={step === 2}
    conflict={conflict} acceptPoint={() => { set({ zone }); setTouched(false); }} />;
  const locErr = addrError(f.loc.desc, hasExactCoords) || detectPinAddressConflict(f.loc.desc, point)
    || zoneConflict(zone, f.loc.desc) || (!zone && 'محدوده را انتخاب کنید یا پین روی نقشه بگذارید.')
    || (conflict && 'لطفاً محدوده تشخیص‌داده‌شده روی نقشه را تأیید یا نقطه را اصلاح کنید.');
  const declT = f.decl.trim();
  const declErrV = declT.length > 0 ? declError(declT) : null;

  const veh = useMemo(
    () => (f.brand && f.model) ? aiCheckVehicle({ brand: f.brand, model: f.model, year: '' }) : null,
    [f.brand, f.model]
  );
  const modelUnknown = veh?.modelState === 'unknown';
  const modelBad = veh?.modelState === 'bad';
  const vehOk = !!f.garageId || (!!f.brand && !!f.model.trim() && !modelBad && (!modelUnknown || modelOverride));

  const valid = [!!f.problem && vehOk, !locErr, !declErrV];

  const myReqs = (state.requests || []).filter((r) => normPhone(r.phone) === normPhone(acct.phone));
  const activeReqs = myReqs.filter((r) => !['done','approved','cancelled'].includes(r.status));
  const activeCount = activeReqs.length;
  const openPendingDepReq = activeReqs.find((r) => {
    const depPay = (state.payments || []).find((p) => p.kind === 'deposit' && p.refId === r.code);
    const isPaid = r.deposit?.status === 'approved' || r.deposit?.status === 'paid' || r.deposit?.status === 'waived' || r.deposit?.paid || depPay?.status === 'approved';
    return !isPaid && r.deposit?.status === 'pending';
  });
  const todayCount = myReqs.filter((r) => r.createdAt >= Date.now() - 86400000).length;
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
      return false;
    }
    if (limitBlocked) {
      toast(limitBlockMsg, 'error');
      return false;
    }
    if (!valid[step]) {
      setTouched(true);
      if (step === 0 && modelUnknown && !modelOverride && f.model.trim()) {
        toast('لطفاً تیک تأیید مدل سفارشی خودرو را فعال کنید.', 'error');
      } else if (step === 1 && locErr) {
        toast(locErr, 'error');
        if (conflict) wizardRef.current?.querySelector('.zone-conflict')?.scrollIntoView({ block: 'center' });
      }
      return false;
    }
    setTouched(false);
    setStep((x) => Math.min(2, x + 1));
    return true;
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
    if (submitLockRef.current || isTourMode || !offer.quote) return;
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
    const req = {
      id: uid(), name: acct.name, phone: acct.phone,
      problem: effectiveProblemLabel,
      serviceDetail: (f.serviceDetail || '').trim() || undefined,
      vehicle,
      zone, quoteId: offer.quote.quoteId, quotedAmount: offer.quote.amount,
      location: {
        desc: f.loc.desc.trim(),
        lat: hasExactCoords ? f.loc.lat : null,
        lng: hasExactCoords ? f.loc.lng : null,
        x: hasExactCoords ? f.loc.x : null,
        y: hasExactCoords ? f.loc.y : null,
        approximate: !hasExactCoords,
        note: (f.note || '').trim()
      },
      declaration: declT,
    };

    submitLockRef.current = true;
    setSubmittingRequest(true);
    let savedRequest;
    try {
      savedRequest = await persistCustomerRecord('request', req);
    } catch (error) {
      if (error.code === 'QUOTE_CHANGED') offer.retry();
      toast(error.message || 'سرور درخواست امداد را ثبت نکرد؛ اعزامی انجام نشده است.', 'error');
      submitLockRef.current = false;
      setSubmittingRequest(false);
      return;
    }

    const code = savedRequest.code;
    const isDepositPending = savedRequest.deposit?.status === 'pending';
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

  if (!rawAcct && !isTourMode) return <Navigate to={`/auth?next=${authNextTarget}`} replace />;
  const modelList = VEHICLE_DB[f.brand] || [];

  return (
    <div className="page">
      <div className="container">
        <div className="page-head" style={{ textAlign: 'center' }}>
          <span className="kicker">پوشش شبانه‌روزی چابهار، کنارک و مرز ریمدان</span>
          <h1>درخواست امداد فوری</h1>
          <p style={{ marginInline: 'auto' }}>محدوده و خودرو را انتخاب کنید، محل را مشخص کنید و پیش از ثبت مبلغ را ببینید.</p>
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
                <ZoneChoices selected={manualZone || zone} onSelect={zone => set({ zone })} enabled={depRequired} />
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
                      مکان خودرو را با GPS یا روی نقشه مشخص کنید. خط آبی محدوده تقریبی تعرفه شهری را نشان می‌دهد. برای یافتن نشانی و مسیر، مختصات به سرویس نقشه فرستاده می‌شود.
                    </p>
                  </div>
                </div>

                {!point && <ZoneChoices selected={manualZone} onSelect={zone => set({ zone })} enabled={depRequired} />}
                <RealChabaharMap
                  value={f.loc}
                  pricing
                  shop={s.shopLocation}
                  approveButtonLabel="تأیید آدرس و ادامه"
                  onChange={(incoming) => {
                    const hadPinnedLocation = f.loc.lat != null && f.loc.lng != null;
                    const hasNewPinnedLocation = incoming.lat != null && incoming.lng != null;
                    const locationChanged = hadPinnedLocation && (!hasNewPinnedLocation ||
                      Math.abs(Number(f.loc.lat) - Number(incoming.lat)) > 0.005 ||
                      Math.abs(Number(f.loc.lng) - Number(incoming.lng)) > 0.005);
                    const merged = { ...f.loc, ...incoming, approximate: !hasNewPinnedLocation };
                    set(locationChanged ? { loc: merged, note: '' } : { loc: merged });
                    runAi(merged);
                  }}
                  onAddressApproved={next}
                >
                  {point && estimate}
                  {point && touched && !conflict && locErr && <p className="field-error">{locErr}</p>}
                </RealChabaharMap>

                <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {!point && <Field
                    label="نشانی محل توقف خودرو بدون پین نقشه"
                    hint="محدوده را انتخاب کنید و نام خیابان، کوچه یا کیلومتر جاده را بنویسید."
                    error={(touched && locErr) && locErr}
                  >
                    <textarea
                      className={cn('input', (touched && locErr) && 'err')}
                      rows={2}
                      value={f.loc.desc}
                      onChange={(e) => {
                        const nextLoc = { ...f.loc, desc: e.target.value, confirmed: false };
                        set({ loc: nextLoc });
                        runAi(nextLoc);
                      }}
                      placeholder="چابهار، کمربندی منطقه آزاد / بلوار ملت / محور مرز ریمدان..."
                    />
                  </Field>}
                  <Field label="توضیحات تکمیلی برای امدادگر (اختیاری)">
                    <input
                      className="input"
                      value={f.note || ''}
                      onChange={(e) => set({ note: e.target.value })}
                      placeholder="مثلاً: فلاشر روشن است، روبروی پمپ بنزین..."
                    />
                  </Field>
                </div>

                {!point && zone && f.loc.desc.trim().length >= 10 && estimate}
                {ai?.result && (
                  <div className="ai-panel" style={{ marginTop: 14 }}>
                    <div className="ai-result">
                      <div className="ai-head">
                        <span className={cn('ai-verdict', ai.result.ok ? 'ok' : 'warn')}>
                          <Icon name={ai.result.ok ? 'check' : 'info'} size={16} />
                          {ai.result.ok ? 'نشانی وارد شد' : 'آدرس را کمی دقیق‌تر بنویسید'}
                        </span>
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
                      {hasExactCoords ? <bdi dir="ltr"> ({f.loc.lat.toFixed(5)}, {f.loc.lng.toFixed(5)})</bdi> : ' (نشانی متنی بدون پین نقشه)'}
                    </b>
                  </div>
                  {(f.note || '').trim() && (
                    <div className="sum-row">
                      <span>نشانه محل برای امدادگر</span>
                      <b style={{ textAlign: 'left' }}>{f.note.trim()}</b>
                    </div>
                  )}
                </div>
                {isTourMode ? <p>مبلغ بیعانه پس از انتخاب محل خودرو در اینجا نشان داده می‌شود.</p> : estimate}
                <div style={{ marginTop: 14 }}>
                  <Field label="توضیح اضافه (اختیاری)" error={(touched && declErrV) && declErrV}>
                    <textarea className={cn('input', (touched && declErrV) && 'err')} rows={2} value={f.decl}
                      onChange={(e) => set({ decl: e.target.value })}
                      placeholder="اگر نکته دیگری هست بنویسید..." />
                  </Field>
                </div>
                <div className="note-box" style={{ marginTop: 12 }}>
                  <Icon name="shield" size={17} />{' '}
                  {!offer.quote ? 'برای ثبت درخواست، ابتدا مبلغ بیعانه را بررسی کنید.'
                    : review ? 'بعد از بررسی مسیر، مبلغ را در بخش پیگیری ببینید و در صورت تأیید، پرداخت کنید.'
                    : waived ? 'برای این درخواست نیازی به پرداخت بیعانه نیست.'
                    : `بیعانه ${fmtToman(offer.quote.amount)} از فاکتور نهایی کسر می‌شود. بعد از پرداخت، حرکت امدادگر را در پیگیری بررسی کنید.`}
                </div>
              </>
            )}

            <div className="wiz-nav">
              {step > 0 ? <Btn variant="ghost" icon="chevron" onClick={back}>مرحله قبل</Btn> : <span />}
              {step < 2
                ? <Btn onClick={next} iconEnd="chevron" disabled={limitBlocked || offline}>مرحله بعد</Btn>
                : <Btn variant="red" size="lg" icon="bolt" onClick={submit}
                    disabled={offline || limitBlocked || submittingRequest || !offer.quote || !!conflict}>
                    {submittingRequest ? 'در انتظار تأیید ثبت سرور…' : review ? 'ثبت برای بررسی مسیر'
                      : waived ? 'تأیید و اعزام امداد' : 'تأیید و پرداخت بیعانه اعزام'}
                  </Btn>}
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
