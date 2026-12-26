/**
 * Stockito API · lista compartida de códigos de barras del escáner (/demo/).
 *   GET  /codes  → { ok, codes: { código: { cat, model, brand, color } } }
 *   POST /codes  { code, target, nick, device } → móviles de Carlos y Yomer (ADMINS): añade si no existe (gana el primero).
 *                Cualquier otro móvil: queda «por aprobar» (tabla propuestas) y responde pending: true. Siempre devuelve la lista.
 *   POST /propuestas/lista   { device } (solo Yomer: OWNERS) → códigos por aprobar, con la foto de la lectura si la hay
 *   POST /propuestas/aprobar { device, id } (solo Yomer) → pasa a la lista de todos (reemplaza si ya existía)
 *   POST /propuestas/rechazar { device, id } (solo Yomer)
 *   DELETE /codes { code, device } → borra un código; solo móviles con acceso al escáner (hash del id, como en la app)
 *   POST /lecturas        { device, mode, outcome, ms, code, torch, ua, target, nick, img } → guarda una lectura difícil
 *                         o un código recién registrado (outcome "nuevo"), con una foto JPEG pequeña del recuadro
 *   POST /lecturas/lista  { device, img } (solo Yomer: OWNERS) → las 60 últimas (con foto salvo img: false), para revisarlas en el escáner
 *   POST /lecturas/borrar { device, id } (solo Yomer: OWNERS)
 *   POST /lecturas/tiempo { device, mode, outcome, ms, torch } → una fila mínima por pulsación (sin foto), para las
 *                         métricas de lectura; se guardan las 5000 últimas. La lista devuelve el resumen de 30 días (stats).
 *   /lecturas y /lecturas/tiempo aceptan cualquier móvil con id (22 dic: el escáner es para todos). Se guardan como mucho 200 / 5000.
 *   POST /avisos       { device, text, nick, app, os, installed, width } → «Cuéntanos un problema» de la Ayuda (26 dic).
 *                      Cualquier móvil con id; 10 al día por móvil y 100 al día entre todos (si no, 429). No se borran.
 *   POST /avisos/lista { device } (solo Yomer) → los que faltan por mirar
 *   POST /avisos/hecho { device, id } (solo Yomer) → deja de salir en la lista, pero se conserva
 * La API nunca devuelve quién enseñó cada código (los ids de teléfono son llaves del historial).
 * Si alguien se equivoca, se corrige la fila en D1 a mano.
 */
const ORIGINS = ["https://stockito.online", "https://www.stockito.online", "https://yomergonzalez.github.io"];
const CODE_RE = /^(\d{13}|55N[0-9A-Z\-\/.]{1,40})$/;
const CATS = ["original", "vertuo"];
// SHA-256("stockito:" + id) (16 hex) de los móviles que pueden borrar (Carlos, Yomer): mismos que REGISTRAR_DEVICES en la app
const ADMINS = ["ddd24851b9450561", "baf4313df3bd2c5a", "38ba2e4b1ff42cb1", "fb543fb0f549a783", "a0371f83c6622ab8"];
// «Lecturas para revisar» (lista, fotos, métricas y borrar) solo para Yomer (21 dic): su Safari y su app instalada.
// Los demás móviles con acceso siguen enviando lecturas y tiempos, pero no los ven.
const OWNERS = ["38ba2e4b1ff42cb1", "fb543fb0f549a783", "a0371f83c6622ab8"];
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

const DEVICE_RE = /^d[0-9a-z]{8,40}$/;
const isAdmin = async (device) => DEVICE_RE.test(device) && ADMINS.includes(await shortHash(device));
const isOwner = async (device) => /^d[0-9a-z]{8,40}$/.test(device) && OWNERS.includes(await shortHash(device));
const readBody = async (req) => { try { return JSON.parse(await req.text()); } catch { return null; } };
const MAX_IMG = 250000; // ~180 KB de JPEG en base64
const KEEP = 200;
const KEEP_TIMES = 5000;

