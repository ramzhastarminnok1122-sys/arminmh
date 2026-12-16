// Remove the former home-screen install/service-worker experience from the public site.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    registrations.forEach(registration => registration.unregister());
  }).catch(() => {});
}
if ('caches' in window) {
  caches.keys().then(keys => Promise.all(keys.filter(key => /^(?:chb-|emdad-)/i.test(key)).map(key => caches.delete(key)))).catch(() => {});
}
