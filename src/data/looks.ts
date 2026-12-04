import { z } from 'zod';

// A drawn traveler's look. Built by hand or pre-filled from a photo; the photo itself is never stored.
export const skinTones = ['#f6d7c3', '#eec2a2', '#dca988', '#c68e6a', '#a86f4c', '#8a5536', '#6b3f27', '#4a2b1b'] as const;
export const hairColors = ['#1d1612', '#3b2619', '#5e3a22', '#8a5a33', '#b5813f', '#d9b26f', '#9a9a9a', '#e8e4dc', '#a33a2b', '#3d4a8a'] as const;
export const hairStyles = ['short', 'long', 'bun', 'curly', 'ponytail', 'buzz', 'bald'] as const;
export const facialHairs = ['none', 'stubble', 'beard', 'mustache'] as const;
export type HairStyle = typeof hairStyles[number];
export type FacialHair = typeof facialHairs[number];
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
export const lookSchema = z.object({
  skin: hex, hair: hex, hairStyle: z.enum(hairStyles), facialHair: z.enum(facialHairs), glasses: z.boolean(),
});
export type Look = z.infer<typeof lookSchema>;
export const defaultLook: Look = { skin: skinTones[2], hair: hairColors[0], hairStyle: 'short', facialHair: 'none', glasses: false };
// Unstyled travelers start different from each other, so a crew of three isn't three copies of one person (T-031).
const starters: Look[] = [
  { skin: skinTones[2], hair: hairColors[0], hairStyle: 'long', facialHair: 'none', glasses: false },
  { skin: skinTones[3], hair: hairColors[1], hairStyle: 'short', facialHair: 'none', glasses: false },
  { skin: skinTones[1], hair: hairColors[2], hairStyle: 'bun', facialHair: 'none', glasses: true },
  { skin: skinTones[4], hair: hairColors[0], hairStyle: 'curly', facialHair: 'none', glasses: false },
  { skin: skinTones[2], hair: hairColors[3], hairStyle: 'ponytail', facialHair: 'none', glasses: false },
];
export function starterLook(index: number): Look { return starters[((index % starters.length) + starters.length) % starters.length]!; }
export const hairStyleLabels: Record<HairStyle, string> = { short: 'Short', long: 'Long', bun: 'Bun', curly: 'Curly', ponytail: 'Ponytail', buzz: 'Buzz cut', bald: 'Bald' };
export const facialHairLabels: Record<FacialHair, string> = { none: 'None', stubble: 'Stubble', beard: 'Beard', mustache: 'Mustache' };

type Rgb = [number, number, number];
const toRgb = (color: string): Rgb => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)) as Rgb;
const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function nearest<T extends string>(rgb: Rgb, palette: readonly T[]): T {
  return palette.reduce((best, color) => distance(rgb, toRgb(color)) < distance(rgb, toRgb(best)) ? color : best, palette[0]!);
}
function median(pixels: Rgb[]): Rgb {
  if (!pixels.length) return [128, 128, 128];
  const pick = (c: 0 | 1 | 2) => [...pixels].sort((a, b) => a[c] - b[c])[Math.floor(pixels.length / 2)]![c];
  return [pick(0), pick(1), pick(2)];
}
// Reads skin tone from the cheeks and hair colour from the band above the forehead of a face
// framed in a square (as the face cropper produces), then snaps both to the drawing palette.
export function lookFromPixels(data: Uint8ClampedArray, size: number, base: Look = defaultLook): Look {
  const region = (x0: number, x1: number, y0: number, y1: number): Rgb[] => {
    const out: Rgb[] = [];
    for (let y = Math.floor(y0 * size); y < Math.floor(y1 * size); y++) for (let x = Math.floor(x0 * size); x < Math.floor(x1 * size); x++) {
      const i = (y * size + x) * 4; out.push([data[i]!, data[i + 1]!, data[i + 2]!]);
    }
    return out;
  };
  const skin = median([...region(0.28, 0.4, 0.5, 0.66), ...region(0.6, 0.72, 0.5, 0.66)]);
  const hair = median(region(0.3, 0.7, 0.04, 0.16));
  // Hair the same colour as skin means a bald head or a forehead in frame.
  const bald = distance(hair, skin) < 40;
  return { ...base, skin: nearest(skin, skinTones), hair: bald ? base.hair : nearest(hair, hairColors), ...(bald && base.hairStyle !== 'bald' ? { hairStyle: 'buzz' as const } : {}) };
}
