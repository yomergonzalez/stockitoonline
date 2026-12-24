// @ts-nocheck
/* Lógica pura del escáner de prueba (/demo). Sin React ni cámara, para poder testearla. */
import { CATEGORIES, BRANDS, keysFor, buildCounts, linesOf } from "../InventarioNespresso";

/* Qué lee: EAN-13 siempre; Code 128 / Code 39 / DataMatrix si empieza por 55N, o si es un GS1 con (01) GTIN
   (p. ej. la Pixie De'Longhi EN 127.BL: «(01)07630751764932(10)6047T10801» → EAN 7630751764932). Nada más. */
export const FORMATS = ["ean_13", "code_128", "code_39", "data_matrix"];
const eanOk = (v) => {
  const d = v.split("").map(Number);
  const sum = d.slice(0, -1).reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === d[d.length - 1];
};
/* GTIN dentro de un GS1-128 / GS1 DataMatrix: AI 01 + 14 dígitos. Si empieza por 0 es un EAN-13. */
export const gs1Gtin = (raw) => {
  const v = String(raw || "").replace(/^\][A-Za-z]\d/, "").replace(/^[\x1d\s]+/, "").replace(/\s/g, "");
  const m = /^\(01\)(\d{14})/.exec(v) || /^01(\d{14})/.exec(v);
  if (!m || !eanOk(m[1])) return null;
  return m[1][0] === "0" ? m[1].slice(1) : m[1];
};
export const acceptCode = (format, raw) => {
  const v = String(raw || "").trim();
  if (format === "ean_13") return /^\d{13}$/.test(v) ? v : null;
  // SKU de De'Longhi: «55N0000078», a veces con sufijo de lote («55N0000078-S660504», Carlos 22 dic): solo cuenta el SKU
  const sku = /^55N\d+/i.exec(v);
  if (sku) return sku[0].toUpperCase();
  return format === "code_39" ? null : gs1Gtin(v);
};

/* Los códigos de serie (fichas de El Corte Inglés) viven en D1, no aquí: worker/seed-codes.sql.
   Así borrar uno desde el escáner lo borra para todos. */

/* destino legible: "Pop · Krups · Blanca" */
export const targetLabel = (t) => {
  if (!t) return "";
  const brand = BRANDS.find((b) => b.id === t.brand)?.label || t.brand;
  return [t.model, brand, t.color].filter(Boolean).join(" · ");
};

/* La Pixie se cuenta sin color, como en el GESIMO, pero cada color tiene su código. El escáner lo enseña al leer; el conteo y el
   resumen no cambian (Yomer, 24 dic 2026). Códigos vistos en cajas reales. */
const BOX_COLORS = {
  "8004399028760": "Azul", "55N0000291": "Azul", "7630751764932": "Azul",
  "8004399028753": "Plata", "55N0000290": "Plata", "7630751764918": "Plata",
  "8432322550406": "Verde", "8432322550390": "Titan",
};
/* el destino de un código, con el color de la caja para enseñarlo. No usar para sumar: ese color no está en el catálogo */
export const withBoxColor = (code, t) => (t && t.model === "Pixie" && !t.color && BOX_COLORS[code] ? { ...t, color: BOX_COLORS[code] } : t);

/* ¿existe ese modelo/marca/color en el catálogo de la app? */
export const isValidTarget = (t) => {
  const cat = CATEGORIES.find((c) => c.id === t?.cat);
  const model = cat?.models.find((m) => m.name === t.model);
  const keys = model && keysFor(model, t.brand);
  return !!keys && keys.includes(t.color ?? "");
};

/* opciones para el selector «¿Qué máquina es?» */
export const allTargets = () => {
  const out = [];
  for (const cat of CATEGORIES)
    for (const model of cat.models)
      for (const b of BRANDS) {
        const keys = keysFor(model, b.id);
        if (!keys) continue;
        for (const color of keys) out.push({ cat: cat.id, catName: cat.name, model: model.name, brand: b.id, color });
      }
  return out;
};

