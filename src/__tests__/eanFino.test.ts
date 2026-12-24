import { describe, it, expect } from "vitest";
import { readThinEan } from "../demo/eanFino";
import { draw } from "./dibujaEan";

const CODES = ["8004399028760", "8004399028753", "8004399024649", "8004399331389", "3045380022010", "8432322550406"];

describe("lector de EAN de barras finas", () => {
  it.each(CODES)("lee %s bien impreso y con barras finas, del derecho y del revés", (code) => {
    for (const thin of [false, true]) for (const flip of [false, true]) expect(readThinEan(draw(code, { thin, flip }))).toBe(code);
  });
  it("no inventa códigos: sin código, con el dígito de control mal o cortado", () => {
    expect(readThinEan({ data: new Uint8ClampedArray(300 * 60 * 4).fill(200), width: 300, height: 60 })).toBe(null);
    expect(readThinEan(draw("8004399028761", { thin: true }))).toBe(null);
    const { data, width, height } = draw("8004399028760", { thin: true });
    const w = Math.floor(width * 0.7), cut = new Uint8ClampedArray(w * height * 4);
    for (let y = 0; y < height; y++) cut.set(data.subarray(y * width * 4, (y * width + w) * 4), y * w * 4);
    expect(readThinEan({ data: cut, width: w, height })).toBe(null);
  });
});
