// Garde une copie du site pour qu'il s'ouvre même avec un mauvais réseau.
// Réseau d'abord (toujours la dernière version), copie locale en secours.
var CACHE = 'offtrack-hub-v13';
var SHELL = ['./', 'index.html', 'style.css', 'app.js', 'world.js', 'config.js', 'demo.js', 'manifest.webmanifest',
  'img/logo.png', 'img/icon-192.png', 'fonts/Archivo-BlackItalic.woff2', 'fonts/Archivo-Regular.woff2'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // le script Google n'est jamais mis en cache
  e.respondWith(fetch(e.request).then(function (res) {
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    return res;
  }).catch(function () {
    return caches.match(e.request).then(function (r) { return r || caches.match('index.html'); });
  }));
});