export const targetKey = (t) => `${t.cat}/${t.model}/${t.brand}/${t.color}`;

/* tally: { "cat/model/brand/color": n } */
export const bump = (tally, t, d = 1) => {
  const k = targetKey(t);
  const n = Math.max(0, (tally[k] || 0) + d);
  const next = { ...tally };
  if (n) next[k] = n; else delete next[k];
  return next;
};

export const tallyTotal = (tally) => Object.values(tally).reduce((s, n) => s + n, 0);

/* filas en el orden de GESIMO (el mismo que la app) */
export const tallyRows = (tally) =>
  allTargets().filter((t) => tally[targetKey(t)]).map((t) => ({ ...t, n: tally[targetKey(t)] }));

export const tallyText = (tally) => {
  const rows = tallyRows(tally);
  const n = tallyTotal(tally);
  return [`Escaneado con Stockito (prueba) · ${n} ${n === 1 ? "caja" : "cajas"}`, ...rows.map((r) => `${targetLabel(r)}: ${r.n}`)].join("\n");
};

/* Una caja se cuenta una vez: el mismo código no vuelve a sumar hasta que sale del recuadro
   al menos `gapMs` (o se lee otro código entremedias). */
export const makeRepeatGuard = (gapMs = 1200) => {
  let last = null, lastSeen = 0;
  return (code, now) => {
    if (code === null) return false;
    const fresh = code !== last || now - lastSeen > gapMs;
    last = code; lastSeen = now;
    return fresh;
  };
};

/* Lista compartida: Worker de Cloudflare + D1 (carpeta worker/). Vacío = cada móvil recuerda solo lo suyo.
   Desplegado el 19 dic 2026 (cuenta Cloudflare nueva, solo Stockito). */
export const CODES_API = "https://stockito-api.yomerg.workers.dev";

/* ¿Manda lo aprendido en este móvil? Solo si la lista de todos no tiene el código, si aún no se ha enviado (pending) o si
   aquí se corrigió justo lo que la lista sigue diciendo (`over`). En los demás casos manda la lista: antes ganaba siempre
   el móvil y las correcciones no le llegaban nunca (23 dic: una Next de Krups contada como De'Longhi). */
const localWins = (code, t, shared, pending) => {
  const s = (shared || {})[code];
  return !isValidTarget(s) || (pending || []).includes(code) || (!!t.over && t.over === targetKey(s));
};

/* Orden de prioridad en este móvil: lo aprendido aquí si `localWins` > la lista de todos > los de serie. */
export const mergeCodes = (seed, shared, local, removed = [], pending = []) => {
  const out = {};
  const mine = Object.fromEntries(Object.entries(local || {}).filter(([code, t]) => localWins(code, t, shared, pending)));
  for (const [src, list] of [["serie", seed], ["todos", shared], ["aqui", mine]])
    for (const [code, t] of Object.entries(list || {}))
      if (isValidTarget(t)) out[code] = { cat: t.cat, model: t.model, brand: t.brand, color: t.color, src };
  // borrados en este móvil (p. ej. uno de serie equivocado), salvo que se haya vuelto a registrar aquí
  for (const code of removed || []) if (!(local || {})[code]) delete out[code];
  return out;
};

/* quita lo aprendido aquí que la lista de todos ya tiene, para que no reaparezca si luego se borra de la lista */
export const settleLocal = (local, shared, pending = []) => {
  const keep = Object.entries(local).filter(([code, t]) => localWins(code, t, shared, pending));
  return keep.length === Object.keys(local).length ? local : Object.fromEntries(keep);
};

const apiFull = async (init) => {
  if (!CODES_API) throw new Error("Sin lista compartida");
  const res = await fetch(`${CODES_API}/codes`, init);
  const data = await res.json();
  if (!data?.ok) throw new Error(data?.error || "Error de la lista de códigos");
  return data;
};
const api = async (init) => (await apiFull(init)).codes || {};
export const fetchSharedCodes = () => api();
export const shareCode = (code, target, who = {}) => {
  const { cat, model, brand, color } = target;
  // text/plain: sin petición previa de CORS
  // → { codes, pending }: pending = el servidor lo dejó «por aprobar» (móvil que no es de Carlos ni de Yomer, 22 dic)
  return apiFull({ method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ code, target: { cat, model, brand, color }, nick: who.nick || "", device: who.device || "" }) })
    .then((d) => ({ codes: d.codes || {}, pending: !!d.pending }));
};

