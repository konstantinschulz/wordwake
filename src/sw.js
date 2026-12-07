// Service worker for Wordwake. The build (vite.config.ts) fills in the
// placeholders below. Strategy:
//   * app shell (HTML, JS, CSS, icons): precached on install, cache-first
//   * word lists (words/*.json): cached the first time they are fetched
//   * page navigations: network first, so updates arrive, cache when offline

const APP_CACHE = 'wordwake-app-__APP_VERSION__';
const WORDS_CACHE = 'wordwake-words-__WORDS_VERSION__';
const SHELL = __SHELL__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('wordwake-') && k !== APP_CACHE && k !== WORDS_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(APP_CACHE).then((cache) => cache.put('./', copy));
          return response;
        })
        .catch(() => caches.match('./', { cacheName: APP_CACHE })),
    );
    return;
  }

  const cacheName = url.pathname.includes('/words/') ? WORDS_CACHE : APP_CACHE;
  event.respondWith(
    caches.open(cacheName).then((cache) =>
      cache.match(request, { ignoreSearch: true }).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) cache.put(request, response.clone());
            return response;
          }),
      ),
    ),
  );
});
