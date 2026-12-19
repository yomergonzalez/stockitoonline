// @ts-nocheck
/* Stockito · escáner de cajas (prototipo). Vive en /demo/ y no toca el conteo real:
   guarda en sus propias claves (scan-demo-*). */
import { useEffect, useRef, useState } from "react";
import { BarcodeDetector, prepareZXingModule } from "barcode-detector/ponyfill";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import { ScanLine, X, Undo2, Minus, Keyboard, Copy, Check, ChevronDown, Trash2 } from "lucide-react";
import { CATEGORIES, BRANDS } from "../InventarioNespresso";
import { FORMATS, acceptCode, SEED_CODES, mergeCodes, fetchSharedCodes, shareCode, targetLabel, isValidTarget, allTargets, targetKey, bump, tallyTotal, tallyRows, tallyText } from "./scanLogic";

// el lector (wasm) va dentro de la app, sin depender de un CDN
prepareZXingModule({ overrides: { locateFile: (p, prefix) => (p.endsWith(".wasm") ? wasmUrl : prefix + p) } });

const TALLY_KEY = "scan-demo-conteo";
const CODES_KEY = "scan-demo-codigos"; // aprendidos en este móvil
const SHARED_KEY = "scan-demo-compartidos"; // copia de la lista de todos (Cloudflare; sirve sin red)
const PENDING_KEY = "scan-demo-pendientes"; // aprendidos aquí que aún no llegaron a la lista de todos
const who = () => ({ nick: localStorage.getItem("conteo-apodo") || "", device: localStorage.getItem("conteo-dispositivo") || "" });
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

const C = { bg: "#ECE8E3", surface: "#FFFFFF", ink: "#1E1A1D", muted: "#625A60", faint: "#8C8389", line: "#D9D3CC", accent: "#5E2750", accentSoft: "#F1E6EE", ok: "#2E8B57", warn: "#8A5F00" };
const SERIF = "'Fraunces Variable', Fraunces, Georgia, serif";

// recuadro de lectura, en fracción del visor (solo se lee lo que hay dentro)
const BOX = { w: 0.84, h: 0.34 };

const buzz = (ms = 40) => { try { navigator.vibrate?.(ms); } catch {} };
let audioCtx;
/* Safari solo deja sonar audio que se activa con un toque: se llama al pulsar */
const unlockAudio = () => {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch {}
};
const beep = (ok = true) => {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = ok ? 1320 : 440; g.gain.value = 0.06;
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + (ok ? 0.08 : 0.18));
  } catch {}
};