/* borra un código de la lista de todos (solo móviles con acceso al escáner; el servidor lo comprueba) */
export const deleteCode = (code, who = {}) =>
  api({ method: "DELETE", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ code, device: who.device || "" }) });

/* Linterna «Auto» (Yomer, 21 dic: el reflejo en las etiquetas blancas estropeaba lecturas): se empieza sin luz y se
   enciende solo si el recuadro está oscuro (brillo medio < DARK_LEVEL, de 0 a 255). TORCH_AFTER_MS ya no se usa (22 dic). */
export const TORCH_AFTER_MS = 1000;
export const DARK_LEVEL = 70;
export const meanLuma = (data, step = 37) => {
  let sum = 0, n = 0;
  for (let i = 0; i + 2 < data.length; i += step * 4) { sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; n++; }
  return n ? sum / n : 255;
};
/* 22 dic: ya no se enciende solo por llevar 1 s sin leer. En las pruebas de Yomer, 13 de 14 fallos acabaron con la linterna
   encendida y su reflejo encima de las barras; Carlos lee el 80 % sin ella. Ahora solo se enciende si el recuadro está oscuro. */
export const torchNeeded = (heldMs, luma) => luma < DARK_LEVEL;
/* lo que se guarda en tiempos/lecturas: el modo y, en «auto», si la luz estaba encendida al leer o al soltar */
export const torchTag = (has, mode, on) => (!has ? "sin" : mode === "auto" ? (on ? "auto-on" : "auto-off") : mode);
export const torchText = (tag) =>
  !tag || tag === "sin" ? "sin linterna"
  : ({ "auto-on": "linterna auto, encendida", "auto-off": "linterna auto, apagada", auto: "linterna al pulsar", fija: "linterna siempre", no: "linterna apagada" })[tag] || `linterna ${tag}`;

/* Confirmación: un código solo cuenta cuando sale idéntico en N fotogramas seguidos (21 dic: con cajas reales, ZXing
   dio lecturas falsas con dígito de control válido, p. ej. 8004399024649 leído como 6013320022649). Un fotograma sin
   código no rompe la racha; uno con otro código, sí. */
export const makeConfirm = (need = 2) => {
  let last = null, n = 0;
  const feed = (code) => {
    if (!code) return null;
    if (code === last) n += 1; else { last = code; n = 1; }
    return n >= need ? code : null;
  };
  feed.reset = () => { last = null; n = 0; };
  return feed;
};

/* ── Lecturas difíciles (Yomer, 21 dic): foto pequeña del recuadro cuando cuesta leer, para revisarlas ──
   Solo cuentan los móviles con acceso al escáner (el servidor lo comprueba). */
export const HARD_MS = 3000; // leyó, pero tardó más que esto
export const GAVE_UP_MS = 1000; // soltó sin leer tras al menos esto (menos = toque sin querer)
export const isHardRead = (outcome, ms) => outcome === "nuevo" || (outcome === "ok" ? ms > HARD_MS : ms >= GAVE_UP_MS);
const post = async (path, body) => {
  const res = await fetch(`${CODES_API}${path}`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!data?.ok) throw new Error(data?.error || "Error");
  return data;
};
export const sendHardRead = (r) => post("/lecturas", r);
export const listHardReads = (device, img = true) => post("/lecturas/lista", { device, img }).then((d) => ({ items: d.items || [], stats: d.stats || null }));
/* cámaras traseras (nombres en inglés o español, según el idioma del iPhone); la principal es la que no es triple, dual,
   gran angular ni teleobjetivo */
