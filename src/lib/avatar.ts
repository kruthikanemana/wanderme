// Face photos for travelers: the user places a circle on a face, and we cut that circle out
// as a small JPEG data URL (about 10 to 20 KB) so it fits in localStorage. All on this device.
export function loadImage(file: File): Promise<{ image: HTMLImageElement; url: string }> {
  if (!file.type.startsWith('image/')) return Promise.reject(new Error('Choose an image file.'));
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ image, url });
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That photo couldn’t be read. Try another one.')); };
    image.src = url;
  });
}
// centerX/centerY/radius are in the image's own pixels.
export function cropFace(image: HTMLImageElement, centerX: number, centerY: number, radius: number, size = 160): string {
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser couldn’t process this photo.');
  context.fillStyle = '#e9d3bf'; context.fillRect(0, 0, size, size);
  // A touch of warmth and contrast so small faces read well on the map.
  context.filter = 'saturate(1.12) contrast(1.05)';
  context.drawImage(image, centerX - radius, centerY - radius, radius * 2, radius * 2, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.86);
}
// Same crop, returned as pixels so a look can be read from it. Nothing is kept afterwards.
export function cropFacePixels(image: HTMLImageElement, centerX: number, centerY: number, radius: number, size = 96): Uint8ClampedArray {
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Your browser couldn’t process this photo.');
  context.drawImage(image, centerX - radius, centerY - radius, radius * 2, radius * 2, 0, 0, size, size);
  return context.getImageData(0, 0, size, size).data;
}
// Quick path with no cropping step: the centred square, nudged up where faces usually are.
export async function photoToAvatar(file: File, size = 160): Promise<string> {
  const { image, url } = await loadImage(file);
  try {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const top = Math.max(0, (image.naturalHeight - side) * 0.3);
    return cropFace(image, image.naturalWidth / 2, top + side / 2, side / 2, size);
  } finally { URL.revokeObjectURL(url); }
}
