// @ts-nocheck
/* Ayuda (Yomer, 26 dic 2026): se abre desde Ajustes, solo en el flujo nuevo. El vídeo, los cuatro pasos y las dudas habituales.
   Si cambia un botón o un paso del flujo, hay que cambiar también lo que se dice aquí. */
import { useState } from "react";
import { CaretDown, ChatCircleText, CheckCircle, DeviceMobile, Play, ShareNetwork } from "@phosphor-icons/react";
import { MAX_TEXT, infoLine } from "./avisos";
import video from "./como-se-cuenta.mp4";
import poster from "./portada.webp";
import safariVideo from "./instalar-safari.mp4";
import safariPoster from "./portada-safari.webp";
import chromeVideo from "./instalar-chrome.mp4";
import chromePoster from "./portada-chrome.webp";

const INK = "#1E1A1D", MUTED = "#625A60", ACCENT = "#5E2750", LINE = "1px solid rgba(30,26,29,.07)";
const CARD = { background: "#fff", borderRadius: 12, boxShadow: "var(--st-shadow)", overflow: "hidden" };

const steps = (zones) => [
  ["Escanea", `Toca «Contar»${zones ? ", elige arriba Mostrador o Depósito" : ""} y mantén pulsado el botón morado con el código dentro del recuadro. Cada caja suma una.`],
  ["Revisa", "Toca «Revisar» y mira si está todo. Con «Corregir» cambias cantidades y con «Añadir» pones lo que falte."],
  ["Registra", "Toca «Registrar», abajo del todo. Hasta entonces el conteo no está en el Historial."],
  ["Pásalo a GESIMO", "En el inicio, toca «GESIMO», arriba. Salen todas las casillas en su orden, también los ceros."],
];

const questions = [
  ["Una caja no se lee", ["Acerca el móvil hasta que el código llene el recuadro.", "Si el código brilla, inclina un poco la caja. Si lo tapa una cinta, apártala.", "¿Sigue sin leerse? Toca el teclado, a la izquierda del botón morado, y añádela a mano."]],
  ["He escaneado una de más", ["Toca la flecha, a la derecha del botón morado: quita la última.", "Para quitar otra, tócala en la lista y usa el −."]],
  ["He registrado y hay un error", ["En el inicio, toca el total de máquinas y luego «Corregir».", "Al acabar, toca «Registrar cambios». Solo se puede con el conteo de hoy."]],
  ["Quiero enviarlo por WhatsApp", ["En el inicio, toca el total de máquinas. Ahí está el botón de WhatsApp."]],
  ["¿Dónde están mis conteos?", ["En «Historial», en este móvil.", "Si borras la app o cambias de móvil, no pasan al nuevo."]],
];

