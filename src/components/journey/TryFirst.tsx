import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CalendarDays, Camera, Earth, MapPin, Sparkles, Stamp, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { destinationFromPlace, type Destination } from '@/data/destinations';
import { parseTravelers, type BookDetails, type BookKind } from '@/data/books';
import { PlaceSearch } from './PlaceSearch';
import { MustDoStrip } from './MustDoStrip';
import { mustDoToPlace, type MustDo } from '@/data/must-dos';
import type { Memory } from '@/data/journey';
import { TravelerGroup } from './Traveler';
import { FaceCropper, type FaceCircle } from './FaceCropper';
import { loadImage } from '@/lib/avatar';
import { starterLook, facialHairLabels, facialHairs, hairColors, hairStyleLabels, hairStyles, lookFromPixels, skinTones, type Look } from '@/data/looks';
export { CrewEditor };

export function TryFirst({ open, onOpenChange, onComplete, defaultKind = 'visited', defaults = {} }: {
  open: boolean; onOpenChange: (open: boolean) => void; defaultKind?: BookKind; defaults?: BookDetails;
  onComplete: (name: string, destination: Destination | null, details: BookDetails, stops?: Memory[]) => string | null;
}) {
  const [kind, setKind] = useState<BookKind>(defaultKind);
  const [name, setName] = useState('');
  const [travelers, setTravelers] = useState('');
  const [tripStart, setTripStart] = useState('');
  const [tripEnd, setTripEnd] = useState('');
  const [destination, setDestination] = useState<Destination | null>(null);
  const [looks, setLooks] = useState<(Look | null)[] | null>(null);
  // Must-dos ticked while planning; they become the plan's first stops.
  const [mustDos, setMustDos] = useState<MustDo[]>([]);
  const [error, setError] = useState('');
  const travelerText = travelers || (defaults.travelers ?? []).join(', ');
  const names = parseTravelers(travelerText);
  const slots = names.length ? names : [''];
  // Returning users keep the look they already made unless they change it.
  const currentLooks = slots.map((_, i) => (looks ?? defaults.looks ?? [])[i] ?? null);
  function reset() { setName(''); setTravelers(''); setTripStart(''); setTripEnd(''); setDestination(null); setLooks(null); setMustDos([]); setError(''); setKind(defaultKind); }
  function close() { onOpenChange(false); reset(); }
  // Each time the dialog opens, start on the kind the caller asked for (Plan a Trip vs New Journey Book).
  useEffect(() => { if (open) setKind(defaultKind); }, [open, defaultKind]);
  const planning = kind === 'planning';
  return <Dialog open={open} onOpenChange={value => { if (!value) close(); else onOpenChange(true); }}>
    <DialogContent className="try-first-dialog">
      <div className="onboarding-heading"><BookOpen /><span>A NEW JOURNEY BOOK</span></div>
      <DialogTitle className="onboarding-title">{planning ? 'Plan your next trip' : 'Collect your journeys'}</DialogTitle>
      <DialogDescription>{planning ? 'Pin the places you want to go, together.' : 'Pin the places you have already been.'}</DialogDescription>
      <div className="book-kind-picker" role="radiogroup" aria-label="Kind of journey book">
        <button type="button" role="radio" aria-checked={!planning} className={!planning ? 'selected' : ''} onClick={() => setKind('visited')}><Stamp /><b>Been there</b><small>Trips you have taken</small></button>
        <button type="button" role="radio" aria-checked={planning} className={planning ? 'selected' : ''} onClick={() => setKind('planning')}><CalendarDays /><b>Planning</b><small>A trip coming up</small></button>
      </div>
      <form className="journey-creation-form" onSubmit={event => {
        event.preventDefault();
        if (!name.trim()) return;
        if (planning && tripStart && tripEnd && tripEnd < tripStart) { setError('The trip can’t end before it starts.'); return; }
        const details: BookDetails = { kind, travelers: names, ...(currentLooks.some(Boolean) ? { looks: currentLooks } : {}), ...(planning && tripStart ? { tripStart } : {}), ...(planning && tripEnd ? { tripEnd } : {}) };
        const stops = planning && destination ? mustDos.map(item => mustDoToPlace(item)) : [];
        const failure = onComplete(name.trim(), destination, details, stops);
        if (failure) setError(failure); else close();
      }}>
        <label className="log-label" htmlFor="journey-name">{planning ? 'Trip Name' : 'Journey Book Name'}</label>
        <input id="journey-name" required maxLength={80} placeholder={planning ? 'e.g., NYE 2026 in Goa' : 'e.g., Our Thailand Year'} value={name} onChange={event => setName(event.target.value)} />
        <label className="log-label" htmlFor="journey-travelers"><Users size={12} />{planning ? 'Who’s going' : 'Travelers'} <span>separate names with commas</span></label>
        <input id="journey-travelers" maxLength={300} placeholder={planning ? 'e.g., Kru, Arjun, Meera' : 'e.g., Kru'} value={travelerText} onChange={event => setTravelers(event.target.value)} />
        {planning && <div className="trip-dates"><div><label className="log-label" htmlFor="trip-start">From</label><input id="trip-start" type="date" value={tripStart} onChange={event => setTripStart(event.target.value)} /></div><div><label className="log-label" htmlFor="trip-end">To</label><input id="trip-end" type="date" min={tripStart || undefined} value={tripEnd} onChange={event => setTripEnd(event.target.value)} /></div></div>}
        {<details className="crew-later"><summary><Sparkles size={13} />Style your traveler <span>optional, you can do it after your first pin</span></summary><CrewEditor names={slots} looks={currentLooks} onChange={setLooks} onError={setError} /></details>}
        <div className="destination-field"><span className="log-label">{planning ? 'Where to' : 'Starting Destination'} <span>optional</span></span>
          {destination ? <div className="selected-destination"><MapPin /><span><b>{destination.name}</b><small>{destination.country}</small></span><Button type="button" variant="ghost" size="icon" aria-label="Clear destination" onClick={() => { setDestination(null); setMustDos([]); }}><X /></Button></div> : <PlaceSearch destinationsOnly onSelect={place => setDestination(destinationFromPlace(place))} />}
        </div>
        {planning && destination && <MustDoStrip destination={destination} added={item => mustDos.some(m => m.id === item.id)} onToggle={item => setMustDos(list => list.some(m => m.id === item.id) ? list.filter(m => m.id !== item.id) : [...list, item])} />}
        {!destination && <Button type="button" variant="ghost" className="skip-destination" aria-pressed={!destination} onClick={() => setDestination(null)}><Earth />Start with the World Map</Button>}
        {error && <p className="log-error" role="alert">{error}</p>}
        <Button variant="journal" type="submit" disabled={!name.trim()}>{planning ? (mustDos.length && destination ? `Start Planning with ${mustDos.length} ${mustDos.length === 1 ? 'stop' : 'stops'}` : 'Start Planning') : 'Create Journey Book'} <ArrowRight /></Button>
      </form>
      <p className="try-first-footnote">No account needed. Your books stay on this device.</p>
    </DialogContent>
  </Dialog>;
}

