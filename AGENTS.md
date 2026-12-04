<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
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
