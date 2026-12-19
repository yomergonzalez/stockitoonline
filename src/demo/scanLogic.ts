// @ts-nocheck
/* Lógica pura del escáner de prueba (/demo). Sin React ni cámara, para poder testearla. */
import { CATEGORIES, BRANDS, keysFor } from "../InventarioNespresso";

/* Qué lee: EAN-13 siempre; Code 128 / Code 39 / DataMatrix solo si empieza por 55N. Nada más. */
export const FORMATS = ["ean_13", "code_128", "code_39", "data_matrix"];
export const acceptCode = (format, raw) => {
  const v = String(raw || "").trim();
  if (format === "ean_13") return /^\d{13}$/.test(v) ? v : null;
  return /^55N/i.test(v) ? v.toUpperCase() : null;
};

/* Códigos que ya conocemos. Pendiente: los 8 de las cajas reales (Yomer).
   Forma: "código": { cat, model, brand, color } — color "" si el modelo no tiene colores. */
export const SEED_CODES = {};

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
export const mergeCodes = (seed, shared, local) => {
  const out = {};
  for (const [src, list] of [["serie", seed], ["todos", shared], ["aqui", local]])
    for (const [code, t] of Object.entries(list || {})) if (isValidTarget(t)) out[code] = { ...t, src };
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
