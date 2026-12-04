import type { Category } from '@/data/journey';
export const categoryPaths: Record<Category, string> = {
  Cafe: '<path d="M18 8h1a3 3 0 1 1 0 6h-1M3 8h15v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM6 2v2m4-2v2m4-2v2"/>',
  Food: '<path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v19m13-19c-5 3-5 10 0 10m0-10v19"/>',
  Beach: '<path d="M13 21c-1-6-1-11 1-15M14 6c-4-5-8-4-10-1 4-1 7 0 10 1Zm0 0c3-5 7-4 8-1-4-1-6 0-8 1Zm0 0c-5-1-8 2-7 6 2-4 4-5 7-6Zm0 0c4 0 6 3 5 6-1-3-3-5-5-6ZM5 21h15"/>',
  Stay: '<path d="M3 18v3m18-3v3M3 10v8h18v-6a2 2 0 0 0-2-2h-7v8M3 6v4m0 8V6"/><rect x="5" y="7" width="5" height="3" rx="1"/>',
  Nature: '<path d="m12 2-6 8h3l-5 7h6v5h4v-5h6l-5-7h3L12 2Z"/>',
  'Hidden Gem': '<path d="m3 8 4-5h10l4 5-9 13L3 8Zm0 0h18M7 3l5 18 5-18"/>',
};
export function categorySvg(category: Category) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">${categoryPaths[category]}</svg>`; }
export function CategoryIcon({ category }: { category: Category }) { return <span className="category-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: categorySvg(category) }} />; }
