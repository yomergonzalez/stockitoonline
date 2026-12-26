import { useState, useEffect, useRef } from "react";
import { MachineIcon } from "./machines";
import { setUpdateBusy, updateWhenFree } from "./autoUpdate";
import { ZONE_DEVICES, useNewScreen } from "./demo/pantallaNueva";
import { Home, HistoryPage, Registered, AgainSheet, ManualBar } from "./flujoNuevo";
import { BACK_TO_SCAN, addTo } from "./stock";
import { allBoxes, boxSum, bumpBox, catalogOf, fitZones, sameBoxes } from "./boxColors";
import { targetKey } from "./demo/scanLogic";
import { Ayuda, Avisos } from "./ayuda/Ayuda";
import { closeProblem, listProblems, sendProblem } from "./ayuda/avisos";
import { becomeHome, goHome, nav, useBack, useBackLayer } from "./atras";
import { Help, Inbox, Minus, Plus, RotateCcw, Check, X, Trash2, History, Eye, EyeOff, User, Cloud, CloudOff, ChevronRight, ChevronLeft, ArrowRight, MoreHorizontal, Settings, ListChecks, Split, Calendar, Compare, Barcode, Bookmark, WhatsApp, Copy, Picture } from "./icons";
/* tinta de cristal (Yomer, 20 dic): botones que antes eran negro sólido */
const INK_GLASS = { background: "rgba(30,26,29,.88)", WebkitBackdropFilter: "blur(12px) saturate(180%)", backdropFilter: "blur(12px) saturate(180%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.28), 0 2px 8px rgba(30,26,29,.12)" };
/* revisado = hecho: verde suave; «Revisado · siguiente» = por hacer: cristal blanco (Yomer, 20 dic) */
const HEAD_CHIP = { height: 26, padding: "0 10px", fontSize: 12.5, color: "#5A5257", border: "1px solid rgba(30,26,29,.12)", background: "rgba(255,255,255,.35)" };
const DONE_DOT = { background: "#2E8B57", boxShadow: "inset 0 1px 0 rgba(255,255,255,.3)" };
/* botones blancos de la barra de abajo */
const BAR_GLASS = { border: "1px solid rgba(255,255,255,.9)", background: "rgba(255,255,255,.86)", WebkitBackdropFilter: "blur(16px) saturate(180%)", backdropFilter: "blur(16px) saturate(180%)", boxShadow: "inset 0 1px 0 #fff, 0 1px 4px rgba(30,26,29,.10)", color: "var(--st-ink)" };
/* resumen: «Guardar conteo» manda, los envíos van debajo en cristal blanco (Yomer, 22 dic) */
const SAVE_PLUM = { background: "linear-gradient(180deg, #6E3260 0%, var(--st-accent) 45%, #532146 100%)", color: "var(--st-on-accent)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.28), 0 8px 20px rgba(94,39,80,.30)" };
const SEND_GLASS = { ...BAR_GLASS, boxShadow: "inset 0 1px 0 #fff, 0 4px 14px rgba(30,26,29,.10)" };
const TODO_GLASS = { background: "rgba(255,255,255,.75)", WebkitBackdropFilter: "blur(12px) saturate(180%)", backdropFilter: "blur(12px) saturate(180%)", color: "var(--st-ink)", boxShadow: "inset 0 0 0 1px rgba(30,26,29,.16), inset 0 1px 0 #fff, 0 2px 8px rgba(30,26,29,.08)" };

/* ── Estructura real: modelo → marca → colores ─────────────── */
const ORIGINAL_MODELS = [
  { name: "Essenza Mini", krups: ["Blanca", "Negra", "Gris"], delonghi: ["Negra", "Lima", "Roja"] },
  { name: "Inissia", krups: ["Blanca", "Roja"], delonghi: ["Crema", "Negra"] },
  { name: "Pixie", krups: [], delonghi: [] },
  { name: "CitiZ", krups: [], delonghi: [] },
  { name: "Lattissima Touch", delonghi: [] },
  { name: "Lattissima One", delonghi: [] },
];
const VERTUO_MODELS = [
  { name: "Pop", krups: ["Blanca", "Roja", "Mint"], delonghi: ["Negra", "Azul", "Mango"] },
  { name: "Next", krups: ["Roja", "Premium Negro", "Gris claro", "Negro mate"], delonghi: ["Gris oscuro", "Blanca", "Negro mate", "Premium Marrón"] },
  { name: "Plus", krups: ["Blanca", "Negra"], delonghi: ["Roja", "Negra"] },
  { name: "Lattissima", delonghi: ["Blanca", "Negra"] },
  { name: "Bundle Pop + Travel Mug", nespresso: ["Blanca", "Negra"] },
  { name: "Vertuo Up", nespresso: ["BLK", "Blue", "White", "Gris"] },
];

const CATEGORIES = [
  {
    id: "original",
    name: "Original",
    accent: "#D9741A",
    accentDeep: "#9C4E0C",
    soft: "#FCE9D2",
    grad: "linear-gradient(135deg,#F2A23C,#D9741A)",
    models: ORIGINAL_MODELS,
  },
  {
    id: "vertuo",
    name: "Vertuo",
    accent: "#C42E63",
    accentDeep: "#8C1E47",
    soft: "#FBDEEA",
    grad: "linear-gradient(135deg,#E4629A,#C42E63)",
    models: VERTUO_MODELS,
  },
];

const BRANDS = [
  { id: "krups", label: "Krups" },
  { id: "delonghi", label: "De'Longhi" },
  { id: "nespresso", label: "Nespresso" },
];

const EXTRA = {
  accent: "#138A72",
  accentDeep: "#0B5E4E",
  soft: "#D3EFE8",
  grad: "linear-gradient(135deg,#34B79C,#138A72)",
};

const STORAGE_KEY = "conteo-actual";
const HISTORY_KEY = "conteo-historial";
const HISTORY_MAX = 50;
const NICK_KEY = "conteo-apodo";
/* id al azar de este teléfono: es la llave de sus conteos en Google Sheets (el nombre solo se muestra).
   Así dos personas con el mismo nombre no ven ni pisan los conteos de la otra. */
const DEVICE_KEY = "conteo-dispositivo";
const CLAIM_KEY = "conteo-reclamar"; // "1": este teléfono ya tenía nombre antes del id; recoge sus conteos antiguos
const newDeviceId = () => {
  try {
    const a = new Uint8Array(12);
    window.crypto.getRandomValues(a);
    return "d" + Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    return "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }
};
/* «Registrar modelo» (escáner de cajas, prueba): solo en los teléfonos de Carlos y Yomer.
   Se guarda el hash de su id, nunca el id (el id es la llave de sus conteos en Sheets).
   Otro teléfono se activa una vez abriendo stockito.online/?registrar=<clave> (también solo su hash aquí). */
const REGISTRAR_KEY = "conteo-registrar";
const REGISTRAR_DEVICES = ["ddd24851b9450561", "baf4313df3bd2c5a", "38ba2e4b1ff42cb1", "fb543fb0f549a783"];
const REGISTRAR_LINK = "55e31b99abc2b832";
// los móviles de Yomer (OWNERS en el worker): ven los problemas que cuenta la gente en la Ayuda
const OWNER_DEVICES = ["38ba2e4b1ff42cb1", "fb543fb0f549a783"];
const shortHash = async (s) => {
  const b = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode("stockito:" + s));
  return Array.from(new Uint8Array(b).slice(0, 8), (x) => x.toString(16).padStart(2, "0")).join("");
};
const OFFER_KEY = "conteo-oferta-vista"; // último conteo que ya se ofreció cargar (o se reinició)
const USAGE_KEY = "conteo-uso"; // cómo se está haciendo el conteo actual (ver blankUsage)
/* ajustes de este teléfono: { zones: false → cuenta todo junto (sin Mostrador/Depósito),
   hidden: { "cat/modelo": true } → modelos que esta tienda no tiene (no salen para contar; el resumen los sigue poniendo a 0);
   "cat/modelo": false → uno de DEFAULT_HIDDEN que se volvió a mostrar a mano } */
const PREFS_KEY = "conteo-ajustes";
const DONE_KEY = "st-aviso"; // «Conteo registrado», para la portada a la que se vuelve al registrar (otra carga de página)
const FLOW_KEY = "conteo-flujo"; // "escaner" | "mano": cómo se cuenta; si existe, este móvil ya estrenó el flujo nuevo (se le apagaron las zonas una vez)
/* ── Datos de uso (para mejorar la app) ──────────────────────────────
   Cada conteo guardado lleva un objeto `usage` con cómo se hizo; viaja en el
   JSON del historial a la hoja (pestaña "Datos"). No incluye nada personal
   más allá del apodo que ya se guarda. Subir USAGE_V si cambia la forma. */
const APP_VERSION = "2026-12-26-compartir";
const USAGE_V = 6; // v5: scanned / scannedTimes (cajas que llegaron desde el escáner con «Sumar al conteo»); v6: plus / gaps / runs (ritmo de los toques en «+»)
const blankUsage = () => ({ startedAt: null, edits: 0, typed: 0, undos: 0, summaryOpens: 0, historyOpens: 0, loadedFrom: null,
  path: [], secs: {}, jumps: 0, maxScroll: 0,
  // v4: dónde se atasca la gente
  mod: {}, // "original/Pop": { s: segundos hasta tocarlo desde el cambio anterior, n: cambios, minus: veces que se bajó }
  pauses: 0, stuck: [], // paradas de 2-30 min entre dos cambios: [{ from, to, s }] (de qué modelo a cuál)
  ups: 0, screens: 0, // subidas de scroll de más de media pantalla (buscar algo que ya pasó) y pantallas recorridas
  dead: 0, deadAt: {}, // toques en la lista que no hacen nada, y en qué modelo
  sheetOpens: 0, // «Modelo a modelo»: veces que se abre la hoja de un modelo
  // v6: ¿se toca «+» muchas veces seguidas en la misma fila? (para decidir si hace falta un «+5»)
  plus: 0, // toques en «+» en total (sin lo escrito ni lo del escáner)
  gaps: [0, 0, 0, 0, 0, 0], // pausa entre dos toques seguidos en la misma fila, por tramos (ver GAP_MS)
  runs: [], // rachas de 3 o más toques: [fila, toques, milisegundos del primero al último]
  run: null, // la racha en curso (no se guarda con el conteo)
  lastAt: null, lastM: null });
const PATH_MAX = 60;
const STUCK_MAX = 12;
const DEAD_KEYS_MAX = 20;
const PAUSE_S = 120; // una parada más larga no es «contar»: va a `stuck`
const GAP_MS = [300, 500, 800, 1200, 2000]; // tramos de `gaps`: hasta 300 ms, hasta 500… y el último, más de 2 s
const RUN_GAP_MS = 2000; // con más pausa que esto, la racha se corta
const RUN_MIN = 3;
const RUNS_MAX = 80;
/* apunta en `u` (copia propia) un toque en «+» de la fila `row` */
const addTap = (u, row, now) => {
  u.plus = (u.plus || 0) + 1;
  const prev = u.run && u.run.row === row ? u.run : null;
  const gap = prev ? now - prev.at : null;
  if (gap != null && gap < PAUSE_S * 1000) {
    const i = GAP_MS.findIndex((ms) => gap <= ms);
    const gaps = [...(u.gaps || blankUsage().gaps)];
    gaps[i < 0 ? GAP_MS.length : i] += 1;
    u.gaps = gaps;
  }
  if (gap == null || gap > RUN_GAP_MS) { u.run = { row, n: 1, from: now, at: now, i: null }; return; }
  const run = { ...prev, n: prev.n + 1, at: now };
  const runs = [...(u.runs || [])];
  if (run.i == null && run.n >= RUN_MIN && runs.length < RUNS_MAX) run.i = runs.length;
  if (run.i != null) { runs[run.i] = [row, run.n, now - run.from]; u.runs = runs; }
  u.run = run;
};
/* suma dos objetos { clave: número } */
const sumMap = (a, b) => {
  const out = { ...(a || {}) };
  for (const k in b || {}) out[k] = (out[k] || 0) + (Number(b[k]) || 0);
  return out;
};
/* suma dos `mod` (modelo -> { s, n, minus }) */
const mergeMod = (a, b) => {
  const out = { ...(a || {}) };
  for (const k in b || {}) {
    const x = out[k] || { s: 0, n: 0, minus: 0 }, y = b[k];
    out[k] = { s: (x.s || 0) + (y.s || 0), n: (x.n || 0) + (y.n || 0), minus: (x.minus || 0) + (y.minus || 0) };
  }
  return out;
};
const deviceInfo = () => {
  try {
    const ua = navigator.userAgent || "";
    const os = /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : /Mac|Windows|Linux/.test(ua) ? "desktop" : "other";
    const installed = !!((window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone);
    return { os, installed, width: window.innerWidth || 0, app: APP_VERSION };
  } catch (e) { return { app: APP_VERSION }; }
};

// URL de la aplicación web de Google Apps Script (ver sheets/LEEME.md).
// Vacía = el historial se queda solo en este teléfono.
const SHEETS_URL = "https://script.google.com/macros/s/AKfycbwWqlXxU3NkUasuwF3z9CRB-zY-EDuY8i3KFkyrQTqaByrC6EeHXvXAlwjXVDUwvo0/exec";

const nickKey = (n) => String(n || "").trim().toLowerCase();

/* llamada al script de Google Sheets; text/plain evita la petición previa de CORS */
const sheetsCall = async ({ keepalive, ...payload }) => {
  const res = await fetch(SHEETS_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
    // al cerrar o cambiar de app: el aviso sale aunque la página se congele
    ...(keepalive ? { keepalive: true } : {}),
  });
  const data = await res.json();
  if (!data || !data.ok) throw new Error((data && data.error) || "Error de Google Sheets");
  return data;
};
/* ── Marca "Ciruela" ─────────────────────────────────────────
   La interfaz es neutra (piedra, blanco, tinta); el color lo ponen solo
   las muestras de cada máquina. Ciruela solo en la acción principal y en
   la raya del logo. Los valores viven como variables CSS (ver THEME_CSS). */
const INK = "var(--st-ink)";
const PAPER = "var(--st-bg)";
const SURFACE = "var(--st-surface)";
const LINE = "var(--st-line)";
const MUTED = "var(--st-muted)";
const ACCENT = "var(--st-accent)";
const SANS = "'Geist Variable', Geist, system-ui, -apple-system, 'Segoe UI', sans-serif";
// números: la misma Geist con cifras tabulares (sin monoespaciada: se veía demasiado «robot»)
const NUM = SANS;
// tipografía «Editorial»: Fraunces suave para el total, el nombre y «máquinas»
const SERIF = "'Fraunces Variable', Fraunces, Georgia, 'Times New Roman', serif";
// logotipo: versalitas en Geist 700, rectas como las rayas (Yomer, 20 dic 2026)
const wordmark = (size) => ({ fontFamily: SANS, fontSize: size, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", lineHeight: 1 });
const serif = (size, weight = 500, italic = false) => ({
  fontFamily: SERIF, fontSize: size, fontWeight: weight, fontStyle: italic ? "italic" : "normal",
  fontVariationSettings: `'opsz' ${Math.min(144, Math.max(9, size))}, 'SOFT' 100`,
  fontVariantNumeric: "lining-nums tabular-nums",
});
const THEME_CSS = `
:root{
  --st-up: #2F6B45; --st-up-bg: #E2EEE5; --st-down: #A3402F; --st-down-bg: #F6E3DF;
  --st-bg:#ECE8E3; --st-surface:#FFFFFF; --st-band:#F4F1ED; --st-band-line:#E8E3DD; --st-row-line:#EEEAE5;
  --st-ink:#1E1A1D; --st-muted:#625A60; --st-faint:#8C8389; --st-line:#D9D3CC; --st-btn-line:#CFC8C1; --st-chip:#F7F5F2;
  --st-accent:#5E2750; --st-on-accent:#FFFFFF; --st-accent-soft:#F1E6EE;
  --st-ok:#2E8B57; --st-ok-text:#1F6B47; --st-warn:#8A5F00; --st-danger:#A23A2A;
  --st-minus:#857B82; --st-minus-off:#CFC8C1; --st-neutral-dot:#DCD6CF;
  --st-ring:inset 0 0 0 1.5px rgba(0,0,0,.25); --st-shadow:0 1px 2px rgba(30,26,29,.06),0 4px 14px rgba(30,26,29,.06);
  --st-scrim:rgba(30,26,29,.45); --st-toast:#1E1A1D; --st-on-toast:#FFFFFF; --st-toast-btn:#ECE8E3;
  color-scheme: light;
}
/* modo oscuro: desactivado por ahora (decisión de Yomer, 28 nov 2026); la app es siempre clara */
`;

/* colores de un modelo+marca; null = no existe; [""] = contador único */
const keysFor = (model, bId) =>
  Array.isArray(model[bId]) ? (model[bId].length ? model[bId] : [""]) : null;

const buildCounts = (prev = {}) => {
  const c = {};
  for (const cat of CATEGORIES) {
    c[cat.id] = {};
    for (const model of cat.models) {
      c[cat.id][model.name] = {};
      for (const b of BRANDS) {
        const keys = keysFor(model, b.id);
        if (!keys) continue;
        c[cat.id][model.name][b.id] = {};
        for (const k of keys) {
          const pv = prev?.[cat.id]?.[model.name]?.[b.id]?.[k];
          c[cat.id][model.name][b.id][k] = Number.isFinite(Number(pv)) ? Number(pv) : 0;
        }
      }
    }
  }
  return c;
};

/* totales a partir de un objeto de conteos cualquiera (actual o del historial) */
const modelTotalIn = (c, catId, model) =>
  BRANDS.reduce((s, b) => {
    const keys = keysFor(model, b.id);
    if (!keys) return s;
    return s + keys.reduce((t, k) => t + (Number(c?.[catId]?.[model.name]?.[b.id]?.[k]) || 0), 0);
  }, 0);
const catTotalIn = (c, cat) => cat.models.reduce((s, m) => s + modelTotalIn(c, cat.id, m), 0);

/* zonas del recuento: primero el mostrador (fuera del POS) y luego el depósito (dentro); el resumen las suma */
const ZONES = [["fuera", "Mostrador"], ["dentro", "Depósito"]]; // ids internos: fuera = mostrador, dentro = depósito
const zoneName = (z) => (ZONES.find(([id]) => id === z) || [z, z])[1];
const emptyZone = () => ({ counts: buildCounts(), extras: [], reviewed: {} });
const addCounts = (a, b) => {
  const c = buildCounts(a);
  for (const cat of CATEGORIES) for (const m of cat.models) for (const br of BRANDS) {
    const keys = keysFor(m, br.id);
    if (!keys) continue;
    for (const k of keys) c[cat.id][m.name][br.id][k] += Number(b?.[cat.id]?.[m.name]?.[br.id]?.[k]) || 0;
  }
  return c;
};
const mergeExtras = (a, b) => {
  const out = (a || []).map((e) => ({ name: e.name, qty: Number(e.qty) || 0 }));
  for (const e of b || []) {
    const f = out.find((x) => x.name.toLowerCase() === e.name.toLowerCase());
    if (f) f.qty += Number(e.qty) || 0; else out.push({ name: e.name, qty: Number(e.qty) || 0 });
  }
  return out;
};

/* filas legibles para la pestaña "Conteos" de la hoja: solo lo que tiene unidades */
const linesOf = (c, ex) => {
  const out = [];
  for (const cat of CATEGORIES) {
    for (const m of cat.models) {
      for (const b of BRANDS) {
        const keys = keysFor(m, b.id);
        if (!keys) continue;
        for (const k of keys) {
          const qty = Number(c?.[cat.id]?.[m.name]?.[b.id]?.[k]) || 0;
          if (qty) out.push({ cat: cat.name, model: m.name, brand: b.label, color: k, qty });
        }
      }
    }
  }
  for (const e of ex || []) if (e.qty) out.push({ cat: "Otros", model: e.name, brand: "", color: "", qty: e.qty });
  return out;
};

const MODEL_COUNT = CATEGORIES.reduce((s, c) => s + c.models.length, 0);
const reviewKey = (catId, mName) => `${catId}/${mName}`;
/* modelos ocultos por defecto en todos los teléfonos: nadie los ha tenido en ningún conteo
   desde octubre y Carlos confirmó que no los usa (Yomer, 22 dic 2026). Se pueden volver a
   mostrar en «Ocultar modelos»; el resumen y WhatsApp los siguen poniendo a 0. */
const DEFAULT_HIDDEN = ["original/Lattissima Touch", "vertuo/Plus", "vertuo/Lattissima", "vertuo/Bundle Pop + Travel Mug"];
/* hidden[key] === true → oculto a mano; false → mostrado a mano; sin clave → lo que diga DEFAULT_HIDDEN */
const isHiddenIn = (hidden, key) => (hidden && key in hidden ? hidden[key] === true : DEFAULT_HIDDEN.includes(key));
const NONE_HIDDEN = Object.fromEntries(DEFAULT_HIDDEN.map((key) => [key, false]));

/* muestra de color para cada nombre de color */
const SWATCHES = {
  "blanca": "#F7F5F0", "white": "#F7F5F0",
  "negra": "#1E1C1B", "blk": "#1E1C1B",
  "gris": "#8E8E93", "gris claro": "#C9CCD1", "gris oscuro": "#4F5359", "gris mate": "#7A7C80",
  "negro mate": "#3A3838", "premium negro": "#2A2522",
  "lima": "#B5D334", "roja": "#C8102E", "crema": "#EFE3C8", "mint": "#9FD8C4",
  "azul": "#2B5BA8", "blue": "#2B5BA8", "mango": "#F4A62A",
  "premium marrón": "#6B4430", "antracita": "#383E42",
  "plata": "#BFC3C7", "titan": "#8B8782", "verde": "#5E8C4A", // colores de la Pixie: solo se ven en el escáner (BOX_COLORS)
};
const swatchFor = (name) => SWATCHES[String(name).toLowerCase()] || null;

function Swatch({ name, size = 18 }) {
  const c = swatchFor(name);
  const premium = /premium/i.test(name);
  return (
    <span aria-hidden="true" className="inline-block rounded-full flex-shrink-0"
      style={{ width: size, height: size, background: c || "var(--st-neutral-dot)", boxShadow: premium ? "0 0 0 1.5px #C9A45C" : "var(--st-ring)" }} />
  );
}

/* logo: cuatro rayas de tinta y la raya ciruela que las cruza (cinco) */
function TallyMark({ size = 26, ink = INK, slash = ACCENT }) {
  return (
    <svg width={size} height={size * 30 / 34} viewBox="0 0 34 30" aria-hidden="true">
      <g strokeWidth="3.2" strokeLinecap="round" fill="none">
        <path d="M5 4v22M12 4v22M19 4v22M26 4v22" stroke={ink} />
        <path d="M2 22 30 8" stroke={slash} />
      </g>
    </svg>
  );
}

/* ── Vista previa de «Forma de contar» (Ajustes): un móvil en miniatura que se cuenta solo ──
   Coordenadas en px dentro de una pantalla de 120 × 244. Solo se anima la opción elegida. */
const MP_W = 120, MP_H = 244;
const MP_CSS = `
  .mp-phone { width: ${MP_W + 10}px; height: ${MP_H + 10}px; border-radius: 26px; padding: 5px; box-sizing: border-box; background: #1E1A1D;
    transition: transform .35s cubic-bezier(.22,1,.36,1), opacity .35s ease, box-shadow .35s ease; }
  .mp-screen { text-align: left; position: relative; width: ${MP_W}px; height: ${MP_H}px; border-radius: 21px; overflow: hidden; background: var(--st-bg); }
  .mp-finger { position: absolute; left: -9px; top: -9px; width: 18px; height: 18px; border-radius: 50%; background: rgba(30,26,29,.28);
    box-shadow: 0 0 0 2px rgba(255,255,255,.7); opacity: 0; pointer-events: none; z-index: 5; }
  .mp-dg { display: inline-grid; }
  .mp-dg > span { grid-area: 1 / 1; }
  .mp-dg > span + span { opacity: 0; }
  .mp-chk { opacity: 0; }

  /* Lista: dos toques en + (0→1→2, total 3→4→5) y la lista baja */
  @keyframes mpL-f { 0%{transform:translate(104px,120px);opacity:0} 10%{transform:translate(104px,80px);opacity:1}
    14%{transform:translate(104px,80px) scale(.7)} 18%{transform:translate(104px,80px) scale(1)}
    26%{transform:translate(104px,80px) scale(.7)} 30%{transform:translate(104px,80px) scale(1);opacity:1}
    40%,100%{transform:translate(90px,150px);opacity:0} }
  @keyframes mpL-s { 0%,44%{transform:none} 64%,94%{transform:translateY(-64px)} 99%,100%{transform:none} }
  @keyframes mpL-0 { 0%,13.9%{opacity:1} 14%,97.9%{opacity:0} 98%,100%{opacity:1} }
  @keyframes mpL-1 { 0%,13.9%{opacity:0} 14%,25.9%{opacity:1} 26%,100%{opacity:0} }
  @keyframes mpL-2 { 0%,25.9%{opacity:0} 26%,97.9%{opacity:1} 98%,100%{opacity:0} }
  @keyframes mpL-row { 0%,13%{background:transparent} 15%{background:#EADFE6} 22%,25%{background:transparent} 27%{background:#EADFE6} 34%,100%{background:transparent} }
  .mp-on .mp-lista .mp-finger { animation: mpL-f 5s ease-in-out infinite; }
  .mp-on .mp-lista .mp-scroll { animation: mpL-s 5s cubic-bezier(.45,0,.25,1) infinite; }
  .mp-on .mp-lista .mp-dg > span:nth-child(1) { animation: mpL-0 5s infinite; }
  .mp-on .mp-lista .mp-dg > span:nth-child(2) { animation: mpL-1 5s infinite; }
  .mp-on .mp-lista .mp-dg > span:nth-child(3) { animation: mpL-2 5s infinite; }
  .mp-on .mp-lista .mp-hit { animation: mpL-row 5s infinite; }

  /* Modelo a modelo: toca Inissia, sube la hoja, + + , Listo, baja y queda revisado */
  @keyframes mpM-f { 0%{transform:translate(60px,150px);opacity:0} 8%{transform:translate(60px,85px);opacity:1}
    11%{transform:translate(60px,85px) scale(.7)} 14%{transform:translate(60px,85px) scale(1)}
    25%{transform:translate(108px,154px) scale(1)} 29%{transform:translate(108px,154px) scale(.7)} 33%{transform:translate(108px,154px) scale(1)}
    38%{transform:translate(108px,154px) scale(.7)} 42%{transform:translate(108px,154px) scale(1)}
    52%{transform:translate(60px,226px) scale(1)} 55%{transform:translate(60px,226px) scale(.7)} 58%{transform:translate(60px,226px) scale(1);opacity:1}
    72%,100%{transform:translate(60px,250px);opacity:0} }
  @keyframes mpM-sheet { 0%,13%{transform:translateY(100%)} 22%,58%{transform:none} 67%,100%{transform:translateY(100%)} }
  @keyframes mpM-scrim { 0%,13%{opacity:0} 22%,58%{opacity:1} 67%,100%{opacity:0} }
  @keyframes mpM-0 { 0%,28.9%{opacity:1} 29%,97.9%{opacity:0} 98%,100%{opacity:1} }
  @keyframes mpM-1 { 0%,28.9%{opacity:0} 29%,37.9%{opacity:1} 38%,100%{opacity:0} }
  @keyframes mpM-2 { 0%,37.9%{opacity:0} 38%,97.9%{opacity:1} 98%,100%{opacity:0} }
  @keyframes mpM-chk { 0%,65.9%{opacity:0} 66%,97.9%{opacity:1} 98%,100%{opacity:0} }
  @keyframes mpM-row { 0%,10%{background:#FFFFFF} 12%,16%{background:#EADFE6} 22%,100%{background:#FFFFFF} }
  .mp-on .mp-modelo .mp-finger { animation: mpM-f 6s ease-in-out infinite; }
  .mp-on .mp-modelo .mp-sheet { animation: mpM-sheet 6s cubic-bezier(.22,1,.36,1) infinite; }
  .mp-on .mp-modelo .mp-scrim { animation: mpM-scrim 6s ease infinite; }
  .mp-on .mp-modelo .mp-dg > span:nth-child(1) { animation: mpM-0 6s infinite; }
  .mp-on .mp-modelo .mp-dg > span:nth-child(2) { animation: mpM-1 6s infinite; }
  .mp-on .mp-modelo .mp-dg > span:nth-child(3) { animation: mpM-2 6s infinite; }
  .mp-on .mp-modelo .mp-chk { animation: mpM-chk 6s infinite; }
  .mp-on .mp-modelo .mp-hit { animation: mpM-row 6s infinite; }
  .mp-sheet { transform: translateY(100%); }
  .mp-scrim { opacity: 0; }

  @media (prefers-reduced-motion: reduce) {
    .mp-on .mp-finger, .mp-on .mp-scroll, .mp-on .mp-sheet, .mp-on .mp-scrim, .mp-on .mp-dg > span, .mp-on .mp-chk, .mp-on .mp-hit { animation: none !important; }
    .mp-phone { transition: none; }
  }
`;
const mpTxt = (size, weight = 500, extra = {}) => ({ fontSize: size, fontWeight: weight, lineHeight: 1, whiteSpace: "nowrap", ...extra });
const MpDigits = ({ vals, style }) => <span className="mp-dg" style={style}>{vals.map((v, i) => <span key={i}>{v}</span>)}</span>;
const MpDot = ({ c }) => <span style={{ width: 7, height: 7, borderRadius: 9, background: c, boxShadow: "inset 0 0 0 1px rgba(30,26,29,.18)", flexShrink: 0 }} />;
const MpHeader = ({ total }) => (
  <div style={{ padding: "18px 9px 6px" }}>
    <div style={{ ...mpTxt(6, 700), fontFamily: SANS, letterSpacing: "0.14em", textTransform: "uppercase" }}>stockito</div>
    <div className="flex items-baseline gap-1" style={{ marginTop: 6 }}>
      <MpDigits vals={total} style={{ ...mpTxt(20, 500), fontFamily: SERIF }} />
      <span style={{ ...mpTxt(7, 500), fontFamily: SERIF, fontStyle: "italic" }}>máquinas</span>
    </div>
  </div>
);
function ModePreview({ mode }) {
  const row = (label, dot, n, hit) => (
    <div key={label} className={`flex items-center gap-1.5${hit ? " mp-hit" : ""}`} style={{ height: 16, padding: "0 5px 0 7px" }}>
      {dot && <MpDot c={dot} />}
      <span style={{ ...mpTxt(7, 400), flex: 1 }}>{label}</span>
      {Array.isArray(n) ? <MpDigits vals={n} style={mpTxt(8, 600)} /> : <span style={{ ...mpTxt(8, 600), color: "#8C8389" }}>{n}</span>}
      <span style={{ width: 11, height: 11, borderRadius: 9, border: "1px solid #D9D3CC", background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, lineHeight: 1 }}>+</span>
    </div>
  );
  const card = (name, rows) => (
    <div style={{ background: "#fff", borderRadius: 6, overflow: "hidden", marginBottom: 5 }}>
      <div style={{ ...mpTxt(7.5, 650), height: 14, display: "flex", alignItems: "center", padding: "0 7px", background: "#F4F1ED" }}>{name}</div>
      {rows}
    </div>
  );
  if (mode === "lista") {
    return (
      <div className="mp-screen mp-lista" aria-hidden="true" style={{ fontFamily: SANS, color: "#1E1A1D" }}>
        <MpHeader total={["3", "4", "5"]} />
        <div className="mp-scroll" style={{ padding: "0 5px" }}>
          {card("Essenza Mini", [row("Blanca", "#F4F1EC", ["0", "1", "2"], true), row("Negra", "#1E1A1D", 0), row("Gris", "#8E8A8C", 0), row("Lima", "#A8C93A", 1), row("Roja", "#C8102E", 0)])}
          {card("Inissia", [row("Blanca", "#F4F1EC", 2), row("Roja", "#C8102E", 0), row("Crema", "#EADBC0", 0), row("Negra", "#1E1A1D", 0)])}
          {card("Pixie", [row("Krups", null, 0), row("De'Longhi", null, 0)])}
        </div>
        <span className="mp-finger" />
      </div>
    );
  }
  const models = [["Essenza Mini", 1, true], ["Inissia", null], ["Pixie", 0], ["CitiZ", 0], ["Lattissima", 0], ["Pop", 0], ["Next", 0], ["Vertuo Up", 0]];
  return (
    <div className="mp-screen mp-modelo" aria-hidden="true" style={{ fontFamily: SANS, color: "#1E1A1D" }}>
      <MpHeader total={["3", "4", "5"]} />
      <div style={{ margin: "0 5px", background: "#fff", borderRadius: 6, overflow: "hidden" }}>
        {models.map(([name, n, done], i) => (
          <div key={name} className={`flex items-center gap-1.5${n === null ? " mp-hit" : ""}`} style={{ height: 18, padding: "0 7px", borderTop: i ? "1px solid #F1EDE9" : "none" }}>
            <span style={{ position: "relative", width: 9, height: 9, borderRadius: 9, boxShadow: "inset 0 0 0 1.2px #CFC8C1", background: done ? "#1E1A1D" : "transparent", flexShrink: 0 }}>
              {n === null && <span className="mp-chk" style={{ position: "absolute", inset: 0, borderRadius: 9, background: "#1E1A1D" }} />}
            </span>
            <span style={{ ...mpTxt(7.5, 500), flex: 1 }}>{name}</span>
            {n === null ? <MpDigits vals={["0", "1", "2"]} style={mpTxt(8, 600)} /> : <span style={{ ...mpTxt(8, 600), color: n ? "#1E1A1D" : "#8C8389" }}>{n}</span>}
            <span style={{ ...mpTxt(8, 400), color: "#A39C98" }}>›</span>
          </div>
        ))}
      </div>
      <div className="mp-scrim" style={{ position: "absolute", inset: 0, background: "rgba(30,26,29,.3)" }} />
      <div className="mp-sheet" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 150, background: "#fff", borderRadius: "12px 12px 0 0", padding: "5px 0 0" }}>
        <div style={{ width: 18, height: 2.5, borderRadius: 3, background: "#D9D3CC", margin: "0 auto 6px" }} />
        <div className="flex items-baseline justify-between" style={{ padding: "0 9px 4px" }}>
          <div>
            <div style={{ ...mpTxt(5.5, 600), letterSpacing: ".1em", color: "#625A60" }}>ORIGINAL</div>
            <div style={{ ...mpTxt(12, 500), fontFamily: SERIF, marginTop: 2 }}>Inissia</div>
          </div>
          <MpDigits vals={["0", "1", "2"]} style={{ ...mpTxt(12, 500), fontFamily: SERIF }} />
        </div>
        <div style={{ ...mpTxt(5.5, 600), letterSpacing: ".1em", color: "#625A60", padding: "3px 9px 1px" }}>KRUPS</div>
        {row("Blanca", "#F4F1EC", ["0", "1", "2"])}
        {row("Roja", "#C8102E", 0)}
        <div style={{ ...mpTxt(5.5, 600), letterSpacing: ".1em", color: "#625A60", padding: "3px 9px 1px" }}>DE'LONGHI</div>
        {row("Crema", "#EADBC0", 0)}
        <div style={{ position: "absolute", left: 8, right: 8, bottom: 9, height: 16, borderRadius: 16, background: "#1E1A1D", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", ...mpTxt(7, 600) }}>Listo</div>
      </div>
      <span className="mp-finger" />
    </div>
  );
}

/* pantalla de inicio: la luz lee un código de barras, las barras se juntan en las cuatro rayas y la propia luz se queda
   como la raya que las cruza; al irse, el ciruela se encoge hasta ser el botón de contar */
const SP = 2.8, SP_W = 3 * SP;                 // escala del logo (el SVG de TallyMark) y grosor de una raya
const SP_OUT = 900, SP_END = 400;             // ms: hasta aquí el logo; luego, lo que tarda en hacerse botón
const SP_X = [-33.6, -14, 5.6, 25.2];         // las cuatro rayas, desde el centro del logo
/* [x, ancho] de cada barra del código, en px desde el centro; de 7 en 7 se juntan en una raya */
const SP_BARS = (() => {
  const w = [1, 1, 2, 1, 3, 1, 1, 2, 1, 1, 4, 1, 2, 1, 1, 3, 1, 2, 1, 1, 1, 3, 2, 1, 1, 2, 1, 1];
  const gaps = [1, 2, 1, 1, 2, 1, 3, 1, 1, 2, 1, 1, 2, 1, 3, 1, 1, 2, 1, 2, 1, 1, 2, 1, 1, 2, 1, 0];
  const total = [...w, ...gaps].reduce((t, n) => t + n, 0), u = 214 / total;
  let x = 0;
  return w.map((v, i) => { const mid = x + v / 2; x += v + gaps[i]; return [mid * u - 107, v * u]; });
})();
/* `ready`: la app ya está pintada debajo. El botón de contar lleva `data-splash-target`; sin él, el ciruela se cierra abajo */
function Splash({ ready, onDone }) {
  const born = useRef(Date.now());
  const [end, setEnd] = useState(null);
  const vw = window.innerWidth, vh = window.innerHeight;
  const [size] = useState(() => 2 * Math.ceil(Math.hypot(vw / 2, vh / 2 + 51)) + 4); // que tape la pantalla entera
  useEffect(() => {
    if (!ready) return;
    let t2;
    const t = setTimeout(() => {
      const el = document.querySelector("[data-splash-target]"), r = el && el.getBoundingClientRect();
      const w = window.innerWidth, h = window.innerHeight;
      const to = r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, d: r.width } : { x: w / 2, y: h - 56, d: 0 };
      setEnd({ "--sp-x": `${to.x - w / 2}px`, "--sp-y": `${to.y - h / 2 + 51}px`, "--sp-s": to.d / size });
      t2 = setTimeout(onDone, SP_END);
    }, Math.max(0, SP_OUT - (Date.now() - born.current)));
    return () => { clearTimeout(t); clearTimeout(t2); };
  }, [ready]);
  const at = { position: "absolute", left: "50%", top: "calc(50% - 51px)" };
  return (
    <div aria-hidden="true" className={`fixed inset-0 overflow-hidden${end ? " sp-end" : ""}`} style={{ zIndex: 100, ...end }}>
      <div className="sp-plum" style={{ ...at, width: size, height: size, margin: -size / 2, borderRadius: "50%", background: "#5E2750" }} />
      <div className="sp-logo" style={{ ...at, width: 0, height: 0 }}>
        {SP_BARS.map(([x, w], i) => (
          <span key={i} className="sp-bar" style={{ "--a": `${x}px`, "--b": `${SP_X[Math.floor(i / 7)]}px` }}><i style={{ "--k": w / SP_W }} /></span>
        ))}
        {SP_X.map((x) => <span key={x} className="sp-stroke" style={{ left: x - SP_W / 2 }} />)}
        <span className="sp-glow" /><span className="sp-beam" />
      </div>
      <div className="sp-word" style={{ position: "absolute", left: 0, right: 0, top: "calc(50% + 13px)", textAlign: "center", ...wordmark(30), color: "#fff", paddingLeft: "0.14em" }}>stockito</div>
    </div>
  );
}

/* hoja que sube desde abajo (resumen, historial, avisos…) */
function Sheet({ onClose, children, label, full = false, z = 40 }) {
  return (
    <div className="fixed inset-0 flex items-end justify-center" style={{ background: "var(--st-scrim)", zIndex: z }} onClick={onClose}>
      <div role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()}
        className="st-sheet w-full max-w-md flex flex-col overflow-hidden"
        style={{ background: PAPER, color: INK, borderRadius: "24px 24px 0 0", maxHeight: full ? "94dvh" : "90dvh", height: full ? "94dvh" : "auto", boxShadow: "0 -8px 30px rgba(0,0,0,.18)" }}>
        <div aria-hidden="true" className="flex-shrink-0 self-center rounded-full" style={{ width: 40, height: 5, background: LINE, marginTop: 8 }} />
        {children}
      </div>
    </div>
  );
}

