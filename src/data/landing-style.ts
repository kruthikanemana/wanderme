import { z } from 'zod';

// "Customize your landing page" by prompt.
// A prompt never becomes code or CSS. It is mapped onto this fixed, validated set of
// settings, and the landing page only knows how to render these values.
// Today the mapping is a local keyword matcher (mapPromptToLanding). Later the same
// schema is what an LLM fills in: see server/landing-from-prompt.ts (commented out).

export const LANDING_STYLE_KEY = 'wanderme.landing.v1';

export const THEMES = ['journal', 'monsoon', 'sunset', 'night', 'forest', 'ocean', 'blossom', 'desert'] as const;
export const FONTS = ['classic', 'modern', 'handwritten'] as const;
export const HEROES = ['journal', 'rain', 'glow', 'stars', 'waves', 'leaves', 'plain'] as const;
export type LandingTheme = (typeof THEMES)[number];
export type LandingFont = (typeof FONTS)[number];
export type LandingHero = (typeof HEROES)[number];

export const landingStyleSchema = z.object({
  theme: z.enum(THEMES).default('journal'),
  font: z.enum(FONTS).default('classic'),
  hero: z.enum(HEROES).default('journal'),
  // Plain text only; rendered as React text, never as HTML.
  headline: z.string().trim().max(60).default(''),
  tagline: z.string().trim().max(140).default(''),
  // A book id from this device's library; ignored if that book is gone.
  featuredBookId: z.string().max(80).default(''),
  prompt: z.string().max(400).default(''),
});
export type LandingStyle = z.infer<typeof landingStyleSchema>;
export const DEFAULT_LANDING: LandingStyle = landingStyleSchema.parse({});

export const THEME_LABELS: Record<LandingTheme, string> = {
  journal: 'Journal (default)', monsoon: 'Moody monsoon', sunset: 'Golden sunset', night: 'Starry night',
  forest: 'Mountain forest', ocean: 'Ocean blue', blossom: 'Pastel blossom', desert: 'Desert sand',
};
export const FONT_LABELS: Record<LandingFont, string> = { classic: 'Classic serif', modern: 'Clean modern', handwritten: 'Handwritten' };
export const HERO_LABELS: Record<LandingHero, string> = {
  journal: 'Journal illustration', rain: 'Rain', glow: 'Warm glow', stars: 'Stars', waves: 'Waves', leaves: 'Leaves', plain: 'Plain',
};
// Each theme brings a matching background unless the prompt names one.
const THEME_HERO: Record<LandingTheme, LandingHero> = {
  journal: 'journal', monsoon: 'rain', sunset: 'glow', night: 'stars', forest: 'leaves', ocean: 'waves', blossom: 'glow', desert: 'glow',
};

export function readLandingStyle(): LandingStyle {
  try { const raw = localStorage.getItem(LANDING_STYLE_KEY); return raw ? landingStyleSchema.parse(JSON.parse(raw)) : DEFAULT_LANDING; }
  catch { return DEFAULT_LANDING; }
}

// ---------------------------------------------------------------------------
// Keyword mapper (works offline, no API key).
// ---------------------------------------------------------------------------
const THEME_WORDS: Record<Exclude<LandingTheme, 'journal'>, string[]> = {
  monsoon: ['monsoon', 'rain', 'rainy', 'moody', 'misty', 'mist', 'grey', 'gray', 'cloudy', 'storm', 'stormy'],
  sunset: ['sunset', 'golden', 'warm', 'orange', 'sunny', 'summer', 'dusk'],
  night: ['night', 'dark', 'midnight', 'starry', 'stars', 'galaxy', 'nocturnal'],
  forest: ['forest', 'green', 'mountain', 'mountains', 'himalaya', 'himalayan', 'nature', 'earthy', 'hills', 'trek', 'jungle'],
  ocean: ['ocean', 'sea', 'blue', 'coastal', 'island', 'beach', 'beachy', 'waves', 'surf'],
  blossom: ['pink', 'pastel', 'cute', 'spring', 'sakura', 'blossom', 'floral', 'soft', 'dreamy'],
  desert: ['desert', 'sand', 'sandy', 'dune', 'dunes', 'terracotta', 'rajasthan', 'safari'],
};
const FONT_WORDS: Record<LandingFont, string[]> = {
  classic: ['serif', 'classic', 'elegant', 'vintage', 'editorial'],
  modern: ['modern', 'minimal', 'minimalist', 'clean', 'sans', 'bold', 'sleek'],
  handwritten: ['handwritten', 'handwriting', 'scrapbook', 'playful', 'scribble', 'diary', 'doodle'],
};
const HERO_WORDS: Record<LandingHero, string[]> = {
  journal: ['illustration', 'journal'],
  rain: ['raindrops', 'drizzle', 'rain'],
  glow: ['glow', 'gradient'],
  stars: ['stars', 'starry'],
  waves: ['waves', 'wave'],
  leaves: ['leaves', 'leafy'],
  plain: ['plain', 'simple', 'no background'],
};
const RESET_WORDS = ['reset', 'default', 'original', 'start over', 'undo'];
// Words that never identify a trip on their own.
const STOP = new Set(['my', 'the', 'a', 'an', 'and', 'trip', 'trips', 'journey', 'book', 'feature', 'featuring', 'show', 'with', 'make', 'it', 'to', 'of', 'in', 'on', 'for', 'me', 'page', 'landing', 'theme', 'themed', 'vibe', 'vibes', 'look', 'like', 'more', 'less', 'please', 'from', 'about', 'want', 'can', 'you', 'all', 'our', 'we', 'i']);

