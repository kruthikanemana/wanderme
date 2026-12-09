import { describe, expect, it } from 'vitest';
import { inTravelOrder, makeBook, parseBooks, placeCrew, reorderBookPlaces, setBookDateOrder } from '@/data/books';
import { customCategories, formatDate, normalizeCategory, type Memory } from '@/data/journey';
import { placeSchema } from '@/data/places';
import { packShare, unpackShare } from '@/lib/share-link';

const base = { country: 'India', location: 'Goa', region: 'Goa', coordinates: [15.5, 73.9] as [number, number], title: '', story: '', photo: '', tag: '' };
const stop = (id: string, date: string, extra: Partial<Memory> = {}): Memory => ({ ...base, id, place: id, category: 'Beach', date, ...extra });

describe('Journey editing', () => {
  it('opens books saved before this change unchanged', () => {
    const old = JSON.stringify([{ id: 'b1', name: 'Goa', createdAt: new Date().toISOString(), places: [{ ...stop('a', '2025-01-02') }] }]);
    const [book] = parseBooks(old);
    expect(book!.ordered).toBeUndefined();
    expect(book!.places[0]).toEqual(stop('a', '2025-01-02'));
    expect(book!.places[0]!.who).toBeUndefined();
  });
  it('accepts places without a date, and old places missing the field', () => {
    expect(placeSchema.parse(stop('a', '')).date).toBe('');
    const { date: _d, ...noDate } = stop('a', '');
    expect(placeSchema.parse(noDate).date).toBe('');
    expect(placeSchema.safeParse(stop('a', '2025-02-30')).success).toBe(false);
    expect(formatDate('')).toBe('');
  });
  it('orders by date with undated stops after, until arranged by hand', () => {
    const places = [stop('c', '2025-03-01'), stop('x', ''), stop('a', '2025-01-01'), stop('y', '')];
    expect(inTravelOrder(places).map(p => p.id)).toEqual(['a', 'c', 'x', 'y']);
    expect(inTravelOrder(places, true).map(p => p.id)).toEqual(['c', 'x', 'a', 'y']);
  });
  it('saves a hand-made order, keeps places it was not told about, and can go back to dates', () => {
    const book = makeBook('Goa', [stop('a', '2025-01-01'), stop('b', '2025-01-02'), stop('c', '')]);
    const arranged = parseBooks(JSON.stringify(reorderBookPlaces([book], book.id, ['c', 'a'])))[0]!;
    expect(arranged.ordered).toBe(true);
    expect(arranged.places.map(p => p.id)).toEqual(['c', 'a', 'b']);
    const back = setBookDateOrder([arranged], book.id)[0]!;
    expect(back.ordered).toBeUndefined();
    expect(back.places.map(p => p.id)).toEqual(['a', 'b', 'c']);
  });
  it('treats missing or full crews as everyone and ignores names no longer in the book', () => {
    const travelers = ['Kru', 'Loki', 'Tiwari', 'Sakshi'];
    expect(placeCrew(stop('a', ''), travelers)).toEqual([]);
    expect(placeCrew(stop('a', '', { who: ['Kru', 'Loki'] }), travelers)).toEqual(['Kru', 'Loki']);
    expect(placeCrew(stop('a', '', { who: travelers }), travelers)).toEqual([]);
    expect(placeCrew(stop('a', '', { who: ['Gone'] }), travelers)).toEqual([]);
    expect(placeSchema.parse(stop('a', '', { who: ['Kru'] })).who).toEqual(['Kru']);
  });
  it('tidies custom categories and reuses existing ones by case', () => {
    expect(normalizeCategory('  surfing  ')).toBe('Surfing');
    expect(normalizeCategory('beach')).toBe('Beach');
    expect(normalizeCategory('live MUSIC', ['Live music'])).toBe('Live music');
    expect(customCategories([stop('a', '', { category: 'Surfing' }), stop('b', ''), stop('c', '', { category: 'surfing' })])).toEqual(['Surfing']);
  });
  it('share links keep the hand-made order and leave who went out', async () => {
    const places = [stop('b', '2025-02-01', { who: ['Kru'] }), stop('a', '2025-01-01', { category: 'Surfing' })];
    const packed = await packShare(places, '', { ordered: true }, { photos: false });
    const opened = await unpackShare(`#${packed.hash}`);
    expect(opened!.meta.ordered).toBe(true);
    expect(opened!.places.map(p => p.id)).toEqual(['b', 'a']);
    expect(opened!.places[0]!.who).toBeUndefined();
    expect(opened!.places[1]!.category).toBe('Surfing');
    expect(inTravelOrder(opened!.places, opened!.meta.ordered).map(p => p.id)).toEqual(['b', 'a']);
  });
});
