/* El lector de verdad (boxReader: lector propio + ZXing) sobre fotos de cajas reales hechas por Carlos.
   Son casos difíciles: casi todas son lecturas que fallaron en la tienda, así que el porcentaje no es el del uso normal.
   Cómo añadir una foto: fotos/LEEME.md */
import { afterAll, describe, expect, it } from "vitest";
import { readdirSync } from "node:fs";
import { makeConfirm } from "../demo/scanLogic";
import { DIR, MODELS, open } from "./fotos/leer";

const FRAMES = 8; // 7 fotogramas pasan por los 14 intentos extra; el octavo confirma

let after = () => 0;
/* como al mantener pulsado: fotograma a fotograma hasta que el mismo código sale dos veces seguidas */
const scan = async (id: string, isNew = true) => {
  const { img, area, reader, zbarCalls } = await open(id, isNew);
  if (!isNew) after = zbarCalls;
  const hold = {}, confirm = makeConfirm(2);
  for (let i = 0; i < FRAMES; i++) {
    const code = confirm(await reader.readFrame(img, area, hold));
    if (code) return code;
  }
  return null;
};

const tally: string[] = [];
describe.each(MODELS)("escáner con fotos reales · %s", (name, { codigos, lee, pendiente }) => {
  const read: string[] = [];
  if (lee.length) it.each(lee)("lee la foto %s", async (id) => {
    const code = await scan(id);
    expect(codigos).toContain(code);
    read.push(id);
  });
  // las que aún no se leen: pueden quedarse sin leer, pero nunca sumar otra máquina
  if (pendiente.length) it.each(pendiente)("no se inventa un código en la foto %s", async (id) => {
    const code = await scan(id);
    if (code) { expect(codigos).toContain(code); read.push(`${id} (nueva: pásala a «lee»)`); }
  });
  afterAll(() => {
    const news = read.filter((r) => r.includes("nueva"));
    tally.push(`${String(read.length).padStart(3)} de ${lee.length + pendiente.length}  ${name}${news.length ? ` · ${news.join(", ")}` : ""}`);
  });
});

// mientras el lector nuevo esté a prueba (botón «Lector nuevo» de Yomer), los demás usan el de siempre: lee lo de antes, sin ZBar
it.each([["180", "8004399028760"], ["188", "8432322550390"], ["191", "3045380022010"], ["198", null]])("el lector de siempre no cambia (foto %s)", async (id, code) => {
  expect(await scan(id as string, false)).toBe(code);
  expect(after()).toBe(0);
});

it("cada foto del índice existe y no sobra ninguna", () => {
  const ids = MODELS.flatMap(([, m]) => [...m.lee, ...m.pendiente]).sort();
  expect(readdirSync(DIR).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).sort()).toEqual(ids);
});
afterAll(() => console.log(`Fotos leídas por modelo:\n${tally.join("\n")}`));
