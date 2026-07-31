/*
 * 我的人生管理局 · Service Worker
 * 作用：缓存应用外壳（index.html / manifest / 图标），实现「添加到主屏幕」后
 *       离线也能打开；AI 接口 /api/* 永远走网络，不缓存。
 * 版本号变更即触发更新（先清旧缓存再装新壳）。
 */
var CACHE = 'rsglj-v1';
var SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', function(e) {
  e.waitUntil(caches.open(CACHE).then(function(c) { return c.addAll(SHELL); }).then(function() { return self.skipWaiting(); }));
});

self.addEventListener('activate', function(e) {
  e.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.map(function(k) { if (k !== CACHE) return caches.delete(k); }));
    }).then(function() { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  // API 永远网络，不缓存
  if (url.pathname.indexOf('/api/') === 0) return;
  // 页面导航：网络优先，失败回退缓存（离线可用）
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function(r) {
      var copy = r.clone();
      caches.open(CACHE).then(function(c) { c.put('/index.html', copy); });
      return r;
    }).catch(function() { return caches.match('/index.html'); }));
    return;
  }
  // 其他静态资源：缓存优先，缺了再网络并补缓存
  e.respondWith(
    caches.match(req).then(function(hit) {
      if (hit) return hit;
      return fetch(req).then(function(r) {
        if (r.ok) {
          var copy = r.clone();
          caches.open(CACHE).then(function(c) { c.put(req, copy); });
        }
        return r;
      });
    })
  );
});
