// Public tariff, in tomans. The browser can preview the policy but cannot
// supply the driving time, the payable amount, or the effective zone.
export const zones = { city: 'داخل چابهار', outside: 'بیرون شهر', rimdan: 'مرز ریمدان' };
export const outsideAmount = 7_000_000;
export const cityRates = [[5, 500_000], [10, 650_000], [15, 850_000], [20, 1_000_000]];

// Keep the agreed price anchors, but interpolate calibrated fractional route
// minutes so a few metres of pin movement cannot create a whole-minute jump.
// Round only to the nearest 10,000 toman for a stable payable amount.
export function cityAmount(minutes) {
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440) throw new RangeError('Invalid driving time');
  if (minutes <= cityRates[0][0]) return cityRates[0][1];
  for (let i = 1; i < cityRates.length; ++i) {
    const [end, high] = cityRates[i];
    if (minutes <= end) {
      const [start, low] = cityRates[i - 1];
      return Math.round((low + (minutes - start) * (high - low) / (end - start)) / 10_000) * 10_000;
    }
  }
  return cityRates[cityRates.length - 1][1];
}

// Calibrate router time for Chabahar. Keep a continuous city-distance floor
// from 5 minutes at 2.5 km to 8 minutes at 3 km, avoiding a threshold jump.
export function calibratedRouteMinutes(seconds, meters) {
  if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(meters) || meters < 0) throw new RangeError('Invalid route');
  if (seconds === 0 && meters === 0) return 0;
  const km=meters/1000;
  const floor=km<=2.5?5:km>=3?8:5+(km-2.5)*6;
  return Math.max(seconds/60*1.5,floor);
}

// Approximate pricing outline [lat,lng], including the urban ring road,
// port and free zone. Not a municipal boundary or a limit on service radius.
export const cityOutline = [
  [25.307,60.582], [25.284,60.607], [25.270,60.686], [25.274,60.718],
  [25.302,60.719], [25.312,60.712], [25.305,60.666], [25.310,60.652],
  [25.319,60.644], [25.325,60.632], [25.337,60.619], [25.349,60.615],
  [25.351,60.601], [25.347,60.594], [25.320,60.617]
];

export function zoneAt({ lat, lng }) {
  // Rimdan is a separate label, never a different price from the rest of the road.
  if (lat >= 25.36 && lat <= 25.45 && lng >= 61.48 && lng <= 61.59) return 'rimdan';
  let inside = false;
  let [y, x] = cityOutline[cityOutline.length - 1];
  for (const [nextY, nextX] of cityOutline) {
    const cross = (lng - x) * (nextY - y) - (nextX - x) * (lat - y);
    // Charge the city rate for an exact edge point.
    if (Math.abs(cross) < 1e-12 && (lat - y) * (lat - nextY) <= 0 && (lng - x) * (lng - nextX) <= 0) return 'city';
    if ((y > lat) !== (nextY > lat) && cross / (nextY - y) < 0) inside = !inside;
    y = nextY;
    x = nextX;
  }
  return inside ? 'city' : 'outside';
}

// Never upgrade an address to a costly trip on a keyword alone. Ask for a
// correction when the text clearly contradicts the selected tariff instead.
export function zoneConflict(zone, address) {
  const text = String(address || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/‌/g, ' ');
  if (zone === 'city' && /ریـ?م\s*دان|کنارک|نوبندیان|دشتیاری|نگور|روستای تیس|بیرون شهر|خارج شهر/.test(text)) {
    return 'نشانی بیرون شهر است ولی محدوده داخل چابهار انتخاب شده. نشانی یا نقطه را اصلاح کنید.';
  }
  if (zone && zone !== 'city' && /(?:مرکز شهر|داخل شهر) چابهار/.test(text) && !/ریمدان|کنارک|جاده/.test(text)) {
    return 'نشانی داخل چابهار است ولی محدوده بیرون شهر انتخاب شده. نشانی یا نقطه را اصلاح کنید.';
  }
  return null;
}
