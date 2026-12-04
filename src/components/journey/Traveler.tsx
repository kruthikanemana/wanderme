import { defaultLook, starterLook, type Look } from '@/data/looks';
export const travelerSvg = `<svg viewBox="0 0 80 100" xmlns="http://www.w3.org/2000/svg"><ellipse cx="40" cy="91" rx="21" ry="5" fill="var(--avatar-shadow)"/><path d="M29 68l-4 20 11 2 6-21m2-1 5 22 11-2-6-23" fill="var(--avatar-trousers)"/><path d="M23 87q-9 3-8 8h21v-6m14-1v7h23q-1-7-13-8" fill="var(--avatar-ink)"/><rect x="48" y="39" width="19" height="31" rx="8" fill="var(--avatar-pack)"/><path d="M29 40q12-9 23 2l7 25q-19 9-34-1z" fill="var(--primary)"/><path d="M29 44L18 64m35-19 12 16" stroke="var(--avatar-skin)" stroke-width="8" stroke-linecap="round"/><circle cx="41" cy="28" r="15" fill="var(--avatar-skin)"/><path d="M26 25q-1-18 15-18 17 0 16 19" fill="var(--avatar-ink)"/><path d="M20 21q22-10 42 0l-1 8q-23-8-43 0z" fill="var(--avatar-hat)"/><path d="M30 16l2-13q12-5 20 1l3 13" fill="var(--avatar-hat)"/><path d="M31 13h22" stroke="var(--primary)" stroke-width="4"/><circle cx="36" cy="30" r="1.6" fill="var(--avatar-ink)"/><circle cx="47" cy="30" r="1.6" fill="var(--avatar-ink)"/><path d="M38 36q4 4 8-1" stroke="var(--avatar-ink)" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M51 42l-5 21" stroke="var(--avatar-pack)" stroke-width="4"/></svg>`;
// Bobblehead travelers: a big drawn head (skin, hair, beard, glasses from each person's look)
// on a small illustrated body. A group stands side by side.
const outfits = [
  ['var(--primary)', 'var(--avatar-trousers)'],
  ['oklch(0.45 0.06 160)', 'var(--avatar-ink)'],
  ['oklch(0.7 0.12 85)', 'var(--avatar-trousers)'],
  ['oklch(0.62 0.1 250)', 'var(--avatar-ink)'],
] as const;
const safeColor = (color: string, fallback: string) => /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
function headSvg(look: Look, cx: number, cy: number): string {
  const skin = safeColor(look.skin, defaultLook.skin); const hair = safeColor(look.hair, defaultLook.hair);
  const ink = 'var(--avatar-ink)';
  const back = look.hairStyle === 'long' ? `<path d="M${cx - 25} ${cy - 2}q0-26 25-26t25 26v28q-6 4-12 0v-18h-26v18q-6 4-12 0z" fill="${hair}"/>`
    : look.hairStyle === 'ponytail' ? `<ellipse cx="${cx + 24}" cy="${cy + 8}" rx="7" ry="15" fill="${hair}" transform="rotate(-18 ${cx + 24} ${cy + 8})"/>`
    : look.hairStyle === 'bun' ? `<circle cx="${cx}" cy="${cy - 25}" r="9" fill="${hair}"/>` : '';
  const ears = `<circle cx="${cx - 22}" cy="${cy + 3}" r="5" fill="${skin}"/><circle cx="${cx + 22}" cy="${cy + 3}" r="5" fill="${skin}"/>`;
  const face = `<circle cx="${cx}" cy="${cy}" r="22" fill="${skin}"/>`;
  const top = look.hairStyle === 'short' || look.hairStyle === 'long' || look.hairStyle === 'bun' || look.hairStyle === 'ponytail'
    ? `<path d="M${cx - 23} ${cy - 1}q0-23 23-23t23 23q-5-9-15-11q-4 6-16 6q-8 0-12-3q-2 3-3 8z" fill="${hair}"/>`
    : look.hairStyle === 'curly' ? [[-18, -8, 8], [-10, -17, 9], [0, -20, 9], [10, -17, 9], [18, -8, 8], [-21, 2, 6], [21, 2, 6]].map(([dx, dy, r]) => `<circle cx="${cx + dx!}" cy="${cy + dy!}" r="${r}" fill="${hair}"/>`).join('')
    : look.hairStyle === 'buzz' ? `<path d="M${cx - 21} ${cy - 4}q2-18 21-18t21 18q-10-7-21-7t-21 7z" fill="${hair}" opacity="0.75"/>` : '';
  const brows = look.hairStyle === 'bald' ? '' : `<path d="M${cx - 12} ${cy - 3}h7m10 0h7" stroke="${hair}" stroke-width="2.2" stroke-linecap="round"/>`;
  const eyes = `<circle cx="${cx - 8}" cy="${cy + 3}" r="2.4" fill="${ink}"/><circle cx="${cx + 8}" cy="${cy + 3}" r="2.4" fill="${ink}"/>`;
  const cheeks = `<circle cx="${cx - 13}" cy="${cy + 10}" r="3" fill="oklch(0.7 0.12 25)" opacity="0.25"/><circle cx="${cx + 13}" cy="${cy + 10}" r="3" fill="oklch(0.7 0.12 25)" opacity="0.25"/>`;
  const beard = look.facialHair === 'beard' ? `<path d="M${cx - 21} ${cy + 4}q1 21 21 21t21-21q-3 8-9 9q-5-5-12-5t-12 5q-6-1-9-9z" fill="${hair}"/>`
    : look.facialHair === 'stubble' ? `<path d="M${cx - 19} ${cy + 8}q2 15 19 15t19-15q-4 6-9 7q-5-3-10-3t-10 3q-5-1-9-7z" fill="${hair}" opacity="0.35"/>`
    : look.facialHair === 'mustache' ? `<path d="M${cx - 8} ${cy + 12}q4-4 8-1q4-3 8 1q-4 2-8 0q-4 2-8 0z" fill="${hair}"/>` : '';
  const smile = `<path d="M${cx - 6} ${cy + 14}q6 5 12 0" stroke="${ink}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  const glasses = look.glasses ? `<g fill="none" stroke="${ink}" stroke-width="1.8"><circle cx="${cx - 8}" cy="${cy + 3}" r="6"/><circle cx="${cx + 8}" cy="${cy + 3}" r="6"/><path d="M${cx - 2} ${cy + 3}h4M${cx - 14} ${cy + 2}l-7-2M${cx + 14} ${cy + 2}l7-2"/></g>` : '';
  return back + ears + face + top + brows + eyes + cheeks + beard + smile + glasses;
}
function bobble(given: Look | null, x: number, index: number): string {
  const look = given ?? starterLook(index);
  const [shirt, legs] = outfits[index % outfits.length]!;
  const skin = safeColor(look.skin, defaultLook.skin);
  return `<g><path d="M${x + 22} 78l-3 17 8 1 3-17m2 0 3 17 8-1-3-17" fill="${legs}"/><path d="M${x + 15} 93q-6 2-5 6h15v-5m10-1v6h15q-1-5-9-6" fill="var(--avatar-ink)"/><path d="M${x + 16} 60q14-8 28 0l3 22q-17 6-34 0z" fill="${shirt}"/><path d="M${x + 17} 64l-7 14m40-14 7 14" stroke="${skin}" stroke-width="6" stroke-linecap="round"/>${headSvg(look, x + 30, 32)}</g>`;
}
export function travelerGroupSvg(looks: (Look | null)[]): string {
  const shown = (looks.length ? looks : [null]).slice(0, 4);
  const extra = looks.length - shown.length;
  const step = 40; const width = 60 + step * (shown.length - 1) + (extra > 0 ? 26 : 0);
  // Draw back to front so the first traveler stands in front.
  const people = shown.map((look, i) => bobble(look, i * step, i)).reverse().join('');
  const badge = extra > 0 ? `<circle cx="${width - 14}" cy="62" r="13" fill="var(--avatar-ink)"/><text x="${width - 14}" y="67" font-size="13" font-weight="700" text-anchor="middle" fill="white" font-family="DM Sans, sans-serif">+${extra}</text>` : '';
  return `<svg viewBox="0 0 ${width} 104" xmlns="http://www.w3.org/2000/svg"><ellipse cx="${width / 2}" cy="99" rx="${width / 2 - 4}" ry="4" fill="var(--avatar-shadow)"/>${people}${badge}</svg>`;
}
export function TravelerGroup({ looks, className = '' }: { looks: (Look | null)[]; className?: string }) {
  return <span className={`traveler-illustration traveler-group ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: travelerGroupSvg(looks) }} />;
}
export function Traveler({ className = '' }: { className?: string }) {
  return <span className={`traveler-illustration ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: travelerSvg }} />;
}
