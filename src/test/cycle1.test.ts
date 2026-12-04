import { describe, expect, it } from 'vitest';
import { indexRows, nearestGazetteer, findGazetteerPlace, type GazetteerRow } from '@/data/gazetteer';
import { recommendationHash, readRecommendations, readShareMeta } from '@/data/regions';
import { memories } from '@/data/journey';

const rows: GazetteerRow[] = [['Goa', 1, '', 'India', 15.4, 74.0, 0], ['Vagator', 2, 'Goa', 'India', 15.6, 73.74, 5], ['Kochi', 2, 'Kerala', 'India', 9.97, 76.28, 50], ['Kerala', 1, '', 'India', 10.4, 76.4, 0]];
const index = indexRows(rows);

describe('nearestGazetteer (T-005)', () => {
  it('finds the closest town with its state and country', () => {
    expect(nearestGazetteer(index, 15.6, 73.7)).toMatchObject({ town: 'Vagator', state: 'Goa', country: 'India' });
  });
  it('gives up when nothing is close', () => { expect(nearestGazetteer(index, 0, 0)).toBeNull(); });
});
describe('findGazetteerPlace (T-006)', () => {
  it('finds a state by name inside its country', () => { expect(findGazetteerPlace(index, 'kerala', 'India')?.coordinates).toEqual([10.4, 76.4]); });
});
describe('share meta (T-007)', () => {
  const place = memories[0]!;
  it('carries who shared it and the book name', () => {
    const hash = recommendationHash([place], '', { from: 'Asha', book: 'Kerala Summer' });
    expect(readShareMeta(hash)).toEqual({ from: 'Asha', book: 'Kerala Summer' });
    expect(readRecommendations(hash, '')).toHaveLength(1);
  });
  it('reads old links without meta', () => {
    expect(readShareMeta(recommendationHash([place], ''))).toEqual({});
  });
});
