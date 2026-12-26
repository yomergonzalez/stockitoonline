// @ts-nocheck
// Los enlaces para compartir: /ayuda/ e /instalar/
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Pagina } from "../ayuda/Pagina";
import { Ayuda } from "../ayuda/Ayuda";

const as = (ua) => vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
beforeEach(() => localStorage.clear());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("/instalar/ en iPhone: avisa de que empieza vacía, enseña los pasos y el vídeo", () => {
  as("iPhone");
  render(<Pagina page="instalar" />);
  expect(screen.getByText(/la app del icono empieza vacía/)).toBeTruthy();
  expect(screen.getByRole("list", { name: "Cómo se instala en el iPhone" }).textContent).toMatch(/Añadir a pantalla de inicio.*Abrir como app web/);
  fireEvent.click(screen.getByRole("button", { name: /Cómo se instala con Safari/ }));
  expect(screen.getByLabelText("Vídeo: cómo se instala con Safari").getAttribute("src")).toMatch(/instalar-safari/);
  fireEvent.click(screen.getByRole("button", { name: "Chrome" }));
  expect(screen.queryByText(/tres rayas/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Cómo se instala con Chrome/ }));
  expect(screen.getByLabelText("Vídeo: cómo se instala con Chrome").getAttribute("src")).toMatch(/instalar-chrome/);
});

it("/instalar/ abierta en Chrome del iPhone empieza por Chrome", () => {
  as("iPhone CriOS/140");
  render(<Pagina page="instalar" />);
  expect(screen.getByRole("button", { name: "Chrome" }).getAttribute("aria-pressed")).toBe("true");
});

it("/instalar/ en Android: sus pasos, sin el vídeo del iPhone ni el aviso", () => {
  as("Android");
  render(<Pagina page="instalar" />);
  expect(screen.getByRole("list", { name: "Cómo se instala en Android" })).toBeTruthy();
  expect(screen.queryByText(/empieza vacía/)).toBeNull();
});

it("/ayuda/ no crea nada en el móvil hasta enviar un problema", async () => {
  as("iPhone");
  const sent = [];
  vi.stubGlobal("fetch", async (u, o) => { sent.push(JSON.parse(o.body)); return new Response('{"ok":true}'); });
  render(<Pagina page="ayuda" />);
  expect(screen.getByText("Instala Stockito en el móvil")).toBeTruthy();
  expect(localStorage.length).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "Cuéntanos un problema" }));
  fireEvent.change(screen.getByLabelText("¿Qué ha pasado?"), { target: { value: "No lee" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/Enviado/));
  expect(sent[0].device).toBe(localStorage.getItem("conteo-dispositivo"));
});

it("al instalar desde los enlaces, el icono abre el inicio", () => {
  const start = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")).start_url;
  for (const p of ["ayuda", "instalar"]) {
    const href = /rel="manifest" href="([^"]+)"/.exec(readFileSync(`${p}/index.html`, "utf8"))[1];
    for (const base of ["https://stockito.online/", "https://yomergonzalez.github.io/stockitoonline/"])
      expect(new URL(start, new URL(href, `${base}${p}/`)).href).toBe(base);
  }
});

it("instalada también salen los pasos y compartir: hoja del móvil o, si no la hay, copiar", async () => {
  const share = vi.fn(async () => {}), writeText = vi.fn(async () => {}), url = "https://stockito.online/instalar/";
  vi.stubGlobal("navigator", { userAgent: "iPhone", share, clipboard: { writeText } });
  const { unmount } = render(<Ayuda info={{ os: "ios", installed: true }} />);
  fireEvent.click(screen.getByRole("button", { name: /Instala Stockito en el móvil/ }));
  expect(screen.getByRole("list", { name: "Cómo se instala en el iPhone" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Comparte Stockito/ }));
  await waitFor(() => expect(share).toHaveBeenCalledWith(expect.objectContaining({ url })));
  expect(writeText).not.toHaveBeenCalled();
  unmount();
  vi.stubGlobal("navigator", { userAgent: "iPhone", clipboard: { writeText } });
  render(<Ayuda info={{ os: "ios", installed: true }} />);
  fireEvent.click(screen.getByRole("button", { name: /Comparte Stockito/ }));
  await waitFor(() => expect(screen.getByText(/Enlace copiado/)).toBeTruthy());
  expect(writeText).toHaveBeenCalledWith(url);
});
