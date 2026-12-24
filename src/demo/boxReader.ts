// @ts-nocheck
/* Lectura del recuadro: qué recortes se prueban y en qué orden. Sin React ni cámara, para que los tests con fotos reales
   (src/__tests__/fotos.test.ts) pasen por el mismo camino que el escáner. */
import { acceptCode } from "./scanLogic";
import { readThinEan } from "./eanFino";
import { readBlurryEan } from "./eanBorroso";
import { checkNewEan, readKnownEan } from "./eanConocido";
import { readBlurry128 } from "./code128Borroso";

// intentos extra cuando el recuadro tal cual no lee, por turnos (dos por fotograma). 22 dic (Yomer): con solo 90/45/-45
// fallaban las etiquetas a ~20-25° y ~65-75°; «zoom» = recuadro ampliado para códigos pequeños (caja lejos); «blur» = lector
// de códigos pequeños o borrosos (eanBorroso, ~60 ms), una vez por vuelta; «known» = ¿es uno de los EAN de la lista?
// (eanConocido, ~150 ms) y «sku» = 55N… y (01)… borrosos (code128Borroso, ~200 ms), dos veces por vuelta y nunca en el mismo fotograma
export const EXTRA_STEPS = ["known", 90, "sku", 67, "zoom", -67, "blur", 45, "known", -45, "sku", 22, -22, "wide"];
// el lector de siempre: sin ZBar ni «blur». Lo usan todos menos quien active «Lector nuevo» (botón de los móviles de Yomer, 24 dic)
export const OLD_STEPS = [90, 67, "zoom", -67, 45, -45, 22, -22, "wide"];
const STEP_LOG = { zoom: 1, wide: 0, blur: 2, known: 3, sku: 4 }; // cómo se guarda en «rot» (tiempos/lecturas): 1 = ampliado, 2 = borroso, 3 = conocido, 4 = 55N/(01)

/* canvasFor(nombre) → lienzo reutilizable · detect(lienzo) → códigos (ZXing) · zbar(lienzo) → códigos (ZBar) · isKnown(código) → ¿está en la lista?
   knownCodes() → todos los códigos de la lista
   isNew() → ¿lector nuevo (ZBar + borrosos) o el de siempre? Se puede cambiar sin crear otro lector */
