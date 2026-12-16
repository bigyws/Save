// 자전거 속도계: 한 번 열면 인터넷 없이도 열리도록 저장
const CACHE = 'bike-speedo-test-v53';
const FILES = ['./', './index.html', './native.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('bike-speedo-test-')).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// 새 버전을 먼저 받고, 안 되면 저장된 것으로
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 폰 브라우저 저장본(HTTP 캐시)을 건너뛰고 서버에 새 버전이 있는지 꼭 확인
  e.respondWith(fetch(req.url, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))));
});
