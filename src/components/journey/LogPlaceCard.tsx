import { useRef, useState } from 'react';
import { Check, ImagePlus, MapPin, X, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { categories, verdicts, verdictLabels, type Memory, type Verdict } from '@/data/journey';
import { placeSchema, type PlaceDraft } from '@/data/places';
import { CategoryIcon } from './CategoryIcon';
async function readPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Please choose a photo smaller than 20 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d'); if (!context) throw new Error('Could not prepare this photo.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); return canvas.toDataURL('image/jpeg', 0.75);
  } finally { bitmap.close(); }
}
export function LogPlaceCard({ draft, onCancel, onSave }: { draft: PlaceDraft; onCancel: () => void; onSave: (place: Memory) => string | null }) {
  const [name, setName] = useState(draft.name);
  const [region, setRegion] = useState(draft.region || '');
  const [category, setCategory] = useState(draft.category);
  const [verdict, setVerdict] = useState<Verdict>('Worth It');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  return <section className="log-place-card" role="dialog" aria-modal="false" aria-labelledby="log-place-title">
    <div className="log-card-header"><span className="log-card-emblem"><MapPin /></span><div><span className="overview-eyebrow">A NEW LITTLE MEMORY</span><h2 id="log-place-title">Log Place</h2></div><Button variant="ghost" size="icon" aria-label="Cancel place logging" onClick={onCancel}><X /></Button></div>
    <form onSubmit={e => {
      e.preventDefault(); setError('');
      const now = new Date(); const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const result = placeSchema.safeParse({ id: crypto.randomUUID(), place: name, country: draft.country.trim(), region: region.trim(), verdict, location: draft.location, coordinates: draft.coordinates, category, date, story: note.trim(), title: '', photo, tag: category });
      if (!result.success) { setError(result.error.issues[0]?.message || 'Please check the place details.'); return; }
      const failure = onSave(result.data); if (failure) setError(failure);
    }}>
      <div className="log-fields-row"><div><label className="log-label" htmlFor="place-name">Place name</label><input id="place-name" required maxLength={150} value={name} onChange={e => setName(e.target.value)} placeholder="Give this spot a name" /></div><div><label className="log-label" htmlFor="place-region">Region / State</label><input id="place-region" required maxLength={100} value={region} onChange={e => setRegion(e.target.value)} placeholder="Goa, Andaman, Coorg…" /></div></div>
      <p className="draft-address">{draft.location || `${draft.coordinates[0].toFixed(5)}, ${draft.coordinates[1].toFixed(5)}`}{draft.country && !draft.location ? ` · ${draft.country}` : ''}</p>
      <fieldset className="category-fieldset"><legend className="log-label">Category</legend><div className="category-options">{categories.map(c => <Button key={c} type="button" variant="journalIcon" className={`category-option ${c === category ? 'selected' : ''}`} aria-pressed={c === category} onClick={() => setCategory(c)}><CategoryIcon category={c} />{c}</Button>)}</div></fieldset>
      <fieldset className="category-fieldset"><legend className="log-label">Quick verdict</legend><div className="verdict-options">{verdicts.map(v => <Button key={v} type="button" variant="journalIcon" className={`verdict-option ${v === verdict ? 'selected' : ''}`} aria-pressed={v === verdict} onClick={() => setVerdict(v)}>{verdictLabels[v]}</Button>)}</div></fieldset>
      <label className="log-label" htmlFor="place-note">A little note <span>optional</span></label><input id="place-note" maxLength={160} value={note} onChange={e => setNote(e.target.value)} placeholder="Great coffee. Go for the sunset." />
      <input ref={fileRef} aria-label="Upload place photo" type="file" accept="image/*" className="sr-only" onChange={async e => {
        const file = e.target.files?.[0]; if (!file) return; setPhotoBusy(true); setError('');
        try { setPhoto(await readPhoto(file)); } catch (e) { setError(e instanceof Error ? e.message : 'Could not read your photo.'); } finally { setPhotoBusy(false); }
      }} />
      {photo ? <div className="photo-upload-preview"><img src={photo} alt="Your selected place photo" /><Button type="button" variant="journalIcon" size="icon" aria-label="Remove uploaded photo" onClick={() => { setPhoto(''); if (fileRef.current) fileRef.current.value = ''; }}><X /></Button></div> : <Button type="button" variant="journalIcon" className="upload-photo-button" disabled={photoBusy} onClick={() => fileRef.current?.click()}>{photoBusy ? <LoaderCircle className="search-spinner" /> : <ImagePlus />} {photoBusy ? 'Preparing photo…' : 'Add a photo'}<span>optional</span></Button>}
      {error && <p className="log-error" role="alert">{error}</p>}
      <div className="log-card-footer"><span>Saved on this device</span><Button type="submit" variant="journal" disabled={photoBusy}><Check />Save Place</Button></div>
    </form>
  </section>;
}
