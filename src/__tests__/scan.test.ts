import { readFileSync } from "node:fs";
// @ts-nocheck
import { describe, it, expect } from "vitest";
import { mergeCodes, withBoxColor, startsNew, hasReaderButton, settleLocal, acceptCode, isValidTarget, bump, tallyTotal, tallyRows, tallyText, makeRepeatGuard, allTargets } from "../demo/scanLogic";

describe("escáner de prueba (/demo)", () => {
  it("solo acepta EAN-13 y códigos 55N", () => {
    expect(acceptCode("ean_13", "7615300000013")).toBe("7615300000013");
    expect(acceptCode("ean_13", "761530000001")).toBeNull();
    expect(acceptCode("code_128", "55n0000123")).toBe("55N0000123");
    expect(acceptCode("code_128", "55N0000078-S660504")).toBe("55N0000078"); // SKU con sufijo de lote: solo el SKU
    expect(acceptCode("code_128", "2621234567890123")).toBeNull(); // número de serie de la etiqueta
    expect(acceptCode("code_128", "SN99887766")).toBeNull();
    expect(acceptCode("data_matrix", "https://x.y")).toBeNull();
  });

  it("de un GS1-128 con (01) saca el EAN de dentro", () => {
    expect(acceptCode("code_128", "(01)07630751764932(10)6047T10801")).toBe("7630751764932");
    expect(acceptCode("code_128", "01076307517649321 06047T10801".replace(" ", "\x1d"))).toBe("7630751764932");
    expect(acceptCode("code_128", "]C10107630751764932106047T10801")).toBe("7630751764932");
    expect(acceptCode("data_matrix", "0107630751764932")).toBe("7630751764932");
    expect(acceptCode("code_128", "(01)07630751764933")).toBeNull(); // dígito de control mal
    expect(acceptCode("code_128", "(02)07630751764932")).toBeNull();
    expect(acceptCode("code_39", "0107630751764932")).toBeNull();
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

  it("manda la lista de todos; lo aprendido aquí solo si la lista no lo tiene; luego los de serie", () => {
    const pop = { cat: "vertuo", model: "Pop", brand: "krups", color: "Blanca" };
    const plus = { cat: "vertuo", model: "Plus", brand: "krups", color: "Negra" };
    const m = mergeCodes({ A: pop, B: pop }, { B: plus, C: plus, X: { cat: "vertuo", model: "Nada", brand: "krups", color: "" } }, { C: pop, D: pop });
    expect(m.A).toEqual({ ...pop, src: "serie" });
    expect(m.B).toEqual({ ...plus, src: "todos" });
    expect(m.C).toEqual({ ...plus, src: "todos" });
    expect(m.D).toEqual({ ...pop, src: "aqui" });
    expect(m.X).toBeUndefined(); // fila del Sheet que no existe en el catálogo
  });

  it("una corrección en la lista de todos llega al móvil que lo había aprendido mal (Next negro mate, 23 dic)", () => {
    const mal = { cat: "vertuo", model: "Next", brand: "delonghi", color: "Negro mate" };
    const bien = { ...mal, brand: "krups" };
    const code = "3045380019287";
    expect(isValidTarget(mal) && isValidTarget(bien)).toBe(true);
    expect(mergeCodes({}, { [code]: bien }, { [code]: mal })[code]).toEqual({ ...bien, src: "todos" });
    expect(settleLocal({ [code]: mal }, { [code]: bien })).toEqual({});
    // sin enviar todavía, o sin estar en la lista: vale lo de este móvil
    expect(mergeCodes({}, { [code]: bien }, { [code]: mal }, [], [code])[code].src).toBe("aqui");
    expect(settleLocal({ [code]: mal }, { [code]: bien }, [code])).toEqual({ [code]: mal });
    expect(settleLocal({ [code]: mal }, {})).toEqual({ [code]: mal });
  });

  it("si aquí se corrige un código que la lista tiene mal, vale lo de aquí hasta que la lista cambie", () => {
    const mal = { cat: "vertuo", model: "Next", brand: "delonghi", color: "Negro mate" };
    const bien = { ...mal, brand: "krups" };
    const otro = { cat: "vertuo", model: "Pop", brand: "krups", color: "Blanca" };
    const local = { A: { ...bien, over: "vertuo/Next/delonghi/Negro mate" } };
    expect(mergeCodes({}, { A: mal }, local).A).toEqual({ ...bien, src: "aqui" });
    expect(settleLocal(local, { A: mal })).toBe(local);
    expect(mergeCodes({}, { A: otro }, local).A).toEqual({ ...otro, src: "todos" });
    expect(settleLocal(local, { A: otro })).toEqual({});
  });

  it("un código borrado desaparece, salvo que se haya vuelto a registrar aquí", () => {
    const pop = { cat: "vertuo", model: "Pop", brand: "krups", color: "Blanca" };
    const m = mergeCodes({ A: pop }, { B: pop }, { C: pop }, ["A", "B", "C"]);
    expect(m.A).toBeUndefined();
    expect(m.B).toBeUndefined();
    expect(m.C).toEqual({ ...pop, src: "aqui" });
  });
});

import { applyToCount } from "../demo/scanLogic";
import { buildCounts } from "../InventarioNespresso";

describe("Pasar al conteo", () => {
  const pop = { "vertuo/Pop/krups/Blanca": 3 };
  const day = (d) => new Date(`2026-12-${d}T12:00:00`).getTime();

  it("suma a la zona elegida sin tocar lo que ya había", () => {
    const counts = buildCounts(); counts.vertuo.Pop.krups.Blanca = 2; counts.original.Pixie.krups[""] = 1;
    const stored = { counts, extras: [{ name: "Aeroccino", qty: 1 }], reviewed: { "vertuo/Pop": true }, zone: "fuera", other: null };
    const { next, resetFrom } = applyToCount(stored, [], pop, "fuera", true, day(26));
    expect(resetFrom).toBeNull();
    expect(next.counts.vertuo.Pop.krups.Blanca).toBe(5);
    expect(next.counts.original.Pixie.krups[""]).toBe(1);
    expect(next.extras).toEqual([{ name: "Aeroccino", qty: 1 }]);
    expect(next.reviewed).toEqual({ "vertuo/Pop": true });
  });

  it("Depósito con Mostrador abierto: va a la otra zona", () => {
    const { next } = applyToCount({ counts: buildCounts(), zone: "fuera", other: null }, [], pop, "dentro", true, day(26));
    expect(next.zone).toBe("fuera");
    expect(next.counts.vertuo.Pop.krups.Blanca).toBe(0);
    expect(next.other.counts.vertuo.Pop.krups.Blanca).toBe(3);
  });

  it("sin zonas: siempre a la lista única", () => {
    const { next } = applyToCount(null, [], pop, "dentro", false, day(26));
    expect(next.counts.vertuo.Pop.krups.Blanca).toBe(3);
    expect(next.other).toBeUndefined();
  });

  it("si el contador tiene el conteo ya guardado de la semana pasada, empieza de 0", () => {
    const old = buildCounts(); old.vertuo.Next.delonghi.Blanca = 4;
    const history = [{ id: "h1", at: new Date(day(19)).toISOString(), counts: old, extras: [] }];
    const { next, resetFrom } = applyToCount({ counts: old, extras: [], zone: "fuera" }, history, pop, "fuera", true, day(26));
    expect(resetFrom).toBe("h1");
    expect(next.counts.vertuo.Next.delonghi.Blanca).toBe(0);
    expect(next.counts.vertuo.Pop.krups.Blanca).toBe(3);
  });

  it("si hay cambios sin guardar, no se borra nada", () => {
    const old = buildCounts(); old.vertuo.Next.delonghi.Blanca = 4;
    const live = buildCounts(); live.vertuo.Next.delonghi.Blanca = 5;
    const history = [{ id: "h1", at: new Date(day(19)).toISOString(), counts: old, extras: [] }];
    const { next, resetFrom } = applyToCount({ counts: live, extras: [], zone: "fuera" }, history, pop, "fuera", true, day(26));
    expect(resetFrom).toBeNull();
    expect(next.counts.vertuo.Next.delonghi.Blanca).toBe(5);
  });
});

import { coverage, allTargets as allT } from "../demo/scanLogic";
describe("Registrar modelo", () => {
  it("cuenta combinaciones distintas con código (dos códigos de la misma cuentan una vez)", () => {
    const pop = { cat: "vertuo", model: "Pop", brand: "krups", color: "Blanca" };
    const c = coverage({ A: pop, B: pop, C: { cat: "vertuo", model: "Plus", brand: "krups", color: "Negra" }, X: { cat: "x", model: "y", brand: "z", color: "" } });
    expect(c.done).toBe(2);
    expect(c.total).toBe(allT().length);
    expect(c.missing.length).toBe(c.total - 2);
  });
});

describe("códigos de serie", () => {
  it("son EAN-13 válidos y apuntan a modelos y colores que existen", () => {
    const sql = readFileSync("worker/seed-codes.sql", "utf8");
    const codes = [...sql.matchAll(/\('(\d+)', '(\w+)', '([^']+)', '(\w+)', '([^']*)'/g)].map(([, code, cat, model, brand, color]) => [code, { cat, model, brand, color }]);
    expect(codes.length).toBeGreaterThan(10);
    for (const [code, target] of codes) {
      expect(acceptCode("ean_13", code)).toBe(code);
      const d = code.split("").map(Number);
      const sum = d.slice(0, 12).reduce((a, x, i) => a + x * (i % 2 ? 3 : 1), 0);
      expect((10 - (sum % 10)) % 10).toBe(d[12]);
      expect(isValidTarget(target)).toBe(true);
    }
  });
});

import { isHardRead, phoneLabel } from "../demo/scanLogic";
describe("lecturas para revisar", () => {
  it("guarda las que tardan, los fallos de verdad y todos los códigos nuevos", () => {
    expect(isHardRead("ok", 2500)).toBe(false);
    expect(isHardRead("ok", 3500)).toBe(true);
    expect(isHardRead("fallo", 400)).toBe(false); // toque sin querer
    expect(isHardRead("fallo", 1500)).toBe(true);
    expect(isHardRead("nuevo", 0)).toBe(true);
  });
  it("resume el móvil a partir del userAgent", () => {
    expect(phoneLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Version/18.2 Mobile/15E148 Safari/604.1")).toBe("iPhone · iOS 18.2 · Safari");
    expect(phoneLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148")).toBe("iPhone · iOS 18.2 · app");
  });
});

import { summarize } from "../../worker/src/index.js";
import { secs } from "../demo/scanLogic";
describe("métricas de lectura", () => {
  it("resume por modo: lecturas, fallos, media y mediana de las que leyeron", () => {
    const s = summarize([
      { mode: "contar", outcome: "ok", ms: 800 }, { mode: "contar", outcome: "ok", ms: 1200 },
      { mode: "contar", outcome: "ok", ms: 4000 }, { mode: "contar", outcome: "fallo", ms: 2000 },
      { mode: "registrar", outcome: "ok", ms: 1000 }, { mode: "registrar", outcome: "ok", ms: 3000 },
    ]);
    expect(s.contar).toEqual({ n: 4, fallos: 1, media: 2000, mediana: 1200, lentas: 1 });
    expect(s.registrar).toEqual({ n: 2, fallos: 0, media: 2000, mediana: 2000, lentas: 0 });
    expect(summarize([]).contar.n).toBe(0);
  });
  it("tras un fallo mira lo siguiente en la misma visita: leída, escrita, salió o sin dato", () => {
    const at = (m) => `2026-12-22 11:${String(m).padStart(2, "0")}:00`;
    const r = (id, outcome, m, ses, code = "") => ({ id, mode: "contar", outcome, ms: 1500, created_at: at(m), ses, code });
    const s = summarize([
      r(1, "fallo", 0, "a"), r(2, "fallo", 0, "a"), r(3, "ok", 1, "a", "111"), // dos fallos y luego la lee
      r(4, "fallo", 2, "b"), r(5, "tecleado", 3, "b", "222"),                // la escribe a mano
      r(6, "fallo", 4, "c"), r(7, "salida", 4, "c"),                          // se va
      r(8, "fallo", 5, "d"), r(9, "ok", 20, "d", "333"),                      // lo siguiente llega 15 min después
      r(10, "fallo", 6, ""),                                                  // app antigua
    ]);
    expect(s.contar.n).toBe(8); // «tecleado» y «salida» no cuentan como pulsaciones
    expect(s.tras).toMatchObject({ fallos: 6, leida: 2, escrita: 1, salio: 1, sinDato: 2 });
    expect(s.tras.cajas).toEqual([{ code: "111", fallos: 2 }, { code: "222", fallos: 1 }]);
  });
  it("agrupa por día de Madrid y suma la semana desde el lunes", () => {
    const r = (created_at, outcome, ms = 1000) => ({ mode: "contar", outcome, ms, created_at });
    const now = Date.parse("2026-12-22T12:00:00Z"); // martes
    const s = summarize([
      r("2026-12-22 11:00:00", "ok", 400), r("2026-12-22 11:01:00", "ok", 600), r("2026-12-22 11:02:00", "fallo"),
      r("2026-12-21 23:30:00", "ok"),   // 00:30 del martes en Madrid
      r("2026-12-21 10:00:00", "fallo"), r("2026-12-21 10:01:00", "ok"),
      r("2026-12-20 10:00:00", "ok"),   // domingo: semana anterior
      { mode: "contar", outcome: "tecleado", ms: 0, created_at: "2026-12-22 11:03:00" },
    ], now);
    expect(s.hoy).toBe("2026-12-22");
    expect(s.lunes).toBe("2026-12-21");
    expect(s.dias[0]).toEqual({ dia: "2026-12-22", n: 4, ok: 3, fallos: 1, mediana: 600 });
    expect(s.dias[1]).toMatchObject({ dia: "2026-12-21", n: 2, ok: 1, fallos: 1 });
    expect(s.dias[2].dia).toBe("2026-12-20");
    expect(s.semana).toMatchObject({ n: 6, ok: 4, fallos: 2 });
  });
  it("escribe los segundos en español", () => {
    expect(secs(1234)).toBe("1,2 s");
    expect(secs(800)).toBe("0,8 s");
  });
});

import { makeConfirm } from "../demo/scanLogic";
describe("confirmar lecturas", () => {
  it("solo acepta un código leído igual dos veces seguidas", () => {
    const c = makeConfirm(2);
    expect(c("8004399024649")).toBeNull();
    expect(c("6013320022649")).toBeNull(); // lectura falsa: reinicia
    expect(c("8004399024649")).toBeNull();
    expect(c(null)).toBeNull(); // fotograma sin código: no rompe la racha
    expect(c("8004399024649")).toBe("8004399024649");
    c.reset();
    expect(c("8004399024649")).toBeNull();
  });
});

describe("linterna auto", () => {
  it("empieza apagada y se enciende si tarda o está oscuro", async () => {
    const { meanLuma, torchNeeded, torchTag, torchText } = await import("../demo/scanLogic");
    const px = (v) => new Uint8ClampedArray(Array.from({ length: 4000 }, (_, i) => (i % 4 === 3 ? 255 : v)));
    expect(Math.round(meanLuma(px(200)))).toBe(200);
    expect(torchNeeded(200, meanLuma(px(200)))).toBe(false); // claro y recién pulsado: sin luz
    expect(torchNeeded(5000, 200)).toBe(false); // con luz no se enciende aunque tarde (el reflejo tapa las barras)
    expect(torchNeeded(100, meanLuma(px(30)))).toBe(true); // oscuro
    expect(torchTag(true, "auto", true)).toBe("auto-on");
    expect(torchTag(false, "fija", true)).toBe("sin");
    expect(torchText("auto-off")).toBe("linterna auto, apagada");
  });
});

describe("lo que ya tiene el conteo", () => {
  it("cuenta por zona y no cuenta un conteo ya guardado de otro día", async () => {
    const { countSoFar } = await import("../demo/scanLogic");
    const { buildCounts } = await import("../InventarioNespresso");
    const a = buildCounts(); a.vertuo.Pop.krups.Blanca = 2;
    const b = buildCounts(); b.original.Pixie.krups[""] = 3;
    expect(countSoFar({ counts: a, zone: "dentro", other: { counts: b } }, [])).toEqual({ fuera: 3, dentro: 2, total: 5 });
    expect(countSoFar({ counts: buildCounts() }, [])).toBeNull();
    const old = [{ id: "h1", at: new Date("2026-12-20T12:00:00").toISOString(), counts: a, extras: [] }];
    expect(countSoFar({ counts: a, zone: "fuera" }, old, new Date("2026-12-21T12:00:00").getTime())).toBeNull();
  });
});

import { pickMainBack } from "../demo/scanLogic";
describe("lente principal", () => {
  const v = (deviceId, label) => ({ kind: "videoinput", deviceId, label });
  it("elige la cámara trasera simple (inglés y español)", () => {
    expect(pickMainBack([v("f", "Front Camera"), v("t", "Back Triple Camera"), v("u", "Back Ultra Wide Camera"), v("w", "Back Camera"), v("d", "Back Dual Wide Camera")]).deviceId).toBe("w");
    expect(pickMainBack([v("f", "Cámara frontal"), v("t", "Cámara trasera triple"), v("w", "Cámara trasera"), v("u", "Cámara trasera ultra gran angular")]).deviceId).toBe("w");
    expect(pickMainBack([v("f", "Front Camera")])).toBeNull();
  });
});

import { whenSent } from "../../worker/src/index.js";
describe("filas que llegan tarde (sin red)", () => {
  it("guarda la hora del móvil si es de los 3 últimos días", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    expect(whenSent("2026-12-22T11:30:48.123Z", now)).toBe("2026-12-22 11:30:48");
    expect(whenSent("2026-12-10T11:30:48Z", now)).toBe(null);
    expect(whenSent("2026-12-23T11:30:48Z", now)).toBe(null);
    expect(whenSent("", now)).toBe(null);
  });
});

it("la Pixie enseña el color de su caja, pero se suma sin color", () => {
  const t = { cat: "original", model: "Pixie", brand: "delonghi", color: "" };
  expect(withBoxColor("55N0000291", t).color).toBe("Azul");
  expect(withBoxColor("55N0000290", t).color).toBe("Plata");
  expect(t.color).toBe("");
  expect(isValidTarget(withBoxColor("55N0000290", t))).toBe(false); // por eso nunca se suma con él
  expect(withBoxColor("55N0000291", { cat: "vertuo", model: "Pop", brand: "delonghi", color: "Azul" }).color).toBe("Azul"); // si se corrige a otra máquina, manda la corrección
  expect(withBoxColor("8004399331389", t)).toBe(t);
});

it("lector nuevo: para todos salvo quien elija el normal; el botón, solo en los móviles de Carlos (y Yomer)", () => {
  expect([startsNew(""), startsNew("nuevo"), startsNew("siempre")]).toEqual([true, true, false]);
  expect([hasReaderButton("ddd24851b9450561"), hasReaderButton("0000000000000000")]).toEqual([true, false]);
});
