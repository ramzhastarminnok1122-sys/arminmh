// /app/ is the manifest launch path. Also recognize older installations,
// iOS home-screen launches and deep links opened in the standalone window.
export const customerApp = /^\/app(?:\/|$)/.test(location.pathname) || navigator.standalone === true ||
  ['standalone','minimal-ui','fullscreen'].some(m => matchMedia(`(display-mode: ${m})`).matches);
if (customerApp) document.documentElement.classList.add('customer-app');
