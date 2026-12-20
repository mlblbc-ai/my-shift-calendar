/* Offline support for نوباتي / MyShifts.
 * The app shell is cached per version. A new version installs in the
 * background and waits; the page shows an "update" button that tells the
 * waiting worker to take over, then reloads. Bump VERSION on every release. */
const VERSION = '1.11.0';
const CACHE = 'myshifts-v' + VERSION;
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'js/i18n.js',
  'js/store.js',
  'js/share.js',
  'js/gcal.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // Bypass the HTTP cache so a new version never caches stale files.
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Cache-first from this version's cache; fall back to the network.
  event.respondWith(
    caches.open(CACHE).then((c) =>
      c.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req))
    )
  );
});