const fmtTime = (iso) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const dayLabel = (iso) => {
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date(); yest.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Hoy";
  if (d.toDateString() === yest.toDateString()) return "Ayer";
  return d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
};

const fmtDateTime = (iso) =>
  new Date(iso).toLocaleString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

const buzz = () => {
  try {
    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(6);
  } catch (e) {}
};

function AddInput({ value, onChange, onCancel, onAdd, placeholder }) {
  return (
    <div className="flex items-center gap-2" style={{ padding: "12px 12px 12px 16px" }}>
      <input
        autoFocus
        aria-label="Nombre del producto"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") onAdd(); if (e.key === "Escape") onCancel(); }}
        placeholder={placeholder}
        className="inp flex-1 min-w-0 rounded-full"
        style={{ height: 44, padding: "0 14px", border: `1.5px solid ${INK}`, background: PAPER, color: INK, fontSize: 16 }}
      />
      <button onClick={onAdd} className="linkbtn rounded-full font-semibold" style={{ height: 44, padding: "0 16px", ...INK_GLASS, color: SURFACE, fontSize: 15 }}>Añadir</button>
      <button aria-label="Cancelar" onClick={onCancel} className="linkbtn rounded-full flex items-center justify-center" style={{ width: 40, height: 44, color: MUTED }}><X size={18} /></button>
    </div>
  );
}

