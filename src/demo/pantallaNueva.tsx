// @ts-nocheck
/* Piezas de la pantalla nueva del escáner (Yomer, 26 dic 2026): lista arriba con filas de dos alturas, cámara abajo y
   botones redondos de cristal encima de la imagen. La ven todos los móviles desde el 26 dic (ver useNewScreen). */
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Minus, Package, Plus, Storefront } from "@phosphor-icons/react";
import { BRANDS, swatchFor, shortHash } from "../InventarioNespresso";
import { GlassScroll } from "../cristal";
import { MachineIcon } from "../machines";
import { targetKey, targetLabel } from "./scanLogic";

const INK = "#1E1A1D", MUTED = "#625A60", FAINT = "#8C8389", ACCENT = "#5E2750", LINE = "1px solid rgba(30,26,29,.07)";

/* ¿pantalla nueva (y con ella el flujo nuevo)? Para todos desde el 26 dic 2026 (Yomer).
   Vuelta atrás para todos: FOR_ALL = false y publicar; Yomer y Carlos siguen con la nueva. Por eso a quien le llega por
   defecto no se le guarda nada en SCREEN_KEY. Vuelta atrás en un solo móvil: /demo/?pantalla=antigua (o nueva) */
export const FOR_ALL = true;
export const SCREEN_KEY = "scan-demo-pantalla";
// hash del id, como REGISTRAR_DEVICES: nunca el id
export const ZONE_DEVICES = ["ddd24851b9450561", "baf4313df3bd2c5a"]; // Carlos: cuenta por zonas, no se le apagan al estrenar el flujo
const TESTERS = ["38ba2e4b1ff42cb1", "fb543fb0f549a783", ...ZONE_DEVICES];
export const setScreen = (v) => { localStorage.setItem(SCREEN_KEY, v); window.location.reload(); };
export const useNewScreen = () => {
  const [on] = useState(() => {
    const u = new URL(window.location.href), q = u.searchParams.get("pantalla");
    if (q === "nueva" || q === "antigua") {
      localStorage.setItem(SCREEN_KEY, q);
      u.searchParams.delete("pantalla");
      window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
    }
    const own = localStorage.getItem(SCREEN_KEY);
    return own ? own === "nueva" : FOR_ALL;
  });
  useEffect(() => {
    const d = localStorage.getItem("conteo-dispositivo");
    if (on || !d || localStorage.getItem(SCREEN_KEY)) return;
    shortHash(d).then((h) => { if (TESTERS.includes(h)) setScreen("nueva"); }).catch(() => {});
  }, []);
  return [on, !!localStorage.getItem(SCREEN_KEY)];
};

/* medidas de la cámara: el recuadro de lectura va arriba y los botones debajo. El vídeo se coloca con su centro en el centro
   del recuadro, así se lee la misma zona de la imagen, y del mismo tamaño, que en la pantalla de antes */
