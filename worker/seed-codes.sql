-- Stockito · códigos de serie: EAN de las fichas de El Corte Inglés («Características»), 21 dic 2026.
-- Antes iban dentro de la app (SEED_CODES); ahora viven solo en D1, así borrar uno desde el escáner lo borra para todos.
-- Sin comprobar aún contra una caja real. Dudosos, fuera hasta confirmarlos: Pop De'Longhi «Amarillo» 8004399024649 (¿Mango?),
-- Next Krups «Negro» 3045380019287 y Next De'Longhi «Negro» 8004399020856 (¿Negro mate o Premium?).
-- INSERT OR IGNORE: no pisa un código que alguien ya haya registrado. Ejecutar una vez:
--   cd worker && npx wrangler d1 execute stockito --remote --file=seed-codes.sql
INSERT OR IGNORE INTO codigos (code, cat, model, brand, color, nick, device) VALUES
  ('0010942221715', 'original', 'Essenza Mini', 'krups', 'Negra', 'El Corte Inglés', ''),
  ('0010942221739', 'original', 'Essenza Mini', 'krups', 'Gris', 'El Corte Inglés', ''),
  ('0010942221722', 'original', 'Essenza Mini', 'krups', 'Blanca', 'El Corte Inglés', ''),
  ('0010942216476', 'original', 'Inissia', 'krups', 'Roja', 'El Corte Inglés', ''),
  ('0010942216223', 'original', 'Inissia', 'krups', 'Blanca', 'El Corte Inglés', ''),
  ('8004399327931', 'original', 'Inissia', 'delonghi', 'Crema', 'El Corte Inglés', ''),
  ('8004399327924', 'original', 'Inissia', 'delonghi', 'Negra', 'El Corte Inglés', ''),
  ('8432322550406', 'original', 'Pixie', 'krups', '', 'El Corte Inglés', ''), -- Pixie Redesign verde
  ('8004399331372', 'original', 'CitiZ', 'delonghi', '', 'El Corte Inglés', ''), -- EN167.W blanca
  ('8004399020399', 'original', 'Lattissima One', 'delonghi', '', 'El Corte Inglés', ''), -- negra
  ('8004399020405', 'original', 'Lattissima One', 'delonghi', '', 'El Corte Inglés', ''), -- blanca
  ('3045380022096', 'vertuo', 'Pop', 'krups', 'Roja', 'El Corte Inglés', ''),
  ('3045380022010', 'vertuo', 'Pop', 'krups', 'Blanca', 'El Corte Inglés', ''),
  ('8004399024632', 'vertuo', 'Pop', 'delonghi', 'Negra', 'El Corte Inglés', ''),
  ('3016661156878', 'vertuo', 'Next', 'krups', 'Roja', 'El Corte Inglés', ''),
  ('8004399015838', 'vertuo', 'Next', 'delonghi', 'Blanca', 'El Corte Inglés', ''),
  ('3045380404410', 'vertuo', 'Vertuo Up', 'nespresso', 'BLK', 'El Corte Inglés', ''), -- Krups XN9404 negra
  ('3045380404380', 'vertuo', 'Vertuo Up', 'nespresso', 'BLK', 'El Corte Inglés', ''); -- Krups XN9408 negra
