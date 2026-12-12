(function () {
  try {
    if (window.caches) {
      caches.keys().then(function (keys) {
        keys.forEach(function (k) {
          caches.delete(k);
        });
      });
    }
  } catch (e) {}

  if (!('serviceWorker' in navigator)) return;
  var refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
  window.addEventListener('load', function () {
    navigator.serviceWorker
      .register('/sw.js?v=18.0', { scope: '/', updateViaCache: 'none' })
      .then(function (reg) {
        try { reg.update(); } catch (e) {}
      })
      .catch(function () {});
  });
})();
