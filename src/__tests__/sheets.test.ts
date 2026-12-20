// sheets/Code.gs con una hoja de cálculo falsa en memoria: quién ve qué conteos.
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const loadScript = () => {
  const tabs: Record<string, any[][]> = {};
  const sheetApi = (name: string) => {
    const rows = tabs[name];
    const api: any = {
      getLastRow: () => rows.length,
      getLastColumn: () => Math.max(...rows.map((r) => r.length)),
      appendRow: (r: any[]) => { rows.push([...r]); },
      deleteRow: (i: number) => { rows.splice(i - 1, 1); },
      getRange: (row: number, col: number, n = 1, w = 1) => {
        const range: any = {
          getValues: () => rows.slice(row - 1, row - 1 + n).map((r) => r.slice(col - 1, col - 1 + w)),
          setValues: (v: any[][]) => {
            v.forEach((vr, i) => { const r = rows[row - 1 + i] || (rows[row - 1 + i] = []); vr.forEach((x, j) => { r[col - 1 + j] = x; }); });
            return range;
          },
          setFontWeight: () => range,
        };
        return range;
      },
      setFrozenRows: () => {},
    };
    return api;
  };
  const ctx: any = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({
      getSheetByName: (n: string) => (tabs[n] ? sheetApi(n) : null),
      insertSheet: (n: string) => { tabs[n] = []; return sheetApi(n); },
    }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (s: string) => ({ setMimeType: () => JSON.parse(s) }) },
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync("sheets/Code.gs", "utf8"), ctx);
  const call = (body: any) => ctx.handle_(body);
  const ok = (r: any) => { if (!r.ok) throw new Error(r.error); return r; };
  const save = (nick: string, device: string | undefined, id: string) => ok(
    call({ action: "save", nick, device, entry: { id, at: "2026-11-21T10:00:00Z", nick, lines: [{ cat: "Vertuo", model: "Pop", brand: "Krups", color: "Blanca", qty: 1 }] } }));
  const ids = (r: any) => { if (!r.ok) throw new Error(r.error); return r.entries.map((e: any) => e.id); };
  return { call, save, ids, tabs };
};

const A = "d" + "a".repeat(24);
const B = "d" + "b".repeat(24);

describe("Code.gs: conteos por teléfono", () => {
  test("dos teléfonos con el mismo nombre no se ven", () => {
    const { call, save, ids } = loadScript();
    save("Carlos", A, "1");
    save("carlos", B, "2");
    expect(ids(call({ action: "list", nick: "Carlos", device: A }))).toEqual(["1"]);
    expect(ids(call({ action: "list", nick: "carlos", device: B }))).toEqual(["2"]);
  });

  test("borrar solo borra lo propio, también en la pestaña Conteos", () => {
    const { call, save, ids, tabs } = loadScript();
    save("Carlos", A, "1");
    call({ action: "delete", nick: "carlos", device: B, id: "1" });
    expect(ids(call({ action: "list", nick: "Carlos", device: A }))).toEqual(["1"]);
    expect(tabs.Conteos.filter((r) => r[0] === "1")).toHaveLength(1);
    call({ action: "delete", nick: "Carlos", device: A, id: "1" });
    expect(ids(call({ action: "list", nick: "Carlos", device: A }))).toEqual([]);
    expect(tabs.Conteos.filter((r) => r[0] === "1")).toHaveLength(0);
  });

  test("los conteos antiguos (por nombre) solo los ve quien los reclama, y una vez", () => {
    const { call, save, ids } = loadScript();
    save("Carlos", undefined, "old"); // guardado por la versión anterior de la app
    // un teléfono nuevo con el mismo nombre no los ve
    expect(ids(call({ action: "list", nick: "carlos", device: B }))).toEqual([]);
    // el teléfono de Carlos los recoge
    const r = call({ action: "list", nick: "Carlos", device: A, claim: true });
    expect(r.claimed).toBe(true);
    expect(ids(r)).toEqual(["old"]);
    // ya no están por nombre: ni la app vieja ni otro reclamo los ven
    expect(ids(call({ action: "list", nick: "Carlos" }))).toEqual([]);
    expect(ids(call({ action: "list", nick: "carlos", device: B, claim: true }))).toEqual([]);
  });

  test("la app vieja (sin id) sigue funcionando por nombre", () => {
    const { call, save, ids } = loadScript();
    save("Carlos", undefined, "1");
    expect(ids(call({ action: "list", nick: "carlos" }))).toEqual(["1"]);
  });

  test("un id raro se ignora y se usa el nombre", () => {
    const { call, save, ids } = loadScript();
    save("Carlos", "x'; DROP", "1");
    expect(ids(call({ action: "list", nick: "Carlos" }))).toEqual(["1"]);
  });

  test("los avisos de uso llegan también sin nombre, pero solo con id de teléfono", () => {
    const { call, tabs } = loadScript();
    expect(call({ action: "event", nick: "", device: A, event: { type: "leave", edits: 3 } }).ok).toBe(true);
    expect(call({ action: "event", nick: "", event: { type: "open" } }).ok).toBe(false);
    expect(call({ action: "save", nick: "", device: A, entry: { id: "1", at: "2026-11-21T10:00:00Z" } }).ok).toBe(false);
    expect(call({ action: "event", nick: "Carlos", device: A, event: { type: "algo" } }).ok).toBe(false);
    const ev = tabs.Eventos.slice(1);
    expect(ev).toHaveLength(1);
    expect(ev[0].slice(1, 4)).toEqual(["", "id:" + A, "leave"]);
    expect(JSON.parse(ev[0][5])).toEqual({ edits: 3 });
  });
});
