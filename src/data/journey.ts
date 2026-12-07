import goa from '@/assets/goa.svg';
import manali from '@/assets/manali.svg';
import phuket from '@/assets/phuket.svg';
import bangkok from '@/assets/bangkok.svg';

export type Country = string;
export const categories = ['Cafe', 'Food', 'Beach', 'Stay', 'Nature', 'Hidden Gem'] as const;
export const verdicts = ['Must Visit', 'Worth It', 'Skip'] as const;
export type Verdict = typeof verdicts[number];
export const verdictLabels: Record<Verdict, string> = { 'Must Visit': '🔥 Must Visit', 'Worth It': '👍 Worth It', Skip: '❌ Skip' };
export type BuiltInCategory = typeof categories[number];
// Built-in categories have their own icon; people can also add their own (e.g. "Surfing").
export type Category = string;
export const CUSTOM_CATEGORY_MAX = 24;
export const isBuiltInCategory = (value: string): value is BuiltInCategory => (categories as readonly string[]).includes(value);
// Tidy a typed category: trimmed, single spaces, and folded onto a built-in or existing one when only the case differs.
export function normalizeCategory(value: string, known: readonly string[] = []): string {
  const clean = value.replace(/\s+/g, ' ').trim().slice(0, CUSTOM_CATEGORY_MAX);
  const match = [...categories, ...known].find(item => item.toLocaleLowerCase() === clean.toLocaleLowerCase());
  return match ?? (clean ? clean.charAt(0).toLocaleUpperCase() + clean.slice(1) : '');
}
// The book's own categories, in the order they were first used.
export function customCategories(places: Pick<Memory, 'category'>[]): string[] {
  const seen = new Map<string, string>();
  for (const { category } of places) if (!isBuiltInCategory(category) && !seen.has(category.toLocaleLowerCase())) seen.set(category.toLocaleLowerCase(), category);
  return [...seen.values()];
}
export interface Memory {
  id: string; country: Country; location: string; place: string; coordinates: [number, number];
  category: Category; date: string; title: string; story: string; photo: string; tag: string;
  region?: string; verdict?: Verdict;
  // Who from the book's travelers went here. Missing means everyone.
  who?: string[];
}
export const memories: Memory[] = [
  { id: 'goa', category: 'Beach', country: 'India', location: 'Goa', place: 'Morjim Beach', coordinates: [15.6308, 73.7169], date: '2025-02-14', title: 'A little saltwater therapy.', story: 'Bare feet, salty hair, and absolutely no plans. Found a tiny beach shack, ordered one coconut, and somehow stayed until sunset. I think this is what doing nothing perfectly looks like.', photo: goa, tag: 'Sunsets & slow days' },
  { id: 'manali', category: 'Hidden Gem', country: 'India', location: 'Himachal Pradesh', place: 'Manali', coordinates: [32.2432, 77.1892], date: '2025-02-21', title: 'On mountain time.', story: 'Traded my flip-flops for woolly socks. Got a little lost in the pine forest, made friends with a very opinionated mountain dog, and found the best steaming bowl of Maggi. No notes. Just mountains.', photo: manali, tag: 'Mountain kind of magic' },
  { id: 'phuket', category: 'Beach', country: 'Thailand', location: 'Phuket', place: 'Phuket', coordinates: [7.8804, 98.3923], date: '2025-03-05', title: 'Postcards from paradise.', story: 'The water really is that blue. Spent the day island-hopping, collecting sandy pockets, and insisting that the next swim would be the last. Spoiler: it never was.', photo: phuket, tag: 'Island state of mind' },
  { id: 'bangkok', category: 'Hidden Gem', country: 'Thailand', location: 'Bangkok', place: 'Bangkok', coordinates: [13.7563, 100.5018], date: '2025-03-09', title: 'A delicious wrong turn.', story: 'Followed the smell of street food instead of my map. Three noodle bowls, one tuk-tuk ride, and a golden temple later, I decided getting lost might be my favorite travel skill.', photo: bangkok, tag: 'A city with a little spice' },
];
export const countries: Country[] = ['India', 'Thailand'];
export const countryBounds: Record<Country, [[number, number], [number, number]]> = {
  India: [[6.5, 67], [36, 98]], Thailand: [[5.5, 97], [20.5, 106]],
};
export function nextMemory(id: string, places: Memory[] = memories): Memory {
  const next = places[(places.findIndex(m => m.id === id) + 1) % places.length];
  if (!next) throw new Error('The sample journey has no memories.');
  return next;
}
// Dates are optional: an undated memory formats to ''.
export function formatDate(date: string) {
  if (!date) return '';
  return new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
}
