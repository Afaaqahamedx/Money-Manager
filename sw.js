const CACHE_PREFIX = 'my-finance-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v10`;
const CORE_FILES = [
  './', './index.html', './manifest.webmanifest', './favicon.svg',
  './css/theme.css', './css/layout.css', './css/components.css',
  './js/app.js', './js/router.js', './js/db.js', './js/ledger.js', './js/splits.js',
  './js/dom.js', './js/money-input.js', './js/background.js', './js/theme.js',
  './js/excel.js', './js/sync.js', './js/budgets.js', './js/reporting.js', './js/checkin.js', './js/pwa.js',
  './js/screens/home.js', './js/screens/history.js', './js/screens/add.js', './js/screens/splits.js',
  './js/screens/more.js', './js/screens/accounts.js', './js/screens/reports.js',
  './js/screens/checkin.js', './js/screens/settings.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-512-maskable.png', './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const urls = CORE_FILES.map(path => new URL(path, self.registration.scope).href);
    await cache.addAll(urls);
    // SheetJS is a user-preserved local vendor file and may be absent in a fresh source checkout.
    // Cache it when present, but never make installation fail when it is absent.
    try {
      const vendorURL = new URL('./js/vendor/xlsx.full.min.js', self.registration.scope);
      const response = await fetch(vendorURL, { cache: 'no-store' });
      if (response.ok) await cache.put(vendorURL.href, response);
    } catch { /* optional local dependency */ }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const scopeURL = new URL(self.registration.scope);
  if (url.origin !== scopeURL.origin || !url.href.startsWith(scopeURL.href)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(new URL('./index.html', self.registration.scope).href, response.clone());
        }
        return response;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(request)) || (await cache.match(new URL('./index.html', self.registration.scope).href));
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
      return response;
    } catch {
      return new Response('Offline: this resource is not available in the app cache.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
