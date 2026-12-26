// @ts-nocheck
/* Lector propio de Code 128 pequeños o borrosos: el «55N0000123» de De'Longhi y el «(01)0763…» (GS1). Misma idea que
   eanBorroso: se endereza la etiqueta y cada símbolo se compara con cómo se vería dibujado con distinto desenfoque y grosor. */
import { avg, edges, nearest, place, strip, unit } from "./eanBorroso";

// anchos barra/hueco de los 106 símbolos (0–105) y el de fin
const WIDTHS = "212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232".match(/.{6}/g);
const STOP = "2331112";
const bitsOf = (w) => [...w].map((n, i) => (i % 2 ? "0" : "1").repeat(+n)).join("");
const START = [103, 104, 105]; // A, B, C
const S = 4, PAD = 1, LEN = (11 + 2 * PAD) * S; // muestras por módulo y contexto (antes hueco, después barra)
const MIN_M = 1.05, MAX_M = 7, MIN_K = 9, MAX_K = 24; // píxeles por módulo; símbolos, contando inicio, control y fin
const ZONES = 16, TRIES = 6, STRIPS = 6, STEP = 4;
const P = { rho: 0.8, gap: 0.06, min: 0.5, free: 0.15, strip: 0.7, first: 0.5 };

const render = (bits, ink, blur) => {
  const all = "0" + bits + "1", out = new Float32Array(LEN);
  for (let i = 0; i < LEN; i++) {
    const t = (i + 0.5) / S - PAD;
    let v = 1;
    for (let k = 1; k < all.length; k++) if (all[k] !== all[k - 1]) {
      const d = all[k] === "1" ? -1 : 1;
      v += d / (1 + Math.exp((-1.7 * (t - (k - 1) - (d * ink) / 2)) / blur));
    }
    out[i] = v;
  }
  return unit(out);
};
const PATS = [...WIDTHS.map(bitsOf), bitsOf(STOP).slice(0, 11)];
let sets = null; // se dibujan la primera vez (~20 ms)
const SETS = () => (sets ||= [0, -0.3, 0.3].flatMap((ink) => [0.25, 0.45, 0.65, 0.9].map((blur) => PATS.map((p) => render(p, ink, blur)))));
/* módulos de un código completo a partir de sus símbolos, con control y fin (para los tests) */
export const bitsOf128 = (v) => [...v, v.reduce((s, d, i) => s + d * (i || 1), 0) % 103].map((d) => PATS[d]).join("") + bitsOf(STOP);
const START_SET = 2, ENDS = [...START, 106];

const buf = new Float32Array(LEN);
/* parecido de cada símbolo con cada dibujo; only = solo inicio y fin (para descartar deprisa); pick = solo estos símbolos, y
   devuelve su media: es lo que se usa al ajustar, unas 50 veces más barato que mirar los 103 */
const compare = (g, a, c, b, k, set, only, r = 0, pick = null) => {
  const N = 11 * k + 2, q = 2 * (a + b - 2 * c), p = b - a - q, at = (mod) => { const t = mod / N; return a + p * t + q * t * t + r * t * (1 - t) * (1 - 2 * t); };
  const out = [];
  let total = 0;
  for (let s = 0; s < k; s++) {
    if (only && s && s < k - 1) continue;
    const x = at(11 * s), m = (at(11 * s + 11) - x) / 11;
    let mean = 0, qq = 0;
    for (let i = 0; i < LEN; i++) {
      const pos = x + ((i + 0.5) / S - PAD) * m, j = Math.floor(pos);
      if (j < 0 || j + 1 >= g.length) return null;
      mean += buf[i] = g[j] + (g[j + 1] - g[j]) * (pos - j);
    }
    mean /= LEN;
    for (let i = 0; i < LEN; i++) { buf[i] -= mean; qq += buf[i] * buf[i]; }
    const norm = 1 / Math.sqrt(qq + 1);
    if (pick) { const T = set[pick[s]]; let v = 0; for (let i = 0; i < LEN; i++) v += T[i] * buf[i]; total += v * norm; continue; }
    const from = s === 0 ? 103 : s === k - 1 ? 106 : 0, to = s === 0 ? 106 : s === k - 1 ? 107 : 103;
    const row = new Float32Array(107).fill(-1);
    for (let d = from; d < to; d++) { const T = set[d]; let v = 0; for (let i = 0; i < LEN; i++) v += T[i] * buf[i]; row[d] = v * norm; }
    out.push(row);
  }
  return pick ? total / k : out;
};
const best1 = (row) => { let p = 0; for (let d = 1; d < row.length; d++) if (row[d] > row[p]) p = d; return p; };
const meanTop = (t) => t.reduce((s, r) => s + r[best1(r)], 0) / t.length;

