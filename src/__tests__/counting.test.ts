// Lógica pura del recuento: estructura de contadores y totales.
import { describe, expect, test } from "vitest";
import { CATEGORIES, buildCounts, modelTotalIn, catTotalIn, linesOf } from "../InventarioNespresso";

const cat = (id: string) => CATEGORIES.find((c: any) => c.id === id)!;
const model = (catId: string, name: string) => cat(catId).models.find((m: any) => m.name === name)!;

describe("buildCounts", () => {
  test("empieza con todos los contadores a 0, en el orden de GESIMO", () => {
    const c = buildCounts();
    expect(Object.keys(c)).toEqual(["original", "vertuo"]);
    expect(Object.keys(c.original)).toEqual(["Essenza Mini", "Inissia", "Pixie", "CitiZ", "Lattissima Touch", "Lattissima One"]);
    expect(Object.keys(c.vertuo)).toEqual(["Pop", "Next", "Plus", "Lattissima", "Bundle Pop + Travel Mug", "Vertuo Up"]);
    expect(c.vertuo.Pop.krups).toEqual({ Blanca: 0, Roja: 0, Mint: 0 });
    // modelo sin colores: un solo contador por marca (clave "")
    expect(c.original.Pixie).toEqual({ krups: { "": 0 }, delonghi: { "": 0 } });
    // marca que no existe para ese modelo: no aparece
    expect(c.original["Lattissima Touch"]).toEqual({ delonghi: { "": 0 } });
  });

  test("conserva lo guardado e ignora lo que no es un número o ya no existe", () => {
    const c = buildCounts({
      vertuo: { Pop: { krups: { Blanca: 3, Roja: "2", Mint: "abc" } }, Inventado: { krups: { X: 9 } } },
    });
    expect(c.vertuo.Pop.krups).toEqual({ Blanca: 3, Roja: 2, Mint: 0 });
    expect(c.vertuo.Inventado).toBeUndefined();
  });
});

describe("totales", () => {
  const c = buildCounts({
    original: { "Essenza Mini": { krups: { Blanca: 2, Gris: 1 }, delonghi: { Lima: 4 } }, Pixie: { krups: { "": 3 } } },
    vertuo: { Pop: { krups: { Blanca: 1 }, delonghi: { Mango: 2 } }, "Vertuo Up": { nespresso: { BLK: 5 } } },
  });

  test("por modelo suma todas las marcas y colores", () => {
    expect(modelTotalIn(c, "original", model("original", "Essenza Mini"))).toBe(7);
    expect(modelTotalIn(c, "original", model("original", "Pixie"))).toBe(3);
    expect(modelTotalIn(c, "vertuo", model("vertuo", "Pop"))).toBe(3);
    expect(modelTotalIn(c, "vertuo", model("vertuo", "Next"))).toBe(0);
  });

  test("por sección suma todos sus modelos", () => {
    expect(catTotalIn(c, cat("original"))).toBe(10);
    expect(catTotalIn(c, cat("vertuo"))).toBe(8);
  });

  test("aguanta un conteo antiguo incompleto del historial", () => {
    expect(catTotalIn({ vertuo: { Pop: { krups: { Blanca: 2 } } } }, cat("vertuo"))).toBe(2);
    expect(catTotalIn({}, cat("original"))).toBe(0);
  });

  test("las filas para la hoja solo llevan lo que tiene unidades, y Otros al final", () => {
    const lines = linesOf(c, [{ name: "Aeroccino", qty: 2 }, { name: "Vacío", qty: 0 }]);
    expect(lines.map((l: any) => `${l.cat}|${l.model}|${l.brand}|${l.color}|${l.qty}`)).toEqual([
      "Original|Essenza Mini|Krups|Blanca|2",
      "Original|Essenza Mini|Krups|Gris|1",
      "Original|Essenza Mini|De'Longhi|Lima|4",
      "Original|Pixie|Krups||3",
      "Vertuo|Pop|Krups|Blanca|1",
      "Vertuo|Pop|De'Longhi|Mango|2",
      "Vertuo|Vertuo Up|Nespresso|BLK|5",
      "Otros|Aeroccino|||2",
    ]);
  });
});
