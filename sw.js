/*
 * 我的人生管理局 · Service Worker
 * 作用：缓存应用外壳（index.html / manifest / 图标），实现「添加到主屏幕」后
 *       离线也能打开；AI 接口 /api/* 永远走网络，不缓存。
 * 版本号变更即触发更新（先清旧缓存再装新壳）。
 * 注意：支持根目录或 GitHub Pages 子目录（如 /repo-name/）部署。
 */
var CACHE = 'rsglj-v2';
var SHELL = [
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png'
];

// 把绝对路径转成相对当前 SW scope 的缓存 key
function toCacheKey(url) {
  var scope = self.registration.scope;
  var path = url;
  // 去掉 origin，保留 pathname
  try {
    var u = new URL(url);
    path = u.pathname + u.search;
  } catch (e) {}
  var scopePath = '/';
  try { scopePath = new URL(scope).pathname; } catch (e) {}
  if (scopePath !== '/' && path.indexOf(scopePath) === 0) {
    path = path.substring(scopePath.length);
  }
  if (!path || path === '/') path = 'index.html';
  if (!path.startsWith('./')) path = './' + path;
  return path;
}

self.addEventListener('install', function(e) {
  e.waitUntil(
    caches.open(CACHE).then(function(c) {
      return c.addAll(SHELL);
    }).then(function() {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function(e) {
  e.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.map(function(k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function() {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function(e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);
  // API 永远网络，不缓存
  if (url.pathname.indexOf('/api/') !== -1) return;

  var cacheKey = toCacheKey(req.url);

  // 页面导航：网络优先，失败回退缓存（离线可用）
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function(r) {
        var copy = r.clone();
        caches.open(CACHE).then(function(c) { c.put(cacheKey, copy); });
        return r;
      }).catch(function() {
        return caches.match(cacheKey).then(function(hit) {
          return hit || caches.match('./index.html');
        });
      })
    );
    return;
  }

  // 其他静态资源：缓存优先，缺了再网络并补缓存
  e.respondWith(
    caches.match(cacheKey).then(function(hit) {
      if (hit) return hit;
      return fetch(req).then(function(r) {
        if (r.ok) {
          var copy = r.clone();
          caches.open(CACHE).then(function(c) { c.put(cacheKey, copy); });
        }
        return r;
      });
    })
  );
});
