import { CalendarDays, ArrowRight, MapPin, X, Heart } from 'lucide-react';
import { Drawer as DrawerPrimitive } from 'vaul';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { CategoryIcon } from './CategoryIcon';
import { formatDate, verdictLabels, type Memory } from '@/data/journey';
import { regionOf } from '@/data/regions';
interface Props { places: Memory[]; memory: Memory | null; onClose: () => void; onNext: () => void; }
function MemoryContent({ memory, places, onClose, onNext }: { places: Memory[]; memory: Memory; onClose: () => void; onNext: () => void }) {
  const index = places.findIndex(p => p.id === memory.id);
  return <>
    <div className="memory-photo-wrap">{memory.photo ? <img className="memory-photo" src={memory.photo} alt={`${memory.place}, ${memory.country}`} /> : <div className="memory-photo-empty"><CategoryIcon category={memory.category} /><span>{memory.category}</span></div>}<span className="photo-label"><Heart size={12} /> A moment worth keeping</span><Button variant="journalIcon" size="icon" className="memory-close" onClick={onClose} aria-label="Close memory"><X /></Button></div>
    <div className="memory-body"><div className="memory-eyebrow"><MapPin size={13} /> {memory.country || 'Custom spot'}<span>PLACE {String(index + 1).padStart(2, '0')} / {String(places.length).padStart(2, '0')}</span></div><h2>{memory.place}</h2><p className="memory-location">{regionOf(memory) || memory.location || `${memory.coordinates[0].toFixed(5)}, ${memory.coordinates[1].toFixed(5)}`}</p><div className="memory-date"><CalendarDays size={14} />{formatDate(memory.date)}</div><div className="story-divider"><span>FROM MY JOURNAL</span><Heart size={13} /></div><h3>{memory.title}</h3><p className="memory-story">{memory.story || 'A little place worth remembering.'}</p><div className="memory-badges"><span className="memory-tag"><CategoryIcon category={memory.category} /> {memory.category}</span>{memory.verdict && <span className={`verdict-badge verdict-${memory.verdict.toLowerCase().replace(' ', '-')}`}>{verdictLabels[memory.verdict]}</span>}</div><div className="memory-footer"><div className="progress-dots">{places.map(m => <span key={m.id} className={m.id === memory.id ? 'current' : ''} />)}</div><Button variant="journal" onClick={onNext}>{index === places.length - 1 ? 'Back to First Stop' : 'Next Stop'}<ArrowRight /></Button></div></div>
  </>;
}
export function MemoryPanel({ memory, places, onClose, onNext }: Props) {
  const mobile = useIsMobile();
  if (mobile) return <DrawerPrimitive.Root open={Boolean(memory)} onOpenChange={open => { if (!open) onClose(); }} modal={false} shouldScaleBackground={false}><DrawerPrimitive.Portal><DrawerPrimitive.Content className="mobile-memory-panel" aria-describedby={undefined}><div className="sheet-handle" /><DrawerPrimitive.Title className="sr-only">{memory?.place} memory</DrawerPrimitive.Title>{memory && <MemoryContent places={places} memory={memory} onClose={onClose} onNext={onNext} />}</DrawerPrimitive.Content></DrawerPrimitive.Portal></DrawerPrimitive.Root>;
  return memory ? <aside className="desktop-memory-panel" aria-label={`${memory.place} memory`} key={memory.id}><MemoryContent places={places} memory={memory} onClose={onClose} onNext={onNext} /></aside> : null;
}
