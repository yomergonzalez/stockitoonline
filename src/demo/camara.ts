/* Abrir y cerrar la cámara pidiendo permiso lo menos posible (Yomer, 26 dic 2026: «siempre me pide el permiso»).
   En la app instalada iOS no guarda el permiso: vale mientras la app siga abierta. Dentro de eso, según el código de WebKit
   (UserMediaPermissionRequestManagerProxy.cpp, WebPageProxy::didChangeMainDocument, rama safari-7625):
   - se borra al volver a la página con la que se abrió la app: por eso portada y escáner son una sola página (ver atras.ts);
   - con la cámara cerrada más de 1 min solo vale si se pide desde un toque: por eso se pide en el propio toque (warmCam);
   - con la cámara cerrada más de 10 min se borra: ahí iOS pregunta siempre. */
import { deviceInfo } from "../telefono";

export const CAM_SIZE = { width: { ideal: 1920 }, height: { ideal: 1080 } };
const TAP_ONLY_MS = 55 * 1000, FORGOTTEN_MS = 10 * 60 * 1000, UNUSED_MS = 10 * 1000;

let closedAt = 0; // cuándo se cerró la cámara; 0 = no se ha abierto desde que se abrió la app
let hiddenAt = 0, shownAt = 0;
let warm: { stream: Promise<MediaStream>; timer: ReturnType<typeof setTimeout> } | null = null;

if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") shownAt = Date.now(); else hiddenAt = Date.now();
});

const ask = () => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, ...CAM_SIZE } });

/** La cámara se acaba de cerrar. Si la cerró iOS con la app en segundo plano, cuenta desde que se salió. */
export function camClosed() {
  const now = Date.now();
  closedAt = hiddenAt && (document.visibilityState !== "visible" || now - shownAt < 3000) ? hiddenAt : now;
}

export function closeCam(stream?: MediaStream | null) {
  if (!stream) return;
  if (stream.getTracks().some((t) => t.readyState === "live")) camClosed();
  stream.getTracks().forEach((t) => t.stop());
}

/** Pide la cámara ya, dentro del toque que lleva al escáner. El escáner la recoge al aparecer; si no, se cierra sola. */
export function warmCam() {
  if (warm || !navigator.mediaDevices?.getUserMedia) return;
  const stream = ask();
  stream.catch(() => {}); // si falla, lo cuenta el escáner
  const mine = { stream, timer: setTimeout(() => { if (warm === mine) { warm = null; stream.then(closeCam, () => {}); } }, UNUSED_MS) };
  warm = mine;
}

/** La cámara ya pedida en el toque, o una nueva. */
export function openCam(): Promise<MediaStream> {
  if (!warm) return ask();
  const { stream, timer } = warm;
  clearTimeout(timer);
  warm = null;
  return stream;
}

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** ¿Se puede abrir sin un toque? No, si iOS preguntaría ahora y con un toque no: entonces espera al botón «Abrir cámara».
    permissions.query no ayuda: en ese rato dice «granted», porque responde como si hubiera un toque. */
export function opensAlone(): boolean {
  if (warm || !closedAt || !isIOS()) return true;
  const idle = Date.now() - closedAt;
  return idle < TAP_ONLY_MS || idle > FORGOTTEN_MS;
}

/* Sin permiso. Tras tocar «No permitir», iOS rechaza la cámara sin preguntar hasta que la página se carga otra vez, aunque se pida
   desde un toque (Leti, 29 dic 2026: 9 visitas al escáner y todos los intentos rechazados al momento; WebKit borra lo rechazado en
   didChangeMainDocument). Por eso el botón recarga, y los pasos de Ajustes solo salen si después de recargar sigue bloqueada. */
const RELOADED = "st-camara-recarga"; // esta pestaña ya recargó para volver a pedir la cámara

export const camWorks = () => { try { sessionStorage.removeItem(RELOADED); } catch {} };

/** Vuelve a pedir la cámara: en el iPhone, recargando (la lista del escáner está guardada). false = pedirla sin recargar. */
export function askAgain(reload = () => window.location.reload()): boolean {
  if (!isIOS()) return false;
  try { sessionStorage.setItem(RELOADED, "1"); } catch {}
  reload();
  return true;
}

export type NoCam = { title: string; text?: string; steps?: string[]; button: string };

/** Qué decir si no hay permiso, según el móvil. En Android el permiso es de la web, también con la app instalada: se cambia en Chrome
    (nombres de la ayuda de Google, 2693767). Los de Safari son los de la guía del iPhone de Apple («Navegar en privado»). */
export function noCamHelp(): NoCam {
  const ua = navigator.userAgent, { installed } = deviceInfo() as { installed?: boolean };
  const title = "La cámara está bloqueada", button = "Probar otra vez";
  if (isIOS()) {
    let reloaded = false;
    try { reloaded = sessionStorage.getItem(RELOADED) === "1"; } catch {}
    if (!reloaded) return { title, text: "Vuelve a pedirla y toca «Permitir».", button: "Pedir la cámara otra vez" };
    if (installed) return { title, steps: ["Cierra Stockito del todo", "Ábrelo y toca «Contar»", "Toca «Permitir»"], button };
    const settings = "Abre Ajustes del iPhone", back = "Vuelve aquí y prueba otra vez";
    if (/CriOS/.test(ua)) return { title, steps: [settings, "Apps › Chrome", "Activa «Cámara»", back], button };
    if (/FxiOS|EdgiOS|OPiOS|OPT\//.test(ua)) return { title, steps: [settings, "Apps › tu navegador", "Activa «Cámara»", back], button };
    // hasta iOS 17, Safari está en la primera pantalla de Ajustes
    return { title, steps: [settings, /OS 1[0-7]_/.test(ua) ? "Safari › Cámara" : "Apps › Safari › Cámara", "Elige «Preguntar»", back], button };
  }
  if (/Android/.test(ua)) return /SamsungBrowser|Firefox|EdgA|OPR\//.test(ua)
    ? { title, steps: ["Abre los ajustes de tu navegador", "Permite la cámara para stockito.online", "Vuelve aquí y prueba otra vez"], button }
    : { title, steps: ["Abre Chrome › ⋮ › Configuración", "Configuración de sitios › Cámara", "stockito.online › Permitir", "Vuelve aquí y prueba otra vez"], button };
  return { title, text: "Permite la cámara para esta web en tu navegador.", button };
}