export interface BookRef { id: string; name: string; places: { region?: string; location: string; country: string; place: string }[] }
export interface PromptResult { style: LandingStyle; understood: string[]; skipped: string[]; ignored: boolean }

const words = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
function hasWord(tokens: Set<string>, phrase: string, raw: string) { return phrase.includes(' ') ? raw.includes(phrase) : tokens.has(phrase); }
function score<K extends string>(table: Record<K, string[]>, tokens: Set<string>, raw: string): K | null {
  let best: K | null = null; let bestScore = 0;
  for (const key of Object.keys(table) as K[]) {
    const s = table[key].reduce((n, w) => n + (hasWord(tokens, w, raw) ? 1 : 0), 0);
    if (s > bestScore) { best = key; bestScore = s; }
  }
  return best;
}
function clip(text: string, max: number) { const t = text.trim().replace(/\s+/g, ' '); return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t; }
const stripQuotes = (t: string) => t.trim().replace(/^["“'‘]+|["”'’]+$/g, '').trim();

// Named fonts we can't load, mapped to the closest look we have.
const FONT_NAMES: [string, LandingFont][] = [
  ['comic sans', 'handwritten'], ['papyrus', 'handwritten'], ['brush script', 'handwritten'], ['caveat', 'handwritten'],
  ['times new roman', 'classic'], ['times', 'classic'], ['georgia', 'classic'], ['garamond', 'classic'], ['playfair', 'classic'], ['baskerville', 'classic'],
  ['helvetica', 'modern'], ['arial', 'modern'], ['roboto', 'modern'], ['inter', 'modern'], ['futura', 'modern'], ['montserrat', 'modern'], ['poppins', 'modern'], ['open sans', 'modern'], ['lato', 'modern'], ['dm sans', 'modern'],
];
// Colours with no theme of their own, mapped to the nearest theme.
const NEAR_COLOURS: [string, LandingTheme][] = [
  ['purple', 'blossom'], ['violet', 'blossom'], ['lavender', 'blossom'], ['lilac', 'blossom'],
  ['red', 'desert'], ['brown', 'desert'], ['rust', 'desert'],
  ['yellow', 'sunset'], ['gold', 'sunset'], ['peach', 'sunset'],
  ['black', 'night'], ['navy', 'night'],
  ['teal', 'ocean'], ['turquoise', 'ocean'], ['aqua', 'ocean'],
  ['light mode', 'journal'], ['white', 'journal'], ['cream', 'journal'], ['beige', 'journal'],
];
// Things people ask for that this version can't do. Said out loud instead of dropped.
const UNSUPPORTED: [string[], string][] = [
  [['bigger', 'smaller', 'big', 'huge', 'tiny', 'size', 'larger', 'font size'], 'Text size can’t be changed yet'],
  [['layout', 'move', 'column', 'columns', 'sidebar', 'rearrange', 'grid'], 'Layout changes aren’t possible yet'],
  [['photo', 'image', 'picture', 'video', 'gif', 'wallpaper'], 'Your own photo as the background isn’t possible yet'],
  [['music', 'sound', 'audio', 'song'], 'Music and sound aren’t supported'],
  [['logo'], 'The logo can’t be changed'],
  [['emoji', 'emojis'], 'Emoji decorations aren’t supported'],
  [['confetti', 'sparkles', 'glitter', 'snow'], 'Only the built-in background effects are available'],
];

const LABEL_END = String.raw`(?=\s*(?:,|;|\.(?:\s|$)|!|\n|$|\s+(?:and|but|with|plus|also|then)\s+(?:use|make|set|change|feature|font|theme|background|a|an|the|tagline|subtitle|headline|title|dark|light|some)\b|\s+(?:tagline|subtitle|headline)\b))`;
function labelled(text: string, labels: string): { value: string; span: string } {
  const re = new RegExp(String.raw`\b(?:${labels})\b(?:\s+(?:that|which))?(?:\s+(?:says|say|reads|read|saying|reading|of|to|as|is|be|should\s+say|should\s+read))?\s*[:=]?\s*("[^"]+"?|“[^”]+”?|.+?)${LABEL_END}`, 'i');
  const m = text.match(re);
  return m ? { value: stripQuotes(m[1]!), span: m[0] } : { value: '', span: '' };
}

interface Copy { headline: string; tagline: string; spans: string[]; notes: string[]; clearHeadline: boolean; clearTagline: boolean; clearFeatured: boolean }
// Headline/tagline from "headline that says X", "headline: X", "call it X", or quoted text
// (first quote = headline, second = tagline).
function extractCopy(prompt: string): Copy {
  const notes: string[] = [];
  const clear = (what: string) => new RegExp(String.raw`\b(?:no|remove|clear|drop|delete|without|lose)\s+(?:the\s+)?(?:custom\s+)?(?:${what})\b`, 'i').test(prompt);
  const clearHeadline = clear('headline|title|heading'); const clearTagline = clear('tagline|subtitle|subheading'); const clearFeatured = clear('feature|featured|featuring|featured trip|featured book');
  const h = clearHeadline ? { value: '', span: '' } : labelled(prompt, 'headline|title|heading|call\\s+it|name\\s+it');
  const t = clearTagline ? { value: '', span: '' } : labelled(prompt, 'tagline|tag\\s+line|subtitle|subheading');
  let headline = h.value; let tagline = t.value;
  const spans = [h.span, t.span].filter(Boolean);
  const rest = spans.reduce((acc, sp) => acc.replace(sp, ' '), prompt);
  const quoted = [...rest.matchAll(/["“]([^"”]{2,})(?:["”]|$)/g)].map(m => m[1]!.trim());
  for (const q of [...rest.matchAll(/["“][^"”]{2,}(?:["”]|$)/g)]) spans.push(q[0]);
  if (!headline && !clearHeadline && quoted.length) headline = quoted.shift()!;
  if (!tagline && !clearTagline && quoted.length) tagline = quoted.shift()!;
  if (headline.length > 60) notes.push('Headline shortened to 60 characters (the most that fits)');
  if (tagline.length > 140) notes.push('Tagline shortened to 140 characters');
  return { headline: clip(headline, 60), tagline: clip(tagline, 140), spans, notes, clearHeadline, clearTagline, clearFeatured };
}

// Pick the book whose name or places best match the prompt's words.
export function matchBook(prompt: string, books: BookRef[]): BookRef | null {
  const tokens = words(prompt).filter(w => !STOP.has(w) && w.length > 2);
  if (!tokens.length || !books.length) return null;
  let best: BookRef | null = null; let bestScore = 0;
  for (const book of books) {
    const nameWords = new Set(words(book.name));
    const placeWords = new Set(book.places.flatMap(p => words(`${p.region ?? ''} ${p.location} ${p.country} ${p.place}`)));
    const s = tokens.reduce((n, t) => n + (nameWords.has(t) ? 3 : placeWords.has(t) ? 1 : 0), 0);
    if (s > bestScore) { best = book; bestScore = s; }
  }
  return best;
}

const titleCase = (s: string) => s.replace(/\b\w/g, c => c.toUpperCase());

export function mapPromptToLanding(prompt: string, books: BookRef[], current: LandingStyle = DEFAULT_LANDING): PromptResult {
  const text = prompt.trim().slice(0, 400);
  const raw = text.toLowerCase();
  const tokens = new Set(words(text));
  if (RESET_WORDS.some(w => hasWord(tokens, w, raw)) && text.split(/\s+/).length <= 6) {
    return { style: DEFAULT_LANDING, understood: ['Back to the original look'], skipped: [], ignored: false };
  }
  const understood: string[] = []; const skipped: string[] = []; const kept: string[] = [];
  const next: LandingStyle = { ...current, prompt: text };
  // Headline/tagline wording shouldn't drive the theme ("Rainy days" as a headline is still a headline).
  const copy = extractCopy(text);
  let styleRaw = copy.spans.reduce((acc, sp) => acc.replace(sp.toLowerCase(), ' '), raw);
  skipped.push(...copy.notes);

  // Named fonts first, so "comic sans" doesn't read as the word "sans".
  let font: LandingFont | null = null;
  for (const [name, closest] of FONT_NAMES) {
    if (new RegExp(String.raw`\b${name}\b`).test(styleRaw)) {
      font = closest; styleRaw = styleRaw.replace(new RegExp(String.raw`\b${name}\b`, 'g'), ' ');
      if (name !== 'caveat' && name !== 'dm sans') skipped.push(`${titleCase(name)} isn’t available. Used the closest: ${FONT_LABELS[closest]}`);
      break;
    }
  }
  let styleTokens = new Set(words(styleRaw));

  let theme: LandingTheme | null = score(THEME_WORDS, styleTokens, styleRaw);
  if (!theme) {
    const near = NEAR_COLOURS.find(([c]) => hasWord(styleTokens, c, styleRaw));
    if (near) { theme = near[1]; skipped.push(near[1] === 'journal' ? `${titleCase(near[0])}: used the original light look` : `No ${near[0]} theme yet. Used the closest: ${THEME_LABELS[near[1]]}`); }
  }
  if (theme) { next.theme = theme; next.hero = THEME_HERO[theme]; understood.push(`Theme: ${THEME_LABELS[theme]}`); }
  const hero = score(HERO_WORDS, styleTokens, styleRaw);
  if (hero && (!theme || hero !== THEME_HERO[theme])) { next.hero = hero; understood.push(`Background: ${HERO_LABELS[hero]}`); }
  else if (theme) understood.push(`Background: ${HERO_LABELS[next.hero]}`);
  font ??= score(FONT_WORDS, styleTokens, styleRaw);
  if (font) { next.font = font; understood.push(`Font: ${FONT_LABELS[font]}`); }
  else if (/\b(?:font|typeface|lettering)\b/.test(styleRaw)) skipped.push('Couldn’t tell which font. Try classic, modern or handwritten');

  if (copy.clearHeadline && current.headline) { next.headline = ''; understood.push('Headline: back to your greeting'); }
  else if (copy.headline) { next.headline = copy.headline; understood.push(`Headline: “${copy.headline}”`); }
  else if (current.headline) kept.push(`Kept headline “${current.headline}” (say “no headline” to remove it)`);
  if (copy.clearTagline && current.tagline) { next.tagline = ''; understood.push('Tagline: removed'); }
  else if (copy.tagline) { next.tagline = copy.tagline; understood.push(`Tagline: “${copy.tagline}”`); }
  else if (current.tagline) kept.push(`Kept tagline “${current.tagline}”`);
  if (/\b(?:headline|title|tagline|subtitle)\b/.test(raw) && !copy.headline && !copy.tagline && !copy.clearHeadline && !copy.clearTagline) skipped.push('Couldn’t find the wording. Put it in quotes, like headline "Chasing light"');

  const book = copy.clearFeatured ? null : matchBook(styleRaw, books);
  if (copy.clearFeatured && current.featuredBookId) { next.featuredBookId = ''; understood.push('Featuring: none'); }
  else if (book) { next.featuredBookId = book.id; understood.push(`Featuring: ${book.name}`); }
  else if (!copy.clearFeatured && /\bfeatur/.test(raw) && books.length) skipped.push('Couldn’t tell which trip to feature. Use a word from its name');
  else if (!copy.clearFeatured && /\bfeatur/.test(raw)) skipped.push('No journey books yet to feature');

  styleTokens = new Set(words(styleRaw));
  for (const [list, note] of UNSUPPORTED) if (list.some(w => hasWord(styleTokens, w, styleRaw))) skipped.push(note);

  const changed = understood.length > 0;
  return { style: landingStyleSchema.parse(next), understood: changed ? [...understood, ...kept] : understood, skipped, ignored: !changed && skipped.length === 0 };
}

// ---------------------------------------------------------------------------
// Smart path. Asks /api/landing-from-prompt (server/landing-from-prompt.ts) first. Until a
// key is added there, the server answers "not_configured" (or the route doesn't exist in a
// static build), and we use the keyword mapper. Whatever comes back is validated here again.
// ---------------------------------------------------------------------------
const replySchema = z.object({ style: landingStyleSchema.partial(), understood: z.array(z.string().max(80)).max(6).default([]) });
export async function customizeLanding(prompt: string, books: BookRef[], current: LandingStyle): Promise<PromptResult> {
  try {
    const res = await fetch('/api/landing-from-prompt', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt, books: books.slice(0, 50).map(b => ({ id: b.id, name: b.name })), current }),
    });
    if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
      const reply = replySchema.parse(await res.json());
      const style = landingStyleSchema.parse({ ...current, ...reply.style, prompt });
      if (style.featuredBookId && !books.some(b => b.id === style.featuredBookId)) style.featuredBookId = '';
      return { style, understood: reply.understood, skipped: [], ignored: false };
    }
  } catch { /* offline, no server, or a bad reply: use the on-device mapper */ }
  return mapPromptToLanding(prompt, books, current);
}
