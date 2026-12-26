// La app entera en un navegador simulado: lo que hace quien cuenta un sábado.
// Es la app de antes del flujo nuevo: se conserva como vuelta atrás (FOR_ALL en demo/pantallaNueva.tsx).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import App, { CATEGORIES } from "../InventarioNespresso";
import { store } from "./setup";

// sábado 28 nov 2026, 10:00 (hora local); el conteo anterior es del sábado 21
const NOW = new Date(2026, 10, 28, 10, 0);
const LAST_WEEK = new Date(2026, 10, 21, 10, 0).toISOString();
const freezeClock = () => vi.useFakeTimers({ now: NOW, toFake: ["Date"] });

beforeEach(() => localStorage.setItem("scan-demo-pantalla", "antigua"));
afterEach(() => localStorage.clear());

const start = async () => {
  render(<App />);
  await screen.findByRole("button", { name: "Sumar 1 a Pop · Krups Blanca" });
};
const btn = (name: string | RegExp) => screen.getByRole("button", { name });
const plus = (label: string, times = 1) => { for (let i = 0; i < times; i++) fireEvent.click(btn(`Sumar ${label}`)); };
const minus = (label: string) => fireEvent.click(btn(`Restar 1 a ${label}`));
const shown = (label: string) => Number(btn(`Escribir cantidad de ${label}`).textContent);
const saved = (key: string) => (store.has(key) ? JSON.parse(store.get(key)!) : null);
const openSummary = async () => {
  fireEvent.click(screen.getByText("Resumen").closest("button")!);
  return screen.findByRole("dialog", { name: "Resumen" });
};
const whatsAppText = async () => {
  const sheet = await openSummary();
  const href = within(sheet).getByRole("link", { name: "WhatsApp" }).getAttribute("href")!;
  return decodeURIComponent(href.split("?text=")[1]);
};

/* un conteo guardado en el historial, como lo deja la app */
const entry = (id: string, at: string, counts: any, nick = "Carlos") => ({
  id, at, nick, synced: false, counts, extras: [], total: 0, cats: {}, extrasTotal: 0,
});
const seed = ({ current, history, nick }: { current?: any; history?: any[]; nick?: string }) => {
  if (current) store.set("conteo-actual", JSON.stringify({ counts: current, extras: [], reviewed: {} }));
  if (history) store.set("conteo-historial", JSON.stringify(history));
  if (nick) store.set("conteo-apodo", nick);
};

describe("contar", () => {
  test("+ y − cambian el número y el total del modelo", async () => {
    await start();
    plus("Pop · Krups Blanca", 3);
    plus("Pop · De'Longhi Mango");
    minus("Pop · Krups Blanca");
    expect(shown("Pop · Krups Blanca")).toBe(2);
    expect(shown("Pop · De'Longhi Mango")).toBe(1);
    expect(btn(/^Pop: 3 máquinas/)).toBeTruthy();
    expect(btn(/^Next: 0 máquinas/)).toBeTruthy();
  });

  describe("«+5» al sumar seguido", () => {
    const POP = "Pop · De'Longhi Negra";
    const five = (label: string) => screen.queryByRole("button", { name: `Sumar 5 a ${label}` });
    const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

    test("sale al tercer toque seguido y 13 son 5 toques", async () => {
      freezeClock();
      await start();
      plus(POP); wait(300); plus(POP);
      expect(five(POP)).toBeNull();
      wait(300); plus(POP);
      fireEvent.click(five(POP)!);
      fireEvent.click(five(POP)!);
      expect(shown(POP)).toBe(13);
      fireEvent.click(btn(/Deshacer/)); // deshace solo el último +5
      expect(shown(POP)).toBe(8);
    });

    test("no sale con toques espaciados, y se va al tocar otra fila", async () => {
      freezeClock();
      await start();
      for (let i = 0; i < 5; i++) { plus(POP); wait(1500); }
      expect(five(POP)).toBeNull();
      plus(POP, 3);
      expect(five(POP)).toBeTruthy();
      plus("Pixie · Krups");
      expect(five(POP)).toBeNull();
      expect(five("Pixie · Krups")).toBeNull();
    });

    test("tocando la fila también sale, salvo si el «−» fuera a quedar bajo el dedo", async () => {
      freezeClock();
      await start();
      const row = btn(`Sumar 1 a ${POP}`);
      row.getBoundingClientRect = () => ({ right: 200 }) as DOMRect;
      for (let i = 0; i < 4; i++) fireEvent.click(row, { clientX: 180 });
      expect(five(POP)).toBeNull();
      fireEvent.click(row, { clientX: 90 });
      expect(five(POP)).toBeTruthy();
      expect(shown(POP)).toBe(5);
    });
  });

  test("no baja de 0", async () => {
    await start();
    expect(btn("Restar 1 a Pixie · Krups")).toHaveProperty("disabled", true);
    minus("Pixie · Krups");
    expect(shown("Pixie · Krups")).toBe(0);
  });

  test("tocar el número permite escribir la cantidad", async () => {
    await start();
    fireEvent.click(btn("Escribir cantidad de Next · Krups Roja"));
    const input = screen.getByRole("textbox", { name: "Cantidad de Next · Krups Roja" });
    fireEvent.change(input, { target: { value: "12" } });
    fireEvent.blur(input);
    expect(shown("Next · Krups Roja")).toBe(12);
    expect(btn(/^Next: 12 máquinas/)).toBeTruthy();
  });

  test("el conteo se guarda en el teléfono y sigue ahí al volver a abrir", async () => {
    const first = render(<App />);
    await screen.findByRole("button", { name: "Sumar 1 a Pop · Krups Blanca" });
    plus("Inissia · De'Longhi Crema", 2);
    await waitFor(() => expect(saved("conteo-actual").counts.original.Inissia.delonghi.Crema).toBe(2));
    first.unmount();
    await start();
    expect(shown("Inissia · De'Longhi Crema")).toBe(2);
  });
});

