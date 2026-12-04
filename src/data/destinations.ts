import { z } from 'zod';
import type { PlaceDraft } from './places';

export const destinationSchema = z.object({
  name: z.string().trim().min(1).max(100), country: z.string().max(100),
  kind: z.enum(['country', 'region', 'city']),
  coordinates: z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]),
  zoom: z.number().min(1).max(12),
});
export type Destination = z.infer<typeof destinationSchema>;
export function destinationFromPlace(place: PlaceDraft): Destination | null {
  if (!place.destinationKind) return null;
  return destinationSchema.parse({ name: place.name, country: place.country || (place.destinationKind === 'country' ? place.name : ''), kind: place.destinationKind, coordinates: place.coordinates, zoom: place.zoom });
}
export function destinationSearch(destination: Destination | null | undefined) {
  return { country: destination?.country || '', region: destination && destination.kind !== 'country' ? destination.name : '' };
}
export function matchesDestination(destination: Destination, country: string, region: string) {
  const target = destinationSearch(destination);
  return target.country.toLowerCase() === country.toLowerCase() && target.region.toLowerCase() === region.toLowerCase();
}