// @ts-nocheck
// «Cuéntanos un problema»: la app contra el worker de verdad, con una base SQLite en memoria en lugar de D1
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../InventarioNespresso";
import worker from "../../worker/src/index.js";
import { store } from "./setup";

const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const D = "d0123456789abcdef";
let sql, env;
const post = async (path, body) => { const r = await worker.fetch(new Request("https://x" + path, { method: "POST", body: JSON.stringify(body) }), env); return { status: r.status, ...(await r.json()) }; };
beforeEach(() => {
  sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync("worker/migrate-2026-12-26-avisos.sql", "utf8"));
  env = { DB: { prepare: (q) => { const st = sql.prepare(q); let a = []; const o = { bind: (...x) => { a = x; return o; }, run: async () => st.run(...a), first: async () => st.get(...a), all: async () => ({ results: st.all(...a) }) }; return o; } } };
  localStorage.clear(); sessionStorage.clear();
  store.set("conteo-apodo", "Nerea"); store.set("conteo-dispositivo", D);
});
afterEach(() => { localStorage.clear(); });

it("guarda el aviso sin el id del móvil, con tope por móvil, y solo Yomer puede leerlos o cerrarlos", async () => {
  expect((await post("/avisos", { device: D, text: "  " })).status).toBe(400);
  expect((await post("/avisos", { device: "x", text: "hola" })).status).toBe(403);
  for (let i = 0; i < 10; i++) expect((await post("/avisos", { device: D, text: "p" + i })).ok).toBe(true);
  expect((await post("/avisos", { device: D, text: "otro" })).status).toBe(429);
  expect((await post("/avisos", { device: "dfedcba9876543210", text: "otro móvil" })).ok).toBe(true);
  expect(JSON.stringify(sql.prepare("SELECT * FROM avisos").all())).not.toContain(D);
  for (const p of ["/avisos/lista", "/avisos/hecho"]) expect((await post(p, { device: D, id: 1 })).status).toBe(403);
});

it("desde Ayuda: enseña lo que se envía, no pierde el texto si falla y lo manda al reintentar", async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Ajustes" }));
  expect(screen.queryByText("Problemas recibidos")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^Ayuda/ }));
  const h = within(screen.getByRole("dialog", { name: "Ayuda" }));
  fireEvent.click(h.getByRole("button", { name: "Cuéntanos un problema" }));
  expect(h.getByText(/También se envía: tu nombre \(Nerea\).*versión/)).toBeTruthy();
  fireEvent.change(h.getByLabelText("¿Qué ha pasado?"), { target: { value: "No lee la Pixie" } });
  fireEvent.click(h.getByRole("button", { name: "Enviar" }));
  expect((await h.findByRole("alert")).textContent).toMatch(/No se ha enviado/);
  expect(h.getByLabelText("¿Qué ha pasado?").value).toBe("No lee la Pixie");
  vi.stubGlobal("fetch", (u, o) => (String(u).includes("workers.dev") ? worker.fetch(new Request(u, o), env) : Promise.reject(new Error("offline"))));
  fireEvent.click(h.getByRole("button", { name: "Enviar" }));
  await waitFor(() => expect(h.getByRole("status").textContent).toMatch(/Enviado/));
  expect(sql.prepare("SELECT text, nick, done FROM avisos").all().map((r) => ({ ...r }))).toEqual([{ text: "No lee la Pixie", nick: "Nerea", done: 0 }]);
});
