import type { Memory } from '@/data/journey';
import { parseSharePayload, placesInRegion, regionOf, type ShareMeta } from '@/data/regions';

// Share links carry the places in the address itself (after #), so nothing is uploaded and the
// friend needs no account. Newer links are compressed ("#z=") and carry a small photo per place,
// up to a budget, because the photo is why anyone opens a travel link. Older "#recs=" links still open.
const LINK_LIMIT = 60_000;
const PHOTO_BUDGET = 42_000;

export type Thumbnailer = (src: string, side: number, quality: number) => Promise<string>;

// Shrinks a saved photo to a small JPEG. Photos are already on this device as data URLs.
export const thumbnail: Thumbnailer = (src, side, quality) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => {
    const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d'); if (!context) { reject(new Error('No canvas')); return; }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    resolve(canvas.toDataURL('image/jpeg', quality));
  };
  image.onerror = () => reject(new Error('Photo could not be read'));
  image.src = src;
});

const toBase64Url = (bytes: Uint8Array) => { let text = ''; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const writer = stream.writable.getWriter(); void writer.write(bytes as BufferSource).catch(() => {}); void writer.close().catch(() => {});
  const reader = stream.readable.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); size += value.length; if (size > 2_000_000) throw new Error('This recommendation link is too large.'); }
  const out = new Uint8Array(size); let at = 0; for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
}
const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

// Photos for the link: app pictures keep their short path, the user's own photos become small
// thumbnails in travel order until the budget runs out. The rest show the category icon.
async function linkPhotos(places: Memory[], make: Thumbnailer): Promise<Map<string, string>> {
  const photos = new Map<string, string>(); let used = 0;
  for (const place of places) {
    if (!place.photo) continue;
    if (!place.photo.startsWith('data:')) { if (/^\/(?!\/)/.test(place.photo)) photos.set(place.id, place.photo); continue; }
    for (const [side, quality] of [[220, 0.5], [140, 0.45]] as const) {
      const small = await make(place.photo, side, quality).catch(() => '');
      if (small && used + small.length <= PHOTO_BUDGET) { photos.set(place.id, small); used += small.length; break; }
    }
  }
  return photos;
}

export interface PackedLink { hash: string; photos: number; withPhotos: number }
export async function packShare(places: Memory[], region: string, meta: ShareMeta, { photos = true, make = thumbnail }: { photos?: boolean; make?: Thumbnailer } = {}): Promise<PackedLink> {
  const selected = placesInRegion(places, region);
  if (!selected.length) throw new Error(region.trim() ? 'There are no recommendations in this region yet.' : 'Add a place before sharing your map.');
  if (selected.length > 200) throw new Error(region.trim() ? 'This collection is too large for one link. Share a smaller region.' : 'Your map is too large for one link. Share a region instead.');
  const pictures = photos ? await linkPhotos(selected, make) : new Map<string, string>();
  const payload = JSON.stringify({ version: 1, ...(meta.from ? { from: meta.from.slice(0, 40) } : {}), ...(meta.book ? { book: meta.book.slice(0, 100) } : {}), ...(meta.view ? { view: meta.view } : {}), ...(meta.ordered ? { ordered: true } : {}),
    // Who went where stays in the book: friends' names don't travel in a public link.
    places: selected.map(({ who: _who, ...place }) => ({ ...place, region: regionOf(place), photo: pictures.get(place.id) ?? '' })) });
  const hash = canCompress() ? `z=${toBase64Url(await pipe(new TextEncoder().encode(payload), new CompressionStream('deflate-raw')))}` : new URLSearchParams({ recs: payload }).toString();
  if (hash.length > LINK_LIMIT) throw new Error('This collection is too large for one link. Turn off photos or share a smaller region.');
  return { hash, photos: [...pictures.values()].filter(Boolean).length, withPhotos: selected.filter(place => place.photo).length };
}

// Reads either link format. Returns null when the address carries no shared places.
export async function unpackShare(hash: string): Promise<{ places: Memory[]; meta: ShareMeta } | null> {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const packed = params.get('z'); const legacy = params.get('recs');
  if (packed === null && legacy === null) return null;
  const raw = packed !== null ? new TextDecoder().decode(await pipe(fromBase64Url(packed.slice(0, LINK_LIMIT)), new DecompressionStream('deflate-raw'))) : legacy!;
  if (raw.length > 400_000 || (legacy !== null && legacy.length > LINK_LIMIT)) throw new Error('This recommendation link is too large.');
  const result = parseSharePayload(raw);
  // Only images travel in a link: drop anything else a hand-edited link might put in photo.
  return { meta: result.meta, places: result.places.map(place => ({ ...place, photo: place.photo.startsWith('data:image/jpeg') || /^\/(?!\/)/.test(place.photo) ? place.photo : '' })) };
}

// A friend's picks, copied into a new planning book of their own: fresh ids, the friend's notes
// kept as the story, and the date moved to the trip so it reads as a plan, not a past visit.
export function picksToPlan(places: Memory[], from: string | undefined, date: string): Memory[] {
  return places.map(place => ({ ...place, id: crypto.randomUUID(), date, tag: from ? `From ${from}` : 'From a friend' }));
}
