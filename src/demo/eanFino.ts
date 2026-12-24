// @ts-nocheck
/* Lector propio de EAN-13 para etiquetas mal impresas (23 dic 2026).
   En las cajas De'Longhi (Pixie EN127, Pop ENV90…) las barras salen a ~2/3 de su ancho y los huecos más anchos
   (medido en las fotos de Carlos: barra de 1, 2, 3 módulos = 0,7 · 1,25 · 2,0; hueco de 1 a 4 = 1,35 · 2,5 · 3,75 · 4,9).
   ZXing da por hecho que barras y huecos miden igual por módulo: casi nunca lee esas etiquetas y a veces da otro número con
   dígito de control válido (8004399… leído como 2023396…). Aquí se estima aparte la escala de las barras y la de los huecos,
   así que lee igual las etiquetas bien impresas y las finas. Solo mira EAN-13 más o menos horizontal, en los dos sentidos. */
export const DIGITS_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
export const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
const runs = (s) => s.match(/0+|1+/g).map((x) => x.length);
// los anchos de las cifras R (mitad derecha) son los mismos que los de L, con los colores al revés
const DIGITS = [...DIGITS_L.map((s, d) => ({ w: runs(s), d, g: false })), ...DIGITS_L.map((s, d) => ({ w: runs(s).reverse(), d, g: true }))];
const GUARD_BARS = [0, 2, 28, 30, 56, 58], GUARD_GAPS = [1, 27, 29, 31, 57];
const MAX_ERR = 3, MIN_GAP = 0.1; // error total y ventaja mínima sobre la segunda cifra más parecida (módulos²)
const PROMINENCE = 14; // contraste mínimo entre una barra y su hueco (0–255)

const mean = (w, idx) => idx.reduce((a, i) => a + w[i], 0) / idx.length;
/* recta ancho = a + b·módulos por mínimos cuadrados */
const line = (xs, ys) => {
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, den = 0;
  for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  const k = num / den;
  return [my - k * mx, k];
};

/* e = posiciones de los bordes; e[s] = inicio de la primera barra. Un EAN-13 son 59 barras y huecos (60 bordes). */
const decodeAt = (e, s) => {
  const m = (e[s + 59] - e[s]) / 95;
  if (m < 1.2) return null;
  const w = new Array(59);
  for (let i = 0; i < 59; i++) { w[i] = (e[s + i + 1] - e[s + i]) / m; if (w[i] > 6) return null; }
  const gb = mean(w, GUARD_BARS), gs = mean(w, GUARD_GAPS);
  if (gb < 0.35 || gb > 1.7 || gs < 0.35 || gs > 1.8) return null;
  if (GUARD_BARS.some((i) => Math.abs(w[i] - gb) > 0.5) || GUARD_GAPS.some((i) => Math.abs(w[i] - gs) > 0.5)) return null;
  // primero con la escala de las guardas; luego se ajusta con las propias cifras y se vuelve a leer
  let bar = [0, gb], gap = [0, gs], digits = "", parity = "", err = 0, margin = 9;
  for (let pass = 0; pass < 3; pass++) {
    digits = ""; parity = ""; err = 0; margin = 9;
    const xb = [1], yb = [gb], xg = [1], yg = [gs];
    for (let k = 0; k < 12; k++) {
      const i = k < 6 ? 3 + k * 4 : 32 + (k - 6) * 4;
      let best = 99, second = 99, pick = null;
      for (const c of DIGITS) {
        if (k >= 6 && c.g) continue;
        let q = 0;
        for (let j = 0; j < 4; j++) { const M = (i + j) % 2 ? gap : bar; q += (w[i + j] - M[0] - M[1] * c.w[j]) ** 2; }
        if (q < best) { second = best; best = q; pick = c; } else if (q < second) second = q;
      }
      err += best; margin = Math.min(margin, second - best);
      digits += pick.d; if (k < 6) parity += pick.g ? "G" : "L";
      for (let j = 0; j < 4; j++) ((i + j) % 2 ? (xg.push(pick.w[j]), yg.push(w[i + j])) : (xb.push(pick.w[j]), yb.push(w[i + j])));
    }
    if (pass < 2) { bar = line(xb, yb); gap = line(xg, yg); if (!(bar[1] > 0.3 && gap[1] > 0.3)) return null; }
  }
  if (err > MAX_ERR || margin < MIN_GAP) return null;
  const first = PARITY.indexOf(parity);
  if (first < 0) return null;
  const code = first + digits;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += +code[i] * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === +code[12] ? code : null;
};

