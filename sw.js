/* Pulse Terminal Service Worker
 * - Makes Pulse Terminal installable on Android Chrome and Desktop Chrome/Edge.
 * - Caches static UI assets for fast reloads (stale-while-revalidate).
 * - Never caches live market, broker, or /api/* responses.
 */

const CACHE_NAME = 'pulse-terminal-static-v3';

const isStaticAsset = (url) => {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.includes('/api/')) return false;
  if (url.pathname.includes('/demo-data/')) return false;
  return /\.(?:js|css|html|svg|png|woff2?|webmanifest|ico)$/i.test(url.pathname) || url.pathname.endsWith('/');
};

const shouldCache = (res, req, url) => {
  if (!res || !res.ok || res.status !== 200 || res.type !== 'basic') return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const isDoc = req.mode === 'navigate' || /\.html?$/i.test(url.pathname) || url.pathname.endsWith('/');
  // Never cache 404/fallback HTML pages under CSS/JS/font/image/manifest cache keys
  if (!isDoc && ct.includes('text/html')) return false;
  return true;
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
          if (shouldCache(res, req, url)) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./')))
    );
    return;
  }

  // Static UI assets: stale-while-revalidate (never cache 404 or HTML fallback responses)
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const network = fetch(req)
            .then((res) => {
              if (shouldCache(res, req, url)) cache.put(req, res.clone());
              return res;
            })
            .catch(() => cached);
          return cached || network;
        })
      )
    );
  }
});
