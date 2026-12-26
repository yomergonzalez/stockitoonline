/* Gesto de «atrás» (Yomer, 26 dic 2026: deslizar desde el borde del iPhone en el Historial no hacía nada). La app cambia de
   pantalla sin cambiar de URL, así que el navegador no tenía adónde volver. Aquí cada pantalla u hoja abierta es una capa, y el
   historial del navegador lleva una entrada por capa: atrás cierra la de encima, y cerrarla con su botón quita su entrada.
   Solo se enciende en el flujo nuevo (useBack(true, …)); apagado, nav() es una navegación normal.

   En cada entrada se guarda { d, up }: d = capas abiertas en esta página; up = cuántas entradas atrás está la portada desde el
   principio de esta página (0 = esta página es la portada, -1 = no se sabe). Con eso «Registrar» vuelve a la portada de
   verdad y no deja detrás el escáner ni el resumen ya registrado.

   Portada y escáner son una sola página del navegador (startShell, shell.tsx; Yomer, 26 dic 2026): si cada una se cargara
   aparte, iOS olvidaría el permiso de cámara al volver (ver demo/camara.ts). Cada visita a una de las dos es una «página» con
   su id, guardada en history.state.pg, que se monta de cero igual que si se cargara. La URL no cambia. Sin startShell (/demo/
   abierto directamente, o la pantalla anterior) nav() carga la otra página de verdad.

   iOS y Chrome se saltan las entradas creadas sin que nadie toque la pantalla: por eso nunca se añaden al cargar. */
import { useEffect, useRef } from "react";

type Layer = { level: number; close: () => void };
const NEXT_UP = "st-casa"; // { up } que le toca a la página que se va a abrir

let layers: Layer[] = [];
let depth = 0;
let up = -1;
let on = false;
let leaving = false; // saliendo a otra página: no tocar el historial
let moving = false; // hay un history.go() propio en camino
let timer: ReturnType<typeof setTimeout> | undefined;

export type Page = { id: string; to: "app" | "scan"; q: string | null }; // q = lo que iría detrás de «?»; null = lo dice la URL
let show: ((p: Page) => void) | null = null;
let page: Page | null = null;
const FIRST: Page = { id: "", to: "app", q: null };
const pageNow = (): Page => (window.history.state && window.history.state.pg) || FIRST;

/** Enciende el paso de portada a escáner sin cargar otra página. Devuelve la que toca enseñar ahora. */
export function startShell(onPage: (p: Page) => void): Page {
  if (!show) window.addEventListener("popstate", turned); // antes que `landed`: así puede pararlo
  show = onPage;
  return (page = pageNow());
}

function turned(e: PopStateEvent) {
  const p = pageNow();
  if (!page || p.id === page.id) return;
  e.stopImmediatePropagation();
  turnTo(p);
}

function turnTo(p: Page) {
  clearTimeout(timer);
  moving = false;
  leaving = true; // hasta que se monte la otra (useBack)
  page = p;
  show!(p);
}

/** Lo que va detrás de «?» en esta página. */
export const query = () => new URLSearchParams(page && page.q !== null ? page.q : window.location.search);

/** Quita algo de «?»: solo vale al entrar, no si la página se recarga. */
export function dropQuery(key: string) {
  const q = query();
  if (!q.has(key)) return;
  q.delete(key);
  if (page && page.q !== null) {
    page = { ...page, q: q.toString() };
    window.history.replaceState({ ...(window.history.state || {}), pg: page }, "");
  } else window.history.replaceState(window.history.state, "", window.location.pathname + (q.toString() ? `?${q}` : "") + window.location.hash);
}

/** ¿Pasar al escáner deja viva esta página? Solo entonces sirve pedir la cámara antes de llegar. */
export const staysAlive = () => on && !!show;

const state = () => (window.history.state && window.history.state.st) || null;
const mark = () => ({ ...(window.history.state || {}), st: { d: depth, up } });
const later = () => queueMicrotask(sync);

