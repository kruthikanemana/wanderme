import { useEffect, useMemo, useState } from 'react';
import type { Memory } from '@/data/journey';
import { sceneFor } from './TripScene';
import { TravelerGroup } from './Traveler';
import type { Look } from '@/data/looks';
import { fetchWeather, weatherKey, weatherKind, weatherIcon, weatherWords, type PlaceWeather, type WeatherKind } from '@/lib/weather';

// The welcome-back landing dressed as the visitor's most recent trip: a full-width scene behind the
// page (under water with fish after a dive, waves after a beach, peaks after the hills, a skyline after
// a city), their traveler standing (or swimming) in it, and today's live weather there on top.
// Four scenes, picked from what is already in the book; anything else falls back to the closest one.
export type LatestScene = 'underwater' | 'beach' | 'mountain' | 'city';
const DIVE = /scuba|dive|diving|snorkel|reef|underwater/i;

export function latestPlace(places: Memory[]): Memory | null {
  if (!places.length) return null;
  // Most recent by visit date; undated places count by the order they were added.
  return places.reduce((best, place, index) => {
    const a = best.place.date || ''; const b = place.date || '';
    return b > a || (b === a && index > best.index) ? { place, index } : best;
  }, { place: places[0]!, index: 0 }).place;
}
export function latestScene(place: Memory | null, region: Memory[] = []): LatestScene {
  if (!place) return 'beach';
  // A dive anywhere on the latest trip (same region) wins: that's the memory people want to see.
  const trip = [place, ...region.filter(other => (other.region || other.location) === (place.region || place.location))];
  if (trip.some(p => DIVE.test(`${p.category} ${p.title} ${p.story}`))) return 'underwater';
  return sceneFor(place);
}

function Fish({ className, color }: { className: string; color: string }) {
  return <svg className={`uw-fish ${className}`} viewBox="0 0 60 30" aria-hidden="true"><path d="M8 15 C18 2 38 2 48 15 C38 28 18 28 8 15 Z" fill={color} /><path d="M48 15 L60 5 L58 15 L60 25 Z" fill={color} /><circle cx="18" cy="13" r="2.2" fill="#0b2a3a" /><path d="M28 8 q4 7 0 14" stroke="rgb(255 255 255 / 0.45)" strokeWidth="2" fill="none" /></svg>;
}

