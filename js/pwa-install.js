/**
 * FOX Barber Club — True Installable PWA Engine (Android, Windows, Mac & iOS Guide)
 */
(function () {
  'use strict';
  let deferredPrompt = null;

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    document.querySelectorAll('.pwa-install-trigger').forEach(b => { b.style.display = 'inline-flex'; });
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    const ban = document.getElementById('installBanner');
    if (ban) ban.style.display = 'none';
  });

  window.FOX_INSTALL_PWA = async function () {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const res = await deferredPrompt.userChoice;
      if (res && res.outcome === 'accepted') {
        const ban = document.getElementById('installBanner');
        if (ban) ban.style.display = 'none';
      }
      deferredPrompt = null;
      return;
    }
    // Fallback guide modal for iOS Safari / already installed / desktop
    const m = document.getElementById('iosInstallModal');
    if (m) m.classList.add('open');
  };
})();
