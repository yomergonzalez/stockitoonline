# Stockito API (Cloudflare Worker + D1)

Lista compartida de códigos del escáner (/demo/): lo que un teléfono aprende lo reconocen los demás.

Primera vez (con `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID` en el entorno):

```bash
cd worker
npx wrangler d1 create stockito                       # copia el database_id a wrangler.toml
npx wrangler d1 execute stockito --remote --file=schema.sql
npx wrangler deploy                                   # da la URL https://stockito-api.<cuenta>.workers.dev
```

Desplegado el 19 dic 2026 en https://stockito-api.yomerg.workers.dev (cuenta Cloudflare nueva, solo Stockito); esa URL está en `CODES_API` (src/demo/scanLogic.ts). Si se vacía, cada móvil recuerda solo lo suyo.

Corregir un código mal enseñado: `npx wrangler d1 execute stockito --remote --command "DELETE FROM codigos WHERE code='…'"`.

## Códigos de serie

`seed-codes.sql` carga los EAN de las fichas de El Corte Inglés (nick «El Corte Inglés»). Se ejecuta una vez:
`npx wrangler d1 execute stockito --remote --file=seed-codes.sql`. Usa `INSERT OR IGNORE`, así que no pisa códigos ya registrados.
