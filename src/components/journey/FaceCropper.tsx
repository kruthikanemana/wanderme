import { useEffect, useRef, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cropFacePixels } from '@/lib/avatar';

const STAGE = 260; const HOLE = 170;
// Drag the photo and zoom until the face sits inside the circle. Works for one person or
// for picking each face out of a group photo in turn.
export interface FaceCircle { cx: number; cy: number; r: number }
export function FaceCropper({ image, name, initial, onDone, onCancel }: { image: HTMLImageElement; name: string; initial?: FaceCircle | undefined; onDone: (pixels: Uint8ClampedArray, size: number, circle: FaceCircle) => void; onCancel: () => void }) {
  const cover = HOLE / Math.min(image.naturalWidth, image.naturalHeight);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  // A new photo or a new traveler starts centred and fully zoomed out.
  // When the face was found automatically, start with the circle on it.
  useEffect(() => {
    if (!initial) { setZoom(1); setOffset({ x: 0, y: 0 }); return; }
    const z = Math.max(1, Math.min(8, HOLE / (2 * initial.r) / cover)); const sc = cover * z;
    setZoom(z); setOffset({ x: (image.naturalWidth / 2 - initial.cx) * sc, y: (image.naturalHeight / 2 - initial.cy) * sc });
  }, [image, name, initial, cover]);
  const scale = cover * zoom;
  const width = image.naturalWidth * scale; const height = image.naturalHeight * scale;
  // Keep the circle covered by the photo.
  const clamp = (x: number, y: number) => ({ x: Math.max(-(width - HOLE) / 2, Math.min((width - HOLE) / 2, x)), y: Math.max(-(height - HOLE) / 2, Math.min((height - HOLE) / 2, y)) });
  const pos = clamp(offset.x, offset.y);
  function setZoomClamped(value: number) { setZoom(Math.max(1, Math.min(8, value))); }
  function done() {
    // Circle centre in image pixels.
    const cx = image.naturalWidth / 2 - pos.x / scale; const cy = image.naturalHeight / 2 - pos.y / scale;
    onDone(cropFacePixels(image, cx, cy, HOLE / 2 / scale, 96), 96, { cx, cy, r: HOLE / 2 / scale });
  }
  return <div className="face-cropper" role="group" aria-label={`Place ${name || 'your'} face in the circle`}>
    <p className="face-cropper-title">Move the photo so <b>{name || 'your'}</b>{name ? '’s' : ''} face fills the circle</p>
    <div className="face-stage" style={{ width: STAGE, height: STAGE }}
      onPointerDown={event => { (event.target as HTMLElement).setPointerCapture(event.pointerId); drag.current = { x: event.clientX, y: event.clientY, ox: pos.x, oy: pos.y }; }}
      onPointerMove={event => { if (!drag.current) return; setOffset(clamp(drag.current.ox + event.clientX - drag.current.x, drag.current.oy + event.clientY - drag.current.y)); }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      onWheel={event => setZoomClamped(zoom * (event.deltaY < 0 ? 1.1 : 0.9))}
      tabIndex={0} onKeyDown={event => {
        const nudge = 8; const moves: Record<string, [number, number]> = { ArrowLeft: [nudge, 0], ArrowRight: [-nudge, 0], ArrowUp: [0, nudge], ArrowDown: [0, -nudge] };
        const move = moves[event.key]; if (move) { event.preventDefault(); setOffset(clamp(pos.x + move[0], pos.y + move[1])); }
        if (event.key === '+' || event.key === '=') setZoomClamped(zoom * 1.15);
        if (event.key === '-') setZoomClamped(zoom / 1.15);
      }}>
      <img src={image.src} alt="" draggable={false} style={{ width, height, transform: `translate(${(STAGE - width) / 2 + pos.x}px, ${(STAGE - height) / 2 + pos.y}px)` }} />
      <span className="face-hole" style={{ width: HOLE, height: HOLE }} />
    </div>
    <div className="face-zoom"><Button type="button" variant="ghost" size="icon" aria-label="Zoom out" onClick={() => setZoomClamped(zoom / 1.2)}><Minus /></Button><input type="range" aria-label="Zoom" min={1} max={8} step={0.05} value={zoom} onChange={event => setZoomClamped(Number(event.target.value))} /><Button type="button" variant="ghost" size="icon" aria-label="Zoom in" onClick={() => setZoomClamped(zoom * 1.2)}><Plus /></Button></div>
    <div className="face-actions"><Button type="button" variant="ghost" onClick={onCancel}><X />Cancel</Button><Button type="button" variant="journal" onClick={done}><Check />Match this face</Button></div>
  </div>;
}
