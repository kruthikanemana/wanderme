import { describe, expect, it } from 'vitest';
import { memories, type Memory } from '@/data/journey';
import { recommendationHash } from '@/data/regions';
import { packShare, picksToPlan, unpackShare } from '@/lib/share-link';

const photo = (n: number) => `data:image/jpeg;base64,${'A'.repeat(n)}`;
const fake = (size: number) => async () => photo(size);
const own = (id: string, image: string): Memory => ({ ...memories[0]!, id, place: `Spot ${id}`, photo: image });

describe('Compressed share links', () => {
  it('round-trips places, book name and sender', async () => {
    const { hash } = await packShare(memories, '', { from: 'Priya', book: 'Kerala monsoon', view: 'route' }, { make: fake(10) });
    expect(hash.startsWith('z=')).toBe(true);
    const read = await unpackShare(`#${hash}`);
    expect(read?.places.map(p => p.id)).toEqual(memories.map(p => p.id));
    expect(read?.meta).toEqual({ from: 'Priya', book: 'Kerala monsoon', view: 'route' });
  });
  it('carries small photos of the user’s own pictures, up to a budget', async () => {
    const places = Array.from({ length: 12 }, (_, i) => own(`p${i}`, photo(50)));
    const packed = await packShare(places, '', {}, { make: fake(6000) });
    expect(packed.withPhotos).toBe(12);
    expect(packed.photos).toBeGreaterThan(3);
    expect(packed.photos).toBeLessThan(12);
    const read = await unpackShare(packed.hash);
    expect(read?.places.filter(p => p.photo.startsWith('data:image/jpeg')).length).toBe(packed.photos);
  });
  it('leaves photos out when asked', async () => {
    const packed = await packShare([own('a', photo(50))], '', {}, { photos: false, make: fake(10) });
    expect((await unpackShare(packed.hash))?.places[0]?.photo).toBe('');
  });
  it('drops photos pointing at other sites', async () => {
    const packed = await packShare([own('a', '//evil.example/pixel.gif')], '', {}, { make: fake(10) });
    expect((await unpackShare(packed.hash))?.places[0]?.photo).toBe('');
  });
  it('still opens older links', async () => {
    const read = await unpackShare(`#${recommendationHash(memories, 'Goa', { from: 'Kru' })}`);
    expect(read?.places.map(p => p.id)).toEqual(['goa']);
    expect(read?.meta.from).toBe('Kru');
  });
  it('returns null without shared places and throws on a broken link', async () => {
    expect(await unpackShare('')).toBeNull();
    await expect(unpackShare('#z=not-really')).rejects.toThrow();
  });
});

describe('Saving a friend’s picks', () => {
  it('gives fresh ids, the trip date and who they came from', () => {
    const plan = picksToPlan(memories, 'Priya', '2027-04-02');
    expect(plan.every(p => p.date === '2027-04-02' && p.tag === 'From Priya')).toBe(true);
    expect(plan.some(p => memories.some(m => m.id === p.id))).toBe(false);
    expect(plan[0]?.story).toBe(memories[0]?.story);
  });
});
