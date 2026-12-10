import React, { useEffect, useRef, useState } from 'react';
import { Btn, Icon } from './ui';
import { cn, toFa } from '../lib/utils';

const ZONES = [
  { id: 'chb', label: 'شهر چابهار', lat: 25.2919, lng: 60.6430, zoom: 14, defaultAddr: 'چابهار، محدوده شهری' },
  { id: 'cfz', label: 'منطقه آزاد', lat: 25.3282, lng: 60.6214, zoom: 14, defaultAddr: 'چابهار، کمربندی و محدوده منطقه آزاد' },
  { id: 'tis', label: 'تیس و اسکله', lat: 25.3585, lng: 60.6231, zoom: 14, defaultAddr: 'محور تیس و اسکله چابهار' },
  { id: 'knk', label: 'کنارک', lat: 25.3604, lng: 60.3995, zoom: 14, defaultAddr: 'بندر کنارک' },
  { id: 'ngb', label: 'جاده دشتیاری / نگور', lat: 25.4680, lng: 61.1250, zoom: 12, defaultAddr: 'محور چابهار به دشتیاری و نگور' },
  { id: 'rmd', label: 'مرز ریمدان', lat: 25.3986, lng: 61.5392, zoom: 14, defaultAddr: 'پایانه و مرز ریمدان' }
];

