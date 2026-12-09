import { bookLooks, type JourneyBook } from './books';
import type { Look } from './looks';
import { placeStats } from './places';

// Everything the landing page needs to greet a returning traveler.
export interface PersonalSummary {
  name: string; travelers: string[]; looks: (Look | null)[];
  visitedPlaces: number; visitedCountries: number; countryNames: string[];
  latest: JourneyBook | null; nextTrip: JourneyBook | null; daysToNextTrip: number | null;
  worldShare: number; topRegion: string; topRegionCount: number; categoryCounts: [string, number][]; firstVisit: string; lastVisit: string;
}
// 195 countries is the usual count (193 UN members plus 2 observers).
export const WORLD_COUNTRIES = 195;
export function daysUntil(date: string, today = new Date()): number {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = date.split('-').map(Number);
  return Math.round((Date.UTC(y!, m! - 1, d!) - start) / 86_400_000);
}
export function personalSummary(books: JourneyBook[], today = new Date(), profileName = ''): PersonalSummary | null {
  if (!books.length && !profileName) return null;
  const newestFirst = [...books].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const withNames = newestFirst.find(book => book.travelers.length);
  const crewBook = newestFirst.find(book => book.travelers.length && book.looks.some(Boolean)) ?? withNames ?? newestFirst.find(book => book.looks.some(Boolean));
  const visited = books.filter(book => book.kind === 'visited').flatMap(book => book.places);
  const stats = placeStats(visited);
  const upcoming = books.filter(book => book.kind === 'planning' && (!book.tripEnd || daysUntil(book.tripEnd, today) >= 0))
    .sort((a, b) => (a.tripStart ?? '9999').localeCompare(b.tripStart ?? '9999'));
  const nextTrip = upcoming[0] ?? null;
  const tally = (values: string[]) => [...values.reduce((map, value) => map.set(value, (map.get(value) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const regions = tally(visited.map(place => place.region || place.location).filter(Boolean));
  const dates = visited.map(place => place.date).filter(Boolean).sort();
  return {
    name: profileName || withNames?.travelers[0] || '', travelers: crewBook?.travelers ?? [],
    looks: crewBook ? bookLooks(crewBook) : [],
    visitedPlaces: stats.places, visitedCountries: stats.countries, countryNames: stats.countryNames,
    latest: newestFirst[0] ?? null, nextTrip,
    worldShare: Math.round(stats.countries / WORLD_COUNTRIES * 1000) / 10, topRegion: regions[0]?.[0] ?? '', topRegionCount: regions[0]?.[1] ?? 0,
    categoryCounts: tally(visited.map(place => place.category)), firstVisit: dates[0] ?? '', lastVisit: dates.at(-1) ?? '', daysToNextTrip: nextTrip?.tripStart ? daysUntil(nextTrip.tripStart, today) : null,
  };
}
export function tripDates(book: Pick<JourneyBook, 'tripStart' | 'tripEnd'>): string {
  const fmt = (date: string, withYear: boolean) => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
  if (book.tripStart && book.tripEnd) return `${fmt(book.tripStart, false)} to ${fmt(book.tripEnd, true)}`;
  if (book.tripStart) return `From ${fmt(book.tripStart, true)}`;
  return 'Dates to be decided';
}
export function countdown(days: number | null): string {
  if (days === null) return 'No dates yet';
  if (days > 1) return `in ${days} days`;
  if (days === 1) return 'tomorrow';
  if (days === 0) return 'starts today';
  return 'happening now';
}