export const useCamLayout = () => {
  const read = () => (window.innerHeight < 700 ? { h: 262, top: 44, d: 92, bottom: 30 } : { h: 318, top: 50, d: 104, bottom: 40 });
  const [m, setM] = useState(read);
  useEffect(() => { const f = () => setM(read()); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const boxH = 92, mid = m.top + boxH / 2, half = m.h - mid;
  return { ...m, video: { top: mid - half, height: half * 2 }, box: { w: 0.92, h: boxH / (half * 2) }, cardBottom: m.bottom + m.d + 8 };
};

/* botón de cristal con canto: brillo fino en dos esquinas y borde más claro, como una lente. Solo CSS que Safari entiende */
const ALL = { position: "absolute", inset: 0, borderRadius: 999, pointerEvents: "none" };
const RIM = "conic-gradient(from 315deg, #fff 0deg, rgba(255,255,255,.95) 35deg, rgba(255,255,255,.18) 85deg, rgba(255,255,255,.25) 120deg, #fff 172deg, rgba(255,255,255,.9) 200deg, rgba(255,255,255,.18) 255deg, rgba(255,255,255,.3) 300deg, #fff 360deg)";
const HOLE = "radial-gradient(closest-side, transparent calc(100% - 2px), #000 calc(100% - 1.4px))";
export function Lens({ size, plum = false, dark = false, pressed = false, className = "", style = {}, children, ...rest }) {
  const edge = "radial-gradient(closest-side, transparent calc(100% - 11px), #000 calc(100% - 6px))";
  return (
    <button {...rest} className={`flex items-center justify-center flex-shrink-0 ${className}`}
      style={{ position: "relative", width: size, height: size, borderRadius: 999, color: "#fff", transform: pressed ? "scale(.94)" : "none", transition: "transform .1s",
        boxShadow: "0 10px 28px rgba(20,12,18,.34), 0 2px 5px rgba(20,12,18,.18)", ...style }}>
      <span style={{ ...ALL, WebkitBackdropFilter: "blur(5px) saturate(170%)", backdropFilter: "blur(5px) saturate(170%)", transition: "background .1s",
        background: plum
          ? (pressed ? "rgba(74,28,63,.82)" : "radial-gradient(circle at 50% 45%, rgba(112,44,98,.60), rgba(126,58,112,.50) 70%, rgba(170,104,156,.46))")
          : dark ? "rgba(20,17,20,.34)" : "radial-gradient(circle at 50% 45%, rgba(255,255,255,.10), rgba(255,255,255,.14) 70%, rgba(255,255,255,.30))" }} />
      {plum && <span style={{ ...ALL, WebkitBackdropFilter: "brightness(1.22) saturate(115%)", backdropFilter: "brightness(1.22) saturate(115%)", WebkitMaskImage: edge, maskImage: edge }} />}
      <span style={{ ...ALL, boxShadow: "inset 2px 3px 5px -2px rgba(255,255,255,.75), inset -2px -3px 5px -2px rgba(255,255,255,.55), inset 0 0 10px rgba(255,255,255,.14), inset 0 -9px 14px -10px rgba(170,205,255,.45), inset 0 9px 14px -10px rgba(255,205,230,.4)" }} />
      <span style={{ ...ALL, background: RIM, WebkitMaskImage: HOLE, maskImage: HOLE }} />
      <span className="flex" style={{ position: "relative", filter: "drop-shadow(0 1px 2px rgba(0,0,0,.45))" }}>{children}</span>
    </button>
  );
}

const Dot = ({ name }) => <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 99, flexShrink: 0, background: swatchFor(name) || "#DCD6CF", boxShadow: "inset 0 0 0 1.5px rgba(0,0,0,.22)" }} />;
const step = { width: 40, height: 40, borderRadius: 999, background: "#fff", border: "1px solid rgba(30,26,29,.12)", color: INK, flexShrink: 0 };

export const ZONES = [["fuera", "Mostrador", "Fuera del POS", Storefront], ["dentro", "Depósito", "Dentro, almacén", Package]];
/* zona que se está escaneando: se elige antes de leer y cada caja va a la que está puesta (Yomer, 26 dic) */
const ZoneSwitch = ({ zone, n, onPick }) => (
  <div role="group" aria-label="Zona que estás escaneando" className="flex" style={{ padding: 3, gap: 3, borderRadius: 999, background: "rgba(30,26,29,.07)" }}>
    {ZONES.map(([id, name, , Icon]) => {
      const on = id === zone;
      return (
        <button key={id} aria-pressed={on} aria-label={`${name}: ${n[id]} ${n[id] === 1 ? "caja" : "cajas"}`} onClick={() => onPick(id)} className="flex items-center justify-center"
          style={{ flex: 1, minWidth: 0, height: 40, gap: 6, borderRadius: 999, fontSize: 15, whiteSpace: "nowrap", fontWeight: on ? 700 : 550, color: on ? ACCENT : MUTED, background: on ? "#fff" : "transparent", boxShadow: on ? "0 1px 5px rgba(30,26,29,.16)" : "none", transition: "background .15s" }}>
          <Icon size={18} weight={on ? "fill" : "regular"} /> {name} <span style={{ fontVariantNumeric: "tabular-nums" }}>{n[id]}</span>
        </button>
      );
    })}
  </div>
);
const move = { height: 38, gap: 6, padding: "0 14px", borderRadius: 999, background: "#fff", border: "1px solid rgba(30,26,29,.12)", color: INK, fontSize: 14, fontWeight: 600, whiteSpace: "nowrap" };

