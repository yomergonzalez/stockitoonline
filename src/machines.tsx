import { useState } from "react";

/* Cafeteras en 3D (Yomer, 22 dic 2026): modeladas desde cero mirando las fotos oficiales, sin logos.
   Los modelos y el script que genera las imágenes están en tools/machines3d/ (una imagen por modelo y color).
   Las siluetas de abajo quedan de reserva: sin conexión si la imagen no está en caché, o para un modelo sin 3D. */
const slug = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const IMAGES = Object.fromEntries(
  Object.entries(import.meta.glob("./machines3d/*.webp", { eager: true, query: "?url", import: "default" }))
    .map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -5), url]),
);
/* color con el que sale un modelo cuando no se pide ninguno (hoja «Modelo a modelo») */
const DEFAULT_COLOR = {
  "Essenza Mini": "Lima", Inissia: "Roja", Pop: "Mint", Next: "Roja", Plus: "Roja", Lattissima: "Blanca",
  "Bundle Pop + Travel Mug": "Blanca", "Vertuo Up": "Blue",
};
export const machineImage = (model, color) =>
  IMAGES[`${slug(model)}--${slug(color)}`] || IMAGES[`${slug(model)}--${slug(DEFAULT_COLOR[model])}`] || IMAGES[slug(model)] || null;

/* las pide en segundo plano: en el escáner la tarjeta dura poco y la imagen tiene que estar ya, y así
   el service worker las guarda para cuando no hay cobertura */
export const preloadMachines = () => { for (const url of Object.values(IMAGES)) new Image().src = url as string; };

/* Siluetas (Yomer, 20 dic 2026): dibujos propios y simples, trazo redondeado tipo Phosphor.
   No son calcos de fotos ni llevan logos. Cuerpo «b» relleno con el color de la máquina (tint), líneas «l» en tinta.
   viewBox 64×64. `draw` anima el trazo y luego el relleno (al leer una caja en el escáner). */

const P = (d) => ["l", d];
const B = (d) => ["b", d];
const TRAY = (x1, x2, y = 49) => P(`M${x1} ${y} h${x2 - x1} v4 h-${x2 - x1}z`);
const CUP = (x, y = 37) => P(`M${x - 4} ${y} h8 l-1.2 7 h-5.6z`);

