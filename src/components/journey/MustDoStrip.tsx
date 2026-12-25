import { useEffect, useMemo, useState } from 'react';
import { Bike, Check, Landmark, Mountain, Plus, ShoppingBag, Sparkles, Sun, Trees, UtensilsCrossed, Waves, Fish, Music } from 'lucide-react';
import type { Destination } from '@/data/destinations';
import { curatedMustDos, mergeMustDos, type MustDo, type MustDoTag } from '@/data/must-dos';
import { fetchWikivoyageMustDos, WIKIVOYAGE_LICENSE, type WikivoyageResult } from '@/lib/wikivoyage';

const tagIcons: Record<MustDoTag, typeof Sun> = {
  Beach: Sun, Surfing: Waves, Diving: Fish, Nature: Trees, Trek: Mountain, Adventure: Bike,
  Food: UtensilsCrossed, Markets: ShoppingBag, Culture: Landmark, Temples: Landmark, Nightlife: Music,
};

// A short, swipeable row of must-dos for the trip's destination. Tapping Add puts one in the plan.
export function MustDoStrip({ destination, added, onToggle, compact = false }: {
  destination: Destination; added: (item: MustDo) => boolean; onToggle: (item: MustDo) => void; compact?: boolean;
}) {
  const picks = useMemo(() => curatedMustDos(destination), [destination]);
  const [wiki, setWiki] = useState<WikivoyageResult | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let live = true; setWiki(null); setLoading(true);
    fetchWikivoyageMustDos(destination).then(result => { if (live) setWiki(result); }).catch(() => {}).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [destination]);
  const items = mergeMustDos(picks, wiki?.items ?? []);
  const fromWiki = items.some(item => item.source === 'wikivoyage');
  if (!items.length && !loading) return null;
  return <section className={`must-do-strip ${compact ? 'compact' : ''}`} aria-label={`Must-dos in ${destination.name}`}>
    <div className="must-do-heading"><Sparkles size={14} /><b>Must-dos in {destination.name}</b>{items.length > 1 && <small>swipe for more</small>}</div>
    {!items.length ? <p className="must-do-loading" role="status">Finding things to do…</p>
      : <ul className="must-do-row">{items.map(item => {
        const on = added(item); const Icon = tagIcons[item.tag];
        return <li key={item.id} className={`must-do-card ${on ? 'added' : ''}`}>
          <span className={`must-do-tag tag-${item.tag.toLowerCase()}`}><Icon size={12} />{item.source === 'wikivoyage' ? (item.tag === 'Culture' ? 'See' : 'Do') : item.tag}</span>
          <b>{item.name}</b>
          <p>{item.why}</p>
          <button type="button" className="must-do-add" aria-pressed={on} aria-label={on ? `Remove ${item.name} from the plan` : `Add ${item.name} to the plan`} onClick={() => onToggle(item)}>{on ? <><Check size={14} />Added</> : <><Plus size={14} />Add to plan</>}</button>
        </li>;
      })}</ul>}
    {fromWiki && wiki && <p className="must-do-credit">Some picks from <a href={wiki.url} target="_blank" rel="noreferrer">Wikivoyage: {wiki.title}</a>{wiki.districts ? ` and its ${wiki.districts} district pages` : ''}, <a href={WIKIVOYAGE_LICENSE} target="_blank" rel="noreferrer">CC BY-SA 4.0</a></p>}
  </section>;
}
