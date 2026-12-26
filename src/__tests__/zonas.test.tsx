// @ts-nocheck
/* Mostrador y Depósito en el escáner (26 dic): cada caja va a la zona elegida al leerla y ninguna se pierde ni cambia de sitio */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ScanDemo from "../demo/ScanDemo";
import { assignRest, bumpZone, fitScan, moveZone, noZones, restOf, zonesToCount } from "../demo/zonas";
import { buildCounts } from "../InventarioNespresso";
import { addTo } from "../stock";

const MANGO = { cat: "vertuo", model: "Pop", brand: "delonghi", color: "Mango" }, M = "vertuo/Pop/delonghi/Mango";
const PIXIE = { cat: "original", model: "Pixie", brand: "delonghi", color: "" }, P = "original/Pixie/delonghi/";
const mangos = (n) => addTo(buildCounts(), MANGO, n);
const at = (z) => z?.counts.vertuo.Pop.delonghi.Mango;
const lastWeek = () => new Date(Date.now() - 7 * 864e5).toISOString();

describe("cajas por zona, sin pantalla", () => {
  it("la suma manda: lo que sobra se quita y lo que no tiene zona queda aparte", () => {
    const z = { fuera: { tally: { [M]: 3 }, boxes: {} }, dentro: { tally: { [M]: 2 }, boxes: {} } };
    expect(fitScan(z, { [M]: 5 }, {})).toEqual(z);
    expect(fitScan(z, { [M]: 4 }, {})).toEqual({ fuera: { tally: { [M]: 2 }, boxes: {} }, dentro: { tally: { [M]: 1 }, boxes: {} } });
    expect(fitScan(z, {}, {})).toEqual(noZones()); // descartado desde la portada
    expect(fitScan(null, { [M]: 4 }, {})).toEqual(noZones());
    expect(restOf(z, { [M]: 9, [P]: 1 }, { [P]: { Azul: 1 } })).toEqual({ tally: { [M]: 4, [P]: 1 }, boxes: { [P]: { Azul: 1 } } });
    const all = assignRest(z, { [M]: 9, [P]: 1 }, { [P]: { Azul: 1 } }, "dentro");
    expect(all).toEqual({ fuera: z.fuera, dentro: { tally: { [M]: 6, [P]: 1 }, boxes: { [P]: { Azul: 1 } } } });
  });
  it("pasar una fila a la otra zona lleva su color y no cambia el total", () => {
    let z = bumpZone(bumpZone(noZones(), "fuera", PIXIE, "Azul", 2), "fuera", PIXIE, "", 1);
    z = moveZone(z, "fuera", { ...PIXIE, color: "Azul", box: "Azul" }, 9);
    expect(z).toEqual({ fuera: { tally: { [P]: 1 }, boxes: {} }, dentro: { tally: { [P]: 2 }, boxes: { [P]: { Azul: 2 } } } });
    expect(moveZone(z, "fuera", { ...PIXIE, box: "" }, 1)).toEqual({ fuera: { tally: {}, boxes: {} }, dentro: { tally: { [P]: 3 }, boxes: { [P]: { Azul: 2 } } } });
  });
  it("al conteo: cada una a su zona, encima de lo que hubiera", () => {
    const z = { fuera: { tally: { [M]: 2 }, boxes: {} }, dentro: { tally: { [M]: 3, [P]: 1 }, boxes: { [P]: { Azul: 1 } } } };
    const { next } = zonesToCount({ counts: mangos(10), extras: [], reviewed: {}, zone: "dentro", other: { counts: mangos(1), extras: [{ name: "Tazas", qty: 2 }], reviewed: {} }, entry: "7" }, [], z);
    expect([next.zone, at(next), at(next.other), next.other.extras, next.entry, next.boxes]).toEqual(["dentro", 13, 3, [{ name: "Tazas", qty: 2 }], "7", { dentro: { [P]: { Azul: 1 } } }]);
  });
  it("si en Mostrador sale lo mismo que en todo el conteo de la semana pasada, no se borra al sumar Depósito", () => {
    const old = { id: "1", at: lastWeek(), counts: mangos(4), extras: [] };
    const { next, resetFrom } = zonesToCount({ counts: mangos(4), extras: [], reviewed: {}, zone: "fuera", other: null, entry: "1" }, [old], { fuera: { tally: { [M]: 4 }, boxes: {} }, dentro: { tally: { [M]: 3 }, boxes: {} } });
    expect([resetFrom, at(next), at(next.other)]).toEqual(["1", 4, 3]);
  });
});

