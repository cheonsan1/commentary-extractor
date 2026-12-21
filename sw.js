/* 성경 주석 · 본문 추출 — 오프라인 서비스 워커
 *  - 앱 껍데기(HTML/CSS/JS/아이콘)는 설치 시 미리 저장
 *  - 주석 데이터(data/…)는 처음 열 때 브라우저에 저장하고, 이후 오프라인에서도 꺼내 씀
 *  - '오프라인 저장'으로 원하는 주석을 미리 받아 둘 수 있음 (앱 화면에서)
 */
var APP_VERSION = 'v4';
var DATA_VERSION = 'v1';
var APP_CACHE = 'ce-app-' + APP_VERSION;
var DATA_CACHE = 'ce-data-' + DATA_VERSION;

var SHELL = [
  './',
  'index.html',
  'assets/style.css',
  'assets/app.js',
  'assets/lib.js',
  'assets/epub.js',
  'assets/bible.js',
  'vendor/pdf.min.js',
  'vendor/pdf.worker.min.js',
  'vendor/jszip.min.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(APP_CACHE).then(function (cache) {
      return cache.addAll(SHELL).catch(function () {
        /* 하나가 실패해도 나머지는 저장한다 */
        return Promise.all(SHELL.map(function (u) {
          return cache.add(u).catch(function () {});
        }));
      });
    }).then(function () {
      return caches.open(DATA_CACHE).then(function (cache) {
        return cache.add('data/manifest.json').catch(function () {});
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf('ce-') === 0 && k !== APP_CACHE && k !== DATA_CACHE) return caches.delete(k);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isData(url) {
  return url.pathname.indexOf('/data/') !== -1;
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; /* 출판사 사이트·Jina는 그대로 네트워크로 */

  /* 화면 이동: 네트워크 우선, 오프라인이면 저장한 index.html */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(APP_CACHE).then(function (c) { c.put('index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match('index.html').then(function (hit) {
          return hit || caches.match('./');
        });
      })
    );
    return;
  }

  /* 주석 데이터: 캐시 우선 (한 번 받으면 오프라인에서도) */
  if (isData(url)) {
    e.respondWith(
      caches.open(DATA_CACHE).then(function (cache) {
        return cache.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          });
        });
      })
    );
    return;
  }

  /* 나머지 정적 파일: 캐시 먼저 보여 주고 뒤에서 새로 받아 둔다 */
  e.respondWith(
    caches.open(APP_CACHE).then(function (cache) {
      return cache.match(req).then(function (hit) {
        var net = fetch(req).then(function (res) {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(function () { return hit; });
        return hit || net;
      });
    })
  );
});

/* 앱에서 보내는 '저장 상태 확인' 요청 */
self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
