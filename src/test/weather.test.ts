import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWeather, weatherIcon, weatherKey, weatherKind, weatherWords } from '@/lib/weather';

afterEach(() => vi.restoreAllMocks());

describe('weather', () => {
  it('reads WMO codes', () => {
    expect(weatherKind(0)).toBe('clear'); expect(weatherKind(2)).toBe('partly'); expect(weatherKind(45)).toBe('fog');
    expect(weatherKind(63)).toBe('rain'); expect(weatherKind(81)).toBe('rain'); expect(weatherKind(73)).toBe('snow'); expect(weatherKind(96)).toBe('storm');
  });
  it('picks a night icon after dark', () => {
    expect(weatherIcon({ temp: 20, code: 0, cloud: 0, day: false })).toBe('🌙');
    expect(weatherWords({ temp: 28.6, code: 0, cloud: 0, day: true })).toBe('Clear, 29°C now');
  });
  it('fetches all places in one request and caches them', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([
      { current: { temperature_2m: 29, weather_code: 1, cloud_cover: 20, is_day: 1 } },
      { current: { temperature_2m: 31, weather_code: 61, cloud_cover: 90, is_day: 1 } },
    ])));
    const points: [number, number][] = [[15.6, 73.73], [13.75, 100.5]];
    const first = await fetchWeather(points);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(String(spy.mock.calls[0]![0])).toContain('latitude=15.60,13.75');
    expect(first[weatherKey(points[1]!)]!.code).toBe(61);
    await fetchWeather(points);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
