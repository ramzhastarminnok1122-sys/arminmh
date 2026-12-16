import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from './ui';
import { cityOutline } from '../../shared/dispatch.mjs';
import { cn, clamp, toFa } from '../lib/utils';

const CHABAHAR_CENTER = [25.2919, 60.6430];

const QUICK_AREAS = [
  { id: 'center', label: 'مرکز شهر چابهار', lat: 25.2919, lng: 60.6430, addr: 'چابهار، بلوار امام خمینی، مرکز شهر' },
  { id: 'freezone', label: 'منطقه آزاد و کمربندی', lat: 25.3235, lng: 60.6215, addr: 'چابهار، کمربندی منطقه آزاد تجاری' },
  { id: 'port', label: 'اسکله شهید بهشتی', lat: 25.3080, lng: 60.6040, addr: 'چابهار، محدوده اسکله شهید بهشتی و شیلات' },
  { id: 'konarak', label: 'تیس و کنارک', lat: 25.3604, lng: 60.4001, addr: 'محور تیس به کنارک' },
  { id: 'rimdan', label: 'جاده و مرز ریمدان', lat: 25.4125, lng: 61.5160, addr: 'محور ترانزیتی چابهار به پایانه مرزی ریمدان' }
];

const TILE_LAYERS = {
  fast: {
    label: 'نقشه سریع چابهار (بدون VPN)',
    url: '/api/map-tile/{z}/{x}/{y}.png',
    fallbackUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19
  },
  osm: {
    label: 'خیابانی مستقیم',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19
  }
};

function createUserPin() {
  return L.divIcon({
    className: 'emdad-leaflet-pin',
    html:
      '<div class="elp-wrap">' +
      '<span class="elp-ring"></span>' +
      '<span class="elp-core"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="10" r="3"/><path d="M12 21s-7-5.4-7-10.6a7 7 0 1 1 14 0C19 15.6 12 21 12 21Z"/></svg></span>' +
      '</div>',
    iconSize: [44, 44],
    iconAnchor: [22, 40]
  });
}

function latLngToLegacyXY(lat, lng) {
  const x = Math.round(clamp(445 + (lng - 60.643) * 260, 120, 760));
  const y = Math.round(clamp(300 - (lat - 25.2919) * 320, 90, 410));
  return { x, y };
}

function resolveInitialLatLng(val) {
  if (val && val.lat != null && val.lng != null && Number.isFinite(Number(val.lat)) && Number.isFinite(Number(val.lng)) && Number(val.lat) > 10 && Number(val.lng) > 10) {
    return [Number(val.lat), Number(val.lng)];
  }
  if (val && val.x != null && val.y != null && Number(val.x) > 0 && Number(val.y) > 0 && Number.isFinite(Number(val.x)) && Number.isFinite(Number(val.y))) {
    const lat = 25.2919 - (Number(val.y) - 300) / 320;
    const lng = 60.643 + (Number(val.x) - 445) / 260;
    return [Number(lat.toFixed(5)), Number(lng.toFixed(5))];
  }
  return CHABAHAR_CENTER;
}

