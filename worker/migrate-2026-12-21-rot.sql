-- Una sola vez en la base ya creada (las nuevas lo traen en schema.sql). Ejecutar ANTES de desplegar el worker:
--   npx wrangler d1 execute stockito --remote --file=migrate-2026-12-21-rot.sql
ALTER TABLE lecturas ADD COLUMN rot INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tiempos ADD COLUMN rot INTEGER NOT NULL DEFAULT 0;
