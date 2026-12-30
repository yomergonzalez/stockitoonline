// @ts-nocheck
// Flujo nuevo (26 dic): portada → «Registrar» → resumen, y que quien volvió a la pantalla anterior siga igual
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App, { CATEGORIES, buildCounts } from "../InventarioNespresso";
import { AddSheet, Registered } from "../flujoNuevo";
import { addTo, allRows, backToScan, byModel, changesBetween, findStock, openZone, sameStock, tallyOf, whenLabel } from "../stock";
import { applyToCount } from "../demo/scanLogic";
import { store } from "./setup";

const T = (cat, model, brand, color) => ({ cat, model, brand, color });
const MANGO = T("vertuo", "Pop", "delonghi", "Mango");
const counts = [[MANGO, 16], [T("vertuo", "Pop", "krups", "Roja"), 8], [T("vertuo", "Vertuo Up", "nespresso", "BLK"), 4], [T("original", "Pixie", "krups", ""), 6]]
  .reduce((c, [t, n]) => addTo(c, t, n), buildCounts());
const weekAgo = () => new Date(Date.now() - 7 * 864e5).toISOString();
const saved = (k) => JSON.parse(store.get(k));
const btn = (name) => screen.getByRole("button", { name });

describe("consultar el último conteo", () => {
  const rows = allRows(counts, [{ name: "Tazas", qty: 5 }]);
  const names = (q) => findStock(rows, q).filter((r) => r.n).map((r) => `${r.model} ${r.color}`.trim());
  it("encuentra por color como lo pide un cliente, sin mirar género, plural ni tildes", () => {
    for (const text of ["amarillo", "Amarilla", "amarillas", "mango", "pop amarilla"]) expect(names({ text })).toEqual(["Pop Mango"]);
    expect(names({ text: "negro" })).toEqual(["Vertuo Up BLK"]);
    expect(names({ color: "roja" })).toEqual(["Pop Roja"]);
    expect(names({ text: "pixie krups" })).toEqual(["Pixie"]);
    expect(names({ text: "tazas" })).toEqual(["Tazas"]);
    expect(names({ text: "nada" })).toEqual([]);
  });
  it("agrupa por modelo, también los que están a 0", () => {
    const g = byModel(rows);
    expect(g.find((x) => x.model === "Pop").n).toBe(24);
    expect(g.find((x) => x.model === "Lattissima Touch").n).toBe(0);
  });
  it("lo contado vuelve a la lista del escáner sin perder lo que hubiera", () => {
    expect(tallyOf(counts, { "vertuo/Pop/delonghi/Mango": 2 })).toEqual({ "vertuo/Pop/delonghi/Mango": 18, "vertuo/Pop/krups/Roja": 8, "vertuo/Vertuo Up/nespresso/BLK": 4, "original/Pixie/krups/": 6 });
  });
  it("al volver al escáner sin registrar, lo contado pasa a su lista y deja el contador a cero", () => {
    const b = backToScan({ counts, extras: [{ name: "Tazas", qty: 2 }], entry: "" }, {}, { scanned: 40, edits: 3 });
    expect(b.tally).toEqual(tallyOf(counts));
    expect(b.stored).toMatchObject({ counts: buildCounts(), extras: [{ name: "Tazas", qty: 2 }], entry: "" });
    expect(b.usage).toEqual({ scanned: 6, edits: 3 });
  });
  it("la vista GESIMO lleva todas las casillas del catálogo en su orden, también las que están a 0", () => {
    const g = byModel(allRows(buildCounts()));
    expect(g.map((x) => x.model)).toEqual(CATEGORIES.flatMap((c) => c.models.map((m) => m.name)));
  });
  it("qué cambió entre dos conteos: lo que más cambió primero, también otros productos que ya no están", () => {
    const now = { counts: addTo(addTo(counts, MANGO, 2), T("original", "Pixie", "krups", ""), -5), extras: [] };
    expect(changesBetween(now, { counts, extras: [{ name: "Tazas", qty: 3 }] })).toEqual([{ model: "Pixie", d: -5 }, { model: "Tazas", d: -3 }, { model: "Pop", d: 2 }]);
    expect(changesBetween({ counts }, { counts })).toEqual([]);
    const swapped = { counts: addTo(addTo(counts, MANGO, -1), T("vertuo", "Pop", "krups", "Roja"), 1) };
    expect(changesBetween(swapped, { counts })).toEqual([]);
    expect([sameStock(swapped, { counts }), sameStock({ counts }, { counts })]).toEqual([false, true]);
  });
  it("dice hoy, ayer o el día", () => {
    const now = new Date(2026, 11, 26, 12, 0).getTime();
    expect(whenLabel(new Date(2026, 11, 26, 10, 26).toISOString(), now)).toBe("hoy, 10:26");
    expect(whenLabel(new Date(2026, 11, 25, 10, 26).toISOString(), now)).toBe("ayer, 10:26");
    expect(whenLabel(new Date(2026, 11, 19, 10, 41).toISOString(), now)).toBe("sáb 19 dic, 10:41");
  });
});

