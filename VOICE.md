# Tell a Trip (voice to journey book), prototype

Landing page and My Journey Books have a **Tell a Trip** button. The traveler talks (or types),
WanderMe finds the places, dates and story, shows editable draft pages, and only saves after "Add".

- `src/components/journey/VoiceJournal.tsx`: the dialog. Speech via the browser's Web Speech API
  (Chrome/Edge/Safari). No mic support: a textarea, with a hint to use keyboard dictation on iPhone.
- `src/data/voice.ts`: on-device reader (`localExtract`), spoken-date parser, and the mapping from a
  draft to a normal `Memory` (same record Log Place saves: place, region, country, date, title, story).
- `src/data/voice-schema.ts`: the JSON shape both readers return (shared with the server).
- `server/journey-from-voice.ts` + `api/journey-from-voice.ts`: the server function for the smart
  (Claude) reader. **Commented out in this prototype**; it always answers `not_configured`, and the
  app falls back to the on-device reader. Steps to switch it on are at the top of the server file.
- `vite.config.ts`: `bun run dev` serves the same function at /api/journey-from-voice.
- Dates said as a month ("last March") are stored as the 1st of the month; the review screen says
  "month only" so the traveler can pick a day.
- Tests: `src/test/voice.test.ts`.
