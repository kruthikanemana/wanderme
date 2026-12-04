import { describe, expect, it } from 'vitest';
import { addBookPlace, BOOKS_KEY, makeBook, parseBooks, readBookLibrary, renameBook } from '@/data/books';
import { memories } from '@/data/journey';
import { PLACES_KEY } from '@/data/places';

const place = { id: 'cafe-1', place: 'Sunrise Cafe', country: 'India', location: 'Goa', region: 'Goa', coordinates: [15.5, 73.9] as [number, number], category: 'Cafe' as const, date: '2026-12-02', title: '', story: 'Good coffee', photo: '', tag: '' };
function storage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
}
describe('Journey book library', () => {
  it('creates unique IDs, names, dates and isolated empty places arrays', () => {
    const first = makeBook('Goa Days'); const second = makeBook('Mountain Days');
    expect(first.id).not.toBe(second.id);
    expect(first.name).toBe('Goa Days');
    expect(Number.isNaN(Date.parse(first.createdAt))).toBe(false);
    expect(first.places).toEqual([]); expect(second.places).toEqual([]);
    expect(first.places).not.toBe(second.places);
  });
  it('saves a place only inside the selected book and persists its category on reload', () => {
    const first = makeBook('Goa Days'); const second = makeBook('Mountain Days');
    const restored = parseBooks(JSON.stringify(addBookPlace([first, second], first.id, place)));
    expect(restored.find(book => book.id === first.id)?.places).toEqual([place]);
    expect(restored.find(book => book.id === second.id)?.places).toEqual([]);
    expect(restored.flatMap(book => book.places).map(item => item.category)).toEqual(['Cafe']);
  });
  it('renames without changing ID, creation date or places', () => {
    const first = makeBook('Goa Days', [place]);
    expect(renameBook([first], first.id, 'Coastal Days')[0]).toEqual({ ...first, name: 'Coastal Days' });
    expect(() => renameBook([first], first.id, '  ')).toThrow();
  });
  it('deletes only the chosen book and refuses subsequent saves to it', () => {
    const first = makeBook('Goa Days', [place]); const second = makeBook('Mountain Days');
    const next = parseBooks(JSON.stringify([first, second].filter(book => book.id !== first.id)));
    expect(next).toEqual([second]);
    expect(() => addBookPlace(next, first.id, place)).toThrow();
  });
  it('migrates legacy user places once without copying sample places or resurrecting deleted books', () => {
    const device = storage(); device.setItem(PLACES_KEY, JSON.stringify([...memories, place]));
    const migrated = readBookLibrary(device);
    expect(migrated).toHaveLength(1); expect(migrated[0]?.places).toEqual([place]);
    expect(readBookLibrary(device)).toEqual(migrated);
    device.setItem(BOOKS_KEY, '[]'); expect(readBookLibrary(device)).toEqual([]);
  });
  it('does not overwrite malformed existing libraries or legacy records', () => {
    const device = storage(); device.setItem(BOOKS_KEY, '{broken');
    expect(() => readBookLibrary(device)).toThrow(); expect(device.getItem(BOOKS_KEY)).toBe('{broken');
    const legacy = storage(); legacy.setItem(PLACES_KEY, '{broken');
    expect(() => readBookLibrary(legacy)).toThrow(); expect(legacy.getItem(BOOKS_KEY)).toBeNull();
  });
});