const CACHE_NAME = 'engboost-shell-v10';
const APP_SHELL = ['./', './index.html', './manifest.json'];

const NETWORK_ONLY_HOSTS = [
  'api.github.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firestore.googleapis.com'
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

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'PRECACHE_URLS' && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) =>
        Promise.all(
          data.urls.map((url) =>
            fetch(url, { credentials: 'same-origin' })
              .then((res) => {
                if (res.ok) return cache.put(url, res);
                return undefined;
              })
              .catch(() => undefined)
          )
        )
      )
    );
  }
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never cache Auth, Firestore, GitHub API, or local REST API traffic
  if (
    NETWORK_ONLY_HOSTS.some((host) => url.hostname.endsWith(host)) ||
    url.pathname.startsWith('/api/')
  ) {
    event.respondWith(fetch(event.request));
    return;
  }

  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // Hashed Vite assets under /assets/: Cache-First (matched by URL, ignoring Vary) for instant offline boot
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(event.request.url, { ignoreVary: true }).then((cached) => {
          if (cached) return cached;
          return fetch(event.request).then((res) => {
            if (res.ok) {
              cache.put(event.request.url, res.clone());
            }
            return res;
          });
        })
      )
    );
    return;
  }

  // HTML navigation & app shell: Network-First with offline fallback to cached URL / index.html
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      fetch(event.request)
        .then((res) => {
          if (res.ok) {
            cache.put(event.request.url, res.clone());
          }
          return res;
        })
        .catch(() =>
          cache.match(event.request.url, { ignoreVary: true }).then((hit) => {
            if (hit) return hit;
            if (event.request.mode === 'navigate') {
              return cache.match('./index.html', { ignoreVary: true });
            }
            return undefined;
          })
        )
    )
  );
});
