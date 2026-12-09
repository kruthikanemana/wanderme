import { categories, formatDate, verdictLabels, type Memory } from '@/data/journey';
import { regionOf } from '@/data/regions';

// A 1080x1920 story image (Instagram Stories / WhatsApp Status size), drawn on the device.
// Everything is drawn from the places and our own country outlines: no map tiles, so the canvas
// never gets tainted and the image works offline.
export type ShareView = 'route' | 'picks';
export interface ShareCardInput { places: Memory[]; view: ShareView; title: string; subtitle: string; link: string }

const W = 1080; const H = 1920;
const ink = '#24302a'; const muted = '#6f746c'; const paper = '#f7f0e5'; const card = '#fffdf8';
const accent = '#d9673f'; const green = '#3f5e4f'; const line = '#e4d9c8';
const serif = '"DM Serif Display", Georgia, serif'; const sans = '"DM Sans", system-ui, sans-serif';

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number): string[] {
  const out: string[] = []; let current = '';
  for (const word of text.split(/\s+/)) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > max && current) { out.push(current); current = word; if (out.length === lines) break; }
    else current = next;
  }
  if (out.length < lines && current) out.push(current);
  if (out.length === lines && text.length > out.join(' ').length) out[lines - 1] = fit(ctx, `${out[lines - 1]}…`, max);
  return out;
}
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => resolve(null); image.src = src; });
}
function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// Project the stops into a box, keeping their real shape (longitude squeezed by latitude).
export function projectStops(points: [number, number][], box: { x: number; y: number; w: number; h: number }): [number, number][] {
  if (!points.length) return [];
  const midLat = points.reduce((sum, [lat]) => sum + lat, 0) / points.length;
  const k = Math.cos(midLat * Math.PI / 180);
  const xs = points.map(([, lng]) => lng * k); const ys = points.map(([lat]) => -lat);
  const minX = Math.min(...xs); const maxX = Math.max(...xs); const minY = Math.min(...ys); const maxY = Math.max(...ys);
  const spanX = maxX - minX || 1; const spanY = maxY - minY || 1;
  const scale = Math.min(box.w / spanX, box.h / spanY);
  const offX = box.x + (box.w - spanX * scale) / 2; const offY = box.y + (box.h - spanY * scale) / 2;
  return xs.map((x, i) => points.length === 1 ? [box.x + box.w / 2, box.y + box.h / 2] : [offX + (x - minX) * scale, offY + (ys[i]! - minY) * scale]);
}

// Built-in categories first in their usual order, your own after.
const catRank = (category: string) => { const at = (categories as readonly string[]).indexOf(category); return at < 0 ? categories.length : at; };
export async function drawShareCard(input: ShareCardInput): Promise<HTMLCanvasElement> {
  if (document.fonts?.ready) await document.fonts.ready;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('This browser can’t draw the share image.');
  ctx.fillStyle = paper; ctx.fillRect(0, 0, W, H);
  // Header
  ctx.fillStyle = accent; ctx.font = `700 30px ${sans}`; ctx.fillText(input.view === 'route' ? 'MY ROUTE' : 'MY PICKS', 90, 150);
  ctx.fillStyle = ink; ctx.font = `92px ${serif}`;
  wrap(ctx, input.title, W - 180, 2).forEach((text, i) => ctx.fillText(text, 90, 260 + i * 100));
  const titleLines = Math.min(2, wrap(ctx, input.title, W - 180, 2).length);
  ctx.fillStyle = muted; ctx.font = `36px ${sans}`; ctx.fillText(fit(ctx, input.subtitle, W - 180), 90, 260 + titleLines * 100 + 10);
  const top = 260 + titleLines * 100 + 70;
  if (input.view === 'route') await drawRoute(ctx, input.places, top); // already in journey order
  else await drawPicks(ctx, input.places, top);
  // Footer
  ctx.fillStyle = green; ctx.fillRect(0, H - 170, W, 170);
  ctx.fillStyle = card; ctx.font = `60px ${serif}`; ctx.fillText('WanderMe.', 90, H - 75);
  ctx.font = `30px ${sans}`; ctx.textAlign = 'right'; ctx.fillText(fit(ctx, input.link, 520), W - 90, H - 80); ctx.textAlign = 'left';
  return canvas;
}

