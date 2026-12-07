import type { FaceLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision';
import { hairColors, nearest, skinTones, type FacialHair, type HairStyle, type Look } from '@/data/looks';

// Reads a traveler's look from a photo, entirely in the browser: MediaPipe's face landmarker
// finds the face, its hair segmenter finds the hair, and simple measurements on those pick
// skin tone, hair colour, hair style and facial hair. Nothing is uploaded and the photo is
// never stored. Models load only the first time someone matches a face (about 4.5 MB).
const VERSION = '1.2.3';
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const HAIR_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/latest/hair_segmenter.tflite';
const S = 384;

type Rgb = [number, number, number];
export interface FaceReading { look: Look; found: boolean; measures: Record<string, number> }

let models: Promise<{ face: FaceLandmarker; hair: ImageSegmenter }> | null = null;
function loadModels() {
  models ??= (async () => {
    const vision = await import('@mediapipe/tasks-vision');
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM);
    const [face, hair] = await Promise.all([
      vision.FaceLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 6 }),
      vision.ImageSegmenter.createFromOptions(fileset, { baseOptions: { modelAssetPath: HAIR_MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false }),
    ]);
    return { face, hair };
  })().catch(error => { models = null; throw error; });
  return models;
}
// Start fetching the models as soon as someone picks a photo, so matching feels instant.
export function warmFaceModels() { void loadModels().catch(() => {}); }

const luminance = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b;
function median(pixels: Rgb[]): Rgb {
  if (!pixels.length) return [128, 128, 128];
  const pick = (c: 0 | 1 | 2) => [...pixels].sort((a, b) => a[c] - b[c])[Math.floor(pixels.length / 2)]![c];
  return [pick(0), pick(1), pick(2)];
}

