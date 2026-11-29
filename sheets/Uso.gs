/**
 * Stockito — vista "Uso semanal" (solo para el dueño de la hoja).
 *
 * Lee la pestaña "Datos" y escribe una pestaña "Uso semanal" con:
 *   1. Un resumen por apodo: primer y último conteo, semanas activas, total y si ha vuelto.
 *   2. Una tabla semana × apodo con cuántos conteos guardó cada uno esa semana.
 *   3. Los últimos conteos uno a uno: día, hora, unidades, productos y cómo se hizo
 *      (minutos, cambios, deshacer, cómo se envió, móvil, recorrido, tiempo por sección, scroll…).
 *   4. Patrones: qué modelos se tocan, en qué orden y cuáles se cuentan primero. Lo de "cómo se hizo" solo existe
 *      en conteos guardados con la versión de la app del 28/11/2026 o posterior.
 * Si existe la pestaña "Eventos" (Code.gs nuevo), también cuenta aperturas y borrados.
 *
 * No toca la aplicación web ni sus datos: no hace falta volver a implementar nada.
 * Se actualiza desde el menú "Stockito → Actualizar uso semanal" (aparece al abrir la hoja),
 * o solo cada lunes si ejecutas una vez `activarUsoSemanalAutomatico`.
 * Pasos en sheets/LEEME.md.
 *
 * Ojo: un conteo borrado desde la app desaparece de "Datos"; solo queda su rastro en "Eventos".
 */

const USO_SHEET = 'Uso semanal';
const USO_DAY_MS = 24 * 60 * 60 * 1000;
const USO_LAST_MAX = 100;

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
  const rows = data && data.getLastRow() >= 2 ? data.getRange(2, 1, data.getLastRow() - 1, 5).getValues() : [];
  const conteos = ss.getSheetByName('Conteos');
  const lines = {}; // ID -> filas de producto con cantidad > 0
  if (conteos && conteos.getLastRow() >= 2) {
    for (const r of conteos.getRange(2, 1, conteos.getLastRow() - 1, 8).getValues()) {
      if (Number(r[7]) > 0) lines[String(r[0])] = (lines[String(r[0])] || 0) + 1;
    }
  }
  const evSheet = ss.getSheetByName('Eventos');
  const events = evSheet && evSheet.getLastRow() >= 2 ? evSheet.getRange(2, 1, evSheet.getLastRow() - 1, 4).getValues() : [];
  const table = usoTable_(rows, tz, new Date(), lines, events);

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
 * rows: filas de "Datos" [ID, Fecha, Apodo, Clave, JSON]; lines: ID -> nº de productos contados;
 * events: filas de "Eventos" [Fecha, Apodo, Clave, Tipo].
 * Devuelve una matriz lista para pegar.
 * Separado de la hoja para poder probarlo fuera de Apps Script.
 */
