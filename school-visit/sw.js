// 학부모 방문 QR: 바로가기(앱 설치)를 위한 서비스 워커.
// 저장(캐시)은 하지 않습니다. 항상 최신 화면을 그대로 보여 줍니다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(fetch(e.request));
});
