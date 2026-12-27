const CACHE_NAME = 'engboost-shell-v3';
const APP_SHELL = [
  './',
  './index.html',
  './engboost.html',
  './manifest.json',
  './css/styles.css',
  './js/utils.js',
  './js/data.js',
  './js/state.js',
  './js/speech.js',
  './js/ui.js',
  './js/cloud-sync.js',
  './js/views/dashboard.js',
  './js/views/daily.js',
  './js/views/vocab.js',
  './js/views/grammar.js',
  './js/views/practice.js',
  './js/views/speaking.js',
  './js/modals.js',
  './js/app.js'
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
  const url = new URL(event.request.url);

  // Network-only for GitHub API so sync never returns stale cached data
  if (url.hostname === 'api.github.com') {
    event.respondWith(fetch(event.request));
    return;
  }

  // App shell: Network-first, fallback to cache when offline
  if (event.request.method === 'GET' && url.origin === self.location.origin) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return res;
        })
        .catch(() => caches.match(event.request))
    );
  }
});
