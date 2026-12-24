// @ts-nocheck
/* Lector propio de EAN-13 pequeños o borrosos (24 dic 2026).
   Con la caja lejos el código ocupa ~150 px (1,2–2 px por módulo) y las barras vecinas se funden: los lectores que miden
   bordes (ZXing, eanFino) ya no ven dónde acaba cada una. Aquí no se miden bordes: se endereza la etiqueta, se promedia a lo
   largo de las barras y cada cifra se compara con cómo se vería dibujada con distinto desenfoque y grosor de tinta. Después
   se busca el EAN válido (paridad y dígito de control) que más se parece, y solo vale si le saca ventaja clara al segundo.
   En las fotos reales de Carlos lee 7 que ningún otro intento leía. Las etiquetas De'Longhi de barras finas son de eanFino. */
import { DIGITS_L as L, PARITY } from "./eanFino";

const inv = (s) => s.replace(/./g, (c) => (c === "1" ? "0" : "1"));
const G = L.map((s) => [...inv(s)].reverse().join(""));
const S = 5, PAD = 1; // muestras por módulo, y módulos de contexto a cada lado de la cifra
const LEN = (7 + 2 * PAD) * S;
const PROM = 6; // contraste mínimo entre una barra y su hueco (0–255)
const QUIET = 4.5; // margen blanco mínimo a los lados, en módulos
const MIN_M = 1.05, MAX_M = 8; // píxeles por módulo
const ZONES = 4, STRIPS = 6, STEP = 4; // zonas que se prueban, franjas por zona y filas que se saltan al buscarlas
// una franja suelta vale con esto (hacen falta dos iguales)…
const LINE = { rho: 0.88, min: 0.72, margin: 0.02 };
// …o la suma de todas: parecido medio, ventaja sobre el segundo EAN válido, peor cifra y cuánto cede la elección libre
// Si las barras son finas (ink < 0) hace falta más ventaja: la Pop Mango daba 7004396024049 con 0,06–0,10
const SUM = { rho: 0.82, gap: 0.05, thinGap: 0.13, min: 0.55, free: 0.1 };

/* deja el vector con media 0 y largo 1: el producto de dos es su parecido (1 = idénticos) */
export const unit = (a) => {
  let mean = 0, q = 0;
  for (const v of a) mean += v / a.length;
  for (let i = 0; i < a.length; i++) { a[i] -= mean; q += a[i] * a[i]; }
  q = Math.sqrt(q) || 1;
  for (let i = 0; i < a.length; i++) a[i] /= q;
  return a;
};
/* perfil de una cifra (1 = blanco) entre vecinos del color contrario. ink = cuánto engordan las barras; blur en módulos */
const render = (bits, ink, blur) => {
  const all = inv(bits[0]) + bits + inv(bits[6]), out = new Float32Array(LEN);
  for (let i = 0; i < LEN; i++) {
    const t = (i + 0.5) / S - PAD;
    let v = all[0] === "0" ? 1 : 0;
    for (let k = 1; k < all.length; k++) if (all[k] !== all[k - 1]) {
      const d = all[k] === "1" ? -1 : 1; // -1 = empieza barra
      v += d / (1 + Math.exp((-1.7 * (t - (k - 1) - (d * ink) / 2)) / blur));
    }
    out[i] = v;
  }
  return unit(out);
};
const SETS = [0, -0.35, 0.3].flatMap((ink) => [0.25, 0.45, 0.65, 0.85].map((blur) => ({
  thin: ink < 0, left: [...L, ...G].map((s) => render(s, ink, blur)), right: L.map((s) => render(inv(s), ink, blur)),
})));
const START_SET = 2; // tinta normal, desenfoque medio

