/**
 * Stockito — vista "Uso semanal" (solo para el dueño de la hoja).
 *
 * Lee la pestaña "Datos" y escribe una pestaña "Uso semanal" con:
 *   1. Un resumen por apodo: primer y último conteo, semanas activas, total y si ha vuelto.
 *   2. Una tabla semana × apodo con cuántos conteos guardó cada uno esa semana.
 *
 * No toca la aplicación web ni sus datos: no hace falta volver a implementar nada.
 * Se actualiza desde el menú "Stockito → Actualizar uso semanal" (aparece al abrir la hoja),
 * o solo cada lunes si ejecutas una vez `activarUsoSemanalAutomatico`.
 * Pasos en sheets/LEEME.md.
 *
 * Ojo: un conteo borrado desde la app desaparece de "Datos", así que tampoco cuenta aquí.
 */

const USO_SHEET = 'Uso semanal';
const USO_DAY_MS = 24 * 60 * 60 * 1000;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Stockito')
    .addItem('Actualizar uso semanal', 'actualizarUsoSemanal')
    .addToUi();
}

function actualizarUsoSemanal() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone();
  const data = ss.getSheetByName('Datos');
  const rows = data && data.getLastRow() >= 2 ? data.getRange(2, 1, data.getLastRow() - 1, 4).getValues() : [];
  const table = usoTable_(rows, tz, new Date());

  let sh = ss.getSheetByName(USO_SHEET);
  if (!sh) sh = ss.insertSheet(USO_SHEET);
  sh.clear();
  const width = Math.max.apply(null, table.map((r) => r.length));
  const padded = table.map((r) => r.concat(new Array(width - r.length).fill('')));
  sh.getRange(1, 1, padded.length, width).setValues(padded);
  sh.getRange(1, 1).setFontWeight('bold');
  table.forEach((r, i) => { if (r.isHeader) sh.getRange(i + 1, 1, 1, width).setFontWeight('bold'); });
  sh.setFrozenColumns(1);
}

/* Ejecutar UNA vez desde el editor: actualiza la vista solo cada lunes temprano. */
function activarUsoSemanalAutomatico() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'actualizarUsoSemanal')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('actualizarUsoSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).create();
}

/**
 * rows: filas de "Datos" [ID, Fecha, Apodo, Clave]. Devuelve una matriz lista para pegar.
 * Separado de la hoja para poder probarlo fuera de Apps Script.
 */
function usoTable_(rows, tz, now) {
  const byNick = {}; // clave -> { name, weeks: { lunes: n }, first, last, total }
  for (const r of rows) {
    const when = r[1] instanceof Date ? r[1] : new Date(r[1]);
    const key = String(r[3] || '').trim();
    if (!key || isNaN(when.getTime())) continue;
    const n = byNick[key] || (byNick[key] = { name: String(r[2] || key).replace(/^'/, ''), weeks: {}, first: when, last: when, total: 0 });
    const wk = usoMonday_(when, tz);
    n.weeks[wk] = (n.weeks[wk] || 0) + 1;
    n.total++;
    if (when < n.first) n.first = when;
    if (when > n.last) { n.last = when; n.name = String(r[2] || key).replace(/^'/, ''); }
  }

  const nicks = Object.keys(byNick).sort((a, b) => byNick[b].last - byNick[a].last);
  const fmt = (d) => Utilities.formatDate(d, tz, 'dd/MM/yyyy');
  const out = [];
  const header = (r) => { r.isHeader = true; return r; };

  out.push(['Uso semanal de Stockito · actualizado ' + Utilities.formatDate(now, tz, 'dd/MM/yyyy HH:mm')]);
  out.push([]);
  out.push(header(['Apodo', 'Primer conteo', 'Último conteo', 'Semanas activas', 'Conteos', '¿Ha vuelto?']));
  for (const k of nicks) {
    const n = byNick[k];
    const weeks = Object.keys(n.weeks).length;
    out.push([n.name, fmt(n.first), fmt(n.last), weeks, n.total, weeks >= 2 ? 'Sí' : 'No']);
  }
  if (!nicks.length) out.push(['(todavía no hay conteos guardados)']);

  // semanas desde la primera con datos hasta la actual, sin huecos (una semana vacía también dice algo)
  const allWeeks = [].concat.apply([], nicks.map((k) => Object.keys(byNick[k].weeks))).sort();
  if (allWeeks.length) {
    out.push([]);
    out.push(header(['Semana (lunes)'].concat(nicks.map((k) => byNick[k].name), ['Apodos activos'])));
    const end = usoMonday_(now, tz);
    for (let wk = allWeeks[allWeeks.length - 1] > end ? allWeeks[allWeeks.length - 1] : end; wk >= allWeeks[0]; wk = usoShift_(wk, -7)) {
      const counts = nicks.map((k) => byNick[k].weeks[wk] || 0);
      const label = wk.split('-').reverse().join('/');
      out.push([label].concat(counts.map((c) => c || ''), [counts.filter((c) => c > 0).length]));
    }
  }
  return out;
}

/* lunes de la semana de `d` en la zona horaria de la hoja, como 'yyyy-MM-dd' */
function usoMonday_(d, tz) {
  const ymd = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  const dow = Number(Utilities.formatDate(d, tz, 'u')); // 1 = lunes … 7 = domingo
  return usoShift_(ymd, -(dow - 1));
}

function usoShift_(ymd, days) {
  const p = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(p[0], p[1] - 1, p[2]) + days * USO_DAY_MS);
  return t.toISOString().slice(0, 10);
}