describe("resumen de WhatsApp", () => {
  test("lleva todos los modelos en el orden de GESIMO, con todos los ceros", async () => {
    freezeClock();
    await start();
    plus("Essenza Mini · Krups Blanca", 2);
    plus("Pixie · De'Longhi");
    plus("Pop · Krups Mint", 3);
    plus("Vertuo Up · Nespresso BLK");
    expect(await whatsAppText()).toBe([
      "*INVENTARIO POS* — 28 de noviembre de 2026",
      "",
      "*ORIGINAL* (3 máquinas)",
      "• *Essenza Mini* (2)",
      "   Krups: Blanca 2 · Negra 0 · Gris 0",
      "   De'Longhi: Negra 0 · Lima 0 · Roja 0",
      "• *Inissia* (0)",
      "   Krups: Blanca 0 · Roja 0",
      "   De'Longhi: Crema 0 · Negra 0",
      "• Pixie: Krups 0 · De'Longhi 1",
      "• CitiZ: Krups 0 · De'Longhi 0",
      "• Lattissima Touch: De'Longhi 0",
      "• Lattissima One: De'Longhi 0",
      "",
      "*VERTUO* (4 máquinas)",
      "• *Pop* (3)",
      "   Krups: Blanca 0 · Roja 0 · Mint 3",
      "   De'Longhi: Negra 0 · Azul 0 · Mango 0",
      "• *Next* (0)",
      "   Krups: Roja 0 · Premium Negro 0 · Gris claro 0 · Negro mate 0",
      "   De'Longhi: Gris oscuro 0 · Blanca 0 · Negro mate 0 · Premium Marrón 0",
      "• *Plus* (0)",
      "   Krups: Blanca 0 · Negra 0",
      "   De'Longhi: Roja 0 · Negra 0",
      "• *Lattissima* (0)",
      "   De'Longhi: Blanca 0 · Negra 0",
      "• *Bundle Pop + Travel Mug* (0)",
      "   Nespresso: Blanca 0 · Negra 0",
      "• *Vertuo Up* (1)",
      "   Nespresso: BLK 1 · Blue 0 · White 0 · Gris 0",
      "",
      "*Total máquinas: 7*",
    ].join("\n"));
  });

  test("con nombre lleva «Contado por» y los otros productos al final", async () => {
    seed({ nick: "Carlos" });
    store.set("conteo-actual", JSON.stringify({ counts: {}, extras: [{ name: "Aeroccino", qty: 2 }, { name: "Descalcificador", qty: 0 }], reviewed: {} }));
    await start();
    const text = await whatsAppText();
    expect(text.split("\n")[1]).toBe("Contado por: Carlos");
    expect(text.endsWith("*Total máquinas: 0*\n\n*OTROS PRODUCTOS*\n• Aeroccino: 2\n• Descalcificador: 0")).toBe(true);
  });
});

describe("revisión", () => {
  test("el resumen se abre a la primera y avisa de lo que falta por revisar", async () => {
    await start();
    const sheet = await openSummary();
    fireEvent.click(within(sheet).getByRole("button", { name: /^Faltan \d+ por revisar Ver cuáles/ }));
    expect(screen.queryByRole("dialog", { name: "Resumen" })).toBeNull();
    const review = await screen.findByRole("dialog", { name: "Revisión de modelos" });
    expect(within(review).getByRole("button", { name: "Ir a contar Pop" })).toBeTruthy();
  });

  test("con todo revisado no hay aviso", async () => {
    const reviewed = Object.fromEntries(CATEGORIES.flatMap((c: any) => c.models.map((m: any) => [`${c.id}/${m.name}`, true])));
    store.set("conteo-actual", JSON.stringify({ counts: {}, extras: [], reviewed }));
    render(<App />);
    await screen.findByText(/revisados$/);
    await waitFor(() => expect(document.body.textContent).toMatch(/(\d+)\/\1 revisados/));
    expect(within(await openSummary()).queryByText(/Ver cuál/)).toBeNull();
  });
});

