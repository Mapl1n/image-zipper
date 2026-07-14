/**
 * app.js — Application entry point
 * Depends on all other modules. Loads last.
 */
(function () {
  'use strict';

  // ---- Init ----
  function init() {
    // Initialize UI controller first (caches DOM)
    IMZ.UIController.init();

    // Initialize other modules
    IMZ.FileHandler.init();
    IMZ.ZipEngine.init();

    // Listen for store changes
    IMZ.ImageStore.onChange(function (count, totalSize) {
      // UI is updated via renderAll after each action,
      // this is a safety net for external changes
    });

    // Register Service Worker (silently fail on file://)
    _registerSW();

    // Initial render
    IMZ.UIController.renderAll();

    console.log('📦 Image Zipper ready');
    console.log('  - ' + (IMZ.Utils.isIOS() ? 'iOS' : 'Desktop/Android') + ' detected');
    console.log('  - Web Share API: ' + (IMZ.Utils.canUseWebShare() ? '✓' : '✗'));
    console.log('  - Web Share (files): ' + (IMZ.Utils.canUseWebShareFiles() ? '✓' : '✗'));
  }

  // ---- Service Worker ----
  function _registerSW() {
    if (!('serviceWorker' in navigator)) return;

    // Only register on same-origin HTTPS (not file://)
    var proto = window.location.protocol;
    if (proto !== 'https:' && proto !== 'http:') {
      console.log('SW: skipping — protocol is ' + proto);
      return;
    }

    // On localhost, http is fine
    if (proto === 'http:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      console.log('SW: skipping — http on non-localhost');
      return;
    }

    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' })
        .then(function (reg) {
          console.log('SW: registered, scope:', reg.scope);
        })
        .catch(function (err) {
          console.log('SW: registration failed:', err.message);
        });
    });
  }

  // ---- Boot ----
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
