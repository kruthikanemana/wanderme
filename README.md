# WanderMe

**A travel diary you keep on a 3D globe.** Pin the places you loved, plan the ones you haven't seen, and share your route with friends as a link or a story image.

**Live demo:** https://wanderme-jet.vercel.app (open "See the sample journey" to skip sign up; there is none)

![WanderMe landing page](docs/screenshots/landing-desktop.png)

<!-- Screenshots to add from the live site: docs/screenshots/globe-satellite.png, docs/screenshots/place-card.png, docs/screenshots/phone.png -->

## The problem

Travel memories end up split across a camera roll, a Google Maps "starred" list and a WhatsApp group. None of them answer the two questions travelers actually ask:

1. *Where have I been, and what was it like?* Photos have no story; saved pins have no memory.
2. *A friend is going to Goa. What should they do?* Recommendations get retyped from memory every time someone asks.

WanderMe puts both on one map that belongs to you. A pin carries a photo, a title and a story. A journey book is a trip, in the order you actually did it, with the friends who were actually there. A share link turns it into a recommendation list a friend can open without an account.

**North star metric:** places logged per week. A diary only works if people keep adding to it, so every product call below is judged by whether it makes logging the next place easier.

## What you can do

| | |
| --- | --- |
| **Log a place** | Search (OpenStreetMap), tap the globe, or check in with GPS. Add a photo, a title and a story of up to ~1,500 characters. |
| **Journey books** | One book per trip. Drag stops into the order you visited them, tag who went where, dates optional. |
| **Plan a trip** | A planning book with must-dos for the destination (hand-picked list plus Wikivoyage), and space for friends' recommendations. |
| **Share** | A link that opens your route on the globe for a friend, or a 1080x1920 story image for WhatsApp and Instagram. |
| **Looks** | Satellite (default), Painted, Warm Journal and Night globes, a live day/night line, light and dark themes. |
| **Your avatar** | A drawn traveler whose hair and skin tone are read from your photo on the device. The photo is never uploaded. |

## Product decisions

The full dated log lives in [`docs/decisions.md`](docs/decisions.md). The ones that shaped the product most:

- **No account, data stays on the device.** A sign up form before any value loses visitors, so the first screen asks only for a first name and everything is stored in the browser. The cost is real: no sync across devices, and browsers can clear storage. Backup and restore covers that until accounts are worth building.
- **Free and keyless map stack.** OpenFreeMap tiles, Photon (OpenStreetMap) search, EOX/Esri imagery, Wikivoyage content. No paid API until the product earns it.
- **No Google Places on the globe.** Google's terms only allow its place data on a Google map, and the globe *is* the product. The trade off is thinner search for small cafes, which the UI says plainly instead of failing silently.
- **India drawn from the Indian point of view.** The first users are Indian travelers; a world map that draws Kashmir differently reads as a mistake to them. Borders come from Natural Earth's India point of view dataset.
- **No claims a source doesn't back.** Must-dos never say "best in the world" unless a cited source does. A test enforces it.
- **Stops in the order you choose.** Adding a place third doesn't mean you visited it third, and not every friend went everywhere. Real trips are messy; the data model follows them.
- **Phone first.** Pilot users open shared links on phones, so every screen is checked at iPhone 13 width (390 px) before desktop.

## What I cut, and why

- **Voice "Tell a Trip"** (speak a trip, get a draft book) and **landing page restyling by prompt** were built as prototypes. Both need an LLM to be good; without one they run on keyword matching. They are switched off in the live build rather than shipped half working. The code stays in the repo behind a flag (`VITE_EXPERIMENTS=1`).
- **Planning with friends in real time** is built on Supabase (anonymous sign in) but off until the backend is set up. Without it the app falls back cleanly to share links.

## Stack

- **App:** React 19, TypeScript, TanStack Router, Tailwind CSS 4, Vite, Radix UI
- **Map:** MapLibre GL globe projection, OpenFreeMap vector tiles, EOX Sentinel-2 / Esri imagery, Turf for point-in-country checks
- **Search:** Photon (OpenStreetMap), with a bundled offline gazetteer of ~29k places as a fallback
- **On-device ML:** MediaPipe for avatar features
- **Tests:** Vitest (18 suites)
- **Hosting:** Vercel, preview deploy per pull request

## How it was built

I worked as the product owner with AI coding agents (Claude) doing most of the implementation. My job was the product: deciding what to build, writing the rules agents follow ([`CLAUDE.md`](CLAUDE.md), [`docs/taste.md`](docs/taste.md)), reviewing every pull request before it merged, and running a daily loop where one agent tested the app as a new user and filed issues, and another fixed them. The issue reports and decisions log are the paper trail.

## Run it locally

```sh
bun install        # npm install crashes on this repo
bun run dev        # http://localhost:5173
bun run test
bun run build      # static output in dist/
```

Optional environment variables are listed in [`docs/architecture.md`](docs/architecture.md#environment-variables).

## Credits

Map data © OpenStreetMap contributors. Tiles by OpenFreeMap. Imagery: Sentinel-2 cloudless by EOX (CC BY 4.0), Esri World Imagery. Travel content from Wikivoyage (CC BY-SA). Country borders from Natural Earth.
