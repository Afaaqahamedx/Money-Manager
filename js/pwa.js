let deferredInstallPrompt = null;
let registrationPromise = null;
let reloadingForUpdate = false;

export function getInstallState() {
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
  return { available: Boolean(deferredInstallPrompt), installed: Boolean(standalone) };
}

export async function promptInstall() {
  if (!deferredInstallPrompt) return { outcome: 'unavailable' };
  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  await promptEvent.prompt();
  const choice = await promptEvent.userChoice;
  window.dispatchEvent(new Event('mf:install-state-changed'));
  return { outcome: choice?.outcome || 'unknown' };
}

export function initPWA() {
  const status = document.createElement('div');
  status.id = 'connection-status';
  status.className = 'connection-status';
  status.setAttribute('role', 'status');
  status.textContent = 'You are offline · Your saved data is available on this device';
  status.hidden = navigator.onLine;
  document.body.append(status);

  const updateStatus = () => { status.hidden = navigator.onLine; };
  window.addEventListener('online', updateStatus);
  window.addEventListener('offline', updateStatus);

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    window.dispatchEvent(new Event('mf:install-state-changed'));
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    window.dispatchEvent(new Event('mf:install-state-changed'));
  });

  if (!('serviceWorker' in navigator) || !['https:', 'http:'].includes(location.protocol)) return;
  registrationPromise = navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { type: 'classic' })
    .then(registration => {
      const announce = worker => {
        if (worker && navigator.serviceWorker.controller) {
          window.dispatchEvent(new CustomEvent('mf:update-ready', { detail: { worker } }));
        }
      };
      announce(registration.waiting);
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        installing?.addEventListener('statechange', () => {
          if (installing.state === 'installed') announce(registration.waiting || installing);
        });
      });
      return registration;
    })
    .catch(() => null); // app remains usable if service workers are unavailable

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadingForUpdate) return;
    reloadingForUpdate = true;
    location.reload();
  });
  return registrationPromise;
}
