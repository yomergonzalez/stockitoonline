-- Stockito · lista compartida de códigos de barras (escáner /demo/)
-- wrangler d1 execute stockito --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS codigos (
  code       TEXT PRIMARY KEY,          -- EAN-13 o 55N…
  cat        TEXT NOT NULL,             -- original | vertuo
  model      TEXT NOT NULL,
  brand      TEXT NOT NULL,             -- krups | delonghi | nespresso
  color      TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  nick       TEXT NOT NULL DEFAULT '',  -- quién lo enseñó (solo para Yomer; nunca sale por la API)
  device     TEXT NOT NULL DEFAULT ''
);
