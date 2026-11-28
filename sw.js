// Service worker: tài nguyên tĩnh cache-first (có đổi phiên bản), lessons.json network-first, fallback cache.
const VERSION = 'v1.0.12';
const STATIC_CACHE = 'san-tap-static-' + VERSION;
const DATA_CACHE = 'san-tap-data-' + VERSION;
const STATIC_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(cache => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => (k.startsWith('san-tap-static-') || k.startsWith('san-tap-data-')) && k !== STATIC_CACHE && k !== DATA_CACHE)
        .map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // font Google: để trình duyệt tự xử lý
  if (url.pathname.includes('/audio/')) return; // file âm thanh: luôn tải trực tiếp (Safari cần yêu cầu Range)

  if (url.pathname.endsWith('/lessons.json')) {
    // network-first, fallback cache
    event.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(DATA_CACHE).then(c => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // cache-first cho tài nguyên tĩnh
  event.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(STATIC_CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
