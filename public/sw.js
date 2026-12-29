// IronPulse OS — Lightweight Offline-Ready Service Worker
const CACHE_NAME = 'ironpulse-os-v2';
const MAX_CACHE_ENTRIES = 60;
const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/images/ironpulse-logo.jpg'
];

async function trimCache(cache) {
  try {
    const keys = await cache.keys();
    const assetKeys = keys.filter((k) => new URL(k.url).pathname.startsWith('/assets/'));
    if (assetKeys.length > MAX_CACHE_ENTRIES) {
      const drop = assetKeys.slice(0, assetKeys.length - MAX_CACHE_ENTRIES);
      await Promise.all(drop.map((k) => cache.delete(k)));
    }
  } catch {
    // Ignore trim failures
  }
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Only handle same-origin HTTP(S) requests; leave Firebase/Google Auth/Fonts/assetlinks untouched
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/.well-known/')) return;
  if (url.pathname === '/sw.js') return;

  // HTML navigations: network-first with cached shell fallback for offline launches
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !url.search.includes('portal=') && !url.search.includes('agent=')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Hashed Vite assets & images: stale-while-revalidate with bounded cache pruning
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/images/') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const network = fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches
                .open(CACHE_NAME)
                .then(async (cache) => {
                  await cache.put(req, copy);
                  await trimCache(cache);
                })
                .catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