/* lo escaneado: modelo en grande, marca y color debajo, cantidad a la derecha. Tocar una fila abre − y + para corregirla */
export function ScanList({ rows, total, cajas, note, hl, onChange, card, zones = null }) {
  const [edit, setEdit] = useState(null);
  const boxRef = useRef(null);
  const models = new Set(rows.map((r) => `${r.cat}/${r.model}`)).size;
  // la última leída va la primera: volver arriba para que se vea, y cerrar la corrección
  useEffect(() => { if (hl) { boxRef.current?.scrollTo({ top: 0 }); setEdit(null); } }, [hl]);
  useEffect(() => { boxRef.current?.scrollTo?.({ top: 0 }); setEdit(null); }, [zones?.zone]);
  return (
    <section aria-label="Escaneado" className="flex flex-col" style={{ ...card, background: "none", WebkitBackdropFilter: "none", backdropFilter: "none", position: "relative", zIndex: 0, flex: 1, minHeight: 0, overflow: "hidden" }}>
      {/* el cristal de la tarjeta va en su propia capa: si lo lleva la tarjeta, el de la cabecera solo ve lo de dentro y no desenfoca bien */}
      <span aria-hidden="true" style={{ position: "absolute", inset: 0, zIndex: -1, pointerEvents: "none", background: card.background, WebkitBackdropFilter: card.WebkitBackdropFilter, backdropFilter: card.backdropFilter }} />
      {/* las cajas pasan por debajo de la cabecera, con cristal (ver cristal.tsx) */}
      <GlassScroll scrollRef={boxRef} drop={6} tint="rgba(250,247,246,.72)" top={<>
      <div style={{ padding: zones ? "7px 8px 7px" : "10px 14px 8px", borderBottom: LINE }}>
        {zones ? <ZoneSwitch zone={zones.zone} n={zones.n} onPick={zones.onPick} /> : <div className="flex items-baseline justify-between" style={{ gap: 8 }}>
          <h2 style={{ fontSize: 15, fontWeight: 650, color: INK, fontVariantNumeric: "tabular-nums" }}>{total} {cajas(total)}</h2>
          {models > 0 && <span style={{ fontSize: 13.5, color: MUTED }}>{models} {models === 1 ? "modelo" : "modelos"}</span>}
        </div>}
        {note && <p style={{ fontSize: 12.5, color: MUTED, margin: zones ? "5px 6px 0" : "2px 0 0" }}>{note}</p>}
      </div>
      {zones?.rest > 0 && <button onClick={zones.onRest} className="flex items-center justify-between w-full" style={{ gap: 8, minHeight: 46, padding: "0 14px", fontSize: 14.5, fontWeight: 600, textAlign: "left", color: ACCENT, background: "#F1E6EE" }}>
        <span>{zones.rest} {cajas(zones.rest)} sin zona</span><span className="flex items-center" style={{ gap: 5 }}>Elegir zona <ArrowRight size={15} weight="bold" /></span></button>}
      </>}>
        {!rows.length && <p style={{ fontFamily: "'Fraunces Variable', Fraunces, Georgia, serif", fontVariationSettings: "'SOFT' 100", fontSize: 30, fontWeight: 500, letterSpacing: "-.02em", lineHeight: 1.1, color: INK, padding: "18px 16px" }}>Escanea la primera caja{zones && (zones.zone === "dentro" ? " del Depósito" : " del Mostrador")}</p>}
        {rows.map((r, i) => {
          const key = targetKey(r), lit = hl?.key === key, open = edit === key, brand = BRANDS.find((b) => b.id === r.brand)?.label || r.brand;
          return (
            <div key={key} style={{ borderTop: i ? LINE : "none" }}>
            <div className={`flex items-center${lit ? " sd-hl" : ""}`} style={{ gap: 10, padding: "0 14px", minHeight: 57, borderRadius: 0, "--hl": "rgba(94,39,80,.09)" }}>
              <button onClick={() => setEdit(open ? null : key)} aria-expanded={open} aria-label={`${targetLabel(r)}: ${r.n}. Tocar para corregir`} className="flex items-center" style={{ flex: 1, minWidth: 0, gap: 12, textAlign: "left", padding: "6px 0" }}>
                <span className="flex items-center justify-center flex-shrink-0" style={{ width: 44, height: 44, borderRadius: 13, background: "#fff", border: LINE }}>
                  <MachineIcon model={r.model} color={r.color} tint={swatchFor(r.color) || "#E8E3DD"} size={38} />
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="flex items-center" style={{ gap: 8, fontSize: 17, fontWeight: 650, lineHeight: 1.2, color: INK }}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.model}</span>
                    {lit && hl.isNew && <span key={hl.at} className="sd-in" style={{ fontSize: 13, fontWeight: 650, color: ACCENT, flexShrink: 0 }}>Nuevo</span>}
                  </span>
                  <span className="flex items-center" style={{ gap: 6, fontSize: 14, color: MUTED, marginTop: 2, whiteSpace: "nowrap" }}>{brand}{r.color && <><span style={{ color: FAINT }}>·</span><Dot name={r.color} /><span style={{ color: INK, fontWeight: 550, overflow: "hidden", textOverflow: "ellipsis" }}>{r.color}</span></>}{r.box === "" && <><span style={{ color: FAINT }}>·</span><span>Sin color</span></>}</span>
                </span>
                {lit && !hl.isNew && !open && <span key={hl.at} className="sd-in" style={{ fontSize: 19, fontWeight: 700, color: ACCENT }}>+{hl.n}</span>}
                {!open && <span style={{ fontSize: 22, fontWeight: 650, color: INK, fontVariantNumeric: "tabular-nums" }}>{r.n}</span>}
              </button>
              {open && (
                <span className="sd-in flex items-center flex-shrink-0" style={{ gap: 6 }}>
                  <button aria-label={`Quitar una ${targetLabel(r)}`} onClick={() => onChange(r, -1)} className="flex items-center justify-center" style={step}><Minus size={16} weight="bold" /></button>
                  <span style={{ minWidth: 30, textAlign: "center", fontSize: 22, fontWeight: 650, color: INK, fontVariantNumeric: "tabular-nums" }}>{r.n}</span>
                  <button aria-label={`Añadir una ${targetLabel(r)}`} onClick={() => onChange(r, 1)} className="flex items-center justify-center" style={step}><Plus size={16} weight="bold" /></button>
                </span>
              )}
            </div>
            {open && zones && (
              <div className="sd-in flex items-center justify-end" style={{ gap: 6, padding: "0 14px 10px" }}>
                <button onClick={() => { zones.onMove(r, 1); if (r.n === 1) setEdit(null); }} className="flex items-center" style={move}>Pasar {r.n > 1 ? "1 " : ""}a {zones.other}</button>
                {r.n > 1 && <button onClick={() => { zones.onMove(r, r.n); setEdit(null); }} aria-label={`Pasar las ${r.n} a ${zones.other}`} className="flex items-center" style={move}>Las {r.n}</button>}
              </div>
            )}
            </div>
          );
        })}
      </GlassScroll>
    </section>
  );
}
