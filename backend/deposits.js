'use strict';
const { check, permit, token } = require('./common');
const { zones, zoneAt, zoneConflict, outsideAmount, cityAmount, calibratedRouteMinutes } = require('../shared/dispatch.mjs');

function coordinates(loc) {
  if (loc?.lat == null && loc?.lng == null) return null;
  const { lat, lng } = loc;
  check(!loc.approximate && Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180 && (lat || lng),
    400, 'نقطه را دوباره روی نقشه انتخاب کنید.');
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
}
function shopPoint(value) {
  const point = coordinates(value);
  check(point && zoneAt(point) === 'city', 400, 'جای مغازه را داخل چابهار روی نقشه مشخص کنید.');
  return point;
}
function destination(settings, input) {
  const point = coordinates(input.location);
  const zone = point ? zoneAt(point) : input.zone;
  check(typeof zone === 'string' && Object.hasOwn(zones, zone), 400, 'محدوده خودرو را انتخاب کنید.');
  const { shopLocation, deposit } = settings;
  const key = JSON.stringify([zone, point, deposit.enabled, shopLocation]);
  return { zone, point, key };
}

// Compute a quote BEFORE the synchronous database transaction. Only the server
// knows which point, price and settings a short-lived, session-local ID covers.
async function quoteRescue({ db, services, auth, now }, req) {
  const { session, body } = req;
  permit(session.actor.role === 'customer');
  const { settings } = db.read();
  check(settings.status !== 'offline', 409, 'پذیرش آنلاین متوقف است.');
  const { zone, point, key } = destination(settings, body);
  const quotes = session.rescueQuotes ||= [];
  const recent = quotes.find(q => q.key === key && q.until > now() + 60000 && q.offer.source !== 'unavailable');
  if (recent) return recent.offer;

  const origin = settings.shopLocation;
  let amount = null, minutes = null, source, routeDistanceKm = null;
  if (!settings.deposit.enabled) {
    amount = 0;
    source = 'disabled';
  } else if (zone !== 'city') {
    amount = outsideAmount;
    source = 'fixed';
  } else if (!point || !origin) {
    source = !point ? 'no_pin' : 'no_origin';
  } else {
    const route = origin.lat === point.lat && origin.lng === point.lng
      ? {duration:0,distance:0} : await services.drive(origin, point);
    if (!route || !Number.isFinite(route.duration) || !Number.isFinite(route.distance)) {
      source = 'unavailable'; // No guessed fare, waiver or automatic dispatch on routing failure.
    } else {
      source = 'route';
      const distanceKm = route.distance / 1000;
      // Apply the approved urban 1.5 factor and continuous 7–8 minute floor.
      const calibratedMinutes = calibratedRouteMinutes(route.duration,route.distance);
      minutes = Math.ceil(calibratedMinutes);
      amount = cityAmount(calibratedMinutes);
      routeDistanceKm = Math.round(distanceKm * 100) / 100;
    }
  }
  permit(auth.current(req) === session);
  const status = amount === null ? 'awaiting_route' : amount === 0 ? 'waived' : 'pending';
  const offer = { quoteId: token(), zone, amount, minutes, distanceKm:routeDistanceKm, source, status };
  quotes.unshift({ offer, until: now() + 10 * 60000, key });
  if (quotes.length > 8) quotes.pop();
  return offer;
}

function confirmedDeposit(settings, session, input, now) {
  const { zone, point, key } = destination(settings, input);
  const quote = session.rescueQuotes?.find(q => q.offer.quoteId === input.quoteId);
  check(quote && quote.until > now && quote.key === key && zone === input.zone && quote.offer.amount === input.quotedAmount,
    409, 'موقعیت یا مبلغ نیاز به بررسی دوباره دارد. بیعانه را دوباره ببینید و تأیید کنید.', 'QUOTE_CHANGED');
  const conflict = zoneConflict(zone, input.location?.desc);
  check(!conflict, 400, conflict);
  const { amount, status, minutes, distanceKm, source } = quote.offer;
  const origin = zone === 'city' && settings.shopLocation ? { ...settings.shopLocation, address: settings.address } : null;
  return { point, deposit: { zone, amount, status, minutes, distanceKm, source, origin } };
}

// If there is only a written address or the router failed, an administrator
// can check the drive and enter its duration once, never an arbitrary price.
function confirmDrive(r, minutes, actor, now) {
  permit(actor.role === 'admin');
  check(!r.legacyCheck && !r.report && r.deposit?.zone === 'city' && r.deposit.status === 'awaiting_route' && r.deposit.amount === null,
    409, 'بیعانه این درخواست قبلاً تعیین شده است.');
  check(Number.isSafeInteger(minutes) && minutes >= 0 && minutes <= 1440, 400, 'زمان مسیر را به دقیقه وارد کنید.');
  Object.assign(r.deposit, { minutes, amount: cityAmount(minutes), status: 'pending', source: 'operator', checkedBy: actor.id, checkedAt: now });
  r.updatedAt = now;
}
module.exports = { shopPoint, quoteRescue, confirmedDeposit, confirmDrive };