export default function InventarioNespresso() {
  const [counts, setCounts] = useState(() => buildCounts());
  const [extras, setExtras] = useState([]);
  const [reviewed, setReviewed] = useState({});
  // counts/extras/reviewed son los de la zona activa; la otra zona espera en `parked`
  const [zone, setZone] = useState("fuera");
  const [parked, setParked] = useState(null);
  // color de las cajas de Pixie, por zona (ver boxColors.ts). No va en `counts`: el catálogo y la hoja no lo tienen
  const [boxes, setBoxes] = useState({});
  const boxesRef = useRef(boxes);
  const [scope, setScope] = useState("todo"); // qué se envía en el resumen: todo | fuera | dentro
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savedAt, setSavedAt] = useState(null);
  // id del conteo guardado que corresponde a lo que hay en el contador ("" = ninguno, undefined = datos de antes de esto)
  const entryIdRef = useRef(undefined);
  const [showSummary, setShowSummary] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [openEntry, setOpenEntry] = useState(null);
  const [entryDirect, setEntryDirect] = useState(false); // conteo abierto desde la portada: «atrás» vuelve allí, no a la lista
  const [removeExtraName, setRemoveExtraName] = useState(null);
  const [addingExtra, setAddingExtra] = useState(false);
  const [newName, setNewName] = useState("");
  const [copied, setCopied] = useState(false);
  const [imgDone, setImgDone] = useState(false);
  const savedAtRef = useRef(0); // cuándo se tocó guardar por última vez (evita que un doble toque abra el historial)
  const [pulseSaved, setPulseSaved] = useState(false); // un pulso en «Guardados» al cerrar el resumen tras guardar
  const [hideZeros, setHideZeros] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [editing, setEditing] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [undo, setUndo] = useState(null);
  // conteo que se cerró solo al abrir la app otro día (para el aviso «Conteo nuevo»)
  const [freshFrom, setFreshFrom] = useState(null);
  const autoNewRef = useRef(false);
  const [activeSec, setActiveSec] = useState("original");
  const [scrolled, setScrolled] = useState(false);
  const [nick, setNick] = useState("");
  const [showNick, setShowNick] = useState(false);
  const [nickDraft, setNickDraft] = useState("");
  const [syncState, setSyncState] = useState(SHEETS_URL ? "idle" : "off");
  const [offerLoad, setOfferLoad] = useState(null);
  const [showMenu, setShowMenu] = useState(false);
  // los móviles animados de «Forma de contar» se montan cuando la hoja ya subió: abrir Ajustes no espera por ellos
  const [menuPreviews, setMenuPreviews] = useState(false);
  useEffect(() => {
    if (!showMenu) { setMenuPreviews(false); return; }
    const t = setTimeout(() => setMenuPreviews(true), 280);
    return () => clearTimeout(t);
  }, [showMenu]);
  const [showReview, setShowReview] = useState(false);
  const [prefs, setPrefs] = useState({ zones: true, hidden: {}, view: "lista" });
  const [showHidden, setShowHidden] = useState(false);
  const [showHelp, setShowHelp] = useState(false); // «Ayuda», encima de Ajustes
  const [problems, setProblems] = useState(null); // avisos sin mirar; null = este móvil no es de Yomer (o sin conexión)
  const [showProblems, setShowProblems] = useState(false);
  // «Modelo a modelo»: el modelo abierto en la hoja ({ catId, name })
  const [openModel, setOpenModel] = useState(null);
  /* cajas que siguen en el escáner sin sumar al conteo (Yomer, 22 dic: que no se queden olvidadas). Se vuelve a leer al
     volver a la app. «Descartar escaneos» borra solo las del escáner, nunca el conteo, y se puede deshacer unos segundos */
  const [scanLeft, setScanLeft] = useState(0);
  const [scanLeftAt, setScanLeftAt] = useState(0); // cuándo se leyó la última de esas cajas
  /* flujo nuevo (Yomer, 26 dic): portada → escanear → «Registrar» → resumen. Todos los móviles desde el
     26 dic, salvo los que volvieron a la pantalla anterior: en esos `flow` es false y nada cambia. «mano» = la lista de siempre */
  const [flow] = useNewScreen();
  // en el flujo nuevo se dice siempre «registrar», y la lista de conteos es el «Historial» (Yomer, 26 dic: «guardados» y «registrado» chocaban)
  const HIST = flow ? "Historial" : "Resúmenes guardados";
  // «Contar a mano» en el flujo nuevo es siempre modelo a modelo: allí no se elige (Yomer, 26 dic). Lo elegido antes no se toca
  const listView = flow ? "modelo" : prefs.view || "lista";
  const byModel = listView === "modelo";
  const [entryQuery] = useState(() => { // cómo se llega desde el escáner: ?revisar=1 | ?mano=1
    try {
      const u = new URL(window.location.href), q = ["revisar", "mano"].find((k) => u.searchParams.has(k)) || "";
      if (q) { u.searchParams.delete(q); window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash); }
      return q;
    } catch (e) { return ""; }
  });
  const [page, setPage] = useState(entryQuery === "revisar" ? "resumen" : entryQuery === "mano" ? "mano" : "inicio");
  const [base, setBase] = useState(page); // la pantalla con la que se abrió esta página: lo que hay antes en el navegador
  const [overManual, setOverManual] = useState(entryQuery === "mano"); // el resumen se abrió desde «Contar a mano»: atrás vuelve allí
  const [askAgain, setAskAgain] = useState(false);
  const [homeSheet, setHomeSheet] = useState(false); // la ficha de una máquina, abierta sobre la portada
  const [by, setBy] = useState(entryQuery === "mano" ? "mano" : "escaner"); // cómo se cuenta: a dónde vuelve «Seguir» desde el resumen
  const [done, setDone] = useState(() => { try { return window.sessionStorage.getItem(DONE_KEY) || ""; } catch (e) { return ""; } }); // aviso de la portada al registrar: "Conteo registrado" | "Cambios registrados"
  const [scanTally, setScanTally] = useState({}); // { "cat/modelo/marca/color": n }, para «Ver escaneados» sin abrir la cámara
  const [scanOpen, setScanOpen] = useState(false);
  const [scanAsk, setScanAsk] = useState(null); // null | "confirm" | { undo: { tally, order }, n }
  const readScanLeft = async () => {
    try {
      const r = await window.storage.get("scan-demo-conteo");
      const t = r && r.value ? JSON.parse(r.value) : {};
      setScanLeft(Object.values(t || {}).reduce((a, n) => a + (Number(n) || 0), 0));
      setScanTally(t || {});
      const o = await window.storage.get("scan-demo-orden");
      const at = Object.values((o && o.value && JSON.parse(o.value)) || {}).filter(Number.isFinite);
      setScanLeftAt(at.length ? Math.max(...at) : 0);
    } catch (e) { setScanLeft(0); setScanTally({}); }
  };
  useEffect(() => {
    readScanLeft();
    /* al volver con atrás, el navegador puede enseñar esta página tal como quedó, con el conteo de antes en memoria. Si
       mientras tanto cambió (se escaneó o se registró en otra), se recarga: el siguiente toque guardaría encima lo viejo */
    const rawNow = async () => { try { return JSON.stringify(await Promise.all([STORAGE_KEY, HISTORY_KEY].map((k) => window.storage.get(k)))); } catch (e) { return ""; } };
    let rawLeft = null;
    const gone = () => { rawNow().then((r) => { rawLeft = r; }); };
    const back = (e) => { if (e.persisted && rawLeft !== null) rawNow().then((r) => { if (r !== rawLeft) window.location.reload(); }); };
    window.addEventListener("pagehide", gone);
    window.addEventListener("pageshow", back);
    const again = (e) => {
      if (document.visibilityState !== "visible") return;
      readScanLeft();
      if (e && e.persisted) setPage((p) => (p === "resumen" ? "inicio" : p)); // atrás desde el escáner
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("pageshow", again);
    return () => { document.removeEventListener("visibilitychange", again); window.removeEventListener("pageshow", again); window.removeEventListener("pagehide", gone); window.removeEventListener("pageshow", back); };
  }, []);
  useEffect(() => { if (!scanAsk || !scanAsk.undo) return; const t = setTimeout(() => setScanAsk(null), 8000); return () => clearTimeout(t); }, [scanAsk]);
  const discardScans = async () => {
    try {
      const [t, o] = await Promise.all([window.storage.get("scan-demo-conteo"), window.storage.get("scan-demo-orden")]);
      await window.storage.set("scan-demo-conteo", "{}");
      await window.storage.set("scan-demo-orden", "{}");
      setScanAsk({ undo: { tally: (t && t.value) || "{}", order: (o && o.value) || "{}" }, n: scanLeft });
      setScanLeft(0);
    } catch (e) {}
  };
  const undoDiscardScans = async () => {
    const u = scanAsk && scanAsk.undo; if (!u) return;
    try { await window.storage.set("scan-demo-conteo", u.tally); await window.storage.set("scan-demo-orden", u.order); } catch (e) {}
    setScanAsk(null); readScanLeft();
  };
  // pantalla de inicio (1,3 s); no se muestra si el móvil pide reducir el movimiento
  const [splash, setSplash] = useState(() => {
    // solo al arrancar en frío: al volver del escáner (u otra recarga en la misma sesión) no se repite
    try {
      if (window.sessionStorage && window.sessionStorage.getItem("st-splash")) return false;
      if (window.sessionStorage) window.sessionStorage.setItem("st-splash", "1");
    } catch (e) {}
    try { return !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; }
  });
  const dismissedRef = useRef("");
  const forceOfferRef = useRef(false);
  const undoTimer = useRef(null);
  // al abrir o cerrar la hoja de un modelo no queda un «Deshacer» pendiente de lo de dentro
  useEffect(() => { setUndo(null); }, [openModel]);
  const historyRef = useRef([]);
  const nickRef = useRef("");
  const deviceRef = useRef("");
  const [canRegister, setCanRegister] = useState(false);
  const claimRef = useRef(false);
  /* llamada a Sheets con la llave de este teléfono (y, una vez, «recoge mis conteos antiguos») */
  const sheets = (payload) => sheetsCall({ ...payload, device: deviceRef.current || undefined, ...(claimRef.current ? { claim: true } : {}) });
  const ensureDevice = () => {
    if (deviceRef.current) return;
    deviceRef.current = newDeviceId();
    (async () => { try { if (window.storage) await window.storage.set(DEVICE_KEY, deviceRef.current); } catch (e) {} })();
  };
  const syncingRef = useRef(false);
  const syncAgainRef = useRef(false);
  const headerRef = useRef(null);
  const scrollRef = useRef(null);
  const usageRef = useRef(blankUsage());
  const openPingRef = useRef(false);
  const runRef = useRef({ dir: 0, start: 0, top: 0, timer: null });
  const jumpAtRef = useRef(0);
  const liveRef = useRef({}); // lo que se ve ahora, para el aviso «se fue sin guardar»
  const leftAtEditsRef = useRef(0);
  const errorsSentRef = useRef(0);

  useEffect(() => {
    (async () => {
      try {
        if (typeof window !== "undefined" && window.storage) {
          const res = await window.storage.get(STORAGE_KEY);
          if (res && res.value) {
            const p = JSON.parse(res.value);
            if (typeof p.entry === "string") entryIdRef.current = p.entry;
            setCounts(buildCounts(p.counts || {}));
            setExtras(Array.isArray(p.extras) ? p.extras : []);
            const rv = p.reviewed && typeof p.reviewed === "object" ? p.reviewed : {};
            setReviewed(rv);
            setCollapsed(rv);
            if (p.zone === "fuera" || p.zone === "dentro") setZone(p.zone);
            if (p.other && typeof p.other === "object") {
              setParked({
                counts: buildCounts(p.other.counts || {}),
                extras: Array.isArray(p.other.extras) ? p.other.extras : [],
                reviewed: p.other.reviewed && typeof p.other.reviewed === "object" ? p.other.reviewed : {},
              });
            }
            if (p.boxes && typeof p.boxes === "object") { boxesRef.current = p.boxes; setBoxes(p.boxes); }
            if (p.savedAt) setSavedAt(p.savedAt);
          }
          const h = await window.storage.get(HISTORY_KEY);
          if (h && h.value) {
            const arr = JSON.parse(h.value);
            if (Array.isArray(arr)) {
              const norm = arr.map((x) => ({ ...x, id: String(x.id) }));
              historyRef.current = norm;
              setHistory(norm);
            }
          }
          const pr = await window.storage.get(PREFS_KEY);
          if (pr && pr.value) {
            const v = JSON.parse(pr.value);
            setPrefs({ zones: v.zones !== false, hidden: v.hidden && typeof v.hidden === "object" ? v.hidden : {}, view: v.view === "modelo" ? "modelo" : "lista" });
          }
          const u = await window.storage.get(USAGE_KEY);
          if (u && u.value) usageRef.current = { ...blankUsage(), ...JSON.parse(u.value) };
          const seen = await window.storage.get(OFFER_KEY);
          if (seen && seen.value) dismissedRef.current = String(seen.value);
          const n = await window.storage.get(NICK_KEY);
          const savedNick = n && n.value ? String(n.value) : "";
          nickRef.current = savedNick;
          setNick(savedNick);
          const d = await window.storage.get(DEVICE_KEY);
          if (d && d.value) deviceRef.current = String(d.value);
          const c = await window.storage.get(CLAIM_KEY);
          claimRef.current = !!(c && c.value === "1");
          // teléfono que ya usaba la app con nombre: recibe su id y recoge los conteos que guardó con ese nombre
          if (savedNick && !deviceRef.current) {
            ensureDevice();
            claimRef.current = true;
            await window.storage.set(CLAIM_KEY, "1");
          }
          // los demás reciben su id ya al abrir (sin nombre no se sube ningún conteo, solo avisos de uso)
          ensureDevice();
        }
      } catch (e) {} finally { setLoading(false); }
      // acceso al escáner «Registrar modelo»
      try {
        const r = await window.storage.get(REGISTRAR_KEY);
        let ok = !!(r && r.value === "1");
        const q = new URLSearchParams(window.location.search).get("registrar");
        if (!ok && q && (await shortHash("registrar:" + q)) === REGISTRAR_LINK) {
          ok = true;
          await window.storage.set(REGISTRAR_KEY, "1");
        }
        if (q) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.hash);
        if (!ok && deviceRef.current) ok = REGISTRAR_DEVICES.includes(await shortHash(deviceRef.current));
        if (ok) {
          setCanRegister(true);
          // precarga el escáner (html, js, css) para que abra al instante
          setTimeout(async () => {
            try {
              const html = await (await fetch("./demo/")).text();
              const urls = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => new URL(m[1], new URL("./demo/", window.location.href)).href);
              urls.forEach((u) => { const l = document.createElement("link"); l.rel = "prefetch"; l.href = u; document.head.appendChild(l); });
            } catch (e) {}
          }, 2500);
        }
      } catch (e) {}
    })();
  }, []);

  /* sección activa en los accesos rápidos + total compacto al bajar */
  useEffect(() => {
    if (loading) return;
    const onScroll = () => {
      const hb = headerRef.current ? headerRef.current.getBoundingClientRect().bottom : 0;
      setScrolled(hb < 0);
      let cur = "original";
      for (const id of ["original", "vertuo", "otros"]) {
        const el = document.getElementById(`sec-${id}`);
        if (el && el.getBoundingClientRect().top < 140) cur = id;
      }
      const sc = scrollRef.current;
      if (sc && sc.scrollTop > 0 && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) cur = "otros";
      setActiveSec(cur);
      // hasta dónde baja (0-100 %), en pasos de 10 para no escribir en cada píxel
      if (sc && sc.scrollHeight > sc.clientHeight) {
        const pct = Math.min(100, Math.round(((sc.scrollTop + sc.clientHeight) / sc.scrollHeight) * 10) * 10);
        if (pct > (usageRef.current.maxScroll || 0)) track("maxScroll", pct);
      }
      // tramos de scroll: una subida de más de media pantalla suele ser buscar un modelo que ya pasó
      if (sc && sc.clientHeight) {
        const r = runRef.current, top = sc.scrollTop;
        const dir = top > r.top ? 1 : top < r.top ? -1 : 0;
        if (dir && r.dir && dir !== r.dir) endRun(sc);
        if (dir && dir !== r.dir) { r.dir = dir; r.start = r.top; }
        r.top = top;
        clearTimeout(r.timer);
        r.timer = setTimeout(() => endRun(sc), 700);
      }
    };
    const endRun = (sc) => {
      const r = runRef.current;
      if (!r.dir) return;
      const dist = Math.abs(r.top - r.start) / sc.clientHeight;
      // las subidas que hace la propia app (accesos rápidos) no cuentan
      const auto = Date.now() - jumpAtRef.current < 1500;
      if (dist >= 0.2) track("scrollRun", { up: r.dir < 0 && dist >= 0.5 && !auto, screens: dist });
      r.dir = 0; r.start = r.top;
    };
    // toques en la lista que no hacen nada (¿se esperaba que algo fuera un botón?)
    const onTap = (e) => {
      const t = e.target;
      if (!t || !t.closest || t.closest("button, a, input, textarea, select, label, [role=button], [role=dialog]")) return;
      const card = t.closest('[id^="card-"]');
      track("dead", card ? card.id.slice(5) : "fuera");
    };
    onScroll();
    // la lista tiene su propio scroll (ver .app-shell): así Safari no encoge su barra
    // al bajar y la barra inferior no se queda flotando en mitad de la pantalla
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("click", onTap);
    return () => { el.removeEventListener("scroll", onScroll); el.removeEventListener("click", onTap); clearTimeout(runRef.current.timer); };
  }, [loading, flow && page]);

  /* segundos en cada sección (original / vertuo / otros) mientras la pantalla está visible */
  const secRef = useRef({ sec: "original", t: Date.now() });
  useEffect(() => {
    if (loading) return;
    // al volver a la app no se cuenta el rato que estuvo en segundo plano
    const flush = (count = true) => {
      const { sec, t } = secRef.current;
      const s = (Date.now() - t) / 1000;
      // un solo tramo de más de 10 min es el móvil olvidado encima de la mesa: no cuenta
      if (count && s >= 1 && s < 600) track("secs", { sec, s });
      secRef.current = { sec: activeSec, t: Date.now() };
    };
    flush(document.visibilityState === "visible");
    const onVis = () => flush(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [activeSec, loading]);

  const persist = (nextCounts, nextExtras, nextReviewed = reviewed, nextZone = zone, nextParked = parked, nextBoxes = boxesRef.current) => {
    // en todos los cambios pasa por aquí: los colores nunca suman más que las máquinas de su zona
    const fitted = fitZones(nextBoxes, { [nextZone]: nextCounts, [nextZone === "dentro" ? "fuera" : "dentro"]: nextParked && nextParked.counts });
    boxesRef.current = fitted;
    setBoxes(fitted);
    setCounts(nextCounts);
    setExtras(nextExtras);
    setReviewed(nextReviewed);
    setZone(nextZone);
    setParked(nextParked);
    const stamp = new Date().toISOString();
    setSavedAt(stamp);
    (async () => {
      try {
        if (typeof window !== "undefined" && window.storage) {
          await window.storage.set(STORAGE_KEY, JSON.stringify({ counts: nextCounts, extras: nextExtras, reviewed: nextReviewed, savedAt: stamp, zone: nextZone, other: nextParked, entry: entryIdRef.current, ...(Object.keys(fitted).length ? { boxes: fitted } : {}) }));
        }
      } catch (e) {}
    })();
  };

  /* apunta cómo se está usando el conteo actual (se adjunta al guardarlo) */
  const track = (field, value) => {
    const u = { ...usageRef.current };
    if (field === "loadedFrom") u.loadedFrom = value;
    else if (field === "path") {
      // orden en que se tocan los modelos por primera vez ("original/Pop", "otros"…)
      const path = Array.isArray(u.path) ? u.path : [];
      if (!path.includes(value) && path.length < PATH_MAX) u.path = [...path, value];
    } else if (field === "secs") u.secs = { ...(u.secs || {}), [value.sec]: Math.round(((u.secs || {})[value.sec] || 0) + value.s) };
    else if (field === "maxScroll") { if (value > (u.maxScroll || 0)) u.maxScroll = value; else return; }
    else if (field === "touch") {
      // tiempo desde el cambio anterior = lo que costó encontrar y contar este modelo
      const now = Date.now();
      const gap = u.lastAt ? (now - u.lastAt) / 1000 : null;
      const m = { ...(u.mod || {}) };
      const cur = { s: 0, n: 0, minus: 0, ...(m[value.m] || {}) };
      if (gap != null && gap < PAUSE_S) cur.s = Math.round((cur.s + gap) * 10) / 10;
      else if (gap != null && gap < 30 * 60) {
        u.pauses = (u.pauses || 0) + 1;
        const stuck = Array.isArray(u.stuck) ? u.stuck : [];
        if (stuck.length < STUCK_MAX) u.stuck = [...stuck, { from: u.lastM, to: value.m, s: Math.round(gap) }];
      }
      cur.n += 1;
      if (value.minus) cur.minus += 1;
      m[value.m] = cur;
      u.mod = m; u.lastAt = now; u.lastM = value.m;
      // `row` solo viene en los toques en «+»; bajar o escribir un número corta la racha
      if (value.row) addTap(u, value.row, now); else u.run = null;
    } else if (field === "scrollRun") {
      u.screens = Math.round(((u.screens || 0) + value.screens) * 10) / 10;
      if (value.up) u.ups = (u.ups || 0) + 1;
    } else if (field === "dead") {
      u.dead = (u.dead || 0) + 1;
      const d = { ...(u.deadAt || {}) };
      if (d[value] || Object.keys(d).length < DEAD_KEYS_MAX) d[value] = (d[value] || 0) + 1;
      u.deadAt = d;
    }
    else u[field] = (Number(u[field]) || 0) + 1;
    if (field === "undos") u.run = null;
    if (!u.startedAt && (field === "edits" || field === "loadedFrom")) u.startedAt = new Date().toISOString();
    usageRef.current = u;
    (async () => {
      try { if (window.storage) await window.storage.set(USAGE_KEY, JSON.stringify(u)); } catch (e) {}
    })();
  };
  const resetUsage = () => {
    usageRef.current = blankUsage();
    (async () => {
      try { if (window.storage) await window.storage.set(USAGE_KEY, JSON.stringify(usageRef.current)); } catch (e) {}
    })();
  };

  const persistHistory = (next) => {
    historyRef.current = next;
    setHistory(next);
    (async () => {
      try {
        if (typeof window !== "undefined" && window.storage) await window.storage.set(HISTORY_KEY, JSON.stringify(next));
      } catch (e) {}
    })();
  };

  /* sube a Google Sheets lo pendiente del apodo actual y trae sus conteos */
  const syncNow = async () => {
    const forNick = nickRef.current;
    if (!SHEETS_URL || !forNick) return;
    if (syncingRef.current) { syncAgainRef.current = true; return; }
    syncingRef.current = true;
    setSyncState("syncing");
    const key = nickKey(forNick);
    try {
      const pending = historyRef.current.filter((h) => nickKey(h.nick) === key && !h.synced);
      for (const h of pending) {
        if (h.deleted) await sheets({ action: "delete", nick: forNick, id: h.id });
        else await sheets({ action: "save", nick: forNick, entry: { ...h, synced: undefined, boxes: undefined, lines: linesOf(h.counts, h.extras) } });
        // si mientras tanto cambió, se queda pendiente para la próxima vuelta
        persistHistory(historyRef.current.flatMap((x) => (x === h ? (h.deleted ? [] : [{ ...h, synced: true }]) : [x])));
      }
      const { entries, claimed } = await sheets({ action: "list", nick: forNick });
      // los conteos antiguos ya son de este teléfono: no se vuelve a pedir
      if (claimRef.current && claimed) {
        claimRef.current = false;
        try { if (window.storage) await window.storage.set(CLAIM_KEY, ""); } catch (e) {}
      }
      if (nickKey(nickRef.current) === key) {
        const cur = historyRef.current;
        const mine = (h) => nickKey(h.nick) === key;
        const localPending = cur.filter((h) => mine(h) && !h.synced);
        const pendingIds = new Set(localPending.map((h) => h.id));
        const localBoxes = new Map(cur.filter((h) => h.boxes).map((h) => [h.id, h.boxes])); // los colores no están en la hoja
        const remote = (entries || [])
          .map((e) => ({ ...e, id: String(e.id), synced: true, ...(localBoxes.has(String(e.id)) ? { boxes: localBoxes.get(String(e.id)) } : {}) }))
          .filter((e) => !pendingIds.has(e.id));
        const rest = cur.filter((h) => !mine(h));
        // los conteos de este teléfono vuelven todos (también los de un nombre anterior): sin repetir ninguno
        const seen = new Set();
        const merged = [...remote, ...localPending, ...rest].filter((h) => (seen.has(h.id) ? false : (seen.add(h.id), true)));
        persistHistory(merged.sort((a, b) => String(b.at).localeCompare(String(a.at))));
      }
      setSyncState("ok");
    } catch (e) {
      setSyncState("error");
    } finally {
      syncingRef.current = false;
      if (syncAgainRef.current) { syncAgainRef.current = false; syncNow(); }
    }
  };

  /* una señal por apertura de la app ("¿la abre aunque no guarde?"); si falla, se pierde */
  useEffect(() => {
    if (loading || !SHEETS_URL || openPingRef.current) return;
    openPingRef.current = true;
    sheets({ action: "event", nick: nickRef.current, event: { type: "open", at: new Date().toISOString(), named: !!nickRef.current, ...deviceInfo() } }).catch(() => {});
  }, [loading]);

  /* se va de la app con cambios sin guardar: así se ven los conteos que se quedan a medias
     (hoy solo llegan los guardados). Uno por cada tanda de cambios nuevos. Y los fallos de la app, hasta 3 por apertura. */
  useEffect(() => {
    if (loading || !SHEETS_URL) return;
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      const u = usageRef.current;
      if (!u.edits || u.edits === leftAtEditsRef.current) return;
      leftAtEditsRef.current = u.edits;
      const live = liveRef.current;
      sheets({ action: "event", nick: nickRef.current, keepalive: true, event: {
        type: "leave", at: new Date().toISOString(), named: !!nickRef.current,
        minutes: u.startedAt ? Math.round((Date.now() - new Date(u.startedAt)) / 6000) / 10 : null,
        edits: u.edits, undos: u.undos || 0, last: u.lastM, pauses: u.pauses || 0, ups: u.ups || 0, dead: u.dead || 0,
        maxScroll: u.maxScroll || 0, summaryOpens: u.summaryOpens || 0, ...live, app: APP_VERSION,
      } }).catch(() => {});
    };
    const onError = (e) => {
      if (errorsSentRef.current >= 3) return;
      errorsSentRef.current += 1;
      const err = e && (e.error || e.reason);
      const msg = String((err && (err.stack || err.message)) || (e && e.message) || err || "error").slice(0, 500);
      sheets({ action: "event", nick: nickRef.current, event: { type: "error", at: new Date().toISOString(), msg, app: APP_VERSION } }).catch(() => {});
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onError);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onError);
    };
  }, [loading]);

  useEffect(() => {
    if (loading) return;
    syncNow();
    const onOnline = () => syncNow();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [loading]);

  /* el nombre se pide solo la primera vez que se guarda o se envía un conteo */
  const pendingRef = useRef(null);
  const skippedNameRef = useRef(false);
  const withName = (fn) => (e) => {
    if (nickRef.current || skippedNameRef.current) return fn(e);
    if (e && e.preventDefault) e.preventDefault();
    pendingRef.current = fn;
    setNickDraft("");
    setShowNick(true);
  };
  const applyNick = async () => {
    const n = nickDraft.trim().slice(0, 30);
    if (n.length < 2) return;
    // la clave del escáner escrita como nombre lo activa en este móvil (sirve en la app instalada, donde
    // iOS no abre el enlace ?registrar=) y el nombre no cambia
    if (/^[0-9a-f]{10}$/i.test(n)) {
      try {
        if ((await shortHash("registrar:" + n.toLowerCase())) === REGISTRAR_LINK) {
          await window.storage.set(REGISTRAR_KEY, "1");
          setCanRegister(true);
          setNickDraft(nickRef.current || "");
          setShowNick(false);
          return;
        }
      } catch (e) {}
    }
    const first = !nickRef.current;
    ensureDevice();
    nickRef.current = n;
    setNick(n);
    (async () => {
      try { if (window.storage) await window.storage.set(NICK_KEY, n); } catch (e) {}
    })();
    // al cambiar de apodo se ofrece cargar el último conteo de ese apodo
    if (!first && nickKey(n) !== nickKey(nick)) forceOfferRef.current = true;
    // los conteos guardados antes de tener apodo pasan a ser de este apodo
    if (first) persistHistory(historyRef.current.map((h) => (h.nick ? h : { ...h, nick: n, synced: false })));
    setOpenEntry(null);
    setShowNick(false);
    syncNow();
    // seguir con lo que se estaba haciendo (guardar, WhatsApp, copiar, imagen) en el mismo toque
    const next = pendingRef.current;
    pendingRef.current = null;
    if (next) next();
  };

  /* guarda el estado anterior para poder deshacer el último cambio */
  const remember = (label, createdId = null) => {
    setUndo({ label, createdId, snap: { counts, extras, reviewed, history, collapsed, zone, parked, boxes: boxesRef.current, entryId: entryIdRef.current } });
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), 3000);
  };
  const doUndo = () => {
    if (!undo) return;
    track("undos");
    const { snap } = undo;
    if (undo.scans) {
      const { tally, order } = undo.scans;
      (async () => { try { await window.storage.set("scan-demo-conteo", tally); await window.storage.set("scan-demo-orden", order); } catch (e) {} readScanLeft(); })();
    }
    if (undo.usage) { usageRef.current = undo.usage; (async () => { try { await window.storage.set(USAGE_KEY, JSON.stringify(undo.usage)); } catch (e) {} })(); }
    entryIdRef.current = snap.entryId;
    persist(snap.counts, snap.extras, snap.reviewed, snap.zone, snap.parked, snap.boxes);
    if (snap.history !== history) {
      // lo que cambió vuelve a subirse; lo creado por la acción deshecha se borra también en la hoja
      const cur = historyRef.current;
      const curById = new Map(cur.map((h) => [h.id, h]));
      const snapIds = new Set(snap.history.map((h) => h.id));
      const restored = snap.history.map((h) => (curById.get(h.id) === h ? h : { ...h, synced: false }));
      const extra = cur.flatMap((h) => {
        if (snapIds.has(h.id)) return [];
        if (h.id !== undo.createdId) return [h];
        return h.synced ? [{ ...h, deleted: true, synced: false }] : [];
      });
      persistHistory([...restored, ...extra]);
      syncNow();
    }
    setCollapsed(snap.collapsed);
    setUndo(null);
    if (undoTimer.current) clearTimeout(undoTimer.current);
  };

  const brandLabel = (bId) => BRANDS.find((b) => b.id === bId).label;
  const counterLabel = (mName, bId, k) => `${mName} · ${brandLabel(bId)}${k ? ` ${k}` : ""}`;

  const setCount = (catId, mName, bId, k, value, tapPlus) => {
    const v = Math.max(0, Math.floor(Number(value) || 0));
    if ((counts[catId][mName][bId][k] || 0) === v) return;
    remember(`${counterLabel(mName, bId, k)}: ${v}`);
    track("edits"); track("path", `${catId}/${mName}`);
    track("touch", { m: `${catId}/${mName}`, minus: v < (counts[catId][mName][bId][k] || 0),
      row: tapPlus ? `${catId}/${mName}/${bId}/${k}` : null });
    const next = JSON.parse(JSON.stringify(counts));
    next[catId][mName][bId][k] = v;
    persist(next, extras);
  };

  const bump = (catId, mName, bId, k, delta) => {
    const cur = counts[catId][mName][bId][k] || 0;
    if (cur + delta < 0) return;
    setCount(catId, mName, bId, k, cur + delta, delta > 0);
    buzz();
  };

  const bumpExtra = (name, delta) => {
    const cur = extras.find((e) => e.name === name);
    if (!cur || cur.qty + delta < 0) return;
    remember(`${name}: ${cur.qty + delta}`);
    track("edits"); track("path", "otros"); track("touch", { m: "otros", minus: delta < 0, row: delta > 0 ? `otros/${name}` : null });
    const next = extras.map((e) => (e.name === name ? { ...e, qty: e.qty + delta } : e));
    persist(counts, next);
    buzz();
  };
  const setExtraQty = (name, value) => {
    const v = Math.max(0, Math.floor(Number(value) || 0));
    const cur = extras.find((e) => e.name === name);
    if (!cur || cur.qty === v) return;
    remember(`${name}: ${v}`);
    track("edits"); track("path", "otros"); track("touch", { m: "otros", minus: v < cur.qty });
    persist(counts, extras.map((e) => (e.name === name ? { ...e, qty: v } : e)));
  };
  const addExtra = () => {
    const name = newName.trim();
    if (name && !extras.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
      track("edits"); track("path", "otros"); track("touch", { m: "otros", minus: false });
      persist(counts, [...extras, { name, qty: 0 }]);
    }
    setNewName(""); setAddingExtra(false);
  };
  const removeExtra = (name) => {
    remember(`"${name}" quitado`);
    const pk = parked ? { ...parked, extras: parked.extras.filter((e) => e.name !== name || e.qty) } : parked;
    persist(counts, extras.filter((e) => e.name !== name), reviewed, zone, pk);
    setRemoveExtraName(null);
  };

  const toggleReviewed = (catId, mName) => {
    const key = reviewKey(catId, mName);
    const on = !reviewed[key];
    const next = { ...reviewed };
    if (on) next[key] = true; else delete next[key];
    persist(counts, extras, next);
    const order = shownModels.map((x) => x.key);
    const nextKey = on ? order.slice(order.indexOf(key) + 1).find((k) => !next[k]) : null;
    setCollapsed((c) => ({ ...c, [key]: on, ...(nextKey ? { [nextKey]: false } : {}) }));
    if (nextKey) {
      // lista guiada: al marcar uno, la pantalla baja al siguiente sin revisar
      setTimeout(() => {
        const el = document.getElementById(`card-${nextKey}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    }
    buzz();
  };
  const toggleCollapsed = (catId, mName) => {
    const key = reviewKey(catId, mName);
    setCollapsed((c) => ({ ...c, [key]: !c[key] }));
  };

  /* cambiar de zona: lo de la zona actual se aparca y se trae la otra (con sus revisados).
     Los productos de «Otros» se comparten de nombre entre las dos zonas. */
  const switchZone = (z) => {
    if (z === zone) return;
    const tgt = parked || emptyZone();
    const has = (list) => new Set(list.map((e) => e.name.toLowerCase()));
    const inTgt = has(tgt.extras), inCur = has(extras);
    const tExtras = [...tgt.extras, ...extras.filter((e) => !inTgt.has(e.name.toLowerCase())).map((e) => ({ name: e.name, qty: 0 }))];
    const cExtras = [...extras, ...tgt.extras.filter((e) => !inCur.has(e.name.toLowerCase())).map((e) => ({ name: e.name, qty: 0 }))];
    const rv = tgt.reviewed || {};
    persist(buildCounts(tgt.counts), tExtras, rv, z, { counts, extras: cExtras, reviewed });
    setCollapsed(rv);
    setUndo(null); setEditing(null);
    track("zoneSwitches");
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    buzz();
  };

  /* ajustes del teléfono */
  const savePrefs = (next) => {
    setPrefs(next);
    (async () => {
      try { if (window.storage) await window.storage.set(PREFS_KEY, JSON.stringify(next)); } catch (e) {}
    })();
  };
  /* «Cuento todo junto»: lo que hubiera en la otra zona se suma aquí y todo queda en una sola lista */
  const setZonesOn = (on) => {
    if (!on && (zone !== "fuera" || parked)) {
      const o = parked || emptyZone();
      const oHas = CATEGORIES.some((c) => catTotalIn(o.counts, c) > 0) || o.extras.some((e) => e.qty > 0);
      const rv = oHas ? Object.fromEntries(Object.keys(reviewed).filter((k) => o.reviewed && o.reviewed[k]).map((k) => [k, true])) : reviewed;
      persist(addCounts(counts, o.counts), mergeExtras(extras, o.extras), rv, "fuera", null, { fuera: allBoxes(boxesRef.current) });
      setCollapsed(rv);
      setUndo(null);
    }
    savePrefs({ ...prefs, zones: on });
  };
  const toggleHidden = (key) => {
    const hidden = { ...prefs.hidden };
    const next = !isHiddenIn(hidden, key);
    // si coincide con el valor por defecto no se guarda; si no, queda la elección a mano (también false)
    if (next === DEFAULT_HIDDEN.includes(key)) delete hidden[key]; else hidden[key] = next;
    savePrefs({ ...prefs, hidden });
  };

  const makeUsage = (via, at) => {
    const u = usageRef.current;
    const models = CATEGORIES.reduce((n, c) => n + c.models.length, 0);
    return {
      v: USAGE_V,
      via: [via], // guardar | whatsapp | copiar | imagen | reinicio (en orden)
      startedAt: u.startedAt,
      minutes: u.startedAt ? Math.round((new Date(at) - new Date(u.startedAt)) / 6000) / 10 : null,
      edits: u.edits, typed: u.typed, undos: u.undos,
      summaryOpens: u.summaryOpens, historyOpens: u.historyOpens,
      loadedFrom: u.loadedFrom,
      path: u.path || [], secs: u.secs || {}, jumps: u.jumps || 0, maxScroll: u.maxScroll || 0,
      mod: u.mod || {}, pauses: u.pauses || 0, stuck: u.stuck || [], ups: u.ups || 0, screens: u.screens || 0,
      dead: u.dead || 0, deadAt: u.deadAt || {}, sheetOpens: u.sheetOpens || 0,
      scanned: u.scanned || 0, scannedTimes: u.scannedTimes || 0,
      plus: u.plus || 0, gaps: u.gaps || [], runs: u.runs || [],
      reviewed: reviewedCount, models,
      hideZeros: hideZeros === true,
      extrasNames: allExtras.filter((e) => e.qty > 0).length,
      zoneSwitches: u.zoneSwitches || 0,
      zonesOff: !zonesOn,
      hiddenModels: hiddenCount,
      view: listView,
      zones: ZONES.map(([z]) => z).filter((z) => zoneSum(z) + zoneOf(z).extras.reduce((s, e) => s + (e.qty || 0), 0) > 0),
      ...deviceInfo(),
    };
  };
  /* junta lo de un conteo que se actualiza (guardado de nuevo en menos de 15 min) */
  const mergeUsage = (old, fresh) => {
    if (!old) return fresh;
    const sum = (k) => (Number(old[k]) || 0) + (Number(fresh[k]) || 0);
    const startedAt = [old.startedAt, fresh.startedAt].filter(Boolean).sort()[0] || null;
    return {
      ...fresh, startedAt,
      via: [...(old.via || []), ...fresh.via].slice(-10),
      edits: sum("edits"), typed: sum("typed"), undos: sum("undos"),
      summaryOpens: sum("summaryOpens"), historyOpens: sum("historyOpens"),
      loadedFrom: old.loadedFrom || fresh.loadedFrom,
      path: [...(old.path || []), ...(fresh.path || []).filter((x) => !(old.path || []).includes(x))].slice(0, PATH_MAX),
      secs: Object.fromEntries([...new Set([...Object.keys(old.secs || {}), ...Object.keys(fresh.secs || {})])]
        .map((k) => [k, ((old.secs || {})[k] || 0) + ((fresh.secs || {})[k] || 0)])),
      jumps: sum("jumps"), zoneSwitches: sum("zoneSwitches"), maxScroll: Math.max(old.maxScroll || 0, fresh.maxScroll || 0),
      mod: mergeMod(old.mod, fresh.mod), pauses: sum("pauses"), stuck: [...(old.stuck || []), ...(fresh.stuck || [])].slice(0, STUCK_MAX),
      ups: sum("ups"), screens: Math.round(sum("screens") * 10) / 10, dead: sum("dead"),
      deadAt: sumMap(old.deadAt, fresh.deadAt),
      sheetOpens: sum("sheetOpens"), scanned: sum("scanned"), scannedTimes: sum("scannedTimes"),
      plus: sum("plus"), gaps: (fresh.gaps || []).map((n, i) => n + (Number((old.gaps || [])[i]) || 0)),
      runs: [...(old.runs || []), ...(fresh.runs || [])].slice(0, RUNS_MAX),
      minutes: startedAt ? Math.round((Date.now() - new Date(startedAt)) / 6000) / 10 : null,
    };
  };

  const makeHistoryEntry = () => ({
    id: String(Date.now()),
    at: new Date().toISOString(),
    nick: nickRef.current || "",
    synced: false,
    counts: allCounts,
    extras: allExtras,
    total: grandTotal,
    cats: Object.fromEntries(CATEGORIES.map((c) => [c.id, catTotalIn(allCounts, c)])),
    extrasTotal,
    zones: Object.fromEntries(ZONES.map(([z]) => [z, { counts: zoneOf(z).counts, extras: zoneOf(z).extras }])),
    zoneTotals: Object.fromEntries(ZONES.map(([z]) => [z, zoneSum(z)])),
    ...(Object.keys(boxes).length ? { boxes } : {}),
  });
  const withUsage = (entry, via) => ({ ...entry, usage: makeUsage(via, entry.at) });
  const markSeen = (id) => {
    dismissedRef.current = String(id || "");
    (async () => {
      try { if (window.storage) await window.storage.set(OFFER_KEY, dismissedRef.current); } catch (e) {}
    })();
  };

  /* pone en el contador un conteo guardado (se puede deshacer) */
  const loadEntry = (entry) => {
    remember(`Cargado el conteo de las ${fmtTime(entry.at)}`);
    const exOf = (x) => (x || []).map((e) => ({ name: e.name, qty: Number(e.qty) || 0 }));
    const zf = entry.zones && entry.zones.fuera, zd = entry.zones && entry.zones.dentro;
    entryIdRef.current = dayKey(entry.at) === todayKey ? entry.id : "";
    if (zf) persist(buildCounts(zf.counts || {}), exOf(zf.extras), {}, "fuera", zd ? { counts: buildCounts(zd.counts || {}), extras: exOf(zd.extras), reviewed: {} } : null, entry.boxes || {});
    else persist(buildCounts(entry.counts || {}), exOf(entry.extras), {}, "fuera", null, { fuera: allBoxes(entry.boxes) });
    setCollapsed({});
    markSeen(entry.id);
    track("loadedFrom", entry.id);
  };

  const MERGE_MS = 15 * 60 * 1000;
  const sameLines = (a, b) => JSON.stringify(linesOf(a.counts, a.extras)) === JSON.stringify(linesOf(b.counts, b.extras));
  /* lo del contador es exactamente ese conteo guardado (también lo que hay en cada zona, si se separan) */
  const matches = (h) => sameLines(h, { counts: allCounts, extras: allExtras })
    && (!zonesOn || !h.zones || ZONES.every(([z]) => sameLines(h.zones[z] || {}, zoneOf(z))))
    // cambiar solo el color de una Pixie también es un cambio por registrar; sin el flujo nuevo el color no se ve
    && (!flow || (zonesOn ? ZONES.every(([z]) => sameBoxes(h.boxes && h.boxes[z], boxes[z])) : sameBoxes(allBoxes(h.boxes), allBoxes(boxes))));
  /* añade el conteo al historial: si no cambió nada no duplica, y si es una corrección del que ya se guardó hoy
     (sin reiniciar entre medias) lo actualiza en vez de crear otro.
     Devuelve el id del conteo nuevo (null si no se creó ninguno). */
  const recordHistory = (via = "guardar") => {
    const key = nickKey(nickRef.current);
    const mine = historyRef.current.filter((h) => !h.deleted && nickKey(h.nick) === key);
    const last = mine.reduce((m, h) => (!m || String(h.at) > String(m.at) ? h : m), null);
    // el mismo stock que otro día sigue siendo el conteo de hoy: se guarda (salvo al reiniciar, que solo archiva lo no guardado)
    const same = last && (via === "reinicio" || dayKey(last.at) === dayKey(Date.now())) && matches(last);
    if (same) {
      // mismo conteo (p. ej. Guardar y luego WhatsApp): solo se apunta cómo se envió
      if (last.usage) {
        const usage = { ...last.usage, via: [...(last.usage.via || []), via].slice(-10) };
        persistHistory(historyRef.current.map((h) => (h === last ? { ...h, usage, synced: false } : h)));
        syncNow();
      }
      markSeen(last.id);
      entryIdRef.current = last.id;
      return null;
    }
    const fresh = withUsage(makeHistoryEntry(), via);
    resetUsage();
    const corrects = last && (entryIdRef.current === undefined
      ? Date.now() - new Date(last.at).getTime() < MERGE_MS
      : entryIdRef.current === last.id && dayKey(last.at) === dayKey(Date.now()));
    if (corrects) {
      entryIdRef.current = last.id;
      persistHistory(historyRef.current.map((h) => (h === last ? { ...fresh, id: last.id, usage: mergeUsage(last.usage, fresh.usage) } : h)));
      markSeen(last.id);
      syncNow();
      return null;
    }
    persistHistory([fresh, ...historyRef.current].slice(0, HISTORY_MAX));
    markSeen(fresh.id);
    entryIdRef.current = fresh.id;
    syncNow();
    return fresh.id;
  };

  const pulseRef = useRef(false);
  const closeSummary = () => {
    setShowSummary(false);
    if (!pulseRef.current) return;
    pulseRef.current = false;
    setPulseSaved(true);
    setTimeout(() => setPulseSaved(false), 1200);
  };
  const saveToHistory = (via = "guardar") => {
    if (flow) { register(via); return; }
    remember("Guardado en Resúmenes guardados");
    const created = recordHistory(via);
    setUndo((u) => (u ? { ...u, createdId: created } : u));
    // al guardar se empieza una nueva ronda de revisión
    persist(counts, extras, {});
    setCollapsed({});
    savedAtRef.current = Date.now();
    pulseRef.current = true;
  };
  /* flujo nuevo: registrar es el único guardado, al final del resumen (Yomer, 26 dic) */
  const register = (via = "registrar") => {
    recordHistory(via);
    persist(counts, extras, {});
    setCollapsed({});
  };
  const registerAndGo = () => {
    const text = unsaved ? "Cambios registrados" : "Conteo registrado";
    register("registrar");
    openPage("inicio");
    setDone(text);
  };
  /* corregir en el resumen: cambia el contador; el conteo se guarda con el botón de abajo.
     Con zonas, se quita de donde haya, empezando por la que está abierta */
  const adjust = (r, d) => {
    const t = catalogOf(r), away = zone === "dentro" ? "fuera" : "dentro"; // Pixie: r.box = color de la caja, "" = sin color
    track("edits"); track("path", r.cat === "otros" ? "otros" : `${r.cat}/${r.model}`);
    track("touch", { m: r.cat === "otros" ? "otros" : `${r.cat}/${r.model}`, minus: d < 0, row: null });
    const boxOfZone = (z) => (boxes[z] && boxes[z][targetKey(t)]) || {};
    const bumpIn = (z) => (r.cat === "otros"
      ? { ...z, extras: z.extras.map((e) => (e.name === r.model ? { ...e, qty: Math.max(0, (e.qty || 0) + d) } : e)) }
      : { ...z, counts: addTo(z.counts, t, d) });
    const here = r.cat === "otros" ? (extras.find((e) => e.name === r.model) || {}).qty || 0 : r.box ? boxOfZone(zone)[r.box] || 0
      : (counts[t.cat][t.model][t.brand][t.color] || 0) - (r.box === "" ? boxSum(boxOfZone(zone)) : 0);
    const nextBoxes = (z) => (r.box ? { ...boxes, [z]: bumpBox(boxes[z] || {}, r, r.box, d) } : boxes);
    if (parked && (d < 0 ? here < 1 : r.cat === "otros" && !extras.some((e) => e.name === r.model))) persist(counts, extras, reviewed, zone, bumpIn(parked), nextBoxes(away));
    else { const z = bumpIn({ counts, extras }); persist(z.counts, z.extras, reviewed, zone, parked, nextBoxes(zone)); }
    buzz();
  };
  const setWay = (w) => { setBy(w); (async () => { try { await window.storage.set(FLOW_KEY, w); } catch (e) {} })(); };
  const openPage = (p, over = false) => { setOverManual(over); setDone(""); setUndo(null); setPage(p); if (p === "mano") setWay("mano"); if (p === "resumen") track("summaryOpens"); };
  const openScanner = () => nav("./demo/");
  /* «Seguir escaneando» sin registrar: lo contado vuelve a la lista del escáner, que lo recoge al abrirse. Con zonas, o si se
     añade a un conteo ya registrado hoy, se queda aquí y el escáner dice a cuántas se suma */
  const backToScanner = () => { if (base === "resumen" && window.history.length > 1) window.history.back(); else openScanner(); };
  const discardFix = () => { loadEntry(lastEntry); setUndo(null); };
  /* «Contar» en la portada. Si lo del contador ya está registrado hoy, se pregunta: contar todo otra vez sumaría encima */
  const startCount = () => { if (scanLeft === 0 && isSaved && grandTotal + extrasTotal > 0) setAskAgain(true); else openScanner(); };
  const startNew = () => {
    entryIdRef.current = "";
    markSeen(lastEntry.id);
    persist(buildCounts(), allExtras.map((e) => ({ ...e, qty: 0 })), {}, "fuera", null);
    resetUsage();
    openScanner();
  };
  /* «Cambios sin guardar · Guardar» en la cabecera: guarda sin pasar por el resumen ni tocar lo revisado */
  const saveChanges = () => {
    remember("Cambios guardados");
    const created = recordHistory("guardar");
    setUndo((u) => (u ? { ...u, createdId: created } : u));
    persist(counts, extras);
    setPulseSaved(true);
    setTimeout(() => setPulseSaved(false), 1200);
    buzz();
  };
  /* borrar del historial pide dos toques: el primero arma el botón («¿Eliminar?»), el segundo borra */
  const [confirmDel, setConfirmDel] = useState(null);
  const confirmTimer = useRef(null);
  const askOrDelete = (id, after) => {
    clearTimeout(confirmTimer.current);
    if (confirmDel !== id) {
      setConfirmDel(id);
      confirmTimer.current = setTimeout(() => setConfirmDel(null), 4000);
      buzz();
      return;
    }
    setConfirmDel(null);
    removeHistoryEntry(id);
    if (after) after();
  };
  const removeHistoryEntry = (id) => {
    remember(flow ? "Borrado del Historial" : "Borrado de Resúmenes guardados");
    // si ya estaba en la hoja, se marca para borrarlo allí también
    persistHistory(historyRef.current.flatMap((h) => (h.id !== id ? [h] : h.synced ? [{ ...h, deleted: true, synced: false }] : [])));
    syncNow();
  };

  const doReset = () => {
    remember("Conteo reiniciado");
    // el id del conteo creado se pasa a "Deshacer" para borrarlo también de la hoja
    const created = grandTotal + extrasTotal > 0 ? recordHistory("reinicio") : null;
    setUndo((u) => (u ? { ...u, createdId: created } : u));
    entryIdRef.current = "";
    // tras reiniciar no se ofrece volver a cargar lo que se acaba de cerrar
    if (!(grandTotal + extrasTotal > 0)) markSeen(lastEntry ? lastEntry.id : "");
    persist(buildCounts(), allExtras.map((e) => ({ ...e, qty: 0 })), {}, "fuera", null);
    setCollapsed({});
    setShowReset(false);
  };

  /* flujo nuevo: descartar lo contado sin registrar. No pasa al Historial: la portada enseña el último registrado, y un
     conteo a medias diría que falta stock. Si son cambios sobre el conteo de hoy, vuelve a como se registró */
  const dropLeft = async () => {
    setShowReset(false);
    if (left && left.fix) {
      loadEntry(lastEntry);
      setUndo((u) => (u ? { ...u, label: "Cambios descartados" } : u));
      return;
    }
    remember("Conteo descartado");
    const usage = usageRef.current;
    if (liveLeft && !unsaved) {
      entryIdRef.current = "";
      if (lastEntry) markSeen(lastEntry.id);
      persist(buildCounts(), allExtras.map((e) => ({ ...e, qty: 0 })), {}, "fuera", null);
      resetUsage();
      setUndo((u) => (u ? { ...u, usage } : u));
    }
    if (scanLeft > 0) {
      try {
        const [t, o] = await Promise.all([window.storage.get("scan-demo-conteo"), window.storage.get("scan-demo-orden")]);
        const scans = { tally: (t && t.value) || "{}", order: (o && o.value) || "{}" };
        await window.storage.set("scan-demo-conteo", "{}");
        await window.storage.set("scan-demo-orden", "{}");
        setUndo((u) => (u ? { ...u, scans } : u));
        setScanLeft(0);
      } catch (e) {}
    }
  };

  const brandTotal = (catId, model, bId) => {
    const keys = keysFor(model, bId);
    if (!keys) return 0;
    return keys.reduce((s, k) => s + (counts[catId][model.name][bId][k] || 0), 0);
  };
  const modelTotal = (catId, model) => modelTotalIn(counts, catId, model);
  const catTotal = (cat) => catTotalIn(counts, cat);
  /* zona activa */
  const zoneExtrasTotal = extras.reduce((s, e) => s + e.qty, 0);
  /* las dos zonas juntas: es lo que se guarda en el historial y se compara */
  const other = parked || emptyZone();
  const zoneOf = (z) => (z === zone ? { counts, extras, reviewed } : other);
  const zoneSum = (z) => CATEGORIES.reduce((s, c) => s + catTotalIn(zoneOf(z).counts, c), 0);
  const allCounts = addCounts(counts, other.counts);
  const allExtras = mergeExtras(extras, other.extras);
  const grandTotal = CATEGORIES.reduce((s, c) => s + catTotalIn(allCounts, c), 0);
  const extrasTotal = allExtras.reduce((s, e) => s + e.qty, 0);
  const zonesOn = prefs.zones !== false;
  /* lo que enseña y envía el resumen: todo junto o una zona sola */
  const bothZones = zonesOn && ZONES.every(([z]) => zoneSum(z) + zoneOf(z).extras.reduce((t, e) => t + (e.qty || 0), 0) > 0);
  const vScope = bothZones ? scope : "todo";
  const view = vScope === "todo" ? { counts: allCounts, extras: allExtras } : zoneOf(vScope);
  const vC = view.counts, vX = view.extras;
  const vCat = (cat) => catTotalIn(vC, cat);
  const vModel = (catId, model) => modelTotalIn(vC, catId, model);
  const vTotal = CATEGORIES.reduce((s, c) => s + vCat(c), 0);
  const vXTotal = vX.reduce((s, e) => s + (e.qty || 0), 0);
  /* modelos que se cuentan en este teléfono: los ocultos no salen, salvo si tienen algo contado.
     En el flujo nuevo no se oculta ninguno (Yomer, 26 dic): allí no hay dónde volver a mostrarlo. Lo elegido antes no se toca */
  const hiddenNow = flow ? NONE_HIDDEN : prefs.hidden;
  const shownModel = (catId, m) => !isHiddenIn(hiddenNow, reviewKey(catId, m.name)) || modelTotalIn(counts, catId, m) > 0;
  const shownModels = CATEGORIES.flatMap((c) => c.models.filter((m) => shownModel(c.id, m)).map((m) => ({ cat: c, m, key: reviewKey(c.id, m.name) })));
  const shownCount = shownModels.length;
  const hiddenCount = CATEGORIES.reduce((n, c) => n + c.models.filter((m) => isHiddenIn(hiddenNow, reviewKey(c.id, m.name))).length, 0);
  const reviewedCount = shownModels.filter((x) => reviewed[x.key]).length;
  liveRef.current = { reviewed: reviewedCount, models: shownModels.length, units: grandTotal + extrasTotal, view: listView, zone: zonesOn ? zone : "todo" };
  /* cada apodo ve solo sus conteos (los antiguos sin apodo se ven siempre) */
  const visibleHistory = history.filter((h) => !h.deleted && (!h.nick || nickKey(h.nick) === nickKey(nick)));
  const lastEntry = visibleHistory[0] || null;
  /* el último conteo de un día anterior: es con el que se compara (+N / −N en cada fila) */
  const dayKey = (d) => { const x = new Date(d); return x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate(); };
  const todayKey = dayKey(Date.now());
  // lo que hay en el contador ya está guardado hoy, tal cual: el botón del resumen se queda en «Conteo guardado»
  const isSaved = !!lastEntry && dayKey(lastEntry.at) === todayKey && matches(lastEntry);
  // ya se guardó hoy y después se cambió algo: hay que volver a guardar
  const unsaved = !!lastEntry && dayKey(lastEntry.at) === todayKey && !isSaved
    && (entryIdRef.current === undefined ? grandTotal + extrasTotal > 0 : entryIdRef.current === lastEntry.id);
  const prevEntry = visibleHistory.find((h) => h.counts && dayKey(h.at) < todayKey) || null;
  /* cada fila se compara con la misma zona del último conteo. Los conteos de antes de las zonas
     eran una sola lista (la zona por defecto, mostrador): se comparan solo con el mostrador. */
  const zoneIn = (entry, z) => (!entry ? null : entry.zones ? entry.zones[z] || null : z === "fuera" ? entry : null);
  const prevZone = zonesOn ? zoneIn(prevEntry, zone) : prevEntry;
  const prevDay = prevEntry ? new Date(prevEntry.at).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "";

  /* al abrir otro día: si lo que hay en el contador ya está guardado, se empieza un conteo nuevo
     en 0 (sin pulsar Reiniciar). Lo que no está guardado nunca se borra. */
  const emptiedRef = useRef(false);
  useEffect(() => {
    if (loading || autoNewRef.current) return;
    autoNewRef.current = true;
    if (!lastEntry || grandTotal + extrasTotal === 0) return;
    if (dayKey(lastEntry.at) >= todayKey) return;
    if (flow && entryIdRef.current === "") return; // conteo nuevo sin registrar que da lo mismo que el anterior
    const same = JSON.stringify(linesOf(lastEntry.counts, lastEntry.extras)) === JSON.stringify(linesOf(allCounts, allExtras));
    if (!same) return;
    emptiedRef.current = true;
    entryIdRef.current = "";
    markSeen(lastEntry.id); // no ofrecer «¿Seguir con el último conteo?» justo después
    persist(buildCounts(), allExtras.map((e) => ({ ...e, qty: 0 })), {}, "fuera", null);
    setCollapsed({});
    resetUsage();
    setFreshFrom(lastEntry);
  }, [loading, lastEntry && lastEntry.id]);

  /* mismo apodo en otro teléfono (o tras cambiar de apodo): ofrecer seguir con su último conteo */
  useEffect(() => {
    if (loading || offerLoad || showNick || !nick) return;
    if (SHEETS_URL && (syncState === "syncing" || syncState === "idle")) return; // esperar a tener lo último
    const forced = forceOfferRef.current;
    forceOfferRef.current = false;
    if (!lastEntry) return;
    const empty = grandTotal + extrasTotal === 0;
    if (flow) return; // la portada ya enseña ese último conteo
    if (forced || (empty && dismissedRef.current !== lastEntry.id)) setOfferLoad(lastEntry);
  }, [loading, nick, lastEntry && lastEntry.id, syncState, showNick]);

  /* lo contado que aún no está registrado: cajas en el escáner o, si no, lo que haya en el contador */
  const liveLeft = grandTotal + extrasTotal > 0 && !(lastEntry && matches(lastEntry) && (isSaved || entryIdRef.current !== ""));
  const left = scanLeft > 0 ? { boxes: true, n: scanLeft, at: scanLeftAt || null } : liveLeft ? { boxes: false, fix: unsaved, n: grandTotal || extrasTotal, at: savedAt } : null;
  // con cajas en el escáner y además un conteo a medias en el contador, «Descartar» borra las dos cosas: la hoja lo dice
  const alsoLeft = scanLeft > 0 && liveLeft && !unsaved ? grandTotal || extrasTotal : 0;
  const flowRef = useRef(false);
  useEffect(() => {
    if (loading || !flow || flowRef.current) return;
    flowRef.current = true;
    (async () => {
      // las zonas empiezan apagadas (Yomer, 26 dic); se vuelven a encender en Ajustes. A quien ya cuenta en Depósito no se le
      // tocan (Carlos): apagarlas juntaría sus dos zonas en una
      try {
        const f = await window.storage.get(FLOW_KEY);
        if (!(f && f.value) && zonesOn) {
          const usesDepot = zoneSum("dentro") > 0 || history.some((h) => h.zoneTotals && h.zoneTotals.dentro > 0);
          if (!usesDepot && !ZONE_DEVICES.includes(await shortHash(deviceRef.current))) {
            // si el conteo de otro día se acaba de poner a 0 no queda nada que juntar: juntar lo de la carga lo devolvía
            // al contador como «sin registrar»
            if (emptiedRef.current) savePrefs({ ...prefs, zones: false }); else setZonesOn(false);
          }
        }
        if (entryQuery || !(f && f.value)) setWay(entryQuery === "mano" ? "mano" : "escaner"); else setBy(f.value === "mano" ? "mano" : "escaner");
      } catch (e) {}
    })();
    if (entryQuery === "revisar") { if (grandTotal + extrasTotal === 0) setPage("inicio"); }
    // sin ningún conteo no hay nada que consultar: directo a escanear, una vez por sesión para que «Volver» funcione
    else if (!entryQuery && !lastEntry && !nick && !liveLeft) {
      try { if (!window.sessionStorage.getItem("st-directo")) { window.sessionStorage.setItem("st-directo", "1"); nav("./demo/", { replace: true }); } } catch (e) {}
    }
  }, [loading, flow]);

  const shortToday = new Date().toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  /* pastilla de la cabecera: «Guardado» solo si está en Resúmenes guardados tal cual (antes salía con cualquier cambio) */
  const dateChip = isSaved ? `${flow ? "Registrado" : "Guardado"} hoy, ${fmtTime(lastEntry.at)}`
    : savedAt && dayKey(savedAt) !== todayKey && grandTotal + extrasTotal > 0
      ? `Último cambio, ${new Date(savedAt).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}`
      : shortToday;

  /* lo que se comparte: el contador de ahora o un conteo ya registrado, con sus datos, su fecha y su nombre.
     Enviar uno registrado (portada e Historial) no guarda ni cambia nada */
  const liveDoc = () => ({ counts: vC, extras: vX, at: Date.now(), nick: nickRef.current, only: vScope !== "todo" ? zoneName(vScope) : "", zones: vScope === "todo" && bothZones ? ZONES.map(([z, n]) => [n, zoneSum(z)]) : [] });
  const entryDoc = (e) => {
    const zt = e.zoneTotals;
    return { counts: buildCounts(e.counts), extras: e.extras || [], at: e.at, nick: e.nick || nickRef.current, only: "", zones: zt && zt.fuera > 0 && zt.dentro > 0 ? ZONES.map(([z, n]) => [n, zt[z]]) : [] };
  };
  const sumsOf = ({ counts: vC, extras: vX }) => {
    const vCat = (cat) => catTotalIn(vC, cat);
    return { vC, vX, vCat, vModel: (catId, model) => modelTotalIn(vC, catId, model), vTotal: CATEGORIES.reduce((s, c) => s + vCat(c), 0), vXTotal: vX.reduce((s, e) => s + (e.qty || 0), 0) };
  };

  /* línea de marca para texto: "Krups: Blanca 2 · Negra 2" o "Krups 5" */
  const brandLine = (vC, catId, model, bId) => {
    const keys = keysFor(model, bId);
    if (!keys) return null;
    const label = BRANDS.find((b) => b.id === bId).label;
    if (keys.length === 1 && keys[0] === "") return `${label} ${vC[catId][model.name][bId][""] || 0}`;
    return `${label}: ${keys.map((k) => `${k} ${vC[catId][model.name][bId][k] || 0}`).join(" · ")}`;
  };
  const modelBrands = (model) => BRANDS.filter((b) => Array.isArray(model[b.id]));
  const allSingle = (model) => modelBrands(model).every((b) => model[b.id].length === 0);

  /* zona en el texto: «Solo mostrador» si se envía una sola, «Mostrador 12 · Depósito 5» si van las dos */
  const headLines = (d) => [
    ...(d.nick ? [`Contado por: ${d.nick}`] : []),
    ...(d.only ? [`Solo ${d.only.toLowerCase()}`] : d.zones.length ? [d.zones.map(([n, t]) => `${n} ${t}`).join(" · ") + " máquinas"] : []),
    "",
  ];
  const longDay = (at) => new Date(at).toLocaleDateString("es-ES", { day: "2-digit", month: "long", year: "numeric" });
  const buildPlainText = (d = liveDoc()) => {
    const { vC, vX, vCat, vModel, vTotal } = sumsOf(d);
    const L = [`INVENTARIO POS — ${longDay(d.at)}`, ...headLines(d)];
    for (const cat of CATEGORIES) {
      L.push(`${cat.name.toUpperCase()} (${vCat(cat)} máquinas)`);
      for (const model of cat.models) {
        if (allSingle(model)) {
          const parts = modelBrands(model).map((b) => `${b.label} ${vC[cat.id][model.name][b.id][""] || 0}`);
          L.push(`· ${model.name}: ${parts.join(" · ")}`);
        } else {
          L.push(`· ${model.name} (${vModel(cat.id, model)})`);
          for (const b of modelBrands(model)) L.push(`   ${brandLine(vC, cat.id, model, b.id)}`);
        }
      }
      L.push("");
    }
    L.push(`TOTAL MÁQUINAS: ${vTotal}`);
    if (vX.length) { L.push("", "OTROS PRODUCTOS"); for (const e of vX) L.push(`· ${e.name}: ${e.qty}`); }
    return L.join("\n");
  };

  const buildWhatsAppText = (d = liveDoc()) => {
    const { vC, vX, vCat, vModel, vTotal } = sumsOf(d);
    const L = [`*INVENTARIO POS* — ${longDay(d.at)}`, ...headLines(d)];
    for (const cat of CATEGORIES) {
      L.push(`*${cat.name.toUpperCase()}* (${vCat(cat)} máquinas)`);
      for (const model of cat.models) {
        if (allSingle(model)) {
          const parts = modelBrands(model).map((b) => `${b.label} ${vC[cat.id][model.name][b.id][""] || 0}`);
          L.push(`• ${model.name}: ${parts.join(" · ")}`);
        } else {
          L.push(`• *${model.name}* (${vModel(cat.id, model)})`);
          for (const b of modelBrands(model)) L.push(`   ${brandLine(vC, cat.id, model, b.id)}`);
        }
      }
      L.push("");
    }
    L.push(`*Total máquinas: ${vTotal}*`);
    if (vX.length) { L.push("", "*OTROS PRODUCTOS*"); for (const e of vX) L.push(`• ${e.name}: ${e.qty}`); }
    return L.join("\n");
  };

  /* ── Imagen del resumen: un ticket (canvas, sin dependencias) ───────── */
  const makeInventoryImage = async (d = liveDoc()) => {
    const { vC, vX, vCat, vModel, vTotal, vXTotal } = sumsOf(d);
    // la imagen se comparte con otras personas: siempre en claro, también en modo oscuro
    const C = { bg: "#ECE8E3", paper: "#FFFFFF", ink: "#1E1A1D", muted: "#625A60", sub: "#4A4347", rule: "#8C8389", leader: "#D3CCC5", accent: "#5E2750" };
    const F = "'Geist Variable', Geist, -apple-system, 'Segoe UI', Roboto, sans-serif";
    const M = F; // números con la misma Geist
    const S = "'Fraunces Variable', Fraunces, Georgia, serif";
    try {
      if (document.fonts && document.fonts.load) {
        await Promise.all([document.fonts.load(`600 40px ${F}`), document.fonts.load(`500 40px ${S}`), document.fonts.load(`italic 500 40px ${S}`)]);
      }
    } catch (e) {}
    const W = 780, OUT = 32, PAD = 40, X0 = OUT + PAD, X1 = W - OUT - PAD, ZZ = 12;
    const stamp = new Date(d.at);
    const dateStr = stamp.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }) + " " + stamp.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
    const dots = [];
    for (const cat of CATEGORIES) for (const m of cat.models) for (const b of modelBrands(m)) for (const k of keysFor(m, b.id)) {
      const n = vC[cat.id][m.name][b.id][k] || 0;
      for (let i = 0; i < n; i++) dots.push(k);
      if (cat !== CATEGORIES[CATEGORIES.length - 1] && m === cat.models[cat.models.length - 1] && b === modelBrands(m).slice(-1)[0] && k === keysFor(m, b.id).slice(-1)[0]) dots.push(null);
    }
    const DOTS_MAX = 220;

    const paint = (ctx) => {
      let y = OUT + ZZ + 34;
      const T = (txt, x, yy, font, color, align = "left") => { if (!ctx) return 0; ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(txt, x, yy); return ctx.measureText(txt).width; };
      const tw = (txt, font) => { mctx.font = font; return mctx.measureText(txt).width; };
      const dash = (yy, pattern = [6, 6], color = C.rule) => { if (!ctx) return; ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(pattern); ctx.beginPath(); ctx.moveTo(X0, yy); ctx.lineTo(X1, yy); ctx.stroke(); ctx.restore(); };
      const leader = (x0, x1, yy, color) => { if (!ctx || x1 - x0 < 12) return; ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash([2, 6]); ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke(); ctx.restore(); };
      const dot = (x, cy, r, name) => {
        if (!ctx) return;
        const col = name ? swatchFor(name) : null;
        ctx.beginPath(); ctx.arc(x + r, cy, r, 0, Math.PI * 2);
        if (col) { ctx.fillStyle = col; ctx.fill(); }
        const light = !col || ["#F7F5F0", "#9FD8C4", "#C9CCD1", "#EFE3C8"].includes(col);
        if (name && /premium/i.test(name)) { ctx.strokeStyle = "#C9A45C"; ctx.lineWidth = 3; ctx.stroke(); }
        else if (light) { ctx.strokeStyle = col ? "rgba(0,0,0,0.28)" : C.rule; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + r, cy, r - 1.5, 0, Math.PI * 2); ctx.stroke(); }
      };
      // cabecera: logo + nombre
      if (ctx) {
        ctx.save(); ctx.translate(X0, y - 26); ctx.scale(1.75, 1.75); ctx.lineCap = "round"; ctx.lineWidth = 3.2;
        ctx.strokeStyle = C.ink; ctx.beginPath(); for (const x of [5, 12, 19, 26]) { ctx.moveTo(x, 4); ctx.lineTo(x, 26); } ctx.stroke();
        ctx.strokeStyle = C.accent; ctx.beginPath(); ctx.moveTo(2, 22); ctx.lineTo(30, 8); ctx.stroke(); ctx.restore();
      }
      if (ctx) { ctx.font = `700 34px ${F}`; ctx.fillStyle = C.ink; ctx.textAlign = "left"; let lx = X0 + 72; for (const ch of "STOCKITO") { ctx.fillText(ch, lx, y + 8); lx += ctx.measureText(ch).width + 34 * 0.14; } }
      y += 66;
      for (const [l, r, mono] of [["Inventario POS", dateStr, true], ...(d.nick ? [["Contado por", d.nick, false]] : []), ...(d.only ? [["Zona", d.only, false]] : d.zones.length ? [[d.zones.map(([n]) => n).join(" · "), d.zones.map(([, t]) => t).join(" · "), true]] : [])]) {
        T(l, X0, y, `400 26px ${F}`, C.muted);
        T(r, X1, y, mono ? `500 26px ${M}` : `600 26px ${F}`, C.ink, "right");
        y += 38;
      }
      y += 6; dash(y); y += 40;
      // total grande + puntos (uno por máquina)
      const totW = tw(String(vTotal), `500 150px ${S}`);
      T(String(vTotal), X0 - 6, y + 96, `500 150px ${S}`, C.ink);
      T("máquinas", X0 + totW + 14, y + 96, `italic 500 40px ${S}`, C.ink);
      y += 132;
      const R = 13, GAP = 8;
      let dx = X0;
      const shown = dots.slice(0, DOTS_MAX);
      for (const d of shown) {
        if (d === null) { dx += 16; continue; }
        if (dx + R * 2 > X1) { dx = X0; y += R * 2 + GAP; }
        dot(dx, y + R, R, d); dx += R * 2 + GAP;
      }
      if (shown.length) y += R * 2 + 22;
      let cx = X0;
      for (const [l, v] of [...CATEGORIES.map((c) => [c.name, vCat(c)]), ...(vX.length ? [["Otros", vXTotal]] : [])]) {
        const w1 = T(l + " ", cx, y + 8, `400 26px ${F}`, C.muted) || tw(l + " ", `400 26px ${F}`);
        const w2 = T(String(v), cx + w1, y + 8, `700 26px ${M}`, C.ink) || tw(String(v), `700 26px ${M}`);
        cx += w1 + w2 + 34;
      }
      y += 34; dash(y); y += 46;
      // detalle: todos los modelos, también los que están a 0 (GESIMO se rellena a mano)
      for (const cat of CATEGORIES) {
        const lab = cat.name.toUpperCase();
        const lw = T(lab, X0, y, `600 24px ${F}`, C.ink) || tw(lab, `600 24px ${F}`);
        const tot = String(vCat(cat));
        const tw2 = tw(tot, `600 28px ${M}`);
        T(tot, X1, y, `600 28px ${M}`, C.ink, "right");
        leader(X0 + lw + 10, X1 - tw2 - 10, y + 2, C.rule);
        y += 44;
        for (const m of cat.models) {
          const t = vModel(cat.id, m);
          const col = t ? C.ink : C.muted;
          const nw = T(m.name, X0, y, `600 28px ${F}`, col) || tw(m.name, `600 28px ${F}`);
          const vw = tw(String(t), `600 28px ${M}`);
          T(String(t), X1, y, `600 28px ${M}`, col, "right");
          leader(X0 + nw + 10, X1 - vw - 10, y + 2, C.leader);
          y += 34;
          for (const b of modelBrands(m)) {
            const keys = keysFor(m, b.id);
            T(b.label, X0 + 24, y, `400 26px ${F}`, C.sub);
            let bx = X0 + 24 + 150;
            for (const k of keys) {
              const n = vC[cat.id][m.name][b.id][k] || 0;
              const itemW = (k ? 26 + tw(k + " ", `400 26px ${F}`) : 0) + tw(String(n), `700 26px ${M}`);
              if (bx + itemW > X1) { bx = X0 + 24 + 150; y += 34; }
              if (k) { dot(bx, y - 9, 9, k); bx += 26; T(k + " ", bx, y, `400 26px ${F}`, C.sub); bx += tw(k + " ", `400 26px ${F}`); }
              T(String(n), bx, y, `700 26px ${M}`, n ? C.ink : C.muted); bx += tw(String(n), `700 26px ${M}`) + 24;
            }
            y += 34;
          }
          y += 8;
        }
        y += 14;
      }
      // total
      if (ctx) { ctx.fillStyle = C.ink; ctx.fillRect(X0, y - 18, X1 - X0, 2); ctx.fillRect(X0, y - 12, X1 - X0, 2); }
      y += 26;
      T("Total máquinas", X0, y, `700 30px ${F}`, C.ink);
      T(String(vTotal), X1, y, `700 30px ${M}`, C.ink, "right");
      y += 54;
      if (vX.length) {
        const lw = T("OTROS PRODUCTOS", X0, y, `600 24px ${F}`, C.ink) || tw("OTROS PRODUCTOS", `600 24px ${F}`);
        const tv = String(vXTotal); const tvw = tw(tv, `600 28px ${M}`);
        T(tv, X1, y, `600 28px ${M}`, C.ink, "right"); leader(X0 + lw + 10, X1 - tvw - 10, y + 2, C.rule);
        y += 40;
        for (const e of vX) {
          const nw = T(e.name, X0, y, `400 28px ${F}`, e.qty ? C.ink : C.muted) || tw(e.name, `400 28px ${F}`);
          const v = String(e.qty); const vw = tw(v, `600 28px ${M}`);
          T(v, X1, y, `600 28px ${M}`, e.qty ? C.ink : C.muted, "right"); leader(X0 + nw + 10, X1 - vw - 10, y + 2, C.leader);
          y += 38;
        }
        y += 10;
      }
      dash(y); y += 42;
      T("Inventario POS", X0, y, `400 26px ${F}`, C.muted);
      T("stockito.online", X1, y, `600 26px ${F}`, C.ink, "right");
      y += 30;
      return y + ZZ + OUT;
    };

    const mctx = document.createElement("canvas").getContext("2d");
    const H = Math.ceil(paint(null));
    const scale = 1.5;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    // papel con bordes de ticket (dientes arriba y abajo)
    ctx.fillStyle = C.paper;
    ctx.beginPath();
    const L = OUT, Rr = W - OUT, top = OUT, bot = H - OUT, step = 24;
    ctx.moveTo(L, top + ZZ);
    for (let x = L; x < Rr; x += step) { ctx.lineTo(Math.min(x + step / 2, Rr), top); ctx.lineTo(Math.min(x + step, Rr), top + ZZ); }
    ctx.lineTo(Rr, bot - ZZ);
    for (let x = Rr; x > L; x -= step) { ctx.lineTo(Math.max(x - step / 2, L), bot); ctx.lineTo(Math.max(x - step, L), bot - ZZ); }
    ctx.closePath(); ctx.fill();
    paint(ctx);
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
  };

  /* true si se descargó; con el menú de compartir del móvil no hace falta decir nada más */
  const sendImage = async (d) => {
    const blob = await makeInventoryImage(d);
    if (!blob) return false;
    const filename = `inventario-${new Date(d.at).toLocaleDateString("sv-SE")}.png`;
    try {
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Inventario POS" });
        return false;
      }
    } catch (e) { if (e && e.name === "AbortError") return false; }
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return true;
    } catch (e) { return false; }
  };
  const shareImage = async () => {
    saveToHistory("imagen");
    if (await sendImage(liveDoc())) { setImgDone(true); setTimeout(() => setImgDone(false), 2500); }
  };

  const waUrl = `https://wa.me/?text=${encodeURIComponent(buildWhatsAppText())}`;

  const wa = { href: waUrl, onClick: (e) => { if (nickRef.current) { register("whatsapp"); return; } withName(() => { register("whatsapp"); window.open(waUrl, "_blank", "noopener"); })(e); } };

  /* un conteo ya registrado, desde la portada o el Historial (Yomer, 26 dic) */
  const shareEntry = {
    waHref: (e) => `https://wa.me/?text=${encodeURIComponent(buildWhatsAppText(entryDoc(e)))}`,
    copy: async (e) => { try { await navigator.clipboard.writeText(buildPlainText(entryDoc(e))); return true; } catch (err) { return false; } },
    image: (e) => sendImage(entryDoc(e)),
  };

  const copySummary = async () => {
    saveToHistory("copiar");
    try {
      await navigator.clipboard.writeText(buildPlainText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) { setCopied(false); }
  };

  const SHELL_CSS = `
    @media (max-width: 349px) { .bar-label { display: none; } }
    .lg { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
    .lg-body { background: rgba(255,255,255,.12); -webkit-backdrop-filter: blur(3px) saturate(175%) brightness(1.05); backdrop-filter: blur(3px) saturate(175%) brightness(1.05); }
    .lg-edge { padding: 9px; -webkit-backdrop-filter: blur(6px) saturate(210%) brightness(1.04); backdrop-filter: blur(6px) saturate(210%) brightness(1.04);
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
    .lg-shine { box-shadow: inset 0 0 0 1px rgba(255,255,255,.5), inset 2px 2.5px 0 -1px rgba(255,255,255,.95), inset -2px -2.5px 0 -1px rgba(255,255,255,.75), inset 0 0 10px rgba(255,255,255,.28), 0 10px 28px rgba(30,26,29,.16), 0 1px 3px rgba(30,26,29,.12);
      background: radial-gradient(60% 120% at 8% 0%, rgba(255,255,255,.32), transparent 50%), radial-gradient(40% 100% at 96% 100%, rgba(255,255,255,.22), transparent 55%); }
    ${THEME_CSS}
    @keyframes pop { 0%{transform:scale(1)} 40%{transform:scale(.84)} 100%{transform:scale(1)} }
    @keyframes rowflash { 0%{background:var(--st-accent-soft)} 100%{background:transparent} }
    @keyframes toastin { from{transform:translateY(12px);opacity:0} to{transform:none;opacity:1} }
    @keyframes sheetin { from{transform:translateY(40px);opacity:.4} to{transform:none;opacity:1} }
    @keyframes savedpulse { 0%{transform:scale(1);outline-color:rgba(46,139,87,.75);outline-offset:0} 35%{transform:scale(1.08)} 100%{transform:scale(1);outline-color:rgba(46,139,87,0);outline-offset:9px} }
    @keyframes savedin { 0%{transform:scale(.4);opacity:0} 60%{transform:scale(1.15);opacity:1} 100%{transform:scale(1)} }
    .saved-in { animation: savedin .35s ease-out; }
    .saved-pulse { outline: 2px solid transparent; animation: savedpulse .85s ease-out .15s 1; }
    .tapbtn:active:not(:disabled) { animation: pop .18s ease; }
    .rowbtn:active { animation: rowflash .35s ease; }
    .tapbtn:focus-visible, .linkbtn:focus-visible, .rowbtn:focus-visible, .inp:focus-visible { outline: 2px solid var(--st-ink); outline-offset: 2px; }
    .inp { outline: none; }
    .toast { animation: toastin .2s ease; }
    /* el aviso de «registrado» se pliega al irse, para que el total no salte de golpe (10px = hueco de la cabecera) */
    @keyframes noteout { from{max-height:70px} to{max-height:0;padding-top:0;padding-bottom:0;margin-bottom:-10px;opacity:0} }
    .done-note { overflow: hidden; flex-shrink: 0; animation: toastin .2s ease, noteout .25s ease-in 1 forwards; }
    @keyframes rowhit { 0%, 60% { background: rgba(94,39,80,.12) } 100% { background: transparent } }
    .row-hit { animation: rowhit 4s ease-out both; }
    .st-sheet { animation: sheetin .22s cubic-bezier(.22,1,.36,1); }
    .chips::-webkit-scrollbar { display: none; }
    .app-shell { height: 100vh; height: 100dvh; }
    /* con una hoja grande abierta, el cristal de detrás no se ve (queda bajo el velo): sin desenfoque, Safari pinta mucho menos */
    .st-covered .st-under, .st-covered .st-under * { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
    .st-num { font-family: ${NUM}; font-variant-numeric: tabular-nums; }
    .st-up { color: var(--st-up); background: var(--st-up-bg); }
    .st-down { color: var(--st-down); background: var(--st-down-bg); }
    button, a { -webkit-tap-highlight-color: transparent; }
    button { font-family: inherit; }

    /* inicio (ver Splash). Solo transform y opacity: así no se frena mientras la app se monta debajo */
    @keyframes sp-join { from{transform:translateX(var(--a)) scaleY(1)} to{transform:translateX(var(--b)) scaleY(.55)} }
    @keyframes sp-fat { from{transform:scaleX(var(--k))} to{transform:none} }
    @keyframes sp-show { from{opacity:0} to{opacity:1} }
    @keyframes sp-light {
      0%,5%{transform:translate(0,-66px) scale(2.55,.32);animation-timing-function:cubic-bezier(.65,0,.35,1)}
      60%{transform:translate(0,48px) scale(2.55,.32);animation-timing-function:cubic-bezier(.65,0,.35,1)}
      100%{transform:translate(-2.8px,0) rotate(-26.57deg)} }
    @keyframes sp-dim { 0%{opacity:0} 9%,60%{opacity:1} 100%{opacity:0} }
    @keyframes sp-word { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:none} }
    @keyframes sp-shrink { 0%{transform:none;opacity:1} 78%{transform:translate(var(--sp-x),var(--sp-y)) scale(var(--sp-s));opacity:1} 100%{transform:translate(var(--sp-x),var(--sp-y)) scale(var(--sp-s));opacity:0} }
    @keyframes sp-drop { 0%{transform:none;opacity:1} 50%{opacity:1} 80%,100%{transform:translate(var(--sp-x),var(--sp-y)) scale(.3);opacity:0} }
    @keyframes sp-gone { to{opacity:0} }
    .sp-bar, .sp-bar i, .sp-stroke, .sp-beam, .sp-glow { position: absolute; display: block; }
    .sp-bar { left: ${-SP_W / 2}px; top: -56px; animation: sp-join .28s .42s cubic-bezier(.65,0,.35,1) both; transform-origin: ${SP_W / 2}px 56px; }
    .sp-bar i { width: ${SP_W}px; height: 112px; background: #fff; animation: sp-fat .28s .42s cubic-bezier(.8,0,.6,1) both; }
    .sp-stroke { top: -35px; width: ${SP_W}px; height: 70px; border-radius: 9px; background: #fff; animation: sp-show .1s .6s both; }
    .sp-beam, .sp-glow { left: -48.6px; top: -4.76px; width: 97.2px; height: 9.52px; border-radius: 5px; background: #E2B9D4; animation: sp-light .7s both; }
    .sp-glow { background: none; box-shadow: 0 0 14px 9px rgba(226,185,212,.5); animation: sp-light .7s both, sp-dim .7s both; }
    .sp-word { animation: sp-word .18s .6s cubic-bezier(.22,1,.36,1) both; }
    .sp-plum { will-change: transform; }
    .sp-end { pointer-events: none; }
    .sp-end .sp-plum { animation: sp-shrink ${SP_END}ms cubic-bezier(.65,0,.35,1) both; }
    .sp-end .sp-logo { animation: sp-drop ${SP_END}ms cubic-bezier(.65,0,.35,1) both; }
    .sp-end .sp-word { animation: sp-gone .1s both; }

    ${MP_CSS}
    @media (prefers-reduced-motion: reduce) { .tapbtn:active, .rowbtn:active { animation: none; } .toast, .st-sheet, .saved-pulse, .saved-in { animation: none; } }
  `;

  // versión nueva publicada: la app recarga sola al volver a ella, pero nunca con una hoja abierta
  // ni con un número a medio escribir (ver autoUpdate.ts). El conteo ya está guardado en storage.
  const updBusy = !!(scanAsk || showSummary || showReset || showHistory || openEntry || removeExtraName || addingExtra
    || editing !== null || undo || showNick || offerLoad || showMenu || showReview || showHidden || showHelp || showProblems || openModel || loading
    || (flow && (askAgain || homeSheet || page === "resumen")));
  /* gesto de atrás (ver atras.ts): cada pantalla y cada hoja, con lo mismo que hace su botón de volver */
  useBack(flow, base === "inicio");
  useBackLayer(base !== "mano" && (page === "mano" || (page === "resumen" && overManual)), () => openPage("inicio"), 1);
  useBackLayer(base !== "resumen" && page === "resumen", () => openPage(overManual ? "mano" : "inicio"), 2);
  useBackLayer(showHistory, () => { setShowHistory(false); setOpenEntry(null); }, 3);
  useBackLayer(showHistory && openEntry && !entryDirect, () => setOpenEntry(null), 4);
  useBackLayer(openModel, () => setOpenModel(null));
  useBackLayer(showReview, () => setShowReview(false));
  useBackLayer(showMenu, () => setShowMenu(false));
  useBackLayer(showHidden, () => setShowHidden(false));
  useBackLayer(showHelp, () => setShowHelp(false));
  useBackLayer(showProblems, () => setShowProblems(false));
  useBackLayer(showReset, () => setShowReset(false));
  useBackLayer(askAgain, () => setAskAgain(false));
  useBackLayer(removeExtraName, () => setRemoveExtraName(null));
  useBackLayer(showNick, () => { pendingRef.current = null; setShowNick(false); });
  useEffect(() => { try { window.sessionStorage.removeItem(DONE_KEY); } catch (e) {} }, []);
  /* si se llegó aquí desde el escáner, la portada quedó atrás en el navegador: se vuelve a ella en vez de abrir otra encima,
     y así atrás no lleva al resumen ya registrado */
  useEffect(() => {
    if (!flow || loading || page !== "inicio" || base === "inicio") return;
    const stay = () => { becomeHome(); setBase("inicio"); };
    try { if (done) window.sessionStorage.setItem(DONE_KEY, done); } catch (e) {}
    if (!goHome(stay)) { stay(); try { window.sessionStorage.removeItem(DONE_KEY); } catch (e) {} }
  }, [flow, loading, page, base]);
  /* mientras se ve el resumen de lo escaneado sin registrar, la marca queda puesta por si se vuelve al escáner con el gesto (ver BACK_TO_SCAN) */
  const canGoBack = flow && !loading && page === "resumen" && by !== "mano" && !zonesOn && !unsaved && !isSaved && grandTotal > 0;
  useEffect(() => { try { if (canGoBack) window.sessionStorage.setItem(BACK_TO_SCAN, "1"); else window.sessionStorage.removeItem(BACK_TO_SCAN); } catch (e) {} }, [canGoBack]);
  /* avisos de la gente, solo en los móviles de Yomer: al abrir y cada vez que se vuelve a la app */
  useEffect(() => {
    if (!flow || loading) return;
    const look = async () => {
      if (document.visibilityState !== "visible" || !deviceRef.current) return;
      try { if (OWNER_DEVICES.includes(await shortHash(deviceRef.current))) setProblems(await listProblems(deviceRef.current)); } catch (e) {}
    };
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [flow, loading]);
  const updBusyRef = useRef(updBusy);
  updBusyRef.current = updBusy;
  useEffect(() => { setUpdateBusy(() => updBusyRef.current); }, []);
  useEffect(() => { if (!updBusy) updateWhenFree(); }, [updBusy]);

  if (loading) {
    return (
      <>
        <style>{SHELL_CSS}</style>
        {splash ? <Splash ready={false} /> : (
          <div style={{ background: PAPER, color: MUTED, fontFamily: SANS }} className="min-h-screen flex items-center justify-center text-sm">Cargando conteo…</div>
        )}
      </>
    );
  }

  const cancelAdd = () => { setAddingExtra(false); setNewName(""); };

  const startEdit = (id, value) => { setEditing(id); setEditValue(String(value)); };
  const commitEdit = (apply) => {
    if (editing !== null && editValue.trim() !== "") { track("typed"); apply(editValue); }
    setEditing(null);
  };

  const goTo = (id) => {
    track("jumps");
    jumpAtRef.current = Date.now();
    const el = document.getElementById(`sec-${id}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  /* desde la revisión: abre el modelo y baja hasta él */
  const goToModel = (catId, mName) => {
    const key = reviewKey(catId, mName);
    setShowReview(false);
    setPage("mano");
    if (byModel) setOpenModel({ catId, name: mName });
    setCollapsed((c) => ({ ...c, [key]: false }));
    setTimeout(() => {
      jumpAtRef.current = Date.now();
      const el = document.getElementById(`card-${key}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  /* el resumen se abre siempre a la primera; si faltan modelos por revisar, lo avisa dentro */
  const openSummary = () => {
    setUndo(null);
    setScope("todo");
    setShowSummary(true);
    track("summaryOpens");
  };

  /* número del contador: se puede tocar para escribir la cantidad */
  const renderValue = (id, value, apply, label) =>
    editing === id ? (
      <input
        autoFocus
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={4}
        aria-label={`Cantidad de ${label}`}
        value={editValue}
        onChange={(e) => setEditValue(e.target.value.replace(/[^0-9]/g, ""))}
        onFocus={(e) => e.target.select()}
        onBlur={() => commitEdit(apply)}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setEditing(null); }}
        className="inp st-num text-center rounded-lg"
        style={{ width: 48, height: 40, border: `1.5px solid ${INK}`, background: SURFACE, color: INK, fontSize: 20, fontWeight: 600 }}
      />
    ) : (
      <button aria-label={`Escribir cantidad de ${label}`} onClick={() => startEdit(id, value)}
        className="linkbtn st-num text-center"
        style={{ width: 38, height: 44, fontSize: 22, fontWeight: 600, color: value ? INK : "var(--st-faint)", background: "transparent" }}>
        {value}
      </button>
    );

  /* fila de contador: tocar la fila suma 1; + siempre visible; − discreto */
  const renderRow = ({ id, value, label, text, swatch, onMinus, onPlus, apply, onRemove, last }) => (
    <div key={id} className="flex items-center" style={{ height: 52, paddingRight: 6 }}>
      {onRemove && (
        <button aria-label={`Quitar ${label}`} onClick={onRemove} className="linkbtn flex items-center justify-center flex-shrink-0" style={{ width: 40, height: 44, color: MUTED }}>
          <Trash2 size={16} />
        </button>
      )}
      <button aria-label={`Sumar 1 a ${label}`} onClick={onPlus}
        className="rowbtn flex-1 min-w-0 self-stretch flex items-center gap-3 text-left"
        style={{ padding: onRemove ? "0 8px 0 0" : "0 8px 0 16px", color: INK, background: "transparent" }}>
        {swatch !== false && <Swatch name={swatch || ""} />}
        <span className="truncate" style={{ fontSize: 16, fontWeight: value ? 600 : 400 }}>{text}</span>
        {last != null && last !== value && (
          <span className={`st-num st-diff ${value > last ? "st-up" : "st-down"} flex-shrink-0 rounded-full`}
            aria-label={`${value > last ? "más" : "menos"} que el último conteo (${last})`}
            style={{ marginLeft: "auto", fontSize: 12.5, fontWeight: 650, padding: "2px 8px", whiteSpace: "nowrap" }}>
            {value > last ? "+" : "−"}{Math.abs(value - last)}
          </span>
        )}
      </button>
      <button aria-label={`Restar 1 a ${label}`} onClick={onMinus} disabled={!value}
        className="tapbtn flex items-center justify-center flex-shrink-0"
        style={{ width: 36, height: 44, background: "transparent", color: value ? "var(--st-minus)" : "var(--st-minus-off)" }}>
        <Minus size={16} strokeWidth={2.2} />
      </button>
      {renderValue(id, value, apply, label)}
      <button aria-label={`Sumar ${label}`} onClick={onPlus}
        className="tapbtn rounded-full flex items-center justify-center flex-shrink-0"
        style={{ width: 44, height: 44, marginLeft: 4, border: `1px solid ${value ? "transparent" : LINE}`, ...(value ? INK_GLASS : { background: SURFACE }), color: value ? SURFACE : INK }}>
        <Plus size={18} strokeWidth={2.4} />
      </button>
    </div>
  );

  const renderCounter = (catId, model, bId, k) => {
    const mName = model.name;
    const value = counts[catId][mName][bId][k] || 0;
    return renderRow({
      id: `${catId}|${mName}|${bId}|${k}`,
      value,
      label: counterLabel(mName, bId, k),
      text: k || brandLabel(bId),
      swatch: k,
      onMinus: () => bump(catId, mName, bId, k, -1),
      onPlus: () => bump(catId, mName, bId, k, 1),
      apply: (v) => setCount(catId, mName, bId, k, v),
      last: prevZone ? valIn(prevZone.counts, catId, mName, bId, k) : null,
    });
  };

  const valIn = (c, catId, mName, bId, k) => Number(c?.[catId]?.[mName]?.[bId]?.[k]) || 0;
  const brandTotalIn = (c, catId, model, bId) => (keysFor(model, bId) || []).reduce((s, k) => s + valIn(c, catId, model.name, bId, k), 0);

  const SectionLabel = ({ children, right, color = ACCENT }) => (
    <div className="flex items-baseline justify-between" style={{ padding: "0 8px 10px" }}>
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", color }}>{children}</span>
      {right != null && <span className="st-num" style={{ fontSize: 12, color: MUTED }}>{right}</span>}
    </div>
  );

  /* puntos: uno por máquina, con su color (resumen) */
  const renderDots = (c) => {
    const out = [];
    CATEGORIES.forEach((cat, ci) => {
      if (ci > 0) out.push(<span key={`gap-${ci}`} style={{ width: 8 }} />);
      for (const m of cat.models) for (const b of modelBrands(m)) for (const k of keysFor(m, b.id)) {
        const n = valIn(c, cat.id, m.name, b.id, k);
        for (let i = 0; i < n && out.length < 200; i++) {
          const col = swatchFor(k);
          out.push(<span key={`${cat.id}${m.name}${b.id}${k}${i}`} className="rounded-full"
            style={{ width: 13, height: 13, boxSizing: "border-box", background: col || "transparent", boxShadow: /premium/i.test(k) ? "0 0 0 1.5px #C9A45C" : col ? "var(--st-ring)" : `inset 0 0 0 1.5px var(--st-faint)` }} />);
        }
      }
    });
    return out;
  };

  /* lista de cambios por modelo frente a un conteo anterior */
  const changesVs = (c, base) => {
    if (!base) return [];
    const out = [];
    for (const cat of CATEGORIES) for (const m of cat.models) {
      const d = modelTotalIn(c, cat.id, m) - modelTotalIn(base.counts, cat.id, m);
      if (d) out.push({ name: m.name, d });
    }
    return out;
  };

  const renderSegmented = () => (
    <div role="group" aria-label="Qué mostrar" className="flex rounded-full flex-shrink-0" style={{ padding: 3, background: LINE }}>
      {[["Todos", false], ["Con stock", true]].map(([label, val]) => (
        <button key={label} onClick={() => setHideZeros(val)} aria-pressed={hideZeros === val}
          className="linkbtn rounded-full"
          style={{ height: 36, padding: "0 14px", fontSize: 13, fontWeight: 600, background: hideZeros === val ? SURFACE : "transparent", color: hideZeros === val ? INK : "#4A4347" }}>
          {label}
        </button>
      ))}
    </div>
  );

  /* detalle de un conteo cualquiera (actual o del historial), sin diferencias */
  const renderSummaryBody = (c, ex) => {
    const exTotal = ex.reduce((s, e) => s + (e.qty || 0), 0);
    return (
      <div className="flex flex-col" style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 16, padding: "4px 16px 8px" }}>
        {CATEGORIES.map((cat) => {
          const models = cat.models.filter((m) => !hideZeros || modelTotalIn(c, cat.id, m));
          return (
            <div key={cat.id}>
              <div className="flex items-center gap-2" style={{ padding: "12px 0 4px" }}>
                <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.12em" }}>{cat.name.toUpperCase()}</span>
                <span className="flex-1" style={{ height: 1, background: "var(--st-row-line)" }} />
                <span className="st-num" style={{ fontSize: 13, fontWeight: 700 }}>{catTotalIn(c, cat)}</span>
              </div>
              {models.length === 0 && <div className="text-sm py-2" style={{ color: MUTED }}>Nada contado en {cat.name}.</div>}
              {models.map((model) => {
                const t = modelTotalIn(c, cat.id, model);
                const brands = modelBrands(model).filter((b) => !hideZeros || brandTotalIn(c, cat.id, model, b.id));
                return (
                  <div key={model.name} style={{ padding: "8px 0", borderBottom: "1px solid var(--st-row-line)" }}>
                    <div className="flex items-baseline justify-between" style={{ color: t ? INK : MUTED }}>
                      <span style={{ fontSize: 16, fontWeight: 600 }}>{model.name}</span>
                      <span className="st-num" style={{ fontSize: 17, fontWeight: 600 }}>{t}</span>
                    </div>
                    {brands.map((b) => {
                      const keys = keysFor(model, b.id).filter((k) => !hideZeros || valIn(c, cat.id, model.name, b.id, k));
                      return (
                        <div key={b.id} className="flex gap-2" style={{ fontSize: 14, color: MUTED, marginTop: 3 }}>
                          <span className="flex-shrink-0" style={{ width: 76 }}>{b.label}</span>
                          <span className="flex flex-wrap" style={{ columnGap: 14, rowGap: 2 }}>
                            {keys.map((k) => {
                              const v = valIn(c, cat.id, model.name, b.id, k);
                              return (
                                <span key={k} className="inline-flex items-center" style={{ gap: 6 }}>
                                  {k && <><Swatch name={k} size={10} /><span>{k}</span></>}
                                  <b className="st-num" style={{ color: v ? INK : MUTED }}>{v}</b>
                                </span>
                              );
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          );
        })}
        {ex.length > 0 && (
          <>
            <div className="flex items-center gap-2" style={{ padding: "14px 0 4px" }}>
              <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.12em" }}>OTROS PRODUCTOS</span>
              <span className="flex-1" style={{ height: 1, background: "var(--st-row-line)" }} />
              <span className="st-num" style={{ fontSize: 13, fontWeight: 700 }}>{exTotal}</span>
            </div>
            {ex.filter((e) => !hideZeros || e.qty).map((e) => (
              <div key={e.name} className="flex items-center justify-between" style={{ minHeight: 36, fontSize: 15, color: e.qty ? INK : MUTED }}>
                <span>{e.name}</span><b className="st-num">{e.qty}</b>
              </div>
            ))}
          </>
        )}
      </div>
    );
  };

  const sections = [
    ...CATEGORIES.map((c) => ({ id: c.id, name: c.name, total: vCat(c) })),
    { id: "otros", name: "Otros", total: vXTotal },
  ];

  const SAFE_BOTTOM = "env(safe-area-inset-bottom, 0px)";
  const STICKY_H = 40;
  // sin zonas la barra fija solo lleva la tira de revisados: más baja
  const barH = zonesOn ? STICKY_H + 6 : 26;
  const GLASS_CARD = { background: "rgba(255,255,255,.62)", WebkitBackdropFilter: "blur(18px) saturate(180%)", backdropFilter: "blur(18px) saturate(180%)", border: "1px solid rgba(255,255,255,.85)", borderRadius: 20, boxShadow: "inset 0 1px 0 #fff, 0 6px 20px rgba(30,26,29,.07)" };
  /* título de sección que se queda pegado arriba mientras se cuenta esa sección */
  const StickyHead = ({ name, count, unit }) => (
    <div className="sticky z-[5] flex items-baseline gap-2" style={{ top: barH, background: "linear-gradient(rgba(255,255,255,.55), rgba(255,255,255,.35) 70%, rgba(255,255,255,0))", WebkitBackdropFilter: "blur(30px) saturate(180%)", backdropFilter: "blur(30px) saturate(180%)", WebkitMaskImage: "linear-gradient(transparent, #000 18%, #000 72%, transparent)", maskImage: "linear-gradient(transparent, #000 18%, #000 72%, transparent)", margin: "0 -10px 0", padding: "6px 18px 14px" }}>
      <span style={{ ...serif(21, 600), letterSpacing: "-0.01em" }}>{name}</span>
      <span className="st-num" style={{ fontSize: 15, fontWeight: 600, color: count ? INK : MUTED }}>· {count}</span>
      <span style={{ fontSize: 13, color: MUTED }}>{unit}</span>
    </div>
  );
  const syncDot = syncState === "ok" ? "var(--st-ok)" : syncState === "error" ? "var(--st-warn)" : null;
  // sin nombre no se sube nada a Sheets: los conteos se quedan en este móvil hasta que se ponga uno
  const syncText = SHEETS_URL && !nick ? "Sin nombre: solo en este móvil" : {
    off: "Solo en este teléfono",
    idle: "Google Sheets",
    syncing: "Sincronizando…",
    ok: "Guardado en Google Sheets",
    error: "Sin conexión · se enviará cuando haya internet",
  }[syncState];
  const pillBtn = { height: 52, borderRadius: 999, fontSize: 16, fontWeight: 600 };
  const ghostBtn = { ...pillBtn, background: SURFACE, border: "1px solid var(--st-btn-line)", color: INK };
  const sendTile = { height: 68, borderRadius: 20, gap: 6, fontSize: 13, fontWeight: 600, lineHeight: 1, ...SEND_GLASS };
  const dangerBtn = { ...pillBtn, background: "transparent", border: "1.5px solid var(--st-danger)", color: "var(--st-danger)" };
  const primaryBtn = { ...pillBtn, background: ACCENT, color: "var(--st-on-accent)" };
  const allModels = CATEGORIES.flatMap((c) => c.models.map((m) => ({ cat: c, m, key: reviewKey(c.id, m.name) })));
  /* «Ocultar modelos»: primero los que más veces salieron a 0 en los últimos conteos guardados */
  const recentCounts = visibleHistory.filter((h) => h.counts).slice(0, 8);
  const hideList = allModels
    .map((x, i) => ({ ...x, i, zeros: recentCounts.filter((h) => modelTotalIn(h.counts, x.cat.id, x.m) === 0).length }))
    .sort((a, b) => b.zeros - a.zeros || a.i - b.i);
  const Toggle = ({ on }) => (
    <span aria-hidden="true" className="rounded-full flex-shrink-0 relative" style={{ width: 44, height: 26, background: on ? INK : LINE, transition: "background .15s ease" }}>
      <span className="rounded-full absolute" style={{ top: 3, left: on ? 21 : 3, width: 20, height: 20, background: SURFACE, boxShadow: "0 1px 3px rgba(0,0,0,.2)", transition: "left .15s ease" }} />
    </span>
  );

  return (
    <>
    <style>{SHELL_CSS}</style>
    {splash && <Splash ready onDone={() => setSplash(false)} />}
    <div style={{ background: PAPER, color: INK, fontFamily: SANS, position: "relative", zIndex: 1 }} className={`app-shell flex flex-col overflow-hidden${showMenu || (showHistory && !flow) || showSummary || showHidden || showReview ? " st-covered" : ""}`}>
      {/* fondo para el cristal: dos manchas suaves de ciruela y arena */}
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}>
        <div style={{ position: "absolute", width: 520, height: 520, left: -220, top: 400, background: "radial-gradient(closest-side, rgba(201,163,188,0.55) 0%, rgba(201,163,188,0.55) 32%, rgba(201,163,188,0.275) 66%, rgba(201,163,188,0) 100%)" }} />
        <div style={{ position: "absolute", width: 480, height: 480, right: -230, top: `calc(48% - 80px)`, background: "radial-gradient(closest-side, rgba(227,198,166,0.6) 0%, rgba(227,198,166,0.6) 32%, rgba(227,198,166,0.300) 66%, rgba(227,198,166,0) 100%)" }} />
        <div style={{ position: "absolute", width: 480, height: 480, left: -170, bottom: -150, background: "radial-gradient(closest-side, rgba(181,138,168,0.45) 0%, rgba(181,138,168,0.45) 32%, rgba(181,138,168,0.225) 66%, rgba(181,138,168,0) 100%)" }} />
      </div>

      {flow && showHistory && (
        <HistoryPage entries={visibleHistory} share={shareEntry} openId={openEntry} direct={entryDirect} home={page === "mano" ? "Volver" : "Inicio"} asking={confirmDel} pending={(e) => !!(SHEETS_URL && nick && !e.synced && syncState !== "syncing")}
          unnamed={!!SHEETS_URL && !nick} onName={() => { setNickDraft(""); setShowNick(true); }}
          onOpen={(id) => { setEntryDirect(false); setOpenEntry(id); }} onBack={() => setOpenEntry(null)} onHome={() => { setShowHistory(false); setOpenEntry(null); }}
          onFix={(e) => (isSaved && e.id === lastEntry.id ? () => { setShowHistory(false); setOpenEntry(null); openPage("resumen"); } : null)}
          onDelete={(id) => askOrDelete(id, () => { setOpenEntry(null); if (entryDirect) setShowHistory(false); })} />
      )}
      {flow && !showHistory && page === "inicio" && (
        <Home entry={lastEntry} share={shareEntry} left={left} onLeft={() => (scanLeft > 0 ? openScanner() : openPage("resumen"))} onDrop={() => setShowReset(true)} done={done} onDone={() => setDone("")} wa={wa} onCount={startCount}
          onEntry={() => { if (isSaved) openPage("resumen"); else { setDone(""); setShowHistory(true); setEntryDirect(true); setOpenEntry(lastEntry.id); track("historyOpens"); } }}
          onHistory={() => { setUndo(null); setDone(""); setShowHistory(true); syncNow(); track("historyOpens"); }} onMenu={() => setShowMenu(true)} news={problems?.length || 0} onSheet={setHomeSheet} />
      )}
      {flow && !showHistory && page === "resumen" && (
        <Registered counts={allCounts} extras={allExtras} boxes={allBoxes(boxes)} total={grandTotal} zones={zonesOn ? ZONES.map(([z, n]) => [n, zoneSum(z)]).filter(([, n]) => n > 0) : []} savedAt={isSaved ? lastEntry.at : null} fixing={unsaved} byHand={by === "mano"}
          onChange={adjust} onHome={() => openPage("inicio")} onGoOn={() => (by === "mano" ? openPage("mano") : backToScanner())} onDiscard={discardFix}
          onRegister={withName(registerAndGo)} wa={wa} onCopy={withName(() => copySummary())} copied={copied} onImage={withName(() => shareImage())} imaged={imgDone}
          unnamed={!nick} onName={() => { setNickDraft(""); setShowNick(true); }} />
      )}
      {flow && askAgain && lastEntry && <AgainSheet entry={lastEntry} onClose={() => setAskAgain(false)} onAdd={() => { setAskAgain(false); openScanner(); }} onNew={() => { setAskAgain(false); startNew(); }} />}
      {(!flow || (page === "mano" && !showHistory)) && <div ref={scrollRef} className="st-under flex-1 overflow-y-auto" style={{ position: "relative", zIndex: 1, overscrollBehavior: "contain", WebkitOverflowScrolling: "touch", paddingBottom: `calc(112px + ${SAFE_BOTTOM})` }}>
      <div className="max-w-md mx-auto" style={{ paddingBottom: 96 }}>
        {/* Cabecera */}
        {/* compacta (Yomer, 20 dic): marca y revisados en una fila, total más pequeño, pastillas más bajas */}
        <div ref={headerRef} style={{ padding: "12px 16px 2px" }}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TallyMark size={24} />
              <span style={wordmark(15)}>stockito</span>
            </div>
            {(() => { const all = shownCount > 0 && reviewedCount === shownCount; return (
            <button onClick={() => setShowReview(true)} className="linkbtn st-num rounded-full flex items-center gap-1.5"
              style={{ height: 30, padding: "0 9px 0 11px", fontSize: 13, fontWeight: 600, color: all ? "#2E7A50" : INK, background: all ? "rgba(46,139,87,.12)" : "rgba(255,255,255,.6)", border: `1px solid ${all ? "rgba(46,139,87,.18)" : "rgba(30,26,29,.1)"}` }}>
              {all && <Check size={13} strokeWidth={3} />}{reviewedCount}/{shownCount} revisados <ChevronRight size={12} />
            </button>); })()}
          </div>
          <div className="flex items-baseline gap-2" style={{ marginTop: 10 }}>
            <span style={{ ...serif(46, 500), lineHeight: 0.85, letterSpacing: "-0.03em" }}>{grandTotal}</span>
            <span style={{ ...serif(16, 500, true) }}>máquinas</span>
          </div>
          {/* fecha y comparación: pastillas con borde fino (Yomer, 20 dic) */}
          <div className="flex flex-wrap gap-1.5 st-num" style={{ marginTop: 10 }}>
            {unsaved && flow ? (
              <span className="rounded-full flex items-center gap-1.5" style={HEAD_CHIP}><span aria-hidden="true" className="rounded-full" style={{ width: 7, height: 7, background: "var(--st-warn)" }} />Cambios sin registrar</span>
            ) : unsaved ? (
              <button onClick={saveChanges} aria-label="Cambios sin guardar. Guardar" className="linkbtn relative rounded-full flex items-center gap-1.5"
                style={{ ...HEAD_CHIP, color: INK, background: "rgba(255,255,255,.75)" }}>
                {/* zona de toque más alta que la pastilla */}
                <span aria-hidden="true" style={{ position: "absolute", inset: "-9px 0" }} />
                <span aria-hidden="true" className="rounded-full" style={{ width: 7, height: 7, background: "var(--st-warn)" }} />
                Cambios sin guardar <span style={{ fontWeight: 700, color: ACCENT }}>Guardar</span>
              </button>
            ) : (
              <span className="rounded-full flex items-center gap-1.5" style={HEAD_CHIP}>{isSaved ? <Check size={12} style={{ color: "var(--st-ok)" }} /> : <Calendar size={13} />}{dateChip}</span>
            )}
            {prevZone && <span className={`rounded-full flex items-center gap-1.5${unsaved ? " bar-label" : ""}`} style={HEAD_CHIP}><Compare size={13} />vs. {prevDay}</span>}
          </div>
        </div>

        {/* cajas del escáner sin sumar (22 dic): «Sumar» abre el escáner con la hoja de sumar; «Descartar» pide confirmación */}
        {(scanLeft > 0 || (scanAsk && scanAsk.undo)) && (
          <div role="status" style={{ margin: "4px 16px 10px", borderRadius: 18, padding: "12px 12px 12px 14px", background: "rgba(255,255,255,.78)", border: "1px solid rgba(255,255,255,.9)", boxShadow: "0 6px 20px rgba(30,26,29,.08)" }}>
            {scanAsk && scanAsk.undo ? (
              <div className="flex items-center" style={{ gap: 12 }}>
                <span style={{ flex: 1, fontSize: 14.5, color: INK }}>{scanAsk.n} {scanAsk.n === 1 ? "caja descartada" : "cajas descartadas"} del escáner</span>
                <button onClick={undoDiscardScans} className="linkbtn rounded-full flex items-center gap-1.5 flex-shrink-0" style={{ padding: "9px 13px", fontSize: 14, fontWeight: 650, color: INK, background: "rgba(30,26,29,.06)" }}><RotateCcw size={14} /> Deshacer</button>
              </div>
            ) : (
              <>
                <div className="flex items-center" style={{ gap: 12 }}>
                  <span className="flex items-center justify-center flex-shrink-0" style={{ width: 38, height: 38, borderRadius: 12, background: "#FDF3E1", color: "#B7791F" }}><Barcode size={22} /></span>
                  <span style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
                    <b style={{ fontWeight: 650, fontSize: 15, color: INK }}>{scanLeft} {scanLeft === 1 ? "caja escaneada" : "cajas escaneadas"} sin sumar</b><br />
                    <span style={{ fontSize: 13, color: MUTED }}>{scanAsk === "confirm" ? "Se borran del escáner. Tu conteo no cambia." : "Siguen en el escáner. No están en este conteo."}</span>
                  </span>
                  {scanAsk !== "confirm" && <a href="./demo/?sumar=1" className="linkbtn rounded-full flex-shrink-0" style={{ padding: "9px 14px", background: ACCENT, color: "#fff", fontWeight: 650, fontSize: 14 }}>Sumar</a>}
                </div>
                {scanAsk === "confirm" ? (
                  <div className="flex" style={{ gap: 8, marginTop: 10 }}>
                    <button onClick={() => setScanAsk(null)} className="linkbtn rounded-full" style={{ flex: 1, padding: "10px 12px", fontSize: 14, fontWeight: 600, color: INK, background: "rgba(30,26,29,.06)" }}>Cancelar</button>
                    <button onClick={discardScans} className="linkbtn rounded-full flex items-center justify-center gap-1.5" style={{ flex: 1.4, padding: "10px 12px", fontSize: 14, fontWeight: 650, color: "#fff", background: "#A23A2A" }}><Trash2 size={14} /> Descartar {scanLeft}</button>
                  </div>
                ) : (
                  <>
                    {/* ver lo escaneado sin abrir la cámara (Yomer, 22 dic: «nada te guía» a volver al escáner para verlo) */}
                    {scanOpen && (
                      <div style={{ marginTop: 10, borderTop: "1px solid rgba(30,26,29,.08)" }}>
                        {Object.entries(scanTally).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
                          const [, model, brand, color] = k.split("/");
                          const brandName = (BRANDS.find((b) => b.id === brand) || {}).label || brand || "";
                          return (
                            <div key={k} className="flex items-center" style={{ gap: 9, padding: "7px 0", borderBottom: "1px solid rgba(30,26,29,.06)", fontSize: 14 }}>
                              <span style={{ width: 11, height: 11, borderRadius: 99, flexShrink: 0, background: swatchFor(color) || "#D9D3CC", border: "1px solid rgba(30,26,29,.15)" }} />
                              <span className="truncate" style={{ flex: 1, color: INK }}>{model} <span style={{ color: MUTED }}>· {brandName}{color ? ` · ${color}` : ""}</span></span>
                              <span className="st-num" style={{ fontWeight: 650, color: INK }}>{n}</span>
                            </div>
                          );
                        })}
                        <a href="./demo/" className="linkbtn rounded-full flex items-center justify-center gap-1.5" style={{ marginTop: 10, padding: "10px 12px", fontSize: 14, fontWeight: 600, color: INK, background: "rgba(30,26,29,.06)" }}><Barcode size={15} /> Seguir escaneando</a>
                      </div>
                    )}
                    <div className="flex items-center" style={{ gap: 16, marginTop: 8, marginLeft: 50 }}>
                      <button onClick={() => setScanOpen((v) => !v)} aria-expanded={scanOpen} className="linkbtn flex items-center gap-1" style={{ fontSize: 13.5, fontWeight: 600, color: INK }}>{scanOpen ? "Ocultar" : "Ver escaneados"} <ChevronRight size={13} style={{ transform: scanOpen ? "rotate(-90deg)" : "rotate(90deg)" }} /></button>
                      <button onClick={() => setScanAsk("confirm")} className="linkbtn" style={{ fontSize: 13, color: MUTED, textDecoration: "underline", textUnderlineOffset: 3 }}>Descartar escaneos</button>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}
        {/* Barra fija: zona (Mostrador / Depósito, con lo contado en cada una) + revisados de esa zona */}
        <div className="sticky top-0 z-10 flex items-center gap-3" style={{ height: barH, background: "linear-gradient(rgba(255,255,255,.55), rgba(255,255,255,.35) 70%, rgba(255,255,255,0))", WebkitBackdropFilter: "blur(30px) saturate(180%)", backdropFilter: "blur(30px) saturate(180%)", WebkitMaskImage: "linear-gradient(transparent, #000 18%, #000 72%, transparent)", maskImage: "linear-gradient(transparent, #000 18%, #000 72%, transparent)", padding: "0 16px" }}>
          {zonesOn && <div role="group" aria-label="Zona que estás contando" className="flex rounded-full flex-shrink-0" style={{ padding: 3, background: "rgba(255,255,255,.5)", border: "1px solid rgba(255,255,255,.8)", boxShadow: "inset 0 1px 0 #fff, 0 4px 14px rgba(30,26,29,.08)" }}>
            {ZONES.map(([id, name]) => {
              const on = zone === id;
              return (
                <button key={id} onClick={() => switchZone(id)} aria-pressed={on} aria-label={`Contar ${name.toLowerCase()}: ${zoneSum(id)} máquinas`}
                  className="linkbtn rounded-full flex items-center gap-1.5"
                  style={{ height: 32, padding: "0 12px", fontSize: 13.5, fontWeight: 650, background: on ? "#fff" : "transparent", color: on ? INK : "#4A4347", boxShadow: on ? "0 2px 8px rgba(30,26,29,.16)" : "none", transition: "background .2s ease, box-shadow .2s ease" }}>
                  {name}<span className="st-num" style={{ fontWeight: 600, opacity: on ? 0.7 : 0.75 }}>{zoneSum(id)}</span>
                </button>
              );
            })}
          </div>}
          <button onClick={() => setShowReview(true)} aria-label={`${zonesOn ? `${zoneName(zone)}: ` : ""}${reviewedCount} de ${shownCount} modelos revisados. Abrir revisión`}
            className="linkbtn grid flex-1" style={{ gridTemplateColumns: `repeat(${shownCount}, minmax(0, 1fr))`, gap: 3, background: "transparent", height: 24, alignItems: "center" }}>
            {shownModels.map(({ key }) => (
              <span key={key} className="rounded-full" style={{ height: 5, background: reviewed[key] ? ACCENT : LINE, transition: "background .2s ease" }} />
            ))}
          </button>
        </div>

        {/* Categorías */}
        <div style={{ padding: "0 10px" }}>
        {freshFrom && grandTotal + extrasTotal === 0 && (
          <div role="status" className="flex items-center gap-3" style={{ marginTop: 14, padding: "12px 8px 12px 14px", background: SURFACE, borderRadius: 12, boxShadow: "var(--st-shadow)" }}>
            <span className="rounded-full flex items-center justify-center flex-shrink-0" style={{ width: 30, height: 30, background: "var(--st-band)", color: INK }}><RotateCcw size={15} /></span>
            <span className="flex-1 min-w-0 flex flex-col">
              <span style={{ fontSize: 14.5, fontWeight: 650 }}>Conteo nuevo, empieza en 0</span>
              <span style={{ fontSize: 13, color: MUTED }}>El del {new Date(freshFrom.at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} (<span className="st-num">{freshFrom.total}</span> máq.) está en {flow ? "el Historial" : HIST}.</span>
            </span>
            <button onClick={() => { setShowHistory(true); setEntryDirect(true); setOpenEntry(freshFrom.id); setFreshFrom(null); }} className="linkbtn rounded-full flex-shrink-0"
              style={{ height: 34, padding: "0 12px", fontSize: 13, fontWeight: 600, border: `1px solid ${LINE}`, color: INK, background: "transparent" }}>Ver</button>
            <button onClick={() => setFreshFrom(null)} aria-label="Cerrar aviso" className="linkbtn rounded-full flex items-center justify-center flex-shrink-0" style={{ width: 34, height: 34, color: MUTED, background: "transparent" }}><X size={16} /></button>
          </div>
        )}
        {CATEGORIES.map((cat, ci) => { const models = cat.models.filter((m) => shownModel(cat.id, m)); return (
          <div key={cat.id} id={`sec-${cat.id}`} style={{ paddingTop: ci ? 18 : 8, scrollMarginTop: 96 }}>
            <StickyHead name={cat.name} count={catTotal(cat)} unit="máq." />
            {byModel ? (
              <section style={{ ...GLASS_CARD, overflow: "hidden" }}>
                {models.map((model, mi) => {
                  const key = reviewKey(cat.id, model.name);
                  const isReviewed = !!reviewed[key];
                  const t = modelTotal(cat.id, model);
                  return (
                    <button key={model.name} id={`card-${key}`} onClick={() => { track("sheetOpens"); setOpenModel({ catId: cat.id, name: model.name }); }}
                      aria-label={`${model.name}: ${t} máquinas${isReviewed ? ", revisado" : ""}. Contar`}
                      className="rowbtn w-full flex items-center gap-3 text-left"
                      style={{ height: 56, padding: "0 12px 0 16px", background: "transparent", color: INK, borderTop: mi ? "1px solid var(--st-row-line)" : "none", scrollMarginTop: 100 }}>
                      <span className="rounded-full flex items-center justify-center flex-shrink-0"
                        style={{ width: 24, height: 24, ...(isReviewed ? DONE_DOT : { background: "transparent" }), boxShadow: isReviewed ? "none" : "inset 0 0 0 1.5px var(--st-btn-line)", color: SURFACE, transition: "background .2s ease" }}>
                        {isReviewed && <Check size={14} strokeWidth={3} />}
                      </span>
                      <span className="flex-1 truncate" style={{ fontSize: 16.5, fontWeight: isReviewed ? 500 : 600 }}>{model.name}</span>
                      <span className="st-num" style={{ fontSize: 19, fontWeight: 600, color: t ? INK : "var(--st-faint)" }}>{t}</span>
                      <ChevronRight size={17} style={{ color: MUTED, flexShrink: 0 }} />
                    </button>
                  );
                })}
              </section>
            ) : models.map((model, mi) => {
              const key = reviewKey(cat.id, model.name);
              const isReviewed = !!reviewed[key];
              const open = !collapsed[key];
              const prevOpen = mi > 0 && !collapsed[reviewKey(cat.id, models[mi - 1].name)];
              const t = modelTotal(cat.id, model);
              const single = allSingle(model);
              return (
                <section key={model.name} id={`card-${key}`}
                  style={{ marginTop: mi === 0 ? 0 : (!open && !prevOpen ? 4 : 10), ...GLASS_CARD, overflow: "hidden", scrollMarginTop: 100 }}>
                  <div className="flex items-center gap-1.5" style={{ height: open ? 50 : 46, padding: "0 10px 0 6px", background: "rgba(255,255,255,.38)", borderBottom: `1px solid ${open ? "var(--st-band-line)" : "transparent"}` }}>
                    <button onClick={() => toggleCollapsed(cat.id, model.name)} aria-expanded={open}
                      aria-label={`${model.name}: ${t} máquinas. ${open ? "Plegar" : "Abrir"}`}
                      className="linkbtn flex-1 min-w-0 self-stretch flex items-center gap-2 text-left" style={{ background: "transparent", color: INK, paddingLeft: 10 }}>
                      <ChevronRight size={14} style={{ color: MUTED, transform: open ? "rotate(90deg)" : "none", transition: "transform .15s ease", flexShrink: 0 }} />
                      <span className="truncate" style={{ fontSize: open ? 16 : 15, fontWeight: 650, letterSpacing: "-0.01em" }}>{model.name}</span>
                    </button>
                    <span className="st-num" style={{ fontSize: 19, fontWeight: 600, color: t ? INK : "var(--st-faint)" }}>{t}</span>
                    {isReviewed && (
                      <button onClick={() => toggleReviewed(cat.id, model.name)}
                        role="checkbox" aria-checked="true" aria-label={`Quitar revisado de ${model.name}`}
                        className="tapbtn rounded-full flex items-center justify-center flex-shrink-0"
                        style={{ width: 36, height: 44, marginRight: -6, background: "transparent" }}>
                        <span className="rounded-full flex items-center justify-center" style={{ width: 22, height: 22, ...DONE_DOT, color: "#fff" }}><Check size={12} strokeWidth={3.2} /></span>
                      </button>
                    )}
                  </div>
                  {open && (single ? (
                    <div style={{ borderBottom: "1px solid var(--st-row-line)" }}>
                      {modelBrands(model).map((b) => renderCounter(cat.id, model, b.id, ""))}
                    </div>
                  ) : modelBrands(model).map((b) => (
                    <div key={b.id} style={{ borderBottom: "1px solid var(--st-row-line)" }}>
                      <div className="flex items-end justify-between" style={{ height: 24, padding: "0 16px", fontSize: 11, fontWeight: 600, letterSpacing: "0.1em", color: MUTED }}>
                        <span>{b.label.toUpperCase()}</span><span className="st-num">{brandTotal(cat.id, model, b.id)}</span>
                      </div>
                      {keysFor(model, b.id).map((k) => renderCounter(cat.id, model, b.id, k))}
                    </div>
                  )))}
                  {open && !isReviewed && (() => {
                    const hasNext = shownCount - reviewedCount > 1;
                    return (
                      <div className="flex items-center gap-3" style={{ height: 52, padding: "0 8px 0 16px", background: "var(--st-band)" }}>
                        <span className="flex-1 truncate" style={{ fontSize: 13, color: MUTED }}>¿Todo contado?</span>
                        <button onClick={() => toggleReviewed(cat.id, model.name)}
                          role="checkbox" aria-checked="false" aria-label={`Marcar ${model.name} como revisado${hasNext ? " e ir al siguiente" : ""}`}
                          className="tapbtn rounded-full flex items-center gap-1.5 flex-shrink-0"
                          style={{ height: 36, padding: hasNext ? "0 12px 0 11px" : "0 14px 0 11px", fontSize: 13.5, fontWeight: 650, ...TODO_GLASS }}>
                          <Check size={15} strokeWidth={3} /> Revisado{hasNext && <><span style={{ opacity: 0.55, margin: "0 1px" }}>·</span>siguiente <ArrowRight size={15} /></>}
                        </button>
                      </div>
                    );
                  })()}
                </section>
              );
            })}
          </div>
        ); })}

        {/* Otros productos */}
        <div id="sec-otros" style={{ paddingTop: 18, scrollMarginTop: 96 }}>
          <StickyHead name="Otros productos" count={zoneExtrasTotal} unit="uds." />
          <section style={{ ...GLASS_CARD, overflow: "hidden" }}>
            {extras.map((e) => (
              <div key={e.name} style={{ borderBottom: "1px solid var(--st-row-line)" }}>
                {renderRow({
                  id: `extra|${e.name}`,
                  value: e.qty,
                  label: e.name,
                  text: e.name,
                  swatch: false,
                  onMinus: () => bumpExtra(e.name, -1),
                  onPlus: () => bumpExtra(e.name, 1),
                  apply: (v) => setExtraQty(e.name, v),
                  onRemove: () => setRemoveExtraName(e.name),
                })}
              </div>
            ))}
            {addingExtra ? (
              <AddInput value={newName} onChange={setNewName} onCancel={cancelAdd} onAdd={addExtra} placeholder="Cápsulas, sleeves, packs…" />
            ) : (
              <button onClick={() => { setAddingExtra(true); setNewName(""); }} className="linkbtn w-full flex items-center gap-2.5"
                style={{ height: 52, padding: "0 16px", fontSize: 15, fontWeight: 600, color: INK, background: "transparent" }}>
                <Plus size={18} /> Añadir producto
              </button>
            )}
          </section>
          <p style={{ margin: "10px 8px 0", fontSize: 13, color: MUTED }}>Cápsulas, sleeves, tazas, Welcome Packs… lo que necesites contar aparte.</p>
        </div>
        </div>
      </div>
      </div>}

      {/* Aviso de deshacer: no sale con la hoja de un modelo abierta (taparía sus contadores; ahí el − ya corrige) */}
      {undo && !openModel && (
        <div className="fixed left-0 right-0 px-4 pointer-events-none"
          style={showSummary || (showHistory && !flow)
            ? { zIndex: 60, top: "calc(12px + env(safe-area-inset-top, 0px))" }
            : { zIndex: 60, bottom: `calc(108px + ${SAFE_BOTTOM})` }}>
          <div role="status" className="toast pointer-events-auto max-w-md mx-auto rounded-full flex items-center gap-2.5"
            style={{ height: 46, padding: "0 6px 0 18px", background: "var(--st-toast)", color: "var(--st-on-toast)", boxShadow: "0 6px 20px rgba(0,0,0,.25)" }}>
            <span className="text-sm flex-1 truncate">{undo.label}</span>
            <button onClick={doUndo} className="linkbtn rounded-full flex items-center gap-1.5 flex-shrink-0"
              style={{ height: 36, padding: "0 14px", fontSize: 14, fontWeight: 700, background: "var(--st-toast-btn)", color: "var(--st-ink)" }}>
              Deshacer
            </button>
          </div>
        </div>
      )}

      {/* Barra inferior */}
      {flow ? page === "mano" && !showHistory && (
        <div className="st-under absolute left-0 right-0 bottom-0 z-20" style={{ padding: "34px 12px 0", paddingBottom: `calc(12px + ${SAFE_BOTTOM})`, background: "linear-gradient(rgba(236,232,227,0), rgba(236,232,227,.85) 55%, #ECE8E3)", pointerEvents: "none" }}>
          <div className="max-w-md mx-auto" style={{ pointerEvents: "auto" }}><ManualBar total={grandTotal + extrasTotal} onHome={() => openPage("inicio")} onReview={() => openPage("resumen", true)} /></div>
        </div>
      ) : <div className="st-under absolute left-0 right-0 bottom-0 z-20 pointer-events-none" style={{ padding: "0 12px", paddingBottom: `calc(10px + ${SAFE_BOTTOM})` }}>
        {/* Escanear, grande y centrado, es el único ciruela (Yomer, 22 dic); los dos lados miden lo mismo para que quede en el centro */}
        <div className="lg-bar max-w-md mx-auto flex items-center pointer-events-auto rounded-full relative" style={{ padding: 7, gap: 6 }}>
          {/* cristal tipo iOS 26: centro casi limpio, borde que deforma más, brillo en el canto */}
          <span aria-hidden="true" className="lg lg-body" />
          <span aria-hidden="true" className="lg lg-edge" />
          <span aria-hidden="true" className="lg lg-shine" />
          <button onClick={openSummary}
            className="linkbtn relative flex items-center justify-center" style={{ ...pillBtn, ...BAR_GLASS, flex: "1 1 0", minWidth: 0 }}>
            Resumen
            {/* la cabecera se va al bajar por la lista; este punto se ve siempre */}
            {unsaved && <span role="img" aria-label="Cambios sin guardar" className="rounded-full" style={{ position: "absolute", top: 9, right: 13, width: 8, height: 8, background: "var(--st-warn)" }} />}
          </button>
          {/* escáner para todos; «Registrar modelo» dentro solo para Carlos y Yomer */}
          <a href="./demo/" data-splash-target="" aria-label="Escáner de cajas" className="linkbtn relative rounded-full flex items-center justify-center flex-shrink-0"
            style={{ width: 76, height: 76, marginTop: -24, background: ACCENT, color: "var(--st-on-accent)", boxShadow: "0 0 0 5px rgba(255,255,255,.85), 0 8px 20px rgba(94,39,80,.35)" }}>
            <Barcode size={34} />
          </a>
          <div className="relative flex" style={{ flex: "1 1 0", minWidth: 0, gap: 6 }}>
            {visibleHistory.length > 0 && (
              <button onClick={() => { setUndo(null); setShowHistory(true); syncNow(); track("historyOpens"); }} aria-label="Resúmenes guardados"
                className={`linkbtn rounded-full flex flex-col items-center justify-center${pulseSaved ? " saved-pulse" : ""}`}
                style={{ flex: "1 1 0", minWidth: 0, height: 52, gap: 2, ...BAR_GLASS }}>
                <History size={19} />
                <span aria-hidden="true" className="bar-label" style={{ fontSize: 10.5, fontWeight: 600, lineHeight: 1 }}>Guardados</span>
              </button>
            )}
            <button onClick={() => setShowMenu(true)} aria-label="Ajustes: resúmenes guardados, revisión, nombre, forma de contar, tu tienda, reiniciar"
              className="linkbtn rounded-full flex items-center justify-center flex-shrink-0"
              style={{ ...(visibleHistory.length > 0 ? { width: "clamp(44px, 13.4vw, 52px)" } : { flex: "1 1 0", minWidth: 0 }), height: 52, gap: 8, fontSize: 16, fontWeight: 600, ...BAR_GLASS }}>
              <Settings size={23} />{visibleHistory.length === 0 && <span aria-hidden="true" className="bar-label">Ajustes</span>}
            </button>
          </div>
        </div>
      </div>}

      {/* Menú «Más»: accesos (guardados, revisión, nombre) y ajustes del móvil en una sola pantalla */}
      {showMenu && (
        <Sheet label="Más opciones" full={!flow} onClose={() => setShowMenu(false)}>
          <div className="flex-shrink-0" style={{ padding: "14px 20px 6px" }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Ajustes</h2>
          </div>
          <div className="flex-1 overflow-y-auto flex flex-col gap-3 *:shrink-0" style={{ padding: "8px 12px 16px" }}>
            {/* flujo nuevo (Yomer, 26 dic): sin «Forma de contar» ni «Revisión» (son del conteo a mano) ni el Historial (ya está en la barra) */}
            {!flow && <><span style={{ padding: "0 8px", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", color: MUTED }}>CÓMO CUENTAS</span>
            <div role="radiogroup" aria-label="Forma de contar" style={{ background: SURFACE, borderRadius: 12, boxShadow: "var(--st-shadow)", padding: "18px 8px 14px" }}>
              <div className="flex justify-around">
                {[["lista", "Lista completa"], ["modelo", "Modelo a modelo"]].map(([id, label]) => {
                  const on = (prefs.view || "lista") === id;
                  return (
                    <button key={id} role="radio" aria-checked={on} onClick={() => { if (!on) { savePrefs({ ...prefs, view: id }); setOpenModel(null); buzz(); } }}
                      className={`linkbtn flex flex-col items-center gap-2.5${on ? " mp-on" : ""}`} style={{ background: "transparent", color: INK, padding: 4 }}>
                      <span className="mp-phone" style={{ transform: on ? "none" : "scale(.94)", opacity: on ? 1 : 0.6, boxShadow: on ? "0 10px 24px rgba(30,26,29,.22)" : "none" }}>
                        {menuPreviews ? <ModePreview mode={id} /> : <span className="mp-screen" style={{ display: "block" }} />}
                      </span>
                      <span style={{ fontSize: 14.5, fontWeight: 600 }}>{label}</span>
                      <span className="rounded-full flex items-center justify-center" style={{ width: 24, height: 24, background: on ? INK : "transparent", boxShadow: on ? "none" : "inset 0 0 0 1.5px var(--st-btn-line)", color: SURFACE, transition: "background .2s ease" }}>
                        {on && <Check size={14} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p style={{ margin: "12px 10px 0", fontSize: 13.5, color: MUTED, textAlign: "center", minHeight: 38 }}>
                {byModel ? "Una lista corta de modelos. Tocas uno, sube una hoja con sus colores y lo cuentas ahí." : "Todos los modelos abiertos con sus colores. Bajas y vas sumando."}
              </p>
            </div></>}
            <div className="flex flex-col overflow-hidden" style={{ background: SURFACE, borderRadius: 12, boxShadow: "var(--st-shadow)" }}>
              <button onClick={() => setZonesOn(!zonesOn)} role="switch" aria-checked={zonesOn} className="linkbtn flex items-center gap-3.5 text-left"
                style={{ minHeight: 60, padding: "0 16px", color: INK, background: "transparent" }}>
                <Split size={22} />
                <span className="flex-1 min-w-0 flex flex-col">
                  <span style={{ fontSize: 16, fontWeight: 600 }}>Separar mostrador y depósito</span>
                  <span style={{ fontSize: 13, color: MUTED }}>{zonesOn ? "Cuentas cada zona por separado" : "Cuentas todo junto"}</span>
                </span>
                <Toggle on={zonesOn} />
              </button>
              {!flow && <button onClick={() => setShowHidden(true)} className="linkbtn flex items-center gap-3.5 text-left"
                style={{ minHeight: 60, padding: "0 16px", color: INK, background: "transparent", borderTop: "1px solid var(--st-row-line)" }}>
                <EyeOff size={22} />
                <span className="flex-1 min-w-0 flex flex-col">
                  <span style={{ fontSize: 16, fontWeight: 600 }}>Ocultar modelos</span>
                  <span className="truncate" style={{ fontSize: 13, color: MUTED }}>{hiddenCount ? `${hiddenCount} ${hiddenCount === 1 ? "oculto" : "ocultos"} al contar` : "Los que no tienes en tu tienda"}</span>
                </span>
                <ChevronRight size={16} style={{ color: MUTED }} />
              </button>}
            </div>
            {!flow && <p style={{ margin: "0 8px", fontSize: 13, color: MUTED }}>Se guardan en este móvil. El resumen de WhatsApp sale siempre con todos los modelos, como en GESIMO.</p>}
            {!flow && <span style={{ padding: "0 8px", marginTop: 10, fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", color: MUTED }}>TUS CONTEOS</span>}
            <div className="flex flex-col overflow-hidden" style={{ background: SURFACE, borderRadius: 12, boxShadow: "var(--st-shadow)" }}>
              {[
                !flow && { icon: <History size={22} />, title: HIST, sub: <>{syncDot && <span aria-hidden="true" className="rounded-full inline-block" style={{ width: 7, height: 7, background: syncDot }} />}{lastEntry ? <>Último: {new Date(lastEntry.at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · {lastEntry.total} máq.</> : "Aún no hay ninguno"}</>,
                  right: visibleHistory.length ? String(visibleHistory.length) : null,
                  onClick: () => { setShowMenu(false); setUndo(null); setShowHistory(true); syncNow(); track("historyOpens"); } },
                !flow && { icon: <ListChecks size={22} />, title: "Revisión de modelos", right: `${reviewedCount}/${shownCount}`, onClick: () => { setShowMenu(false); setShowReview(true); } },
                { icon: <User size={22} />, title: "Tu nombre", sub: nick || `Se pide al ${flow ? "registrar" : "guardar"} el primer conteo`, right: nick ? "Cambiar" : "Poner", onClick: () => { setShowMenu(false); setNickDraft(nick); setShowNick(true); } },
                flow && { icon: <Help size={22} />, title: "Ayuda", sub: "Cómo se cuenta y qué hacer si algo no va", onClick: () => setShowHelp(true) },
                flow && problems && { icon: <Inbox size={22} />, title: "Problemas recibidos", sub: "Solo lo ves tú", right: String(problems.length), onClick: () => setShowProblems(true) },
              ].filter(Boolean).map((it, i) => (
                <button key={it.title} onClick={it.onClick} className="linkbtn flex items-center gap-3.5 text-left"
                  style={{ minHeight: 60, padding: "0 16px", color: INK, background: "transparent", borderTop: i ? "1px solid var(--st-row-line)" : "none" }}>
                  {it.icon}
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span style={{ fontSize: 16, fontWeight: 600 }}>{it.title}</span>
                    {it.sub && <span className="flex items-center gap-1.5 truncate" style={{ fontSize: 13, color: MUTED }}>{it.sub}</span>}
                  </span>
                  {it.right && <span className={/^[\d/]+$/.test(it.right) ? "st-num" : ""} style={{ fontSize: 14, fontWeight: 600, color: MUTED }}>{it.right}</span>}
                  <ChevronRight size={16} style={{ color: MUTED }} />
                </button>
              ))}
            </div>
            {(!flow || (left && !left.fix)) && <div className="flex flex-col overflow-hidden" style={{ background: SURFACE, borderRadius: 12, boxShadow: "var(--st-shadow)" }}>
              <button onClick={() => { setShowMenu(false); setShowReset(true); }} className="linkbtn w-full flex items-center gap-3.5 text-left"
                style={{ minHeight: 56, padding: "0 16px", color: "var(--st-danger)", background: "transparent" }}>
                {flow ? <Trash2 size={22} /> : <RotateCcw size={22} />}<span style={{ fontSize: 16, fontWeight: 600 }}>{flow ? "Descartar conteo sin registrar" : "Reiniciar conteo"}</span>
              </button>
            </div>}
          </div>
          <div className="flex-shrink-0" style={{ padding: "12px 16px", paddingBottom: `calc(16px + ${SAFE_BOTTOM})`, borderTop: `1px solid ${LINE}` }}>
            <button onClick={() => setShowMenu(false)} className="linkbtn w-full" style={primaryBtn}>Listo</button>
          </div>
        </Sheet>
      )}

      {showHelp && (
        <Sheet label="Ayuda" full z={50} onClose={() => setShowHelp(false)}>
          <h2 className="flex-shrink-0" style={{ margin: 0, padding: "14px 20px 6px", fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Ayuda</h2>
          <div className="flex-1 overflow-y-auto flex flex-col gap-3 *:shrink-0" style={{ padding: "8px 12px 16px" }}><Ayuda zones={zonesOn} info={deviceInfo()} nick={nick} onSend={(text) => { ensureDevice(); return sendProblem(deviceRef.current, nick, text, deviceInfo()); }} /></div>
          <div className="flex-shrink-0" style={{ padding: "12px 16px", paddingBottom: `calc(16px + ${SAFE_BOTTOM})`, borderTop: `1px solid ${LINE}` }}>
            {/* no «Listo» en ciruela: con un problema a medio escribir parecería que lo envía */}
            <button onClick={() => setShowHelp(false)} className="linkbtn w-full" style={ghostBtn}>Cerrar</button>
          </div>
        </Sheet>
      )}

      {showProblems && (
        <Sheet label="Problemas recibidos" full z={50} onClose={() => setShowProblems(false)}>
          <h2 className="flex-shrink-0" style={{ margin: 0, padding: "14px 20px 6px", fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Problemas recibidos</h2>
          <div className="flex-1 overflow-y-auto flex flex-col gap-3 *:shrink-0" style={{ padding: "8px 12px 16px" }}>
            <Avisos items={problems || []} onClose={async (id) => { try { await closeProblem(deviceRef.current, id); setProblems((l) => l.filter((a) => a.id !== id)); } catch (e) {} }} />
          </div>
          <div className="flex-shrink-0" style={{ padding: "12px 16px", paddingBottom: `calc(16px + ${SAFE_BOTTOM})`, borderTop: `1px solid ${LINE}` }}>
            <button onClick={() => setShowProblems(false)} className="linkbtn w-full" style={primaryBtn}>Listo</button>
          </div>
        </Sheet>
      )}

      {/* Modelo a modelo: la hoja con los colores y contadores de un modelo */}
      {openModel && (() => {
        const cat = CATEGORIES.find((c) => c.id === openModel.catId);
        const model = cat && cat.models.find((m) => m.name === openModel.name);
        if (!model) return null;
        const key = reviewKey(cat.id, model.name);
        const isReviewed = !!reviewed[key];
        const t = modelTotal(cat.id, model);
        const done = () => { if (!isReviewed) toggleReviewed(cat.id, model.name); else buzz(); setOpenModel(null); };
        return (
          <Sheet label={model.name} onClose={() => setOpenModel(null)}>
            {/* cabecera en una línea (Yomer, 20 dic: el título ocupaba mucho) */}
            <div className="flex-shrink-0 flex items-center justify-between gap-3" style={{ padding: "3px 20px 7px 16px" }}>
              {/* el modelo en 3D (Yomer, 22 dic) */}
              <span className="flex-shrink-0 flex items-center justify-center" style={{ width: 52, height: 52, borderRadius: 13, background: SURFACE, boxShadow: "var(--st-shadow)" }}>
                <MachineIcon model={model.name} size={48} />
              </span>
              <div className="min-w-0 flex-1 flex items-baseline gap-2">
                <h2 className="truncate" style={{ flexShrink: 0, maxWidth: "100%", margin: 0, ...serif(22, 500), lineHeight: 1.1, letterSpacing: "-0.01em" }}>{model.name}</h2>
                <span className="truncate min-w-0" style={{ fontSize: 13, color: MUTED }}>{cat.name}{zonesOn ? ` · ${zoneName(zone)}` : ""}</span>
              </div>
              <span className="st-num" style={{ ...serif(24, 500), lineHeight: 1, color: t ? INK : "var(--st-faint)" }}>{t}</span>
            </div>
            <div className="overflow-y-auto" style={{ background: SURFACE, borderTop: "1px solid var(--st-row-line)", minHeight: 0 }}>
              {allSingle(model) ? (
                <div>{modelBrands(model).map((b) => renderCounter(cat.id, model, b.id, ""))}</div>
              ) : modelBrands(model).map((b, bi) => (
                <div key={b.id} style={{ borderTop: bi ? "1px solid var(--st-row-line)" : "none" }}>
                  <div className="flex items-end justify-between" style={{ height: 26, padding: "0 16px", fontSize: 11, fontWeight: 600, letterSpacing: "0.1em", color: MUTED }}>
                    <span>{b.label.toUpperCase()}</span><span className="st-num">{brandTotal(cat.id, model, b.id)}</span>
                  </div>
                  {keysFor(model, b.id).map((k) => renderCounter(cat.id, model, b.id, k))}
                </div>
              ))}
            </div>
            <div className="flex-shrink-0 flex gap-2.5" style={{ padding: "10px 16px", paddingBottom: `calc(10px + ${SAFE_BOTTOM})`, borderTop: `1px solid ${LINE}` }}>
              {isReviewed && (
                <button onClick={() => toggleReviewed(cat.id, model.name)} className="linkbtn" style={{ ...ghostBtn, flex: "0 0 auto", padding: "0 18px", fontSize: 15 }}>Quitar revisado</button>
              )}
              <button onClick={done} className="linkbtn flex-1 flex items-center justify-center gap-2" style={{ ...pillBtn, ...INK_GLASS, color: SURFACE }}>
                <Check size={18} strokeWidth={3} /> {isReviewed ? "Listo" : t ? "Listo, revisado" : "No hay ninguna"}
              </button>
            </div>
          </Sheet>
        );
      })()}

      {/* Ocultar modelos (interruptor encendido = oculto, no sale al contar) */}
      {showHidden && (() => {
        /* arriba, los que estuvieron a 0 en todos los últimos conteos; el resto por categoría */
        const always = recentCounts.length ? hideList.filter((x) => x.zeros === recentCounts.length) : [];
        const groups = [
          ...(always.length ? [{ id: "cero", title: recentCounts.length === 1 ? "A 0 en tu último conteo" : `A 0 en tus últimos ${recentCounts.length} conteos`, rows: always, showCat: true }] : []),
          ...CATEGORIES.map((c) => ({ id: c.id, title: c.name, rows: allModels.filter((x) => x.cat.id === c.id && !always.some((y) => y.key === x.key)), showCat: false })),
        ].filter((g) => g.rows.length);
        return (
        <Sheet label="Ocultar modelos" full z={50} onClose={() => setShowHidden(false)}>
          <div className="flex-shrink-0 flex flex-col gap-1.5" style={{ padding: "14px 20px 10px" }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Ocultar modelos</h2>
            <p style={{ margin: 0, fontSize: 15, color: MUTED }}>Apaga los que no tienes en tu tienda. No saldrán al contar.</p>
          </div>
          <div className="flex-1 overflow-y-auto flex flex-col gap-4" style={{ padding: "6px 12px 12px" }}>
            {groups.map((g) => (
              <div key={g.id} role="group" aria-label={g.title} className="flex flex-col gap-1.5">
                <span style={{ fontSize: 13, fontWeight: 600, color: MUTED, padding: "0 8px" }}>{g.title}</span>
                <div style={{ background: SURFACE, borderRadius: 12, boxShadow: "var(--st-shadow)", overflow: "hidden" }}>
                  {g.rows.map(({ cat, m, key }, i) => {
                    const off = isHiddenIn(prefs.hidden, key);
                    const n = modelTotal(cat.id, m);
                    const sub = [g.showCat && cat.name, off && n > 0 && `hoy hay ${n}, sigue visible`].filter(Boolean).join(" · ");
                    return (
                      <button key={key} onClick={() => toggleHidden(key)} role="switch" aria-checked={!off} aria-label={g.showCat ? `${m.name} (${cat.name})` : m.name}
                        className="linkbtn w-full flex items-center gap-3 text-left" style={{ minHeight: 54, padding: "8px 16px", background: "transparent", color: INK, borderTop: i ? "1px solid var(--st-row-line)" : "none" }}>
                        <span className="flex-1 min-w-0 flex flex-col">
                          <span className="truncate" style={{ fontSize: 16, fontWeight: 600, color: off ? MUTED : INK, textDecoration: off ? "line-through" : "none" }}>{m.name}</span>
                          {sub && <span style={{ fontSize: 13, color: MUTED }}>{sub}</span>}
                        </span>
                        <span aria-hidden="true" className="rounded-full flex-shrink-0 relative" style={{ width: 56, height: 32, background: off ? "#D3CCC5" : "var(--st-ok)", transition: "background .15s ease" }}>
                          <span className="rounded-full absolute flex items-center justify-center" style={{ top: 3, left: off ? 3 : 27, width: 26, height: 26, background: SURFACE, color: off ? MUTED : "var(--st-ok-text)", boxShadow: "0 1px 3px rgba(0,0,0,.2)", transition: "left .15s ease" }}>
                            {off ? <EyeOff size={16} /> : <Eye size={16} strokeWidth={3} />}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <p style={{ margin: 0, fontSize: 13, color: MUTED, padding: "0 8px" }}>En el resumen y en WhatsApp todos siguen saliendo, los ocultos a 0, como en GESIMO.</p>
          </div>
          <div className="flex-shrink-0" style={{ padding: "12px 16px", paddingBottom: `calc(16px + ${SAFE_BOTTOM})`, borderTop: `1px solid ${LINE}` }}>
            <button onClick={() => setShowHidden(false)} className="linkbtn w-full" style={primaryBtn}>Listo</button>
          </div>
        </Sheet>
        );
      })()}

      {/* Revisión de modelos */}
      {showReview && (() => {
        const pending = shownModels.filter((x) => !reviewed[x.key]);
        const done = shownModels.filter((x) => reviewed[x.key]);
        return (
          <Sheet label="Revisión de modelos" full onClose={() => setShowReview(false)}>
            <div className="flex-shrink-0 flex flex-col gap-2.5" style={{ padding: "14px 20px 10px" }}>
              <div className="flex items-baseline justify-between">
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Revisión</h2>
                <span className="st-num" style={{ fontSize: 15, fontWeight: 600 }}>{reviewedCount} de {shownCount}</span>
              </div>
              <div aria-hidden="true" className="grid" style={{ gridTemplateColumns: `repeat(${shownCount}, minmax(0, 1fr))`, gap: 4 }}>
                {shownModels.map(({ key }) => <span key={key} className="rounded-full" style={{ height: 5, background: reviewed[key] ? INK : LINE }} />)}
              </div>
              <p style={{ margin: 0, fontSize: 14, color: MUTED }}>Toca un modelo para ir a contarlo. Se marca como revisado al final de cada modelo.</p>
            </div>
            <div className="flex-1 overflow-y-auto flex flex-col gap-3" style={{ padding: "4px 12px 12px" }}>
              {pending.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span style={{ padding: "0 8px", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", color: ACCENT }}>FALTAN</span>
                  <div style={{ background: SURFACE, borderRadius: 12, boxShadow: "var(--st-shadow)", overflow: "hidden" }}>
                    {pending.map(({ cat, m, key }, i) => (
                      <button key={key} onClick={() => goToModel(cat.id, m.name)} aria-label={`Ir a contar ${m.name}`}
                        className="linkbtn w-full flex items-center gap-3 text-left" style={{ minHeight: 60, padding: "0 12px 0 16px", background: "transparent", color: INK, borderTop: i ? "1px solid var(--st-row-line)" : "none" }}>
                        <span className="flex-1 min-w-0 flex flex-col">
                          <span className="truncate" style={{ fontSize: 16, fontWeight: 600 }}>{m.name}</span>
                          <span style={{ fontSize: 13, color: MUTED }}>{cat.name} · <span className="st-num">{modelTotal(cat.id, m)}</span> contadas</span>
                        </span>
                        <span className="flex items-center gap-1 flex-shrink-0" style={{ fontSize: 14, fontWeight: 600 }}>Ir a contar <ChevronRight size={17} style={{ color: MUTED }} /></span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {done.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span style={{ padding: "0 8px", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", color: MUTED }}>REVISADOS</span>
                  <div style={{ background: SURFACE, borderRadius: 12, boxShadow: "var(--st-shadow)", overflow: "hidden" }}>
                    {done.map(({ cat, m, key }, i) => (
                      <button key={key} onClick={() => goToModel(cat.id, m.name)} aria-label={`Ir a ${m.name}`}
                        className="linkbtn w-full flex items-center gap-3 text-left" style={{ minHeight: 50, padding: "0 12px 0 16px", background: "transparent", color: INK, borderTop: i ? "1px solid var(--st-row-line)" : "none" }}>
                        <span className="rounded-full flex items-center justify-center flex-shrink-0" style={{ width: 20, height: 20, ...DONE_DOT, color: SURFACE }}><Check size={12} strokeWidth={3.2} /></span>
                        <span className="flex-1 truncate" style={{ fontSize: 15 }}>{m.name}</span>
                        <span className="st-num" style={{ fontSize: 15, fontWeight: 600 }}>{modelTotal(cat.id, m)}</span>
                        <ChevronRight size={17} style={{ color: MUTED, flexShrink: 0 }} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="flex-shrink-0" style={{ padding: "12px 16px", paddingBottom: `calc(16px + ${SAFE_BOTTOM})`, borderTop: `1px solid ${LINE}` }}>
              <button onClick={() => setShowReview(false)} className="linkbtn w-full" style={primaryBtn}>Seguir contando</button>
            </div>
          </Sheet>
        );
      })()}

      {/* Resumen */}
      {showSummary && (() => {
        // se compara con el último conteo de otro día (no con el que se acaba de guardar hoy)
        const base = vScope === "todo" ? prevEntry : zoneIn(prevEntry, vScope);
        const changes = changesVs(vC, base);
        // los revisados son de la zona activa: el aviso no sale al mirar solo la otra
        // (al guardar empieza otra ronda de revisión: con el conteo ya guardado, o corrigiéndolo, no hay nada que avisar)
        const missing = isSaved || unsaved ? 0 : vScope === "todo" || vScope === zone ? shownCount - reviewedCount : 0;
        const baseDay = prevEntry ? new Date(prevEntry.at).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).toUpperCase() : "";
        return (
          <Sheet label="Resumen" full onClose={closeSummary}>
            <div className="flex-shrink-0 flex flex-col gap-3" style={{ padding: "8px 16px 14px 20px" }}>
              <div className="flex items-center gap-2.5">
                <TallyMark size={26} />
                <span className="flex-1" style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.12em", color: MUTED }}>RESUMEN · {shortToday.toUpperCase()}</span>
                <button onClick={closeSummary} aria-label="Cerrar" className="linkbtn rounded-full flex items-center justify-center"
                  style={{ width: 44, height: 44, border: `1px solid ${LINE}`, background: SURFACE, color: INK }}><X size={20} /></button>
              </div>
              {/* aviso suave, no bloquea: lleva a la revisión, que lista los que faltan */}
              {missing > 0 && (
                <button onClick={() => { setShowSummary(false); setShowReview(true); }}
                  className="linkbtn rounded-full flex items-center gap-2 text-left"
                  style={{ minHeight: 44, padding: "0 14px 0 16px", fontSize: 14, border: `1px solid ${LINE}`, background: SURFACE, color: INK }}>
                  <span aria-hidden="true" className="rounded-full flex-shrink-0" style={{ width: 7, height: 7, background: "var(--st-warn)" }} />
                  <span className="flex-1 min-w-0 truncate">{missing === 1 ? "Falta 1" : `Faltan ${missing}`} {bothZones ? `en ${zoneName(zone)}` : "por revisar"}</span>
                  <span className="flex items-center gap-1 flex-shrink-0" style={{ fontWeight: 700 }}>{missing === 1 ? "Ver cuál" : "Ver cuáles"} <ChevronRight size={15} style={{ color: MUTED }} /></span>
                </button>
              )}
              <div className="flex items-baseline gap-2.5">
                <span style={{ ...serif(80, 500), lineHeight: 0.9, letterSpacing: "-0.03em" }}>{vTotal}</span>
                <span style={{ ...serif(19, 500, true) }}>máquinas</span>
                {vScope !== "todo" && <span style={{ fontSize: 14, fontWeight: 600, color: MUTED }}>· {zoneName(vScope).toLowerCase()}</span>}
              </div>
              {bothZones && (
                <div role="group" aria-label="Qué enviar" className="flex rounded-full self-start" style={{ padding: 3, background: LINE }}>
                  {[["todo", "Todo", grandTotal], ...ZONES.map(([z, n]) => [z, n, zoneSum(z)])].map(([id, label, n]) => (
                    <button key={id} onClick={() => setScope(id)} aria-pressed={vScope === id}
                      className="linkbtn rounded-full flex items-center gap-1.5"
                      style={{ height: 36, padding: "0 14px", fontSize: 13.5, fontWeight: 600, background: vScope === id ? SURFACE : "transparent", color: vScope === id ? INK : "#4A4347" }}>
                      {label}<span className="st-num" style={{ color: MUTED }}>{n}</span>
                    </button>
                  ))}
                </div>
              )}
              {vTotal > 0 && (
                <div role="img" aria-label={`Una marca por máquina: ${CATEGORIES.map((c) => `${vCat(c)} ${c.name}`).join(", ")}`} className="flex flex-wrap items-center" style={{ gap: 4 }}>
                  {renderDots(vC)}
                </div>
              )}
              <div className="flex flex-wrap" style={{ gap: 16, fontSize: 13, color: MUTED }}>
                {sections.map((sec) => <span key={sec.id}>{sec.name} <b className="st-num" style={{ color: INK }}>{sec.total}</b></span>)}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto flex flex-col gap-3" style={{ padding: "0 16px 40px" }}>
              {base && (
                <div className="flex flex-col gap-2" style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 16, padding: "12px 16px" }}>
                  <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.1em", color: MUTED }}>QUÉ HA CAMBIADO DESDE EL {baseDay}</span>
                  {changes.length === 0 ? (
                    <span style={{ fontSize: 14, color: MUTED }}>Sin cambios en las máquinas.</span>
                  ) : (
                    <div className="grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 18, rowGap: 6, fontSize: 14 }}>
                      {changes.slice(0, 9).map((ch) => (
                        <span key={ch.name} className="flex justify-between gap-2 min-w-0">
                          <span className="truncate">{ch.name}</span>
                          <b className="st-num" style={{ color: ch.d > 0 ? "var(--st-ok-text)" : "var(--st-danger)" }}>{ch.d > 0 ? `+${ch.d}` : `−${-ch.d}`}</b>
                        </span>
                      ))}
                      {changes.length > 9 ? <span style={{ color: MUTED }}>y {changes.length - 9} más</span> : <span style={{ color: MUTED }}>Resto sin cambios</span>}
                    </div>
                  )}
                </div>
              )}
              <div className="flex items-center justify-between">
                <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.1em", color: MUTED }}>DETALLE</span>
                {renderSegmented()}
              </div>
              {renderSummaryBody(vC, vX)}
            </div>

            <div className="flex-shrink-0 relative flex flex-col gap-2.5" style={{ marginTop: -26, padding: "26px 12px 0", paddingBottom: `calc(14px + ${SAFE_BOTTOM})`, background: `linear-gradient(180deg, transparent, ${PAPER} 26px)` }}>
              {isSaved ? (
                <button onClick={() => { if (Date.now() - savedAtRef.current < 800) return; pulseRef.current = false; setShowSummary(false); setUndo(null); setShowHistory(true); setOpenEntry(lastEntry.id); syncNow(); track("historyOpens"); }}
                  className="linkbtn w-full flex items-center text-left" style={{ height: 64, borderRadius: 22, padding: "0 16px 0 11px", gap: 12, ...SEND_GLASS }}>
                  <span aria-hidden="true" className="flex justify-center flex-shrink-0" style={{ width: 42 }}>
                    <span className="saved-in rounded-full flex items-center justify-center" style={{ width: 32, height: 32, ...DONE_DOT, color: SURFACE }}><Check size={18} /></span>
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col" style={{ gap: 1 }}>
                    <span style={{ fontSize: 17, fontWeight: 650, lineHeight: 1.2 }}>Conteo guardado</span>
                    <span className="st-num truncate" style={{ fontSize: 13, color: MUTED }}>Hoy, {fmtTime(lastEntry.at)} · Ver guardados</span>
                  </span>
                  <ChevronRight size={17} style={{ color: MUTED, flexShrink: 0 }} />
                </button>
              ) : (
                <button onClick={withName(() => saveToHistory("guardar"))} aria-label="Guardar conteo"
                  className="linkbtn w-full flex items-center text-left" style={{ height: 64, borderRadius: 22, padding: "0 16px 0 11px", gap: 12, ...SAVE_PLUM }}>
                  <span aria-hidden="true" className="rounded-full flex items-center justify-center flex-shrink-0" style={{ width: 42, height: 42, background: "rgba(255,255,255,.16)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.25)" }}><Bookmark size={22} /></span>
                  <span className="flex-1 min-w-0 flex flex-col" style={{ gap: 1 }}>
                    <span style={{ fontSize: 17, fontWeight: 650, lineHeight: 1.2 }}>Guardar conteo</span>
                    {/* se guarda siempre el conteo entero, aunque se esté mirando solo una zona */}
                    <span className="st-num truncate" style={{ fontSize: 13, opacity: .85 }}>{grandTotal} {grandTotal === 1 ? "máquina" : "máquinas"} · {unsaved ? "cambios sin guardar" : shortToday}</span>
                  </span>
                </button>
              )}
              <div className="grid grid-cols-3 gap-2">
                <a href={waUrl} target="_blank" rel="noopener noreferrer"
                  onClick={(e) => { if (nickRef.current) { saveToHistory("whatsapp"); return; } withName(() => { saveToHistory("whatsapp"); window.open(`https://wa.me/?text=${encodeURIComponent(buildWhatsAppText())}`, "_blank", "noopener"); })(e); }}
                  className="linkbtn flex flex-col items-center justify-center" style={{ ...sendTile, textDecoration: "none" }}><WhatsApp size={25} />WhatsApp</a>
                {[
                  { onClick: withName(() => copySummary()), done: copied, label: "Copiar", doneLabel: "Copiado", Icon: Copy },
                  { onClick: withName(() => shareImage()), done: imgDone, label: "Imagen", doneLabel: "Lista", Icon: Picture },
                ].map((a) => (
                  <button key={a.label} onClick={a.onClick} className="linkbtn flex flex-col items-center justify-center" style={sendTile}>
                    {a.done ? <Check size={25} style={{ color: "var(--st-ok)" }} /> : <a.Icon size={25} />}{a.done ? a.doneLabel : a.label}
                  </button>
                ))}
              </div>
              {lastEntry && !nick && dayKey(lastEntry.at) === todayKey && (
                <button onClick={() => { setNickDraft(""); setShowNick(true); }}
                  className="linkbtn w-full flex items-center justify-center gap-1.5" style={{ height: 36, marginTop: -2, marginBottom: -6, fontSize: 13.5, fontWeight: 600, color: "var(--st-warn)", background: "transparent", whiteSpace: "nowrap" }}>
                  <User size={15} /> Guardado sin nombre, solo aquí · Poner nombre
                </button>
              )}
            </div>
          </Sheet>
        );
      })()}

      {/* Historial */}
      {showHistory && !flow && (() => {
        const idx = visibleHistory.findIndex((h) => h.id === openEntry);
        const entry = idx >= 0 ? visibleHistory[idx] : null;
        const close = () => { setShowHistory(false); setOpenEntry(null); };
        return (
          <Sheet label={entry ? (flow ? "Conteo registrado" : "Conteo guardado") : HIST} full onClose={close}>
            {entry ? (
              <>
                <div className="flex-shrink-0 flex flex-col gap-3" style={{ padding: "8px 16px 14px" }}>
                  <div className="flex items-center gap-2.5">
                    <button onClick={() => setOpenEntry(null)} aria-label={`Volver a ${HIST}`} className="linkbtn rounded-full flex items-center justify-center flex-shrink-0"
                      style={{ width: 44, height: 44, border: `1px solid ${LINE}`, background: SURFACE, color: INK }}><ChevronLeft size={20} /></button>
                    <div className="flex-1 min-w-0 flex flex-col">
                      <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.12em", color: MUTED }}>CONTEO GUARDADO</span>
                      <span className="truncate" style={{ fontSize: 17, fontWeight: 650 }}>{fmtDateTime(entry.at)}</span>
                    </div>
                    {SHEETS_URL && (
                      <span className="flex items-center gap-1.5 flex-shrink-0" style={{ fontSize: 12, color: entry.synced ? MUTED : "var(--st-warn)" }}>
                        <span aria-hidden="true" className="rounded-full" style={{ width: 7, height: 7, background: entry.synced ? "var(--st-ok)" : "var(--st-warn)" }} />
                        {entry.synced ? "En Sheets" : "Pendiente"}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-2.5">
                    <span style={{ ...serif(64, 500), lineHeight: 0.9, letterSpacing: "-0.03em" }}>{entry.total}</span>
                    <span style={{ ...serif(17, 500, true) }}>máquinas</span>
                    <span className="ml-auto" style={{ fontSize: 13, color: MUTED }}>
                      {CATEGORIES.map((c, i) => <span key={c.id}>{i > 0 && " · "}{c.name} <b className="st-num" style={{ color: INK }}>{entry.cats?.[c.id] ?? catTotalIn(entry.counts, c)}</b></span>)}
                    </span>
                  </div>
                  {entry.zoneTotals && entry.zoneTotals.dentro > 0 && entry.zoneTotals.fuera > 0 && (
                    <div style={{ fontSize: 13, color: MUTED }}>
                      {ZONES.map(([z, n], i) => <span key={z}>{i > 0 && " · "}{n} <b className="st-num" style={{ color: INK }}>{entry.zoneTotals[z]}</b></span>)}
                    </div>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto flex flex-col gap-3" style={{ padding: "0 16px 16px" }}>
                  <div className="flex justify-end">{renderSegmented()}</div>
                  {renderSummaryBody(entry.counts, entry.extras || [])}
                </div>
                <div className="flex-shrink-0 flex flex-col gap-2.5" style={{ padding: "12px 16px", paddingBottom: `calc(16px + ${SAFE_BOTTOM})`, borderTop: `1px solid ${LINE}` }}>
                  <button onClick={() => askOrDelete(entry.id, () => setOpenEntry(null))} className="linkbtn w-full flex items-center justify-center gap-2"
                    style={{ ...dangerBtn, height: 48, fontSize: 15, ...(confirmDel === entry.id ? { borderWidth: 2, fontWeight: 700 } : {}) }}>
                    <Trash2 size={17} /> {confirmDel === entry.id ? "¿Seguro? Toca otra vez para eliminar" : "Eliminar este conteo"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex-shrink-0 flex flex-col gap-2.5" style={{ padding: "8px 16px 14px", borderBottom: `1px solid ${LINE}` }}>
                  <div className="flex items-center gap-2.5">
                    <h2 className="flex-1 truncate" style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em" }}>{HIST}</h2>
                    <button onClick={close} aria-label="Cerrar" className="linkbtn rounded-full flex items-center justify-center flex-shrink-0"
                      style={{ width: 44, height: 44, border: `1px solid ${LINE}`, background: SURFACE, color: INK }}><X size={20} /></button>
                  </div>
                  <div className="flex items-center gap-2" style={{ fontSize: 13, color: MUTED }}>
                    {syncDot ? <span aria-hidden="true" className="rounded-full" style={{ width: 8, height: 8, background: syncDot }} /> : (syncState === "off" ? <CloudOff size={14} /> : <Cloud size={14} />)}
                    <span className="flex-1">{syncText}</span>
                    <span className="st-num">{visibleHistory.length} conteos</span>
                  </div>
                  {!nick && SHEETS_URL && visibleHistory.length > 0 && (
                    <button onClick={() => { setNickDraft(""); setShowNick(true); }} className="linkbtn w-full flex items-center gap-2.5 text-left"
                      style={{ padding: "10px 12px", borderRadius: 12, background: SURFACE, border: `1px solid ${LINE}`, color: INK }}>
                      <User size={18} />
                      <span className="flex-1 min-w-0" style={{ fontSize: 13.5, lineHeight: 1.35 }}>Se {flow ? "registraron" : "guardaron"} sin nombre. Pon tu nombre y se firman con él y se suben a Sheets.</span>
                      <span style={{ fontSize: 14, fontWeight: 650 }}>Poner</span>
                    </button>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto flex flex-col gap-2" style={{ padding: "14px 12px", paddingBottom: `calc(24px + ${SAFE_BOTTOM})` }}>
                  {visibleHistory.length === 0 && (
                    <p className="text-sm text-center py-6" style={{ color: MUTED }}>{flow ? "Todavía no hay conteos. Aparecen aquí al registrarlos." : "Todavía no hay resúmenes guardados. Aparecen aquí al tocar «Guardar conteo» o al enviar el resumen."}</p>
                  )}
                  {visibleHistory.map((h, i) => {
                    const before = visibleHistory[i + 1];
                    const d = before ? h.total - before.total : null;
                    return (
                      <div key={h.id} className="flex items-stretch" style={{ background: SURFACE, borderRadius: 12, boxShadow: "var(--st-shadow)" }}>
                        <button onClick={() => setOpenEntry(h.id)} className="linkbtn flex-1 min-w-0 flex flex-col gap-1.5 text-left"
                          style={{ padding: "12px 4px 12px 16px", color: INK, background: "transparent" }}>
                          <span style={{ fontSize: 16, fontWeight: 650 }}>{dayLabel(h.at)}, <span className="st-num">{fmtTime(h.at)}</span></span>
                          <span className="flex items-baseline gap-2 w-full">
                            <span className="st-num" style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1 }}>{h.total}</span>
                            <span style={{ fontSize: 13, color: MUTED }}>máq.</span>
                            {d !== null && <span className="st-num" style={{ fontSize: 13, fontWeight: 700, color: d > 0 ? "var(--st-ok-text)" : d < 0 ? "var(--st-danger)" : MUTED }}>{d === 0 ? "=" : d > 0 ? `+${d}` : `−${-d}`}</span>}
                            <span className="ml-auto truncate" style={{ fontSize: 12, color: MUTED }}>
                              {CATEGORIES.map((c) => `${c.name.slice(0, 1)} ${h.cats?.[c.id] ?? catTotalIn(h.counts, c)}`).join(" · ")}{h.extrasTotal ? ` · Otros ${h.extrasTotal}` : ""}
                            </span>
                          </span>
                          {SHEETS_URL && (
                            <span className="flex items-center gap-1.5" style={{ fontSize: 12, color: h.synced ? MUTED : "var(--st-warn)" }}>
                              <span aria-hidden="true" className="rounded-full" style={{ width: 6, height: 6, background: h.synced ? "var(--st-ok)" : "var(--st-warn)" }} />
                              {h.synced ? "En Sheets" : "Pendiente de enviar"}
                            </span>
                          )}
                        </button>
                        {confirmDel === h.id ? (
                          <button aria-label={`Confirmar: eliminar el conteo del ${fmtDateTime(h.at)}`} onClick={() => askOrDelete(h.id)}
                            className="linkbtn rounded-full flex items-center gap-1.5 flex-shrink-0 self-center"
                            style={{ height: 38, padding: "0 12px", marginRight: 6, border: "1.5px solid var(--st-danger)", color: "var(--st-danger)", background: "transparent", fontSize: 13.5, fontWeight: 700 }}>
                            <Trash2 size={15} /> ¿Eliminar?
                          </button>
                        ) : (
                          <button aria-label={`Eliminar conteo del ${fmtDateTime(h.at)}`} onClick={() => askOrDelete(h.id)}
                            className="linkbtn flex items-center justify-center flex-shrink-0" style={{ width: 48, color: MUTED, background: "transparent" }}>
                            <Trash2 size={18} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {visibleHistory.length > 0 && nick && (
                    <p style={{ margin: "6px 8px 0", fontSize: 13, color: MUTED }}>{flow ? "Aquí quedan los conteos que registras." : "Los conteos se guardan solos al guardar el resumen o al reiniciar."} Esta lista es de este móvil: nadie más la ve, aunque use el mismo nombre.</p>
                  )}
                </div>
              </>
            )}
          </Sheet>
        );
      })()}

      {/* Quitar producto extra */}
      {removeExtraName && (
        <Sheet label="Quitar producto" z={50} onClose={() => setRemoveExtraName(null)}>
          <div className="flex flex-col gap-3.5" style={{ padding: "14px 20px", paddingBottom: `calc(24px + ${SAFE_BOTTOM})` }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>¿Quitar «{removeExtraName}»?</h2>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.45, color: MUTED }}>Se elimina de Otros productos y se borra su conteo.</p>
            <div className="flex gap-2.5">
              <button onClick={() => setRemoveExtraName(null)} className="linkbtn flex-1" style={{ ...pillBtn, ...INK_GLASS, color: PAPER }}>Cancelar</button>
              <button onClick={() => removeExtra(removeExtraName)} className="linkbtn flex-1" style={dangerBtn}>Quitar</button>
            </div>
          </div>
        </Sheet>
      )}

      {/* Seguir con el último conteo */}
      {offerLoad && !showNick && (
        <Sheet label="Seguir con el último conteo" z={50} onClose={() => {}}>
          <div className="flex flex-col gap-3.5" style={{ padding: "14px 20px", paddingBottom: `calc(24px + ${SAFE_BOTTOM})` }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>¿Seguir con el último conteo?</h2>
            <div className="flex items-center gap-3" style={{ background: SURFACE, borderRadius: 12, padding: "14px 16px", boxShadow: "var(--st-shadow)" }}>
              <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span className="truncate" style={{ fontSize: 15, fontWeight: 650 }}>{offerLoad.nick || nick} · {dayLabel(offerLoad.at).toLowerCase()}, <span className="st-num">{fmtTime(offerLoad.at)}</span></span>
                {SHEETS_URL && <span className="flex items-center gap-1.5" style={{ fontSize: 13, color: MUTED }}><span aria-hidden="true" className="rounded-full" style={{ width: 6, height: 6, background: "var(--st-ok)" }} />Desde Google Sheets</span>}
              </span>
              <span className="st-num" style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.03em" }}>{offerLoad.total}</span>
            </div>
            <p style={{ margin: 0, fontSize: 14, color: MUTED }}>
              {grandTotal + extrasTotal > 0 ? "Reemplaza lo que hay ahora en el contador. Se puede deshacer." : "Se carga en el contador para seguir contando."}
            </p>
            <div className="flex gap-2.5">
              <button onClick={() => { markSeen(offerLoad.id); setOfferLoad(null); }} className="linkbtn flex-1" style={ghostBtn}>
                {grandTotal + extrasTotal > 0 ? "Dejar como está" : "Empezar de cero"}
              </button>
              <button onClick={() => { loadEntry(offerLoad); setOfferLoad(null); }} className="linkbtn flex-1" style={primaryBtn}>Cargar</button>
            </div>
          </div>
        </Sheet>
      )}

      {/* Nombre: se pide al guardar el primer conteo (o desde «Más») */}
      {showNick && (() => {
        const signing = !nick && !!pendingRef.current;
        const close = () => { pendingRef.current = null; setShowNick(false); };
        // «Ahora no»: se hace lo que se estaba haciendo, sin nombre, y no se vuelve a preguntar hoy
        const skip = () => { const next = pendingRef.current; skippedNameRef.current = true; close(); if (next) next(); };
        const ok = nickDraft.trim().length >= 2;
        return (
          <Sheet label={signing ? "¿Quién firma el conteo?" : "Tu nombre"} z={50} onClose={close}>
            <div className="flex flex-col gap-3.5" style={{ padding: "14px 20px", paddingBottom: `calc(24px + ${SAFE_BOTTOM})` }}>
              <h2 style={{ margin: 0, ...serif(26, 600), letterSpacing: "-0.01em" }}>{signing ? "¿Quién firma el conteo?" : "Tu nombre"}</h2>
              <label htmlFor="st-apodo" style={{ fontSize: 15, color: MUTED, lineHeight: 1.45 }}>
                {signing ? `Sale en el resumen como «Contado por» y ${flow ? "junta tus conteos" : "guarda tus conteos juntos"}. Solo se pregunta una vez.` : "Sale en el resumen como «Contado por»."}
              </label>
              <input
                id="st-apodo"
                autoFocus
                value={nickDraft}
                onChange={(e) => setNickDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && ok) applyNick(); }}
                placeholder="Tu nombre"
                autoComplete="given-name"
                maxLength={30}
                className="inp w-full rounded-full"
                style={{ height: 52, padding: "0 18px", border: `1.5px solid ${INK}`, background: SURFACE, color: INK, fontSize: 17 }}
              />
              <p style={{ margin: 0, fontSize: 13, color: MUTED, lineHeight: 1.45 }}>Tus conteos van con este móvil, no con el nombre: si otra persona escribe el mismo, no los ve.</p>
              <div className="flex gap-2.5">
                <button onClick={signing ? skip : close} className="linkbtn flex-1" style={ghostBtn}>{signing ? "Ahora no" : "Cancelar"}</button>
                <button onClick={applyNick} disabled={!ok} className="linkbtn flex-1" style={{ ...primaryBtn, opacity: ok ? 1 : 0.5 }}>
                  {signing && !flow ? "Guardar" : "Listo"}
                </button>
              </div>
            </div>
          </Sheet>
        );
      })()}

      {/* Reiniciar */}
      {showReset && flow && left && (
        <Sheet label={left.fix ? "Descartar los cambios" : "Descartar el conteo sin registrar"} z={50} onClose={() => setShowReset(false)}>
          <div className="flex flex-col gap-3.5" style={{ padding: "14px 20px", paddingBottom: `calc(24px + ${SAFE_BOTTOM})` }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{left.fix ? "¿Descartar los cambios?" : "¿Descartar el conteo sin registrar?"}</h2>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.45, color: MUTED }}>
              {left.fix ? <>El conteo de hoy vuelve a <b className="st-num" style={{ color: INK }}>{lastEntry.total}</b> {lastEntry.total === 1 ? "máquina" : "máquinas"}, como lo registraste.</> : <>{left.n === 1 ? "Se borra" : "Se borran"} <b className="st-num" style={{ color: INK }}>{left.n}</b> {left.boxes ? (left.n === 1 ? "caja escaneada" : "cajas escaneadas") : (left.n === 1 ? "máquina" : "máquinas")}{alsoLeft > 0 && <> y <b className="st-num" style={{ color: INK }}>{alsoLeft}</b> {alsoLeft === 1 ? "máquina" : "máquinas"} que ya habías sumado</>}. Lo que ya está en el Historial no cambia.</>}
            </p>
            <div className="flex gap-2.5">
              <button onClick={() => setShowReset(false)} className="linkbtn flex-1" style={{ ...pillBtn, ...INK_GLASS, color: PAPER }}>Cancelar</button>
              <button onClick={dropLeft} className="linkbtn flex-1" style={dangerBtn}>Descartar</button>
            </div>
          </div>
        </Sheet>
      )}
      {showReset && !flow && (
        <Sheet label="Reiniciar el conteo" z={50} onClose={() => setShowReset(false)}>
          <div className="flex flex-col gap-3.5" style={{ padding: "14px 20px", paddingBottom: `calc(24px + ${SAFE_BOTTOM})` }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>¿Reiniciar el conteo?</h2>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.45, color: MUTED }}>
              El conteo actual (<b className="st-num" style={{ color: INK }}>{grandTotal}</b> máquinas) se guarda en Resúmenes guardados y todo vuelve a 0, también los modelos revisados.
            </p>
            <div className="flex gap-2.5">
              <button onClick={() => setShowReset(false)} className="linkbtn flex-1" style={{ ...pillBtn, ...INK_GLASS, color: PAPER }}>Cancelar</button>
              <button onClick={doReset} className="linkbtn flex-1" style={dangerBtn}>Reiniciar</button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
    </>
  );
}

/* para los tests (src/__tests__): la lógica pura del recuento */
export { DEFAULT_HIDDEN, isHiddenIn, CATEGORIES, BRANDS, keysFor, buildCounts, modelTotalIn, catTotalIn, linesOf, swatchFor, TallyMark, REGISTRAR_DEVICES, REGISTRAR_KEY, shortHash };
