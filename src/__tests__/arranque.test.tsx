import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, render } from "@testing-library/react";
import InventarioNespresso from "../InventarioNespresso";

/* la pantalla de inicio tapa la app: si no se quitara sola, no se podría contar */
const reduce = window.matchMedia;
beforeEach(() => {
  sessionStorage.clear();
  window.matchMedia = ((q: string) => ({ ...reduce(q), matches: false })) as any;
});
afterEach(() => { window.matchMedia = reduce; sessionStorage.clear(); });

const plum = () => document.querySelector(".sp-plum");

test("la pantalla de inicio sale una vez por sesión y se quita sola", async () => {
  vi.useFakeTimers();
  const app = render(<InventarioNespresso />);
  expect(plum()).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(700); });
  expect(plum()).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
  expect(document.querySelector(".sp-end")).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(600); });
  expect(plum()).toBeNull();
  app.unmount();
  render(<InventarioNespresso />);
  expect(plum()).toBeNull();
});
