import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Check, LoaderCircle, Mic, Sparkles, Square, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { categories, type BuiltInCategory, type Category } from '@/data/journey';
import { addBookPlace, makeBook, parseTravelers, type JourneyBook } from '@/data/books';
import { findGazetteerPlace, loadGazetteer, searchGazetteer } from '@/data/gazetteer';
import { describeDate, draftToMemory, extractedTripSchema, localExtract, MAX_TRANSCRIPT, toDrafts, type ExtractedTrip, type VoiceDraft } from '@/data/voice';

// Minimal typing for the Web Speech API (not in TypeScript's DOM lib yet).
interface SpeechResultList { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string } } }
interface Recognition { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: SpeechResultList }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
type RecognitionCtor = new () => Recognition;
function speechCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
const isIOS = () => typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
const todayIso = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };
const NEW_BOOK = '__new__';

type Step = 'tell' | 'reading' | 'review';
async function readStory(transcript: string, known: string[]): Promise<{ trip: ExtractedTrip; offline: boolean; notice: string }> {
  const offline = async (notice: string) => ({ trip: localExtract(transcript, await loadGazetteer(), new Date()), offline: true, notice });
  let response: Response;
  try {
    response = await fetch('/api/journey-from-voice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ transcript, today: todayIso(), known }) });
  } catch { return offline('You seem to be offline, so we did a quick read on this device. Check each page.'); }
  const isJson = response.headers.get('content-type')?.includes('application/json');
  // No server function here (static preview) or no key configured: fall back to the on-device reader.
  if (!isJson || response.status === 404 || response.status === 405) return offline('Smart reading isn’t switched on in this version, so we did a quick read on this device. It only knows towns and states, so check each page.');
  const body: unknown = await response.json();
  if (response.ok) {
    const parsed = extractedTripSchema.safeParse((body as { trip?: unknown }).trip);
    if (parsed.success) return { trip: parsed.data, offline: false, notice: '' };
  }
  const code = (body as { code?: string }).code;
  if (code === 'not_configured') return offline('Smart reading isn’t set up yet, so we did a quick read on this device. Check each page.');
  throw new Error((body as { error?: string }).error || 'We couldn’t read your story. Try again.');
}

export function VoiceJournal({ open, onOpenChange, books, update, defaultBookId = '', travelerName = '', onSaved }: {
  open: boolean; onOpenChange: (open: boolean) => void; books: JourneyBook[];
  update: (change: (books: JourneyBook[]) => JourneyBook[]) => JourneyBook[];
  defaultBookId?: string; travelerName?: string; onSaved: (bookId: string, count: number) => void;
}) {
  const [step, setStep] = useState<Step>('tell');
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [drafts, setDrafts] = useState<VoiceDraft[]>([]);
  const [target, setTarget] = useState(defaultBookId || NEW_BOOK);
  const [bookName, setBookName] = useState('');
  const [crew, setCrew] = useState('');
  const recognition = useRef<Recognition | null>(null);
  const resolvedNames = useRef(new Map<string, string>());
  const [canListen, setCanListen] = useState(false);
  useEffect(() => { setCanListen(!!speechCtor()); }, []);
  useEffect(() => { if (open) { setStep('tell'); setError(''); setNotice(''); setTarget(defaultBookId || NEW_BOOK); } else stopListening(); }, [open, defaultBookId]);
  useEffect(() => () => recognition.current?.abort(), []);

  function startListening() {
    const Ctor = speechCtor(); if (!Ctor) return;
    setMicError(''); setError('');
    const rec = new Ctor();
    rec.lang = navigator.language || 'en-IN'; rec.continuous = true; rec.interimResults = true;
    rec.onresult = event => {
      let finalText = ''; let pending = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]!; const words = result[0].transcript;
        if (result.isFinal) finalText += words; else pending += words;
      }
      if (finalText) setTranscript(current => `${current}${current && !/\s$/.test(current) ? ' ' : ''}${finalText.trim()}`.slice(0, MAX_TRANSCRIPT));
      setInterim(pending);
    };
    rec.onerror = event => {
      setMicError(event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? 'Microphone access is blocked. Allow it in your browser settings, or type your story below.'
        : event.error === 'no-speech' ? 'We didn’t hear anything. Tap the mic and start talking.' : 'Voice input stopped. You can keep typing below.');
    };
    rec.onend = () => { setListening(false); setInterim(''); recognition.current = null; };
    try { rec.start(); recognition.current = rec; setListening(true); } catch { setMicError('Voice input couldn’t start. Type your story below.'); }
  }
  function stopListening() { recognition.current?.stop(); setListening(false); }

  async function read() {
    stopListening();
    const text = `${transcript} ${interim}`.trim();
    if (text.length < 3) { setError('Say or type a little about your trip first.'); return; }
    setStep('reading'); setError('');
    try {
      const book = books.find(b => b.id === target);
      const result = await readStory(text, book ? book.places.map(p => [p.place, p.region, p.country].filter(Boolean).join(', ')) : []);
      let index = null; try { index = await loadGazetteer(); } catch { /* model coordinates only */ }
      const next = toDrafts(result.trip, index);
      if (!next.length) { setStep('tell'); setError('We couldn’t spot any places in that. Try naming the town or state, like “I went to Anjuna in Goa last March”.'); return; }
      resolvedNames.current = new Map(next.map(d => [d.key, d.place.trim()])); setDrafts(next); setBookName(result.trip.bookName || 'My trip'); setCrew([travelerName, ...result.trip.travelers].filter(Boolean).filter((n, i, all) => all.indexOf(n) === i).join(', ')); setNotice(result.notice); setStep('review');
    } catch (cause) { setStep('tell'); setError(cause instanceof Error ? cause.message : 'We couldn’t read your story. Try again.'); }
  }
  function edit(key: string, change: Partial<VoiceDraft>) { setDrafts(list => list.map(d => d.key === key ? { ...d, ...change } : d)); }
  // A renamed place moves its pin: look the new name up in the offline gazetteer.
  async function relocate(key: string) {
    const draft = drafts.find(d => d.key === key); if (!draft || !draft.place.trim()) return;
    if (resolvedNames.current.get(key) === draft.place.trim()) return;
    resolvedNames.current.set(key, draft.place.trim());
    try {
      const index = await loadGazetteer();
      const hit = findGazetteerPlace(index, draft.place, draft.country) ?? searchGazetteer(index, `${draft.place} ${draft.region}`.trim(), 1)[0] ?? searchGazetteer(index, draft.place, 1)[0];
      if (hit) edit(key, { coordinates: hit.coordinates, country: hit.country, region: hit.region || draft.region, location: hit.location, include: true });
    } catch { /* keep the old pin */ }
  }
  function save() {
    setError('');
    const chosen = drafts.filter(d => d.include);
    if (!chosen.length) { setError('Tick at least one page to add.'); return; }
    try {
      const pages = chosen.map(d => draftToMemory(d));
      if (target === NEW_BOOK) {
        const travelers = parseTravelers(crew);
        const created = makeBook(bookName.trim() || 'My trip', pages, null, { kind: 'visited', ...(travelers.length ? { travelers } : {}) });
        update(list => [...list, created]); onSaved(created.id, pages.length);
      } else {
        update(list => pages.reduce((acc, page) => addBookPlace(acc, target, page), list)); onSaved(target, pages.length);
      }
      setTranscript(''); setDrafts([]); onOpenChange(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Couldn’t save these pages. Please try again.'); }
  }

  const visitedBooks = books.filter(b => b.kind === 'visited');
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="voice-dialog">
      {step !== 'review' ? <>
        <span className="overview-eyebrow">TELL YOUR TRIP</span>
        <DialogTitle className="voice-title">Just tell us where you went.</DialogTitle>
        <DialogDescription className="voice-hint">Talk like you would to a friend: <em>“I went to Goa last March, stayed in Anjuna, loved the beach shacks.”</em> We’ll turn it into pages you can check before anything is saved.</DialogDescription>
        <div className="voice-capture">
          {canListen && <Button type="button" variant={listening ? 'destructive' : 'journal'} className={`voice-mic ${listening ? 'live' : ''}`} onClick={listening ? stopListening : startListening} disabled={step === 'reading'} aria-pressed={listening}>
            {listening ? <><Square />Stop</> : <><Mic />{transcript ? 'Keep talking' : 'Tap and talk'}</>}
          </Button>}
          {listening && <span className="voice-live" role="status"><i />Listening…</span>}
        </div>
        {micError && <p className="log-error" role="alert">{micError}</p>}
        <label className="log-label" htmlFor="voice-text">{canListen ? 'Your words' : 'Your story'} <span>{transcript.length}/{MAX_TRANSCRIPT}</span></label>
        <textarea id="voice-text" className="voice-text" rows={5} maxLength={MAX_TRANSCRIPT} value={listening && interim ? `${transcript} ${interim}` : transcript} readOnly={listening}
          onChange={e => setTranscript(e.target.value)} placeholder={canListen ? 'Your words appear here. You can fix anything we misheard.' : 'Type it, or tap the microphone on your keyboard to speak.'} />
        {!canListen && <p className="voice-footnote">{isIOS() ? 'Tip: tap the microphone on your iPhone keyboard to dictate.' : 'This browser can’t listen directly. Type, or use your keyboard’s dictation.'}</p>}
        {visitedBooks.length > 0 && <div><label className="log-label" htmlFor="voice-target">Add to</label>
          <select id="voice-target" className="voice-select" value={target} onChange={e => setTarget(e.target.value)}>
            <option value={NEW_BOOK}>A new journey book</option>
            {visitedBooks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select></div>}
        {error && <p className="log-error" role="alert">{error}</p>}
        <div className="book-dialog-actions"><Button variant="ghost" type="button" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="journal" type="button" onClick={read} disabled={step === 'reading' || !`${transcript}${interim}`.trim()}>{step === 'reading' ? <><LoaderCircle className="search-spinner" />Reading your story…</> : <><Sparkles />Make my pages</>}</Button></div>
        <p className="voice-footnote">{canListen ? 'Your browser turns speech into text (Chrome does this on Google’s servers). ' : ''}Finding the places and dates happens on this device in this early version.</p>
      </> : <>
        <span className="overview-eyebrow">CHECK YOUR PAGES</span>
        <DialogTitle className="voice-title">{drafts.length === 1 ? 'Here’s your page.' : `Here are ${drafts.length} pages.`}</DialogTitle>
        <DialogDescription className="voice-hint">Fix anything we got wrong. Nothing is saved until you press Add.</DialogDescription>
        {notice && <p className="voice-notice" role="status">{notice}</p>}
        <div className="voice-target-row">
          {target === NEW_BOOK ? <><label className="log-label" htmlFor="voice-book-name">New book name</label><input id="voice-book-name" className="book-name-input" maxLength={80} value={bookName} onChange={e => setBookName(e.target.value)} />
              <label className="log-label voice-crew-label" htmlFor="voice-crew">Who went <span>separate names with commas</span></label><input id="voice-crew" className="book-name-input" maxLength={300} value={crew} placeholder="Just me" onChange={e => setCrew(e.target.value)} /></>
            : <p className="voice-adding"><BookOpen size={14} />Adding to <b>{books.find(b => b.id === target)?.name}</b></p>}
        </div>
        <ol className="voice-drafts">{drafts.map(d => <li key={d.key} className={`voice-draft ${d.include ? '' : 'skipped'}`}>
          <div className="voice-draft-head">
            <label className="voice-include"><input type="checkbox" checked={d.include} disabled={!d.coordinates} onChange={e => edit(d.key, { include: e.target.checked })} /><span className="sr-only">Include {d.place}</span></label>
            <input aria-label="Place name" className="voice-place" value={d.place} maxLength={150} onChange={e => edit(d.key, { place: e.target.value })} onBlur={() => void relocate(d.key)} />
            <Button variant="ghost" size="icon" type="button" aria-label={`Remove ${d.place}`} onClick={() => setDrafts(list => list.filter(x => x.key !== d.key))}><Trash2 /></Button>
          </div>
          <p className="voice-where">{d.coordinates ? (d.location || 'On the map') : 'We couldn’t find this on the map. Fix the name, or remove it.'}</p>
          <div className="voice-row">
            <label><span className="log-label">Region / State</span><input value={d.region} maxLength={100} onChange={e => edit(d.key, { region: e.target.value })} /></label>
            <label><span className="log-label">When <span>{d.datePrecision === 'month' ? 'month only' : d.datePrecision === 'year' ? 'year only' : d.datePrecision === 'unknown' ? 'not mentioned' : ''}</span></span>
              <input type="date" value={d.date} max={todayIso()} onChange={e => edit(d.key, { date: e.target.value, datePrecision: e.target.value ? 'day' : 'unknown' })} /></label>
            <label><span className="log-label">Category</span><select value={d.category} onChange={e => edit(d.key, { category: e.target.value as BuiltInCategory })}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
          </div>
          <label><span className="log-label">Title <span>optional</span></span><input value={d.title} maxLength={80} placeholder="A little saltwater therapy." onChange={e => edit(d.key, { title: e.target.value })} /></label>
          <label><span className="log-label">Story</span><textarea rows={3} maxLength={1500} value={d.story} onChange={e => edit(d.key, { story: e.target.value })} /></label>
          {(() => { const twin = drafts.find(o => o.key !== d.key && o.story.trim() && o.story.trim() === d.story.trim()); return twin ? <p className="voice-footnote voice-twin">Same story as {twin.place}. Trim it to the part about {d.place || 'this place'}.</p> : null; })()}
          {d.date && d.datePrecision !== 'day' && <p className="voice-footnote">Saved as {describeDate(d.date, d.datePrecision)}. Pick a day if you remember it.</p>}
        </li>)}</ol>
        {error && <p className="log-error" role="alert">{error}</p>}
        <div className="book-dialog-actions"><Button variant="ghost" type="button" onClick={() => setStep('tell')}><ArrowLeft />Back</Button>
          <Button variant="journal" type="button" onClick={save}><Check />Add {drafts.filter(d => d.include).length} {drafts.filter(d => d.include).length === 1 ? 'page' : 'pages'}</Button></div>
      </>}
    </DialogContent>
  </Dialog>;
}