// Country outlines, from the same file the globe uses (same origin, so the canvas stays shareable).
type Ring = [number, number][];
let outlines: Promise<Ring[]> | null = null;
function loadOutlines(): Promise<Ring[]> {
  outlines ??= fetch(`${import.meta.env.BASE_URL}countries.geojson`).then(response => response.ok ? response.json() : { features: [] }).then((data: { features: { geometry: { type: string; coordinates: unknown } | null }[] }) => {
    const rings: Ring[] = [];
    for (const feature of data.features) {
      const geometry = feature.geometry; if (!geometry) continue;
      const polygons = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : []) as Ring[][];
      for (const polygon of polygons) if (polygon[0]) rings.push(polygon[0]);
    }
    return rings;
  }).catch(() => { outlines = null; return []; });
  return outlines;
}
// A flat map view around the stops: padded so a one-city trip still shows its coast and neighbours.
function mapView(points: [number, number][], box: { x: number; y: number; w: number; h: number }) {
  const lats = points.map(([lat]) => lat); const lngs = points.map(([, lng]) => lng);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2; const k = Math.cos(midLat * Math.PI / 180);
  const cx = (Math.min(...lngs) + Math.max(...lngs)) / 2 * k; const cy = -midLat;
  const span = Math.max((Math.max(...lngs) - Math.min(...lngs)) * k, Math.max(...lats) - Math.min(...lats), 1.2) * 1.45;
  const scale = Math.min(box.w, box.h) / span;
  return { project: (lat: number, lng: number): [number, number] => [box.x + box.w / 2 + (lng * k - cx) * scale, box.y + box.h / 2 + (-lat - cy) * scale], k, scale };
}

async function polaroid(ctx: CanvasRenderingContext2D, src: string, x: number, y: number, side: number, tilt: number) {
  const image = await loadImage(src); if (!image) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  ctx.fillStyle = card; ctx.shadowColor = 'rgba(0,0,0,0.2)'; ctx.shadowBlur = 26; ctx.fillRect(0, 0, side + 36, side + 76); ctx.shadowBlur = 0;
  const crop = Math.min(image.width, image.height);
  ctx.drawImage(image, (image.width - crop) / 2, (image.height - crop) / 2, crop, crop, 18, 18, side, side);
  ctx.restore();
}

