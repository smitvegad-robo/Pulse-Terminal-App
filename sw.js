/* Pulse Terminal Service Worker
 * - Makes Pulse Terminal installable on Android Chrome and Desktop Chrome/Edge.
 * - Caches static UI assets for fast reloads (stale-while-revalidate).
 * - Never caches live market, broker, or /api/* responses.
 */

const CACHE_NAME = 'pulse-terminal-static-v1';

const isStaticAsset = (url) => {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.includes('/api/')) return false;
  if (url.pathname.includes('/demo-data/')) return false;
  return /\.(?:js|css|html|svg|png|woff2?|webmanifest|ico)$/i.test(url.pathname) || url.pathname.endsWith('/');
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll([
        './',
        './manifest.webmanifest',
        './icon.svg',
        './pwa-192x192.png',
        './pwa-512x512.png',
        './apple-touch-icon.png',
      ]).catch(() => undefined)
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache live market, broker, SSE, or API requests
  if (url.pathname.includes('/api/') || url.pathname.includes('/demo-data/')) {
    return;
  }

  // Navigation requests: network first with cached fallback for fast/offline launch
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./')))
    );
    return;
  }

  // Static UI assets: stale-while-revalidate
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const network = fetch(req)
            .then((res) => {
              if (res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => cached);
          return cached || network;
        })
      )
    );
  }
});
