/**
 * Stockito API · lista compartida de códigos de barras del escáner (/demo/).
 *   GET  /codes  → { ok, codes: { código: { cat, model, brand, color } } }
 *   POST /codes  { code, target, nick, device } → añade si no existe (gana el primero) y devuelve la lista
 *   DELETE /codes { code, device } → borra un código; solo móviles con acceso al escáner (hash del id, como en la app)
 * La API nunca devuelve quién enseñó cada código (los ids de teléfono son llaves del historial).
 * Si alguien se equivoca, se corrige la fila en D1 a mano.
 */
const ORIGINS = ["https://stockito.online", "https://www.stockito.online", "https://yomergonzalez.github.io"];
const CODE_RE = /^(\d{13}|55N[0-9A-Z\-\/.]{1,40})$/;
const CATS = ["original", "vertuo"];
// SHA-256("stockito:" + id) (16 hex) de los móviles que pueden borrar (Carlos, Yomer): mismos que REGISTRAR_DEVICES en la app
const ADMINS = ["ddd24851b9450561", "baf4313df3bd2c5a", "38ba2e4b1ff42cb1", "fb543fb0f549a783"];
const shortHash = async (s) => {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("stockito:" + s));
  return [...new Uint8Array(b).slice(0, 8)].map((x) => x.toString(16).padStart(2, "0")).join("");
};
const BRANDS = ["krups", "delonghi", "nespresso"];

const cors = (req) => {
  const o = req.headers.get("Origin") || "";
  const ok = ORIGINS.includes(o) || /^http:\/\/localhost:\d+$/.test(o);
  return { "Access-Control-Allow-Origin": ok ? o : ORIGINS[0], "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" };
};
const json = (req, body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(req) } });

const listCodes = async (db) => {
  const { results } = await db.prepare("SELECT code, cat, model, brand, color FROM codigos").all();
  const out = {};
  for (const r of results) out[r.code] = { cat: r.cat, model: r.model, brand: r.brand, color: r.color };
  return out;
};

const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
    if (url.pathname !== "/codes") return json(req, { ok: false, error: "No existe" }, 404);
    try {
      if (req.method === "GET") return json(req, { ok: true, codes: await listCodes(env.DB) });
      if (req.method === "POST") {
        let body;
        try { body = JSON.parse(await req.text()); } catch { return json(req, { ok: false, error: "JSON no válido" }, 400); }
        const code = str(body.code, 60).toUpperCase();
        const t = body.target || {};
        if (!CODE_RE.test(code)) return json(req, { ok: false, error: "Código no válido" }, 400);
        if (!CATS.includes(t.cat) || !BRANDS.includes(t.brand) || !str(t.model, 60))
          return json(req, { ok: false, error: "Falta la máquina" }, 400);
        const device = /^d[0-9a-z]{8,40}$/.test(str(body.device, 41)) ? str(body.device, 41) : "";
        await env.DB.prepare("INSERT OR IGNORE INTO codigos (code, cat, model, brand, color, nick, device) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .bind(code, t.cat, str(t.model, 60), t.brand, str(t.color, 60), str(body.nick, 40), device).run();
        return json(req, { ok: true, codes: await listCodes(env.DB) });
      }
      if (req.method === "DELETE") {
        let body;
        try { body = JSON.parse(await req.text()); } catch { return json(req, { ok: false, error: "JSON no válido" }, 400); }
        const code = str(body.code, 60).toUpperCase();
        const device = str(body.device, 41);
        if (!CODE_RE.test(code)) return json(req, { ok: false, error: "Código no válido" }, 400);
        if (!/^d[0-9a-z]{8,40}$/.test(device) || !ADMINS.includes(await shortHash(device)))
          return json(req, { ok: false, error: "Sin permiso" }, 403);
        await env.DB.prepare("DELETE FROM codigos WHERE code = ?").bind(code).run();
        return json(req, { ok: true, codes: await listCodes(env.DB) });
      }
      return json(req, { ok: false, error: "Método no permitido" }, 405);
    } catch (e) {
      return json(req, { ok: false, error: "Error interno" }, 500);
    }
  },
};