describe("historial", () => {
  test("Guardar pide el nombre la primera vez y guarda el conteo", async () => {
    await start();
    plus("Next · Krups Gris claro", 2);
    const sheet = await openSummary();
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    const ask = await screen.findByRole("dialog", { name: "¿Quién firma el conteo?" });
    fireEvent.change(within(ask).getByRole("textbox"), { target: { value: "Carlos" } });
    fireEvent.click(within(ask).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(saved("conteo-historial")).toHaveLength(1));
    const [h] = saved("conteo-historial");
    expect(h).toMatchObject({ nick: "Carlos", total: 2, cats: { original: 0, vertuo: 2 } });
    expect(h.counts.vertuo.Next.krups["Gris claro"]).toBe(2);
    expect(store.get("conteo-apodo")).toBe("Carlos");
    // guardar no borra lo contado
    expect(shown("Next · Krups Gris claro")).toBe(2);
  });

  test("guardar dos veces lo mismo no duplica el conteo", async () => {
    seed({ nick: "Carlos" });
    await start();
    plus("Next · Krups Gris claro");
    const sheet = await openSummary();
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    await waitFor(() => expect(saved("conteo-historial")).toHaveLength(1));
    // un segundo toque seguido no duplica ni saca del resumen
    fireEvent.click(await within(sheet).findByRole("button", { name: /Conteo guardado/ }));
    await new Promise((r) => setTimeout(r, 20));
    expect(saved("conteo-historial")).toHaveLength(1);
    expect(screen.getByRole("dialog", { name: "Resumen" })).toBeTruthy();
  });

  test("«Conteo guardado» se queda hasta que cambia el conteo, y «Guardados» da un pulso al cerrar", async () => {
    seed({ nick: "Carlos" });
    await start();
    plus("Next · Krups Gris claro");
    let sheet = await openSummary();
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    await within(sheet).findByRole("button", { name: /Conteo guardado/ });
    expect(within(sheet).queryByRole("button", { name: "Guardar conteo" })).toBeNull();
    expect(within(sheet).queryByText(/por revisar/)).toBeNull();
    fireEvent.click(within(sheet).getByRole("button", { name: "Cerrar" }));
    expect(btn("Resúmenes guardados").className).toContain("saved-pulse");
    sheet = await openSummary();
    expect(within(sheet).getByRole("button", { name: /Conteo guardado/ })).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Cerrar" }));
    plus("Next · Krups Gris claro");
    expect(within(await openSummary()).getByRole("button", { name: "Guardar conteo" })).toBeTruthy();
  });

  test("un conteo igual al del sábado pasado se guarda hoy, se confirma y no avisa de lo que falta", async () => {
    freezeClock();
    const counts = { vertuo: { Pop: { krups: { Blanca: 1 } } } };
    const reviewed = Object.fromEntries(CATEGORIES.flatMap((c: any) => c.models.map((m: any) => [`${c.id}/${m.name}`, m.name !== "Pop"])));
    store.set("conteo-actual", JSON.stringify({ counts: { vertuo: { Pop: { krups: { Blanca: 2 } } } }, extras: [], reviewed }));
    store.set("conteo-historial", JSON.stringify([entry("1", LAST_WEEK, counts)]));
    store.set("conteo-apodo", "Carlos");
    await start();
    fireEvent.click(btn("Restar 1 a Pop · Krups Blanca"));
    fireEvent.click(screen.getByRole("checkbox", { name: /^Marcar Pop como revisado/ }));
    const sheet = await openSummary();
    expect(within(sheet).queryByText(/por revisar/)).toBeNull();
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    expect(await within(sheet).findByRole("button", { name: /Conteo guardado/ })).toBeTruthy();
    expect(within(sheet).queryByText(/por revisar/)).toBeNull();
    expect(saved("conteo-historial")).toHaveLength(2);
  });

  test("cambiar algo tras guardar avisa, y «Guardar» en la cabecera actualiza el conteo de hoy", async () => {
    freezeClock();
    seed({ nick: "Carlos" });
    await start();
    plus("Next · Krups Gris claro");
    expect(screen.queryByText(/Guardado hoy/)).toBeNull(); // contar no es guardar
    expect(screen.queryByRole("button", { name: /Cambios sin guardar/ })).toBeNull();
    const sheet = await openSummary();
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    await within(sheet).findByRole("button", { name: /Conteo guardado/ });
    fireEvent.click(within(sheet).getByRole("button", { name: "Cerrar" }));
    expect(screen.getByText("Guardado hoy, 10:00")).toBeTruthy();
    // una hora después corrige
    vi.setSystemTime(new Date(NOW.getTime() + 60 * 60 * 1000));
    plus("Next · Krups Gris claro");
    expect(screen.queryByText(/Guardado hoy/)).toBeNull();
    const id = saved("conteo-historial")[0].id;
    fireEvent.click(btn("Cambios sin guardar. Guardar"));
    expect(await screen.findByText("Guardado hoy, 11:00")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Cambios sin guardar/ })).toBeNull();
    await waitFor(() => expect(saved("conteo-historial")[0].total).toBe(2));
    expect(saved("conteo-historial")).toHaveLength(1);
    expect(saved("conteo-historial")[0].id).toBe(id);
  });

  test("tras reiniciar no avisa, y el conteo nuevo no pisa el que ya se guardó hoy", async () => {
    seed({ nick: "Carlos" });
    await start();
    plus("Next · Krups Gris claro", 2);
    const sheet = await openSummary();
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    await within(sheet).findByRole("button", { name: /Conteo guardado/ });
    fireEvent.click(within(sheet).getByRole("button", { name: "Cerrar" }));
    fireEvent.click(btn(/^Ajustes/));
    fireEvent.click(await screen.findByText(/^Reiniciar/));
    const dlg = await screen.findByRole("dialog", { name: /einiciar/ });
    fireEvent.click(within(dlg).getByRole("button", { name: /einiciar|Empezar|cero/ }));
    await waitFor(() => expect(shown("Next · Krups Gris claro")).toBe(0));
    expect(screen.queryByRole("button", { name: /Cambios sin guardar/ })).toBeNull();
    plus("Next · Krups Gris claro");
    expect(screen.queryByRole("button", { name: /Cambios sin guardar/ })).toBeNull();
    fireEvent.click(within(await openSummary()).getByRole("button", { name: "Guardar conteo" }));
    await waitFor(() => expect(saved("conteo-historial")).toHaveLength(2));
    expect(saved("conteo-historial").map((h: any) => h.total)).toEqual([1, 2]);
  });

  test("tras guardar, el resumen enlaza al conteo en Resúmenes guardados", async () => {
    seed({ nick: "Carlos" });
    await start();
    plus("Next · Krups Gris claro");
    const sheet = await openSummary();
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    const done = await within(sheet).findByRole("button", { name: /Conteo guardado.*Ver guardados/ });
    await new Promise((r) => setTimeout(r, 850)); // los toques seguidos al guardar se ignoran
    fireEvent.click(done);
    expect(await screen.findByRole("dialog", { name: "Conteo guardado" })).toBeTruthy();
  });

  test("la pantalla principal lleva a Resúmenes guardados cuando hay alguno", async () => {
    seed({ nick: "Carlos", history: [entry("1", LAST_WEEK, { vertuo: { Pop: { krups: { Blanca: 1 } } } })] });
    await start();
    fireEvent.click(btn("Resúmenes guardados"));
    expect(await screen.findByRole("dialog", { name: "Resúmenes guardados" })).toBeTruthy();
  });

  test("sin resúmenes guardados no aparece el botón", async () => {
    await start();
    expect(screen.queryByRole("button", { name: "Resúmenes guardados" })).toBeNull();
  });

  test("eliminar pide dos toques y lo quita del historial", async () => {
    seed({
      nick: "Carlos",
      history: [entry("1", LAST_WEEK, { vertuo: { Pop: { krups: { Blanca: 1 } } } })],
      current: { vertuo: { Pop: { krups: { Blanca: 4 } } } },
    });
    await start();
    fireEvent.click(btn(/^Ajustes:/));
    fireEvent.click(screen.getByText("Resúmenes guardados").closest("button")!);
    const hist = await screen.findByRole("dialog", { name: "Resúmenes guardados" });
    fireEvent.click(within(hist).getByRole("button", { name: /^Eliminar conteo del/ }));
    expect(saved("conteo-historial")).toHaveLength(1); // el primer toque solo pregunta
    fireEvent.click(within(hist).getByRole("button", { name: /^Confirmar: eliminar/ }));
    await waitFor(() => expect(saved("conteo-historial")).toHaveLength(0));
  });
});

