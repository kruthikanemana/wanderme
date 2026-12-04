import { describe, expect, it } from 'vitest';
import { memories } from '@/data/journey';
import { recommendationHash, readRecommendations } from '@/data/regions';
import { makeBook, parseBooks, setBookAvatar } from '@/data/books';

describe('Share links', () => {
  it('carries every place when sharing the whole map', () => {
    const hash = recommendationHash(memories, '');
    const shared = readRecommendations(`#${hash}`, '');
    expect(shared?.map(p => p.id)).toEqual(memories.map(p => p.id));
    expect(shared?.every(p => p.photo === '')).toBe(true);
  });
  it('carries only the chosen region when sharing a region', () => {
    const shared = readRecommendations(`#${recommendationHash(memories, 'Goa')}`, '');
    expect(shared?.map(p => p.id)).toEqual(['goa']);
  });
  it('refuses to share an empty map', () => {
    expect(() => recommendationHash([], '')).toThrow('Add a place before sharing your map.');
  });
  it('returns null when the link has no shared places', () => {
    expect(readRecommendations('', '')).toBeNull();
  });
});

describe('Traveler photo', () => {
  const avatar = 'data:image/jpeg;base64,AAAA';
  it('is stored on the book and survives a round trip', () => {
    const book = makeBook('Goa Days', [], null, { avatar });
    expect(parseBooks(JSON.stringify([book]))[0]?.avatar).toBe(avatar);
  });
  it('can be set and removed on an existing book', () => {
    const book = makeBook('Goa Days');
    const withPhoto = setBookAvatar([book], book.id, avatar);
    expect(withPhoto[0]?.avatar).toBe(avatar);
    expect(setBookAvatar(withPhoto, book.id, '')[0]?.avatar).toBeUndefined();
  });
  it('rejects anything that is not an image data URL', () => {
    expect(() => makeBook('Goa Days', [], null, { avatar: 'https://example.com/me.jpg' })).toThrow();
  });
});

import { nightPolygon, seasonAt, subsolarPoint } from '@/data/sky';
describe('Day, night and seasons', () => {
  it('puts the sun over the Tropic of Capricorn at the December solstice', () => {
    const sun = subsolarPoint(new Date('2026-12-21T12:00:00Z'));
    expect(sun.lat).toBeCloseTo(-23.4, 0);
    expect(Math.abs(sun.lng)).toBeLessThan(3);
  });
  it('covers the north pole with night in December', () => {
    const ring = nightPolygon(new Date('2026-12-21T12:00:00Z')).geometry.coordinates[0]!;
    expect(ring.some(([, lat]) => lat === 90)).toBe(true);
  });
  it('gives opposite seasons in the two hemispheres', () => {
    expect(seasonAt(48, 12)).toBe('Winter');
    expect(seasonAt(-34, 12)).toBe('Summer');
    expect(seasonAt(15, 7)).toBe('Wet season');
    expect(seasonAt(15, 12)).toBe('Dry season');
  });
});

import { bookLooks, setBookCrew } from '@/data/books';
import { defaultLook, lookFromPixels, skinTones, hairColors } from '@/data/looks';
describe('Crew looks', () => {
  const curly = { ...defaultLook, hairStyle: 'curly' as const };
  it('gives one look per traveler', () => {
    const book = makeBook('NYE', [], null, { travelers: ['Kru', 'Arjun', 'Meera'], looks: [curly, null, curly] });
    expect(bookLooks(book)).toEqual([curly, null, curly]);
  });
  it('saves names and looks together and drops old photo faces', () => {
    const book = makeBook('NYE', [], null, { faces: ['data:image/jpeg;base64,AAAA'] });
    const [saved] = setBookCrew([book], book.id, ['Kru', 'Arjun'], [null, curly]);
    expect(saved?.travelers).toEqual(['Kru', 'Arjun']);
    expect(saved?.looks[1]?.hairStyle).toBe('curly');
    expect(saved?.faces).toEqual([]);
  });
  it('reads skin and hair colour from a framed face', () => {
    const size = 20; const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4; const hair = y < 4;
      data.set(hair ? [30, 22, 18, 255] : [200, 150, 120, 255], i);
    }
    const look = lookFromPixels(data, size);
    expect(look.hair).toBe(hairColors[0]);
    expect(skinTones).toContain(look.skin);
    expect(look.skin).not.toBe(skinTones[0]);
  });
});
