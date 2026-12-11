import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from './ui';
import { cn, clamp, toFa } from '../lib/utils';

const CHABAHAR_CENTER = [25.2919, 60.6430];

const CORRIDOR_ZONES = [
  { id: 'center', label: 'مرکز شهر چابهار', lat: 25.2919, lng: 60.6430, addr: 'چابهار، بلوار امام خمینی / مرکز شهر' },
  { id: 'freezone', label: 'کمربندی و منطقه آزاد', lat: 25.3235, lng: 60.6215, addr: 'چابهار، کمربندی منطقه آزاد، بریدگی دوم' },
  { id: 'port', label: 'اسکله و شیلات', lat: 25.3080, lng: 60.6040, addr: 'چابهار، محدوده اسکله شهید بهشتی و شیلات' },
  { id: 'konarak', label: 'تیس و کنارک', lat: 25.3604, lng: 60.4001, addr: 'محور تیس و کنارک' },
  { id: 'rimdan', label: 'جاده و مرز ریمدان', lat: 25.4125, lng: 61.5160, addr: 'محور ترانزیتی چابهار به پایانه مرزی ریمدان' }
];

function createPulsePin() {
  return L.divIcon({
    className: 'emdad-leaflet-pin',
    html:
      '<div class="elp-wrap">' +
      '<span class="elp-ring"></span>' +
      '<span class="elp-core"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg></span>' +
      '</div>',
    iconSize: [42, 42],
    iconAnchor: [21, 38]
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

export default function RealChabaharMap({ value, onChange, onConfirmed }) {
  const mapContainerRef = useRef(null);
  const mapInstance = useRef(null);
  const markerInstance = useRef(null);
  const onChangeRef = useRef(onChange);
  const onConfirmedRef = useRef(onConfirmed);
  const valueRef = useRef(value);

  onChangeRef.current = onChange;
  onConfirmedRef.current = onConfirmed;
  valueRef.current = value;

  const [loadingGps, setLoadingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [activeZone, setActiveZone] = useState('');
  const [confirmedAddr, setConfirmedAddr] = useState('');

  const applyCoordinate = async (lat, lng, presetAddr = '', triggerConfirm = false) => {
    const cleanLat = Number(lat.toFixed(5));
    const cleanLng = Number(lng.toFixed(5));
    const svgPt = latLngToSvgXY(cleanLat, cleanLng);

    if (markerInstance.current) {
      markerInstance.current.setLatLng([cleanLat, cleanLng]);
    }

    let resolvedAddr = presetAddr || fallbackZoneLabel(cleanLat, cleanLng);

    // ارسال فوری مختصات بدون منتظر ماندن برای شبکه تا رابط کاربری صفر میلی‌ثانیه تاخیر داشته باشد
    const curDesc = (valueRef.current?.desc || '').trim();
    const shouldAutoFillDesc = !curDesc || curDesc.includes('مختصات ثبت‌شده') || CORRIDOR_ZONES.some((z) => curDesc.startsWith(z.addr));
    const immediateDesc = presetAddr || (shouldAutoFillDesc ? resolvedAddr : curDesc);

    if (onChangeRef.current) {
      onChangeRef.current({
        lat: cleanLat,
        lng: cleanLng,
        x: svgPt.x,
        y: svgPt.y,
        zone: presetAddr || 'ثبت‌شده روی نقشه',
        address: resolvedAddr,
        desc: immediateDesc
      });
    }

    if (!presetAddr) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3800);
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${cleanLat}&lon=${cleanLng}&accept-language=fa`,
          { signal: ctrl.signal }
        );
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          if (data && data.display_name) {
            const parts = data.display_name.split('،').join(',').split(',').map((s) => s.trim()).filter(Boolean);
            const concise = parts.slice(0, 4).join('، ');
            if (concise) {
              resolvedAddr = concise;
              const latestDesc = (valueRef.current?.desc || '').trim();
              const canReplace = !latestDesc || latestDesc === immediateDesc;
              if (onChangeRef.current) {
                onChangeRef.current({
                  lat: cleanLat,
                  lng: cleanLng,
                  x: svgPt.x,
                  y: svgPt.y,
                  zone: 'ثبت‌شده روی نقشه',
                  address: resolvedAddr,
                  desc: canReplace ? resolvedAddr : latestDesc
                });
              }
            }
          }
        }
      } catch {
        // در صورت کندی اینترنت جاده‌ای، آدرس هوشمند محلی حفظ می‌شود
      }
    }

    setConfirmedAddr(resolvedAddr);
    if (triggerConfirm && onConfirmedRef.current) {
      onConfirmedRef.current({ lat: cleanLat, lng: cleanLng, addr: resolvedAddr });
    }
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapInstance.current) return;

    const initLat = value?.lat || CHABAHAR_CENTER[0];
    const initLng = value?.lng || CHABAHAR_CENTER[1];

    const map = L.map(mapContainerRef.current, {
      center: [initLat, initLng],
      zoom: 13,
      zoomControl: true,
      attributionControl: false
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18
    }).addTo(map);

    const marker = L.marker([initLat, initLng], {
      draggable: true,
      icon: createPulsePin()
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      setActiveZone('');
      setGpsError('');
      applyCoordinate(pos.lat, pos.lng, '', true);
    });

    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      setActiveZone('');
      setGpsError('');
      applyCoordinate(lat, lng, '', true);
    });

    mapInstance.current = map;
    markerInstance.current = marker;

    setTimeout(() => map.invalidateSize(), 180);

    return () => {
      map.remove();
      mapInstance.current = null;
      markerInstance.current = null;
    };
  }, []);

  const handleFindMe = () => {
    setLoadingGps(true);
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('موقعیت‌یاب در مرورگر شما فعال نیست؛ لطفاً یکی از محدوده‌های بالا یا روی نقشه را لمس کنید.');
      setLoadingGps(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLoadingGps(false);
        setActiveZone('gps');
        if (mapInstance.current) {
          mapInstance.current.setView([latitude, longitude], 16);
        }
        applyCoordinate(latitude, longitude, '', true);
      },
      (err) => {
        setLoadingGps(false);
        if (err.code === 1) {
          setGpsError('دسترسی مکان‌یاب بسته است. کافیست روی نقشه لمس کنید یا محدوده خود را از دکمه‌های زیر انتخاب نمایید.');
        } else {
          setGpsError('سیگنال GPS دریافت نشد؛ محدوده خود را از دکمه‌های سریع یا روی نقشه انتخاب کنید.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const selectPresetZone = (z) => {
    setActiveZone(z.id);
    setGpsError('');
    if (mapInstance.current) {
      mapInstance.current.setView([z.lat, z.lng], z.id === 'rimdan' ? 11 : 14);
    }
    applyCoordinate(z.lat, z.lng, z.addr, true);
  };

  return (
    <div className="real-map-wrapper">
      <div className="map-toolbar">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleFindMe}
          disabled={loadingGps}
          style={{ flex: '1 1 220px', justifyContent: 'center' }}
        >
          <Icon name="target" size={19} />
          <span>{loadingGps ? 'در حال دریافت سیگنال ماهواره‌ای GPS...' : 'تشخیص خودکار موقعیت دقیق من با GPS'}</span>
        </button>
        {value?.lat && value?.lng && (
          <span className="map-coord-pill" dir="ltr">
            <Icon name="pin" size={14} /> {toFa(value.lat.toFixed(4))}, {toFa(value.lng.toFixed(4))}
          </span>
        )}
      </div>

      <div className="real-map-zones" role="group" aria-label="انتخاب سریع محدوده در چابهار و ریمدان">
        {CORRIDOR_ZONES.map((z) => (
          <button
            key={z.id}
            type="button"
            className={cn('rm-zone-chip', activeZone === z.id && 'on')}
            onClick={() => selectPresetZone(z)}
          >
            📍 {z.label}
          </button>
        ))}
      </div>

      {gpsError && <div className="map-error" style={{ marginTop: 8 }}>{gpsError}</div>}

      <div
        ref={mapContainerRef}
        className="real-leaflet-canvas"
      />

      {confirmedAddr && (
        <div className="gps-confirm-banner" style={{ marginTop: 10 }}>
          <div>
            <b>✔ موقعیت انتخاب‌شده روی نقشه</b>
            <span>{confirmedAddr}</span>
          </div>
        </div>
      )}

      <p className="map-helper-caption">
        💡 روی هر نقطه از نقشه لمس کنید یا نشانگر درخشان را جابه‌جا کنید تا نشانی به صورت خودکار ثبت شود.
      </p>
    </div>
  );
}
