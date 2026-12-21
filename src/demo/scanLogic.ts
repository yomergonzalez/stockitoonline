// @ts-nocheck
/* Lógica pura del escáner de prueba (/demo). Sin React ni cámara, para poder testearla. */
import { CATEGORIES, BRANDS, keysFor, buildCounts, linesOf } from "../InventarioNespresso";

/* Qué lee: EAN-13 siempre; Code 128 / Code 39 / DataMatrix solo si empieza por 55N. Nada más. */
export const FORMATS = ["ean_13", "code_128", "code_39", "data_matrix"];
export const acceptCode = (format, raw) => {
  const v = String(raw || "").trim();
  if (format === "ean_13") return /^\d{13}$/.test(v) ? v : null;
  return /^55N/i.test(v) ? v.toUpperCase() : null;
};

/* Los códigos de serie (fichas de El Corte Inglés) viven en D1, no aquí: worker/seed-codes.sql.
   Así borrar uno desde el escáner lo borra para todos. */

/* destino legible: "Pop · Krups · Blanca" */
export const targetLabel = (t) => {
  if (!t) return "";
  const brand = BRANDS.find((b) => b.id === t.brand)?.label || t.brand;
  return [t.model, brand, t.color].filter(Boolean).join(" · ");
};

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

/* Orden de prioridad Orden de prioridad en este móvil:
   lo que se aprendió aquí > la lista de todos > los de serie. */
export const mergeCodes = (seed, shared, local, removed = []) => {
  const out = {};
  for (const [src, list] of [["serie", seed], ["todos", shared], ["aqui", local]])
    for (const [code, t] of Object.entries(list || {})) if (isValidTarget(t)) out[code] = { ...t, src };
  // borrados en este móvil (p. ej. uno de serie equivocado), salvo que se haya vuelto a registrar aquí
  for (const code of removed || []) if (!(local || {})[code]) delete out[code];
  return out;
};

const api = async (init) => {
  if (!CODES_API) throw new Error("Sin lista compartida");
  const res = await fetch(`${CODES_API}/codes`, init);
  const data = await res.json();
  if (!data?.ok) throw new Error(data?.error || "Error de la lista de códigos");
  return data.codes || {};
};
export const fetchSharedCodes = () => api();
export const shareCode = (code, target, who = {}) => {
  const { cat, model, brand, color } = target;
  // text/plain: sin petición previa de CORS
  return api({ method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ code, target: { cat, model, brand, color }, nick: who.nick || "", device: who.device || "" }) });
};

/* borra un código de la lista de todos (solo móviles con acceso al escáner; el servidor lo comprueba) */
export const deleteCode = (code, who = {}) =>
  api({ method: "DELETE", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ code, device: who.device || "" }) });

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

/* «Registrar modelo»: cuántas combinaciones modelo·marca·color del catálogo tienen ya código */
export const coverage = (codes) => {
  const have = new Set(Object.values(codes || {}).filter(isValidTarget).map(targetKey));
  const all = allTargets();
  return { done: all.filter((t) => have.has(targetKey(t))).length, total: all.length, missing: all.filter((t) => !have.has(targetKey(t))) };
};
