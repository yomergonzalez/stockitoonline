/* El lector de verdad (boxReader: lector propio + ZXing) sobre fotos de cajas reales hechas por Carlos.
   Son casos difíciles: casi todas son lecturas que fallaron en la tienda, así que el porcentaje no es el del uso normal.
   Cómo añadir una foto: fotos/LEEME.md */
import { afterAll, describe, expect, it } from "vitest";
import { readdirSync } from "node:fs";
import { makeConfirm } from "../demo/scanLogic";
import { DIR, MODELS, open } from "./fotos/leer";

const FRAMES = 8; // 7 fotogramas pasan por los 14 intentos extra; el octavo confirma

/* como al mantener pulsado: fotograma a fotograma hasta que el mismo código sale dos veces seguidas */
const scan = async (id: string) => {
  const { img, area, reader } = await open(id);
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

it("cada foto del índice existe y no sobra ninguna", () => {
  const ids = MODELS.flatMap(([, m]) => [...m.lee, ...m.pendiente]).sort();
  expect(readdirSync(DIR).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).sort()).toEqual(ids);
});
afterAll(() => console.log(`Fotos leídas por modelo:\n${tally.join("\n")}`));