/* resumen de 30 días por modo: lecturas, fallos, media y mediana de lo que tarda en leer (solo las que leyeron) */
export const summarize = (all, now = Date.now()) => {
  const out = {};
  const rows = all.filter((r) => !r.outcome || r.outcome === "ok" || r.outcome === "fallo"); // «tecleado»/«salida» no son pulsaciones
  for (const mode of ["contar", "registrar"]) {
    const rs = rows.filter((r) => r.mode === mode);
    const ok = rs.filter((r) => r.outcome === "ok").map((r) => r.ms).sort((a, b) => a - b);
    const mid = ok.length ? (ok.length % 2 ? ok[(ok.length - 1) / 2] : (ok[ok.length / 2 - 1] + ok[ok.length / 2]) / 2) : 0;
    out[mode] = {
      n: rs.length,
      fallos: rs.length - ok.length,
      media: ok.length ? Math.round(ok.reduce((a, b) => a + b, 0) / ok.length) : 0,
      mediana: Math.round(mid),
      lentas: ok.filter((ms) => ms > 3000).length,
    };
  }
  out.tras = afterFails(all);
  Object.assign(out, byDay(rows, now));
  return out;
};

/* Por día en hora de Madrid (Yomer, 22 dic: «el total en 30 días no me da mucha utilidad… los datos de hoy de Carlos»):
   pulsaciones, leídas y fallos de cada día con datos (los 8 últimos), y lo mismo para esta semana (lunes a hoy). */
const MADRID = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" });
const whenOf = (r) => Date.parse(String(r.created_at).replace(" ", "T") + "Z") || 0;
const tally = (rs) => {
  const ok = rs.filter((r) => r.outcome === "ok").map((r) => r.ms).sort((a, b) => a - b);
  const mid = ok.length ? (ok.length % 2 ? ok[(ok.length - 1) / 2] : (ok[ok.length / 2 - 1] + ok[ok.length / 2]) / 2) : 0;
  return { n: rs.length, ok: ok.length, fallos: rs.length - ok.length, mediana: Math.round(mid) };
};
export const byDay = (rows, now = Date.now()) => {
  const groups = new Map();
  for (const r of rows) {
    const t = whenOf(r); if (!t) continue;
    const k = MADRID.format(t);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const hoy = MADRID.format(now);
  const wd = (new Date(hoy + "T12:00:00Z").getUTCDay() + 6) % 7; // 0 = lunes
  const lunes = new Date(Date.parse(hoy + "T12:00:00Z") - wd * 86400000).toISOString().slice(0, 10);
  const dias = [...groups.keys()].sort().reverse().slice(0, 8).map((dia) => ({ dia, ...tally(groups.get(dia)) }));
  const semana = tally([...groups].filter(([k]) => k >= lunes && k <= hoy).flatMap(([, rs]) => rs));
  return { hoy, lunes, dias, semana };
};

/* Qué pasó después de cada fallo (Yomer, 22 dic: «saber si al final la logró»). Se mira lo siguiente que pasó en la misma
   visita al escáner (ses) en los 5 minutos siguientes, saltando otros fallos: una lectura buena (probablemente la misma caja:
   no se puede saber seguro), un código escrito a mano, o que salió del escáner. Las filas sin ses (app antigua) van a «sinDato». */
export const afterFails = (rows) => {
  const t = { fallos: 0, leida: 0, escrita: 0, salio: 0, sinDato: 0, cajas: [] };
  const by = new Map(), cost = new Map();
  for (const r of [...rows].sort((a, b) => a.id - b.id)) { if (!r.ses || !["ok", "fallo", "tecleado", "salida"].includes(r.outcome)) continue; if (!by.has(r.ses)) by.set(r.ses, []); by.get(r.ses).push(r); }
  const when = (r) => Date.parse(String(r.created_at).replace(" ", "T") + "Z") || 0;
  for (const r of rows) {
    if (r.outcome !== "fallo") continue;
    t.fallos++;
    const list = r.ses ? by.get(r.ses) : null;
    const i = list ? list.indexOf(r) : -1;
    let next = null;
    for (let j = i + 1; list && i >= 0 && j < list.length; j++) {
      if (when(list[j]) - when(r) > 5 * 60000) break;
      if (list[j].outcome !== "fallo") { next = list[j]; break; }
    }
    const kind = { ok: "leida", tecleado: "escrita", salida: "salio" }[next?.outcome] || "sinDato";
    t[kind]++;
    if ((kind === "leida" || kind === "escrita") && next.code) cost.set(next.code, (cost.get(next.code) || 0) + 1);
  }
  t.cajas = [...cost].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([code, fallos]) => ({ code, fallos }));
  return t;
};

