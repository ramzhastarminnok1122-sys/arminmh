import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from './ui';
import { cn, clamp, toFa } from '../lib/utils';

const CHABAHAR_CENTER = [25.2919, 60.6430];

const CORRIDOR_ZONES = [
  { id: 'center', label: 'مرکز شهر چابهار', lat: 25.2919, lng: 60.6430, addr: 'چابهار، بلوار امام خمینی، مرکز شهر' },
  { id: 'freezone', label: 'منطقه آزاد و کمربندی', lat: 25.3235, lng: 60.6215, addr: 'چابهار، کمربندی منطقه آزاد تجاری' },
  { id: 'port', label: 'اسکله شهید بهشتی', lat: 25.3080, lng: 60.6040, addr: 'چابهار، محدوده اسکله شهید بهشتی و شیلات' },
  { id: 'konarak', label: 'تیس و کنارک', lat: 25.3604, lng: 60.4001, addr: 'محور تیس به کنارک' },
  { id: 'rimdan', label: 'جاده و مرز ریمدان', lat: 25.4125, lng: 61.5160, addr: 'محور ترانزیتی چابهار به پایانه مرزی ریمدان' }
];

const TILE_LAYERS = {
  voyager: {
    label: 'نقشه خیابانی HD',
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    maxZoom: 19
  },
  osm: {
    label: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19
  },
  sat: {
    label: 'ماهواره‌ای',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18
  }
};

function createUserPin() {
  return L.divIcon({
    className: 'emdad-leaflet-pin',
    html:
      '<div class="elp-wrap">' +
      '<span class="elp-ring"></span>' +
      '<span class="elp-core"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="10" r="3"/><path d="M12 21s-7-5.4-7-10.6a7 7 0 1 1 14 0C19 15.6 12 21 12 21Z"/></svg></span>' +
      '</div>',
    iconSize: [44, 44],
    iconAnchor: [22, 40]
  });
}

function createDepotPin() {
  return L.divIcon({
    className: 'emdad-depot-pin',
    html:
      '<div class="edp-badge" title="پایگاه مرکزی امداد باتری چابهار">' +
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>' +
      '<span>پایگاه مرکزی</span>' +
      '</div>',
    iconSize: [104, 28],
    iconAnchor: [52, 14]
  });
}

function latLngToSvgXY(lat, lng) {
  const x = Math.round(clamp(445 + (lng - 60.643) * 260, 120, 760));
  const y = Math.round(clamp(300 - (lat - 25.2919) * 320, 90, 410));
  return { x, y };
}

