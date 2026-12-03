// Geymir appið á tækinu svo það virki án nets.
const VERSION = 'klipa-5.0.0';
const FILES = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './js/main.js', './js/studio.js', './js/wire.js', './js/rig.js', './js/faces.js', './js/voice.js', './js/cinema.js', './js/gate.js', './js/settings.js', './js/cards.js', './js/panel.js', './js/world.js', './js/ui.js', './js/clay.js', './js/texture.js', './js/sound.js',
  './vendor/three.module.min.js',
  './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Fyrst úr geymslu, en sækir nýja útgáfu í bakgrunni ef net er til staðar.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      const net = fetch(e.request)
        .then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; })
        .catch(() => hit);
      return hit || net;
    })
  );
});
