import { z } from 'zod';
import type { Memory } from './journey';
import { placeSchema } from './places';

export function regionOf(place: Memory): string {
  return (place.region ?? place.location.split(',')[0] ?? '').trim();
}
export function placesInRegion(places: Memory[], region: string): Memory[] {
  const key = region.trim().toLocaleLowerCase();
  return key ? places.filter(place => regionOf(place).toLocaleLowerCase() === key) : places;
}
export function regionNames(places: Memory[]): string[] {
  const unique = new Map<string, string>();
  for (const place of places) { const name = regionOf(place); if (name) unique.set(name.toLocaleLowerCase(), name); }
  return [...unique.values()].sort((a, b) => a.localeCompare(b));
}
const shareSchema = z.object({ version: z.literal(1), places: z.array(placeSchema).max(200) });
export function recommendationHash(places: Memory[], region: string): string {
  const selected = placesInRegion(places, region);
  // An empty region shares every place in the book.
  if (!selected.length) throw new Error(region.trim() ? 'There are no recommendations in this region yet.' : 'Add a place before sharing your map.');
  const payload = JSON.stringify({ version: 1, places: selected.map(place => ({ ...place, region: regionOf(place), photo: '' })) });
  const hash = new URLSearchParams({ recs: payload }).toString();
  if (hash.length > 60000 || selected.length > 200) throw new Error(region.trim() ? 'This collection is too large for one link. Share a smaller region.' : 'Your map is too large for one link. Share a region instead.');
  return hash;
}
export function readRecommendations(hash: string, region: string): Memory[] | null {
  const raw = new URLSearchParams(hash.replace(/^#/, '')).get('recs');
  if (raw === null) return null;
  if (raw.length > 60000) throw new Error('This recommendation link is too large.');
  const result = shareSchema.parse(JSON.parse(raw));
  return placesInRegion(result.places.map(place => ({ ...place, photo: '' })), region);
}