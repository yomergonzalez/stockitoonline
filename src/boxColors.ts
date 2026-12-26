// @ts-nocheck
/* Color de las cajas de Pixie (Yomer, 26 dic 2026: buscaba la azul y no salía aunque hubiera). El catálogo, el total, GESIMO,
   WhatsApp y la hoja de Google siguen con una Pixie por marca; el color va aparte, en este móvil, y solo sirve para enseñarlo:
     boxes = { "original/Pixie/delonghi/": { Azul: 3, Plata: 2 } }     por zona en el conteo: { fuera: boxes, dentro: boxes }
   Manda siempre la cantidad: lo que no tiene color (añadido a mano, conteos de antes) sale como «Sin color». */
import { BOX_BY_BRAND, targetKey } from "./demo/scanLogic";

/* la máquina del catálogo de una fila con color de caja */
export const catalogOf = (r) => (r.box ? { ...r, color: "" } : r);
export const boxSum = (b) => Object.values(b || {}).reduce((s, n) => s + n, 0);
/* cuántas hay de una clave en un conteo, para fitBoxes */
export const inCounts = (counts) => (key) => { const [cat, model, brand, color] = key.split("/"); return Number(counts?.[cat]?.[model]?.[brand]?.[color]) || 0; };

/* nunca más colores que máquinas. Si se quitó alguna sin decir cuál (contador a mano), de cada color queda lo que es seguro:
   de 5 azules y 3 plata, al quitar una hay al menos 4 azules y 2 plata, y otra que no se sabe */
export const fitBoxes = (boxes, nOf) => {
  const out = {};
  for (const [key, b] of Object.entries(boxes || {})) {
    const over = Math.max(0, boxSum(b) - nOf(key));
    const left = Object.entries(b).map(([c, n]) => [c, n - over]).filter(([, n]) => n > 0);
    if (left.length) out[key] = Object.fromEntries(left);
  }
  return out;
};
export const addBoxes = (a, b) => {
  const out = { ...(a || {}) };
  for (const [key, cols] of Object.entries(b || {})) {
    out[key] = { ...(out[key] || {}) };
    for (const [c, n] of Object.entries(cols)) out[key][c] = (out[key][c] || 0) + n;
  }
  return out;
};
/* suma o resta cajas de un color; sin color no hay nada que apuntar */
export const bumpBox = (boxes, t, box, d) => {
  if (!box) return boxes;
  const key = targetKey(catalogOf({ ...t, box }));
  const cols = { ...(boxes?.[key] || {}) }, n = Math.max(0, (cols[box] || 0) + d);
  if (n) cols[box] = n; else delete cols[box];
  const out = { ...boxes, [key]: cols };
  if (!Object.keys(cols).length) delete out[key];
  return out;
};

/* por zonas: las dos juntas, y ajustadas a lo que hay en cada una */
export const allBoxes = (zones) => addBoxes(zones?.fuera, zones?.dentro);
export const fitZones = (zones, countsOf) => {
  const out = {};
  for (const z of ["fuera", "dentro"]) { const b = fitBoxes(zones?.[z], inCounts(countsOf[z])); if (Object.keys(b).length) out[z] = b; }
  return out;
};
export const sameBoxes = (a, b) => {
  const flat = (x) => JSON.stringify(Object.entries(x || {}).flatMap(([key, cols]) => Object.entries(cols).map(([c, n]) => `${key}${c} ${n}`)).sort());
  return flat(a) === flat(b);
};

/* lo escaneado, a la zona del conteo a la que se suma (`next` = lo que devuelve applyToCount) */
export const boxesToCount = (next, zone, boxes) => {
  const other = next.zone === "dentro" ? "fuera" : "dentro";
  const zones = fitZones({ ...next.boxes, [zone]: addBoxes(next.boxes?.[zone], boxes) }, { [next.zone]: next.counts, [other]: next.other?.counts });
  return { ...next, boxes: Object.keys(zones).length ? zones : undefined };
};

/* parte las filas de Pixie en una por color, con lo que no lo tiene al final. Las filas suman siempre lo mismo que antes.
   `zero(fila, { any, rest })`: qué filas a 0 se enseñan también */
export const splitBoxes = (rows, boxes, zero = () => false) => rows.flatMap((r) => {
  if (r.model !== "Pixie" || r.color) return [r];
  const base = targetKey(r), cols = fitBoxes({ [base]: boxes?.[base] || {} }, () => r.n)[base] || {};
  const rest = r.n - boxSum(cols), about = { any: boxSum(cols) > 0, rest };
  const names = [...new Set([...(BOX_BY_BRAND[r.brand] || []), ...Object.keys(cols)])];
  const out = names.map((c) => { const x = { ...r, color: c, box: c, n: cols[c] || 0 }; return { ...x, key: targetKey(x) }; }).filter((x) => x.n || zero(x, about));
  if (!out.length) return [r];
  const plain = { ...r, box: "", key: base, n: rest };
  return rest || zero(plain, about) ? [...out, plain] : out;
});
