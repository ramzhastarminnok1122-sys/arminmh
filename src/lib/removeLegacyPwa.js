// Remove the former home-screen install/service-worker experience from the public site.
if (!location.pathname.startsWith('/staff/')) {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(registrations => {
      registrations.filter(registration=>!new URL(registration.scope).pathname.startsWith('/staff/')).forEach(registration => registration.unregister());
    }).catch(() => {});
  }
  if ('caches' in window) {
    caches.keys().then(keys => Promise.all(keys.filter(key => /^(?:chb-|emdad-)/i.test(key)&&key!=='emdad-staff-shell-v1').map(key => caches.delete(key)))).catch(() => {});
  }
}
