/**
 * Stockito — backend en Google Sheets (Apps Script).
 *
 * Guarda los conteos del historial separados por teléfono. Cada teléfono manda un id al
 * azar ("device") y solo recibe sus propios conteos; el apodo solo se muestra. Así dos
 * personas con el mismo nombre no se ven ni se pisan. Los conteos guardados antes del id
 * (columna Clave = apodo) los recoge una sola vez el teléfono que ya tenía ese apodo
 * ("claim"); un teléfono nuevo nunca los ve. Versiones viejas de la app (sin "device")
 * siguen funcionando por apodo. Pestañas que crea solo:
 *   - "Conteos": una fila por color/producto con cantidad > 0 (para leer y filtrar)
 *   - "Datos":   una fila por conteo con el JSON completo (lo usa la app; no editar)
 *   - "Eventos": registro que solo crece (aperturas, guardados y borrados), para ver el uso.
 *                Nunca se borra nada ahí y la app no lo lee.
 *   - "Códigos": qué máquina es cada código de barras (escáner de /demo/). Lo comparten todos
 *                los teléfonos: el primero que enseña un código lo fija. Si alguien se equivoca,
 *                corrige o borra la fila aquí a mano.
 *
 * Despliegue: Implementar → Nueva implementación → Aplicación web,
 * "Ejecutar como: yo", "Quién tiene acceso: cualquier persona".
 * Pasos completos en sheets/LEEME.md.
 */

const DATA_SHEET = 'Datos';
const ROWS_SHEET = 'Conteos';
const DATA_HEADERS = ['ID', 'Fecha', 'Apodo', 'Clave', 'JSON'];
const ROWS_HEADERS = ['ID', 'Fecha', 'Apodo', 'Categoría', 'Modelo', 'Marca', 'Color', 'Cantidad'];
const EVENTS_SHEET = 'Eventos';
const EVENTS_HEADERS = ['Fecha', 'Apodo', 'Clave', 'Tipo', 'ID', 'Detalle'];
const EVENT_TYPES = ['open'];
const LIST_MAX = 50;
const CODES_SHEET = 'Códigos';
const CODES_HEADERS = ['Código', 'Categoría', 'Modelo', 'Marca', 'Color', 'Fecha', 'Apodo', 'Clave'];

function doGet(e) {
  return handle_((e && e.parameter) || {});
}

function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) {}
  return handle_(body);
}

function handle_(req) {
  try {
    // escáner: la lista de códigos es de todos (no lleva ids de teléfono ni apodos)
    if (req.action === 'codes') return json_({ ok: true, codes: codes_() });
    if (req.action === 'learn') {
      const lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        const added = learn_(req);
        return json_({ ok: true, added: added, codes: codes_() });
      } finally {
        lock.releaseLock();
      }
    }

    const nk = nickKey_(req.nick);
    if (!nk) return json_({ ok: false, error: 'Falta el apodo' });
    const dev = deviceKey_(req.device);
    const key = dev || nk;
    if (req.action === 'list' && !(dev && req.claim)) return json_({ ok: true, entries: list_(key) });

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (req.action === 'list') {
        claim_(nk, dev);
        return json_({ ok: true, entries: list_(key), claimed: true });
      }
      if (req.action === 'save') {
        // se respeta cómo se escribió el apodo al guardar ("Carlos" aunque ahora escriba "carlos")
        const e = req.entry || {};
        const shown = nickKey_(e.nick) === nk ? String(e.nick).trim() : String(req.nick).trim();
        save_(key, shown, e);
        logEvent_(key, shown, 'save', String(e.id || ''), e.usage || {});
        return json_({ ok: true });
      }
      if (req.action === 'delete') {
        remove_(key, String(req.id || ''));
        logEvent_(key, String(req.nick).trim(), 'delete', String(req.id || ''), {});
        return json_({ ok: true });
      }
      if (req.action === 'event') {
        const ev = req.event || {};
        if (EVENT_TYPES.indexOf(ev.type) < 0) return json_({ ok: false, error: 'Evento desconocido' });
        const detail = Object.assign({}, ev);
        delete detail.type;
        logEvent_(key, String(req.nick).trim(), ev.type, '', detail);
        return json_({ ok: true });
      }
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: false, error: 'Acción desconocida' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function list_(key) {
  const sh = sheet_(DATA_SHEET, DATA_HEADERS);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const rows = sh.getRange(2, 1, last - 1, DATA_HEADERS.length).getValues();
  const out = [];
  for (const r of rows) {
    if (String(r[3]) !== key) continue;
    try { out.push(JSON.parse(r[4])); } catch (err) {}
  }
  out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return out.slice(0, LIST_MAX);
}

/* los conteos guardados con el apodo antes de que hubiera id pasan a ser de este teléfono */
function claim_(nk, dev) {
  const sh = sheet_(DATA_SHEET, DATA_HEADERS);
  const last = sh.getLastRow();
  if (last < 2) return;
  const range = sh.getRange(2, 4, last - 1, 1);
  const keys = range.getValues();
  let changed = false;
  for (const k of keys) {
    if (String(k[0]) === nk) { k[0] = dev; changed = true; }
  }
  if (changed) range.setValues(keys);
}

function save_(key, nick, entry) {
  if (!entry || !entry.id || !entry.at) throw new Error('Conteo incompleto');
  const id = String(entry.id);
  remove_(key, id); // guardar es idempotente: reemplaza si ya existía
  const when = new Date(entry.at);
  const lines = Array.isArray(entry.lines) ? entry.lines : [];
  const stored = Object.assign({}, entry, { id: id, nick: nick });
  delete stored.lines;

  sheet_(DATA_SHEET, DATA_HEADERS).appendRow([id, when, safe_(nick), key, JSON.stringify(stored)]);

  const rows = lines.length
    ? lines.map((l) => [id, when, safe_(nick), safe_(l.cat), safe_(l.model), safe_(l.brand), safe_(l.color), Number(l.qty) || 0])
    : [[id, when, safe_(nick), '(vacío)', '', '', '', 0]];
  const sh = sheet_(ROWS_SHEET, ROWS_HEADERS);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, ROWS_HEADERS.length).setValues(rows);
}