function Underwater() {
  return <>
    <span className="uw-rays" />
    <div className="uw-school uw-school-1">{[0, 1, 2, 3, 4, 5].map(i => <Fish key={i} className={`f${i}`} color="#ffb547" />)}</div>
    <div className="uw-school uw-school-2">{[0, 1, 2, 3].map(i => <Fish key={i} className={`f${i}`} color="#5ee0d0" />)}</div>
    <Fish className="uw-solo" color="#ff7a59" />
    <svg className="uw-turtle" viewBox="0 0 80 50" aria-hidden="true"><ellipse cx="38" cy="25" rx="22" ry="15" fill="#5c8f4f" /><path d="M24 20 h28 M22 27 h32 M30 13 v24 M46 13 v24" stroke="#3f6b37" strokeWidth="2" /><circle cx="66" cy="23" r="7" fill="#7fb06a" /><circle cx="69" cy="21" r="1.4" fill="#123" /><ellipse cx="22" cy="12" rx="9" ry="4" fill="#7fb06a" transform="rotate(-30 22 12)" /><ellipse cx="50" cy="40" rx="9" ry="4" fill="#7fb06a" transform="rotate(25 50 40)" /></svg>
    <div className="uw-bubbles">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.9) % 7}s`, ['--s' as string]: `${6 + (i % 4) * 3}px` }} />)}</div>
    <svg className="uw-floor" viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 150 Q200 110 420 140 T860 130 T1440 120 V220 H0 Z" fill="#e9d6a7" />
      <g className="uw-weed"><path d="M120 150 C100 100 140 80 118 20" stroke="#2f8f6a" strokeWidth="10" fill="none" strokeLinecap="round" /><path d="M150 150 C170 110 130 80 158 40" stroke="#3aa57a" strokeWidth="8" fill="none" strokeLinecap="round" /></g>
      <g className="uw-weed uw-weed-2"><path d="M1260 135 C1240 90 1280 70 1258 10" stroke="#2f8f6a" strokeWidth="10" fill="none" strokeLinecap="round" /><path d="M1300 135 C1320 100 1280 70 1306 30" stroke="#3aa57a" strokeWidth="8" fill="none" strokeLinecap="round" /></g>
      <g fill="#ff8a7a"><circle cx="520" cy="138" r="14" /><circle cx="545" cy="130" r="11" /><circle cx="500" cy="132" r="9" /></g>
      <g fill="#ffb3c7"><circle cx="980" cy="128" r="12" /><circle cx="1004" cy="122" r="9" /></g>
    </svg>
  </>;
}
function Beach() {
  return <>
    <span className="lt-sun" />
    <svg className="lt-sea" viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden="true">
      <rect y="60" width="1440" height="160" fill="#4fb3c8" /><rect y="60" width="1440" height="40" fill="#7fd0de" />
      <g className="lt-waves" fill="none" stroke="rgb(255 255 255 / 0.75)" strokeWidth="3"><path d="M-100 120 q40 -10 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0" /><path d="M-60 160 q40 -10 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0" opacity="0.6" /></g>
      <path d="M0 210 Q400 180 900 205 T1440 195 V300 H0 Z" fill="#f3dca6" />
    </svg>
    <svg className="lt-palm" viewBox="0 0 120 220" aria-hidden="true"><path d="M60 220 C56 170 64 120 80 80" stroke="#8a5a36" strokeWidth="9" fill="none" strokeLinecap="round" /><g className="lt-fronds" fill="#2f9a5f"><path d="M80 80 C50 60 20 70 6 88 C30 76 55 78 80 80Z" /><path d="M80 80 C100 50 120 50 118 66 C106 60 92 66 80 80Z" /><path d="M80 80 C70 46 80 24 96 18 C88 36 86 58 80 80Z" /><path d="M80 80 C110 76 120 96 116 110 C106 94 94 86 80 80Z" /></g></svg>
  </>;
}
function Mountain() {
  return <svg className="lt-peaks" viewBox="0 0 1440 400" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 400 L180 170 L320 290 L520 90 L700 300 L900 150 L1080 280 L1260 120 L1440 260 V400 Z" fill="#8fa7c4" />
    <path d="M520 90 L470 155 L500 150 L520 170 L545 148 L575 160 Z M1260 120 L1215 180 L1245 172 L1262 190 L1285 170 L1305 178 Z M180 170 L150 210 L178 205 L195 220 L212 205 Z" fill="#fff" />
    <path d="M0 400 L140 270 L300 340 L460 230 L640 350 L820 250 L1000 340 L1180 240 L1440 330 V400 Z" fill="#5f7f6a" />
    <g fill="#2f5a45">{[80, 200, 330, 980, 1110, 1330].map(x => <path key={x} d={`M${x} 400 l18 -60 l18 60 Z`} />)}</g>
  </svg>;
}
function City() {
  return <svg className="lt-city" viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden="true">
    <g fill="#7b86a8">{[[40, 140], [120, 90], [190, 170], [300, 60], [380, 120], [470, 30], [560, 150], [650, 100], [760, 40], [860, 130], [950, 80], [1050, 160], [1140, 50], [1240, 110], [1330, 140]].map(([x, h]) => <rect key={x} x={x} y={h} width="70" height={300 - h!} />)}</g>
    <g className="lt-windows" fill="#ffd98a">{Array.from({ length: 60 }, (_, i) => <rect key={i} x={50 + ((i * 97) % 1350)} y={120 + ((i * 53) % 160)} width="8" height="10" />)}</g>
  </svg>;
}
function WeatherLayer({ kind, day }: { kind: WeatherKind | null; day: boolean }) {
  return <>
    {!day && <span className="lt-night" />}
    {(kind === 'cloudy' || kind === 'partly' || kind === 'rain' || kind === 'drizzle' || kind === 'storm' || kind === 'snow') && <div className="lt-clouds"><i /><i /><i /></div>}
    {(kind === 'rain' || kind === 'drizzle' || kind === 'storm') && <span className="lt-rain" />}
    {kind === 'snow' && <span className="lt-snow" />}
    {kind === 'fog' && <span className="lt-fog" />}
  </>;
}

export function LatestTripScene({ places, looks }: { places: Memory[]; looks: (Look | null)[] }) {
  const place = useMemo(() => latestPlace(places), [places]);
  const scene = useMemo(() => latestScene(place, places), [place, places]);
  const [weather, setWeather] = useState<PlaceWeather | null>(null);
  useEffect(() => {
    if (!place) return;
    const controller = new AbortController();
    fetchWeather([place.coordinates], controller.signal).then(result => setWeather(result[weatherKey(place.coordinates)] ?? null)).catch(() => undefined);
    return () => controller.abort();
  }, [place]);
  if (!place) return null;
  const kind = weather ? weatherKind(weather.code) : null;
  const where = place.region || place.location || place.country;
  return <div className={`latest-scene scene-${scene} ${weather && !weather.day ? 'is-night' : ''} ${kind ? `wx-${kind}` : ''}`} aria-hidden="false">
    <div className="latest-scene-art" aria-hidden="true">
      {scene === 'underwater' ? <Underwater /> : scene === 'mountain' ? <Mountain /> : scene === 'city' ? <City /> : <Beach />}
      {scene !== 'underwater' && <WeatherLayer kind={kind} day={weather?.day ?? true} />}
    </div>
    <div className={`latest-traveler ${scene === 'underwater' ? 'is-diving' : ''}`} aria-hidden="true">
      {scene === 'underwater' && <><span className="dive-tank" /><span className="dive-bubbles"><i /><i /><i /></span></>}
      <TravelerGroup looks={looks} />
      {scene === 'underwater' && <span className="dive-mask" />}
    </div>
    <p className="latest-caption"><small>YOUR LATEST TRIP</small><b>{place.place}</b><span>{where}{weather ? <> · <span aria-hidden="true">{weatherIcon(weather)}</span> {weatherWords(weather)}</> : ''}</span></p>
  </div>;
}
