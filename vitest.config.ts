import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Tests: `npm test`. Sin Tailwind (no hace falta para comprobar la lógica).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/__tests__/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