const SHAPES = {
  "Essenza Mini": [
    B("M17 22 L44 16 q5-1 5 4 v29 h-32z"),
    P("M17 30 h32"), P("M29 30 v3 M35 30 v3"), CUP(32, 37),
    TRAY(13, 52),
  ],
  Inissia: [
    B("M24 9 h16 q5 0 5 5 v35 h-26 v-35 q0-5 5-5z"),
    P("M23 9 l3-3 h12 l3 3"), P("M19 22 h26"), P("M29 22 v4 M35 22 v4"), CUP(32, 33),
    TRAY(14, 50),
  ],
  Pixie: [
    B("M19 10 h26 q2 0 2 2 v37 h-30 v-37 q0-2 2-2z"),
    P("M40 10 v39"), P("M24 10 v-3 h10 v3"), P("M17 22 h23"), P("M26 22 v3 M31 22 v3"), CUP(28.5, 34),
    TRAY(13, 51),
  ],
  CitiZ: [
    B("M39 12 h8 q3 0 3 3 v34 h-14 v-34 q0-3 3-3z"),
    B("M12 12 h27 v14 h-27 q-3 0-3-3 v-8 q0-3 3-3z"),
    P("M33 26 v23"), P("M43 18 v12"), P("M20 26 v3 M24 26 v3"), CUP(22, 36),
    TRAY(9, 52),
  ],
  "Lattissima Touch": [
    B("M27 7 h18 q5 0 5 5 v37 h-28 v-37 q0-5 5-5z"),
    P("M22 20 h28"), P("M33 13 h10"), P("M34 20 v4 M38 20 v4"), CUP(36, 33),
    P("M8 30 h11 v18 q0 2-2 2 h-7 q-2 0-2-2z"), P("M8 30 v-3 h11 v3 M13 27 v-5 q0-3 3-3 h6"),
    P("M20 49 h32 v4 h-32z"),
  ],
  "Lattissima One": [
    B("M22 7 h20 q5 0 5 5 v37 h-30 v-37 q0-5 5-5z"),
    P("M17 20 h30"), P("M27 13 h10"), P("M30 20 v4 M34 20 v4"),
    P("M26 32 h12 v12 q0 2-2 2 h-8 q-2 0-2-2z"), P("M38 35 h2 q2 0 2 2 v3 q0 2-2 2 h-2"),
    TRAY(13, 51),
  ],
  Pop: [
    B("M17 20 h30 q5 0 5 5 v24 h-40 v-24 q0-5 5-5z"),
    P("M20 20 q12-12 24 0"), P("M28 20 v-2 h8 v2"), P("M27 30 h10 M30 30 v3 M34 30 v3"), CUP(32, 38),
    TRAY(10, 54),
  ],
  Next: [
    B("M21 22 h22 q2 0 2 2 v25 h-26 v-25 q0-2 2-2z"),
    P("M19 22 q13-17 26 0"), P("M19 28 h26"), P("M30 28 v3 M34 28 v3"), CUP(32, 37),
    P("M41 32 v10"), TRAY(14, 50),
  ],
  Plus: [
    B("M41 14 h7 q3 0 3 3 v32 h-13 v-32 q0-3 3-3z"),
    B("M13 24 h25 v25 h-25z"),
    P("M13 24 q0-9 11-9 h14"), P("M13 30 h25"), P("M24 30 v3 M28 30 v3"), CUP(26, 38),
    TRAY(9, 54),
  ],
  Lattissima: [
    B("M26 18 h20 q4 0 4 4 v27 h-28 v-27 q0-4 4-4z"),
    P("M24 18 q12-14 24 0"), P("M22 27 h28"), P("M34 27 v3 M38 27 v3"), CUP(36, 36),
    P("M8 30 h11 v18 q0 2-2 2 h-7 q-2 0-2-2z"), P("M8 30 v-3 h11 v3 M13 27 v-4 q0-3 3-3 h6"),
    P("M20 49 h32 v4 h-32z"),
  ],
  "Bundle Pop + Travel Mug": [
    B("M10 24 h24 q4 0 4 4 v21 h-32 v-21 q0-4 4-4z"),
    P("M12 24 q10-10 20 0"), P("M17 33 h8 M19 33 v3 M23 33 v3"),
    TRAY(4, 40),
    B("M45 26 h10 l-1.5 25 h-7z"), P("M44 22 h12 v4 h-12z"), P("M47 34 h8"),
  ],
  "Vertuo Up": [
    B("M18 26 h28 q3 0 3 3 v20 h-34 v-20 q0-3 3-3z"),
    P("M22 26 a10 10 0 0 1 20 0"), P("M32 16 v-2"), P("M18 32 h31"), P("M30 32 v3 M34 32 v3"), CUP(32, 39),
    TRAY(12, 52),
  ],
};
/* cualquier modelo nuevo sin dibujo: cafetera genérica */
const GENERIC = [
  B("M20 12 h24 q4 0 4 4 v33 h-32 v-33 q0-4 4-4z"),
  P("M16 22 h32"), P("M30 22 v3 M34 22 v3"), CUP(32, 34),
  TRAY(12, 52),
];
const UNKNOWN = [
  ["d", "M18 12 h28 q5 0 5 5 v30 q0 5-5 5 h-28 q-5 0-5-5 v-30 q0-5 5-5z"],
  ["q", "M26 26 q0-6 6-6 q6 0 6 5.5 q0 3.5-4 5 q-2 1-2 4"],
];

