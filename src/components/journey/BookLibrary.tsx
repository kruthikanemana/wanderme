import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowRight, BookOpen, CalendarDays, Mic, Pencil, Plus, Stamp, Trash2, Users } from 'lucide-react';
import { countdown, daysUntil, tripDates } from '@/data/personal';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { bookLooks, renameBook, type BookKind, type JourneyBook } from '@/data/books';
import { TravelerGroup } from './Traveler';

export function BookLibrary({ books, loaded, error, update, onCreate, onTell }: {
  books: JourneyBook[]; loaded: boolean; error: string;
  update: (change: (books: JourneyBook[]) => JourneyBook[]) => JourneyBook[]; onCreate: (kind: BookKind) => void; onTell?: () => void;
}) {
  const [editing, setEditing] = useState<JourneyBook | null>(null);
  const [deleting, setDeleting] = useState<JourneyBook | null>(null);
  const [name, setName] = useState('');
  const [actionError, setActionError] = useState('');
  function perform(change: (books: JourneyBook[]) => JourneyBook[]) {
    try { update(change); setEditing(null); setDeleting(null); setActionError(''); }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Couldn’t save your change. Please try again.'); }
  }
  return <section className="book-library" aria-labelledby="books-heading">
    <div className="book-library-heading"><div><span className="overview-eyebrow">YOUR COLLECTION</span><h2 id="books-heading">My Journey Books<span className="text-primary">.</span></h2></div><div className="book-library-actions">{onTell && <Button variant="journalIcon" onClick={onTell} disabled={!loaded || !!error}><Mic />Tell a Trip</Button>}<Button variant="journalIcon" onClick={() => onCreate('planning')} disabled={!loaded || !!error}><CalendarDays />Plan a Trip</Button><Button variant="journal" onClick={() => onCreate('visited')} disabled={!loaded || !!error}><Plus />New Journey Book</Button></div></div>
    {error && <p className="log-error" role="alert">{error}</p>}
    {!loaded && <p role="status">Opening your library…</p>}
    {loaded && !books.length && !error && <p className="book-library-empty">Your next chapter starts here.</p>}
    <div className="book-library-grid">
      {[...books].sort((a, b) => a.kind === b.kind ? 0 : a.kind === 'planning' ? -1 : 1).map(book => <article className={`book-library-card ${book.kind}-book`} key={book.id}>
        <Button asChild variant="ghost" className="book-card-open"><Link to="/journey/$bookId" params={{ bookId: book.id }} search={{ region: '', country: '', mode: 'creator', book: '', action: '' }}>{book.kind === 'planning' ? <CalendarDays /> : <Stamp />}<small className="book-kind-label">{book.kind === 'planning' ? `PLANNING · ${book.tripStart ? countdown(daysUntil(book.tripStart)).toUpperCase() : 'NO DATES'}` : 'BEEN THERE'}</small><h3>{book.name}</h3><span>{book.kind === 'planning' ? `${tripDates(book)} · ` : ''}{book.places.length} {book.places.length === 1 ? (book.kind === 'planning' ? 'pinned place' : 'saved place') : (book.kind === 'planning' ? 'pinned places' : 'saved places')}</span>{book.travelers.length > 0 && <span className="book-travelers"><Users size={12} />{book.travelers.join(', ')}</span>}<span className="book-crew"><TravelerGroup looks={bookLooks(book)} /></span><span className="book-open-label">Open <ArrowRight /></span></Link></Button>
        <div className="book-card-tools"><Button variant="ghost" size="icon" title="Rename book" aria-label={`Rename ${book.name}`} onClick={() => { setEditing(book); setName(book.name); setActionError(''); }}><Pencil /></Button><Button variant="ghost" size="icon" title="Delete book" aria-label={`Delete ${book.name}`} onClick={() => { setDeleting(book); setActionError(''); }}><Trash2 /></Button></div>
      </article>)}
      <article className="book-library-card sample-library-card"><Button asChild variant="ghost" className="book-card-open"><Link to="/journey" search={{ region: '', country: '', mode: 'sample', book: '', action: '' }}><BookOpen /><h3>Sample Journey</h3><span>4 places · India & Thailand</span><span className="book-open-label">Open <ArrowRight /></span></Link></Button></article>
    </div>
    <Dialog open={!!editing} onOpenChange={open => { if (!open) setEditing(null); }}><DialogContent><DialogTitle>Rename journey book</DialogTitle><DialogDescription>A new name for the same little world.</DialogDescription><form onSubmit={event => { event.preventDefault(); if (editing) perform(books => renameBook(books, editing.id, name)); }}><label className="log-label" htmlFor="rename-book">Book name</label><input className="book-name-input" id="rename-book" required maxLength={80} value={name} onChange={event => setName(event.target.value)} /><div className="book-dialog-actions"><Button variant="ghost" type="button" onClick={() => setEditing(null)}>Cancel</Button><Button variant="journal" type="submit" disabled={!name.trim()}>Save name</Button></div>{actionError && <p className="log-error" role="alert">{actionError}</p>}</form></DialogContent></Dialog>
    <Dialog open={!!deleting} onOpenChange={open => { if (!open) setDeleting(null); }}><DialogContent><DialogTitle>Delete “{deleting?.name}”?</DialogTitle><DialogDescription>This permanently removes this book and its {deleting?.places.length} saved places from this device. Your other books stay untouched.</DialogDescription><div className="book-dialog-actions"><Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button><Button variant="destructive" onClick={() => { if (deleting) perform(books => books.filter(book => book.id !== deleting.id)); }}><Trash2 />Delete book</Button></div>{actionError && <p className="log-error" role="alert">{actionError}</p>}</DialogContent></Dialog>
  </section>;
}