/* texto de una lista de símbolos; null si no es de los que llevan las cajas */
const text = (v) => {
  let set = v[0] - 103, out = "";
  for (const c of v.slice(1)) {
    if (set === 2) { if (c < 100) out += String(c).padStart(2, "0"); else if (c === 102) out += "\x1d"; else set = c === 100 ? 1 : 0; }
    else if (c < 96) out += String.fromCharCode(set === 1 || c < 64 ? c + 32 : c - 64);
    else if (c === 99) set = 2; else if (c === 102) out += "\x1d"; else if (c === (set ? 101 : 100)) set = 1 - set; else return null;
  }
  return out;
};
const gtinOk = (g) => { let s = 0; for (let i = 0; i < 14; i++) s += +g[i] * (i % 2 ? 1 : 3); return s % 10 === 0; };
export const boxText = (s) => {
  if (!s) return null;
  // todas las cajas vistas son 55N0000xxx: pedir los cuatro ceros descarta las lecturas inventadas (8 de 277 etiquetas dibujadas, 24 dic).
  // Si De'Longhi pasa a 55N0001…, las sigue leyendo ZBar
  if (/^\x1d?55N0000\d{3}(-[A-Z]\d+)?$/.test(s)) return s;
  const m = /^\x1d01(\d{14})(10[\x1dA-Z0-9]+|)$/.exec(s);
  return m && gtinOk(m[1]) ? s : null;
};

/* los textos con control (mod 103) correcto más parecidos: [{ s, v }], de mayor a menor */
const paths = (t) => {
  const k = t.length, WIDE = 0.22, KEEP = 3;
  let layer = new Map(START.map((d) => [d % 103, [{ s: t[0][d], v: [d] }]]));
  for (let i = 1; i < k - 2; i++) {
    const row = t[i], max = row[best1(row)], next = new Map();
    for (let d = 0; d < 103; d++) if (row[d] > max - WIDE) for (const [rest, list] of layer) {
      const r = (rest + d * i) % 103;
      let l = next.get(r); if (!l) next.set(r, (l = []));
      for (const o of list) { const s = o.s + row[d]; if (l.length < KEEP || s > l[l.length - 1].s) { l.push({ s, v: d, up: o }); l.sort((x, y) => y.s - x.s); if (l.length > KEEP) l.pop(); } }
    }
    layer = next;
  }
  const all = [];
  for (const [rest, list] of layer) for (const o of list) all.push({ s: o.s + t[k - 2][rest] + t[k - 1][106], end: o });
  all.sort((x, y) => y.s - x.s);
  return all.slice(0, 40).map(({ s, end }) => { const v = []; let o = end; for (; o.up; o = o.up) v.unshift(o.v); v.unshift(o.v[0]); return { s, v }; });
};
const decode = (t, dbg) => {
  const k = t.length, list = paths(t);
  const valid = list.filter((o) => boxText((o.text = text(o.v)))), a = valid[0], b = valid.find((o) => o.text !== a.text);
  if (dbg) dbg({ k, mean: meanTop(t), valid: valid.slice(0, 2).map((o) => [o.s / k, o.text]), list: list.slice(0, 2).map((o) => [o.s / k, o.text]) });
  if (!a) return null;
  const min = Math.min(...a.v.map((d, j) => t[j][d]));
  return a.s / k >= P.rho && (!b || a.s - b.s >= P.gap) && min >= P.min && k * meanTop(t) - a.s < P.free ? a.text : null;
};

