// sw.js — The Standing Table service worker (v25)
// Own files: network-first. Static CDNs only: cache-first.
// API calls (Supabase or anything else): NEVER touched — straight to the network.
const CACHE = 'standing-table-v25';

// only these hosts are safe to cache-first (version-pinned static assets)
const STATIC_HOSTS = ['unpkg.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // which version is the newest: always asked for, never answered from a saved copy
  if (url.origin === location.origin && url.pathname === '/version.json') return;

  if (url.origin === location.origin && /\/app\.[0-9a-f]{12}\.js$/.test(url.pathname)) {
    // the built app file has its content hash in its name, so it never changes: cache-first
    e.respondWith(
      caches.match(e.request).then(
        (m) =>
          m ||
          fetch(e.request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              // keep only the newest app file: drop the copies left by earlier updates
              caches.open(CACHE).then((c) =>
                c.put(e.request, copy).then(() =>
                  c.keys().then((ks) =>
                    Promise.all(ks.filter((k) => k.url !== e.request.url && /\/app\.[0-9a-f]{12}\.js$/.test(new URL(k.url).pathname)).map((k) => c.delete(k)))
                  )
                )
              );
            }
            return res;
          })
      )
    );
  } else if (url.origin === location.origin) {
    // own files: network-first (fresh updates), cache fallback (offline)
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(e.request).then((m) => m || caches.match('./index.html'))
        )
    );
  } else if (STATIC_HOSTS.includes(url.hostname)) {
    // pinned static assets: cache-first
    e.respondWith(
      caches.match(e.request).then(
        (m) =>
          m ||
          fetch(e.request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(e.request, copy));
            }
            return res;
          })
      )
    );
  }
  // anything else (Supabase, future APIs): untouched — browser goes straight to the network
});

// tapping an alert brings the app to the front, or opens it
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => (ws[0] ? ws[0].focus() : self.clients.openWindow('/'))));
});
