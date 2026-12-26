// @ts-nocheck
/* Qué códigos acepta el escáner. En su propio archivo, sin la app, porque también lo usa el hilo de lectura (readerWorker.ts). */

/* Qué lee: EAN-13 siempre; Code 128 / Code 39 / DataMatrix si empieza por 55N, o si es un GS1 con (01) GTIN
   (p. ej. la Pixie De'Longhi EN 127.BL: «(01)07630751764932(10)6047T10801» → EAN 7630751764932). Nada más. */
export const FORMATS = ["ean_13", "code_128", "code_39", "data_matrix"];
const eanOk = (v) => {
  const d = v.split("").map(Number);
  const sum = d.slice(0, -1).reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === d[d.length - 1];
};
/* GTIN dentro de un GS1-128 / GS1 DataMatrix: AI 01 + 14 dígitos. Si empieza por 0 es un EAN-13. */
export const gs1Gtin = (raw) => {
  const v = String(raw || "").replace(/^\][A-Za-z]\d/, "").replace(/^[\x1d\s]+/, "").replace(/\s/g, "");
  const m = /^\(01\)(\d{14})/.exec(v) || /^01(\d{14})/.exec(v);
  if (!m || !eanOk(m[1])) return null;
  return m[1][0] === "0" ? m[1].slice(1) : m[1];
};
export const acceptCode = (format, raw) => {
  const v = String(raw || "").trim();
  if (format === "ean_13") return /^\d{13}$/.test(v) ? v : null;
  // SKU de De'Longhi: «55N0000078», a veces con sufijo de lote («55N0000078-S660504», Carlos 22 dic): solo cuenta el SKU
  const sku = /^55N\d+/i.exec(v);
  if (sku) return sku[0].toUpperCase();
  return format === "code_39" ? null : gs1Gtin(v);
};

/* el worker de Stockito (carpeta worker/): lista de códigos, lecturas y avisos */
export const CODES_API = "https://stockito-api.yomerg.workers.dev";
