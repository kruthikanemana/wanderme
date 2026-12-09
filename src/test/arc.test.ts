import { describe, expect, it } from 'vitest';
import { arc } from '@/data/arc';

describe('arc', () => {
  it('starts and ends on the two stops', () => {
    const points = arc([15.3, 74.1], [13.7, 100.5]);
    expect(points[0]![0]).toBeCloseTo(74.1, 4); expect(points[0]![1]).toBeCloseTo(15.3, 4);
    expect(points.at(-1)![0]).toBeCloseTo(100.5, 4); expect(points.at(-1)![1]).toBeCloseTo(13.7, 4);
  });
  it('bows away from the straight line', () => {
    const points = arc([0, 0], [0, 40]);
    expect(Math.abs(points[24]![1])).toBeGreaterThan(0.5);
  });
  it('crosses the date line without wrapping round the world', () => {
    const points = arc([-17.7, 178.4], [21.3, -157.8]);
    for (let i = 1; i < points.length; i++) expect(Math.abs(points[i]![0] - points[i - 1]![0])).toBeLessThan(10);
  });
  it('handles the same stop twice', () => {
    expect(arc([10, 10], [10, 10])).toHaveLength(2);
  });
});
