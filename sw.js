/* AR Tugas — sw.js
 * Service worker: cache-first dengan cache bernama versi.
 * Semua berkas aplikasi di-precache saat install agar offline penuh.
 * Versi baru: naikkan nama cache (ar-tugas-cache-v4, ...) lalu SW baru
 * mengambil alih segera (skipWaiting + clients.claim). Saat aktivasi,
 * HANYA cache milik AR Tugas sendiri (awalan "ar-tugas-cache-") yang
 * dihapus — cache aplikasi lain di origin yang sama tidak pernah disentuh.
 * Pencarian respons (fetch handler) juga dibatasi pada cache AR Tugas
 * sendiri lewat caches.open(CACHE_NAME), termasuk fallback navigasi.
 */
'use strict';

var CACHE_NAME = 'ar-tugas-cache-v3';
var CACHE_PREFIX = 'ar-tugas-cache-';

var PRECACHE_URLS = [
  './',
  'index.html',
  'styles.css',
  'js/tasks.js',
  'js/store.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(PRECACHE_URLS);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (names) {
        return Promise.all(
          names.map(function (name) {
            if (name.indexOf(CACHE_PREFIX) === 0 && name !== CACHE_NAME) {
              return caches.delete(name);
            }
            return Promise.resolve(false);
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      /* Pencarian dibatasi pada cache AR Tugas sendiri — bukan
       * caches.match() global yang menelusuri seluruh cache origin. */
      return cache.match(request, { ignoreSearch: true }).then(function (cached) {
        if (cached) return cached;
        return fetch(request)
          .then(function (response) {
            /* Simpan salinan untuk permintaan berikutnya (runtime caching). */
            if (response && response.ok && request.url.indexOf('http') === 0) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(function () {
            /* Offline dan tidak ada di cache: untuk navigasi, sajikan
             * index dari cache AR Tugas sendiri. */
            if (request.mode === 'navigate') {
              return cache.match('index.html');
            }
            return new Response('', {
              status: 504,
              statusText: 'Offline dan tidak tersedia di cache',
            });
          });
      });
    })
  );
});
