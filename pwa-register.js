/* pwa-register.js — Online Only PWA registration; no offline cache. */
(function () {
  'use strict';

  // Keep the manifest and worker scoped to this GitHub Pages repository path.
  var manifest = document.querySelector('link[rel="manifest"]');
  if (!manifest) {
    manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = new URL('./manifest.webmanifest', window.location.href).href;
    document.head.appendChild(manifest);
  }

  if (!('serviceWorker' in navigator)) {
    console.warn('[Kafe PWA] Service workers are not supported in this browser.');
    return;
  }

  function registerOnlineOnlyWorker() {
    var workerUrl = new URL('./sw.js', window.location.href);
    var appScope = new URL('./', window.location.href);

    navigator.serviceWorker.register(workerUrl.href, {
      scope: appScope.pathname,
      updateViaCache: 'none'
    }).then(function (registration) {
      registration.update().catch(function () {});
      console.log('[Kafe PWA] Online-only service worker registered:', registration.scope);
    }).catch(function (error) {
      console.error('[Kafe PWA] Service worker registration failed:', error);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', registerOnlineOnlyWorker, { once: true });
  } else {
    registerOnlineOnlyWorker();
  }
})();
