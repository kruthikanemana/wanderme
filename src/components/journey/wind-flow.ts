import type { Map } from 'maplibre-gl';

// Decorative "living Earth" streaks for the Wind globe, in the spirit of earth.nullschool.net.
// This is not weather data: it is a smooth made-up wind (easterly trade winds near the equator,
// westerlies further out, plus slow swirls) so it costs no network and never goes stale.
// Particles live in longitude/latitude and are projected onto the globe each frame, so they
// stay glued to the Earth as it turns.

const RAD = Math.PI / 180;
/** Stream function: wind blows along its contour lines, so the flow never piles up or drains away. */
function psi(lng: number, lat: number, t: number): number {
  const l = lng * RAD, p = lat * RAD;
  return Math.sin(3 * p) / 3
    + 0.32 * Math.sin(3 * l + 1.3 + 0.05 * t) * Math.sin(2 * p) ** 2
    + 0.18 * Math.sin(5 * l - 2 * p + 0.7 + 0.08 * t) * Math.cos(p) ** 2
    + 0.12 * Math.cos(7 * l + 3 * p - 0.06 * t) * Math.cos(p);
}
/** Wind at a point as [east, north] in arbitrary units (about 0 to 1.6). t is in seconds. */
export function windAt(lng: number, lat: number, t = 0): [number, number] {
  const e = 0.05; const cos = Math.max(Math.cos(lat * RAD), 0.05);
  const u = -(psi(lng, lat + e, t) - psi(lng, lat - e, t)) / (2 * e * RAD);
  const v = (psi(lng + e, lat, t) - psi(lng - e, lat, t)) / (2 * e * RAD) / cos;
  return [u, v];
}
/** Angular distance check: is this point on the side of the globe facing the camera? */
export function facing(lng: number, lat: number, centerLng: number, centerLat: number, margin = 0.22): boolean {
  const a = lat * RAD, b = centerLat * RAD;
  return Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos((lng - centerLng) * RAD) > margin;
}
// Slow air is drawn blue-white and faint, fast air bright green, like nullschool's colour ramp.
const COLORS = ['rgba(150, 190, 255, 0.45)', 'rgba(150, 235, 200, 0.7)', 'rgba(170, 255, 150, 0.9)'];

interface Particle { lng: number; lat: number; age: number; x: number; y: number; ok: boolean }

