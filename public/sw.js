// Keeps the player itself available offline. Streams, the station list and
// artwork are on SomaFM's origins and are never touched.
const CACHE = 'radio-v2';
const SHELL = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/fonts/comfortaa-latin-500-normal.woff2',
  '/fonts/comfortaa-latin-600-normal.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// Network first, so a deploy shows on the next load without bumping CACHE.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          // One copy of the player, whatever query it was opened with: with several, offline
          // could show an older one.
          const key = new URL(request.url).pathname === '/' ? '/' : request;
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(key, copy)));
        }
        return response;
      })
      .catch(async () =>
        (await caches.match(request, { ignoreSearch: true }))
        // Any page address opens the player, not only the exact one that was cached.
        ?? (request.mode === 'navigate' ? await caches.match('/') : undefined)
        ?? Response.error()),
  );
});
