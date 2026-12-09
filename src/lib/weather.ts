// Live weather for the places on the globe, from Open-Meteo (free, no key, CORS-enabled).
// One request covers every place; results are kept for 15 minutes so moving around the globe
// doesn't refetch. Open-Meteo's free API is for non-commercial use: a paid plan or another
// source is needed before WanderMe charges for anything.
export interface PlaceWeather { temp: number; code: number; cloud: number; day: boolean }
export type WeatherKind = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

export const weatherKey = (coordinates: [number, number]) => `${coordinates[0].toFixed(2)},${coordinates[1].toFixed(2)}`;

export function weatherKind(code: number): WeatherKind {
  if (code === 0) return 'clear';
  if (code <= 2) return 'partly';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}
const icons: Record<WeatherKind, [string, string]> = {
  clear: ['☀️', '🌙'], partly: ['🌤️', '☁️'], cloudy: ['☁️', '☁️'], fog: ['🌫️', '🌫️'], drizzle: ['🌦️', '🌧️'], rain: ['🌧️', '🌧️'], snow: ['❄️', '❄️'], storm: ['⛈️', '⛈️'],
};
const words: Record<WeatherKind, string> = { clear: 'Clear', partly: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Foggy', drizzle: 'Drizzle', rain: 'Rain', snow: 'Snow', storm: 'Thunderstorm' };
export const weatherIcon = (w: PlaceWeather) => icons[weatherKind(w.code)][w.day ? 0 : 1];
export const weatherWords = (w: PlaceWeather) => `${words[weatherKind(w.code)]}, ${Math.round(w.temp)}°C now`;

const cache = new Map<string, { at: number; value: PlaceWeather }>();
const FRESH = 15 * 60_000;

export async function fetchWeather(points: [number, number][], signal?: AbortSignal): Promise<Record<string, PlaceWeather>> {
  const keys = [...new Set(points.map(weatherKey))];
  const now = Date.now();
  const missing = keys.filter(key => { const hit = cache.get(key); return !hit || now - hit.at > FRESH; }).slice(0, 100);
  if (missing.length) {
    const lat = missing.map(key => key.split(',')[0]).join(','); const lng = missing.map(key => key.split(',')[1]).join(',');
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,cloud_cover,is_day&timezone=auto`, signal ? { signal } : {});
    if (!response.ok) throw new Error('weather unavailable');
    const data = await response.json() as unknown;
    const rows = (Array.isArray(data) ? data : [data]) as { current?: { temperature_2m: number; weather_code: number; cloud_cover: number; is_day: number } }[];
    rows.forEach((row, index) => {
      const c = row.current; if (!c || !missing[index]) return;
      cache.set(missing[index]!, { at: now, value: { temp: c.temperature_2m, code: c.weather_code, cloud: c.cloud_cover, day: c.is_day === 1 } });
    });
  }
  return Object.fromEntries(keys.flatMap(key => { const hit = cache.get(key); return hit ? [[key, hit.value]] : []; }));
}
