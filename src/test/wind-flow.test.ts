import { describe, expect, it } from 'vitest';
import { facing, windAt } from '@/components/journey/wind-flow';

describe('decorative wind field', () => {
  it('blows east-to-west near the equator and west-to-east at mid latitudes', () => {
    const avg = (lat: number) => Array.from({ length: 36 }, (_, i) => windAt(i * 10 - 180, lat)[0]).reduce((a, b) => a + b, 0) / 36;
    expect(avg(0)).toBeLessThan(0);
    expect(avg(55)).toBeGreaterThan(0);
  });
  it('stays finite and calm enough everywhere, poles included', () => {
    for (let lat = -88; lat <= 88; lat += 8) for (let lng = -180; lng <= 180; lng += 20) {
      const [u, v] = windAt(lng, lat, 37);
      expect(Number.isFinite(u) && Number.isFinite(v)).toBe(true);
      expect(Math.hypot(u, v)).toBeLessThan(4);
    }
  });
  it('only draws on the side of the globe facing you', () => {
    expect(facing(85, 20, 85, 20)).toBe(true);
    expect(facing(-95, -20, 85, 20)).toBe(false);
  });
});
