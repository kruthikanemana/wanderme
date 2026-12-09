import { describe, expect, it } from 'vitest';
import { inTravelOrder, makeBook, mergeBackup, backupFile, removeBookPlace, updateBookPlace } from '@/data/books';
import { indexRows, searchGazetteer, type GazetteerRow } from '@/data/gazetteer';
import { projectStops } from '@/lib/share-card';
import type { Memory } from '@/data/journey';

const place = (id: string, date: string, name = id): Memory => ({ id, place: name, country: 'India', region: 'Kerala', location: 'Kerala', coordinates: [10, 76], category: 'Cafe', date, story: '', title: '', photo: '', tag: 'Cafe' } as Memory);

describe('edit and delete a memory (T-003)', () => {
  const book = makeBook('Kerala', [place('a', '2026-03-02'), place('b', '2026-03-04')]);
  it('updates in place, keeping the id and order', () => {
    const [next] = updateBookPlace([book], book.id, { ...place('a', '2026-03-01', 'Fort Kochi'), title: 'Coffee' });
    expect(next!.places.map(p => [p.id, p.place, p.date, p.title])).toEqual([['a', 'Fort Kochi', '2026-03-01', 'Coffee'], ['b', 'b', '2026-03-04', '']]);
  });
  it('removes one memory', () => { expect(removeBookPlace([book], book.id, 'a')[0]!.places.map(p => p.id)).toEqual(['b']); });
  it('refuses a memory that no longer exists', () => { expect(() => updateBookPlace([book], book.id, place('zz', '2026-01-01'))).toThrow(); });
});
describe('travel order (T-004)', () => {
  it('sorts by visit date, keeping logging order within a day', () => {
    expect(inTravelOrder([place('c', '2026-03-05'), place('a', '2026-03-01'), place('b1', '2026-03-03'), place('b2', '2026-03-03')]).map(p => p.id)).toEqual(['a', 'b1', 'b2', 'c']);
  });
});
describe('backup and restore', () => {
  const one = makeBook('One', [place('a', '2026-03-02')]); const two = makeBook('Two');
  it('round-trips and merges without dropping books already here', () => {
    const merged = mergeBackup([two], backupFile([one, { ...two, name: 'Two renamed' }]));
    expect(merged.books.map(b => b.name).sort()).toEqual(['One', 'Two renamed']);
    expect([merged.added, merged.replaced]).toEqual([1, 1]);
  });
  it('rejects other files', () => { expect(() => mergeBackup([], '{"hello":1}')).toThrow('backup'); expect(() => mergeBackup([], 'nope')).toThrow('backup'); });
});
describe('offline search quality (T-010)', () => {
  const rows: GazetteerRow[] = [['Kermanshah', 1, '', 'Iran', 34, 47, 0], ['Kerman', 2, 'Kerman', 'Iran', 30, 57, 50], ['Kerman', 2, 'Kerman', 'Iran', 30, 57, 50], ['Kerala', 1, '', 'India', 10, 76, 0], ['Kerch', 2, 'Crimea', 'Russia', 45, 36, 10]];
  const index = indexRows(rows);
  it('drops duplicates', () => { expect(searchGazetteer(index, 'kerman', 6).filter(p => p.name === 'Kerman')).toHaveLength(1); });
  it('labels disputed areas neutrally', () => { const kerch = searchGazetteer(index, 'kerch', 6)[0]!; expect(kerch.location).toBe('Crimea'); expect(kerch.country).toBe(''); });
});
describe('share card projection', () => {
  it('fits stops inside the box and keeps north up', () => {
    const [goa, manali] = projectStops([[15.5, 73.8], [32.2, 77.2]], { x: 0, y: 0, w: 100, h: 100 });
    expect(manali![1]).toBeLessThan(goa![1]);
    [goa!, manali!].forEach(([x, y]) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(100); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(100); });
  });
});

describe('offline search ranking with the real gazetteer (T-010)', () => {
  it('puts Kerala before Kermanshah and Kochi, India first', async () => {
    const { readFileSync } = await import('node:fs');
    const index = indexRows(JSON.parse(readFileSync('public/gazetteer.json', 'utf8')) as GazetteerRow[]);
    const ker = searchGazetteer(index, 'Ker', 6).map(place => place.name);
    expect(ker.indexOf('Kerala')).toBeLessThan(ker.indexOf('Kermanshah') === -1 ? 99 : ker.indexOf('Kermanshah'));
    expect(ker[0]).toBe('Kerala');
    const kochi = searchGazetteer(index, 'Kochi', 6);
    expect(kochi[0]?.location).toContain('India');
  });
});
