import { afterEach, beforeEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// El mismo contrato que el shim de src/main.tsx, pero en memoria.
export const store = new Map<string, string>();
const w = window as any;
w.storage = {
  get: async (key: string) => ({ value: store.has(key) ? store.get(key)! : null }),
  set: async (key: string, value: string) => { store.set(key, value); },
};

// prefers-reduced-motion: así no sale la pantalla de inicio
w.matchMedia = (q: string) => ({
  matches: q.includes("reduce"), media: q, onchange: null,
  addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
});
Element.prototype.scrollIntoView = function () {};

beforeEach(() => {
  store.clear();
  // Google Sheets sin conexión: el historial se queda en el teléfono
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
