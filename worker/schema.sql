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

-- Lecturas difíciles del escáner (Yomer, 21 dic 2026): cuando cuesta leer una caja, o se registra un código nuevo,
-- el móvil sube una foto pequeña del recuadro para revisarla. Solo móviles con acceso al escáner; el worker guarda las 200 últimas.
CREATE TABLE IF NOT EXISTS lecturas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  mode        TEXT NOT NULL DEFAULT '',   -- contar | registrar
  outcome     TEXT NOT NULL DEFAULT '',   -- ok (leyó, pero tardó) | fallo (soltó sin leer) | nuevo (código registrado)
  ms          INTEGER NOT NULL DEFAULT 0, -- tiempo con el botón pulsado
  code        TEXT NOT NULL DEFAULT '',   -- el código, si al final lo leyó
  torch       TEXT NOT NULL DEFAULT '',   -- auto-on | auto-off | fija | no | sin
  rot         INTEGER NOT NULL DEFAULT 0, -- giro con el que leyó: 0, 90, 45, -45
  ua          TEXT NOT NULL DEFAULT '',   -- navegador / móvil
  target      TEXT NOT NULL DEFAULT '',   -- si se registró: «Pop · Krups · Roja»
  nick        TEXT NOT NULL DEFAULT '',   -- quién lo registró (nombre en la app)
  img         TEXT NOT NULL DEFAULT '',   -- data:image/jpeg;base64,… (≤ ~180 KB)
  device_hash TEXT NOT NULL DEFAULT ''    -- hash corto del móvil, nunca el id
);

-- Métricas de lectura (Yomer, 21 dic 2026): una fila mínima por pulsación, sin foto. El worker guarda las 5000 últimas
-- y la lista de lecturas devuelve el resumen de 30 días (lecturas, fallos, media y mediana) por modo.
CREATE TABLE IF NOT EXISTS tiempos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  mode        TEXT NOT NULL DEFAULT '',   -- contar | registrar
  outcome     TEXT NOT NULL DEFAULT '',   -- ok | fallo (soltó tras ≥ 1 s sin leer) | tecleado (código escrito) | salida (se fue tras un fallo)
  ms          INTEGER NOT NULL DEFAULT 0, -- tiempo con el botón pulsado hasta leer (o hasta soltar)
  torch       TEXT NOT NULL DEFAULT '',
  rot         INTEGER NOT NULL DEFAULT 0, -- giro con el que leyó (-90…90), 1 = recuadro ampliado, 2 = lector de borrosos
  code        TEXT NOT NULL DEFAULT '',   -- código leído o escrito (22 dic)
  ses         TEXT NOT NULL DEFAULT '',   -- visita al escáner (id al azar por carga de página), para ver qué pasó tras un fallo
  device_hash TEXT NOT NULL DEFAULT ''
);

-- Códigos por aprobar (22 dic 2026): los enseña un móvil que no es de Carlos ni de Yomer. Ese móvil ya lo usa;
-- para los demás entra en codigos solo cuando Yomer lo aprueba en el escáner. Uno por código y móvil.
CREATE TABLE IF NOT EXISTS propuestas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  code        TEXT NOT NULL,
  cat         TEXT NOT NULL,
  model       TEXT NOT NULL,
  brand       TEXT NOT NULL,
  color       TEXT NOT NULL DEFAULT '',
  nick        TEXT NOT NULL DEFAULT '',
  device_hash TEXT NOT NULL DEFAULT '',   -- hash corto del móvil, nunca el id
  UNIQUE (code, device_hash)
);

-- «Cuéntanos un problema», en la Ayuda (Yomer, 26 dic 2026)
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
