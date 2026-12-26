// @ts-nocheck
/* Enlaces para mandar por WhatsApp (Yomer, 26 dic 2026): /ayuda/ e /instalar/. Son páginas aparte, como /demo/: abren
   directamente, sin pasar por el inicio, sin pedir la cámara y sin crear nada en el móvil. */
import { Ayuda, Compartir, Instalar } from "./Ayuda";
import { sendProblem } from "./avisos";
import { deviceInfo, newDeviceId } from "../telefono";

const read = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
/* el id solo se crea si se envía un problema; la app usará después el mismo */
const deviceId = () => {
  const id = read("conteo-dispositivo") || newDeviceId();
  try { localStorage.setItem("conteo-dispositivo", id); } catch (e) {}
  return id;
};
const CSS = `:root{--st-shadow:0 1px 2px rgba(30,26,29,.06),0 4px 14px rgba(30,26,29,.06);--st-danger:#A23A2A;color-scheme:light}
.linkbtn{cursor:pointer;-webkit-tap-highlight-color:transparent}.linkbtn:active{opacity:.7}:focus-visible{outline:2px solid #5E2750;outline-offset:2px}`;

export function Pagina({ page }) {
  const info = deviceInfo(), nick = read("conteo-apodo"), install = page === "instalar";
  return (
    <main className="flex flex-col" style={{ maxWidth: 520, margin: "0 auto", gap: 12, padding: "calc(14px + env(safe-area-inset-top, 0px)) 12px calc(28px + env(safe-area-inset-bottom, 0px))", color: "#1E1A1D" }}>
      <style>{CSS}</style>
      <header className="flex items-center justify-between" style={{ gap: 12, padding: "0 6px" }}>
        <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: "0.14em" }}>STOCKITO</span>
        <a href="../" className="linkbtn flex items-center" style={{ height: 40, padding: "0 16px", borderRadius: 999, background: "#fff", boxShadow: "var(--st-shadow)", fontSize: 14.5, fontWeight: 600, color: "#1E1A1D", textDecoration: "none" }}>Abrir la app</a>
      </header>
      <h1 style={{ margin: "10px 8px 2px", fontSize: 27, lineHeight: 1.15, fontWeight: 700, letterSpacing: "-0.02em" }}>{install ? "Instala Stockito en el móvil" : "Cómo se cuenta"}</h1>
      {install ? <>
        <Instalar os={info.os} open />
        {info.os === "desktop" && <p style={{ margin: "0 8px", fontSize: 14.5, lineHeight: 1.45, color: "#625A60" }}>Abre este enlace en el móvil. En Android, los pasos son otros y salen allí.</p>}
        <Compartir />
        <a href="../ayuda/" className="linkbtn flex items-center justify-center" style={{ minHeight: 52, borderRadius: 12, background: "#fff", boxShadow: "var(--st-shadow)", fontSize: 16, fontWeight: 650, color: "#5E2750", textDecoration: "none" }}>Ver cómo se cuenta</a>
      </> : <Ayuda info={info} nick={nick} onSend={(text) => sendProblem(deviceId(), nick, text, info)} />}
    </main>
  );
}
