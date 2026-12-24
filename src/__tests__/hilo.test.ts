// @ts-nocheck
/* Segundo hilo del escáner (readerHelper.ts + boxReader.ts): qué lecturas valen y qué pasa si el hilo falla */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createCanvas } from "@napi-rs/canvas";
import { makeHelper } from "../demo/readerHelper";
import { makeBoxReader } from "../demo/boxReader";
import { makeConfirm } from "../demo/scanLogic";
import { open } from "./fotos/leer";

const CODE = "8004399028760", AREA = { sx: 0, sy: 0, sw: 994, sh: 278, fx: 0, fw: 994 };
// hilo de mentira: guarda lo que le mandan y contesta cuando el test quiere
const fakeWorker = () => {
  const w: any = { sent: [], postMessage: (m) => w.sent.push(m), terminate: vi.fn(), answer: (code) => w.onmessage({ data: { id: w.sent.at(-1).id, code } }) };
  return w;
};
const setup = (extra = {}) => {
  const w = fakeWorker(), helper = makeHelper(() => w), blank = createCanvas(994, 278);
  blank.getContext("2d").fillRect(0, 0, 994, 278);
  const detect = vi.fn(async () => []);
  const reader = makeBoxReader({ canvasFor: () => createCanvas(1, 1), detect, zbar: async () => [], isKnown: (c) => c === CODE, knownCodes: () => [CODE], helper, ...extra });
  const frame = (h) => { reader.grab(blank, AREA); return reader.readFrame(blank, AREA, h); };
  return { w, helper, frame, detect };
};
afterEach(() => vi.useRealTimers());

describe("segundo hilo", () => {
  it("lo que lee el hilo cuenta, y hacen falta dos fotogramas distintos", async () => {
    const { w, frame } = setup(), h = {}, confirm = makeConfirm(2);
    expect(confirm(await frame(h))).toBe(null);
    w.answer(CODE);
    expect(confirm(await frame(h))).toBe(null); // primera lectura
    w.answer(CODE);
    expect(confirm(await frame(h))).toBe(CODE);
    expect(w.sent.map((m) => m.step)).toEqual(["known", "known", "known"]); // tras acertar, repite el mismo paso
    expect(h.rot).toBe(3);
  });
  it("una respuesta de la pulsación anterior no cuenta en la siguiente", async () => {
    const { w, frame } = setup(), next = {};
    await frame({});
    w.answer(CODE);
    expect(await frame(next)).toBe(null);
    expect(await frame(next)).toBe(null);
  });
  it("el mismo fotograma leído por los dos hilos es una sola lectura", async () => {
    const seen = { on: false };
    const { w, frame } = setup({ zbar: async () => (seen.on ? [{ format: "ean_13", rawValue: CODE }] : []) }), h = {};
    await frame(h); w.answer(null);
    await frame(h); // el hilo ya no está libre hasta recoger lo anterior
    w.answer(null);
    seen.on = true;
    expect(await frame(h)).toBe(CODE); // aquí lo lee la página, y el hilo tiene esa misma imagen
    seen.on = false;
    w.answer(CODE);
    expect(await frame(h)).toBe(null);
  });
  it("si el hilo no contesta en 3 s o da error, se sigue en uno solo", async () => {
    for (const broke of ["lento", "error"]) {
      const { w, helper, frame } = setup(), h = {};
      await frame(h);
      if (broke === "error") w.onerror({ message: "x" });
      else { const now = performance.now(); vi.spyOn(performance, "now").mockReturnValue(now + 3100); }
      expect(helper.ready()).toBe(false);
      vi.restoreAllMocks();
      expect(await frame(h)).toBe(null);
      expect(w.sent.length).toBe(1);
    }
  });
  it("sin Worker en el navegador, el lector funciona igual que antes", async () => {
    const helper = makeHelper(() => { throw new Error("no hay"); });
    expect(helper.ready()).toBe(false);
    const { img, area, reader } = await open("180");
    expect(await reader.readFrame(img, area, {})).toBe(CODE);
  });
});
