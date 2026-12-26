import { describe, it, expect } from "vitest";
import { readBlurryEan } from "../demo/eanBorroso";
import { readThinEan } from "../demo/eanFino";
import { draw } from "./dibujaEan";

const CODES = ["3045380022010", "3045380022096", "8432322550406", "8004399327924", "0010942216223"];
const small = { px: 1.3, blur: 2.3 }; // caja lejos: 125 px de código y barras vecinas fundidas

describe("lector de EAN pequeños y borrosos", () => {
  it.each(CODES)("lee %s pequeño y borroso, del derecho y del revés", (code) => {
    for (const flip of [false, true]) expect(readBlurryEan(draw(code, { ...small, flip }))).toBe(code);
  });
  it("llega donde el lector de bordes no", () => {
    expect(CODES.filter((c) => readThinEan(draw(c, small)) === c).length).toBe(0);
  });
  it("no inventa códigos: sin código, con el dígito de control mal o con barras finas", () => {
    expect(readBlurryEan({ data: new Uint8ClampedArray(300 * 60 * 4).fill(200), width: 300, height: 60 })).toBe(null);
    for (const c of CODES) expect(readBlurryEan(draw(c.slice(0, 12) + ((+c[12] + 3) % 10), small))).toBe(null);
    for (const px of [1.4, 1.7, 2, 2.4]) for (const blur of [1.3, 2, 2.6]) expect([null, "8004399024649"]).toContain(readBlurryEan(draw("8004399024649", { thin: true, px, blur })));
  });
});
