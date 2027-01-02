const VERSION = 'v112'; // <-- МЕНЯЙТЕ ПРИ КАЖДОМ ОБНОВЛЕНИИ HTML!
const CACHE_NAME = `sds-crm-${VERSION}`;

const APP_STATIC_RESOURCES = [
  './',
  './index.html',
  './xlsx.full.min.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './css/01-base.css',
  './css/02-crm.css',
  './css/03-views.css',
  './css/04-themes.css',
  './css/05-responsive.css',
  './js/01-core.js',
  './js/02-offline.js',
  './js/03-auth.js',
  './js/04-widgets.js',
  './js/05-contacts.js',
  './js/06-journal.js',
  './js/07-tasks.js',
  './js/08-dashboard.js',
  './js/09-rp-cards.js',
  './js/10-sellout.js',
  './js/11-admin.js',
  './js/12-export-import.js',
  './js/13-charts.js',
  './js/14-ui-extras.js',
  './js/15-init.js',
  './js/16-projects.js',
  './js/17-olap.js',
  './js/18-push.js',
  './js/19-planfact-forecast.js'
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

/* ================= PUSH-УВЕДОМЛЕНИЯ (v104) ================= */
const PUSH_API_URL = 'https://script.google.com/macros/s/AKfycbyXJtbZTrE5Z1eO63vdXJBpujPNbsNHAw_-ow6VOTn3i_ZsUrXjuNeGW3JEK5KaFEPm/exec';
const PUSH_DB_NAME = 'sds-push';
const PUSH_STORE = 'kv';

function pdbOpen() {
  return new Promise(function (resolve, reject) {
    var r = indexedDB.open(PUSH_DB_NAME, 1);
    r.onupgradeneeded = function (e) { e.target.result.createObjectStore(PUSH_STORE); };
    r.onsuccess = function (e) { resolve(e.target.result); };
    r.onerror = function () { reject(r.error); };
  });
}
function pdbGet(key) {
  return pdbOpen().then(function (db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(PUSH_STORE, 'readonly');
      var req = tx.objectStore(PUSH_STORE).get(key);
      req.onsuccess = function () { resolve(req.result === undefined ? null : req.result); };
      req.onerror = function () { reject(req.error); };
    });
  });
}
function pdbSet(key, value) {
  return pdbOpen().then(function (db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(PUSH_STORE, 'readwrite');
      tx.objectStore(PUSH_STORE).put(value, key);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  });
}

self.addEventListener('push', function (event) {
  event.waitUntil(handlePushEvent());
});

async function handlePushEvent() {
  try {
    var token = await pdbGet('token');
    if (!token) return; // пользователь не входил или подписка снята
    var res = await fetch(PUSH_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'push.get', token: token })
    });
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!data || !data.ok || !Array.isArray(data.events)) return;
    var shown = (await pdbGet('shownIds')) || [];
    var shownSet = new Set(shown);
    var freshShown = [];
    for (var i = 0; i < data.events.length; i++) {
      var ev = data.events[i];
      if (!ev || !ev.id || shownSet.has(ev.id)) continue;
      try {
        await self.registration.showNotification(ev.title || 'Уведомление', {
          body: ev.body || '',
          tag: ev.id,
          icon: './icon-192.png',
          badge: './icon-192.png',
          data: { section: ev.section || '' }
        });
        freshShown.push(ev.id);
        shownSet.add(ev.id);
      } catch (e) { /* устройство может запретить показ — не роняем цикл */ }
    }
    if (freshShown.length) {
      var arr = Array.from(shownSet);
      if (arr.length > 500) arr = arr.slice(-500); // не даём хранилищу расти бесконечно
      await pdbSet('shownIds', arr);
    }
  } catch (e) { /* нет сети и т.п. — события останутся неотмеченными, сервер покажет их позже */ }
}

self.addEventListener('notificationclick', function (event) {
  var data = (event.notification && event.notification.data) || {};
  event.notification.close();
  event.waitUntil(handleNotificationClick(String(data.section || '')));
});

async function handleNotificationClick(section) {
  var list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (list.length) {
    var client = list[0];
    try { await client.focus(); } catch (e) {}
    if (section) { try { client.postMessage({ type: 'sds-open-section', section: section }); } catch (e) {} }
    return;
  }
  var url = new URL('./index.html', self.location).href;
  try {
    var win = await self.clients.openWindow(url);
    if (win && section) {
      setTimeout(function () { try { win.postMessage({ type: 'sds-open-section', section: section }); } catch (e) {} }, 3000);
    }
  } catch (e) {}
}
