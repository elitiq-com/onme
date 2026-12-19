// ONME service worker (D43). Hand-written, no library.
// The build (scripts/sw-plugin.mjs) replaces the two placeholders below with the
// precache list and a cache version, so a new deploy gets a new cache.
// Every URL is resolved against the worker's scope, so it works under any sub-path.
const VERSION = '__SW_VERSION__'
const PRECACHE = '__SW_PRECACHE__'
const CACHE = `onme-${VERSION}`

const scoped = (path) => new URL(path, self.registration.scope).href

self.addEventListener('install', (event) => {
  // No skipWaiting here: a waiting worker lets the page offer "new catalog, reload".
  // A fresh HTTP cache entry may still point to the previous deployment's bundle.
  const requests = PRECACHE.map((path) => new Request(scoped(path), { cache: 'reload' }))
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(requests)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('onme-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  if (req.mode === 'navigate') {
    // Network first, so a reload online always sees the newest deploy; cache when offline.
    event.respondWith(
      fetch(req).catch(() => caches.match(scoped('index.html'), { cacheName: CACHE }).then((r) => r || Response.error())),
    )
    return
  }

  // Cache first for everything else (hashed assets never change under the same name).
  event.respondWith(
    caches.match(req, { cacheName: CACHE, ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})
