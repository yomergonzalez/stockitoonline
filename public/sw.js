// Service worker mínimo para que la app funcione sin internet.
// Red primero (así siempre se ve la última versión si hay conexión);
// si no hay red, se sirve lo último guardado en caché.
const CACHE = "stockito-v3";

// Sin skipWaiting (26 dic 2026): relevar al service worker anterior con la app abierta podía dejar colgada en Chrome la
// navegación que coincidiera con el relevo (tocar «Contar» 1 o 2 s después de abrir, visto con el v2). Así el nuevo entra
// cuando se cierra la app; mientras, el anterior también va a la red primero. En la primera instalación entra ya.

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
  // el vídeo de la Ayuda se pide a trozos (respuestas 206), que la caché no admite: que lo lleve el navegador
  if (req.destination === "video" || req.headers.has("range")) return;

  // La página (index.html) se pide siempre al servidor, saltándose la caché HTTP del navegador:
  // GitHub Pages la marca con max-age=600 y si no, tras publicar, se veía la versión vieja hasta 10 min.
  const net = req.mode === "navigate" ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(req);
  event.respondWith(
    net
      .then((res) => {
        // El navegador rechaza una página que llega ya redirigida (ERR_FAILED al abrir /instalar, que el servidor
        // manda a /instalar/): se le da la redirección para que la siga él (26 dic 2026)
        if (req.mode === "navigate" && res.redirected) return Response.redirect(res.url, 302);
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => (hit && !(req.mode === "navigate" && hit.redirected) ? hit : 0) || (req.mode === "navigate" ? caches.match("./") : undefined))
      )
  );
});
