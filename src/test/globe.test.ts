import { describe, expect, it } from 'vitest';
import { categories, memories } from '@/data/journey';
import { countryFocus, groupPlaces, visibleGlobePlaces } from '@/data/globe';

describe('Globe drill-down', () => {
  it('filters each saved category strictly, including Food without Cafe', () => {
    const places = categories.map(category => ({ ...memories[0], id: category, country: 'India', region: 'Goa', location: 'Goa', place: `${category} spot`, coordinates: [15.5, 73.9] as [number, number], category, date: '2026-12-02', title: '', story: '', photo: '', tag: category }));
    for (const category of categories) {
      expect(visibleGlobePlaces(places, 'India', 'Goa', category).map(place => place.id)).toEqual([category]);
      expect(groupPlaces(visibleGlobePlaces(places, 'India', 'Goa', category), 'country').flatMap(group => group.places.map(place => place.id))).toEqual([category]);
    }
    expect(visibleGlobePlaces(places, 'India', 'Goa', '')).toHaveLength(6);
  });
  it('shows country badges for India and Thailand at world level', () => {
    expect(groupPlaces(memories, 'country').map(group => [group.name, group.places.length])).toEqual([['India', 2], ['Thailand', 2]]);
  });
  it('shows Goa and Himachal Pradesh state badges within India', () => {
    expect(groupPlaces(visibleGlobePlaces(memories, 'India', '', ''), 'region').map(group => group.name)).toEqual(['Goa', 'Himachal Pradesh']);
  });
  it('shows only individual Goa pins at state level', () => {
    expect(visibleGlobePlaces(memories, 'India', 'Goa', '').map(place => place.id)).toEqual(['goa']);
  });
  it('filters category pins within a state without leaking other states', () => {
    expect(visibleGlobePlaces(memories, 'India', 'Goa', 'Beach').map(place => place.id)).toEqual(['goa']);
    expect(visibleGlobePlaces(memories, 'India', 'Goa', 'Cafe')).toEqual([]);
  });
  it('uses country bounds when going back to India from a place', () => {
    expect(countryFocus('India', memories)).toEqual([[6.5, 67], [36, 98]]);
  });
});