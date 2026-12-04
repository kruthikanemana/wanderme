import type { PlaceDraft } from './places';

// Offline place search used when the online search service can't be reached.
// Rows: [name, kind (0 country, 1 state, 2 city/town), state, country, lat, lng, rank].
export type GazetteerRow = [string, 0 | 1 | 2, string, string, number, number, number];
const GAZETTEER_URL = `${import.meta.env.BASE_URL}gazetteer.json`;
let loading: Promise<IndexedRow[]> | null = null;
interface IndexedRow { row: GazetteerRow; key: string }

export function normalize(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
export function indexRows(rows: GazetteerRow[]): IndexedRow[] {
  return rows.map(row => ({ row, key: normalize(row[0]) }));
}
export function loadGazetteer(): Promise<IndexedRow[]> {
  loading ??= fetch(GAZETTEER_URL).then(response => {
    if (!response.ok) throw new Error('Offline search data unavailable');
    return response.json() as Promise<GazetteerRow[]>;
  }).then(indexRows).catch(error => { loading = null; throw error; });
  return loading;
}
const kindName = ['country', 'region', 'city'] as const;
// Narrowing: only rows inside this country (and state), at a finer level than the scope.
export interface SearchScope { country?: string; state?: string; city?: string }
function inScope(row: GazetteerRow, scope: SearchScope): boolean {
  if (scope.country && normalize(row[3]) !== normalize(scope.country)) return false;
  if (scope.state && (row[1] !== 2 || normalize(row[2]) !== normalize(scope.state))) return false;
  if (scope.country && !scope.state && row[1] === 0) return false;
  return true;
}
function toDraft([name, kind, state, country, lat, lng]: GazetteerRow): PlaceDraft {
  return {
    name, country, location: [...new Set([state, country].filter(part => part && part !== name))].join(', '),
    region: kind === 2 ? state || name : kind === 1 ? name : name,
    coordinates: [lat, lng], category: 'Hidden Gem', zoom: kind === 0 ? 4 : kind === 1 ? 7 : 12, destinationKind: kindName[kind],
  };
}
// With nothing typed yet: the states of a country, or the biggest towns of a state.
export function suggestGazetteer(index: IndexedRow[], scope: SearchScope, limit = 8): PlaceDraft[] {
  if (!scope.country || scope.city) return [];
  const inside = index.filter(({ row }) => inScope(row, scope));
  if (scope.state) return inside.filter(({ row }) => row[1] === 2)
    .sort((a, b) => b.row[6] - a.row[6] || a.key.localeCompare(b.key)).slice(0, limit).map(({ row }) => toDraft(row));
  // States carry no rank of their own, so order them by how big their towns are (Bangkok, Phuket before Amnat Charoen).
  const weight = new Map<string, number>();
  inside.forEach(({ row }) => { if (row[1] === 2) weight.set(row[2], (weight.get(row[2]) ?? 0) + row[6]); });
  return inside.filter(({ row }) => row[1] === 1)
    .sort((a, b) => (weight.get(b.row[0]) ?? 0) - (weight.get(a.row[0]) ?? 0) || b.row[6] - a.row[6] || a.key.localeCompare(b.key)).slice(0, limit).map(({ row }) => toDraft(row));
}
export function searchGazetteer(index: IndexedRow[], query: string, limit = 6, scope: SearchScope = {}): PlaceDraft[] {
  // "manali himachal" matches the name on the first word and the state or country on the rest.
  const [head = '', ...rest] = normalize(query).split(' ');
  if (head.length < 2) return [];
  const tail = rest.join(' ');
  const scored: { row: GazetteerRow; score: number }[] = [];
  for (const { row, key } of index) {
    if (!inScope(row, scope)) continue;
    let score: number;
    const full = tail ? `${head} ${tail}` : head;
    if (key === full) score = 0;
    else if (key.startsWith(full)) score = 1;
    else if (tail && key.startsWith(head) && normalize(`${row[2]} ${row[3]}`).includes(tail)) score = 1.5;
    else if (!tail && key.split(' ').some(word => word.startsWith(head))) score = 2;
    else continue;
    scored.push({ row, score: score + (row[1] === 2 ? 0.1 : 0) - Math.log10(row[6] + 1) / 100 });
  }
  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, limit).map(({ row }) => toDraft(row));
}
// Nearest town to a GPS fix, so "Log Here Now" can prefill the state and country without a reverse-geocoding service.
export function nearestGazetteer(index: IndexedRow[], lat: number, lng: number, maxKm = 60): { town: string; state: string; country: string; km: number } | null {
  const rad = Math.PI / 180;
  let best: GazetteerRow | null = null; let bestKm = Infinity;
  for (const { row } of index) {
    if (row[1] !== 2) continue;
    const dLat = (row[4] - lat) * rad; const dLng = (row[5] - lng) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat * rad) * Math.cos(row[4] * rad) * Math.sin(dLng / 2) ** 2;
    const km = 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
    if (km < bestKm) { bestKm = km; best = row; }
  }
  if (!best || bestKm > maxKm) return null;
  return { town: best[0], state: best[2], country: best[3], km: bestKm };
}
// A state or city by name, for flying to a region offline (optionally inside a country).
export function findGazetteerPlace(index: IndexedRow[], name: string, country = ''): PlaceDraft | null {
  const key = normalize(name); const inCountry = normalize(country);
  const hits = index.filter(({ row, key: k }) => k === key && row[1] !== 0 && (!inCountry || normalize(row[3]) === inCountry));
  hits.sort((a, b) => a.row[1] - b.row[1] || b.row[6] - a.row[6]);
  return hits[0] ? toDraft(hits[0].row) : null;
}
