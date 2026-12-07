import { z } from 'zod';
import { memories, type Memory } from './journey';
import { placeSchema, PLACES_KEY } from './places';
import { destinationSchema, type Destination } from './destinations';
import { lookSchema, type Look } from './looks';

export const BOOKS_KEY = 'wanderme.books.v1';
const bookSchema = z.object({
  id: z.string().min(1), name: z.string().trim().min(1).max(80),
  createdAt: z.string().datetime(), places: z.array(placeSchema),
  startingDestination: destinationSchema.optional(),
  // Traveler photo, a small square JPEG data URL made on this device.
  avatar: z.string().startsWith('data:image/').max(120_000).optional(),
  // 'visited' collects past trips; 'planning' is an upcoming trip with optional dates.
  kind: z.enum(['visited', 'planning']).default('visited'),
  travelers: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  // One face per traveler, same order as travelers ('' when that traveler has no photo yet).
  faces: z.array(z.union([z.literal(''), z.string().startsWith('data:image/').max(60_000)])).max(12).default([]),
  // Drawn look per traveler, same order as travelers (null = default look).
  looks: z.array(lookSchema.nullable()).max(12).default([]),
  // True once the traveler has arranged the stops by hand: places[] is then the journey order.
  ordered: z.boolean().optional(),
  tripStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  tripEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  // Set when this plan is shared online with friends: places then sync with the shared copy.
  shared: z.object({
    planId: z.string().uuid(), token: z.string().min(8).max(64), me: z.string().trim().min(1).max(40),
    owner: z.boolean(), members: z.array(z.string().max(40)).max(20).default([]),
  }).optional(),
});
export type BookKind = 'visited' | 'planning';
export interface BookDetails { avatar?: string; faces?: string[]; looks?: (Look | null)[]; kind?: BookKind; travelers?: string[]; tripStart?: string; tripEnd?: string }
// Looks to draw for a book: one per traveler.
export function bookLooks(book: Pick<JourneyBook, 'travelers' | 'looks'>): (Look | null)[] {
  return Array.from({ length: Math.max(book.travelers.length, book.looks.length, 1) }, (_, i) => book.looks[i] ?? null);
}
// Faces to draw for a book: one per traveler, falling back to the single legacy avatar.
export function bookFaces(book: Pick<JourneyBook, 'travelers' | 'faces' | 'avatar'>): string[] {
  const count = Math.max(book.travelers.length, book.faces.length, 1);
  const faces = Array.from({ length: count }, (_, i) => book.faces[i] ?? '');
  if (!faces.some(Boolean) && book.avatar) faces[0] = book.avatar;
  return faces;
}
export function parseTravelers(text: string): string[] {
  return [...new Set(text.split(/[,&\n]| and /i).map(name => name.trim()).filter(Boolean))].slice(0, 12);
}
export type JourneyBook = z.infer<typeof bookSchema>;
export function parseBooks(raw: string | null): JourneyBook[] {
  if (!raw) return [];
  const books = z.array(bookSchema).parse(JSON.parse(raw));
  if (new Set(books.map(book => book.id)).size !== books.length) throw new Error('Duplicate book IDs');
  return books;
}
export function makeBook(name: string, places: Memory[] = [], destination: Destination | null = null, details: BookDetails = {}): JourneyBook {
  const extras = Object.fromEntries(Object.entries(details).filter(([, value]) => value !== '' && value !== undefined && !(Array.isArray(value) && !value.length)));
  return bookSchema.parse({ id: crypto.randomUUID(), name, createdAt: new Date().toISOString(), places, ...(destination ? { startingDestination: destination } : {}), ...extras });
}
export function setBookCrew(books: JourneyBook[], id: string, travelers: string[], looks: (Look | null)[]): JourneyBook[] {
  // Saving a drawn crew also drops any photo faces kept from older versions.
  return books.map(book => {
    if (book.id !== id) return book;
    const { avatar: _old, ...rest } = book;
    return bookSchema.parse({ ...rest, travelers, looks, faces: [] });
  });
}
export function setBookAvatar(books: JourneyBook[], id: string, avatar: string): JourneyBook[] {
  return books.map(book => {
    if (book.id !== id) return book;
    const { avatar: _old, ...rest } = book;
    return bookSchema.parse(avatar ? { ...rest, avatar } : rest);
  });
}
export type SharedInfo = NonNullable<JourneyBook['shared']>;
export function setBookShared(books: JourneyBook[], id: string, shared: SharedInfo | undefined, places?: Memory[]): JourneyBook[] {
  return books.map(book => {
    if (book.id !== id) return book;
    const { shared: _old, ...rest } = book;
    return bookSchema.parse({ ...rest, ...(places ? { places } : {}), ...(shared ? { shared } : {}) });
  });
}
export function renameBook(books: JourneyBook[], id: string, name: string): JourneyBook[] {
  return books.map(book => book.id === id ? bookSchema.parse({ ...book, name }) : book);
}
export function addBookPlace(books: JourneyBook[], id: string, place: Memory): JourneyBook[] {
  if (!books.some(book => book.id === id)) throw new Error('This book no longer exists. Return home to choose another book.');
  return books.map(book => book.id === id ? { ...book, places: [...book.places, placeSchema.parse(place)] } : book);
}
// Edit a memory in place (same id), or remove it. Both throw if the book or the memory is gone.
export function updateBookPlace(books: JourneyBook[], id: string, place: Memory): JourneyBook[] {
  const book = books.find(item => item.id === id);
  if (!book) throw new Error('This book no longer exists. Return home to choose another book.');
  if (!book.places.some(item => item.id === place.id)) throw new Error('This memory no longer exists.');
  return books.map(item => item.id === id ? { ...item, places: item.places.map(old => old.id === place.id ? placeSchema.parse(place) : old) } : item);
}
export function removeBookPlace(books: JourneyBook[], id: string, placeId: string): JourneyBook[] {
  if (!books.some(item => item.id === id)) throw new Error('This book no longer exists. Return home to choose another book.');
  return books.map(item => item.id === id ? { ...item, places: item.places.filter(old => old.id !== placeId) } : item);
}
// Stops in travel order. Once arranged by hand, the saved order is the journey. Otherwise dated stops
// go by date (logging order within a day) and undated ones follow in the order they were logged.
export function inTravelOrder(places: Memory[], ordered = false): Memory[] {
  if (ordered) return [...places];
  return places.map((place, index) => ({ place, index })).sort((a, b) =>
    (a.place.date ? 0 : 1) - (b.place.date ? 0 : 1) || a.place.date.localeCompare(b.place.date) || a.index - b.index).map(({ place }) => place);
}
// Save a hand-made journey order. ids must be exactly the book's places, in their new order.
export function reorderBookPlaces(books: JourneyBook[], id: string, ids: string[]): JourneyBook[] {
  const book = books.find(item => item.id === id);
  if (!book) throw new Error('This book no longer exists. Return home to choose another book.');
  const byId = new Map(book.places.map(place => [place.id, place]));
  const places = ids.map(placeId => byId.get(placeId)).filter((place): place is Memory => !!place);
  // A place added or removed in another tab since: keep it rather than lose it.
  const missing = book.places.filter(place => !ids.includes(place.id));
  return books.map(item => item.id === id ? { ...item, places: [...places, ...missing], ordered: true } : item);
}
// Go back to date order: the places are saved sorted by date and the hand-made flag is dropped.
export function setBookDateOrder(books: JourneyBook[], id: string): JourneyBook[] {
  if (!books.some(item => item.id === id)) throw new Error('This book no longer exists. Return home to choose another book.');
  return books.map(item => { if (item.id !== id) return item; const { ordered: _old, ...rest } = item; return { ...rest, places: inTravelOrder(item.places) }; });
}
// Who went to a place, as names from the book's current travelers. Empty means everyone.
export function placeCrew(place: Pick<Memory, 'who'>, travelers: string[]): string[] {
  const picked = (place.who ?? []).filter(name => travelers.includes(name));
  return picked.length && picked.length < travelers.length ? picked : [];
}
export function readBookLibrary(storage: Pick<Storage, 'getItem' | 'setItem'>): JourneyBook[] {
  const raw = storage.getItem(BOOKS_KEY);
  if (raw !== null) return parseBooks(raw);
  const legacy = storage.getItem(PLACES_KEY);
  const places = legacy ? z.array(placeSchema).parse(JSON.parse(legacy)).filter(place => !memories.some(sample => sample.id === place.id)) : [];
  const books = places.length ? [makeBook('My little world', places)] : [];
  // Record migration even for an empty library; never recreate a deleted legacy book.
  storage.setItem(BOOKS_KEY, JSON.stringify(books));
  return books;
}// Backup file: every book on this device, so a cleared browser (Safari wipes idle sites) isn't the end of them.
export function backupFile(books: JourneyBook[]): string {
  return JSON.stringify({ app: 'wanderme', version: 1, exportedAt: new Date().toISOString(), books }, null, 1);
}
// Restore adds books that aren't here yet and replaces ones with the same id; it never drops what is already here.
export function mergeBackup(current: JourneyBook[], raw: string): { books: JourneyBook[]; added: number; replaced: number } {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error('That file isn’t a WanderMe backup.'); }
  const list = parsed && typeof parsed === 'object' && 'books' in parsed ? (parsed as { books: unknown }).books : null;
  const result = z.array(bookSchema).safeParse(list);
  if (!result.success) throw new Error('That file isn’t a WanderMe backup.');
  const incoming = new Map(result.data.map(book => [book.id, book]));
  const replaced = current.filter(book => incoming.has(book.id)).length;
  const books = [...current.map(book => incoming.get(book.id) ?? book), ...result.data.filter(book => !current.some(old => old.id === book.id))];
  return { books, added: books.length - current.length, replaced };
}
// Rough size of the library in browser storage; most browsers allow about 5 MB per site.
export function librarySize(books: JourneyBook[]): number { return JSON.stringify(books).length * 2; }
export const STORAGE_SOFT_LIMIT = 4 * 1024 * 1024;
