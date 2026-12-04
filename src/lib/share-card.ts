import { inTravelOrder } from '@/data/books';
import { categories, formatDate, verdictLabels, type Memory } from '@/data/journey';
import { regionOf } from '@/data/regions';

// A 1080x1920 story image (Instagram Stories / WhatsApp Status size), drawn on the device.
// Everything comes from the places themselves: no map tiles, so the canvas never gets tainted
// and the image works offline.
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
  if (input.view === 'route') await drawRoute(ctx, inTravelOrder(input.places), top);
  else drawPicks(ctx, input.places, top);
  // Footer
  ctx.fillStyle = green; ctx.fillRect(0, H - 170, W, 170);
  ctx.fillStyle = card; ctx.font = `60px ${serif}`; ctx.fillText('WanderMe.', 90, H - 75);
  ctx.font = `30px ${sans}`; ctx.textAlign = 'right'; ctx.fillText(fit(ctx, input.link, 520), W - 90, H - 80); ctx.textAlign = 'left';
  return canvas;
}

async function drawRoute(ctx: CanvasRenderingContext2D, stops: Memory[], top: number) {
  const box = { x: 150, y: top + 60, w: W - 300, h: 640 };
  rounded(ctx, 60, top, W - 120, 760, 28); ctx.fillStyle = card; ctx.fill();
  ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke();
  const shown = stops.slice(0, 12);
  const pts = projectStops(shown.map(place => place.coordinates), box);
  ctx.setLineDash([18, 14]); ctx.strokeStyle = accent; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.setLineDash([]);
  pts.forEach(([x, y], i) => {
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fillStyle = i === 0 ? green : accent; ctx.fill();
    ctx.strokeStyle = card; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = card; ctx.font = `700 28px ${sans}`; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), x, y + 10); ctx.textAlign = 'left';
  });
  // Stop list
  let y = top + 860;
  const rows = Math.min(shown.length, 6);
  for (let i = 0; i < rows; i++) {
    const place = shown[i]!;
    ctx.fillStyle = i === 0 ? green : accent; ctx.beginPath(); ctx.arc(110, y - 12, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = card; ctx.font = `700 22px ${sans}`; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), 110, y - 4); ctx.textAlign = 'left';
    ctx.fillStyle = ink; ctx.font = `44px ${serif}`; ctx.fillText(fit(ctx, place.place, 560), 160, y);
    ctx.fillStyle = muted; ctx.font = `28px ${sans}`; ctx.textAlign = 'right'; ctx.fillText(formatDate(place.date), W - 90, y - 4); ctx.textAlign = 'left';
    ctx.font = `26px ${sans}`; ctx.fillText(fit(ctx, [regionOf(place), place.country].filter(Boolean).join(', '), 560), 160, y + 38);
    y += 112;
  }
  if (stops.length > rows) { ctx.fillStyle = muted; ctx.font = `italic 30px ${sans}`; ctx.fillText(`+ ${stops.length - rows} more ${stops.length - rows === 1 ? 'stop' : 'stops'}`, 160, y); }
  const photo = stops.find(place => place.photo)?.photo;
  if (photo) {
    const image = await loadImage(photo);
    if (image) {
      ctx.save(); ctx.translate(W - 330, top - 40); ctx.rotate(0.06);
      ctx.fillStyle = card; ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 24; ctx.fillRect(0, 0, 260, 300); ctx.shadowBlur = 0;
      const side = Math.min(image.width, image.height);
      ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 18, 18, 224, 224);
      ctx.restore();
    }
  }
}

function drawPicks(ctx: CanvasRenderingContext2D, places: Memory[], top: number) {
  const rank = { 'Must Visit': 0, 'Worth It': 1, Skip: 3 } as const;
  const sorted = [...places].filter(place => place.verdict !== 'Skip').sort((a, b) => (rank[a.verdict ?? 'Worth It'] - rank[b.verdict ?? 'Worth It']) || categories.indexOf(a.category) - categories.indexOf(b.category));
  let y = top + 40;
  const shown = sorted.slice(0, 8);
  shown.forEach(place => {
    rounded(ctx, 60, y, W - 120, 132, 22); ctx.fillStyle = card; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = accent; ctx.font = `700 22px ${sans}`; ctx.fillText(place.category.toUpperCase(), 100, y + 44);
    ctx.fillStyle = ink; ctx.font = `46px ${serif}`; ctx.fillText(fit(ctx, place.place, 600), 100, y + 100);
    if (place.verdict) { ctx.font = `600 28px ${sans}`; ctx.fillStyle = place.verdict === 'Must Visit' ? accent : green; ctx.textAlign = 'right'; ctx.fillText(verdictLabels[place.verdict], W - 100, y + 82); ctx.textAlign = 'left'; }
    y += 156;
  });
  if (sorted.length > shown.length) { ctx.fillStyle = muted; ctx.font = `italic 30px ${sans}`; ctx.fillText(`+ ${sorted.length - shown.length} more on the map`, 100, y + 30); }
  if (!shown.length) { ctx.fillStyle = muted; ctx.font = `36px ${sans}`; ctx.fillText('No picks yet.', 100, y + 60); }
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
