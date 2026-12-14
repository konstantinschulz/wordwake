// Service worker for Wordwake. The build (vite.config.ts) fills in the
// placeholders below. Strategy:
//   * app shell (HTML, JS, CSS, icons): precached on install, cache-first
//   * word lists (words/*.json): cached the first time they are fetched
//   * page navigations: network first, so updates arrive, cache when offline
//   * one gentle reminder after a break, if the player turned it on: the
//     browser wakes the worker now and then (periodicsync), see reminder.js,
//     or the optional push server sends an empty push (worker/)

const APP_CACHE = 'wordwake-app-__APP_VERSION__';
const WORDS_CACHE = 'wordwake-words-__WORDS_VERSION__';
const SHELL = __SHELL__;

// __REMINDER__ (src/lib/reminder.js, filled in by the build)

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
            .filter((k) => k.startsWith('wordwake-') && k !== APP_CACHE && k !== WORDS_CACHE && k !== META_CACHE)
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

self.addEventListener('periodicsync', (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(remind());
});

/** Shows the reminder once per break, if it is on and the last round is long enough ago. */
async function remind() {
  const cache = await caches.open(META_CACHE);
  const hit = await cache.match(META_URL);
  const meta = hit ? await hit.json() : undefined;
  if (!shouldRemind(meta, new Date())) return;
  await show(cache, meta);
}

/** Shows a joke and notes the break it was for. */
async function show(cache, meta) {
  const teaser = pickTeaser(Math.random());
  await self.registration.showNotification(teaser.title, {
    body: teaser.body,
    icon: './icons/icon-192.png',
    tag: SYNC_TAG,
  });
  if (meta?.lastPlayed) await cache.put(META_URL, new Response(JSON.stringify({ ...meta, remindedFor: meta.lastPlayed })));
}

// The push server decided it is time (it sends no data): pick a joke and show
// it. Every push must show something, or Safari ends the subscription.
self.addEventListener('push', (event) => {
  event.waitUntil(
    caches
      .open(META_CACHE)
      .then((cache) => cache.match(META_URL).then((hit) => (hit ? hit.json() : undefined)).then((meta) => show(cache, meta))),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windows) => (windows[0] ? windows[0].focus() : self.clients.openWindow('./'))),
  );
});