describe("conteo nuevo otro día", () => {
  const counts = { vertuo: { Pop: { krups: { Blanca: 3 } } } };

  test("si lo de la semana pasada ya está guardado, empieza en 0", async () => {
    freezeClock();
    seed({ nick: "Carlos", current: counts, history: [entry("1", LAST_WEEK, counts)] });
    await start();
    await screen.findByText("Conteo nuevo, empieza en 0");
    expect(shown("Pop · Krups Blanca")).toBe(0);
    expect(saved("conteo-historial")).toHaveLength(1); // el guardado sigue en el historial
  });

  test("si no está guardado, no borra nada", async () => {
    freezeClock();
    const unsaved = { vertuo: { Pop: { krups: { Blanca: 5 } } } };
    seed({ nick: "Carlos", current: unsaved, history: [entry("1", LAST_WEEK, counts)] });
    await start();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText("Conteo nuevo, empieza en 0")).toBeNull();
    expect(shown("Pop · Krups Blanca")).toBe(5);
  });

  test("el mismo día no empieza de nuevo", async () => {
    freezeClock();
    seed({ nick: "Carlos", current: counts, history: [entry("1", new Date(2026, 10, 28, 9, 0).toISOString(), counts)] });
    await start();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText("Conteo nuevo, empieza en 0")).toBeNull();
    expect(shown("Pop · Krups Blanca")).toBe(3);
  });
});