function fallbackZoneLabel(lat, lng) {
  let best = CORRIDOR_ZONES[0];
  let bestDist = Infinity;
  for (const z of CORRIDOR_ZONES) {
    const d = Math.hypot(lat - z.lat, lng - z.lng);
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return bestDist < 0.28
    ? `${best.addr} (${lat.toFixed(4)}, ${lng.toFixed(4)})`
    : `محدوده چابهار — مختصات ثبت‌شده (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

export default function RealChabaharMap({
  value,
  onChange,
  onConfirmed,
  onAddressApproved,
  approveButtonLabel = 'تأیید همین آدرس و رفتن به مرحله بعد',
  height = 380,
  compact = false
}) {
  const mapContainerRef = useRef(null);
  const mapInstance = useRef(null);
  const tileInstance = useRef(null);
  const markerInstance = useRef(null);
  const accuracyCircle = useRef(null);

  const onChangeRef = useRef(onChange);
  const onConfirmedRef = useRef(onConfirmed);
  const onApprovedRef = useRef(onAddressApproved);
  const valueRef = useRef(value);

  onChangeRef.current = onChange;
  onConfirmedRef.current = onConfirmed;
  onApprovedRef.current = onAddressApproved;
  valueRef.current = value;

  // 2-Stage GPS Flow: 'idle' | 'prep' | 'requesting' | 'confirm' | 'approved'
  const [gpsStage, setGpsStage] = useState('idle');
  const [gpsError, setGpsError] = useState('');
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [activeZone, setActiveZone] = useState('');
  const [tileMode, setTileMode] = useState('voyager');
  const [resolvedAddress, setResolvedAddress] = useState(value?.desc || '');
  const [resolvingAddr, setResolvingAddr] = useState(false);

  const curLat = Number(value?.lat || CHABAHAR_CENTER[0]);
  const curLng = Number(value?.lng || CHABAHAR_CENTER[1]);
  const googleMapsUrl = `https://www.google.com/maps?q=${curLat.toFixed(5)},${curLng.toFixed(5)}`;
  const osmUrl = `https://www.openstreetmap.org/?mlat=${curLat.toFixed(5)}&mlon=${curLng.toFixed(5)}#map=16/${curLat.toFixed(5)}/${curLng.toFixed(5)}`;

  const applyCoordinate = async (lat, lng, presetAddr = '', openConfirmGate = true, accuracyMeters = null) => {
    const cleanLat = Number(lat.toFixed(5));
    const cleanLng = Number(lng.toFixed(5));
    const svgPt = latLngToSvgXY(cleanLat, cleanLng);

    if (markerInstance.current) {
      markerInstance.current.setLatLng([cleanLat, cleanLng]);
    }
    if (mapInstance.current) {
      if (accuracyCircle.current) {
        accuracyCircle.current.remove();
        accuracyCircle.current = null;
      }
      if (accuracyMeters && accuracyMeters < 2500) {
        accuracyCircle.current = L.circle([cleanLat, cleanLng], {
          radius: Math.max(18, Math.min(accuracyMeters, 400)),
          color: '#2563eb',
          weight: 1.5,
          fillColor: '#3b82f6',
          fillOpacity: 0.14
        }).addTo(mapInstance.current);
      }
    }

    let addr = presetAddr || fallbackZoneLabel(cleanLat, cleanLng);
    setResolvedAddress(addr);

    if (onChangeRef.current) {
      onChangeRef.current({
        lat: cleanLat,
        lng: cleanLng,
        x: svgPt.x,
        y: svgPt.y,
        zone: presetAddr || 'ثبت‌شده روی نقشه آنلاین',
        address: addr,
        desc: addr,
        confirmed: false
      });
    }

    if (openConfirmGate) {
      setGpsStage('confirm');
    }

    if (!presetAddr) {
      setResolvingAddr(true);
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4500);
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${cleanLat}&lon=${cleanLng}&zoom=18&addressdetails=1&accept-language=fa`,
          { signal: ctrl.signal }
        );
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          if (data && data.display_name) {
            const parts = data.display_name
              .split('،')
              .join(',')
              .split(',')
              .map((s) => s.trim())
              .filter((s) => s && !/^\d{5,10}$/.test(s) && s !== 'ایران');
            const concise = parts.slice(0, 5).join('، ');
            if (concise) {
              addr = concise;
              setResolvedAddress(addr);
              if (onChangeRef.current) {
                onChangeRef.current({
                  lat: cleanLat,
                  lng: cleanLng,
                  x: svgPt.x,
                  y: svgPt.y,
                  zone: 'ثبت‌شده روی نقشه آنلاین',
                  address: addr,
                  desc: addr,
                  confirmed: false
                });
              }
            }
          }
        }
      } catch {
        // Fallback address stays active if mobile network is slow
      } finally {
        setResolvingAddr(false);
      }
    }

    if (onConfirmedRef.current) {
      onConfirmedRef.current({ lat: cleanLat, lng: cleanLng, addr });
    }
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapInstance.current) return;

    const initLat = value?.lat || CHABAHAR_CENTER[0];
    const initLng = value?.lng || CHABAHAR_CENTER[1];

    let map = null;
    try {
      map = L.map(mapContainerRef.current, {
        center: [initLat, initLng],
        zoom: 13,
        zoomControl: true,
        attributionControl: false
      });

      const initialLayer = L.tileLayer(TILE_LAYERS.voyager.url, {
        maxZoom: TILE_LAYERS.voyager.maxZoom
      }).addTo(map);
      tileInstance.current = initialLayer;

      // پایگاه مرکزی امداد باتری چابهار
      L.marker(CHABAHAR_CENTER, {
        interactive: false,
        icon: createDepotPin()
      }).addTo(map);

      const marker = L.marker([initLat, initLng], {
        draggable: true,
        icon: createUserPin()
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        setActiveZone('');
        setGpsError('');
        setGpsAccuracy(null);
        applyCoordinate(pos.lat, pos.lng, '', true, null);
      });

      map.on('click', (e) => {
        const { lat, lng } = e.latlng;
        setActiveZone('');
        setGpsError('');
        setGpsAccuracy(null);
        applyCoordinate(lat, lng, '', true, null);
      });

      mapInstance.current = map;
      markerInstance.current = marker;
    } catch {
      return undefined;
    }

    const t = setTimeout(() => {
      try { map.invalidateSize(); } catch {}
    }, 200);
    return () => {
      clearTimeout(t);
      try { map.remove(); } catch {}
      mapInstance.current = null;
      markerInstance.current = null;
      tileInstance.current = null;
    };
  }, []);

  const switchTileMode = (mode) => {
    setTileMode(mode);
    if (!mapInstance.current) return;
    if (tileInstance.current) {
      tileInstance.current.remove();
    }
    const cfg = TILE_LAYERS[mode] || TILE_LAYERS.voyager;
    tileInstance.current = L.tileLayer(cfg.url, { maxZoom: cfg.maxZoom }).addTo(mapInstance.current);
  };

  // مرحله ۱: باز کردن کارت راهنمای روشن کردن GPS پیش از درخواست Allow مرورگر
  const startTwoStepGps = () => {
    setGpsError('');
    setGpsStage('prep');
  };

  const safeMoveMap = (lat, lng, zoom = 16) => {
    const m = mapInstance.current;
    if (!m) return;
    try {
      const sz = m.getSize();
      if (sz && sz.x > 20 && sz.y > 20) {
        m.flyTo([lat, lng], zoom, { duration: 0.9 });
      } else {
        m.setView([lat, lng], zoom, { animate: false });
      }
    } catch {
      try { m.setView([lat, lng], zoom, { animate: false }); } catch {}
    }
  };

  // مرحله ۲: فراخوانی واقعی مرورگر (پنجره Allow) و دریافت مختصات دقیق فرد
  const requestBrowserPermissionAndLocate = () => {
    setGpsError('');
    const geo = (typeof window !== 'undefined' && window.navigator && window.navigator.geolocation) || navigator.geolocation;
    if (!geo) {
      setGpsStage('idle');
      setGpsError('مرورگر دستگاه شما از موقعیت‌یاب خودکار پشتیبانی نمی‌کند. لطفاً نقطه دقیق خود را با لمس روی نقشه مشخص کنید.');
      return;
    }

    setGpsStage('requesting');
    geo.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setActiveZone('gps');
        setGpsAccuracy(accuracy ? Math.round(accuracy) : null);
        safeMoveMap(latitude, longitude, 17);
        applyCoordinate(latitude, longitude, '', true, accuracy || null);
      },
      (err) => {
        setGpsStage('prep');
        if (err.code === 1) {
          setGpsError('دسترسی مکان‌یاب رد شد (Block). لطفاً در نوار آدرس مرورگر اجازهٔ Location را روی Allow قرار دهید یا مستقیماً روی نقشه نقطه خود را بزنید.');
        } else if (err.code === 2) {
          setGpsError('لوکیشن (GPS) دستگاه خاموش است یا سیگنال دریافت نشد. ابتدا GPS گوشی را روشن کنید و دوباره بزنید.');
        } else {
          setGpsError('مهلت دریافت سیگنال GPS به پایان رسید. لطفاً در فضای باز دوباره تلاش کنید یا روی نقشه لمس نمایید.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const selectPresetZone = (z) => {
    setActiveZone(z.id);
    setGpsError('');
    setGpsAccuracy(null);
    safeMoveMap(z.lat, z.lng, z.id === 'rimdan' ? 12 : 15);
    applyCoordinate(z.lat, z.lng, z.addr, true, null);
  };

  const handleFinalApprove = () => {
    const finalDesc = (resolvedAddress || value?.desc || fallbackZoneLabel(curLat, curLng)).trim();
    const svgPt = latLngToSvgXY(curLat, curLng);
    setGpsStage('approved');
    if (onChangeRef.current) {
      onChangeRef.current({
        lat: curLat,
        lng: curLng,
        x: svgPt.x,
        y: svgPt.y,
        zone: 'تأیید نهایی شده',
        address: finalDesc,
        desc: finalDesc,
        confirmed: true
      });
    }
    if (onApprovedRef.current) {
      onApprovedRef.current({
        lat: curLat,
        lng: curLng,
        x: svgPt.x,
        y: svgPt.y,
        addr: finalDesc,
        desc: finalDesc
      });
    }
  };

  return (
    <div className={cn('real-map-shell real-map-wrapper', compact && 'is-compact')}>
      {/* نوار ابزار بالایی: دکمه موقعیت‌یاب ۲ مرحله‌ای + سوئیچ لایه‌های نقشه آنلاین */}
      <div className="rmap-top-bar">
        <button
          type="button"
          className={cn('rmap-gps-trigger', gpsStage === 'approved' && 'is-approved')}
          onClick={startTwoStepGps}
          disabled={gpsStage === 'requesting'}
        >
          <span className="rmap-gps-pulse" />
          <Icon name="target" size={18} />
          <span>
            {gpsStage === 'requesting'
              ? 'منتظر تأیید Allow در مرورگر و دریافت سیگنال...'
              : gpsStage === 'approved'
                ? 'موقعیت مکانی تأیید شد — دریافت مجدد GPS'
                : 'پیدا کردن خودکار موقعیت مکانی من (۲ مرحله‌ای)'}
          </span>
        </button>

        <div className="rmap-layer-tabs" role="tablist" aria-label="حالت نمایش نقشه آنلاین">
          {Object.entries(TILE_LAYERS).map(([key, cfg]) => (
            <button
              key={key}
              type="button"
              className={cn('rmap-layer-tab', tileMode === key && 'on')}
              onClick={() => switchTileMode(key)}
            >
              {cfg.label}
            </button>
          ))}
        </div>
      </div>

      {/* گام ۱ از ۲: کارت راهنمای روشن کردن لوکیشن و اجازه Allow */}
      {(gpsStage === 'prep' || gpsStage === 'requesting') && (
        <div className="rmap-step-dialog" role="region" aria-label="راهنمای دو مرحله‌ای فعال‌سازی موقعیت مکانی">
          <div className="rmap-step-header">
            <span className="rmap-step-pill">موقعیت‌یاب هوشمند ۲ مرحله‌ای</span>
            <button
              type="button"
              className="rmap-close-btn"
              onClick={() => { setGpsStage('idle'); setGpsError(''); }}
              aria-label="بستن"
            >
              <Icon name="x" size={16} />
            </button>
          </div>

          <div className="rmap-two-steps">
            <div className={cn('rmap-step-box', gpsStage === 'prep' && 'active', gpsStage === 'requesting' && 'done')}>
              <span className="rmap-step-num">۱</span>
              <div>
                <b>اول لوکیشن (GPS) دستگاه را روشن کنید</b>
                <p>از نوار بالای گوشی یا تنظیمات دستگاه مطمئن شوید گزینهٔ Location / GPS روشن است.</p>
              </div>
            </div>
            <div className={cn('rmap-step-box', gpsStage === 'requesting' && 'active')}>
              <span className="rmap-step-num">۲</span>
              <div>
                <b>به سایت اجازهٔ دسترسی بدهید (Allow)</b>
                <p>با زدن دکمهٔ زیر، پیام مرورگر باز می‌شود؛ روی گزینهٔ <b>Allow (اجازه دادن)</b> بزنید تا نقطه دقیق شما پیدا شود.</p>
              </div>
            </div>
          </div>

          {gpsError && (
            <div className="rmap-alert-err">
              <Icon name="alert" size={16} />
              <span>{gpsError}</span>
            </div>
          )}

          <div className="rmap-step-actions">
            <button
              type="button"
              className="btn btn-amber rmap-allow-btn"
              onClick={requestBrowserPermissionAndLocate}
              disabled={gpsStage === 'requesting'}
            >
              <Icon name="pin" size={18} />
              <span>
                {gpsStage === 'requesting'
                  ? 'لطفاً در پنجرهٔ مرورگر Allow را بزنید...'
                  : 'لوکیشن روشن است — نمایش پیام Allow و ثبت مکان من'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* میانبرهای سریع مناطق چابهار تا ریمدان */}
      <div className="real-map-zones" role="group" aria-label="مناطق سریع چابهار و کنارک">
        {CORRIDOR_ZONES.map((z) => (
          <button
            key={z.id}
            type="button"
            className={cn('rmap-zone-chip', activeZone === z.id && 'on')}
            onClick={() => selectPresetZone(z)}
          >
            <Icon name="pin" size={13} />
            <span>{z.label}</span>
          </button>
        ))}
      </div>

      {/* بوم نقشه آنلاین واقعی */}
      <div className="rmap-canvas-wrap">
        <div
          ref={mapContainerRef}
          className="real-leaflet-canvas"
          style={{ height }}
        />
        <div className="rmap-live-links">
          <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer" className="rmap-ext-link">
            <Icon name="globe" size={13} />
            <span>باز کردن آنلاین در Google Maps ↗</span>
          </a>
          <a href={osmUrl} target="_blank" rel="noopener noreferrer" className="rmap-ext-link">
            <Icon name="map" size={13} />
            <span>نقشه آنلاین OpenStreetMap ↗</span>
          </a>
          <span className="rmap-coord-readout" dir="ltr">
            {curLat.toFixed(5)}, {curLng.toFixed(5)}
            {gpsAccuracy ? ` (±${toFa(gpsAccuracy)}m)` : ''}
          </span>
        </div>
      </div>

      {/* مرحله تأیید نهایی آدرس توسط کاربر: «آیا همین آدرس را تأیید می‌کنید؟» */}
      {gpsStage === 'confirm' && (
        <div className="rmap-confirm-gate" role="dialog" aria-label="تأیید نهایی موقعیت مکانی و آدرس">
          <div className="rmap-confirm-head">
            <span className="rmap-confirm-badge">
              <Icon name="pin" size={15} /> موقعیت مکانی شما دریافت شد
            </span>
            {resolvingAddr && <small className="rmap-resolving">در حال استخراج نام دقیق خیابان...</small>}
          </div>

          <h4 className="rmap-confirm-question">آیا همین موقعیت مکانی و آدرس را تأیید می‌کنید؟</h4>

          <div className="rmap-confirm-addr-box">
            <label htmlFor="rmap-addr-edit">آدرس شناسایی‌شده (در صورت نیاز پلاک یا نشانی دقیق‌تر را اضافه کنید):</label>
            <textarea
              id="rmap-addr-edit"
              className="input rmap-confirm-textarea"
              rows={2}
              value={resolvedAddress}
              onChange={(e) => {
                setResolvedAddress(e.target.value);
                if (onChangeRef.current) {
                  const svgPt = latLngToSvgXY(curLat, curLng);
                  onChangeRef.current({
                    lat: curLat,
                    lng: curLng,
                    x: svgPt.x,
                    y: svgPt.y,
                    address: e.target.value,
                    desc: e.target.value,
                    confirmed: false
                  });
                }
              }}
              placeholder="چابهار، نام خیابان، کوچه یا نشانی دقیق..."
            />
          </div>

          <div className="rmap-confirm-actions">
            <button type="button" className="btn btn-primary rmap-approve-btn" onClick={handleFinalApprove}>
              <Icon name="check" size={18} />
              <span>{approveButtonLabel}</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setGpsStage('idle')}
            >
              تغییر پین روی نقشه
            </button>
          </div>
        </div>
      )}

      {gpsStage === 'approved' && (
        <div className="rmap-approved-banner">
          <Icon name="check" size={18} />
          <div>
            <b>آدرس شما تأیید نهایی شد</b>
            <small>{resolvedAddress || value?.desc}</small>
          </div>
          <button type="button" className="rmap-reedit-btn" onClick={() => setGpsStage('confirm')}>
            ویرایش آدرس
          </button>
        </div>
      )}
    </div>
  );
}