/* colores muy oscuros (negra, negro mate) se aclaran un poco para que se vean las líneas de tinta */
const readable = (hex) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return hex;
  const n = parseInt(m[1], 16), rgb = [n >> 16, (n >> 8) & 255, n & 255];
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  if (lum >= 0.2) return hex;
  const k = 0.4;
  return "#" + rgb.map((c) => Math.round(c + (255 - c) * k).toString(16).padStart(2, "0")).join("");
};

export const hasMachineShape = (model) => !!SHAPES[model];

export const MACHINE_CSS = `
.mc-draw .mc-l, .mc-draw .mc-b { stroke-dasharray: 1; stroke-dashoffset: 1; animation: mc-trace .45s cubic-bezier(.4,0,.2,1) forwards; }
.mc-draw .mc-b { fill-opacity: 0; animation: mc-trace .45s cubic-bezier(.4,0,.2,1) forwards, mc-fill .3s ease .38s forwards; }
.mc-in { animation: mc-in .5s cubic-bezier(.2,1.3,.4,1) both; transform-origin: 50% 90%; }
.mc-pop { animation: mc-pop .42s cubic-bezier(.2,1.4,.4,1) both; }
.mc-wobble { animation: mc-wob .7s ease-in-out both; transform-origin: 50% 80%; }
@keyframes mc-trace { to { stroke-dashoffset: 0; } }
@keyframes mc-fill { to { fill-opacity: 1; } }
@keyframes mc-in { from { transform: translateY(-14%) scale(.7); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes mc-pop { from { transform: scale(.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@keyframes mc-wob { 0% { transform: scale(.6) rotate(0); opacity: 0; } 30% { transform: scale(1) rotate(-8deg); opacity: 1; } 55% { transform: rotate(6deg); } 80% { transform: rotate(-3deg); } 100% { transform: rotate(0); } }
@media (prefers-reduced-motion: reduce) {
  .mc-draw .mc-l, .mc-draw .mc-b { animation: none; stroke-dashoffset: 0; fill-opacity: 1; }
  .mc-in, .mc-pop, .mc-wobble { animation: none; }
}`;

/* model: nombre del modelo (como en CATEGORIES) o "?" para un código desconocido.
   color: el de la caja («Mint»); sin él, el color de muestra. `draw` la anima al entrar. */
export function MachineIcon({ model, color = "", tint, size = 40, draw = false, ink }: any) {
  const src = model === "?" ? null : machineImage(model, color);
  const [failed, setFailed] = useState(null);
  if (!src || failed === src) return <Silhouette model={model} tint={tint} size={size} draw={draw} ink={ink} />;
  return (
    <img key={src} src={src} alt="" aria-hidden="true" width={size} height={size} draggable={false} className={draw ? "mc-in" : undefined}
      onError={() => setFailed(src)} style={{ display: "block", width: size, height: size, objectFit: "contain" }} />
  );
}

function Silhouette({ model, tint = "#E8E3DD", size = 40, draw = false, ink = "#1E1A1D" }) {
  const sw = 2.2;
  if (model === "?") {
    return (
      <svg aria-hidden="true" viewBox="0 0 64 64" width={size} height={size} style={{ color: ink, display: "block" }}>
        <path d={UNKNOWN[0][1]} fill="none" stroke="currentColor" strokeWidth={sw} strokeDasharray="4 4" />
        <path d={UNKNOWN[1][1]} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="32" cy="41" r="1.9" fill="currentColor" />
      </svg>
    );
  }
  const parts = SHAPES[model] || GENERIC;
  const fill = readable(tint);
  return (
    <svg aria-hidden="true" className={draw ? "mc-draw" : undefined} viewBox="0 0 64 64" width={size} height={size} style={{ color: ink, display: "block" }}>
      {parts.map(([k, d], i) => (
        <path key={i} className={k === "b" ? "mc-b" : "mc-l"} d={d} pathLength={1}
          fill={k === "b" ? fill : "none"} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round"
          style={draw ? { animationDelay: k === "b" ? "0s" : `${0.08 + i * 0.03}s` } : undefined} />
      ))}
    </svg>
  );
}
