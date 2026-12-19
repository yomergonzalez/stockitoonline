// @ts-nocheck
import { describe, it, expect } from "vitest";
import { mergeCodes, acceptCode, isValidTarget, bump, tallyTotal, tallyRows, tallyText, makeRepeatGuard, allTargets } from "../demo/scanLogic";

describe("escáner de prueba (/demo)", () => {
  it("solo acepta EAN-13 y códigos 55N", () => {
    expect(acceptCode("ean_13", "7615300000013")).toBe("7615300000013");
    expect(acceptCode("ean_13", "761530000001")).toBeNull();
    expect(acceptCode("code_128", "55n123abc")).toBe("55N123ABC");
    expect(acceptCode("code_128", "SN99887766")).toBeNull();
    expect(acceptCode("data_matrix", "https://x.y")).toBeNull();
  });

  it("los destinos salen del catálogo de la app", () => {
    expect(isValidTarget({ cat: "vertuo", model: "Pop", brand: "krups", color: "Blanca" })).toBe(true);
    expect(isValidTarget({ cat: "original", model: "Pixie", brand: "delonghi", color: "" })).toBe(true);
    expect(isValidTarget({ cat: "vertuo", model: "Pop", brand: "krups", color: "Morada" })).toBe(false);
    expect(allTargets().every(isValidTarget)).toBe(true);
  });

  it("suma, resta sin bajar de 0 y ordena como GESIMO", () => {
    const pop = { cat: "vertuo", model: "Pop", brand: "krups", color: "Blanca" };
    const mini = { cat: "original", model: "Essenza Mini", brand: "delonghi", color: "Lima" };
    let t = bump(bump(bump({}, pop), pop), mini);
    expect(tallyTotal(t)).toBe(3);
    expect(tallyRows(t).map((r) => r.model)).toEqual(["Essenza Mini", "Pop"]);
    t = bump(bump(bump(t, mini, -1), mini, -1), pop, -1);
    expect(t).toEqual({ "vertuo/Pop/krups/Blanca": 1 });
    expect(tallyText(t)).toBe("Escaneado con Stockito (prueba) · 1 caja\nPop · Krups · Blanca: 1");
  });

  it("una caja delante de la cámara cuenta una sola vez", () => {
    const g = makeRepeatGuard(1200);
    expect(g("A", 0)).toBe(true);
    expect(g("A", 120)).toBe(false); // sigue en el recuadro
    expect(g("A", 900)).toBe(false);
    expect(g(null, 1000)).toBe(false); // sale
    expect(g("A", 3000)).toBe(true); // la siguiente caja igual
    expect(g("B", 3100)).toBe(true); // otra caja distinta
    expect(g("A", 3200)).toBe(true);
  });

  it("en este móvil manda lo aprendido aquí, luego la lista de todos, luego los de serie", () => {
    const pop = { cat: "vertuo", model: "Pop", brand: "krups", color: "Blanca" };
    const plus = { cat: "vertuo", model: "Plus", brand: "krups", color: "Negra" };
    const m = mergeCodes({ A: pop, B: pop }, { B: plus, C: plus, X: { cat: "vertuo", model: "Nada", brand: "krups", color: "" } }, { C: pop });
    expect(m.A).toEqual({ ...pop, src: "serie" });
    expect(m.B).toEqual({ ...plus, src: "todos" });
    expect(m.C).toEqual({ ...pop, src: "aqui" });
    expect(m.X).toBeUndefined(); // fila del Sheet que no existe en el catálogo
  });
});
