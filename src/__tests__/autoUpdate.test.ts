import { describe, it, expect } from "vitest";
import { mainScriptFrom } from "../autoUpdate";

describe("mainScriptFrom", () => {
  it("lee el script principal que mete Vite y lo resuelve contra la página", () => {
    const html = '<head><script type="module" crossorigin src="./assets/main-BGT9-kBT.js"></script></head>';
    expect(mainScriptFrom(html, "https://stockito.online/")).toBe("https://stockito.online/assets/main-BGT9-kBT.js");
  });
  it("funciona en /demo/ con ruta ../ y en GitHub Pages con subcarpeta", () => {
    const html = '<script type="module" crossorigin src="../assets/demo-BW4z5lhH.js"></script>';
    expect(mainScriptFrom(html, "https://x.github.io/stockitoonline/demo/")).toBe("https://x.github.io/stockitoonline/assets/demo-BW4z5lhH.js");
  });
  it("sin script de módulo (p. ej. una página de error) no dice nada", () => {
    expect(mainScriptFrom("<html>502</html>", "https://stockito.online/")).toBeNull();
  });
});
