
// Only the server has a database. This in-memory projection dies on logout or reload.
let snapshot = null;
let csrf = '';
let reading = null;
let generation = 0;
const observers = new Set();
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('emdad-session') : null;
export const currentState = () => snapshot;
export const customer = () => snapshot?.viewer.role === 'customer' ? snapshot.viewer : null;
export function subscribe(fn) {
  observers.add(fn);
  return () => observers.delete(fn);
}
function cleanStorage(includeDrafts) {
  try {
    for (const k of Object.keys(localStorage)) {
      if (/^chb_(store|admin|customer|owner$|tech|my_review_ids)/.test(k)) localStorage.removeItem(k);
    }
    for (const k of Object.keys(sessionStorage)) {
      if (/^chb_(store|admin|customer|owner$|tech|sms_cooldown)/.test(k)) sessionStorage.removeItem(k);
      if (!includeDrafts) continue;
      if (/^chb_(em_draft|prefill_loc|review_draft|my_review_ids)/.test(k)) sessionStorage.removeItem(k);
    }
  } catch { /* storage may be disabled */ }
}
cleanStorage(false);
const TECH_SNAPSHOT='emdad_tech_snapshot_v1';
try {
  const cached=JSON.parse(localStorage.getItem(TECH_SNAPSHOT)||'null');
  if(cached?.state?.viewer?.role==='tech'&&Date.now()-cached.at<4*60*60*1000) snapshot=cached.state;
  else localStorage.removeItem(TECH_SNAPSHOT);
} catch { try { localStorage.removeItem(TECH_SNAPSHOT); } catch {} }
function apply(response) {
  if (!response.state || !response.csrf) return;
  if (response.csrf !== csrf) {
    // Preserve only a recently confirmed Areas pin across this tab's guest →
    // customer sign-in. Never transfer drafts or one customer's pin to another.
    let pin;
    if (snapshot?.viewer.role === 'guest' && response.state.viewer.role === 'customer' &&
        new URLSearchParams(location.hash.split('?')[1]).get('next') === '/emergency') {
      try { pin = JSON.parse(sessionStorage.getItem('chb_prefill_loc:guest')); } catch {}
    }
    if (csrf) cleanStorage(true);
    if (pin?.confirmed && Math.abs(Date.now() - pin.at) < 15 * 60000) {
      const id = encodeURIComponent(response.state.viewer.id || response.state.viewer.phone);
      try { sessionStorage.setItem(`chb_prefill_loc:${id}`, JSON.stringify(pin)); } catch {}
    }
    generation++;
    csrf = response.csrf;
  } else if (snapshot && response.state.__rev <= snapshot.__rev) return;
  snapshot = response.state;
  try {
    if(response.state.viewer.role==='tech') localStorage.setItem(TECH_SNAPSHOT,JSON.stringify({state:response.state,at:Date.now()}));
    else localStorage.removeItem(TECH_SNAPSHOT);
  } catch {}
  for (const fn of observers) fn();
}
async function request(path, body) {
  let response, data;
  try {
    const headers = {};
    if (body) Object.assign(headers, { 'Content-Type':'application/json', 'X-Emdad-CSRF':csrf });
    else if (csrf && snapshot) Object.assign(headers, { 'X-Emdad-Revision':String(snapshot.__rev), 'X-Emdad-CSRF':csrf });
    response = await fetch('/api/' + path, {
      method:body ? 'POST' : 'GET', cache:'no-store', credentials:'same-origin', headers,
      signal:AbortSignal.timeout(body ? 32000 : 10000), body:body ? JSON.stringify(body) : undefined
    });
    data = await response.json();
  } catch {
    if (body) window.dispatchEvent(new Event('emdad-disconnected'));
    throw new Error('پاسخ سرور دریافت نشد. وضعیت را بررسی کنید و بعد دوباره تلاش کنید.');
  }
  if (!response.ok || !data.ok) {
    if (data.code === 'SESSION') invalidate();
    throw Object.assign(new Error(data.error || 'درخواست پذیرفته نشد.'), { code:data.code, status:response.status, currentPrice:data.currentPrice, retryAfter:data.retryAfter });
  }
  return data;
}
export function refreshState() {
  if (reading) return reading;
  const start = generation;
  const promise = request('state').then(data => {
    if (start === generation) apply(data);
  }).finally(() => { if (reading === promise) reading = null; });
  reading = promise;
  return promise;
}
function invalidate() {
  cleanStorage(true);
  try { localStorage.removeItem(TECH_SNAPSHOT); } catch {}
  generation++;
  reading = null;
  snapshot = null;
  csrf = '';
  for (const fn of observers) fn();
  refreshState().catch(() => {});
}
if (channel) channel.onmessage = invalidate;
export async function post(path, body) {
  const start = generation;
  const data = await request(path,body);
  if (start !== generation) throw new Error('حساب تغییر کرده است. وضعیت را دوباره بررسی کنید.');
  apply(data);
  if (['auth/logout','auth/confirm','auth/password'].includes(path)) channel?.postMessage('changed');
  return data;
}
