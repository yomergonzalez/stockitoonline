// @ts-nocheck
/* Busca en la etiqueta uno de los EAN que ya están en la lista (24 dic 2026). Los otros lectores descifran cifra a cifra y
   después miran si el número existe. Este va al revés: dibuja cada código conocido como lo vería la cámara (tinta normal, fina
   como la de De'Longhi, gorda; más o menos borroso) y mira cuál se parece. Con unas 50 etiquetas posibles hace falta mucha
   menos nitidez que para distinguir entre todas. Para no confundir una caja nueva con una conocida que se le parezca, cada
   cifra tiene que ganar también a las otras nueve: dos EAN válidos siempre difieren en dos cifras o más. */
import { DIGITS_L as L, PARITY } from "./eanFino";
import { avg, edges, findZones, nearest, place, strip, unit } from "./eanBorroso";
import { blend, lean } from "./code128Borroso";

const inv = (s) => s.replace(/./g, (c) => (c === "1" ? "0" : "1"));
const R = L.map(inv), G = R.map((s) => [...s].reverse().join(""));
const digitBits = (code, i) => (i > 5 ? R : PARITY[+code[0]][i] === "G" ? G : L)[+code[i + 1]];
const runs = (s) => s.match(/0+|1+/g).map((r) => [r[0] === "1", r.length]);
/* ancho impreso de una barra o un hueco de n módulos */
const INKS = [
  { bar: (n) => n, gap: (n) => n },
  { bar: (n) => 0.66 * n, gap: (n) => 1.2 * n + 0.15 }, // De'Longhi (medido el 23 dic, ver eanFino)
  { bar: (n) => n - 0.3, gap: (n) => n + 0.3 },
  { bar: (n) => n + 0.3, gap: (n) => n - 0.3 },
];
const BLURS = [0.3, 0.5, 0.75, 1, 1.35];
const N = 32, PAD = 1; // muestras por cifra y módulos de contexto
// parecido medio, peor cifra, ventaja sobre el segundo código, y cuánto gana cada cifra a las demás (una puede fallar: reflejo o brida)
const K = { rho: 0.85, min: 0.55, gap: 0.03, doubt: -0.02, strip: 0.65 };
// una cifra tapada (brida): vale si las otras once salen claras, porque dos EAN válidos nunca difieren en una sola. Si pierde por mucho
// (`lost`), a la segunda peor se le exige `doubt`: con -0.02 una caja nueva pasó por la conocida que se le parecía (24 dic, dibujada)
// `other`: si en esa cifra encaja muy bien otra, no está tapada: la etiqueta dice otra cosa (la brida convertía un 3 en un 0)
const HIDDEN = { rest: 0.8, doubt: -0.1, lost: 0.2, other: 0.9 };
const SLACK = 8; // bordes de más o de menos al buscar la etiqueta: la brida tapa barras y añade las suyas. Va en una segunda vuelta: con holgura salen más zonas y a veces la buena se quedaba fuera
const QUICK = 0.72; // descarte rápido (24 dic): el paso baja de ~310 a ~190 ms y lee lo mismo (422 imágenes: 140 → 144)
const MIDDLE = (n) => [n >> 1, (n >> 1) - 1];
const NEW = { min: 0.8, doubt: -0.04 }; // para un código que no está en la lista: todas las cifras claras

