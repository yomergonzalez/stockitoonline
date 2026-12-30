// @ts-nocheck
// Color de las cajas de Pixie (26 dic): se ve en el flujo nuevo y no toca totales, GESIMO, WhatsApp ni la hoja
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App, { buildCounts, linesOf } from "../InventarioNespresso";
import { addTo, allRows, backToScan, findStock, openZone } from "../stock";
import { allBoxes, boxesToCount, bumpBox, fitBoxes, splitBoxes } from "../boxColors";
import { applyToCount } from "../demo/scanLogic";
import { store } from "./setup";

const DL = { cat: "original", model: "Pixie", brand: "delonghi", color: "" }, KEY = "original/Pixie/delonghi/";
const MANGO = { cat: "vertuo", model: "Pop", brand: "delonghi", color: "Mango" };
const pixies = (n) => addTo(buildCounts(), DL, n);
const shown = (n, boxes, zero) => splitBoxes(allRows(pixies(n)), boxes, zero).filter((r) => r.brand === "delonghi" && r.model === "Pixie").map((r) => [r.color || (r.box === "" ? "sin color" : "sola"), r.n]);

describe("colores de la Pixie, lógica", () => {
  it("parte la fila sin cambiar la suma, y lo que no tiene color sale aparte", () => {
    expect(shown(7, { [KEY]: { Plata: 2, Azul: 3 } })).toEqual([["Azul", 3], ["Plata", 2], ["sin color", 2]]);
    expect(shown(5, { [KEY]: { Azul: 3, Plata: 2 } })).toEqual([["Azul", 3], ["Plata", 2]]);
    expect(shown(5, {})).toEqual([["sola", 5]]);
    expect(shown(5, undefined)).toEqual([["sola", 5]]);
    expect(shown(0, { [KEY]: { Azul: 3 } })).toEqual([["sola", 0]]);
  });
  it("nunca más colores que máquinas: queda lo que es seguro", () => {
    expect(fitBoxes({ [KEY]: { Azul: 5, Plata: 3 } }, () => 7)).toEqual({ [KEY]: { Azul: 4, Plata: 2 } });
    expect(fitBoxes({ [KEY]: { Azul: 5 } }, () => 4)).toEqual({ [KEY]: { Azul: 4 } });
    expect(fitBoxes({ [KEY]: { Azul: 5, Plata: 3 } }, () => 0)).toEqual({});
    expect(bumpBox({ [KEY]: { Azul: 1 } }, DL, "Azul", -1)).toEqual({});
  });
  it("busca la azul; si no se sabe el color, enseña las que hay", () => {
    const find = (n, boxes, q) => findStock(splitBoxes(allRows(pixies(n)), boxes, (r, { any, rest }) => !!r.box && any && !rest), q).filter((r) => r.model === "Pixie").map((r) => [r.brand, r.color, r.n]);
    expect(find(5, { [KEY]: { Azul: 3, Plata: 2 } }, { text: "pixie azul" })).toEqual([["delonghi", "Azul", 3]]);
    expect(find(5, { [KEY]: { Azul: 3, Plata: 2 } }, { color: "azul" })).toEqual([["delonghi", "Azul", 3]]);
    expect(find(2, { [KEY]: { Plata: 2 } }, { text: "pixie azul" })).toEqual([["delonghi", "Azul", 0]]);
    expect(find(5, {}, { text: "pixie azul" })).toEqual([["delonghi", "", 5]]);
    expect(find(5, {}, { color: "azul" })).toEqual([]);
  });
  it("del escáner al conteo, a su zona, y de vuelta", () => {
    const depot = { counts: buildCounts(), extras: [], reviewed: {}, zone: "fuera", other: { counts: pixies(2), extras: [], reviewed: {} }, boxes: { dentro: { [KEY]: { Plata: 1 } } } };
    const { next } = applyToCount(depot, [], { [KEY]: 3 }, "dentro", true);
    const open = openZone(boxesToCount(next, "dentro", { [KEY]: { Azul: 3 } }), "dentro");
    expect(open.counts.original.Pixie.delonghi[""]).toBe(5);
    expect(open.boxes).toEqual({ dentro: { [KEY]: { Plata: 1, Azul: 3 } } });
    const b = backToScan(open, { [KEY]: 1 }, {}, { [KEY]: { Azul: 1 } });
    expect([b.tally[KEY], b.boxes, b.stored.boxes]).toEqual([6, { [KEY]: { Plata: 1, Azul: 4 } }, undefined]);
  });
});