export default function ScanDemo() {
  const [local, setLocal] = useState(() => load(CODES_KEY, {}));
  const [shared, setShared] = useState(() => load(SHARED_KEY, {}));
  const [pending, setPending] = useState(() => load(PENDING_KEY, []));
  const codes = mergeCodes(SEED_CODES, shared, local);
  const [tally, setTally] = useState(() => load(TALLY_KEY, {}));
  const [cam, setCam] = useState("off"); // off | starting | on | error
  const [camErr, setCamErr] = useState("");
  const [toast, setToast] = useState(null); // { text, undo }
  const [unknown, setUnknown] = useState(null); // código sin dueño → hoja «¿Qué máquina es?»
  const [typing, setTyping] = useState(false);
  const [showCodes, setShowCodes] = useState(false);
  const [copied, setCopied] = useState(false);
  const [armClear, setArmClear] = useState(false);

  const videoRef = useRef(null);
  const viewRef = useRef(null);
  const streamRef = useRef(null);
  const pausedRef = useRef(false);
  const codesRef = useRef(codes);
  codesRef.current = codes;
  // mantener para leer: solo se lee mientras el botón está pulsado, y una caja por pulsación
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(false);
  const arm = (on) => { armedRef.current = on; setArmed(on); if (on) unlockAudio(); };
  pausedRef.current = !!unknown || typing;

  useEffect(() => { localStorage.setItem(TALLY_KEY, JSON.stringify(tally)); }, [tally]);
  useEffect(() => { localStorage.setItem(CODES_KEY, JSON.stringify(local)); }, [local]);
  useEffect(() => { localStorage.setItem(SHARED_KEY, JSON.stringify(shared)); }, [shared]);
  useEffect(() => { localStorage.setItem(PENDING_KEY, JSON.stringify(pending)); }, [pending]);

  /* al abrir y al volver la red: baja la lista de todos y sube lo aprendido aquí */
  const localRef = useRef(local); localRef.current = local;
  const pendingRef = useRef(pending); pendingRef.current = pending;
  const sync = async () => {
    try {
      let list = await fetchSharedCodes();
      for (const code of pendingRef.current) {
        const t = localRef.current[code];
        if (t) list = await shareCode(code, t, who());
        setPending((p) => p.filter((c) => c !== code));
      }
      setShared(list);
    } catch {}
  };
  useEffect(() => { sync(); window.addEventListener("online", sync); return () => window.removeEventListener("online", sync); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); }, [toast]);

  /* un código aceptado entra aquí (cámara o teclado) */
  const handleCode = (code) => {
    const t = codesRef.current[code];
    if (t && isValidTarget(t)) {
      setTally((p) => bump(p, t, 1));
      buzz(); beep(true);
      setToast({ text: `+1 ${targetLabel(t)}`, undo: () => setTally((p) => bump(p, t, -1)) });
    } else {
      buzz(120); beep(false);
      setUnknown(code);
    }
  };
  const handleRef = useRef(handleCode);
  handleRef.current = handleCode;

  const stopCam = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCam("off");
  };

  const startCam = async () => {
    unlockAudio();
    setCam("starting"); setCamErr("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      try { await track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch {}
      const v = videoRef.current;
      v.srcObject = stream;
      await v.play();
      setCam("on");
    } catch (e) {
      setCam("error");
      setCamErr(e?.name === "NotAllowedError" ? "No hay permiso para la cámara. Actívalo en Ajustes › Safari › Cámara, o sigue contando a mano." : "No se pudo abrir la cámara. Sigue contando a mano.");
    }
  };

  /* bucle de lectura: recorta el recuadro del vídeo y lo pasa al lector */
  useEffect(() => {
    if (cam !== "on") return;
    const detector = new BarcodeDetector({ formats: FORMATS });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let alive = true, busy = false, timer;
    const tick = async () => {
      if (!alive) return;
      const v = videoRef.current, view = viewRef.current;
      if (!busy && armedRef.current && !pausedRef.current && v?.videoWidth && view) {
        busy = true;
        try {
          // object-fit: cover → qué parte del vídeo cae dentro del recuadro
          const vw = v.videoWidth, vh = v.videoHeight, cw = view.clientWidth, ch = view.clientHeight;
          const s = Math.max(cw / vw, ch / vh);
          const ox = (vw * s - cw) / 2, oy = (vh * s - ch) / 2;
          const bw = cw * BOX.w, bh = ch * BOX.h, bx = (cw - bw) / 2, by = (ch - bh) / 2;
          const sx = (bx + ox) / s, sy = (by + oy) / s, sw = bw / s, sh = bh / s;
          canvas.width = Math.round(sw); canvas.height = Math.round(sh);
          ctx.drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
          const found = await detector.detect(canvas);
          const code = found.map((b) => acceptCode(b.format, b.rawValue)).find(Boolean) || null;
          if (code && armedRef.current) { arm(false); handleRef.current(code); }
        } catch {}
        busy = false;
      }
      timer = setTimeout(tick, 120);
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, [cam]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  const assign = (t) => {
    const code = unknown, target = { cat: t.cat, model: t.model, brand: t.brand, color: t.color };
    setLocal((p) => ({ ...p, [code]: target }));
    setPending((p) => (p.includes(code) ? p : [...p, code]));
    shareCode(code, target, who()).then((list) => { setShared(list); setPending((p) => p.filter((c) => c !== code)); }).catch(() => {});
    setTally((p) => bump(p, t, 1));
    setToast({ text: `Guardado. +1 ${targetLabel(t)}`, undo: () => setTally((p) => bump(p, t, -1)) });
    setUnknown(null);
  };

  const rows = tallyRows(tally);
  const total = tallyTotal(tally);
  const codeList = Object.entries(codes);

  const copy = async () => {
    try { await navigator.clipboard.writeText(tallyText(tally)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {}
  };

  return (
    <div style={{ minHeight: "100%", background: C.bg, color: C.ink, paddingBottom: 40 }}>
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "14px 16px 0" }}>
        <header className="flex items-center justify-between" style={{ marginBottom: 12 }}>
          <div className="flex items-baseline" style={{ gap: 8 }}>
            <span style={{ fontFamily: SERIF, fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em" }}>stockito</span>
            <span style={{ fontSize: 12, fontWeight: 600, color: C.accent, background: C.accentSoft, borderRadius: 999, padding: "2px 8px" }}>escáner · prueba</span>
          </div>
          <a href="../" style={{ fontSize: 13, color: C.muted }}>Ir a la app</a>
        </header>

        {/* visor */}
        <div ref={viewRef} className="relative overflow-hidden" style={{ height: "42vh", minHeight: 240, borderRadius: 16, background: "#141114" }}>
          <video ref={videoRef} playsInline muted className="absolute inset-0 w-full h-full" style={{ objectFit: "cover", opacity: cam === "on" ? 1 : 0 }} />
          {cam === "on" && (
            <>
              {/* oscurece fuera del recuadro */}
              <div className="absolute pointer-events-none" style={{ left: `${(1 - BOX.w) * 50}%`, top: `${(1 - BOX.h) * 50}%`, width: `${BOX.w * 100}%`, height: `${BOX.h * 100}%`, borderRadius: 10, boxShadow: `0 0 0 2000px rgba(20,17,20,${armed ? ".55" : ".35"})`, border: `2px ${armed ? "solid" : "dashed"} ${unknown ? "#E7B65C" : armed ? "#fff" : "rgba(255,255,255,.6)"}` }} />
              {armed && <div className="absolute pointer-events-none" style={{ left: `${(1 - BOX.w) * 50 + 2}%`, right: `${(1 - BOX.w) * 50 + 2}%`, top: "50%", height: 2, background: "rgba(226,185,212,.95)", boxShadow: "0 0 8px rgba(226,185,212,.9)" }} />}
              <p className="absolute left-0 right-0 text-center" style={{ bottom: 12, color: "#fff", fontSize: 13, opacity: 0.9 }}>{armed ? "Leyendo…" : "Apunta a la etiqueta y mantén pulsado"}</p>
              <button onClick={stopCam} aria-label="Cerrar cámara" className="absolute flex items-center justify-center" style={{ top: 10, right: 10, width: 36, height: 36, borderRadius: 999, background: "rgba(0,0,0,.45)", color: "#fff" }}><X size={18} /></button>
            </>
          )}
          {cam !== "on" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center" style={{ padding: 24, gap: 14, color: "#fff" }}>
              <ScanLine size={36} style={{ opacity: 0.85 }} />
              {cam === "error" ? <p style={{ fontSize: 14, maxWidth: 300, opacity: 0.9 }}>{camErr}</p>
                : <p style={{ fontSize: 14, maxWidth: 280, opacity: 0.85 }}>Escanea cada caja: suma una al modelo y color que toque.</p>}
              <button onClick={startCam} disabled={cam === "starting"} style={{ background: C.accent, color: "#fff", borderRadius: 999, padding: "12px 22px", fontWeight: 600, fontSize: 15 }}>
                {cam === "starting" ? "Abriendo cámara…" : cam === "error" ? "Probar otra vez" : "Escanear cajas"}
              </button>
            </div>
          )}
        </div>

        {cam === "on" && (
          <button
            onPointerDown={(e) => { e.preventDefault(); if (!unknown) arm(true); }}
            onPointerUp={() => arm(false)} onPointerLeave={() => arm(false)} onPointerCancel={() => arm(false)}
            onContextMenu={(e) => e.preventDefault()}
            aria-pressed={armed}
            className="w-full flex items-center justify-center"
            style={{ marginTop: 10, gap: 8, height: 64, borderRadius: 999, background: armed ? C.ink : C.accent, color: "#fff", fontWeight: 600, fontSize: 17,
              touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", transform: armed ? "scale(.98)" : "none", transition: "transform .08s, background .08s" }}>
            <ScanLine size={20} /> {armed ? "Leyendo… suelta para parar" : "Mantén pulsado para leer"}
          </button>
        )}

        <div className="flex justify-end" style={{ marginTop: 8 }}>
          <button onClick={() => setTyping(true)} className="flex items-center" style={{ gap: 6, fontSize: 13, color: C.muted, padding: "6px 4px" }}><Keyboard size={15} /> Escribir código</button>
        </div>

        {/* lo escaneado */}
        <section style={{ marginTop: 6, background: C.surface, borderRadius: 14, padding: "14px 16px", boxShadow: "0 1px 2px rgba(30,26,29,.06),0 4px 14px rgba(30,26,29,.06)" }}>
          <div className="flex items-baseline justify-between" style={{ marginBottom: rows.length ? 8 : 0 }}>
            <h2 style={{ fontSize: 13, fontWeight: 600, color: C.muted, textTransform: "uppercase", letterSpacing: ".06em" }}>Escaneado</h2>
            <span><span style={{ fontFamily: SERIF, fontSize: 30, fontWeight: 500 }}>{total}</span> <span style={{ fontFamily: SERIF, fontStyle: "italic", color: C.muted }}>{total === 1 ? "caja" : "cajas"}</span></span>
          </div>
          {!rows.length && <p style={{ fontSize: 14, color: C.faint, marginTop: 4 }}>Todavía nada. Cada caja leída aparece aquí.</p>}
          {CATEGORIES.map((cat) => {
            const rs = rows.filter((r) => r.cat === cat.id);
            if (!rs.length) return null;
            return (
              <div key={cat.id} style={{ marginTop: 6 }}>
                <div style={{ fontFamily: SERIF, fontSize: 16, fontWeight: 600, margin: "6px 0 2px" }}>{cat.name}</div>
                {rs.map((r) => (
                  <div key={targetKey(r)} className="flex items-center justify-between" style={{ padding: "8px 0", borderTop: `1px solid #EEEAE5` }}>
                    <span style={{ fontSize: 15 }}>{targetLabel(r)}</span>
                    <span className="flex items-center" style={{ gap: 10 }}>
                      <button aria-label={`Quitar una ${targetLabel(r)}`} onClick={() => setTally((p) => bump(p, r, -1))} className="flex items-center justify-center" style={{ width: 32, height: 32, borderRadius: 999, border: `1px solid ${C.line}`, color: C.muted }}><Minus size={15} /></button>
                      <span style={{ minWidth: 22, textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums", fontSize: 16 }}>{r.n}</span>
                    </span>
                  </div>
                ))}
              </div>
            );
          })}
          {!!rows.length && (
            <div className="flex" style={{ gap: 10, marginTop: 12 }}>
              <button onClick={copy} className="flex items-center justify-center flex-1" style={{ gap: 6, borderRadius: 999, padding: "10px 14px", background: C.ink, color: "#fff", fontWeight: 600, fontSize: 14 }}>
                {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copiado" : "Copiar resumen"}
              </button>
              <button onClick={() => { if (armClear) { setTally({}); setArmClear(false); } else { setArmClear(true); setTimeout(() => setArmClear(false), 4000); } }} className="flex items-center justify-center" style={{ gap: 6, borderRadius: 999, padding: "10px 14px", border: `1px solid ${armClear ? "#A23A2A" : C.line}`, color: armClear ? "#A23A2A" : C.muted, fontSize: 14 }}>{armClear ? "¿Borrar todo?" : "Empezar de cero"}</button>
            </div>
          )}
        </section>

        {/* códigos conocidos */}
        <section style={{ marginTop: 12 }}>
          <button onClick={() => setShowCodes((s) => !s)} className="flex items-center justify-between w-full" style={{ padding: "10px 2px", fontSize: 14, color: C.muted }}>
            <span>Códigos conocidos · {codeList.length}</span>
            <ChevronDown size={16} style={{ transform: showCodes ? "rotate(180deg)" : "none" }} />
          </button>
          {showCodes && (
            <div style={{ background: C.surface, borderRadius: 12, padding: "4px 14px" }}>
              {!codeList.length && <p style={{ fontSize: 13, color: C.faint, padding: "10px 0" }}>Aún ninguno. Cuando escanees uno nuevo, te pregunta qué máquina es, lo recuerda y lo comparte con los demás.</p>}
              {codeList.map(([code, t]) => (
                <div key={code} className="flex items-center justify-between" style={{ padding: "8px 0", borderTop: `1px solid #EEEAE5`, gap: 8 }}>
                  <span style={{ minWidth: 0 }}>
                    <span className="block" style={{ fontSize: 14 }}>{targetLabel(t)}</span>
                    <span className="block" style={{ fontSize: 12, color: C.faint, fontVariantNumeric: "tabular-nums" }}>{code} · {t.src === "aqui" ? (pending.includes(code) ? "aprendido aquí, sin compartir aún" : "aprendido aquí") : t.src === "todos" ? "de la lista de todos" : "de serie"}</span>
                  </span>
                  {t.src === "aqui" && <button aria-label={`Olvidar ${code}`} onClick={() => { setLocal((p) => { const n = { ...p }; delete n[code]; return n; }); setPending((p) => p.filter((c) => c !== code)); }} style={{ color: C.faint, padding: 6 }}><Trash2 size={15} /></button>}
                </div>
              ))}
            </div>
          )}
        </section>
        <p style={{ fontSize: 12, color: C.faint, marginTop: 14, lineHeight: 1.5 }}>Prototipo. Lo que escanees aquí no cambia tu conteo de la app.</p>
      </div>

      {toast && (
        <div className="fixed left-0 right-0 flex justify-center" style={{ bottom: 20, zIndex: 50, padding: "0 16px" }}>
          <div role="status" className="flex items-center" style={{ gap: 12, background: C.ink, color: "#fff", borderRadius: 999, padding: "10px 10px 10px 18px", fontSize: 15, fontWeight: 500, boxShadow: "0 6px 20px rgba(0,0,0,.25)" }}>
            <span>{toast.text}</span>
            <button onClick={() => { toast.undo(); setToast(null); }} className="flex items-center" style={{ gap: 4, background: C.bg, color: C.ink, borderRadius: 999, padding: "6px 12px", fontSize: 13, fontWeight: 600 }}><Undo2 size={14} /> Deshacer</button>
          </div>
        </div>
      )}

      {unknown && <AssignSheet code={unknown} onPick={assign} onSkip={() => setUnknown(null)} />}
      {typing && <TypeSheet onClose={() => setTyping(false)} onCode={(c) => { setTyping(false); handleCode(c); }} />}
    </div>
  );
}

function BottomSheet({ children, onClose, label }) {
  return (
    <div className="fixed inset-0 flex items-end justify-center" style={{ zIndex: 60, background: "rgba(30,26,29,.45)" }} onClick={onClose}>
      <div role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 480, maxHeight: "85vh", overflow: "auto", background: C.bg, borderRadius: "18px 18px 0 0", padding: "18px 16px 28px" }}>
        {children}
      </div>
    </div>
  );
}

/* código nuevo: modelo → marca → color, en pasos cortos */
function AssignSheet({ code, onPick, onSkip }) {
  const [model, setModel] = useState(null); // { cat, model }
  const targets = allTargets();
  const forModel = model ? targets.filter((t) => t.cat === model.cat && t.model === model.model) : [];
  const brands = [...new Set(forModel.map((t) => t.brand))];
  const [brand, setBrand] = useState(null);
  const colors = forModel.filter((t) => t.brand === brand);

  // si solo hay una opción, no preguntes
  useEffect(() => { if (model && brands.length === 1) setBrand(brands[0]); }, [model]);
  useEffect(() => { if (brand && colors.length === 1 && colors[0].color === "") onPick(colors[0]); }, [brand]);

  const chip = (active) => ({ borderRadius: 999, padding: "9px 14px", fontSize: 14, fontWeight: 500, border: `1px solid ${active ? C.accent : C.line}`, background: active ? C.accentSoft : C.surface, color: C.ink });
  return (
    <BottomSheet onClose={onSkip} label="Código nuevo">
      <p style={{ fontSize: 12, fontWeight: 600, color: C.warn, textTransform: "uppercase", letterSpacing: ".06em" }}>Código nuevo</p>
      <h2 style={{ fontFamily: SERIF, fontSize: 24, fontWeight: 600, margin: "4px 0 2px" }}>¿Qué máquina es?</h2>
      <p style={{ fontSize: 13, color: C.muted, fontVariantNumeric: "tabular-nums" }}>{code} · se guarda para la próxima caja y para los demás</p>

      <h3 style={{ fontSize: 13, color: C.muted, margin: "16px 0 8px" }}>Modelo</h3>
      {CATEGORIES.map((cat) => (
        <div key={cat.id} style={{ marginBottom: 8 }}>
          <div style={{ fontSize: 12, color: C.faint, marginBottom: 6 }}>{cat.name}</div>
          <div className="flex flex-wrap" style={{ gap: 6 }}>
            {cat.models.map((m) => {
              const active = model?.cat === cat.id && model?.model === m.name;
              return <button key={m.name} onClick={() => { setModel({ cat: cat.id, model: m.name }); setBrand(null); }} style={chip(active)}>{m.name}</button>;
            })}
          </div>
        </div>
      ))}

      {model && brands.length > 1 && (
        <>
          <h3 style={{ fontSize: 13, color: C.muted, margin: "14px 0 8px" }}>Marca</h3>
          <div className="flex flex-wrap" style={{ gap: 6 }}>
            {brands.map((b) => <button key={b} onClick={() => setBrand(b)} style={chip(brand === b)}>{BRANDS.find((x) => x.id === b)?.label}</button>)}
          </div>
        </>
      )}

      {brand && colors.length > 0 && colors[0].color !== "" && (
        <>
          <h3 style={{ fontSize: 13, color: C.muted, margin: "14px 0 8px" }}>Color</h3>
          <div className="flex flex-wrap" style={{ gap: 6 }}>
            {colors.map((t) => <button key={t.color} onClick={() => onPick(t)} style={chip(false)}>{t.color}</button>)}
          </div>
        </>
      )}

      <button onClick={onSkip} style={{ marginTop: 20, width: "100%", borderRadius: 999, padding: "12px 14px", border: `1px solid ${C.line}`, color: C.muted, fontSize: 14, background: "transparent" }}>No es una máquina, ignorar</button>
    </BottomSheet>
  );
}

function TypeSheet({ onClose, onCode }) {
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const submit = (e) => {
    e.preventDefault();
    const s = v.replace(/\s+/g, "");
    const code = acceptCode(/^\d+$/.test(s) ? "ean_13" : "code_128", s);
    if (!code) { setErr("Tiene que ser un EAN de 13 cifras o un código que empiece por 55N."); return; }
    onCode(code);
  };
  return (
    <BottomSheet onClose={onClose} label="Escribir código">
      <h2 style={{ fontFamily: SERIF, fontSize: 22, fontWeight: 600, marginBottom: 10 }}>Escribir código</h2>
      <form onSubmit={submit} className="flex" style={{ gap: 8 }}>
        <input autoFocus value={v} onChange={(e) => { setV(e.target.value); setErr(""); }} inputMode="text" placeholder="8412345678905" aria-label="Código"
          style={{ flex: 1, borderRadius: 12, border: `1px solid ${C.line}`, padding: "12px 14px", fontSize: 16, background: C.surface }} />
        <button type="submit" style={{ borderRadius: 999, padding: "0 18px", background: C.accent, color: "#fff", fontWeight: 600 }}>Sumar</button>
      </form>
      {err && <p style={{ fontSize: 13, color: "#A23A2A", marginTop: 8 }}>{err}</p>}
    </BottomSheet>
  );
}
