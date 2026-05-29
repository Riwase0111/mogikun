// キャッシュ名（更新時はバージョンを変える）
const cacheName = 'sf-exam-v5';

// キャッシュするファイル一覧
const cacheFiles = [
  './index.html',
  './style.css',
  './app.js',
  './data/certified-admin.js',
  './manifest.json'
];

// インストール時にファイルをキャッシュ
self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(cacheName).then(function(cache) {
      return cache.addAll(cacheFiles);
    })
  );
});

// フェッチ時にキャッシュから返す（オフライン対応）
self.addEventListener('fetch', function(event) {
  event.respondWith(
    caches.match(event.request).then(function(response) {
      return response || fetch(event.request);
    })
  );
});

// 古いキャッシュを削除
self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(key) {
          return key !== cacheName;
        }).map(function(key) {
          return caches.delete(key);
        })
      );
    })
  );
});
