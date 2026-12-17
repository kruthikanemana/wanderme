# WanderMe

**A travel journal on a 3D globe.** Pin the places you've been, write a line about each one, plan the trips you haven't taken yet, and share your route with friends as a link or a story image.

**Live:** [wanderme-jet.vercel.app](https://wanderme-jet.vercel.app) · no account needed, everything stays on your device.

**60 second tour:** open the live link, tap *Look around the sample journey first*, tap India, then Goa, then a pin to read its page. Back on the first screen, type a name and *Start my journey book* to log a place of your own.

![WanderMe landing page with a globe drawing a sample trip](docs/screenshots/landing.png)

## The problem

Travel memories end up split across a camera roll, a Google Maps starred list and a WhatsApp group. None of them answer the two questions travelers actually ask:

1. *Where have I been, and what was it like?* Photos have no story; saved pins have no memory.
2. *A friend is going to Goa. What should they do?* Recommendations get retyped from memory every time someone asks.

WanderMe puts both on one map that belongs to you. A pin carries a photo, a title and a story. A journey book is a trip, in the order you actually did it, with the friends who were actually there. A share link turns it into a recommendation list a friend can open without an account.

**North star metric:** places logged per week. A diary only works if people keep adding to it, so product calls are judged by whether they make logging the next place easier.

## What it does

| | |
| --- | --- |
| ![The sample journey on the globe](docs/screenshots/globe.png) | **A globe of your own places.** Each journey book draws its stops on a MapLibre globe, joined in the order you travelled. Drill down from world to country to state to the cafe you loved. Four globe styles (Satellite, Painted, Warm Journal, Night) plus day/night shading, seasons and live weather at your places. |
| ![A memory card for Morjim Beach](docs/screenshots/memory.png) | **A page for every place.** Photo, date, a title and a short story, a verdict (must visit or skip), and a "next stop" link that walks you through the trip. |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/phone-journey.png" alt="The new book on a phone, with one Add a place button"></td>
<td width="50%"><img src="docs/screenshots/phone-landing.png" alt="The welcome-back page dressed as the latest trip"></td>
</tr>
<tr>
<td><b>Built for phones first.</b> One main action (Add a place: I'm here now, search, or drop a pin), map extras tucked into a Layers menu, and the phone back button closes whatever panel is open.</td>
<td><b>A landing page that remembers you.</b> Returning travelers see their stats and a scene from their latest trip (beach, mountain, city or underwater) with the live weather there.</td>
</tr>
</table>

Also:

- **Plan a trip** with dates, travelers and must-dos for the destination from a hand-picked list plus Wikivoyage. One tap adds a must-do to the plan.
- **Share** a whole book or one region as a link (the places ride in the URL, no database) or as a 1080×1920 story image.
- **Your traveler** is a drawn character you style to look like you (skin, hair, glasses); a photo is only sampled on the device for colours and never stored.
- **Plan with friends** through Supabase anonymous sign-in. The code is in place and switched off until a Supabase project is connected.

## What I cut, and why

- **No accounts.** A sign up form before any value loses visitors, so the first screen asks only for a first name and everything stays in the browser. The cost: no sync across devices, so books have backup and restore.
- **No Google Places on the globe.** Google's terms only allow its place data on a Google map, and the globe is the product. The trade off is thinner search for small cafes, and the search box says where results come from.
- **No paid APIs.** Every map, search and content source is free and keyless. AI features have their server code written and switched off until they earn the cost.
- **Planning with friends in real time** is built on Supabase but off until the backend is set up. Without it the app falls back to share links.
- **Two AI prototypes switched off.** *Tell a Trip* (say "I went to Goa last March, stayed in Anjuna…" and it drafts the journal pages) and *restyle the landing page by prompt* both work, but without an LLM they run on keyword matching and can misread a sentence. A first time visitor who sees one misfire trusts the whole app less, so both are hidden in the live build. The code stays in the repo behind `VITE_EXPERIMENTS=1` (see [`docs/voice.md`](docs/voice.md)).
- **India drawn from the Indian point of view.** The first users are Indian travelers, and a map that draws Kashmir differently reads as a mistake to them.

## How it's built

- **Frontend:** React 19, TanStack Router, Tailwind 4, Vite 8, TypeScript, Zod.
- **Map:** MapLibre GL globe projection with OpenFreeMap tiles, Esri/EOX satellite imagery and a hand-styled painted look. Country borders use Natural Earth with India's official point of view.
- **Search:** OpenStreetMap through Photon, biased to where the map is looking. If Photon is unreachable it falls back to a bundled gazetteer of about 29k places (GeoNames + Natural Earth).
- **Storage:** browser localStorage, validated on read and migrated between versions. No backend is needed to use the app.
- **Server functions:** two Vercel functions (voice and landing prompt) with the Claude API call written but commented out. Without a key they answer "not configured" and the app uses its on-device readers.
- **Cost:** keyless, free data sources only. No paid API is called anywhere.
- **Quality:** 130+ Vitest tests, type checked, and every change ships through a pull request with a Vercel preview.

### Design choices worth noting

- **Works offline or degraded, not broken.** No tile server means a globe drawn from bundled outlines. No search API means the local gazetteer. No AI key means rule-based parsing.
- **No claims a source doesn't back.** Must-dos never say "best in the world" unless a cited source does, and a test enforces this.
- **Privacy by default.** No sign-up, nothing leaves the device unless you share it, and avatar photos are never uploaded.

## What's next

- **Measure the north star.** There is no analytics yet, so places logged per week can't be measured. A privacy friendly counter (no personal data) comes before any new feature.
- **Sync across devices.** Turn on the Supabase backend so a book survives a cleared browser and friends can add ideas to a shared plan.
- **Phone map layout.** The map screen stacks five controls at the top on phones; they should collapse into one row.
- **Import saved places** from a Google Takeout export, so new users don't start from an empty globe.
- **Tell a Trip with a real LLM**, once the cost per trip is worth it.

## How it was made

kru owns the product: the ideas, the scope and the decisions. Development ran as a small team of AI coding agents (Claude Code) working from that direction:

- A **tester agent** used the app daily as different personas and filed issues with screenshots.
- A **builder agent** fixed them and opened pull requests.
- Feature agents built larger pieces such as phone navigation, the globe styles and the Tell a Trip prototype.
- Nothing merged without kru's review. Calls kru made are logged in [`docs/decisions.md`](docs/decisions.md), taste notes are in [`docs/taste.md`](docs/taste.md), and the rules agents follow are in [`CLAUDE.md`](CLAUDE.md).

The project started in Lovable and was moved to a plain Vite app with no Lovable dependencies, hosted on Vercel.

## Run it locally

```sh
bun install        # not npm install, it crashes on this repo
bun run dev        # http://localhost:5173
bun run test       # vitest
bun run build      # static output in dist/
```

### Deploy

`dist/` is static. Any host works as long as unknown paths fall back to `index.html`, which `/journey/<bookId>` links need:

- **Vercel**: import the repo, framework "Vite". `vercel.json` already has the rewrite, and `api/` holds the two optional functions.
- **Netlify / Cloudflare Pages**: build `bun run build`, publish `dist`. `public/_redirects` handles the fallback.
- **Host without rewrites**: build with `VITE_HASH_ROUTER=1` for `/#/journey` style URLs.

### Optional env vars

| Var | Default | Purpose |
| --- | --- | --- |
| `VITE_MAP_STYLE_URL` | OpenFreeMap Positron | Basemap style |
| `VITE_OFFLINE_BASEMAP` | off | `1` draws the globe from bundled country outlines only, no tile server |
| `VITE_PLACE_SEARCH_URL` | Photon (komoot) | Place search API |
| `VITE_HASH_ROUTER` | off | `1` for hash routing and a relative base path |
| `VITE_OFFLINE_SEARCH` | off | `1` skips the online search and uses only the bundled gazetteer |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | unset | Turns on planning with friends |
| `VITE_EXPERIMENTS` | off | `1` shows the Tell a Trip and landing Customize prototypes |
| `ANTHROPIC_API_KEY` (server) | unset | Would turn on smart reading for Tell a Trip and the landing prompt, once the commented code is enabled |

## Credits

Map data © OpenStreetMap contributors · tiles by OpenFreeMap · satellite imagery by Esri and EOX (Sentinel-2 cloudless, CC BY 4.0) · borders from Natural Earth · places from GeoNames · travel tips from Wikivoyage (CC BY-SA) · weather from Open-Meteo.
