(function () {
  // The page is usable for a phone call even if a required JS chunk fails.
  var launch = document.getElementById('launch');
  var retry = document.getElementById('try-again');
  if (launch && retry) {
    retry.onclick = function (event) { event.preventDefault(); window.location.reload(); };
    setTimeout(function () {
      if (!launch.hidden && !launch.dataset.active) launch.classList.add('failed');
    }, navigator.onLine ? 10000 : 0);
  }
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', function () {
    // Don't reload in the middle of an address, order or payment when the
    // worker updates. The next navigation always gets the current HTML.
    navigator.serviceWorker.register('/sw.js?v=18.8.0', { scope: '/', updateViaCache: 'none' }).catch(function () {});
  });
})();