/* bordes [posición, ¿empieza barra?] de una lista de tramos, desde x */
const layout = (list, ink, x) => list.map(([bar, n]) => { const e = [x, bar]; x += bar ? ink.bar(n) : ink.gap(n); return e; }).concat([[x, null]]);
const merge = (parts) => runs(parts.join(""));
/* perfil suavizado de unos bordes en N puntos de x0 a x1 */
const wave = (es, blur, x0, x1) => {
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = x0 + ((i + 0.5) / N) * (x1 - x0);
    let v = 0;
    for (const [e, bar] of es) if (Math.abs(x - e) < 5 * blur) v += (bar ? -1 : 1) / (1 + Math.exp((-1.7 * (x - e)) / blur)); else if (x > e) v += bar ? -1 : 1;
    out[i] = v;
  }
  return unit(out);
};
const cache = new Map();
/* dibujo de un código: por cifra, ventana (0–1 del ancho total), su perfil y el de las otras cifras en el mismo sitio */
const drawing = (code, k, b) => {
  const id = `${code}${k}${b}`;
  if (cache.has(id)) return cache.get(id);
  const ink = INKS[k], blur = BLURS[b], parts = ["101", ...Array.from({ length: 6 }, (_, i) => digitBits(code, i)), "01010", ...Array.from({ length: 6 }, (_, i) => digitBits(code, i + 6)), "101"];
  const all = layout(merge(parts), ink, 0), es = all.slice(0, -1).concat([[all.at(-1)[0], false]]), W = all.at(-1)[0];
  // cada cifra empieza en un cambio de color: su borde es el n.º 3 + 4i (izquierda) o 32 + 4i (derecha)
  const out = { W, digits: [] };
  for (let i = 0; i < 12; i++) {
    const s = i < 6 ? 3 + 4 * i : 32 + 4 * (i - 6), x0 = es[s][0] - PAD, x1 = es[s + 4][0] + PAD;
    out.digits.push({ s, x0: x0 / W, x1: x1 / W, T: wave(es, blur, x0, x1), alt: null });
  }
  out.others = (i) => (out.digits[i].alt ||= (i < 6 ? [...L, ...G] : R).filter((s) => s !== digitBits(code, i)).map((s) => {
    const e = es[out.digits[i].s][0], own = layout(runs(s), ink, e), x0 = out.digits[i].x0 * W, x1 = out.digits[i].x1 * W;
    // las cifras vecinas no se mueven: solo cambia lo de dentro
    return wave([...es.slice(0, out.digits[i].s), ...own.slice(0, -1), ...es.slice(out.digits[i].s + 4)], blur, x0, x1);
  }));
  cache.set(id, out);
  return out;
};
const buf = new Float32Array(N);
const sample = (g, w, x0, x1) => {
  let mean = 0, q = 0;
  for (let i = 0; i < N; i++) {
    const t = x0 + ((i + 0.5) / N) * (x1 - x0), x = w.a + w.p * t + w.q * t * t, j = Math.floor(x);
    if (j < 0 || j + 1 >= g.length) return false;
    mean += buf[i] = g[j] + (g[j + 1] - g[j]) * (x - j);
  }
  mean /= N;
  for (let i = 0; i < N; i++) { buf[i] -= mean; q += buf[i] * buf[i]; }
  q = 1 / Math.sqrt(q + 1);
  for (let i = 0; i < N; i++) buf[i] *= q;
  return true;
};
const dot = (T) => { let r = 0; for (let i = 0; i < N; i++) r += T[i] * buf[i]; return r; };
const warp = (a, c, b) => { const q = 2 * (a + b - 2 * c); return { a, q, p: b - a - q }; };
const score = (g, w, d) => { let s = 0; for (const o of d.digits) { if (!sample(g, w, o.x0, o.x1)) return 0; s += dot(o.T); } return s / 12; };

const fit = (g, x0, x1, code) => {
  const m = (x1 - x0) / 95;
  let best = null;
  const go = (a, c, b, k, bl) => {
    const s = score(g, warp(a, c, b), drawing(code, k, bl));
    if (best && s <= best.s) return false;
    best = { s, a, c, b, k, bl }; return true;
  };
  const inks = () => { const o = best; for (let k = 0; k < INKS.length; k++) for (let bl = 0; bl < BLURS.length; bl++) go(o.a, o.c, o.b, k, bl); };
  for (const k of [0, 1]) for (const da of [-1, 0, 1]) for (const db of [-1, 0, 1]) go(x0 + da * m, (x0 + x1 + (da + db) * m) / 2, x1 + db * m, k, 1);
  inks();
  for (let st = 0.5; st > 0.05; st /= 2) for (let it = 0, up = true; up && it < 4; it++) {
    up = false;
    for (const s of [st * m, -st * m]) {
      if (go(best.a + s, best.c + s / 2, best.b, best.k, best.bl)) up = true;
      if (go(best.a, best.c + s, best.b, best.k, best.bl)) up = true;
      if (go(best.a, best.c + s / 2, best.b + s, best.k, best.bl)) up = true;
    }
  }
  inks();
  return best;
};

/* ¿la etiqueta lleva de verdad este EAN, que no está en la lista? Vale para comprobar lo que dan los demás lectores: con una brida o
   un reflejo encima se inventan números con dígito de control válido (24 dic, iPhone de Yomer: 8004399327924 leído 8004399587984).
   Compite con los conocidos y se le exige más: ninguna cifra dudosa. Devuelve el código, el conocido que era en realidad, o null */
export const checkNewEan = (img, code, codes) => readKnownEan(img, [...codes, code], null, code);

