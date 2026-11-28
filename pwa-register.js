/* pwa-register.js — Online Only: no Service Worker and no offline cache. */
(function () {
  'use strict';
  if (window.__KAFE_PWA_ONLINE_ONLY_V1__) return;
  window.__KAFE_PWA_ONLINE_ONLY_V1__ = true;

  // Remove any older worker registered specifically for this app path.
  if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
    var appScope = new URL('./', window.location.href).href;
    navigator.serviceWorker.getRegistrations().then(function (registrations) {
      registrations.forEach(function (registration) {
        if (registration.scope === appScope || registration.scope.indexOf(appScope) === 0) {
          registration.unregister();
        }
      });
    }).catch(function () {});
  }

  if (!document.querySelector('link[rel="manifest"]')) {
    var link = document.createElement('link');
    link.rel = 'manifest';
    link.href = './manifest.webmanifest';
    document.head.appendChild(link);
  }
})();