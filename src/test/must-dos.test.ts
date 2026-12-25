import { describe, expect, it } from 'vitest';
import { curatedMustDos, mergeMustDos, mustDoToPlace, type MustDo } from '@/data/must-dos';
import { districtTitles, mergeDistrictListings, parseListings, plainText, shortLine } from '@/lib/wikivoyage';
import { placeSchema } from '@/data/places';
import { makeBook } from '@/data/books';

describe('curated must-dos', () => {
  it('finds a destination by name, alias and country', () => {
    expect(curatedMustDos({ name: 'Thailand', country: 'Thailand' }).map(m => m.name)).toContain('Surf lessons at Kata Beach');
    expect(curatedMustDos({ name: 'Pondicherry', country: 'India' })[0]?.region).toBe('Puducherry');
    // A Thai town we have not listed falls back to the Thailand list.
    expect(curatedMustDos({ name: 'Pai', country: 'Thailand' }).length).toBeGreaterThan(3);
    // An Indian town we have not listed does not get a random state's list.
    expect(curatedMustDos({ name: 'Nagpur', country: 'India' })).toEqual([]);
    expect(curatedMustDos(null)).toEqual([]);
  });
  it('makes no world-beating claims', () => {
    const all = ['Thailand', 'Goa', 'Bali', 'Kerala', 'Sri Lanka', 'Maldives', 'Phuket', 'Bangkok'].flatMap(name => curatedMustDos({ name, country: '' }));
    expect(all.length).toBeGreaterThan(30);
    for (const item of all) expect(item.why).not.toMatch(/\bbest\b|in the world|world-class|number one/i);
  });
  it('turns a must-do into a valid stop with its own category', () => {
    const surf = curatedMustDos({ name: 'Phuket', country: 'Thailand' }).find(m => m.tag === 'Surfing')!;
    const place = mustDoToPlace(surf);
    expect(placeSchema.parse(place)).toMatchObject({ place: surf.name, category: 'Surfing', region: 'Phuket', country: 'Thailand', story: surf.why, date: '' });
    const book = makeBook('Thai trip', [place], null, { kind: 'planning' });
    expect(book.places).toHaveLength(1);
  });
});

const page = `Intro
==Understand==
{{see | name=Not this one | lat=1 | long=2 | content=Wrong section.}}
==See==
* {{see
| name=[[Big Buddha]] | alt= | url=
| lat=7.8276 | long=98.3128
| content=A huge '''white''' statue on a hill{{km|5}}. Great views over [[Chalong|Chalong Bay]]. More text.
}}
* {{see | name=No coordinates | lat= | long= | content=Skipped.}}
===Temples===
* {{listing | type=see | name=Wat Chalong | lat=7.8466 | long=98.3369 | content=}}
==Do==
* {{do | name=Kata surf school | lat=7.82 | long=98.29 | content=Board rental and lessons.<ref>x</ref>}}
* {{eat | name=Food stall | lat=7.8 | long=98.3 | content=Not a see or do.}}
==Eat==
* {{see | name=Too late | lat=1 | long=1}}`;

describe('Wikivoyage listings', () => {
  it('reads only See and Do listings that have coordinates', () => {
    const items = parseListings(page, { name: 'Phuket', country: 'Thailand' }, 'Phuket');
    expect(items.map(i => i.name)).toEqual(['Big Buddha', 'Kata surf school', 'Wat Chalong']);
    expect(items[0]).toMatchObject({ coordinates: [7.8276, 98.3128], source: 'wikivoyage', why: 'A huge white statue on a hill.' });
    expect(items[1]!.why).toBe('Board rental and lessons.');
    expect(items[2]!.why).toMatch(/Wikivoyage/);
  });
  it('cleans markup and shortens long lines', () => {
    expect(plainText("[[a|b]] '''c''' {{x|{{y}}}}d")).toBe('b c d');
    expect(shortLine('word '.repeat(60)).length).toBeLessThanOrEqual(141);
  });
  it('puts our picks first and skips Wikivoyage duplicates', () => {
    const ours = curatedMustDos({ name: 'Phuket', country: 'Thailand' });
    const wiki: MustDo[] = parseListings(page, { name: 'Phuket', country: 'Thailand' }, 'Phuket');
    const merged = mergeMustDos(ours, wiki, 20);
    expect(merged.slice(0, ours.length)).toEqual(ours);
    expect(merged.filter(m => m.name.includes('Big Buddha'))).toHaveLength(1);
    expect(merged.some(m => m.name === 'Wat Chalong')).toBe(true);
  });
});