/* img = ImageData · codes = EAN conocidos. Devuelve uno de ellos o null */
export const readKnownEan = (img, codes, dbg, isNew) => {
  const seen = []; // las zonas ya miradas en la primera vuelta no se repiten en la segunda, salvo que salgan mejor colocadas
  return pick(img, findZones(img), codes, dbg, isNew, seen) || pick(img, findZones(img, SLACK), codes, dbg, isNew, seen);
};
const pick = (img, zones, codes, dbg, isNew, seen) => {
  const cand = [], before = seen.length;
  for (const found of zones) {
    const z = place(found, img.width), m = z.w / 95;
    // las de la vuelta anterior han de estar más cerca para saltárselas: la segunda a veces coloca mejor la misma etiqueta (foto 187, Pixie Azul)
    if (seen.some((o, i) => Math.abs(o.xc - z.xc) < 1.5 * m && Math.abs(o.yc - z.yc) < (i < before ? 0.75 : 1) * z.h && Math.abs(o.w - z.w) < 2 * m)) continue;
    if (seen.length - before >= 10) break;
    seen.push(z);
    z.slope = lean(img, z);
    const half = z.w / 2 + 8 * m, n = Math.max(2, Math.min(6, Math.round((2 * z.h) / 5))), sides = [[], []];
    for (let i = 0; i < n; i++) {
      const g = strip(img, z, half, -z.h + (2 * z.h * i) / n, -z.h + (2 * z.h * (i + 1)) / n), end = g.length - 1;
      const e = edges(g), a = nearest(e, half - z.w / 2, true, 2 * m), b = nearest(e, half + z.w / 2, false, 2 * m);
      sides[0].push([g, a, b]); sides[1].push([Float32Array.from(g).reverse(), end - b, end - a]);
    }
    for (const strips of sides) for (const code of codes) {
      let s = 0; // para ordenar los candidatos bastan las dos franjas del centro
      const few = n > 3 ? MIDDLE(n).map((i) => strips[i]) : strips;
      for (const [g, a, b] of few) s += Math.max(...[0, 1].map((k) => score(g, warp(a, (a + b) / 2, b), drawing(code, k, 1)))) / few.length;
      cand.push({ z, strips, code, s });
    }
  }
  cand.sort((a, b) => b.s - a.s);
  const res = {};
  for (const { z, strips, code, s } of cand.slice(0, 12)) {
    // las dos del centro primero: si ninguna se parece, ese código no va a llegar a K.rho y no se ajustan las demás
    const mid = strips.length > 3 ? MIDDLE(strips.length) : [], quick = mid.map((i) => fit(...strips[i], code));
    if (mid.length && Math.max(...quick.map((f) => f.s)) < QUICK) continue;
    const fits = strips.map(([g, a, b], i) => [g, mid.includes(i) ? quick[mid.indexOf(i)] : fit(g, a, b, code)]).filter(([, f]) => f.s > K.strip);
    if (fits.length < 2) continue;
    const rows = fits.map(([g, f]) => { const d = drawing(code, f.k, f.bl), w = warp(f.a, f.c, f.b); return d.digits.map((o, i) => { sample(g, w, o.x0, o.x1); return [dot(o.T), ...d.others(i).map(dot)]; }); });
    const t = blend(rows), mean = avg(t, (r) => r[0]), doubts = t.map((r) => Math.max(...r.slice(1)) - r[0]).sort((a, b) => b - a), other = Math.max(...t.map((r) => { const o = Math.max(...r.slice(1)); return o > r[0] ? o : 0; })), [min, next] = t.map((r) => r[0]).sort((a, b) => a - b);
    if (dbg) dbg([code, [z.xc | 0, z.yc | 0, z.w | 0, z.h | 0, z.slope], +s.toFixed(2), +mean.toFixed(3), "min " + min.toFixed(2), "dudas " + doubts.slice(0, 3).map((v) => v.toFixed(2)), "tinta " + fits.map(([, f]) => f.k + "" + f.bl)]);
    if (!res[code] || res[code].mean < mean) res[code] = { code, mean, min, next, doubts, other };
  }
  const [a, b] = Object.values(res).sort((x, y) => y.mean - x.mean);
  if (a && a.code === isNew && (a.min < NEW.min || a.doubts[0] > NEW.doubt)) return null;
  if (!a || a.mean < K.rho || a.other > HIDDEN.other || (b && a.mean - b.mean < K.gap)) return null;
  const clear = a.doubts[1] <= HIDDEN.doubt;
  return (a.min >= K.min && (clear || (a.doubts[0] <= HIDDEN.lost && a.doubts[1] <= K.doubt))) || (a.next >= HIDDEN.rest && clear) ? a.code : null;
};