describe("zonas en la pantalla del escáner", () => {
  const saved = (k) => JSON.parse(localStorage.getItem(k));
  const zoneBtn = (name) => screen.getByRole("button", { name });
  const start = (over = {}) => {
    for (const [k, v] of Object.entries({ "conteo-ajustes": { zones: true, hidden: {} }, ...over })) localStorage.setItem(k, JSON.stringify(v));
    return render(<ScanDemo />);
  };
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear();
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    vi.spyOn(console, "error").mockImplementation(() => {}); // jsdom no navega
    Element.prototype.scrollTo ||= () => {};
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); });
  const addMango = () => {
    fireEvent.click(screen.getByText("Añadir a mano"));
    const sheet = within(screen.getByRole("dialog", { name: "Añadir a mano" }));
    fireEvent.click(sheet.getByText("Pop"));
    fireEvent.click(sheet.getByText("De'Longhi")); fireEvent.click(sheet.getByText("Mango"));
    fireEvent.click(sheet.getByText("Añadir 1"));
  };

  it("se cambia a mitad, cada caja va a la suya, y «Revisar» no pregunta", async () => {
    start();
    expect(screen.getByText("Escanea la primera caja del Mostrador")).toBeTruthy();
    addMango(); addMango();
    fireEvent.click(zoneBtn("Depósito: 0 cajas"));
    expect(screen.queryByLabelText(/Mango: 2/)).toBeNull();
    addMango();
    expect(zoneBtn("Mostrador: 2 cajas")).toBeTruthy();
    expect(zoneBtn("Depósito: 1 caja").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByText(/Revisar 3 máquinas/));
    expect(screen.queryByRole("dialog")).toBeNull();
    const c = saved("conteo-actual");
    expect([c.zone, at(c), at(c.other)]).toEqual(["dentro", 1, 2]);
    expect([saved("scan-demo-conteo"), saved("scan-demo-zonas")]).toEqual([{}, noZones()]);
  });

  it("corregir la zona: pasar una o toda la fila", () => {
    start({ "scan-demo-conteo": { [M]: 3 }, "scan-demo-zonas": { fuera: { tally: { [M]: 3 }, boxes: {} } } });
    fireEvent.click(screen.getByLabelText(/Mango: 3\. Tocar/));
    fireEvent.click(screen.getByText("Pasar 1 a Depósito"));
    expect(zoneBtn("Mostrador: 2 cajas")).toBeTruthy(); expect(zoneBtn("Depósito: 1 caja")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Pasar las 2 a Depósito"));
    expect(zoneBtn("Depósito: 3 cajas")).toBeTruthy();
    expect(saved("scan-demo-conteo")).toEqual({ [M]: 3 });
  });

  it("un conteo a medias de antes no se reparte solo: se pregunta al revisar", () => {
    start({ "scan-demo-conteo": { [M]: 5 } });
    expect(screen.getByText("5 cajas sin zona")).toBeTruthy();
    addMango();
    fireEvent.click(screen.getByText(/Revisar 6 máquinas/));
    expect(saved("conteo-actual")).toBeNull();
    fireEvent.click(within(screen.getByRole("dialog", { name: "Cajas sin zona" })).getByText("Depósito"));
    const c = saved("conteo-actual");
    expect([c.zone, at(c), at(c.other)]).toEqual(["fuera", 1, 5]);
  });

  it("también se puede elegir su zona sin salir; descartar y deshacer las devuelve a su sitio", async () => {
    start({ "scan-demo-conteo": { [M]: 5 } });
    fireEvent.click(screen.getByText("5 cajas sin zona"));
    fireEvent.click(within(screen.getByRole("dialog")).getByText("Depósito"));
    expect(screen.queryByText(/sin zona/)).toBeNull();
    fireEvent.click(screen.getByLabelText("Más opciones"));
    fireEvent.click(screen.getByText("Descartar escaneos")); fireEvent.click(screen.getByText("Descartar 5 cajas"));
    expect(zoneBtn("Depósito: 0 cajas")).toBeTruthy();
    fireEvent.click(screen.getByText("Deshacer"));
    expect(zoneBtn("Depósito: 5 cajas")).toBeTruthy();
  });

  it("al recargar sigue en la zona puesta; un conteo nuevo empieza en Mostrador", async () => {
    const list = { "scan-demo-conteo": { [M]: 1 }, "scan-demo-zonas": { dentro: { tally: { [M]: 1 }, boxes: {} } }, "scan-demo-zona": "dentro" };
    const a = start(list);
    expect(zoneBtn("Depósito: 1 caja").getAttribute("aria-pressed")).toBe("true");
    a.unmount(); localStorage.clear();
    start({ "scan-demo-zona": "dentro" });
    expect(zoneBtn("Mostrador: 0 cajas").getAttribute("aria-pressed")).toBe("true");
  });

  it("sin separar zonas no cambia nada", () => {
    start({ "conteo-ajustes": { zones: false, hidden: {} } });
    expect(screen.queryByRole("group", { name: /Zona/ })).toBeNull();
    expect(screen.getByText("Escanea la primera caja")).toBeTruthy();
    addMango();
    expect(screen.getByText("1 caja")).toBeTruthy();
    fireEvent.click(screen.getByText(/Revisar 1 máquina/));
    const c = saved("conteo-actual");
    expect([c.zone, at(c), c.other || null]).toEqual(["fuera", 1, null]);
  });
});
