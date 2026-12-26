// @ts-nocheck
import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import * as Icons from "../icons";

it("cada icono dibuja algo, respeta el tamaño y no estorba a los lectores de pantalla", () => {
  for (const [name, Icon] of Object.entries(Icons)) {
    const { container, unmount } = render(<Icon size={18} weight="bold" className="x" />), svg = container.firstChild;
    expect([name, svg.getAttribute("width"), svg.getAttribute("aria-hidden"), svg.getAttribute("class")]).toEqual([name, "18", "true", "x"]);
    expect([...svg.querySelectorAll("path")].some((p) => /^M[\d.]/.test(p.getAttribute("d"))), name).toBe(true);
    expect(container.innerHTML, name).not.toMatch(/NaN|undefined/);
    unmount();
  }
});
