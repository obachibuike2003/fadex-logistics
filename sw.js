/* v6: HTML pages are now served NETWORK-FIRST so the API base URL baked into
   admin.html/track.html/client.html is never served stale from cache (a stale
   page pointing at the old backend was causing "order does not save"). Static
   assets stay cache-first for speed. */
const CACHE_NAME = 'fadex-shell-v6';
const APP_SHELL = [
  '/',
  '/index.html',
  '/track.html',
  '/login.html',
  '/assets/i18n.js',
  '/assets/LOGO.jpeg',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) return; // never cache live order/tracking data

  // Network-first for HTML pages so the API base URL / markup is never stale.
  const isHTML = request.mode === 'navigate'
    || (request.headers.get('accept') || '').includes('text/html')
    || url.pathname === '/'
    || url.pathname.endsWith('.html');

  if (isHTML) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request).then((c) => c || caches.match('/index.html')))
    );
    return;
  }

  // Cache-first for static assets (css/js/images/fonts).
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