function usoTable_(rows, tz, now, lines, events) {
  lines = lines || {};
  events = events || [];
  const DAYS = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const counts = []; // un elemento por conteo, para la sección 3
  const paths = {}; // modelo -> { counts, pos, first }: en cuántos conteos se tocó y en qué orden
  let pathCounts = 0;
  const byNick = {}; // clave -> { name, weeks: { lunes: n }, first, last, total }
  for (const r of rows) {
    const when = r[1] instanceof Date ? r[1] : new Date(r[1]);
    const key = String(r[3] || '').trim();
    if (!key || isNaN(when.getTime())) continue;
    const n = byNick[key] || (byNick[key] = { name: String(r[2] || key).replace(/^'/, ''), weeks: {}, first: when, last: when, total: 0, units: 0, days: {}, hours: {}, minutes: [], vias: {}, os: {}, installed: 0, withUsage: 0, opens: 0, deletes: 0, secs: {}, scroll: [] });
    let e = {};
    try { e = JSON.parse(r[4] || '{}'); } catch (err) {}
    const units = Number(e.total) || 0;
    const day = Number(Utilities.formatDate(when, tz, 'u'));
    const hour = Number(Utilities.formatDate(when, tz, 'HH'));
    n.units += units;
    n.days[day] = (n.days[day] || 0) + 1;
    n.hours[hour] = (n.hours[hour] || 0) + 1;
    const u = e.usage || null;
    if (u) {
      n.withUsage++;
      if (u.minutes != null && u.minutes >= 0) n.minutes.push(Number(u.minutes));
      for (const v of u.via || []) n.vias[v] = (n.vias[v] || 0) + 1;
      if (u.os) n.os[u.os] = (n.os[u.os] || 0) + 1;
      if (u.installed) n.installed++;
      for (const k in u.secs || {}) n.secs[k] = (n.secs[k] || 0) + (Number(u.secs[k]) || 0);
      if (u.maxScroll) n.scroll.push(Number(u.maxScroll));
      (u.path || []).forEach((m, i) => {
        const st = paths[m] || (paths[m] = { counts: 0, pos: 0, first: 0 });
        st.counts++; st.pos += i + 1; if (i === 0) st.first++;
      });
      if (u.path) pathCounts++;
    }
    counts.push({ when, key, units, products: lines[String(r[0])] || 0, extras: Number(e.extrasTotal) || 0, day, u });
    const wk = usoMonday_(when, tz);
    n.weeks[wk] = (n.weeks[wk] || 0) + 1;
    n.total++;
    if (when < n.first) n.first = when;
    if (when > n.last) { n.last = when; n.name = String(r[2] || key).replace(/^'/, ''); }
  }

  for (const ev of events) {
    const n = byNick[String(ev[2] || '').trim()];
    if (!n) continue; // apodos que abren pero nunca guardaron: se ven en "Eventos"
    if (ev[3] === 'open') n.opens++;
    if (ev[3] === 'delete') n.deletes++;
  }

  const nicks = Object.keys(byNick).sort((a, b) => byNick[b].last - byNick[a].last);
  const fmt = (d) => Utilities.formatDate(d, tz, 'dd/MM/yyyy');
  const out = [];
  const header = (r) => { r.isHeader = true; return r; };

  out.push(['Uso semanal de Stockito · actualizado ' + Utilities.formatDate(now, tz, 'dd/MM/yyyy HH:mm')]);
  out.push([]);
  out.push(header(['Apodo', 'Primer conteo', 'Último conteo', 'Semanas activas', 'Conteos', '¿Ha vuelto?',
    'Días desde el último', 'Unidades por conteo', 'Día habitual', 'Hora habitual',
    'Minutos por conteo (mediana)', 'Envío habitual', 'App instalada', 'Móvil', 'Aperturas', 'Borrados',
    'Sección con más tiempo', 'Hasta dónde baja (mediana %)']));
  const median = (a) => { if (!a.length) return ''; const b = a.slice().sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const top = (o) => Object.keys(o).sort((a, b) => o[b] - o[a] || a - b)[0];
  for (const k of nicks) {
    const n = byNick[k];
    const weeks = Object.keys(n.weeks).length;
    const h = Number(top(n.hours));
    out.push([n.name, fmt(n.first), fmt(n.last), weeks, n.total, weeks >= 2 ? 'Sí' : 'No',
      Math.floor((now - n.last) / USO_DAY_MS), Math.round(n.units / n.total), DAYS[top(n.days)],
      ('0' + h).slice(-2) + ':00–' + ('0' + ((h + 1) % 24)).slice(-2) + ':00',
      median(n.minutes), top(n.vias) || '', n.withUsage ? (n.installed === n.withUsage ? 'Sí' : n.installed ? 'A veces' : 'No') : '',
      top(n.os) || '', n.opens || '', n.deletes || '',
      top(n.secs) || '', median(n.scroll)]);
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
  // patrones: qué modelos se tocan, en qué orden, cuáles se cuentan primero
  const models = Object.keys(paths).sort((a, b) => paths[b].counts - paths[a].counts);
  if (models.length) {
    out.push([]);
    out.push(header(['Modelo (todos los apodos)', 'Conteos en que se tocó', '% de conteos', 'Posición media', 'Veces que fue el primero']));
    for (const m of models) {
      const st = paths[m];
      out.push([m, st.counts, Math.round((st.counts / pathCounts) * 100), Math.round((st.pos / st.counts) * 10) / 10, st.first]);
    }
  }

  // 3. últimos conteos, del más reciente al más antiguo
  if (counts.length) {
    out.push([]);
    out.push(header(['Últimos conteos', 'Apodo', 'Día', 'Hora', 'Unidades', 'Productos distintos', 'Unidades en "otros"',
      'Minutos', 'Cómo se envió', 'Cambios', 'Escritos a mano', 'Deshacer', 'Modelos revisados', 'Siguió un conteo anterior', 'Móvil', 'Instalada', 'Versión',
      'Recorrido (orden en que tocó los modelos)', 'Segundos por sección', 'Saltos con los accesos rápidos', 'Hasta dónde bajó (%)']));
    counts.sort((a, b) => b.when - a.when);
    for (const c of counts.slice(0, USO_LAST_MAX)) {
      const u = c.u || {};
      out.push([fmt(c.when), byNick[c.key].name, DAYS[c.day], Utilities.formatDate(c.when, tz, 'HH:mm'), c.units, c.products, c.extras].concat(c.u ? [
        u.minutes == null ? '' : u.minutes, (u.via || []).join(' → '), u.edits || 0, u.typed || 0, u.undos || 0,
        u.models ? (u.reviewed || 0) + '/' + u.models : '', u.loadedFrom ? 'Sí' : 'No', u.os || '', u.installed ? 'Sí' : 'No', u.app || '',
        (u.path || []).join(' → '), Object.keys(u.secs || {}).map((k) => k + ' ' + u.secs[k] + 's').join(' · '),
        u.jumps == null ? '' : u.jumps, u.maxScroll == null ? '' : u.maxScroll,
      ] : []));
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
