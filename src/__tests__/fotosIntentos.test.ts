/* Cada intento del lector (recuadro, giros, ampliado, ancho) por separado sobre las fotos reales: cuántos dan el código de
   otra caja. El doble acuerdo los frena en las fotos, pero con la cámara en movimiento alguno podría colarse. */
import { expect, it } from "vitest";
import { EXTRA_STEPS } from "../demo/boxReader";
import { MODELS, open } from "./fotos/leer";

const MAX_WRONG = 6; // los que hay el 23 dic 2026. Si una mejora los baja, baja también este número

it("los intentos sueltos no dan más códigos falsos que hoy", async () => {
  const wrong: string[] = [];
  for (const [, m] of MODELS) for (const id of [...m.lee, ...m.pendiente]) {
    const { img, area, reader } = await open(id);
    const found = [["recuadro", await reader.tryBox()]];
    for (const step of EXTRA_STEPS) found.push([step, await reader.tryStep(img, area, step)]);
    for (const [step, c] of found) if (c && !m.codigos.includes(c)) wrong.push(`${id} (${step}): ${c}`);
  }
  if (wrong.length) console.log(`Códigos falsos en intentos sueltos:\n${wrong.join("\n")}`);
  expect(wrong.length).toBeLessThanOrEqual(MAX_WRONG);
}, 120000);