/* añade una fila a "Eventos"; el detalle se recorta para que nadie llene la hoja */
function logEvent_(key, nick, type, id, detail) {
  let d = '';
  try { d = JSON.stringify(detail || {}).slice(0, 2000); } catch (err) {}
  sheet_(EVENTS_SHEET, EVENTS_HEADERS).appendRow([new Date(), safe_(nick), key, type, id, d]);
}

function remove_(key, id) {
  if (!id) return;
  const data = sheet_(DATA_SHEET, DATA_HEADERS);
  const found = deleteRows_(data, (r) => String(r[0]) === id && String(r[3]) === key);
  // "Conteos" no tiene la clave: se borran sus filas solo si el conteo era de quien lo pide
  if (!found) return;
  const rows = sheet_(ROWS_SHEET, ROWS_HEADERS);
  deleteRows_(rows, (r) => String(r[0]) === id);
}

function deleteRows_(sh, match) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const values = sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues();
  let n = 0;
  for (let i = values.length - 1; i >= 0; i--) {
    if (match(values[i])) { sh.deleteRow(i + 2); n++; }
  }
  return n;
}

/* { código: { cat, model, brand, color } } desde la pestaña Códigos */
function codes_() {
  const sh = sheet_(CODES_SHEET, CODES_HEADERS);
  const n = sh.getLastRow() - 1;
  const out = {};
  if (n < 1) return out;
  sh.getRange(2, 1, n, 5).getDisplayValues().forEach(function (r) {
    const code = String(r[0]).replace(/^'/, '').trim().toUpperCase();
    if (code && !out[code]) out[code] = { cat: r[1], model: r[2], brand: r[3], color: r[4] };
  });
  return out;
}

/* añade un código nuevo; si ya existe, gana el primero (devuelve false) */
function learn_(req) {
  const code = String(req.code || '').trim().toUpperCase();
  if (!/^(\d{13}|55N[0-9A-Z\-\/.]{1,40})$/.test(code)) throw new Error('Código no válido');
  const t = req.target || {};
  const cut = function (v) { return safe_(String(v == null ? '' : v).slice(0, 60)); };
  if (!t.cat || !t.model || !t.brand) throw new Error('Falta la máquina');
  if (codes_()[code]) return false;
  const nick = String(req.nick || '').trim().slice(0, 40);
  const key = deviceKey_(req.device) || nickKey_(nick);
  // el código va como texto (con ') para que el Sheet no lo convierta en número
  sheet_(CODES_SHEET, CODES_HEADERS).appendRow(["'" + code, cut(t.cat), cut(t.model), cut(t.brand), cut(t.color), new Date(), safe_(nick), key]);
  return true;
}

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* apodo sin mayúsculas/espacios sobrantes: "Carlos " y "carlos" son el mismo */
function nickKey_(nick) {
  return String(nick || '').trim().toLowerCase().replace(/^'/, '');
}

/* id del teléfono: "d" + letras/números; cualquier otra cosa se ignora (y se usa el apodo) */
function deviceKey_(device) {
  const d = String(device || '').trim();
  return /^d[0-9a-z]{8,40}$/.test(d) ? 'id:' + d : '';
}

/* evita que un texto que empieza por = + - @ se ejecute como fórmula */
function safe_(v) {
  const s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
