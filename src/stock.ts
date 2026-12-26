// @ts-nocheck
/* Lógica pura de la portada nueva (Yomer, 26 dic 2026): qué hay de cada máquina según el último conteo, y cómo se busca.
   Sin React, para poder probarla. */
import { CATEGORIES, BRANDS, buildCounts, keysFor } from "./InventarioNespresso";
import { BOX_BY_BRAND, allTargets, targetKey } from "./demo/scanLogic";
import { addBoxes, fitBoxes, inCounts } from "./boxColors";

/* colores como los pide un cliente: «el amarillo» es la Pop Mango, «una negra» puede ser BLK o negro mate */
export const COLOR_GROUPS = [
  { id: "negra", label: "Negra", dot: "Negra", colors: ["Negra", "Negro mate", "Premium Negro", "BLK"], words: "negra black" },
  { id: "blanca", label: "Blanca", dot: "Blanca", colors: ["Blanca", "White"], words: "blanca white" },
  { id: "roja", label: "Roja", dot: "Roja", colors: ["Roja"], words: "roja red" },
  { id: "amarilla", label: "Amarilla", dot: "Mango", colors: ["Mango"], words: "amarilla naranja yellow" },
  { id: "gris", label: "Gris", dot: "Gris", colors: ["Gris", "Gris claro", "Gris oscuro", "Plata", "Titan"], words: "gris grey" },
  { id: "mint", label: "Mint", dot: "Mint", colors: ["Mint"], words: "mint verde menta turquesa" },
  { id: "verde", label: "Verde", dot: "Verde", colors: ["Verde"], words: "verde green" },
  { id: "azul", label: "Azul", dot: "Azul", colors: ["Azul", "Blue"], words: "azul blue" },
  { id: "crema", label: "Crema", dot: "Crema", colors: ["Crema"], words: "crema beige" },
  { id: "lima", label: "Lima", dot: "Lima", colors: ["Lima"], words: "lima verde" },
  { id: "marron", label: "Marrón", dot: "Premium Marrón", colors: ["Premium Marrón"], words: "marron brown" },
];

const EXTRA_CAT = "otros";
export const brandLabel = (id) => (BRANDS.find((b) => b.id === id) || {}).label || "";

/* todas las máquinas con su cantidad, también las que están a 0. Aquí no se mira qué modelos hay ocultos: en el flujo nuevo no se
   ocultan (Yomer, 26 dic: en GESIMO van todos, con ceros). Los «otros productos», al final */
export const allRows = (counts, extras = []) => [
  ...allTargets().map((t) => ({ ...t, key: targetKey(t), n: Number(counts?.[t.cat]?.[t.model]?.[t.brand]?.[t.color]) || 0 })),
  ...(extras || []).filter((e) => e.name).map((e) => ({ cat: EXTRA_CAT, model: e.name, brand: "", color: "", key: `${EXTRA_CAT}/${e.name}`, n: Number(e.qty) || 0 })),
];

/* un grupo por modelo, en el orden de GESIMO */
export const byModel = (rows) => {
  const map = new Map();
  for (const r of rows) {
    const id = `${r.cat}/${r.model}`;
    if (!map.has(id)) map.set(id, { id, cat: r.cat, model: r.model, rows: [], n: 0 });
    const g = map.get(id);
    g.rows.push(r); g.n += r.n;
  }
  return [...map.values()];
};
/* de más a menos; los otros productos siguen al final */
export const byStock = (groups) => groups.map((g) => ({ ...g, rows: [...g.rows].sort((a, b) => b.n - a.n) }))
  .sort((a, b) => (a.cat === EXTRA_CAT) - (b.cat === EXTRA_CAT) || b.n - a.n);

