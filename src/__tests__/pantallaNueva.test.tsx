// @ts-nocheck
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import ScanDemo from "../demo/ScanDemo";
import { ScanList, useNewScreen, SCREEN_KEY } from "../demo/pantallaNueva";

const rows = [
  { cat: "vertuo", model: "Pop", brand: "delonghi", color: "Mango", n: 16 },
  { cat: "original", model: "Pixie", brand: "krups", color: "", n: 2 },
];
const cajas = (n) => (n === 1 ? "caja" : "cajas");

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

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

  it("añadir 3 a mano marca la fila con «+3» y deshacer quita las 3", async () => {
    localStorage.clear();
    localStorage.setItem(SCREEN_KEY, "nueva");
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    // cámara de mentira: ↺ solo está con la cámara abierta
    const track = { stop() {}, addEventListener() {}, applyConstraints: async () => {} };
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), {
      mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track], getVideoTracks: () => [track] }), enumerateDevices: async () => [] },
    }));
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    Element.prototype.scrollTo ||= () => {}; // jsdom no lo trae
    render(<ScanDemo />);
    if (screen.queryByText("Abrir cámara")) fireEvent.click(screen.getByText("Abrir cámara"));
    await screen.findByLabelText("Deshacer la última caja");
    const add = (n) => {
      fireEvent.click(screen.getByLabelText("Añadir a mano"));
      const sheet = within(screen.getByRole("dialog", { name: "Añadir a mano" }));
      fireEvent.click(sheet.getByText("Pixie"));
      fireEvent.click(within(sheet.getByRole("group", { name: "Marca" })).getByText("Krups"));
      for (let i = 1; i < n; i++) fireEvent.click(sheet.getByLabelText("Una más"));
      fireEvent.click(sheet.getByText(`Añadir ${n}`));
    };
    add(1);
    expect(screen.getByText("+1")).toBeTruthy();
    add(3);
    expect(screen.getByText("+3")).toBeTruthy();
    expect(screen.getByLabelText(/Pixie.*: 4\. Tocar/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Deshacer las últimas 3 cajas"));
    expect(screen.getByLabelText(/Pixie.*: 1\. Tocar/)).toBeTruthy();
    expect(screen.queryByText("+3")).toBeNull();
  });

  it("sale a todos sin guardar nada; quien volvió a la anterior sigue en ella", async () => {
    localStorage.clear();
    localStorage.setItem("conteo-dispositivo", "d0123456789abcdef01234567");
    const Probe = () => { const [on, can] = useNewScreen(); return <p>{on ? "nueva" : "antigua"} {can ? "cambia" : "fija"}</p>; };
    const first = render(<Probe />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText("nueva fija")).toBeTruthy();
    expect(localStorage.getItem(SCREEN_KEY)).toBeNull(); // si se guardara, apagar FOR_ALL no la quitaría
    first.unmount();
    localStorage.setItem(SCREEN_KEY, "antigua");
    render(<Probe />);
    expect(screen.getByText("antigua cambia")).toBeTruthy();
    localStorage.clear();
  });
});
