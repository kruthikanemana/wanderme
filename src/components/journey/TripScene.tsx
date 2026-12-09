import type { Memory } from '@/data/journey';

// A postcard for the landing page built from the visitor's own trips. If they have a photo from
// their favourite region it leads; otherwise an illustrated scene that fits the place (a beach for
// Goa, mountains for Manali, a skyline for a city). No stock photos, so nothing to license.
export type SceneKind = 'beach' | 'mountain' | 'city';
const BEACHY = /goa|bali|maldiv|phuket|krabi|andaman|kerala|varkala|gokarna|pondicherry|puducherry|lombok|boracay|hawaii|cancun|beach|island|coast|bay|sri lanka|zanzibar|mauritius|seychelles|santorini|mykonos|ibiza|algarve/i;
const HILLY = /manali|himachal|ladakh|leh|shimla|kasol|spiti|rishikesh|uttarakhand|kashmir|sikkim|darjeeling|nepal|kathmandu|pokhara|bhutan|swiss|switzerland|alps|tibet|patagonia|banff|dolomites|munnar|ooty|coorg|mountain|valley|hill/i;
export function sceneFor(place: Pick<Memory, 'category' | 'place' | 'location' | 'region' | 'country'> | null): SceneKind {
  if (!place) return 'beach';
  const text = [place.place, place.location, place.region, place.country].join(' ');
  if (place.category === 'Beach' || BEACHY.test(text)) return 'beach';
  if (place.category === 'Nature' || HILLY.test(text)) return 'mountain';
  return 'city';
}
// The place to feature: from the visitor's most-loved region, preferring one with a photo.
export function featuredPlace(places: Memory[], region: string): Memory | null {
  const inRegion = places.filter(place => (place.region || place.location) === region);
  const pool = inRegion.length ? inRegion : places;
  return pool.find(place => place.photo) ?? pool.find(place => sceneFor(place) === 'beach') ?? pool[0] ?? null;
}

function BeachArt() {
  return <svg viewBox="0 0 320 220" className="scene-art" aria-hidden="true">
    <defs>
      <linearGradient id="beach-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--scene-sky-top)" /><stop offset="1" stopColor="var(--scene-sky-low)" /></linearGradient>
      <linearGradient id="beach-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--scene-sea-top)" /><stop offset="1" stopColor="var(--scene-sea-low)" /></linearGradient>
    </defs>
    <rect width="320" height="220" fill="url(#beach-sky)" />
    <g className="scene-sun"><circle cx="232" cy="78" r="26" fill="var(--scene-sun)" /><circle cx="232" cy="78" r="40" fill="var(--scene-sun)" opacity="0.25" /></g>
    <g className="scene-birds" fill="none" stroke="var(--scene-ink)" strokeWidth="1.6" strokeLinecap="round"><path d="M70 52 q6 -6 12 0 q6 -6 12 0" /><path d="M104 40 q4 -4 8 0 q4 -4 8 0" /></g>
    <rect y="118" width="320" height="60" fill="url(#beach-sea)" />
    <g className="scene-waves" fill="none" stroke="rgb(255 255 255 / 0.7)" strokeWidth="2" strokeLinecap="round">
      <path d="M-40 132 q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" />
      <path d="M-20 148 q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" opacity="0.6" />
    </g>
    <path d="M0 170 Q120 150 320 168 V220 H0 Z" fill="var(--scene-sand)" />
    <path className="scene-foam" d="M0 172 Q120 152 320 170" fill="none" stroke="rgb(255 255 255 / 0.85)" strokeWidth="3" />
    <g className="scene-palm" style={{ transformOrigin: '60px 200px' }}>
      <path d="M60 205 C58 175 64 150 76 128" stroke="var(--scene-trunk)" strokeWidth="6" fill="none" strokeLinecap="round" />
      <g fill="var(--scene-leaf)"><path d="M76 128 q-34 -6 -46 12 q24 -14 46 -12z" /><path d="M76 128 q-8 -30 -36 -34 q26 10 36 34z" /><path d="M76 128 q24 -26 50 -16 q-30 0 -50 16z" /><path d="M76 128 q36 -2 44 22 q-18 -18 -44 -22z" /></g>
    </g>
  </svg>;
}
function MountainArt() {
  return <svg viewBox="0 0 320 220" className="scene-art" aria-hidden="true">
    <defs><linearGradient id="hill-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--scene-sky-top)" /><stop offset="1" stopColor="var(--scene-sky-low)" /></linearGradient></defs>
    <rect width="320" height="220" fill="url(#hill-sky)" />
    <g className="scene-sun"><circle cx="250" cy="60" r="20" fill="var(--scene-sun)" /></g>
    <g className="scene-cloud" fill="rgb(255 255 255 / 0.8)"><ellipse cx="80" cy="58" rx="30" ry="9" /><ellipse cx="100" cy="52" rx="20" ry="9" /></g>
    <path d="M-10 170 L70 70 L120 130 L170 60 L250 150 L290 110 L340 170 Z" fill="var(--scene-far)" />
    <path d="M70 70 L84 88 L74 86 L64 96 L58 84 Z M170 60 L188 84 L174 80 L164 92 L156 78 Z" fill="rgb(255 255 255 / 0.9)" />
    <path d="M-10 220 L-10 160 Q60 130 120 158 T250 150 T340 158 L340 220 Z" fill="var(--scene-near)" />
    <g fill="var(--scene-leaf)"><path d="M40 186 l10 -26 l10 26z" /><path d="M58 190 l8 -20 l8 20z" /><path d="M262 184 l10 -28 l10 28z" /><path d="M280 190 l7 -18 l7 18z" /></g>
  </svg>;
}
function CityArt() {
  return <svg viewBox="0 0 320 220" className="scene-art" aria-hidden="true">
    <defs><linearGradient id="city-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--scene-sky-top)" /><stop offset="1" stopColor="var(--scene-sky-low)" /></linearGradient></defs>
    <rect width="320" height="220" fill="url(#city-sky)" />
    <g className="scene-sun"><circle cx="70" cy="64" r="22" fill="var(--scene-sun)" /></g>
    <g fill="var(--scene-far)"><rect x="20" y="110" width="34" height="90" /><rect x="60" y="80" width="26" height="120" /><rect x="92" y="120" width="40" height="80" /><rect x="140" y="64" width="30" height="136" /><rect x="176" y="100" width="44" height="100" /><rect x="226" y="86" width="28" height="114" /><rect x="260" y="124" width="44" height="76" /></g>
    <g className="scene-windows" fill="var(--scene-sun)">{[0, 1, 2, 3, 4, 5].flatMap(row => [66, 146, 154, 232].map(x => <rect key={`${row}-${x}`} x={x} y={92 + row * 16} width="5" height="7" opacity={(row + x) % 3 ? 0.9 : 0.35} />))}</g>
    <path d="M0 200 H320 V220 H0 Z" fill="var(--scene-near)" />
  </svg>;
}

export function TripScene({ place, kind, caption, eyebrow }: { place: Memory | null; kind: SceneKind; caption: string; eyebrow: string }) {
  return <figure className={`trip-scene scene-${kind}`}>
    <div className="trip-scene-frame">
      {place?.photo ? <img className="trip-scene-photo" src={place.photo} alt={place.place} /> : kind === 'beach' ? <BeachArt /> : kind === 'mountain' ? <MountainArt /> : <CityArt />}
      <span className="trip-scene-stamp">{eyebrow}</span>
    </div>
    <figcaption>{caption}</figcaption>
  </figure>;
}
