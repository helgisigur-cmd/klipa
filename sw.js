// Geymir appið á tækinu svo það virki án nets.
const VERSION = 'klipa-5.4.2';
const FILES = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './js/main.js', './js/studio.js', './js/wire.js', './js/rig.js', './js/faces.js', './js/voice.js', './js/cinema.js', './js/gate.js', './js/settings.js', './js/cards.js', './js/panel.js', './js/world.js', './js/ui.js', './js/clay.js', './js/texture.js', './js/sound.js', './js/shapes.js',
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

// Síðan sjálf og manifest koma fyrst af netinu (svo uppfærslur skili sér strax), annað fyrst úr
// geymslu en uppfært í bakgrunni. Án nets kemur allt úr geymslu.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const fresh = e.request.mode === 'navigate' || /manifest\.webmanifest$/.test(new URL(e.request.url).pathname);
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      const net = fetch(e.request, fresh ? { cache: 'no-cache' } : undefined)
        .then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; })
        .catch(() => hit);
      return fresh ? net.then((r) => r || hit) : hit || net;
    })
  );
});
