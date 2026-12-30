// Caché mínima para abrir EAZY LAB sin conexión. Los proyectos viven en IndexedDB, no aquí.
const CACHE = "eazy-lab-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      const cache = await caches.open(CACHE);
      // Precarga la página y sus recursos: en la primera visita aún no pasaban por el service worker.
      const page = await fetch("/");
      const html = await page.clone().text();
      await cache.put("/", page);
      const assets = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || [])];
      await Promise.all(assets.map((url) => cache.add(url).catch(() => {})));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  const immutable = url.pathname.startsWith("/_next/static/");
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (immutable) {
        const hit = await cache.match(request);
        if (hit) return hit;
      }
      try {
        const res = await fetch(request);
        if (res.ok) await cache.put(request, res.clone());
        return res;
      } catch (error) {
        const hit = await cache.match(request);
        if (hit) return hit;
        throw error;
      }
    })(),
  );
});
