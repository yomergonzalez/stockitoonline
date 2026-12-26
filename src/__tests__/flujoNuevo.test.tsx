// @ts-nocheck
// Flujo nuevo (26 dic): portada → «Registrar» → resumen, y que quien no lo prueba siga igual
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App, { buildCounts } from "../InventarioNespresso";
import { AddSheet } from "../flujoNuevo";
import { addTo, byModel, findStock, stockRows, whenLabel } from "../stock";
import { store } from "./setup";

const T = (cat, model, brand, color) => ({ cat, model, brand, color });
const MANGO = T("vertuo", "Pop", "delonghi", "Mango");
const counts = [[MANGO, 16], [T("vertuo", "Pop", "krups", "Roja"), 8], [T("vertuo", "Vertuo Up", "nespresso", "BLK"), 4], [T("original", "Pixie", "krups", ""), 6]]
  .reduce((c, [t, n]) => addTo(c, t, n), buildCounts());
const weekAgo = () => new Date(Date.now() - 7 * 864e5).toISOString();
const saved = (k) => JSON.parse(store.get(k));
const btn = (name) => screen.getByRole("button", { name });

describe("consultar el último conteo", () => {
  const rows = stockRows(counts, [{ name: "Tazas", qty: 5 }]);
  const names = (q) => findStock(rows, q).filter((r) => r.n).map((r) => `${r.model} ${r.color}`.trim());
  it("encuentra por color como lo pide un cliente, sin mirar género, plural ni tildes", () => {
    for (const text of ["amarillo", "Amarilla", "amarillas", "mango", "pop amarilla"]) expect(names({ text })).toEqual(["Pop Mango"]);
    expect(names({ text: "negro" })).toEqual(["Vertuo Up BLK"]);
    expect(names({ color: "roja" })).toEqual(["Pop Roja"]);
    expect(names({ text: "pixie krups" })).toEqual(["Pixie"]);
    expect(names({ text: "tazas" })).toEqual(["Tazas"]);
    expect(names({ text: "nada" })).toEqual([]);
  });
  it("agrupa por modelo y deja fuera los ocultos que están a 0", () => {
    const g = byModel(rows);
    expect(g.find((x) => x.model === "Pop").n).toBe(24);
    expect(g.some((x) => x.model === "Lattissima Touch")).toBe(false);
  });
  it("dice hoy, ayer o el día", () => {
    const now = new Date(2026, 11, 26, 12, 0).getTime();
    expect(whenLabel(new Date(2026, 11, 26, 10, 26).toISOString(), now)).toBe("hoy, 10:26");
    expect(whenLabel(new Date(2026, 11, 25, 10, 26).toISOString(), now)).toBe("ayer, 10:26");
    expect(whenLabel(new Date(2026, 11, 19, 10, 41).toISOString(), now)).toBe("sáb 19 dic, 10:41");
  });
});

