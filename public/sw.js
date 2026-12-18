/* Service worker — écrit à la main (décision D4, docs/05-DECISIONS.md).
 * Stratégies :
 *  - navigations : réseau d'abord, repli cache (page offline incluse) ;
 *  - assets hashés (/assets/…) : cache d'abord (immutables) ;
 *  - reste même origine : stale-while-revalidate ;
 *  - le shell et les ressources de1re page sont pré-cachés sur demande
 *    (message 'precache' envoyé par l'app une fois la page contrôlée).
 */
const CACHE_VERSION = 'sim-v61'; // bump unique — livraison spéc8 (8 étapes)
const SHELL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const urls = event.data && event.data.type === 'precache' ? event.data.urls : null;
  if (Array.isArray(urls)) {
    event.waitUntil(
      caches.open(CACHE_VERSION).then((cache) =>
        Promise.all(
          urls.map((u) =>
            fetch(u, { credentials: 'same-origin' })
              .then((r) => (r.ok ? cache.put(u, r) : undefined))
              .catch(() => undefined),
          ),
        ),
      ),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigation : réseau d'abord (contenu frais), repli cache puis page offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put('./', copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match('./').then((r) => r || Response.error())),
    );
    return;
  }

  // Assets de build (hashés, immuables) : cache d'abord.
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => undefined);
            return res;
          }),
      ),
    );
    return;
  }

  // Reste : stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});
