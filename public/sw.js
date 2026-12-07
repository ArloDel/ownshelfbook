// Offline support. Files under /assets/ carry a hash in their name, so a cached copy never goes stale;
// the page itself is fetched fresh when online and served from the cache when not.
// ponytail: hand-written, no precache manifest; vite-plugin-pwa if update prompts or finer caching are ever needed.
// Module scripts are asked for with an Origin header the cached copies lack; Vary must not split them.
const CACHE = 'ownshelfbook-v1';
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      // The scripts and styles the page starts with, so the first offline visit works too.
      const html = await (await cache.match('/')).text();
      await cache.addAll([...new Set(html.match(/\/assets\/[^"']+/g) ?? [])]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Book lookups and covers from other sites go to the network as they are.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req, { ignoreVary: true }).then(
        (hit) =>
          hit ??
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? '/' : req, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(req.mode === 'navigate' ? '/' : req, { ignoreVary: true })) ?? Response.error()),
  );
});