const buf = new Float32Array(LEN);
/* parecido de cada cifra con cada dibujo. a, c, b = inicio, centro y fin del código (el centro corrige la perspectiva) */
const compare = (g, a, c, b, set) => {
  const q = 2 * (a + b - 2 * c), p = b - a - q, at = (mod) => { const t = mod / 95; return a + p * t + q * t * t; };
  const out = [];
  for (let k = 0; k < 12; k++) {
    const m0 = k < 6 ? 3 + 7 * k : 50 + 7 * (k - 6), x = at(m0), m = (at(m0 + 7) - x) / 7;
    let mean = 0, qq = 0;
    for (let i = 0; i < LEN; i++) {
      const pos = x + ((i + 0.5) / S - PAD) * m, j = Math.floor(pos);
      if (j < 0 || j + 1 >= g.length) return null;
      mean += buf[i] = g[j] + (g[j + 1] - g[j]) * (pos - j);
    }
    mean /= LEN;
    for (let i = 0; i < LEN; i++) { buf[i] -= mean; qq += buf[i] * buf[i]; }
    const norm = 1 / Math.sqrt(qq + 1);
    out.push((k < 6 ? set.left : set.right).map((T) => { let r = 0; for (let i = 0; i < LEN; i++) r += T[i] * buf[i]; return r * norm; }));
  }
  return out;
};
const top = (row) => { let p = 0; for (let d = 1; d < row.length; d++) if (row[d] > row[p]) p = d; return p; };
const meanTop = (t) => t.reduce((s, row) => s + row[top(row)], 0) / 12;

/* la cifra más parecida en cada sitio; null si no forman un EAN válido con claridad */
const readLine = (t) => {
  let digits = "", parity = "", min = 1, margin = 1;
  t.forEach((row, i) => {
    const p = top(row);
    let second = -1;
    row.forEach((v, d) => { if (d !== p && v > second) second = v; });
    digits += p % 10; if (i < 6) parity += p < 10 ? "L" : "G";
    min = Math.min(min, row[p]); margin = Math.min(margin, row[p] - second);
  });
  const first = PARITY.indexOf(parity);
  if (first < 0 || meanTop(t) < LINE.rho || min < LINE.min || margin < LINE.margin) return null;
  let sum = first;
  for (let i = 0; i < 12; i++) sum += +digits[i] * (i % 2 ? 1 : 3);
  return sum % 10 === 0 ? first + digits : null;
};
/* de todos los EAN válidos, el más parecido; null si otro se le acerca. thin = etiqueta de barras finas */
export const readSum = (t, thin, dbg) => {
  const best = [];
  const add = (list, o) => { list.push(o); list.sort((u, v) => v.s - u.s); if (list.length > 2) list.pop(); };
  for (let first = 0; first < 10; first++) {
    let paths = { [first]: [{ s: 0, code: String(first) }] }; // por resto de la suma de control: los dos mejores caminos
    for (let i = 0; i < 12; i++) {
      const next = {}, off = i < 6 && PARITY[first][i] === "G" ? 10 : 0;
      for (const rest in paths) for (let d = 0; d < 10; d++) {
        const r = (+rest + d * (i % 2 ? 1 : 3)) % 10;
        for (const o of paths[rest]) add((next[r] ||= []), { s: o.s + t[i][d + off], code: o.code + d });
      }
      paths = next;
    }
    for (const o of paths[0] || []) add(best, o);
  }
  const [a, b] = best, par = PARITY[+a.code[0]];
  if (dbg) dbg({ thin, mean: meanTop(t).toFixed(3), a: [(a.s / 12).toFixed(3), a.code], b: [(b.s / 12).toFixed(3), b.code], gap: (a.s - b.s).toFixed(3), free: (12 * meanTop(t) - a.s).toFixed(3) });
  const min = Math.min(...t.map((row, i) => row[+a.code[i + 1] + (i < 6 && par[i] === "G" ? 10 : 0)]));
  return a.s / 12 >= SUM.rho && a.s - b.s >= (thin ? SUM.thinGap : SUM.gap) && min >= SUM.min && 12 * meanTop(t) - a.s < SUM.free ? a.code : null;
};