describe("diferencia con el último conteo", () => {
  test("muestra +N / −N solo donde cambió", async () => {
    freezeClock();
    seed({
      nick: "Carlos",
      history: [entry("1", LAST_WEEK, { vertuo: { Pop: { krups: { Blanca: 3, Roja: 2, Mint: 1 } } } })],
      current: { vertuo: { Pop: { krups: { Blanca: 5, Roja: 2, Mint: 0 } } } },
    });
    await start();
    const row = (label: string) => btn(`Sumar 1 a ${label}`);
    expect(row("Pop · Krups Blanca").textContent).toContain("+2");
    expect(within(row("Pop · Krups Blanca")).getByLabelText("más que el último conteo (3)")).toBeTruthy();
    expect(within(row("Pop · Krups Mint")).getByLabelText("menos que el último conteo (1)").textContent).toBe("−1");
    expect(within(row("Pop · Krups Roja")).queryByLabelText(/último conteo/)).toBeNull();
    // al contar, la diferencia se actualiza
    minus("Pop · Krups Blanca");
    expect(row("Pop · Krups Blanca").textContent).toContain("+1");
  });
});

describe("zonas mostrador y depósito", () => {
  test("cada zona cuenta aparte, el resumen las suma y se puede enviar una sola", async () => {
    await start();
    plus("Pop · Krups Blanca", 2);
    fireEvent.click(btn(/^Contar depósito/));
    expect(shown("Pop · Krups Blanca")).toBe(0);
    plus("Pop · Krups Blanca", 3);
    expect(btn(/^Contar mostrador: 2 máquinas/)).toBeTruthy();
    expect(btn(/^Contar depósito: 3 máquinas/)).toBeTruthy();
    // el resumen suma las dos zonas
    const sheet = await openSummary();
    const wa = () => decodeURIComponent(within(sheet).getByRole("link", { name: "WhatsApp" }).getAttribute("href")!.split("?text=")[1]);
    expect(wa()).toContain("Mostrador 2 · Depósito 3 máquinas");
    expect(wa()).toContain("Krups: Blanca 5");
    // o solo una zona
    fireEvent.click(within(within(sheet).getByRole("group", { name: "Qué enviar" })).getByRole("button", { name: /^Mostrador/ }));
    expect(wa()).toContain("Solo mostrador");
    expect(wa()).toContain("Krups: Blanca 2");
  });

  test("el historial guarda la suma y cada zona", async () => {
    seed({ nick: "Carlos" });
    await start();
    plus("Pop · Krups Blanca", 2);
    fireEvent.click(btn(/^Contar depósito/));
    plus("Pop · Krups Blanca");
    const sheet = await openSummary();
    fireEvent.click(within(sheet).getByText("Guardar conteo"));
    await waitFor(() => expect(saved("conteo-historial")).toHaveLength(1));
    const h = saved("conteo-historial")[0];
    expect(h.counts.vertuo.Pop.krups.Blanca).toBe(3);
    expect(h.zoneTotals).toEqual({ fuera: 2, dentro: 1 });
    expect(h.zones.dentro.counts.vertuo.Pop.krups.Blanca).toBe(1);
  });
});

