// @ts-nocheck
/* Stockito · escáner de cajas (prototipo). Vive en /demo/. Lo escaneado se guarda aparte
   (scan-demo-*) hasta que se pulsa «Sumar al conteo», que lo suma a la zona elegida del conteo
   de la app (conteo-actual) y abre la app. */
import { SheetHead, Strip } from "../cristal";
import { useEffect, useRef, useState } from "react";
import { BarcodeDetector, prepareZXingModule } from "barcode-detector/ponyfill";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import zbarUrl from "@undecaf/zbar-wasm/dist/zbar.wasm?url";
import { ArrowRight, Barcode, CaretDown, CaretLeft, CaretRight, Check, Copy, DotsThree, Flashlight, Keyboard, ListNumbers, Minus, Pencil, Plus, SpeakerHigh, SpeakerSlash, Tally, Trash, Undo, X } from "../icons";
import { CATEGORIES, BRANDS, swatchFor, TallyMark, REGISTRAR_DEVICES, REGISTRAR_KEY, shortHash } from "../InventarioNespresso";
import { MachineIcon, MACHINE_CSS, preloadMachines } from "../machines";
import { setUpdateBusy, updateWhenFree } from "../autoUpdate";
import {
  FORMATS, flushTimings, acceptCode, mergeCodes, settleLocal, makeConfirm, meanLuma, torchNeeded, torchTag, torchText, isHardRead, sendHardRead, listHardReads, listProposals, approveProposal, rejectProposal, deleteHardRead, phoneLabel, sendTiming, sendTimingLeaving, secs, GAVE_UP_MS, fetchSharedCodes, shareCode, deleteCode, targetLabel, withBoxColor, isValidTarget, allTargets, targetKey,
  isBack, pickMainBack, bump, tallyTotal, tallyRows, tallyText, applyToCount, coverage, countSoFar,
} from "./scanLogic";
import { makeBoxReader } from "./boxReader";
import { makeHelper } from "./readerHelper";
import { loadZbar, readZbar } from "./zbar";
import { AddSheet } from "../flujoNuevo";
import { BACK_TO_SCAN, backToScan, openZone } from "../stock";
import { boxesToCount, bumpBox, catalogOf, fitBoxes, sameBoxes, splitBoxes } from "../boxColors";
import { assignRest, bumpZone, fitScan, moveZone, noZones, otherZone, restOf, zonesToCount } from "./zonas";
import { dropQuery, goHome, nav, query, useBack, useBackLayer } from "../atras";
import { askAgain, CAM_SIZE, camClosed, camWorks, closeCam, noCamHelp, openCam, opensAlone } from "./camara";
import { Lens, ScanList, ZONES, setScreen, useCamLayout, useNewScreen } from "./pantallaNueva";

// el lector (wasm) va dentro de la app, sin depender de un CDN
const ZX = { locateFile: (p, prefix) => (p.endsWith(".wasm") ? wasmUrl : prefix + p) };
prepareZXingModule({ overrides: ZX });
const ZB = { locateFile: () => zbarUrl };
// los lectores pesan ~640 kB: se descargan y compilan en cuanto la página ya se ve, no al primer escaneo
const warmReader = () => { try { prepareZXingModule({ overrides: ZX, fireImmediately: true }).catch(() => {}); loadZbar(ZB).catch(() => {}); } catch {} };
setTimeout(warmReader, 300);

const TALLY_KEY = "scan-demo-conteo";
const BOXES_KEY = "scan-demo-colores"; // color de las cajas de Pixie escaneadas (ver boxColors.ts)
const ZONES_KEY = "scan-demo-zonas"; // de esas cajas, cuántas son de cada zona (ver zonas.ts)
const ZONE_KEY = "scan-demo-zona"; // zona que se está escaneando
const CODES_KEY = "scan-demo-codigos"; // aprendidos en este móvil
const SHARED_KEY = "scan-demo-compartidos"; // copia de la lista de todos (Cloudflare; sirve sin red)
const MODE_KEY = "scan-demo-modo"; // "contar" | "registrar"
const REMOVED_KEY = "scan-demo-borrados"; // códigos borrados en este móvil (también los de serie)
const newSes = () => Math.random().toString(36).slice(2, 10);
let SES = newSes(), sesUsed = false; // una visita al escáner (cada vez que se monta)
const LENS_KEY = "scan-demo-lente"; // "auto" (lo que elija iOS) | "principal" (solo la cámara trasera normal), prueba 22 dic
/* De cerca, iOS 17+ cambia sola a la gran angular y recorta (WebKit 262416): la imagen pierde nitidez y los códigos de
   barras finas (55N de De'Longhi) dejan de leerse. «Principal» abre la cámara trasera simple, sin ese cambio. */
// el mismo código otra vez en menos de 1,5 s es la misma caja leída dos veces (Yomer, 22 dic: dos pulsaciones casi seguidas
// sumaron dos). Cajas iguales seguidas llevan más: lo más rápido de Carlos fueron 3 s. No se pierde: el aviso deja sumarla.
const DUP_MS = 1500;
const TICK_MS = 35; // pausa entre imágenes (24 dic, Yomer: más rápido; antes 120): una etiqueta fácil pasa de ~240 a ~110 ms
const SAME_FRAME_MS = 120; // sin aviso de imagen nueva, se espera esto antes de volver a leer
const SOUND_KEY = "scan-demo-sonido"; // true = suena también con el iPhone en silencio (Yomer, 22 dic) · false = sin sonido
const TORCH_KEY = "scan-demo-linterna"; // "auto" (sin luz y se enciende solo si está oscuro) | "fija" | "no", por móvil
const ORDER_KEY = "scan-demo-orden"; // { "cat/model/brand/color": ms } última vez que sumó: la lista va de la más reciente a la más antigua
const PENDING_KEY = "scan-demo-pendientes"; // aprendidos aquí que aún no llegaron a la lista de todos
/* rastro de lo que puede parar el escáner (22 dic: a Carlos se le paró dos días a mitad del conteo sin dejar nada):
   errores, cámara congelada, página que iOS cerró y volvió a abrir, y códigos que pidieron registrarse. Va a tiempos
   (outcome error | recarga | desconocido, code = detalle corto); si no hay red, se guarda y se manda luego */
let reports = 0;
const report = (outcome, detail = "", mode = "contar") => {
  try {
    const device = localStorage.getItem("conteo-dispositivo") || "";
    if (!device || (outcome === "error" && reports++ >= 8)) return;
    if (outcome === "cerrado") { sendTimingLeaving({ device, mode, outcome, ms: 0, code: String(detail).slice(0, 60), ses: SES, at: new Date().toISOString() }); return; }
    sendTiming({ device, mode, outcome, ms: 0, code: String(detail).slice(0, 60), ses: SES }).catch(() => {});
  } catch {}
};
const ALIVE_KEY = "scan-demo-vivo"; // { ses, at, n }: la página estaba a la vista; se borra al salir bien
const who = () => ({ nick: localStorage.getItem("conteo-apodo") || "", device: localStorage.getItem("conteo-dispositivo") || "" });
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

const C = { bg: "#ECE8E3", ink: "#1E1A1D", muted: "#625A60", faint: "#8C8389", accent: "#5E2750", accentSoft: "#F1E6EE", line: "rgba(30,26,29,.08)", danger: "#A23A2A" };
const SANS = "'Geist Variable', Geist, system-ui, -apple-system, sans-serif";
const SERIF = "'Fraunces Variable', Fraunces, Georgia, serif";
const GLASS_CARD = { background: "rgba(255,255,255,.62)", WebkitBackdropFilter: "blur(18px) saturate(180%)", backdropFilter: "blur(18px) saturate(180%)", border: "1px solid rgba(255,255,255,.85)", borderRadius: 20, boxShadow: "inset 0 1px 0 #fff, 0 6px 20px rgba(30,26,29,.07)" };
const INK_GLASS = { background: "rgba(30,26,29,.88)", WebkitBackdropFilter: "blur(12px) saturate(180%)", backdropFilter: "blur(12px) saturate(180%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.28), 0 2px 8px rgba(30,26,29,.12)" };
const DARK_GLASS = { background: "rgba(20,17,20,.45)", WebkitBackdropFilter: "blur(10px) saturate(160%)", backdropFilter: "blur(10px) saturate(160%)", border: "1px solid rgba(255,255,255,.18)" };
const WHITE_GLASS = { background: "rgba(255,255,255,.86)", WebkitBackdropFilter: "blur(16px) saturate(180%)", backdropFilter: "blur(16px) saturate(180%)", border: "1px solid rgba(255,255,255,.9)", boxShadow: "inset 0 1px 0 #fff, 0 1px 4px rgba(30,26,29,.10)" };

// recuadro de lectura, en fracción del visor (solo se lee lo que hay dentro)
// recuadro alargado como un código de barras y casi de lado a lado (Yomer, 21 dic: con el recuadro pequeño Carlos se
// alejaba para ver la etiqueta entera y el código quedaba diminuto). Se lee exactamente esta zona.
const BOX = { w: 0.92, h: 0.4 };
// guía: barras tenues dentro del recuadro, para que se entienda que el código debe llenarlo
const GHOST_BARS = [2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 2, 1, 1, 2, 1, 3, 1, 1, 2, 1, 2, 3, 1, 1, 2, 1, 1, 3, 2, 1];

const CSS = `
@keyframes sd-sweep { 0% { top: 8% } 50% { top: 88% } 100% { top: 8% } }
@keyframes sd-pop { 0% { transform: translate(-50%,-50%) scale(.6); opacity: 0 } 15% { transform: translate(-50%,-50%) scale(1.06); opacity: 1 } 25% { transform: translate(-50%,-50%) scale(1) } 85% { opacity: 1 } 100% { transform: translate(-50%,-50%) scale(1); opacity: 0 } }
@keyframes sd-ring { 0% { box-shadow: 0 0 0 0 rgba(94,39,80,.45) } 100% { box-shadow: 0 0 0 18px rgba(94,39,80,0) } }
@keyframes sd-in { from { transform: translateY(8px); opacity: 0 } to { transform: none; opacity: 1 } }
/* fila que acaba de cambiar: fondo suave que se apaga en ~4 s */
@keyframes sd-hl { 0%, 60% { background: var(--hl) } 100% { background: transparent } }
.sd-hl { animation: sd-hl 4s ease-out both; border-radius: 12px }
.sd-sweep { animation: sd-sweep 1.6s ease-in-out infinite }
.sd-pop { animation: sd-pop 1.35s ease-out forwards }
@keyframes sd-card { 0% { transform: translate(-50%,-50%) scale(.6); opacity: 0 } 9% { transform: translate(-50%,-50%) scale(1.06); opacity: 1 } 15% { transform: translate(-50%,-50%) scale(1) } 91% { transform: translate(-50%,-50%) scale(1); opacity: 1 } 100% { transform: translate(-50%,-46%) scale(.96); opacity: 0 } }
@keyframes sd-burst { 0% { transform: translate(-50%,-50%) scale(.4); opacity: .9 } 100% { transform: translate(-50%,-50%) scale(2.6); opacity: 0 } }
@keyframes sd-tint { 0% { opacity: 1 } 100% { opacity: 0 } }
@keyframes sd-stamp { 0%, 30% { transform: scale(0) rotate(-30deg); opacity: 0 } 42% { transform: scale(1.45) rotate(-14deg); opacity: 1 } 54% { transform: scale(1) rotate(-8deg) } 100% { transform: scale(1) rotate(-8deg) } }
.sd-card { animation: sd-card 2.2s cubic-bezier(.2,.9,.3,1) forwards }
@keyframes sd-card2 { 0% { transform: scale(.92); opacity: 0 } 9% { transform: scale(1.02); opacity: 1 } 15% { transform: scale(1) } 88% { opacity: 1 } 100% { opacity: 0 } }
.sd-card2 { animation: sd-card2 2.2s cubic-bezier(.2,.9,.3,1) forwards }
.sd-burst { animation: sd-burst .6s ease-out forwards }
.sd-tint { animation: sd-tint .5s ease-out forwards }
.sd-stamp { animation: sd-stamp 1.25s ease-out both }
@keyframes sd-pill { from { transform: scale(.7); opacity: 0 } 60% { transform: scale(1.06); opacity: 1 } to { transform: none } }
.sd-pill { animation: sd-pill .32s ease-out .12s both }
.sd-ring { animation: sd-ring 1s ease-out infinite }
.sd-in { animation: sd-in .22s ease-out }
@keyframes sd-shake { 0%, 100% { transform: none } 20% { transform: translateX(-8px) } 40% { transform: translateX(7px) } 60% { transform: translateX(-5px) } 80% { transform: translateX(3px) } }
.sd-shake { animation: sd-shake .4s ease-in-out }
@media (prefers-reduced-motion: reduce) { .sd-sweep, .sd-pop, .sd-ring, .sd-in, .sd-burst, .sd-tint, .sd-stamp, .sd-pill { animation: none } .sd-card { animation: none; transform: translate(-50%,-50%) } .sd-card2 { animation: none } }
`;

const buzz = (ms = 40) => { try { navigator.vibrate?.(ms); } catch {} };

/* ── sonido: un «tin» de dos notas al leer; dos notas graves y suaves si el código es nuevo ── */
let audioCtx, soundOn = load(SOUND_KEY, true) !== false;
/* iOS silencia el audio web con el interruptor de silencio (sesión «ambient» por defecto). Con «playback» (iOS 17+)
   el pitido suena aunque el móvil esté en silencio; contra: pausa la música de otra app, como un vídeo.
   Por eso se puede quitar el sonido con el botón del altavoz (y entonces vuelve a «ambient»). */
const setAudioSession = () => { try { if (navigator.audioSession) navigator.audioSession.type = soundOn ? "playback" : "ambient"; } catch {} };
/* Safari solo deja sonar audio que se activa con un toque: se llama al pulsar */
const unlockAudio = () => {
  if (!soundOn) return;
  try {
    setAudioSession();
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch {}
};
const note = (freq, at, dur, vol, type = "sine") => {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008); // ataque corto, sin clic
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(audioCtx.destination); o.start(at); o.stop(at + dur + 0.02);
};
const chime = (ok = true) => {
  if (!soundOn) return;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + 0.01;
    if (ok) { note(1318.5, t, 0.12, 0.12); note(1975.5, t + 0.07, 0.22, 0.1); } // Mi6 → Si6, sube: «hecho»
    // código nuevo: tres pitidos iguales, más fuertes y con más cuerpo (Yomer, 22 dic: el de antes, dos notas suaves que
    // bajaban, se confundía con el bueno y Carlos pudo no notar que el escáner esperaba a que eligiera el modelo)
    else for (let i = 0; i < 3; i++) note(587.3, t + i * 0.16, 0.11, 0.2, "triangle"); // Re5 ×3: «¡eh, mira!»
  } catch {}
};

/* foto pequeña del recuadro (JPEG, máx. 480 px de ancho) para las lecturas difíciles */
/* lienzos reutilizados (22 dic): en iPhone cada <canvas> nuevo reserva memoria que Safari tarda en soltar; con cientos de
   lecturas seguidas la página se puede quedar sin memoria y iOS la cierra (Carlos se quedó sin escáner a mitad) */
const reuse = {};
const scratch = (name) => (reuse[name] ||= document.createElement("canvas"));
const snap = (src) => {
  try {
    const k = Math.min(1, 480 / src.width), c = scratch("snap");
    c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.7);
  } catch { return ""; }
};
/* fallos: el recuadro tal cual lo recibe el lector (sin reducir), para poder reprobarlo después con otro lector o ajustes
   (22 dic, Yomer: «¿hiciste la prueba con las fotos que fallaron?»; a 480 px no se leía casi ninguna). Si pasa del
   límite del servidor (250 000 caracteres) baja la calidad y, si hace falta, el tamaño */
