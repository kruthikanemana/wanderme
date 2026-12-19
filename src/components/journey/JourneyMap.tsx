import { useEffect, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { GeoJSONSource, Map, Marker, setWorkerUrl, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import type { FeatureCollection } from 'geojson';
// Served from public/ so it is fetched at runtime rather than bundled into JS.
const WORLD_URL = `${import.meta.env.BASE_URL}countries.geojson`;
import type { Memory } from '@/data/journey';
import type { MapFocus, PlaceDraft } from '@/data/places';
import { groupPlaces } from '@/data/globe';
import { nightPolygon, seasonAt } from '@/data/sky';
import { arc } from '@/data/arc';
import { weatherIcon, weatherKey, weatherKind, weatherWords, type PlaceWeather } from '@/lib/weather';
import { Button } from '@/components/ui/button';
import { travelerGroupSvg, travelerSvg } from './Traveler';
import type { Look } from '@/data/looks';
import { CategoryIcon } from './CategoryIcon';
import { vectorLook, type GlobeLook } from '@/lib/globe-look';
import { paintedStyle, PAINTED_SKY } from './painted-style';
import { startWindFlow } from './wind-flow';
type ImageryLook = 'night' | 'satellite';
type DarkLook = ImageryLook | 'wind';
interface Props {
  places: Memory[]; active: Memory | null; focus: MapFocus | null; draft: PlaceDraft | null;
  country: string; region: string; dropMode: boolean; looks?: (Look | null)[];
  look?: GlobeLook; daylight?: boolean; weather?: Record<string, PlaceWeather> | null; seasonMonth?: number | null;
  onDrop: (draft: PlaceDraft) => void; onMemory: (memory: Memory) => void; onReady: (map: Map) => void;
  onDraftCountry: (country: string) => void; onCountry: (country: string) => void; onRegion: (region: string, country: string) => void;
}
function mapColor(token: string): string {
  const canvas = document.createElement('canvas'); canvas.width = 1; canvas.height = 1;
  const context = canvas.getContext('2d');
  if (!context) return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  context.fillRect(0, 0, 1, 1);
  const data = context.getImageData(0, 0, 1, 1).data;
  return `rgb(${data[0]}, ${data[1]}, ${data[2]})`;
}
const TILE_STYLE_URL = import.meta.env['VITE_MAP_STYLE_URL'] || 'https://tiles.openfreemap.org/styles/liberty';
const OFFLINE_BASEMAP = import.meta.env['VITE_OFFLINE_BASEMAP'] === '1';
// Self-contained basemap drawn from our own country outlines. Used when the tile server is
// unreachable (blocked network, outage) so the globe still renders instead of staying blank.
// Night theme always uses this basemap too, since the tile style has no dark variant.
function offlineStyle(night = false, painted = false): StyleSpecification {
  const token = (name: string) => mapColor(night ? `${name}-night` : name);
  return {
    version: 8,
    sources: { land: { type: 'geojson', data: new URL(WORLD_URL, window.location.href).href } },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': night ? token('--map-ocean') : painted ? '#9cc9d6' : '#a9d8e0' } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': painted ? '#f1e4c6' : token('--map-land') } },
      ...(painted ? [{ id: 'coast-wash', type: 'line' as const, source: 'land', paint: { 'line-color': '#d7ecef', 'line-width': 9, 'line-blur': 7, 'line-opacity': 0.9 } }] : []),
      { id: 'land-border', type: 'line', source: 'land', paint: { 'line-color': painted ? '#8a6a4f' : token('--map-neutral-border'), 'line-width': painted ? 0.8 : 0.6 } },
    ],
  };
}
// Globe styles the user picks on the globe: the coloured atlas map, night lights, or satellite.
// Imagery covers the world view; closer in it fades into the street map, since free imagery gets
// soft (night lights stop at zoom 8; satellite is 10 m Sentinel-2, sharp to about zoom 14).
// Night lights are our own tiles (NASA Earth at Night, public domain), cut to zoom 4 and served
// from public/night, so they can't fail the way a remote tile server can.
const NIGHT_TILES = `${import.meta.env.BASE_URL}night/{z}/{x}/{y}.jpg`;
// Satellite is Esri World Imagery (sharp to street level). If Esri's tiles fail, or
// VITE_SATELLITE=eox is set, it drops back to EOX Sentinel-2 cloudless (free, CC BY 4.0, softer).
type Imagery = { tiles: string; maxzoom: number; fade: [number, number]; ocean: string; border: string; attribution: string; dim?: string };
const ESRI: Imagery = { tiles: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', maxzoom: 19, fade: [19, 20], ocean: '#0b2545', border: '#ffffff',
  attribution: 'Imagery: <a href="https://www.esri.com">Esri</a>, Maxar, Earthstar Geographics, GIS User Community' };
const EOX: Imagery = { tiles: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', maxzoom: 15, fade: [14.5, 16.5], ocean: '#0b2545', border: '#ffffff',
  attribution: '<a href="https://s2maps.eu">Sentinel-2 cloudless 2016 by EOX</a>, CC BY 4.0' };
let satelliteFallback = import.meta.env['VITE_SATELLITE'] === 'eox';
const imagery: Record<ImageryLook, Imagery> = {
  night: { tiles: NIGHT_TILES, maxzoom: 4, fade: [5, 7], ocean: '#050914', border: '#6f7fa8', dim: '#0a1230',
    attribution: 'Night lights: <a href="https://earthobservatory.nasa.gov/features/NightLights">NASA Earth Observatory</a>' },
  get satellite() { return satelliteFallback ? EOX : ESRI; },
};
// MapLibre needs absolute tile URLs; new URL() would escape the {z}/{x}/{y} braces.
const absolute = (tiles: string) => tiles.startsWith('/') ? `${window.location.origin}${tiles}` : tiles;
const imageryOpacity = (fade: [number, number]) => ['interpolate', ['linear'], ['zoom'], fade[0], 1, fade[1], 0];
// Imagery on its own: used offline, or until the street map style has loaded.
function imageryStyle(look: ImageryLook): StyleSpecification {
  const source = imagery[look];
  return {
    version: 8,
    sources: {
      imagery: { type: 'raster', tiles: [absolute(source.tiles)], tileSize: 256, maxzoom: source.maxzoom, attribution: source.attribution },
      land: { type: 'geojson', data: new URL(WORLD_URL, window.location.href).href },
    },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': source.ocean } },
      { id: 'imagery', type: 'raster', source: 'imagery', paint: { 'raster-fade-duration': 200 } },
      { id: 'land-border', type: 'line', source: 'land', paint: { 'line-color': source.border, 'line-width': 0.6, 'line-opacity': 0.5 } },
    ],
  };
}
// Wind: a deep blue Earth drawn only from our own outlines, with thin white coastlines and a
// latitude/longitude grid, like earth.nullschool.net. The moving streaks are a canvas on top
// (wind-flow.ts). Fully local, so it can't fail on a blocked tile server.
const WIND_OCEAN = '#1b2a8f';
function graticule(step = 15) {
  const lines: [number, number][][] = [];
  for (let lng = -180; lng < 180; lng += step) lines.push(Array.from({ length: 33 }, (_, i) => [lng, -80 + i * 5] as [number, number]));
  for (let lat = -75; lat <= 75; lat += step) lines.push(Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat] as [number, number]));
  return { type: 'FeatureCollection' as const, features: lines.map(coordinates => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates } })) };
}
const windFade = (value: number) => ['interpolate', ['linear'], ['zoom'], 5, value, 7, 0];
function windLayers(blended: boolean): StyleSpecification['layers'] {
  const fade = (value: number) => blended ? windFade(value) : value;
  return [
    { id: 'wind-ocean', type: 'background', paint: { 'background-color': WIND_OCEAN, 'background-opacity': fade(1) } },
    { id: 'wind-land', type: 'fill', source: 'land', paint: { 'fill-color': '#16237a', 'fill-opacity': fade(0.55) } },
    { id: 'wind-grid', type: 'line', source: 'graticule', paint: { 'line-color': '#ffffff', 'line-width': 0.5, 'line-opacity': fade(0.22) } },
    { id: 'land-border', type: 'line', source: 'land', paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.9, 5, 1.4], 'line-opacity': fade(0.9) } },
  ] as StyleSpecification['layers'];
}
const windSources = () => ({ land: { type: 'geojson' as const, data: new URL(WORLD_URL, window.location.href).href }, graticule: { type: 'geojson' as const, data: graticule() } });
function windStyle(): StyleSpecification { return { version: 8, sources: windSources(), layers: windLayers(false) }; }
/** The world-view style for a dark look on its own (offline, or before the street map arrives). */
const soloStyle = (look: DarkLook) => look === 'wind' ? windStyle() : imageryStyle(look);
// The street map, made calmer: one English label instead of two scripts stacked, softer water,
// and a warm paper land colour, so it sits with the pastel atlas tint instead of fighting it.
const englishName = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const dayPaint: Record<string, Record<string, unknown>> = {
  background: { 'background-color': '#f7f0e2' }, water: { 'fill-color': '#a9d8e0' },
  waterway_river: { 'line-color': '#a9d8e0' }, waterway_other: { 'line-color': '#a9d8e0' }, waterway_tunnel: { 'line-color': '#a9d8e0' },
  park: { 'fill-color': '#d4e9c4' }, boundary_2: { 'line-color': '#b39b84' }, boundary_disputed: { 'line-color': '#b39b84' },
};
export function calmStyle(base: StyleSpecification, recolor = true): StyleSpecification {
  return { ...base, layers: base.layers.map(layer => {
    let next = layer as unknown as { id: string; type: string; layout?: Record<string, unknown>; paint?: Record<string, unknown> };
    const field = next.layout?.['text-field'];
    if (next.type === 'symbol' && Array.isArray(field) && JSON.stringify(field).includes('name:latin')) next = { ...next, layout: { ...next.layout, 'text-field': englishName } };
    if (recolor && dayPaint[next.id]) next = { ...next, paint: { ...next.paint, ...dayPaint[next.id] } };
    if (recolor && next.type === 'symbol' && next.id.startsWith('label_')) next = { ...next, paint: { ...next.paint, 'text-halo-color': 'rgba(255, 250, 240, 0.9)', 'text-halo-width': 1.4 } };
    return next as unknown as StyleSpecification['layers'][number];
  }) };
}
const transformStyle = (_previous: StyleSpecification | undefined, next: StyleSpecification) => calmStyle(next);
const paintTransform = (_previous: StyleSpecification | undefined, next: StyleSpecification) => paintedStyle(calmStyle(next, false));
const vectorTransform = (look: GlobeLook) => look === 'painted' ? paintTransform : transformStyle;
// The street map with the imagery laid over it, fading out as you zoom in. Night also dims the
// streets so arriving in a city doesn't flash bright.
function hybridLabel(layer: StyleSpecification['layers'][number]) {
  const next = layer as unknown as { type: string; paint?: Record<string, unknown> };
  if (next.type !== 'symbol') return layer;
  return { ...next, paint: { ...next.paint, 'text-color': '#ffffff', 'text-halo-color': 'rgba(4, 12, 28, 0.85)', 'text-halo-width': 1.6, 'icon-opacity': 0.85 } } as unknown as typeof layer;
}
let streetStyle: Promise<StyleSpecification | null> | null = null;
async function blendedStyle(look: DarkLook): Promise<StyleSpecification | null> {
  if (OFFLINE_BASEMAP) return null;
  streetStyle ??= fetch(TILE_STYLE_URL).then(response => response.ok ? response.json() as Promise<StyleSpecification> : null).catch(() => { streetStyle = null; return null; });
  const loaded = await streetStyle;
  if (!loaded) return null;
  const base = calmStyle(loaded, false);
  // Wind over the street map: the blue Earth fades away as you zoom in, and street labels stay on top.
  if (look === 'wind') {
    const cut = base.layers.findIndex(layer => layer.type === 'symbol');
    const under = cut < 0 ? base.layers : base.layers.slice(0, cut); const over = cut < 0 ? [] : base.layers.slice(cut);
    return { ...base, sources: { ...base.sources, ...windSources() }, layers: [...under, ...windLayers(true), ...over.map(hybridLabel)] as StyleSpecification['layers'] };
  }
  const source = imagery[look];
  const firstLabel = base.layers.findIndex(layer => layer.type === 'symbol');
  const below = firstLabel < 0 ? base.layers : base.layers.slice(0, firstLabel); const labels = firstLabel < 0 ? [] : base.layers.slice(firstLabel);
  const dim = source.dim ? [{ id: 'look-dim', type: 'background', paint: { 'background-color': source.dim, 'background-opacity': ['interpolate', ['linear'], ['zoom'], source.fade[0], 0, source.fade[1], 0.42] } }] : [];
  const sources = { ...base.sources, imagery: { type: 'raster' as const, tiles: [absolute(source.tiles)], tileSize: 256, maxzoom: source.maxzoom, attribution: source.attribution } };
  const raster = { id: 'imagery', type: 'raster', source: 'imagery', paint: { 'raster-opacity': imageryOpacity(source.fade), 'raster-fade-duration': 200 } };
  // Satellite is a hybrid: photo underneath, place names on top in white with a dark halo.
  if (look === 'satellite') return { ...base, sources, layers: [...below, raster, ...labels.map(hybridLabel)] as StyleSpecification['layers'] };
  return { ...base, sources, layers: [...below, ...dim, ...labels, raster] as StyleSpecification['layers'] };
}
function firstStyle(look: GlobeLook): StyleSpecification | string {
  if (vectorLook(look)) return OFFLINE_BASEMAP ? offlineStyle(false, look === 'painted') : TILE_STYLE_URL;
  return soloStyle(look as DarkLook);
}
const lookSky: Record<GlobeLook, Record<string, string | number> | null> = {
  painted: PAINTED_SKY,
  wind: { 'sky-color': '#000000', 'horizon-color': '#2f4fd0', 'fog-color': '#1b2a8f', 'sky-horizon-blend': 0.3, 'horizon-fog-blend': 0.3, 'fog-ground-blend': 0.9, 'atmosphere-blend': 0.55 },
  map: { 'sky-color': '#fff4d6', 'horizon-color': '#ffd98a', 'fog-color': '#ffe9b8', 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 1, 'fog-ground-blend': 1, 'atmosphere-blend': 0.45 },
  night: { 'sky-color': '#03050c', 'horizon-color': '#1b2a5c', 'fog-color': '#0b1430', 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.4, 'fog-ground-blend': 0.6, 'atmosphere-blend': 0.9 },
  satellite: { 'sky-color': '#0b0a2a', 'horizon-color': '#7cc8ff', 'fog-color': '#3a6fb8', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.55, 'fog-ground-blend': 0.8, 'atmosphere-blend': 1 },
};
const dark = (look: GlobeLook | undefined) => look === 'night' || look === 'satellite' || look === 'wind';
// Soft watercolour palette: each country gets one by name so neighbours rarely match and the
// globe reads as a colourful atlas at world zoom, fading out once you zoom in to streets.
const TINTS = ['#f6b8a4', '#f9d48b', '#b9dfa0', '#9fd6d2', '#a9c5f0', '#c8b3ec', '#f2b0cf', '#e7c9a0'];
function tintIndex(name: string): number { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % TINTS.length; }
const seasonColors: Record<string, string> = {
  Winter: '--season-winter', Spring: '--season-spring', Summer: '--season-summer', Autumn: '--season-autumn', 'Wet season': '--season-wet', 'Dry season': '--season-dry',
};
function centerLat(feature: FeatureCollection['features'][number]): number {
  const g = feature.geometry; if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') return 0;
  // Use the largest ring so far-flung islands don't drag a country's latitude.
  const rings = g.type === 'Polygon' ? [g.coordinates[0]!] : g.coordinates.map(poly => poly[0]!);
  const ring = rings.reduce((a, b) => (b.length > a.length ? b : a));
  const lats = ring.map(point => point[1]!);
  return (Math.min(...lats) + Math.max(...lats)) / 2;
}
export default function JourneyMap(props: Props) {
  const container = useRef<HTMLDivElement>(null);
  const latest = useRef(props); latest.current = props;
  const [map, setMap] = useState<Map | null>(null);
  const [world, setWorld] = useState<FeatureCollection | null>(null);
  const [error, setError] = useState('');
  const traveler = useRef<Marker | null>(null);
  // Bumped on every style load so overlay layers get re-added after a basemap swap.
  const [styleVersion, setStyleVersion] = useState(0);
  const lastLevel = useRef('');
  const fallback = useRef(OFFLINE_BASEMAP);
  // False from each setStyle until its style.load: adding sources or layers in between throws.
  const ready = useRef(false);
  useEffect(() => {
    if (!container.current) return;
    setWorkerUrl(workerUrl);
    const mobile = window.innerWidth < 768;
    let instance: Map;
    try {
      const look = latest.current.look ?? 'map'; const first = firstStyle(look);
      instance = new Map({ container: container.current, style: typeof first === 'string' ? { version: 8, sources: {}, layers: [] } : first,
      center: [85, 20], zoom: mobile ? 1.05 : 1.6, minZoom: mobile ? 0.95 : 1.5, maxZoom: 19, renderWorldCopies: false,
      canvasContextAttributes: { antialias: true }, attributionControl: { compact: false } });
    } catch {
      // MapLibre throws synchronously when WebGL2 is unavailable; show the message instead of crashing the page.
      setError('The globe needs WebGL. Please try a browser with hardware acceleration enabled.');
      return;
    }
    { const first = firstStyle(latest.current.look ?? 'map'); if (typeof first === 'string') { ready.current = false; instance.setStyle(first, { transformStyle: vectorTransform(latest.current.look ?? 'map') }); } }
    instance.on('style.load', () => {
      if (!instance.getStyle().layers.length) return; // the empty placeholder before the street map arrives
      ready.current = true;
      instance.setProjection({ type: 'globe' });
      const sky = lookSky[latest.current.look ?? 'map'];
      if (sky) instance.setSky(sky as never);
      instance.once('render', () => { if (container.current) container.current.dataset['globeReady'] = 'true'; });
      setMap(instance); setStyleVersion(v => v + 1); latest.current.onReady(instance);
    });
    instance.on('click', event => {
      if (!latest.current.dropMode || (event.originalEvent.target instanceof Element && event.originalEvent.target.closest('.maplibregl-marker'))) return;
      const lat = event.lngLat.lat; const lng = ((event.lngLat.lng + 180) % 360 + 360) % 360 - 180;
      latest.current.onDrop({ name: '', location: '', country: '', coordinates: [lat, lng], category: 'Hidden Gem', zoom: Math.max(instance.getZoom(), 12) });
    });
    let imageryErrors = 0;
    instance.on('error', event => {
      // Esri tiles refused or unreachable: switch satellite to Sentinel-2 once, keep everything else.
      if ((event as { sourceId?: string }).sourceId === 'imagery' && !satelliteFallback && latest.current.look === 'satellite' && ++imageryErrors >= 3) {
        satelliteFallback = true; ready.current = false;
        void blendedStyle('satellite').then(style => { ready.current = false; instance.setStyle(style ?? imageryStyle('satellite'), { diff: false }); });
        return;
      }
      // Basemap style or tiles failed before the globe was ready: swap to the offline basemap once.
      if (!fallback.current && (!instance.isStyleLoaded() || !instance.getStyle().layers.length) && !event.error.message.includes('WebGL')) { fallback.current = true; ready.current = false; const look = latest.current.look ?? 'map'; instance.setStyle(vectorLook(look) ? offlineStyle(false, look === 'painted') : soloStyle(look as DarkLook)); return; }
      if (event.error.message.includes('WebGL')) setError('The globe needs WebGL. Please try a browser with hardware acceleration enabled.'); });
    const controller = new AbortController();
    fetch(WORLD_URL, { signal: controller.signal }).then(response => { if (!response.ok) throw new Error(); return response.json(); }).then((data: FeatureCollection) => { data.features.forEach(f => { f.properties = { ...f.properties, tint: tintIndex(String(f.properties?.['name'] ?? '')) }; }); setWorld(data); }).catch(() => { if (!controller.signal.aborted) setError('Country outlines couldn’t load. You can still search and log places.'); });
    return () => { controller.abort(); traveler.current?.remove(); traveler.current = null; instance.remove(); };
  }, []);
  useEffect(() => {
    if (!map) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = window.innerWidth < 768;
    if (!props.focus) { map.flyTo({ center: [85, 20], zoom: mobile ? 1.05 : 1.6, pitch: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: reduced ? 0 : 1200 }); return; }
    const focus = props.focus;
    const padding = mobile ? { top: 300, bottom: 210, left: 45, right: 45 } : { top: 180, bottom: 120, left: 160, right: props.active || props.draft ? 430 : 160 };
    // A state or a place tilts the camera to 45 degrees so it reads as somewhere you are arriving, not a flat map.
    const pitch = reduced ? 0 : focus.zoom >= 5 ? 45 : 0;
    const easing = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    if (focus.bounds && focus.bounds.length > 1) {
      const lngs = focus.bounds.map(point => point[1]); const lats = focus.bounds.map(point => point[0]);
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding, maxZoom: focus.zoom, pitch, easing, duration: reduced ? 0 : 1300 });
    } else map.flyTo({ center: [focus.coordinates[1], focus.coordinates[0]], zoom: focus.zoom, pitch, padding, easing, curve: 1.6, duration: reduced ? 0 : 1300 });
  }, [map, props.focus]);
  useEffect(() => {
    if (!world || !props.draft || props.draft.country) return;
    const [lat, lng] = props.draft.coordinates;
    const feature = world.features.find(feature => (feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon') && booleanPointInPolygon([lng, lat], feature as Parameters<typeof booleanPointInPolygon>[1]));
    const country = String(feature?.properties?.['name'] || '');
    if (country) props.onDraftCountry(country);
  }, [world, props.draft, props.onDraftCountry]);
  // Colourful atlas tint under everything else.
  useEffect(() => {
    if (!map || !world || !ready.current || map.getSource('world-tint')) return;
    map.addSource('world-tint', { type: 'geojson', data: world });
    const before = ['seasons-fill', 'night-fill', 'visited-fill'].find(id => map.getLayer(id));
    map.addLayer({ id: 'world-tint', type: 'fill', source: 'world-tint', paint: {
      'fill-color': ['match', ['get', 'tint'], ...TINTS.flatMap((c, i) => [i, c]), TINTS[0]!] as never,
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 2, dark(latest.current.look) ? 0 : latest.current.look === 'painted' ? 0.6 : 0.4, 5, dark(latest.current.look) ? 0 : latest.current.look === 'painted' ? 0.22 : 0.12, 7, 0] as never } }, before);
  }, [map, world, styleVersion]);
  // Animated dotted trail joining places in journey order (places arrive already ordered: by hand, or by date).
  useEffect(() => {
    if (!map || !ready.current) return;
    const stops = props.places.map(place => place.coordinates);
    const data = { type: 'FeatureCollection' as const, features: stops.slice(1).map((stop, i) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: arc(stops[i]!, stop) } })) };
    const source = map.getSource('route');
    if (source instanceof GeoJSONSource) source.setData(data);
    else {
      map.addSource('route', { type: 'geojson', data });
      map.addLayer({ id: 'route-glow', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': dark(latest.current.look) ? '#ffd27a' : mapColor('--map-route'), 'line-width': 7, 'line-opacity': dark(latest.current.look) ? 0.35 : 0.18, 'line-blur': 4 } });
      map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': dark(latest.current.look) ? '#fff3d6' : mapColor('--map-route'), 'line-width': 2.2, 'line-dasharray': [0, 2, 2] } });
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Marching-ants: cycle through dash offsets so the trail flows along the journey.
    const steps = [[0, 2, 2], [0.5, 2, 1.5], [1, 2, 1], [1.5, 2, 0.5], [2, 2, 0], [0, 0.5, 2, 1.5], [0, 1, 2, 1], [0, 1.5, 2, 0.5]];
    let step = 0;
    const timer = window.setInterval(() => { if (!map.getLayer('route-line')) return; step = (step + 1) % steps.length; map.setPaintProperty('route-line', 'line-dasharray', steps[step]); }, 90);
    return () => window.clearInterval(timer);
  }, [map, props.places, styleVersion]);
  // Gentle idle spin at world view; any touch stops it and it resumes after a pause.
  useEffect(() => {
    if (!map || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = map.getCanvasContainer();
    let resumeAt = performance.now() + 4000; let frame = 0; let last = performance.now();
    const pause = () => { resumeAt = performance.now() + 8000; };
    const tick = (now: number) => {
      const dt = now - last; last = now;
      const p = latest.current; const idle = !p.focus && !p.active && !p.draft && !p.dropMode && !p.country && !p.region;
      if (idle && now > resumeAt && map.getZoom() < 3 && !map.isMoving() && !document.hidden) {
        const c = map.getCenter(); map.jumpTo({ center: [c.lng + dt * 0.0025, c.lat] });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    ['mousedown', 'touchstart', 'wheel', 'keydown'].forEach(type => canvas.addEventListener(type, pause, { passive: true }));
    map.on('movestart', event => { if ((event as { originalEvent?: Event }).originalEvent) pause(); });
    return () => { cancelAnimationFrame(frame); ['mousedown', 'touchstart', 'wheel', 'keydown'].forEach(type => canvas.removeEventListener(type, pause)); };
  }, [map]);
  useEffect(() => {
    if (!map || !world || !ready.current) return;
    const visited = [...new Set(props.places.map(place => place.country.toLowerCase()))];
    const data = { ...world, features: world.features.filter(feature => visited.includes(String(feature.properties?.['name']).toLowerCase())) };
    const source = map.getSource('visited-countries');
    if (source instanceof GeoJSONSource) source.setData(data);
    else {
      map.addSource('visited-countries', { type: 'geojson', data });
      map.addLayer({ id: 'visited-fill', type: 'fill', source: 'visited-countries', paint: { 'fill-color': mapColor('--map-country'), 'fill-opacity': 0.26 } });
      map.addLayer({ id: 'visited-border', type: 'line', source: 'visited-countries', paint: { 'line-color': mapColor('--map-country-border'), 'line-width': 1 } });
    }
  }, [map, world, props.places, styleVersion]);
  useEffect(() => {
    if (!map || !world || !ready.current) return;
    const name = (props.country || '').toLowerCase();
    const match = ['==', ['downcase', ['to-string', ['get', 'name']]], name];
    if (!map.getSource('focus-world')) {
      map.addSource('focus-world', { type: 'geojson', data: world });
      map.addLayer({ id: 'focus-veil', type: 'fill', source: 'focus-world', filter: ['!', match] as never, paint: { 'fill-color': dark(latest.current.look) ? '#020611' : mapColor('--map-veil'), 'fill-opacity': 0, 'fill-opacity-transition': { duration: 600, delay: 0 } } });
      map.addLayer({ id: 'focus-outline', type: 'line', source: 'focus-world', filter: match as never, paint: { 'line-color': mapColor('--map-country-border'), 'line-width': 2.4, 'line-opacity': 0, 'line-opacity-transition': { duration: 600, delay: 150 } } });
    } else { map.setFilter('focus-veil', ['!', match] as never); map.setFilter('focus-outline', match as never); }
    map.setPaintProperty('focus-veil', 'fill-opacity', name ? (dark(latest.current.look) ? 0.38 : 0.2) : 0);
    map.setPaintProperty('focus-outline', 'line-opacity', name ? 0.9 : 0);
  }, [map, world, props.country, styleVersion]);
  // Switch globe style. Imagery looks first show imagery alone, then blend into the street map
  // once its style has loaded (the world view looks the same either way, so the swap is invisible).
  const shownLook = useRef<GlobeLook | null>(null);
  useEffect(() => {
    if (!map) return;
    const look = props.look ?? 'map';
    let live = true;
    if (shownLook.current !== null && shownLook.current !== look) {
      ready.current = false;
      map.setStyle(vectorLook(look) ? (fallback.current ? offlineStyle(false, look === 'painted') : TILE_STYLE_URL) : soloStyle(look as DarkLook), { diff: false, transformStyle: vectorTransform(look) });
    }
    shownLook.current = look;
    if (!vectorLook(look) && !fallback.current) void blendedStyle(look as DarkLook).then(style => { if (live && style && shownLook.current === look) { ready.current = false; map.setStyle(style, { diff: false }); } });
    return () => { live = false; };
  }, [map, props.look]);
  // Wind look: flowing streaks over the globe (decorative, see wind-flow.ts).
  useEffect(() => {
    if (!map || props.look !== 'wind') return;
    return startWindFlow(map);
  }, [map, props.look]);
  // Seasons: tint each country by its approximate season in the chosen month.
  useEffect(() => {
    if (!map || !world || !ready.current) return;
    const month = props.seasonMonth ?? null;
    const data = month ? { ...world, features: world.features.map(feature => ({ ...feature, properties: { ...feature.properties, season: seasonAt(centerLat(feature), month) } })) } : { type: 'FeatureCollection' as const, features: [] };
    const source = map.getSource('seasons');
    if (source instanceof GeoJSONSource) { source.setData(data); return; }
    map.addSource('seasons', { type: 'geojson', data });
    const colors = Object.entries(seasonColors).flatMap(([name, token]) => [name, mapColor(token)]);
    map.addLayer({ id: 'seasons-fill', type: 'fill', source: 'seasons', paint: { 'fill-color': ['match', ['get', 'season'], ...colors, mapColor('--map-land')] as never, 'fill-opacity': 0.55 } }, map.getLayer('visited-fill') ? 'visited-fill' : undefined);
  }, [map, world, props.seasonMonth, styleVersion]);
  // Live day and night: shade the side of the Earth where the sun has set, refreshed every minute.
  useEffect(() => {
    if (!map) return;
    const empty = { type: 'FeatureCollection' as const, features: [] };
    const draw = () => {
      if (!ready.current) return;
      const data = props.daylight ? nightPolygon(new Date()) : empty;
      const source = map.getSource('night');
      if (source instanceof GeoJSONSource) source.setData(data);
      else {
        map.addSource('night', { type: 'geojson', data });
        map.addLayer({ id: 'night-fill', type: 'fill', source: 'night', paint: { 'fill-color': mapColor('--map-nightside'), 'fill-opacity': dark(latest.current.look) ? 0.45 : 0.32 } });
        map.addLayer({ id: 'night-edge', type: 'line', source: 'night', paint: { 'line-color': mapColor('--map-terminator'), 'line-width': 1.2, 'line-blur': 2, 'line-opacity': 0.8 } });
      }
    };
    draw();
    if (!props.daylight) return;
    const timer = window.setInterval(draw, 60_000);
    return () => window.clearInterval(timer);
  }, [map, props.daylight, styleVersion]);
  useEffect(() => {
    if (!map) return;
    const instance = map;
    const markers: Marker[] = []; const roots: Root[] = [];
    const levelKey = `${props.country}|${props.region}|${props.places.length}`;
    const entering = levelKey !== lastLevel.current; lastLevel.current = levelKey;
    let order = 0;
    const weatherFor = (coordinates: [number, number]) => props.weather?.[weatherKey(coordinates)];
    const chip = (w: PlaceWeather | undefined) => w ? <span className={`weather-chip weather-${weatherKind(w.code)}`} title={weatherWords(w)} aria-label={weatherWords(w)}><i aria-hidden="true" className="weather-puff" /><span aria-hidden="true">{weatherIcon(w)}</span>{Math.round(w.temp)}°</span> : null;
    function add(coordinates: [number, number], content: React.ReactNode, className: string, anchor: 'bottom' | 'top' | 'left' | 'right' = 'bottom') {
      const element = document.createElement('div'); element.className = className;
      // Stagger only the first few, with gaps that shrink, so the group arrives as one wave.
      if (entering && className !== 'draft-marker') { element.classList.add('is-entering'); element.style.setProperty('--enter-delay', `${[0, 60, 110, 150, 180, 200][Math.min(order, 5)]! + 220}ms`); order++; }
      const root = createRoot(element); root.render(content); roots.push(root);
      markers.push(new Marker({ element, anchor, opacityWhenCovered: 0 }).setLngLat([coordinates[1], coordinates[0]]).addTo(instance));
    }
    if (!props.region && !props.active && !props.draft && !props.dropMode) {
      const level = props.country ? 'region' : 'country';
      // Badges whose points sit close on screen (Goa, Karnataka and Kerala on a phone) hang on different sides of their point.
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      const phone = instance.getContainer().clientWidth < 768; const bw = (phone ? 120 : 150) + (props.weather ? 58 : 0); const bh = phone ? 44 : 60;
      const sides = { bottom: [-bw / 2, -bh], top: [-bw / 2, 0], left: [6, -bh / 2], right: [-bw - 6, -bh / 2] } as const;
      groupPlaces(props.places, level).forEach(group => add(group.coordinates,
        <Button variant="journalIcon" className="globe-badge" aria-label={`Explore ${group.name}`} onClick={() => level === 'country' ? latest.current.onCountry(group.name) : latest.current.onRegion(group.name, group.country)}><span className="globe-badge-dot" /><span>{group.name}<small>{group.places.length} {group.places.length === 1 ? 'place' : 'places'}</small></span>{chip(weatherFor(group.places[0]!.coordinates))}</Button>, 'globe-group-marker', (() => {
        const point = instance.project([group.coordinates[1], group.coordinates[0]]);
        const rect = (side: keyof typeof sides) => ({ x: point.x + sides[side][0], y: point.y + sides[side][1], w: bw, h: bh });
        const free = (box: { x: number; y: number; w: number; h: number }) => placed.every(o => box.x + box.w <= o.x || o.x + o.w <= box.x || box.y + box.h <= o.y || o.y + o.h <= box.y);
        const side = (['bottom', 'top', 'left', 'right'] as const).find(option => free(rect(option))) ?? 'bottom';
        placed.push(rect(side)); return side;
      })()));
    } else props.places.forEach(place => add(place.coordinates, <Button variant="ghost" className="globe-pin-button" aria-label={`Open ${place.place}`} title={place.place} onClick={() => latest.current.onMemory(place)}><span className={`category-pin category-${place.category.toLowerCase().replace(' ', '-')}`}><CategoryIcon category={place.category} /></span>{props.places.length <= 12 && <span className="pin-label">{place.place}</span>}{chip(weatherFor(place.coordinates))}</Button>, `memory-marker ${props.active?.id === place.id ? 'is-active' : ''}`));
    if (props.draft) add(props.draft.coordinates, <span className="category-pin draft-pin"><CategoryIcon category={props.draft.category} /></span>, 'draft-marker');
    return () => { markers.forEach(marker => marker.remove()); roots.forEach(root => root.unmount()); };
  }, [map, props.places, props.country, props.region, props.active, props.draft, props.dropMode, props.weather]);
  useEffect(() => {
    if (!map || !props.active) { traveler.current?.remove(); traveler.current = null; return; }
    const end = props.active.coordinates;
    const crew = props.looks ?? []; const personal = crew.length > 1 || crew.some(Boolean);
    const look = personal ? travelerGroupSvg(crew) : travelerSvg;
    if (traveler.current && traveler.current.getElement().dataset['look'] !== look) { traveler.current.remove(); traveler.current = null; }
    if (!traveler.current) {
      const element = document.createElement('div'); element.className = `traveler-marker ${personal ? 'has-photo' : ''}`; element.dataset['count'] = String(Math.min(crew.length || 1, 4)); element.innerHTML = look; element.dataset['look'] = look;
      traveler.current = new Marker({ element, anchor: 'bottom', offset: [0, -40], opacityWhenCovered: 0 }).setLngLat([end[1], end[0]]).addTo(map);
    }
    const marker = traveler.current; const start = marker.getLngLat(); const began = performance.now();
    let frame = 0; const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 850;
    const tick = (time: number) => {
      const t = duration ? Math.min((time - began) / duration, 1) : 1; const ease = t * t * (3 - 2 * t);
      const deltaLng = ((end[1] - start.lng + 540) % 360) - 180;
      marker.setLngLat([start.lng + deltaLng * ease, start.lat + (end[0] - start.lat) * ease]);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [map, props.active, props.looks]);
  return <><div ref={container} className={`journey-map globe-map look-${props.look ?? 'map'} ${props.dropMode ? 'drop-mode' : ''}`} aria-label="Interactive travel globe" />{error && <div className="map-error" role="alert">{error}</div>}</>;
}