describe("menú: forma de contar y tu tienda", () => {
  const openMenu = () => fireEvent.click(btn(/^Ajustes:/));

  test("«Separar mostrador y depósito» apagado: junta las dos zonas y quita el selector", async () => {
    await start();
    plus("Pop · Krups Blanca", 2);
    fireEvent.click(btn(/^Contar depósito/));
    plus("Pop · Krups Blanca", 3);
    openMenu();
    fireEvent.click(screen.getByRole("switch", { name: /Separar mostrador y depósito/ }));
    await waitFor(() => expect(saved("conteo-ajustes").zones).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Listo" }));
    expect(screen.queryByRole("button", { name: /^Contar depósito/ })).toBeNull();
    expect(shown("Pop · Krups Blanca")).toBe(5);
    const text = await whatsAppText();
    expect(text).toContain("Krups: Blanca 5");
    expect(text).not.toContain("Depósito");
  });

  test("un modelo oculto no sale para contar, pero el resumen lo sigue poniendo a 0", async () => {
    await start();
    openMenu();
    fireEvent.click(screen.getByText("Ocultar modelos"));
    fireEvent.click(screen.getByRole("switch", { name: "Pixie" }));
    await waitFor(() => expect(saved("conteo-ajustes").hidden).toEqual({ "original/Pixie": true }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Ocultar modelos" })).getByRole("button", { name: "Listo" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Más opciones" })).getByRole("button", { name: "Listo" }));
    expect(screen.queryByRole("button", { name: "Sumar 1 a Pixie · Krups" })).toBeNull();
    expect(await whatsAppText()).toMatch(/Pixie/);
  });

  test("Lattissima Touch, Plus, Lattissima y Bundle salen ocultos por defecto, pero siguen a 0 en el resumen", async () => {
    await start();
    expect(screen.queryByRole("button", { name: "Sumar 1 a Plus · Krups Negra" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Sumar 1 a Bundle Pop/ })).toBeNull();
    const text = await whatsAppText();
    expect(text).toContain("• *Plus* (0)");
    expect(text).toContain("Lattissima Touch");
  });

  test("un oculto por defecto se puede volver a mostrar y queda guardado como elección", async () => {
    await start();
    openMenu();
    expect(screen.getByText("4 ocultos al contar")).toBeTruthy();
    fireEvent.click(screen.getByText("Ocultar modelos"));
    const sw = screen.getByRole("switch", { name: "Plus" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(sw);
    await waitFor(() => expect(saved("conteo-ajustes").hidden).toEqual({ "vertuo/Plus": false }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Ocultar modelos" })).getByRole("button", { name: "Listo" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Más opciones" })).getByRole("button", { name: "Listo" }));
    expect(btn("Sumar 1 a Plus · Krups Negra")).toBeTruthy();
  });

  test("un oculto por defecto que ya tiene unidades sigue saliendo para contar", async () => {
    seed({ current: { original: {}, vertuo: { Plus: { krups: { Negra: 1 } } } } });
    await start();
    expect(btn("Sumar 1 a Plus · Krups Negra")).toBeTruthy();
  });

  test("«Modelo a modelo»: lista corta, la hoja cuenta y «Listo» lo marca revisado", async () => {
    await start();
    openMenu();
    fireEvent.click(screen.getByRole("radio", { name: /Modelo a modelo/ }));
    await waitFor(() => expect(saved("conteo-ajustes").view).toBe("modelo"));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Más opciones" })).getByRole("button", { name: "Listo" }));
    expect(screen.queryByRole("button", { name: "Sumar 1 a Pop · Krups Blanca" })).toBeNull();
    fireEvent.click(btn(/^Pop: 0 máquinas\. Contar/));
    const sheet = screen.getByRole("dialog", { name: "Pop" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Sumar Pop · Krups Blanca" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Sumar Pop · Krups Blanca" }));
    fireEvent.click(within(sheet).getByText("Listo, revisado"));
    expect(screen.queryByRole("dialog", { name: "Pop" })).toBeNull();
    expect(btn(/^Pop: 2 máquinas, revisado/)).toBeTruthy();
    expect(await whatsAppText()).toContain("Krups: Blanca 2");
  });

  test("la lista de modelos pone arriba los que siempre salieron a 0", async () => {
    const all = { original: {}, vertuo: { Pop: { krups: { Blanca: 1 } } } };
    seed({ history: [entry("1", LAST_WEEK, all)], nick: "Carlos" });
    await start();
    openMenu();
    fireEvent.click(screen.getByText("Ocultar modelos"));
    const zeros = screen.getByRole("group", { name: "A 0 en tu último conteo" });
    expect(within(zeros).getByRole("switch", { name: "Pixie (Original)" })).toBeTruthy();
    expect(within(zeros).queryByRole("switch", { name: /^Pop / })).toBeNull();
    expect(within(screen.getByRole("group", { name: "Vertuo" })).getByRole("switch", { name: "Pop" })).toBeTruthy();
  });
});

/* Google Sheets falso: apunta cada llamada y contesta como el script */
const fakeSheets = (reply: (b: any) => any = () => ({ ok: true, entries: [] })) => {
  const calls: any[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, opts: any) => {
    const b = JSON.parse(opts.body);
    calls.push(b);
    return { json: async () => reply(b) };
  }));
  return calls;
};

