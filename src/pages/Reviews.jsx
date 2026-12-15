import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Stars, Badge, Reveal, Empty, Field, PhoneInput } from '../components/ui';
import { dOnly, toFa, cn, nameError, phoneError, normPhone, checkReviewProfanity, uid } from '../lib/utils';
import { notifyOwner } from '../lib/notify';
import { persistCustomerRecord } from '../lib/customerRecords';

const AV = ['#1e6bff', '#17b26a', '#ffb800', '#8b5cf6', '#ee3a2c', '#0a94c8'];
const MY_REVIEWS_KEY = 'chb_my_review_ids';
const CUST_KEY = 'chb_customer';
const REVIEW_DRAFT_KEY = 'chb_review_draft_v1';
const scopedReviewKey = (key, account) => {
  const identity = account && (account.id || account.phone);
  return identity ? `${key}:${encodeURIComponent(String(identity))}` : `${key}:guest`;
};
const reviewDraftKey = (account) => scopedReviewKey(REVIEW_DRAFT_KEY, account);
const reviewIdsKey = (account) => scopedReviewKey(MY_REVIEWS_KEY, account);

export default function ReviewsPage() {
  const { state, update, toast } = useStore();
  const acct = (() => {
    try { return JSON.parse(localStorage.getItem(CUST_KEY)) || null; } catch { return null; }
  })();
  const draftKey = reviewDraftKey(acct);
  const myIdsStorageKey = reviewIdsKey(acct);
  const activeDraftKeyRef = useRef(draftKey);
  const skipDraftWriteRef = useRef(false);

  const [myIds, setMyIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem(myIdsStorageKey)) || []; } catch { return []; }
  });

  const [form, setForm] = useState(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) || 'null');
      if (draft && typeof draft === 'object') return { name: draft.name || acct?.name || '', phone: draft.phone || acct?.phone || '', rating: Number(draft.rating) || 5, text: draft.text || '', acceptedTerms: Boolean(draft.acceptedTerms), hp: '' };
    } catch {}
    return { name: acct?.name || '', phone: acct?.phone || '', rating: 5, text: '', acceptedTerms: false, hp: '' };
  });
  useEffect(() => {
    if (activeDraftKeyRef.current !== draftKey) {
      activeDraftKeyRef.current = draftKey;
      skipDraftWriteRef.current = true;
      let draft = null;
      try { draft = JSON.parse(sessionStorage.getItem(draftKey) || 'null'); } catch {}
      let ids = [];
      try { ids = JSON.parse(localStorage.getItem(myIdsStorageKey) || '[]') || []; } catch {}
      setMyIds(ids);
      setForm({
        name: draft?.name || acct?.name || '',
        phone: draft?.phone || acct?.phone || '',
        rating: Number(draft?.rating) || 5,
        text: draft?.text || '',
        acceptedTerms: Boolean(draft?.acceptedTerms),
        hp: ''
      });
    }
  }, [draftKey, myIdsStorageKey]);
  useEffect(() => {
    if (skipDraftWriteRef.current) {
      skipDraftWriteRef.current = false;
      return;
    }
    try { sessionStorage.setItem(draftKey, JSON.stringify({ name: form.name, phone: form.phone, rating: form.rating, text: form.text, acceptedTerms: form.acceptedTerms })); } catch {}
  }, [draftKey, form.name, form.phone, form.rating, form.text, form.acceptedTerms]);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverErr, setServerErr] = useState('');
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  const allReviews = state.reviews || [];
  const approved = allReviews.filter((r) => r.approved);
  const myPending = allReviews.filter((r) => !r.approved && myIds.includes(r.id));
  const media = state.media || [];
  const avg = approved.length
    ? (approved.reduce((a, r) => a + r.rating, 0) / approved.length).toFixed(1)
    : '۵.۰';

  const nErr = nameError(form.name);
  const pErr = phoneError(form.phone);
  const tClean = form.text.trim();
  const profanityCheck = tClean.length >= 6 ? checkReviewProfanity(`${form.name} ${tClean}`) : { clean: true };
  const tErr = tClean.length < 10
    ? 'لطفاً نظر خود را کامل‌تر بنویسید (حداقل ۱۰ کاراکتر)'
    : !profanityCheck.clean
      ? profanityCheck.error
      : null;

  const submitReview = async () => {
    setTouched(true);
    setServerErr('');

    if (form.hp) return;
    if (nErr || pErr || tErr) {
      if (!profanityCheck.clean) toast(profanityCheck.error, 'error');
      return;
    }
    if (!form.acceptedTerms) {
      setServerErr('لطفاً تیک پذیرش قوانین ثبت دیدگاه و مقررات جرایم رایانه‌ای را فعال کنید.');
      return;
    }

    setSubmitting(true);
    let ipMasked = 'ثبت‌شده';

    try {
      const res = await fetch('/api/reviews/moderate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: normPhone(form.phone),
          text: tClean
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        const msg = data.error || 'امکان ثبت این متن وجود ندارد.';
        setServerErr(msg);
        toast(msg, 'error');
        setSubmitting(false);
        return;
      }
      if (data.ipMasked) ipMasked = data.ipMasked;
    } catch {
      const msg = 'ارتباط با سرور برقرار نشد؛ دیدگاه شما ثبت نشده است. پس از اتصال دوباره تلاش کنید.';
      setServerErr(msg);
      toast(msg, 'error');
      setSubmitting(false);
      return;
    }

    const newRev = {
      id: uid(),
      name: form.name.trim().replace(/\s+/g, ' '),
      phone: normPhone(form.phone), // محرمانه — فقط قابل رویت در پنل مدیریت
      ipMasked,
      rating: Number(form.rating || 5),
      text: tClean,
      approved: false, // در انتظار تایید مدیریت
      featured: false,
      at: Date.now()
    };

    let savedReview;
    try {
      savedReview = await persistCustomerRecord('review', newRev);
    } catch (error) {
      const msg = error.message || 'سرور ثبت دیدگاه را تأیید نکرد؛ دیدگاه ذخیره نشده است.';
      setServerErr(msg);
      toast(msg, 'error');
      setSubmitting(false);
      return;
    }

    update((s) => ({
      ...s,
      reviews: [savedReview, ...(s.reviews || []).filter((x) => x.id !== savedReview.id)]
    }));

    const nextIds = [savedReview.id, ...myIds].slice(0, 20);
    setMyIds(nextIds);
    try { localStorage.setItem(myIdsStorageKey, JSON.stringify(nextIds)); } catch {}

    notifyOwner(state, {
      title: '⭐ نظر جدید در انتظار تایید',
      body: `${newRev.name} (${newRev.phone}) — امتیاز ${toFa(newRev.rating)}/۵:\n${newRev.text}`
    });

    setSubmitting(false);
    setSubmittedSuccess(true);
    setTouched(false);
    setForm((prev) => ({ ...prev, text: '' }));
    try { sessionStorage.removeItem(reviewDraftKey(acct)); } catch {}
    toast('دیدگاه شما ثبت شد و در وضعیت «در انتظار تایید» قرار گرفت. 🙏');
  };

  return (
    <div className="page">
      <div className="container">
        <div className="page-head" style={{ textAlign: 'center' }}>
          <span className="kicker">تجربه واقعی رانندگان و مشتریان</span>
          <h1>نظرات مشتریان و ثبت دیدگاه</h1>
          <p style={{ marginInline: 'auto' }}>
            میانگین امتیاز <b>{toFa(avg)} از ۵</b> بر اساس <b>{toFa(approved.length)}</b> دیدگاه تاییدشده. تجربه خود را با ما به اشتراک بگذارید!
          </p>
        </div>

        {/* جعبه ثبت نظر جدید مشتری با سپر هوشمند ضد فحاشی و تایید قوانین */}
        <div id="review-submit-box" className="wiz-card review-submit-card" style={{ maxWidth: 780, margin: '0 auto 38px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="svc-ic" style={{ margin: 0, width: 42, height: 42 }}>
                <Icon name="star" size={20} />
              </span>
              <div>
                <h2 style={{ fontSize: '1.12rem', margin: 0 }}>ثبت دیدگاه و امتیاز شما</h2>
                <small style={{ color: 'var(--muted)' }}>
                  دیدگاه شما پس از بررسی هوش مصنوعی در صف «در انتظار تایید» قرار می‌گیرد
                </small>
              </div>
            </div>
            <Badge tone="blue"><Icon name="shield" size={12} /> پایش هوشمند ضد توهین</Badge>
          </div>

          {submittedSuccess && (
            <div className="note-box" style={{ marginBottom: 16, background: 'rgba(23,178,106,.09)', borderColor: 'rgba(23,178,106,.35)', color: '#0e7a48' }}>
              <Icon name="check" size={18} />
              <span>
                سپاسگزاریم! دیدگاه شما با موفقیت ثبت شد و با وضعیت <b>«در انتظار تایید»</b> برای مدیریت ارسال گردید.
              </span>
            </div>
          )}

          <input
            type="text"
            value={form.hp}
            onChange={(e) => setForm({ ...form, hp: e.target.value })}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', width: 0, height: 0 }}
          />

          <div className="form-grid">
            <Field label="نام و نام خانوادگی (نمایش عمومی)" error={touched && nErr}>
              <input
                className={cn('input', touched && nErr && 'err')}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="مثلاً: محمد آرمین محمدی"
              />
            </Field>

            <Field label="شماره موبایل معتبر (محرمانه — نمایش داده نمی‌شود)">
              <PhoneInput
                value={form.phone}
                onChange={(v) => setForm({ ...form, phone: v })}
                placeholder="0915 123 4567"
              />
            </Field>

            <Field label="امتیاز شما به خدمات ما" className="span2">
              <div className="star-picker" role="radiogroup" aria-label="انتخاب امتیاز">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={cn('star-pick-btn', form.rating >= n && 'on')}
                    onClick={() => setForm({ ...form, rating: n })}
                  >
                    <Icon name="star" size={24} />
                  </button>
                ))}
                <b style={{ marginInlineStart: 8, color: 'var(--ink)', fontSize: '0.9rem' }}>
                  {toFa(form.rating)} از ۵ ستاره
                </b>
              </div>
            </Field>

            <Field
              label="متن تجربه و دیدگاه شما"
              className="span2"
              hint="پایش خودکار فعال است: الفاظ توهین‌آمیز (حتی با نقطه، فاصله یا حروف جایگزین) به صورت خودکار مسدود می‌شوند."
              error={touched && tErr}
            >
              <textarea
                className={cn('input', touched && tErr && 'err')}
                rows={3}
                value={form.text}
                onChange={(e) => setForm({ ...form, text: e.target.value })}
                placeholder="تجربه خود را از سرعت رسیدن امدادگر، کیفیت باتری یا نصب رایگان بنویسید..."
              />
            </Field>
          </div>

          <label className="terms-check-row">
            <input
              type="checkbox"
              checked={form.acceptedTerms}
              onChange={(e) => { setForm({ ...form, acceptedTerms: e.target.checked }); setServerErr(''); }}
            />
            <span>
              <Link to="/terms" style={{ color: 'var(--brand)', fontWeight: 800 }}>قوانین و مقررات حقوقی سامانه</Link> را مطالعه کرده‌ام و می‌دانم هرگونه توهین، افترا یا ثبت اطلاعات خلاف واقع مشمول پیگرد قانونی است.
            </span>
          </label>

          {serverErr && (
            <p className="field-error" style={{ marginTop: 10 }}>
              <Icon name="alert" size={14} /> {serverErr}
            </p>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
            <Btn variant="primary" icon="send" onClick={submitReview} disabled={submitting}>
              {submitting ? 'در حال بررسی هوشمند...' : 'ثبت دیدگاه جهت تایید'}
            </Btn>
          </div>
        </div>

        {/* نمایش دیدگاه‌های در انتظار تایید خود همین کاربر */}
        {myPending.length > 0 && (
          <div style={{ marginBottom: 28 }}>
            <h3 style={{ fontSize: '1rem', marginBottom: 12 }}>دیدگاه ثبت‌شده شما:</h3>
            <div className="cards-grid g3">
              {myPending.map((r) => (
                <div key={r.id} className="card review-card" style={{ borderStyle: 'dashed', borderColor: 'rgba(255,184,0,.6)' }}>
                  <Badge tone="amber" dot className="featured-flag">در انتظار تایید مدیریت</Badge>
                  <div className="review-head" style={{ marginTop: 18 }}>
                    <span className="avatar" style={{ background: 'var(--brand)' }}>{r.name[0]}</span>
                    <div><b>{r.name}</b><span>هم‌اکنون</span></div>
                  </div>
                  <Stars n={r.rating} />
                  <p className="review-text">{r.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* لیست نظرات تاییدشده مشتریان */}
        {approved.length === 0 ? (
          <Empty icon="star" title="هنوز نظری ثبت نشده است" />
        ) : (
          <div className="cards-grid g3" data-bg-zone="2">
            {approved.map((r, i) => (
              <Reveal key={r.id} delay={(i % 3) * 40}>
                <article className="card review-card-royal" style={{ height: '100%' }}>
                  <div className="rcr-top">
                    <div className="rcr-author">
                      <span className="rcr-avatar" style={{ '--av-c': AV[i % AV.length] }}>
                        {r.name[0]}
                        <i className="rcr-verified" title="مشتری تاییدشده">✓</i>
                      </span>
                      <div>
                        <b>{r.name}</b>
                        <small>{r.featured ? 'مشتری برگزیده مجموعه' : 'سرویس تاییدشده'}</small>
                      </div>
                    </div>
                    <span className="rcr-quote-mark" aria-hidden="true">«»</span>
                  </div>
                  <div className="rcr-rating-bar">
                    <Stars n={r.rating} size={15} />
                    <span className="rcr-date">{dOnly(r.at)}</span>
                  </div>
                  <p className="rcr-text">{r.text}</p>
                  <div className="rcr-foot">
                    {r.featured ? (
                      <Badge tone="amber"><Icon name="star" size={12} /> دیدگاه برگزیده</Badge>
                    ) : (
                      <Badge tone="green" dot>مشتری واقعی امداد باتری</Badge>
                    )}
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        )}

        {media.length > 0 && (
          <section className="section" style={{ paddingBottom: 0 }}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: 6 }}>گزارش تصویری فروشگاه و خدمات</h2>
            <p style={{ color: 'var(--muted)', marginBottom: 22 }}>تصاویر واقعی موجودی باتری‌ها و نصب تخصصی در چابهار و حومه.</p>
            <div className="media-grid">
              {media.map((m, i) => (
                <Reveal key={m.id} delay={i * 40} className="media-item">
                  {m.type === 'image' ? <img src={m.url} alt={m.title} loading="lazy" /> : <video src={m.url} controls />}
                  <span className="media-cap">{m.title}</span>
                </Reveal>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
