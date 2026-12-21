// Service worker mínimo para que la app funcione sin internet.
// Red primero (así siempre se ve la última versión si hay conexión);
// si no hay red, se sirve lo último guardado en caché.
const CACHE = "stockito-v3";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  // La página (index.html) se pide siempre al servidor, saltándose la caché HTTP del navegador:
  // GitHub Pages la marca con max-age=600 y si no, tras publicar, se veía la versión vieja hasta 10 min.
  const net = req.mode === "navigate" ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(req);
  event.respondWith(
    net
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("./") : undefined))
      )
  );
});
