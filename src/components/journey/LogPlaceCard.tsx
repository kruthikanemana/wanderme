import { useRef, useState } from 'react';
import { Check, ImagePlus, MapPin, Pencil, Trash2, X, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { categories, verdicts, verdictLabels, type Category, type Memory, type Verdict } from '@/data/journey';
import { placeSchema, type PlaceDraft } from '@/data/places';
import { CategoryIcon } from './CategoryIcon';
async function readPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Please choose a photo smaller than 20 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    // 800px and 0.72 quality keeps a photo near 80 KB, so browser storage holds a few hundred, not a few dozen.
    const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d'); if (!context) throw new Error('Could not prepare this photo.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); return canvas.toDataURL('image/jpeg', 0.72);
  } finally { bitmap.close(); }
}
function today(): string { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; }
const STORY_MAX = 1500;
// A planning book holds places you haven't been to yet, so it asks why you want to go instead of
// for a verdict, and its date starts on the trip. A Been there book starts on the last date you
// used (or blank), so an old trip isn't silently saved as today.
export function LogPlaceCard({ draft, existing, planning = false, defaultDate = '', onCancel, onSave, onDelete }: {
  draft: PlaceDraft; existing?: Memory | undefined; planning?: boolean; defaultDate?: string;
  onCancel: () => void; onSave: (place: Memory) => string | null; onDelete?: (() => string | null) | undefined;
}) {
  const [name, setName] = useState(existing?.place ?? draft.name);
  const [region, setRegion] = useState(existing?.region ?? draft.region ?? '');
  // A whole country, state or city isn't a cafe or a hidden gem, so nothing is preselected for it.
  const [category, setCategory] = useState<Category | ''>(existing?.category ?? (draft.destinationKind ? '' : draft.category));
  const [verdict, setVerdict] = useState<Verdict>(existing?.verdict ?? 'Worth It');
  const [date, setDate] = useState(existing?.date ?? (defaultDate || (planning ? today() : '')));
  const [title, setTitle] = useState(existing?.title ?? '');
  const [note, setNote] = useState(existing?.story ?? '');
  const [photo, setPhoto] = useState(existing?.photo ?? '');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const editing = !!existing;
  return <section className="log-place-card" role="dialog" aria-modal="false" aria-labelledby="log-place-title">
    <div className="log-card-header"><span className="log-card-emblem">{editing ? <Pencil /> : <MapPin />}</span><div><span className="overview-eyebrow">{editing ? (planning ? 'EDIT THIS IDEA' : 'EDIT THIS MEMORY') : planning ? 'ADD TO YOUR PLAN' : 'A NEW LITTLE MEMORY'}</span><h2 id="log-place-title">{editing ? existing.place : planning ? 'A place to go' : 'Log Place'}</h2></div><Button variant="ghost" size="icon" aria-label={editing ? 'Cancel editing' : 'Cancel place logging'} onClick={onCancel}><X /></Button></div>
    <form onSubmit={e => {
      e.preventDefault(); setError('');
      if (!category) { setError('Pick a category for this place.'); return; }
      if (!date) { setError(planning ? 'Pick a day for this place.' : 'When did you go? Pick the date of your visit.'); return; }
      if (!planning && date > today()) { setError('A visit can’t be in the future. For upcoming trips, use a Planning book.'); return; }
      const result = placeSchema.safeParse({ id: existing?.id ?? crypto.randomUUID(), place: name, country: (existing?.country ?? draft.country).trim(), region: region.trim(), ...(planning && !existing?.verdict ? {} : { verdict }), location: existing?.location ?? draft.location, coordinates: existing?.coordinates ?? draft.coordinates, category, date, story: note.trim(), title: title.trim(), photo, tag: category });
      if (!result.success) { setError(result.error.issues[0]?.message || 'Please check the place details.'); return; }
      const failure = onSave(result.data); if (failure) setError(failure);
    }}>
      <div className="log-fields-row"><div><label className="log-label" htmlFor="place-name">Place name</label><input id="place-name" required maxLength={150} value={name} onChange={e => setName(e.target.value)} placeholder="Give this spot a name" /></div><div><label className="log-label" htmlFor="place-region">Region / State</label><input id="place-region" required maxLength={100} value={region} onChange={e => setRegion(e.target.value)} placeholder="Goa, Andaman, Coorg…" /></div></div>
      <p className="draft-address">{(existing?.location ?? draft.location) || `${draft.coordinates[0].toFixed(5)}, ${draft.coordinates[1].toFixed(5)}`}{draft.country && !(existing?.location ?? draft.location) ? ` · ${draft.country}` : ''}</p>
      <label className="log-label" htmlFor="place-date">{planning ? 'Which day' : 'When you went'}</label>
      <input id="place-date" type="date" required value={date} max={planning ? undefined : today()} onChange={e => setDate(e.target.value)} />
      <fieldset className="category-fieldset"><legend className="log-label">Category</legend><div className="category-options">{categories.map(c => <Button key={c} type="button" variant="journalIcon" className={`category-option ${c === category ? 'selected' : ''}`} aria-pressed={c === category} onClick={() => setCategory(c)}><CategoryIcon category={c} />{c}</Button>)}</div></fieldset>
      {(!planning || existing?.verdict) && <fieldset className="category-fieldset"><legend className="log-label">{planning ? 'Their verdict' : 'Quick verdict'}</legend><div className="verdict-options">{verdicts.map(v => <Button key={v} type="button" variant="journalIcon" className={`verdict-option ${v === verdict ? 'selected' : ''}`} aria-pressed={v === verdict} onClick={() => setVerdict(v)}>{verdictLabels[v]}</Button>)}</div></fieldset>}
      {!planning && <><label className="log-label" htmlFor="place-title">Title <span>optional</span></label><input id="place-title" maxLength={80} value={title} onChange={e => setTitle(e.target.value)} placeholder="A little saltwater therapy." /></>}
      <label className="log-label" htmlFor="place-note">{planning ? 'Why go' : 'Your story'} <span>{note.length > STORY_MAX - 200 ? `${STORY_MAX - note.length} left` : 'optional'}</span></label><textarea id="place-note" className="place-story" rows={2} maxLength={STORY_MAX} value={note} onChange={e => setNote(e.target.value)} placeholder={planning ? 'Heard the sunset here is unreal…' : 'Bare feet, one coconut, stayed till sunset…'} />
      <input ref={fileRef} aria-label="Upload place photo" type="file" accept="image/*" className="sr-only" onChange={async e => {
        const file = e.target.files?.[0]; if (!file) return; setPhotoBusy(true); setError('');
        try { setPhoto(await readPhoto(file)); } catch (e) { setError(e instanceof Error ? e.message : 'Could not read your photo.'); } finally { setPhotoBusy(false); }
      }} />
      {photo ? <div className="photo-upload-preview"><img src={photo} alt="Your selected place photo" /><Button type="button" variant="journalIcon" size="icon" aria-label="Remove uploaded photo" onClick={() => { setPhoto(''); if (fileRef.current) fileRef.current.value = ''; }}><X /></Button></div> : <Button type="button" variant="journalIcon" className="upload-photo-button" disabled={photoBusy} onClick={() => fileRef.current?.click()}>{photoBusy ? <LoaderCircle className="search-spinner" /> : <ImagePlus />} {photoBusy ? 'Preparing photo…' : 'Add a photo'}<span>optional</span></Button>}
      {error && <p className="log-error" role="alert">{error}</p>}
      {editing && onDelete && (confirmDelete
        ? <div className="delete-confirm" role="group" aria-label="Confirm delete"><span>Delete {existing.place} for good?</span><Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)}>Keep it</Button><Button type="button" variant="destructive" onClick={() => { const failure = onDelete(); if (failure) setError(failure); }}><Trash2 />Delete</Button></div>
        : <Button type="button" variant="ghost" className="delete-memory" onClick={() => setConfirmDelete(true)}><Trash2 />{planning ? 'Remove from plan' : 'Delete this memory'}</Button>)}
      <div className="log-card-footer"><span>Saved on this device</span><Button type="submit" variant="journal" disabled={photoBusy}><Check />{editing ? 'Save changes' : planning ? 'Add to plan' : 'Save Place'}</Button></div>
    </form>
  </section>;
}
