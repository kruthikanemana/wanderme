import type { StyleSpecification } from 'maplibre-gl';

// "Painted": the street map redrawn like a storybook illustration. Paper-coloured land, a
// watercolour sea whose edges bleed lighter along the coast, sage parks, cream roads drawn with
// a brown ink casing, terracotta houses that rise as little 3D blocks when the camera tilts, and
// sepia italic lettering. The paper grain and the clouds around the edge are CSS (styles.css).
// Free and keyless: it is OpenFreeMap's vector map recoloured on the fly, no image model.
export const PAINTED = {
  paper: '#f1e4c6', sea: '#9cc9d6', seaWash: '#d7ecef', seaInk: '#6f9fb3',
  park: '#bfd6a0', wood: '#a9c78d', grass: '#cfdcae', sand: '#f3dfae', town: '#ecd7b4',
  road: '#fbf3e1', major: '#f6d9a0', motorway: '#f2c27f', ink: '#8a6a4f',
  house: '#e7b598', houseInk: '#9c6b52', label: '#4a3426', halo: '#f7ecd2', border: '#a0785a',
} as const;
export const PAINTED_SKY = { 'sky-color': '#f6ecd6', 'horizon-color': '#f2dcb0', 'fog-color': '#efe0c2', 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.8, 'fog-ground-blend': 0.9, 'atmosphere-blend': 0.55 };

type Layer = { id: string; type: string; source?: string | undefined; 'source-layer'?: string | undefined; minzoom?: number; layout?: Record<string, unknown>; paint?: Record<string, unknown>; filter?: unknown };
const P = PAINTED;
const fills: Record<string, string> = {
  park: P.park, landcover_wood: P.wood, landcover_grass: P.grass, landcover_wetland: P.grass, landcover_sand: P.sand,
  landuse_residential: P.town, landuse_cemetery: P.grass, landuse_pitch: P.grass, landuse_school: P.town, landuse_hospital: P.town,
};
const roadColor = (id: string) => id.includes('motorway') ? P.motorway : id.includes('trunk_primary') || id.includes('secondary_tertiary') ? P.major : P.road;

function paintLayer(layer: Layer): Layer[] {
  const { id, type } = layer;
  const paint = { ...layer.paint };
  if (type === 'background') return [{ ...layer, paint: { 'background-color': P.paper } }];
  if (id === 'natural_earth') return [{ ...layer, paint: { ...paint, 'raster-saturation': -0.7, 'raster-opacity': 0.3, 'raster-brightness-min': 0.35, 'raster-contrast': -0.2 } }];
  if (id === 'water') return [
    { ...layer, paint: { 'fill-color': P.sea, 'fill-antialias': true } },
    // Watercolour edge: a wide, blurred, lighter stroke along every shore, then a thin ink line.
    { id: 'water-wash', type: 'line', source: layer.source, 'source-layer': layer['source-layer'], filter: layer.filter, paint: { 'line-color': P.seaWash, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 2, 10, 8, 16, 18], 'line-blur': ['interpolate', ['linear'], ['zoom'], 3, 2, 10, 6, 16, 12], 'line-opacity': 0.85 } },
    { id: 'water-ink', type: 'line', source: layer.source, 'source-layer': layer['source-layer'], filter: layer.filter, paint: { 'line-color': P.seaInk, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.3, 14, 1.1], 'line-opacity': 0.55 } },
  ];
  if (id.startsWith('waterway')) return [{ ...layer, paint: { ...paint, 'line-color': P.sea } }];
  if (fills[id]) return [{ ...layer, paint: { ...paint, 'fill-color': fills[id], 'fill-opacity': 0.85, 'fill-outline-color': 'rgba(0,0,0,0)' } }];
  if (id === 'park_outline') return [{ ...layer, paint: { ...paint, 'line-color': '#8fae72', 'line-opacity': 0.5 } }];
  if (type === 'line' && /^(road|bridge|tunnel)_/.test(id) && !id.includes('rail')) {
    if (id.endsWith('_casing')) return [{ ...layer, paint: { ...paint, 'line-color': P.ink, 'line-opacity': id.startsWith('tunnel') ? 0.25 : 0.75 } }];
    if (id.includes('path_pedestrian')) return [{ ...layer, paint: { ...paint, 'line-color': P.ink, 'line-opacity': 0.45 } }];
    return [{ ...layer, paint: { ...paint, 'line-color': roadColor(id) } }];
  }
  if (type === 'line' && id.includes('rail')) return [{ ...layer, paint: { ...paint, 'line-color': P.ink, 'line-opacity': 0.5 } }];
  if (id === 'road_area_pattern') return [];
  if (id === 'building') return [{ ...layer, paint: { 'fill-color': P.house, 'fill-outline-color': P.houseInk, 'fill-opacity': 0.9 } }];
  if (id === 'building-3d') return [{ ...layer, paint: { ...paint, 'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'render_height'], 0, P.house, 30, '#e2a989', 120, '#d99a7c'], 'fill-extrusion-opacity': 0.92 } }];
  if (id.startsWith('boundary')) return [{ ...layer, paint: { ...paint, 'line-color': P.border, 'line-opacity': 0.7 } }];
  if (id.startsWith('aeroway')) return [{ ...layer, paint: { ...paint, ...(type === 'fill' ? { 'fill-color': P.town } : { 'line-color': P.road }) } }];
  if (type === 'symbol') {
    const country = id.startsWith('label_country');
    const place = id.startsWith('label_');
    const layout = { ...layer.layout };
    // Hand-lettered feel: places in italic, countries spaced out in small capitals.
    if (place && !country) layout['text-font'] = ['Noto Sans Italic'];
    if (country) { layout['text-transform'] = 'uppercase'; layout['text-letter-spacing'] = 0.18; }
    return [{ ...layer, layout, paint: { ...paint, 'text-color': id.startsWith('water') || id.startsWith('waterway') ? '#3f6f85' : P.label, 'text-halo-color': P.halo, 'text-halo-width': 1.8, 'text-halo-blur': 0.6, 'icon-opacity': 0.75 } }];
  }
  return [layer];
}

export function paintedStyle(base: StyleSpecification): StyleSpecification {
  const layers = (base.layers as unknown as Layer[]).flatMap(paintLayer);
  return { ...base, layers: layers as unknown as StyleSpecification['layers'] };
}