// Grey and black hair have almost no colour, so judge them by lightness; everything else by nearest colour.
function hairColorOf(rgb: Rgb): string {
  const chroma = Math.max(...rgb) - Math.min(...rgb); const light = luminance(rgb);
  if (chroma < 24) return light < 60 ? hairColors[0] : light < 92 ? hairColors[1] : light < 190 ? hairColors[6] : hairColors[7];
  return nearest(rgb, hairColors);
}
// cx, cy and r are the face circle from the cropper, in image pixels. The analysis looks at a
// wider square around it so long hair, buns and beards are in view.
export async function readLookFromPhoto(image: CanvasImageSource & { naturalWidth?: number; width: number | SVGAnimatedLength }, cx: number, cy: number, r: number, base: Look): Promise<FaceReading> {
  const { face, hair } = await loadModels();
  const side = r * 5; const x0 = cx - side / 2; const y0 = cy + r * 0.9 - side / 2;
  const canvas = document.createElement('canvas'); canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#7f7f7f'; ctx.fillRect(0, 0, S, S);
  ctx.drawImage(image, x0, y0, side, side, 0, 0, S, S);
  const pixels = ctx.getImageData(0, 0, S, S).data;
  const at = (x: number, y: number): Rgb => { const i = (Math.round(Math.min(S - 1, Math.max(0, y))) * S + Math.round(Math.min(S - 1, Math.max(0, x)))) * 4; return [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!]; };
  // In a group photo the crop can hold several faces: use the one nearest the circle's centre.
  const centre = { x: S / 2, y: (r * 1.6) / side * S };
  const marks = face.detect(canvas).faceLandmarks.sort((a, b) => Math.hypot(a[1]!.x * S - centre.x, a[1]!.y * S - centre.y) - Math.hypot(b[1]!.x * S - centre.x, b[1]!.y * S - centre.y))[0];
  if (!marks) return { look: base, found: false, measures: {} };
  const p = (i: number) => ({ x: marks[i]!.x * S, y: marks[i]!.y * S });
  const patch = (x: number, y: number, rad: number): Rgb[] => { const out: Rgb[] = []; for (let dy = -rad; dy <= rad; dy += 1) for (let dx = -rad; dx <= rad; dx += 1) out.push(at(x + dx, y + dy)); return out; };

  const top = p(10), chin = p(152), left = p(234), right = p(454);
  const faceW = Math.abs(right.x - left.x); const faceH = chin.y - top.y; const unit = Math.max(4, faceW / 14);
  const cheekL = p(205), cheekR = p(425);
  const cheeks = [...patch(cheekL.x, cheekL.y, unit * 0.8), ...patch(cheekR.x, cheekR.y, unit * 0.8)];
  const skin = median(cheeks); const skinL = luminance(skin);

  // Hair mask (category 1 = hair), sampled at the analysis size.
  const result = hair.segment(canvas);
  const mask = result.categoryMask; const mw = mask?.width ?? S; const mh = mask?.height ?? S;
  const bytes = mask?.getAsUint8Array() ?? new Uint8Array(mw * mh); mask?.close();
  const isHair = (x: number, y: number) => bytes[Math.floor(y * mh / S) * mw + Math.floor(x * mw / S)] === 1;
  const mouthY = (p(61).y + p(291).y) / 2; let count = 0, above = 0, below = 0, beside = 0, topY = S, minX = S, maxX = 0; const hairPixels: Rgb[] = [];
  for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) {
    if (!isHair(x, y)) continue;
    count++;
    if (y < top.y) { above++; if (Math.abs(x - (left.x + right.x) / 2) < faceW) topY = Math.min(topY, y); }
    if (y > chin.y + faceH * 0.1 && (x < left.x + faceW * 0.1 || x > right.x - faceW * 0.1)) below++;
    if (y > mouthY && y < chin.y + faceH * 0.25 && (x < left.x - faceW * 0.04 || x > right.x + faceW * 0.04)) beside++;
    if (y < chin.y) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    if ((x + y) % 6 === 0) hairPixels.push(at(x, y));
  }
  const faceArea = (faceW * faceH) / 4; // samples are every 2px in both directions
  const area = count / faceArea; const longness = below / faceArea; const sides = beside / faceArea; const crown = topY < S ? (top.y - topY) / faceH : 0; const spread = maxX > minX ? (maxX - minX) / faceW : 0;
  const dist = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const strands = hairPixels.filter(px => luminance(px) < 235 && dist(px, skin) > 45);
  const hairRgb = median(strands.length > 20 ? strands : hairPixels);
  let hairStyle: HairStyle;
  if (area < 0.08) hairStyle = 'bald';
  else if (longness > 0.1 || sides > 0.08) hairStyle = 'long';
  else if (crown > 0.55 && spread < 1.5) hairStyle = 'bun';
  else if (crown < 0.22 && area < 0.45) hairStyle = 'buzz';
  else if (spread > 1.75) hairStyle = 'curly';
  else hairStyle = 'short';

  // Facial hair: how much darker the chin and upper lip are than the cheeks.
  const lipTop = p(0), underNose = p(164), lipBottom = p(17);
  const chinPatch = patch((lipBottom.x + chin.x) / 2, (lipBottom.y + chin.y) / 2, unit * 0.7);
  const jaw = [...patch(p(172).x, p(172).y - unit * 0.6, unit * 0.5), ...patch(p(397).x, p(397).y - unit * 0.6, unit * 0.5)];
  const lip = patch((lipTop.x + underNose.x) / 2, (lipTop.y + underNose.y) / 2, unit * 0.35);
  const chinRatio = luminance(median(chinPatch)) / (skinL || 1); const jawRatio = luminance(median(jaw)) / (skinL || 1); const lipRatio = luminance(median(lip)) / (skinL || 1);
  let facialHair: FacialHair = 'none';
  if (chinRatio < 0.62 && jawRatio < 0.75) facialHair = 'beard';
  else if (chinRatio < 0.86 && lipRatio < 0.82) facialHair = 'stubble';
  else if (lipRatio < 0.68) facialHair = 'mustache';

  const look: Look = { ...base, skin: nearest(skin, skinTones), hair: hairStyle === 'bald' ? base.hair : hairColorOf(hairRgb), hairStyle, facialHair };
  return { look, found: true, measures: { hairR: hairRgb[0], hairG: hairRgb[1], hairB: hairRgb[2], strands: strands.length, area, longness, sides, crown, spread, chinRatio, jawRatio, lipRatio } };
}

// Every face in a photo, as circles the cropper can jump to (largest first).
export async function findFaces(image: CanvasImageSource & { width: number | SVGAnimatedLength }, width: number, height: number): Promise<{ cx: number; cy: number; r: number }[]> {
  const { face } = await loadModels();
  const scale = Math.min(1, 1024 / Math.max(width, height));
  const canvas = document.createElement('canvas'); canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return face.detect(canvas).faceLandmarks.map(marks => {
    const xs = marks.map(m => m.x * width), ys = marks.map(m => m.y * height);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, r: Math.max(maxX - minX, maxY - minY) * 0.62 };
  }).sort((a, b) => b.r - a.r);
}