/* bordes por umbral local: punto medio entre lo más oscuro y lo más claro de alrededor */
const edgesByThreshold = (g) => {
  const W = g.length, R = Math.max(10, Math.round(W / 80)), th = new Float32Array(W), at = [], toBar = [];
  for (let x = 0; x < W; x++) {
    let lo = 255, hi = 0;
    for (let i = Math.max(0, x - R), end = Math.min(W - 1, x + R); i <= end; i++) { if (g[i] < lo) lo = g[i]; if (g[i] > hi) hi = g[i]; }
    th[x] = hi - lo < 24 ? -1 : (hi + lo) / 2;
  }
  let prev = false;
  for (let x = 1; x < W; x++) {
    const dark = g[x] < th[x];
    if (dark === prev) continue;
    const t = Math.max(th[x - 1], th[x]), a = g[x - 1] - t, b = g[x] - t;
    at.push(x - 1 + (a === b ? 0 : Math.min(1, Math.max(0, a / (a - b))))); toBar.push(dark); prev = dark;
  }
  return [at, toBar];
};
/* bordes por picos: punto medio entre cada máximo y mínimo vecinos. Recupera barras finas que salen grises junto a gruesas negras */
const edgesByPeaks = (g) => {
  const at = [], toBar = [];
  const cross = (from, to, dark) => {
    const t = (g[from] + g[to]) / 2;
    for (let x = from + 1; x <= to; x++) if (dark ? g[x] < t : g[x] >= t) {
      const a = g[x - 1] - t, b = g[x] - t;
      at.push(x - 1 + (a === b ? 0 : a / (a - b))); toBar.push(dark); return;
    }
  };
  let down = false, started = false, max = 0, min = 0;
  for (let x = 1; x < g.length; x++) {
    if (!down) {
      if (g[x] > g[max]) max = x;
      else if (g[max] - g[x] > PROMINENCE) { if (started) cross(min, max, false); started = true; down = true; min = x; }
    } else if (g[x] < g[min]) min = x;
    else if (g[x] - g[min] > PROMINENCE) { cross(max, min, true); down = false; max = x; }
  }
  return [at, toBar];
};

const SLOPES = [0, 0.05, -0.05]; // la caja un poco torcida (±3°); más giro lo cubren los recortes girados del escáner
/* img = ImageData. Devuelve el EAN más votado entre todas las líneas, o null. Pide 3 líneas de acuerdo y que ningún otro
   código se le acerque: una lectura falsa sale en una o dos líneas sueltas, la buena en decenas. */
export const readThinEan = ({ data, width: W, height: H }, rows = 24) => {
  const votes = {}, g = new Float32Array(W);
  for (let k = 0; k < rows; k++) for (const slope of SLOPES) {
    const y0 = ((k + 0.5) * H) / rows;
    for (let x = 0; x < W; x++) {
      let a = 0;
      for (let d = -1; d <= 1; d++) a += data[(Math.min(H - 1, Math.max(0, Math.round(y0 + slope * (x - W / 2) + d))) * W + x) * 4 + 1];
      g[x] = a / 3;
    }
    for (const [at, toBar] of [edgesByThreshold(g), edgesByPeaks(g)]) {
      if (at.length < 60) continue;
      // del derecho y del revés (etiqueta boca abajo)
      for (const [e, b] of [[at, toBar], [at.map((v) => W - v).reverse(), toBar.map((v) => !v).reverse()]])
        for (let s = 0; s + 59 < e.length; s++) if (b[s]) { const c = decodeAt(e, s); if (c) votes[c] = (votes[c] || 0) + 1; }
    }
  }
  const [a, b] = Object.entries(votes).sort((x, y) => y[1] - x[1]);
  return a && a[1] >= 3 && (!b || a[1] >= 3 * b[1]) ? a[0] : null;
};
