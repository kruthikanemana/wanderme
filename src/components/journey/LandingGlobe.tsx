import { useEffect, useMemo, useRef, useState } from 'react';

// A small canvas globe for the landing page. It never waits on MapLibre or map tiles:
// the sphere, sky and day/night shade draw on the first frame, coastlines fade in when
// countries.geojson arrives, and the visitor's own stops (or the sample route) draw in as
// a route. Location comes from the time zone only, so there is no permission prompt.

export interface GlobeStop { name: string; coordinates: [number, number] }
type Vec = [number, number, number];
type Mood = 'dawn' | 'day' | 'dusk' | 'night';

const RAD = Math.PI / 180;
// Rough centres for common time zones; anything else falls back to the UTC offset.
const zones: Record<string, [number, number, string]> = {
  'Asia/Kolkata': [21, 78, 'India'], 'Asia/Calcutta': [21, 78, 'India'], 'Asia/Dubai': [25.2, 55.3, 'Dubai'], 'Asia/Bangkok': [13.7, 100.5, 'Bangkok'],
  'Asia/Singapore': [1.35, 103.8, 'Singapore'], 'Asia/Tokyo': [35.7, 139.7, 'Tokyo'], 'Asia/Shanghai': [31.2, 121.5, 'China'], 'Asia/Hong_Kong': [22.3, 114.2, 'Hong Kong'],
  'Asia/Jakarta': [-6.2, 106.8, 'Jakarta'], 'Asia/Manila': [14.6, 121, 'Manila'], 'Asia/Seoul': [37.6, 127, 'Seoul'], 'Asia/Karachi': [24.9, 67, 'Karachi'],
  'Asia/Dhaka': [23.8, 90.4, 'Dhaka'], 'Asia/Kathmandu': [27.7, 85.3, 'Kathmandu'], 'Asia/Colombo': [6.9, 79.9, 'Colombo'], 'Asia/Riyadh': [24.7, 46.7, 'Riyadh'],
  'Europe/London': [51.5, -0.1, 'London'], 'Europe/Paris': [48.9, 2.35, 'Paris'], 'Europe/Berlin': [52.5, 13.4, 'Berlin'], 'Europe/Madrid': [40.4, -3.7, 'Madrid'],
  'Europe/Rome': [41.9, 12.5, 'Rome'], 'Europe/Amsterdam': [52.4, 4.9, 'Amsterdam'], 'Europe/Istanbul': [41, 29, 'Istanbul'], 'Europe/Moscow': [55.8, 37.6, 'Moscow'],
  'Africa/Cairo': [30, 31.2, 'Cairo'], 'Africa/Lagos': [6.5, 3.4, 'Lagos'], 'Africa/Nairobi': [-1.3, 36.8, 'Nairobi'], 'Africa/Johannesburg': [-26.2, 28, 'Johannesburg'],
  'America/New_York': [40.7, -74, 'New York'], 'America/Chicago': [41.9, -87.6, 'Chicago'], 'America/Denver': [39.7, -105, 'Denver'], 'America/Los_Angeles': [34, -118.2, 'Los Angeles'],
  'America/Toronto': [43.7, -79.4, 'Toronto'], 'America/Vancouver': [49.3, -123.1, 'Vancouver'], 'America/Mexico_City': [19.4, -99.1, 'Mexico City'], 'America/Sao_Paulo': [-23.5, -46.6, 'São Paulo'],
  'America/Argentina/Buenos_Aires': [-34.6, -58.4, 'Buenos Aires'], 'America/Bogota': [4.7, -74.1, 'Bogotá'], 'America/Lima': [-12, -77, 'Lima'],
  'Australia/Sydney': [-33.9, 151.2, 'Sydney'], 'Australia/Melbourne': [-37.8, 145, 'Melbourne'], 'Australia/Perth': [-31.95, 115.9, 'Perth'], 'Pacific/Auckland': [-36.8, 174.8, 'Auckland'],
};

