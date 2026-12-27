/* Keeps a copy of the game on the device, so it also starts without internet.
   With internet the newest version is used; after 3 seconds of waiting the copy. */
const CACHE = 'hexfold', FILES = ["./","manifest.webmanifest","css/style.css","fonts/chakra-petch-600.woff2","fonts/chakra-petch-700.woff2","src/config.js","src/core.js","src/world.js","src/audio.js","src/render.js","src/tutorial.js","src/intro.js","src/eggs.js","src/game.js","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const copy = () => cache.match(r, { ignoreSearch: true }).then((x) => x || (r.mode === 'navigate' ? cache.match('./') : undefined));
    const online = fetch(r, { cache: 'no-cache' }).then((x) => { if (x.ok) cache.put(r, x.clone()); return x; });
    online.catch(() => {});
    const late = new Promise((ok) => setTimeout(ok, 3000)).then(copy);
    try { return (await Promise.race([online, late])) || (await online); }
    catch (err) { return (await copy()) || Response.error(); }
  })());
});
