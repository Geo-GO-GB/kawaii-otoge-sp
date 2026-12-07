/* HRG smartphone - Service Worker (v7.13)
 * 方針: network-first を徹底し、index.html が古くならないことを最優先。
 * 巨大な音声/画像データ (au_*.js, img_*.js, data_*.js, fonts.js, bgmdata.js 等)
 * は一切キャッシュしない。オフライン時はキャッシュ済みシェルのみ返す。 */
'use strict';

var CACHE_NAME = 'hrg-shell-v7.13';
var SHELL_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg'
];

/* 巨大データ系ファイルは SW を素通しする（キャッシュにも入れない） */
var HEAVY_RE = /(?:^|\/)(?:au_|img_|imgf_|data_|fonts\.js|bgmdata\.js|songdata\.js|charadata\.js)/;

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_FILES);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) return caches.delete(key);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 外部リクエストは素通し
  if (HEAVY_RE.test(url.pathname)) return;         // 巨大データは素通し

  /* network-first: 常に最新を取りに行き、成功したらシェル用キャッシュを更新。
   * 失敗（オフライン）時だけキャッシュを返す。 */
  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(req, copy);
        });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (cached) {
        if (cached) return cached;
        if (req.mode === 'navigate') {
          return caches.match('./index.html', { ignoreSearch: true });
        }
        return Response.error();
      });
    })
  );
});
