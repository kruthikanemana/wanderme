import type { Feature, Polygon } from 'geojson';

const RAD = Math.PI / 180;
// Approximate subsolar point (good to well under a degree, plenty for a globe overlay).
export function subsolarPoint(date: Date): { lat: number; lng: number } {
  const day = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86_400_000;
  const gamma = 2 * Math.PI / 365 * day;
  const declination = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma)
    + 0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const equationOfTime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
  const minutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  const lng = -((minutes + equationOfTime) / 4 - 180);
  return { lat: declination / RAD, lng: ((lng + 540) % 360) - 180 };
}
// The night side of the Earth as a polygon, bounded by the terminator line.
export function nightPolygon(date: Date, step = 2): Feature<Polygon> {
  const sun = subsolarPoint(date);
  const dec = (Math.abs(sun.lat) < 0.01 ? 0.01 : sun.lat) * RAD;
  const ring: [number, number][] = [];
  for (let lng = -180; lng <= 180; lng += step) {
    const lat = Math.atan(-Math.cos((lng - sun.lng) * RAD) / Math.tan(dec)) / RAD;
    ring.push([lng, lat]);
  }
  // Night covers the pole opposite the sun's hemisphere.
  const pole = sun.lat > 0 ? -90 : 90;
  ring.push([180, pole], [-180, pole], ring[0]!);
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}
export const seasons = ['Winter', 'Spring', 'Summer', 'Autumn', 'Wet season', 'Dry season'] as const;
export type Season = typeof seasons[number];
// Rough season for a latitude in a month (1–12). Tropics use the wet/dry split instead of four seasons.
// Monsoon Asia and West Africa follow the northern pattern (wet May–October), which suits this app's audience.
export function seasonAt(lat: number, month: number): Season {
  if (Math.abs(lat) < 23.5) {
    const northernWet = month >= 5 && month <= 10;
    return (lat >= 0 ? northernWet : !northernWet) ? 'Wet season' : 'Dry season';
  }
  const north = ['Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer', 'Summer', 'Summer', 'Autumn', 'Autumn', 'Autumn', 'Winter'] as const;
  const index = lat >= 0 ? month - 1 : (month + 5) % 12;
  return north[index]!;
}
