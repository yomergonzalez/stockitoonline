// @ts-nocheck
/* Zona de cada caja escaneada (Yomer, 26 dic 2026: con «Separar mostrador y depósito» el escáner no enseñaba las zonas hasta
   «Revisar», y todo iba a una sola). La lista del escáner (scan-demo-conteo, scan-demo-colores) sigue siendo la suma de todo, que
   es lo que leen la portada y la pantalla de antes; aquí va aparte cuántas de esas son de cada zona:
     zones = { fuera: { tally, boxes }, dentro: { tally, boxes } }
   Manda siempre la suma. Lo que no tiene zona (escaneado antes de activar el ajuste, o antes de esta versión) es «el resto»: no se
   reparte a ojo, se pregunta. */
import { applyToCount, bump, targetKey } from "./scanLogic";
import { addBoxes, boxesToCount, bumpBox, catalogOf, fitBoxes } from "../boxColors";

const IDS = ["fuera", "dentro"];
export const otherZone = (z) => (z === "dentro" ? "fuera" : "dentro");
export const noZones = () => ({ fuera: { tally: {}, boxes: {} }, dentro: { tally: {}, boxes: {} } });

const num = (n) => Math.max(0, Number(n) || 0);
const sumTally = (a, b) => { const out = { ...a }; for (const [k, n] of Object.entries(b)) out[k] = num(out[k]) + n; return out; };
const only = (entries) => Object.fromEntries(entries.filter(([, n]) => n > 0));

/* nunca más cajas con zona que cajas. Si se quitó alguna sin decir de qué zona, en cada una queda lo que es seguro */
export const fitScan = (zones, tally, boxes) => {
  const z = { fuera: zones?.fuera || {}, dentro: zones?.dentro || {} }, out = noZones();
  for (const id of IDS) {
    const mine = z[id], alt = z[otherZone(id)];
    out[id].tally = only(Object.entries(mine.tally || {}).map(([k, n]) => [k, num(n) - Math.max(0, num(n) + num(alt.tally?.[k]) - num(tally[k]))]));
    const cols = Object.entries(mine.boxes || {}).map(([k, b]) => [k, only(Object.entries(b).map(([c, n]) => [c, n - Math.max(0, n + num(alt.boxes?.[k]?.[c]) - num(boxes[k]?.[c]))]))]);
    out[id].boxes = fitBoxes(Object.fromEntries(cols), (k) => out[id].tally[k] || 0);
  }
  return out;
};

/* las que aún no tienen zona */
export const restOf = (zones, tally, boxes) => {
  const { fuera: a, dentro: b } = zones;
  const rest = only(Object.entries(tally).map(([k, n]) => [k, num(n) - num(a.tally[k]) - num(b.tally[k])]));
  const cols = Object.entries(boxes).map(([k, bs]) => [k, only(Object.entries(bs).map(([c, n]) => [c, n - num(a.boxes[k]?.[c]) - num(b.boxes[k]?.[c])]))]);
  return { tally: rest, boxes: fitBoxes(Object.fromEntries(cols), (k) => rest[k] || 0) };
};
export const assignRest = (zones, tally, boxes, zone) => {
  const r = restOf(zones, tally, boxes), z = zones[zone];
  return { ...zones, [zone]: { tally: sumTally(z.tally, r.tally), boxes: addBoxes(z.boxes, r.boxes) } };
};

/* suma o resta en una zona; `box` = color de la caja (solo Pixie) */
export const bumpZone = (zones, zone, t, box, d) => {
  const z = zones[zone], tally = bump(z.tally, catalogOf({ ...t, box }), d);
  return { ...zones, [zone]: { tally, boxes: fitBoxes(bumpBox(z.boxes, t, box, d), (k) => tally[k] || 0) } };
};
/* pasa n cajas de una fila a la otra zona: el total no cambia */
export const moveZone = (zones, from, r, n) => {
  const have = r.box ? zones[from].boxes[targetKey(catalogOf(r))]?.[r.box] || 0 : zones[from].tally[targetKey(r)] || 0, k = Math.min(n, have);
  return k ? bumpZone(bumpZone(zones, from, r, r.box, -k), otherZone(from), r, r.box, k) : zones;
};

/* al conteo de la app, cada caja a su zona. El segundo paso va sin historial: la comprobación de «¿es el conteo ya guardado de
   otro día?» se hace una sola vez, o lo que se acaba de sumar en Mostrador podría tomarse por él y borrarse */
export const zonesToCount = (stored, history, zones, now = Date.now()) => {
  const { next: first, resetFrom } = applyToCount(stored, history, zones.fuera.tally, "fuera", true, now);
  const { next } = applyToCount(first, [], zones.dentro.tally, "dentro", true, now);
  return { next: boxesToCount(boxesToCount(next, "fuera", zones.fuera.boxes), "dentro", zones.dentro.boxes), resetFrom };
};
