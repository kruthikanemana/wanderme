import { isBuiltInCategory, type BuiltInCategory, type Category } from '@/data/journey';
export const categoryPaths: Record<BuiltInCategory, string> = {
  Cafe: '<path d="M18 8h1a3 3 0 1 1 0 6h-1M3 8h15v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM6 2v2m4-2v2m4-2v2"/>',
  Food: '<path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v19m13-19c-5 3-5 10 0 10m0-10v19"/>',
  Beach: '<path d="M13 21c-1-6-1-11 1-15M14 6c-4-5-8-4-10-1 4-1 7 0 10 1Zm0 0c3-5 7-4 8-1-4-1-6 0-8 1Zm0 0c-5-1-8 2-7 6 2-4 4-5 7-6Zm0 0c4 0 6 3 5 6-1-3-3-5-5-6ZM5 21h15"/>',
  Stay: '<path d="M3 18v3m18-3v3M3 10v8h18v-6a2 2 0 0 0-2-2h-7v8M3 6v4m0 8V6"/><rect x="5" y="7" width="5" height="3" rx="1"/>',
  Nature: '<path d="m12 2-6 8h3l-5 7h6v5h4v-5h6l-5-7h3L12 2Z"/>',
  'Hidden Gem': '<path d="m3 8 4-5h10l4 5-9 13L3 8Zm0 0h18M7 3l5 18 5-18"/>',
};
// Your own categories get a fitting icon when the name suggests one, and a tag otherwise.
const customIcons: [RegExp, string][] = [
  [/surf|swim|dive|diving|snorkel|kayak|raft|sail|boat|water/i, '<path d="M2 6c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M2 12c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M2 18c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/>'],
  [/party|club|music|concert|gig|festival|dance/i, '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'],
  [/shop|market|mall|bazaar/i, '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4ZM3 6h18M16 10a4 4 0 0 1-8 0"/>'],
  [/temple|church|mosque|museum|fort|palace|heritage|monument/i, '<path d="M3 22h18M6 18v-7m4 7v-7m4 7v-7m4 7v-7M12 2l8 5H4l8-5Z"/>'],
];
const tagIcon = '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4Z"/><circle cx="7.5" cy="7.5" r="1"/>';
export function categoryPath(category: Category): string {
  return isBuiltInCategory(category) ? categoryPaths[category] : customIcons.find(([pattern]) => pattern.test(category))?.[1] ?? tagIcon;
}
export function categorySvg(category: Category) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">${categoryPath(category)}</svg>`; }
export function CategoryIcon({ category }: { category: Category }) { return <span className="category-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: categorySvg(category) }} />; }
