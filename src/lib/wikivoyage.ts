import { normalize } from '@/data/gazetteer';
import type { Destination } from '@/data/destinations';
import type { MustDo, MustDoTag } from '@/data/must-dos';

// "See" and "Do" listings from Wikivoyage, the free travel guide (CC BY-SA 4.0, attribution shown in the app).
// Only listings that carry coordinates are used, so a one-tap add always lands on the right spot.
// No key needed: the MediaWiki API allows anonymous cross-origin reads with origin=*.

const API = 'https://en.wikivoyage.org/w/api.php';
export const WIKIVOYAGE_LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/';
export interface WikivoyageResult { title: string; url: string; items: MustDo[] }

// Split "a|b={{x|y}}|c" on top-level pipes only.
function splitTop(text: string): string[] {
  const parts: string[] = []; let depth = 0; let start = 0;
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; i++; continue; }
    if ((two === '}}' || two === ']]') && depth > 0) { depth--; i++; continue; }
    if (text[i] === '|' && depth === 0) { parts.push(text.slice(start, i)); start = i + 1; }
  }
  parts.push(text.slice(start));
  return parts;
}

// Every top-level {{template}} in a block of wikitext, nested ones kept inside.
function templates(text: string): string[] {
  const found: string[] = []; let depth = 0; let start = -1;
  for (let i = 0; i < text.length - 1; i++) {
    const two = text.slice(i, i + 2);
    if (two === '{{') { if (depth === 0) start = i + 2; depth++; i++; }
    else if (two === '}}' && depth > 0) { depth--; i++; if (depth === 0 && start >= 0) found.push(text.slice(start, i - 1)); }
  }
  return found;
}

// Wiki markup to plain text: links to their label, nested templates and tags dropped.
export function plainText(text: string): string {
  let out = text.replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?<\/ref>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  for (let guard = 0; guard < 5 && out.includes('{{'); guard++) out = out.replace(/\{\{[^{}]*\}\}/g, '');
  out = out.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[https?:\/\/\S+\s([^\]]+)\]/g, '$1').replace(/\[https?:\/\/[^\]]+\]/g, '')
    .replace(/'{2,}/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  return out;
}

// One sentence, short enough for a card.
export function shortLine(text: string, max = 140): string {
  const first = text.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? text;
  if (first.length <= max) return first;
  const cut = first.slice(0, max); return `${cut.slice(0, cut.lastIndexOf(' ') > 60 ? cut.lastIndexOf(' ') : max).replace(/[,;:\s]+$/, '')}…`;
}

// The == See == and == Do == sections (with their sub-sections) of a page.
function sections(wikitext: string): { kind: 'see' | 'do'; text: string }[] {
  const out: { kind: 'see' | 'do'; text: string }[] = [];
  const re = /^==\s*(See|Do)\s*==\s*$/gim; let match: RegExpExecArray | null;
  while ((match = re.exec(wikitext))) {
    const rest = wikitext.slice(match.index + match[0].length);
    const end = rest.search(/^==[^=].*==\s*$/m);
    out.push({ kind: match[1]!.toLowerCase() as 'see' | 'do', text: end < 0 ? rest : rest.slice(0, end) });
  }
  return out;
}

const listingKinds = new Set(['see', 'do', 'listing']);
export function parseListings(wikitext: string, destination: Pick<Destination, 'name' | 'country'>, region: string): MustDo[] {
  const items: MustDo[] = [];
  for (const section of sections(wikitext)) {
    for (const body of templates(section.text)) {
      const [head = '', ...rest] = splitTop(body);
      const kind = head.trim().toLowerCase();
      if (!listingKinds.has(kind)) continue;
      const fields = new Map<string, string>();
      for (const part of rest) { const eq = part.indexOf('='); if (eq > 0) fields.set(part.slice(0, eq).trim().toLowerCase(), part.slice(eq + 1).trim()); }
      const type = kind === 'listing' ? (fields.get('type') ?? '').toLowerCase() : kind;
      if (type !== 'see' && type !== 'do') continue;
      const name = plainText(fields.get('name') ?? '');
      const lat = Number(fields.get('lat')); const lng = Number(fields.get('long'));
      if (!name || !fields.get('lat') || !fields.get('long') || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
      const content = plainText(fields.get('content') ?? fields.get('description') ?? '');
      const tag: MustDoTag = type === 'see' ? 'Culture' : 'Adventure';
      items.push({ id: `wv-${normalize(name).replace(/\s+/g, '-')}`, name: name.slice(0, 80), why: content ? shortLine(content) : (type === 'see' ? 'A sight listed on Wikivoyage.' : 'Something to do, listed on Wikivoyage.'),
        tag, coordinates: [lat, lng], region, country: destination.country, source: 'wikivoyage' });
    }
  }
  // Listings with a description first: they make better cards.
  const described = (item: MustDo) => item.why.endsWith('on Wikivoyage.') ? 0 : 1;
  return items.sort((a, b) => described(b) - described(a));
}

const cache = new Map<string, Promise<WikivoyageResult | null>>();

// Shared by every caller, so nothing here is cancelled; callers just ignore a late answer.
// Wikivoyage names same-name places like "Kochi (India)"; ask for both spellings in one request.
export function fetchWikivoyageMustDos(destination: Destination): Promise<WikivoyageResult | null> {
  const key = `${destination.name}|${destination.country}`;
  const hit = cache.get(key); if (hit) return hit;
  const region = destination.kind === 'region' ? destination.name : '';
  const titles = [destination.country && destination.country !== destination.name ? `${destination.name} (${destination.country})` : '', destination.name].filter(Boolean);
  const url = new URL(API);
  for (const [k, v] of Object.entries({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: titles.join('|'), redirects: '1', format: 'json', formatversion: '2', origin: '*' })) url.searchParams.set(k, v);
  const request = fetch(url).then(async response => {
    if (!response.ok) return null;
    const data = await response.json() as { query?: { pages?: { title: string; missing?: boolean; revisions?: { slots?: { main?: { content?: string } } }[] }[] } };
    const pages = (data.query?.pages ?? []).filter(page => !page.missing && page.revisions?.[0]?.slots?.main?.content);
    // Keep the order we asked in: the "(Country)" page wins over a same-name page elsewhere.
    pages.sort((a, b) => titles.indexOf(a.title) - titles.indexOf(b.title));
    for (const page of pages) {
      const text = page.revisions![0]!.slots!.main!.content!;
      if (/\{\{\s*(disamb|disambiguation)\b/i.test(text)) continue;
      return { title: page.title, url: `https://en.wikivoyage.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`, items: parseListings(text, destination, region) };
    }
    return null;
  }).catch(error => { cache.delete(key); throw error; });
  cache.set(key, request);
  return request;
}
