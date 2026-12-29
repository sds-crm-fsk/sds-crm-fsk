const VERSION = 'v101'; // <-- МЕНЯЙТЕ ПРИ КАЖДОМ ОБНОВЛЕНИИ HTML!
const CACHE_NAME = `sds-crm-${VERSION}`;

const APP_STATIC_RESOURCES = [
  './',
  './index.html',
  './xlsx.full.min.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting(); // Активируем новый SW сразу
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Кэширую статику...');
      return cache.addAll(APP_STATIC_RESOURCES).catch(err => console.warn('[SW] Не всё удалось закэшировать:', err));
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            console.log('[SW] Удаляю старый кэш:', cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;

  // 0. Не-GET запросы в кэш не попадают
  if (event.request.method !== 'GET') return;

  // 1. Google Apps Script (API) — НЕ КЭШИРУЕМ, данные всегда берём из сети (или из IndexedDB через JS)
  if (url.includes('script.google.com')) return;
  
  // 2. Всё остальное — Network First (сеть, если нет сети — кэш)
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        return caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, networkResponse.clone());
          return networkResponse;
        });
      })
      .catch(() => {
        console.log('[SW] Офлайн, отдаю из кэша:', url);
        return caches.match(event.request).then(res => {
          // Если запрос — это HTML, отдаём главную страницу
          if (!res && event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return res;
        });
      })
  );
});