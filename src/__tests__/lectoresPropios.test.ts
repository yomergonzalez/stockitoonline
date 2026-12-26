/* eanConocido (¿es uno de los EAN de la lista?) y code128Borroso (55N… y (01)…): que lean y, sobre todo, que no confundan */
import { describe, expect, it } from "vitest";
import { createCanvas, ImageData } from "@napi-rs/canvas";
import { makeBoxReader } from "../demo/boxReader";
import { checkNewEan, readKnownEan } from "../demo/eanConocido";
import { bitsOf128, boxText, readBlurry128 } from "../demo/code128Borroso";
import { draw, drawBits } from "./dibujaEan";
import { KNOWN, MODELS, open } from "./fotos/leer";

const EANS = [...KNOWN].filter((c) => /^\d{13}$/.test(c));
const b = (s: string) => [...s].map((c) => c.charCodeAt(0) - 32); // juego B
const SKU = [104, ...b("55N0"), 99, 0, 1, 24], SERIAL = [104, ...b("260 36D V2F 1276")]; // 99 = pasa al juego C (parejas de cifras)

/* una brida oscura de w módulos encima, a `at` (0–1) del ancho del código */
const strap = (im, px: number, at: number, w = 5) => {
  const from = Math.round(im.width / 2 + (at - 0.5) * 95 * px);
  for (let y = 0; y < im.height; y++) im.data.fill(60, (y * im.width + from) * 4, (y * im.width + from + Math.round(w * px)) * 4);
  return im;
};

describe("EAN de la lista", () => {
  it("lo lee con la brida tapando una cifra (iPhone de Yomer, 24 dic)", () => {
    // módulo donde empieza cada cifra (2.ª, 5.ª, 7.ª, 10.ª); si tapa dos a la vez no se lee, y así debe ser
    for (const from of [10, 31, 50, 71]) for (const px of [2.4, 3.5])
      expect(readKnownEan(strap(draw("8004399327924", { px }), px, (from + 1) / 95), EANS)).toBe("8004399327924");
  });
  it("si la brida convierte una cifra en otra, no la da por tapada", () => {
    for (const at of [0.89, 0.9, 0.91]) expect(readKnownEan(strap(draw("8003399028763", { px: 2.909, blur: 1.544 }), 2.909, at, 3), EANS)).not.toBe("8004399028760");
  }, 20000);
  it("con la brida encima no confunde una caja nueva con la conocida que se le parece", () => {
    for (let at = 0; at < 0.95; at += 0.05) for (const flip of [false, true])
      expect(readKnownEan(strap(draw("3045380322011", { thin: true, px: 1.76, blur: 2.19, flip }), 1.76, at, 3.3), EANS)).not.toBe("3045380022010");
  }, 30000);
  it("los lee bien impresos y con barras finas, del derecho y del revés", () => {
    for (const code of ["8004399024649", "8004399028760", "3045380022096"]) for (const thin of [false, true]) for (const flip of [false, true])
      expect(readKnownEan(draw(code, { thin, flip, px: 2, blur: 1.8 }), EANS)).toBe(code);
  });
  it("no confunde una caja nueva con una de la lista que se le parece", () => {
    for (const code of ["8004399024649", "8004399028760", "8004399028753"]) for (const thin of [false, true]) for (const blur of [1.3, 2.2])
      expect(readKnownEan(draw(code, { thin, px: 1.7, blur }), EANS.filter((c) => c !== code))).toBe(null);
  });
  it("tampoco en las fotos: si se quita su código de la lista, no da otro", async () => {
    const wrong: string[] = [];
    for (const [, m] of MODELS) for (const id of [...m.lee, ...m.pendiente]) {
      const { img, area, reader } = await open(id, new Set(EANS.filter((c) => !m.codigos.includes(c))));
      const code = await reader.tryStep(img, area, "known");
      if (code) wrong.push(`${id}: ${code}`);
    }
    expect(wrong).toEqual([]);
  }, 60000);
});

describe("EAN que no está en la lista", () => {
  const others = EANS.filter((c) => c !== "8004399024649");
  it("se acepta si la etiqueta lo lleva", () => {
    for (const thin of [false, true]) expect(checkNewEan(draw("8004399024649", { thin, px: 2, blur: 1.3 }), "8004399024649", others)).toBe("8004399024649");
  });
  it("no se acepta si es otro, y si era uno conocido da el conocido", () => {
    expect(checkNewEan(draw("8004399024649", { px: 2 }), "8004399587984", others)).toBe(null);
    expect(checkNewEan(draw("8004399327924", { px: 2 }), "8004399587984", EANS)).toBe("8004399327924");
  });
  it("8004399… con barras finas y borrosas no se cuela como 7004396…", async () => {
    // el peor caso: la etiqueta se ve exactamente como el código inventado, y un lector lo da
    const read = async (code: string) => {
      const im = draw(code, { px: 3 }), canvas = createCanvas(im.width, im.height);
      canvas.getContext("2d").putImageData(new ImageData(im.data, im.width, im.height), 0, 0);
      const reader = makeBoxReader({ canvasFor: () => createCanvas(1, 1), detect: async () => [], zbar: async () => [{ format: "ean_13", rawValue: code }], isKnown: () => false });
      reader.grab(canvas, { sx: 0, sy: 0, sw: im.width, sh: im.height });
      return reader.tryBox();
    };
    expect(await read("7004396027101")).toBe(null);
    expect(await read("8004399027701")).toBe("8004399027701");
  });
  it("con la brida encima y la etiqueta grande no se inventa ninguno (iPhone de Yomer, 24 dic)", async () => {
    for (const id of ["167", "170"]) for (const zoom of [1.6, 2, 2.4]) {
      const { img, area, reader } = await open(id, KNOWN, zoom);
      for (const step of ["box", "known", "blur", "zoom"]) {
        const code = step === "box" ? await reader.tryBox() : await reader.tryStep(img, area, step);
        expect([null, "8004399327924"]).toContain(code);
      }
    }
  }, 30000);
});

describe("Code 128 borroso", () => {
  it("lee el 55N de De'Longhi, del derecho y del revés", () => {
    for (const flip of [false, true]) expect(readBlurry128(drawBits(bitsOf128(SKU), { flip, px: 1.6, blur: 2 }))).toBe("55N0000124");
  });
  it("no lee el número de serie", () => {
    for (const blur of [1.3, 2, 2.6]) expect(readBlurry128(drawBits(bitsOf128(SERIAL), { px: 1.6, blur }))).toBe(null);
  });
  it("solo acepta textos de caja", () => {
    expect(boxText("\x1d55N0000078")).toBeTruthy();
    expect(boxText("55N0000078-S660504")).toBeTruthy();
    expect(boxText("\x1d0107630751764932106047T10801")).toBeTruthy();
    expect(boxText("\x1d0107630751764933106047T10801")).toBe(null); // dígito de control mal
    expect(boxText("55N3900861")).toBe(null);
  });
});
