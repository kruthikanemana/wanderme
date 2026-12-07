import { z } from 'zod';
import { CUSTOM_CATEGORY_MAX, memories, verdicts, type BuiltInCategory, type Category, type Memory } from './journey';
export const PLACES_KEY = 'wanderme.places.v1';
export const placeSchema = z.object({
  id: z.string().min(1), country: z.string(), location: z.string(), place: z.string().trim().min(1),
  coordinates: z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]),
  category: z.preprocess(value => value === 'Landmark' ? 'Hidden Gem' : value, z.string().trim().min(1, 'Pick a category for this place.').max(CUSTOM_CATEGORY_MAX, 'Keep your category short.')),
  region: z.string().trim().max(100).optional(), verdict: z.enum(verdicts).optional(),
  // Optional: '' means no date. Older saves always have one.
  date: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => {
    const d = new Date(`${s}T12:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'Choose a valid visit date.')]).default(''),
  who: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  title: z.string(), story: z.string(), photo: z.string().refine(s => !s || s.startsWith('data:image/') || s.startsWith('/') || s.startsWith('./') || s.startsWith('https://')), tag: z.string(),
}).transform(({ region, verdict, who, ...place }) => ({ ...place, ...(region === undefined ? {} : { region }), ...(verdict === undefined ? {} : { verdict }), ...(who === undefined ? {} : { who }) }));
export interface PlaceDraft { name: string; location: string; country: string; region?: string; coordinates: [number, number]; category: Category; zoom: number; destinationKind?: 'country' | 'region' | 'city'; }
export interface MapFocus { coordinates: [number, number]; zoom: number; token: number; bounds?: [number, number][]; }
export function parsePlaces(raw: string | null): Memory[] {
  if (!raw) return [...memories];
  const saved = z.array(placeSchema).parse(JSON.parse(raw));
  return [...memories, ...saved.filter(p => !memories.some(m => m.id === p.id))];
}
export function placeStats(places: Memory[]) {
  const countries = [...new Set(places.map(p => p.country.trim()).filter(Boolean))];
  return { countries: countries.length, places: places.length, countryNames: countries };
}
const categoryKeywords: [BuiltInCategory, string[]][] = [
  ['Cafe', ['cafe', 'coffee', 'coffee shop', 'bakery']],
  ['Food', ['restaurant', 'bar', 'eatery', 'diner', 'fast food', 'pub', 'food court']],
  ['Beach', ['beach', 'beach resort']],
  ['Stay', ['hotel', 'resort', 'hostel', 'villa', 'airbnb', 'guest house', 'motel', 'apartment', 'camp site']],
  ['Nature', ['park', 'waterfall', 'viewpoint', 'trek', 'nature reserve', 'forest', 'wood', 'peak']],
];
function matchCategory(value: string): BuiltInCategory | undefined {
  const normalized = ` ${value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return categoryKeywords.find(([, keywords]) => keywords.some(keyword => normalized.includes(` ${keyword} `)))?.[0];
}
export function categoryForOsm(value: string, name = ''): BuiltInCategory {
  // Structured place types take precedence over potentially ambiguous names.
  const detected = matchCategory(value) ?? matchCategory(name);
  if (detected) return detected;
  return 'Hidden Gem';
}
export const photonSchema = z.object({ features: z.array(z.object({
  geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
  properties: z.record(z.string(), z.unknown()),
})) });
export function photonResults(data: unknown): PlaceDraft[] {
  return photonSchema.parse(data).features.map<PlaceDraft>(feature => {
    const p = feature.properties;
    const string = (key: string) => typeof p[key] === 'string' ? String(p[key]) : '';
    const type = string('type').toLowerCase();
    const osmValue = string('osm_value').toLowerCase();
    const broadType = ['country', 'state', 'province', 'region', 'county', 'city', 'town', 'village', 'municipality', 'district'].find(value => value === type || (string('osm_key') === 'place' && value === osmValue));
    const administrative = string('osm_key') === 'boundary' && osmValue === 'administrative' && ['country', 'state', 'county'].some(key => string(key) === string('name'));
    const destinationKind = broadType === 'country' ? 'country' : broadType === 'city' || broadType === 'town' || broadType === 'village' || broadType === 'municipality' ? 'city' : broadType || administrative ? 'region' : undefined;
    return { name: string('name') || string('street') || string('city') || string('country'),
      location: [...new Set(['street', 'city', 'state', 'country'].map(string).filter(Boolean))].join(', '),
      country: string('country'), region: string('state') || string('county') || string('city'), coordinates: [feature.geometry.coordinates[1], feature.geometry.coordinates[0]],
      category: categoryForOsm([string('osm_value'), string('type')].join(' '), string('name')), zoom: destinationKind === 'country' ? 4 : destinationKind === 'region' ? 8 : destinationKind === 'city' ? 11 : 16,
      ...(destinationKind ? { destinationKind } : {}),
    };
  }).filter(p => p.name && Math.abs(p.coordinates[0]) <= 90 && Math.abs(p.coordinates[1]) <= 180);
}