export const makeBoxReader = ({ canvasFor, detect, zbar, isKnown, knownCodes = () => [], isNew = () => true }) => {
  // un lienzo por tipo de recorte, para no cambiar de tamaño (y reservar memoria) varias veces por fotograma
  const mk = (name) => { const c = canvasFor(name); return [c, c.getContext("2d", { willReadFrequently: true })]; };
  const [canvas, ctx] = mk("box"), [cR, xR] = mk("rot"), [cZ, xZ] = mk("zoom"), [cW, xW] = mk("wide");
  const size = (c, w, h) => { if (c.width !== w) c.width = w; if (c.height !== h) c.height = h; };
  let n = 0;

  // solo cuentan los códigos que aceptamos: el número de serie («260 …») u otras barras de la etiqueta no deben
  // cortar la búsqueda ni fijar un giro (22 dic: lecturas de 2–6 s con la etiqueta de lado)
  // si en el mismo fotograma salen dos códigos distintos (22 dic: el lector a veces da un EAN falso con dígito de
  // control válido junto al bueno), se prefiere uno ya conocido
  const good = (list) => {
    const ok = list.map((b) => acceptCode(b.format, b.rawValue)).filter(Boolean);
    return ok.find((c) => isKnown(c)) || ok[0] || null;
  };
  /* ZBar primero: en las 62 fotos no dio ningún código falso. ZXing queda para lo que ZBar no lee (DataMatrix, 55N y (01) difíciles)
     y sus EAN solo valen si ya están en la lista: se inventa números con dígito de control válido (24 dic 2026) */
  const pixels = (c) => c.getContext("2d").getImageData(0, 0, c.width, c.height);
  const eans = () => knownCodes().filter((c) => /^\d{13}$/.test(c));
  /* un EAN que no está en la lista se comprueba antes de creerlo: o la etiqueta se parece de verdad a ese código (y no a uno
     conocido), o dos lectores distintos dicen lo mismo. Con la brida encima, uno solo se inventaba códigos (24 dic, iPhone) */
  const vet = (code, img, second) => {
    if (!code || !isNew() || isKnown(code)) return code;
    return checkNewEan(img, code, eans()) || (second(img) === code ? code : null);
  };
  const bars = async (c) => {
    if (!isNew()) return good(await detect(c));
    const list = await zbar(c), ean = list.find((b) => b.format === "ean_13" && !isKnown(b.rawValue));
    const sure = good(list.filter((b) => b !== ean)) || (ean && vet(ean.rawValue, pixels(c), readThinEan));
    return sure || good((await detect(c)).filter((b) => b.format !== "ean_13" || isKnown(b.rawValue)));
  };
  // antes que nadie, el lector propio (~15 ms): lee también las etiquetas De'Longhi de barras finas
  const read = async (c, x) => {
    const img = x.getImageData(0, 0, c.width, c.height);
    return vet(readThinEan(img), img, readBlurryEan) || bars(c);
  };

  /* v = vídeo (o foto); area = { sx, sy, sw, sh } del recuadro y { fx, fw } del ancho completo visible, en píxeles de v */
  // recorte girado: un cuadrado centrado en el recuadro, girado para poner las barras en horizontal
  const rotated = (v, { sx, sy, sw, sh }, angle) => {
    const side = sw, k = Math.min(1, 900 / side), out = Math.round(side * k);
    size(cR, out, out); xR.clearRect(0, 0, out, out);
    xR.save();
    xR.translate(out / 2, out / 2); xR.rotate((-angle * Math.PI) / 180); xR.scale(k, k);
    xR.drawImage(v, sx + sw / 2 - side / 2, sy + sh / 2 - side / 2, side, side, -side / 2, -side / 2, side, side);
    xR.restore();
    return read(cR, xR);
  };
  // ampliado: el recuadro a 1,5× con suavizado. Códigos pequeños (caja lejos, 22 dic, Carlos) que tal cual no se leen
  const zoomed = (v, { sx, sy, sw, sh }) => {
    const k = Math.min(1.5, 1600 / sw);
    size(cZ, Math.round(sw * k), Math.round(sh * k));
    xZ.imageSmoothingQuality = "high";
    xZ.drawImage(v, sx, sy, sw, sh, 0, 0, cZ.width, cZ.height);
    return bars(cZ);
  };
  const wide = (v, { sy, sh, fx, fw }) => {
    size(cW, fw, Math.round(sh));
    xW.drawImage(v, fx, sy, fw, sh, 0, 0, cW.width, cW.height);
    return bars(cW);
  };
  const OWN = { // lectores propios sobre el recuadro ya copiado
    blur: (img) => vet(readBlurryEan(img), img, readThinEan),
    known: (img) => readKnownEan(img, eans()),
    sku: (img) => { const v = readBlurry128(img); return v && acceptCode("code_128", v.replace(/^\x1d(?=55N)/, "")); },
  };
  // las fotos guardadas a 480 px se amplían; la cámara da ~1000 px y va tal cual
  const own = async (step) => {
    if (canvas.width >= 700) return OWN[step](ctx.getImageData(0, 0, canvas.width, canvas.height));
    size(cZ, canvas.width * 2, canvas.height * 2);
    xZ.imageSmoothingQuality = "high";
    xZ.drawImage(canvas, 0, 0, cZ.width, cZ.height);
    return OWN[step](xZ.getImageData(0, 0, cZ.width, cZ.height));
  };
  const tryStep = (v, area, step) => (OWN[step] ? own(step) : step === "wide" ? wide(v, area) : step === "zoom" ? zoomed(v, area) : rotated(v, area, step));

  return {
    canvas, ctx,
    // copia el recuadro al lienzo; va antes de readFrame y de tryBox
    grab: (v, { sx, sy, sw, sh }) => {
      size(canvas, Math.round(sw), Math.round(sh));
      ctx.drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    },
    tryBox: () => read(canvas, ctx),
    tryStep,
    /* un fotograma del escáner. h = pulsación en curso; recuerda en h.stick el intento extra que leyó */
    readFrame: async (v, area, h) => {
      let code = null, rot = 0;
      // si un intento extra ya leyó en esta pulsación, se repite primero para confirmar enseguida (doble lectura)
      if (h?.stick != null) { code = await tryStep(v, area, h.stick); if (code) rot = STEP_LOG[h.stick] ?? h.stick; }
      if (!code) code = await read(canvas, ctx);
      // dos intentos extra en cada fotograma fallido, por turnos (EXTRA_STEPS): cada uno vuelve cada 5–7 fotogramas
      const steps = isNew() ? EXTRA_STEPS : OLD_STEPS;
      for (let i = 0; !code && i < 2; i++) {
        const step = steps[n++ % steps.length];
        if (step === h?.stick) continue;
        code = await tryStep(v, area, step);
        if (code) { rot = STEP_LOG[step] ?? step; if (h) h.stick = step; }
      }
      if (h && code) h.rot = rot; // si la lectura buena salió girada, para medirlo
      return code;
    },
  };
};