it("lo escaneado sobre un contador vacío es un conteo nuevo, aunque dé lo mismo que el anterior", () => {
  const hist = [{ id: "1", at: weekAgo(), counts, extras: [] }];
  const tally = tallyOf(counts);
  expect(applyToCount(null, hist, tally, "fuera", false).next.entry).toBe("");
  expect(applyToCount({ counts, extras: [], entry: "1" }, hist, tally, "fuera", false).next.entry).toBe("");
  expect(applyToCount({ counts: addTo(counts, MANGO, 1), extras: [], entry: "9" }, hist, tally, "fuera", false).next.entry).toBe("9");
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

  it("la portada, la búsqueda por color y la ficha van en el orden de GESIMO, con cada marca junta, sin mirar cuántas hay", async () => {
    // cantidades al revés del formulario: si se ordenara por cantidad, saldría otra cosa
    const mixed = [[T("original", "CitiZ", "delonghi", ""), 1], [T("vertuo", "Pop", "krups", "Blanca"), 2], [T("vertuo", "Pop", "delonghi", "Negra"), 9], [T("vertuo", "Pop", "krups", "Roja"), 1],
      [MANGO, 12], [T("vertuo", "Next", "krups", "Roja"), 20]].reduce((c, [t, n]) => addTo(c, t, n), buildCounts());
    store.set("conteo-historial", JSON.stringify([{ id: "1", at: weekAgo(), nick: "Yomer", synced: true, counts: mixed, extras: [{ name: "Tazas", qty: 50 }], total: 95 }]));
    render(<App />);
    const home = await screen.findByLabelText("Portada");
    const rows = (el) => within(el).getAllByRole("button", { name: /^[^,]+: \d+$/ }).map((b) => b.getAttribute("aria-label"));
    expect(rows(home)).toEqual(["CitiZ · De'Longhi: 1", "Pop · Krups · Blanca: 2", "Pop · Krups · Roja: 1", "Pop · De'Longhi · Negra: 9", "Pop · De'Longhi · Mango: 12", "Next · Krups · Roja: 20", "Tazas: 50"]);
    fireEvent.click(btn("Roja"));
    expect(rows(home)).toEqual(["Pop · Krups · Roja: 1", "Next · Krups · Roja: 20"]);
    fireEvent.click(btn("Roja"));
    fireEvent.click(btn("Pop · De'Longhi · Mango: 12"));
    expect(rows(screen.getByRole("dialog", { name: "Pop" })).map((r) => r.split(" · ")[1])).toEqual(["Krups", "Krups", "Krups", "De'Longhi", "De'Longhi"]);
  });

  it("sin ningún conteo, la portada da la bienvenida y no abre el escáner; «Ver cómo funciona» abre la Ayuda", async () => {
    store.clear();
    const len = window.history.length;
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Escanea tu primera caja" })).toBeTruthy();
    await waitFor(() => expect(store.get("conteo-flujo")).toBeTruthy());
    expect(sessionStorage.getItem("st-casa")).toBeNull(); // nav() la deja al salir hacia el escáner
    expect(window.history.length).toBe(len);
    expect(btn("Contar")).toBeTruthy();
    fireEvent.click(btn("Ver cómo funciona"));
    expect(screen.getByRole("dialog", { name: "Ayuda" })).toBeTruthy();
    fireEvent.click(btn("Cerrar"));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Ayuda" })).toBeNull());
  });

  it("sin ningún conteo registrado pero con cajas en el escáner, la portada enseña las dos cosas", async () => {
    store.clear();
    store.set("scan-demo-conteo", JSON.stringify({ "vertuo/Pop/delonghi/Mango": 3 }));
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Registra tu primer conteo" })).toBeTruthy();
    expect(await screen.findByText("Conteo sin registrar")).toBeTruthy();
    expect(btn("Seguir escaneando")).toBeTruthy();
  });

  it("la portada enseña el último conteo en GESIMO, sin buscador, y vuelve a «En stock»", async () => {
    render(<App />);
    await screen.findByLabelText("Portada");
    fireEvent.click(btn("Amarilla"));
    fireEvent.click(btn("Formato GESIMO"));
    expect(screen.getByText("CitiZ")).toBeTruthy();
    expect(screen.queryByLabelText("Busca un modelo o un color")).toBeNull();
    fireEvent.click(btn("En stock"));
    expect(screen.queryByText("CitiZ")).toBeNull();
    expect(btn("Amarilla").getAttribute("aria-pressed")).toBe("false");
  });

  const review = async (n = 3) => {
    window.history.replaceState(null, "", "/?revisar=1");
    store.set("conteo-actual", JSON.stringify({ counts: addTo(buildCounts(), MANGO, n), extras: [], reviewed: {}, entry: "" }));
    render(<App />);
    await screen.findByLabelText("Resumen");
  };

  it("el resumen no guarda nada hasta «Registrar», que vuelve a la portada con los datos nuevos", async () => {
    await review();
    expect(window.location.search).toBe("");
    fireEvent.click(btn("Corregir"));
    fireEvent.click(btn("Quitar una Pop · De'Longhi · Mango"));
    expect(saved("conteo-historial")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: /WhatsApp/ })).toBeNull();
    fireEvent.click(btn("Registrar 2 máquinas"));
    expect(await screen.findByText("Conteo registrado")).toBeTruthy();
    expect(btn(/^2 máquinas\. Última actualización hoy/)).toBeTruthy();
    expect(saved("conteo-historial").map((h) => h.total)).toEqual([2, 34]);
    expect(decodeURIComponent(screen.getByRole("link", { name: /WhatsApp/ }).getAttribute("href"))).toContain("*Total máquinas: 2*");
  });

  it("corregir el conteo de hoy: «Guardar cambios» actualiza el mismo y «Descartar» lo deja como estaba", async () => {
    await review();
    fireEvent.click(btn("Registrar 3 máquinas"));
    await screen.findByText("Conteo registrado");
    const id = saved("conteo-historial")[0].id;
    const fix = () => { fireEvent.click(btn(/^3 máquinas\. Última/)); fireEvent.click(btn("Corregir")); fireEvent.click(btn("Añadir una Pop · De'Longhi · Mango")); };
    fix();
    fireEvent.click(btn("Descartar cambios"));
    expect(screen.getByText("Registrado")).toBeTruthy();
    fireEvent.click(btn("Inicio"));
    fix();
    fireEvent.click(btn("Inicio"));
    expect(screen.getByText("Cambios sin guardar")).toBeTruthy();
    fireEvent.click(btn("Revisar"));
    expect(document.body.textContent).not.toMatch(/\bGuardados|resúmenes guardados|Guardado hoy/);
    fireEvent.click(btn("Guardar cambios"));
    expect(await screen.findByText("Cambios guardados")).toBeTruthy();
    expect(saved("conteo-historial").map((h) => [h.id, h.total])).toEqual([[id, 4], ["1", 34]]);
    expect(document.body.textContent).not.toMatch(/\bGuardados|resúmenes guardados|Guardado hoy/);
    fireEvent.click(btn("Historial"));
    expect((await screen.findByRole("main", { name: "Historial" })).textContent).not.toMatch(/\bGuardados|resúmenes guardados|Guardado hoy/);
  });

  it("compartir desde la portada y desde un conteo del Historial: sale ese conteo, con su fecha y su nombre, y no se guarda nada", async () => {
    const at = (d) => new Date(Date.now() - d * 864e5).toISOString();
    const long = (iso) => new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "long", year: "numeric" });
    const [a, b] = [at(1), at(8)];
    store.set("conteo-historial", JSON.stringify([
      { id: "2", at: a, nick: "Yomer", synced: true, counts: addTo(counts, MANGO, 3), extras: [{ name: "Tazas", qty: 5 }], total: 37, zoneTotals: { fuera: 30, dentro: 7 } },
      { id: "1", at: b, synced: true, counts, extras: [], total: 34 }]));
    const writeText = vi.fn(async () => {});
    const had = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    try {
      render(<App />);
      await screen.findByLabelText("Portada");
      const before = [store.get("conteo-historial"), store.get("conteo-actual")];
      const waText = () => decodeURIComponent(within(screen.getByRole("dialog", { name: "Compartir" })).getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href").split("?text=")[1]);

      fireEvent.click(btn("Compartir este conteo"));
      expect(waText()).toContain(`*INVENTARIO POS* — ${long(a)}\nContado por: Yomer\nMostrador 30 · Depósito 7 máquinas\n`);
      expect(waText()).toContain("*Total máquinas: 37*\n\n*OTROS PRODUCTOS*\n• Tazas: 5");
      fireEvent.click(btn("Copiar"));
      expect(await screen.findByText("Copiado")).toBeTruthy();
      expect(writeText.mock.calls[0][0]).toContain("TOTAL MÁQUINAS: 37");
      fireEvent.click(btn("Cerrar"));

      fireEvent.click(btn("Historial"));
      fireEvent.click(btn(/: 34 máquinas$/));
      fireEvent.click(btn("Compartir este conteo"));
      expect(waText()).toContain(`— ${long(b)}\n`);
      expect(waText()).toContain("*Total máquinas: 34*");
      expect(waText()).toContain("• Lattissima Touch: De'Longhi 0");
      expect(waText()).not.toContain("Depósito");
      expect([store.get("conteo-historial"), store.get("conteo-actual")]).toEqual(before);
    } finally { if (had) Object.defineProperty(navigator, "clipboard", had); else delete navigator.clipboard; }
  });

  it("historial: qué cambió, el conteo en stock y en GESIMO, y borrar con dos toques", async () => {
    const day = (d) => new Date(Date.now() - d * 864e5).toISOString();
    store.set("conteo-historial", JSON.stringify([
      { id: "2", at: day(1), nick: "Yomer", synced: true, counts: addTo(counts, MANGO, 3), extras: [], total: 37 },
      { id: "1", at: day(8), nick: "Yomer", synced: true, counts, extras: [], total: 34 }]));
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Historial" }));
    const last = btn(/^Ayer, .*37 máquinas/);
    expect(last.textContent).toContain("Pop +3");
    fireEvent.click(last);
    expect(screen.getByRole("region", { name: "Pop" })).toBeTruthy();
    expect(screen.queryByText("CitiZ")).toBeNull();
    expect(screen.queryByRole("button", { name: "Corregir" })).toBeNull(); // solo el de hoy
    fireEvent.click(btn("Formato GESIMO"));
    expect(screen.getByText("CitiZ")).toBeTruthy();
    expect(screen.getByText("Lattissima Touch")).toBeTruthy();
    fireEvent.click(btn("Eliminar este conteo"));
    expect(saved("conteo-historial")).toHaveLength(2);
    fireEvent.click(btn("Confirmar: eliminar este conteo"));
    expect(await screen.findByRole("main", { name: "Historial" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /37 máquinas/ })).toBeNull();
    fireEvent.click(btn("Inicio"));
    // desde el total de la portada se vuelve a la portada, no a la lista
    fireEvent.click(btn(/^34 máquinas\. Última/));
    fireEvent.click(btn("Inicio"));
    expect(screen.getByLabelText("Portada")).toBeTruthy();
  });

  it("la vista GESIMO del conteo de hoy está en el historial, no en el resumen; desde ahí se puede corregir", async () => {
    await review();
    expect(screen.queryByRole("button", { name: "Formato GESIMO" })).toBeNull();
    fireEvent.click(btn("Registrar 3 máquinas"));
    await screen.findByText("Conteo registrado");
    fireEvent.click(btn("Historial"));
    fireEvent.click(btn(/^Hoy, .*3 máquinas/));
    fireEvent.click(btn("Formato GESIMO"));
    expect(screen.getByText("CitiZ")).toBeTruthy();
    fireEvent.click(btn("Corregir"));
    expect(screen.getByLabelText("Resumen")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Formato GESIMO" })).toBeNull();
  });

  it("un conteo nuevo igual al de la semana pasada no se borra ni se da por registrado", async () => {
    window.history.replaceState(null, "", "/?revisar=1");
    store.set("conteo-actual", JSON.stringify({ counts, extras: [], reviewed: {}, entry: "" }));
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Cerrar" }));
    expect(screen.getByText("Conteo sin registrar")).toBeTruthy();
    fireEvent.click(btn("Revisar"));
    fireEvent.click(btn("Registrar 34 máquinas"));
    expect(await screen.findByText("Conteo registrado")).toBeTruthy();
    expect(saved("conteo-historial").map((h) => h.total)).toEqual([34, 34]);
  });

  it("sin nombre, lo pide antes de registrar", async () => {
    store.delete("conteo-apodo"); store.delete("conteo-historial");
    await review();
    fireEvent.click(btn("Registrar 3 máquinas"));
    const ask = await screen.findByRole("dialog", { name: "¿Quién firma el conteo?" });
    fireEvent.click(ask.parentElement);
    expect(store.has("conteo-historial")).toBe(false);
    fireEvent.click(btn("Registrar 3 máquinas"));
    fireEvent.click(await screen.findByRole("button", { name: /Ahora no/ }));
    expect(await screen.findByText("Conteo registrado")).toBeTruthy();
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
    await review();
    fireEvent.click(btn("Registrar 3 máquinas"));
    await screen.findByText("Conteo registrado");
    fireEvent.click(btn("Contar"));
    expect(screen.getByRole("dialog", { name: "Ya hay un conteo de hoy" })).toBeTruthy();
  });

  /* Yomer, 26 dic: corrigió el conteo de hoy, salió sin registrar, tocó «Contar» y «Contar a mano» traía esas máquinas: lo que
     contara ahí cambiaba el conteo ya registrado. Con lo que haya en el contador se pregunta siempre */
  const total = () => allRows(saved("conteo-actual").counts).reduce((s, r) => s + r.n, 0);
  const leaveFix = async (times = 1) => { // registra 3, añade una (o quita las que diga) y sale sin registrar
    await review();
    fireEvent.click(btn("Registrar 3 máquinas"));
    await screen.findByText("Conteo registrado");
    fireEvent.click(btn(/^3 máquinas\. Última/));
    fireEvent.click(btn("Corregir"));
    for (let i = 0; i < Math.abs(times); i++) fireEvent.click(btn(times > 0 ? "Añadir una Pop · De'Longhi · Mango" : "Quitar una Pop · De'Longhi · Mango"));
    fireEvent.click(btn("Inicio"));
    fireEvent.click(btn("Contar"));
    return screen.getByRole("dialog", { name: "Cambios sin guardar" });
  };
  const byHand = async () => { // «Contar a mano» desde el escáner: la app se monta de nuevo en ?mano=1
    cleanup();
    window.history.replaceState(null, "", "/?mano=1");
    render(<App />);
    await screen.findByText(/revisados/);
  };

  it("«Contar» con cambios sin guardar: empezar de cero sin los cambios no toca el conteo registrado", async () => {
    const ask = await leaveFix();
    const before = saved("conteo-historial");
    fireEvent.click(within(ask).getByRole("button", { name: "Descartar los cambios y empezar de cero" }));
    await waitFor(() => expect(total()).toBe(0));
    expect(saved("conteo-actual").entry).toBe("");
    await byHand();
    expect(btn("Revisar").disabled).toBe(true);
    expect(saved("conteo-historial")).toEqual(before);
  });

  it("«Contar» con cambios sin guardar: se pueden guardar antes de empezar de cero, y el conteo nuevo va aparte", async () => {
    const ask = await leaveFix();
    const id = saved("conteo-historial")[0].id;
    fireEvent.click(within(ask).getByRole("button", { name: "Guardar los cambios y empezar de cero" }));
    await waitFor(() => expect(total()).toBe(0));
    expect(saved("conteo-historial").map((h) => [h.id, h.total])).toEqual([[id, 4], ["1", 34]]);
    // lo contado después es otro conteo
    cleanup();
    await review(2);
    fireEvent.click(btn("Registrar 2 máquinas"));
    await screen.findByText("Conteo registrado");
    expect(saved("conteo-historial").map((h) => h.total)).toEqual([2, 4, 34]);
  });

  it("«Contar» con cambios sin guardar: al seguir con ese conteo, la lista a mano dice cuál es", async () => {
    const ask = await leaveFix();
    fireEvent.click(within(ask).getByRole("button", { name: "Añadir más a ese conteo" }));
    expect(total()).toBe(4);
    await byHand();
    expect(screen.getByText(/^Corriges el conteo de hoy, \d/)).toBeTruthy();
  });

  it("corregir hasta 0 y salir también pregunta: si no, lo contado a mano pisaría el conteo registrado", async () => {
    await leaveFix(-3);
    expect(saved("conteo-historial")[0].total).toBe(3);
  });

  it("«Contar» con un conteo a medias de otro día pregunta, con su fecha, antes de sumar encima", async () => {
    store.set("conteo-actual", JSON.stringify({ counts: addTo(buildCounts(), MANGO, 5), extras: [], reviewed: {}, entry: "1", savedAt: weekAgo() }));
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Contar" }));
    const ask = screen.getByRole("dialog", { name: "Conteo sin registrar" });
    expect(ask.textContent).toContain(`5 máquinas, ${whenLabel(weekAgo()).split(",")[0]}`);
    fireEvent.click(within(ask).getByRole("button", { name: "Descartarlo y empezar de cero" }));
    await waitFor(() => expect(total()).toBe(0));
    expect(saved("conteo-historial").map((h) => h.total)).toEqual([34]);
  });

  it("«Contar» sin nada en el contador no pregunta", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Contar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  const confirmDrop = () => fireEvent.click(within(screen.getByRole("dialog", { name: /^Descartar/ })).getByRole("button", { name: "Descartar" }));

  it("el aviso de «Conteo registrado» se va solo, y también al ir al Historial; WhatsApp sigue en el total", async () => {
    await review();
    fireEvent.click(btn("Registrar 3 máquinas"));
    await screen.findByText("Conteo registrado");
    fireEvent.click(btn("Historial"));
    fireEvent.click(await screen.findByRole("button", { name: "Inicio" }));
    expect(screen.queryByText("Conteo registrado")).toBeNull();
    // otra vez, sin tocar nada
    fireEvent.click(btn(/^3 máquinas\. Última/));
    fireEvent.click(btn("Corregir")); fireEvent.click(btn("Añadir una Pop · De'Longhi · Mango"));
    fireEvent.click(btn("Guardar cambios"));
    await screen.findByText("Cambios guardados");
    await waitFor(() => expect(screen.queryByText("Cambios guardados")).toBeNull(), { timeout: 8000 });
    fireEvent.click(btn(/^4 máquinas\. Última/));
    expect(screen.getByRole("link", { name: /WhatsApp/ })).toBeTruthy();
  }, 15000);

  it("el aviso pendiente se descarta desde la portada: cajas del escáner y cambios sobre el conteo de hoy", async () => {
    store.set("scan-demo-conteo", JSON.stringify({ "vertuo/Pop/delonghi/Mango": 43 }));
    await review();
    fireEvent.click(btn("Registrar 3 máquinas"));
    await screen.findByText("Conteo registrado");
    fireEvent.click(btn("Cerrar aviso"));
    expect(btn("Seguir escaneando")).toBeTruthy();
    fireEvent.click(btn("Descartar"));
    confirmDrop();
    await waitFor(() => expect(saved("scan-demo-conteo")).toEqual({}));
    fireEvent.click(btn(/^3 máquinas\. Última/));
    fireEvent.click(btn("Corregir")); fireEvent.click(btn("Añadir una Pop · De'Longhi · Mango")); fireEvent.click(btn("Inicio"));
    fireEvent.click(btn("Descartar"));
    expect(screen.getByRole("dialog", { name: "Descartar los cambios" }).textContent).toContain("vuelve a 3 máquinas");
    confirmDrop();
    await waitFor(() => expect(screen.queryByText("Cambios sin guardar")).toBeNull());
    expect(saved("conteo-actual").counts.vertuo.Pop.delonghi.Mango).toBe(3);
    fireEvent.click(btn("Deshacer"));
    expect(await screen.findByText("Cambios sin guardar")).toBeTruthy();
  });

  const menu = async () => { fireEvent.click(await screen.findByRole("button", { name: "Ajustes" })); return within(screen.getByRole("dialog", { name: "Más opciones" })); };

  it("Ajustes: sin forma de contar, revisión ni Historial; a mano es siempre modelo a modelo", async () => {
    render(<App />);
    const m = await menu();
    expect(m.getByRole("switch", { name: /Separar mostrador/ })).toBeTruthy();
    expect(m.getByRole("button", { name: /Tu nombre/ })).toBeTruthy();
    for (const gone of [/Forma de contar/, /Revisión/, /Historial/, /Reiniciar/, /Descartar/, /Ocultar/]) expect(m.queryByText(gone)).toBeNull();
    expect(m.queryByRole("radiogroup")).toBeNull();
  });

  it("Ayuda: se abre desde Ajustes, el vídeo no se carga hasta tocarlo y al cerrar vuelve a Ajustes", async () => {
    render(<App />);
    // las zonas se apagan justo después de cargar: sin esperarlo, la Ayuda aún las nombra y ese guardado cae en la prueba siguiente
    await waitFor(() => expect(saved("conteo-ajustes").zones).toBe(false));
    fireEvent.click((await menu()).getByRole("button", { name: /^Ayuda/ }));
    const h = within(screen.getByRole("dialog", { name: "Ayuda" }));
    expect(h.getByRole("list", { name: "Cómo se cuenta" }).children).toHaveLength(4);
    expect(h.queryByText(/Mostrador o Depósito/)).toBeNull();
    fireEvent.click(h.getByRole("button", { name: "Una caja no se lee" }));
    expect(h.getByText(/añádela a mano/)).toBeTruthy();
    expect(document.querySelector("video")).toBeNull();
    fireEvent.click(h.getByRole("button", { name: /Míralo en vídeo/ }));
    fireEvent.error(h.getByLabelText("Vídeo: cómo se cuenta"));
    expect(h.getByRole("alert").textContent).toMatch(/No se pudo cargar/);
    fireEvent.click(h.getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog", { name: "Ayuda" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Más opciones" })).toBeTruthy();
  });

  it("no hay modelos ocultos, tampoco los que se ocultaron antes: a mano, al buscar, en GESIMO y en WhatsApp", async () => {
    const ALL = CATEGORIES.flatMap((c) => c.models.map((m) => m.name));
    const prefs = { zones: false, hidden: { "original/Pixie": true, "vertuo/Next": true } };
    store.set("conteo-ajustes", JSON.stringify(prefs));
    window.history.replaceState(null, "", "/?mano=1");
    const { unmount } = render(<App />);
    await screen.findByRole("button", { name: /^Pixie: 0 máquinas/ });
    expect(screen.getAllByRole("button", { name: /: 0 máquinas.*Contar$/ })).toHaveLength(ALL.length);
    unmount();
    window.history.replaceState(null, "", "/");
    await review();
    fireEvent.click(btn("Registrar 3 máquinas"));
    const wa = decodeURIComponent((await screen.findByRole("link", { name: "Enviar por WhatsApp" })).getAttribute("href").split("?text=")[1]);
    for (const name of ALL) expect(wa).toContain(name);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "lattissima touch" } });
    expect(screen.getByRole("region", { name: "Lattissima Touch · De'Longhi" })).toBeTruthy();
    fireEvent.click(btn("Formato GESIMO"));
    for (const name of ALL) expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    expect(saved("conteo-ajustes").hidden).toEqual(prefs.hidden);
  });

  it("«Contar a mano» sale modelo a modelo aunque se hubiera elegido la lista, sin cambiar esa elección", async () => {
    store.set("conteo-ajustes", JSON.stringify({ zones: false, hidden: {}, view: "lista" }));
    window.history.replaceState(null, "", "/?mano=1");
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: /^Pixie: 0 máquinas.*Contar$/ }));
    expect(screen.getByRole("dialog", { name: "Pixie" })).toBeTruthy();
    expect(saved("conteo-ajustes").view).toBe("lista");
  });

  it("descartar lo escaneado sin registrar no toca el Historial y se puede deshacer", async () => {
    const boxes = { "vertuo/Pop/delonghi/Mango": 43 };
    store.set("scan-demo-conteo", JSON.stringify(boxes));
    render(<App />);
    await screen.findByText("Conteo sin registrar");
    fireEvent.click((await menu()).getByRole("button", { name: "Descartar conteo sin registrar" }));
    confirmDrop();
    await waitFor(() => expect(screen.queryByText("Conteo sin registrar")).toBeNull());
    expect(saved("scan-demo-conteo")).toEqual({});
    expect(saved("conteo-historial")).toHaveLength(1);
    fireEvent.click(btn("Deshacer"));
    expect(await screen.findByText("Conteo sin registrar")).toBeTruthy();
    expect(saved("scan-demo-conteo")).toEqual(boxes);
  });

  it("descartar lo contado en el contador deja la portada con el último registrado", async () => {
    store.set("conteo-actual", JSON.stringify({ counts: addTo(buildCounts(), MANGO, 5), extras: [], reviewed: {}, entry: "" }));
    render(<App />);
    await screen.findByText("5 máquinas", { exact: false });
    fireEvent.click((await menu()).getByRole("button", { name: "Descartar conteo sin registrar" }));
    confirmDrop();
    await waitFor(() => expect(saved("conteo-actual").counts.vertuo.Pop.delonghi.Mango).toBe(0));
    expect(btn(/^34 máquinas\. Última actualización/)).toBeTruthy();
    expect(saved("conteo-historial")).toHaveLength(1);
    fireEvent.click(btn("Deshacer"));
    await waitFor(() => expect(saved("conteo-actual").counts.vertuo.Pop.delonghi.Mango).toBe(5));
  });

  const back = async () => { await new Promise((r) => setTimeout(r, 0)); window.history.back(); };
  const main = (name) => screen.findByRole("main", { name });

  it("atrás: conteo → Historial → portada, y desde el total directo a la portada", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Historial" }));
    fireEvent.click(btn(/34 máquinas/));
    await main("Conteo registrado");
    await back(); await main("Historial");
    await back(); await main("Portada");
    fireEvent.click(btn(/^34 máquinas\. Última/));
    await main("Conteo registrado");
    await back(); await main("Portada");
  });

  it("volver con el botón quita también la entrada: el siguiente atrás no repite pantalla", async () => {
    render(<App />);
    await main("Portada");
    const st = () => window.history.state.st.d;
    fireEvent.click(btn("Historial"));
    fireEvent.click(btn(/34 máquinas/));
    await waitFor(() => expect(st()).toBe(2));
    fireEvent.click(btn("Historial"));
    await waitFor(() => expect(st()).toBe(1));
    fireEvent.click(btn("Inicio"));
    await waitFor(() => expect(st()).toBe(0));
  });

  it("atrás cierra primero la hoja, y en la búsqueda vuelve a lo que se había buscado", async () => {
    render(<App />);
    await menu();
    expect(screen.getByRole("dialog", { name: "Más opciones" })).toBeTruthy();
    await back(); await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const box = screen.getByLabelText("Busca un modelo o un color");
    fireEvent.change(box, { target: { value: "pop" } });
    fireEvent.click(btn("Pop · De'Longhi · Mango: 16"));
    expect(screen.getByRole("dialog", { name: "Pop" })).toBeTruthy();
    await back(); await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(box.value).toBe("pop");
    await back(); await waitFor(() => expect(box.value).toBe(""));
    await main("Portada");
  });

  it("tocar una máquina abre su ficha en una hoja sobre la portada; otro color cambia la ficha y se cierra de una vez", async () => {
    render(<App />);
    await main("Portada");
    const box = screen.getByLabelText("Busca un modelo o un color"), list = btn("Vertuo Up · Nespresso · BLK: 4");
    const sheet = () => screen.queryByRole("dialog", { name: "Pop" });
    fireEvent.click(btn("Pop · De'Longhi · Mango: 16"));
    expect(within(sheet()).getByRole("region", { name: "Pop · De'Longhi · Mango" })).toBeTruthy();
    expect([box.value, list.isConnected]).toEqual(["", true]); // el inicio sigue detrás, tal cual
    fireEvent.click(within(sheet()).getByRole("button", { name: "Pop · Krups · Roja: 8" }));
    expect(within(sheet()).getByRole("region", { name: "Pop · Krups · Roja" })).toBeTruthy();
    fireEvent.click(within(sheet()).getByRole("button", { name: "Cerrar" }));
    expect(sheet()).toBeNull();
    await waitFor(() => expect(window.history.state.st.d).toBe(0));
    fireEvent.click(btn("Pop · Krups · Roja: 8"));
    fireEvent.click(sheet().parentElement); // tocar fuera
    expect(sheet()).toBeNull();
    expect(list.isConnected).toBe(true);
  });

  it("atrás desde el resumen no pierde lo contado sin registrar", async () => {
    store.set("conteo-actual", JSON.stringify({ counts: addTo(buildCounts(), MANGO, 5), extras: [], reviewed: {}, entry: "" }));
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Revisar" }));
    fireEvent.click(btn("Corregir")); fireEvent.click(btn("Añadir una Pop · De'Longhi · Mango"));
    await back(); await main("Portada");
    expect(screen.getByText("Conteo sin registrar")).toBeTruthy();
    expect(saved("conteo-actual").counts.vertuo.Pop.delonghi.Mango).toBe(6);
    expect(saved("conteo-historial")).toHaveLength(1);
  });

  it("la marca para volver al escáner solo está mientras se ve el resumen sin registrar", async () => {
    await review();
    await waitFor(() => expect(sessionStorage.getItem("st-vuelta")).toBe("1"));
    fireEvent.click(btn("Registrar 3 máquinas"));
    await screen.findByText("Conteo registrado");
    expect(sessionStorage.getItem("st-vuelta")).toBeNull();
  });

  it("quien cuenta en Depósito conserva las zonas, su conteo y los modelos ocultos al estrenar el flujo", async () => {
    const zones = { fuera: { counts: addTo(buildCounts(), MANGO, 16), extras: [] }, dentro: { counts: addTo(buildCounts(), MANGO, 63), extras: [] } };
    const entry = { id: "1", at: new Date().toISOString(), nick: "Yomer", synced: true, counts: addTo(buildCounts(), MANGO, 79), extras: [], total: 79, zones, zoneTotals: { fuera: 16, dentro: 63 } };
    store.set("conteo-historial", JSON.stringify([entry]));
    store.set("conteo-ajustes", JSON.stringify({ zones: true, hidden: { "original/CitiZ": true } }));
    const live = JSON.stringify({ ...zones.dentro, reviewed: {}, zone: "dentro", other: { ...zones.fuera, reviewed: {} }, entry: "1" });
    store.set("conteo-actual", live);
    render(<App />);
    await screen.findByLabelText("Portada");
    await waitFor(() => expect(store.get("conteo-flujo")).toBe("escaner"));
    expect(saved("conteo-ajustes")).toEqual({ zones: true, hidden: { "original/CitiZ": true } });
    expect(store.get("conteo-actual")).toBe(live);
    fireEvent.click(btn(/^79 máquinas/));
    expect(screen.getByText("Registrado")).toBeTruthy();
    expect(document.body.textContent).toContain("Mostrador 16 · Depósito 63");
    expect(decodeURIComponent(screen.getByRole("link", { name: /WhatsApp/ }).getAttribute("href"))).toContain("Mostrador 16 · Depósito 63");
  });

  it("el contador se abre en la zona escaneada sin perder la otra", () => {
    const a = { counts: addTo(buildCounts(), MANGO, 2), extras: [], reviewed: {} }, b = { counts: addTo(buildCounts(), MANGO, 3), extras: [], reviewed: {} };
    expect(openZone({ ...a, zone: "fuera", other: b, entry: "" }, "dentro")).toEqual({ ...b, zone: "dentro", other: a, entry: "" });
    const same = { ...a, zone: "fuera", other: null };
    expect(openZone(same, "fuera")).toBe(same);
    expect(openZone(same, "dentro")).toEqual({ counts: buildCounts(), extras: [], reviewed: {}, zone: "dentro", other: a });
  });

  /* la primera vez que lo abre quien contó con la app de antes (Leti y Nerea, 19 dic): sin `entry` y con la clave de pantalla vacía */
  const before = (current, over = {}) => {
    localStorage.clear();
    const e = { id: "1", at: weekAgo(), nick: "Nerea", synced: true, counts, extras: [], total: 34, zones: { fuera: { counts, extras: [] }, dentro: { counts: buildCounts(), extras: [] } }, zoneTotals: { fuera: 34, dentro: 0 }, ...over };
    store.set("conteo-apodo", "Nerea");
    store.set("conteo-historial", JSON.stringify([e]));
    store.set("conteo-actual", JSON.stringify({ extras: [], reviewed: {}, savedAt: weekAgo(), ...current }));
    return e;
  };
  const EMPTY_ZONE = { counts: buildCounts(), extras: [], reviewed: {} };

  it.each([["nunca abrió Depósito", {}], ["entró en Depósito y volvió", { zone: "fuera", other: EMPTY_ZONE }], ["se quedó en Depósito", { counts: EMPTY_ZONE.counts, zone: "dentro", other: { counts, extras: [], reviewed: {} } }]])(
    "conteo de otro día ya guardado (%s): sale en la portada y no vuelve como «sin registrar»", async (_, current) => {
      const e = before({ counts, ...current });
      render(<App />);
      await screen.findByLabelText("Portada");
      await waitFor(() => expect(store.get("conteo-flujo")).toBe("escaner"));
      await waitFor(() => expect(allRows(saved("conteo-actual").counts).every((r) => r.n === 0)).toBe(true));
      expect(btn(/^34 máquinas\. Última actualización/)).toBeTruthy();
      expect(screen.queryByText("Conteo sin registrar")).toBeNull();
      expect(saved("conteo-historial")[0]).toMatchObject({ id: e.id, nick: "Nerea", counts, total: 34 });
      expect(saved("conteo-ajustes").zones).toBe(false);
      expect(store.get("conteo-apodo")).toBe("Nerea");
    });

  it("un conteo a medias de la app de antes sale para revisarlo, sin perder nada", async () => {
    const half = addTo(buildCounts(), MANGO, 5);
    before({ counts: half, zone: "fuera", other: EMPTY_ZONE });
    render(<App />);
    await screen.findByText("Conteo sin registrar");
    await waitFor(() => expect(saved("conteo-ajustes").zones).toBe(false));
    expect(saved("conteo-actual").counts).toEqual(half);
    fireEvent.click(btn("Revisar"));
    expect(btn("Registrar 5 máquinas")).toBeTruthy();
  });

  it("quien volvió a la pantalla anterior no ve nada nuevo ni pierde las zonas", async () => {
    localStorage.setItem("scan-demo-pantalla", "antigua");
    render(<App />);
    await screen.findByText("Resumen");
    expect(screen.queryByLabelText("Portada")).toBeNull();
    expect(screen.getByRole("group", { name: "Zona que estás contando" })).toBeTruthy();
    expect(store.has("conteo-flujo")).toBe(false);
    expect(window.history.state).toBeNull();
  });
});

