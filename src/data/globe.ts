import type { Category, Memory } from './journey';
import { countryBounds } from './journey';
import { regionOf } from './regions';

export interface PlaceGroup { name: string; country: string; places: Memory[]; coordinates: [number, number]; }
export function groupPlaces(places: Memory[], level: 'country' | 'region'): PlaceGroup[] {
  const groups = new Map<string, PlaceGroup>();
  for (const place of places) {
    const name = (level === 'country' ? place.country : regionOf(place)) || 'Custom spots';
    const key = `${level === 'country' ? '' : place.country.toLowerCase()}|${name.toLowerCase()}`;
    const group = groups.get(key);
    if (group) group.places.push(place);
    else groups.set(key, { name, country: place.country, places: [place], coordinates: [...place.coordinates] });
  }
  return [...groups.values()].map(group => ({ ...group, coordinates: [
    group.places.reduce((sum, place) => sum + place.coordinates[0], 0) / group.places.length,
    group.places.reduce((sum, place) => sum + place.coordinates[1], 0) / group.places.length,
  ] }));
}
export function visibleGlobePlaces(places: Memory[], country: string, region: string, category: Category | ''): Memory[] {
  return places.filter(place => (!country || place.country.toLowerCase() === country.toLowerCase()) &&
    (!region || regionOf(place).toLowerCase() === region.toLowerCase()) && (!category || place.category === category));
}
export function countryFocus(country: string, places: Memory[]): [number, number][] {
  const known = countryBounds[country];
  return known ? [...known] : places.filter(place => place.country === country).map(place => place.coordinates);
}