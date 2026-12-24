// @ts-nocheck
/* Los tres lectores propios lentos (eanBorroso, eanConocido, code128Borroso) sobre una imagen ya recortada. No tocan lienzos ni
   la página: valen igual en el hilo principal y en readerWorker.ts. */
import { acceptCode } from "./codes";
import { readThinEan } from "./eanFino";
import { readBlurryEan } from "./eanBorroso";
import { checkNewEan, readKnownEan } from "./eanConocido";
import { readBlurry128 } from "./code128Borroso";

// «8004399…» (De'Longhi) con las barras finas y borrosas se ve igual que «7004396…», y checkNewEan también lo daba por bueno: 24 de los
// 25 códigos nuevos inventados que aceptaba en etiquetas dibujadas (24 dic). Ninguna máquina empieza así: 700 es Noruega
const MIRAGE = "7004396";

/* un EAN que no está en la lista se comprueba antes de creerlo: o la etiqueta se parece de verdad a ese código (y no a uno
   conocido), o dos lectores distintos dicen lo mismo. Con la brida encima, uno solo se inventaba códigos (24 dic, iPhone) */
export const vetEan = (code, img, eans, second) => {
  if (!code || eans.includes(code)) return code;
  if (code.startsWith(MIRAGE)) return null;
  return checkNewEan(img, code, eans) || (second(img) === code ? code : null);
};
export const OWN = {
  blur: (img, eans) => vetEan(readBlurryEan(img), img, eans, readThinEan),
  known: (img, eans) => readKnownEan(img, eans),
  sku: (img) => { const v = readBlurry128(img); return v && acceptCode("code_128", v.replace(/^\x1d(?=55N)/, "")); },
};
