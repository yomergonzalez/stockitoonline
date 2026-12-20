// sheets/Uso.gs fuera de Apps Script: la tabla «Uso semanal» a partir de Datos y Eventos.
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const load = () => {
  const pad = (n: number) => String(n).padStart(2, "0");
  const ctx: any = {
    Utilities: {
      // hoja en UTC para que la prueba no dependa del reloj de la máquina
      formatDate: (d: Date, _tz: string, f: string) => {
        const map: Record<string, string> = {
          "yyyy-MM-dd": d.toISOString().slice(0, 10), u: String(d.getUTCDay() || 7), HH: pad(d.getUTCHours()),
          "HH:mm": `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`, "dd/MM/yyyy": `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`,
          "dd/MM/yyyy HH:mm": `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
        };
        return map[f];
      },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync("sheets/Uso.gs", "utf8"), ctx);
  return ctx.usoTable_;
};

const A = "id:d" + "a".repeat(24); // como las guarda Code.gs
const G = "id:d" + "c".repeat(24);

describe("Uso.gs", () => {
  test("enseña lo que costó cada modelo, los conteos a medias y quién abre sin guardar", () => {
    const usoTable_ = load();
    const usage = { v: 4, minutes: 12, path: ["vertuo/Pop"], mod: { "vertuo/Pop": { s: 40, n: 3, minus: 1 }, "original/Pixie": { s: 5, n: 1, minus: 0 } },
      stuck: [{ from: "vertuo/Pop", to: "original/Pixie", s: 300 }], ups: 2, screens: 6.5, dead: 1, deadAt: { "vertuo/Pop": 1 }, sheetOpens: 0 };
    const rows = [["1", new Date("2026-12-19T11:00:00Z"), "Leti", A, JSON.stringify({ total: 4, usage })]];
    const events = [
      [new Date("2026-12-19T10:30:00Z"), "Leti", A, "leave", "", JSON.stringify({ minutes: 8, edits: 5, reviewed: 2, models: 12, units: 3, last: "vertuo/Pop" })],
      [new Date("2026-12-19T09:00:00Z"), "", G, "open", "", JSON.stringify({ os: "ios", installed: false })],
      [new Date("2026-12-19T09:20:00Z"), "", G, "leave", "", JSON.stringify({ edits: 9, last: "original/Essenza Mini" })],
      [new Date("2026-12-19T09:21:00Z"), "", G, "error", "", JSON.stringify({ msg: "TypeError: x", app: "v" })],
    ];
    const out = usoTable_(rows, "UTC", new Date("2026-12-20T10:00:00Z"), {}, events);
    const find = (first: string) => out.findIndex((r: any[]) => r[0] === first);

    const model = out[find("Modelo (todos los apodos)") + 1];
    expect(model.slice(0, 1).concat(model.slice(5))).toEqual(["vertuo/Pop", 40, 1]);

    const lastH = out[find("Últimos conteos")];
    const last = out[find("Últimos conteos") + 1];
    const col = (name: string) => last[lastH.indexOf(name)];
    expect(col("Modelos que más costaron (s)")).toBe("vertuo/Pop 40 · original/Pixie 5");
    expect(col("Paradas largas (de → a)")).toBe("vertuo/Pop → original/Pixie (5 min)");
    expect(col("Toques sin efecto")).toBe("1 (vertuo/Pop)");

    const leaves = out.slice(find("Se fue sin guardar") + 1, find("Se fue sin guardar") + 3);
    expect(leaves.map((r: any[]) => [r[1], r[3], r[8]])).toEqual([["Leti", "Sí", "vertuo/Pop"], ["(sin nombre cccccc)", "No", "original/Essenza Mini"]]);

    const ghost = out[find("Abren pero no han guardado (con nombre)") + 1];
    expect(ghost.slice(0, 2).concat(ghost.slice(4))).toEqual(["(sin nombre cccccc)", 1, 1, "ios", "No"]);
    expect(out[find("Fallos de la app") + 1][3]).toBe("TypeError: x");
  });
});