describe('must-do categories (T-077)', () => {
  it('files famous sights as Culture, not Hidden Gem', () => {
    const basilica = curatedMustDos({ name: 'Goa', country: 'India' }).find(item => item.name.startsWith('Basilica of Bom Jesus'));
    expect(basilica).toBeTruthy();
    expect(mustDoToPlace(basilica!, '2026-03-01').category).toBe('Culture');
  });
});

describe('Wikivoyage huge-city pages (T-083)', () => {
  const kyoto = `==Districts==
{{Regionlist
| region1name=[[Kyoto/Higashiyama|Higashiyama]]
| region2name=[[Kyoto/North|North]]
| region3name=[[Kyoto/Higashiyama|again]]
}}
See also [[Osaka]] and [[Nara/Park]].
==See==
{{seeDistricts}}
* {{listing | type=see | name=Funaoka Onsen | lat=35.04 | long=135.74 | content=A public bath.}}`;
  const higashiyama = `==See==
* {{see | name=Kiyomizu-dera | lat=34.9949 | long=135.785 | wikidata=Q497519 | content=A wooden temple on stilts.}}
* {{see | name=Small shrine | lat=34.99 | long=135.78 | content=Quiet.}}`;
  const north = `==See==
* {{see | name=Kinkaku-ji | lat=35.0394 | long=135.7292 | wikidata=Q201225 | content=The Golden Pavilion.}}
* {{do | name=Funaoka Onsen | lat=35.04 | long=135.74 | content=Same bath, listed again.}}`;

  it('finds the district pages only on a seeDistricts page', () => {
    expect(districtTitles(kyoto, 'Kyoto')).toEqual(['Kyoto/Higashiyama', 'Kyoto/North']);
    expect(districtTitles(higashiyama, 'Kyoto')).toEqual([]);
  });
  it('ranks district sights the city page names above other ties', () => {
    const dest = { name: 'Kyoto', country: 'Japan' };
    const early = `==See==
* {{see | name=Toy museum | lat=35.03 | long=135.73 | wikidata=Q1 | content=Old toys.}}
* {{see | name=Kinkaku-ji (Golden Pavilion) | lat=35.0394 | long=135.7292 | wikidata=Q201225 | content=The Golden Pavilion.}}
* {{see | name=金閣寺 | alt=Rokuon-ji | lat=35.04 | long=135.73 | wikidata=Q2 | content=Same idea, by its alt name.}}`;
    const items = mergeDistrictListings([early], dest, 'Kyoto', [], "Kyoto's best-known sight is [[Kinkaku-ji]], the Golden Pavilion, also called [[Rokuon-ji]].");
    expect(items.map(i => i.name)).toEqual(['Kinkaku-ji (Golden Pavilion)', '金閣寺', 'Toy museum']);
  });
  it('puts well-known district sights ahead of the main page leftovers', () => {
    const dest = { name: 'Kyoto', country: 'Japan' };
    const base = parseListings(kyoto, dest, 'Kyoto');
    const items = mergeDistrictListings([higashiyama, north], dest, 'Kyoto', base);
    expect(items.map(i => i.name)).toEqual(['Kiyomizu-dera', 'Kinkaku-ji', 'Small shrine', 'Funaoka Onsen']);
  });
});