export const Steps = ({ label, items }) => (
  <ol aria-label={label} style={{ ...CARD, margin: 0, padding: 0, listStyle: "none" }}>
    {items.map(([title, text], i) => (
      <li key={title} className="flex" style={{ gap: 14, padding: "13px 16px", borderTop: i ? LINE : "none" }}>
        <span aria-hidden="true" style={{ width: 18, flexShrink: 0, fontSize: 17, lineHeight: 1.3, fontWeight: 700, color: ACCENT, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>
        <span className="flex flex-col" style={{ gap: 2 }}>
          <span style={{ fontSize: 16, lineHeight: 1.4, fontWeight: 650 }}>{title}</span>
          <span style={{ fontSize: 14.5, lineHeight: 1.42, color: MUTED }}>{text}</span>
        </span>
      </li>
    ))}
  </ol>
);

/* tarjeta que se vuelve vídeo al tocarla: solo entonces se descarga */
export function Video({ src, poster, title, sub, label }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  if (open && !failed) {
    return (
      <div className="flex justify-center" style={{ ...CARD, background: INK }}>
        <video src={src} poster={poster} controls autoPlay playsInline aria-label={label} onError={() => setFailed(true)}
          style={{ display: "block", height: "min(62dvh, 560px)", maxWidth: "100%", aspectRatio: "9 / 16" }} />
      </div>
    );
  }
  return (
    <button onClick={() => { setFailed(false); setOpen(true); }} className="linkbtn flex items-center text-left w-full" style={{ ...CARD, gap: 16, padding: 10, color: INK }}>
      <span className="relative flex-shrink-0 flex items-center justify-center" style={{ width: 84, height: 112, borderRadius: 8, overflow: "hidden", background: ACCENT }}>
        <img src={poster} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        <span className="flex items-center justify-center" style={{ position: "relative", width: 44, height: 44, borderRadius: 99, background: ACCENT, color: "#fff", boxShadow: "0 3px 10px rgba(20,12,18,.35)" }}><Play size={20} weight="fill" /></span>
      </span>
      <span className="flex flex-col min-w-0" style={{ gap: 3 }}>
        <span style={{ fontSize: 17, fontWeight: 650 }}>{title}</span>
        <span role={failed ? "alert" : undefined} style={{ fontSize: 14, color: MUTED }}>{failed ? "No se pudo cargar. Mira si tienes conexión y toca otra vez." : sub}</span>
      </span>
    </button>
  );
}

/* Instalar (Yomer, 26 dic 2026; los vídeos salen de sus grabaciones, rehechas sin contactos ni otras apps y con los toques marcados). Nombres de los botones: manual de
   Apple en español. En el iPhone la app del icono guarda los datos aparte del navegador: por eso, antes de contar. */
export const EMPTY = "Hazlo antes de contar: la app del icono empieza vacía y lo que ya contaste en el navegador no pasa a ella.";
const installIos = (safari) => [
  ...(safari
    ? [["Toca las tres rayas, junto a la dirección", "Si te salen tres puntos, tócalos. Si ves un cuadrado con una flecha hacia arriba, es Compartir: tócalo y sáltate el paso 2."], ["Toca «Compartir»", "Está en el menú que se abre."]]
    : [["Toca Compartir", "El cuadrado con la flecha hacia arriba, junto a la dirección."]]),
  ["Toca «Añadir a pantalla de inicio»", "Está más abajo en la lista. Si no la ves, toca «Ver más»."],
  ["Toca «Añadir»", "Deja encendido «Abrir como app web»."],
  ["Abre Stockito desde el icono", "La primera vez, toca «Permitir» para usar la cámara."],
];
const installAndroid = [
  ["Abre el menú de Chrome", "Son los tres puntos, arriba a la derecha."],
  ["Toca «Añadir a pantalla de inicio»", "Si te da a elegir, toca «Instalar»."],
  ["Abre Stockito desde el icono", "La primera vez, deja usar la cámara."],
];
/* Con la barra final: sin ella GitHub Pages redirige (ver sw.js). El enlace enseña a cada uno los pasos de su móvil */
export const INSTALL_URL = "https://stockito.online/instalar/";
const SHARE_TEXT = "Stockito: cuenta las máquinas escaneando las cajas. Así se instala en el móvil:";
/* la hoja de compartir del móvil; si no la hay, se copia el enlace */
export function Compartir({ row = false }) {
  const [state, setState] = useState(""); // "" | copied | failed
  const share = async () => {
    setState("");
    if (navigator.share) {
      try { await navigator.share({ title: "Stockito", text: SHARE_TEXT, url: INSTALL_URL }); return; }
      catch (e) { if (e?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(INSTALL_URL); setState("copied"); } catch (e) { setState("failed"); }
  };
  return (
    <button onClick={share} className="linkbtn w-full flex items-center text-left" style={{ ...(row ? { background: "transparent", borderTop: LINE } : CARD), gap: 14, padding: "13px 16px", color: INK }}>
      <ShareNetwork size={26} style={{ color: ACCENT, flexShrink: 0 }} />
      <span className="flex flex-col flex-1 min-w-0" style={{ gap: 2 }}>
        <span style={{ fontSize: 16, fontWeight: 650 }}>Comparte Stockito</span>
        <span role={state ? "status" : undefined} style={{ fontSize: 14, lineHeight: 1.4, color: MUTED, overflowWrap: "anywhere", userSelect: "text", WebkitUserSelect: "text" }}>{state === "copied" ? "Enlace copiado. Pégalo donde quieras." : state === "failed" ? INSTALL_URL : "Envía el enlace para instalarla"}</span>
      </span>
    </button>
  );
}
const inChrome = () => /CriOS/.test(navigator.userAgent || "");
/* para todos, también con la app ya instalada (Yomer, 26 dic 2026): ahí sirve para enseñársela a otra persona */
export function Instalar({ os, installed = false, open: start = false }) {
  const [safari, setSafari] = useState(!inChrome()); // el navegador en que se está leyendo
  const [open, setOpen] = useState(start);
  if (start) return <Pasos {...{ os, safari, setSafari }} />;
  return <>
    <div style={CARD}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="linkbtn w-full flex items-center text-left" style={{ gap: 14, padding: "13px 16px", color: INK, background: "transparent" }}>
        <DeviceMobile size={26} style={{ color: ACCENT, flexShrink: 0 }} />
        <span className="flex flex-col flex-1 min-w-0" style={{ gap: 2 }}>
          <span style={{ fontSize: 16, fontWeight: 650 }}>Instala Stockito en el móvil</span>
          <span style={{ fontSize: 14, lineHeight: 1.4, color: MUTED }}>{installed ? "Los pasos, para otro móvil" : os === "ios" ? "Mejor antes de contar" : "Se abre desde su icono, como una app"}</span>
        </span>
        <CaretDown size={16} weight="bold" style={{ flexShrink: 0, color: MUTED, transform: open ? "rotate(180deg)" : "none", transition: "transform .15s ease" }} />
      </button>
      <Compartir row />
    </div>
    {open && <Pasos {...{ os, safari, setSafari }} />}
  </>;
}
function Pasos({ os, safari, setSafari }) {
  if (os === "android") return <Steps label="Cómo se instala en Android" items={installAndroid} />;
  return <>
    <p style={{ margin: "0 8px", fontSize: 15, lineHeight: 1.45, color: INK }}>{EMPTY}</p>
    <div role="group" aria-label="Navegador" className="flex" style={{ padding: 3, borderRadius: 999, background: "rgba(30,26,29,.08)" }}>
      {[["Safari", true], ["Chrome", false]].map(([name, v]) => (
        <button key={name} onClick={() => setSafari(v)} aria-pressed={safari === v} className="linkbtn flex-1" style={{ height: 42, borderRadius: 999, fontSize: 15.5, fontWeight: 650, color: safari === v ? INK : MUTED, background: safari === v ? "#fff" : "transparent", boxShadow: safari === v ? "0 1px 4px rgba(30,26,29,.14)" : "none" }}>{name}</button>
      ))}
    </div>
    <Video key={safari ? "s" : "c"} src={safari ? safariVideo : chromeVideo} poster={safari ? safariPoster : chromePoster} title={`Cómo se instala con ${safari ? "Safari" : "Chrome"}`} sub="Medio minuto, toque a toque" label={`Vídeo: cómo se instala con ${safari ? "Safari" : "Chrome"}`} />
    <Steps label="Cómo se instala en el iPhone" items={installIos(safari)} />
  </>;
}

let draft = ""; // lo escrito no se pierde si se cierra la Ayuda sin querer

/* sin IA: una frase, los datos del móvil a la vista y enviar */
function Problem({ info, nick, onSend }) {
  const [open, setOpen] = useState(!!draft);
  const [text, setText] = useState(draft);
  const [state, setState] = useState(""); // "" | sending | sent | error | many
  const write = (v) => { draft = v; setText(v); if (state !== "sending") setState(""); };
  const send = async () => {
    if (!text.trim() || state === "sending") return;
    setState("sending");
    try { await onSend(text.trim()); write(""); setState("sent"); setOpen(false); }
    catch (e) { setState(e?.status === 429 ? "many" : "error"); }
  };
  if (!open) return <>
    {state === "sent" && <p role="status" className="flex items-center" style={{ ...CARD, margin: 0, gap: 10, padding: "14px 16px", fontSize: 15, fontWeight: 600, color: INK }}><CheckCircle size={22} weight="fill" style={{ color: "#2E6B3C", flexShrink: 0 }} />Enviado. ¡Gracias por contarlo!</p>}
    <button onClick={() => { setState(""); setOpen(true); }} className="linkbtn w-full flex items-center justify-center" style={{ ...CARD, minHeight: 52, gap: 10, fontSize: 16, fontWeight: 650, color: ACCENT }}><ChatCircleText size={22} />{state === "sent" ? "Contar otro problema" : "Cuéntanos un problema"}</button>
  </>;
  return (
    <div className="flex flex-col" style={{ ...CARD, padding: 16, gap: 12 }}>
      <label htmlFor="ayuda-problema" style={{ fontSize: 16, fontWeight: 650, color: INK }}>¿Qué ha pasado?</label>
      <textarea id="ayuda-problema" autoFocus={!text} value={text} maxLength={MAX_TEXT} rows={4} onChange={(e) => write(e.target.value)} placeholder="Por ejemplo: la Vertuo Up azul no se lee"
        className="inp w-full" style={{ padding: "11px 13px", borderRadius: 12, border: `1.5px solid ${INK}`, background: "#fff", color: INK, fontSize: 16, lineHeight: 1.4, resize: "none" }} />
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: MUTED }}>También se envía: {nick ? `tu nombre (${nick}) · ` : ""}{infoLine(info)} · un código que distingue este móvil. Tus conteos no.</p>
      {(state === "error" || state === "many") && <p role="alert" style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "var(--st-danger)" }}>{state === "many" ? "Hoy ya han llegado muchos avisos. Prueba mañana." : "No se ha enviado. Mira si tienes conexión y prueba otra vez."}</p>}
      <button onClick={send} disabled={!text.trim() || state === "sending"} className="linkbtn w-full" style={{ height: 50, borderRadius: 999, background: ACCENT, color: "#fff", fontSize: 16, fontWeight: 650, opacity: text.trim() ? 1 : 0.45 }}>{state === "sending" ? "Enviando…" : "Enviar"}</button>
    </div>
  );
}

