// Offline shell cache for the Biscuit Web Companion.
const CACHE = 'biscuit-web-v3';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css?v=3',
  './js/main.js?v=3',
  './js/core/bus.js', './js/core/protocol.js', './js/core/commands.js',
  './js/core/store.js', './js/core/ble.js', './js/core/device.js',
  './js/core/geo.js', './js/core/exporter.js',
  './js/ui/dom.js', './js/ui/confirm.js', './js/ui/shell.js',
  './js/ui/dashboard.js', './js/ui/wardrive.js', './js/ui/wifi.js',
  './js/ui/bluetooth.js', './js/ui/terminal.js', './js/ui/tools.js',
  './js/ui/device-panels.js', './js/ui/history.js', './js/ui/settings.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // Network-first so source updates are picked up immediately; cache for offline.
  event.respondWith(
    fetch(event.request).then(res => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(cache => cache.put(event.request, copy)).catch(() => {});
      }
      return res;
    }).catch(async () => {
      const cached = await caches.match(event.request);
      return cached || caches.match('./index.html');
    }),
  );
});