export function homeFromTimeZone(now = new Date()): { lat: number; lng: number; label: string } {
  let zone = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''; } catch { /* old browsers */ }
  const known = zones[zone];
  if (known) return { lat: known[0], lng: known[1], label: known[2] };
  const city = zone.includes('/') ? zone.split('/').pop()!.replace(/_/g, ' ') : '';
  return { lat: 20, lng: Math.max(-180, Math.min(180, -now.getTimezoneOffset() / 4)), label: city || 'your part of the world' };
}
export function moodAt(hour: number): Mood { return hour >= 5 && hour < 8 ? 'dawn' : hour >= 8 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'dusk' : 'night'; }
// The point on Earth where the sun is overhead right now (declination plus hour angle; good to a degree or so).
export function subsolar(now = new Date()): [number, number] {
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const day = (now.getTime() - start) / 86400000;
  const lat = -23.44 * Math.cos((2 * Math.PI / 365) * (day + 10));
  const hours = now.getUTCHours() + now.getUTCMinutes() / 60;
  return [lat, ((12 - hours) * 15 + 540) % 360 - 180];
}
const unit = (lat: number, lng: number): Vec => [Math.cos(lat * RAD) * Math.cos(lng * RAD), Math.cos(lat * RAD) * Math.sin(lng * RAD), Math.sin(lat * RAD)];
// Orthographic view: x right, y up, z towards the viewer.
function view(p: Vec, lat0: number, lng0: number): Vec {
  const cl = Math.cos(lng0 * RAD), sl = Math.sin(lng0 * RAD), cp = Math.cos(lat0 * RAD), sp = Math.sin(lat0 * RAD);
  const e = -p[0] * sl + p[1] * cl; // east component
  const along = p[0] * cl + p[1] * sl;
  return [e, cp * p[2] - sp * along, sp * p[2] + cp * along];
}
function slerp(a: Vec, b: Vec, t: number): Vec {
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-6) return a;
  const s = Math.sin(omega); const wa = Math.sin((1 - t) * omega) / s; const wb = Math.sin(t * omega) / s;
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb];
}
const arriveZoom = (elapsed: number) => { const t = Math.min(1, Math.max(0, (elapsed - 0.8) / 2.2)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

let landCache: Promise<Vec[][]> | null = null;
function loadLand(): Promise<Vec[][]> {
  landCache ??= fetch('/countries.geojson').then(r => r.json() as Promise<{ features: { geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] }>).then(data => {
    const rings: Vec[][] = [];
    for (const { geometry } of data.features) {
      const polygons = (geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates]) as number[][][][];
      for (const polygon of polygons) {
        const ring = polygon[0]; if (!ring || ring.length < 4) continue;
        const step = Math.max(1, Math.floor(ring.length / 120));
        const out: Vec[] = []; for (let i = 0; i < ring.length; i += step) out.push(unit(ring[i]![1]!, ring[i]![0]!));
        rings.push(out);
      }
    }
    return rings;
  }).catch(() => { landCache = null; return []; });
  return landCache;
}

const palettes: Record<Mood, { ocean: [string, string]; land: string; coast: string; night: string; glow: string }> = {
  dawn: { ocean: ['#cfe6ef', '#8fbccf'], land: '#f3d9c4', coast: '#d9a789', night: '28, 44, 104', glow: 'rgba(255, 176, 140, 0.55)' },
  day: { ocean: ['#d6eef3', '#94c7d6'], land: '#f2e6cf', coast: '#c9b28c', night: '28, 44, 104', glow: 'rgba(150, 210, 230, 0.5)' },
  dusk: { ocean: ['#c9d9ec', '#7e95c4'], land: '#f1d3bf', coast: '#c98f78', night: '34, 36, 110', glow: 'rgba(255, 140, 110, 0.5)' },
  night: { ocean: ['#2b3f66', '#14213d'], land: '#4d5d7d', coast: '#7c8db1', night: '6, 10, 28', glow: 'rgba(120, 150, 255, 0.35)' },
};

export function LandingGlobe({ stops, label, focusStops = false, className = '', theme }: { stops: GlobeStop[]; label: string; focusStops?: boolean; className?: string; theme?: 'light' | 'dark' }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [now, setNow] = useState(() => new Date());
  const home = useMemo(() => homeFromTimeZone(now), []); // eslint-disable-line react-hooks/exhaustive-deps
  const clockMood = moodAt(now.getHours());
  // The app theme wins: dark is always night; light is never night, so the globe stays sunny.
  const mood: Mood = theme === 'dark' ? 'night' : theme === 'light' && clockMood === 'night' ? 'day' : clockMood;
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(id); }, []);

  useEffect(() => {
    const el = canvas.current; if (!el) return;
    const ctx = el.getContext('2d'); if (!ctx) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const colors = palettes[mood];
    const route = stops.slice(0, 12).map(stop => unit(stop.coordinates[0], stop.coordinates[1]));
    const homeVec = unit(home.lat, home.lng);
    // Centre on the visitor's own stops (and zoom in when they sit close together), otherwise on home.
    let target: [number, number] = [home.lat, home.lng]; let zoom = 1;
    if (focusStops && route.length) {
      const sum = route.reduce<Vec>((acc, v) => [acc[0] + v[0], acc[1] + v[1], acc[2] + v[2]], [0, 0, 0]);
      const len = Math.hypot(...sum) || 1; const mid: Vec = [sum[0] / len, sum[1] / len, sum[2] / len];
      target = [Math.asin(mid[2]) / RAD, Math.atan2(mid[1], mid[0]) / RAD];
      const spread = Math.max(...route.map(v => Math.acos(Math.min(1, v[0] * mid[0] + v[1] * mid[1] + v[2] * mid[2]))), 2 * RAD);
      zoom = Math.max(1, Math.min(3.2, 0.3 / Math.sin(spread)));
    }
    const tiltLat = Math.max(-35, Math.min(35, target[0] * 0.8));
    let land: Vec[][] = []; let landAt = 0;
    void loadLand().then(rings => { land = rings; landAt = performance.now(); });
    const shade = document.createElement('canvas'); const S = 120; shade.width = S; shade.height = S;
    const sctx = shade.getContext('2d')!; const image = sctx.createImageData(S, S);
    const stars = Array.from({ length: 70 }, (_, i) => [((i * 97) % 100) / 100, ((i * 53 + 17) % 100) / 100, 0.4 + ((i * 31) % 10) / 16] as const);
    let frame = 0; let visible = true; const start = performance.now();
    let size = 0; let dpr = 1;
    const resize = () => { const box = el.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); size = Math.max(10, Math.min(box.width, box.height)); el.width = Math.round(box.width * dpr); el.height = Math.round(box.height * dpr); };
    resize();
    const observer = new ResizeObserver(() => { resize(); if (reduce) draw(performance.now() + 1e6); });
    observer.observe(el);
    const io = new IntersectionObserver(entries => { visible = entries.some(entry => entry.isIntersecting); if (visible && !reduce) loop(); });
    io.observe(el);

    function draw(t: number) {
      const elapsed = (t - start) / 1000;
      const W = el!.width / dpr, H = el!.height / dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0); ctx!.clearRect(0, 0, W, H);
      const R = size * 0.4 * (1 + (zoom - 1) * arriveZoom(elapsed)); const D = Math.min(R, size * 0.46); const cx = W / 2; const cy = H / 2;
      // Arrive from 70 degrees east, then drift gently around the target.
      const arrive = reduce ? 1 : easeOut(elapsed / 2.6);
      const lng0 = target[1] + 70 * (1 - arrive) + (reduce ? 0 : Math.sin(elapsed / 9) * 12 * arrive);
      const lat0 = tiltLat * (0.6 + 0.4 * arrive);
      // Stars when it's night where the visitor is.
      if (mood === 'night' || mood === 'dusk') {
        for (const [sx, sy, r] of stars) { ctx!.globalAlpha = (mood === 'night' ? 0.8 : 0.35) * (0.6 + 0.4 * Math.sin(elapsed * 1.3 + sx * 40)); ctx!.fillStyle = '#fff'; ctx!.beginPath(); ctx!.arc(sx * W, sy * H, r, 0, Math.PI * 2); ctx!.fill(); }
        ctx!.globalAlpha = 1;
      }
      // Glow and ocean
      const glow = ctx!.createRadialGradient(cx, cy, D * 0.92, cx, cy, D * 1.08); glow.addColorStop(0, colors.glow); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx!.fillStyle = glow; ctx!.beginPath(); ctx!.arc(cx, cy, D * 1.08, 0, Math.PI * 2); ctx!.fill();
      const ocean = ctx!.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R); ocean.addColorStop(0, colors.ocean[0]); ocean.addColorStop(1, colors.ocean[1]);
      ctx!.save(); ctx!.beginPath(); ctx!.arc(cx, cy, D, 0, Math.PI * 2); ctx!.clip();
      ctx!.fillStyle = ocean; ctx!.beginPath(); ctx!.arc(cx, cy, R, 0, Math.PI * 2); ctx!.fill();
      // Land fades in once the outlines arrive.
      if (land.length) {
        ctx!.globalAlpha = reduce ? 1 : easeOut((t - landAt) / 700);
        ctx!.fillStyle = colors.land; ctx!.strokeStyle = colors.coast; ctx!.lineWidth = 0.6;
        ctx!.beginPath();
        for (const ring of land) {
          let any = false; let first = true;
          for (const p of ring) { const v = view(p, lat0, lng0); if (v[2] > 0) any = true; }
          if (!any) continue;
          for (const p of ring) {
            const v = view(p, lat0, lng0);
            let x = v[0], y = v[1];
            if (v[2] < 0) { const k = Math.hypot(x, y) || 1; x /= k; y /= k; }
            const px = cx + x * R, py = cy - y * R;
            if (first) { ctx!.moveTo(px, py); first = false; } else ctx!.lineTo(px, py);
          }
          ctx!.closePath();
        }
        ctx!.fill(); ctx!.stroke(); ctx!.globalAlpha = 1;
      }
      // Night side, shaded per pixel on a small canvas and scaled up smoothly.
      const s = view(unit(...subsolar()), lat0, lng0); const data = image.data;
      const [r, g, b] = colors.night.split(',').map(Number) as [number, number, number];
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const x = (i + 0.5) / S * 2 - 1, y = 1 - (j + 0.5) / S * 2; const d2 = x * x + y * y; const o = (j * S + i) * 4;
        if (d2 > 1) { data[o + 3] = 0; continue; }
        const z = Math.sqrt(1 - d2); const light = x * s[0] + y * s[1] + z * s[2];
        const a = Math.min(1, Math.max(0, (0.08 - light) / 0.22));
        data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = Math.round(a * (mood === 'night' ? 100 : 125));
      }
      sctx.putImageData(image, 0, 0); ctx!.imageSmoothingEnabled = true; ctx!.drawImage(shade, cx - R, cy - R, R * 2, R * 2);
      // Rim light
      const rim = ctx!.createRadialGradient(cx, cy, D * 0.82, cx, cy, D); rim.addColorStop(0, 'rgba(255,255,255,0)'); rim.addColorStop(1, 'rgba(255,255,255,0.28)');
      ctx!.fillStyle = rim; ctx!.fillRect(cx - D, cy - D, D * 2, D * 2);
      ctx!.restore();
      const project = (p: Vec) => { const v = view(p, lat0, lng0); return { x: cx + v[0] * R, y: cy - v[1] * R, front: v[2] > 0.02 }; };
      // Home: a soft pulse where the visitor is.
      const h = project(homeVec);
      if (h.front) {
        const pulse = reduce ? 0.5 : (elapsed % 2.4) / 2.4;
        ctx!.strokeStyle = `rgba(217, 103, 63, ${0.6 * (1 - pulse)})`; ctx!.lineWidth = 2; ctx!.beginPath(); ctx!.arc(h.x, h.y, 5 + pulse * 18, 0, Math.PI * 2); ctx!.stroke();
        ctx!.fillStyle = '#d9673f'; ctx!.beginPath(); ctx!.arc(h.x, h.y, 4.5, 0, Math.PI * 2); ctx!.fill(); ctx!.strokeStyle = '#fffdf8'; ctx!.lineWidth = 2; ctx!.stroke();
      }
      // Route: legs draw in one after another, then the whole thing rests and replays.
      if (route.length) {
        const leg = 0.9; const cycle = 2.6 + route.length * leg + 4;
        const into = reduce ? 1e9 : Math.max(0, ((elapsed - 1.6) % cycle));
        ctx!.lineWidth = 2.5; ctx!.lineCap = 'round'; ctx!.setLineDash([6, 6]); ctx!.lineDashOffset = reduce ? 0 : -elapsed * 14;
        ctx!.strokeStyle = mood === 'night' ? '#ffb38f' : '#d9673f';
        for (let i = 0; i < route.length - 1; i++) {
          const progress = Math.min(1, Math.max(0, (into - i * leg) / leg)); if (!progress) break;
          ctx!.beginPath(); let started = false;
          for (let k = 0; k <= 28 * progress; k++) {
            const p = slerp(route[i]!, route[i + 1]!, k / 28); const lift = 1 + Math.sin(Math.PI * k / 28) * 0.06;
            const v = view([p[0] * lift, p[1] * lift, p[2] * lift], lat0, lng0);
            if (v[2] < 0) { started = false; continue; }
            const px = cx + v[0] * R, py = cy - v[1] * R; if (!started) { ctx!.moveTo(px, py); started = true; } else ctx!.lineTo(px, py);
          }
          ctx!.stroke();
        }
        ctx!.setLineDash([]);
        ctx!.font = '600 11px "DM Sans", system-ui, sans-serif';
        const labelled: { x: number; y: number }[] = []; const labels: { q: { x: number; y: number }; text: string }[] = [];
        route.forEach((p, i) => {
          const shown = Math.min(1, Math.max(0, (into - i * leg) / 0.35)); if (!shown) return;
          const q = project(p); if (!q.front) return;
          const r = 6 * easeOut(shown) * (shown < 1 ? 1 + 0.25 * Math.sin(shown * Math.PI) : 1);
          ctx!.fillStyle = i === 0 ? '#3f5e4f' : '#d9673f'; ctx!.beginPath(); ctx!.arc(q.x, q.y, r, 0, Math.PI * 2); ctx!.fill();
          ctx!.strokeStyle = '#fffdf8'; ctx!.lineWidth = 2; ctx!.stroke();
          if (shown >= 1) labels.push({ q, text: stops[i]!.name });
        });
        // Labels go on top of every pin, skipping any that would collide.
        for (const { q, text } of labels) {
          if (labelled.length >= 5 || !labelled.every(l => Math.abs(l.x - q.x) > 90 || Math.abs(l.y - q.y) > 22)) continue;
          labelled.push(q); const w = ctx!.measureText(text).width;
          // Flip the label to the left of the pin when it would run off the canvas edge.
          const left = q.x + 10 + w + 12 > W - 4 ? q.x - 10 - w - 12 : q.x + 10;
          ctx!.fillStyle = 'rgba(255, 253, 248, 0.92)'; ctx!.beginPath(); ctx!.roundRect(left, q.y - 9, w + 12, 18, 9); ctx!.fill();
          ctx!.fillStyle = '#24302a'; ctx!.fillText(text, left + 6, q.y + 4);
        }
      }
    }
    function loop() {
      cancelAnimationFrame(frame);
      const tick = (t: number) => { if (!visible || document.hidden) return; draw(t); frame = requestAnimationFrame(tick); };
      frame = requestAnimationFrame(tick);
    }
    const onVisible = () => { if (!document.hidden && !reduce) loop(); };
    document.addEventListener('visibilitychange', onVisible);
    if (reduce) { draw(performance.now() + 1e6); void loadLand().then(() => draw(performance.now() + 1e6)); } else loop();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVisible); };
  }, [stops, mood, home]);

  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(now);
  const moodWord = { dawn: 'Sunrise', day: 'Daytime', dusk: 'Evening', night: 'Night' }[clockMood];
  return <figure className={`landing-globe mood-${mood} ${className}`}>
    <canvas ref={canvas} role="img" aria-label={label} />
    <figcaption><span className="landing-globe-dot" />{moodWord} in {home.label} · {time}</figcaption>
  </figure>;
}