describe("conteos por teléfono, no por nombre", () => {
  test("la primera vez que se guarda con nombre, el teléfono recibe un id y lo manda a Sheets", async () => {
    const calls = fakeSheets();
    await start();
    plus("Next · Krups Gris claro");
    const sheet = await openSummary();
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    const ask = await screen.findByRole("dialog", { name: "¿Quién firma el conteo?" });
    fireEvent.change(within(ask).getByRole("textbox"), { target: { value: "carlos" } });
    fireEvent.click(within(ask).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(calls.some((c) => c.action === "save")).toBe(true));
    const device = store.get("conteo-dispositivo")!;
    expect(device).toMatch(/^d[0-9a-f]{24}$/);
    expect(calls.every((c) => c.device === device)).toBe(true);
    // un teléfono nuevo nunca pide los conteos antiguos de ese nombre
    expect(calls.some((c) => c.claim)).toBe(false);
  });

  test("un teléfono que ya tenía nombre recoge sus conteos antiguos una sola vez", async () => {
    const calls = fakeSheets((b) => ({ ok: true, entries: [], ...(b.claim ? { claimed: true } : {}) }));
    seed({ nick: "Carlos" });
    const first = render(<App />);
    await waitFor(() => expect(calls.some((c) => c.action === "list")).toBe(true));
    const device = store.get("conteo-dispositivo")!;
    expect(device).toMatch(/^d[0-9a-f]{24}$/);
    expect(calls.find((c) => c.action === "list")).toMatchObject({ nick: "Carlos", device, claim: true });
    await waitFor(() => expect(store.get("conteo-reclamar")).toBe(""));
    first.unmount();
    calls.length = 0;
    await start();
    await waitFor(() => expect(calls.some((c) => c.action === "list")).toBe(true));
    expect(calls.find((c) => c.action === "list")).toMatchObject({ device });
    expect(calls.some((c) => c.claim)).toBe(false);
    expect(store.get("conteo-dispositivo")).toBe(device);
  });

  test("con un script antiguo (sin «claimed») lo sigue pidiendo en la próxima apertura", async () => {
    const calls = fakeSheets();
    seed({ nick: "Carlos" });
    await start();
    await waitFor(() => expect(calls.some((c) => c.action === "list")).toBe(true));
    expect(store.get("conteo-reclamar")).toBe("1");
  });
});

describe("sin nombre («Ahora no»)", () => {
  const counts = { vertuo: { Pop: { krups: { Blanca: 3 } } } };

  test("tras «Ahora no» avisa que se guardó sin nombre y deja ponerlo después", async () => {
    await start();
    plus("Next · Krups Gris claro");
    const sheet = await openSummary();
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ahora no" }));
    await waitFor(() => expect(saved("conteo-historial")).toHaveLength(1));
    expect(saved("conteo-historial")[0].nick).toBe("");
    fireEvent.click(await within(sheet).findByRole("button", { name: /Guardado sin nombre/ }));
    const dlg = await screen.findByRole("dialog", { name: "Tu nombre" });
    fireEvent.change(within(dlg).getByPlaceholderText("Tu nombre"), { target: { value: "Leti" } });
    fireEvent.click(within(dlg).getByRole("button", { name: "Listo" }));
    await waitFor(() => expect(saved("conteo-historial")[0].nick).toBe("Leti"));
  });

  test("otro día también empieza en 0", async () => {
    freezeClock();
    seed({ current: counts, history: [{ ...entry("1", LAST_WEEK, counts), nick: "" }] });
    await start();
    await screen.findByText("Conteo nuevo, empieza en 0");
    expect(shown("Pop · Krups Blanca")).toBe(0);
  });

  test("un conteo sin guardar de otro día dice de cuándo es, no que esté guardado", async () => {
    freezeClock();
    store.set("conteo-actual", JSON.stringify({ counts: { vertuo: { Pop: { krups: { Blanca: 5 } } } }, extras: [], reviewed: {}, savedAt: LAST_WEEK }));
    await start();
    expect(screen.getByText(/Último cambio, 21 nov/)).toBeTruthy();
  });
});

