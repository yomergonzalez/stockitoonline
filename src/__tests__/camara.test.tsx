// @ts-nocheck
// El permiso de cámara (Yomer, 26 dic): portada y escáner son una sola página y la cámara se pide en el toque
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { buildCounts } from "../InventarioNespresso";
import { addTo } from "../stock";
import { store } from "./setup";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15";
const fakeStream = () => {
  const t = { readyState: "live", stop() { this.readyState = "ended"; }, addEventListener() {}, getSettings: () => ({}) };
  return { getTracks: () => [t], getVideoTracks: () => [t], track: t };
};
const mockCam = (gum) => {
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: gum, enumerateDevices: async () => [] } });
  Object.defineProperty(navigator, "userAgent", { configurable: true, value: IPHONE });
};
const unmock = () => { delete navigator.mediaDevices; delete navigator.userAgent; };
afterEach(() => { unmock(); vi.useRealTimers(); });

describe("cuándo se puede abrir la cámara sin un toque", () => {
  let cam;
  beforeEach(async () => { vi.resetModules(); vi.useFakeTimers(); cam = await import("../demo/camara"); });

  it("la primera vez, recién cerrada o ya olvidada, sí; entre 1 y 10 minutos espera al botón", () => {
    mockCam(vi.fn());
    expect(cam.opensAlone()).toBe(true);
    cam.closeCam(fakeStream());
    vi.advanceTimersByTime(30e3); expect(cam.opensAlone()).toBe(true);
    vi.advanceTimersByTime(60e3); expect(cam.opensAlone()).toBe(false);
    vi.advanceTimersByTime(600e3); expect(cam.opensAlone()).toBe(true);
  });
  it("fuera del iPhone no hace falta tocar", () => {
    mockCam(vi.fn());
    cam.closeCam(fakeStream());
    vi.advanceTimersByTime(120e3);
    expect(cam.opensAlone()).toBe(false);
    Object.defineProperty(navigator, "userAgent", { configurable: true, value: "Mozilla/5.0 (Linux; Android 15)" });
    expect(cam.opensAlone()).toBe(true);
  });
  it("la pedida en el toque se usa una vez, y si nadie la recoge se cierra", async () => {
    const got = [], gum = vi.fn(async () => { const s = fakeStream(); got.push(s); return s; });
    mockCam(gum);
    cam.warmCam(); cam.warmCam();
    expect(await cam.openCam()).toBe(got[0]);
    expect(gum).toHaveBeenCalledTimes(1);
    cam.warmCam();
    await vi.advanceTimersByTimeAsync(11e3);
    expect(got.map((s) => s.track.readyState)).toEqual(["live", "ended"]);
  });
});

describe("sin permiso, los pasos son los de ese móvil", () => {
  const text = async (ua, standalone = false) => {
    Object.defineProperty(navigator, "userAgent", { configurable: true, value: ua });
    Object.defineProperty(navigator, "standalone", { configurable: true, value: standalone });
    try { return (await import("../demo/camara")).noCamText(); } finally { delete navigator.standalone; }
  };
  const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)";
  it("Android explica Chrome y nunca Safari; el iPhone, según esté instalada o no", async () => {
    expect(await text(`${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36`)).toMatch(/Abre Chrome: .*stockito\.online › Permitir/);
    const samsung = await text(`${ANDROID} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`);
    expect(samsung).toMatch(/ajustes de tu navegador/); expect(samsung).not.toMatch(/Safari|Chrome/);
    expect(await text(IPHONE)).toMatch(/En Safari/);
    expect(await text(IPHONE, true)).toMatch(/«Probar otra vez»/);
  });
});

describe("portada y escáner en la misma página", () => {
  const counts = addTo(buildCounts(), { cat: "vertuo", model: "Pop", brand: "delonghi", color: "Mango" }, 16);
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    store.set("conteo-apodo", "Yomer");
    store.set("conteo-historial", JSON.stringify([{ id: "1", at: new Date(Date.now() - 7 * 864e5).toISOString(), nick: "Yomer", synced: true, counts, extras: [], total: 16 }]));
  });
  const home = () => screen.findByRole("main", { name: "Portada" });
  const scanner = () => screen.findByRole("button", { name: "Añadir a mano" }, { timeout: 4000 });

  it("ir y volver no carga otra página ni cambia la URL, y atrás funciona igual", async () => {
    const gum = vi.fn(async () => fakeStream());
    mockCam(gum);
    const { default: Shell } = await import("../shell");
    render(<Shell />);
    await home();
    fireEvent.click(screen.getByRole("button", { name: /^Contar/ }));
    expect(gum).toHaveBeenCalledTimes(1); // en el propio toque, antes de que aparezca el escáner
    await scanner();
    await waitFor(() => expect(window.history.state.st).toEqual({ d: 0, up: 1 }));
    expect(window.location.pathname).toBe("/");
    expect(gum).toHaveBeenCalledTimes(1);
    await act(async () => { window.history.back(); });
    await home();
    await act(async () => { window.history.forward(); });
    await scanner();
    fireEvent.click(screen.getByRole("link", { name: /Volver/ }));
    await home();
    expect(window.history.state.st).toEqual({ d: 0, up: 0 });
  });
});