describe("flujo nuevo en la app", () => {
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem("scan-demo-pantalla", "nueva");
    store.set("conteo-apodo", "Yomer");
    store.set("conteo-historial", JSON.stringify([{ id: "1", at: weekAgo(), nick: "Yomer", synced: true, counts, extras: [], total: 34 }]));
  });
  afterEach(() => { localStorage.clear(); window.history.replaceState(null, "", "/"); });

  it("la portada enseña el último conteo y responde «16 disponibles»", async () => {
    render(<App />);
    await screen.findByLabelText("Portada");
    expect(btn(/^34 máquinas\. Última actualización/)).toBeTruthy();
    fireEvent.click(btn("Amarilla"));
    expect(within(screen.getByRole("region", { name: "Pop · De'Longhi · Mango" })).getByText("16")).toBeTruthy();
    expect(screen.getByText("disponibles")).toBeTruthy();
    expect(screen.getByText("Pop en otros colores")).toBeTruthy();
    await waitFor(() => expect(saved("conteo-ajustes").zones).toBe(false));
  });

  it("al volver de «Registrar» guarda una vez, y corregir actualiza ese mismo conteo", async () => {
    window.history.replaceState(null, "", "/?registrado=1");
    store.set("conteo-actual", JSON.stringify({ counts: addTo(buildCounts(), MANGO, 3), extras: [], reviewed: {}, entry: "" }));
    render(<App />);
    await screen.findByText(/Conteo registrado/);
    expect(window.location.search).toBe("");
    expect(saved("conteo-historial").map((h) => h.total)).toEqual([3, 34]);
    const id = saved("conteo-historial")[0].id;
    fireEvent.click(btn("Corregir"));
    fireEvent.click(btn("Quitar una Pop · De'Longhi · Mango"));
    fireEvent.click(btn("Quitar una Pop · De'Longhi · Mango"));
    await waitFor(() => expect(saved("conteo-historial").map((h) => [h.id, h.total])).toEqual([[id, 1], ["1", 34]]), { timeout: 2500 });
    expect(await screen.findByText(/Cambio guardado/)).toBeTruthy();
    expect(decodeURIComponent(screen.getByRole("link", { name: /WhatsApp/ }).getAttribute("href"))).toContain("*Total máquinas: 1*");
  });

  it("cerrar justo después de corregir no pierde el cambio", async () => {
    window.history.replaceState(null, "", "/?registrado=1");
    store.set("conteo-actual", JSON.stringify({ counts: addTo(buildCounts(), MANGO, 3), extras: [], reviewed: {}, entry: "" }));
    render(<App />);
    await screen.findByText(/Conteo registrado/);
    fireEvent.click(btn("Corregir"));
    fireEvent.click(btn("Añadir una Pop · De'Longhi · Mango"));
    fireEvent.click(btn("Cerrar"));
    await waitFor(() => expect(saved("conteo-historial")[0].total).toBe(4), { timeout: 400 });
    expect(btn(/^4 máquinas\. Última/)).toBeTruthy();
  });

  it("sin nombre, lo pide antes de registrar; si se cierra, no se da por registrado", async () => {
    store.delete("conteo-apodo"); store.delete("conteo-historial");
    window.history.replaceState(null, "", "/?registrado=1");
    store.set("conteo-actual", JSON.stringify({ counts: addTo(buildCounts(), MANGO, 3), extras: [], reviewed: {} }));
    render(<App />);
    const ask = await screen.findByRole("dialog", { name: "¿Quién firma el conteo?" });
    expect(screen.queryByText(/Conteo registrado/)).toBeNull();
    fireEvent.click(ask.parentElement);
    fireEvent.click(btn("Registrar 3 máquinas"));
    fireEvent.click(await screen.findByRole("button", { name: /Ahora no/ }));
    await screen.findByText(/Conteo registrado/);
    expect(saved("conteo-historial")).toHaveLength(1);
  });

  it("avisa de lo escaneado sin registrar", async () => {
    store.set("scan-demo-conteo", JSON.stringify({ "vertuo/Pop/delonghi/Mango": 43 }));
    store.set("scan-demo-orden", JSON.stringify({ "vertuo/Pop/delonghi/Mango": Date.now() }));
    render(<App />);
    expect(await screen.findByText("Conteo sin registrar")).toBeTruthy();
    expect(await screen.findByText(/43 cajas, hoy a las/)).toBeTruthy();
  });

  it("«Contar» con un conteo ya registrado hoy pregunta antes de sumar encima", async () => {
    window.history.replaceState(null, "", "/?registrado=1");
    store.set("conteo-actual", JSON.stringify({ counts: addTo(buildCounts(), MANGO, 3), extras: [], reviewed: {}, entry: "" }));
    render(<App />);
    await screen.findByText(/Conteo registrado/);
    fireEvent.click(btn("Cerrar"));
    fireEvent.click(btn("Contar"));
    expect(screen.getByRole("dialog", { name: "Ya hay un conteo de hoy" })).toBeTruthy();
  });

  it("quien no lo prueba no ve nada nuevo ni pierde las zonas", async () => {
    localStorage.clear();
    render(<App />);
    await screen.findByText("Resumen");
    expect(screen.queryByLabelText("Portada")).toBeNull();
    expect(screen.getByRole("group", { name: "Zona que estás contando" })).toBeTruthy();
    expect(store.has("conteo-flujo")).toBe(false);
  });
});

it("«Añadir a mano»: modelo, marca, color y cuántas", () => {
  const onAdd = vi.fn();
  render(<AddSheet hidden={{}} onClose={() => {}} onAdd={onAdd} />);
  fireEvent.click(btn("Pop")); fireEvent.click(btn("De'Longhi")); fireEvent.click(btn("Mango")); fireEvent.click(btn("Una más"));
  fireEvent.click(btn("Añadir 2"));
  expect(onAdd).toHaveBeenCalledWith(MANGO, 2);
});
