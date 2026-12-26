import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";

export default defineConfig({
  // Rutas relativas: funciona igual en stockito.online/ que en <usuario>.github.io/stockitoonline/
  base: "./",
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      // /demo/ = prototipo del escáner de cajas (sin enlace desde la app)
      // /ayuda/ e /instalar/ = enlaces para compartir
      input: Object.fromEntries(["", "demo", "ayuda", "instalar"].map((p) => [p || "main", resolve(__dirname, p, "index.html")])),
    },
  },
});