function fallbackZoneLabel(lat, lng) {
  return `نقطه انتخابی روی نقشه (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
}

export default function RealChabaharMap({
  value,
  onChange,
  onAddressApproved,
  pricing = false, shop, selectOrigin = false, children,
  approveButtonLabel = 'تأیید همین آدرس و رفتن به مرحله بعد',
  height = 360,
  compact = false,
  readOnly = false
}) {
  const mapContainerRef = useRef(null);
  const mapInstance = useRef(null);
  const tileInstance = useRef(null);
  const markerInstance = useRef(null);
  const accuracyCircle = useRef(null);
  const tileErrCount = useRef(0);
  const reqSeqRef = useRef(0);
  const abortCtrlRef = useRef(null);

  const onChangeRef = useRef(onChange);
  const onApprovedRef = useRef(onAddressApproved);
  onChangeRef.current = onChange;
  onApprovedRef.current = onAddressApproved;

  const [initLat, initLng] = resolveInitialLatLng(value);
  const hasRealCoords = Boolean(
    value &&
    !value.approximate &&
    Number.isFinite(Number(value.lat)) &&
    Number(value.lat) > 10 &&
    Number.isFinite(Number(value.lng)) &&
    Number(value.lng) > 10
  );
  const hasInitialPin = hasRealCoords;

  const [pinPlaced, setPinPlaced] = useState(hasInitialPin);
  const [coords, setCoords] = useState([initLat, initLng]);
  const [gpsStage, setGpsStage] = useState(hasInitialPin ? (value.confirmed ? 'approved' : 'confirm') : 'idle');
  const [gpsError, setGpsError] = useState('');
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [activeZone, setActiveZone] = useState('');
  const [tileMode, setTileMode] = useState('fast');
  // Keep editing and approval on the same address as the request summary.
  const resolvedAddress = typeof value?.desc === 'string' ? value.desc : '';
  const [resolvingAddr, setResolvingAddr] = useState(false);

  const curLat = coords[0];
  const curLng = coords[1];
  const googleMapsUrl = `https://www.google.com/maps?q=${curLat.toFixed(5)},${curLng.toFixed(5)}`;
  const osmUrl = `https://www.openstreetmap.org/?mlat=${curLat.toFixed(5)}&mlon=${curLng.toFixed(5)}#map=16/${curLat.toFixed(5)}/${curLng.toFixed(5)}`;

  const ensureMarker = (lat, lng) => {
    const m = mapInstance.current;
    if (!m) return;
    if (!markerInstance.current) {
      const mk = L.marker([lat, lng], {
        draggable: !readOnly,
        icon: createUserPin()
      }).addTo(m);
      if (!readOnly) {
        mk.on('dragend', () => {
          const pos = mk.getLatLng();
          setActiveZone('');
          setGpsError('');
          setGpsAccuracy(null);
          applyCoordinate(pos.lat, pos.lng, '', true, null);
        });
      }
      markerInstance.current = mk;
    } else {
      markerInstance.current.setLatLng([lat, lng]);
    }
    setPinPlaced(true);
  };

  const clearPin = () => {
    reqSeqRef.current += 1;
    if (abortCtrlRef.current) {
      try { abortCtrlRef.current.abort(); } catch {}
      abortCtrlRef.current = null;
    }
    if (markerInstance.current) {
      markerInstance.current.remove();
      markerInstance.current = null;
    }
    if (accuracyCircle.current) {
      accuracyCircle.current.remove();
      accuracyCircle.current = null;
    }
    setPinPlaced(false);
    setResolvingAddr(false);
    setActiveZone('');
    setGpsStage('idle');
    setGpsAccuracy(null);
    if (onChangeRef.current) {
      onChangeRef.current({
        lat: null,
        lng: null,
        desc: '',
        address: '',
        x: null,
        y: null,
        confirmed: false
      });
    }
  };

  const applyCoordinate = async (lat, lng, presetAddr = '', openConfirmGate = true, accuracyMeters = null) => {
    const mySeq = ++reqSeqRef.current;
    if (abortCtrlRef.current) {
      try { abortCtrlRef.current.abort(); } catch {}
      abortCtrlRef.current = null;
    }

    const cleanLat = Number(lat.toFixed(5));
    const cleanLng = Number(lng.toFixed(5));
    const svgPt = latLngToLegacyXY(cleanLat, cleanLng);

    setCoords([cleanLat, cleanLng]);
    ensureMarker(cleanLat, cleanLng);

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

    const addr = presetAddr || fallbackZoneLabel(cleanLat, cleanLng);

    if (onChangeRef.current) {
      onChangeRef.current({
        lat: cleanLat,
        lng: cleanLng,
        x: svgPt.x,
        y: svgPt.y,
        zone: presetAddr || 'انتخاب روی نقشه چابهار',
        address: addr,
        desc: addr,
        confirmed: false
      });
    }

    if (openConfirmGate) {
      setGpsStage('confirm');
    }

    setResolvingAddr(false);
    if (!presetAddr && !selectOrigin) {
      setResolvingAddr(true);
      const ctrl = new AbortController();
      abortCtrlRef.current = ctrl;
      const timer = setTimeout(() => ctrl.abort(), 4200);
      try {
        const res = await fetch(`/api/reverse-geocode?lat=${cleanLat}&lng=${cleanLng}`, { signal: ctrl.signal });
        clearTimeout(timer);
        if (mySeq !== reqSeqRef.current) return;
        if (res.ok) {
          const data = await res.json();
          if (mySeq !== reqSeqRef.current) return;
          if (data && data.ok && data.display_name) {
            const parts = data.display_name
              .split('،')
              .join(',')
              .split(',')
              .map((s) => s.trim())
              .filter((s) => s && !/^\d{5,10}$/.test(s) && s !== 'ایران');
            const concise = parts.slice(0, 5).join('، ');
            if (concise && mySeq === reqSeqRef.current) {
              if (onChangeRef.current) {
                onChangeRef.current({
                  lat: cleanLat,
                  lng: cleanLng,
                  x: svgPt.x,
                  y: svgPt.y,
                  zone: 'انتخاب روی نقشه چابهار',
                  address: concise,
                  desc: concise,
                  confirmed: false
                });
              }
            }
          }
        }
      } catch {
        clearTimeout(timer);
      } finally {
        if (mySeq === reqSeqRef.current) {
          setResolvingAddr(false);
        }
      }
    }
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapInstance.current) return undefined;

    const [startLat, startLng] = resolveInitialLatLng(value);
    let map = null;

    try {
      map = L.map(mapContainerRef.current, {
        center: [startLat, startLng],
        zoom: selectOrigin && hasInitialPin ? 17 : readOnly ? 15 : 14,
        zoomControl: true,
        attributionControl: false
      });

      const attachLayer = (modeKey) => {
        if (tileInstance.current) {
          tileInstance.current.remove();
        }
        const cfg = TILE_LAYERS[modeKey] || TILE_LAYERS.fast;
        const layer = L.tileLayer(cfg.url, { maxZoom: cfg.maxZoom }).addTo(map);
        if (modeKey === 'fast' && cfg.fallbackUrl) {
          layer.on('tileerror', () => {
            tileErrCount.current += 1;
            if (tileErrCount.current === 3 && mapInstance.current) {
              setTileMode('osm');
              layer.remove();
              tileInstance.current = L.tileLayer(cfg.fallbackUrl, { maxZoom: 19 }).addTo(mapInstance.current);
            }
          });
        }
        tileInstance.current = layer;
      };

      attachLayer('fast');
      mapInstance.current = map;

      if (pricing) {
        L.polygon(cityOutline, { interactive: false, color: '#105dd8', weight: 2, dashArray: '8 6', fillOpacity: 0.045 }).addTo(map);
      }
      if (hasInitialPin) {
        ensureMarker(startLat, startLng);
      }

      if (!readOnly) {
        map.on('click', (e) => {
          const { lat, lng } = e.latlng;
          setActiveZone('');
          setGpsError('');
          setGpsAccuracy(null);
          applyCoordinate(lat, lng, '', true, null);
        });
      }
    } catch {
      return undefined;
    }

    const t1 = setTimeout(() => { try { map.invalidateSize(); } catch {} }, 120);
    const t2 = setTimeout(() => { try { map.invalidateSize(); } catch {} }, 450);

    let ro = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      ro = new ResizeObserver(() => {
        try { map.invalidateSize(); } catch {}
      });
      ro.observe(mapContainerRef.current);
    }

    return () => {
      reqSeqRef.current += 1;
      abortCtrlRef.current?.abort();
      clearTimeout(t1);
      clearTimeout(t2);
      if (ro) ro.disconnect();
      try { map.remove(); } catch {}
      mapInstance.current = null;
      markerInstance.current = null;
      tileInstance.current = null;
    };
  }, []);

  useEffect(() => {
    if (!pricing || !shop || !mapInstance.current) return;
    const marker = L.circleMarker([shop.lat, shop.lng], {
      radius: 7, weight: 3, color: '#142446', fillColor: '#ffbf13', fillOpacity: 1, interactive: false
    }).addTo(mapInstance.current);
    return () => { marker.remove(); };
  }, [pricing, shop?.lat, shop?.lng]);

  useEffect(() => {
    if (!readOnly || !mapInstance.current) return;
    const [nLat, nLng] = resolveInitialLatLng(value);
    setCoords([nLat, nLng]);
    if (hasRealCoords) {
      ensureMarker(nLat, nLng);
      try { mapInstance.current.setView([nLat, nLng], 15, { animate: false }); } catch {}
    } else {
      if (markerInstance.current) {
        try { markerInstance.current.remove(); } catch {}
        markerInstance.current = null;
      }
      setPinPlaced(false);
      try { mapInstance.current.setView([nLat, nLng], 13, { animate: false }); } catch {}
    }
  }, [readOnly, hasRealCoords, value?.lat, value?.lng, value?.x, value?.y]);

  const switchTileMode = (mode) => {
    setTileMode(mode);
    if (!mapInstance.current) return;
    if (tileInstance.current) tileInstance.current.remove();
    const cfg = TILE_LAYERS[mode] || TILE_LAYERS.fast;
    tileInstance.current = L.tileLayer(cfg.url, { maxZoom: cfg.maxZoom }).addTo(mapInstance.current);
  };

  const safeMoveMap = (lat, lng, zoom = 16) => {
    const m = mapInstance.current;
    if (!m) return;
    try {
      const sz = m.getSize();
      if (sz && sz.x > 20 && sz.y > 20) {
        m.flyTo([lat, lng], zoom, { duration: 0.7 });
      } else {
        m.setView([lat, lng], zoom, { animate: false });
      }
    } catch {
      try { m.setView([lat, lng], zoom, { animate: false }); } catch {}
    }
  };

  const startTwoStepGps = () => {
    setGpsError('');
    setGpsStage('prep');
  };

  const requestBrowserPermissionAndLocate = () => {
    setGpsError('');
    const geo = (typeof window !== 'undefined' && window.navigator && window.navigator.geolocation) || navigator.geolocation;
    if (!geo) {
      setGpsStage('prep');
      setGpsError('مرورگر شما از موقعیت‌یاب خودکار پشتیبانی نمی‌کند. لطفاً مستقیماً روی نقشه چابهار نقطه خود را بزنید.');
      return;
    }

    const sequence = ++reqSeqRef.current;
    abortCtrlRef.current?.abort();
    setResolvingAddr(false);
    setGpsStage('requesting');
    geo.getCurrentPosition(
      (pos) => {
        if (sequence !== reqSeqRef.current) return;
        const { latitude, longitude, accuracy } = pos.coords;
        setActiveZone('gps');
        setGpsAccuracy(accuracy ? Math.round(accuracy) : null);
        safeMoveMap(latitude, longitude, 17);
        applyCoordinate(latitude, longitude, '', true, accuracy || null);
      },
      (err) => {
        if (sequence !== reqSeqRef.current) return;
        setGpsStage('prep');
        if (err.code === 1) {
          setGpsError('اجازه مکان‌یاب داده نشد (Block). گزینه Allow را در مرورگر فعال کنید یا مستقیماً روی نقشه زیر نقطه خود را بزنید.');
        } else if (err.code === 2) {
          setGpsError('لوکیشن (GPS) گوشی خاموش است. لطفاً GPS را روشن کنید یا روی نقشه چابهار کلیک کنید.');
        } else {
          setGpsError('دریافت سیگنال طول کشید. می‌توانید همین الان نقطه خود را مستقیماً روی نقشه لمس کنید.');
        }
      },
      { enableHighAccuracy: true, timeout: 14000, maximumAge: 0 }
    );
  };

  const selectQuickArea = (z) => {
    setActiveZone(z.id);
    setGpsError('');
    setGpsAccuracy(null);
    safeMoveMap(z.lat, z.lng, z.id === 'rimdan' ? 12 : 15);
    applyCoordinate(z.lat, z.lng, z.addr, true, null);
  };

  const handleFinalApprove = () => {
    const rawDesc = resolvedAddress.trim();
    const svgPt = latLngToLegacyXY(curLat, curLng);
    if (onApprovedRef.current) {
      const ok = onApprovedRef.current({
        lat: curLat,
        lng: curLng,
        x: svgPt.x,
        y: svgPt.y,
        addr: rawDesc,
        desc: rawDesc
      });
      if (ok === false) return;
    }
    const finalDesc = rawDesc || fallbackZoneLabel(curLat, curLng);
    reqSeqRef.current += 1;
    abortCtrlRef.current?.abort();
    setResolvingAddr(false);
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
  };

  const attribution = <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" dir="ltr">© OpenStreetMap contributors</a>;

  if (readOnly) {
    return (
      <div className="real-map-shell real-map-wrapper is-readonly">
        <div className="rmap-canvas-wrap">
          <div ref={mapContainerRef} className="real-leaflet-canvas" style={{ height }} />
          <div className="rmap-live-links">
            {hasRealCoords ? (
              <>
                <span style={{ fontWeight: 800, color: 'var(--navy)', fontSize: '0.82rem' }}>
                  <Icon name="pin" size={14} /> موقعیت ثبت‌شده روی نقشه زنده چابهار
                </span>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer" className="rmap-ext-link">
                    <Icon name="globe" size={13} />
                    <span>مسیریابی در Google Maps ↗</span>
                  </a>
                  <a href={osmUrl} target="_blank" rel="noopener noreferrer" className="rmap-ext-link">
                    <Icon name="map" size={13} />
                    <span>نقشه آنلاین ↗</span>
                  </a>
                </div>
              </>
            ) : (
              <span style={{ fontWeight: 700, color: 'var(--muted)', fontSize: '0.8rem' }}>
                <Icon name="pin" size={14} /> نشانی متنی ثبت‌شده توسط مشتری (پین دقیق روی نقشه انتخاب نشده است)
              </span>
            )}
          </div>
        </div>
        <div className="map-credit">{attribution}</div>
      </div>
    );
  }

  return (
    <div className={cn('real-map-shell real-map-wrapper', compact && 'is-compact')}>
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
              ? 'در حال دریافت موقعیت دقیق...'
              : gpsStage === 'approved'
                ? 'موقعیت مکانی ثبت شد — مکان‌یابی مجدد خودکار'
                : 'تشخیص خودکار موقعیت مکانی من (GPS)'}
          </span>
        </button>

        <div className="rmap-layer-tabs" role="tablist" aria-label="سرور نقشه">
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

      {(gpsStage === 'prep' || gpsStage === 'requesting') && (
        <div className="rmap-step-dialog" role="region" aria-label="راهنمای فعال‌سازی موقعیت مکانی">
          <div className="rmap-step-header">
            <span className="rmap-step-pill">مکان‌یاب خودکار ۲ مرحله‌ای</span>
            <button
              type="button"
              className="rmap-close-btn"
              onClick={() => {
                if (gpsStage === 'requesting') reqSeqRef.current += 1;
                setGpsStage(pinPlaced ? 'confirm' : 'idle');
                setGpsError('');
              }}
              aria-label="بستن"
            >
              <Icon name="x" size={16} />
            </button>
          </div>

          <div className="rmap-two-steps">
            <div className={cn('rmap-step-box', gpsStage === 'prep' && 'active', gpsStage === 'requesting' && 'done')}>
              <span className="rmap-step-num">۱</span>
              <div>
                <b>لوکیشن (GPS) گوشی را روشن کنید</b>
                <p>از نوار بالای گوشی مطمئن شوید گزینه Location روشن است.</p>
              </div>
            </div>
            <div className={cn('rmap-step-box', gpsStage === 'requesting' && 'active')}>
              <span className="rmap-step-num">۲</span>
              <div>
                <b>گزینه Allow را بزنید</b>
                <p>در پیام مرورگر روی <b>Allow</b> بزنید تا نقطه دقیق شما روی نقشه چابهار مشخص شود.</p>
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
                  ? 'لطفاً در پیام مرورگر Allow را بزنید...'
                  : 'لوکیشن روشن است — پیدا کردن موقعیت من'}
              </span>
            </button>
          </div>
        </div>
      )}

      {!selectOrigin && <p className="field-hint">دکمه‌ها محل تقریبی منطقه را نشان می‌دهند. پین را روی محل دقیق خودرو بگذارید.</p>}
      {!selectOrigin && <div className="real-map-zones" role="group" aria-label="پرش سریع روی نقشه چابهار">
        {QUICK_AREAS.map((z) => (
          <button
            key={z.id}
            type="button"
            className={cn('rmap-zone-chip', activeZone === z.id && 'on')}
            onClick={() => selectQuickArea(z)}
          >
            <Icon name="pin" size={13} />
            <span>{z.label}</span>
          </button>
        ))}
      </div>}

      <div className="rmap-canvas-wrap">
        {!pinPlaced && (
          <div className="rmap-tap-hint">
            {selectOrigin ? 'جای دقیق مغازه را روی نقشه بزنید' : 'محل توقف خودرو را روی نقشه بزنید'}
          </div>
        )}
        <div
          ref={mapContainerRef}
          className="real-leaflet-canvas"
          style={{ height }}
        />
        <div className="rmap-live-links">
          {readOnly && !hasRealCoords ? (
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--muted)' }}>
              📍 نشانی متنی ثبت‌شده توسط مشتری (پین دقیق روی نقشه انتخاب نشده است)
            </span>
          ) : pinPlaced ? (
            <>
              <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer" className="rmap-ext-link">
                <Icon name="globe" size={13} />
                <span>باز کردن در Google Maps ↗</span>
              </a>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span className="rmap-coord-readout" dir="ltr">
                  {curLat.toFixed(5)}, {curLng.toFixed(5)}
                  {gpsAccuracy ? ` (±${toFa(gpsAccuracy)}m)` : ''}
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    className="btn-link"
                    style={{ fontSize: '0.76rem', color: 'var(--red)', fontWeight: 700 }}
                    onClick={clearPin}
                  >
                    حذف پین نقشه
                  </button>
                )}
              </span>
            </>
          ) : (
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--muted)' }}>
              📍 مرکز نقشه: چابهار ({CHABAHAR_CENTER[0].toFixed(4)}, {CHABAHAR_CENTER[1].toFixed(4)}) — برای ثبت مختصات، نقطه خود را روی نقشه لمس کنید
            </span>
          )}
        </div>
      </div>

      <div className="map-credit">
        {pricing && <span>خط آبی: تعرفه شهری{shop ? ' · نقطه زرد: مغازه' : ''}</span>}
        {attribution}
      </div>
      {children}

      {gpsStage === 'confirm' && (
        <div className="rmap-confirm-gate" role="dialog" aria-label="تأیید آدرس">
          <div className="rmap-confirm-head">
            <span className="rmap-confirm-badge">
              <Icon name="pin" size={15} /> نقطه روی نقشه انتخاب شد
            </span>
            {resolvingAddr && <small className="rmap-resolving">در حال دریافت نام خیابان...</small>}
          </div>

          <h4 className="rmap-confirm-question">{selectOrigin ? 'این نقطه محل مغازه است؟' : 'آیا همین موقعیت مکانی و آدرس را تأیید می‌کنید؟'}</h4>

          {!selectOrigin && <div className="rmap-confirm-addr-box">
            <label htmlFor="rmap-addr-edit">نشانی دقیق (در صورت نیاز نام کوچه یا نشانه را تکمیل کنید):</label>
              <textarea
              id="rmap-addr-edit"
              className="input rmap-confirm-textarea"
              rows={2}
              value={resolvedAddress}
              onChange={(e) => {
                reqSeqRef.current += 1;
                if (abortCtrlRef.current) {
                  try { abortCtrlRef.current.abort(); } catch {}
                  abortCtrlRef.current = null;
                }
                setResolvingAddr(false);
                if (onChangeRef.current) {
                  const svgPt = latLngToLegacyXY(curLat, curLng);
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
              placeholder="چابهار، کمربندی منطقه آزاد / بلوار ملت / محور مرز ریمدان..."
            />
          </div>}

          <div className="rmap-confirm-actions">
            <button type="button" className="btn btn-primary rmap-approve-btn" onClick={handleFinalApprove}>
              <Icon name="check" size={18} />
              <span>{approveButtonLabel}</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={clearPin}
            >
              تغییر نقطه روی نقشه
            </button>
          </div>
        </div>
      )}

      {gpsStage === 'approved' && (
        <div className="rmap-approved-banner">
          <Icon name="check" size={18} />
          <div>
            <b>موقعیت مکانی تأیید شد</b>
            <small>{resolvedAddress}</small>
          </div>
          <button type="button" className="rmap-reedit-btn" onClick={() => setGpsStage('confirm')}>
            ویرایش
          </button>
        </div>
      )}
    </div>
  );
}
