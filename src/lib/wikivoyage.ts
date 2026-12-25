import { normalize } from '@/data/gazetteer';
import type { Destination } from '@/data/destinations';
import type { MustDo, MustDoTag } from '@/data/must-dos';

// "See" and "Do" listings from Wikivoyage, the free travel guide (CC BY-SA 4.0, attribution shown in the app).
// Only listings that carry coordinates are used, so a one-tap add always lands on the right spot.
// No key needed: the MediaWiki API allows anonymous cross-origin reads with origin=*.

const API = 'https://en.wikivoyage.org/w/api.php';
export const WIKIVOYAGE_LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/';
// districts: how many district sub-pages the listings also came from (huge cities like Kyoto, T-083).
export interface WikivoyageResult { title: string; url: string; items: MustDo[]; districts?: number }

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
// keys: the listing's names to look for on the city page (name without brackets, and its alt= name).
interface Scored { item: MustDo; score: number; keys: string[] }

// Listings with a description make better cards; ones with a Wikidata entry are usually the well-known sights.
function scoredListings(wikitext: string, destination: Pick<Destination, 'name' | 'country'>, region: string): Scored[] {
  const items: Scored[] = [];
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
      const item: MustDo = { id: `wv-${normalize(name).replace(/\s+/g, '-')}`, name: name.slice(0, 80), why: content ? shortLine(content) : (type === 'see' ? 'A sight listed on Wikivoyage.' : 'Something to do, listed on Wikivoyage.'),
        tag, coordinates: [lat, lng], region, country: destination.country, source: 'wikivoyage' };
      const keys = [name, name.replace(/\s*\([^)]*\)/g, ''), plainText(fields.get('alt') ?? '')].map(normalize).filter((key, i, all) => key.length > 3 && all.indexOf(key) === i);
      items.push({ item, score: (/^Q\d+$/i.test(fields.get('wikidata') ?? '') ? 2 : 0) + (content ? 1 : 0), keys });
    }
  }
  return items;
}

const ranked = (items: Scored[]) => items.sort((a, b) => b.score - a.score).map(entry => entry.item);

export function parseListings(wikitext: string, destination: Pick<Destination, 'name' | 'country'>, region: string): MustDo[] {
  return ranked(scoredListings(wikitext, destination, region));
}

// "Huge city" articles (Kyoto, Tokyo, London...) keep their sights on district pages such as "Kyoto/Higashiyama".
// They say so with {{seeDistricts}}; the district pages are the [[Kyoto/...]] links on the page.
export function districtTitles(wikitext: string, title: string, max = 12): string[] {
  if (!/\{\{\s*seeDistricts\b/i.test(wikitext)) return [];
  const prefix = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ _]/g, '[ _]');
  const re = new RegExp(`\\[\\[\\s*(${prefix}/[^|\\]#]+)`, 'gi');
  const found: string[] = []; let match: RegExpExecArray | null;
  while ((match = re.exec(wikitext)) && found.length < max) {
    const name = match[1]!.trim().replace(/_/g, ' ');
    if (!found.includes(name)) found.push(name);
  }
  return found;
}

// Listings from several district pages, taken in turn so the top picks are spread across the city, then ranked.
// A district sight that the city's own page also names (its intro prose, a World Heritage list) is one of the famous ones,
// so it ranks above the many district listings that tie on "has a Wikidata id and a description".
export function mergeDistrictListings(pages: string[], destination: Pick<Destination, 'name' | 'country'>, region: string, base: MustDo[] = [], mainText = ''): MustDo[] {
  const main = ` ${normalize(plainText(mainText))} `;
  const named = (entry: Scored) => entry.keys.some(key => main.includes(` ${key} `));
  const lists = pages.map(text => scoredListings(text, destination, region).map(entry => named(entry) ? { ...entry, score: entry.score + 4 } : entry));
  const turns: Scored[] = []; const seen = new Set(base.map(item => item.id));
  for (let i = 0; lists.some(list => i < list.length); i++) for (const list of lists) {
    const entry = list[i]; if (entry && !seen.has(entry.item.id)) { seen.add(entry.item.id); turns.push(entry); }
  }
  return [...ranked(turns), ...base];
}

type Pages = { title: string; missing?: boolean; revisions?: { slots?: { main?: { content?: string } } }[] }[];
async function fetchPages(titles: string[]): Promise<Pages | null> {
  const url = new URL(API);
  for (const [k, v] of Object.entries({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: titles.join('|'), redirects: '1', format: 'json', formatversion: '2', origin: '*' })) url.searchParams.set(k, v);
  const response = await fetch(url);
  if (!response.ok) return null;
  const data = await response.json() as { query?: { pages?: Pages } };
  return (data.query?.pages ?? []).filter(page => !page.missing && page.revisions?.[0]?.slots?.main?.content);
}
const contentOf = (page: Pages[number]) => page.revisions![0]!.slots!.main!.content!;

const cache = new Map<string, Promise<WikivoyageResult | null>>();

// Shared by every caller, so nothing here is cancelled; callers just ignore a late answer.
// Wikivoyage names same-name places like "Kochi (India)"; ask for both spellings in one request.
export function fetchWikivoyageMustDos(destination: Destination): Promise<WikivoyageResult | null> {
  const key = `${destination.name}|${destination.country}`;
  const hit = cache.get(key); if (hit) return hit;
  const region = destination.kind === 'region' ? destination.name : '';
  const titles = [destination.country && destination.country !== destination.name ? `${destination.name} (${destination.country})` : '', destination.name].filter(Boolean);
  const request = fetchPages(titles).then(async found => {
    if (!found) return null;
    // Keep the order we asked in: the "(Country)" page wins over a same-name page elsewhere.
    const pages = [...found].sort((a, b) => titles.indexOf(a.title) - titles.indexOf(b.title));
    for (const page of pages) {
      const text = contentOf(page);
      if (/\{\{\s*(disamb|disambiguation)\b/i.test(text)) continue;
      const result: WikivoyageResult = { title: page.title, url: `https://en.wikivoyage.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`, items: parseListings(text, destination, region) };
      const districts = districtTitles(text, page.title);
      if (districts.length) {
        // A failed district fetch still leaves the main page's listings.
        const more = await fetchPages(districts).catch(() => null);
        if (more?.length) {
          more.sort((a, b) => districts.indexOf(a.title) - districts.indexOf(b.title));
          result.items = mergeDistrictListings(more.map(contentOf), destination, region, result.items, text);
          result.districts = more.length;
        }
      }
      return result;
    }
    return null;
  }).catch(error => { cache.delete(key); throw error; });
  cache.set(key, request);
  return request;
}