export const isBack = (l) => /back|rear|trasera|posterior/i.test(l);
export const pickMainBack = (devs) => {
  const back = devs.filter((d) => d.kind === "videoinput" && isBack(d.label || ""));
  const plain = back.filter((d) => !/triple|dual|doble|ultra|gran angular|wide|tele/i.test(d.label));
  return (plain.length ? plain : back).sort((a, b) => a.label.length - b.label.length)[0] || null;
};
/* Filas de tiempos que no llegan (sin red en el almacén, 22 dic) se guardan y se reenvían luego: si no, un corte de
   red se ve igual que «no pasó nada». Máximo QUEUE_MAX filas; cada una lleva cuándo pasó (at) */
const QUEUE_KEY = "scan-demo-pendientes", QUEUE_MAX = 300;
const readQueue = () => { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]") || []; } catch { return []; } };
const writeQueue = (q) => { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-QUEUE_MAX))); } catch {} };
export const queueTiming = (t) => writeQueue([...readQueue(), t]);
let flushing = false;
export const flushTimings = async () => {
  if (flushing) return; flushing = true;
  try {
    let q = readQueue();
    while (q.length) {
      await post("/lecturas/tiempo", q[0]);
      q = readQueue().slice(1); writeQueue(q);
    }
  } catch {} finally { flushing = false; }
};
export const sendTiming = (t) => {
  const row = { ...t, at: t.at || new Date().toISOString() };
  return post("/lecturas/tiempo", row).then((r) => { flushTimings(); return r; }, (e) => { queueTiming(row); throw e; });
};
/* al salir del escáner: fetch con keepalive para que llegue aunque la página se cierre */
export const sendTimingLeaving = (t) => { try { fetch(`${CODES_API}/lecturas/tiempo`, { method: "POST", keepalive: true, headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(t) }).catch(() => {}); } catch {} };
/* códigos por aprobar (solo Yomer) */
export const listProposals = (device) => post("/propuestas/lista", { device }).then((d) => d.items || []);
export const approveProposal = (id, device) => post("/propuestas/aprobar", { id, device }).then((d) => d.codes || {});
export const rejectProposal = (id, device) => post("/propuestas/rechazar", { id, device });
/* «1,2 s» */
export const secs = (ms) => `${(ms / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: ms && ms < 10000 ? 1 : 0 })} s`;
export const deleteHardRead = (id, device) => post("/lecturas/borrar", { id, device });
/* «iPhone · iOS 18.2 · Safari» a partir del userAgent, para leerlo rápido */
export const phoneLabel = (ua = "") => {
  const ios = /iPhone OS (\d+)_(\d+)/.exec(ua) || /CPU OS (\d+)_(\d+)/.exec(ua);
  const and = /Android (\d+(?:\.\d+)?)/.exec(ua);
  const dev = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : and ? "Android" : "Ordenador";
  const os = ios ? `iOS ${ios[1]}.${ios[2]}` : and ? `Android ${and[1]}` : "";
  const app = /CriOS|Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "app";
  return [dev, os, app].filter(Boolean).join(" · ");
};

/* ── «Pasar al conteo»: suma lo escaneado al conteo de la app (clave conteo-actual) ──────────
   stored  = conteo-actual ya leído (o null) · history = conteo-historial (más nuevo primero)
   zone    = "fuera" (Mostrador) | "dentro" (Depósito) · zonesOn = ajuste «Separar mostrador y depósito»
   Si lo que hay en el contador es el último conteo ya guardado de otro día, se empieza de 0
   (igual que hace la app al abrir otro día), para no sumar encima de lo de la semana pasada. */