async function drawRoute(ctx: CanvasRenderingContext2D, stops: Memory[], top: number) {
  const frame = { x: 60, y: top, w: W - 120, h: 760 };
  const shown = stops.slice(0, 12);
  const view = mapView(shown.map(place => place.coordinates), { x: frame.x + 40, y: frame.y + 40, w: frame.w - 80, h: frame.h - 80 });
  // The map: sea, land and borders, clipped to a rounded frame.
  ctx.save(); rounded(ctx, frame.x, frame.y, frame.w, frame.h, 28); ctx.clip();
  ctx.fillStyle = '#cfe6ee'; ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
  const rings = await loadOutlines();
  ctx.fillStyle = '#fbf3e4'; ctx.strokeStyle = '#e3d3bd'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
  for (const ring of rings) {
    const pts = ring.map(([lng, lat]) => view.project(lat, lng));
    if (pts.every(([x]) => x < frame.x) || pts.every(([x]) => x > frame.x + frame.w) || pts.every(([, y]) => y < frame.y) || pts.every(([, y]) => y > frame.y + frame.h)) continue;
    ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  rounded(ctx, frame.x, frame.y, frame.w, frame.h, 28); ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke();
  // The route, then numbered stops on top.
  const pts = shown.map(place => view.project(place.coordinates[0], place.coordinates[1]));
  ctx.setLineDash([18, 14]); ctx.strokeStyle = accent; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.setLineDash([]);
  pts.forEach(([x, y], i) => {
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fillStyle = i === 0 ? green : accent; ctx.fill();
    ctx.strokeStyle = card; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = card; ctx.font = `700 28px ${sans}`; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), x, y + 10); ctx.textAlign = 'left';
  });
  // Up to two photos pinned to the map corners, like postcards on a desk.
  const photos = shown.filter(place => place.photo).slice(0, 2);
  if (photos[0]) await polaroid(ctx, photos[0].photo, W - 320, top - 50, 220, 0.07);
  if (photos[1]) await polaroid(ctx, photos[1].photo, 40, top + 520, 190, -0.08);
  // Stop list with each verdict stamp and a line of the story.
  let y = top + 850;
  const tall = shown.length <= 2 || (shown.length === 3 && shown.every(place => place.story.length < 80));
  const room = Math.floor((H - 170 - 60 - y) / (tall ? 190 : 112)) + 1;
  const rows = Math.min(shown.length, room, shown.length > room ? room - 1 : room);
  for (let i = 0; i < rows; i++) {
    const place = shown[i]!;
    ctx.fillStyle = i === 0 ? green : accent; ctx.beginPath(); ctx.arc(110, y - 12, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = card; ctx.font = `700 22px ${sans}`; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), 110, y - 4); ctx.textAlign = 'left';
    ctx.fillStyle = ink; ctx.font = `44px ${serif}`; ctx.fillText(fit(ctx, place.place, place.verdict ? 520 : 640), 160, y);
    if (place.verdict) stamp(ctx, verdictLabels[place.verdict], W - 90, y - 16, place.verdict === 'Must Visit' ? accent : green, 24);
    ctx.fillStyle = muted; ctx.font = `26px ${sans}`;
    ctx.fillText(fit(ctx, [formatDate(place.date), regionOf(place), place.country].filter((part, at, all) => part && all.indexOf(part) === at).join(' · '), W - 260), 160, y + 38);
    if (tall && place.story) { ctx.fillStyle = ink; ctx.font = `italic 28px ${sans}`; wrap(ctx, `“${place.story}”`, W - 260, 2).forEach((text, n) => ctx.fillText(text, 160, y + 82 + n * 38)); }
    y += tall && place.story ? 190 : 112;
  }
  if (stops.length > rows) { ctx.fillStyle = muted; ctx.font = `italic 30px ${sans}`; ctx.fillText(`+ ${stops.length - rows} more ${stops.length - rows === 1 ? 'stop' : 'stops'}`, 160, y); }
}