// Names in, one drawn look per name out. A photo pre-fills skin, hair colour, hair style and facial hair;
// it is never stored or drawn. One group photo stays open so each person can be matched in turn.
const skinToneNames = ['very light', 'light', 'light medium', 'medium', 'medium tan', 'tan', 'deep', 'very deep'];
const hairColorNames = ['black', 'dark brown', 'brown', 'light brown', 'golden', 'blonde', 'grey', 'white', 'red', 'blue'];
function CrewEditor({ names, looks, onChange, onError }: { names: string[]; looks: (Look | null)[]; onChange: (looks: (Look | null)[]) => void; onError: (message: string) => void }) {
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [cropping, setCropping] = useState<number | null>(null);
  const [editing, setEditing] = useState(0);
  const [busy, setBusy] = useState(false);
  const [faces, setFaces] = useState<FaceCircle[]>([]);
  const [reading, setReading] = useState<number | null>(null);
  const [readNote, setReadNote] = useState('');
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.src); }, [photo]);
  useEffect(() => { if (editing >= names.length) setEditing(0); }, [names.length, editing]);
  const look = looks[editing] ?? starterLook(editing);
  function setLook(index: number, next: Look) { onChange(names.map((_, i) => i === index ? next : looks[i] ?? null)); }
  function patch(change: Partial<Look>) { setLook(editing, { ...look, ...change }); }
  async function pickPhoto(file: File | undefined) {
    if (!file) return; setBusy(true);
    try {
      void import('@/lib/face-analysis').then(({ warmFaceModels }) => warmFaceModels());
      const { image } = await loadImage(file); setFaces([]); setPhoto(image); setCropping(editing); onError('');
      // Find the faces in the background so the circle can jump to each person (left to right).
      void import('@/lib/face-analysis').then(({ findFaces }) => findFaces(image, image.naturalWidth, image.naturalHeight)).then(found => setFaces(found.sort((a, b) => a.cx - b.cx))).catch(() => {});
    }
    catch (e) { onError(e instanceof Error ? e.message : 'That photo couldn’t be used.'); }
    finally { setBusy(false); }
  }
  const group = names.length > 1;
  const who = names[editing] || 'You';
  return <div className="avatar-field"><span className="log-label">{group ? 'Your Crew' : 'Your Traveler'} <span>a drawn character; a photo is read on this device and never saved</span></span>
    <div className="crew-preview"><TravelerGroup looks={names.map((_, i) => looks[i] ?? null)} /></div>
    {group && <div className="crew-tabs" role="tablist" aria-label="Choose a traveler to style">{names.map((person, i) => <button type="button" role="tab" aria-selected={editing === i} key={`${person}-${i}`} className={editing === i ? 'selected' : ''} onClick={() => { setEditing(i); setCropping(null); }}><TravelerGroup looks={[looks[i] ?? starterLook(i)]} /><small>{person}</small></button>)}</div>}
    {cropping !== null && photo ? <FaceCropper image={photo} name={names[cropping] ?? ''} initial={faces[cropping] ?? faces[0]} onCancel={() => setCropping(null)} onDone={(pixels, size, circle) => {
      const index = cropping; const start = lookFromPixels(pixels, size, looks[index] ?? starterLook(index));
      // Colours land at once; hair style and facial hair follow when the on-device models answer.
      const nextLooks = names.map((_, i) => i === index ? start : looks[i] ?? null); onChange(nextLooks);
      setEditing(index); setCropping(null); setReading(index); setReadNote('');
      void import('@/lib/face-analysis').then(({ readLookFromPhoto }) => readLookFromPhoto(photo, circle.cx, circle.cy, circle.r, start)).then(result => {
        if (result.found) { onChange(nextLooks.map((look, i) => i === index ? result.look : look)); setReadNote(`Matched ${names[index] || 'you'}: ${hairStyleLabels[result.look.hairStyle].toLowerCase()} hair${result.look.facialHair !== 'none' ? `, ${facialHairLabels[result.look.facialHair].toLowerCase()}` : ''}. Change anything below.`); }
        else setReadNote('Couldn’t see a face clearly, so only colours were matched.');
      }).catch(() => setReadNote('Only colours were matched (the face reader didn’t load).')).finally(() => setReading(null));
    }} />
    : <div className="look-builder" aria-label={`Style ${who}`}>
      {(reading !== null || readNote) && <p className="face-read-note" role="status">{reading !== null ? `Reading ${names[reading] || 'your'} hair and face…` : readNote}</p>}
      <div className="look-photo">
        <label className="avatar-upload" htmlFor="traveler-photo"><Camera />{busy ? 'Opening…' : photo ? `Match ${who} from a photo` : group ? 'Match faces from a group photo' : 'Match my look from a photo'}</label>
        <input id="traveler-photo" className="sr-only" type="file" accept="image/*" disabled={busy} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void pickPhoto(file); }} />
        {photo && <Button type="button" variant="ghost" size="sm" onClick={() => setCropping(editing)}>Use the same photo for {who}</Button>}
      </div>
      <div className="look-row"><span>Skin</span><div className="swatches">{skinTones.map((color, i) => <button type="button" key={color} className={`swatch ${look.skin === color ? 'selected' : ''}`} style={{ background: color }} aria-label={`Skin tone ${i + 1} of ${skinTones.length}, ${skinToneNames[i]}`} aria-pressed={look.skin === color} onClick={() => patch({ skin: color })} />)}</div></div>
      <div className="look-row"><span>Hair</span><div className="swatches">{hairColors.map((color, i) => <button type="button" key={color} className={`swatch ${look.hair === color ? 'selected' : ''}`} style={{ background: color }} aria-label={`Hair colour: ${hairColorNames[i]}`} aria-pressed={look.hair === color} onClick={() => patch({ hair: color })} />)}</div></div>
      <div className="look-row"><span>Style</span><div className="chips">{hairStyles.map(style => <button type="button" key={style} className={`chip ${look.hairStyle === style ? 'selected' : ''}`} aria-pressed={look.hairStyle === style} onClick={() => patch({ hairStyle: style })}>{hairStyleLabels[style]}</button>)}</div></div>
      <div className="look-row"><span>Face</span><div className="chips">{facialHairs.map(kind => <button type="button" key={kind} className={`chip ${look.facialHair === kind ? 'selected' : ''}`} aria-pressed={look.facialHair === kind} onClick={() => patch({ facialHair: kind })}>{facialHairLabels[kind]}</button>)}<button type="button" className={`chip ${look.glasses ? 'selected' : ''}`} aria-pressed={look.glasses} onClick={() => patch({ glasses: !look.glasses })}>Glasses</button></div></div>
    </div>}
  </div>;
}
