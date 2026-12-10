// 銀家麻將 — 離線快取（網頁先抓新版，抓不到才用快取；圖片用快取優先）
const CACHE = 'yinjia-mj-v61b';
const CORE = ['./', './index.html', './config.js', './manifest.webmanifest', './assets/logo-mark.webp', './assets/lobby.webp', './assets/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => { })); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // Firebase、Google、LINE 等外部請求不快取
  if (/\.(mp3|m4a|ogg)$/.test(u.pathname)) return;   // 音樂檔交給瀏覽器（分段下載），不經快取
  if (u.pathname.includes('/assets/')) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request, { cache: 'no-cache' }).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return res; })));
  } else {
    e.respondWith(fetch(e.request).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return res; }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
  }
});