/* solo en los móviles de Yomer: lo que ha contado la gente */
export function Avisos({ items, onClose }) {
  if (!items.length) return <p style={{ margin: "24px 8px", fontSize: 15, color: MUTED, textAlign: "center" }}>No queda ninguno por mirar.</p>;
  return items.map((a) => (
    <article key={a.id} className="flex flex-col" style={{ ...CARD, padding: 16, gap: 8 }}>
      <span style={{ fontSize: 13.5, color: MUTED }}><b style={{ color: INK, fontWeight: 650 }}>{a.nick || "Sin nombre"}</b> · {new Date(a.created_at.replace(" ", "T") + "Z").toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.45, color: INK, whiteSpace: "pre-wrap", overflowWrap: "anywhere", userSelect: "text", WebkitUserSelect: "text" }}>{a.text}</p>
      <span style={{ fontSize: 13, color: MUTED }}>{infoLine(a)}</span>
      <button onClick={() => onClose(a.id)} className="linkbtn self-start" style={{ height: 40, padding: "0 16px", borderRadius: 999, border: "1px solid rgba(30,26,29,.14)", background: "#fff", color: INK, fontSize: 14.5, fontWeight: 600 }}>Ya está</button>
    </article>
  ));
}

export function Ayuda({ zones = false, info, nick, onSend }) {
  const [open, setOpen] = useState(-1);
  return <>
    <Instalar os={info?.os} installed={info?.installed} />
    <Video src={video} poster={poster} title="Míralo en vídeo" sub="Un conteo entero en 20 segundos" label="Vídeo: cómo se cuenta" />
    <Steps label="Cómo se cuenta" items={steps(zones)} />
    <h3 style={{ margin: "8px 8px 0", fontSize: 16, fontWeight: 650 }}>Si algo no va</h3>
    <div style={CARD}>
      {questions.map(([q, lines], i) => {
        const on = open === i;
        return (
          <div key={q} style={{ borderTop: i ? LINE : "none" }}>
            <button onClick={() => setOpen(on ? -1 : i)} aria-expanded={on} className="linkbtn w-full flex items-center justify-between text-left" style={{ minHeight: 52, gap: 12, padding: "0 16px", fontSize: 16, fontWeight: 600, color: INK, background: "transparent" }}>
              {q}<CaretDown size={16} weight="bold" style={{ flexShrink: 0, color: MUTED, transform: on ? "rotate(180deg)" : "none", transition: "transform .15s ease" }} />
            </button>
            {on && <div className="flex flex-col" style={{ gap: 6, padding: "0 16px 14px", fontSize: 14.5, lineHeight: 1.42, color: MUTED }}>{lines.map((l) => <p key={l} style={{ margin: 0 }}>{l}</p>)}</div>}
          </div>
        );
      })}
    </div>
    <Problem info={info} nick={nick} onSend={onSend} />
  </>;
}
