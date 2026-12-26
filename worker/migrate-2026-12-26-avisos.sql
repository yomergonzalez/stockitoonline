-- 26 dic 2026 (Yomer): tabla de «Cuéntanos un problema». Ejecutar ANTES de desplegar el worker, y el worker antes que la app:
--   cd worker && npx wrangler d1 execute stockito --remote --file=migrate-2026-12-26-avisos.sql && npx wrangler deploy
CREATE TABLE IF NOT EXISTS avisos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  text        TEXT NOT NULL,
  nick        TEXT NOT NULL DEFAULT '',
  app         TEXT NOT NULL DEFAULT '',   -- versión de la app
  os          TEXT NOT NULL DEFAULT '',   -- ios | android | desktop | other
  installed   INTEGER NOT NULL DEFAULT 0,
  width       INTEGER NOT NULL DEFAULT 0,
  done        INTEGER NOT NULL DEFAULT 0, -- 1 = Yomer ya lo miró; se conservan
  device_hash TEXT NOT NULL DEFAULT ''    -- hash corto del móvil, nunca el id
);
