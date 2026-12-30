// @ts-nocheck
import { readFileSync } from "node:fs";
import { describe, expect, it, test } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { Edge, GlassScroll, SheetHead, Strip } from "../cristal";

/* jsdom no calcula alturas: se las ponemos a mano */
const size = (el, scrollHeight, clientHeight) => {
  Object.defineProperty(el, "scrollHeight", { value: scrollHeight, configurable: true });
  Object.defineProperty(el, "clientHeight", { value: clientHeight, configurable: true });
};
const scrollTo = (el, y) => { el.scrollTop = y; fireEvent.scroll(el); };

test("el velo de arriba solo está al deslizar, y el de abajo hasta llegar al final", () => {
  const { container } = render(<GlassScroll top="Historial" bottom="Cerrar" className="lista"><p>Diciembre</p></GlassScroll>);
  const [up, down] = [...container.querySelectorAll(".st-veil")], list = container.querySelector(".lista");
  size(list, 500, 300);
  expect(up.style.opacity).toBe("0");
  scrollTo(list, 60);
  expect([up.style.opacity, down.style.opacity]).toEqual(["1", "1"]);
  scrollTo(list, 200);
  expect(down.style.opacity).toBe("0");
  scrollTo(list, 0);
  expect(up.style.opacity).toBe("0");
});

test("el título de una hoja sigue al contenedor que se desliza", () => {
  const { container } = render(<div className="hoja" style={{ overflowY: "auto" }}><SheetHead>Pop</SheetHead><p>Mango</p></div>);
  const veil = container.querySelector(".st-veil"), box = container.querySelector(".hoja");
  expect(veil.style.opacity).toBe("0");
  scrollTo(box, 40);
  expect(veil.style.opacity).toBe("1");
});

/* iOS desenfoca la cabecera si la app no es un bloque fijo con color (no se ve en Chromium; ver .app-shell) */
test("el borde de las pantallas no lleva desenfoque y solo está al deslizar", () => {
  const list = { current: document.createElement("div") };
  const { container } = render(<Edge list={list} />);
  const edge = container.querySelector(".st-edge");
  expect(edge.style.opacity).toBe("0");
  scrollTo(list.current, 40);
  expect(edge.style.opacity).toBe("1");
  expect(edge.getAttribute("style")).not.toMatch(/filter/);
});

test("las dos páginas llevan la franja que da color a la hora del iPhone, fuera de la app", () => {
  for (const file of ["index.html", "demo/index.html"]) {
    const html = readFileSync(file, "utf8");
    expect(html.indexOf('class="st-strip"')).toBeGreaterThan(0);
    expect(html.indexOf('class="st-strip"')).toBeLessThan(html.indexOf('id="root"'));
    expect(Number(html.match(/\.st-strip \{[^}]*height: (\d+)px/)[1])).toBeGreaterThan(10);
  }
});

describe("franja de la hora con una hoja abierta", () => {
  const strips = () => [...document.body.querySelectorAll(":scope > [data-sheet-strip]")];
  it("va en body mientras la hoja está abierta y se quita al cerrarla", () => {
    const { unmount } = render(<div style={{ position: "fixed", zIndex: 60 }}><Strip /></div>);
    expect(strips()).toHaveLength(1);
    expect(strips()[0].className).toBe("st-strip");
    unmount();
    expect(strips()).toHaveLength(0);
  });
  it("toda hoja que oscurece el fondo la lleva", () => {
    for (const f of ["InventarioNespresso.tsx", "flujoNuevo.tsx", "demo/ScanDemo.tsx"]) {
      const src = readFileSync(`src/${f}`, "utf8");
      const scrims = src.match(/className="fixed inset-0[^\n]*background: "(var\(--st-scrim\)|rgba\()[^\n]*>\n\s*(<Strip)?/g) || [];
      expect(scrims.length).toBeGreaterThan(0);
      for (const s of scrims) expect(s).toMatch(/<Strip$/);
    }
  });
});
