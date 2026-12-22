import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { BRANDS, CATEGORIES, keysFor } from "../InventarioNespresso";
import { MachineIcon, machineImage } from "../machines";

const file = (url) => String(url).split("/").pop();

describe("cafeteras en 3D", () => {
  it("cada modelo y cada color del catálogo tiene su propia imagen", () => {
    for (const cat of CATEGORIES) for (const m of cat.models) {
      expect(machineImage(m.name, ""), m.name).toBeTruthy();
      const colors = new Set<string>(BRANDS.flatMap((b) => keysFor(m, b.id) || []).filter(Boolean));
      const urls = [...colors].map((c) => machineImage(m.name, c));
      expect(new Set(urls).size, m.name).toBe(colors.size);
    }
  });

  it("no confunde modelos con nombres parecidos", () => {
    expect(file(machineImage("Lattissima", "Negra"))).toContain("lattissima--negra");
    expect(file(machineImage("Lattissima One", ""))).toContain("lattissima-one");
    expect(file(machineImage("Next", "Premium Marrón"))).toContain("next--premium-marron");
  });

  it("si la imagen no carga, o el modelo no tiene, sale la silueta", () => {
    const { container, rerender } = render(<MachineIcon model="Pop" color="Mint" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("svg")).toBeTruthy();
    rerender(<MachineIcon model="Modelo nuevo" />);
    expect(container.querySelector("svg")).toBeTruthy();
  });
});
