// Caché para abrir EAZY LAB sin conexión (incluido el encoder MP3, que es
// un chunk perezoso: se precarga rastreando los JS de _next/static).
// Los proyectos viven en IndexedDB, no aquí.
const CACHE = "eazy-lab-v4";
// La app puede vivir en la raíz o en una subcarpeta (GitHub Pages: /eazy-lab/).
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, "");

async function precache() {
  const cache = await caches.open(CACHE);
  const page = await fetch(`${BASE}/`);
  const html = await page.clone().text();
  await cache.put(`${BASE}/`, page);
  const seen = new Set();
  let frontier = [...new Set(html.match(/\/[^"'\s)]*_next\/static\/[^"'\s)]+/g) || [])];
  // Rastrea los chunks referenciados desde otros JS (p. ej. lamejs del MP3).
  for (let depth = 0; depth < 3 && frontier.length; depth++) {
    const next = [];
    await Promise.all(
      frontier.map(async (url) => {
        if (seen.has(url)) return;
        seen.add(url);
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          await cache.put(url, res.clone());
          if (url.endsWith(".js")) {
            const text = await res.text();
            for (const m of text.matchAll(/static\/chunks\/[A-Za-z0-9._/-]+\.js/g)) {
              next.push(`${BASE}/_next/${m[0]}`);
            }
          }
        } catch {
          /* sin red en la instalación: se cacheará al usarlo */
        }
      }),
    );
    frontier = next;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  const immutable = url.pathname.includes("/_next/static/");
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