/* qué modelos cambiaron de un conteo a otro, lo que más cambió primero: [{ model, d }] */
export const changesBetween = (now, before) => {
  const totals = (e) => byModel(allRows(e.counts, e.extras));
  const old = new Map(totals(before).map((g) => [g.id, g]));
  const out = [];
  for (const g of totals(now)) {
    out.push({ model: g.model, d: g.n - (old.get(g.id)?.n || 0) });
    old.delete(g.id);
  }
  for (const g of old.values()) out.push({ model: g.model, d: -g.n }); // otro producto que ya no está
  return out.filter((c) => c.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
};

/* los mismos modelos pueden sumar igual con otros colores o marcas */
export const sameStock = (a, b) => {
  const flat = (e) => JSON.stringify(allRows(e.counts, e.extras).filter((r) => r.n).map((r) => [r.key, r.n]).sort());
  return flat(a) === flat(b);
};

/* sin tildes ni género ni plural: «amarillo», «Amarillas» y «amarilla» buscan lo mismo */
const stem = (w) => (w.length > 3 ? w.replace(/(as|os|es|a|o|s)$/, "") : w);
const wordsOf = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f']/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

export const findStock = (rows, { text = "", color = "" } = {}) => {
  const group = COLOR_GROUPS.find((g) => g.id === color);
  const want = wordsOf(text).map(stem);
  const fits = (r, color) => {
    if (group && !group.colors.includes(color)) return false;
    if (!want.length) return true;
    const cat = CATEGORIES.find((c) => c.id === r.cat);
    const own = COLOR_GROUPS.find((g) => g.colors.includes(color));
    const have = wordsOf(`${cat ? cat.name : ""} ${r.model} ${brandLabel(r.brand)} ${color} ${own ? own.words : ""}`);
    return want.every((w) => have.some((h) => h.startsWith(w)));
  };
  const hits = rows.filter((r) => fits(r, r.color));
  if (hits.length || !want.length) return hits;
  // «pixie azul» y de las que hay no se sabe el color: se enseñan esas, en vez de decir que no hay
  return rows.filter((r) => r.model === "Pixie" && !r.color && (BOX_BY_BRAND[r.brand] || []).some((c) => fits(r, c)));
};

/* suma o resta una máquina a un conteo (copia nueva) */
export const addTo = (counts, r, d) => {
  const next = JSON.parse(JSON.stringify(counts));
  const at = next[r.cat][r.model][r.brand];
  at[r.color] = Math.max(0, (Number(at[r.color]) || 0) + d);
  return next;
};

/* un conteo como lista del escáner ({ "cat/modelo/marca/color": n }), sumado a lo que ya tuviera */
export const tallyOf = (counts, tally = {}) => {
  const out = { ...tally };
  for (const r of allRows(counts)) if (r.n) out[r.key] = (Number(out[r.key]) || 0) + r.n;
  return out;
};

/* «Seguir escaneando», o atrás desde el resumen sin registrar: lo contado vuelve a la lista del escáner (si no, saldría vacía).
   La app deja la marca BACK_TO_SCAN mientras ese resumen está a la vista y el escáner lo hace al abrirse: así da igual si se
   vuelve con el botón o con el gesto */
export const BACK_TO_SCAN = "st-vuelta";
export const backToScan = (stored, tally, usage, boxes) => {
  const n = allRows(stored.counts).reduce((s, r) => s + r.n, 0);
  return {
    tally: tallyOf(stored.counts, tally || {}),
    boxes: addBoxes(boxes, fitBoxes(stored.boxes?.[stored.zone === "dentro" ? "dentro" : "fuera"], inCounts(stored.counts))),
    stored: { ...stored, boxes: undefined, counts: buildCounts(), reviewed: {}, zone: "fuera", other: null },
    usage: { ...usage, scanned: Math.max(0, (Number(usage?.scanned) || 0) - n) },
  };
};

/* con zonas, el contador queda abierto en la que se acaba de escanear: lo que se añada o corrija en el resumen va a esa */
export const openZone = (stored, zone) => {
  if (stored.zone === zone) return stored;
  const { counts, extras, reviewed } = stored, o = stored.other || {};
  return { ...stored, zone, counts: buildCounts(o.counts || {}), extras: o.extras || [], reviewed: o.reviewed || {}, other: { counts, extras, reviewed } };
};

/* «hoy, 10:26» · «ayer, 10:26» · «sáb 19 dic, 10:41» */
export const whenLabel = (iso, now = Date.now()) => {
  const d = new Date(iso), yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  const time = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  const day = d.toDateString() === new Date(now).toDateString() ? "hoy" : d.toDateString() === yest.toDateString() ? "ayer"
    : d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  return `${day}, ${time}`;
};

/* marcas y colores de un modelo, para «Añadir a mano» */
export const variantsOf = (catId, name) => {
  const model = CATEGORIES.find((c) => c.id === catId)?.models.find((m) => m.name === name);
  return model ? BRANDS.filter((b) => keysFor(model, b.id)).map((b) => ({ id: b.id, label: b.label, colors: keysFor(model, b.id) })) : [];
};