describe("datos de uso: dónde cuesta", () => {
  const hide = () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  };

  test("cada conteo guarda cuánto se tocó cada modelo, las bajadas y los toques sin efecto", async () => {
    await start();
    plus("Pop · Krups Blanca", 2);
    minus("Pop · Krups Blanca");
    plus("Pixie · Krups");
    fireEvent.click(document.getElementById("card-vertuo/Pop")!); // toque fuera de un botón
    const sheet = await openSummary();
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ahora no" }));
    await waitFor(() => expect(saved("conteo-historial")).toHaveLength(1));
    const u = saved("conteo-historial")[0].usage;
    expect(u.v).toBe(7);
    expect(u.fives).toBe(0); // v7: toques en «+5»
    expect(u.scanned).toBe(0); // v5: cajas llegadas desde el escáner
    expect(u.mod["vertuo/Pop"]).toMatchObject({ n: 3, minus: 1 });
    expect(u.mod["original/Pixie"]).toMatchObject({ n: 1, minus: 0 });
    expect(u.dead).toBe(1);
    expect(u.deadAt).toEqual({ "vertuo/Pop": 1 });
    expect(u).not.toHaveProperty("lastAt");
  });

  test("cada conteo guarda las rachas de toques seguidos en «+» y su ritmo", async () => {
    await start();
    let now = Date.now();
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    const tap = (label: string, gaps: number[]) => gaps.forEach((ms) => { now += ms; plus(label); });
    tap("Pop · Krups Blanca", [5000, 200, 400, 400]); // racha de 4 en 1 s
    tap("Pixie · Krups", [1000, 300]); // solo 2: no es racha
    tap("Pop · Krups Blanca", [1000, 250]); // volver a la misma fila empieza de cero…
    minus("Pop · Krups Blanca"); // …y bajar corta
    tap("Pop · Krups Blanca", [250, 250, 3000, 700, 700]); // 3 s de pausa parte la racha en 2 y 3
    clock.mockRestore();
    const save = async () => {
      const sheet = await openSummary();
      fireEvent.click(within(sheet).getByRole("button", { name: "Guardar conteo" }));
    };
    await save();
    fireEvent.click(await screen.findByRole("button", { name: "Ahora no" }));
    await waitFor(() => expect(saved("conteo-historial")).toHaveLength(1));
    const u = saved("conteo-historial")[0].usage;
    expect(u.plus).toBe(13);
    expect(u.runs).toEqual([["vertuo/Pop/krups/Blanca", 4, 1000], ["vertuo/Pop/krups/Blanca", 3, 1400]]);
    expect(u.gaps).toEqual([4, 2, 2, 0, 0, 1]);
    expect(u).not.toHaveProperty("run");
  });

  test("sin nombre, la apertura y el «se fue sin guardar» llegan a Sheets con el id del teléfono", async () => {
    const calls = fakeSheets();
    await start();
    await waitFor(() => expect(calls.some((c) => c.event && c.event.type === "open")).toBe(true));
    const device = store.get("conteo-dispositivo")!;
    expect(device).toMatch(/^d[0-9a-f]{24}$/);
    expect(calls.find((c) => c.event.type === "open")).toMatchObject({ nick: "", device, event: { named: false } });

    hide(); // sin cambios: no avisa
    expect(calls.some((c) => c.event && c.event.type === "leave")).toBe(false);
    plus("Pop · Krups Blanca", 2);
    hide();
    hide(); // otra vez sin cambios nuevos: no repite
    const leaves = calls.filter((c) => c.event && c.event.type === "leave");
    expect(leaves).toHaveLength(1);
    expect(leaves[0]).toMatchObject({ device, event: { edits: 2, last: "vertuo/Pop", units: 2, reviewed: 0 } });
    expect(leaves[0]).not.toHaveProperty("keepalive");
    const opts = (fetch as any).mock.calls.at(-1)[1];
    expect(opts.keepalive).toBe(true);
  });
});

describe("cajas del escáner sin sumar (22 dic)", () => {
  test("avisa en la app, y «Descartar escaneos» borra solo el escáner, con confirmación y deshacer", async () => {
    store.set("scan-demo-conteo", JSON.stringify({ "vertuo/Pop/krups/Blanca": 3, "original/Pixie/krups/Titan": 2 }));
    store.set("scan-demo-orden", JSON.stringify({ "vertuo/Pop/krups/Blanca": 1 }));
    seed({ current: { "vertuo/Pop": { krups: { Blanca: 4 } } } });
    await start();
    expect(await screen.findByText("5 cajas escaneadas sin sumar")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sumar" }).getAttribute("href")).toBe("./demo/?sumar=1");
    fireEvent.click(btn("Ver escaneados")); // la lista, sin abrir la cámara
    expect(screen.getByText("3", { selector: ".st-num" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Seguir escaneando/ }).getAttribute("href")).toBe("./demo/");
    fireEvent.click(btn("Descartar escaneos"));
    expect(saved("scan-demo-conteo")).toEqual({ "vertuo/Pop/krups/Blanca": 3, "original/Pixie/krups/Titan": 2 }); // aún no
    fireEvent.click(btn(/Descartar 5/));
    await screen.findByText("5 cajas descartadas del escáner");
    expect(saved("scan-demo-conteo")).toEqual({});
    expect(saved("conteo-actual").counts["vertuo/Pop"].krups.Blanca).toBe(4); // el conteo no cambia
    fireEvent.click(btn(/Deshacer/));
    await screen.findByText("5 cajas escaneadas sin sumar");
    expect(saved("scan-demo-conteo")).toEqual({ "vertuo/Pop/krups/Blanca": 3, "original/Pixie/krups/Titan": 2 });
  });
});