it("«Añadir a mano»: modelo, marca, color y cuántas", () => {
  const onAdd = vi.fn();
  render(<AddSheet onClose={() => {}} onAdd={onAdd} />);
  fireEvent.click(btn("Pop")); fireEvent.click(btn("De'Longhi")); fireEvent.click(btn("Mango")); fireEvent.click(btn("Una más"));
  fireEvent.click(btn("Añadir 2"));
  expect(onAdd).toHaveBeenCalledWith(MANGO, 2);
});

it("añadir 3 a mano en el resumen lleva a su fila y la marca con «+3»", () => {
  const seen = [];
  Element.prototype.scrollIntoView = function () { seen.push(this.textContent); };
  const Screen = () => {
    const [c, setC] = useState(counts);
    return <Registered counts={c} extras={[]} hidden={{}} total={34} wa={{}} onChange={(t, n) => setC((p) => addTo(p, t, n))} />;
  };
  render(<Screen />);
  fireEvent.click(btn("Añadir"));
  const sheet = within(screen.getByRole("dialog", { name: "Añadir a mano" }));
  fireEvent.click(sheet.getByText("Pixie")); fireEvent.click(sheet.getByText("Krups"));
  fireEvent.click(sheet.getByLabelText("Una más")); fireEvent.click(sheet.getByLabelText("Una más"));
  fireEvent.click(sheet.getByText("Añadir 3"));
  const row = screen.getByText("+3").parentElement;
  expect(row.className).toContain("row-hit");
  expect(row.textContent).toBe("PixieKrups+39");
  expect(seen).toEqual(["PixieKrups+39"]);
  delete Element.prototype.scrollIntoView;
});
