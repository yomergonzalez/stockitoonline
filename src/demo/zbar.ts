// @ts-nocheck
/* ZBar compilado a wasm (@undecaf/zbar-wasm, LGPL-2.1+, sin modificar y en su propio archivo). Solo los códigos de las cajas. */
import { ZBarConfigType as C, ZBarScanner, ZBarSymbolType as T, scanImageData, setModuleArgs } from "@undecaf/zbar-wasm";

const NAMES = { ZBAR_EAN13: "ean_13", ZBAR_CODE128: "code_128", ZBAR_CODE39: "code_39" };
const MIN_LINES = 4; // líneas de acuerdo para fiarse de un EAN; en las fotos los buenos tienen 4 o más
let ready = null;
/* args = dónde está el wasm (locateFile en la web, wasmBinary en los tests). Se puede llamar varias veces */
export const loadZbar = (args) => (ready ||= (async () => {
  setModuleArgs(args);
  const s = await ZBarScanner.create();
  s.setConfig(T.ZBAR_NONE, C.ZBAR_CFG_ENABLE, 0);
  for (const t of Object.keys(NAMES)) s.setConfig(T[t], C.ZBAR_CFG_ENABLE, 1);
  return s;
})().catch((e) => { ready = null; throw e; }));

/* mismo formato que BarcodeDetector: [{ format, rawValue }] */
export const readZbar = async (args, img) => (await scanImageData(img, await loadZbar(args)))
  .filter((b) => b.typeName !== "ZBAR_EAN13" || b.quality >= MIN_LINES).map((b) => ({ format: NAMES[b.typeName], rawValue: b.decode() }));
