# Architecture notes

Carried over from the Lovable era AGENTS.md (moved here 2026-12-08). Some details have changed since: search now also falls back to public/gazetteer.json, the globe has Map/Night/Satellite looks, and planning books can be shared through Supabase when it is switched on. Treat the code as the truth where they differ.

- Keep sample journey data in browser-safe modules and lazy-load the native MapLibre globe behind ClientOnly, because WebGL and map creation require the DOM.
- Hydrate a validated device-local book library after mount, migrate legacy user places once without sample rows, and re-read before explicit writes; this preserves SSR consistency, book isolation and unreadable storage.
- Use configurable Photon search with debounce, cancellation and query caching for live place suggestions; public Nominatim forbids autocomplete.
- Detect custom-pin countries locally from GeoJSON polygons and compress user photos before localStorage writes; this avoids reverse-geocoding traffic and keeps device storage bounded.
- Keep visual tokens and reusable journal styles in src/styles.css and use the shared Button variants for controls, so the map and diary panels remain visually consistent.
- Use the keyless OpenFreeMap style with native MapLibre globe projection and an explicit Vite worker URL; unkeyed CARTO tiles are watermarked.
- Validate region query state and shared recommendation snapshots separately from device-local places; encode text-only regional snapshots in the URL fragment so friends can view recommendations without a database or sharing photos.
- Preserve legacy saved-place records by migrating removed categories during validation and deriving missing regions from location; new records store explicit regions and verdicts.
- Resolve GPS countries from the already-loaded country polygons and ignore stale geolocation callbacks; this avoids external reverse-geocoding and late location updates replacing another action.
- Keep the library at /, sample/shared journeys at /journey, and isolated user books at /journey/$bookId under an Outlet layout; key the viewer by book ID to discard stale selections and GPS callbacks when switching.
- Derive country/state badges, category-filtered pins and My Places groups from the same filtered places; this keeps saved-category filtering consistent across views.
- Detect search categories from structured types first and whole name keywords second, never addresses; persist manual overrides without recategorizing saved records.

## Environment variables

| Var | Default | Purpose |
| --- | --- | --- |
| `VITE_MAP_STYLE_URL` | OpenFreeMap Positron | Basemap style |
| `VITE_OFFLINE_BASEMAP` | off | `1` draws the globe from bundled country outlines only, no tile server |
| `VITE_PLACE_SEARCH_URL` | Photon (komoot) | Place search API |
| `VITE_HASH_ROUTER` | off | `1` for hash routing and a relative base path |
| `VITE_OFFLINE_SEARCH` | off | `1` skips the online search and uses only the bundled gazetteer |
| `VITE_SATELLITE` | Esri | `eox` uses EOX Sentinel-2 imagery only |
| `VITE_EXPERIMENTS` | off | `1` shows the prototype Tell a Trip and landing Customize buttons |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | unset | Turn on planning with friends. Off when missing |

If the tile server is unreachable the globe falls back to the offline basemap. If place search is unreachable it falls back to `public/gazetteer.json` (about 29k cities, states and countries from GeoNames and Natural Earth). It has no cafes or beaches.

Any static host works as long as unknown paths fall back to `index.html` (`vercel.json` and `public/_redirects` handle this). All places, books and photos live in the browser's localStorage; a shared link carries only what is encoded in the URL.
