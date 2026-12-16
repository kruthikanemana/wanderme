# WanderMe

Interactive 3D globe travel diary. React 19, TanStack Router, MapLibre GL, Tailwind 4, Vite.
Originally built in Lovable; this copy runs as a plain static single page app with no Lovable dependencies.

## Run locally

```sh
bun install        # not npm install, it crashes on this repo
bun run dev        # http://localhost:5173
bun run test       # vitest
bun run build      # static output in dist/
```

## Deploy

`dist/` is static. Any host works as long as unknown paths fall back to `index.html`
(needed for `/journey/<bookId>` links):

- **Vercel**: import the repo, framework "Vite". `vercel.json` already has the rewrite.
- **Netlify / Cloudflare Pages**: build `bun run build`, publish `dist`. `public/_redirects` handles the fallback.
- **Host without rewrites**: build with `VITE_HASH_ROUTER=1` for `/#/journey` style URLs.

## Optional env vars

| Var | Default | Purpose |
| --- | --- | --- |
| `VITE_MAP_STYLE_URL` | OpenFreeMap Positron | Basemap style |
| `VITE_OFFLINE_BASEMAP` | off | `1` draws the globe from bundled country outlines only, no tile server |
| `VITE_PLACE_SEARCH_URL` | Photon (komoot) | Place search API |
| `VITE_HASH_ROUTER` | off | `1` for hash routing and a relative base path |
| `VITE_OFFLINE_SEARCH` | off | `1` skips the online search and uses only the bundled gazetteer |

If the tile server is unreachable at runtime the globe falls back to the offline basemap automatically.
If place search is unreachable it falls back to `public/gazetteer.json` (about 29k cities, states and countries from GeoNames and Natural Earth; full town coverage for South and Southeast Asia). It has no cafes or beaches.

## Data

All places, books and photos are stored in the browser's localStorage. There is no backend,
so a shared link only carries what is encoded in the URL; it does not carry anyone's saved places.
