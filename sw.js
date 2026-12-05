// Service worker: la app abre sin conexión y se actualiza sola.
//
// Estrategia "red primero": con conexión siempre se sirve la versión publicada
// (y se guarda una copia); sin conexión, o si la red tarda demasiado, se sirve
// la copia guardada. Así una app instalada recibe cada versión nueva la
// siguiente vez que se abre, sin tener que reinstalarla.
//
// Al cambiar la lista de archivos, sube el número de CACHE.

const CACHE = 'focus-pwa-v12';
const NETWORK_TIMEOUT_MS = 3000;
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './js/app.js',
  './js/config.js',
  './js/store.js',
  './js/metrics.js',
  './js/list.js',
  './js/edit.js',
  './js/zoom.js',
  './js/reorder.js',
  './js/gestures.js',
  './js/keyboard.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 'reload' salta la caché HTTP: se instala lo que está publicado ahora.
    await cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('focus-pwa-') && name !== CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(request));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true })
    ?? (request.mode === 'navigate' ? await cache.match('./index.html') : undefined);

  const fresh = fetch(request, { cache: 'no-cache' }).then(response => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  });
  if (!cached) return fresh;

  const timeout = new Promise(resolve => setTimeout(resolve, NETWORK_TIMEOUT_MS));
  return Promise.race([fresh.catch(() => undefined), timeout]).then(response => response ?? cached);
}
