/* Prepara el lector del escáner para leer fotos de disco. Lo usan fotos.test.ts y fotosIntentos.test.ts */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createCanvas, loadImage, ImageData as CanvasImageData } from "@napi-rs/canvas";
import { BarcodeDetector, prepareZXingModule } from "barcode-detector/ponyfill";
import { makeBoxReader } from "../../demo/boxReader";
import { readZbar } from "../../demo/zbar";
import { FORMATS } from "../../demo/scanLogic";
import indice from "./indice.json";

export const DIR = __dirname;
export const MODELS = Object.entries(indice as Record<string, { codigos: string[]; lee: string[]; pendiente: string[] }>);
export const KNOWN = new Set(MODELS.flatMap(([, m]) => m.codigos));

const g = globalThis as any;
g.ImageData = CanvasImageData; // jsdom no los trae y ZXing los usa
g.DOMRectReadOnly ??= class { constructor(public x: number, public y: number, public width: number, public height: number) {} };
const wasm = readFileSync(resolve(DIR, "../../../node_modules/zxing-wasm/dist/reader/zxing_reader.wasm"));
prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer } });
const zb = readFileSync(resolve(DIR, "../../../node_modules/@undecaf/zbar-wasm/dist/zbar.wasm"));
const ZB = { wasmBinary: zb.buffer.slice(zb.byteOffset, zb.byteOffset + zb.byteLength) };
const pixels = (c: any) => c.getContext("2d").getImageData(0, 0, c.width, c.height);
const detector = new BarcodeDetector({ formats: FORMATS as any });

/* la foto es justo el recuadro del escáner; zoom = la etiqueta más cerca, centrada */
export const open = async (id: string, isNew = true, known = KNOWN, zoom = 1) => {
  let zbarCalls = 0;
  let img: any = await loadImage(readFileSync(resolve(DIR, `${id}.webp`)));
  if (zoom > 1) {
    const c = createCanvas(img.width, img.height), x = c.getContext("2d");
    x.drawImage(img, img.width * (0.47 - 0.5 / zoom), img.height * (0.55 - 0.5 / zoom), img.width / zoom, img.height / zoom, 0, 0, c.width, c.height);
    img = c;
  }
  const area = { sx: 0, sy: 0, sw: img.width, sh: img.height, fx: 0, fw: img.width };
  const reader = makeBoxReader({
    canvasFor: () => createCanvas(1, 1),
    detect: (c: any) => detector.detect(pixels(c)),
    zbar: (c: any) => { zbarCalls++; return readZbar(ZB, pixels(c)); },
    isNew: () => isNew,
    isKnown: (c: string) => known.has(c),
    knownCodes: () => [...known],
  });
  reader.grab(img, area);
  return { img, area, reader, zbarCalls: () => zbarCalls };
};
