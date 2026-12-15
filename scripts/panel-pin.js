'use strict';
// This is an offline setup tool, never a page of the deployed application.
(() => {
  if (!['file:', 'content:'].includes(location.protocol) || window.top !== window || !window.scrypt) return;
  const byId = id => document.getElementById(id);
  const form = document.querySelector('form');
  const submit = form.querySelector('button[type=submit]');
  const results = byId('results');
  const digits = value => value.replace(/[۰-۹٠-٩]/g, n => String(n.charCodeAt(0) & 15));
  const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const utf8 = new TextEncoder();
  // scrypt-js yields thousands of times. Queue local tasks rather than incur a
  // browser's nested timer delay on each one. No PIN or hash goes on the channel.
  if (!window.setImmediate && window.MessageChannel) {
    const { port1, port2 } = new MessageChannel();
    const tasks = [];
    port1.onmessage = () => tasks.shift()();
    window.setImmediate = task => { tasks.push(task); port2.postMessage(null); };
  }
  function say(message, error = false) {
    byId('status').textContent = message;
    byId('status').classList.toggle('error', error);
  }
  // Must match the role-bound p1 encoding checked by backend/common.js.
  async function hash(role, pin) {
    const salt = `p1.${role}.${encode(crypto.getRandomValues(new Uint8Array(32)))}`;
    const key = await window.scrypt.scrypt(pin, utf8.encode(salt), 32768, 8, 3, 64);
    return `${salt}.${encode(key)}`;
  }
  const mobile = raw => digits(raw).replace(/[\s-]/g,'').replace(/^(?:\+98|0098|98)(?=9)/,'0');
  const read = id => byId(id).value.trim();
  function invalid(id, message) {
    const field = byId(id);
    const group = field.closest('details');
    if (group) group.open = true;
    say(message, true);
    field.focus();
    byId('status').scrollIntoView({block:'nearest'});
    return null;
  }
  function readSettings() {
    const admin = mobile(read('phone'));
    const owner = read('ownerPhone') ? mobile(read('ownerPhone')) : admin;
    if (!/^09\d{9}$/.test(admin)) return invalid('phone','شمارهٔ موبایل را با ۰۹ و در ۱۱ رقم وارد کنید.');
    if (!/^09\d{9}$/.test(owner)) return invalid('ownerPhone','شمارهٔ مالک درست نیست.');
    const settings = { ADMIN_PHONE:admin, OWNER_PHONE:owner };
    for (const [id, key] of [['sms','KAVENEGAR_API_KEY'],['template','KAVENEGAR_TEMPLATE'],['merchant','ZIBAL_MERCHANT']]) {
      if (!read(id)) continue;
      if (!/^[!-~]{1,1024}$/.test(read(id))) return invalid(id,'این مقدار را بدون فاصله از پنل سرویس کپی کنید.');
      settings[key] = read(id);
    }
    if (settings.ZIBAL_MERCHANT === 'zibal') return invalid('merchant','کد آزمایشی برای پرداخت واقعی کار نمی‌کند.');
    if (settings.ZIBAL_MERCHANT && !read('origin')) return invalid('origin','برای درگاه، آدرس سایت را هم بنویسید.');
    const address = read('origin');
    if (address) {
      try {
        const url = new URL(address.includes('://') ? address : 'https://' + address);
        if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
            !url.hostname.includes('.') || url.origin.length > 1024) throw Error();
        settings.APP_ORIGIN = url.origin;
      } catch {
        return invalid('origin','فقط آدرس اصلی سایت را با https:// وارد کنید، بدون نام صفحه.');
      }
    }
    return settings;
  }
  byId('business').addEventListener('click', () => {
    byId('phone').value = byId('business').querySelector('bdi').textContent;
    byId('phone').focus();
  });
  let generation = 0;
  function reset() {
    generation++;
    form.reset();
    for (const id of ['setup','admin','owner']) {
      byId(id).value = '';
      byId(id).type = 'password';
    }
    for (const group of document.querySelectorAll('details')) group.open = false;
    byId('included').textContent = '';
    results.hidden = true;
    form.hidden = submit.disabled = false;
    say('');
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || form.hidden) return;
    const value = digits(byId('pin').value);
    if (!/^\d{6}$/.test(value)) return invalid('pin','رمز باید دقیقاً ۶ رقم باشد.');
    if (value !== digits(byId('confirm').value)) return invalid('confirm','دو رمز یکسان نیستند.');
    const settings = readSettings();
    if (!settings) return;
    const pin = utf8.encode(value);
    const run = ++generation;
    form.hidden = submit.disabled = true;
    form.reset();
    say('در حال ساخت کد روی همین دستگاه…');
    try {
      settings.ADMIN_PASSWORD_HASH = await hash('admin', pin);
      settings.OWNER_PASSWORD_HASH = await hash('owner', pin);
      if (run !== generation) return;
      byId('admin').value = settings.ADMIN_PASSWORD_HASH;
      byId('owner').value = settings.OWNER_PASSWORD_HASH;
      // The PIN never goes into the setup code. The provider keys do; treat
      // this value like a password. No browser storage, network or URL state.
      byId('setup').value = 'e1.' + encode(utf8.encode(JSON.stringify(settings)));
      const missing = [];
      if (!settings.KAVENEGAR_API_KEY) missing.push('کلید کاوه‌نگار');
      if (!settings.ZIBAL_MERCHANT) missing.push('کد زیبال');
      if (!settings.APP_ORIGIN) missing.push('آدرس سایت');
      byId('included').textContent = missing.length ?
        'این موارد در کد نیست و باید از قبل در لیارا تنظیم شده باشد: ' + missing.join('، ') + '.' :
        'تنظیمات مدیر، مالک، پیامک و پرداخت در کد قرار گرفت.';
      results.hidden = false;
      say('');
      window.scrollTo(0,0);
    } catch {
      if (run !== generation) return;
      reset();
      say('ساخت تنظیمات ممکن نشد. فایل را در مرورگر به‌روز روی رایانه باز کنید.', true);
    } finally {
      pin.fill(0);
    }
  });
  for (const button of document.querySelectorAll('[data-copy]')) {
    const key = button.dataset.copy;
    const field = byId(key);
    button.addEventListener('click', async () => {
      if (!field.value || results.hidden) return;
      try {
        await navigator.clipboard.writeText(field.value);
        say(key === 'setting' ? 'نام کپی شد.' : 'مقدار کپی شد. آن را فقط در لیارا وارد کنید.');
      } catch {
        // Some browsers disable the clipboard API for local files.
        if (key !== 'setting') {
          field.type = 'text';
          field.addEventListener('blur', () => { field.type = 'password'; }, {once:true});
        }
        field.focus();
        field.select();
        say('مقدار انتخاب شد. از گزینهٔ «کپی» دستگاه استفاده کنید.');
      }
    });
  }
  byId('clear').addEventListener('click', reset);
  window.addEventListener('pagehide', reset);
  reset();
})();
