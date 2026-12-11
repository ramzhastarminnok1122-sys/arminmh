import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Navigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Field } from '../components/ui';
import RealChabaharMap from '../components/RealChabaharMap';
import { cn, toFa, uid, reqCode, addrError, declError, aiCheckLocation, aiCheckVehicle, BRAND_GROUPS, VEHICLE_DB, getBestTech } from '../lib/utils';
import { notifyOwner } from '../lib/notify';

const PROBLEMS = [
  { key: 'باتری خوابیده', icon: 'battery', hint: 'استارت نمی‌خورد' },
  { key: 'روشن نمی‌شود', icon: 'car', hint: 'برق ضعیف است' },
  { key: 'نیاز به تعویض باتری', icon: 'wrench', hint: 'باتری نو می‌خواهم' },
  { key: 'تست باتری و دینام', icon: 'gauge', hint: 'بررسی دیجیتال' },
  { key: 'سایر موارد برق', icon: 'info', hint: 'مورد دیگر' }
];
const STEPS = ['مشکل و خودرو', 'نقشه آنلاین و تأیید آدرس', 'بیعانه و اعزام فوری'];
const CUST_KEY = 'chb_customer';

export default function Emergency() {
  const { state, update, toast } = useStore();
  const nav = useNavigate();
  const [sp] = useSearchParams();

  const isTourMode = sp.get('tour') === '1';
  const tourStepParam = Number(sp.get('tstep') || 0);

  const [step, setStep] = useState(() => (isTourMode ? Math.min(2, Math.max(0, tourStepParam)) : 0));
  const [touched, setTouched] = useState(false);
  const [ai, setAi] = useState(null);
  const [modelOverride, setModelOverride] = useState(false);
  const [customModel, setCustomModel] = useState(false);
  const [f, setF] = useState(() => {
    let preLoc = { lat: null, lng: null, x: null, y: null, desc: '', confirmed: false };
    try {
      const saved = JSON.parse(sessionStorage.getItem('chb_prefill_loc') || 'null');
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
      problem: sp.get('problem') || (isTourMode ? 'باتری خوابیده' : ''),
      brand: isTourMode ? 'پژو' : '',
      model: isTourMode ? 'پارس' : '',
      garageId: null,
      loc: preLoc,
      decl: ''
    };
  });
  const set = (part) => setF((p) => ({ ...p, ...part }));

  useEffect(() => {
    if (isTourMode) {
      setStep(Math.min(2, Math.max(0, tourStepParam)));
    }
  }, [isTourMode, tourStepParam]);

  const rawAcct = useMemo(() => {
    try { return JSON.parse(localStorage.getItem(CUST_KEY)) || null; } catch { return null; }
  }, []);

  if (!rawAcct && !isTourMode) return <Navigate to="/auth?next=/emergency" replace />;
  const acct = rawAcct || { id: 'tour', name: 'مهمان راهنما', phone: '09150000000' };

  const myGarage = (state.garage || []).filter((g) => g.phone === acct.phone);
  const lastReq = (state.requests || []).filter((r) => r.phone === acct.phone).sort((a, b) => b.createdAt - a.createdAt)[0];

  const picked = Boolean((f.loc.lat && f.loc.lng) || (f.loc.x && f.loc.y));
  const locErr = addrError(f.loc.desc, picked);
  const declT = f.decl.trim();
  const declErrV = declT.length > 0 ? declError(declT) : null;

  const veh = useMemo(
    () => (f.brand && f.model) ? aiCheckVehicle({ brand: f.brand, model: f.model, year: '' }) : null,
    [f.brand, f.model]
  );
  const modelUnknown = veh?.modelState === 'unknown';
  const modelBad = veh?.modelState === 'bad';
  const vehOk = !!f.garageId || (!!f.brand && !!f.model && !modelBad && (!modelUnknown || modelOverride));

  const valid = useMemo(() => [
    !!f.problem && vehOk,
    !locErr && (picked || f.loc.desc.trim().length >= 10),
    !declErrV
  ], [f, locErr, declErrV, picked, vehOk]);

  const s = state.settings;
  const offline = s.status === 'offline';
  const dep = s.deposit || { amount: 0, enabled: true };

  const myReqs = (state.requests || []).filter((r) => r.phone === acct.phone);
  const activeCount = myReqs.filter((r) => r.status !== 'done').length;
  const todayCount = myReqs.filter((r) => new Date(r.createdAt).toDateString() === new Date().toDateString()).length;
  const lim = s.limits || { maxActive: 3, maxDaily: 5 };
  const limitBlocked = !isTourMode && (activeCount >= (lim.maxActive || 3) || todayCount >= (lim.maxDaily || 5));

  const next = () => { if (!valid[step]) { setTouched(true); return; } setTouched(false); setStep((x) => Math.min(2, x + 1)); };
  const back = () => { setTouched(false); setStep((x) => Math.max(0, x - 1)); };

  const likeLast = () => {
    if (!lastReq) return;
    set({
      problem: lastReq.problem || 'باتری خوابیده',
      brand: lastReq.vehicle?.brand || '', model: lastReq.vehicle?.model || '', garageId: null,
      loc: {
        lat: lastReq.location?.lat ?? null,
        lng: lastReq.location?.lng ?? null,
        x: lastReq.location?.x ?? 445,
        y: lastReq.location?.y ?? 300,
        desc: lastReq.location?.desc || ''
      },
      decl: ''
    });
    setModelOverride(true); setCustomModel(false);
    setStep(2);
    toast('درخواست قبلی آماده شد — فقط تایید کنید ⚡');
  };

  const runAi = (loc = f.loc) => {
    const result = aiCheckLocation({
      desc: loc.desc,
      point: loc.lat && loc.lng ? { lat: loc.lat, lng: loc.lng } : null
    });
    setAi({ running: false, result });
  };

  const submit = () => {
    if (!rawAcct) {
      nav('/auth?next=/emergency');
      return;
    }
    if (navigator.onLine === false) { toast('شما آفلاین هستید. لطفاً اینترنت خود را بررسی کنید.', 'error'); return; }
    if (offline) { toast('در حال حاضر امکان ثبت آنلاین نیست؛ با شماره امداد تماس بگیرید.', 'error'); return; }
    if (limitBlocked) { toast('سقف درخواست‌های شما پر است؛ برای موارد فوری تماس بگیرید.', 'error'); return; }
    if (!valid[0] || !valid[1] || !valid[2]) { setTouched(true); return; }

    const g = (state.garage || []).find((x) => x.id === f.garageId);
    const vehicle = g ? { brand: g.brand, model: g.model, year: g.year || '' } : { brand: f.brand, model: f.model, year: '' };
    const code = reqCode();
    const check = ai?.result || aiCheckLocation({
      desc: f.loc.desc,
      point: f.loc.lat && f.loc.lng ? { lat: f.loc.lat, lng: f.loc.lng } : null
    });
    const defaultTech = getBestTech(state);

    const req = {
      id: uid(), code, name: acct.name, phone: acct.phone,
      problem: f.problem, vehicle,
      location: {
        desc: f.loc.desc,
        lat: f.loc.lat || 25.2919,
        lng: f.loc.lng || 60.6430,
        x: f.loc.x || 445,
        y: f.loc.y || 300,
        note: f.note
      },
      declaration: declT,
      aiCheck: { confidence: check.confidence, area: check.area, flags: check.flags },
      vehCheck: veh ? { modelState: veh.modelState, suggestion: veh.suggestion, override: modelOverride } : null,
      deposit: dep.enabled && dep.amount > 0 ? { status: 'pending', amount: dep.amount } : { status: 'waived', amount: 0 },
      status: 'new', createdAt: Date.now(),
      timeline: [{ status: 'new', at: Date.now() }],
      technicianId: defaultTech ? defaultTech.id : 'tc1', travel: 150 + Math.floor(Math.random() * 90),
      manualHold: false, internalNotes: [], report: null, chat: []
    };

    update((st) => {
      const exists = (st.garage || []).some((x) => x.phone === acct.phone && x.brand === vehicle.brand && x.model === vehicle.model);
      const garage = exists ? st.garage : [...(st.garage || []), { id: uid(), phone: acct.phone, brand: vehicle.brand, model: vehicle.model, year: '' }];
      return { ...st, requests: [req, ...st.requests], garage };
    });

    const isDepositPending = dep.enabled && dep.amount > 0;
    if (!isDepositPending && defaultTech && defaultTech.phone) {
      fetch('/api/sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: defaultTech.phone,
          template: 'tech-alert',
          token: acct.phone,
          token2: (vehicle.brand + '-' + vehicle.model).replace(/\s+/g, '_').substring(0, 20),
          token3: code.replace(/-/g, '')
        })
      }).catch(() => {});
    }
    notifyOwner(state, {
      title: '🚨 درخواست امداد جدید — ' + code,
      body: `${acct.name} — ${acct.phone}\n${f.problem} — ${vehicle.brand} ${vehicle.model}\nموقعیت: ${req.location.desc}`
    });
    try { sessionStorage.removeItem('chb_prefill_loc'); } catch {}
    if (isDepositPending) {
      toast(`درخواست ${toFa(code)} ثبت شد — لطفاً بیعانه اعزام را تکمیل کنید`);
      nav(`/pay?req=${code}&kind=deposit`, { replace: true });
    } else {
      toast(`درخواست ${toFa(code)} ثبت شد!`);
      nav(`/track/${code}`, { replace: true });
    }
  };

  const err = (ok) => touched && !ok;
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
        {limitBlocked && (
          <div className="note-box" style={{ marginBottom: 22, justifyContent: 'center', borderColor: 'rgba(238,58,44,.5)', background: 'rgba(238,58,44,.07)', color: 'var(--red)' }}>
            <Icon name="alert" size={18} /> شما {toFa(activeCount)} درخواست فعال دارید. برای موارد فوری با شماره امداد تماس بگیرید.
          </div>
        )}

        {lastReq && step === 0 && !limitBlocked && (
          <button className="like-last" onClick={likeLast}>
            <span className="ll-ic"><Icon name="bolt" size={22} /></span>
            <span style={{ flex: 1, textAlign: 'start' }}>
              <b>مثل دفعه قبل — یک لمس!</b>
              <small>{lastReq.vehicle?.brand} {lastReq.vehicle?.model} — {lastReq.problem} — {lastReq.location?.desc?.slice(0, 38)}</small>
            </span>
            <span className="ll-go">برو به تایید <Icon name="chevron" size={16} /></span>
          </button>
        )}

        <div className="wizard">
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

                <div className="chip-row" role="radiogroup">
                  {PROBLEMS.map((p) => (
                    <button key={p.key} type="button" className={cn('chip', f.problem === p.key && 'on')} onClick={() => set({ problem: p.key })} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: '12px 16px' }}>
                      <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Icon name={p.icon} size={18} /> {p.key}</span>
                      <small style={{ fontWeight: 500, fontSize: '.76rem', opacity: 0.75 }}>{p.hint}</small>
                    </button>
                  ))}
                </div>
                {err(!f.problem) && <p className="field-error" style={{ marginTop: 14 }}><Icon name="alert" size={14} /> لطفاً نوع مشکل را انتخاب کنید.</p>}

                <div style={{ height: 1, background: 'var(--line)', margin: '20px 0' }} />
                <div className="wiz-title" style={{ marginBottom: 14 }}><span className="svc-ic"><Icon name="car" size={22} /></span><div><h2>خودروی شما چیست؟</h2><p style={{ color: 'var(--muted)', fontSize: '.9rem' }}>از گاراژ من یا فهرست دکمه‌ای انتخاب کنید</p></div></div>

                {myGarage.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <p style={{ fontWeight: 700, fontSize: '.9rem', marginBottom: 10 }}><Icon name="star" size={15} /> خودروهای ذخیره‌شده در گاراژ من:</p>
                    <div className="chip-row">
                      {myGarage.map((g) => (
                        <button key={g.id} type="button" className={cn('chip', f.garageId === g.id && 'on')} onClick={() => { set({ garageId: f.garageId === g.id ? null : g.id, brand: f.garageId === g.id ? '' : g.brand, model: f.garageId === g.id ? '' : g.model }); setModelOverride(false); }}>
                          <Icon name="car" size={16} /> {g.brand} {g.model}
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
                          <button type="button" className={cn('chip', customModel && 'on')} onClick={() => { setCustomModel(true); set({ model: '' }); }}><Icon name="edit" size={15} /> مدل دیگر</button>
                        </div>
                        {customModel && (
                          <Field label="مدل خودرو را بنویسید" className="span2" error={modelBad && 'مدل معتبر وارد کنید'}>
                            <input className={cn('input', modelBad && 'err')} value={f.model} onChange={(e) => { set({ model: e.target.value }); setModelOverride(false); }} placeholder="مثلاً: ۲۰۶ تیپ ۵" autoFocus />
                          </Field>
                        )}
                      </>
                    ) : (
                      <Field label={`مدل / نوع ${f.brand}`} error={err(!f.model) && 'مدل را بنویسید'}>
                        <input className={cn('input', err(!f.model) && 'err')} value={f.model} onChange={(e) => { set({ model: e.target.value }); setModelOverride(true); }} placeholder="مثلاً: کشنده، لنج، ژنراتور…" />
                      </Field>
                    )}
                  </div>
                )}
                {err(f.problem && !vehOk) && <p className="field-error" style={{ marginTop: 12 }}><Icon name="alert" size={14} /> لطفاً مدل خودرو را نیز مشخص کنید.</p>}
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
                    const merged = { ...f.loc, ...nextLoc };
                    set({ loc: merged });
                    runAi(merged);
                  }}
                  onConfirmed={(confirmed) => {
                    runAi({ ...f.loc, lat: confirmed.lat, lng: confirmed.lng, desc: f.loc.desc || confirmed.addr });
                  }}
                  onAddressApproved={(approved) => {
                    const merged = {
                      ...f.loc,
                      lat: approved.lat,
                      lng: approved.lng,
                      x: approved.x,
                      y: approved.y,
                      desc: approved.desc,
                      confirmed: true
                    };
                    set({ loc: merged });
                    runAi(merged);
                    toast('آدرس دقیق شما تأیید شد — انتقال به مرحله بیعانه و اعزام ✔');
                    setTouched(false);
                    setStep(2);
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
                      onChange={(e) => set({ loc: { ...f.loc, desc: e.target.value } })}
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
                  <div className="sum-row"><span>نوع مشکل</span><b>{f.problem}</b></div>
                  <div className="sum-row"><span>خودرو</span><b>{f.brand} {f.model}</b></div>
                  <div className="sum-row">
                    <span>موقعیت ثبت‌شده</span>
                    <b style={{ textAlign: 'left' }}>
                      {f.loc.desc || 'ثبت‌شده روی نقشه'}
                      {f.loc.lat && f.loc.lng ? ` (${f.loc.lat.toFixed(4)}, ${f.loc.lng.toFixed(4)})` : ''}
                    </b>
                  </div>
                  <div className="sum-row"><span>بیعانه حضور امدادگر</span><b>{dep.enabled ? `${toFa((dep.amount || 0).toLocaleString('en-US'))} تومان` : 'معاف'}</b></div>
                </div>
                <div style={{ marginTop: 14 }}>
                  <Field label="توضیح اضافه (اختیاری)" error={(touched && declErrV) && declErrV}>
                    <textarea className={cn('input', (touched && declErrV) && 'err')} rows={2} value={f.decl}
                      onChange={(e) => set({ decl: e.target.value })}
                      placeholder="اگر نکته دیگری هست بنویسید..." />
                  </Field>
                </div>
                <div className="note-box" style={{ marginTop: 12 }}>
                  <Icon name="shield" size={17} /> پس از ثبت درخواست و تایید بیعانه حضور، نزدیک‌ترین واحد سیار به موقعیت شما اعزام می‌شود.
                </div>
              </>
            )}

            <div className="wiz-nav">
              {step > 0 ? <Btn variant="ghost" icon="chevron" onClick={back}>مرحله قبل</Btn> : <span />}
              {step < 2
                ? <Btn onClick={next} iconEnd="chevron">مرحله بعد</Btn>
                : <Btn variant="red" size="lg" icon="bolt" onClick={submit} disabled={offline || limitBlocked}>{dep.enabled && dep.amount > 0 ? 'تأیید و پرداخت بیعانه اعزام' : 'تایید و اعزام امداد'}</Btn>}
            </div>
          </div>

          <p style={{ textAlign: 'center', marginTop: 18, fontSize: '.88rem', color: 'var(--muted)' }}>
            نیاز به هماهنگی تلفنی فوری دارید؟ <a href={`tel:${s.emergencyPhone.replace(/\s/g, '')}`} style={{ color: 'var(--red)', fontWeight: 800 }}>{toFa(s.emergencyPhone)}</a>
          </p>
        </div>
      </div>
    </div>
  );
}
