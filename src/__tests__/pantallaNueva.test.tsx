// @ts-nocheck
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ScanList, useNewScreen, SCREEN_KEY } from "../demo/pantallaNueva";

const rows = [
  { cat: "vertuo", model: "Pop", brand: "delonghi", color: "Mango", n: 16 },
  { cat: "original", model: "Pixie", brand: "krups", color: "", n: 2 },
];
const cajas = (n) => (n === 1 ? "caja" : "cajas");

describe("pantalla nueva del escáner (26 dic)", () => {
  it("tocar una fila abre − y + para corregirla", () => {
    const onChange = vi.fn();
    render(<ScanList rows={rows} total={18} cajas={cajas} card={{}} onChange={onChange} />);
    expect(screen.getByText("18 cajas")).toBeTruthy();
    expect(screen.queryByLabelText(/^Quitar una/)).toBeNull();
    fireEvent.click(screen.getByLabelText(/Pop.*Tocar para corregir/));
    fireEvent.click(screen.getByLabelText(/^Quitar una/));
    fireEvent.click(screen.getByLabelText(/^Añadir una/));
    expect(onChange.mock.calls.map((c) => [c[0].model, c[1]])).toEqual([["Pop", -1], ["Pop", 1]]);
  });

  it("quien no la prueba sigue con la pantalla de siempre", async () => {
    localStorage.clear();
    localStorage.setItem("conteo-dispositivo", "d0123456789abcdef01234567");
    const Probe = () => { const [on, can] = useNewScreen(); return <p>{on ? "nueva" : "antigua"} {can ? "cambia" : "fija"}</p>; };
    render(<Probe />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText("antigua fija")).toBeTruthy();
    expect(localStorage.getItem(SCREEN_KEY)).toBeNull();
  });
});