/* ajusta inicio, centro, fin y dibujo al que más se parece */
const fit = (g, x0, x1) => {
  const m = (x1 - x0) / 95;
  let best = null;
  const go = (a, c, b, k) => {
    const t = compare(g, a, c, b, SETS[k]), rho = t ? meanTop(t) : 0;
    if (!t || (best && rho <= best.rho)) return false;
    best = { t, rho, a, c, b, k };
    return true;
  };
  const allSets = () => { for (let k = 0; k < SETS.length; k++) go(best.a, best.c, best.b, k); };
  for (const da of [-1, -0.5, 0, 0.5, 1]) for (const db of [-1, -0.5, 0, 0.5, 1]) go(x0 + da * m, (x0 + x1 + (da + db) * m) / 2, x1 + db * m, START_SET);
  if (!best || best.rho < 0.6) return null;
  allSets();
  for (let st = 0.4; st > 0.05; st /= 2) for (let it = 0, up = true; up && it < 4; it++) {
    up = false;
    for (const s of [st * m, -st * m]) {
      if (go(best.a + s, best.c + s / 2, best.b, best.k)) up = true;
      if (go(best.a, best.c + s, best.b, best.k)) up = true;
      if (go(best.a, best.c + s / 2, best.b + s, best.k)) up = true;
    }
  }
  allSets();
  return best;
};

/* bordes a media altura entre cada máximo y mínimo vecinos */
export const edges = (g, prom = PROM) => {
  const at = [], toBar = [];
  const cross = (from, to, dark) => {
    const t = (g[from] + g[to]) / 2;
    for (let x = from + 1; x <= to; x++) if (dark ? g[x] <= t : g[x] >= t) {
      const a = g[x - 1], b = g[x];
      at.push(x - 1 + (a === b ? 0 : (t - a) / (b - a))); toBar.push(dark); return;
    }
  };
  let down = false, started = false, max = 0, min = 0;
  for (let x = 1; x < g.length; x++) {
    if (!down) {
      if (g[x] > g[max]) max = x;
      else if (g[max] - g[x] > prom) { if (started) cross(min, max, false); started = down = true; min = x; }
    } else if (g[x] < g[min]) min = x;
    else if (g[x] - g[min] > prom) { cross(max, min, true); down = false; max = x; }
  }
  if (down) cross(max, min, true); else if (started) cross(min, max, false);
  return [at, toBar];
};

