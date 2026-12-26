/* dibuja un EAN-13 como lo vería la cámara, para los tests de los lectores propios */
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const PAR = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
const inv = (s: string) => s.replace(/./g, (c) => (c === "1" ? "0" : "1"));
const modules = (code: string) => {
  const left = [...code.slice(1, 7)].map((d, i) => (PAR[+code[0]][i] === "L" ? L[+d] : [...inv(L[+d])].reverse().join("")));
  return "101" + left.join("") + "01010" + [...code.slice(7)].map((d) => inv(L[+d])).join("") + "101";
};
// thin = barras a 2/3 y huecos anchos, como las cajas De'Longhi · px = píxeles por módulo · blur = desenfoque en píxeles
export const draw = (code: string, opts = {}) => drawBits(modules(code), opts);
// bits = módulos, 1 = barra (sirve para cualquier código de barras)
export const drawBits = (bits: string, { thin = false, px = 2.4, flip = false, blur = 1.3 } = {}) => {
  const line: number[] = Array(400).fill(215); // 20 submuestras por módulo
  for (const r of bits.match(/0+|1+/g)!) {
    const bar = r[0] === "1", n = r.length;
    line.push(...Array(Math.round(20 * (!thin ? n : bar ? 0.66 * n : 1.2 * n + 0.15))).fill(bar ? 45 : 215));
  }
  line.push(...Array(400).fill(215));
  if (flip) line.reverse();
  const step = 20 / px, width = Math.floor(line.length / step) - 1, height = 60, data = new Uint8ClampedArray(width * height * 4);
  for (let x = 0; x < width; x++) {
    let s = 0, k = 0;
    for (let i = Math.floor(x * step); i < (x + blur) * step && i < line.length; i++) { s += line[i]; k++; }
    for (let y = 0; y < height; y++) data.fill(s / k, (y * width + x) * 4, (y * width + x) * 4 + 4);
  }
  return { data, width, height };
};
