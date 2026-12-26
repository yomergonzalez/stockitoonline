// @ts-nocheck
/* Lo que se sabe del teléfono. Aparte de la app para que las páginas de ayuda (/ayuda/, /instalar/) lo usen sin cargarla */

/* versión que viaja en los datos de uso y en los avisos de «Cuéntanos un problema» (subirla si cambia algo que se quiera distinguir) */
export const APP_VERSION = "2026-12-26-bienvenida";
export const newDeviceId = () => {
  try {
    const a = new Uint8Array(12);
    window.crypto.getRandomValues(a);
    return "d" + Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    return "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }
};

export const deviceInfo = () => {
  try {
    const ua = navigator.userAgent || "";
    const os = /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : /Mac|Windows|Linux/.test(ua) ? "desktop" : "other";
    const installed = !!((window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone);
    return { os, installed, width: window.innerWidth || 0, app: APP_VERSION };
  } catch (e) { return { app: APP_VERSION }; }
};