const fit = (g, x0, x1, k) => {
  const m = (x1 - x0) / (11 * k + 2), sets = SETS();
  const x = { a: x0, c: (x0 + x1) / 2, b: x1, n: START_SET, r: 0, rho: 0 };
  let pick = null;
  const go = (a, c, b, n, r) => {
    const t = compare(g, a, c, b, k, sets[n], false, r, pick), rho = pick || !t ? t : meanTop(t);
    if (!rho || rho <= x.rho) return false;
    Object.assign(x, { a, c, b, n, r, rho }); return true;
  };
  const look = () => { x.t = compare(g, x.a, x.c, x.b, k, sets[x.n], false, x.r); if (x.t) { pick = x.t.map(best1); x.rho = meanTop(x.t); } return x.t; };
  let first = null;
  for (const da of [-0.7, 0, 0.7]) for (const db of [-0.7, 0, 0.7]) {
    const a = x0 + da * m, b = x1 + db * m, t = compare(g, a, (a + b) / 2, b, k, sets[START_SET]), rho = t ? meanTop(t) : 0;
    if (!first || rho > first.rho) first = { a, b, rho };
  }
  if (first.rho < P.first) return null;
  Object.assign(x, first, { c: (first.a + first.b) / 2 });
  // dibujo y deformación de partida, mirando todos los símbolos: con los símbolos fijos ya no saldría de un mal comienzo
  for (const [n, r] of [...sets.keys()].map((n) => [n, 0]).concat([[-1, 5 * m], [-1, -5 * m]])) go(x.a, x.c, x.b, n < 0 ? x.n : n, r);
  for (const st of [0.4, 0.4, 0.2, 0.1]) {
    if (!look()) return null;
    for (let n = 0; n < sets.length; n++) go(x.a, x.c, x.b, n, x.r);
    for (let it = 0, up = true; up && it < 4; it++) {
      up = false;
      for (const s of [st * m, -st * m]) {
        if (go(x.a + s, x.c + s / 2, x.b, x.n, x.r)) up = true;
        if (go(x.a, x.c + s, x.b, x.n, x.r)) up = true;
        if (go(x.a, x.c + s / 2, x.b + s, x.n, x.r)) up = true;
        if (go(x.a, x.c, x.b, x.n, x.r + 10 * s)) up = true;
      }
    }
  }
  return look() && x;
};

/* zonas con muchos bordes seguidos y margen a los lados, en varias filas vecinas */
const PROMS = [6, 16, 36]; // contraste mínimo de un borde: con poco se cuela el ruido del margen, con mucho se pierden barras grises
const TRIAL = [1.2, 1.7, 2.4, 3.4, 4.8];
const findZones = ({ data, width: W, height: H }) => {
  const out = [], g = new Float32Array(W);
  for (const slope of [0, 0.09, -0.09]) {
    const open = [];
    for (let y = 3; y < H - 3; y += STEP) {
      for (let x = 0; x < W; x++) {
        const yy = y + slope * (x - W / 2);
        let a = 0;
        for (let d = -2; d <= 2; d++) a += data[(Math.min(H - 1, Math.max(0, Math.round(yy + d))) * W + x) * 4 + 1];
        g[x] = a / 5;
      }
      for (const prom of PROMS) { const [at, bar] = edges(g, prom), n = at.length; for (const m of TRIAL) for (let i = 0; i < n; i++) {
        if (!bar[i] || (i && at[i] - at[i - 1] < 5 * m)) continue;
        let j = i + 1;
        while (j + 1 < n && !(!bar[j] && at[j + 1] - at[j] >= 5 * m)) j++;
        if (bar[j]) j--;
        const a = at[i], b = at[j], count = j - i + 1, mods = (b - a) / m;
        if (count < 34 || mods < 85 || mods > 340 || count < 0.28 * mods) continue;
        const tol = 2 * m + 0.2 * STEP;
        let z = open.find((o) => o.m === m && o.prom === prom && y !== o.y1 && y - o.y1 <= 2 * STEP && Math.abs(o.a - a) < tol && Math.abs(o.b - b) < tol);
        if (!z) { z = { slope, y0: y, edges: 0, rows: [], m, prom }; open.push(z); out.push(z); }
        z.a = a; z.b = b; z.y1 = y; z.edges += count; z.rows.push([y, a, b]);
      } }
    }
  }
  return out.filter((z) => z.rows.length >= 2).sort((u, v) => v.edges - u.edges);
};

