import { useMemo } from 'react';
import type { GlobeLook } from '@/lib/globe-look';

// The backdrop behind the globe. Night and satellite get deep space with twinkling stars and the
// odd shooting star; the map look gets a warm sunny sky with a glowing sun and drifting clouds.
// Everything is CSS animation, paused for people who ask for reduced motion.
function starLayer(count: number, seed: number, size: number): string {
  let s = seed;
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  return Array.from({ length: count }, () => {
    const warm = rand() > 0.8;
    return `${Math.round(rand() * 2000)}px ${Math.round(rand() * 1400)}px 0 ${size}px ${warm ? 'rgb(255 228 190 / 0.95)' : 'rgb(235 242 255 / 0.95)'}`;
  }).join(', ');
}

export function GlobeSky({ look, world = true }: { look: GlobeLook; world?: boolean }) {
  const stars = useMemo(() => [starLayer(260, 7, 0), starLayer(90, 13, 0.5), starLayer(28, 29, 1)], []);
  // Painted: a sheet of warm paper with soft cream clouds drifting around the edges, like a storybook map.
  if (look === 'painted') return <div className="globe-sky globe-sky-painted" aria-hidden="true">
    <span className="paper-cloud paper-cloud-1" /><span className="paper-cloud paper-cloud-2" /><span className="paper-cloud paper-cloud-3" /><span className="paper-cloud paper-cloud-4" /><span className="paper-cloud paper-cloud-5" />
  </div>;
  if (look === 'map') return <div className="globe-sky globe-sky-day" aria-hidden="true">
    <div className="sky-sun"><span className="sky-rays" /></div>
    <span className="sky-cloud sky-cloud-1" /><span className="sky-cloud sky-cloud-2" /><span className="sky-cloud sky-cloud-3" />
  </div>;
  return <div className={`globe-sky globe-sky-night globe-sky-${look} ${world ? 'is-world' : ''}`} aria-hidden="true">
    <span className="sky-nebula" />
    {look === 'satellite' && <span className="sky-halo" />}
    {stars.map((shadow, index) => <span key={index} className={`sky-stars sky-stars-${index + 1}`} style={{ boxShadow: shadow }} />)}
    <span className="sky-shooting" /><span className="sky-shooting sky-shooting-2" />
  </div>;
}
