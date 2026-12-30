// @ts-nocheck
/* Flujo nuevo (Yomer, 26 dic 2026): portada con el último conteo para consultar, escanear como forma principal de contar y
   un resumen para revisar que acaba en «Registrar», el único guardado, y vuelve a la portada. Lo ven todos salvo quien volvió a la pantalla anterior
   (useNewScreen en demo/pantallaNueva.tsx). Aquí solo hay pantallas: los datos y el guardado siguen en InventarioNespresso. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, CaretLeft, CaretRight, Check, CheckCircle, Copy, DotsThree, History, Minus, Pencil, Picture, PlayCircle, Plus, Search, Settings, Share, Tally, Trash, User, WhatsApp, X } from "./icons";
import { CATEGORIES, DEFAULT_HIDDEN, swatchFor } from "./InventarioNespresso";
import { MachineIcon } from "./machines";
import { COLOR_GROUPS, allRows, brandLabel, byModel, changesBetween, findStock, sameStock, variantsOf, whenLabel } from "./stock";
import { targetKey } from "./demo/scanLogic";
import { allBoxes, splitBoxes } from "./boxColors";
import { useBackLayer } from "./atras";
import { Edge, SheetHead, Strip } from "./cristal";

const C = { bg: "#ECE8E3", ink: "#1E1A1D", muted: "#625A60", faint: "#8C8389", accent: "#5E2750", green: "#2E6B3C", warn: "#B7791F" };
const LINE = "1px solid rgba(30,26,29,.07)";
const SAFE = "env(safe-area-inset-bottom, 0px)";
const CARD = { background: "rgba(255,255,255,.74)", border: "1px solid rgba(255,255,255,.9)", borderRadius: 20, boxShadow: "inset 0 1px 0 #fff, 0 6px 20px rgba(30,26,29,.07)" };
const WHITE = { background: "rgba(255,255,255,.92)", border: "1px solid rgba(255,255,255,.9)", boxShadow: "inset 0 1px 0 #fff, 0 1px 4px rgba(30,26,29,.10)", color: C.ink };
const DARK = { background: "rgba(30,26,29,.88)", border: "1px solid transparent", color: "#fff" };
const big = (size, italic = false) => ({ fontFamily: "'Fraunces Variable', Fraunces, Georgia, serif", fontSize: size, fontWeight: 500, fontStyle: italic ? "italic" : "normal", fontVariationSettings: "'SOFT' 100", fontVariantNumeric: "lining-nums tabular-nums" });
const num = { fontVariantNumeric: "tabular-nums" };
const mid = "flex items-center justify-center flex-shrink-0";
const nMachines = (n) => `${n} ${n === 1 ? "máquina" : "máquinas"}`;
const nModels = (n) => `${n} ${n === 1 ? "modelo" : "modelos"}`;

/* cristal: solo en lo que flota encima de la lista (la regla de la pantalla de escaneo) */
const RIM = "conic-gradient(from 315deg, #fff 0deg, rgba(255,255,255,.95) 35deg, rgba(255,255,255,.18) 85deg, rgba(255,255,255,.25) 120deg, #fff 172deg, rgba(255,255,255,.9) 200deg, rgba(255,255,255,.18) 255deg, rgba(255,255,255,.3) 300deg, #fff 360deg)";
const Rim = () => <span aria-hidden="true" style={{ position: "absolute", inset: 0, borderRadius: 999, padding: 1.5, pointerEvents: "none", background: RIM, WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)", WebkitMaskComposite: "xor", maskComposite: "exclude" }} />;
const CLEAR = { position: "relative", borderRadius: 999, color: C.ink, WebkitBackdropFilter: "blur(10px) saturate(180%)", backdropFilter: "blur(10px) saturate(180%)", background: "rgba(255,255,255,.5)", boxShadow: "inset 0 0 12px rgba(255,255,255,.6), 0 8px 24px rgba(30,26,29,.16)" };
const PLUM = { position: "relative", borderRadius: 999, color: "#fff", WebkitBackdropFilter: "blur(6px) saturate(170%)", backdropFilter: "blur(6px) saturate(170%)", background: "linear-gradient(165deg, rgba(134,66,117,.88), rgba(94,39,80,.88) 55%, rgba(120,58,106,.84))", boxShadow: "inset 2px 3px 6px -2px rgba(255,255,255,.6), inset -2px -3px 6px -2px rgba(255,255,255,.42), inset 0 0 16px rgba(255,200,235,.22), 0 10px 26px rgba(94,39,80,.34), 0 2px 5px rgba(20,12,18,.14)" };
const Glass = ({ as: Tag = "button", plum, style, children, ...rest }) => <Tag {...rest} className="linkbtn flex items-center justify-center flex-shrink-0" style={{ ...(plum ? PLUM : CLEAR), textDecoration: "none", ...style }}><Rim />{children}</Tag>;

const Dot = ({ name, size = 12 }) => <span aria-hidden="true" style={{ width: size, height: size, borderRadius: 99, flexShrink: 0, background: swatchFor(name) || "#DCD6CF", boxShadow: "inset 0 0 0 1.5px rgba(0,0,0,.22)" }} />;
const Pic = ({ r, size = 44 }) => (
  <span className={mid} style={{ width: size, height: size, borderRadius: size > 80 ? 18 : 13, background: "#fff", border: LINE }}>
    <MachineIcon model={r.model} color={r.color} tint={swatchFor(r.color) || "#E8E3DD"} size={size - 6} />
  </span>
);
// Pixie: r.box = color de la caja; "" = las que no lo tienen apuntado, junto a otras que sí (ver boxColors.ts)
const fullName = (r) => [r.model, brandLabel(r.brand), r.color || (r.box === "" ? "Sin color" : "")].filter(Boolean).join(" · ");

/* página con cabecera fija arriba, lista que se desliza y lo flotante abajo (si hay). `keep`: ref con el scroll, para volver al mismo sitio */
const Page = ({ label, top, floor, keep, view, children }) => {
  const list = useRef(null);
  useLayoutEffect(() => { if (keep && list.current) list.current.scrollTop = keep.current; }, []);
  useLayoutEffect(() => { if (view && list.current) list.current.scrollTop = 0; }, [view]); // al cambiar de vista, desde arriba
  return (
  <main aria-label={label} className="flex flex-col" style={{ position: "relative", zIndex: 1, flex: 1, minHeight: 0, width: "100%", maxWidth: 480, margin: "0 auto", color: C.ink }}>
    {/* la lista empieza debajo de la cabecera, no pasa por detrás: pegada al borde de la pantalla, el iPhone desenfocaba el
        título y los botones (Yomer, 30 dic; ver .app-shell) */}
    <div className="flex flex-col flex-shrink-0" style={{ gap: 10, padding: "calc(8px + env(safe-area-inset-top, 0px)) 14px 0" }}>{top}</div>
    <div className="flex flex-col" style={{ position: "relative", flex: "1 1 auto", minHeight: 0 }}>
      <Edge list={list} />
      <div ref={list} onScroll={keep ? (e) => { keep.current = e.currentTarget.scrollTop; } : undefined} className="st-under"
        style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", WebkitOverflowScrolling: "touch", padding: `10px 14px calc(${floor ? 124 : 32}px + ${SAFE})` }}>{children}</div>
    </div>
    {floor && <div className="st-under" style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: `40px 14px calc(14px + ${SAFE})`, pointerEvents: "none", background: "linear-gradient(rgba(236,232,227,0), rgba(236,232,227,.8) 60%, #ECE8E3 92%)" }}>
      <div style={{ pointerEvents: "auto" }}>{floor}</div>
    </div>}
  </main>
  );
};

