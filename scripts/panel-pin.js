'use strict';
// This is an offline setup tool, never a page of the deployed application.
(() => {
  if (!['file:', 'content:'].includes(location.protocol) || window.top !== window || !window.scrypt) return;
  const byId = id => document.getElementById(id);
  const form = document.querySelector('form');
  const submit = form.querySelector('button');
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
  let generation = 0;
  function reset() {
    generation++;
    form.reset();
    byId('admin').value = byId('owner').value = '';
    results.hidden = true;
    form.hidden = submit.disabled = false;
    say('');
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || form.hidden) return;
    const value = digits(byId('pin').value);
    if (!/^\d{6}$/.test(value)) return say('پین باید دقیقاً ۶ رقم باشد.', true);
    if (value !== digits(byId('confirm').value)) return say('دو پین یکسان نیستند.', true);
    const pin = utf8.encode(value);
    const run = ++generation;
    form.hidden = submit.disabled = true;
    form.reset();
    say('در حال ساخت دو مقدار روی همین دستگاه…');
    try {
      const admin = await hash('admin', pin);
      const owner = await hash('owner', pin);
      if (run !== generation) return;
      byId('admin').value = admin;
      byId('owner').value = owner;
      results.hidden = false;
      say('متفاوت بودن دو مقدار طبیعی است؛ پین هر دو یکی است.');
    } catch {
      if (run !== generation) return;
      reset();
      say('ساخت تنظیمات ممکن نشد. فایل را در مرورگر به‌روز روی رایانه باز کنید.', true);
    } finally {
      pin.fill(0);
    }
  });
  for (const button of document.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
      const field = byId(button.dataset.copy);
      try {
        await navigator.clipboard.writeText(field.value);
        say(button.dataset.copy === 'admin' ? 'مقدار مدیر کپی شد.' : 'مقدار مالک کپی شد.');
      } catch {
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