// توابع ریاضی تبدیل مختصات جغرافیایی (WGS84) به کاشی‌های واقعی نقشه OpenStreetMap
const TILE = 256;
function lngToWorldX(lng, zoom) {
  return ((lng + 180) / 360) * TILE * Math.pow(2, zoom);
}
function latToWorldY(lat, zoom) {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * TILE * Math.pow(2, zoom);
}
function worldXToLng(wx, zoom) {
  return (wx / (TILE * Math.pow(2, zoom))) * 360 - 180;
}
function worldYToLat(wy, zoom) {
  const n = Math.PI - (2 * Math.PI * wy) / (TILE * Math.pow(2, zoom));
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function guessNearestZoneName(lat, lng) {
  let best = ZONES[0];
  let bestDist = Infinity;
  for (const z of ZONES) {
    const d = Math.hypot(lat - z.lat, lng - z.lng);
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  if (bestDist > 0.45) return `مختصات انتخابی (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  return best.defaultAddr;
}

export default function RealChabaharMap({ value, onChange, onConfirmed }) {
  const boxRef = useRef(null);
  const [size, setSize] = useState({ w: 640, h: 340 });
  const [view, setView] = useState(() => ({
    lat: value?.lat || 25.2965,
    lng: value?.lng || 60.6380,
    zoom: value?.lat ? 15 : 13
  }));

  // مراحل تشخیص خودکار موقعیت (۱: درخواست روشن کردن لوکیشن گوشی، ۲: در حال دریافت، ۳: تایید آدرس توسط کاربر)
  const [gpsPromptOpen, setGpsPromptOpen] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState(null); // { lat, lng, addr }

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const updateSize = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 40) setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // دریافت نام خیابان/محله به فارسی از سرویس معکوس OpenStreetMap با پشتیبان آفلاین مناطق چابهار-ریمدان
  const reverseGeocode = async (lat, lng) => {
    const fallback = guessNearestZoneName(lat, lng);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4500);
      const r = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&accept-language=fa`,
        { signal: ctrl.signal }
      );
      clearTimeout(t);
      if (!r.ok) return fallback;
      const data = await r.json();
      if (data?.address) {
        const a = data.address;
        const parts = [
          a.city || a.town || a.village || a.county || '',
          a.suburb || a.neighbourhood || a.quarter || '',
          a.road || a.pedestrian || a.amenity || ''
        ].filter(Boolean);
        if (parts.length > 0) return parts.join('، ');
      }
      if (data?.display_name) {
        return data.display_name.split('،').slice(0, 3).join('، ').slice(0, 90);
      }
    } catch {}
    return fallback;
  };

  // درگ و جابه‌جایی روان نقشه + کلیک برای پین کردن
  const dragRef = useRef(null);

  const onPointerDown = (e) => {
    if (e.target.closest('button')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      startWX: lngToWorldX(view.lng, view.zoom),
      startWY: latToWorldY(view.lat, view.zoom)
    };
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.hypot(dx, dy) > 5) d.moved = true;
    if (d.moved) {
      const nwx = d.startWX - dx;
      const nwy = d.startWY - dy;
      const nLat = Math.max(24.8, Math.min(26.3, worldYToLat(nwy, view.zoom)));
      const nLng = Math.max(59.8, Math.min(62.0, worldXToLng(nwx, view.zoom)));
      setView((v) => ({ ...v, lat: nLat, lng: nLng }));
    }
  };

  const onPointerUp = async (e) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.moved) return;

    // کلیک مستقیم روی نقشه = ثبت پین در همان نقطه واقعی
    const rect = boxRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left - size.w / 2;
    const clickY = e.clientY - rect.top - size.h / 2;
    const wx = lngToWorldX(view.lng, view.zoom) + clickX;
    const wy = latToWorldY(view.lat, view.zoom) + clickY;
    const pickedLat = Number(worldYToLat(wy, view.zoom).toFixed(6));
    const pickedLng = Number(worldXToLng(wx, view.zoom).toFixed(6));

    const quickAddr = guessNearestZoneName(pickedLat, pickedLng);
    onChange?.({
      lat: pickedLat,
      lng: pickedLng,
      x: 445,
      y: 300,
      desc: value?.desc?.trim().length >= 8 ? value.desc : quickAddr
    });

    const preciseAddr = await reverseGeocode(pickedLat, pickedLng);
    setPendingConfirm({ lat: pickedLat, lng: pickedLng, addr: preciseAddr });
    if (!value?.desc || value.desc === quickAddr) {
      onChange?.({ lat: pickedLat, lng: pickedLng, x: 445, y: 300, desc: preciseAddr });
    }
  };

  // مرحله ۲ تشخیص موقعیت: پس از تایید روشن بودن لوکیشن گوشی، درخواست مجوز مرورگر و پین خودکار
  const requestBrowserGeolocation = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('مرورگر دستگاه شما از موقعیت‌یاب پشتیبانی نمی‌کند؛ لطفاً روی نقشه نقطه خود را لمس کنید.');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setGpsBusy(false);
        setGpsPromptOpen(false);
        setView({ lat, lng, zoom: 16 });
        const detectedAddr = await reverseGeocode(lat, lng);
        onChange?.({ lat, lng, x: 445, y: 300, desc: detectedAddr });
        setPendingConfirm({ lat, lng, addr: detectedAddr });
      },
      (err) => {
        setGpsBusy(false);
        if (err.code === 1) {
          setGpsError('اجازه دسترسی به موقعیت مکانی داده نشد (Allow را بزنید) و یا روی نقشه به صورت دستی انتخاب کنید.');
        } else {
          setGpsError('موقعیت مکانی دریافت نشد؛ مطمئن شوید Location گوشی روشن است یا روی نقشه لمس کنید.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  // محاسبه کاشی‌های قابل مشاهده OpenStreetMap
  const centerWX = lngToWorldX(view.lng, view.zoom);
  const centerWY = latToWorldY(view.lat, view.zoom);
  const maxTile = Math.pow(2, view.zoom);
  const minTX = Math.floor((centerWX - size.w / 2) / TILE);
  const maxTX = Math.floor((centerWX + size.w / 2) / TILE);
  const minTY = Math.floor((centerWY - size.h / 2) / TILE);
  const maxTY = Math.floor((centerWY + size.h / 2) / TILE);

  const tiles = [];
  for (let tx = minTX; tx <= maxTX; tx++) {
    for (let ty = minTY; ty <= maxTY; ty++) {
      if (ty < 0 || ty >= maxTile) continue;
      const wrappedX = ((tx % maxTile) + maxTile) % maxTile;
      const left = Math.round(tx * TILE - centerWX + size.w / 2);
      const top = Math.round(ty * TILE - centerWY + size.h / 2);
      const sub = ['a', 'b', 'c'][Math.abs(tx + ty) % 3];
      tiles.push({
        key: `${view.zoom}-${tx}-${ty}`,
        url: `https://${sub}.tile.openstreetmap.org/${view.zoom}/${wrappedX}/${ty}.png`,
        left,
        top
      });
    }
  }

  // محاسبه مختصات پیکسلی پین انتخاب‌شده و مراکز مهم
  const projectPoint = (lat, lng) => ({
    x: lngToWorldX(lng, view.zoom) - centerWX + size.w / 2,
    y: latToWorldY(lat, view.zoom) - centerWY + size.h / 2
  });

  const pinScreen = value?.lat && value?.lng ? projectPoint(value.lat, value.lng) : null;

  return (
    <div className="real-map-section">
      {/* نوار ابزار بالای نقشه: دکمه موقعیت‌یابی خودکار ۲ مرحله‌ای + پرش سریع چابهار تا مرز ریمدان */}
      <div className="real-map-toolbar">
        <Btn
          variant="primary"
          size="sm"
          icon="pin"
          onClick={() => {
            setGpsError('');
            setGpsPromptOpen(true);
          }}
        >
          تشخیص خودکار موقعیت (GPS)
        </Btn>
        <div className="real-map-zones">
          {ZONES.map((z) => (
            <button
              key={z.id}
              type="button"
              className={cn('rm-zone-chip', Math.hypot(view.lat - z.lat, view.lng - z.lng) < 0.03 && 'on')}
              onClick={() => setView({ lat: z.lat, lng: z.lng, zoom: z.zoom })}
            >
              {z.label}
            </button>
          ))}
        </div>
      </div>

      {/* گام ۱ موقعیت‌یابی خودکار: درخواست روشن کردن لوکیشن گوشی پیش از درخواست مجوز مرورگر */}
      {gpsPromptOpen && (
        <div className="gps-step-box" role="region" aria-label="فعال‌سازی مکان‌یاب">
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <span className="gps-step-ic"><Icon name="pin" size={20} /></span>
            <div style={{ flex: 1 }}>
              <b style={{ display: 'block', fontSize: '0.94rem', color: 'var(--ink)' }}>
                مرحله ۱: روشن کردن مکان‌یاب (Location) گوشی
              </b>
              <p style={{ fontSize: '0.83rem', color: 'var(--muted)', margin: '4px 0 10px' }}>
                لطفاً ابتدا مطمئن شوید گزینه <b>Location / GPS</b> گوشی شما روشن است؛ سپس دکمه زیر را بزنید و در پیام مرورگر گزینه <b>Allow (اجازه دادن)</b> را انتخاب کنید تا موقعیت دقیق شما روی نقشه ثبت شود.
              </p>
              {gpsError && (
                <p className="field-error" style={{ marginBottom: 10 }}>
                  <Icon name="alert" size={14} /> {gpsError}
                </p>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Btn variant="primary" size="sm" icon="check" onClick={requestBrowserGeolocation} disabled={gpsBusy}>
                  {gpsBusy ? 'در حال دریافت ماهواره‌ای موقعیت...' : 'لوکیشن روشن است — دریافت خودکار موقعیت'}
                </Btn>
                <Btn variant="ghost" size="sm" onClick={() => setGpsPromptOpen(false)}>
                  بستن (انتخاب دستی روی نقشه)
                </Btn>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* بوم نقشه واقعی تعاملی چابهار تا مرز ریمدان */}
      <div
        ref={boxRef}
        className="real-map-viewport"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {/* کاشی‌های واقعی خیابان‌ها و جاده‌ها */}
        <div className="real-map-tiles">
          {tiles.map((t) => (
            <img
              key={t.key}
              src={t.url}
              alt=""
              draggable={false}
              className="real-map-tile"
              style={{ left: t.left, top: t.top }}
            />
          ))}
        </div>

        {/* نشانگر نقاط کلیدی چابهار تا مرز ریمدان روی نقشه */}
        {ZONES.map((z) => {
          const pt = projectPoint(z.lat, z.lng);
          if (pt.x < -60 || pt.x > size.w + 60 || pt.y < -40 || pt.y > size.h + 40) return null;
          return (
            <div key={z.id} className="rm-hub-label" style={{ left: pt.x, top: pt.y }}>
              <i />
              <span>{z.label}</span>
            </div>
          );
        })}

        {/* پین دقیق انتخاب‌شده توسط مشتری یا GPS */}
        {pinScreen && (
          <div className="rm-user-pin" style={{ left: pinScreen.x, top: pinScreen.y }}>
            <span className="rm-pin-pulse" />
            <span className="rm-pin-head">
              <Icon name="pin" size={22} />
            </span>
          </div>
        )}

        {/* دکمه‌های بزرگ‌نمایی +/- */}
        <div className="rm-zoom-controls">
          <button
            type="button"
            onClick={() => setView((v) => ({ ...v, zoom: Math.min(17, v.zoom + 1) }))}
            aria-label="بزرگ‌نمایی"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setView((v) => ({ ...v, zoom: Math.max(9, v.zoom - 1) }))}
            aria-label="کوچک‌نمایی"
          >
            −
          </button>
        </div>

        <div className="rm-hint-pill">
          نقشه واقعی چابهار تا مرز ریمدان — روی محل دقیق خود لمس/کلیک کنید
        </div>
      </div>

      {/* گام ۳: تایید نهایی آدرس و موقعیت تشخیص‌داده‌شده توسط کاربر */}
      {pendingConfirm && (
        <div className="gps-confirm-banner">
          <div>
            <b>📍 موقعیت تشخیص‌داده‌شده روی نقشه:</b>
            <span>{pendingConfirm.addr}</span>
          </div>
          <Btn
            variant="green"
            size="sm"
            icon="check"
            onClick={() => {
              setPendingConfirm(null);
              onConfirmed?.(pendingConfirm);
            }}
          >
            تأیید موقعیت و آدرس ✔
          </Btn>
        </div>
      )}
    </div>
  );
}