/* zonas con pinta de EAN: muchos bordes seguidos con margen blanco a los lados, en varias filas vecinas y del mismo ancho */
// slack = bordes de más o de menos que se toleran: una brida encima tapa barras y también añade las suyas
export const findZones = ({ data, width: W, height: H }, slack = 0) => {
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
      const [at, bar] = edges(g), n = at.length;
      for (let i = 0; i < n; i++) if (bar[i]) for (let j = i + 23; j < Math.min(n, i + 60 + slack); j += 2) {
        const a = at[i], b = at[j], m = (b - a) / 95, count = j - i + 1; // un EAN tiene 60 bordes; borroso se ven menos
        if (m < MIN_M || m > MAX_M || (m > 1.9 && count < 56 - slack)) continue;
        if (i && a - at[i - 1] < QUIET * m) break;
        if (j + 1 < n && at[j + 1] - b < QUIET * m) continue;
        const tol = 1.5 * m + 0.2 * STEP;
        let z = open.find((o) => y !== o.y1 && y - o.y1 <= 2 * STEP && Math.abs(o.a - a) < tol && Math.abs(o.b - b) < tol);
        if (!z) { z = { slope, y0: y, edges: 0, rows: [] }; open.push(z); out.push(z); }
        z.a = a; z.b = b; z.y1 = y; z.edges += count; z.rows.push([y, a, b]);
      }
    }
  }
  return out.filter((z) => z.rows.length >= 2).sort((u, v) => v.edges * (v.b - v.a) - u.edges * (u.b - u.a));
};
export const avg = (l, f) => l.reduce((t, o) => t + f(o), 0) / l.length;
/* centro, ancho e inclinación de una zona: la inclinación sale de cuánto se corren los bordes de una fila a otra */
export const place = (z, W) => {
  const my = avg(z.rows, (r) => r[0]), xc = avg(z.rows, (r) => (r[1] + r[2]) / 2), w = avg(z.rows, (r) => r[2] - r[1]);
  const num = avg(z.rows, (r) => (r[0] - my) * ((r[1] + r[2]) / 2 - xc)), den = avg(z.rows, (r) => (r[0] - my) ** 2);
  const slope = z.rows.length > 4 ? Math.max(-0.2, Math.min(0.2, -num / den)) : z.slope;
  return { xc, yc: my + z.slope * (xc - W / 2), w, h: (z.y1 - z.y0) / 2 + 1, slope };
};
/* una franja de la etiqueta ya enderezada, promediada a lo largo de las barras. v0..v1 = altura desde el centro */
export const strip = ({ data, width: W, height: H }, { xc, yc, slope }, half, v0, v1) => {
  const c = 1 / Math.hypot(1, slope), sn = slope * c, n = Math.ceil(2 * half) + 1, g = new Float32Array(n), rows = Math.max(1, Math.round(v1 - v0));
  for (let i = 0; i < n; i++) {
    const u = i - half;
    let sum = 0;
    for (let r = 0; r < rows; r++) {
      const v = v0 + r + 0.5, x = Math.min(W - 1.001, Math.max(0, xc + u * c - v * sn)), y = Math.min(H - 1.001, Math.max(0, yc + u * sn + v * c));
      const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, p = (yi * W + xi) * 4 + 1, q = p + W * 4;
      sum += (data[p] * (1 - fx) + data[p + 4] * fx) * (1 - fy) + (data[q] * (1 - fx) + data[q + 4] * fx) * fy;
    }
    g[i] = sum / rows;
  }
  return g;
};
export const nearest = ([at, bar], x, dark, tol) => {
  let best = x, d = tol;
  at.forEach((v, i) => { if (bar[i] === dark && Math.abs(v - x) < d) { d = Math.abs(v - x); best = v; } });
  return best;
};

/* img = ImageData. Devuelve el EAN o null */
export const readBlurryEan = (img, dbg) => {
  const votes = {}, seen = [];
  const vote = (code, n) => { if (code) votes[code] = (votes[code] || 0) + n; };
  for (const found of findZones(img)) {
    const z = place(found, img.width), m = z.w / 95;
    if (seen.some((o) => Math.abs(o.xc - z.xc) < 3 * m && Math.abs(o.yc - z.yc) < z.h && Math.abs(o.w - z.w) < 3 * m)) continue;
    if (seen.length >= ZONES) break;
    seen.push(z);
    const half = z.w / 2 + 10 * m, k = Math.max(2, Math.min(STRIPS, Math.round((2 * z.h) / 5)));
    if (dbg) dbg([z.xc | 0, z.yc | 0, z.w | 0, z.h | 0, +z.slope.toFixed(2)]);
    const fits = [[], []]; // del derecho y del revés (caja boca abajo)
    for (let i = 0; i < k; i++) {
      const g = strip(img, z, half, -z.h + (2 * z.h * i) / k, -z.h + (2 * z.h * (i + 1)) / k), e = edges(g);
      const a = nearest(e, half - z.w / 2, true, 2 * m), b = nearest(e, half + z.w / 2, false, 2 * m), end = g.length - 1;
      for (const [side, f] of [fit(g, a, b), fit(Float32Array.from(g).reverse(), end - b, end - a)].entries()) if (f) {
        vote(readLine(f.t), 1);
        if (f.rho > 0.78) fits[side].push(f);
      }
    }
    for (const l of fits) if (l.length >= 3) {
      const t = l[0].t.map((row, i) => row.map((_, d) => avg(l, (f) => f.t[i][d])));
      vote(readSum(t, l.filter((f) => SETS[f.k].thin).length > l.length / 2, dbg), 2);
    }
  }
  const [a, b] = Object.entries(votes).sort((x, y) => y[1] - x[1]);
  return a && a[1] >= 2 && (!b || a[1] >= 3 * b[1]) ? a[0] : null;
};
