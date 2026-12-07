import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowDown, ArrowUp, CalendarDays, Check, GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Memory } from '@/data/journey';
const shortDate = (date: string) => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
import { regionOf } from '@/data/regions';
import { CategoryIcon } from './CategoryIcon';

// The journey in order, as a numbered list you drag by the handle (mouse or finger) or nudge with the
// arrows. Every drop saves at once, so the trail on the map follows straight away.
export function ArrangeStops({ places, ordered, onOrder, onDateOrder, onDone }: {
  places: Memory[]; ordered: boolean;
  onOrder: (ids: string[]) => string | null; onDateOrder: () => string | null; onDone: () => void;
}) {
  const [ids, setIdsState] = useState(() => places.map(place => place.id));
  const idsRef = useRef(ids);
  const setIds = (next: string[]) => { idsRef.current = next; setIdsState(next); };
  const [dragId, setDragId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLOListElement>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const drag = useRef<{ id: string; grab: number; pointerY: number; moved: boolean } | null>(null);
  // Follow places added, removed or reordered elsewhere while the list is open (not mid-drag).
  const key = places.map(place => place.id).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for places
  useEffect(() => { if (!drag.current) setIds(places.map(place => place.id)); }, [key]);
  const byId = new Map(places.map(place => [place.id, place]));
  const list = ids.map(id => byId.get(id)).filter((place): place is Memory => !!place);
  const hasDates = places.some(place => place.date);

  function save(next: string[]) {
    const failure = onOrder(next); setError(failure ?? '');
  }
  function move(id: string, by: number) {
    const ids = idsRef.current; const from = ids.indexOf(id); const to = from + by;
    if (from < 0 || to < 0 || to >= ids.length) return;
    const next = [...ids]; next.splice(from, 1); next.splice(to, 0, id);
    setIds(next); save(next);
    requestAnimationFrame(() => rows.current.get(id)?.querySelector<HTMLButtonElement>(by < 0 ? '.stop-up' : '.stop-down')?.focus());
  }
  // Pointer position inside the scrolling list, so dragging works while the list scrolls.
  const listY = (clientY: number) => { const list = listRef.current!; return clientY - list.getBoundingClientRect().top + list.scrollTop; };
  function paint() {
    const state = drag.current; if (!state) return;
    const row = rows.current.get(state.id); if (!row) return;
    row.style.transform = `translateY(${state.pointerY - state.grab - row.offsetTop}px)`;
  }
  function down(event: ReactPointerEvent, id: string) {
    const row = rows.current.get(id); if (!row || !listRef.current) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const y = listY(event.clientY);
    drag.current = { id, grab: y - row.offsetTop, pointerY: y, moved: false };
    setDragId(id);
  }
  function over(event: ReactPointerEvent) {
    const state = drag.current; const list = listRef.current; if (!state || !list) return;
    // Scroll the list when dragging near its top or bottom edge.
    const box = list.getBoundingClientRect();
    if (event.clientY < box.top + 36) list.scrollTop -= 10; else if (event.clientY > box.bottom - 36) list.scrollTop += 10;
    state.pointerY = listY(event.clientY);
    const row = rows.current.get(state.id); if (!row) return;
    const center = state.pointerY - state.grab + row.offsetHeight / 2;
    const current = idsRef.current;
    const others = current.filter(id => id !== state.id);
    const at = others.filter(id => { const other = rows.current.get(id); return other && other.offsetTop + other.offsetHeight / 2 < center; }).length;
    if (current.indexOf(state.id) !== at) { state.moved = true; const next = [...others]; next.splice(at, 0, state.id); setIds(next); }
    requestAnimationFrame(paint);
  }
  function up() {
    const state = drag.current; if (!state) return;
    drag.current = null; setDragId(null);
    const row = rows.current.get(state.id); if (row) row.style.transform = '';
    if (state.moved) save(idsRef.current);
  }

  return <div className="arrange-stops">
    <p className="arrange-hint">Drag a stop by its handle, or use the arrows. Your trail on the map follows this order.</p>
    <ol ref={listRef} className="arrange-list" aria-label="Journey order">
      {list.map((place, index) => <li key={place.id} ref={node => { if (node) rows.current.set(place.id, node); else rows.current.delete(place.id); }} className={`arrange-row ${dragId === place.id ? 'dragging' : ''}`}>
        <span className="stop-number" aria-hidden="true">{index + 1}</span>
        {place.photo ? <img className="journey-thumb" src={place.photo} alt="" /> : <span className="place-thumb-empty"><CategoryIcon category={place.category} /></span>}
        <span className="arrange-text"><b>{place.place}</b><small>{[regionOf(place), place.date ? shortDate(place.date) : ''].filter(Boolean).join(' · ')}</small></span>
        <span className="arrange-arrows">
          <Button type="button" variant="ghost" size="icon" className="stop-up" disabled={index === 0} aria-label={`Move ${place.place} earlier`} onClick={() => move(place.id, -1)}><ArrowUp /></Button>
          <Button type="button" variant="ghost" size="icon" className="stop-down" disabled={index === list.length - 1} aria-label={`Move ${place.place} later`} onClick={() => move(place.id, 1)}><ArrowDown /></Button>
        </span>
        <button type="button" className="drag-handle" aria-label={`Drag to reorder ${place.place}`} onPointerDown={event => down(event, place.id)} onPointerMove={over} onPointerUp={up} onPointerCancel={up}><GripVertical /></button>
      </li>)}
    </ol>
    {error && <p className="log-error" role="alert">{error}</p>}
    <div className="arrange-footer">
      {ordered && hasDates ? <Button type="button" variant="ghost" size="sm" onClick={() => { const failure = onDateOrder(); setError(failure ?? ''); }}><CalendarDays />Sort by date</Button> : <span />}
      <Button type="button" variant="journal" size="sm" onClick={onDone}><Check />Done</Button>
    </div>
  </div>;
}
