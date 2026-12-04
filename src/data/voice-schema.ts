import { z } from 'zod';

// Shared by the browser and the server function, so it must not import app assets.
// Keep these lists equal to categories/verdicts in journey.ts (a test checks this).
export const voiceCategories = ['Cafe', 'Food', 'Beach', 'Stay', 'Nature', 'Hidden Gem'] as const;
export const voiceVerdicts = ['Must Visit', 'Worth It', 'Skip'] as const;
export const datePrecisions = ['day', 'month', 'year', 'unknown'] as const;
export type DatePrecision = typeof datePrecisions[number];
export const extractedPlaceSchema = z.object({
  place: z.string().describe('The most specific place named: a town, beach, cafe or area. Never invent one.'),
  region: z.string().describe('State, province or region the place is in, e.g. "Goa". Empty if unknown.'),
  country: z.string().describe('Country in English, e.g. "India". Empty if unknown.'),
  category: z.enum(voiceCategories),
  date: z.string().describe('Visit date as YYYY-MM-DD. Use the 1st of the month for month-only, Jan 1 for year-only. Empty if no time was mentioned.'),
  datePrecision: z.enum(datePrecisions),
  title: z.string().describe('A short warm title for the page in the traveler\'s voice, at most 8 words.'),
  story: z.string().describe('What the traveler said about this place, lightly cleaned up, first person. Do not add facts they did not say.'),
  verdict: z.enum([...voiceVerdicts, '']).describe('Only if they clearly judged the place, otherwise empty.'),
  lat: z.number().nullable().describe('Approximate latitude of the place if you are confident, otherwise null.'),
  lng: z.number().nullable().describe('Approximate longitude of the place if you are confident, otherwise null.'),
});
export const extractedTripSchema = z.object({
  bookName: z.string().describe('A short name for a journey book about this trip, e.g. "Goa, March 2026".'),
  places: z.array(extractedPlaceSchema),
  travelers: z.array(z.string()).describe('First names of people the traveler says they went with ("me and Priya" gives ["Priya"]). Not the traveler themselves. Empty if none.'),
});
export type ExtractedPlace = z.infer<typeof extractedPlaceSchema>;
export type ExtractedTrip = z.infer<typeof extractedTripSchema>;

export const MAX_TRANSCRIPT = 4000;
