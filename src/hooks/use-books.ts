import { useEffect, useState } from 'react';
import { BOOKS_KEY, parseBooks, readBookLibrary, type JourneyBook } from '@/data/books';

const BOOKS_CHANGED = 'wanderme-books-changed';
export function useBooks() {
  const [books, setBooks] = useState<JourneyBook[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    function refresh() {
      try { setBooks(readBookLibrary(localStorage)); setError(''); }
      catch { setError('Your journey books couldn’t be read. Saving is paused to protect your existing books.'); }
      setLoaded(true);
    }
    function storageChanged(event: StorageEvent) { if (event.key === BOOKS_KEY || event.key === null) refresh(); }
    refresh();
    window.addEventListener(BOOKS_CHANGED, refresh);
    window.addEventListener('storage', storageChanged);
    return () => { window.removeEventListener(BOOKS_CHANGED, refresh); window.removeEventListener('storage', storageChanged); };
  }, []);
  function update(change: (current: JourneyBook[]) => JourneyBook[]) {
    if (!loaded || error) throw new Error(error || 'Your books are still loading. Please try again.');
    const current = readBookLibrary(localStorage);
    const next = parseBooks(JSON.stringify(change(current)));
    try { localStorage.setItem(BOOKS_KEY, JSON.stringify(next)); }
    catch { throw new Error('Device storage is full or unavailable. Try saving without a photo.'); }
    setBooks(next);
    window.dispatchEvent(new Event(BOOKS_CHANGED));
    return next;
  }
  return { books, loaded, error, update };
}