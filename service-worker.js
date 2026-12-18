// 離線快取：收訊不好時也能開啟。改版時請更新 CACHE_VERSION。
const CACHE_VERSION = 'v1.1.0';
const CACHE = `wanlong-${CACHE_VERSION}`;
const CORE = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload'：略過瀏覽器的暫存，確保抓到的是新版檔案
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(CORE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('wanlong-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 先抓網路上的最新版（等最多 4 秒），抓到就存起來；沒網路或太慢才用手機裡存的版本。
const NET_TIMEOUT = 4000;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const network = fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NET_TIMEOUT));
      const res = await Promise.race([network, timeout]);
      if (res) return res;
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) {
        event.waitUntil(network); // 背景繼續抓，抓到就存起來
        return cached;
      }
      return (await network) || cache.match('./index.html');
    })
  );
});
