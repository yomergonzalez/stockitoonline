# stockitoonline

## What this is

A single-page **Nespresso POS inventory counter** ("Inventario POS") — a mobile-first React app
for counting coffee machines by **category → model → brand → color**, plus free-form "other
products", with **WhatsApp / clipboard / image (PNG)** export of a summary. The whole app is one
component, [src/InventarioNespresso.tsx](src/InventarioNespresso.tsx). UI text is in Spanish.

Live at **https://stockito.online**.

## Stack

- **Vite 6** + **React 18** + **TypeScript** (the component itself is untyped JSX-in-a-`.tsx`).
- **Tailwind CSS v4** via the `@tailwindcss/vite` plugin — there is **no `tailwind.config`**;
  styling is `@import "tailwindcss"` in [src/index.css](src/index.css) plus inline `style={}` objects.
- Icons: **«Palitos»**, own drawings in [src/icons.tsx](src/icons.tsx) (Yomer, 26 Dec 2026: he didn't like the free Phosphor ones; the package is gone). They come from the logo:
  straight rounded lines in the text colour and **one plum stroke per icon**, like the slash of the tally; signs (+ − ✓ ✕, arrows) are one colour and thicker; done states are solid.
  «Contar» and the scan button are the logo itself (`Tally`); `Barcode` is only for «Enseñar un código». The plum is `color-mix` with `currentColor`, so it also shows on plum buttons and over the camera
  without telling the icon. A new icon = one `make({ l, a })` on the 24 grid; don't add an icon package.
- No backend, no router, no Redux. Persistence is `localStorage`. The shared summary image is
  drawn by hand on a canvas (`makeInventoryImage`), always in the light theme.
- Type is **"Editorial"** (Yomer, 29 Nov 2026): **Fraunces** (soft serif, `serif()` helper, `SOFT` 100) for the
  big totals and italic "máquinas"; **Geist** with tabular numbers for everything else.
  No monospace (it read as "robotic"). The wordmark is **«STOCKITO» in Geist 700 caps, tracking 0.14em** (`wordmark()`;
  Yomer, 20 Dec 2026: straight like the tally lines), in the header, splash, mini previews and the shared image. Fonts via `@fontsource-variable/*`, imported in `src/index.css`.

## Look ("Ciruela")

- Colours are CSS variables (`--st-*`) defined once in `THEME_CSS` in the component; the JS
  constants `INK`, `PAPER`, `SURFACE`, `LINE`, `MUTED`, `ACCENT` point at them. Warm stone greys,
  one deep plum accent (`#5E2750`) used only for the main action and the logo's slash; machine
  colour dots are the only other colour.
- **Light only for now** (Yomer, 28 Nov 2026). Dark values exist in the mock canvas; to bring dark
  mode back, add a `prefers-color-scheme: dark` block to `THEME_CSS`.
- On launch a 1.3 s plum splash (`Splash` + `sp-*` keyframes in `SHELL_CSS`; Yomer, 26 Dec 2026): a barcode is read by a line of light,
  its bars merge into the four tally strokes and the light itself stays as the slash; then the plum shrinks into the count button, whichever element has
  `data-splash-target` (without one it closes at the bottom). It sits on top of the app, only animates transform/opacity, and leaves when the app is loaded and
  0.9 s have passed. Skipped with prefers-reduced-motion and on reloads in the same session. On the very first use it closes into «Contar» on the welcome.
- App icon: the plain tally on flat plum stays (Yomer, 26 Dec 2026, after seeing two alternatives). iPhones only change the icon if the app is removed and added again, which deletes its data.
- **Cristal** (20 Dec 2026, Yomer): bottom bar is a floating glass capsule (list scrolls under it) with a big raised plum scan button in the centre,
  the bar's only plum (Yomer, 22 Dec 2026; «Resumen» is white glass there, `BAR_GLASS`; both sides are equal width so it stays centred), zone switch is a
  glass pill with a white thumb, sticky bars are translucent, model cards use `GLASS_CARD` over soft plum/sand blobs
  painted behind the scroll area (radial gradients, **never `filter: blur()`** on big elements: in Safari/Chrome tabs on iPhone it made opening a sheet take ~2.3 s to paint vs 0.12 s; measured 20 Dec 2026). Numbers and colour dots stay solid for legibility. Former solid-ink buttons (filled +,
  Cancelar) use `INK_GLASS` (ink 88% + blur). Done vs to-do must differ: reviewed models show a small green check (`DONE_DOT`, not a «Revisado» label: 12 labels were noise)
  (soft green), «Revisado · siguiente» uses `TODO_GLASS` (white glass). Yomer 20 Dec.
- **No blur under the header of the screens** (Yomer, 30 Dec 2026: «Seguir contando» and «STOCKITO» looked washed out on the iPhone). It was iOS 26's own scroll edge effect: in the installed app it blurs the top ~100 px of the page,
  buttons included, and no CSS or meta turns it off. From WebKit's source (`fixedContainerEdges`) and Yomer's screenshots (the new scanner, `fixed inset-0`, was always sharp; the old one wasn't), it goes away when the top edge is a **fixed, full-width box with a solid colour**: that is why
  `.app-shell` is `position: fixed` with `PAPER`. Don't make it relative, nor put a narrow fixed element at the top centre.
  The colour of the clock strip comes from the same rule. A box as big as the screen never replaces the colour already taken, so the splash left the strip plum on the home (Yomer, same day, 14:41).
  Hence `.st-strip` in `index.html` and `demo/index.html`: 12 px, above everything, outside `#root` so it is never unmounted, and invisible (`background-clip: text`). It must be more than 10 px tall; its colour is the paper's.
  While the logo shows, `Splash` puts a second one above it in plum (Yomer, same day) and removes it as the plum starts to shrink. It is a second element, not a colour change, because iOS samples again when a fixed element appears or goes. Sheets do the same with `Strip` (cristal.tsx), in the colour of the darkened background: **a new sheet wrapper with its own scrim needs a `<Strip />`**. Also, in `Page` (home, summary, Historial, registered count) the list starts below the header instead of passing under it;
  a 12 px gradient without blur (`Edge`) softens the cut while scrolled. Chromium doesn't reproduce the effect: check on an iPhone.
- **Glass while scrolling, in sheets and the scanner list** (Yomer, 26 Dec 2026): `GlassScroll` ([src/cristal.tsx](src/cristal.tsx)) lays the header **over** the scroller; `SheetScroll` uses it for Ajustes, Ayuda and Problemas recibidos; also the scanner list, the «Modelo a modelo» sheet and, with `SheetHead` (title stays on top), the machine card, «Añadir a mano» and «¿Qué modelo es?». The blur lives in the `Veil`, never on the header itself. It is transparent at rest and shows over the first 16 px of scroll.
- Header (Yomer, 20 Dec, from his reference image; compacted the same day: wordmark and «N/M revisados» share the top row, total 46 px, 26 px chips, shorter sticky bar when zones are off): «N/M revisados» is a pill (green with ✓ when all done), date/saved time and
  «vs. <día>» are thin-bordered chips (`HEAD_CHIP`, calendar/arrows icons), and the review strip fills in plum (`ACCENT`).
- Reviewed models collapse into one line with their total; tap to reopen.
- «Resumen» never blocks (Yomer, 22 Dec 2026; before, the first tap jumped to the first unreviewed model): it opens at once and,
  if models are missing, shows a soft «Faltan N por revisar · Ver cuáles» row that opens «Revisión». Scanned units don't mark a model as reviewed.
- **Resumen buttons** (22 Dec 2026, Yomer: saving outweighs sending): «Guardar conteo» is the big plum button (`SAVE_PLUM`, with machines + date); WhatsApp,
  Copiar and Imagen are white glass tiles below. Once today's saved entry equals the counter (`isSaved`) it stays as a white «Conteo guardado · Ver guardados»
  row that opens the entry, until the count changes (it used to revert after 2.5 s and Carlos tapped it 5 times); taps within 800 ms of saving are ignored.
  Closing the summary after a save gives «Guardados» one pulse (`saved-pulse`). The «Faltan N» row is hidden while saved, and while correcting a saved count. Saving the same stock as on another day creates today's entry
  (`recordHistory` only skips duplicates within the day, or on «Reiniciar»).
- **Máquinas en 3D** (Yomer, 22 Dec 2026): `MachineIcon` shows a 3D render per model **and colour** from `src/machines3d/<model>--<color>.webp`
  (240 px, own models built from the official product photos, no logos). Source and renderer: [tools/machines3d/](tools/machines3d/) (Blender as a
  Python module, not a project dependency). New colour = one line in `IMAGES` of `render.py`; new model = a function in `models.py`. `machines.test.tsx`
  fails if a catalogue colour has no image. Without a colour, `DEFAULT_COLOR` picks a sample. The silhouettes below stay as fallback (offline, or no render).
- **Unsaved changes** (22 Dec 2026, Yomer): the header chip says «Guardado hoy, HH:MM» only when the counter matches today's saved entry (`matches`, zones included);
  before, any edit made it say so. Once something changes after saving (`unsaved`) it becomes the button «Cambios sin guardar **Guardar**» (`saveChanges`, no summary needed) and
  «Resumen» gets an amber dot, visible when the header scrolls away. `conteo-actual.entry` holds the id of the saved entry the counter came from: saving again the same day
  updates that entry at any time, and after «Reiniciar» (`""`) a new count is a new entry. Data without `entry` keeps the old rule (update within 15 min).
- **Siluetas** (Yomer, 20 Dec 2026): [src/machines.tsx](src/machines.tsx) has one simple line drawing per model (`MachineIcon`,
  viewBox 64, own drawings, no logos; unknown models fall back to a generic machine, `"?"` = unknown code). Shown in the
  «Modelo a modelo» sheet header (stone fill) and in the scanner: a read box draws the machine and fills it with the colour
  swatch (+1), a new code wobbles the «?» and the «¿Qué modelo es?» sheet shows it. Add a shape to `SHAPES` when a model is added.
- **Zones Mostrador / Depósito** (29 Nov 2026, from Carlos: he counts outside the POS, then inside; internal ids `fuera` / `dentro`). `counts`/`extras`/`reviewed`
  are the active zone; the other zone waits in `parked` (stored as `zone` + `other` in `conteo-actual`). History entries keep
  `counts`/`extras` as the sum of both (Sheet stays compatible) plus `zones` and `zoneTotals`. The summary can send
  «Todo» or one zone (`scope`); row +N/−N compares with the same zone of the last count
  (counts saved before zones count as Mostrador).
- **Ajustes del teléfono** (20 Dec 2026, `conteo-ajustes` = `{ zones, hidden }`): menu switch «Separar mostrador y depósito»
  (off = one list, no zone selector; turning it off merges the other zone in) and «Ocultar modelos» (each row has a switch with an eye in the thumb: green + open eye = visible, opaque grey + eye-slash = hidden, hidden names struck through; Yomer 20 Dec; models at 0 in all recent saved counts are grouped on top, the rest by category; hidden models
  don't show for counting unless they already have units; summary/WhatsApp/image still list them at 0 for GESIMO).
  Review progress counts only shown models. **Hidden by default for everyone** (`DEFAULT_HIDDEN`, Yomer 22 Dec 2026: nobody stocked them since Oct, Carlos confirmed):
  Lattissima Touch, Vertuo Plus, Vertuo Lattissima, Bundle Pop + Travel Mug. `hidden[key]` is `true` (hidden by hand), `false` (shown by hand)
  or absent (= default); read it only through `isHiddenIn`.
  These live in the single «Más» menu sheet (titled «Ajustes», opened by the gear in the bottom bar; no separate Ajustes screen since 20 Dec) : grouped iOS-style (Yomer, 20 Dec): «CÓMO CUENTAS» (Forma de contar card, then a card with Separar mostrador y depósito + Ocultar modelos), «TUS CONTEOS» (Resúmenes guardados, Revisión, Tu nombre), and Reiniciar alone in its own card at the end. It has «Forma de contar» (`view`): «Lista completa» (default,
  the classic scroll) or «Modelo a modelo» (design B: one row per model; tapping opens a sheet with its counters and
  «Listo, revisado»). Each option has an animated mini phone (`ModePreview` + `MP_CSS`, plain CSS keyframes, off with
  prefers-reduced-motion).

## Layout

- [src/InventarioNespresso.tsx](src/InventarioNespresso.tsx) — the entire app: data model
  (`CATEGORIES` → models → brands → color keys), counters, the GESIMO summary sheet, and the
  WhatsApp/clipboard/image export builders.
- [src/main.tsx](src/main.tsx) — entry point. Mounts the shell and installs the
  `window.storage` → `localStorage` shim (see Gotchas).
- [src/shell.tsx](src/shell.tsx) — mounts the app or the scanner in the same document (see «Camera permission» in Gotchas).
- [src/index.css](src/index.css) — Tailwind import + base styles.
- [src/__tests__/](src/__tests__/) — Vitest + Testing Library (jsdom). `counting.test.ts` tests the pure helpers
  (exported at the bottom of the component); `app.test.tsx` renders the whole app with an in-memory
  `window.storage` and offline `fetch`. CI: [.github/workflows/test.yml](.github/workflows/test.yml) runs on every PR.
  If you change the WhatsApp text on purpose, update the exact expected text in `app.test.tsx`.
  `fotos.test.ts` / `fotosIntentos.test.ts` run the real scanner reader (own readers + ZBar + ZXing) on 62 photos of real boxes, by model
  ([src/__tests__/fotos/LEEME.md](src/__tests__/fotos/LEEME.md)): a photo that reads today must keep reading, none may give another
  box's code. The repo is public: mask serial numbers before adding a photo.
- [src/global.d.ts](src/global.d.ts) — declares `window.storage` so editors don't flag it.
- [index.html](index.html) — Vite HTML shell.
- [sheets/](sheets/) — optional Google Sheets backend (`Code.gs`, an Apps Script web app) and its
  setup guide (`LEEME.md`). The app talks to it via `SHEETS_URL` at the top of the component.
- [deploy/](deploy/) — `push.sh` (build + rsync to the VPS) and `nginx-stockito.online.conf`
  (a copy of the server's nginx vhost, for reference).

## Commands

```bash
npm install        # installs from the public npm registry (see Gotchas)
npm run dev        # dev server -> http://localhost:5173
npm run build      # production build -> dist/
npm run preview    # serve the production build locally
npm test           # Vitest: counting, WhatsApp summary, history, new count, diff, scanner on real photos (~25 s)
```

## Deploy

**GitHub Pages (free, current target):** [.github/workflows/deploy.yml](.github/workflows/deploy.yml)
builds and publishes `dist/` on every push to `main` (repo must be public, Settings → Pages →
Source: GitHub Actions). `vite.config.ts` uses `base: "./"` so the same build works at
`yomergonzalez.github.io/stockitoonline/` and at a custom root domain. The app is a PWA
(`public/manifest.webmanifest`, `public/sw.js` network-first offline cache, icons in `public/`)
so it can be installed on iPhone via Safari → Share → Add to Home Screen.
**Always the latest version** ([src/autoUpdate.ts](src/autoUpdate.ts), 21 Dec 2026, Yomer: the iPhone PWA stays in the
background for days): on open and every time the page comes back to the foreground, it fetches the page's HTML with
`no-store` and compares the Vite entry script hash; if it changed, it reloads, but never while the screen is busy
(`setUpdateBusy`: any sheet open, a number being typed, undo toast; in the scanner also while reading or with the camera
live, since a reload can re-ask camera permission on iOS). Pending updates apply when the sheet closes. `sw.js` fetches
navigations with `cache: "no-cache"` because GitHub Pages sends `max-age=600`. It has **no `skipWaiting`** (26 Dec 2026): replacing the
previous worker with the app open could hang in Chrome a navigation made at that moment («Contar» 1-2 s after opening). A sessionStorage guard stops reload loops.
A page the server redirected must never be returned by `sw.js` as it is (26 Dec 2026): the browser rejects it, and `/instalar` gave ERR_FAILED to whoever had opened the app before.
`public/ayuda.html` and `public/instalar.html` exist so that the links without the final slash are not redirected (phones that still have the old worker); a new page to share needs its own.
When adding a new sheet/modal state, add it to `updBusy`.

**Legacy VPS deploy:**

The app is a **static SPA** served by **nginx** on a DigitalOcean VPS (`178.62.204.145`,
Ubuntu 24.04), sharing the box with another site (`migrantis.es`) via name-based virtual hosting.
To ship a change:

```bash
./deploy/push.sh   # npm run build + rsync dist/ to root@178.62.204.145:/var/www/stockito.online
```

- HTTPS is a **Let's Encrypt** cert (auto-renewing) covering `stockito.online` + `www.stockito.online`.
- nginx vhost on the server: `/etc/nginx/sites-available/stockito.online` (mirror kept in
  `deploy/`); SPA fallback is `try_files $uri $uri/ /index.html`.
- DNS is managed at **Namecheap** (two A records for `@` and `www` → the VPS IP).

## Gotchas

- **`.npmrc` pins the public npm registry on purpose.** This machine's global npm points at a
  corporate Artifactory that hangs for this project; [.npmrc](.npmrc) overrides it with
  `registry=https://registry.npmjs.org/`. Keep that file.
- **`window.storage` is shimmed in [src/main.tsx](src/main.tsx).** The component was authored for
  an "artifacts" sandbox that provides `window.storage`; in a real browser it's `undefined`, so
  `main.tsx` backs it with `localStorage` (keys `conteo-actual` for the live count + reviewed models, `conteo-historial` for up to 30 saved past counts, `conteo-uso` for how the current count is being done). **Do not rewrite the component to
  call `localStorage` directly** — the shim keeps the component portable and untouched.
- **The build intentionally skips type-checking.** `npm run build` is just `vite build` (esbuild).
  The component is plain untyped JS inside a `.tsx`, so a `tsc` typecheck would fail on implicit
  `any` — do **not** add `tsc -b` to the build script.
- **History sync is keyed by a random device id, not the nickname or auth.** Each phone gets
  `conteo-dispositivo` (`d` + 24 hex) when it first opens (since 20 Dec 2026; before, at its first save with a name); every Sheets call sends it as
  `device`, and `Code.gs` keys rows by `id:<device>` (column Clave), so two people with the same name
  never see each other's counts. The nickname (`conteo-apodo`) is only the «Contado por» label.
  Phones that already had a nickname before the id get one on load plus `conteo-reclamar` = "1": their
  `list` calls send `claim: true` until Code.gs answers `claimed`, which moves the old nickname-keyed
  rows to that device once. A new phone never claims. Old app versions without `device` still work by nickname.
  History does not move to a new phone. The nickname is called **«Tu nombre»** in the UI. Unsynced saves and deletes are kept locally
  (`synced: false`, `deleted: true` tombstones) and retried on load, on `online`, and when the
  history opens. The name is asked only at the first save/send ("¿Quién firma el
  conteo?", `withName`), never on first open; «Ahora no» continues without one.
- **Usage data.** Each saved entry carries a `usage` object (`makeUsage`: via, minutes, edits,
  typed, undos, reviewed/models, loadedFrom, path of first-touched models, secs per section,
  quick-nav jumps, maxScroll %, os, installed, app version; since v4 also `mod` = per model
  `{ s, n, minus }` (seconds since the previous edit, edits, decrements), `stuck` (2–30 min gaps between edits,
  from → to), `ups` (scroll-ups over half a screen, not counting quick-nav), `screens`, `dead`/`deadAt` (taps on
  non-buttons in the list, by model), `sheetOpens`; since v6 also the rhythm of «+» taps, to decide on a «+5» button: `plus` (total «+» taps),
  `gaps` (pauses between consecutive taps on the same row, buckets ≤300, ≤500, ≤800, ≤1200, ≤2000, >2000 ms) and `runs`
  (`[row, taps, ms]` for 3+ taps with ≤2 s between them). Read these from **Datos**: Eventos cuts its detail at 2000 characters; bump `USAGE_V` and `APP_VERSION` when it changes).
  The app also sends one `event`/`open` per load, `leave` when the page is hidden with edits not yet saved
  (once per batch of edits, `keepalive`), and `error` (max 3 per load). Events go even without a name: every
  phone gets its device id on first open (counts still need a name to reach Sheets). `Code.gs` logs
  open/save/delete/leave/error to an append-only **Eventos** tab; `sheets/Uso.gs` turns Datos + Eventos into an
  owner-only **Uso semanal** tab (incl. half-done counts, phones that open but never saved, errors). Never expose that data through a public web-app action: device ids
  are access keys.
- **Scanner access (`/demo/`).** Since 22 Dec 2026 (Yomer) the bottom bar's barcode button (`./demo/`) is shown to everyone. The
  «Registrar modelo» tab only shows when SHA-256 of `"stockito:" + device id` (first 16 hex) is in `REGISTRAR_DEVICES` (Carlos, Yomer),
  or after opening `/?registrar=<clave>` once, or typing the clave as «Tu nombre» (sets `conteo-registrar` = "1"). Anyone can still teach an
  unknown code while counting: it works at once on their phone, and the worker stores it in `propuestas` (not `codigos`) unless the device
  is in the worker's `ADMINS`; only `OWNERS` (Yomer's phones) see «Códigos por aprobar» in the scanner and approve or reject. Only hashes
  live in the code: device ids are access keys.
- **Shared codes beat learned ones** (23 Dec 2026). In the scanner, a code learned on the phone (`scan-demo-codigos`) only applies while the
  shared list lacks it, while it is unsent, or while the list still says exactly what was corrected here (`over`); see `localWins` in
  `scanLogic.ts`. Before, the phone always won and corrections made in D1 never reached it.
- **Pixie colours** (Yomer, 24 Dec 2026: in the read card; 26 Dec: also in the stock, since searching for the blue one found nothing): `BOX_COLORS` / `withBoxColor` in `scanLogic.ts`
  maps each Pixie code to Azul, Plata (De'Longhi), Verde or Titan (Krups). The catalogue, `counts`, totals, GESIMO, WhatsApp, the image and the Sheet keep **one Pixie per brand**. The colour travels apart,
  in `boxes` ([src/boxColors.ts](src/boxColors.ts)): `scan-demo-colores` in the scanner, then `boxes: { fuera, dentro }` in `conteo-actual` and in each history entry. It is never sent to the Sheet, so `syncNow` puts it back
  on what the Sheet returns. **The quantity always wins**: `persist` trims the colours to the machines of each zone (`fitZones`), and what has no colour (added by hand, older counts) shows as «Sin color».
  Only the new flow shows it, through `splitBoxes` (rows with `box`; pass them to `adjust` as they are). CitiZ and Lattissima One also have several codes and no colour in the catalogue: their colours are not known yet.
- **New scan screen** (26 Dec 2026, Yomer; for everyone since the same day): list on top (two-line rows, tap a row for − / +), camera below with round glass buttons over the image
  (`Lens`, the scan one in translucent plum; the whole lower strip of the camera reads when held, for left and right thumbs), «Revisar N máquinas» at the bottom (see the new flow below) and a «…» menu for the rest. Pieces in
  [src/demo/pantallaNueva.tsx](src/demo/pantallaNueva.tsx). Everyone gets it by default (`FOR_ALL`), and nothing is stored on those phones.
  **Way back for everyone:** `FOR_ALL = false` in that file and publish; Yomer and Carlos keep the new one (`TESTERS`). For one phone: `/demo/?pantalla=antigua` (`nueva` returns; a link opens in Safari, not in the installed iPhone app, which has other data). Both screens share the
  reader and read the same area of the image at the same size: the video is centred on the scan box (`useCamLayout`). The old screen and app stay for now as the way back; delete them with the flag once the new flow has settled. `app.test.tsx` tests the old app.
- **New flow** (26 Dec 2026, Yomer; for everyone since the same day): home → scan → summary → «Registrar» → home. Same switch as the new scan screen (`useNewScreen`, `FOR_ALL`): going back turns both off.
  «Volver a la pantalla anterior» in the scanner's «…» menu only shows on phones that have the choice stored (Yomer, Carlos). Screens in [src/flujoNuevo.tsx](src/flujoNuevo.tsx),
  pure logic in [src/stock.ts](src/stock.ts); saving stays in the component (`register`, `adjust`).
  - **Home** shows the last saved count to answer «do we have the yellow one?»: search + colour chips, **one card per model** with its total and its colours inside
    (in one flat list the models were hard to tell apart). **Always in GESIMO order** (models, brands and colours; also in searches and in the machine card; Carlos, 30 Dec 2026): sorting by quantity mixed Krups with De'Longhi. Wording: «N disponibles», «Última actualización», never «contadas». Fraunces only for the big total. No registered count → a welcome (`Welcome`): three machines, one sentence and
    «Ver cómo funciona» (opens «Ayuda»); Yomer rejected a paragraph and a Fraunces headline there, and the empty scanner uses Geist too. **The app never opens the scanner by itself** (Yomer, 26 Dec, evening: it used to, and the first thing a new person got was the camera permission).
    Tapping a machine opens its card (`Ficha`) in a sheet over the home (Yomer, 26 Dec: it used to fill the search box and replace the list, and it wasn't clear how to leave). The search box is only for searching;
    a search with a single result still shows the card in place, as the answer. The sheet reports itself with `onSheet` (`homeSheet` in `updBusy`).
  - **«Registrar» is the only save, and it comes last** (Yomer, 26 Dec: a summary that is already saved left its buttons without a purpose). The scanner's «Revisar N máquinas» adds the boxes to
    `conteo-actual` and opens `../?revisar=1`: the summary, not saved yet, with «Corregir» and «Añadir». Its one main button, «Registrar N máquinas», saves and goes home, which shows «Conteo registrado»
    with WhatsApp one tap away. Today's registered count opens from the home total: share buttons, and after any change «Guardar cambios» / «Descartar cambios».
  - **«Registrar» a new count, «Guardar cambios» when correcting today's registered one** (Yomer, 26 Dec, evening; before it was «registrar» for both): the button itself says which of the two you are in.
    Notices match: «Conteo registrado» / «Cambios guardados», «Conteo sin registrar» / «Cambios sin guardar». The list of counts is «Historial» (`HIST`). Phones without the flow keep «guardar» / «Resúmenes guardados».
  - **«Historial» and a registered count** (26 Dec, Yomer; `HistoryPage` / `EntryPage`): full screens, not sheets. The list is grouped by month; each card says which models changed since the
    previous count (`changesBetween`). A registered count has two tabs: «En stock» (only what there is, model cards in GESIMO order) and «Formato GESIMO» (`GesimoList`; Yomer, 30 Dec 2026, before just «GESIMO», which it still says under 350 px wide; every box of the form with its zeros,
    hidden models too, to copy by hand). The summary has no GESIMO tab, before or after registering (Yomer, 26 Dec): the point there is to confirm and register. **Home has the same small toggle** next to the wordmark: «Formato GESIMO» shows the last count ready to copy into the form, without WhatsApp or «Historial». Deleting is only inside a count (two taps); «Corregir» only for today's.
    Phones without the flow keep the old sheet.
  - **Share from the home and from any count in «Historial»** (Yomer, 26 Dec): a small icon next to «En stock / Formato GESIMO» (`ShareButton`) opens a sheet with WhatsApp, Copiar and Imagen.
    It sends that registered count (`entryDoc`: its data, date, name and zones), never the counter, and saves nothing. The text and image builders take what to send as `d`; without it, the counter (`liveDoc`).
  - Nothing asks on leaving: the home says «Conteo sin registrar» (or «Cambios sin guardar») with «Descartar» (asks first, `dropLeft`) and a button that names where it goes:
    «Seguir escaneando» (boxes still in the scanner) or «Revisar» (the summary). The «Conteo registrado» notice goes away by itself after 6 s (`DONE_MS`) or on leaving the home; afterwards WhatsApp is behind the total. «Seguir escaneando» in the summary moves the count back to the scanner's list (`backToScanner`), or it would look empty.
  - **«Contar» always asks when the counter holds something** (`startCount`, `AgainSheet`; counting again would add on top): today's registered count, unsaved changes to it, or a half-done count.
    Yomer, 26 Dec, evening: after leaving a correction without registering, «Contar» → «Contar a mano» opened on those machines, and registering there would have replaced today's count. The changes can be saved or
    discarded before starting from zero. A correction down to 0 asks too. The hand list says «Corriges el conteo de hoy, HH:MM» and the scanner «Se añadirán a las N del conteo de hoy».
  - **What was added by hand must be seen** (Yomer, 26 Dec: only the total changed): after «Añadir a mano» the summary scrolls to the row (GESIMO order, often off screen) and marks it
    with «+N» for 4 s (`hit`, `.row-hit`). In the scanner the row says «+N» too, and ↺ removes all N (`last` = `{ t, n }`).
  - The full list by hand is `?mano=1` («Contar a mano», shown in the scanner while empty); single machines go through the keyboard button, «Añadir a mano».
  - **Ajustes in the flow** (Yomer, 26 Dec: «Forma de contar» is no longer relevant): only zones and «Tu nombre». «Contar a mano» is always «Modelo a modelo» (`listView`;
    the stored `view` is not changed). «Reiniciar» became «Descartar conteo sin registrar» (`dropLeft`): shown only when there is one, it also empties the scanner's list and, unlike `doReset`, saves nothing to
    the Historial, since the home would show half a count as the stock. Phones without the flow keep the full Ajustes.
    **One-line rows** (Yomer, 26 Dec: the thin grey subtitles looked like any app): in the flow's Ajustes no row has a subtitle and the name sits on the right. In Ayuda a subtitle stays only where it says
    something the title doesn't (install, videos), darker and heavier (`SUB`).
    «Ocultar modelos» left too (Yomer, 26 Dec: GESIMO needs every model, zeros included): in the flow no model is hidden, whatever was chosen before (`hiddenNow`; the stored `hidden` is kept for the old app).
    **«Ayuda»** (Yomer, 26 Dec 2026; [src/ayuda/Ayuda.tsx](src/ayuda/Ayuda.tsx), flow only): a row there opens the 20 s video (1.8 MB, downloaded only when tapped, not cached offline: `sw.js` skips it), the four steps and
    the usual problems. **Its texts name the buttons: when the flow changes, change them too.** No contact details (the repo is public).
    **Install and links to share** (Yomer, 26 Dec 2026): `/ayuda/` and `/instalar/` are separate pages like `/demo/` ([src/ayuda/Pagina.tsx](src/ayuda/Pagina.tsx), entries in `vite.config.ts`): no home, no camera, nothing stored until a problem is sent,
    and they must not import the app component (that is why `src/telefono.ts` and `CODES_API` in `codes.ts` exist). Installing from them opens the home (`start_url`). «Instala Stockito en el móvil» in Ayuda shows to everyone, installed or not (Yomer, same day), with «Comparte Stockito» below: the phone's share sheet, or copy, always with `INSTALL_URL` (final slash).
    On iPhone the installed app starts empty (storage apart from the browser), so the texts say to install before counting. Two videos, Safari and Chrome (a switch, starting on the browser in use), redrawn from Yomer's recordings with every tap marked: **never add the originals to the repo**, they show contacts.
    **«Cuéntanos un problema»** (same day, no AI; [src/ayuda/avisos.ts](src/ayuda/avisos.ts)): a sentence plus the phone data shown on screen, sent to the worker (`/avisos`, table `avisos`). What is sent and what is shown must stay the same.
    Only Yomer's phones (`OWNER_DEVICES`) get a dot on «Ajustes» and «Problemas recibidos»; «Ya está» hides one, nothing is deleted (they are the real questions for a possible help agent).
    Only «Añadir a mano» keeps the four `DEFAULT_HIDDEN` behind «Otro».
  - **Back gesture** (26 Dec, Yomer: swiping back in «Historial» did nothing): [src/atras.ts](src/atras.ts) keeps one browser history entry per open screen or sheet, so back closes the top one.
    **A new screen or sheet in the flow needs its `useBackLayer(open, close)`**, and moving between the app and the scanner goes through `nav()` / `goHome()`, never `location.href`. Entries hold `{ d, up }`
    (layers open here, entries back to the home). «Registrar» goes back to the home already in the history, so the registered summary is not behind it; the notice travels in `st-aviso`.
    Back from an unregistered scanned summary returns its machines to the scanner list (mark `st-vuelta`, `backToScan` in `stock.ts`), same as «Seguir escaneando». «¿Qué modelo es?» doesn't close with back.
    For everyone: a page restored by back whose stored count changed meanwhile reloads, or the next tap would save the old one over it.
    White while swiping (Yomer, 26 Dec, installed app, now and then): `index.html` and `demo/index.html` set the background inline, so a page that loads again after the gesture is never white.
    The picture shown under the finger is iOS's own; WebKit draws plain white when it didn't take one and only the page colour when it dropped it to free memory (`ViewGestureControllerIOS.mm`). The page can't change that;
    the only way out would be our own edge gesture without browser history entries.
  - **Zones while scanning** (Yomer, 26 Dec: with zones on, the scanner didn't show them until «Revisar» and sent every box to one zone): with zones on, the list header is a
    Mostrador / Depósito switch chosen before reading; each box goes to the active zone, the list shows only that zone, the read card and the scan button name it, and «Revisar» no longer asks.
    An open row can be passed to the other zone. Logic in [src/demo/zonas.ts](src/demo/zonas.ts): `scan-demo-conteo` stays the sum of everything (the home and the old screen read it) and `scan-demo-zonas` says
    how many are in each zone. **The sum always wins**; boxes without a zone (scanned before the setting or this version) are never guessed: «N cajas sin zona · Elegir zona», and «Revisar» asks for those only.
    A new count always starts in Mostrador.
  - Zones are switched off once on each phone that gets the flow (`conteo-flujo`; if the old, already saved count was just emptied on load, only the setting changes: merging would bring it back as «sin registrar»), except where Depósito is in use (current count or Historial) and on Carlos's phones (`ZONE_DEVICES`).
    With zones on, the summary shows «Mostrador N · Depósito N», and the counter stays open in the zone just scanned (`openZone`), so what is added by hand there goes to that zone.
- **Camera permission: ask as little as iOS allows** (Yomer, 26 Dec 2026: «siempre me pide el permiso»). An installed web app can't keep the permission: iOS asks once per launch (WebKit bug 327237, open).
  Within a launch, per WebKit's source (`UserMediaPermissionRequestManagerProxy.cpp`, `WebPageProxy::didChangeMainDocument`), the grant is lost when the page the app was launched with loads again or is restored by back;
  with the camera closed over 1 min it only counts if asked for from a tap; over 10 min it is gone. So in the new flow:
  - **The app and the scanner are one document** ([src/shell.tsx](src/shell.tsx), `startShell` in `atras.ts`): each visit is a «page» in `history.state.pg`, mounted from scratch as if loaded, and the URL never changes.
    Go through `nav()` / `goHome()`; never link to `./demo/` or load a page. Read and remove `?…` with `query()` / `dropQuery()`, not `location.search`. `/demo/` still works as a page of its own (old links, old screen).
  - **Whatever opens the scanner asks for the camera in the tap itself** (`openScanner` → `warmCam` in [src/demo/camara.ts](src/demo/camara.ts)). Reopening without a tap (back gesture) after 1–10 min waits for «Abrir cámara» instead of prompting (`opensAlone`).
  - Without permission (`noCamHelp`; Yomer, 30 Dec 2026, after Leti got 9 visits of instant rejections): after «No permitir» iOS rejects every request, taps included, until the page loads again.
    So on iPhone the button reloads («Pedir la cámara otra vez»; the scanner's list is stored, and it comes back to the scanner), and the short numbered steps of that browser only show if it is still blocked after that. Android shows its Chrome steps at once.
    `noCamHelp` is not tried on a real iPhone.
  - Checked only with a model of those rules in Chromium, not with WebKit.
- **How a scan box is read** (which crops, in which order) lives in [src/demo/boxReader.ts](src/demo/boxReader.ts), without React or camera, so the
  photo tests go through the same path as the scanner. Change it there, not in `ScanDemo.tsx`.
- **De'Longhi labels print EAN bars ~1/3 too thin** (Pixie EN127, Pop ENV90; measured 23 Dec 2026). ZXing assumes bars and gaps
  share one scale, so it rarely reads them and sometimes returns another number with a valid check digit (`8004399…` → `2023396…`).
  [src/demo/eanFino.ts](src/demo/eanFino.ts) fits the two scales separately and runs before ZXing on the scan box and its rotated crops.
- **Reader order** (24 Dec 2026, after comparing 8 libraries on the real photos: paid Scanbot/Dynamsoft 42 of 62, ours went 22 → 33): `eanFino` → ZBar
  ([src/demo/zbar.ts](src/demo/zbar.ts), `@undecaf/zbar-wasm`, LGPL, unmodified and in its own wasm file) → ZXing, then the extra crops. **ZXing's EANs only count if
  the code is already known**: it invents numbers with a valid check digit. [src/demo/eanBorroso.ts](src/demo/eanBorroso.ts) (the `"blur"` step, ~60 ms) reads
  small or blurry EANs (1.2–2 px per module) by comparing each digit with how it would look blurred, not by measuring bars. Thin-bar labels need a
  bigger lead there (`SUM.thinGap`): Pop Mango gave a repeatable false `7004396024049`. Thin, blurry `8004399…`
  looks just like `7004396…` and `checkNewEan` agrees, so `vet` rejects that prefix (`MIRAGE`, no machine starts with it).
  Second round the same day (33 → 51 of 62, 53 with the strap fix): [src/demo/eanConocido.ts](src/demo/eanConocido.ts) (step `"known"`) draws every EAN of the shared list as the
  camera would see it and picks the one that matches, instead of decoding digits; each digit must also beat the other nine, so a new box is not taken for a
  similar known one (tested by removing each photo's code from the list). [src/demo/code128Borroso.ts](src/demo/code128Borroso.ts) (step `"sku"`) reads small or
  blurry `55N0000xxx` and `(01)…` Code 128; it only accepts `55N0000` + 3 digits (drawn labels gave invented 55N numbers without that rule).
  **An unknown EAN is never trusted on one reader's word** (`vet` in `boxReader.ts`): with the strap over the label, Yomer's iPhone read `8004399327924` as
  `8004399587984`. It must look like that code when drawn (`checkNewEan`) or be read the same by two readers.
  `readKnownEan` accepts one digit fully hidden (strap) only if the other eleven are clear (`HIDDEN`): two valid EANs never differ in just one digit. The strap also adds or hides bar edges, so there
  `findZones` gets `slack` 8; with the exact count it found the label only now and then.
  **On for everyone since 24 Dec, with no way to switch** (Yomer): the old reader and its button are gone (last in PR #95; the saved `scan-demo-lector` is ignored).
  ZBar is never awaited while it downloads: on a bad connection the scanner would freeze.
- **Two threads** (24 Dec 2026, Yomer asked for speed): the slow own readers (`known`, `sku`, `blur`, in [src/demo/ownReaders.ts](src/demo/ownReaders.ts)) run in a Web Worker
  ([src/demo/readerWorker.ts](src/demo/readerWorker.ts), page side in [src/demo/readerHelper.ts](src/demo/readerHelper.ts)) while the page tries the box and one crop per frame. The worker gets nothing until the
  first frame fails, so easy labels don't pay for it. Its answer only counts for the same press and for a frame not used yet. If it fails or takes over 3 s, `readFrame` goes back to one thread
  (that path is what the photo tests cover; `hilo.test.ts` covers the shared one). The worker must not import `scanLogic.ts` (it pulls in the whole app): what it needs is in `codes.ts`.
  The pause between frames went from 120 to 35 ms; `fresh()` in `ScanDemo.tsx` makes sure each read uses a new camera image, or the double read would not protect.
  Combining several frames (votes or averaging) was tested the same day and dropped: no gain for the same waiting time.
- **The read card (2.2 s, covers the camera) goes away on the next press** (Yomer, 24 Dec 2026), so whoever scans fast can aim at once; it stays big so a wrong colour is easy to spot.
- **Data is per-browser.** `localStorage` is not synced across devices; each phone/browser keeps
  its own counts.
