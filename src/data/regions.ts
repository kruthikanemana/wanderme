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
// Who shared the link and from which book, so the friend opening it knows whose picks these are.
// ordered: the places are already in journey order (the sender may have arranged them by hand).
export interface ShareMeta { from?: string | undefined; book?: string | undefined; view?: 'route' | 'picks' | undefined; ordered?: boolean | undefined }
const metaSchema = z.object({ from: z.string().trim().max(40).optional().catch(undefined), book: z.string().trim().max(100).optional().catch(undefined), view: z.enum(['route', 'picks']).optional().catch(undefined), ordered: z.boolean().optional().catch(undefined) });
export function recommendationHash(places: Memory[], region: string, meta: ShareMeta = {}): string {
  const selected = placesInRegion(places, region);
  // An empty region shares every place in the book.
  if (!selected.length) throw new Error(region.trim() ? 'There are no recommendations in this region yet.' : 'Add a place before sharing your map.');
  const payload = JSON.stringify({ version: 1, ...(meta.from ? { from: meta.from.slice(0, 40) } : {}), ...(meta.book ? { book: meta.book.slice(0, 100) } : {}), ...(meta.view ? { view: meta.view } : {}), places: selected.map(place => ({ ...place, region: regionOf(place), photo: '' })) });
  const hash = new URLSearchParams({ recs: payload }).toString();
  if (hash.length > 60000 || selected.length > 200) throw new Error(region.trim() ? 'This collection is too large for one link. Share a smaller region.' : 'Your map is too large for one link. Share a region instead.');
  return hash;
}
// A share payload, from either link format, checked against the same schema as saved places.
export function parseSharePayload(raw: string): { places: Memory[]; meta: ShareMeta } {
  const result = shareSchema.parse(JSON.parse(raw));
  let meta: ShareMeta = {};
  try { const m = metaSchema.parse(JSON.parse(raw)); meta = { ...(m.from ? { from: m.from } : {}), ...(m.book ? { book: m.book } : {}), ...(m.view ? { view: m.view } : {}), ...(m.ordered ? { ordered: true } : {}) }; } catch { meta = {}; }
  return { places: result.places, meta };
}
export function readRecommendations(hash: string, region: string): Memory[] | null {
  const raw = new URLSearchParams(hash.replace(/^#/, '')).get('recs');
  if (raw === null) return null;
  if (raw.length > 60000) throw new Error('This recommendation link is too large.');
  return placesInRegion(parseSharePayload(raw).places.map(place => ({ ...place, photo: '' })), region);
}
export function readShareMeta(hash: string): ShareMeta {
  try {
    const raw = new URLSearchParams(hash.replace(/^#/, '')).get('recs');
    if (!raw || raw.length > 60000) return {};
    return parseSharePayload(raw).meta;
  } catch { return {}; }
}
