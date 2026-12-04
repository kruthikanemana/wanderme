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
  tripStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  tripEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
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
export function renameBook(books: JourneyBook[], id: string, name: string): JourneyBook[] {
  return books.map(book => book.id === id ? bookSchema.parse({ ...book, name }) : book);
}
export function addBookPlace(books: JourneyBook[], id: string, place: Memory): JourneyBook[] {
  if (!books.some(book => book.id === id)) throw new Error('This book no longer exists. Return home to choose another book.');
  return books.map(book => book.id === id ? { ...book, places: [...book.places, placeSchema.parse(place)] } : book);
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
}