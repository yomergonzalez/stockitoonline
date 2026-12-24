// @ts-nocheck
/* Lectura del recuadro: qué recortes se prueban y en qué orden. Sin React ni cámara, para que los tests con fotos reales
   (src/__tests__/fotos.test.ts) pasen por el mismo camino que el escáner. */
import { acceptCode } from "./codes";
import { readThinEan } from "./eanFino";
import { readBlurryEan } from "./eanBorroso";
import { OWN, vetEan } from "./ownReaders";

// intentos extra cuando el recuadro tal cual no lee, por turnos (dos por fotograma). 22 dic (Yomer): con solo 90/45/-45
// fallaban las etiquetas a ~20-25° y ~65-75°; «zoom» = recuadro ampliado para códigos pequeños (caja lejos); «blur» = lector
// de códigos pequeños o borrosos (eanBorroso, ~60 ms), una vez por vuelta; «known» = ¿es uno de los EAN de la lista?
// (eanConocido, ~150 ms) y «sku» = 55N… y (01)… borrosos (code128Borroso, ~200 ms), dos veces por vuelta y nunca en el mismo fotograma
export const EXTRA_STEPS = ["known", 90, "sku", 67, "zoom", -67, "blur", 45, "known", -45, "sku", 22, -22, "wide"];
// con segundo hilo: los propios (lentos) van allí y aquí solo los recortes, uno por fotograma, mientras el hilo trabaja
const HELPER_STEPS = ["known", "sku", "known", "blur"], CROP_STEPS = EXTRA_STEPS.filter((s) => !OWN[s]);
const STEP_LOG = { zoom: 1, wide: 0, blur: 2, known: 3, sku: 4 }; // cómo se guarda en «rot» (tiempos/lecturas): 1 = ampliado, 2 = borroso, 3 = conocido, 4 = 55N/(01)

/* canvasFor(nombre) → lienzo reutilizable · detect(lienzo) → códigos (ZXing) · zbar(lienzo) → códigos (ZBar) · isKnown(código) → ¿está en la lista?
   knownCodes() → todos los códigos de la lista · helper = segundo hilo (readerHelper.ts), opcional: sin él, todo va seguido como antes */
export const makeBoxReader = ({ canvasFor, detect, zbar, isKnown, knownCodes = () => [], helper = null }) => {
  // un lienzo por tipo de recorte, para no cambiar de tamaño (y reservar memoria) varias veces por fotograma
  const mk = (name) => { const c = canvasFor(name); return [c, c.getContext("2d", { willReadFrequently: true })]; };
  const [canvas, ctx] = mk("box"), [cR, xR] = mk("rot"), [cZ, xZ] = mk("zoom"), [cW, xW] = mk("wide");
  const size = (c, w, h) => { if (c.width !== w) c.width = w; if (c.height !== h) c.height = h; };
  let n = 0, frame = 0, nh = 0;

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
  const vet = (code, img, second) => vetEan(code, img, eans(), second);
  const bars = async (c) => {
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
  // las fotos guardadas a 480 px se amplían; la cámara da ~1000 px y va tal cual
  const ownImg = () => {
    if (canvas.width >= 700) return ctx.getImageData(0, 0, canvas.width, canvas.height);
    size(cZ, canvas.width * 2, canvas.height * 2);
    xZ.imageSmoothingQuality = "high";
    xZ.drawImage(canvas, 0, 0, cZ.width, cZ.height);
    return xZ.getImageData(0, 0, cZ.width, cZ.height);
  };
  const tryStep = (v, area, step) => (OWN[step] ? OWN[step](ownImg(), eans()) : step === "wide" ? wide(v, area) : step === "zoom" ? zoomed(v, area) : rotated(v, area, step));

  /* lo mismo repartido en dos hilos: no se espera al otro; lo que lea se recoge en cuanto está. Cada lectura es de un fotograma
     distinto (si no, la doble lectura no protegería) y de esta misma pulsación (si no, contaría la caja anterior) */
  const readShared = async (v, area, h) => {
    const now = frame;
    const take = () => {
      const r = helper.take();
      if (!r?.code || r.h !== h || (h && r.frame <= (h.hit || 0))) return null;
      if (h) { h.hit = r.frame; h.stick = r.step; h.rot = STEP_LOG[r.step]; }
      return r.code;
    };
    const mine = (code, step) => { if (h) { h.hit = now; h.rot = step == null ? 0 : STEP_LOG[step] ?? step; if (step != null) h.stick = step; } return code; };
    const send = () => { if (helper.free()) { const step = OWN[h?.stick] ? h.stick : HELPER_STEPS[nh++ % HELPER_STEPS.length]; helper.send(step, ownImg(), eans(), { h, frame: now, step }); } };
    const before = take();
    if (before) { send(); return before; }
    const stick = h?.stick != null && !OWN[h.stick] ? h.stick : null;
    let code = stick != null ? await tryStep(v, area, stick) : null;
    if (code) return mine(code, stick);
    // al hilo se le manda antes de leer aquí, para que trabajen a la vez; en el primer fotograma no: las fáciles salen solas y copiar cuesta
    const hard = h?.missed || !h;
    if (hard) send();
    if ((code = await read(canvas, ctx))) return mine(code);
    if (!hard) { h.missed = true; send(); }
    const step = CROP_STEPS[n++ % CROP_STEPS.length];
    if (step !== stick && (code = await tryStep(v, area, step))) return mine(code, step);
    return null;
  };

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
      frame++;
      if (helper?.ready()) return readShared(v, area, h);
      let code = null, rot = 0;
      // si un intento extra ya leyó en esta pulsación, se repite primero para confirmar enseguida (doble lectura)
      if (h?.stick != null) { code = await tryStep(v, area, h.stick); if (code) rot = STEP_LOG[h.stick] ?? h.stick; }
      if (!code) code = await read(canvas, ctx);
      // dos intentos extra en cada fotograma fallido, por turnos (EXTRA_STEPS): cada uno vuelve cada 5–7 fotogramas
      for (let i = 0; !code && i < 2; i++) {
        const step = EXTRA_STEPS[n++ % EXTRA_STEPS.length];
        if (step === h?.stick) continue;
        code = await tryStep(v, area, step);
        if (code) { rot = STEP_LOG[step] ?? step; if (h) h.stick = step; }
      }
      if (h && code) h.rot = rot; // si la lectura buena salió girada, para medirlo
      return code;
    },
  };
};
