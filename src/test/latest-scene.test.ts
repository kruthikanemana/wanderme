import { describe, expect, it } from 'vitest';
import { latestPlace, latestScene } from '@/components/journey/LatestTripScene';

const p = (over: Record<string, unknown>) => ({ id: String(Math.random()), category: 'Beach', country: 'India', location: 'Goa', region: 'Goa', place: 'Anjuna', coordinates: [15.5, 73.7], date: '2026-01-01', title: '', story: '', photo: '', tag: '', ...over }) as never;

describe('latest trip scene', () => {
  it('picks the most recent place, later entry on a tie', () => {
    const a = p({ place: 'A', date: '2026-03-01' }), b = p({ place: 'B', date: '2026-05-01' }), c = p({ place: 'C', date: '2026-05-01' });
    expect((latestPlace([a, b, c]) as { place: string }).place).toBe('C');
  });
  it('goes under water when a dive was logged in the same region', () => {
    const beach = p({ region: 'Andaman', date: '2026-11-03' }), dive = p({ region: 'Andaman', category: 'Scuba', date: '2026-11-01' });
    expect(latestScene(beach, [beach, dive])).toBe('underwater');
  });
  it('ignores dives in other regions', () => {
    const beach = p({ region: 'Goa' }), dive = p({ region: 'Andaman', story: 'snorkel heaven' });
    expect(latestScene(beach, [beach, dive])).not.toBe('underwater');
  });
});
