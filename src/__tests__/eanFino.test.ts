import { describe, it, expect } from "vitest";
import { readThinEan } from "../demo/eanFino";

/* dibuja un EAN-13 como lo vería la cámara. thin = barras a 2/3 y huecos anchos, como las cajas De'Longhi */
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const PAR = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
const inv = (s: string) => s.replace(/./g, (c) => (c === "1" ? "0" : "1"));
const modules = (code: string) => {
  const left = [...code.slice(1, 7)].map((d, i) => (PAR[+code[0]][i] === "L" ? L[+d] : [...inv(L[+d])].reverse().join("")));
  return "101" + left.join("") + "01010" + [...code.slice(7)].map((d) => inv(L[+d])).join("") + "101";
};
const draw = (code: string, { thin = false, px = 2.4, flip = false } = {}) => {
  const line: number[] = Array(400).fill(215); // 20 submuestras por módulo
  for (const r of modules(code).match(/0+|1+/g)!) {
    const bar = r[0] === "1", n = r.length;
    line.push(...Array(Math.round(20 * (!thin ? n : bar ? 0.66 * n : 1.2 * n + 0.15))).fill(bar ? 45 : 215));
  }
  line.push(...Array(400).fill(215));
  if (flip) line.reverse();
  const step = 20 / px, width = Math.floor(line.length / step) - 1, height = 60, data = new Uint8ClampedArray(width * height * 4);
  for (let x = 0; x < width; x++) {
    let s = 0, k = 0;
    for (let i = Math.floor(x * step); i < (x + 1.3) * step && i < line.length; i++) { s += line[i]; k++; } // 1,3 = algo de desenfoque
    for (let y = 0; y < height; y++) data.fill(s / k, (y * width + x) * 4, (y * width + x) * 4 + 4);
  }
  return { data, width, height };
};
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
