import { CalendarDays, ArrowRight, MapPin, Pencil, Users, X } from 'lucide-react';
import { placeCrew } from '@/data/books';
import { Drawer as DrawerPrimitive } from 'vaul';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { CategoryIcon } from './CategoryIcon';
import { formatDate, nextMemory, verdictLabels, type Memory } from '@/data/journey';
import { regionOf } from '@/data/regions';
interface Props { travelers?: string[]; places: Memory[]; memory: Memory | null; onClose: () => void; onNext: () => void; onEdit?: ((memory: Memory) => void) | undefined; journal?: string; hideDate?: boolean; friend?: boolean; }
// How far and which way the next stop is, so "Next" feels like travelling rather than paging.
function legTo(from: Memory, to: Memory): string {
  const rad = Math.PI / 180; const [lat1, lng1] = from.coordinates; const [lat2, lng2] = to.coordinates;
  const dLat = (lat2 - lat1) * rad; const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  const km = 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
  if (km < 1) return 'just around the corner';
  const y = Math.sin(dLng) * Math.cos(lat2 * rad); const x = Math.cos(lat1 * rad) * Math.sin(lat2 * rad) - Math.sin(lat1 * rad) * Math.cos(lat2 * rad) * Math.cos(dLng);
  const bearing = (Math.atan2(y, x) / rad + 360) % 360;
  const way = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(bearing / 45) % 8];
  return `${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString()} km ${way}`;
}
function MemoryContent({ travelers = [], memory, places, onClose, onNext, onEdit, journal = 'From my journal', hideDate = false, friend = false }: { travelers?: string[]; places: Memory[]; memory: Memory; onClose: () => void; onNext: () => void; onEdit?: ((memory: Memory) => void) | undefined; journal?: string; hideDate?: boolean; friend?: boolean }) {
  const index = places.findIndex(p => p.id === memory.id);
  const next = places.length > 1 ? nextMemory(memory.id, places) : null;
  const looping = index === places.length - 1;
  const where = [regionOf(memory) || memory.location, memory.country].filter((part, i, all) => part && all.indexOf(part) === i).join(', ') || `${memory.coordinates[0].toFixed(4)}, ${memory.coordinates[1].toFixed(4)}`;
  const crew = placeCrew(memory, travelers);
  const verdictClass = memory.verdict ? `verdict-${memory.verdict.toLowerCase().replace(' ', '-')}` : '';
  return <>
    <div className="memory-photo-wrap">{memory.photo ? <img className="memory-photo" src={memory.photo} alt={`${memory.place}, ${memory.country}`} /> : <div className="memory-photo-empty"><CategoryIcon category={memory.category} /><span>{memory.category}</span></div>}
      {memory.photo && <span className="memory-category-chip"><CategoryIcon category={memory.category} />{memory.category}</span>}
      {memory.verdict && <span className={`memory-stamp ${verdictClass}`}>{verdictLabels[memory.verdict]}</span>}
      {onEdit && <Button variant="journalIcon" size="sm" className="memory-edit" onClick={() => onEdit(memory)} aria-label={`Edit ${memory.place}`}><Pencil />Edit</Button>}
      <Button variant="journalIcon" size="icon" className="memory-close" onClick={onClose} aria-label="Close memory"><X /></Button></div>
    <div className="memory-body">
      <div className="memory-eyebrow"><MapPin size={13} /> {where}<span>{String(index + 1).padStart(2, '0')} / {String(places.length).padStart(2, '0')}</span></div>
      <h2>{memory.place}</h2>
      {((!hideDate && memory.date) || crew.length > 0) && <div className="memory-date">{!hideDate && memory.date && <span><CalendarDays size={14} />{formatDate(memory.date)}</span>}{crew.length > 0 && <span className="memory-crew"><Users size={14} />{crew.join(', ')}</span>}</div>}
      {(!friend || memory.story || memory.title) && <div className="story-divider"><span>{journal}</span></div>}
      {memory.title && <h3>{memory.title}</h3>}
      {memory.story ? <p className="memory-story">{memory.story}</p> : !friend && <p className="memory-story memory-story-empty">No story written yet.</p>}
      <div className="memory-footer"><div className="progress-dots" aria-hidden="true">{places.map(m => <span key={m.id} className={m.id === memory.id ? 'current' : ''} />)}</div>
        {next && <Button variant="journal" className="next-stop" onClick={onNext}><span><small>{looping ? 'BACK TO THE START' : 'NEXT STOP'}</small><b>{next.place}</b><em>{legTo(memory, next)}</em></span><ArrowRight /></Button>}</div>
    </div>
  </>;
}
export function MemoryPanel({ travelers = [], memory, places, onClose, onNext, onEdit, journal, hideDate = false, friend = false }: Props) {
  const mobile = useIsMobile();
  if (mobile) return <DrawerPrimitive.Root open={Boolean(memory)} onOpenChange={open => { if (!open) onClose(); }} modal={false} shouldScaleBackground={false}><DrawerPrimitive.Portal><DrawerPrimitive.Content className="mobile-memory-panel" aria-describedby={undefined}><div className="sheet-handle" /><DrawerPrimitive.Title className="sr-only">{memory?.place} memory</DrawerPrimitive.Title>{memory && <MemoryContent travelers={travelers} places={places} memory={memory} onClose={onClose} onNext={onNext} onEdit={onEdit} journal={journal ?? 'From my journal'} hideDate={hideDate} friend={friend} />}</DrawerPrimitive.Content></DrawerPrimitive.Portal></DrawerPrimitive.Root>;
  return memory ? <aside className="desktop-memory-panel" aria-label={`${memory.place} memory`} key={memory.id}><MemoryContent travelers={travelers} places={places} memory={memory} onClose={onClose} onNext={onNext} onEdit={onEdit} journal={journal ?? 'From my journal'} hideDate={hideDate} friend={friend} /></aside> : null;
}
