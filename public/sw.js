// 별무리 찬양 콘티 서비스 워커 — 범위는 '/conti/' 안에서만.
// 앱 껍데기는 캐시해 두고(오프라인에서도 열림), 데이터(Supabase)는 건드리지 않는다.
const VERSION = 'conti-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('conti-') && k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // Supabase 등 바깥 요청은 그대로
  if (!url.pathname.startsWith('/conti/')) return;             // 다른 앱 요청은 가로채지 않는다

  // 화면 이동은 네트워크 먼저 (새 배포를 바로 받는다)
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(VERSION);
        cache.put(req, fresh.clone()).catch(() => {});
        return fresh;
      } catch {
        const cache = await caches.open(VERSION);
        return (await cache.match(req)) || (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  // 그 밖의 앱 파일은 네트워크 먼저, 실패하면 캐시
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const fresh = await fetch(req);
      if (fresh.ok) cache.put(req, fresh.clone()).catch(() => {});
      return fresh;
    } catch {
      const hit = await cache.match(req);
      return hit || Response.error();
    }
  })());
});