/** Starts the streaks on a canvas laid over the map. Returns a function that stops and removes them. */
export function startWindFlow(map: Map): () => void {
  const host = map.getCanvasContainer();
  const canvas = document.createElement('canvas'); canvas.className = 'wind-flow'; canvas.setAttribute('aria-hidden', 'true');
  // Right after the map canvas, so the pins (later siblings) stay on top of the streaks.
  host.insertBefore(canvas, map.getCanvas().nextSibling);
  const context = canvas.getContext('2d');
  if (!context) { canvas.remove(); return () => undefined; }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width = 0, height = 0, ratio = 1;
  const resize = () => {
    ratio = Math.min(window.devicePixelRatio || 1, 2); const box = map.getContainer(); width = box.clientWidth; height = box.clientHeight;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  resize();
  // Fewer streaks on small screens: a phone gets about 700, a laptop about 1,800.
  const count = Math.round(Math.min(1800, Math.max(500, width * height / 520)));
  const spawn = (p: Particle) => {
    const c = map.getCenter();
    // Closer in, scatter over the screen itself so a country view gets as many streaks as the world.
    if (map.getZoom() > 2.2) {
      const at = map.unproject([Math.random() * width, Math.random() * height]);
      p.lng = at.lng; p.lat = Math.max(-84, Math.min(84, at.lat)); p.age = Math.floor(Math.random() * 90); p.ok = false; return;
    }
    // Scatter over the visible half of the globe (a little beyond, so edges fill in too).
    for (let i = 0; i < 6; i++) {
      p.lng = c.lng + (Math.random() - 0.5) * 200; p.lat = Math.max(-80, Math.min(80, c.lat + (Math.random() - 0.5) * 170));
      if (facing(p.lng, p.lat, c.lng, c.lat)) break;
    }
    p.age = Math.floor(Math.random() * 90); p.ok = false;
  };
  const particles: Particle[] = Array.from({ length: count }, () => { const p = { lng: 0, lat: 0, age: 0, x: 0, y: 0, ok: false }; spawn(p); return p; });
  const paths = COLORS.map(() => new Path2D());
  let frame = 0; let last = { lng: NaN, lat: NaN, zoom: NaN, pitch: NaN, bearing: NaN };
  const step = (time: number, draw: boolean) => {
    const zoom = map.getZoom();
    // Streaks belong to the whole-Earth view; they fade out as you zoom in to a country.
    const strength = Math.max(0, Math.min(1, (5.5 - zoom) / 1.5));
    canvas.style.opacity = String(strength);
    if (!strength) { context.clearRect(0, 0, width, height); return; }
    const c = map.getCenter(); const pitch = map.getPitch(); const bearing = map.getBearing();
    // The camera jumped (drag, zoom, fly): old trails no longer line up, so start them fresh.
    const jumped = Math.abs(c.lng - last.lng) > 0.35 || Math.abs(c.lat - last.lat) > 0.35 || Math.abs(zoom - last.zoom) > 0.01 || pitch !== last.pitch || bearing !== last.bearing;
    last = { lng: c.lng, lat: c.lat, zoom, pitch, bearing };
    if (jumped || !draw) context.clearRect(0, 0, width, height);
    else {
      // Fade the old trails a little each frame so each streak leaves a short comet tail.
      context.globalCompositeOperation = 'destination-in'; context.fillStyle = 'rgba(0, 0, 0, 0.95)'; context.fillRect(0, 0, width, height);
      context.globalCompositeOperation = 'source-over';
    }
    for (let i = 0; i < paths.length; i++) paths[i] = new Path2D();
    const t = time / 1000; const speedScale = 0.22 * Math.pow(2, 1.6 - Math.min(zoom, 4));
    for (const p of particles) {
      if (p.age++ > 110 || !facing(p.lng, p.lat, c.lng, c.lat)) { spawn(p); continue; }
      if (!p.ok || jumped) { const s = map.project([p.lng, p.lat]); p.x = s.x; p.y = s.y; p.ok = true; }
      const [u, v] = windAt(p.lng, p.lat, t); const speed = Math.hypot(u, v);
      p.lng += u * speedScale / Math.max(Math.cos(p.lat * RAD), 0.1); p.lat = Math.max(-84, Math.min(84, p.lat + v * speedScale));
      const next = map.project([p.lng, p.lat]);
      const bucket = speed < 0.55 ? 0 : speed < 0.95 ? 1 : 2;
      if (Math.abs(next.x - p.x) < 40 && Math.abs(next.y - p.y) < 40) { paths[bucket]!.moveTo(p.x, p.y); paths[bucket]!.lineTo(next.x, next.y); }
      p.x = next.x; p.y = next.y;
    }
    context.lineWidth = 1.1; context.lineCap = 'round';
    paths.forEach((path, i) => { context.strokeStyle = COLORS[i]!; context.stroke(path); });
  };
  const tick = (time: number) => { if (!document.hidden) step(time, true); frame = requestAnimationFrame(tick); };
  // Reduced motion: a still picture of the streaks, redrawn when the globe stops moving.
  const still = () => { context.clearRect(0, 0, width, height); last.lng = NaN; for (let i = 0; i < 28; i++) step(0, i > 0); };
  const onResize = () => { resize(); last.lng = NaN; if (reduced) still(); };
  map.on('resize', onResize);
  if (reduced) { still(); map.on('moveend', still); } else frame = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(frame); map.off('resize', onResize); map.off('moveend', still); canvas.remove(); };
}