/* junta las franjas símbolo a símbolo: pesa más la franja donde ese símbolo se ve mejor (un reflejo o una brida tapan solo algunas) */
export const blend = (ts, pow = 8) => ts[0].map((row, i) => {
  const w = ts.map((t) => Math.max(0.01, t[i][best1(t[i])]) ** pow), sum = w.reduce((a, b) => a + b);
  return row.map((_, d) => ts.reduce((s, t, j) => s + w[j] * t[i][d], 0) / sum);
});

/* inclinación de las barras: la que deja el perfil con más contraste al promediar a lo alto de la zona */
export const lean = (img, z) => {
  let best = -1, out = z.slope;
  const h = Math.min(12, Math.max(4, z.h * 0.8)), test = (slope) => {
    const g = strip(img, { ...z, slope }, z.w / 2, -h, h);
    let e = 0;
    for (let i = 1; i < g.length; i++) e += (g[i] - g[i - 1]) ** 2;
    if (e > best) { best = e; out = slope; }
  };
  for (let s = -0.27; s <= 0.271; s += 0.03) test(s);
  for (const d of [-0.02, -0.01, 0.01, 0.02]) test(out + d);
  return out;
};

/* img = ImageData. Devuelve el texto («55N0000078-S660504», «\x1d010763…») o null */
export const readBlurry128 = (img, dbg) => {
  const seen = [], cand = [], votes = {};
  for (const found of findZones(img)) {
    const z = place(found, img.width);
    if (seen.some((o) => Math.abs(o.xc - z.xc) < 0.01 * z.w && Math.abs(o.yc - z.yc) < z.h && Math.abs(o.w - z.w) < 0.015 * z.w)) continue;
    if (seen.length >= ZONES) break;
    seen.push(z);
    z.slope = lean(img, z);
    const half = z.w / 2 + 8 * found.m, n = Math.max(2, Math.min(STRIPS, Math.round((2 * z.h) / 5))), sides = [[], []];
    for (let i = 0; i < n; i++) {
      const g = strip(img, z, half, -z.h + (2 * z.h * i) / n, -z.h + (2 * z.h * (i + 1)) / n), e = edges(g), end = g.length - 1;
      const a = nearest(e, half - z.w / 2, true, 2 * found.m), b = nearest(e, half + z.w / 2, false, 2 * found.m);
      sides[0].push([g, a, b]); sides[1].push([Float32Array.from(g).reverse(), end - b, end - a]); // caja boca abajo
    }
    // cuántos símbolos y en qué sentido: el que mejor cuadra con el inicio y el fin
    for (let k = MIN_K; k <= MAX_K; k++) {
      const m = z.w / (11 * k + 2);
      if (m < MIN_M || m > MAX_M) continue;
      for (const strips of sides) cand.push({ z, k, strips, s: avg(strips, ([g, a, b]) => { const t = compare(g, a, (a + b) / 2, b, k, SETS()[START_SET], true); return t ? meanTop(t) : 0; }) });
    }
  }
  cand.sort((u, v) => v.s - u.s);
  for (const { z, k, strips, s } of cand.slice(0, TRIES)) {
    if (dbg) dbg([z.xc | 0, z.yc | 0, z.w | 0, z.h | 0, +z.slope.toFixed(2), k, +s.toFixed(2)]);
    const fits = strips.map(([g, a, b]) => fit(g, a, b, k)).filter((f) => f && f.rho > P.strip);
    if (fits.length < 2) continue;
    const t = blend(fits.map((f) => f.t));
    const code = decode(t, dbg);
    if (code) votes[code] = (votes[code] || 0) + 1;
  }
  const l = Object.keys(votes);
  return l.length === 1 ? l[0] : null;
};