// A rubber-stamp verdict, like the one on the memory card. Right-aligned at x.
function stamp(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size: number) {
  ctx.save(); ctx.font = `800 ${size}px ${sans}`; const label = text.toUpperCase(); const w = ctx.measureText(label).width + size * 1.2; const h = size * 1.8;
  ctx.translate(x - w / 2, y); ctx.rotate(-0.05);
  rounded(ctx, -w / 2, -h / 2, w, h, 8); ctx.fillStyle = card; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, 2);
  ctx.restore();
}
function categoryPanel(ctx: CanvasRenderingContext2D, place: Memory, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#f6d7b8'); g.addColorStop(1, '#e9b48f');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = `700 ${Math.round(Math.min(w, h) / 7)}px ${sans}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(place.category.toUpperCase(), x + w / 2, y + h / 2); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
async function photoInto(ctx: CanvasRenderingContext2D, place: Memory, x: number, y: number, w: number, h: number) {
  const image = place.photo ? await loadImage(place.photo) : null;
  if (!image) { categoryPanel(ctx, place, x, y, w, h); return; }
  const scale = Math.max(w / image.width, h / image.height); const sw = w / scale; const sh = h / scale;
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
}

// Picks: the best place as a big postcard (photo, stamp, story), then the rest as small cards.
async function drawPicks(ctx: CanvasRenderingContext2D, places: Memory[], top: number) {
  const rank = { 'Must Visit': 0, 'Worth It': 1, Skip: 3 } as const;
  const sorted = [...places].filter(place => place.verdict !== 'Skip').sort((a, b) => (rank[a.verdict ?? 'Worth It'] - rank[b.verdict ?? 'Worth It']) || Number(!!b.photo) - Number(!!a.photo) || catRank(a.category) - catRank(b.category));
  const bottom = H - 170 - 40;
  const hero = sorted[0];
  if (!hero) { ctx.fillStyle = muted; ctx.font = `36px ${sans}`; ctx.fillText('No picks yet.', 100, top + 60); return; }
  const rest = sorted.slice(1);
  const photoH = rest.length ? 560 : 700;
  const x = 60, w = W - 120;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.12)'; ctx.shadowBlur = 30; rounded(ctx, x, top, w, photoH + (rest.length ? 250 : 520), 30); ctx.fillStyle = card; ctx.fill(); ctx.restore();
  ctx.save(); rounded(ctx, x + 20, top + 20, w - 40, photoH, 22); ctx.clip(); await photoInto(ctx, hero, x + 20, top + 20, w - 40, photoH); ctx.restore();
  if (hero.verdict) stamp(ctx, verdictLabels[hero.verdict], x + w - 40, top + photoH - 30, hero.verdict === 'Must Visit' ? accent : green, 34);
  let y = top + photoH + 90;
  ctx.fillStyle = accent; ctx.font = `700 24px ${sans}`; ctx.fillText(`${hero.category.toUpperCase()} · ${[regionOf(hero), hero.country].filter(Boolean).join(', ').toUpperCase()}`.slice(0, 60), x + 40, y - 20);
  ctx.fillStyle = ink; ctx.font = `64px ${serif}`; ctx.fillText(fit(ctx, hero.place, w - 80), x + 40, y + 50);
  ctx.font = `italic 32px ${sans}`;
  const storyLines = rest.length ? 2 : 7;
  if (hero.story) wrap(ctx, `“${hero.story}”`, w - 80, storyLines).forEach((text, n) => ctx.fillText(text, x + 40, y + 110 + n * 44));
  y = top + photoH + (rest.length ? 250 : 520) + 30;
  // Smaller cards for the rest, as many as fit.
  const rowH = 150; const fitRows = Math.max(0, Math.floor((bottom - y) / (rowH + 18)));
  const shown = rest.slice(0, fitRows);
  for (const place of shown) {
    rounded(ctx, x, y, w, rowH, 22); ctx.fillStyle = card; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); rounded(ctx, x + 14, y + 14, rowH - 28, rowH - 28, 16); ctx.clip(); await photoInto(ctx, place, x + 14, y + 14, rowH - 28, rowH - 28); ctx.restore();
    ctx.fillStyle = accent; ctx.font = `700 20px ${sans}`; ctx.fillText(place.category.toUpperCase(), x + rowH + 10, y + 46);
    ctx.fillStyle = ink; ctx.font = `42px ${serif}`; ctx.fillText(fit(ctx, place.place, place.verdict ? 440 : 680), x + rowH + 10, y + 96);
    if (place.story) { ctx.fillStyle = muted; ctx.font = `24px ${sans}`; ctx.fillText(fit(ctx, place.story, place.verdict ? 440 : 680), x + rowH + 10, y + 130); }
    if (place.verdict) stamp(ctx, verdictLabels[place.verdict], x + w - 30, y + rowH / 2, place.verdict === 'Must Visit' ? accent : green, 22);
    y += rowH + 18;
  }
  if (rest.length > shown.length) { ctx.fillStyle = muted; ctx.font = `italic 30px ${sans}`; ctx.fillText(`+ ${rest.length - shown.length} more on the map`, x + 40, Math.min(y + 30, bottom + 20)); }
}

// Hand the image to the phone's share sheet (Instagram, WhatsApp...) when it can take files; otherwise download it.
export async function shareOrDownload(canvas: HTMLCanvasElement, fileName: string, text: string, url: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Couldn’t make the image.');
  const file = new File([blob], fileName, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text, url }); return 'shared'; }
    catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'; }
  }
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = fileName;
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  return 'downloaded';
}
