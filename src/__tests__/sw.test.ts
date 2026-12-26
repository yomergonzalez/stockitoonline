import { expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
// El service worker de verdad (public/sw.js) con una red y una caché de mentira
function load(res: any, cached?: any) {
  const on: any = {}, put = vi.fn();
  const caches = { open: async () => ({ put }), match: async (r: any) => (r === "./" ? "portada" : cached) };
  const self = { addEventListener: (n: string, f: any) => { on[n] = f; }, location: { origin: "https://s.o" } };
  const net = async () => { if (!res) throw new Error("sin red"); return { ...res, clone: () => res }; };
  new Function("self", "caches", "fetch", "Response", readFileSync("public/sw.js", "utf8"))(self, caches, net, { redirect: (url: string, status: number) => ({ url, status }) });
  const go = (url: string) => new Promise<any>((ok) => on.fetch({ request: { url, method: "GET", mode: "navigate", headers: new Headers() }, respondWith: ok }));
  return { go, put };
}

it("una página redirigida (/instalar) no se entrega tal cual: el navegador la rechaza", async () => {
  const { go, put } = load({ ok: true, redirected: true, url: "https://s.o/instalar/" });
  expect(await go("https://s.o/instalar")).toEqual({ url: "https://s.o/instalar/", status: 302 });
  expect(put).not.toHaveBeenCalled();
});

it("una página normal se entrega y se guarda; sin red, una redirigida guardada antes no se usa", async () => {
  const { go, put } = load({ ok: true, redirected: false, url: "https://s.o/instalar/" });
  expect((await go("https://s.o/instalar/")).url).toBe("https://s.o/instalar/");
  await vi.waitFor(() => expect(put).toHaveBeenCalled());
  expect(await load(null, { redirected: true }).go("https://s.o/instalar")).toBe("portada");
  expect(await load(null, { redirected: false }).go("https://s.o/")).toEqual({ redirected: false });
});

it("los enlaces sin barra tienen su archivo (para quien siga con el service worker anterior)", () => {
  for (const p of ["ayuda", "instalar"]) {
    expect(existsSync(`public/${p}.html`)).toBe(true);
    expect(readFileSync(`public/${p}.html`, "utf8")).toContain(`location.replace("./${p}/"`);
  }
});
