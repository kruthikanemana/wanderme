# Decisions log

Calls kru has made, newest first, so agents don't reopen them. Reconstructed on 2026-12-08 from PR descriptions, the project chat and the tester notes in the project's `testing/` folder. Add new entries at the top with the date. Don't delete an entry: mark it **Replaced** and link the newer one.

**Pending** means a decision card is still waiting on kru. Don't build past it.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-17 | Repo goes public for kru's resume (kru: "make it public"). History scanned for secrets first, clean. | A private repo link on a resume shows recruiters a 404. |
| 2026-12-17 | Tell a Trip and landing Customize hidden in the live build behind `VITE_EXPERIMENTS=1` (Claude's recommendation; kru asked for a resume-ready project and didn't object). | Without an LLM both run on keyword matching and can misfire in front of a first time visitor. |
| 2026-12-09 | Merge the parked voice (PR 1) and landing prompt (PR 2) prototypes now, with their AI calls still commented out. Replaces "voice parked to next sprint" (2026-12-04). | kru chose "Merge both". Both work without a key: on-device readers fall back. |
| 2026-12-09 | Tell a Trip sits in the My Journey Books header only; the landing hero keeps one main button. Landing prompt colour themes apply in the light theme only. | Keeps the single-CTA hero. Light colour themes on the night page made text unreadable. |
| 2026-12-09 | Globe style picker lives only in the Layers menu (Satellite, Painted, Warm Journal, Night) with a Weather switch. Satellite is the default first view. | PR 26 moved map extras into Layers; PR 22 set Satellite as default. Default is open to change if kru prefers Warm Journal. |
| 2026-12-08 | **Pending:** satellite imagery source. PR 22 defaults to Esri World Imagery with auto-fallback to EOX Sentinel-2. | Esri's keyless tiles have no clear licence for an app that earns money. Before any Pro or paid feature goes live: free ArcGIS key, or `VITE_SATELLITE=eox`. |
| 2026-12-08 | No "50% off" promise in the waitlist or Pro test copy. Say "early access". | A discount is a real commitment to every signup, and there's no billing to honour it. |
| 2026-12-08 | Labels and "Warm Journal" use OpenFreeMap, not CARTO. | CARTO raster tiles need an API key since 25 Sep 2026 and cap free commercial use. |
| 2026-12-08 | Agent setup: slim version of the agent guide (this file, CLAUDE.md, taste, autonomy). No evals loop, second-lab reviewer or interview. | Most of the guide already runs here; extra models cost money kru isn't spending this sprint. |
| 2026-12-07 | **Pending:** place card as a half-height sheet on phones. | Raised by the phone navigation audit (PR 21). |
| 2026-12-07 | Must-dos come from a hand-picked list plus Wikivoyage, with no "best in the world" claims a source doesn't back. Claude path commented out. | No AI spend. kru asked for "best surfing place in the world" for Thailand, which isn't true. |
| 2026-12-07 | Light and dark is one switch, shared by the landing page and the globe (`wanderme.look`). | Two settings would disagree with each other. |
| 2026-12-07 | Landing scenes use the traveler's own photos first, drawn scenes otherwise. No stock travel photos. | We don't have rights to stock photos. |
| 2026-12-07 | Journeys: travelers arrange stop order by hand, pick who went to each place, add their own categories, and dates are optional. | kru: adding a place third doesn't mean it was visited third; not everyone goes everywhere. |
| 2026-12-07 | Search stays on free OpenStreetMap (Photon), biased to where the map is looking. No Google Places. Google Takeout import of saved lists is the possible next step, not built. | Google's terms only allow its places on a Google map, and it's paid per search. Our globe is the product. |
| 2026-12-07 | Merges need kru's word per PR; map changes get checked on the live site. | PR 19: the merged globe and journey PRs crashed the live journey page though offline builds passed. |
| 2026-12-04 | Planning with friends on free Supabase (anonymous sign-in with a name). Code merged in PR 12 but **off** until kru sets up the project. | Friends need a shared place to add ideas. |
| 2026-12-04 | Globe looks: Map, Night and Satellite as a user choice (PR 8). Night kept as an option in PR 22. | kru wanted a night satellite look that users can pick. |
| 2026-12-04 | Avatars are drawn characters that resemble the person (hair, colour, beard read on the device), not the photo pasted on. Photo never uploaded. | kru: avatar should match the person. Real likeness would need paid AI. |
| 2026-12-04 | Voice "Tell a Trip" (PR 1) parked to next sprint. This sprint is the core prototype. | Won't pay for an AI API yet. |
| 2026-12-04 | Prototypes keep API key code commented out until kru adds keys. | kru wants to try features before paying. |
| 2026-12-04 | Host on Vercel Hobby (free). | Free, preview link per PR. Hobby is non-commercial: Pro (~$20/mo) once WanderMe earns money. |
| 2026-12-04 | Email is asked after the first pin or share, never on the landing page. Name stays. | A form before any value loses visitors. |
| 2026-12-04 | Memories get an optional title and a long story (~1,500 chars), like the sample. | The sample promised full stories; a 160-char note didn't deliver. |
| 2026-12-04 | Code lives in the private GitHub repo; every change is a branch and PR. | Parallel threads were forking zips. |
| 2026-12-04 | Two-agent loop: daily tester files reports, builder fixes from them. kru reviews before anything ships. | Keeps the builder from churning on vague notes. |
| 2026-12-03 | Moved off Lovable to a plain Vite app. India point of view country borders. | No Lovable dependency; the old map left out Kashmir. |

Still open, no card: PR 2 (landing customize by prompt) merge, park or drop.
