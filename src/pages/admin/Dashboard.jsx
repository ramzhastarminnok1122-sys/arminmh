import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore, RANK } from '../../lib/store';
import { Icon, StatusBadge, Modal, Btn, Badge, Empty } from '../../components/ui';
import { toFa, dt, dOnly, isToday, dayLabel, telHref } from '../../lib/utils';

export default function Dashboard() {
  const { state, act } = useStore();
  const nav = useNavigate();
  const [msgsModal, setMsgsModal] = useState(false);
  const reqs = state.requests || [];
  const techs = state.technicians || [];
  const msgs = state.messages || [];
  const unreadMsgs = msgs.filter((m) => !m.read);

  const markMsgRead = id => act('markRead', { id });
  const markAllMsgsRead = () => act('markRead', {}, 'پیام‌ها خوانده شدند.');

  const today = reqs.filter((r) => isToday(r.createdAt)).length;
  const active = reqs.filter((r) => RANK[r.status] < 5).length;
  const pendingPays = state.pending.length;
  const followUp = r => !r.legacyCheck && !r.report && !r.deliveredAt && (r.code ? r.deposit?.paid : r.paid) &&
    (!r.technicianId || r.linkInfo?.sms === 'unknown' || r.reply?.sms === 'unknown' || r.linkInfo?.expiresAt <= Date.now());
  const attention = reqs.filter(followUp);
  const waitingOrders = state.orders.filter(followUp);
  const online = techs.filter((t) => t.online).length;
  const customersCount = (state.users || []).length;

  const week = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const ts = Date.now() - i * 86400000;
      days.push({
        label: dayLabel(ts),
        n: reqs.filter((r) => dOnly(r.createdAt) === dOnly(ts)).length,
        today: i === 0
      });
    }
    return days;
  }, [reqs]);
  const max = Math.max(3, ...week.map((d) => d.n));

  const quick = [
    { to: '/admin/offers?new=1', label: 'مزیت خرید جدید', icon: 'shield', bg: 'var(--brand-soft)', c: 'var(--brand)' },
    { to: '/admin/banners?new=1', label: 'بنر جدید', icon: 'image', bg: 'var(--yellow-soft)', c: '#9a6b00' },
    { to: '/admin/pricing?new=1', label: 'افزودن باتری', icon: 'battery', bg: 'rgba(23,178,106,.12)', c: 'var(--green)' },
    { to: '/admin/technicians?new=1', label: 'افزودن امدادگر', icon: 'users', bg: 'rgba(139,92,246,.12)', c: 'var(--violet)' }
  ];

  return (
    <>
      {(attention.length > 0 || waitingOrders.length > 0) && <div className="note-box" style={{flexWrap:'wrap', marginBottom:16}}>
        <b>پیگیری فوری: کار پرداخت‌شده بدون مسئول یا مشکل پیامک</b>
        {attention.length > 0 && <Btn to={`/admin/dispatch?open=${attention[0].id}`} variant="yellow" size="sm">{toFa(attention.length)} درخواست امداد</Btn>}
        {waitingOrders.length > 0 && <Btn to="/admin/payments" variant="yellow" size="sm">{toFa(waitingOrders.length)} سفارش باتری</Btn>}
      </div>}
      <div className="stat-cards">
        <div className="stat-card"><span className="stat-ic" style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}><Icon name="bolt" size={24} /></span><div><b>{toFa(today)}</b><span>درخواست امروز</span></div></div>
        <div className="stat-card"><span className="stat-ic" style={{ background: 'var(--yellow-soft)', color: '#9a6b00' }}><Icon name="truck" size={24} /></span><div><b>{toFa(active)}</b><span>درخواست فعال</span></div></div>
        <div className="stat-card"><span className="stat-ic" style={{ background: 'rgba(23,178,106,.12)', color: 'var(--green)' }}><Icon name="users" size={24} /></span><div><b>{toFa(customersCount)}</b><span>مشتری ثبت‌نامی</span></div></div>
        <div className="stat-card"><span className="stat-ic" style={{ background: 'rgba(139,92,246,.12)', color: 'var(--violet)' }}><Icon name="users" size={24} /></span><div><b>{toFa(online)} / {toFa(techs.length)}</b><span>امدادگران آنلاین</span></div></div>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: '1.15fr 0.85fr' }}>
        <div className="admin-panel">
          <div className="panel-head">
            <div><h2>روند درخواست‌های ۷ روز گذشته</h2><p>جمع کل هفته: {toFa(week.reduce((a, d) => a + d.n, 0))} درخواست</p></div>
          </div>
          <div className="bar-chart">
            {week.map((d, i) => (
              <div key={i} className={`bar-col${d.today ? ' today' : ''}`}>
                <div className="bar" style={{ height: `${(d.n / max) * 100}%` }}><b>{toFa(d.n)}</b></div>
                <span>{d.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="admin-panel">
          <div className="panel-head"><div><h2>دسترسی سریع</h2><p>پرکاربردترین کارها</p></div></div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {quick.map((q) => (
              <Link key={q.to} to={q.to} className="card" style={{ padding: 18, display: 'flex', gap: 12, alignItems: 'center', textDecoration: 'none' }}>
                <span className="stat-ic" style={{ background: q.bg, color: q.c, width: 42, height: 42, borderRadius: 12 }}><Icon name={q.icon} size={20} /></span>
                <b style={{ fontSize: '.92rem' }}>{q.label}</b>
              </Link>
            ))}
          </div>
          {msgs.length > 0 && (
            <button
              type="button"
              className="note-box"
              onClick={() => setMsgsModal(true)}
              style={{ marginTop: 16, width: '100%', cursor: 'pointer', textAlign: 'start', justifyContent: 'space-between' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Icon name="headset" size={17} />
                {unreadMsgs.length > 0
                  ? `${toFa(unreadMsgs.length)} پیام خوانده‌نشده از «تماس با ما» دارید — مشاهده`
                  : `مشاهده پیام‌های «تماس با ما» (${toFa(msgs.length)})`}
              </span>
              <Icon name="chevron" size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="admin-panel" style={{ marginTop: 22 }}>
        <div className="panel-head">
          <div><h2>آخرین درخواست‌ها</h2><p>۶ درخواست اخیر</p></div>
          <Link to="/admin/dispatch" className="btn btn-ghost btn-sm">همه درخواست‌ها</Link>
        </div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>کد</th><th>مشتری</th><th>مشکل</th><th>وضعیت</th><th>زمان</th><th></th></tr></thead>
            <tbody>
              {reqs.slice(0, 6).map((r) => (
                <tr key={r.id}>
                  <td style={{ direction: 'ltr', textAlign: 'right', fontWeight: 800, fontSize: '.84rem' }}>{r.code}</td>
                  <td><b>{r.name}</b><br /><small style={{ color: 'var(--muted-2)' }}>{toFa(r.phone)}</small></td>
                  <td>{r.problem}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td style={{ color: 'var(--muted)', fontSize: '.82rem' }}>{dt(r.createdAt)}</td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => nav(`/admin/dispatch?open=${r.id}`)}>مشاهده</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={msgsModal}
        onClose={() => setMsgsModal(false)}
        width={600}
        title={`پیام‌های «تماس با ما» (${toFa(msgs.length)})`}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setMsgsModal(false)}>بستن</Btn>
            {unreadMsgs.length > 0 && (
              <Btn variant="green" icon="check" onClick={markAllMsgsRead}>علامت همه به‌عنوان خوانده‌شده</Btn>
            )}
          </>
        }
      >
        {msgs.length === 0 ? (
          <Empty icon="headset" title="پیامی ثبت نشده است" />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {msgs.map((m) => (
              <div key={m.id} className="card" style={{ padding: 14, background: m.read ? 'var(--surface-2)' : 'var(--surface)', borderColor: m.read ? 'var(--line)' : 'var(--brand)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <b>{m.name}</b>
                    <a href={telHref(m.phone)} style={{ direction: 'ltr', color: 'var(--brand)', fontWeight: 700, fontSize: '.86rem' }}>{toFa(m.phone)}</a>
                    {!m.read && <Badge tone="blue" dot>جدید</Badge>}
                  </div>
                  <small style={{ color: 'var(--muted)' }}>{dt(m.at)}</small>
                </div>
                <p style={{ margin: '6px 0 10px', fontSize: '.9rem', whiteSpace: 'pre-wrap' }}>{m.text}</p>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <Btn href={telHref(m.phone)} variant="green" size="sm" icon="phone">تماس با فرستنده</Btn>
                  {!m.read && (
                    <Btn variant="ghost" size="sm" icon="check" onClick={() => markMsgRead(m.id)}>خواندم</Btn>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </>
  );
}
