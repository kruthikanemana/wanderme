import { useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, ImagePlus, MapPin, Pencil, Plus, Trash2, Users, X, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { categories, CUSTOM_CATEGORY_MAX, formatDate, normalizeCategory, verdicts, verdictLabels, type Memory, type Verdict } from '@/data/journey';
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
// for a verdict. Dates are optional everywhere: a planning book starts on the trip's first day,
// a Been there book starts blank with a one-tap "same day as the last stop".
// Who went and your own category are optional and stay folded away, so adding a place is no slower.
export function LogPlaceCard({ draft, existing, planning = false, defaultDate = '', lastDate = '', travelers = [], bookCategories = [], onCancel, onSave, onDelete }: {
  draft: PlaceDraft; existing?: Memory | undefined; planning?: boolean; defaultDate?: string; lastDate?: string;
  travelers?: string[]; bookCategories?: string[];
  onCancel: () => void; onSave: (place: Memory) => string | null; onDelete?: (() => string | null) | undefined;
}) {
  const [name, setName] = useState(existing?.place ?? draft.name);
  const [region, setRegion] = useState(existing?.region ?? draft.region ?? '');
  // A whole country, state or city isn't a cafe or a hidden gem, so nothing is preselected for it.
  const [category, setCategory] = useState<string>(existing?.category ?? (draft.destinationKind ? '' : draft.category));
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  // The book's own categories, plus the one being edited if it's custom.
  const ownCategories = [...new Set([...bookCategories, ...(category && !(categories as readonly string[]).includes(category) ? [category] : [])])];
  const [who, setWho] = useState<string[]>(() => { const picked = (existing?.who ?? []).filter(name => travelers.includes(name)); return picked.length ? picked : travelers; });
  const [whoOpen, setWhoOpen] = useState(false);
  const everyone = who.length >= travelers.length;
  const [verdict, setVerdict] = useState<Verdict>(existing?.verdict ?? 'Worth It');
  const [date, setDate] = useState(existing ? existing.date : defaultDate);
  const [dateOpen, setDateOpen] = useState(false);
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
      if (!planning && date && date > today()) { setError('A visit can’t be in the future. For upcoming trips, use a Planning book.'); return; }
      const result = placeSchema.safeParse({ id: existing?.id ?? crypto.randomUUID(), place: name, country: (existing?.country ?? draft.country).trim(), region: region.trim(), ...(planning && !existing?.verdict ? {} : { verdict }), location: existing?.location ?? draft.location, coordinates: existing?.coordinates ?? draft.coordinates, category, date, ...(travelers.length > 1 && !everyone ? { who } : {}), story: note.trim(), title: title.trim(), photo, tag: category });
      if (!result.success) { setError(result.error.issues[0]?.message || 'Please check the place details.'); return; }
      const failure = onSave(result.data); if (failure) setError(failure);
    }}>
      <div className="log-fields-row"><div><label className="log-label" htmlFor="place-name">Place name</label><input id="place-name" required maxLength={150} value={name} onChange={e => setName(e.target.value)} placeholder="Give this spot a name" /></div><div><label className="log-label" htmlFor="place-region">Region / State</label><input id="place-region" required maxLength={100} value={region} onChange={e => setRegion(e.target.value)} placeholder="Goa, Andaman, Coorg…" /></div></div>
      <p className="draft-address">{(existing?.location ?? draft.location) || `${draft.coordinates[0].toFixed(5)}, ${draft.coordinates[1].toFixed(5)}`}{draft.country && !(existing?.location ?? draft.location) ? ` · ${draft.country}` : ''}</p>
      {date || dateOpen ? <><label className="log-label" htmlFor="place-date">{planning ? 'Which day' : 'When you went'} <span>optional</span></label>
        <div className="date-row"><input id="place-date" type="date" value={date} max={planning ? undefined : today()} onChange={e => setDate(e.target.value)} autoFocus={dateOpen && !date} />{date && <Button type="button" variant="ghost" size="sm" className="date-clear" onClick={() => { setDate(''); setDateOpen(false); }} aria-label="Remove the date">No date</Button>}</div></>
        : <div className="optional-row"><Button type="button" variant="ghost" size="sm" className="optional-toggle" onClick={() => setDateOpen(true)}><CalendarDays />Add a date<span>optional</span></Button>{lastDate && <Button type="button" variant="ghost" size="sm" className="optional-toggle same-day" onClick={() => setDate(lastDate)}>Same day as last stop · {formatDate(lastDate)}</Button>}</div>}
      <fieldset className="category-fieldset"><legend className="log-label">Category</legend><div className="category-options">{[...categories, ...ownCategories].map(c => <Button key={c} type="button" variant="journalIcon" className={`category-option ${c === category ? 'selected' : ''}`} aria-pressed={c === category} onClick={() => setCategory(c)}><CategoryIcon category={c} />{c}</Button>)}
        {!customOpen && <Button type="button" variant="journalIcon" className="category-option category-add" onClick={() => setCustomOpen(true)}><Plus />Your own</Button>}</div>
        {customOpen && <div className="custom-category-row"><label className="sr-only" htmlFor="custom-category">Your own category</label><input id="custom-category" autoFocus maxLength={CUSTOM_CATEGORY_MAX} value={customText} placeholder="Surfing, Live music, Temples…" onChange={e => setCustomText(e.target.value)} onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); const value = normalizeCategory(customText, ownCategories); if (value) { setCategory(value); setCustomText(''); setCustomOpen(false); } }
          if (e.key === 'Escape') { e.stopPropagation(); setCustomOpen(false); setCustomText(''); }
        }} /><Button type="button" variant="journal" size="sm" disabled={!customText.trim()} onClick={() => { const value = normalizeCategory(customText, ownCategories); if (value) { setCategory(value); setCustomText(''); setCustomOpen(false); } }}><Check />Add</Button><Button type="button" variant="ghost" size="icon" aria-label="Cancel your own category" onClick={() => { setCustomOpen(false); setCustomText(''); }}><X /></Button></div>}</fieldset>
      {travelers.length > 1 && <div className="who-went">
        <Button type="button" variant="ghost" size="sm" className="optional-toggle who-toggle" aria-expanded={whoOpen} aria-controls="who-went-options" onClick={() => setWhoOpen(v => !v)}><Users />{planning ? 'Who’s going' : 'Who went'}: <b>{everyone ? 'Everyone' : who.join(', ')}</b><ChevronDown className={whoOpen ? 'open' : ''} /></Button>
        {whoOpen && <div id="who-went-options" className="who-options" role="group" aria-label={planning ? 'Who’s going' : 'Who went'}>{travelers.map(name => { const on = who.includes(name); return <Button key={name} type="button" variant="journalIcon" size="sm" className={`who-option ${on ? 'selected' : ''}`} aria-pressed={on} onClick={() => setWho(current => on ? (current.length > 1 ? current.filter(item => item !== name) : current) : travelers.filter(item => item === name || current.includes(item)))}>{on && <Check />}{name}</Button>; })}{!everyone && <Button type="button" variant="ghost" size="sm" className="who-all" onClick={() => setWho(travelers)}>Everyone</Button>}</div>}
      </div>}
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