describe("colores de la Pixie en la app", () => {
  const saved = (k) => JSON.parse(store.get(k));
  const btn = (name) => screen.getByRole("button", { name });
  const boxes = { fuera: { [KEY]: { Azul: 3, Plata: 2 } } };
  const live = (extra) => store.set("conteo-actual", JSON.stringify({ counts: addTo(pixies(6), MANGO, 2), extras: [], reviewed: {}, entry: "", boxes, ...extra }));
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem("scan-demo-pantalla", "nueva");
    store.set("conteo-apodo", "Yomer");
  });
  afterEach(() => { localStorage.clear(); window.history.replaceState(null, "", "/"); });
  const review = async () => { window.history.replaceState(null, "", "/?revisar=1"); live(); render(<App />); await screen.findByLabelText("Resumen"); };

  it("resumen, corregir, registrar, portada, Historial y GESIMO", async () => {
    await review();
    const wa = () => decodeURIComponent(screen.getByRole("link", { name: /WhatsApp/ }).getAttribute("href"));
    const card = () => within(screen.getByRole("region", { name: "Pixie" }));
    expect(card().getByText("Sin color")).toBeTruthy();
    fireEvent.click(btn("Corregir"));
    fireEvent.click(btn("Quitar una Pixie · De'Longhi · Plata")); fireEvent.click(btn("Quitar una Pixie · De'Longhi · Plata"));
    fireEvent.click(btn("Añadir una Pixie · De'Longhi · Plata")); // a 0 sigue a la vista
    fireEvent.click(btn("Quitar una Pixie · De'Longhi · Sin color"));
    expect(saved("conteo-actual").counts.original.Pixie.delonghi[""]).toBe(4);
    expect(saved("conteo-actual").boxes).toEqual({ fuera: { [KEY]: { Azul: 3, Plata: 1 } } });
    fireEvent.click(btn("Registrar 6 máquinas"));
    await screen.findByText("Conteo registrado");
    const entry = saved("conteo-historial")[0];
    expect([entry.total, entry.counts.original.Pixie]).toEqual([6, { krups: { "": 0 }, delonghi: { "": 4 } }]);
    expect(entry.boxes).toEqual({ fuera: { [KEY]: { Azul: 3, Plata: 1 } } });
    expect(wa()).toMatch(/Pixie/); expect(wa()).not.toMatch(/Plata/);
    fireEvent.change(screen.getByLabelText("Busca un modelo o un color"), { target: { value: "pixie azul" } });
    expect(within(screen.getByRole("region", { name: "Pixie · De'Longhi · Azul" })).getByText("3")).toBeTruthy();
    fireEvent.click(btn("Formato GESIMO"));
    expect(screen.queryByText("Plata")).toBeNull();
    fireEvent.click(btn("Historial")); fireEvent.click(btn(/: 6 máquinas$/));
    expect(screen.getByText("Plata")).toBeTruthy();
  });

  it("cambiar solo el color es un cambio por registrar, y descartarlo lo deja como estaba", async () => {
    await review();
    fireEvent.click(btn("Registrar 8 máquinas")); await screen.findByText("Conteo registrado");
    fireEvent.click(btn(/^8 máquinas\. Última/)); fireEvent.click(btn("Corregir"));
    const swap = () => { fireEvent.click(btn("Quitar una Pixie · De'Longhi · Azul")); fireEvent.click(btn("Añadir una Pixie · De'Longhi · Plata")); };
    swap(); fireEvent.click(btn("Descartar cambios"));
    expect(saved("conteo-actual").boxes).toEqual(boxes);
    fireEvent.click(btn("Corregir")); swap(); fireEvent.click(btn("Guardar cambios"));
    await screen.findByText("Cambios guardados");
    expect(saved("conteo-historial").map((h) => [h.total, h.boxes.fuera[KEY]])).toEqual([[8, { Azul: 2, Plata: 3 }]]);
  });

  it("con zonas, se quita la azul de la zona donde está", async () => {
    store.set("conteo-ajustes", JSON.stringify({ zones: true, hidden: {} })); store.set("conteo-flujo", "escaner");
    window.history.replaceState(null, "", "/?revisar=1");
    live({ counts: pixies(4), zone: "fuera", other: { counts: pixies(2), extras: [], reviewed: {} }, boxes: { fuera: { [KEY]: { Plata: 3 } }, dentro: { [KEY]: { Azul: 2 } } } });
    render(<App />); await screen.findByLabelText("Resumen");
    fireEvent.click(btn("Corregir")); fireEvent.click(btn("Quitar una Pixie · De'Longhi · Azul"));
    const s = saved("conteo-actual");
    expect([s.counts.original.Pixie.delonghi[""], s.other.counts.original.Pixie.delonghi[""], s.boxes]).toEqual([4, 1, { fuera: { [KEY]: { Plata: 3 } }, dentro: { [KEY]: { Azul: 1 } } }]);
  });

  it("los colores no se envían a la hoja y no se pierden al sincronizar", async () => {
    let row = null; const sent = [];
    vi.stubGlobal("fetch", vi.fn(async (url, init) => {
      const req = JSON.parse(init?.body || "{}");
      if (req.action === "save") { sent.push(req.entry); row = req.entry; }
      return { ok: true, json: async () => ({ ok: true, entries: row ? [row] : [] }), text: async () => JSON.stringify({ ok: true, entries: row ? [row] : [] }) };
    }));
    await review();
    fireEvent.click(btn("Registrar 8 máquinas"));
    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() => expect(saved("conteo-historial")[0].synced).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(JSON.stringify(sent[0])).not.toMatch(/boxes|Plata/);
    expect(sent[0].lines).toEqual(linesOf(sent[0].counts, []));
    expect(saved("conteo-historial")[0].boxes).toEqual(boxes);
  });

  it("un conteo de antes, sin colores, sale igual y no pide registrar nada", async () => {
    const at = new Date().toISOString();
    store.set("conteo-historial", JSON.stringify([{ id: "1", at, nick: "Yomer", synced: true, counts: pixies(5), extras: [], total: 5 }]));
    live({ counts: pixies(5), entry: "1", boxes: undefined });
    render(<App />); await screen.findByLabelText("Portada");
    expect(screen.queryByText(/sin registrar/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Busca un modelo o un color"), { target: { value: "pixie azul" } });
    expect(screen.getByText(/color sin apuntar/)).toBeTruthy();
    expect(allBoxes(undefined)).toEqual({});
  });
});
