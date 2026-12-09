import { describe, expect, it } from 'vitest';
import { categories, memories, verdicts } from '@/data/journey';
import { categoryForOsm, parsePlaces, placeSchema, placeStats, photonResults } from '@/data/places';
import { placesInRegion, readRecommendations, recommendationHash, regionOf } from '@/data/regions';
const cafe = { id: 'test-cafe', place: 'Blue Tokai', country: 'India', location: 'Bengaluru', coordinates: [12.9672955, 77.6367143] as [number, number], category: 'Cafe' as const, date: '2026-12-02', story: 'Great coffee', photo: 'data:image/jpeg;base64,abcd', title: '', tag: 'Cafe' };
describe('Place logging', () => {
  it.each([
    ['Cafe', ['cafe', 'coffee', 'bakery']],
    ['Food', ['restaurant', 'bar', 'eatery', 'diner']],
    ['Beach', ['beach']],
    ['Stay', ['hotel', 'resort', 'hostel', 'villa', 'airbnb']],
    ['Nature', ['park', 'waterfall', 'viewpoint', 'trek']],
  ])('automatically recognizes %s types and name keywords', (category, keywords) => {
    for (const keyword of keywords) {
      expect(categoryForOsm(keyword)).toBe(category);
      expect(categoryForOsm('', `Sunrise ${keyword}`)).toBe(category);
    }
  });
  it('falls back to Hidden Gem without matching partial words or address terms', () => {
    expect(categoryForOsm('', 'Barclays')).toBe('Hidden Gem');
    expect(categoryForOsm('museum', 'City Museum')).toBe('Hidden Gem');
    expect(photonResults({ features: [{ properties: { name: 'Museum', street: 'Beach Road', osm_value: 'museum' }, geometry: { coordinates: [73.9, 15.5] } }] })[0]?.category).toBe('Hidden Gem');
  });
  it('prefers structured types and normalizes accents and OSM separators', () => {
    expect(categoryForOsm('hotel', 'Beach Cafe')).toBe('Stay');
    expect(categoryForOsm('coffee_shop')).toBe('Cafe');
    expect(categoryForOsm('', 'Sunrise CAFÉ')).toBe('Cafe');
    expect(photonResults({ features: [{ properties: { name: 'Sunrise Bakery', osm_value: 'yes' }, geometry: { coordinates: [73.9, 15.5] } }] })[0]?.category).toBe('Cafe');
  });
  it('preserves manual category overrides on refresh rather than recategorizing names', () => {
    const overridden = { ...cafe, place: 'Sunrise Coffee', category: 'Food' as const };
    expect(parsePlaces(JSON.stringify([placeSchema.parse(overridden)])).find(place => place.id === cafe.id)?.category).toBe('Food');
  });
  it('keeps the six built-in categories and accepts short custom ones', () => {
    expect(categories).toEqual(['Cafe', 'Food', 'Beach', 'Stay', 'Nature', 'Hidden Gem']);
    for (const category of categories) expect(placeSchema.safeParse({ ...cafe, category }).success).toBe(true);
    expect(placeSchema.safeParse({ ...cafe, category: 'Surfing' }).success).toBe(true);
    expect(placeSchema.safeParse({ ...cafe, category: '  ' }).success).toBe(false);
    expect(placeSchema.safeParse({ ...cafe, category: 'x'.repeat(40) }).success).toBe(false);
  });
  it('restores newly logged places and photos alongside all four samples without duplicating samples', () => {
    const restored = parsePlaces(JSON.stringify([...memories, cafe]));
    expect(restored).toHaveLength(5);
    expect(restored.find(p => p.id === cafe.id)).toEqual(cafe);
    expect(restored.filter(p => p.id === 'goa')).toHaveLength(1);
  });
  it('updates places and unique-country statistics dynamically', () => {
    expect(placeStats([...memories, cafe])).toMatchObject({ countries: 2, places: 5 });
    expect(placeStats([...memories, { ...cafe, country: 'France' }])).toMatchObject({ countries: 3, places: 5 });
    expect(placeStats([...memories, { ...cafe, country: '' }])).toMatchObject({ countries: 2, places: 5 });
  });
  it('converts real cafe search longitude/latitude into Leaflet latitude/longitude', () => {
    const result = photonResults({ features: [{ properties: { name: 'Blue Tokai', city: 'Bengaluru', country: 'India', osm_value: 'cafe', type: 'house' }, geometry: { coordinates: [77.6367143, 12.9672955] } }] });
    expect(result[0]).toMatchObject({ name: 'Blue Tokai', category: 'Cafe', coordinates: [12.9672955, 77.6367143], country: 'India', zoom: 16 });
  });
  it('validates coordinates, nonblank names and real visit dates before saving', () => {
    expect(placeSchema.safeParse({ ...cafe, coordinates: [91, 0] }).success).toBe(false);
    expect(placeSchema.safeParse({ ...cafe, place: '  ' }).success).toBe(false);
    expect(placeSchema.safeParse({ ...cafe, date: '2026-02-30' }).success).toBe(false);
    expect(placeSchema.safeParse(cafe).success).toBe(true);
  });
  it('does not silently replace unreadable saved places', () => {
    expect(() => parsePlaces('{broken')).toThrow();
    expect(parsePlaces(null)).toHaveLength(4);
  });
  it('accepts the three requested verdicts and persists a selected region and verdict', () => {
    expect(verdicts).toEqual(['Must Visit', 'Worth It', 'Skip']);
    for (const verdict of verdicts) expect(placeSchema.parse({ ...cafe, region: 'Goa', verdict }).verdict).toBe(verdict);
    expect(placeSchema.safeParse({ ...cafe, verdict: 'Excellent' }).success).toBe(false);
    const restored = parsePlaces(JSON.stringify([{ ...cafe, region: 'Goa', verdict: 'Must Visit' }]));
    expect(restored.find(place => place.id === cafe.id)).toMatchObject({ region: 'Goa', verdict: 'Must Visit' });
  });
  it('preserves legacy records without region or verdict and migrates Landmark', () => {
    const restored = parsePlaces(JSON.stringify([{ ...cafe, category: 'Landmark' }]));
    const saved = restored.find(place => place.id === cafe.id);
    expect(saved?.category).toBe('Hidden Gem');
    expect(saved && regionOf(saved)).toBe('Bengaluru');
  });
  it('filters Goa exactly and case-insensitively without showing other region pins', () => {
    const goaCafe = { ...cafe, region: 'Goa' };
    const coorgCafe = { ...cafe, id: 'coorg-cafe', region: 'Coorg' };
    expect(placesInRegion([...memories, goaCafe, coorgCafe], ' goa ').map(place => place.id)).toEqual(['goa', 'test-cafe']);
    expect(placesInRegion(memories, 'Andaman')).toEqual([]);
  });
  it('shares Goa recommendations to a fresh device including notes and verdicts but not photos', () => {
    const hash = recommendationHash([...memories, { ...cafe, region: 'Goa', verdict: 'Must Visit' }], 'Goa');
    const received = readRecommendations(hash, 'Goa');
    expect(received?.map(place => place.id)).toEqual(['goa', 'test-cafe']);
    expect(received?.find(place => place.id === cafe.id)).toMatchObject({ story: 'Great coffee', verdict: 'Must Visit', photo: '', coordinates: cafe.coordinates });
    expect(readRecommendations('', 'Goa')).toBeNull();
  });
  it('rejects malformed shared recommendations rather than replacing local saved data', () => {
    expect(() => readRecommendations('recs=broken', 'Goa')).toThrow();
    expect(() => readRecommendations(new URLSearchParams({ recs: JSON.stringify({ version: 1, places: [{ ...cafe, coordinates: [100, 0] }] }) }).toString(), 'Goa')).toThrow();
    expect(() => recommendationHash(memories, 'Andaman')).toThrow();
  });
});
