import type { Category, Memory } from './journey';
import { findGazetteerPlace, normalize, type GazetteerRow } from './gazetteer';
import { placeSchema } from './places';

// "Tell your trip": a spoken or typed story becomes draft pages for a journey book.
// The server (api/journey-from-voice.ts) and the offline reader below both return this shape,
// and the review screen turns each entry into a normal Memory, the same record Log Place saves.

export { extractedPlaceSchema, extractedTripSchema, datePrecisions, MAX_TRANSCRIPT, voiceCategories, voiceVerdicts, type ExtractedPlace, type ExtractedTrip, type DatePrecision } from './voice-schema';
import { MAX_TRANSCRIPT, type ExtractedPlace, type ExtractedTrip, type DatePrecision } from './voice-schema';
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

// Dates people actually say: "last March", "in March 2024", "2023", "last year", "yesterday", "two weeks ago".
export function resolveSpokenDate(text: string, today = new Date()): { date: string; precision: DatePrecision } | null {
  const t = text.toLowerCase();
  const y = today.getFullYear(); const m = today.getMonth() + 1; const d = today.getDate();
  const shift = (days: number) => { const x = new Date(Date.UTC(y, m - 1, d - days)); return iso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); };
  if (/\byesterday\b/.test(t)) return { date: shift(1), precision: 'day' };
  if (/\btoday\b|\bthis morning\b/.test(t)) return { date: shift(0), precision: 'day' };
  const ago = t.match(/\b(a|one|two|three|four|five|six|\d+)\s+(day|week|month|year)s?\s+ago\b/);
  if (ago) {
    const n = Number(ago[1]) || ({ a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 } as Record<string, number>)[ago[1]!] || 1;
    if (ago[2] === 'day') return { date: shift(n), precision: 'day' };
    if (ago[2] === 'week') return { date: shift(n * 7), precision: 'day' };
    if (ago[2] === 'month') { const x = new Date(Date.UTC(y, m - 1 - n, 1)); return { date: iso(x.getUTCFullYear(), x.getUTCMonth() + 1, 1), precision: 'month' }; }
    return { date: iso(y - n, 1, 1), precision: 'year' };
  }
  if (/\blast week\b/.test(t)) return { date: shift(7), precision: 'day' };
  if (/\blast month\b/.test(t)) { const x = new Date(Date.UTC(y, m - 2, 1)); return { date: iso(x.getUTCFullYear(), x.getUTCMonth() + 1, 1), precision: 'month' }; }
  const monthRe = months.map(name => `${name}|${name.slice(0, 3)}`).join('|');
  // "12 March 2024", "March 12, 2024", "March 2024", "last March", "this March", "in March"
  const dayFirst = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${monthRe})\\b(?:,?\\s+(\\d{4}))?`));
  const monthFirst = t.match(new RegExp(`\\b(last|this|in|on|during)?\\s*(${monthRe})\\b(?:\\s+(\\d{1,2})(?:st|nd|rd|th)?)?(?:,?\\s+(\\d{4}))?`));
  const pickMonth = (word: string) => months.findIndex(name => name === word || name.slice(0, 3) === word) + 1;
  if (dayFirst) {
    const mo = pickMonth(dayFirst[2]!); const day = Number(dayFirst[1]);
    const year = dayFirst[3] ? Number(dayFirst[3]) : (mo > m || (mo === m && day > d) ? y - 1 : y);
    if (day >= 1 && day <= 31) return { date: iso(year, mo, day), precision: 'day' };
  }
  // "may" alone is too often the verb; only trust it with "in/last/this" or a year.
  if (monthFirst && !(monthFirst[2] === 'may' && !monthFirst[1] && !monthFirst[4])) {
    const mo = pickMonth(monthFirst[2]!); const day = monthFirst[3] ? Number(monthFirst[3]) : 0;
    let year = monthFirst[4] ? Number(monthFirst[4]) : y;
    if (!monthFirst[4]) {
      if (monthFirst[1] === 'last') year = mo >= m ? y - 1 : y;
      else if (monthFirst[1] !== 'this' && mo > m) year = y - 1; // a diary is about the past
    }
    if (day >= 1 && day <= 31) return { date: iso(year, mo, day), precision: 'day' };
    return { date: iso(year, mo, 1), precision: 'month' };
  }
  if (/\blast year\b/.test(t)) return { date: iso(y - 1, 1, 1), precision: 'year' };
  const year = t.match(/\b(19[5-9]\d|20\d\d)\b/);
  if (year && Number(year[1]) <= y) return { date: iso(Number(year[1]), 1, 1), precision: 'year' };
  return null;
}

const categoryWords: [Category, RegExp][] = [
  ['Beach', /\b(beach|beaches|sea|ocean|surf|shack|coast)\b/i],
  ['Cafe', /\b(cafe|café|cafes|coffee|bakery|brunch)\b/i],
  ['Food', /\b(food|ate|eat|eating|restaurant|dinner|lunch|street food|seafood|thali|curry|noodles?)\b/i],
  ['Nature', /\b(trek|trekking|hike|hiking|mountains?|waterfalls?|forest|lake|hills?|valley|national park|sunrise)\b/i],
  ['Stay', /\b(stayed|stay|hotel|hostel|homestay|resort|villa|airbnb)\b/i],
];
export function guessCategory(text: string): Category {
  return categoryWords.find(([, re]) => re.test(text))?.[0] ?? 'Hidden Gem';
}

// Words that are also town names somewhere ("May", "Nice", "Reading") but almost never mean a place in a diary.
const notPlaces = new Set(['i', 'we', 'my', 'the', 'a', 'and', 'then', 'there', 'it', 'so', 'may', 'nice', 'reading', 'bath', 'male', 'best', 'good', 'great', 'love', 'home', 'beach', 'march', 'june', 'july', 'august', 'april', 'last', 'this', 'next', 'day', 'one', 'two', 'ok', 'okay', 'also', 'after', 'before', 'little', 'trip', 'hill', 'hills', 'city', 'old', 'new', ...months]);

interface Mention { row: GazetteerRow; start: number; end: number }
interface IndexedRow { row: GazetteerRow; key: string }

// Offline reader: finds gazetteer place names (capitalized, 1 to 3 words) and the nearest spoken date.
// It is deliberately cautious. The hosted model is the real reader; this keeps the feature usable without it.
export function localExtract(transcript: string, index: IndexedRow[], today = new Date()): ExtractedTrip {
  const text = transcript.slice(0, MAX_TRANSCRIPT);
  const byKey = new Map<string, GazetteerRow[]>();
  for (const { row, key } of index) { const list = byKey.get(key); if (list) list.push(row); else byKey.set(key, [row]); }
  const words = [...text.matchAll(/[\p{L}][\p{L}'’.-]*/gu)].map(match => ({ word: match[0].replace(/[.'’-]+$/, ''), start: match.index!, end: match.index! + match[0].length }));
  const mentions: Mention[] = [];
  for (let i = 0; i < words.length; i++) {
    for (let n = 3; n >= 1; n--) {
      const span = words.slice(i, i + n); if (span.length < n) continue;
      if (!/^\p{Lu}/u.test(span[0]!.word)) continue;
      const key = normalize(span.map(w => w.word).join(' '));
      if (n === 1 && notPlaces.has(key)) continue;
      const rows = byKey.get(key); if (!rows) continue;
      // Prefer countries and states, then the biggest town; prefer a country already mentioned.
      const mentioned = new Set(mentions.map(mention => mention.row[3]));
      const best = [...rows].sort((a, b) => Number(mentioned.has(b[3])) - Number(mentioned.has(a[3])) || a[1] - b[1] || b[6] - a[6])[0]!;
      mentions.push({ row: best, start: span[0]!.start, end: span.at(-1)!.end }); i += n - 1; break;
    }
  }
  // A state or country that has a more specific place inside it in the same story isn't its own page.
  const specific = mentions.filter(mention => !mentions.some(other => other !== mention && other.row[1] > mention.row[1]
    && (mention.row[1] === 0 ? other.row[3] === mention.row[0] : normalize(other.row[2]) === normalize(mention.row[0]) && other.row[3] === mention.row[3])));
  const unique = specific.filter((mention, i) => specific.findIndex(other => other.row[0] === mention.row[0] && other.row[3] === mention.row[3]) === i);
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  const tripDate = resolveSpokenDate(text, today);
  const places = unique.map<ExtractedPlace>(mention => {
    const [name, kind, state, country, lat, lng] = mention.row;
    // The sentences that name this place, or the whole story when there is only one place.
    const own = unique.length === 1 ? text.trim() : sentences.filter(s => normalize(s).includes(normalize(name))).join(' ') || text.trim();
    const when = resolveSpokenDate(own, today) ?? tripDate;
    const region = kind === 2 ? state : kind === 1 ? name : '';
    return {
      place: name, region, country, category: guessCategory(own), date: when?.date ?? '', datePrecision: when?.precision ?? 'unknown',
      title: '', story: own.slice(0, 1500), verdict: /\b(must visit|must go|loved|favourite|favorite|best)\b/i.test(own) ? 'Must Visit' : /\b(skip|avoid|overrated|wouldn'?t go)\b/i.test(own) ? 'Skip' : '',
      lat, lng,
    };
  });
  const first = places[0];
  const label = first ? (first.region || first.place) : 'My trip';
  const when = tripDate ? describeDate(tripDate.date, tripDate.precision) : '';
  return { bookName: when ? `${label}, ${when}` : label, places };
}

export function describeDate(date: string, precision: DatePrecision): string {
  if (!date || precision === 'unknown') return '';
  const d = new Date(`${date}T12:00:00Z`);
  const opts: Intl.DateTimeFormatOptions = precision === 'year' ? { year: 'numeric' } : precision === 'month' ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long', year: 'numeric' };
  return new Intl.DateTimeFormat('en', { ...opts, timeZone: 'UTC' }).format(d);
}

// A draft page in the review screen: an extracted place plus where it will sit on the globe.
export interface VoiceDraft extends ExtractedPlace { key: string; include: boolean; coordinates: [number, number] | null; location: string }
export function toDrafts(trip: ExtractedTrip, index: IndexedRow[] | null): VoiceDraft[] {
  return trip.places.map((p, i) => {
    // Our own gazetteer first (known-good coordinates), then the model's estimate.
    const hit = index ? (findGazetteerPlace(index, p.place, p.country) ?? (p.region ? findGazetteerPlace(index, p.region, p.country) : null)) : null;
    const fromModel = p.lat !== null && p.lng !== null && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 && !(p.lat === 0 && p.lng === 0) ? [p.lat, p.lng] as [number, number] : null;
    const coordinates = hit?.name && normalize(hit.name) === normalize(p.place) ? hit.coordinates : fromModel ?? hit?.coordinates ?? null;
    return { ...p, key: `${i}-${p.place}`, include: !!coordinates && !!p.place.trim(), coordinates, location: [p.region, p.country].filter(Boolean).join(', ') };
  });
}
export function draftToMemory(draft: VoiceDraft, today = new Date()): Memory {
  if (!draft.coordinates) throw new Error(`We couldn’t find ${draft.place || 'this place'} on the map. Fix the name or untick it.`);
  const fallback = iso(today.getFullYear(), today.getMonth() + 1, today.getDate());
  const date = /^\d{4}-\d{2}-\d{2}$/.test(draft.date) ? draft.date : fallback;
  return placeSchema.parse({
    id: crypto.randomUUID(), place: draft.place.trim(), country: draft.country.trim(), region: draft.region.trim(), location: draft.location,
    coordinates: draft.coordinates, category: draft.category, date, title: draft.title.trim(), story: draft.story.trim(), photo: '', tag: draft.category,
    ...(draft.verdict ? { verdict: draft.verdict } : {}),
  });
}
