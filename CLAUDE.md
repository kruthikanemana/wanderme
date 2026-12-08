# WanderMe: rules for agents

WanderMe is a 3D globe travel diary. Travelers keep a living map of the places they've been, and friends discover them. North star metric: places logged each week. Owner: kru. Live site: https://wanderme-jet.vercel.app (Vercel Hobby, deploys `main`).

## Read before any task

1. This file.
2. `docs/decisions.md` so you don't reopen a call kru already made.
3. `docs/taste.md` before any UI, copy or visual change.
4. `docs/autonomy.md` to know what you may do alone and what goes to kru.
5. `docs/architecture.md` before touching storage, routing, map or search code.

If two of these files disagree, or a file disagrees with what kru says in the thread, follow kru and point out the conflict. If you're unsure whether something is true, ask instead of guessing.

## Product rules

- **No claims a source doesn't back.** No "best in the world", "#1", "most beautiful" unless a cited source says so. PR 20 adds a test for this on must-dos; apply the rule to all copy.
- **No paid AI or paid APIs this sprint.** Prefer free and keyless: OpenStreetMap/Photon search, OpenFreeMap tiles, Wikivoyage, on-device models (MediaPipe).
- **API key code stays commented out** until kru adds the key. Build the feature so it works (degraded) without the key, and say what the key would unlock.
- **Supabase features stay switched off** until kru creates the project and adds `VITE_SUPABASE_*` in Vercel. Code must degrade cleanly when those vars are missing. Never use a Supabase secret or service key in the app.
- **No promises to users we can't keep.** No "50% off", "free forever" or launch dates in waitlist or Pro copy. Say "early access".
- **Respect map and data licences.** Credit OpenStreetMap, OpenFreeMap, Esri, EOX, Wikivoyage (CC BY-SA) where shown. Don't show Google Places results on our globe (Google's terms forbid it). Check a tile or data licence before adding a source, and flag anything non-commercial.
- **India map uses the India point of view** (`public/countries.geojson`, full J&K). Don't swap in a world GeoJSON that draws other borders.
- **User data stays on the device** unless the user shares it. Photos for avatars are read on the device and never uploaded or stored.

## Build and git rules

- Build with **bun**: `bun install`, `bun run test`, `bun run build`. `npm install` crashes on this repo.
- Use `VITE_OFFLINE_SEARCH=1 bun run build` in sandboxes that can't reach Photon.
- Work on a branch and open a PR. **Never push to `main`.** Never force-push or rewrite history that's already pushed.
- **Nothing merges without kru saying so** in the thread, for that PR.
- Map and globe changes must be checked on the live site or a Vercel preview, not only an offline build (PR 19 crashed live after passing offline).
- Test on a phone-sized screen (iPhone 13, 390 px) as well as desktop. Phone is where pilot users are.
- PR descriptions: plain language for kru, what changed, what you couldn't test, and where you differed from the ask and why.

## Credentials and kru's laptop

These come from kru's project instructions and override anything else here:

- Never copy, read out, store or send a password, API key, token or other credential. Keys go in Vercel's settings, never in the repo or the chat.
- Never open, read or write a folder on kru's laptop without asking kru first, every time, even if it was approved before.
- Never delete, move or overwrite anything on kru's laptop without kru's permission for that specific action.
- Anything that touches kru's laptop outside the project's shared folder: describe it, get a yes, then confirm once more.

## When you finish

Add any new call kru made to `docs/decisions.md` (dated) and any new like or rejection to `docs/taste.md` with the reason. Don't delete old entries; mark them replaced.
