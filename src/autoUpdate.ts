// Actualización automática: la app instalada en el iPhone se queda en segundo plano días enteros
// (iOS no la cierra), así que al volver a ella seguía la versión vieja hasta cerrarla a mano.
// Al abrir y cada vez que vuelve a primer plano, se pide el index.html actual (sin caché) y se mira
// si el script principal ha cambiado (Vite le pone un hash nuevo en cada build). Si cambió y la
// pantalla está tranquila (ninguna hoja abierta, nada a medio escribir, no leyendo una caja), recarga.
// El conteo vive en localStorage, así que recargar no pierde nada.

let busyCheck: () => boolean = () => false;
let pending = false;

/** Cada pantalla dice cuándo NO se puede recargar (hoja abierta, escribiendo, leyendo…). */
export function setUpdateBusy(fn: () => boolean) {
  busyCheck = fn;
}

/** La pantalla acaba de quedar libre: si había versión nueva esperando, se aplica ya. */
export function updateWhenFree() {
  if (pending) setTimeout(() => { if (pending && !busyCheck()) check(true); }, 400);
}

/** URL absoluta del script principal (el <script type="module" src> que mete Vite). */
export function mainScriptFrom(html: string, base: string): string | null {
  const m = html.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/i) || html.match(/<script[^>]*src="([^"]+)"[^>]*type="module"/i);
  return m ? new URL(m[1], base).href : null;
}

function currentScript(): string | null {
  const s = document.querySelector('script[type="module"][src]') as HTMLScriptElement | null;
  return s ? s.src : null;
}

const GUARD_KEY = "st-update"; // evita bucles si la caché sirve todavía el index viejo tras recargar
let lastCheck = 0;
let running = false;

async function check(force = false) {
  if (running || document.visibilityState !== "visible") return;
  if (!force && Date.now() - lastCheck < 15000) return;
  running = true;
  lastCheck = Date.now();
  try {
    const here = currentScript();
    if (!here) return;
    const url = location.href.split("#")[0];
    const res = await fetch(url, { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) return;
    const next = mainScriptFrom(await res.text(), res.url || url);
    if (!next || next === here) { pending = false; return; }
    pending = true;
    if (busyCheck()) return; // se reintenta al cerrar la hoja o al volver a la app
    try {
      const prev = JSON.parse(sessionStorage.getItem(GUARD_KEY) || "null");
      if (prev && prev.to === next && Date.now() - prev.t < 5 * 60 * 1000) return;
      sessionStorage.setItem(GUARD_KEY, JSON.stringify({ to: next, t: Date.now() }));
    } catch {}
    try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
    location.reload();
  } catch {
    // sin red: se queda con la versión que tiene
  } finally {
    running = false;
  }
}

export function startAutoUpdate() {
  if (!import.meta.env.PROD || typeof window === "undefined" || !window.fetch) return;
  const onVisible = () => { if (document.visibilityState === "visible") check(); };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("pageshow", (e) => { if ((e as PageTransitionEvent).persisted) check(true); });
  window.addEventListener("online", () => check());
  // al abrir: por si el service worker sirvió una copia guardada
  if (document.readyState === "complete") setTimeout(() => check(true), 1500);
  else window.addEventListener("load", () => setTimeout(() => check(true), 1500));
}