function sync() {
  if (!on || leaving || moving) return;
  if (layers.length > depth) {
    while (depth < layers.length) { depth += 1; window.history.pushState(mark(), ""); }
  } else if (layers.length < depth) {
    moving = true;
    window.history.go(layers.length - depth);
  }
}

function landed() {
  const st = state();
  if (!on || !st) return;
  depth = st.d;
  if (moving) { moving = false; later(); return; }
  layers.slice(depth).reverse().forEach((l) => l.close());
  // si una hoja no se deja cerrar, o se llegó aquí con «adelante», el historial se ajusta a lo que se ve
  setTimeout(sync, 0);
}

function shown(e: PageTransitionEvent) {
  if (!e.persisted) return;
  clearTimeout(timer);
  leaving = moving = false;
  landed();
}

/** Capas entre esta entrada y la portada; -1 si no se sabe dónde está. */
const toHome = () => (up < 0 ? -1 : up + depth);

/** Enciende el gesto en esta página. `home`: esta página es la portada. */
export function useBack(enabled: boolean, home: boolean) {
  useEffect(() => {
    if (!enabled) return;
    on = true;
    leaving = moving = false;
    const st = state();
    let next: string | null = null;
    try { next = sessionStorage.getItem(NEXT_UP); sessionStorage.removeItem(NEXT_UP); } catch {}
    if (st) { depth = st.d; up = st.up; } // recarga, o vuelta con atrás
    else {
      depth = 0;
      up = home ? 0 : next ? Number(next) : -1;
      window.history.replaceState(mark(), "");
    }
    window.addEventListener("popstate", landed);
    window.addEventListener("pageshow", shown);
    later();
    return () => {
      on = false;
      clearTimeout(timer);
      window.removeEventListener("popstate", landed);
      window.removeEventListener("pageshow", shown);
    };
  }, [enabled]);
}

/** Una pantalla u hoja que atrás cierra. Las de más `level` van encima; a igual nivel, la última abierta. */
export function useBackLayer(open: unknown, close: () => void, level = 10) {
  const ref = useRef(close);
  ref.current = close;
  const isOpen = !!open;
  useEffect(() => {
    if (!isOpen) return;
    const l = { level, close: () => ref.current() };
    layers = [...layers, l].sort((a, b) => a.level - b.level);
    later();
    return () => { layers = layers.filter((x) => x !== l); later(); };
  }, [isOpen, level]);
}

/** Abre otra página. Con una hoja abierta ocupa su entrada, para que atrás no pase dos veces por el mismo sitio. */
export function nav(url: string, { replace = false } = {}) {
  if (!on) { window.location.href = url; return; }
  const swap = replace || depth > 0, home = toHome();
  try { sessionStorage.setItem(NEXT_UP, String(swap ? (home > 0 ? home : -1) : home < 0 ? -1 : home + 1)); } catch {}
  const to = show && url.match(/^(\.\/demo\/|\.\.\/)(?:\?(.*))?$/);
  if (to) {
    const p: Page = { id: Math.random().toString(36).slice(2, 10), to: to[1] === "../" ? "app" : "scan", q: to[2] || "" };
    if (swap) window.history.replaceState({ pg: p }, ""); else window.history.pushState({ pg: p }, "");
    turnTo(p);
    return;
  }
  leave(() => (swap ? window.location.replace(url) : window.location.assign(url)));
}

/** Vuelve a la portada que quedó atrás. false si no la hay; `stay`: qué hacer si el navegador no se mueve. */
export function goHome(stay: () => void = () => {}) {
  const n = toHome();
  if (!on || n <= 0) return false;
  leave(() => window.history.go(-n), stay);
  return true;
}

/** Esta página pasa a ser la portada (no hay otra detrás). */
export function becomeHome() {
  if (!on) return;
  up = 0;
  window.history.replaceState(mark(), "");
}

function leave(go: () => void, stay: () => void = () => {}) {
  leaving = true;
  clearTimeout(timer);
  timer = setTimeout(() => { leaving = false; stay(); sync(); }, 2500);
  go();
}