// giro con el que salió la lectura buena: 0 (tal cual), 90, 45 o -45 (escáner, 21 dic)
// giro con el que se leyó (-90…90), o 1 = recuadro ampliado (escáner, 22 dic)
export const whenSent = (v, now = Date.now()) => {
  const t = Date.parse(String(v || ""));
  if (!Number.isFinite(t) || t > now + 60000 || t < now - 3 * 86400000) return null;
  return new Date(t).toISOString().slice(0, 19).replace("T", " ");
};
const rotOf = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= -90 && n <= 90 ? n : 0; };

const lecturas = async (req, env, path) => {
  if (req.method !== "POST") return json(req, { ok: false, error: "Método no permitido" }, 405);
  const body = await readBody(req);
  if (!body) return json(req, { ok: false, error: "JSON no válido" }, 400);
  const device = str(body.device, 41);
  if (!DEVICE_RE.test(device)) return json(req, { ok: false, error: "Sin permiso" }, 403);
  if ((path === "/lecturas/lista" || path === "/lecturas/borrar") && !(await isOwner(device)))
    return json(req, { ok: false, error: "Sin permiso" }, 403);
  if (path === "/lecturas") {
    const img = String(body.img || "");
    if (img && (!img.startsWith("data:image/jpeg;base64,") || img.length > MAX_IMG)) return json(req, { ok: false, error: "Foto no válida" }, 400);
    const outcome = ["ok", "fallo", "nuevo"].includes(body.outcome) ? body.outcome : "fallo";
    const ms = Math.max(0, Math.min(600000, Math.round(Number(body.ms) || 0)));
    await env.DB.prepare("INSERT INTO lecturas (mode, outcome, ms, code, torch, rot, ua, target, nick, img, device_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(str(body.mode, 12), outcome, ms, str(body.code, 60), str(body.torch, 12), rotOf(body.rot), str(body.ua, 200), str(body.target, 120), str(body.nick, 40), img, await shortHash(device)).run();
    await env.DB.prepare(`DELETE FROM lecturas WHERE id NOT IN (SELECT id FROM lecturas ORDER BY id DESC LIMIT ${KEEP})`).run();
    return json(req, { ok: true });
  }
  if (path === "/lecturas/tiempo") {
    // code y ses desde el 22 dic (qué caja se leyó, y en qué visita al escáner); las apps antiguas no los mandan
    // sumado / pendiente (22 dic): cajas pasadas al conteo con «Sumar al conteo» (code = zona) o que quedaban en el escáner
    // al salir de él; en esas filas ms es el número de cajas, no milisegundos
    // error / recarga / desconocido (22 dic): rastro de lo que para el escáner; code = detalle corto (mensaje o código)
    const outcome = ["ok", "fallo", "tecleado", "salida", "sumado", "pendiente", "error", "recarga", "desconocido", "abierto", "cerrado"].includes(body.outcome) ? body.outcome : "fallo";
    const maxMs = outcome === "sumado" || outcome === "pendiente" ? 5000 : 600000;
    const ms = Math.max(0, Math.min(maxMs, Math.round(Number(body.ms) || 0)));
    // filas que se quedaron sin red en el móvil y llegan después: se guardan con su hora (at), si es de los 3 últimos días
    const at = whenSent(body.at);
    await env.DB.prepare("INSERT INTO tiempos (mode, outcome, ms, torch, rot, code, ses, device_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))")
      .bind(body.mode === "registrar" ? "registrar" : "contar", outcome, ms, str(body.torch, 12), rotOf(body.rot), str(body.code, 60), str(body.ses, 24), await shortHash(device), at).run();
    await env.DB.prepare(`DELETE FROM tiempos WHERE id <= (SELECT id FROM tiempos ORDER BY id DESC LIMIT 1 OFFSET ${KEEP_TIMES})`).run();
    return json(req, { ok: true });
  }
  if (path === "/lecturas/lista") {
    // sin fotos (img: false) solo para saber cuántas hay; con fotos al abrir la lista
    const cols = "id, created_at, mode, outcome, ms, code, torch, ua, target, nick" + (body.img === false ? ", '' AS img" : ", img");
    const { results } = await env.DB.prepare(`SELECT ${cols} FROM lecturas ORDER BY id DESC LIMIT 60`).all();
    let stats = null;
    try {
      // los móviles de Yomer (OWNERS) no entran en las cifras (22 dic: «las únicas válidas son las de Carlos»); se siguen guardando
      const t = await env.DB.prepare(`SELECT id, created_at, mode, outcome, ms, code, ses FROM tiempos WHERE created_at >= datetime('now', '-30 days') AND device_hash NOT IN (${OWNERS.map(() => "?").join(", ")})`).bind(...OWNERS).all();
      stats = summarize(t.results);
    } catch {} // sin la tabla tiempos todavía
    return json(req, { ok: true, items: results, stats });
  }
  if (path === "/lecturas/borrar") {
    await env.DB.prepare("DELETE FROM lecturas WHERE id = ?").bind(Math.round(Number(body.id) || 0)).run();
    return json(req, { ok: true });
  }
  return json(req, { ok: false, error: "No existe" }, 404);
};

/* Códigos enseñados por móviles que no son de Carlos ni de Yomer: esperan a que Yomer los apruebe (22 dic) */
const propuestas = async (req, env, path) => {
  if (req.method !== "POST") return json(req, { ok: false, error: "Método no permitido" }, 405);
  const body = await readBody(req);
  if (!body) return json(req, { ok: false, error: "JSON no válido" }, 400);
  if (!(await isOwner(str(body.device, 41)))) return json(req, { ok: false, error: "Sin permiso" }, 403);
  if (path === "/propuestas/lista") {
    const { results } = await env.DB.prepare(
      `SELECT p.id, p.created_at, p.code, p.cat, p.model, p.brand, p.color, p.nick,
              c.model AS now_model, c.brand AS now_brand, c.color AS now_color,
              (SELECT l.img FROM lecturas l WHERE l.code = p.code AND l.device_hash = p.device_hash AND l.outcome = 'nuevo' ORDER BY l.id DESC LIMIT 1) AS img
         FROM propuestas p LEFT JOIN codigos c ON c.code = p.code ORDER BY p.id DESC LIMIT 100`).all();
    return json(req, { ok: true, items: results.map((r) => ({ ...r, img: r.img || "" })) });
  }
  const id = Math.round(Number(body.id) || 0);
  const row = await env.DB.prepare("SELECT * FROM propuestas WHERE id = ?").bind(id).first();
  if (!row) return json(req, { ok: false, error: "Ya no está" }, 404);
  if (path === "/propuestas/aprobar") {
    await env.DB.prepare("INSERT OR REPLACE INTO codigos (code, cat, model, brand, color, nick, device) VALUES (?, ?, ?, ?, ?, ?, '')")
      .bind(row.code, row.cat, row.model, row.brand, row.color, row.nick).run();
    await env.DB.prepare("DELETE FROM propuestas WHERE code = ?").bind(row.code).run();
    return json(req, { ok: true, codes: await listCodes(env.DB) });
  }
  if (path === "/propuestas/rechazar") {
    await env.DB.prepare("DELETE FROM propuestas WHERE id = ?").bind(id).run();
    return json(req, { ok: true });
  }
  return json(req, { ok: false, error: "No existe" }, 404);
};

/* Problemas contados desde la Ayuda (Yomer, 26 dic) */
const avisos = async (req, env, path) => {
  if (req.method !== "POST") return json(req, { ok: false, error: "Método no permitido" }, 405);
  const body = await readBody(req);
  if (!body) return json(req, { ok: false, error: "JSON no válido" }, 400);
  const device = str(body.device, 41);
  if (!DEVICE_RE.test(device)) return json(req, { ok: false, error: "Sin permiso" }, 403);
  if (path === "/avisos") {
    const text = str(body.text, 1000);
    if (!text) return json(req, { ok: false, error: "Falta el texto" }, 400);
    const hash = await shortHash(device);
    const day = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(device_hash = ?), 0) AS mine FROM avisos WHERE created_at >= datetime('now', '-1 day')").bind(hash).first();
    if (day.n >= 100 || day.mine >= 10) return json(req, { ok: false, error: "Demasiados avisos" }, 429);
    await env.DB.prepare("INSERT INTO avisos (text, nick, app, os, installed, width, device_hash) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(text, str(body.nick, 40), str(body.app, 40), str(body.os, 12), body.installed ? 1 : 0, Math.max(0, Math.min(9999, Math.round(Number(body.width) || 0))), hash).run();
    return json(req, { ok: true });
  }
  if (!(await isOwner(device))) return json(req, { ok: false, error: "Sin permiso" }, 403);
  if (path === "/avisos/lista") {
    const { results } = await env.DB.prepare("SELECT id, created_at, text, nick, app, os, installed, width FROM avisos WHERE done = 0 ORDER BY id DESC LIMIT 100").all();
    return json(req, { ok: true, items: results });
  }
  if (path === "/avisos/hecho") {
    await env.DB.prepare("UPDATE avisos SET done = 1 WHERE id = ?").bind(Math.round(Number(body.id) || 0)).run();
    return json(req, { ok: true });
  }
  return json(req, { ok: false, error: "No existe" }, 404);
};

const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
    if (url.pathname.startsWith("/lecturas")) {
      try { return await lecturas(req, env, url.pathname); } catch { return json(req, { ok: false, error: "Error interno" }, 500); }
    }
    if (url.pathname.startsWith("/propuestas/")) {
      try { return await propuestas(req, env, url.pathname); } catch { return json(req, { ok: false, error: "Error interno" }, 500); }
    }
    if (url.pathname === "/avisos" || url.pathname.startsWith("/avisos/")) {
      try { return await avisos(req, env, url.pathname); } catch { return json(req, { ok: false, error: "Error interno" }, 500); }
    }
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
        const device = DEVICE_RE.test(str(body.device, 41)) ? str(body.device, 41) : "";
        if (!(await isAdmin(device))) {
          // otro móvil: lo usa ya en su teléfono, y para los demás queda por aprobar (uno por código y móvil)
          await env.DB.prepare("INSERT OR REPLACE INTO propuestas (code, cat, model, brand, color, nick, device_hash) VALUES (?, ?, ?, ?, ?, ?, ?)")
            .bind(code, t.cat, str(t.model, 60), t.brand, str(t.color, 60), str(body.nick, 40), device ? await shortHash(device) : "").run();
          return json(req, { ok: true, pending: true, codes: await listCodes(env.DB) });
        }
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
        if (!(await isAdmin(device)))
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