const dayKey = (d) => { const x = new Date(d); return x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate(); };
const sumCounts = (a, b) => {
  const out = buildCounts(a || {});
  for (const cat of CATEGORIES) for (const m of cat.models) for (const br of BRANDS) {
    const keys = keysFor(m, br.id);
    if (keys) for (const k of keys) out[cat.id][m.name][br.id][k] += Number(b?.[cat.id]?.[m.name]?.[br.id]?.[k]) || 0;
  }
  return out;
};
const sumExtras = (a = [], b = []) => {
  const map = new Map();
  for (const e of [...a, ...b]) map.set(e.name, (map.get(e.name) || 0) + (Number(e.qty) || 0));
  return [...map].map(([name, qty]) => ({ name, qty }));
};
export const tallyToCounts = (tally) => {
  const c = buildCounts();
  for (const t of allTargets()) { const n = tally[targetKey(t)]; if (n) c[t.cat][t.model][t.brand][t.color] += n; }
  return c;
};

export const applyToCount = (stored, history, tally, zone, zonesOn, now = Date.now()) => {
  let s = stored && typeof stored === "object" ? stored : {};
  const other = s.other && typeof s.other === "object" ? s.other : null;
  const last = (Array.isArray(history) ? history : []).find((h) => h && !h.deleted && h.counts) || null;
  let resetFrom = null;
  if (last && dayKey(last.at) < dayKey(now)) {
    const live = linesOf(sumCounts(s.counts, other?.counts), sumExtras(s.extras, other?.extras));
    if (live.length && JSON.stringify(live) === JSON.stringify(linesOf(last.counts, last.extras))) {
      s = { counts: buildCounts(), extras: (s.extras || []).map((e) => ({ ...e, qty: 0 })), reviewed: {}, zone: "fuera", other: null };
      resetFrom = last.id;
    }
  }
  const add = tallyToCounts(tally);
  const target = zonesOn ? zone : s.zone === "dentro" ? "dentro" : "fuera";
  const next = { ...s, counts: buildCounts(s.counts || {}), extras: Array.isArray(s.extras) ? s.extras : [], reviewed: s.reviewed || {}, zone: s.zone === "dentro" ? "dentro" : "fuera", savedAt: new Date(now).toISOString() };
  if (target === next.zone) next.counts = sumCounts(next.counts, add);
  else {
    const o = s.other && typeof s.other === "object" ? s.other : { counts: buildCounts(), extras: [], reviewed: {} };
    next.other = { ...o, counts: sumCounts(o.counts, add) };
  }
  return { next, resetFrom };
};

/* Lo que ya tiene el conteo de la app, para decir en Contar «Se sumarán a las N del conteo» (Yomer, 21 dic: al volver
   al escáner el total sale a 0 y no se entendía que se suma a lo anterior). null si no hay nada o si el conteo es uno
   ya guardado de otro día (applyToCount empezaría uno nuevo). Solo máquinas, por zona. */
export const countSoFar = (stored, history, now = Date.now()) => {
  const s = stored && typeof stored === "object" ? stored : {};
  const { resetFrom } = applyToCount(s, history, {}, "fuera", true, now);
  if (resetFrom) return null;
  const sum = (c) => linesOf(c || {}, []).reduce((a, l) => a + (Number(l.qty) || 0), 0);
  const here = sum(s.counts), there = sum(s.other?.counts);
  const fuera = s.zone === "dentro" ? there : here, dentro = s.zone === "dentro" ? here : there;
  return fuera + dentro ? { fuera, dentro, total: fuera + dentro } : null;
};

/* «Registrar modelo»: cuántas combinaciones modelo·marca·color del catálogo tienen ya código */
export const coverage = (codes) => {
  const have = new Set(Object.values(codes || {}).filter(isValidTarget).map(targetKey));
  const all = allTargets();
  return { done: all.filter((t) => have.has(targetKey(t))).length, total: all.length, missing: all.filter((t) => !have.has(targetKey(t))) };
};

/* ── Lector nuevo (24 dic 2026): encendido para todos (Yomer: «vamos a abrirlo para todos») ──
   Los móviles de Carlos (aquí) y los de Yomer ven además el botón para volver al de siempre; lo que elijan se respeta */
const READER_BUTTON = ["ddd24851b9450561", "baf4313df3bd2c5a"]; // hash del id, nunca el id
export const startsNew = (saved) => saved !== "siempre";
export const hasReaderButton = (hash) => READER_BUTTON.includes(hash);
