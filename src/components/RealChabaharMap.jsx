import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from './ui';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

export default function RealChabaharMap({ value, onChange }) {
  const mapRef = useRef(null);
  const mapInst = useRef(null);
  const markerInst = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!mapInst.current) {
      mapInst.current = L.map(mapRef.current).setView([25.2961, 60.6236], 12);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OSM'
      }).addTo(mapInst.current);

      mapInst.current.on('click', (e) => {
        const { lat, lng } = e.latlng;
        setMarker(lat, lng);
        reverseGeocode(lat, lng);
      });
      
      // If there's an initial value (like fake coords from before)
      if (value?.lat && value?.lng) {
        setMarker(value.lat, value.lng);
      }
    }
    return () => {
      if (mapInst.current) {
        mapInst.current.remove();
        mapInst.current = null;
      }
    };
  }, []);

  const setMarker = (lat, lng) => {
    if (markerInst.current) {
      markerInst.current.setLatLng([lat, lng]);
    } else {
      markerInst.current = L.marker([lat, lng]).addTo(mapInst.current);
    }
    mapInst.current.flyTo([lat, lng], 15);
  };

  const reverseGeocode = async (lat, lng) => {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`);
      const data = await res.json();
      const addr = data.display_name || 'آدرس نامشخص';
      onChange({ lat, lng, zone: 'انتخاب از روی نقشه', address: addr });
    } catch (e) {
      onChange({ lat, lng, zone: 'انتخاب از روی نقشه', address: 'چابهار' });
    }
  };

  const locateMe = () => {
    setLoading(true);
    setError(null);
    if (!navigator.geolocation) {
      setError('مرورگر شما از مکان‌یاب پشتیبانی نمی‌کند.');
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLoading(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setMarker(lat, lng);
        reverseGeocode(lat, lng);
      },
      (err) => {
        setLoading(false);
        setError('لطفاً دسترسی Location (مکان‌یاب) را در مرورگر مجاز کنید تا بتوانیم موقعیت شما را تشخیص دهیم.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="real-map-wrapper">
      <div className="map-toolbar">
        <button type="button" className="btn btn-brand" onClick={locateMe} disabled={loading} style={{ width: '100%', justifyContent: 'center' }}>
          <Icon name="target" size={20} />
          {loading ? 'در حال جستجو...' : 'تشخیص خودکار موقعیت (GPS)'}
        </button>
        {error && <span className="map-error">{error}</span>}
      </div>
      <div ref={mapRef} style={{ width: '100%', height: '350px', borderRadius: '12px', zIndex: 1 }} />
      <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '10px', textAlign: 'center' }}>
        * می‌توانید موقعیت دقیق خود را روی نقشه نیز لمس کنید.
      </p>
    </div>
  );
}