const MAX_IMG = 240000;
const snapFull = (src) => {
  try {
    for (const [k, q] of [[1, 0.9], [1, 0.8], [1, 0.65], [0.8, 0.65], [0.6, 0.65]]) {
      const c = scratch("full");
      c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
      c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
      const u = c.toDataURL("image/jpeg", q);
      if (u.length <= MAX_IMG) return u;
    }
  } catch {}
  return "";
};
const copyCanvas = (src, dst) => {
  try {
    dst ||= scratch("raw");
    dst.width = src.width; dst.height = src.height;
    dst.getContext("2d").drawImage(src, 0, 0);
    return dst;
  } catch { return null; }
};
const fmtWhen = (s) => { try { return new Date(s.replace(" ", "T") + "Z").toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch { return s; } };

function Dot({ name, size = 14 }) {
  const c = swatchFor(name);
  return <span aria-hidden="true" className="inline-block rounded-full flex-shrink-0" style={{ width: size, height: size, background: c || "#DCD6CF", boxShadow: "inset 0 0 0 1.5px rgba(0,0,0,.22)" }} />;
}

const brandLabel = (id) => BRANDS.find((b) => b.id === id)?.label || id;

const readZones = () => fitScan(load(ZONES_KEY, null), load(TALLY_KEY, {}), load(BOXES_KEY, {}));
const zonesSetting = () => (load("conteo-ajustes", {}) || {}).zones !== false;
/* zona al abrir: con cajas en la lista, la que estaba puesta; si no, la del conteo a medias; en un conteo nuevo, Mostrador (quien
   ayer acabó en Depósito no debe empezar hoy ahí sin darse cuenta) */
const startZone = () => {
  const stored = load("conteo-actual", null);
  const z = tallyTotal(load(TALLY_KEY, {})) ? load(ZONE_KEY, "fuera") : countSoFar(stored, load("conteo-historial", [])) ? stored.zone : "fuera";
  return z === "dentro" ? "dentro" : "fuera";
};

/* al volver del resumen sin registrar, sus máquinas vuelven a esta lista (ver backToScan) */
const takeBack = () => {
  try {
    const stored = sessionStorage.getItem(BACK_TO_SCAN) && load("conteo-actual", null);
    sessionStorage.removeItem(BACK_TO_SCAN);
    if (!stored?.counts) return;
    localStorage.setItem(ZONES_KEY, JSON.stringify(readZones())); // antes de sumar: lo que vuelve no trae zona
    const b = backToScan(stored, load(TALLY_KEY, {}), load("conteo-uso", {}), load(BOXES_KEY, {}));
    localStorage.setItem(TALLY_KEY, JSON.stringify(b.tally));
    localStorage.setItem(BOXES_KEY, JSON.stringify(b.boxes));
    localStorage.setItem("conteo-actual", JSON.stringify(b.stored));
    localStorage.setItem("conteo-uso", JSON.stringify(b.usage));
  } catch {}
};

/* cámara sin permiso o que no abre: qué pasa y, si hace falta, los pasos para arreglarlo (Yomer, 30 dic 2026: cortos) */
const NoCamNote = ({ help }) => (
  <div role="alert" style={{ maxWidth: 300 }}>
    {help?.title && <p style={{ fontSize: 17, fontWeight: 650, color: C.ink }}>{help.title}</p>}
    {help?.text && <p style={{ fontSize: 15, color: C.muted, lineHeight: 1.4, marginTop: help.title ? 4 : 0 }}>{help.text}</p>}
    {help?.steps && <ol className="text-left" style={{ listStyle: "none", margin: "8px 0 0", padding: 0, fontSize: 15, lineHeight: 1.3, color: C.ink }}>
      {help.steps.map((t, i) => <li key={t} className="flex" style={{ gap: 10, padding: "3px 0" }}><span aria-hidden="true" style={{ width: 12, fontWeight: 650, color: C.accent }}>{i + 1}</span>{t}</li>)}
    </ol>}
  </div>
);

export default function ScanDemo() {
  useState(() => { if (sesUsed) { SES = newSes(); reports = 0; } sesUsed = true; });
  const [nueva, canSwitch] = useNewScreen(); // pantalla nueva (26 dic): para todos, ver FOR_ALL
  const camBox = useCamLayout();
  const box = nueva ? camBox.box : BOX, boxRef = useRef(box);
  boxRef.current = box;
  const [menu, setMenu] = useState(false); // «…» de la pantalla nueva
  const verb = nueva ? "Añadir" : "Sumar";
  const [local, setLocal] = useState(() => load(CODES_KEY, {}));
  const [shared, setShared] = useState(() => load(SHARED_KEY, {}));
  const [pending, setPending] = useState(() => load(PENDING_KEY, []));
  const [armDel, setArmDel] = useState(null);
  const [removed, setRemoved] = useState(() => load(REMOVED_KEY, []));
  const codes = mergeCodes({}, shared, local, removed, pending);
  const [tally, setTally] = useState(() => { takeBack(); return load(TALLY_KEY, {}); });
  const [boxes, setBoxes] = useState(() => load(BOXES_KEY, {}));
  // con «Separar mostrador y depósito», la zona se elige antes de leer y va con cada caja (Yomer, 26 dic)
  const zonesOn = zonesSetting(), zonal = nueva && zonesOn;
  const [zones, setZones] = useState(readZones);
  const [zone, setZone] = useState(startZone);
  useEffect(() => {
    const f = (e) => { if (e.persisted) { takeBack(); setTally(load(TALLY_KEY, {})); setBoxes(load(BOXES_KEY, {})); setZones(readZones()); setZone(startZone()); setLast(null); } };
    window.addEventListener("pageshow", f);
    return () => window.removeEventListener("pageshow", f);
  }, []);
  const [order, setOrder] = useState(() => load(ORDER_KEY, {}));
  const [hl, setHl] = useState(null); // { key, isNew, at, n } fila resaltada tras leer; n = cuántas se sumaron
  const hlRowRef = useRef(null);
  const [cam, setCam] = useState("off"); // off | starting | on | error
  const [camErr, setCamErr] = useState(null); // { title, text, steps, button } (ver noCamHelp)
  const [hasTorch, setHasTorch] = useState(false); // el móvil deja encender la linterna desde la web
  const [torchMode, setTorchMode] = useState(() => { const v = load(TORCH_KEY, "auto"); return ["auto", "fija", "no"].includes(v) ? v : "auto"; });
  const [toast, setToast] = useState(null); // { text, undo }
  const [known, setKnown] = useState(null); // registrar: tarjeta «Ya registrado» { code, t, key }
  const [flash, setFlash] = useState(null); // { ok, key } animación en el visor tras leer
  const [last, setLast] = useState(null); // { t, n } lo último que se sumó (a mano pueden ser varias), para «Deshacer»
  const [unknown, setUnknown] = useState(null); // código sin dueño → hoja «¿Qué máquina es?»
  const [typing, setTyping] = useState(false);
  const [adding, setAdding] = useState(false); // pantalla nueva: hoja «Añadir a mano»
  const [showCodes, setShowCodes] = useState(false);
  const [hard, setHard] = useState(null); // lecturas difíciles (null = sin pedir); solo móviles con permiso
  const [hardOk, setHardOk] = useState(false); // el servidor deja ver la lista a este móvil
  const [showHard, setShowHard] = useState(false);
  const [stats, setStats] = useState(null); // métricas de lectura de 30 días, por modo
  const [bigImg, setBigImg] = useState(null);
  const [copied, setCopied] = useState(false);
  const [discarding, setDiscarding] = useState(null); // «Descartar escaneos»: null | "stay" | "leave" (confirmar con el número de cajas)
  const [sending, setSending] = useState(false); // hoja «Sumar al conteo»
  const [leaving, setLeaving] = useState(false); // «Volver» con cajas sin sumar: preguntar antes de salir (Yomer, 22 dic)
  // «Registrar modelo»: escanear una caja (p. ej. al venderla) solo para enseñar su código, sin sumarla
  const [mode, setMode] = useState(() => {
    const q = query().get("modo");
    if (q === "registrar" || q === "contar") return q;
    return localStorage.getItem(MODE_KEY) === "registrar" ? "registrar" : "contar";
  });
  // ?modo= vale solo al entrar: se quita de la URL para que una recarga (iOS recarga la página si le falta memoria)
  // no devuelva a «Registrar» a quien estaba contando (Carlos, 21 dic)
  useEffect(() => {
    dropQuery("modo");
  }, []);
  // «Registrar modelo» solo en los móviles de Carlos y Yomer (o los activados con la clave); el resto solo cuenta (22 dic)
  const [canRegister, setCanRegister] = useState(() => localStorage.getItem(REGISTRAR_KEY) === "1");
  useEffect(() => {
    const d = who().device;
    if (!canRegister && d) shortHash(d).then((h) => { if (REGISTRAR_DEVICES.includes(h)) setCanRegister(true); }).catch(() => {});
  }, []);
  // códigos por aprobar (solo Yomer: el servidor dice que no a los demás)
  const [props, setProps] = useState(null); // null = sin pedir
  const [propsOk, setPropsOk] = useState(false);
  useEffect(() => {
    const d = who().device;
    if (!d || props !== null) return;
    listProposals(d).then((items) => { setProps(items); setPropsOk(true); }).catch(() => setProps([]));
  }, [props]);
  const decide = (p, ok) => {
    const d = who().device;
    setProps((l) => (l || []).filter((x) => x.id !== p.id));
    (ok ? approveProposal(p.id, d).then((list) => setShared(list)) : rejectProposal(p.id, d)).catch(() => { setToast({ text: "No se pudo, prueba otra vez" }); setProps(null); });
  };
  const registering = mode === "registrar" && canRegister;
  const canRegisterRef = useRef(canRegister);
  canRegisterRef.current = canRegister;
  const modeRef = useRef(mode);
  modeRef.current = registering ? "registrar" : "contar";
  const [recent, setRecent] = useState([]); // registrados en esta sesión: [{ code, t, isNew }]

  const videoRef = useRef(null);
  const viewRef = useRef(null);
  const streamRef = useRef(null);
  const pausedRef = useRef(false);
  const codesRef = useRef(codes);
  codesRef.current = codes;
  const torchRef = useRef({ has: false, mode: "auto", on: false });
  torchRef.current.has = hasTorch; torchRef.current.mode = torchMode;
  // «auto» empieza apagada al pulsar; el bucle de lectura la enciende si hace falta (torchNeeded)
  const torchWanted = () => torchRef.current.mode === "fija";
  const tagNow = () => torchTag(torchRef.current.has, torchRef.current.mode, torchRef.current.on);
  const setTorchHW = (on) => {
    const t = torchRef.current, track = streamRef.current?.getVideoTracks()[0];
    if (!t.has || !track || t.on === on) return;
    t.on = on;
    track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {});
  };
  // mantener para leer: solo se lee mientras el botón está pulsado, y una caja por pulsación.
  // La linterna: «auto» se enciende sola si está oscuro, «fija» siempre, «no» nunca (se elige con su botón).
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(false);
  // lecturas difíciles: cuándo empezó la pulsación y la última foto del recuadro
  const holdRef = useRef(null); // { t0, raw (copia del recuadro), snapAt, done }
  const lastAcceptRef = useRef(null); // { code, at } de la última lectura aceptada, para no contar la misma caja dos veces
  const confirmRef = useRef(makeConfirm(2)); // el mismo código en 2 fotogramas seguidos antes de aceptarlo
  const lastReadRef = useRef(null); // { code, img, ms } de la última lectura, para guardar la foto si es un código nuevo
  // métrica de cada pulsación (sin foto): leyó, o soltó tras ≥ 1 s sin leer
  // cada fila lleva el código leído y la visita al escáner (SES), para saber qué pasó tras un fallo (Yomer, 22 dic)
  const failOpenRef = useRef(false); // el último intento fue un fallo y aún no se ha leído ni escrito nada
  const logTiming = (outcome, ms, code = "") => {
    const { device } = who();
    if (!device || (outcome === "fallo" && ms < GAVE_UP_MS)) return;
    failOpenRef.current = outcome === "fallo";
    sendTiming({ device, mode: modeRef.current, outcome, ms: Math.round(ms), torch: tagNow(), rot: holdRef.current?.rot || 0, code, ses: SES }).catch(() => {});
  };
  // salir del escáner justo después de un fallo (volver a la app, cerrar, cambiar de app): se apunta una vez
  useEffect(() => {
    const leave = (e) => { // sin evento: se pasó a la portada sin cargar otra página
      if ((e && document.visibilityState === "visible") || !failOpenRef.current) return;
      const { device } = who();
      failOpenRef.current = false;
      if (device) sendTimingLeaving({ device, mode: modeRef.current, outcome: "salida", ms: 0, ses: SES });
    };
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("pagehide", leave);
    return () => { document.removeEventListener("visibilitychange", leave); window.removeEventListener("pagehide", leave); leave(); };
  }, []);
  // salir del escáner con cajas sin sumar al conteo: se apunta cuántas (una vez por cada total distinto)
  const leftRef = useRef(0), leftSentRef = useRef(0);
  useEffect(() => {
    const leave = (e) => {
      const n = leftRef.current;
      if ((e && document.visibilityState === "visible") || !n || n === leftSentRef.current) return;
      const { device } = who();
      leftSentRef.current = n;
      if (device) sendTimingLeaving({ device, mode: "contar", outcome: "pendiente", ms: n, ses: SES });
    };
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("pagehide", leave);
    return () => { document.removeEventListener("visibilitychange", leave); window.removeEventListener("pagehide", leave); leave(); };
  }, []);
  const logHard = (outcome, ms, img, code = "", extra = {}) => {
    const { device, nick } = who();
    if (!device || !isHardRead(outcome, ms)) return;
    sendHardRead({ device, mode: modeRef.current, outcome, ms: Math.round(ms), code, torch: tagNow(), rot: holdRef.current?.rot || 0, ua: `${navigator.userAgent} · cam: ${camInfoRef.current} · lente: ${lensRef.current}`.slice(0, 200), img: img || "", nick, ...extra })
      .then(() => setHard(null)) // se vuelve a pedir (con fotos solo si la lista está abierta)
      .catch(() => {});
  };
  const arm = (on) => {
    const was = armedRef.current;
    if (on && !was) { holdRef.current = { t0: performance.now(), raw: null, snapAt: 0, done: false }; confirmRef.current.reset(); setFlash(null); } // la tarjeta se quita al volver a pulsar: si no, tapa la cámara (Yomer, 24 dic)
    if (!on && was && holdRef.current && !holdRef.current.done) {
      const h = holdRef.current;
      const ms = performance.now() - h.t0;
      logTiming("fallo", ms);
      logHard("fallo", ms, h.raw ? snapFull(h.raw) : "");
    }
    if (!on) holdRef.current = null;
    armedRef.current = on; setArmed(on);
    if (on) unlockAudio();
    setTorchHW(torchWanted());
  };
  pausedRef.current = !!unknown || typing || sending;

  useEffect(() => { const t = setTimeout(preloadMachines, 600); return () => clearTimeout(t); }, []);
  useEffect(() => { localStorage.setItem(TALLY_KEY, JSON.stringify(tally)); }, [tally]);
  // las que se quitan sin decir el color, y lo descartado desde la app, dejan de contar también aquí
  useEffect(() => { const fit = fitBoxes(boxes, (k) => tally[k] || 0); if (!sameBoxes(fit, boxes)) setBoxes(fit); else localStorage.setItem(BOXES_KEY, JSON.stringify(boxes)); }, [tally, boxes]);
  useEffect(() => { const fit = fitScan(zones, tally, boxes); if (JSON.stringify(fit) !== JSON.stringify(zones)) setZones(fit); else localStorage.setItem(ZONES_KEY, JSON.stringify(zones)); }, [zones, tally, boxes]);
  useEffect(() => { localStorage.setItem(ZONE_KEY, JSON.stringify(zone)); }, [zone]);
  useEffect(() => { localStorage.setItem(ORDER_KEY, JSON.stringify(order)); }, [order]);
  useEffect(() => { if (!Object.keys(tally).length && Object.keys(order).length) setOrder({}); }, [tally]);
  // la fila nueva o cambiada: si no se ve, llevarla a la vista (sin tapar el visor: solo lo justo)
  useEffect(() => {
    if (!hl) return;
    const el = hlRowRef.current, r = el?.getBoundingClientRect();
    if (r && (r.top < 0 || r.bottom > window.innerHeight)) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const t = setTimeout(() => setHl(null), 4000);
    return () => clearTimeout(t);
  }, [hl]);
  useEffect(() => { localStorage.setItem(MODE_KEY, mode); }, [mode]);
  useEffect(() => { localStorage.setItem(CODES_KEY, JSON.stringify(local)); }, [local]);
  useEffect(() => { localStorage.setItem(SHARED_KEY, JSON.stringify(shared)); }, [shared]);
  useEffect(() => { localStorage.setItem(PENDING_KEY, JSON.stringify(pending)); }, [pending]);
  useEffect(() => { localStorage.setItem(REMOVED_KEY, JSON.stringify(removed)); }, [removed]);

  useEffect(() => { setLocal((p) => settleLocal(p, shared, pending)); }, [shared, pending]);

  /* al abrir y al volver la red: baja la lista de todos y sube lo aprendido aquí */
  const localRef = useRef(local); localRef.current = local;
  const pendingRef = useRef(pending); pendingRef.current = pending;
  const sync = async () => {
    try {
      let list = await fetchSharedCodes();
      for (const code of pendingRef.current) {
        const t = localRef.current[code];
        if (t) list = (await shareCode(code, t, who())).codes;
        setPending((p) => p.filter((c) => c !== code));
      }
      setShared(list);
      // en los móviles que borran en el servidor (Carlos, Yomer), un código que vuelve a estar en la lista es que alguien
      // lo registró otra vez: deja de estar oculto aquí
      if (canRegisterRef.current) setRemoved((p) => { const n = p.filter((c) => !list[c]); return n.length === p.length ? p : n; });
    } catch {}
  };
  useEffect(() => { sync(); window.addEventListener("online", sync); return () => window.removeEventListener("online", sync); }, []);
  useEffect(() => { if (!known) return; const t = setTimeout(() => setKnown(null), 8000); return () => clearTimeout(t); }, [known]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 2200); return () => clearTimeout(t); }, [flash]);

  /* suma o resta en la lista; `box` = color de la caja (solo Pixie) */
  const change = (t, box, d) => { setTally((p) => bump(p, catalogOf({ ...t, box }), d)); setBoxes((p) => bumpBox(p, t, box, d)); if (zonal) setZones((p) => bumpZone(p, zone, t, box, d)); };
  // al cambiar de zona, ↺ y los avisos de la última caja se quitan: eran de la otra
  const pickZone = (z) => { if (z === zone) return; arm(false); buzz(); setZone(z); setLast(null); setHl(null); setToast(null); setFlash(null); };
  const moveRow = (r, n) => { buzz(); setZones((p) => moveZone(p, zone, r, n)); setLast(null); setHl(null); };
  const boxOf = (code, t) => (t.color ? "" : withBoxColor(code, t).color);
  const undoLast = () => { if (!last) return; change(last.t, last.box, -last.n); setLast(null); setHl(null); setToast(null); };
  const addOne = (t, text, isNew = false, n = 1, box = "") => {
    change(t, box, n);
    const base = targetKey(t), key = nueva && box ? targetKey({ ...t, color: box }) : base, at = Date.now(); // la pantalla de antes tiene una sola fila de Pixie
    setOrder((o) => ({ ...o, [base]: at, [key]: at }));
    setHl({ key, isNew, at, n });
    setLast({ t, n, box });
    // sin aviso «+1 … · Deshacer» (Yomer, 22 dic: tapaba la fila nueva y hacía ruido): ya están la tarjeta, la fila
    // resaltada con +1 y el botón ↺ para deshacer la última
    setToast(null);
  };

  /* un código aceptado entra aquí (cámara o teclado) */
  const handleCode = (code, { dup = false } = {}) => {
    const t = codesRef.current[code];
    if (dup && t && isValidTarget(t)) {
      // la misma caja leída dos veces seguidas: no se suma, pero se puede sumar con un toque si eran dos cajas
      buzz(20);
      setToast({ text: "Esa ya se sumó", action: { label: "Sumar otra", icon: Plus, run: () => { buzz(); chime(true); setFlash({ ok: true, key: Date.now(), t: withBoxColor(code, t) }); addOne(t, `+1 ${targetLabel(t)}`, false, 1, boxOf(code, t)); } } });
      return;
    }
    if (modeRef.current === "registrar" && t && isValidTarget(t)) {
      // ya lo conocemos: decir cuál es, sin sumar nada
      buzz(); chime(true);
      setFlash({ ok: true, key: Date.now(), text: "Ya registrado", t: withBoxColor(code, t) });
      setRecent((r) => [{ code, t, isNew: false }, ...r.filter((x) => x.code !== code)].slice(0, 8)); setHl({ key: code, isNew: false, at: Date.now() });
      setToast(null);
      setKnown({ code, t: withBoxColor(code, t), key: Date.now() });
      return;
    }
    if (t && isValidTarget(t)) {
      buzz(); chime(true);
      setFlash({ ok: true, key: Date.now(), t: withBoxColor(code, t) });
      addOne(t, `+1 ${targetLabel(t)}`, false, 1, boxOf(code, t));
    } else {
      buzz(120); chime(false);
      setFlash({ ok: false, key: Date.now() });
      report("desconocido", code, modeRef.current); // qué caja pidió registrarse (22 dic: a Carlos le pidió una de ayer)
      setUnknown(code);
    }
  };
  const handleRef = useRef(handleCode);
  handleRef.current = handleCode;

  const stopCam = () => {
    closeCam(streamRef.current);
    streamRef.current = null;
    torchRef.current.on = false;
    setHasTorch(false);
    setCam("off");
  };

  const startingRef = useRef(false);
  const [lens, setLens] = useState(() => (load(LENS_KEY, "auto") === "principal" ? "principal" : "auto"));
  const lensRef = useRef(lens); lensRef.current = lens;
  const [lensChoice, setLensChoice] = useState(false); // solo si el móvil tiene varias cámaras traseras
  const camInfoRef = useRef(""); // qué cámara y resolución da el navegador, va con cada lectura difícil (ua)
  const toggleLens = () => {
    const next = lens === "auto" ? "principal" : "auto";
    lensRef.current = next; setLens(next);
    localStorage.setItem(LENS_KEY, JSON.stringify(next));
    closeCam(streamRef.current); streamRef.current = null;
    setCam("off"); setTimeout(startCam, 50);
  };
  const goneRef = useRef(false); // se salió del escáner con la cámara aún abriéndose
  useEffect(() => { goneRef.current = false; return () => { goneRef.current = true; }; }, []);
  // sin un toque de por medio: solo si iOS no va a preguntar por eso (ver camara.ts)
  const startAlone = () => { if (opensAlone() && !goneRef.current) startCam(); };
  const startCam = async () => {
    if (startingRef.current || streamRef.current) return; // nunca dos cámaras a la vez
    startingRef.current = true;
    unlockAudio();
    setCam("starting"); setCamErr(null);
    try {
      let stream = await openCam();
      // con permiso ya hay nombres de cámaras: ¿hay más de una trasera? entonces se puede elegir la principal
      try {
        const devs = await navigator.mediaDevices.enumerateDevices();
        const main = pickMainBack(devs), backs = devs.filter((d) => d.kind === "videoinput" && isBack(d.label || "")).length;
        setLensChoice(backs > 1 && main ? true : false);
        const cur = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
        if (lensRef.current === "principal" && main && main.deviceId !== cur) {
          closeCam(stream);
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: main.deviceId }, ...CAM_SIZE } });
        }
      } catch {}
      if (goneRef.current) { closeCam(stream); return; }
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      try { const st = track.getSettings?.() || {}; camInfoRef.current = `${track.label || "?"} ${st.width || "?"}x${st.height || "?"}${st.zoom ? ` zoom ${st.zoom}` : ""}`; } catch {}
      // si iOS corta la cámara (llamada, bloqueo, otra app), se vuelve a abrir sola en vez de quedarse congelada
      track.addEventListener("ended", () => { if (streamRef.current === stream) { report("error", "camara ended"); camClosed(); streamRef.current = null; setCam("off"); setTimeout(startAlone, 300); } });
      try { await track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch {}
      try { if (track.getCapabilities?.().torch) setHasTorch(true); } catch {}
      const v = videoRef.current;
      v.srcObject = stream;
      await v.play();
      setCam("on");
      camWorks();
    } catch (e) {
      report("error", `camara ${e?.name || ""} ${e?.message || ""}`.trim());
      setCam("error");
      setCamErr(e?.name === "NotAllowedError" ? { ...noCamHelp(), blocked: true } : { text: "No se pudo abrir la cámara. Sigue contando a mano." });
    } finally { startingRef.current = false; }
  };
  const retryCam = () => { if (!(cam === "error" && camErr?.blocked && askAgain())) startCam(); };

  const [sound, setSound] = useState(soundOn);
  const toggleSound = () => {
    soundOn = !soundOn; setSound(soundOn);
    localStorage.setItem(SOUND_KEY, JSON.stringify(soundOn));
    setAudioSession();
    if (soundOn) { unlockAudio(); chime(true); } // se oye al activarlo: así se sabe que funciona
  };

  const cycleTorch = () => {
    const next = { auto: "fija", fija: "no", no: "auto" }[torchMode];
    torchRef.current.mode = next;
    setTorchMode(next);
    localStorage.setItem(TORCH_KEY, JSON.stringify(next));
    setTorchHW(torchWanted() || (next === "auto" && armedRef.current && torchRef.current.on));
  };

  /* bucle de lectura: recorta el recuadro del vídeo y lo pasa al lector */
  useEffect(() => {
    if (cam !== "on") return;
    let detector = new BarcodeDetector({ formats: FORMATS });
    let alive = true, busy = false, timer;
    // si el lector se cuelga (no contesta en 3 s), se descarta y se crea otro: antes el bucle se quedaba parado para siempre
    const detect = (src) => Promise.race([
      detector.detect(src),
      new Promise((_, rej) => setTimeout(() => rej(new Error("lento")), 3000)),
    ]).catch((e) => { if (e?.message === "lento") detector = new BarcodeDetector({ formats: FORMATS }); return []; });
    // si ZBar no carga, o aún se está descargando (almacén sin cobertura), se sigue con los demás sin esperarlo
    let zbarOn = false, zbarAsk = 0;
    const zbar = async (c) => {
      if (!zbarOn) {
        if (performance.now() - zbarAsk > 2000 || !zbarAsk) { zbarAsk = performance.now(); loadZbar(ZB).then(() => { zbarOn = true; }).catch(() => {}); }
        return [];
      }
      return readZbar(ZB, c.getContext("2d").getImageData(0, 0, c.width, c.height)).catch(() => []);
    };
    const helper = makeHelper(() => new Worker(new URL("./readerWorker.ts", import.meta.url), { type: "module" }), (why) => report("error", `hilo: ${why}`));
    const reader = makeBoxReader({ helper, canvasFor: (name) => scratch(`tick-${name}`), detect, zbar, isKnown: (c) => !!codesRef.current[c], knownCodes: () => Object.keys(codesRef.current) });
    const { canvas, ctx } = reader;
    // la cámara da ~30 imágenes por segundo: con una pausa tan corta se podría leer dos veces la misma, y entonces las dos lecturas
    // iguales que se piden no protegerían de un código falso. Si el navegador no avisa de cada imagen nueva, se espera lo de antes
    let shown = 0, used = -1, usedAt = 0, watched = null;
    const fresh = (v) => {
      if (v.requestVideoFrameCallback && watched !== v) {
        watched = v;
        const next = () => { shown++; if (alive && watched === v) v.requestVideoFrameCallback(next); };
        v.requestVideoFrameCallback(next);
      }
      const now = performance.now();
      if (shown === used && now - usedAt < SAME_FRAME_MS) return false;
      used = shown; usedAt = now;
      return true;
    };
    const tick = async () => {
      if (!alive) return;
      const v = videoRef.current, view = viewRef.current;
      if (!busy && armedRef.current && !pausedRef.current && v?.videoWidth && view && fresh(v)) {
        busy = true;
        try {
          // object-fit: cover → qué parte del vídeo cae dentro del recuadro
          const vw = v.videoWidth, vh = v.videoHeight, cw = view.clientWidth, ch = view.clientHeight;
          const s = Math.max(cw / vw, ch / vh);
          const ox = (vw * s - cw) / 2, oy = (vh * s - ch) / 2;
          const bw = cw * boxRef.current.w, bh = ch * boxRef.current.h, bx = (cw - bw) / 2, by = (ch - bh) / 2;
          const sx = (bx + ox) / s, sy = (by + oy) / s, sw = bw / s, sh = bh / s;
          const area = { sx, sy, sw, sh, fx: Math.max(0, ox / s), fw: Math.round(Math.min(vw, cw / s)) };
          reader.grab(v, area);
          const h = holdRef.current, now = performance.now();
          // linterna «auto»: primero sin luz (el reflejo en el blanco confunde al lector); se enciende si tarda o está oscuro
          const tr = torchRef.current;
          if (h && tr.has && tr.mode === "auto" && !tr.on) {
            const luma = h.luma ?? (h.luma = meanLuma(ctx.getImageData(0, 0, canvas.width, canvas.height).data));
            if (torchNeeded(now - h.t0, luma)) setTorchHW(true);
          }
          if (h && now - h.snapAt > 700) { h.raw = copyCanvas(canvas, h.raw); h.snapAt = now; } // por si suelta sin leer: copia sin comprimir (se codifica al soltar)
          const code = confirmRef.current(await reader.readFrame(v, area, h));
          if (code && armedRef.current) {
            const img = snap(canvas), ms = h ? performance.now() - h.t0 : 0;
            lastReadRef.current = { code, img, ms };
            if (h) { h.done = true; logTiming("ok", ms, code); if (isHardRead("ok", ms)) logHard("ok", ms, img, code); }
            arm(false);
            const prev = lastAcceptRef.current, at = performance.now();
            lastAcceptRef.current = { code, at };
            if (modeRef.current === "contar" && prev && prev.code === code && at - prev.at < DUP_MS) handleRef.current(code, { dup: true });
            else handleRef.current(code);
          }
        } catch (e) { report("error", `lectura: ${e?.message || e}`); }
        busy = false;
      }
      timer = setTimeout(tick, TICK_MS);
    };
    tick();
    /* vigilante: si el vídeo deja de avanzar 3 s con la página a la vista (pista «muted», cámara congelada), se reabre
       la cámara y se apunta. Como mucho 3 veces por minuto, para no entrar en bucle */
    let lastT = -1, still = 0, restarts = [];
    const dog = setInterval(() => {
      const v = videoRef.current;
      if (!alive || !v || document.visibilityState !== "visible" || !streamRef.current) { still = 0; lastT = -1; return; }
      const t = v.currentTime;
      still = t === lastT ? still + 1 : 0; lastT = t;
      if (still < 3) return;
      still = 0;
      const now = Date.now(); restarts = restarts.filter((x) => now - x < 60000);
      if (restarts.length >= 3) return;
      restarts.push(now);
      const tr = streamRef.current?.getVideoTracks()[0];
      report("error", `camara parada${tr?.muted ? " muted" : ""}${v.paused ? " pausa" : ""} ${tr?.readyState || "?"}`);
      closeCam(streamRef.current); streamRef.current = null;
      setCam("off"); setTimeout(startCam, 300);
    }, 1000);
    return () => { alive = false; clearTimeout(timer); clearInterval(dog); helper.close(); };
  }, [cam]);
  /* ¿la visita anterior acabó sin salir? (iOS cierra la página por memoria y la vuelve a abrir): se apunta una vez */
  useEffect(() => {
    const prev = load(ALIVE_KEY, null);
    if (prev && prev.ses !== SES && Date.now() - prev.at < 10 * 60000) report("recarga", `${prev.ses} hace ${Math.round((Date.now() - prev.at) / 1000)}s cajas ${prev.n}`);
    const beat = () => { if (document.visibilityState === "visible") localStorage.setItem(ALIVE_KEY, JSON.stringify({ ses: SES, at: Date.now(), n: leftRef.current })); };
    let gone = false;
    const bye = () => { localStorage.removeItem(ALIVE_KEY); if (!gone) { gone = true; report("cerrado", `cajas ${leftRef.current}`, modeRef.current); } };
    const vis = () => { if (document.visibilityState === "visible") { if (gone) { gone = false; report("abierto", `vuelve cajas ${leftRef.current}`, modeRef.current); } beat(); } else bye(); };
    beat();
    report("abierto", `cajas ${leftRef.current}`, modeRef.current);
    const t = setInterval(beat, 5000);
    document.addEventListener("visibilitychange", vis); window.addEventListener("pagehide", bye);
    const onErr = (e) => report("error", `js: ${e?.message || e?.reason?.message || e?.reason || "?"}`);
    window.addEventListener("error", onErr); window.addEventListener("unhandledrejection", onErr);
    flushTimings();
    window.addEventListener("online", flushTimings);
    return () => { clearInterval(t); bye(); document.removeEventListener("visibilitychange", vis); window.removeEventListener("pagehide", bye); window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onErr); window.removeEventListener("online", flushTimings); };
  }, []);

  useEffect(() => () => { closeCam(streamRef.current); streamRef.current = null; }, []);
  // al volver a la página: si la cámara murió mientras tanto, reabrirla; si el vídeo se quedó en pausa, seguir
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      const track = streamRef.current?.getVideoTracks()[0];
      if (streamRef.current && (!track || track.readyState === "ended")) { closeCam(streamRef.current); streamRef.current = null; setCam("off"); startAlone(); }
      else if (streamRef.current && videoRef.current?.paused) videoRef.current.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  useEffect(() => {
    const device = who().device;
    if (!device || hard !== null) return;
    listHardReads(device, showHard).then(({ items, stats }) => { setHard(items); setStats(stats); setHardOk(true); }).catch(() => {});
  }, [hard, showHard]);
  // la cámara se abre sola al entrar (Yomer, 21 dic); el botón queda de respaldo si falla o se cierra
  useEffect(() => { if (navigator.mediaDevices?.getUserMedia) startAlone(); }, []);

  /* borrar un código: de este móvil, de la lista de todos (si hay permiso) y, si es de serie, ocultarlo aquí */
  const forgotRef = useRef({}); // lo que decía la lista de todos de cada código borrado aquí
  const forget = (code, quiet = false) => {
    if (shared[code]) forgotRef.current[code] = targetKey(shared[code]);
    setLocal((p) => { const n = { ...p }; delete n[code]; return n; });
    setPending((p) => p.filter((c) => c !== code));
    setShared((p) => { const n = { ...p }; delete n[code]; return n; });
    setRemoved((p) => (p.includes(code) ? p : [...p, code]));
    setRecent((r) => r.filter((x) => x.code !== code));
    // borrado también en el servidor: ya no hace falta ocultarlo aquí (antes quedaba oculto para siempre, aunque
    // alguien lo volviera a registrar, y este móvil lo pedía una y otra vez; 22 dic)
    deleteCode(code, who()).then((list) => { setShared(list); setRemoved((p) => p.filter((c) => c !== code)); }).catch(() => { if (!quiet) setToast({ text: "Borrado solo en este móvil" }); });
  };

  const assign = (t) => {
    const code = unknown, target = { cat: t.cat, model: t.model, brand: t.brand, color: t.color };
    // corrige un código que la lista de todos aún tiene mal: aquí vale lo nuevo hasta que la lista cambie
    const over = removed.includes(code) ? (shared[code] ? targetKey(shared[code]) : forgotRef.current[code]) : "";
    setRemoved((p) => p.filter((c) => c !== code));
    setLocal((p) => ({ ...p, [code]: over ? { ...target, over } : target }));
    setPending((p) => (p.includes(code) ? p : [...p, code]));
    shareCode(code, target, who()).then(({ codes: list }) => {
      setShared(list); setPending((p) => p.filter((c) => c !== code));
    }).catch(() => {});
    // foto del código recién registrado, para revisar que el modelo y el color son los buenos (Yomer, 21 dic)
    const lr = lastReadRef.current?.code === code ? lastReadRef.current : null;
    logHard("nuevo", lr?.ms || 0, lr?.img || "", code, { target: targetLabel(target) });
    if (modeRef.current === "registrar") {
      setRecent((r) => [{ code, t, isNew: true }, ...r.filter((x) => x.code !== code)].slice(0, 8)); setHl({ key: code, isNew: true, at: Date.now() });
      setKnown(null);
      setFlash({ ok: true, key: Date.now(), text: "Registrado", t, isNew: true });
      setToast({ text: `Registrado: ${targetLabel(t)}`, undo: () => forget(code, true) });
    } else addOne(t, canRegister ? `Aprendido. +1 ${targetLabel(t)}` : `+1 ${targetLabel(t)} · solo en tu móvil hasta que se apruebe`, true, 1, boxOf(code, target));
    setUnknown(null);
  };

  /* «Sumar al conteo»: suma a la zona elegida del conteo de la app y la abre */
  const sendToCount = (to) => { // to = zona de las que no la tienen
    const stored = load("conteo-actual", null), history = load("conteo-historial", []);
    const split = zonesOn && assignRest(zones, tally, boxes, to);
    let sent;
    if (split) sent = zonesToCount(stored, history, split);
    else {
      sent = applyToCount(stored, history, tally, to, false);
      sent.next = boxesToCount(sent.next, sent.next.zone, fitBoxes(boxes, (k) => tally[k] || 0));
    }
    const { next, resetFrom } = sent;
    localStorage.setItem("conteo-actual", JSON.stringify(zonal ? openZone(next, zone) : next));
    // cuántas cajas del escáner llegan al conteo (Yomer, 22 dic: no se sabía si Carlos las sumó o las contó a mano).
    // Va en tiempos (sumado: ms = cajas, code = zona) y en el uso del conteo, que viaja con el conteo guardado
    const n = tallyTotal(tally), { device } = who();
    leftRef.current = 0;
    for (const [z, k] of split ? ZONES.map(([id]) => [id, tallyTotal(split[id].tally)]) : [[to, n]])
      if (device && k) sendTimingLeaving({ device, mode: "contar", outcome: "sumado", ms: k, code: z, ses: SES });
    try {
      const u = resetFrom ? {} : load("conteo-uso", {}) || {};
      localStorage.setItem("conteo-uso", JSON.stringify({ ...u, scanned: (Number(u.scanned) || 0) + n, scannedTimes: (Number(u.scannedTimes) || 0) + 1 }));
    } catch {}
    if (resetFrom) localStorage.setItem("conteo-oferta-vista", resetFrom); // la app no ofrece «¿Seguir con el último?»
    localStorage.setItem(TALLY_KEY, "{}"); localStorage.setItem(BOXES_KEY, "{}");
    localStorage.setItem(ZONES_KEY, JSON.stringify(noZones()));
    setTally({}); setBoxes({}); setZones(noZones());
    stopCam();
    // pantalla nueva: la app enseña el resumen, y allí se corrige y se registra (Yomer, 26 dic)
    nav(nueva ? "../?revisar=1" : "../");
  };

  // la última sumada arriba (Yomer, 21 dic: abajo se perdía); las de antes de este cambio, en orden GESIMO detrás
  const shown = zonal ? zones[zone] : { tally, boxes }; // con zonas, la lista es la de la zona elegida
  const rows = (nueva ? splitBoxes(tallyRows(shown.tally), shown.boxes) : tallyRows(tally)).map((r, i) => ({ ...r, i, at: order[targetKey(r)] || 0 })).sort((a, b) => b.at - a.at || a.i - b.i);
  const total = tallyTotal(tally);
  const [, zoneLabel, , ZoneIcon] = ZONES.find(([id]) => id === zone);
  const zoneN = Object.fromEntries(ZONES.map(([id]) => [id, tallyTotal(zones[id].tally)]));
  const noZone = zonal ? total - zoneN.fuera - zoneN.dentro : 0; // escaneadas antes de separar por zonas
  const leaveOkRef = useRef(false);
  const goBack = () => { leaveOkRef.current = true; document.querySelector('a[href="../"]')?.click(); };
  const onBack = (e) => {
    // con cajas sin sumar, primero preguntar (22 dic: Carlos no sabía si su conteo se había perdido)
    if (total > 0 && !leaveOkRef.current && !nueva) { e.preventDefault(); arm(false); setLeaving(true); return; }
    if (nueva) { e.preventDefault(); if (!goHome()) nav("../", { replace: true }); return; }
    // venimos de la app: atrás del navegador la recupera al instante (sin recargar)
    try { if (window.history.length > 1 && document.referrer && new URL(document.referrer).origin === window.location.origin && !new URL(document.referrer).pathname.includes("/demo/")) { e.preventDefault(); window.history.back(); } } catch {}
  };
  /* gesto de atrás (ver atras.ts): primero cierra la hoja abierta; sin hojas, vuelve a la portada. «¿Qué máquina es?» no se
     cierra así, como al tocar fuera: la caja se quedaría sin contar sin que nadie lo decidiera */
  useBack(nueva, false);
  useBackLayer(menu, () => setMenu(false));
  useBackLayer(adding, () => setAdding(false));
  useBackLayer(typing, () => setTyping(false));
  useBackLayer(sending, () => setSending(false));
  useBackLayer(discarding, () => setDiscarding(null));
  useBackLayer(unknown, () => {});
  useBackLayer(bigImg, () => setBigImg(null), 20);
  const barOn = total > 0 && !sending && !leaving && !discarding && !unknown && !typing;
  /* «Descartar escaneos» (Yomer, 22 dic): borra solo las cajas del escáner, nunca el conteo de la app. Desde la lista se
     puede deshacer; al salir no (ya se confirmó con el número de cajas) */
  const discard = (then) => {
    const keep = { tally, boxes, zones, order, last }, n = total;
    setTally({}); setBoxes({}); setZones(noZones()); setOrder({}); setLast(null); setDiscarding(null);
    if (then === "leave") { goBack(); return; }
    setToast({ text: `${n} ${cajas(n)} descartada${n === 1 ? "" : "s"}`, undo: () => { setTally(keep.tally); setBoxes(keep.boxes); setZones(keep.zones); setOrder(keep.order); setLast(keep.last); } });
  };
  // desde el aviso de la app («Sumar»): abrir directamente la hoja de sumar
  useEffect(() => {
    if (!query().has("sumar")) return;
    dropQuery("sumar");
    if (total > 0 && !nueva) setSending(true);
  }, []);
  leftRef.current = total;
  // lo que ya hay en el conteo de la app (se lee de nuevo en cada render: es barato y así está al día al volver)
  const live = load("conteo-actual", null), past = load("conteo-historial", []);
  const prev = countSoFar(live, past);
  // si es el conteo ya registrado hoy, lo que se añada lo cambia: se dice (Yomer, 26 dic: creía estar en uno nuevo)
  const ofToday = nueva && live?.entry && (Array.isArray(past) ? past : []).some((h) => h && !h.deleted && h.id === live.entry && new Date(h.at).toDateString() === new Date().toDateString()) ? " de hoy" : "";
  const prevText = !prev ? "" : zonesOn && prev.fuera && prev.dentro ? `Se sumarán al conteo${ofToday} · Mostrador ${prev.fuera} · Depósito ${prev.dentro}`
    : `Se sumarán a ${prev.total === 1 ? "la caja" : `las ${prev.total}`} del conteo${ofToday}${zonesOn ? ` (${prev.fuera ? "Mostrador" : "Depósito"})` : ""}`;
  const codeList = Object.entries(codes);
  const cov = coverage(codes);
  const cajas = (n) => (n === 1 ? "caja" : "cajas");

  const copy = async () => {
    try { await navigator.clipboard.writeText(tallyText(tally)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {}
  };

  // versión nueva publicada: recarga sola al volver a la página, pero nunca leyendo una caja, con una hoja
  // abierta o con la cámara funcionando (recargar puede volver a pedir permiso de cámara en iOS)
  const camLive = () => { const tr = streamRef.current?.getVideoTracks()[0]; return !!tr && tr.readyState === "live"; };
  const updBusy = !!(armed || unknown || sending || leaving || discarding || typing || adding || showCodes || showHard || menu || bigImg || toast || known || flash);
  const updBusyRef = useRef(updBusy);
  updBusyRef.current = updBusy;
  useEffect(() => { setUpdateBusy(() => updBusyRef.current || camLive()); }, []);
  useEffect(() => { if (!updBusy && !camLive()) updateWhenFree(); }, [updBusy, cam]);

  const boxStyle = { left: `${(1 - box.w) * 50}%`, top: `${(1 - box.h) * 50}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` };
  const cornerColor = flash ? (flash.ok ? (nueva ? "#E2B9D4" : "#7FD3A1") : "#F2C46B") : unknown ? "#F2C46B" : armed ? "#E2B9D4" : "rgba(255,255,255,.9)";
  /* pulsar para leer. Se captura el dedo: si se desliza, sigue leyendo hasta soltar */
  const holdProps = {
    onPointerDown: (e) => {
      e.preventDefault();
      if (e.isPrimary === false) return; // un segundo dedo mientras el primero sigue pulsando no vuelve a armar
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      if (!unknown) arm(true);
    },
    onPointerUp: (e) => { if (e.isPrimary !== false) arm(false); },
    onPointerCancel: (e) => { if (e.isPrimary !== false) arm(false); },
    onLostPointerCapture: (e) => { if (e.isPrimary !== false) arm(false); },
    onContextMenu: (e) => e.preventDefault(),
  };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

        {/* tarjeta de lectura: fuera del visor para poder ser más grande que él (Yomer, 21 dic: que se lean bien
            modelo, marca y color, cada uno en su sitio, para pillar de un vistazo un color o una marca equivocados) */}
  // Pixie: el color de la caja no está en el catálogo. La pantalla nueva dice cuántas van de ese color, como su fila
  const flashKey = flash?.t && targetKey(flash.t.model === "Pixie" ? { ...flash.t, color: "" } : flash.t);
  const flashCount = !flash?.t ? 0 : (nueva && shown.boxes[flashKey]?.[flash.t.color]) || shown.tally[flashKey] || 0;
  const flashCard = (place) => {
          const sw = flash.ok ? swatchFor(flash.t?.color) : null;
          const light = !sw || /^#(f|e)/i.test(sw); // colores casi blancos: franja piedra para que se vea
          const band = flash.ok ? (light ? "#DDD6CE" : sw) : "#F2C46B";
          const label = { fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: C.faint, textAlign: "left" };
          return (
            /* mismo tamaño y sitio que el visor (Yomer, 22 dic: sin doble fondo; arriba se sigue leyendo «N cajas»):
               foto y modelo arriba, marca y color en una fila, separados */
            <div key={flash.key} className="sd-card2 absolute pointer-events-none flex flex-col" style={{ left: 0, right: 0, ...place, height: 230, zIndex: 30, borderRadius: 22, background: "rgba(255,255,255,.98)", boxShadow: "0 10px 30px rgba(30,26,29,.18)", padding: "0 18px 12px", overflow: "hidden" }}>
              {/* franja del color de la máquina (Yomer, 22 dic: ayuda a ver el color de un vistazo) */}
              <div style={{ height: 18, margin: "0 -18px 12px", background: band }} />
              <div className="flex items-center" style={{ gap: 14, flex: 1, minHeight: 0 }}>
                <div className={`${flash.ok ? "" : "mc-wobble"} flex items-center justify-center flex-shrink-0`} style={{ width: 96, height: 96, borderRadius: 22, background: "#fff", border: "1px solid rgba(30,26,29,.08)", boxShadow: "0 3px 10px rgba(0,0,0,.10)" }}>
                  <MachineIcon model={flash.ok ? flash.t?.model : "?"} color={flash.t?.color} tint={sw || "#E8E3DD"} size={82} draw={flash.ok} ink={flash.ok ? "#1E1A1D" : "#8A5F00"} />
                </div>
                <div style={{ minWidth: 0, flex: 1, paddingRight: nueva && flash.ok && !flash.text ? 76 : 0 }}>
                  <div className="flex items-center" style={{ gap: 4, fontSize: zonal && flash.ok && !flash.text ? 14 : 11.5, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", whiteSpace: "nowrap", color: flash.ok ? (nueva ? C.accent : "#2E6B3C") : "#8A5F00" }}>
                    {flash.ok && zonal && !flash.text ? <><ZoneIcon size={18} weight="bold" /> {zoneLabel}</> : flash.ok ? <><Check size={12} weight="bold" /> {flash.text || (nueva ? "Escaneada" : "Contada")}</> : "Código nuevo"}
                  </div>
                  <div style={{ fontFamily: SERIF, fontSize: !flash.ok || (nueva && flash.t?.model.length > 9) ? 26 : 36, fontWeight: 600, lineHeight: 1.08, color: C.ink, overflow: "hidden", textOverflow: "ellipsis", marginTop: 2 }}>{flash.ok ? flash.t?.model : "¿Qué modelo es?"}</div>
                </div>
              </div>
              {flash.ok && (
                <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 12, paddingTop: 10, marginTop: 8, borderTop: "1px solid rgba(30,26,29,.08)" }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={label}>Marca</div>
                    <div style={{ fontSize: 19, fontWeight: 650, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 2 }}>{brandLabel(flash.t?.brand)}</div>
                  </div>
                  <div style={{ minWidth: 0, paddingLeft: 12, borderLeft: "1px solid rgba(30,26,29,.08)" }}>
                    <div style={label}>Color</div>
                    <div className="flex items-center" style={{ gap: 8, fontSize: 19, fontWeight: 650, color: C.ink, whiteSpace: "nowrap", marginTop: 2 }}>
                      <Dot name={flash.t?.color} size={20} /> <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{flash.t?.color || "Único"}</span>
                    </div>
                  </div>
                </div>
              )}
              {flash.isNew && <span className="sd-stamp absolute" style={{ top: 28, right: 12, borderRadius: 999, padding: "5px 12px", background: C.accent, color: "#fff", fontWeight: 800, fontSize: 15, boxShadow: "0 3px 10px rgba(0,0,0,.2)" }}>Nuevo</span>}
              {/* pantalla nueva: sin pegatina verde (Yomer, 26 dic). El +1 grande, que pequeño pasaba desapercibido, y debajo cuántas van de ese modelo */}
              {flash.ok && !flash.text && (!nueva ? <span className="sd-stamp absolute" style={{ top: 28, right: 12, borderRadius: 999, padding: "5px 13px", background: "#2E8B57", color: "#fff", fontWeight: 800, fontSize: 20, boxShadow: "0 3px 10px rgba(0,0,0,.2)" }}>+1</span> 
                : <span className="sd-pill absolute flex flex-col items-end" style={{ top: 40, right: 18 }}>
                    <span style={{ fontFamily: SERIF, fontSize: 50, fontWeight: 600, lineHeight: 0.9, letterSpacing: "-0.03em", fontVariationSettings: "'SOFT' 100", color: C.accent }}>+1</span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: C.muted, marginTop: 8, fontVariantNumeric: "tabular-nums" }}>{flashCount} {zonal ? "aquí" : "en total"}</span>
                  </span>)}
            </div>
          );
  };

  /* lo que comparten la pantalla de siempre y la nueva: secciones de quien gestiona códigos, avisos y hojas */
  const adminSections = (<>
        {/* códigos por aprobar: los enseñan móviles que no son de Carlos ni de Yomer; solo Yomer los ve (22 dic) */}
        {propsOk && props && props.length > 0 && (
          <section style={{ marginTop: 14 }}>
            <h2 style={{ fontSize: 14, fontWeight: 600, color: C.ink, padding: "6px 4px 8px" }}>Códigos por aprobar · {props.length}</h2>
            <div className="flex flex-col" style={{ gap: 10 }}>
              {props.map((p) => {
                const t = { cat: p.cat, model: p.model, brand: p.brand, color: p.color };
                return (
                  <div key={p.id} style={{ ...GLASS_CARD, borderRadius: 16, padding: 10 }}>
                    {p.img ? <img src={p.img} alt="Foto del código" onClick={() => setBigImg(p.img)} style={{ width: "100%", borderRadius: 10, display: "block", background: "#000", cursor: "zoom-in" }} />
                      : <div style={{ fontSize: 12, color: C.faint, padding: "4px 0" }}>Sin foto (código escrito a mano o sin red).</div>}
                    <div className="flex items-center" style={{ gap: 8, marginTop: 8 }}>
                      <Dot name={p.color} size={14} />
                      <span style={{ fontSize: 16, fontWeight: 650, color: C.ink }}>{targetLabel(t)}</span>
                    </div>
                    <div style={{ fontSize: 13, color: C.muted, fontVariantNumeric: "tabular-nums", marginTop: 2 }}>{p.code}</div>
                    {p.now_model && <div style={{ fontSize: 12.5, color: C.danger, marginTop: 4 }}>Ahora es: {targetLabel({ model: p.now_model, brand: p.now_brand, color: p.now_color })}. Aprobar lo cambia para todos.</div>}
                    <div style={{ fontSize: 12, color: C.faint, marginTop: 4 }}>{[p.nick || "Sin nombre", fmtWhen(p.created_at)].join(" · ")}</div>
                    <div className="flex" style={{ gap: 8, marginTop: 10 }}>
                      <button onClick={() => decide(p, true)} className="flex-1 flex items-center justify-center" style={{ gap: 6, borderRadius: 999, padding: "10px 12px", background: "#2E8B57", color: "#fff", fontWeight: 650, fontSize: 14.5 }}><Check size={16} weight="bold" /> Aprobar</button>
                      <button onClick={() => decide(p, false)} className="flex-1 flex items-center justify-center" style={{ gap: 6, borderRadius: 999, padding: "10px 12px", color: C.ink, fontWeight: 600, fontSize: 14.5, ...WHITE_GLASS }}><X size={16} weight="bold" /> Rechazar</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* lecturas para revisar: fotos de lecturas difíciles y de códigos registrados (solo móviles con permiso) */}
        {hardOk && (
          <section style={{ marginTop: 12 }}>
            <button onClick={() => { setShowHard((v) => !v); if (!showHard) setHard(null); }} className="flex items-center justify-between w-full" style={{ padding: "10px 4px", fontSize: 14, color: C.muted }}>
              <span>Lecturas para revisar · {hard ? hard.length : "…"}</span>
              <CaretDown size={16} weight="bold" style={{ transform: showHard ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
            </button>
            {stats?.dias && (() => {
              /* por día en hora de Madrid, sin los móviles de Yomer (22 dic: «quisiera saber los datos de hoy de Carlos:
                 cuántos se leyeron y cuántos dieron fallos»). Pulsaciones = leídas + fallos (no cuenta los escritos a mano) */
              const pct = (d) => d.n ? `${Math.round((d.ok / d.n) * 100)} %` : "—";
              const dayName = (k) => new Date(k + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(/\./g, "").replace(/^./, (c) => c.toUpperCase());
              const today = stats.dias.find((d) => d.dia === stats.hoy) || { n: 0, ok: 0, fallos: 0, mediana: 0 };
              const before = stats.dias.filter((d) => d.dia !== stats.hoy);
              const tile = (label, d) => (
                <div style={{ ...GLASS_CARD, borderRadius: 16, padding: "10px 12px" }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>{label}</div>
                  <div style={{ fontFamily: SERIF, fontSize: 28, fontWeight: 600, color: C.ink, lineHeight: 1.15, marginTop: 2 }}>{pct(d)}</div>
                  <div style={{ fontSize: 12, color: C.faint }}>{d.n ? "de las pulsaciones leyeron" : "sin lecturas"}</div>
                  {d.n > 0 && <div style={{ fontSize: 12.5, color: C.muted, marginTop: 6, lineHeight: 1.5, fontVariantNumeric: "tabular-nums" }}>
                    {d.ok} de {d.n} leídas<br />
                    <span style={{ color: d.fallos ? C.danger : C.muted }}>{d.fallos} {d.fallos === 1 ? "fallo" : "fallos"}</span>{d.ok ? ` · ${secs(d.mediana)}` : ""}
                  </div>}
                </div>
              );
              return (
                <div style={{ marginBottom: 10 }}>
                  <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    {tile("Hoy", today)}
                    {tile("Esta semana", stats.semana)}
                  </div>
                  {before.length > 0 && (
                    <div style={{ ...GLASS_CARD, borderRadius: 16, padding: "10px 12px", marginTop: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>Días anteriores</div>
                      <div className="flex flex-col" style={{ gap: 3, marginTop: 6 }}>
                        {before.map((d) => (
                          <div key={d.dia} className="flex items-center justify-between" style={{ fontSize: 13, color: C.ink, gap: 8, fontVariantNumeric: "tabular-nums" }}>
                            <span>{dayName(d.dia)}</span>
                            <span style={{ color: C.muted }}>{d.ok}/{d.n} · <span style={{ color: d.fallos ? C.danger : C.muted }}>{d.fallos} {d.fallos === 1 ? "fallo" : "fallos"}</span> · <b style={{ color: C.ink, fontWeight: 600 }}>{pct(d)}</b></span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: C.faint, marginTop: 6, padding: "0 4px" }}>Sin tus móviles · hora de Madrid</div>
                </div>
              );
            })()}
            {stats && !stats.dias && (stats.contar.n + stats.registrar.n > 0) && (
              <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                {[["contar", "Contar"], ["registrar", "Registrar"]].map(([id, label]) => {
                  const st = stats[id];
                  return (
                    <div key={id} style={{ ...GLASS_CARD, borderRadius: 16, padding: "10px 12px" }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>{label} · 30 días</div>
                      {st.n ? <>
                        <div style={{ fontFamily: SERIF, fontSize: 24, fontWeight: 600, color: C.ink, lineHeight: 1.15, marginTop: 2 }}>{st.n > st.fallos ? secs(st.mediana) : "—"}</div>
                        <div style={{ fontSize: 12, color: C.faint }}>mediana hasta leer</div>
                        <div style={{ fontSize: 12.5, color: C.muted, marginTop: 6, lineHeight: 1.5 }}>
                          {st.n} {st.n === 1 ? "lectura" : "lecturas"} {st.n > st.fallos ? ` · media ${secs(st.media)}` : ""}<br />
                          <span style={{ color: st.fallos ? C.danger : C.muted }}>{Math.round((st.fallos / st.n) * 100)} % sin leer</span>{st.lentas ? ` · ${st.lentas} ${st.lentas === 1 ? "lenta" : "lentas"} (+3 s)` : ""}
                        </div>
                      </> : <div style={{ fontSize: 12.5, color: C.faint, marginTop: 6 }}>Sin lecturas aún</div>}
                    </div>
                  );
                })}
              </div>
            )}
            {stats?.tras?.fallos > 0 && (() => {
              /* tras cada fallo, lo siguiente en la misma visita al escáner (Yomer, 22 dic). «Se leyó después» es probable,
                 no seguro: no se sabe si era la misma caja */
              const t = stats.tras, pct = (n) => `${Math.round((n / t.fallos) * 100)} %`;
              const rows = [["Se leyó después (probable)", t.leida, "#2E8B57"], ["Se escribió a mano", t.escrita, "#B7791F"], ["Salió sin leerla", t.salio, C.danger], ["Sin dato (app antigua o nada después)", t.sinDato, C.faint]].filter((r) => r[1]);
              return (
                <div style={{ ...GLASS_CARD, borderRadius: 16, padding: "10px 12px", marginBottom: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>Después de un fallo · {t.fallos} {t.fallos === 1 ? "fallo" : "fallos"}</div>
                  <div className="flex flex-col" style={{ gap: 3, marginTop: 6 }}>
                    {rows.map(([label, n, col]) => (
                      <div key={label} className="flex items-center justify-between" style={{ fontSize: 13, color: C.ink }}>
                        <span className="flex items-center" style={{ gap: 7 }}><span style={{ width: 8, height: 8, borderRadius: 99, background: col }} />{label}</span>
                        <span style={{ fontVariantNumeric: "tabular-nums", color: C.muted }}>{n} · {pct(n)}</span>
                      </div>
                    ))}
                  </div>
                  {t.cajas?.length > 0 && <>
                    <div style={{ fontSize: 12, fontWeight: 600, color: C.muted, marginTop: 10 }}>Las que más cuestan</div>
                    <div className="flex flex-col" style={{ gap: 2, marginTop: 4 }}>
                      {t.cajas.map((c) => (
                        <div key={c.code} className="flex items-center justify-between" style={{ fontSize: 13, color: C.ink, gap: 8 }}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{codes[c.code] ? targetLabel(codes[c.code]) : c.code}</span>
                          <span style={{ fontVariantNumeric: "tabular-nums", color: C.muted, flexShrink: 0 }}>{c.fallos} {c.fallos === 1 ? "fallo" : "fallos"} antes</span>
                        </div>
                      ))}
                    </div>
                  </>}
                </div>
              );
            })()}
            {showHard && (
              <div className="flex flex-col" style={{ gap: 10 }}>
                {hard && !hard.length && <p style={{ fontSize: 13, color: C.faint, padding: "4px 4px 10px" }}>Nada todavía. Aquí sale una foto cada vez que cuesta leer una caja (más de 3 s, o sueltas sin leer) y cada vez que se registra un código nuevo.</p>}
                {(hard || []).map((r) => {
                  const secs = (r.ms / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 });
                  const tag = r.outcome === "nuevo" ? ["Registrado", C.accent] : r.outcome === "ok" ? [`Leyó en ${secs} s`, "#B7791F"] : [`No leyó · ${secs} s`, C.danger];
                  return (
                    <div key={r.id} style={{ ...GLASS_CARD, borderRadius: 16, padding: 10 }}>
                      {r.img ? <img src={r.img} alt="Recuadro del escáner" onClick={() => setBigImg(r.img)} style={{ width: "100%", borderRadius: 10, display: "block", background: "#000", cursor: "zoom-in" }} />
                        : <div style={{ fontSize: 12, color: C.faint, padding: "8px 0" }}>Sin foto: el código se escribió a mano.</div>}
                      <div className="flex items-center justify-between" style={{ gap: 8, marginTop: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#fff", background: tag[1], borderRadius: 999, padding: "3px 9px" }}>{tag[0]}</span>
                        <button onClick={() => { if (armDel === `l${r.id}`) { deleteHardRead(r.id, who().device).then(() => setHard((h) => (h || []).filter((x) => x.id !== r.id))).catch(() => {}); setArmDel(null); } else { setArmDel(`l${r.id}`); setTimeout(() => setArmDel((c) => (c === `l${r.id}` ? null : c)), 4000); } }}
                          aria-label="Borrar esta lectura" className="flex items-center" style={{ gap: 4, color: armDel === `l${r.id}` ? C.danger : C.faint, fontSize: 13, fontWeight: 600, padding: 4 }}><Trash size={15} />{armDel === `l${r.id}` ? "¿Borrar?" : ""}</button>
                      </div>
                      {r.target && <div style={{ fontSize: 15, fontWeight: 600, color: C.ink, marginTop: 6 }}>{r.target}</div>}
                      {r.code && <div style={{ fontSize: 13, color: C.muted, fontVariantNumeric: "tabular-nums", marginTop: 2 }}>{r.code}</div>}
                      <div style={{ fontSize: 12, color: C.faint, marginTop: 4, lineHeight: 1.45 }}>
                        {[fmtWhen(r.created_at), r.mode === "registrar" ? "Registrar" : "Contar", r.nick, phoneLabel(r.ua), torchText(r.torch)].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {bigImg && (
          <div onClick={() => setBigImg(null)} className="fixed inset-0 flex items-center justify-center" style={{ zIndex: 80, background: "rgba(0,0,0,.85)", padding: 12 }}>
            <Strip color="#232322" />
            <img src={bigImg} alt="Recuadro del escáner, grande" style={{ maxWidth: "100%", maxHeight: "100%", borderRadius: 12 }} />
          </div>
        )}

        {/* códigos conocidos */}
        <section style={{ marginTop: 12 }}>
          <button onClick={() => setShowCodes((s) => !s)} className="flex items-center justify-between w-full" style={{ padding: "10px 4px", fontSize: 14, color: C.muted }}>
            <span>Códigos conocidos · {codeList.length}</span>
            <CaretDown size={16} weight="bold" style={{ transform: showCodes ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
          </button>
          {showCodes && (
            <div style={{ padding: "4px 14px", ...GLASS_CARD, borderRadius: 16 }}>
              {!codeList.length && <p style={{ fontSize: 13, color: C.faint, padding: "10px 0" }}>Aún ninguno. Cuando escanees uno nuevo, te pregunta qué máquina es, lo recuerda y lo comparte con los demás.</p>}
              {codeList.map(([code, t], i) => (
                <div key={code} className="flex items-center justify-between" style={{ padding: "9px 0", borderTop: i ? "1px solid rgba(30,26,29,.07)" : "none", gap: 8 }}>
                  <span className="flex items-center" style={{ gap: 10, minWidth: 0 }}>
                    <Dot name={withBoxColor(code, t).color} size={12} />
                    <span style={{ minWidth: 0 }}>
                      <span className="block" style={{ fontSize: 14 }}>{targetLabel(withBoxColor(code, t))}</span>
                      <span className="block" style={{ fontSize: 12, color: C.faint, fontVariantNumeric: "tabular-nums" }}>{code} · {t.src === "aqui" ? (pending.includes(code) ? "aprendido aquí, sin compartir aún" : "aprendido aquí") : t.src === "todos" ? "de la lista de todos" : "de serie"}</span>
                    </span>
                  </span>
                  <button aria-label={armDel === code ? `Confirmar borrar ${code}` : `Borrar ${code}`} onClick={() => { if (armDel === code) { forget(code); setArmDel(null); } else { setArmDel(code); setTimeout(() => setArmDel((c) => (c === code ? null : c)), 4000); } }}
                    className="flex items-center flex-shrink-0" style={{ gap: 4, color: armDel === code ? C.danger : C.faint, padding: 6, fontSize: 13, fontWeight: 600 }}><Trash size={15} />{armDel === code ? "¿Borrar?" : ""}</button>
                </div>
              ))}
            </div>
          )}
        </section>
  </>);
  const notices = (<>
      {known && !unknown && (
        <div className="fixed left-0 right-0 flex justify-center" style={{ bottom: 16, zIndex: 50, padding: "0 12px" }}>
          <div key={known.key} role="status" className="sd-in w-full" style={{ maxWidth: 440, padding: 14, ...GLASS_CARD, background: "rgba(255,255,255,.88)", borderRadius: 26, boxShadow: "inset 0 1px 0 #fff, 0 12px 34px rgba(30,26,29,.18)" }}>
            <div className="flex items-center" style={{ gap: 14 }}>
              <div className="flex items-center justify-center flex-shrink-0" style={{ width: 92, height: 92, borderRadius: 22, background: "linear-gradient(160deg,#F6F3EF,#E9E4DE)", boxShadow: "inset 0 0 0 1px rgba(30,26,29,.05)" }}>
                <MachineIcon model={known.t.model} color={known.t.color} tint={swatchFor(known.t.color) || "#E8E3DD"} size={82} draw />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <span className="inline-flex items-center" style={{ gap: 5, background: "#E4F1E6", color: "#2E6B3C", borderRadius: 999, padding: "3px 10px 3px 7px", fontSize: 12, fontWeight: 600 }}><Check size={13} weight="bold" /> Ya registrado</span>
                <div style={{ fontFamily: SERIF, fontSize: 26, fontWeight: 600, lineHeight: 1.1, marginTop: 6, color: C.ink }}>{known.t.model}</div>
                <div className="flex items-center" style={{ gap: 7, marginTop: 4, fontSize: 15, color: C.muted }}>
                  {known.t.color && <Dot name={known.t.color} size={13} />}
                  <span>{[brandLabel(known.t.brand), known.t.color].filter(Boolean).join(" · ")}</span>
                </div>
                <div style={{ fontSize: 12, color: C.faint, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{known.code}</div>
              </div>
            </div>
            <div className="flex" style={{ gap: 8, marginTop: 12 }}>
              <button onClick={() => { const { code } = known; setKnown(null); forget(code, true); setUnknown(code); }} className="flex items-center justify-center" style={{ flex: 1, gap: 6, height: 46, borderRadius: 999, fontSize: 15, fontWeight: 600, color: C.ink, ...WHITE_GLASS }}><Pencil size={16} weight="bold" /> Corregir</button>
              <button onClick={() => setKnown(null)} className="flex items-center justify-center" style={{ flex: 1, height: 46, borderRadius: 999, fontSize: 15, fontWeight: 600, color: "#fff", ...INK_GLASS }}>Listo</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed left-0 right-0 flex justify-center" style={{ bottom: nueva ? "calc(78px + env(safe-area-inset-bottom))" : barOn ? 92 : 20, zIndex: 50, padding: "0 16px" }}>
          <div role="status" className="sd-in flex items-center" style={{ gap: 12, color: "#fff", borderRadius: 999, padding: "8px 8px 8px 18px", fontSize: 15, fontWeight: 500, ...INK_GLASS }}>
            <span>{toast.text}</span>
            {toast.action ? <button onClick={() => { const a = toast.action; setToast(null); a.run(); }} className="flex items-center" style={{ gap: 5, background: "rgba(255,255,255,.92)", color: C.ink, borderRadius: 999, padding: "7px 12px", fontSize: 13, fontWeight: 600 }}>{(() => { const I = toast.action.icon || PencilSimple; return <I size={14} weight="bold" />; })()} {toast.action.label}</button>
              : toast.undo ? <button onClick={() => { toast.undo(); setToast(null); }} className="flex items-center" style={{ gap: 5, background: "rgba(255,255,255,.92)", color: C.ink, borderRadius: 999, padding: "7px 12px", fontSize: 13, fontWeight: 600 }}><Undo size={14} weight="bold" /> Deshacer</button> : <span style={{ width: 8 }} />}
          </div>
        </div>
      )}

  </>);
  const sheets = (<>
      {leaving && (
        <BottomSheet onClose={() => setLeaving(false)} label={nueva ? "Cajas sin añadir" : "Cajas sin sumar"}>
          <h2 style={{ fontFamily: SERIF, fontSize: 26, fontWeight: 600, lineHeight: 1.15, marginTop: 6 }}>Tienes {total} {cajas(total)} sin {nueva ? "añadir" : "sumar"}</h2>
          <p style={{ fontSize: 15, color: C.muted, marginTop: 8, lineHeight: 1.45 }}>Están guardadas en este móvil y no se pierden, pero todavía no están en tu conteo.</p>
          <button onClick={() => { setLeaving(false); setSending(true); }} className="w-full flex items-center justify-center" style={{ marginTop: 18, gap: 8, borderRadius: 999, padding: "15px 16px", background: C.accent, color: "#fff", fontWeight: 650, fontSize: 16, boxShadow: "inset 0 1px 0 rgba(255,255,255,.25), 0 4px 14px rgba(94,39,80,.28)" }}>{verb} {total} al conteo <ArrowRight size={18} weight="bold" /></button>
          <button onClick={() => setLeaving(false)} className="w-full" style={{ marginTop: 10, borderRadius: 999, padding: "14px 16px", fontWeight: 600, fontSize: 16, color: C.ink, ...WHITE_GLASS }}>Seguir escaneando</button>
          <button onClick={() => { setLeaving(false); goBack(); }} className="w-full" style={{ marginTop: 6, padding: "12px 16px", fontSize: 14.5, color: C.muted }}>Salir sin {nueva ? "añadir" : "sumar"} · las guardo para luego</button>
          <button onClick={() => { setLeaving(false); setDiscarding("leave"); }} className="w-full flex items-center justify-center" style={{ gap: 6, padding: "6px 16px", fontSize: 14, color: C.danger }}><Trash size={15} /> Descartar escaneos</button>
        </BottomSheet>
      )}
      {discarding && (
        <BottomSheet onClose={() => setDiscarding(null)} label="Descartar escaneos">
          <h2 style={{ fontFamily: SERIF, fontSize: 26, fontWeight: 600, lineHeight: 1.15, marginTop: 6 }}>¿Descartar {total} {cajas(total)} escaneada{total === 1 ? "" : "s"}?</h2>
          <p style={{ fontSize: 15, color: C.muted, marginTop: 8, lineHeight: 1.45 }}>Se borran del escáner y no se {nueva ? "añaden" : "suman"}. Tu conteo no cambia.</p>
          <button onClick={() => discard(discarding)} className="w-full flex items-center justify-center" style={{ marginTop: 18, gap: 8, ...{ borderRadius: 999, padding: "15px 16px", background: C.danger, color: "#fff", fontWeight: 650, fontSize: 16 } }}><Trash size={18} weight="bold" /> Descartar {total} {cajas(total)}</button>
          <button onClick={() => setDiscarding(null)} className="w-full" style={{ marginTop: 10, borderRadius: 999, padding: "14px 16px", fontWeight: 600, fontSize: 16, color: C.ink, ...WHITE_GLASS }}>Cancelar</button>
        </BottomSheet>
      )}
      {unknown && <AssignSheet code={unknown} onPick={assign} onSkip={() => { report("desconocido", `${unknown} saltado`, modeRef.current); setUnknown(null); }} />}
      {typing && <TypeSheet onClose={() => setTyping(false)} onCode={(c) => { setTyping(false); logTiming("tecleado", 0, c); handleCode(c); }} />}
      {adding && <AddSheet onClose={() => setAdding(false)} onCode={() => { setAdding(false); setTyping(true); }}
        onAdd={(t, n) => { setAdding(false); addOne(t, "", false, n); }} />}
      {sending && (zonal ? <ZoneSheet n={noZone} onClose={() => setSending(false)} onPick={(z) => { if (sending === "send") sendToCount(z); else { setZones((p) => assignRest(p, tally, boxes, z)); setSending(false); } }} />
        : <SendSheet verb={verb} total={total} zonesOn={zonesOn} onClose={() => setSending(false)} onSend={sendToCount} />)}
  </>);

  if (nueva) {
    const round = "flex items-center justify-center";
    const item = { gap: 12, width: "100%", minHeight: 50, padding: "0 4px", fontSize: 16, textAlign: "left", color: C.ink, borderTop: "1px solid rgba(30,26,29,.07)" };
    return (
      <div className="fixed inset-0" onContextMenu={(e) => { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); }}
        style={{ color: C.ink, userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", background: `radial-gradient(260px 260px at 5% 42%, rgba(201,163,188,.5), rgba(201,163,188,0)), radial-gradient(260px 260px at 100% 62%, rgba(227,198,166,.55), rgba(227,198,166,0)), ${C.bg}` }}>
        <style>{CSS + MACHINE_CSS + "input, textarea { -webkit-user-select: text; user-select: text }"}</style>
        <div className="flex flex-col h-full" style={{ maxWidth: 480, margin: "0 auto", padding: "calc(8px + env(safe-area-inset-top)) 14px calc(12px + env(safe-area-inset-bottom))", gap: 10 }}>
          <header className="flex items-center justify-between flex-shrink-0" style={{ height: 34 }}>
            <a href="../" onClick={onBack} className="flex items-center" style={{ height: 34, gap: 4, padding: "0 13px 0 9px", borderRadius: 999, fontSize: 14, fontWeight: 600, ...WHITE_GLASS }}><CaretLeft size={13} weight="bold" /> Volver</a>
            <span style={{ fontSize: 14, fontWeight: 700, letterSpacing: "0.14em" }}>STOCKITO</span>
            <button onClick={() => { arm(false); setMenu(true); }} aria-label="Más opciones" className={round} style={{ position: "relative", width: 34, height: 34, borderRadius: 999, ...WHITE_GLASS }}>
              <DotsThree size={22} weight="bold" />
              {propsOk && props?.length > 0 && <span aria-hidden="true" style={{ position: "absolute", top: -1, right: -1, width: 10, height: 10, borderRadius: 99, background: C.accent, border: "2px solid #fff" }} />}
            </button>
          </header>

          {registering ? (
            <div style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
              <div className="flex items-center justify-between" style={{ gap: 8, padding: "2px 4px 0" }}>
                <span style={{ fontSize: 15 }}><b style={{ fontWeight: 650 }}>Enseñar un código</b> <span style={{ color: C.muted }}>· {cov.done} de {cov.total}</span></span>
                <button onClick={() => { arm(false); setMode("contar"); }} style={{ height: 34, padding: "0 13px", borderRadius: 999, fontSize: 14, fontWeight: 600, ...WHITE_GLASS }}>Contar cajas</button>
              </div>
              <RegisterCard cov={cov} recent={recent} hl={hl} />
            </div>
          ) : <ScanList rows={rows} total={total} cajas={cajas} note={prevText.replace("Se sumarán", "Se añadirán")} hl={hl} card={GLASS_CARD} onChange={(r, d) => change(r, r.box, d)}
            zones={zonal ? { zone, n: zoneN, onPick: pickZone, onMove: moveRow, other: ZONES.find(([id]) => id === otherZone(zone))[1], rest: noZone, onRest: () => { arm(false); setSending("assign"); } } : null} />}

          <div className="relative flex-shrink-0">
            <div className="relative overflow-hidden" style={{ height: camBox.h, borderRadius: 30, ...(cam === "on" ? { background: "#141114", boxShadow: "0 10px 30px rgba(30,26,29,.18)" } : { ...GLASS_CARD, borderRadius: 30 }) }}>
              {/* el vídeo se centra en el recuadro, no en la tarjeta (ver useCamLayout) */}
              <div ref={viewRef} className="absolute left-0 right-0" style={camBox.video}>
                <video ref={videoRef} playsInline muted className="absolute inset-0 w-full h-full" style={{ objectFit: "cover", opacity: cam === "on" ? 1 : 0, transition: "opacity .3s" }} />
                {cam === "on" && <>
                  <div className="absolute pointer-events-none" style={{ ...boxStyle, borderRadius: 16, boxShadow: `0 0 0 2000px rgba(20,17,20,${armed ? ".5" : ".34"})`, transition: "box-shadow .15s" }} />
                  <div className="absolute pointer-events-none" style={boxStyle}>
                    {[["left", "top"], ["right", "top"], ["left", "bottom"], ["right", "bottom"]].map(([x, y]) => (
                      <span key={x + y} className="absolute" style={{ [x]: -2, [y]: -2, width: 28, height: 28, borderColor: cornerColor, borderStyle: "solid", borderWidth: 0, [`border${cap(x)}Width`]: 4, [`border${cap(y)}Width`]: 4, [`border${cap(y)}${cap(x)}Radius`]: 16, transition: "border-color .15s" }} />
                    ))}
                    {armed && <span className="sd-sweep absolute" style={{ left: "4%", right: "4%", height: 2, borderRadius: 2, background: "#E2B9D4", boxShadow: "0 0 12px 2px rgba(226,185,212,.8)" }} />}
                  </div>
                </>}
              </div>
              {cam === "on" && <>
                {flash && <div key={`t${flash.key}`} className="sd-tint absolute inset-0 pointer-events-none" style={{ background: flash.ok ? "rgba(170,104,156,.34)" : "rgba(201,138,27,.32)" }} />}
                <div className="absolute flex" style={{ top: 8, right: 10, gap: 6 }}>
                  {hasTorch && <button onClick={cycleTorch} aria-label={`Linterna: ${{ auto: "automática, se enciende si está oscuro", fija: "siempre encendida", no: "apagada" }[torchMode]}. Tocar para cambiar`} className="flex items-center"
                    style={{ height: 34, gap: 5, padding: "0 11px 0 9px", borderRadius: 999, fontSize: 13, fontWeight: 600, ...(torchMode === "fija" ? { color: C.ink, background: "#FFE9A8" } : { color: "#fff", ...DARK_GLASS }) }}>
                    <Flashlight size={16} weight={torchMode === "fija" ? "bold" : "regular"} style={{ opacity: torchMode === "no" ? 0.5 : 1 }} /> {{ auto: "Auto", fija: "Siempre", no: "Apagada" }[torchMode]}</button>}
                  <button onClick={toggleSound} aria-label={sound ? "Sonido activado, suena también en silencio. Tocar para quitarlo" : "Sonido quitado. Tocar para activarlo"} aria-pressed={sound} className={round} style={{ width: 34, height: 34, borderRadius: 999, color: "#fff", ...DARK_GLASS }}>
                    {sound ? <SpeakerHigh size={16} /> : <SpeakerSlash size={16} style={{ opacity: 0.6 }} />}</button>
                </div>
                {/* toda la franja de abajo lee al pulsar, no solo el círculo: llega igual el pulgar de un zurdo que el de un diestro */}
                <div {...holdProps} className="absolute left-0 right-0 bottom-0 flex justify-center" style={{ height: camBox.cardBottom + 4, paddingTop: 12, touchAction: "none", cursor: "pointer", WebkitTouchCallout: "none" }}>
                  <Lens plum size={camBox.d} pressed={armed} tabIndex={-1} aria-label="Mantén pulsado para leer" aria-pressed={armed}><Tally size={42} weight={armed ? "bold" : undefined} /></Lens>
                  <span className="absolute left-0 right-0 text-center" style={{ bottom: camBox.bottom > 34 ? 14 : 8, fontSize: 13, fontWeight: 600, color: "#fff", textShadow: "0 1px 5px rgba(0,0,0,.6)" }}>{armed ? "Leyendo…" : "Mantén pulsado"}{zonal && !registering && ` · ${zoneLabel}`}</span>
                </div>
                <Lens dark size={54} onClick={() => (registering ? setTyping(true) : setAdding(true))} aria-label={registering ? "Escribir código" : "Añadir a mano"} style={{ position: "absolute", left: 20, bottom: camBox.bottom + (camBox.d - 54) / 2 }}><Keyboard size={23} /></Lens>
                {!registering && <Lens dark size={54} onClick={undoLast} disabled={!last} aria-label={last?.n > 1 ? `Deshacer las últimas ${last.n} cajas` : "Deshacer la última caja"} style={{ position: "absolute", right: 20, bottom: camBox.bottom + (camBox.d - 54) / 2 }}><Undo size={23} style={{ opacity: last ? 1 : 0.45 }} /></Lens>}
              </>}
              {cam !== "on" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center" style={{ padding: 20, gap: 12 }}>
                  {!(cam === "error" && camErr?.steps) && <div className={round} style={{ width: 52, height: 52, borderRadius: 999, background: C.accentSoft, color: C.accent }}><Tally size={28} /></div>}
                  {cam === "error" ? <NoCamNote help={camErr} /> : <p style={{ fontSize: 14.5, maxWidth: 300, color: C.muted, lineHeight: 1.4 }}>{registering ? "Escanea una caja y elige qué modelo y color es. No suma nada al conteo." : "Escanea cada caja y suma una al modelo y color que toque."}</p>}
                  <button onClick={retryCam} disabled={cam === "starting"} style={{ background: C.accent, color: "#fff", borderRadius: 999, padding: "12px 24px", fontWeight: 600, fontSize: 15 }}>{cam === "starting" ? "Abriendo cámara…" : cam === "error" ? camErr?.button || "Probar otra vez" : "Abrir cámara"}</button>
                  <button onClick={() => (registering ? setTyping(true) : setAdding(true))} className="flex items-center" style={{ gap: 6, fontSize: 14, color: C.muted, padding: 4 }}><Keyboard size={16} /> {registering ? "Escribir código" : "Añadir a mano"}</button>
                </div>
              )}
            </div>
            {/* la tarjeta deja libre el botón: quien escanea rápido puede volver a pulsar */}
            {cam === "on" && flash && flashCard({ bottom: camBox.cardBottom })}
          </div>

          {/* «Revisar» abre el resumen, que es donde se registra (Yomer, 26 dic). Sin cajas, el mismo sitio lleva a la lista de siempre,
              y así la cámara no se mueve al leer la primera */}
          <button onClick={() => { arm(false); if (!total) { stopCam(); nav("../?mano=1", { replace: true }); } else if (noZone) setSending("send"); else sendToCount(zone); }} className={`${round} flex-shrink-0`}
            style={{ gap: 8, height: 52, borderRadius: 999, fontSize: 17, fontWeight: 650, color: total ? C.accent : C.ink, ...WHITE_GLASS, background: "rgba(255,255,255,.8)" }}>
            {total ? <>Revisar {total} {total === 1 ? "máquina" : "máquinas"} <ArrowRight size={18} weight="bold" /></> : <><ListNumbers size={20} /> Contar a mano</>}
          </button>
        </div>

        {menu && (
          <BottomSheet onClose={() => setMenu(false)} label="Más opciones">
            {canRegister && <button className="flex items-center" style={{ ...item, borderTop: "none" }} onClick={() => { setMode(registering ? "contar" : "registrar"); setMenu(false); }}><Barcode size={20} /> {registering ? "Contar cajas" : "Enseñar un código"}</button>}
            {total > 0 && <button className="flex items-center" style={item} onClick={copy}>{copied ? <Check size={20} /> : <Copy size={20} />} {copied ? "Copiado" : "Copiar la lista"}</button>}
            {total > 0 && <button className="flex items-center" style={{ ...item, color: C.danger }} onClick={() => { setMenu(false); setDiscarding("stay"); }}><Trash size={20} /> Descartar escaneos</button>}
            {hardOk && lensChoice && <button className="flex items-center" style={item} onClick={toggleLens}><Flashlight size={20} /> {lens === "auto" ? "Lente: automática" : "Lente: principal (1×)"}</button>}
            {canSwitch && <button className="flex items-center" style={item} onClick={() => setScreen("antigua")}><Undo size={20} /> Volver a la pantalla anterior</button>}
            {adminSections}
          </BottomSheet>
        )}
        {notices}
        {sheets}
      </div>
    );
  }


  return (
    <div className="relative" onContextMenu={(e) => { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); }}
      style={{ minHeight: "100%", background: C.bg, color: C.ink, paddingBottom: total > 0 ? 110 : 48, overflow: "hidden", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>
      <style>{CSS + MACHINE_CSS + "input, textarea { -webkit-user-select: text; user-select: text }"}</style>
      {/* manchas suaves detrás, como en la app */}
      <div aria-hidden="true" className="pointer-events-none" style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
        <div style={{ position: "absolute", width: 520, height: 520, left: -220, top: 340, background: "radial-gradient(closest-side, rgba(201,163,188,0.5) 0%, rgba(201,163,188,0.5) 32%, rgba(201,163,188,0.250) 66%, rgba(201,163,188,0) 100%)" }} />
        <div style={{ position: "absolute", width: 480, height: 480, right: -230, top: `calc(55% - 80px)`, background: "radial-gradient(closest-side, rgba(227,198,166,0.55) 0%, rgba(227,198,166,0.55) 32%, rgba(227,198,166,0.275) 66%, rgba(227,198,166,0) 100%)" }} />
      </div>

      <div className="relative" style={{ maxWidth: 480, margin: "0 auto", padding: "14px 16px 0" }}>
        {/* cabecera como la de la app: marca, total grande en Fraunces y una pastilla */}
        <header style={{ marginBottom: 10 }}>
          <div className="flex items-center justify-between" style={{ gap: 8 }}>
            <div className="flex items-center" style={{ gap: 8 }}>
              <TallyMark size={24} ink={C.ink} slash={C.accent} />
              <span style={{ fontFamily: SANS, fontSize: 15, fontWeight: 700, letterSpacing: "0.14em", lineHeight: 1 }}>STOCKITO</span>
            </div>
            <a href="../" onClick={onBack} className="flex items-center" style={{ height: 30, gap: 4, padding: "0 12px 0 8px", borderRadius: 999, fontSize: 13, fontWeight: 600, color: C.ink, background: "rgba(255,255,255,.6)", border: "1px solid rgba(30,26,29,.1)" }}>
              <CaretLeft size={12} weight="bold" /> Volver
            </a>
          </div>
          <div className="flex items-baseline" style={{ gap: 8, marginTop: 6 }}>
            <span style={{ fontFamily: SERIF, fontSize: 46, fontWeight: 500, fontVariationSettings: "'SOFT' 100", lineHeight: 0.85, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>{registering ? cov.done : total}</span>
            <span style={{ fontFamily: SERIF, fontSize: 16, fontWeight: 500, fontStyle: "italic", fontVariationSettings: "'SOFT' 100" }}>{registering ? `de ${cov.total} modelos registrados` : cajas(total)}</span>
          </div>
          {!registering && prevText && <p style={{ fontSize: 13, color: C.muted, marginTop: 6 }}>{prevText}</p>}
          {registering && (
            <div aria-hidden="true" style={{ height: 5, borderRadius: 3, background: "rgba(30,26,29,.08)", marginTop: 12, overflow: "hidden" }}>
              <div style={{ width: `${cov.total ? (cov.done / cov.total) * 100 : 0}%`, height: "100%", background: C.accent, borderRadius: 3, transition: "width .3s" }} />
            </div>
          )}
        </header>

        {/* Contar / Registrar modelo */}
        {canRegister && <div role="tablist" aria-label="Modo" className="flex" style={{ padding: 4, gap: 4, borderRadius: 999, marginBottom: 12, ...WHITE_GLASS, background: "rgba(255,255,255,.55)" }}>
          {[["contar", "Contar cajas"], ["registrar", "Registrar modelo"]].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={mode === id} onClick={() => { arm(false); setMode(id); }} className="flex-1"
              style={{ borderRadius: 999, padding: "9px 10px", fontSize: 14, fontWeight: 600, color: mode === id ? C.ink : C.muted, background: mode === id ? "#fff" : "transparent", boxShadow: mode === id ? "0 1px 4px rgba(30,26,29,.12)" : "none", transition: "background .15s" }}>{label}</button>
          ))}
        </div>}

        {/* visor */}
        <div className="relative">
        <div ref={viewRef} className="relative overflow-hidden" style={{ height: 230, borderRadius: 22, transition: "background .2s", ...(cam === "on" ? { background: "#141114", boxShadow: "0 10px 30px rgba(30,26,29,.18)" } : GLASS_CARD) }}>
          <video ref={videoRef} playsInline muted className="absolute inset-0 w-full h-full" style={{ objectFit: "cover", opacity: cam === "on" ? 1 : 0, transition: "opacity .3s" }} />
          {cam === "on" && (
            <>
              {/* oscurece fuera del recuadro */}
              <div className="absolute pointer-events-none" style={{ ...boxStyle, borderRadius: 14, boxShadow: `0 0 0 2000px rgba(20,17,20,${armed ? ".58" : ".42"})`, transition: "box-shadow .15s" }} />
              {!armed && !flash && (
                <div aria-hidden="true" className="absolute pointer-events-none flex items-stretch justify-center" style={{ ...boxStyle, padding: "14px 9%", gap: 0, opacity: 0.2 }}>
                  {GHOST_BARS.map((w, i) => <span key={i} style={{ flex: w, background: i % 2 ? "transparent" : "#fff" }} />)}
                </div>
              )}
              {/* esquinas */}
              <div className="absolute pointer-events-none" style={boxStyle}>
                {[["left", "top"], ["right", "top"], ["left", "bottom"], ["right", "bottom"]].map(([x, y]) => (
                  <span key={x + y} className="absolute" style={{ [x]: -2, [y]: -2, width: 30, height: 30, borderColor: cornerColor, borderStyle: "solid", borderWidth: 0, [`border${cap(x)}Width`]: 4, [`border${cap(y)}Width`]: 4, [`border${cap(y)}${cap(x)}Radius`]: 14, transition: "border-color .15s" }} />
                ))}
                {armed && <span className="sd-sweep absolute" style={{ left: "4%", right: "4%", height: 2, borderRadius: 2, background: "#E2B9D4", boxShadow: "0 0 12px 2px rgba(226,185,212,.8)" }} />}
              </div>
              {flash && (
                /* caja leída: destello, tarjeta centrada que sale con rebote, la máquina se dibuja y se colorea, y un «+1» que se estampa.
                   Código nuevo: la «?» tiembla. Dura ~2,2 s (Yomer, 21 dic: 1,3 s no daba tiempo a leerla) sin frenar a quien escanea muchas seguidas (Yomer, 21 dic) */
                <>
                  <div key={`t${flash.key}`} className="sd-tint absolute inset-0 pointer-events-none" style={{ background: flash.ok ? "rgba(46,139,87,.38)" : "rgba(201,138,27,.32)" }} />
                  <span key={`r${flash.key}`} className="sd-burst absolute pointer-events-none" style={{ left: "50%", top: "50%", width: 120, height: 120, borderRadius: 999, border: `3px solid ${flash.ok ? "#7FD3A1" : "#F2C46B"}` }} />
                </>
              )}
              {/* arriba: linterna y cerrar */}
              <div className="absolute flex" style={{ top: 10, right: 10, gap: 8 }}>
                {hasTorch && (
                  <button onClick={cycleTorch} aria-label={`Linterna: ${{ auto: "automática, se enciende si está oscuro", fija: "siempre encendida", no: "apagada" }[torchMode]}. Tocar para cambiar`} className="flex items-center justify-center"
                    style={{ height: 40, gap: 5, padding: "0 12px 0 10px", borderRadius: 999, fontSize: 13, fontWeight: 600, color: torchMode === "fija" ? C.ink : "#fff", ...(torchMode === "fija" ? { background: "#FFE9A8" } : DARK_GLASS) }}>
                    <Flashlight size={18} weight={torchMode === "fija" ? "bold" : "regular"} style={{ opacity: torchMode === "no" ? 0.5 : 1 }} />
                    {{ auto: "Auto", fija: "Siempre", no: "Apagada" }[torchMode]}
                  </button>
                )}
                {/* prueba de lente (22 dic): solo en los móviles de Yomer (la lista de lecturas solo carga para él) */}
                {hardOk && lensChoice && (
                  <button onClick={toggleLens} aria-label={`Lente: ${lens === "auto" ? "automática (iOS elige)" : "principal fija"}. Tocar para cambiar`}
                    className="flex items-center justify-center" style={{ height: 40, padding: "0 12px", borderRadius: 999, fontSize: 13, fontWeight: 600, color: "#fff", ...DARK_GLASS }}>
                    {lens === "auto" ? "Lente auto" : "Lente 1×"}
                  </button>
                )}
                <button onClick={toggleSound} aria-label={sound ? "Sonido activado, suena también en silencio. Tocar para quitarlo" : "Sonido quitado. Tocar para activarlo"} aria-pressed={sound}
                  className="flex items-center justify-center" style={{ width: 40, height: 40, borderRadius: 999, color: "#fff", ...DARK_GLASS }}>
                  {sound ? <SpeakerHigh size={18} /> : <SpeakerSlash size={18} style={{ opacity: 0.6 }} />}
                </button>
                <button onClick={stopCam} aria-label="Cerrar cámara" className="flex items-center justify-center" style={{ width: 40, height: 40, borderRadius: 999, color: "#fff", ...DARK_GLASS }}><X size={18} weight="bold" /></button>
              </div>
              <p className="absolute left-0 right-0 text-center pointer-events-none" style={{ bottom: 14, color: "#fff", fontSize: 13, opacity: flash ? 0 : 0.92, transition: "opacity .15s", textShadow: "0 1px 6px rgba(0,0,0,.5)" }}>
                {armed ? "Leyendo…" : "Acerca el móvil: que el código llene el recuadro"}
              </p>
            </>
          )}
          {cam !== "on" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center" style={{ padding: 20, gap: 12, color: C.ink }}>
              <div className="flex items-center justify-center" style={{ width: 52, height: 52, borderRadius: 999, background: C.accentSoft, color: C.accent }}><Tally size={28} /></div>
              {cam === "error" ? <NoCamNote help={camErr} />
                : <p style={{ fontSize: 14.5, maxWidth: 280, color: C.muted, lineHeight: 1.4 }}>{registering ? "Escanea una caja y elige qué modelo y color es. No suma nada al conteo." : "Escanea cada caja y suma una al modelo y color que toque."}</p>}
              <button onClick={retryCam} disabled={cam === "starting"} style={{ background: C.accent, color: "#fff", borderRadius: 999, padding: "12px 24px", fontWeight: 600, fontSize: 15, boxShadow: "inset 0 1px 0 rgba(255,255,255,.25), 0 4px 14px rgba(94,39,80,.3)" }}>
                {cam === "starting" ? "Abriendo cámara…" : cam === "error" ? camErr?.button || "Probar otra vez" : registering ? "Abrir cámara" : "Escanear cajas"}
              </button>
            </div>
          )}
        </div>
        {/* tarjeta de lectura: fuera del visor para poder ser más grande que él (Yomer, 21 dic: que se lean bien
            modelo, marca y color, cada uno en su sitio, para pillar de un vistazo un color o una marca equivocados) */}
        {cam === "on" && flash && flashCard({ top: 0 })}
        </div>

        {/* mandos: escribir · disparador · deshacer */}
        {cam === "on" && (
          <div className="flex items-center justify-between" style={{ marginTop: 10, padding: "0 10px" }}>
            <button onClick={() => setTyping(true)} aria-label="Escribir código" className="flex items-center justify-center" style={{ width: 52, height: 52, borderRadius: 999, color: C.ink, ...WHITE_GLASS }}><Keyboard size={22} /></button>
            {/* zona de pulsar: botón + etiqueta y bastante margen a los lados (Yomer, 21 dic: con el dedo un poco fuera, iOS
                seleccionaba «Mantén pulsado» y sacaba Copiar/Traducir). Se captura el dedo: si se desliza, sigue leyendo hasta soltar. */}
            <div className="flex flex-col items-center justify-center"
              {...holdProps}
              style={{ flex: 1, alignSelf: "stretch", margin: "-10px 8px", padding: "10px 0", gap: 6, touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", cursor: "pointer" }}>
              <button
                tabIndex={-1}
                aria-label="Mantén pulsado para leer" aria-pressed={armed}
                className={`flex items-center justify-center ${armed ? "sd-ring" : ""}`}
                style={{ width: 84, height: 84, borderRadius: 999, background: "#fff", padding: 5, boxShadow: "0 4px 16px rgba(30,26,29,.18)", touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>
                <span className="flex items-center justify-center w-full h-full" style={{ borderRadius: 999, background: armed ? "#3F1A36" : C.accent, color: "#fff", transform: armed ? "scale(.9)" : "none", transition: "transform .1s, background .1s", boxShadow: "inset 0 1px 0 rgba(255,255,255,.25)" }}>
                  <Tally size={32} weight={armed ? "bold" : undefined} />
                </span>
              </button>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: armed ? C.accent : C.muted }}>{armed ? "Suelta para parar" : "Mantén pulsado"}</span>
            </div>
            <button onClick={undoLast} disabled={!last || registering} aria-label={last?.n > 1 ? `Deshacer las últimas ${last.n} cajas` : "Deshacer la última caja"}
              className="flex items-center justify-center" style={{ width: 52, height: 52, borderRadius: 999, color: last && !registering ? C.ink : "#B8B0B5", visibility: registering ? "hidden" : "visible", ...WHITE_GLASS }}><Undo size={22} /></button>
          </div>
        )}
        {/* sin «Última: …» (Yomer, 22 dic): la última ya va la primera de la lista, resaltada */}
        {cam !== "on" && (
          <div className="flex justify-end" style={{ marginTop: 10 }}>
            <button onClick={() => setTyping(true)} className="flex items-center" style={{ gap: 6, fontSize: 13, color: C.muted, padding: "6px 4px" }}><Keyboard size={16} /> Escribir código</button>
          </div>
        )}

        {registering && <RegisterCard cov={cov} recent={recent} hl={hl} />}

        {/* lo escaneado */}
        {/* sin el total grande (Yomer, 22 dic: «dice 35 dos veces»; ya está arriba y en la barra) */}
        {!registering && <section style={{ marginTop: 10, padding: "12px 16px 14px", ...GLASS_CARD }}>
          <div className="flex items-baseline justify-between" style={{ marginBottom: rows.length ? 4 : 0 }}>
            <h2 style={{ fontSize: 12, fontWeight: 650, color: C.muted, textTransform: "uppercase", letterSpacing: ".08em" }}>Escaneado</h2>
            {rows.length > 0 && <span style={{ fontSize: 12.5, color: C.faint }}>{rows.length} {rows.length === 1 ? "modelo" : "modelos"}</span>}
          </div>
          {!rows.length && <p style={{ fontSize: 14, color: C.faint, marginTop: 4 }}>Todavía nada. Cada caja leída aparece aquí.</p>}
          {rows.map((r) => {
            const key = targetKey(r), lit = hl && !registering && hl.key === key;
            return (
              <div key={key} ref={lit ? hlRowRef : null} className={`flex items-center justify-between${lit ? " sd-hl" : ""}`}
                style={{ padding: lit ? "8px 8px" : "8px 0", margin: lit ? "0 -8px" : 0, borderTop: "1px solid rgba(30,26,29,.07)", gap: 10, "--hl": lit && hl.isNew ? "rgba(94,39,80,.12)" : "rgba(46,139,87,.16)" }}>
                <span className="flex items-center" style={{ gap: 10, minWidth: 0 }}>
                  <Dot name={r.color} />
                  <span style={{ fontSize: 15 }}>{r.model} <span style={{ color: C.muted }}>· {brandLabel(r.brand)}{r.color ? ` · ${r.color}` : ""}</span></span>
                  {lit && <span key={hl.at} className="sd-in" style={{ fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "2px 8px", flexShrink: 0, ...(hl.isNew ? { background: C.accent, color: "#fff" } : { background: "#2E8B57", color: "#fff" }) }}>{hl.isNew ? "Nuevo" : `+${hl.n}`}</span>}
                </span>
                <span className="flex items-center flex-shrink-0" style={{ gap: 10 }}>
                  <button aria-label={`Quitar una ${targetLabel(r)}`} onClick={() => setTally((p) => bump(p, r, -1))} className="flex items-center justify-center" style={{ width: 32, height: 32, borderRadius: 999, color: C.muted, ...WHITE_GLASS }}><Minus size={14} weight="bold" /></button>
                  <span style={{ minWidth: 22, textAlign: "right", fontWeight: 650, fontVariantNumeric: "tabular-nums", fontSize: 16 }}>{r.n}</span>
                </span>
              </div>
            );
          })}
          {!!rows.length && (
            <>
              <div className="flex justify-center" style={{ gap: 18, marginTop: 14 }}>
                <button onClick={copy} className="flex items-center" style={{ gap: 6, fontSize: 13.5, color: C.muted, padding: 4 }}>{copied ? <Check size={15} weight="bold" /> : <Copy size={15} />} {copied ? "Copiado" : "Copiar"}</button>
                <button onClick={() => { arm(false); setDiscarding("stay"); }} className="flex items-center" style={{ gap: 6, fontSize: 13.5, color: C.muted, padding: 4 }}><Trash size={15} /> Descartar escaneos</button>
              </div>
            </>
          )}
        </section>}

        {adminSections}
        {canSwitch && <button onClick={() => setScreen("nueva")} className="w-full" style={{ marginTop: 12, padding: 10, fontSize: 14, color: C.muted }}>Probar la pantalla nueva</button>}
        {!registering && <p style={{ fontSize: 12, color: C.faint, marginTop: 14, lineHeight: 1.5 }}>Prototipo. Lo escaneado no entra en tu conteo hasta que pulses «Sumar al conteo».</p>}
      </div>

      {notices}
      {/* siempre a la vista mientras haya cajas sin sumar, también en Registrar (Yomer, 22 dic: «no quiero que vuelva a pasar») */}
      {barOn && (
        <div className="fixed left-0 right-0 flex justify-center" style={{ bottom: "calc(14px + env(safe-area-inset-bottom))", zIndex: 45, padding: "0 12px", pointerEvents: "none" }}>
          <div className="flex items-center w-full" style={{ maxWidth: 456, gap: 10, borderRadius: 999, padding: "7px 7px 7px 18px", pointerEvents: "auto", background: "rgba(255,255,255,.78)", WebkitBackdropFilter: "blur(24px) saturate(180%)", backdropFilter: "blur(24px) saturate(180%)", border: "1px solid rgba(255,255,255,.9)", boxShadow: "0 10px 30px rgba(30,26,29,.16)" }}>
            <span style={{ width: 9, height: 9, borderRadius: 99, background: "#D69E2E", flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}><b style={{ fontWeight: 650 }}>{total} {cajas(total)}</b><br /><span style={{ color: C.muted, fontSize: 13 }}>sin sumar al conteo</span></span>
            <button onClick={() => { arm(false); setSending(true); }} className="flex items-center flex-shrink-0" style={{ gap: 6, borderRadius: 999, padding: "12px 16px", background: C.accent, color: "#fff", fontWeight: 650, fontSize: 15, boxShadow: "inset 0 1px 0 rgba(255,255,255,.25), 0 4px 14px rgba(94,39,80,.28)" }}>Sumar al conteo <ArrowRight size={16} weight="bold" /></button>
          </div>
        </div>
      )}
      {sheets}
    </div>
  );
}

/* «Registrar modelo»: progreso y lo último registrado */
function RegisterCard({ cov, recent, hl }) {
  return (
    <section style={{ marginTop: 14, padding: "14px 16px 12px", ...GLASS_CARD }}>
      <h2 style={{ fontSize: 12, fontWeight: 650, color: C.muted, textTransform: "uppercase", letterSpacing: ".08em" }}>Últimos registrados</h2>
      {recent.length === 0 && <p style={{ fontSize: 13.5, color: C.muted, marginTop: 6, lineHeight: 1.45 }}>Cada caja que registres se reconocerá después al contar, en todos los móviles.</p>}
      {recent.length > 0 && (
        <div style={{ marginTop: 4 }}>
          {recent.map(({ code, t, isNew }, i) => (
            <div key={i === 0 && hl ? `${code}-${hl.at}` : code} className={`sd-in flex items-center justify-between${i === 0 && hl ? " sd-hl" : ""}`}
              style={{ minHeight: 46, borderTop: i ? "1px solid rgba(30,26,29,.07)" : "none", gap: 10, ...(i === 0 && hl ? { padding: "0 8px", margin: "0 -8px", "--hl": isNew ? "rgba(46,139,87,.16)" : "rgba(30,26,29,.07)" } : {}) }}>
              <span className="flex items-center" style={{ gap: 10, minWidth: 0 }}><Dot name={t.color} /> <span style={{ fontSize: 15 }}>{targetLabel(t)}</span></span>
              <span style={{ fontSize: 12, fontWeight: 600, borderRadius: 999, padding: "3px 9px", flexShrink: 0, ...(isNew ? { background: "#E2EEE5", color: "#1F6B47" } : { background: "rgba(30,26,29,.06)", color: C.muted }) }}>{isNew ? "Nuevo" : "Ya estaba"}</span>
            </div>
          ))}
        </div>
      )}
      {cov.missing.length > 0 && cov.missing.length <= 12 && (
        <p style={{ fontSize: 12.5, color: C.faint, marginTop: 10, lineHeight: 1.5 }}>Faltan: {cov.missing.map(targetLabel).join(", ")}</p>
      )}
    </section>
  );
}

function BottomSheet({ children, onClose, label }) {
  return (
    <div className="fixed inset-0 flex items-end justify-center" style={{ zIndex: 60, background: "rgba(30,26,29,.45)" }} onClick={onClose}>
      <Strip />
      <div role="dialog" aria-label={label} className="sd-in" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 480, maxHeight: "85vh", overflow: "auto", background: C.bg, borderRadius: "22px 22px 0 0", padding: "10px 16px 28px" }}>
        <div aria-hidden="true" style={{ width: 38, height: 5, borderRadius: 3, background: "#CFC8C1", margin: "0 auto 14px" }} />
        {children}
      </div>
    </div>
  );
}

/* «Sumar al conteo»: ¿Mostrador o Depósito? (sin zonas en ajustes, un solo botón) */
const ZoneChoice = ({ onPick }) => (
  <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
    {ZONES.map(([id, name, sub, Icon]) => (
      <button key={id} onClick={() => onPick(id)} className="flex flex-col items-start" style={{ gap: 18, padding: 16, textAlign: "left", ...GLASS_CARD, borderRadius: 18 }}>
        <span className="flex items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, background: C.accentSoft, color: C.accent }}><Icon size={24} /></span>
        <span>
          <span className="block" style={{ fontSize: 17, fontWeight: 650 }}>{name}</span>
          <span className="block" style={{ fontSize: 13, color: C.muted }}>{sub}</span>
        </span>
      </button>
    ))}
  </div>
);

/* cajas escaneadas antes de separar por zonas (o antes de que el escáner las separara): se pregunta de dónde son, nunca se reparten solas */
function ZoneSheet({ n, onClose, onPick }) {
  return (
    <BottomSheet onClose={onClose} label="Cajas sin zona">
      <h2 style={{ fontFamily: SERIF, fontSize: 24, fontWeight: 600, lineHeight: 1.15, marginBottom: 16 }}>{n === 1 ? "¿De dónde es la caja sin zona?" : `¿De dónde son las ${n} cajas sin zona?`}</h2>
      <ZoneChoice onPick={onPick} />
      <button onClick={onClose} style={{ marginTop: 14, width: "100%", padding: 10, fontSize: 14, color: C.muted }}>Seguir escaneando</button>
    </BottomSheet>
  );
}

function SendSheet({ verb, total, zonesOn, onClose, onSend }) {
  return (
    <BottomSheet onClose={onClose} label={`${verb} al conteo`}>
      <h2 style={{ fontFamily: SERIF, fontSize: 24, fontWeight: 600 }}>{zonesOn ? "¿Dónde las has escaneado?" : `${verb} al conteo`}</h2>
      <p style={{ fontSize: 14, color: C.muted, margin: "4px 0 16px" }}>Se {verb === "Añadir" ? "añaden" : "suman"} {total} {total === 1 ? "caja" : "cajas"} a lo que ya tengas contado y se abre la app para revisar y enviar.</p>
      {zonesOn ? (
        <ZoneChoice onPick={onSend} />
      ) : (
        <button onClick={() => onSend("fuera")} className="w-full" style={{ borderRadius: 999, padding: "14px 16px", background: C.accent, color: "#fff", fontWeight: 650, fontSize: 16 }}>{verb} al conteo</button>
      )}
      <button onClick={onClose} style={{ marginTop: 14, width: "100%", padding: 10, fontSize: 14, color: C.muted }}>Seguir escaneando</button>
    </BottomSheet>
  );
}

/* código nuevo: modelo → marca → color, en pasos cortos */
function AssignSheet({ code, onPick, onSkip }) {
  /* dos pasos, como en la app: 1) qué modelo; 2) marca y color en una sola lista (un toque elige) */
  const [model, setModel] = useState(null); // { cat, model }
  // tocar fuera de la hoja (p. ej. queriendo pulsar el botón de leer) no la cierra: vuelve a sonar y se sacude, para que se
  // vea que el escáner espera aquí (22 dic). Para seguir sin elegir, «Ahora no · seguir escaneando»
  const [nudge, setNudge] = useState(0);
  const poke = () => { chime(false); buzz(80); setNudge((n) => n + 1); };
  const targets = allTargets();
  const variants = (cat, name) => targets.filter((t) => t.cat === cat && t.model === name);
  const pickModel = (cat, name) => {
    const v = variants(cat, name);
    if (v.length === 1) onPick(v[0]); // sin marcas ni colores (p. ej. un bundle): listo
    else setModel({ cat, model: name });
  };
  const forModel = model ? variants(model.cat, model.model) : [];
  const brands = [...new Set(forModel.map((t) => t.brand))];
  const catName = model ? CATEGORIES.find((c) => c.id === model.cat)?.name : "";

  const group = { padding: "2px 14px", ...GLASS_CARD, borderRadius: 16 };
  const row = (last) => ({ width: "100%", minHeight: 50, gap: 12, textAlign: "left", fontSize: 16, color: C.ink, borderBottom: last ? "none" : `1px solid ${C.line}` });
  const label = { fontSize: 12, fontWeight: 650, color: C.muted, textTransform: "uppercase", letterSpacing: ".08em", margin: "16px 4px 6px" };

  return (
    <BottomSheet onClose={poke} label="Código nuevo">
      <div key={nudge} className={nudge ? "sd-shake" : ""}>
      <SheetHead><div className="flex items-center" style={{ gap: 10 }}>
        {model && (
          <button onClick={() => setModel(null)} aria-label="Volver a modelos" className="flex items-center justify-center flex-shrink-0"
            style={{ width: 36, height: 36, borderRadius: 999, color: C.ink, ...WHITE_GLASS }}><CaretLeft size={18} weight="bold" /></button>
        )}
        <span key={model?.model || "?"} className={model ? "mc-pop flex-shrink-0 flex items-center justify-center" : "mc-wobble flex-shrink-0 flex items-center justify-center"}
          style={{ width: 52, height: 52, borderRadius: 14, background: "#fff", boxShadow: "0 1px 2px rgba(30,26,29,.06),0 4px 14px rgba(30,26,29,.06)" }}>
          <MachineIcon model={model ? model.model : "?"} size={model ? 46 : 42} ink={model ? "#1E1A1D" : "#8A5F00"} />
        </span>
        <div style={{ minWidth: 0 }}>
          <p style={{ fontSize: 12, fontWeight: 650, color: "#8A5F00", textTransform: "uppercase", letterSpacing: ".08em" }}>
            Código nuevo · paso {model ? 2 : 1} de 2
          </p>
          <h2 style={{ fontFamily: SERIF, fontSize: 24, fontWeight: 600, margin: "2px 0 0" }}>
            {model ? <>{model.model} <span style={{ fontSize: 15, fontFamily: "inherit", fontWeight: 500, color: C.muted }}>· {catName}</span></> : "¿Qué modelo es?"}
          </h2>
        </div>
      </div></SheetHead>
      <p style={{ fontSize: 13, color: C.muted, marginTop: 6, fontVariantNumeric: "tabular-nums" }}>
        {model ? "Toca la marca y el color de la caja." : <>Código {code}. Se recordará en todos los móviles.</>}
      </p>

      {!model && CATEGORIES.map((cat) => (
        <div key={cat.id}>
          <div style={label}>{cat.name}</div>
          <div style={group}>
            {cat.models.map((m, i) => (
              <button key={m.name} onClick={() => pickModel(cat.id, m.name)} className="flex items-center" style={row(i === cat.models.length - 1)}>
                <span className="flex-1">{m.name}</span>
                <CaretRight size={16} weight="bold" color={C.faint} />
              </button>
            ))}
          </div>
        </div>
      ))}

      {model && brands.map((br) => {
        const list = forModel.filter((t) => t.brand === br);
        return (
          <div key={br}>
            <div style={label}>{brandLabel(br)}</div>
            <div style={group}>
              {list.map((t, i) => (
                <button key={t.color || br} onClick={() => onPick(t)} className="flex items-center" style={row(i === list.length - 1)}>
                  {t.color ? <Dot name={t.color} size={18} /> : null}
                  <span className="flex-1">{t.color || brandLabel(br)}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}

      <button onClick={onSkip} style={{ marginTop: 20, width: "100%", borderRadius: 999, padding: "12px 14px", color: C.muted, fontSize: 14, ...WHITE_GLASS }}>Ahora no · seguir escaneando</button>
      </div>
    </BottomSheet>
  );
}

function TypeSheet({ onClose, onCode }) {
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const submit = (e) => {
    e.preventDefault();
    const s = v.replace(/\s+/g, "");
    const code = acceptCode("ean_13", s) || acceptCode("code_128", s);
    if (!code) { setErr("Tiene que ser un EAN de 13 cifras, un código (01)… o uno que empiece por 55N."); return; }
    onCode(code);
  };
  return (
    <BottomSheet onClose={onClose} label="Escribir código">
      <h2 style={{ fontFamily: SERIF, fontSize: 22, fontWeight: 600, marginBottom: 10 }}>Escribir código</h2>
      <form onSubmit={submit} className="flex" style={{ gap: 8 }}>
        <input autoFocus value={v} onChange={(e) => { setV(e.target.value); setErr(""); }} inputMode="text" placeholder="8412345678905" aria-label="Código"
          style={{ flex: 1, borderRadius: 14, padding: "12px 14px", fontSize: 16, ...WHITE_GLASS }} />
        <button type="submit" style={{ borderRadius: 999, padding: "0 18px", background: C.accent, color: "#fff", fontWeight: 600 }}>Sumar</button>
      </form>
      {err && <p style={{ fontSize: 13, color: C.danger, marginTop: 8 }}>{err}</p>}
    </BottomSheet>
  );
}
