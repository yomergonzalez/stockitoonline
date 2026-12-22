-- 22 dic 2026 (Yomer): qué caja se lee en cada intento y qué pasó tras un fallo.
-- Ejecutar una vez ANTES de desplegar el worker nuevo:
--   cd worker && npx wrangler d1 execute stockito --remote --file=migrate-2026-12-22-code.sql
ALTER TABLE tiempos ADD COLUMN code TEXT NOT NULL DEFAULT '';
ALTER TABLE tiempos ADD COLUMN ses TEXT NOT NULL DEFAULT '';