/* un bloque por modelo (Yomer, 26 dic: en una lista seguida los modelos no se distinguían). El nombre y el total del modelo
   mandan; dentro van sus colores. Con una sola variante sin color, todo cabe en la cabecera */
const Line = ({ r, onPick, hit, children, style }) => {
  const ref = useRef(null);
  const lit = hit?.key === r.key;
  // lo añadido a mano va a su sitio en el orden de GESIMO, que puede quedar fuera de la pantalla: se lleva a la vista
  useEffect(() => { if (lit) ref.current?.scrollIntoView?.({ block: "center", behavior: "smooth" }); }, [lit && hit.at]);
  return onPick
    ? <button onClick={() => onPick(r)} aria-label={`${fullName(r)}: ${r.n}`} className="rowbtn flex items-center w-full" style={{ gap: 12, textAlign: "left", color: C.ink, ...style }}>{children}</button>
    : <div ref={ref} key={lit ? hit.at : "row"} className={`flex items-center${lit ? " row-hit" : ""}`} style={{ gap: 12, ...style }}>{children}</div>;
};
function ModelCard({ g, onPick, onChange, hit }) {
  const lone = g.rows.length === 1 && !g.rows[0].color ? g.rows[0] : null;
  const Step = ({ r }) => (
    <span className="flex items-center flex-shrink-0" style={{ gap: 2 }}>
      <button aria-label={`Quitar una ${fullName(r)}`} disabled={!r.n} onClick={() => onChange(r, -1)} className={`linkbtn ${mid}`} style={{ width: 40, height: 40, borderRadius: 99, ...WHITE, opacity: r.n ? 1 : 0.4 }}><Minus size={16} weight="bold" /></button>
      <b style={{ width: 36, textAlign: "center", fontSize: 20, fontWeight: 650, ...num }}>{r.n}</b>
      <button aria-label={`Añadir una ${fullName(r)}`} onClick={() => onChange(r, 1)} className={`linkbtn ${mid}`} style={{ width: 40, height: 40, borderRadius: 99, ...DARK }}><Plus size={16} weight="bold" /></button>
    </span>
  );
  const Plused = ({ r }) => (hit?.key === r.key ? <b style={{ fontSize: 19, fontWeight: 700, color: C.accent, ...num }}>+{hit.n}</b> : null);
  if (lone) {
    return (
      <section aria-label={g.model} style={{ ...CARD, overflow: "hidden" }}>
        <Line r={lone} onPick={onPick} hit={hit} style={{ minHeight: 64, padding: onChange ? "8px 8px 8px 12px" : "8px 16px 8px 12px" }}>
          <Pic r={lone} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="truncate" style={{ display: "block", fontSize: 19, fontWeight: 700, letterSpacing: "-.015em", lineHeight: 1.2 }}>{g.model}</span>
            {lone.brand && <span style={{ fontSize: 14, color: C.muted }}>{brandLabel(lone.brand)}{lone.box === "" && " · Sin color"}</span>}
          </span>
          <Plused r={lone} />
          {onChange ? <Step r={lone} /> : <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-.02em", ...num }}>{lone.n}</span>}
        </Line>
      </section>
    );
  }
  return (
    <section aria-label={g.model} style={{ ...CARD, overflow: "hidden" }}>
      <div className="flex items-baseline justify-between" style={{ gap: 10, padding: "11px 16px 7px" }}>
        <h3 className="truncate" style={{ margin: 0, fontSize: 19, fontWeight: 700, letterSpacing: "-.015em", lineHeight: 1.2 }}>{g.model}</h3>
        <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-.02em", lineHeight: 1, ...num }}>{g.n}</span>
      </div>
      {g.rows.map((r) => (
        <Line key={r.key} r={r} onPick={onPick} hit={hit} style={{ minHeight: 50, padding: onChange ? "4px 8px 4px 12px" : "4px 16px 4px 12px", borderTop: LINE }}>
          <Pic r={r} size={40} />
          <span className="flex items-center" style={{ flex: 1, minWidth: 0, gap: 7, fontSize: 15.5, whiteSpace: "nowrap" }}>
            {r.color && <Dot name={r.color} size={13} />}
            <span className="truncate" style={{ fontWeight: 550 }}>{r.color || (r.box === "" ? "Sin color" : brandLabel(r.brand))}</span>
            {(r.color || r.box === "") && <span className="truncate" style={{ fontSize: 14, color: C.muted }}>{brandLabel(r.brand)}</span>}
          </span>
          <Plused r={r} />
          {onChange ? <Step r={r} /> : <span style={{ fontSize: 17, fontWeight: 550, ...num }}>{r.n}</span>}
        </Line>
      ))}
    </section>
  );
}
const Models = ({ groups, ...rest }) => <div className="flex flex-col" style={{ gap: 10 }}>{groups.map((g) => <ModelCard key={g.id} g={g} {...rest} />)}</div>;

/* ───────── Un conteo registrado se ve de dos formas (Yomer, 26 dic 2026): «En stock», solo lo que hay, y «Formato GESIMO» (30 dic),
   todas las casillas del formulario en su orden, también los ceros, para copiarlas a mano ───────── */
const VIEWS = [["stock", "En stock"], ["gesimo", "Formato GESIMO"]];
// medidas justas: «Formato GESIMO» tiene que caber junto a STOCKITO y compartir en móviles de 360 px; por debajo de 350 (iPhone con zoom) se queda en «GESIMO»
const ViewTabs = ({ view, onView }) => (
  <div role="group" aria-label="Qué mostrar" className="flex flex-shrink-0" style={{ padding: 2, borderRadius: 99, background: "rgba(30,26,29,.08)" }}>
    {VIEWS.map(([id, label]) => (
      <button key={id} aria-label={label} aria-pressed={view === id} onClick={() => onView(id)} className="linkbtn"
        style={{ height: 32, padding: "0 clamp(6px, 13.3vw - 42px, 10px)", borderRadius: 99, fontSize: "clamp(12.5px, 3.4vw, 13.5px)", fontWeight: 600, whiteSpace: "nowrap", ...(view === id ? WHITE : { background: "transparent", color: C.muted, border: "1px solid transparent" }) }}>{id === "gesimo" ? <><span className="max-[350px]:hidden">Formato </span>GESIMO</> : label}</button>
    ))}
  </div>
);

/* las tres formas de enviar un conteo: en el resumen registrado y en la hoja «Compartir» */
const SHARE_TILE = { flex: 1, height: 62, flexDirection: "column", gap: 2, fontSize: 12.5, fontWeight: 600 };
const ShareTiles = ({ wa, onCopy, copied, onImage, imaged }) => (
  <div className="flex" style={{ gap: 9 }}>
    <Glass as="a" href={wa.href} onClick={wa.onClick} target="_blank" rel="noopener noreferrer" aria-label="Enviar por WhatsApp" style={SHARE_TILE}><WhatsApp size={22} />WhatsApp</Glass>
    <Glass onClick={onCopy} style={SHARE_TILE}>{copied ? <Check size={22} color={C.green} /> : <Copy size={22} />}{copied ? "Copiado" : "Copiar"}</Glass>
    <Glass onClick={onImage} style={SHARE_TILE}>{imaged ? <Check size={22} color={C.green} /> : <Picture size={22} />}Imagen</Glass>
  </div>
);

/* Compartir un conteo registrado sin abrir el resumen (Yomer, 26 dic): un icono discreto junto a «En stock / Formato GESIMO», en la portada
   y en cada conteo del Historial. Envía ese conteo entero, con su fecha; no guarda nada. La hoja no se cierra sola al tocar
   WhatsApp: cerrarla mueve el historial del navegador y podría cortar la salida */
function ShareButton({ entry, share, onOpen }) {
  const [open, setOpen] = useState(false);
  const [ok, setOk] = useState(""); // «copiar» | «imagen»: el ✓ durante un momento
  const close = () => { setOpen(false); setOk(""); };
  useBackLayer(open, close);
  useEffect(() => { if (!open) return; onOpen?.(true); return () => onOpen?.(false); }, [open]);
  useEffect(() => { if (!ok) return; const t = setTimeout(() => setOk(""), 2500); return () => clearTimeout(t); }, [ok]);
  return <>
    <button onClick={() => setOpen(true)} aria-label="Compartir este conteo" className={`linkbtn ${mid}`} style={{ width: 36, height: 36, borderRadius: 99, ...WHITE }}><Share size={18} /></button>
    {open && (
      <Bottom label="Compartir" onClose={close}>
        <div className="flex items-center justify-between" style={{ gap: 10 }}>
          <div style={{ paddingLeft: 4 }}>
            <h2 style={{ margin: 0, fontSize: 21, fontWeight: 700, letterSpacing: "-.02em" }}>Compartir</h2>
            <span style={{ fontSize: 14.5, color: C.muted, ...num }}>{nMachines(entry.total)}, {whenLabel(entry.at)}</span>
          </div>
          <button onClick={close} aria-label="Cerrar" className={`linkbtn ${mid}`} style={{ width: 44, height: 44, borderRadius: 99, ...WHITE }}><X size={18} /></button>
        </div>
        <ShareTiles wa={{ href: share.waHref(entry) }} copied={ok === "copiar"} imaged={ok === "imagen"}
          onCopy={async () => { if (await share.copy(entry)) setOk("copiar"); }} onImage={async () => { if (await share.image(entry)) setOk("imagen"); }} />
      </Bottom>
    )}
  </>;
}

function GesimoList({ counts, extras }) {
  const groups = byModel(allRows(counts, extras));
  const sections = [...CATEGORIES.map((c) => ({ id: c.id, name: c.name })), { id: "otros", name: "Otros productos" }]
    .map((s) => ({ ...s, groups: groups.filter((g) => g.cat === s.id) })).filter((s) => s.groups.length);
  const tone = (n) => (n ? C.ink : "#767076");
  return (
    <div className="flex flex-col" style={{ gap: 18 }}>
      {sections.map((s) => (
        <section key={s.id} aria-label={s.name}>
          <div className="flex items-baseline justify-between" style={{ padding: "0 16px 8px", fontSize: 17, fontWeight: 700 }}>
            <h3 style={{ margin: 0, fontSize: "inherit", fontWeight: "inherit" }}>{s.name}</h3>
            <span style={num}>{s.groups.reduce((t, g) => t + g.n, 0)}</span>
          </div>
          <div style={{ ...CARD, background: "#fff", padding: "2px 16px" }}>
            {s.groups.map((g, i) => {
              const single = g.cat === "otros";
              return (
                <div key={g.id} style={{ padding: "9px 0", borderTop: i ? "1px solid rgba(30,26,29,.12)" : "none" }}>
                  <div className="flex items-baseline justify-between" style={{ gap: 10, minHeight: 28, fontSize: 16.5, fontWeight: 700, color: tone(g.n) }}><span className="truncate">{g.model}</span><span style={num}>{g.n}</span></div>
                  {!single && g.rows.map((r, k) => (
                    <div key={r.key} className="flex items-center" style={{ minHeight: 31, fontSize: 15, color: tone(r.n) }}>
                      <span style={{ width: 92, flexShrink: 0, color: tone(g.rows.some((x) => x.brand === r.brand && x.n)) }}>{k === 0 || g.rows[k - 1].brand !== r.brand ? brandLabel(r.brand) : ""}</span>
                      <span className="flex items-center" style={{ flex: 1, minWidth: 0, gap: 8 }}>{r.color && <><Dot name={r.color} size={12} /><span className="truncate">{r.color}</span></>}</span>
                      <span style={{ fontSize: 16.5, fontWeight: r.n ? 650 : 500, ...num }}>{r.n}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

/* ───────── Historial: los conteos registrados, por meses; cada uno dice qué cambió desde el anterior ───────── */
const monthOf = (iso) => { const m = new Date(iso).toLocaleDateString("es-ES", { month: "long", year: "numeric" }).replace(` de ${new Date().getFullYear()}`, ""); return m[0].toUpperCase() + m.slice(1); };
const dayOf = (iso) => { const w = whenLabel(iso); const i = w.lastIndexOf(", "); return [w[0].toUpperCase() + w.slice(1, i), w.slice(i + 2)]; };
const signed = (d) => (d > 0 ? `+${d}` : `−${-d}`);
const CHANGES_MAX = 3;

export function HistoryPage({ entries, share, openId, direct, home, pending, unnamed, onName, onOpen, onBack, onHome, onFix, onDelete, asking }) {
  const keep = useRef(0);
  const entry = entries.find((e) => e.id === openId);
  if (entry) return <EntryPage key={entry.id} entry={entry} share={share} back={direct ? home : "Historial"} onBack={direct ? onHome : onBack} onFix={onFix(entry)} onDelete={() => onDelete(entry.id)} asking={asking === entry.id} pending={pending(entry)} />;
  const months = [];
  entries.forEach((e, i) => {
    const name = monthOf(e.at);
    if (!months.length || months[months.length - 1].name !== name) months.push({ name, items: [] });
    months[months.length - 1].items.push({ e, prev: entries[i + 1] });
  });
  return (
    <Page key="lista" label="Historial" keep={keep} top={<>
      <div className="flex items-center" style={{ height: 40 }}><Glass onClick={onHome} style={{ gap: 4, height: 40, padding: "0 16px 0 11px", fontSize: 14.5, fontWeight: 600 }}><CaretLeft size={14} weight="bold" /> {home}</Glass></div>
      <h1 style={{ margin: 0, padding: "2px 4px 0", fontSize: 30, fontWeight: 700, letterSpacing: "-.025em", lineHeight: 1.15 }}>Historial</h1>
      {unnamed && entries.length > 0 && (
        <button onClick={onName} className="linkbtn flex items-center" style={{ ...CARD, gap: 10, padding: "11px 16px 11px 12px", textAlign: "left", color: C.ink }}>
          <User size={20} style={{ flexShrink: 0 }} /><span style={{ flex: 1, fontSize: 14.5, lineHeight: 1.35 }}>Sin nombre, solo están en este móvil</span><b style={{ fontSize: 14.5, fontWeight: 650, color: C.accent }}>Poner nombre</b>
        </button>
      )}
    </>}>
      {!entries.length && (
        <section style={{ ...CARD, padding: "22px 20px" }}><p style={{ margin: 0, fontSize: 16.5, lineHeight: 1.45 }}>Todavía no hay conteos. Aparecen aquí al registrarlos.</p></section>
      )}
      {months.map((m, i) => (
        <section key={m.name} aria-label={m.name} style={{ marginTop: i ? 22 : 0 }}>
          <h2 style={{ margin: 0, padding: "0 6px 9px", fontSize: 16, fontWeight: 650 }}>{m.name}</h2>
          <div className="flex flex-col" style={{ gap: 10 }}>
            {m.items.map(({ e, prev }) => {
              const [day, time] = dayOf(e.at);
              const all = prev ? changesBetween(e, prev) : [];
              const shown = all.length === CHANGES_MAX + 1 ? all.length : CHANGES_MAX; // «y 1 más» ocupa lo mismo que decirlo
              return (
                <button key={e.id} onClick={() => onOpen(e.id)} aria-label={`${day}, ${time}: ${nMachines(e.total)}`} className="linkbtn flex items-center w-full" style={{ ...CARD, gap: 10, padding: "13px 12px 13px 16px", textAlign: "left", color: C.ink }}>
                  <span className="flex flex-col" style={{ flex: 1, minWidth: 0, gap: 8 }}>
                    <span className="flex items-baseline" style={{ gap: 7 }}><b style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-.015em" }}>{day}</b><span style={{ fontSize: 14.5, color: C.muted, ...num }}>{time}</span></span>
                    {prev && (
                      <span className="flex flex-wrap" style={{ gap: "3px 12px", fontSize: 14.5 }}>
                        {!all.length && (sameStock(e, prev) ? "Igual que el anterior" : "Solo cambian colores")}
                        {all.slice(0, shown).map((c) => <span key={c.model} style={{ whiteSpace: "nowrap" }}>{c.model} <b style={{ fontWeight: 650, color: c.d > 0 ? C.green : "#A3402F", ...num }}>{signed(c.d)}</b></span>)}
                        {all.length > shown && <span style={{ color: C.muted }}>y {all.length - shown} más</span>}
                      </span>
                    )}
                    {pending(e) && <span className="flex items-center" style={{ gap: 6, fontSize: 14 }}><span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 8, background: C.warn }} />Sin enviar a Sheets</span>}
                  </span>
                  <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-.03em", lineHeight: 1, ...num }}>{e.total}</span>
                  <CaretRight size={14} weight="bold" color={C.faint} style={{ flexShrink: 0 }} />
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {entries.length > 0 && <p style={{ margin: "18px 6px 0", fontSize: 14, color: C.muted }}>Esta lista es de este móvil: nadie más la ve.</p>}
    </Page>
  );
}

function EntryPage({ entry, share, back, onBack, onFix, onDelete, asking, pending }) {
  const [view, setView] = useState("stock");
  const groups = byModel(splitBoxes(allRows(entry.counts, entry.extras), allBoxes(entry.boxes)).filter((r) => r.n > 0));
  const z = entry.zoneTotals;
  const [day, time] = dayOf(entry.at);
  return (
    <Page label="Conteo registrado" view={view} top={<>
      <div className="flex items-center" style={{ height: 40, gap: 8 }}>
        <Glass onClick={onBack} style={{ marginRight: "auto", gap: 4, height: 40, padding: "0 16px 0 11px", fontSize: 14.5, fontWeight: 600 }}><CaretLeft size={14} weight="bold" /> {back}</Glass>
        {onFix && !asking && <Glass onClick={onFix} style={{ gap: 6, height: 40, padding: "0 15px 0 12px", fontSize: 14.5, fontWeight: 600 }}><Pencil size={16} weight="bold" />Corregir</Glass>}
        <Glass onClick={onDelete} aria-label={asking ? "Confirmar: eliminar este conteo" : "Eliminar este conteo"} style={{ gap: 6, minWidth: 40, height: 40, padding: asking ? "0 15px 0 12px" : 0, fontSize: 14.5, fontWeight: 650, ...(asking ? { color: "#A3402F" } : {}) }}><Trash size={18} />{asking && "¿Eliminar?"}</Glass>
      </div>
      <div style={{ padding: "4px 4px 2px" }}>
        <div className="flex items-baseline" style={{ gap: 10 }}>
          <span style={{ ...big(76), lineHeight: 0.9, letterSpacing: "-.03em" }}>{entry.total}</span>
          <span style={big(20, true)}>{entry.total === 1 ? "máquina" : "máquinas"}</span>
          <span style={{ marginLeft: "auto", textAlign: "right", fontSize: 14, lineHeight: 1.4, whiteSpace: "nowrap" }}><b style={{ display: "block", fontSize: 16, fontWeight: 650 }}>{day}</b><span style={{ color: C.muted, ...num }}>{time}</span></span>
        </div>
        {z && z.dentro > 0 && z.fuera > 0 && <div style={{ marginTop: 8, fontSize: 14.5, ...num }}>Mostrador <b style={{ fontWeight: 650 }}>{z.fuera}</b> · Depósito <b style={{ fontWeight: 650 }}>{z.dentro}</b></div>}
        {pending && <div className="flex items-center" style={{ marginTop: 8, gap: 6, fontSize: 14 }}><span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 8, background: C.warn }} />Sin enviar a Sheets</div>}
      </div>
      <div className="flex items-center justify-between" style={{ padding: "0 2px 0 4px" }}><b style={{ fontSize: 15.5, fontWeight: 650, whiteSpace: "nowrap", ...num }}>{nModels(groups.length)}</b><span className="flex items-center" style={{ gap: 8 }}><ShareButton entry={entry} share={share} /><ViewTabs view={view} onView={setView} /></span></div>
    </>}>
      {view === "gesimo" ? <GesimoList counts={entry.counts} extras={entry.extras} /> : groups.length ? <Models groups={groups} /> : <p style={{ margin: 0, padding: "8px 6px", fontSize: 16 }}>Este conteo no tiene ninguna máquina.</p>}
    </Page>
  );
}

/* la ficha de una máquina: foto, cuántas hay y sus otros colores. Al tocarla en la lista sale en una hoja (`sheet`, con el modelo ya en el
   título); si la búsqueda da una sola, ahí mismo como respuesta */
function Ficha({ r: one, rows, when, onPick, sheet = false }) {
  const siblings = rows.filter((r) => r.cat === one.cat && r.model === one.model && r.key !== one.key);
  const noColor = one.model === "Pixie" && !one.color && one.n > 0;
  return <>
    <section aria-label={fullName(one)} style={{ ...CARD, overflow: "hidden" }}>
      <div className="flex items-center" style={{ gap: 16, padding: 16 }}>
        <Pic r={one} size={122} />
        <div style={{ flex: 1, minWidth: 0 }}>
          {!sheet && <h2 style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: "-.02em", lineHeight: 1.15 }}>{one.model}</h2>}
          {one.brand && <div className="flex items-center" style={{ gap: 6, fontSize: sheet ? 16.5 : 15.5, fontWeight: sheet ? 600 : 400, marginTop: 2 }}>{brandLabel(one.brand)}{one.color && <> · <Dot name={one.color} size={14} /><span className="truncate">{one.color}</span></>}{noColor && <span className="truncate" style={{ fontWeight: 400, color: C.muted }}>· color sin apuntar</span>}</div>}
          <div className="flex items-baseline flex-wrap" style={{ gap: "4px 8px", marginTop: 12 }}>
            <span style={{ fontSize: 50, fontWeight: 700, lineHeight: 0.85, letterSpacing: "-.045em", ...num }}>{one.n}</span>
            <span style={{ fontSize: 17, fontWeight: 600 }}>{one.n === 1 ? "disponible" : "disponibles"}</span>
          </div>
        </div>
      </div>
      <div className="flex items-center" style={{ gap: 9, padding: "12px 16px", borderTop: LINE, fontSize: 15, fontWeight: 500 }}>
        <History size={18} color={C.muted} />Última actualización<b style={{ marginLeft: "auto", fontWeight: 650, ...num }}>{when}</b>
      </div>
    </section>
    {siblings.length > 0 && <>
      <h3 style={{ margin: 0, fontSize: 16, fontWeight: 650, padding: "16px 6px 10px" }}>{one.model} en otros colores</h3>
      <section style={{ ...CARD, overflow: "hidden" }}>
        {siblings.map((r, i) => (
          <button key={r.key} onClick={(e) => { e.currentTarget.closest("[role=dialog]")?.scrollTo?.(0, 0); onPick(r); }} aria-label={`${fullName(r)}: ${r.n}`} className="rowbtn flex items-center w-full" style={{ gap: 12, minHeight: 56, padding: "5px 16px 5px 12px", textAlign: "left", color: C.ink, borderTop: i ? LINE : "none" }}>
            <Pic r={r} />
            <span className="flex items-center" style={{ flex: 1, minWidth: 0, gap: 7, fontSize: 16 }}>{r.color && <Dot name={r.color} size={13} />}<span style={{ fontWeight: 600 }}>{r.color || (r.box === "" ? "Sin color" : brandLabel(r.brand))}</span>{(r.color || r.box === "") && <span style={{ fontSize: 14, color: C.muted }}>{brandLabel(r.brand)}</span>}</span>
            <span style={{ fontSize: 20, fontWeight: 650, ...num }}>{r.n}</span>
          </button>
        ))}
      </section>
    </>}
  </>;
}

/* la portada sin ningún conteo registrado (Yomer, 26 dic 2026): antes se abría el escáner solo y lo primero que recibía alguien
   nuevo era el permiso de la cámara. Ahora se pide al tocar «Contar».
   Una frase y sin párrafo ni Fraunces: Yomer descartó las dos cosas al verlas */
const Welcome = ({ left, onHelp }) => (
  <section className="flex flex-col items-center justify-center" style={{ minHeight: left ? "46dvh" : "62dvh", textAlign: "center" }}>
    <div aria-hidden="true" className="flex items-end justify-center">
      {[["Pixie", "", 92], ["Pop", "Mango", 126], ["Vertuo Up", "BLK", 92]].map(([model, color, size]) => <MachineIcon key={model} model={model} color={color} tint={swatchFor(color) || "#E8E3DD"} size={size} />)}
    </div>
    <h1 style={{ margin: "24px 0 22px", fontSize: 22, fontWeight: 700, letterSpacing: "-.025em", lineHeight: 1.15 }}>{left ? "Registra tu primer conteo" : "Escanea tu primera caja"}</h1>
    <button onClick={onHelp} className="linkbtn flex items-center" style={{ gap: 8, height: 46, padding: "0 20px 0 16px", borderRadius: 99, fontSize: 15.5, fontWeight: 600, ...WHITE }}><PlayCircle size={22} />Ver cómo funciona</button>
  </section>
);

/* ───────── Portada: el último conteo, para consultar ───────── */
const DONE_MS = 6000;
export function Home({ entry, share, left, onLeft, onDrop, done, onDone, wa, onCount, onEntry, onHistory, onMenu, onHelp, news = 0, onSheet }) {
  const [text, setText] = useState("");
  const [color, setColor] = useState("");
  const [view, setView] = useState("stock"); // «Formato GESIMO»: el último conteo listo para copiar al formulario (Yomer, 26 dic)
  const gesimo = !!entry && view === "gesimo";
  // el aviso de «registrado» se va solo (Yomer, 26 dic); enviarlo después: tocar el total → WhatsApp
  const closeDone = useRef(onDone);
  closeDone.current = onDone;
  useEffect(() => { if (!done) return; const t = setTimeout(() => closeDone.current(), DONE_MS); return () => clearTimeout(t); }, [done]);
  const [pick, setPick] = useState(null); // clave de la máquina tocada: su ficha se abre en una hoja, sin salir de la portada
  // con todas las Pixie de una marca con color, el que falta sale a 0, como en los demás modelos
  const rows = entry ? splitBoxes(allRows(entry.counts, entry.extras), allBoxes(entry.boxes), (r, { any, rest }) => !!r.box && any && !rest) : [];
  const clear = () => { setText(""); setColor(""); };
  const picked = pick ? rows.find((r) => r.key === pick) : null;
  const asking = !!(text.trim() || color);
  const hits = asking ? findStock(rows, { text, color }) : [];
  // con solo un color, lo que está a 0 estorba; escribiendo el modelo sí se enseña el 0
  const found = !text.trim() && color && hits.some((r) => r.n) ? hits.filter((r) => r.n) : hits;
  const one = found.length === 1 ? found[0] : null;
  const when = entry ? whenLabel(entry.at) : "";
  const chips = COLOR_GROUPS.filter((g) => rows.some((r) => g.colors.includes(r.color))).sort((a, b) => (b.id === color) - (a.id === color));
  const choose = (r) => { document.activeElement?.blur?.(); setPick(r.key); }; // sin el teclado de la búsqueda encima de la hoja
  const close = () => setPick(null);
  useBackLayer(asking, clear, 5);
  useBackLayer(picked, close, 6);
  // con la hoja abierta la app no se recarga sola (ver autoUpdate.ts)
  useEffect(() => { if (!picked) return; onSheet?.(true); return () => onSheet?.(false); }, [!!picked]);
  const foundTotal = found.reduce((s, r) => s + r.n, 0);

  const floor = (
    <div className="flex items-center justify-between" style={{ ...CLEAR, height: 68, padding: "0 6px" }}>
      <Rim />
      {[["Historial", History, onHistory], ["Ajustes", Settings, onMenu]].map(([label, Icon, run]) => (
        <button key={label} onClick={run} className="linkbtn flex flex-col items-center justify-center" style={{ position: "relative", width: "32%", height: 60, gap: 2, fontSize: 12.5, fontWeight: 600, color: C.ink }}><Icon size={23} />{label}{news > 0 && run === onMenu && <span role="img" aria-label={`${news} sin mirar`} style={{ position: "absolute", top: 7, left: "calc(50% + 9px)", width: 10, height: 10, borderRadius: 99, background: C.accent, border: "2px solid #fff", boxSizing: "content-box" }} />}</button>
      ))}
      <span style={{ position: "absolute", left: "50%", top: -20, marginLeft: -46 }}>
        <Glass plum data-splash-target="" onClick={onCount} style={{ width: 92, height: 92, flexDirection: "column", gap: 1, fontSize: 13.5, fontWeight: 650 }}><Tally size={34} />Contar</Glass>
      </span>
    </div>
  );

  return (<>
    <Page label="Portada" view={view} floor={floor} top={<>
      <div className="flex items-center justify-between" style={{ height: 36, padding: "0 0 0 4px" }}>
        <span style={{ fontSize: 14, fontWeight: 700, letterSpacing: "0.14em" }}>STOCKITO</span>
        {entry && <span className="flex items-center" style={{ gap: 8 }}><ShareButton entry={entry} share={share} onOpen={onSheet} /><ViewTabs view={view} onView={(v) => { clear(); setView(v); }} /></span>}
      </div>
      {done && !asking && (
        <div className="toast done-note flex items-center" style={{ ...CARD, gap: 8, padding: "10px 4px 10px 12px", animationDelay: `0s, ${DONE_MS - 250}ms` }}>
          <CheckCircle size={26} color={C.green} className="saved-in" style={{ flexShrink: 0 }} />
          <span role="status" style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 650, whiteSpace: "nowrap" }}>{done}</span>
          <a href={wa.href} onClick={wa.onClick} target="_blank" rel="noopener noreferrer" aria-label="Enviar por WhatsApp" className="linkbtn flex items-center" style={{ gap: 6, height: 40, padding: "0 12px 0 9px", borderRadius: 99, fontSize: 14, fontWeight: 600, textDecoration: "none", ...WHITE }}><WhatsApp size={20} />Enviar</a>
          <button onClick={onDone} aria-label="Cerrar aviso" className={`linkbtn ${mid}`} style={{ width: 36, height: 40, color: C.muted }}><X size={16} /></button>
        </div>
      )}
      {left && !done && !asking && (
        <div className="flex flex-col" style={{ ...CARD, gap: 10, padding: "12px 12px 12px 16px" }}>
          <div role="status" className="flex items-center" style={{ gap: 12 }}>
            <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 9, background: C.warn, flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 16, fontWeight: 650 }}>{left.fix ? "Cambios sin guardar" : "Conteo sin registrar"}</span>
              <span style={{ fontSize: 14, color: C.muted, ...num }}>{left.boxes ? `${left.n} ${left.n === 1 ? "caja" : "cajas"}` : nMachines(left.n)}{left.at ? `, ${whenLabel(left.at).replace(", ", " a las ")}` : ""}</span>
            </span>
          </div>
          {/* el botón dice a dónde lleva: las cajas siguen en el escáner; lo ya sumado se registra en el resumen (Yomer, 26 dic) */}
          <div className="flex" style={{ gap: 8 }}>
            <button onClick={onDrop} className="linkbtn" style={{ flex: 1, height: 42, borderRadius: 99, fontSize: 14.5, fontWeight: 600, ...WHITE, color: "#A3402F" }}>Descartar</button>
            <button onClick={onLeft} className="linkbtn" style={{ flex: 1.5, height: 42, borderRadius: 99, fontSize: 14.5, fontWeight: 600, whiteSpace: "nowrap", ...DARK }}>{left.boxes ? "Seguir escaneando" : "Revisar"}</button>
          </div>
        </div>
      )}
      {entry && !asking && (
        <button onClick={onEntry} aria-label={`${nMachines(entry.total)}. Última actualización ${when}. Ver el conteo`} className="linkbtn flex items-baseline" style={{ gap: 9, padding: "2px 4px", color: C.ink, textAlign: "left" }}>
          <span style={{ ...big(64), lineHeight: 0.9, letterSpacing: "-.03em" }}>{entry.total}</span>
          <span style={big(19, true)}>{entry.total === 1 ? "máquina" : "máquinas"}</span>
          <span style={{ marginLeft: "auto", textAlign: "right", fontSize: 13.5, lineHeight: 1.35, color: C.muted }}>Última actualización<br />
            <b className="flex items-center justify-end" style={{ gap: 3, fontWeight: 650, color: C.ink, ...num }}>{when}<CaretRight size={12} weight="bold" /></b></span>
        </button>
      )}
      {entry && !gesimo && <>
        <div className="flex items-center" style={{ gap: 9, height: 48, padding: "0 6px 0 16px", borderRadius: 99, ...WHITE }}>
          <Search size={20} color={C.muted} style={{ flexShrink: 0 }} />
          <input value={text} onChange={(e) => setText(e.target.value)}
            aria-label="Busca un modelo o un color" placeholder="Busca un modelo o un color" enterKeyHint="search" autoComplete="off" autoCorrect="off"
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            style={{ flex: 1, minWidth: 0, height: 46, border: 0, outline: "none", background: "transparent", fontSize: 16.5, color: C.ink }} />
          {text && <button onClick={() => setText("")} aria-label="Borrar la búsqueda" className={`linkbtn ${mid}`} style={{ width: 40, height: 40, color: C.muted }}><X size={18} /></button>}
        </div>
        <div className="chips flex" style={{ gap: 7, margin: "0 -14px", padding: "2px 14px", overflowX: "auto", scrollbarWidth: "none" }}>
          {chips.map((g) => { const on = g.id === color; return (
            <button key={g.id} aria-pressed={on} onClick={(e) => { setColor(on ? "" : g.id); e.currentTarget.parentElement?.scrollTo?.({ left: 0 }); }} className="linkbtn flex items-center flex-shrink-0"
              style={{ gap: 7, height: 38, padding: "0 13px 0 10px", borderRadius: 99, fontSize: 14.5, fontWeight: 600, ...WHITE, ...(on ? { color: C.accent, boxShadow: `inset 0 0 0 2.5px ${C.accent}` } : {}) }}>
              <Dot name={g.dot} size={16} />{g.label}{on && <X size={14} weight="bold" />}
            </button>); })}
        </div>
      </>}
    </>}>
      {!entry ? (
        <Welcome left={left} onHelp={onHelp} />
      ) : gesimo ? <GesimoList counts={entry.counts} extras={entry.extras} />
      : !asking ? <Models groups={byModel(rows.filter((r) => r.n > 0))} onPick={choose} />
      : !found.length ? (
        <section style={{ ...CARD, padding: "20px 18px" }}>
          <p style={{ margin: 0, fontSize: 17, fontWeight: 650 }}>No encuentro esa máquina</p>
          <button onClick={clear} className="linkbtn" style={{ marginTop: 12, height: 40, padding: "0 16px", borderRadius: 99, fontSize: 14.5, fontWeight: 600, ...WHITE }}>Ver todas</button>
        </section>
      ) : one ? <Ficha r={one} rows={rows} when={when} onPick={choose} /> : <>
        <div className="flex items-baseline" style={{ gap: 8, padding: "2px 6px 12px" }}>
          <span style={{ fontSize: 34, fontWeight: 700, lineHeight: 0.9, letterSpacing: "-.04em", ...num }}>{foundTotal}</span>
          <span style={{ fontSize: 16, fontWeight: 600 }}>{foundTotal === 1 ? "disponible" : "disponibles"}</span>
          <span style={{ marginLeft: "auto", fontSize: 14, fontWeight: 600, ...num }}>{when}</span>
        </div>
        <Models groups={byModel(found)} onPick={choose} />
      </>}
    </Page>
    {picked && (
      <Bottom label={picked.model} onClose={close} tall="80dvh">{/* más baja, para que se vea el inicio detrás */}
        <SheetHead><div className="flex items-center justify-between" style={{ gap: 10 }}>
          <h2 className="truncate" style={{ margin: 0, paddingLeft: 4, fontSize: 25, fontWeight: 700, letterSpacing: "-.02em", lineHeight: 1.2 }}>{picked.model}</h2>
          <button onClick={close} aria-label="Cerrar" className={`linkbtn ${mid}`} style={{ width: 44, height: 44, borderRadius: 99, ...WHITE }}><X size={18} /></button>
        </div></SheetHead>
        <div><Ficha r={picked} rows={rows} when={when} onPick={choose} sheet /></div>
      </Bottom>
    )}
  </>);
}

/* ───────── Resumen: se revisa y se corrige antes de registrar. También enseña el conteo de hoy ya registrado (se abre
   desde la portada); al corregirlo, el botón pasa a «Guardar cambios» ───────── */
export function Registered({ counts, extras, boxes, total, zones = [], savedAt, fixing, byHand, onChange, onHome, onGoOn, onDiscard, onRegister, wa, onCopy, copied, onImage, imaged, unnamed, onName }) {
  const [edit, setEdit] = useState(false);
  const [adding, setAdding] = useState(false);
  useBackLayer(adding, () => setAdding(false));
  const [seen, setSeen] = useState({}); // lo que se baja a 0 corrigiendo sigue a la vista hasta «Listo»
  const [hit, setHit] = useState(null); // { key, n, at } lo último añadido a mano: se lleva a la vista y se marca con «+n»
  useEffect(() => { if (!hit) return; const t = setTimeout(() => setHit(null), 4000); return () => clearTimeout(t); }, [hit]);
  const rows = splitBoxes(allRows(counts, extras), boxes, (r) => edit && seen[r.key]).filter((r) => r.n > 0 || (edit && seen[r.key]));
  const groups = byModel(rows);
  const pill = { gap: 6, height: 38, padding: "0 14px 0 11px", borderRadius: 99, fontSize: 14.5, fontWeight: 600 };
  return (
    <>
      <Page label="Resumen" top={<>
        <div className="flex items-center justify-between" style={{ height: 40 }}>
          {savedAt || fixing
            ? <Glass onClick={onHome} style={{ gap: 4, height: 40, padding: "0 16px 0 11px", fontSize: 14.5, fontWeight: 600 }}><CaretLeft size={14} weight="bold" /> Inicio</Glass>
            : <Glass onClick={onGoOn} style={{ gap: 4, height: 40, padding: "0 16px 0 11px", fontSize: 14.5, fontWeight: 600 }}><CaretLeft size={14} weight="bold" /> {byHand ? "Seguir contando" : "Seguir escaneando"}</Glass>}
          {!savedAt && (fixing
            ? <Glass onClick={() => { setEdit(false); setSeen({}); onDiscard(); }} style={{ height: 40, padding: "0 16px", fontSize: 14.5, fontWeight: 600 }}>Descartar cambios</Glass>
            : <Glass onClick={onHome} aria-label="Cerrar" style={{ width: 40, height: 40 }}><X size={18} /></Glass>)}
        </div>
        <div style={{ padding: "4px 4px 2px" }}>
          <div className="flex items-baseline" style={{ gap: 10 }}>
            <span style={{ ...big(76), lineHeight: 0.9, letterSpacing: "-.03em" }}>{total}</span>
            <span style={big(20, true)}>{total === 1 ? "máquina" : "máquinas"}</span>
            {savedAt && (
              <span role="status" style={{ marginLeft: "auto", textAlign: "right", fontSize: 14, lineHeight: 1.4, whiteSpace: "nowrap" }}>
                <span className="flex items-center justify-end" style={{ gap: 5, fontWeight: 650, color: C.green }}><CheckCircle size={17} />Registrado</span>
                <span style={{ color: C.muted, ...num }}>{whenLabel(savedAt)}</span>
              </span>
            )}
          </div>
          {zones.length > 0 && <div style={{ marginTop: 8, fontSize: 14.5, ...num }}>{zones.map(([name, n], i) => <span key={name}>{i > 0 && " · "}{name} <b style={{ fontWeight: 650 }}>{n}</b></span>)}</div>}
          {savedAt && unnamed && <button onClick={onName} className="linkbtn" style={{ marginTop: 6, minHeight: 32, fontSize: 14.5, fontWeight: 600, color: C.accent }}>Está sin nombre, solo en este móvil. Poner nombre</button>}
        </div>
        <div className="flex items-center" style={{ gap: 8, padding: "0 2px 0 4px" }}>
          <b style={{ marginRight: "auto", fontSize: 15.5, fontWeight: 650, ...num }}>{nModels(groups.filter((g) => g.n).length)}</b>
          {edit
            ? <button onClick={() => { setEdit(false); setSeen({}); }} className="linkbtn flex items-center" style={{ ...pill, padding: "0 16px", ...DARK }}>Listo</button>
            : <button onClick={() => setEdit(true)} className="linkbtn flex items-center" style={{ ...pill, ...WHITE }}><Pencil size={16} weight="bold" />Corregir</button>}
          <button onClick={() => setAdding(true)} className="linkbtn flex items-center" style={{ ...pill, ...WHITE }}><Plus size={16} weight="bold" />Añadir</button>
        </div>
      </>} floor={savedAt ? (
        <ShareTiles wa={wa} onCopy={onCopy} copied={copied} onImage={onImage} imaged={imaged} />
      ) : (
        <Glass plum onClick={onRegister} disabled={!total && !fixing} style={{ width: "100%", height: 62, gap: 8, fontSize: 17, fontWeight: 650 }}><Check size={20} weight="bold" />{fixing ? "Guardar cambios" : `Registrar ${nMachines(total)}`}</Glass>
      )}>
        <Models groups={groups} hit={hit} onChange={edit ? (r, d) => { setSeen((s) => ({ ...s, [r.key]: true })); onChange(r, d); } : null} />
      </Page>
      {adding && <AddSheet onClose={() => setAdding(false)} onAdd={(t, n) => { setAdding(false); onChange(t, n); setHit({ key: targetKey(t), n, at: Date.now() }); }} />}
    </>
  );
}

export const Bottom = ({ label, onClose, tall = "92dvh", children }) => (
  <div className="fixed inset-0 flex items-end justify-center" style={{ zIndex: 60, background: "rgba(30,26,29,.45)" }} onClick={onClose}>
    <Strip />
    <div role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()} className="st-sheet sd-in flex flex-col" style={{ width: "100%", maxWidth: 480, maxHeight: tall, overflowY: "auto", overscrollBehavior: "contain", gap: 14, background: C.bg, color: C.ink, borderRadius: "26px 26px 0 0", padding: `10px 16px calc(20px + ${SAFE})` }}>
      <div aria-hidden="true" style={{ width: 38, height: 5, borderRadius: 3, background: "#CFC8C1", margin: "0 auto", flexShrink: 0 }} />
      {children}
    </div>
  </div>
);
const PLUM_BTN = { height: 54, borderRadius: 999, fontSize: 17, fontWeight: 650, background: C.accent, color: "#fff", boxShadow: "inset 0 1px 0 rgba(255,255,255,.25), 0 4px 14px rgba(94,39,80,.28)" };

/* ───────── «Añadir a mano»: sin caja, o si el código no se lee. En el escáner y en el resumen ───────── */
export function AddSheet({ onClose, onAdd, onCode }) {
  const [sel, setSel] = useState(null); // { cat, model }
  const [brand, setBrand] = useState("");
  const [color, setColor] = useState(null);
  const [n, setN] = useState(1);
  const [all, setAll] = useState(false);
  const models = CATEGORIES.flatMap((c) => c.models.map((m) => ({ cat: c.id, catName: c.name, model: m.name })));
  // los que nadie tiene en tienda, detrás de «Otro»
  const shown = models.filter((m) => all || !DEFAULT_HIDDEN.includes(`${m.cat}/${m.model}`));
  const variants = sel ? variantsOf(sel.cat, sel.model) : [];
  const v = variants.find((x) => x.id === brand);
  const pickBrand = (x) => { setBrand(x.id); setColor(x.colors.length === 1 ? x.colors[0] : null); };
  const pickModel = (m) => { const vs = variantsOf(m.cat, m.model); setSel(m); setN(1); if (vs.length === 1) pickBrand(vs[0]); else { setBrand(""); setColor(null); } };
  const ready = !!(sel && v && color !== null);
  const opt = (on) => ({ background: "#fff", color: on ? C.accent : C.ink, boxShadow: on ? `inset 0 0 0 2.5px ${C.accent}` : "inset 0 0 0 1px rgba(30,26,29,.09)" });
  return (
    <Bottom label="Añadir a mano" onClose={onClose}>
      <SheetHead><div className="flex items-center justify-between"><h2 style={{ margin: 0, fontSize: 21, fontWeight: 700, letterSpacing: "-.02em" }}>Añadir a mano</h2>
        <button onClick={onClose} aria-label="Cerrar" className={`linkbtn ${mid}`} style={{ width: 40, height: 40, borderRadius: 99, ...WHITE }}><X size={18} /></button></div></SheetHead>
      <div className="grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
        {shown.map((m) => { const on = sel && sel.cat === m.cat && sel.model === m.model; return (
          <button key={m.cat + m.model} aria-pressed={!!on} onClick={() => pickModel(m)} className="linkbtn flex flex-col items-center" style={{ gap: 4, padding: "8px 2px 9px", borderRadius: 18, fontSize: 12.5, lineHeight: 1.15, fontWeight: on ? 700 : 550, ...opt(on) }}>
            <MachineIcon model={m.model} size={54} />{m.model}</button>); })}
        {!all && shown.length < models.length && <button onClick={() => setAll(true)} className="linkbtn flex flex-col items-center justify-center" style={{ gap: 4, minHeight: 88, borderRadius: 18, border: "1.5px dashed rgba(30,26,29,.22)", fontSize: 13, fontWeight: 550, color: C.muted }}><DotsThree size={26} weight="bold" />Otro</button>}
      </div>
      {variants.length > 1 && <div role="group" aria-label="Marca" className="flex" style={{ gap: 8 }}>{variants.map((x) => <button key={x.id} aria-pressed={brand === x.id} onClick={() => pickBrand(x)} className="linkbtn" style={{ flex: 1, height: 46, borderRadius: 99, fontSize: 15.5, fontWeight: 600, ...opt(brand === x.id) }}>{x.label}</button>)}</div>}
      {v && v.colors.length > 1 && <div role="group" aria-label="Color" className="flex flex-wrap" style={{ gap: 8 }}>{v.colors.map((c) => <button key={c} aria-pressed={color === c} onClick={() => setColor(c)} className="linkbtn flex items-center" style={{ gap: 7, height: 44, padding: "0 15px 0 12px", borderRadius: 99, fontSize: 15, fontWeight: 600, ...opt(color === c) }}><Dot name={c} size={16} />{c}</button>)}</div>}
      {ready && (
        <div className="flex items-center justify-between" style={{ ...CARD, padding: "8px 8px 8px 16px" }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>Cuántas</span>
          <span className="flex items-center" style={{ gap: 4 }}>
            <button aria-label="Una menos" disabled={n < 2} onClick={() => setN(n - 1)} className={`linkbtn ${mid}`} style={{ width: 44, height: 44, borderRadius: 99, ...WHITE, opacity: n < 2 ? 0.4 : 1 }}><Minus size={17} weight="bold" /></button>
            <b aria-live="polite" style={{ width: 40, textAlign: "center", fontSize: 22, fontWeight: 650, ...num }}>{n}</b>
            <button aria-label="Una más" onClick={() => setN(n + 1)} className={`linkbtn ${mid}`} style={{ width: 44, height: 44, borderRadius: 99, ...DARK }}><Plus size={17} weight="bold" /></button>
          </span>
        </div>
      )}
      <button disabled={!ready} onClick={() => onAdd({ cat: sel.cat, model: sel.model, brand, color }, n)} className="linkbtn flex-shrink-0" style={{ ...PLUM_BTN, position: "sticky", bottom: 0, zIndex: 1, ...(ready ? {} : { background: "#CDBFC8", boxShadow: "none" }) }}>{ready ? `Añadir ${n}` : sel ? (v ? "Elige el color" : "Elige la marca") : "Elige el modelo"}</button>
      {onCode && <button onClick={onCode} className="linkbtn" style={{ minHeight: 40, fontSize: 14.5, fontWeight: 600, color: C.ink }}>Escribir el código de la caja</button>}
    </Bottom>
  );
}

/* «Contar» cuando hoy ya hay un conteo registrado: sin preguntar, las cajas nuevas se sumarían encima al volver a contar todo */
/* `kind`: "saved" = lo del contador ya está registrado hoy · "fix" = son cambios sin guardar sobre el conteo de hoy ·
   "left" = un conteo a medias. `n`, `at`: lo que hay en el contador y su último cambio */
export const AgainSheet = ({ kind, entry, n, at, onClose, onAdd, onNew, onRegisterNew }) => {
  const white = { minHeight: 52, padding: "6px 14px", borderRadius: 999, fontSize: 16, fontWeight: 600, ...WHITE };
  const text = kind === "fix" ? <>Son del conteo de {whenLabel(entry.at)}. Registraste {nMachines(entry.total)} y ahora hay {n}.</>
    : kind === "left" ? <>{nMachines(n)}{at ? `, ${whenLabel(at)}` : ""}</> : null;
  return (
    <Bottom label={kind === "fix" ? "Cambios sin guardar" : kind === "left" ? "Conteo sin registrar" : "Ya hay un conteo de hoy"} onClose={onClose}>
      <h2 style={{ margin: "4px 0 0", ...(kind === "saved" ? big(26) : { fontSize: 23, fontWeight: 700 }), lineHeight: 1.15, letterSpacing: "-.015em" }}>
        {kind === "fix" ? "Tienes cambios sin guardar" : kind === "left" ? "Tienes un conteo sin registrar" : `Hoy ya registraste ${nMachines(entry.total)}`}</h2>
      {text && <p style={{ margin: "-6px 0 2px", fontSize: 16, lineHeight: 1.4, ...num }}>{text}</p>}
      <button onClick={onAdd} className="linkbtn flex items-center justify-center flex-shrink-0" style={{ ...PLUM_BTN, gap: 8 }}>{kind === "left" ? "Seguir con ese conteo" : "Añadir más a ese conteo"} <ArrowRight size={18} weight="bold" /></button>
      {kind === "fix" && n > 0 && <button onClick={onRegisterNew} className="linkbtn flex-shrink-0" style={white}>Guardar los cambios y empezar de cero</button>}
      <button onClick={onNew} className="linkbtn flex-shrink-0" style={{ ...white, ...(kind === "saved" ? {} : { color: "#A3402F" }) }}>
        {kind === "fix" ? "Descartar los cambios y empezar de cero" : kind === "left" ? "Descartarlo y empezar de cero" : "Empezar uno nuevo desde cero"}</button>
    </Bottom>
  );
};

/* barra de «Contar a mano» (la lista de siempre) dentro del flujo nuevo */
export const ManualBar = ({ total, onHome, onReview }) => (
  <div className="flex" style={{ gap: 9 }}>
    <Glass onClick={onHome} style={{ gap: 4, height: 60, padding: "0 20px 0 14px", fontSize: 15.5, fontWeight: 600 }}><CaretLeft size={15} weight="bold" />Inicio</Glass>
    <Glass plum onClick={onReview} disabled={!total} style={{ flex: 1, height: 60, gap: 8, fontSize: 16, fontWeight: 650, opacity: total ? 1 : 0.5 }}>{total ? `Revisar ${nMachines(total)}` : "Revisar"}<ArrowRight size={18} weight="bold" /></Glass>
  </div>
);
